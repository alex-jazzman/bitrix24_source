import { Type } from 'main.core';
import {
	CallStatus,
	readAttemptEndingStatus,
	readCaptchaDemand,
	type CallStatusResult,
	type CompletionRequest,
} from './api';
import { ConfirmationChannel, PhoneConfirmationState, type CallAttempt, type RequestToken } from './state';
import { StatusCoordinator, type StatusCoordinatorOptions } from './status-coordinator';

export type CallRuntimeApi = {
	startCall: (phoneNumber: string) => Promise<CallAttempt>,
	readCallStatus: (confirmationCallId: string) => Promise<CallStatusResult>,
	completeCall: (request: CompletionRequest) => Promise<ConfirmationChannel>,
};

export type CallCoordinator = {
	start: (attempt: CallAttempt) => boolean,
	stop: () => void,
};

/**
 * The two screens name the same events and send them through transports of their own, so the
 * runtime owns the call and the screen owns the delivery.
 */
export type CallRuntimeAnalytics = {
	switchToSms?: () => void,
	success?: () => void,
	failure?: (status: CallStatus) => void,
};

export type CallRuntimeEvents = {
	onAttempt?: (attempt: CallAttempt) => void,
	onFailure?: (status: CallStatus) => void,
	onConfirmed?: (channel: ConfirmationChannel) => void,
	onCompletionPending?: () => void,
	onCaptchaDemand?: (captchaSid: string) => void,
	onRenewal?: () => void,
};

export type CallRuntimeOptions = {
	api: CallRuntimeApi,
	state?: PhoneConfirmationState,
	createCoordinator?: (options: StatusCoordinatorOptions) => CallCoordinator,
	analytics?: CallRuntimeAnalytics,
	resolveCompletion?: () => Partial<CompletionRequest> | null,
};

/**
 * Every rejected captcha spends one completion of the server budget, so the client asks for no more
 * words than the budget holds: past that the user returns to the call view, which keeps the retry
 * and the other factors, instead of an endless row of pictures.
 */
const MAX_CAPTCHA_DEMANDS = 5;

/**
 * Every start spends the budget of the server, so an expired window is renewed without the user only
 * a couple of times in a row; past that the view keeps its own retry.
 */
const MAX_AUTO_RENEWALS = 2;
const MAX_COMPLETION_RECHECKS = 1;

/**
 * Lifecycle of a confirmation call, shared by the login form and the phone setup popup: it starts an
 * attempt, reads the status behind every trigger of the pull coordinator and asks the server to
 * finish the factor. The client never receives the one time code, so a confirmed call is finished by
 * the server action only. A screen brings its api, its analytics and the value the completion waits
 * for; the runtime owns no markup and reaches the screen through the events.
 */
export class CallRuntime
{
	protected state: PhoneConfirmationState;
	protected api: CallRuntimeApi;
	protected createCoordinator: (options: StatusCoordinatorOptions) => CallCoordinator;
	protected analytics: CallRuntimeAnalytics;
	protected resolveCompletion: () => Partial<CompletionRequest> | null;
	protected coordinator: CallCoordinator | null = null;
	protected events: CallRuntimeEvents = {};
	protected statusRead: Promise<void> | null = null;
	protected statusReadAttempt: CallAttempt | null = null;
	protected completingAttempt: CallAttempt | null = null;
	protected isReleased: boolean = false;
	protected awaitedAttempt: CallAttempt | null = null;
	protected captchaDemands: number = 0;
	protected hasEndedAttempt: boolean = false;
	protected autoRenewals: number = 0;
	protected completionRechecks: number = 0;
	protected startToken: RequestToken | null = null;
	protected deadlineAttempt: CallAttempt | null = null;

	constructor(options: CallRuntimeOptions)
	{
		this.state = options.state ?? new PhoneConfirmationState();
		this.api = options.api;
		this.createCoordinator = Type.isFunction(options.createCoordinator)
			? options.createCoordinator
			: ((coordinatorOptions: StatusCoordinatorOptions) => new StatusCoordinator(coordinatorOptions));
		this.analytics = Type.isObjectLike(options.analytics) ? options.analytics : {};
		this.resolveCompletion = Type.isFunction(options.resolveCompletion)
			? options.resolveCompletion
			: (() => ({}));
	}

