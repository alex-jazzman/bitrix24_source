import { Dom, Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

export type FlowLimitTerminalReason = 'closed' | 'origin-destroyed' | 'failed-before-open';

export type FlowLimitOpeningContext = {
	source?: 'toolbar',
	resolveReturnFocus?: () => HTMLElement | null,
	isOriginAlive?: () => boolean,
	onTerminal?: (result: { reason: FlowLimitTerminalReason }) => void,
};

export type FlowLimitShowOutcome = 'started' | 'unknown' | 'coalesced' | 'busy' | 'incompatible' | 'failed-before-open';

type FocusTrapLike = {
	setRestoreFocus(restore: boolean): void,
};

type SliderLike = {
	getUrl(): string,
	isOpen(): boolean,
	isDestroyed(): boolean,
	setTitle(title: string): void,
	getFocusTrap(): FocusTrapLike,
	getOverlay?: () => HTMLElement | null,
};

type SliderEventLike = {
	getSlider(): SliderLike | null,
	isActionAllowed(): boolean,
};

type ProviderLike = {
	getId(): string,
	getSlider(): SliderLike | null,
	isOpen(): boolean,
};

type PromoterLike = {
	show(): void,
	getProvider(): ProviderLike,
};

type SliderManagerLike = {
	getSlider(url: string): SliderLike | null,
	getLastOpenSlider(): SliderLike | null,
	refineUrl(url: string): string,
	getTopSlider?: () => SliderLike | null,
	getOpenSliders?: () => SliderLike[],
};

export type FlowLimitBridgeOptions = {
	code: string,
	getPromoter: (config: { code: string }) => PromoterLike,
	getSliderManager: () => SliderManagerLike,
	restoreFocus: (element: HTMLElement) => void,
	isFocusable: (element: HTMLElement) => boolean,
	getStatusHost: () => HTMLElement | null,
};

type AttemptState = 'provisional' | 'started' | 'unknown' | 'closing' | 'terminal-pending' | 'finalized';

type Attempt = {
	context: FlowLimitOpeningContext,
	resolveReturnFocus: () => HTMLElement | null,
	handlers: Map<string, (event: SliderEventLike) => void>,
	state: AttemptState,
	started: boolean,
	revoked: boolean,
	binding: boolean,
	slider: SliderLike | null,
	manager: SliderManagerLike | null,
	setState(state: AttemptState): void,
	markStarted(): void,
	revoke(): void,
	setBinding(binding: boolean): void,
	setManager(manager: SliderManagerLike): void,
	bindSlider(slider: SliderLike): void,
};

function createAttemptRecord(
	context: FlowLimitOpeningContext,
	resolveReturnFocus: () => HTMLElement | null,
): Attempt
{
	return {
		context,
		resolveReturnFocus,
		handlers: new Map(),
		state: 'provisional',
		started: false,
		revoked: false,
		binding: false,
		slider: null,
		manager: null,
		setState(state: AttemptState): void
		{
			this.state = state;
		},
		markStarted(): void
		{
			this.started = true;
		},
		revoke(): void
		{
			this.revoked = true;
		},
		setBinding(binding: boolean): void
		{
			this.binding = binding;
		},
		setManager(manager: SliderManagerLike): void
		{
			this.manager = manager;
		},
		bindSlider(slider: SliderLike): void
		{
			this.slider = slider;
		},
	};
}

const EVENT_PREFIX = 'SidePanel.Slider:';
const OPEN_EVENT = `${EVENT_PREFIX}onOpen`;
const CONCRETE_EVENTS = ['onOpenStart', 'onLoad', 'onCloseStart', 'onCloseComplete', 'onDestroy'];

const TITLE_CODE = 'TASKS_FLOW_LIST_LIMIT_ARIA_TITLE';
const OPEN_ERROR_CODE = 'TASKS_FLOW_LIST_LIMIT_OPEN_ERROR';
const BUSY_ERROR_CODE = 'TASKS_FLOW_LIST_LIMIT_BUSY_ERROR';

const STATUS_MESSAGE_CLASS = 'tasks-flow__list-limit-status-message';

/**
 * Opens the feature limit of flows through the shared promoter and owns one attempt at a time:
 * the name of the dialog before its layout, a single terminal after the native cleanup and one guarded return.
 */
export class FlowLimitBridge
{
	#options: FlowLimitBridgeOptions;
	#attempt: Attempt | null = null;
	#statusNode: HTMLElement | null = null;
	#disposed: boolean = false;

	constructor(options: FlowLimitBridgeOptions)
	{
		this.#options = options;
	}

	show(context: FlowLimitOpeningContext = {}): FlowLimitShowOutcome
	{
		if (this.#attempt !== null && this.#attempt.state !== 'finalized')
		{
			return 'coalesced';
		}

		const attempt = this.#createAttempt(Type.isPlainObject(context) ? context : {});
		this.#attempt = attempt;

		if (this.#disposed)
		{
			attempt.revoke();

			return this.#failBeforeOpen(attempt, 'incompatible', null);
		}

		let promoter: PromoterLike | null = null;
		let provider: ProviderLike | null = null;
		let manager: SliderManagerLike | null = null;
		let id = '';
		let known: Set<SliderLike> = new Set();

		try
		{
			promoter = this.#options.getPromoter({ code: this.#options.code });
			provider = Type.isFunction(promoter?.getProvider) ? promoter.getProvider() : null;
			manager = this.#options.getSliderManager();
			if (!this.#isCompatible(promoter, provider, manager))
			{
				return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
			}

			id = manager.refineUrl(provider.getId());
			if (!Type.isStringFilled(id))
			{
				return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
			}

			if (this.#hasSharedRecord(provider, manager, id))
			{
				return this.#failBeforeOpen(attempt, 'busy', BUSY_ERROR_CODE);
			}

			known = this.#collectRecords(provider, manager, id);
		}
		catch
		{
			return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
		}

		attempt.setManager(manager);

		// Only the synchronous stack of this attempt may name and bind the slider it opens.
		const handleOpen = (event: SliderEventLike): void => {
			const slider = Type.isFunction(event?.getSlider) ? event.getSlider() : null;
			if (
				!attempt.binding
				|| attempt.slider !== null
				|| slider === null
				|| known.has(slider)
				|| slider.getUrl() !== id
			)
			{
				return;
			}

			attempt.bindSlider(slider);

			const title = Loc.getMessage(TITLE_CODE);
			if (Type.isStringFilled(title))
			{
				slider.setTitle(title);
			}

			this.#bindConcrete(attempt, slider);
		};

		let thrown = false;
		attempt.setBinding(true);
		EventEmitter.subscribe(OPEN_EVENT, handleOpen, { compatMode: true });

		try
		{
			promoter.show();
		}
		catch
		{
			thrown = true;
		}
		finally
		{
			attempt.setBinding(false);
			EventEmitter.unsubscribe(OPEN_EVENT, handleOpen);
		}

		return this.#settleAfterShow(attempt, provider, manager, id, thrown);
	}

	dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#clearStatus();

		const attempt = this.#attempt;
		if (attempt !== null && attempt.state !== 'finalized')
		{
			// Handlers of a started record stay until its real end, which then reports origin-destroyed.
			attempt.revoke();
		}
	}

	#createAttempt(context: FlowLimitOpeningContext): Attempt
	{
		let resolveReturnFocus = context.resolveReturnFocus;
		if (!Type.isFunction(resolveReturnFocus))
		{
			const active = document.activeElement;
			const captured = active instanceof HTMLElement && active !== document.body ? active : null;
			resolveReturnFocus = (): HTMLElement | null => captured;
		}

		return createAttemptRecord(context, resolveReturnFocus);
	}

	#isCompatible(
		promoter: PromoterLike | null,
		provider: ProviderLike | null,
		manager: SliderManagerLike | null,
	): boolean
	{
		return (
			Type.isObject(promoter)
			&& Type.isFunction(promoter.show)
			&& Type.isObject(provider)
			&& Type.isFunction(provider.getId)
			&& Type.isFunction(provider.getSlider)
			&& Type.isFunction(provider.isOpen)
			&& Type.isObject(manager)
			&& Type.isFunction(manager.getSlider)
			&& Type.isFunction(manager.getLastOpenSlider)
			&& Type.isFunction(manager.refineUrl)
		);
	}

	// A same-id lastOpenSlider is reused by the manager with its old options, so it blocks a show as well.
	#hasSharedRecord(provider: ProviderLike, manager: SliderManagerLike, id: string): boolean
	{
		if (provider.getSlider() || manager.getSlider(id))
		{
			return true;
		}

		const lastOpenSlider = manager.getLastOpenSlider();

		return Boolean(lastOpenSlider) && manager.refineUrl(lastOpenSlider.getUrl()) === id;
	}

	#collectRecords(provider: ProviderLike, manager: SliderManagerLike, id: string): Set<SliderLike>
	{
		const openSliders = Type.isFunction(manager.getOpenSliders) ? manager.getOpenSliders() : [];
		const records = [
			provider.getSlider(),
			manager.getSlider(id),
			manager.getLastOpenSlider(),
			...(Type.isArray(openSliders) ? openSliders : []),
		];

		return new Set(records.filter((record) => Boolean(record)));
	}

	#settleAfterShow(
		attempt: Attempt,
		provider: ProviderLike,
		manager: SliderManagerLike,
		id: string,
		thrown: boolean,
	): FlowLimitShowOutcome
	{
		if (attempt.state === 'terminal-pending' || attempt.state === 'finalized')
		{
			return 'started';
		}

		const slider = attempt.slider;
		if (slider === null)
		{
			return this.#settleWithoutCandidate(attempt, provider, manager, id);
		}

		if (!attempt.started)
		{
			return this.#settleBeforeStart(attempt, slider);
		}

		let consistent = false;
		try
		{
			consistent = provider.getSlider() === slider && (attempt.state === 'closing' || slider.isOpen());
		}
		catch
		{
			consistent = false;
		}

		if (thrown || !consistent)
		{
			if (attempt.state === 'started')
			{
				attempt.setState('unknown');
			}

			return 'unknown';
		}

		return 'started';
	}

	#settleWithoutCandidate(
		attempt: Attempt,
		provider: ProviderLike,
		manager: SliderManagerLike,
		id: string,
	): FlowLimitShowOutcome
	{
		let appeared = true;
		try
		{
			appeared = this.#hasSharedRecord(provider, manager, id);
		}
		catch
		{
			appeared = true;
		}

		if (appeared)
		{
			// A record of the id appeared without the open event of this attempt: it is not proven own.
			attempt.setState('finalized');

			return 'incompatible';
		}

		return this.#failBeforeOpen(attempt, 'failed-before-open', OPEN_ERROR_CODE);
	}

	#settleBeforeStart(attempt: Attempt, slider: SliderLike): FlowLimitShowOutcome
	{
		let isOpen = true;
		try
		{
			isOpen = slider.isOpen();
		}
		catch
		{
			isOpen = true;
		}

		if (!isOpen)
		{
			return this.#failBeforeOpen(attempt, 'failed-before-open', OPEN_ERROR_CODE);
		}

		attempt.markStarted();
		attempt.setState('unknown');

		return 'unknown';
	}

	#failBeforeOpen(attempt: Attempt, outcome: FlowLimitShowOutcome, messageCode: string | null): FlowLimitShowOutcome
	{
		this.#unbindConcrete(attempt);
		attempt.setState('terminal-pending');

		if (!attempt.revoked && messageCode !== null)
		{
			this.#showStatus(messageCode);
		}

		queueMicrotask(() => {
			if (attempt.state === 'finalized')
			{
				return;
			}

			attempt.setState('finalized');
			if (outcome !== 'busy' && !attempt.revoked && this.#isOriginAlive(attempt) && this.#isFocusLost(null))
			{
				this.#restoreFocusTo(attempt);
			}

			this.#notify(attempt, attempt.revoked ? 'origin-destroyed' : 'failed-before-open');
		});

		return outcome;
	}

	#bindConcrete(attempt: Attempt, slider: SliderLike): void
	{
		CONCRETE_EVENTS.forEach((name: string) => {
			const fullName = `${EVENT_PREFIX}${name}`;
			const handler = (event: SliderEventLike): void => {
				const eventSlider = Type.isFunction(event?.getSlider) ? event.getSlider() : null;
				if (eventSlider !== slider || attempt.slider !== slider || attempt.state === 'finalized')
				{
					return;
				}

				this.#handleSliderEvent(attempt, slider, name);
			};

			attempt.handlers.set(fullName, handler);
			EventEmitter.subscribe(slider, fullName, handler, { compatMode: true });
		});
	}

	#unbindConcrete(attempt: Attempt): void
	{
		const slider = attempt.slider;
		if (slider !== null)
		{
			attempt.handlers.forEach((handler, fullName: string) => {
				EventEmitter.unsubscribe(slider, fullName, handler);
			});
		}

		attempt.handlers.clear();
	}

	#handleSliderEvent(attempt: Attempt, slider: SliderLike, name: string): void
	{
		if (name === 'onOpenStart')
		{
			attempt.markStarted();
			if (attempt.state === 'provisional')
			{
				attempt.setState('started');
			}

			if (!attempt.revoked)
			{
				this.#clearStatus();
			}

			return;
		}

		// Slider.close() bails out on a slider that is not open, so its events prove the start even when a listener
		// subscribed before the bridge closed the slider inside onOpenStart.
		if (name === 'onCloseStart')
		{
			attempt.markStarted();
			if (['provisional', 'started', 'unknown'].includes(attempt.state))
			{
				attempt.setState('closing');
			}

			return;
		}

		if (name === 'onCloseComplete')
		{
			attempt.markStarted();
		}
		else if (name !== 'onDestroy')
		{
			return;
		}

		if (!attempt.started || attempt.state === 'terminal-pending')
		{
			return;
		}

		// The native trap restores the focus right after onCloseComplete and on destroy: the bridge returns it once.
		this.#suppressNativeRestore(slider);
		attempt.setState('terminal-pending');
		queueMicrotask(() => this.#finalize(attempt));
	}

	#suppressNativeRestore(slider: SliderLike): void
	{
		try
		{
			if (!slider.isDestroyed())
			{
				slider.getFocusTrap()?.setRestoreFocus(false);
			}
		}
		catch
		{
			// An incompatible trap keeps its own restore; the bridge still returns the focus at most once.
		}
	}

	#finalize(attempt: Attempt): void
	{
		if (attempt.state === 'finalized')
		{
			return;
		}

		attempt.setState('finalized');
		this.#unbindConcrete(attempt);

		const reason = attempt.revoked || !this.#isOriginAlive(attempt) ? 'origin-destroyed' : 'closed';
		if (reason === 'closed' && !this.#hasOtherTopSurface(attempt) && this.#isFocusLost(attempt.slider))
		{
			this.#restoreFocusTo(attempt);
		}

		this.#notify(attempt, reason);
	}

	#isOriginAlive(attempt: Attempt): boolean
	{
		const isOriginAlive = attempt.context.isOriginAlive;
		if (!Type.isFunction(isOriginAlive))
		{
			return true;
		}

		try
		{
			return isOriginAlive() === true;
		}
		catch
		{
			return false;
		}
	}

	#hasOtherTopSurface(attempt: Attempt): boolean
	{
		try
		{
			const topSlider = Type.isFunction(attempt.manager?.getTopSlider) ? attempt.manager.getTopSlider() : null;

			return Boolean(topSlider) && topSlider !== attempt.slider;
		}
		catch
		{
			return true;
		}
	}

	// A focus the user moved to another live control is left alone.
	#isFocusLost(slider: SliderLike | null): boolean
	{
		const active = document.activeElement;
		if (!active || active === document.body || active === document.documentElement || !active.isConnected)
		{
			return true;
		}

		const overlay = slider && Type.isFunction(slider.getOverlay) ? slider.getOverlay() : null;

		return Type.isElementNode(overlay) && overlay.contains(active);
	}

	#restoreFocusTo(attempt: Attempt): void
	{
		let target = null;
		try
		{
			target = attempt.resolveReturnFocus();
		}
		catch
		{
			target = null;
		}

		if (this.#isReturnTarget(target))
		{
			this.#options.restoreFocus(target);
		}
	}

	#isReturnTarget(target: HTMLElement | null): boolean
	{
		return (
			Type.isElementNode(target)
			&& target.isConnected
			&& !target.matches(':disabled')
			&& target.closest('[inert]') === null
			&& target.getClientRects().length > 0
			&& this.#options.isFocusable(target) === true
		);
	}

	#notify(attempt: Attempt, reason: FlowLimitTerminalReason): void
	{
		if (Type.isFunction(attempt.context.onTerminal))
		{
			attempt.context.onTerminal({ reason });
		}
	}

	#showStatus(code: string): void
	{
		this.#clearStatus();

		const host = this.#options.getStatusHost();
		const text = Loc.getMessage(code);
		if (!Type.isElementNode(host) || !Type.isStringFilled(text))
		{
			return;
		}

		const node = document.createElement('div');
		node.className = STATUS_MESSAGE_CLASS;
		node.setAttribute('role', 'alert');
		node.textContent = text;

		Dom.append(node, host);
		this.#statusNode = node;
	}

	#clearStatus(): void
	{
		if (this.#statusNode !== null)
		{
			Dom.remove(this.#statusNode);
			this.#statusNode = null;
		}
	}
}
