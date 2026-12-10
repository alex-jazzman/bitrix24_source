import { Loc, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog, type DialogOptions } from 'ui.system.dialog';

const EVENT_NAMESPACE = 'BX.Messenger.v2.Component.FolderListUnsavedPopup';

/**
 * The offer to save on the way out. It is what the screen says about pending edits instead of marking
 * every changed row: the edits are visible on the screen itself - the row already stands in the section
 * it was sent to - and the only thing the user cannot see is that leaving now drops them.
 *
 * Closing the offer without choosing keeps the screen open with the edits intact: it is a question,
 * and an unanswered question decides nothing.
 */
export class FolderListUnsavedPopup extends EventEmitter
{
	static events = {
		onSave: 'onSave',
		onDiscard: 'onDiscard',
	};

	#dialog: ?Dialog = null;
	#shown: boolean = false;

	constructor()
	{
		super();
		this.setEventNamespace(EVENT_NAMESPACE);
	}

	// The popup behind the dialog is not cacheable: it is destroyed once closed and cannot be shown again.
	show(): void
	{
		this.#shown = true;
		this.#dialog = this.#createDialog();
		this.#dialog.show();
	}

	// The screen asks it before every way out, and the esc key reaches both the offer and the screen
	// behind it: without this the answer "esc" would close the offer and open it again at once.
	isShown(): boolean
	{
		return this.#shown;
	}

	destroy(): void
	{
		if (this.#shown)
		{
			this.#hide();
		}
	}

	#hide(): void
	{
		this.#dialog.hide();
	}

	#onDialogHide(): void
	{
		this.#shown = false;
	}

	#createDialog(): Dialog
	{
		const params: DialogOptions = {
			title: Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_TITLE'),
			closeByEsc: true,
			content: this.#getContainer(),
			centerButtons: [
				this.#getSaveButton(),
				this.#getDiscardButton(),
			],
			events: {
				onHide: () => this.#onDialogHide(),
			},
		};

		return new Dialog(params);
	}

	#getContainer(): Element
	{
		return Tag.render`
			<div class="bx-im-folder-list-unsaved__container bx-im-messenger__scope" data-testid="folder-list-unsaved-popup">
				<div class="bx-im-folder-list-unsaved__text">
					${Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_TEXT')}
				</div>
			</div>
		`;
	}

	#getSaveButton(): Button
	{
		return new Button({
			text: Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_SAVE'),
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.LARGE,
			wide: true,
			dataset: { testid: 'folder-list-unsaved-popup-save-btn' },
			onclick: () => {
				this.#hide();
				this.emit(FolderListUnsavedPopup.events.onSave);
			},
		});
	}

	#getDiscardButton(): Button
	{
		return new Button({
			text: Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_DISCARD'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			size: ButtonSize.LARGE,
			wide: true,
			dataset: { testid: 'folder-list-unsaved-popup-discard-btn' },
			onclick: () => {
				this.#hide();
				this.emit(FolderListUnsavedPopup.events.onDiscard);
			},
		});
	}
}
