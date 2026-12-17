/* eslint-disable */
type ConfirmationChannel = (typeof BX.Intranet.PhoneConfirmation.ConfirmationChannel)[keyof typeof BX.Intranet.PhoneConfirmation.ConfirmationChannel];

type CallAttempt = {
	confirmationCallId: string;
	providerPhoneNumber: string;
	expiresAt: number;
	socketConfig: NetworkSocketConfig;
};

type NetworkSocketConfig = {
	url: string;
	jsonRpc: boolean;
};

type RequestToken = {
	epoch: number;
	phoneRevision: number;
	channelRevision: number;
};

type ConfirmationScenario = (typeof BX.Intranet.PhoneConfirmation.ConfirmationScenario)[keyof typeof BX.Intranet.PhoneConfirmation.ConfirmationScenario];

type PhoneConfirmationApiOptions = {
	signedUserId?: string;
};

type CallStatusResult = {
	status: BX.Intranet.PhoneConfirmation.CallStatus;
	reason: string | null;
};

type CallStatus = (typeof BX.Intranet.PhoneConfirmation.CallStatus)[keyof typeof BX.Intranet.PhoneConfirmation.CallStatus];

type CompletionRequest = {
	confirmationCallId: string;
	flowId?: string | null;
	rememberDevice?: boolean;
	captchaWord?: string;
	captchaSid?: string;
};

type CallErrorCode = (typeof BX.Intranet.PhoneConfirmation.CallErrorCode)[keyof typeof BX.Intranet.PhoneConfirmation.CallErrorCode];

type CallFailure = Error & {
	code: BX.Intranet.PhoneConfirmation.CallErrorCode;
	captchaSid: string | null;
};

type StatusCoordinatorOptions = {
	onStatusCheck: (reason: BX.Intranet.PhoneConfirmation.StatusCheckReason) => void;
	getCurrentTime?: () => number;
};

type StatusCheckReason = (typeof BX.Intranet.PhoneConfirmation.StatusCheckReason)[keyof typeof BX.Intranet.PhoneConfirmation.StatusCheckReason];

type CallRuntimeApi = {
	startCall: (phoneNumber: string) => Promise<CallAttempt>;
	readCallStatus: (confirmationCallId: string) => Promise<CallStatusResult>;
	completeCall: (request: CompletionRequest) => Promise<BX.Intranet.PhoneConfirmation.ConfirmationChannel>;
};

type CallCoordinator = {
	start: (attempt: CallAttempt) => boolean;
	stop: () => void;
};

/**
 * The two screens name the same events and send them through transports of their own, so the
 * runtime owns the call and the screen owns the delivery.
 */
type CallRuntimeAnalytics = {
	switchToSms?: () => void;
	success?: () => void;
	failure?: (status: BX.Intranet.PhoneConfirmation.CallStatus) => void;
};

type CallRuntimeEvents = {
	onAttempt?: (attempt: CallAttempt) => void;
	onFailure?: (status: BX.Intranet.PhoneConfirmation.CallStatus) => void;
	onConfirmed?: (channel: BX.Intranet.PhoneConfirmation.ConfirmationChannel) => void;
	onCompletionPending?: () => void;
	onCaptchaDemand?: (captchaSid: string) => void;
	onRenewal?: () => void;
};

type CallRuntimeOptions = {
	api: CallRuntimeApi;
	state?: BX.Intranet.PhoneConfirmation.PhoneConfirmationState;
	createCoordinator?: (options: StatusCoordinatorOptions) => CallCoordinator;
	analytics?: CallRuntimeAnalytics;
	resolveCompletion?: () => Partial<CompletionRequest> | null;
};

declare namespace BX.Intranet.PhoneConfirmation {
	const getRemainingSecondsFromNow: (expiresAt: number) => number;

	const formatRemainingTime: (seconds: number) => string;

	/**
	 * The absolute deadline is the source of truth; the interval is a fallback for a response that
	 * still carries the legacy field only.
	 */
	const resolveResendAt: (resendAt: unknown, legacyIntervalInSeconds: unknown) => number | null;

	const buildCallLink: (providerPhoneNumber: string) => string;