	setEvents(events: CallRuntimeEvents): void
	{
		this.events = Type.isObjectLike(events) ? events : {};
	}

	getState(): PhoneConfirmationState
	{
		return this.state;
	}

	/**
	 * A return to the call view must continue the attempt the user left behind instead of asking the
	 * server for a new service number. An attempt that has ended keeps its retry on the view, so the
	 * return never spends a new call of the shared budget on its own.
	 */
	ensureStarted(): Promise<boolean>
	{
		if (this.state.isCompleted())
		{
			return Promise.resolve(false);
		}

		if (this.isStarting())
		{
			return Promise.resolve(false);
		}

		this.isReleased = false;
		const attempt = this.state.getCallAttempt();

		if (attempt !== null)
		{
			return Promise.resolve(this.resumeAttempt(attempt));
		}

		if (this.hasEndedAttempt)
		{
			return Promise.resolve(false);
		}

		return this.start();
	}

	/**
	 * A start the user asked for opens a new chain of automatic renewals.
	 */
	start(): Promise<boolean>
	{
		this.autoRenewals = 0;

		return this.launchAttempt();
	}

	/**
	 * An explicit choice of the call among the factors is a new decision of the user: an attempt that
	 * has ended no longer holds the next one back. A live attempt goes on and takes the channel back.
	 */
	chooseCall(): boolean
	{
		this.hasEndedAttempt = false;
		this.autoRenewals = 0;

		const resumed = this.state.switchToCall();
		if (!resumed)
		{
			this.state.selectCall();
		}

		return resumed;
	}

	/**
	 * The view has reached the deadline of the attempt it shows. While the runtime may renew the
	 * attempt on its own, it takes the expiry over and the view waits for a new number instead of
	 * showing a verdict the renewal replaces a moment later. The server still decides: an attempt it
	 * keeps alive comes back to the view once, and its next deadline is left to the view.
	 */
	reachDeadline(): boolean
	{
		if (this.isStarting())
		{
			return true;
		}

		const attempt = this.state.getCallAttempt();
		if (attempt === null || attempt === this.deadlineAttempt || !this.canRenew())
		{
			return false;
		}

		this.deadlineAttempt = attempt;
		this.readDeadlineVerdict(attempt);

		return true;
	}

	switchToSms(): void
	{
		this.autoRenewals = 0;
		this.state.switchToSms();
		this.analytics.switchToSms?.();
	}

	switchToCall(): boolean
	{
		return this.state.switchToCall();
	}

	confirmBySms(): void
	{
		if (this.state.confirm(ConfirmationChannel.Sms))
		{
			this.release();
		}
	}

	/**
	 * Finishes a call the user has already confirmed, once the value the completion was waiting for
	 * is available.
	 */
	resumeCompletion(): Promise<void>
	{
		const attempt = this.awaitedAttempt;

		return attempt === null ? Promise.resolve() : this.complete(attempt);
	}

	release(): void
	{
		this.isReleased = true;
		this.awaitedAttempt = null;
		this.stopCoordinator();
		// A start still in flight must not bring the attempt back to the screen the user has left.
		this.state.openRequest();
	}

	/**
	 * A released attempt has no status triggers left, so the return restores them and reads the
	 * status the user could have confirmed meanwhile.
	 */
	protected resumeAttempt(attempt: CallAttempt): boolean
	{
		if (this.coordinator !== null)
		{
			return false;
		}

		if (this.startCoordinator(attempt) === false)
		{
			this.state.dropCallAttempt();
			this.reportFailure(CallStatus.Unavailable);

			return false;
		}

		this.readStatus();

		return true;
	}

	protected launchAttempt(): Promise<boolean>
	{
		if (this.state.isCompleted())
		{
			return Promise.resolve(false);
		}

		this.isReleased = false;
		this.stopCoordinator();
		this.awaitedAttempt = null;
		this.deadlineAttempt = null;
		this.captchaDemands = 0;
		this.completionRechecks = 0;
		this.hasEndedAttempt = false;
		// The replaced attempt ends here, so its own late answer cannot cancel the one being started.
		this.state.dropCallAttempt();
		const token = this.state.openRequest();
		this.startToken = token;

		return this.api.startCall(this.state.getPhoneNumber()).then(
			(attempt) => this.applyStartedAttempt(attempt, token),
			() => this.failStartedAttempt(token),
		);
	}

