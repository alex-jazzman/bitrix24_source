import { Logger } from 'im.v2.lib.logger';
import { ScrollManager } from 'im.v2.component.dialog.chat';

// at page zoom the scroll comes back fractional: a pixel either way is rounding, not a move of the person
const SCROLL_ROUNDING_PX = 1;

/**
 * A BitrixGPT chat holds its question at the top: markup appearing or growing above the question carries it
 * down, and this manager gives every such shift back by moving the scroll the same way.
 * Mechanic and the seams it uses: im/.ai/knowledge-base/architecture/web-frontend/architecture.md
 */
export class CopilotScrollManager extends ScrollManager
{
	static events = {
		...ScrollManager.events,
		onQuestionRelease: 'onQuestionRelease',
	};

	#bottomSpace: ?HTMLElement = null;
	#questionId: ?(number | string) = null;
	// looked up once and kept: a lookup walks the whole list of messages
	#questionElement: ?HTMLElement = null;
	#lastQuestionTop: ?number = null;
	#messageListResizeObserver: ResizeObserver | null = null;
	#availableScrollHeight: ?number = null;
	#handlingScrollEvent: boolean = false;

	setBottomSpace(element: ?HTMLElement): void
	{
		this.#bottomSpace = element;
	}

	// called before the scroll to the question: with the hold already in place, a scroll to its own
	// number keeps the question instead of letting it go the way a jump to another one does
	holdQuestion(messageId: number | string): void
	{
		this.#questionId = messageId;
		this.#questionElement = null;
		this.#lastQuestionTop = this.#readQuestionTop();
		this.#watchMessageList();
	}

