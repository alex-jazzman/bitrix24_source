import { Event } from 'main.core';
import { type BaseEvent, type EventEmitter } from 'main.core.events';

import { EventType } from 'im.v2.const';

// must match POPUP_ID in im.v2.component.elements.message-audience-popup
const MESSAGE_AUDIENCE_POPUP_ID = 'bx-im-message-audience-popup';

const SHOW_DELAY = 200;
const HIDE_DELAY = 300;

type MessageAudiencePopoverOptions = {
	emitter: EventEmitter,
	messageId: number,
	dialogId: string,
	onClick: () => void,
};

// hover-intent state machine for the message audience popover:
// opens on row click or hover and stays open while the row or the popover itself is hovered
export class MessageAudiencePopover
{
	#emitter: EventEmitter;
	#messageId: number;
	#dialogId: string;
	#onClick: () => void;

	#row: ?HTMLElement = null;
	#shown: boolean = false;
	#showTimeout: ?number = null;
	#hideTimeout: ?number = null;

	constructor(options: MessageAudiencePopoverOptions)
	{
		this.#emitter = options.emitter;
		this.#messageId = options.messageId;
		this.#dialogId = options.dialogId;
		this.#onClick = options.onClick;
		this.#emitter.subscribe(EventType.dialog.hideMessageAudiencePopup, this.#onPopupHidden);
	}

	attach(row: HTMLElement): void
	{
		this.#row = row;

		// capture phase: the click must not reach the menu item button, otherwise the menu closes
		Event.bind(row, 'click', this.#onRowClick, true);
		Event.bind(row, 'mouseenter', this.#onRowMouseEnter);
		Event.bind(row, 'mouseleave', this.#onRowMouseLeave);

		if (this.#shown)
		{
			// menu items were re-rendered, the popover must follow the new row element
			this.#shown = false;
			this.#show();
		}
	}

	containsTarget(target: ?EventTarget): boolean
	{
		return target instanceof Element && Boolean(target.closest(`#${MESSAGE_AUDIENCE_POPUP_ID}`));
	}

	close(): void
	{
		this.#hide();
		this.#emitter.unsubscribe(EventType.dialog.hideMessageAudiencePopup, this.#onPopupHidden);
		this.#row = null;
	}

	// the popup can also be closed from the outside - by the chat, or by the content itself when the
	// last reaction is gone. Without this the flag would stay raised: the row would refuse to open the
	// popup again, and the next menu refresh would open it on its own.
	#onPopupHidden = (event: BaseEvent<{ messageId: number }>): void => {
		if (event.getData().messageId !== this.#messageId)
		{
			return;
		}

		clearTimeout(this.#showTimeout);
		clearTimeout(this.#hideTimeout);
		this.#shown = false;
	};

	#onRowClick = (event: MouseEvent): void => {
		event.stopPropagation();
		this.#onClick();
		this.#show();
	};

	#onRowMouseEnter = (): void => {
		clearTimeout(this.#hideTimeout);
		clearTimeout(this.#showTimeout);
		this.#showTimeout = setTimeout(() => this.#show(), SHOW_DELAY);
	};

	#onRowMouseLeave = (): void => {
		clearTimeout(this.#showTimeout);
		this.#scheduleHide();
	};

	#show(): void
	{
		clearTimeout(this.#showTimeout);
		clearTimeout(this.#hideTimeout);
		if (this.#shown || !this.#row)
		{
			return;
		}

		this.#shown = true;
		this.#emitter.emit(EventType.dialog.showMessageAudiencePopup, {
			messageId: this.#messageId,
			dialogId: this.#dialogId,
			bindElement: this.#row,
		});
	}

	#scheduleHide(): void
	{
		if (!this.#shown)
		{
			return;
		}

		clearTimeout(this.#hideTimeout);
		this.#hideTimeout = setTimeout(() => {
			if (this.#isHovered())
			{
				this.#scheduleHide();

				return;
			}

			this.#hide();
		}, HIDE_DELAY);
	}

	#isHovered(): boolean
	{
		const popover = document.getElementById(MESSAGE_AUDIENCE_POPUP_ID);

		return Boolean(this.#row?.matches(':hover') || popover?.matches(':hover'));
	}

	#hide(): void
	{
		clearTimeout(this.#showTimeout);
		clearTimeout(this.#hideTimeout);
		if (!this.#shown)
		{
			return;
		}

		this.#shown = false;
		this.#emitter.emit(EventType.dialog.hideMessageAudiencePopup, {
			messageId: this.#messageId,
		});
	}
}