	/**
	 * A verdict that leaves the attempt alive hands it back to the view, which has already hidden it.
	 */
	protected readDeadlineVerdict(attempt: CallAttempt): Promise<void>
	{
		return this.readStatus().then(() => {
			if (this.state.getCallAttempt() === attempt && !this.state.isCompleted() && !this.isReleased)
			{
				this.events.onAttempt?.(attempt);
			}
		});
	}

	protected settleStart(token: RequestToken): void
	{
		if (this.startToken === token)
		{
			this.startToken = null;
		}
	}

	protected isStarting(): boolean
	{
		return this.startToken !== null && this.state.isCurrentRequest(this.startToken);
	}

	/**
	 * A renewal waits for the user on the call view only: a tab nobody looks at or another channel
	 * would spend the budget of the server on a number nobody dials.
	 */
	protected canRenew(): boolean
	{
		return (
			!this.isReleased
			&& !this.state.isCompleted()
			&& this.state.getChannel() === ConfirmationChannel.Call
			&& this.autoRenewals < MAX_AUTO_RENEWALS
			&& document.visibilityState === 'visible'
		);
	}

	protected renew(): void
	{
		this.autoRenewals += 1;
		this.events.onRenewal?.();
		this.launchAttempt();
	}

	protected applyStartedAttempt(attempt: CallAttempt, token: RequestToken): boolean
	{
		this.settleStart(token);

		if (!this.state.applyCallAttempt(attempt, token))
		{
			return false;
		}

		// A channel the pull client refuses to serve leaves the user without a completion signal.
		if (this.startCoordinator(attempt) === false)
		{
			this.state.dropCallAttempt();
			this.reportFailure(CallStatus.Unavailable);

			return false;
		}

		this.events.onAttempt?.(attempt);

		return true;
	}

	protected failStartedAttempt(token: RequestToken): boolean
	{
		this.settleStart(token);

		if (this.state.isCurrentRequest(token))
		{
			this.reportFailure(CallStatus.Unavailable);
		}

		return false;
	}

	protected startCoordinator(attempt: CallAttempt): boolean
	{
		this.stopCoordinator();
		this.coordinator = this.createCoordinator({
			onStatusCheck: () => this.readStatus(),
		});

		if (this.coordinator.start(attempt) === true)
		{
			return true;
		}

		this.stopCoordinator();

		return false;
	}

	protected stopCoordinator(): void
	{
		this.coordinator?.stop();
		this.coordinator = null;
	}

	/**
	 * A trigger that meets a read still in flight waits for its verdict instead of sending one more.
	 */
	protected readStatus(): Promise<void>
	{
		const attempt = this.state.getCallAttempt();
		if (attempt === null || this.state.isCompleted())
		{
			return Promise.resolve();
		}

		if (this.statusRead !== null && this.statusReadAttempt === attempt)
		{
			return this.statusRead;
		}

		const statusRead: Promise<void> = this.api.readCallStatus(attempt.confirmationCallId).then(
			(result) => this.applyStatus(result.status, attempt),
			(rejection) => this.applyReadFailure(rejection, attempt),
		).then(() => {
			if (this.statusRead === statusRead)
			{
				this.statusRead = null;
				this.statusReadAttempt = null;
			}
		});
		this.statusRead = statusRead;
		this.statusReadAttempt = attempt;

		return statusRead;
	}

	/**
	 * A rejection that carries no verdict of the server keeps the attempt alive: the coordinator reads
	 * the status again on its next trigger, while a retry would cost a new outgoing call.
	 */
	protected applyReadFailure(rejection: unknown, attempt: CallAttempt): void
	{
		if (this.state.getCallAttempt() !== attempt || this.state.isCompleted() || this.isReleased)
		{
			return;
		}

		const status = readAttemptEndingStatus(rejection);

		if (status !== null)
		{
			this.reportFailure(status);
		}
	}

	protected applyStatus(status: CallStatus, attempt: CallAttempt): Promise<void>
	{
		if (this.state.getCallAttempt() !== attempt || this.state.isCompleted())
		{
			return Promise.resolve();
		}

		if (status === CallStatus.Confirmed)
		{
			return this.complete(attempt);
		}

		// A confirmed call still finishes the scenario the user has left, every other verdict belongs
		// to a screen that is no longer theirs.
		if (status !== CallStatus.Pending && !this.isReleased)
		{
			this.reportFailure(status);
		}

		return Promise.resolve();
	}

