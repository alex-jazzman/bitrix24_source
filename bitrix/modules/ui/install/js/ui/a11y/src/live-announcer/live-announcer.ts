import { Dom, Type } from 'main.core';
import { AccessibilityLogger } from '../accessibility-logger/accessibility-logger';

export type AriaLivePoliteness = 'polite' | 'assertive';

type QueueItem = {
	message: string;
	politeness: AriaLivePoliteness;
};

type AnnouncementPolicy = {
	features?: () => string[];
	allowsFeature?: (feature: string) => boolean;
};

type AnnouncementDocument = Document & {
	ariaNotify?: (message: string, options: { priority: 'normal' | 'high' }) => void;
	permissionsPolicy?: AnnouncementPolicy;
	featurePolicy?: AnnouncementPolicy;
};

export type LiveAnnouncerAnnounceOptions = {
	preserveDuplicates?: boolean;
};

export type LiveAnnouncerOptions = {
	politeness?: AriaLivePoliteness;
	container?: HTMLElement;
	baseDelay?: number;
	charDelay?: number;
	maxDelay?: number;
	maxMessageLength?: number;
};

/**
 * @memberof BX.UI.Accessibility
 */
export class LiveAnnouncer
{
	static #instance: LiveAnnouncer | null = null;

	readonly #el: HTMLElement;
	#queue: Array<QueueItem> = [];
	#currentAnnouncement: QueueItem | null = null;
	#insertTimerId: ReturnType<typeof setTimeout> | null = null;
	#timerId: ReturnType<typeof setTimeout> | null = null;
	#ready: boolean = false;
	#readyFrameId: number | null = null;
	readonly #baseDelay: number = 500;
	readonly #charDelay: number = 30;
	readonly #maxDelay: number = 4000;
	readonly #maxMessageLength: number = 160;

	static enableDebug(): void
	{
		AccessibilityLogger.enable('live-announcer');
	}

	static disableDebug(): void
	{
		AccessibilityLogger.disable('live-announcer');
	}

	static announce(
		message: string,
		politeness: AriaLivePoliteness = 'polite',
		options?: LiveAnnouncerAnnounceOptions,
	): void
	{
		if (!LiveAnnouncer.#instance)
		{
			LiveAnnouncer.#instance = new LiveAnnouncer();
		}

		LiveAnnouncer.#instance.announce(message, politeness, options);
	}

	static destroy(): void
	{
		LiveAnnouncer.#instance?.destroy();
		LiveAnnouncer.#instance = null;
	}

	constructor(options?: LiveAnnouncerOptions)
	{
		const {
			politeness = 'polite',
			container = document.body || document.documentElement,
			baseDelay,
			charDelay,
			maxDelay,
			maxMessageLength,
		} = options ?? {};

		if (Type.isNumber(baseDelay))
		{
			this.#baseDelay = baseDelay as number;
		}

		if (Type.isNumber(charDelay))
		{
			this.#charDelay = charDelay as number;
		}

		if (Type.isNumber(maxDelay))
		{
			this.#maxDelay = maxDelay as number;
		}

		if (Type.isNumber(maxMessageLength))
		{
			this.#maxMessageLength = maxMessageLength as number;
		}

		this.#el = this.#createLiveRegion(politeness);
		Dom.append(this.#el, container);

		// Screen readers (NVDA, VoiceOver, JAWS) need a tick between the live region
		// being inserted into the DOM and the first content mutation — otherwise the
		// first announcement is silently dropped. Hold processing until a frame passes.
		this.#readyFrameId = requestAnimationFrame(() => {
			this.#readyFrameId = null;
			this.#ready = true;
			this.#process();
		});
	}

	announce(
		message: string,
		politeness: AriaLivePoliteness = 'polite',
		options?: LiveAnnouncerAnnounceOptions,
	): void
	{
		const normalized = this.#normalizeMessage(message);
		if (!normalized)
		{
			return;
		}

		AccessibilityLogger.log('live-announcer', `[${politeness}] ${normalized}`);

		const last = this.#queue[this.#queue.length - 1];
		const shouldSkipDuplicate = (
			options?.preserveDuplicates !== true
			&& last
			&& last.message === normalized
			&& last.politeness === politeness
		);

		if (shouldSkipDuplicate)
		{
			return;
		}

		if (politeness === 'assertive')
		{
			const preserveCurrent = (
				options?.preserveDuplicates === true
				&& this.#currentAnnouncement?.message === normalized
				&& this.#currentAnnouncement.politeness === politeness
			);
			if (!preserveCurrent)
			{
				this.#clearPendingAnnouncement();
			}

			this.#queue.unshift({ message: normalized, politeness });
		}
		else
		{
			this.#queue.push({ message: normalized, politeness });
		}

		this.#process();
	}