	/**
	 * The place is kept rather than read again: under the new number the question is not drawn yet, and a
	 * place read here would come out empty.
	 */
	updateQuestionId(messageId: number | string): void
	{
		if (!this.#holdsQuestion())
		{
			return;
		}

		this.#questionId = messageId;
		this.#questionElement = null;
	}

	/**
	 * Every ask measures the place of the bottom space and the height of the window - a layout read of the
	 * whole feed - while inside one scroll event nothing but the scroll itself has moved.
	 */
	getAvailableScrollHeight(): number
	{
		if (!this.#handlingScrollEvent)
		{
			return super.getAvailableScrollHeight();
		}

		this.#availableScrollHeight ??= super.getAvailableScrollHeight();

		return this.#availableScrollHeight;
	}

	onRawScroll(): void
	{
		this.#handlingScrollEvent = true;
		try
		{
			super.onRawScroll();
		}
		finally
		{
			this.#handlingScrollEvent = false;
			this.#availableScrollHeight = null;
		}
	}

	getContentScrollHeight(): number
	{
		if (!this.#bottomSpace)
		{
			return super.getContentScrollHeight();
		}

		return this.#bottomSpace.offsetTop;
	}

	keepsItsPosition(): boolean
	{
		return this.#holdsQuestion() || super.keepsItsPosition();
	}

	keepsContentAtBottom(): boolean
	{
		return false;
	}

	onMovedByUser(): void
	{
		if (!this.#holdsQuestion())
		{
			return;
		}

		const questionScroll = this.#readQuestionScroll();
		const questionLeftTheMarkup = questionScroll === null;
		if (questionLeftTheMarkup)
		{
			this.#releaseQuestion();

			return;
		}

		const shift = this.container.scrollTop - questionScroll;
		const isRounding = Math.abs(shift) <= SCROLL_ROUNDING_PX;
		if (isRounding)
		{
			return;
		}

		const movedUp = shift < 0;
		const contentGoesOnBelow = !this.#showsContentEnd(questionScroll);
		if (movedUp || contentGoesOnBelow)
		{
			this.#releaseQuestion();

			return;
		}

		this.adjustScrollBy(-shift);
	}

	scrollToBottom(): void
	{
		this.#releaseQuestion();
		super.scrollToBottom();
	}

	animatedScrollToBottom(): void
	{
		this.#releaseQuestion();
		super.animatedScrollToBottom();
	}

	// a question put at the top comes here with its hold already set, so its own number keeps it
	scrollToMessage(messageId: number, params: { withDateOffset?: boolean, position?: string } = {}): void
	{
		if (!this.#holdsThisQuestion(messageId))
		{
			this.#releaseQuestion();
		}

		super.scrollToMessage(messageId, params);
	}

	animatedScrollToMessage(messageId: number, params: { withDateOffset?: boolean, position?: string } = {}): Promise
	{
		if (!this.#holdsThisQuestion(messageId))
		{
			this.#releaseQuestion();
		}

		return super.animatedScrollToMessage(messageId, params);
	}

	destroy(): void
	{
		this.#forgetQuestion();
		super.destroy();
		this.#bottomSpace = null;
	}

	#holdsQuestion(): boolean
	{
		return this.#questionId !== null;
	}

	#holdsThisQuestion(messageId: number | string): boolean
	{
		return this.#holdsQuestion() && messageId === this.#questionId;
	}

	#releaseQuestion(): void
	{
		if (!this.#holdsQuestion())
		{
			return;
		}

		this.#forgetQuestion();
		this.emit(CopilotScrollManager.events.onQuestionRelease);
	}

	// letting the state go is separate from telling the chat about it, so a closed chat is let go without
	// a word and nothing depends on who is still listening by then
	#forgetQuestion(): void
	{
		this.#unwatchMessageList();
		this.#questionId = null;
		this.#questionElement = null;
		this.#lastQuestionTop = null;
	}

	#keepQuestionInPlace(): void
	{
		const previousTop = this.#lastQuestionTop;
		if (!this.#holdsQuestion() || previousTop === null)
		{
			return;
		}

		const currentTop = this.#readQuestionTop();
		// Doing nothing here is deliberate: the gap covers the frames where the question is missing between
		// its two numbers and comes back by itself, and switching the watch off would forget a live question
		if (currentTop === null)
		{
			return;
		}

		const shift = currentTop - previousTop;
		const questionDidNotMove = shift === 0;
		if (questionDidNotMove)
		{
			return;
		}

		this.adjustScrollBy(shift);
		this.#lastQuestionTop = currentTop;
	}

	#readQuestionScroll(): ?number
	{
		const question = this.#getQuestionElement();

		return question ? this.getScrollPosition(question) : null;
	}

	// Exact, with no allowance of the kind a question about where the scroll stands would make: an allowance
	// would give back a move down that did show the last lines
	#showsContentEnd(scrollTop: number): boolean
	{
		return scrollTop >= this.getAvailableScrollHeight();
	}

	#readQuestionTop(): ?number
	{
		return this.#getQuestionElement()?.offsetTop ?? null;
	}

	#getQuestionElement(): ?HTMLElement
	{
		// A node taken out of the document answers `offsetTop` with a zero instead of nothing, so a kept
		// element has to be dropped the moment it leaves
		// (im/.ai/knowledge-base/notes/detached-node-layout-reading.md)
		if (this.#questionElement && !this.#questionElement.isConnected)
		{
			this.#questionElement = null;
		}

		this.#questionElement ??= this.getDomElementById(this.#questionId);

		return this.#questionElement;
	}

	#watchMessageList(): void
	{
		this.#unwatchMessageList();
		const messageList = this.messageListElement;
		if (!messageList)
		{
			Logger.warn('CopilotScrollManager: no message list from the chat, the question is not kept in place');

			return;
		}

		this.#messageListResizeObserver = new ResizeObserver(() => this.#keepQuestionInPlace());
		this.#messageListResizeObserver.observe(messageList);
	}

	#unwatchMessageList(): void
	{
		this.#messageListResizeObserver?.disconnect();
		this.#messageListResizeObserver = null;
	}
}
