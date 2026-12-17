import { EventEmitter } from 'main.core.events';

import { Logger } from 'im.v2.lib.logger';
import { Animation, type AnimationHandle } from 'im.v2.lib.animation';

import { ProgrammaticScrollPosition } from './programmatic-scroll-position';

const EVENT_NAMESPACE = 'BX.Messenger.v2.Dialog.ScrollManager';

const BOTTOM_POSITION_THRESHOLD = 40;

export class ScrollManager extends EventEmitter
{
	container: HTMLElement;
	messageListElement: ?HTMLElement = null;
	isScrolling: boolean = false;
	currentScroll: number = 0;
	lastScroll: number = 0;
	chatIsScrolledUp: boolean = false;
	scrollButtonClicked: boolean = false;
	startScrollNeeded: boolean = true;

	#resizeObserver: ResizeObserver | null = null;
	#lastContainerHeight: number = 0;

	#activeAnimation: AnimationHandle | null = null;
	#resolveActiveScroll: (() => void) | null = null;
	#animatingToBottom: boolean = false;
	#programmaticPosition: ProgrammaticScrollPosition | null = null;
	#clearScrollFlagFrameId: number | null = null;

	// The resize cannot be asked for this instead - by then the window is already shorter, and a shrink of
	// a couple of dozen pixels turns the answer over
	// (im/.ai/knowledge-base/architecture/web-frontend/architecture.md)
	#wasAtContentBottom: boolean = false;

	static events = {
		onScrollTriggerUp: 'onScrollTriggerUp',
		onScrollTriggerDown: 'onScrollTriggerDown',
		onScrollThresholdPass: 'onScrollThresholdPass',
	};

	static scrollPosition = {
		messageTop: 'messageTop',
		messageBottom: 'messageBottom',
		messageCenter: 'messageCenter',
	};

	static FLOATING_DATE_OFFSET = 52;

	constructor(): ScrollManager
	{
		super();
		this.setEventNamespace(EVENT_NAMESPACE);
	}

	setContainer(container: HTMLElement)
	{
		this.container = container;
		this.#programmaticPosition = new ProgrammaticScrollPosition(container, this.#markWasAtContentBottom);
	}

	setMessageListElement(element: ?HTMLElement): void
	{
		this.messageListElement = element;
	}

	getContentScrollHeight(): number
	{
		return this.container.scrollHeight;
	}

	// Not clamped at zero: content shorter than the window answers with a negative number, and the
	// correction after a history addition takes the difference of two answers.
	getAvailableScrollHeight(): number
	{
		return this.getContentScrollHeight() - this.container.clientHeight;
	}