	/**
	 * Scenario state shared by the call and the SMS views. A terminal status freezes it: a confirmed
	 * factor must not be reopened by a response of an attempt that was still in flight.
	 */
	class PhoneConfirmationState {
		getPhoneNumber(): string;
		getPhoneRevision(): number;
		getChannel(): ConfirmationChannel;
		getCallAttempt(): CallAttempt | null;
		getSmsResendAt(): number | null;
		getSmsSendError(): string | null;
		wasSmsSent(): boolean;
		getTerminalStatus(): ConfirmationChannel | null;
		isCompleted(): boolean;
		setPhoneNumber(phoneNumber: string): void;
		openRequest(): RequestToken;
		isCurrentRequest(token: RequestToken): boolean;
		applyCallAttempt(attempt: CallAttempt, token: RequestToken): boolean;
		dropCallAttempt(): void;
		/**
		 * The attempt outlives the view it was started from, so a late call success still finishes the
		 * scenario the user switched away from.
		 */
		switchToSms(): void;
		selectCall(): void;
		/**
		 * Returning to the call view can only continue an attempt that is still live.
		 */
		switchToCall(): boolean;
		markSmsSent(smsResendAt?: number | null): void;
		markSmsSendFailed(message: string): void;
		setSmsResendAt(smsResendAt: number | null): void;
		confirm(channel: ConfirmationChannel): boolean;
	}

	const ConfirmationChannel: Readonly<{
		Call: "call";
		Sms: "sms";
	}>;

	class PhoneConfirmationApi {
		constructor(scenario: ConfirmationScenario, options?: PhoneConfirmationApiOptions);
		startCall(phoneNumber?: string): Promise<CallAttempt>;
		readCallStatus(confirmationCallId: string): Promise<CallStatusResult>;
		completeCall(request: CompletionRequest): Promise<ConfirmationChannel>;
	}

	const ConfirmationScenario: Readonly<{
		Setup: "setup";
		Login: "login";
	}>;

	const CallStatus: Readonly<{
		Pending: "pending";
		Confirmed: "confirmed";
		Expired: "expired";
		Unavailable: "unavailable";
	}>;

	const CallErrorCode: Readonly<{
		Unknown: "unknown";
		Unavailable: "unavailable";
		InvalidRequest: "invalid_request";
		Forbidden: "forbidden";
		Expired: "expired";
		StaleAttempt: "stale_attempt";
		CompletionFailed: "completion_failed";
	}>;

	const createCallFailure: (code: CallErrorCode, captchaSid?: string | null) => CallFailure;

	/** Polls the authoritative call status while the confirmation screen is active. */
	class StatusCoordinator {
		constructor(options: StatusCoordinatorOptions);
		isActive(): boolean;
		start(attempt: CallAttempt): boolean;
		stop(): void;
	}

	const StatusCheckReason: Readonly<{
		StatusPoll: "statusPoll";
		VisibilityChange: "visibilityChange";
		ExpiryBoundary: "expiryBoundary";
	}>;