	destroy(): void
	{
		if (this.#readyFrameId !== null)
		{
			cancelAnimationFrame(this.#readyFrameId);
			this.#readyFrameId = null;
		}

		this.#queue.length = 0;
		this.#clearPendingAnnouncement();

		this.#el.remove();
	}

	#process(): void
	{
		if (!this.#ready || this.#currentAnnouncement !== null || this.#queue.length === 0)
		{
			return;
		}

		const item = this.#queue.shift();
		if (!item)
		{
			return;
		}

		this.#currentAnnouncement = item;
		const { message, politeness } = item;
		const delay = this.#getDelay(message);

		this.#el.setAttribute('aria-live', politeness);
		this.#el.textContent = '';

		this.#insertTimerId = setTimeout(() => {
			this.#insertTimerId = null;
			if (!this.#announceNative(message, politeness))
			{
				this.#el.textContent = message;
			}

			this.#timerId = setTimeout(() => {
				this.#timerId = null;
				this.#currentAnnouncement = null;

				if (this.#queue.length === 0)
				{
					this.#el.textContent = '';
				}

				this.#process();
			}, delay);
		}, 100);
	}

	#announceNative(message: string, politeness: AriaLivePoliteness): boolean
	{
		const ownerDocument = this.#el.ownerDocument as AnnouncementDocument;
		try
		{
			if (!Type.isFunction(ownerDocument.ariaNotify) || !this.#isNativeAllowed(ownerDocument))
			{
				return false;
			}

			ownerDocument.ariaNotify(message, { priority: politeness === 'assertive' ? 'high' : 'normal' });

			return true;
		}
		catch
		{
			return false;
		}
	}

	#isNativeAllowed(ownerDocument: AnnouncementDocument): boolean
	{
		try
		{
			const policy = ownerDocument.permissionsPolicy ?? ownerDocument.featurePolicy;
			if (Type.isFunction(policy?.features) && Type.isFunction(policy?.allowsFeature))
			{
				const features = policy.features();
				if (Type.isArray(features) && features.includes('aria-notify'))
				{
					return policy.allowsFeature('aria-notify') !== false;
				}
			}
		}
		catch
		{
			// Unknown policy introspection must not disable a working native API.
		}

		return true;
	}

	#clearPendingAnnouncement(): void
	{
		this.#currentAnnouncement = null;

		if (this.#insertTimerId !== null)
		{
			clearTimeout(this.#insertTimerId);
			this.#insertTimerId = null;
		}

		if (this.#timerId !== null)
		{
			clearTimeout(this.#timerId);
			this.#timerId = null;
		}

		this.#el.textContent = '';
	}

	#getDelay(message: string): number
	{
		const delay = this.#baseDelay + message.length * this.#charDelay;

		return Math.min(delay, this.#maxDelay);
	}

	#normalizeMessage(message: string): string
	{
		if (!Type.isStringFilled(message))
		{
			return '';
		}

		const text = message.trim();
		if (!text)
		{
			return '';
		}

		if (text.length <= this.#maxMessageLength)
		{
			return text;
		}

		const truncated = text.slice(0, this.#maxMessageLength - 1);
		const trimmedToWord = truncated.replace(/\s+\S*$/, '');

		return `${trimmedToWord || truncated}\u2026`;
	}

	#createLiveRegion(politeness: AriaLivePoliteness): HTMLElement
	{
		const el = document.createElement('div');

		el.setAttribute('aria-live', politeness);
		el.setAttribute('aria-atomic', 'true');
		el.setAttribute('data-a11y-ignore-inert', 'true');

		Dom.style(el, {
			position: 'absolute',
			width: '1px',
			height: '1px',
			margin: '-1px',
			padding: '0',
			overflow: 'hidden',
			clip: 'rect(0 0 0 0)',
			whiteSpace: 'nowrap',
			border: '0',
		});

		return el;
	}
}