	observeResize()
	{
		if (this.#resizeObserver || !this.container)
		{
			return;
		}

		this.#lastContainerHeight = this.container.clientHeight;
		this.#resizeObserver = new ResizeObserver(this.#handleContainerResize);
		this.#resizeObserver.observe(this.container);
	}

	// An empty scrollable area of its own instead of the chat's: whatever comes back after the chat
	// closed reads zeroes and moves nothing, and no reader has to ask whether there is one at all.
	destroy()
	{
		this.cancelAnimatedScroll();
		if (this.#clearScrollFlagFrameId !== null)
		{
			cancelAnimationFrame(this.#clearScrollFlagFrameId);
			this.#clearScrollFlagFrameId = null;
		}
		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		this.setContainer(document.createElement('div'));
		this.setMessageListElement(null);
		this.#wasAtContentBottom = false;
	}

	#handleContainerResize = (): void => {
		const newHeight = this.container.clientHeight;
		const heightDecreased = newHeight < this.#lastContainerHeight;
		this.#lastContainerHeight = newHeight;

		if (!heightDecreased || !this.#shouldStickToBottomOnResize())
		{
			return;
		}

		this.scrollToBottom();
	};

	// Whatever shrank the window, the feed follows the end of the conversation if, and only if, it stood at
	// that end. A chat with a scroll of its own answers for the position it holds, and that answer is first.
	#shouldStickToBottomOnResize(): boolean
	{
		return this.#wasAtContentBottom && !this.keepsItsPosition();
	}

	#markWasAtContentBottom = (): void => {
		this.#wasAtContentBottom = this.isAtContentBottom();
	};

	onScroll(event: Event)
	{
		if (!event.target)
		{
			return;
		}

		this.currentScroll = event.target.scrollTop;
		const isScrollingDown = this.lastScroll < this.currentScroll;
		const isScrollingUp = !isScrollingDown;

		if (!this.isScrolling)
		{
			if (isScrollingUp)
			{
				this.scrollButtonClicked = false;
			}

			const SCROLLING_THRESHOLD = 1500;
			const leftSpaceBottom = this.#distanceToContentBottom();
			if (isScrollingDown && this.isStartScrollCompleted() && leftSpaceBottom < SCROLLING_THRESHOLD)
			{
				this.emit(ScrollManager.events.onScrollTriggerDown);
			}
			else if (isScrollingUp && this.currentScroll <= SCROLLING_THRESHOLD)
			{
				this.emit(ScrollManager.events.onScrollTriggerUp);
			}
		}

		this.lastScroll = this.currentScroll;

		this.checkIfChatIsScrolledUp();
	}

	// Called straight from the container's scroll event, before the debounced onScroll: the
	// programmatic-scroll flag lives one animation frame, and by the time the debounced handler
	// runs it is long cleared, so a move the manager made itself would read as a user gesture.
	onRawScroll(): void
	{
		const movedByOthers = this.#cancelAnimationIfMovedByOthers();

		// a position the manager did not write is by definition not its own movement, and the
		// cancel above keeps the programmatic flag up until the next frame
		const movedByUser = movedByOthers || !this.isProgrammaticScroll();
		if (movedByUser)
		{
			// the feed is where somebody else put it, and this is the last word on where it stands until it
			// is moved again; a scroll event of the manager's own write is not asked, see the field above
			this.#markWasAtContentBottom();
			this.onMovedByUser();
		}
	}

	onMovedByUser(): void
	{}

	isProgrammaticScroll(): boolean
	{
		return this.isScrolling;
	}

	checkIfChatIsScrolledUp()
	{
		const SCROLLED_UP_THRESHOLD = 400;

		const availableScrollHeight = this.getAvailableScrollHeight();
		const newFlag = this.currentScroll + SCROLLED_UP_THRESHOLD < availableScrollHeight;
		if (newFlag !== this.chatIsScrolledUp)
		{
			this.emit(ScrollManager.events.onScrollThresholdPass, newFlag);
		}
		this.chatIsScrolledUp = newFlag;
	}

	scrollToBottom()
	{
		Logger.warn('Dialog: ScrollManager: scroll to bottom');
		this.forceScrollTo(this.getAvailableScrollHeight());
	}

	animatedScrollToBottom()
	{
		Logger.warn('Dialog: ScrollManager: animated scroll to bottom');
		this.animatedScrollTo(this.getAvailableScrollHeight(), { toBottom: true });
	}

	scrollToMessage(messageId: number, params: { withDateOffset?: boolean, position?: string } = {})
	{
		Logger.warn('Dialog: ScrollManager: scroll to message - ', messageId);
		const element = this.getDomElementById(messageId);
		if (!element)
		{
			Logger.warn('Dialog: ScrollManager: message not found - ', messageId);

			return;
		}

		const scrollPosition = this.getScrollPosition(element, params);
		this.forceScrollTo(scrollPosition);
	}

	setStartScrollNeeded(flag: boolean): void
	{
		this.startScrollNeeded = flag;
		if (!flag)
		{
			// Nobody writes the position when the start scroll moves nothing, so without a reading here the
			// feed would answer "I was not at the end" for the rest of its life
			this.#markWasAtContentBottom();
		}
	}

	isStartScrollCompleted(): boolean
	{
		if (!this.startScrollNeeded)
		{
			return true;
		}

		return this.lastScroll > 0;
	}

	animatedScrollToMessage(messageId: number, params: { withDateOffset?: boolean, position?: string } = {}): Promise
	{
		Logger.warn('Dialog: ScrollManager: animated scroll to message - ', messageId);
		const element = this.getDomElementById(messageId);
		if (!element)
		{
			Logger.warn('Dialog: ScrollManager: message not found - ', messageId);

			return Promise.resolve();
		}

		const scrollPosition = this.getScrollPosition(element, params);

		return this.animatedScrollTo(scrollPosition);
	}

	forceScrollTo(position: number)
	{
		Logger.warn('Dialog: ScrollManager: Force scroll to - ', position);
		this.cancelAnimatedScroll();
		this.#markProgrammaticScrollStart();
		this.container.scroll({ top: position, behavior: 'instant' });
		this.#markWasAtContentBottom();
		this.#markProgrammaticScrollEnd();
	}

	// Programmatic relative scroll: shift scrollTop by delta under the programmatic-scroll flag, so the
	// resulting scroll event is not misread as a user gesture (mirrors forceScrollTo's flag handling).
	adjustScrollBy(delta: number)
	{
		this.#markProgrammaticScrollStart();
		this.container.scrollTop += delta;
		this.#markWasAtContentBottom();
		this.#markProgrammaticScrollEnd();
	}

	adjustScrollOnHistoryAddition(oldAvailableScrollHeight: number)
	{
		Logger.warn('Dialog: ScrollManager: Adjusting scroll after history addition');
		const newScrollPosition = this.container.scrollTop + this.getAvailableScrollHeight() - oldAvailableScrollHeight;
		this.forceScrollTo(newScrollPosition);
	}

	animatedScrollTo(position: number, { toBottom = false }: { toBottom?: boolean } = {}): Promise
	{
		Logger.warn('Dialog: ScrollManager: Animated scroll to - ', position);
		this.cancelAnimatedScroll();

		if (this.prefersReducedMotion())
		{
			this.forceScrollTo(position);

			return Promise.resolve();
		}

		return new Promise((resolve) => {
			this.#markProgrammaticScrollStart();
			this.#animatingToBottom = toBottom;
			this.#resolveActiveScroll = resolve;
			this.#activeAnimation = Animation.start({
				start: this.container.scrollTop,
				end: position,
				element: this.#programmaticPosition,
				elementProperty: 'scrollTop',
				callback: () => {
					this.checkIfChatIsScrolledUp();
					this.#finalizeScrollAnimation();
				},
			});
		});
	}