	/**
	 * Lifecycle of a confirmation call, shared by the login form and the phone setup popup: it starts an
	 * attempt, reads the status behind every trigger of the pull coordinator and asks the server to
	 * finish the factor. The client never receives the one time code, so a confirmed call is finished by
	 * the server action only. A screen brings its api, its analytics and the value the completion waits
	 * for; the runtime owns no markup and reaches the screen through the events.
	 */
	class CallRuntime {
		protected state: PhoneConfirmationState;
		protected api: CallRuntimeApi;
		protected createCoordinator: (options: StatusCoordinatorOptions) => CallCoordinator;
		protected analytics: CallRuntimeAnalytics;
		protected resolveCompletion: () => Partial<CompletionRequest> | null;
		protected coordinator: CallCoordinator | null;
		protected events: CallRuntimeEvents;
		protected statusRead: Promise<void> | null;
		protected statusReadAttempt: CallAttempt | null;
		protected completingAttempt: CallAttempt | null;
		protected isReleased: boolean;
		protected awaitedAttempt: CallAttempt | null;
		protected captchaDemands: number;
		protected hasEndedAttempt: boolean;
		protected autoRenewals: number;
		protected completionRechecks: number;
		protected startToken: RequestToken | null;
		protected deadlineAttempt: CallAttempt | null;
		constructor(options: CallRuntimeOptions);
		setEvents(events: CallRuntimeEvents): void;
		getState(): PhoneConfirmationState;
		/**
		 * A return to the call view must continue the attempt the user left behind instead of asking the
		 * server for a new service number. An attempt that has ended keeps its retry on the view, so the
		 * return never spends a new call of the shared budget on its own.
		 */
		ensureStarted(): Promise<boolean>;
		/**
		 * A start the user asked for opens a new chain of automatic renewals.
		 */
		start(): Promise<boolean>;
		/**
		 * An explicit choice of the call among the factors is a new decision of the user: an attempt that
		 * has ended no longer holds the next one back. A live attempt goes on and takes the channel back.
		 */
		chooseCall(): boolean;
		/**
		 * The view has reached the deadline of the attempt it shows. While the runtime may renew the
		 * attempt on its own, it takes the expiry over and the view waits for a new number instead of
		 * showing a verdict the renewal replaces a moment later. The server still decides: an attempt it
		 * keeps alive comes back to the view once, and its next deadline is left to the view.
		 */
		reachDeadline(): boolean;
		switchToSms(): void;
		switchToCall(): boolean;
		confirmBySms(): void;
		/**
		 * Finishes a call the user has already confirmed, once the value the completion was waiting for
		 * is available.
		 */
		resumeCompletion(): Promise<void>;
		release(): void;
		/**
		 * A released attempt has no status triggers left, so the return restores them and reads the
		 * status the user could have confirmed meanwhile.
		 */
		protected resumeAttempt(attempt: CallAttempt): boolean;
		protected launchAttempt(): Promise<boolean>;
		/**
		 * A verdict that leaves the attempt alive hands it back to the view, which has already hidden it.
		 */
		protected readDeadlineVerdict(attempt: CallAttempt): Promise<void>;
		protected settleStart(token: RequestToken): void;
		protected isStarting(): boolean;
		/**
		 * A renewal waits for the user on the call view only: a tab nobody looks at or another channel
		 * would spend the budget of the server on a number nobody dials.
		 */
		protected canRenew(): boolean;
		protected renew(): void;
		protected applyStartedAttempt(attempt: CallAttempt, token: RequestToken): boolean;
		protected failStartedAttempt(token: RequestToken): boolean;
		protected startCoordinator(attempt: CallAttempt): boolean;
		protected stopCoordinator(): void;
		/**
		 * A trigger that meets a read still in flight waits for its verdict instead of sending one more.
		 */
		protected readStatus(): Promise<void>;
		/**
		 * A rejection that carries no verdict of the server keeps the attempt alive: the coordinator reads
		 * the status again on its next trigger, while a retry would cost a new outgoing call.
		 */
		protected applyReadFailure(rejection: unknown, attempt: CallAttempt): void;
		protected applyStatus(status: CallStatus, attempt: CallAttempt): Promise<void>;
		/**
		 * Every completion spends one of the server budget, so the triggers of the coordinator that meet a
		 * completion still in flight wait for its answer instead of sending one of their own.
		 */
		protected complete(attempt: CallAttempt): Promise<void>;
		protected settleCompletion(attempt: CallAttempt): void;
		/**
		 * Three verdicts of a rejected completion: a demanded captcha keeps the confirmed call and asks
		 * the user for a word over the fresh sid, a verdict of the server ends the attempt, and a
		 * rejection carrying no verdict keeps the attempt with its status triggers restored.
		 */
		protected applyCompletionFailure(rejection: unknown, attempt: CallAttempt): void;
		/**
		 * Restore the status triggers and recheck once after a transient completion failure, even when
		 * the expiry trigger has already been spent. Wait for the current read before sending another.
		 */
		protected retainAttempt(attempt: CallAttempt): Promise<void>;
		/**
		 * An expired window is renewed while the user waits on the call view; a refused renewal ends up
		 * here as a failure of its own and leaves the retry to the user.
		 */
		protected reportFailure(status: CallStatus): void;
	}
}