	/**
	 * Every completion spends one of the server budget, so the triggers of the coordinator that meet a
	 * completion still in flight wait for its answer instead of sending one of their own.
	 */
	protected complete(attempt: CallAttempt): Promise<void>
	{
		if (
			this.state.getCallAttempt() !== attempt
			|| this.completingAttempt === attempt
			|| this.state.isCompleted()
		)
		{
			return Promise.resolve();
		}

		const completion = this.resolveCompletion();
		if (completion === null)
		{
			// The call is confirmed, but the scenario still waits for a value only the user can enter.
			this.awaitedAttempt = attempt;
			this.stopCoordinator();
			if (!this.isReleased)
			{
				this.events.onCompletionPending?.();
			}

			return Promise.resolve();
		}

		this.awaitedAttempt = null;
		this.completingAttempt = attempt;

		return this.api.completeCall({
			...completion,
			confirmationCallId: attempt.confirmationCallId,
		}).then(
			(channel: ConfirmationChannel) => {
				this.settleCompletion(attempt);
				if (this.state.getCallAttempt() !== attempt)
				{
					return;
				}

				if (!this.state.confirm(channel))
				{
					return;
				}

				this.release();
				this.analytics.success?.();
				this.events.onConfirmed?.(channel);
			},
			(rejection: unknown) => {
				this.settleCompletion(attempt);
				this.applyCompletionFailure(rejection, attempt);
			},
		);
	}

	protected settleCompletion(attempt: CallAttempt): void
	{
		if (this.completingAttempt === attempt)
		{
			this.completingAttempt = null;
		}
	}

	/**
	 * Three verdicts of a rejected completion: a demanded captcha keeps the confirmed call and asks
	 * the user for a word over the fresh sid, a verdict of the server ends the attempt, and a
	 * rejection carrying no verdict keeps the attempt with its status triggers restored.
	 */
	protected applyCompletionFailure(rejection: unknown, attempt: CallAttempt): void
	{
		// A retry, another factor taken meanwhile or a released screen owns the answer of a left
		// attempt: there is nothing to report on a screen the user does not see.
		if (this.state.getCallAttempt() !== attempt || this.state.isCompleted() || this.isReleased)
		{
			return;
		}

		const captchaSid = readCaptchaDemand(rejection);

		// A screen with no subscriber for the demand falls through to the ending status instead of
		// waiting for a word nobody can ask for.
		if (captchaSid !== null && Type.isFunction(this.events.onCaptchaDemand))
		{
			if (this.captchaDemands >= MAX_CAPTCHA_DEMANDS)
			{
				this.reportFailure(CallStatus.Unavailable);

				return;
			}

			this.captchaDemands += 1;
			this.awaitedAttempt = attempt;
			this.stopCoordinator();
			this.events.onCaptchaDemand?.(captchaSid);

			return;
		}

		const status = readAttemptEndingStatus(rejection);

		if (status !== null)
		{
			this.reportFailure(status);

			return;
		}

		this.retainAttempt(attempt);
	}

	/**
	 * Restore the status triggers and recheck once after a transient completion failure, even when
	 * the expiry trigger has already been spent. Wait for the current read before sending another.
	 */
	protected async retainAttempt(attempt: CallAttempt): Promise<void>
	{
		this.awaitedAttempt = attempt;

		if (this.coordinator === null && this.startCoordinator(attempt) === false)
		{
			this.reportFailure(CallStatus.Unavailable);

			return;
		}

		if (this.completionRechecks >= MAX_COMPLETION_RECHECKS)
		{
			return;
		}

		this.completionRechecks += 1;
		await this.statusRead;
		if (this.state.getCallAttempt() === attempt && !this.state.isCompleted() && !this.isReleased)
		{
			await this.readStatus();
		}
	}

	/**
	 * An expired window is renewed while the user waits on the call view; a refused renewal ends up
	 * here as a failure of its own and leaves the retry to the user.
	 */
	protected reportFailure(status: CallStatus): void
	{
		this.hasEndedAttempt = true;
		this.analytics.failure?.(status);

		if (status === CallStatus.Expired && this.canRenew())
		{
			this.renew();

			return;
		}

		this.state.dropCallAttempt();
		this.release();
		this.events.onFailure?.(status);
	}
}