	cancelAnimatedScroll()
	{
		if (!this.#activeAnimation)
		{
			return;
		}

		this.#activeAnimation.cancel();
		this.#finalizeScrollAnimation();
	}

	// The cause of an outside move does not matter - the manager stops leading and lets geometry
	// decide again.
	#cancelAnimationIfMovedByOthers(): boolean
	{
		if (!this.#animatingToBottom || !this.#programmaticPosition.wasMovedByOthers())
		{
			return false;
		}

		Logger.warn('Dialog: ScrollManager: the feed was moved from outside, stopping the animated scroll');
		this.cancelAnimatedScroll();

		return true;
	}

	#finalizeScrollAnimation(): void
	{
		const resolve = this.#resolveActiveScroll;
		this.#activeAnimation = null;
		this.#resolveActiveScroll = null;
		this.#animatingToBottom = false;
		this.#programmaticPosition.forget();
		this.#markProgrammaticScrollEnd();
		resolve?.();
	}

	#markProgrammaticScrollStart(): void
	{
		if (this.#clearScrollFlagFrameId !== null)
		{
			cancelAnimationFrame(this.#clearScrollFlagFrameId);
			this.#clearScrollFlagFrameId = null;
		}
		this.isScrolling = true;
	}

	#markProgrammaticScrollEnd(): void
	{
		if (this.#clearScrollFlagFrameId !== null)
		{
			cancelAnimationFrame(this.#clearScrollFlagFrameId);
		}

		this.#clearScrollFlagFrameId = requestAnimationFrame(() => {
			this.#clearScrollFlagFrameId = null;
			this.isScrolling = false;
		});
	}

	prefersReducedMotion(): boolean
	{
		return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
	}

	isAtTheTop(): boolean
	{
		return this.container.scrollTop === 0;
	}

	isAtOrBelowContentBottom(): boolean
	{
		return this.#distanceToContentBottom() < BOTTOM_POSITION_THRESHOLD;
	}

	isAtContentBottom(): boolean
	{
		return Math.abs(this.#distanceToContentBottom()) < BOTTOM_POSITION_THRESHOLD;
	}

	// A running animation to the bottom counts as being there: a block landing mid-flight retargets
	// it instead of being dropped for the distance the animation has not covered yet.
	shouldFollowNewContent(): boolean
	{
		if (this.keepsItsPosition())
		{
			return false;
		}

		return this.#animatingToBottom || this.isAtContentBottom();
	}

	// Does the chat hold a position that new content must not drag it off? An ordinary chat holds none,
	// geometry alone decides where it stands.
	keepsItsPosition(): boolean
	{
		return false;
	}

	keepsContentAtBottom(): boolean
	{
		return true;
	}

	#distanceToContentBottom(): number
	{
		return this.getAvailableScrollHeight() - this.container.scrollTop;
	}

	getDomElementById(id: number | string): ?HTMLElement
	{
		return this.container.querySelector(`[data-id="${id}"]`);
	}

	getScrollPosition(element: HTMLElement, params: { withDateOffset?: boolean, position?: string } = {}): number
	{
		const MESSAGE_BOTTOM_OFFSET = 100;

		const { withDateOffset = true, position = ScrollManager.scrollPosition.messageTop } = params;
		const offset = withDateOffset ? -ScrollManager.FLOATING_DATE_OFFSET : -10;

		let scrollPosition = element.offsetTop + offset;
		if (position === ScrollManager.scrollPosition.messageBottom)
		{
			scrollPosition += element.clientHeight - MESSAGE_BOTTOM_OFFSET;
		}
		else if (position === ScrollManager.scrollPosition.messageCenter
			&& this.container.clientHeight > element.clientHeight
		)
		{
			scrollPosition = scrollPosition - (this.container.clientHeight / 2) + (element.clientHeight / 2);
		}

		return scrollPosition;
	}
}
