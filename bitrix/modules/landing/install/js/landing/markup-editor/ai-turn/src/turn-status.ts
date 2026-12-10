import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Center } from 'ui.notification';
import 'ui.buttons';
import 'ui.design-tokens';

import { type TurnView } from './turn-controller';

import './turn-status.css';

export type TurnStatusOptions = {
	root: Document,
	notify?: (text: string) => void,
	announce?: (text: string) => void,
};

const HISTORY_SELECTOR = '.landing-ui-panel-top-history';
const UNDO_SELECTOR = '.landing-ui-panel-top-history-undo';
const FRAME_SELECTOR = '#landing-view-frame';

const orEmpty = (text: string | null | undefined): string => text ?? '';

const notifyCenter = (text: string): void => {
	if (Type.isStringFilled(text))
	{
		// the content of a notification is html
		Center.notify({ content: Text.encode(text) });
	}
};

const announceLive = (text: string): void => {
	if (Type.isStringFilled(text))
	{
		LiveAnnouncer.announce(text, 'polite');
	}
};

// The control takes the focus by the keyboard: it is enabled, in the tab order and rendered.
const isFocusable = (control: HTMLElement | null): boolean => {
	if (control === null)
	{
		return false;
	}

	const tabIndex = control.getAttribute('tabindex');

	return !(control as HTMLButtonElement).disabled
		&& control.closest('.landing-ui-disabled') === null
		&& (tabIndex === null || Number.parseInt(tabIndex, 10) >= 0)
		&& control.getClientRects().length > 0;
};

/**
 * Shows the Marta turn in the header of the Sites editor: a caption after the undo and redo buttons
 * and, when Marta does not answer, the button that takes the lock off the retouch editor.
 */
export class TurnStatus implements TurnView
{
	#root: Document;
	#notify: (text: string) => void;
	#announce: (text: string) => void;
	#element: HTMLElement | null = null;
	#caption: HTMLElement | null = null;
	#button: HTMLButtonElement | null = null;
	#onUnlock: (() => void) | null = null;

	constructor(options: TurnStatusOptions)
	{
		this.#root = options.root;
		this.#notify = options.notify ?? notifyCenter;
		this.#announce = options.announce ?? announceLive;
	}

	showActive(): void
	{
		this.#show(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_ACTIVE')), null);
	}

	showApplied(): void
	{
		this.#show(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_APPLIED')), null);
	}

	showStalled(onUnlock: () => void): void
	{
		this.#show(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_STALLED')), onUnlock);
	}

	hide(): void
	{
		this.#removeButton();
		this.#releaseFocus(this.#element);
		Dom.remove(this.#element);
		this.#element = null;
		this.#caption = null;
	}

	notify(text: string): void
	{
		this.#notify(text);
	}

	announce(text: string): void
	{
		this.#announce(text);
	}

	setHistoryLock(locked: boolean): void
	{
		try
		{
			const top = (this.#root.defaultView as { BX?: any } | null)?.BX?.Landing?.UI?.Panel?.Top;
			if (Type.isFunction(top?.setHistoryLock))
			{
				top.setHistoryLock(locked);
			}
		}
		catch
		{
			// the header of Sites is not there: nothing to lock
		}
	}

	#show(caption: string, onUnlock: (() => void) | null): void
	{
		if (!this.#mount() || this.#caption === null)
		{
			return;
		}

		// the caption is not a live region: a region inserted together with its text is not read out
		if (this.#caption.textContent !== caption)
		{
			this.#caption.textContent = caption;
			this.#announce(caption);
		}

		if (onUnlock === null)
		{
			this.#removeButton();

			return;
		}

		this.#onUnlock = onUnlock;
		if (this.#button === null)
		{
			this.#button = Tag.render`
				<button
					type="button"
					class="ui-btn ui-btn-xs ui-btn-light-border landing-markup-ai-turn-status__button"
					data-testid="landing-markup-ai-turn-status-unlock-btn"
				></button>
			` as HTMLButtonElement;
			this.#button.textContent = orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_UNLOCK'));
			Event.bind(this.#button, 'click', this.#handleUnlock);
			Dom.append(this.#button, this.#element);
		}
	}

	// The element lives right after the undo and redo buttons; without them this is not the header of Sites.
	#mount(): boolean
	{
		if (this.#element !== null && this.#element.isConnected)
		{
			return true;
		}

		this.hide();
		const history = this.#root.querySelector<HTMLElement>(HISTORY_SELECTOR);
		if (history === null)
		{
			return false;
		}

		this.#caption = Tag.render`
			<span
				class="landing-markup-ai-turn-status__caption"
				data-testid="landing-markup-ai-turn-status-caption"
			></span>
		`;
		this.#element = Tag.render`
			<div class="landing-markup-ai-turn-status" data-testid="landing-markup-ai-turn-status">
				${this.#caption}
			</div>
		`;
		Dom.insertAfter(this.#element, history);

		return true;
	}

	#removeButton(): void
	{
		this.#onUnlock = null;
		if (this.#button !== null)
		{
			this.#releaseFocus(this.#button);
			Event.unbind(this.#button, 'click', this.#handleUnlock);
			Dom.remove(this.#button);
			this.#button = null;
		}
	}

	// A removed element hands the focus to <body> and the next Tab restarts the walk of the document:
	// the focus goes to the undo button of the header, or to the preview when undo is off.
	#releaseFocus(container: HTMLElement | null): void
	{
		const active = this.#root.activeElement;
		if (container === null || active === null || !container.contains(active))
		{
			return;
		}

		const undo = this.#root.querySelector<HTMLElement>(UNDO_SELECTOR);
		const target = isFocusable(undo) ? undo : this.#root.querySelector<HTMLElement>(FRAME_SELECTOR);
		if (target === null)
		{
			(active as HTMLElement).blur?.();

			return;
		}

		target.focus({ preventScroll: true });
	}

	// The button stays enabled: a disabled button drops the focus, and the cleared handler is enough
	// against a second call.
	#handleUnlock = (): void => {
		const onUnlock = this.#onUnlock;
		if (onUnlock === null)
		{
			return;
		}

		this.#onUnlock = null;
		onUnlock();
	};
}
