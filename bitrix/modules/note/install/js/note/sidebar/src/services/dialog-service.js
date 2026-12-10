import { Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { Dialog } from 'ui.system.dialog';
import { NoteThemeContext } from 'note.ui.theme-context';

import { type RowSheetPort } from './row-sheet-port';

type NestedConfirmOptions = {
	message?: string,
	title?: string,
	confirmText?: string,
	offerNested?: boolean,
	nestedLabel?: string,
	nestedDefault?: boolean,
};

let dialogCount = 0;

// The dialog of the platform leaves the window and its cross without a name: the window is named by its
// title, the cross by a phrase of its own.
function nameDialog(content: HTMLElement): void
{
	const container = content.closest('.popup-window');
	const title = container?.querySelector('.ui-system-dialog__header-left > :first-child');
	if (title)
	{
		dialogCount += 1;
		title.id = title.id || `note-sidebar-confirm-${dialogCount}-title`;
		container.setAttribute('aria-labelledby', title.id);
	}

	const close = container?.querySelector('.ui-system-dialog__header-close-btn');
	if (close)
	{
		close.setAttribute('type', 'button');
		close.setAttribute('aria-label', Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CLOSE_ARIA') || '');
	}
}

export class DialogService
{
	#sheetPort: RowSheetPort | null;
	#openDialogs: Set<Dialog> = new Set();
	#sheetQuestions: number = 0;

	// With a port of native sheets the archive and delete confirms open as a sheet of the shell.
	constructor({ sheetPort = null }: { sheetPort?: RowSheetPort | null } = {})
	{
		this.#sheetPort = sheetPort;
	}

	confirm(
		message: string,
		title: string = '',
		confirmText: string = '',
		// `plainMessage` - the message as text for the native sheet when the web one carries escaped names.
		{ destructive = false, plainMessage = null }: { destructive?: boolean, plainMessage?: ?string } = {},
	): Promise<boolean>
	{
		if (this.#isNative())
		{
			return this.#confirmInSheet({ message: plainMessage ?? message, title, confirmText }, destructive)
				.then(({ confirmed }) => confirmed)
			;
		}

		return new Promise((resolve) => {
			let isResolved = false;
			const finish = (value) => {
				if (isResolved)
				{
					return;
				}

				isResolved = true;
				resolve(value);
			};

			const content = Tag.render`
				<div class="note-sidebar-confirm-content">
					${String(message || '')}
				</div>
			`;
			const dialog = new Dialog({
				title,
				content,
				width: 420,
				hasOverlay: true,
				overlay: true,
				centerButtons: [
					new Button({
						text: String(Loc.getMessage('NOTE_SIDEBAR_CANCEL') || 'Cancel'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: { testid: 'note-dialog-cancel' },
						onclick: () => {
							finish(false);
							dialog.hide();
						},
					}),
					new Button({
						text: String(confirmText || title || Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.PLAIN,
						useAirDesign: true,
						dataset: { testid: 'note-dialog-confirm' },
						onclick: () => {
							finish(true);
							dialog.hide();
						},
					}),
				],
				events: {
					onShow: () => nameDialog(content),
					onHide: () => {
						this.#openDialogs.delete(dialog);
						finish(false);
					},
				},
			});

			NoteThemeContext.themeDialog(dialog, content);
			this.#openDialogs.add(dialog);
			dialog.show();
		});
	}

	// Same layout as confirm(), plus an optional "with nested" checkbox. Resolves with
	// { confirmed, withNested }. When offerNested is false the checkbox is hidden and
	// withNested defaults to true (the backend cascades by default anyway).
	confirmDelete(options: NestedConfirmOptions): Promise<{ confirmed: boolean, withNested: boolean }>
	{
		return this.#isNative()
			? this.#confirmInSheet(options, true)
			: this.#confirmWithNested(options)
		;
	}

	// Archive counterpart of confirmDelete — same checkbox mechanics, no destructive styling
	// (archiving isn't destructive). Resolves with { confirmed, withNested }.
	confirmArchive(options: NestedConfirmOptions): Promise<{ confirmed: boolean, withNested: boolean }>
	{
		return this.#isNative()
			? this.#confirmInSheet(options, false)
			: this.#confirmWithNested(options)
		;
	}

	#isNative(): boolean
	{
		return this.#sheetPort?.isNative() === true;
	}

	// Only the confirm item counts as consent; a closed sheet or any other answer is a refusal.
	#confirmInSheet(
		{
			message = '',
			title = '',
			confirmText = '',
			offerNested = false,
			nestedLabel = '',
			nestedDefault = true,
		}: NestedConfirmOptions,
		destructive: boolean,
	): Promise<{ confirmed: boolean, withNested: boolean }>
	{
		const toggle = offerNested
			? { label: String(nestedLabel || ''), value: Boolean(nestedDefault) }
			: null
		;

		this.#sheetQuestions++;

		return this.#sheetPort.open({
			kind: 'confirm',
			title: String(title || ''),
			confirm: {
				message: String(message || ''),
				toggle,
				confirmLabel: String(confirmText || title || Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
				destructive,
			},
		}).finally(() => {
			this.#sheetQuestions--;
		}).then((choice) => {
			if (choice?.itemId !== 'confirm')
			{
				return { confirmed: false, withNested: true };
			}

			return { confirmed: true, withNested: toggle ? Boolean(choice.value) : true };
		});
	}

	#confirmWithNested(
		{
			message = '',
			title = '',
			confirmText = '',
			offerNested = false,
			nestedLabel = '',
			nestedDefault = true,
		}: NestedConfirmOptions,
	): Promise<{ confirmed: boolean, withNested: boolean }>
	{
		return new Promise((resolve) => {
			let isResolved = false;
			let checkbox = null;
			const finish = (confirmed) => {
				if (isResolved)
				{
					return;
				}

				isResolved = true;
				const withNested = offerNested ? Boolean(checkbox?.checked) : true;
				resolve({ confirmed, withNested });
			};

			const content = Tag.render`
				<div class="note-sidebar-confirm-content">
					${String(message || '')}
				</div>
			`;

			if (offerNested)
			{
				checkbox = Tag.render`<input type="checkbox" class="note-sidebar-confirm-checkbox-input" />`;
				checkbox.checked = Boolean(nestedDefault);
				const nestedRow = Tag.render`
					<label class="note-sidebar-confirm-checkbox">
						${checkbox}
						<span>${String(nestedLabel || '')}</span>
					</label>
				`;
				content.appendChild(nestedRow);
			}

			const dialog = new Dialog({
				title,
				content,
				width: 420,
				hasOverlay: true,
				overlay: true,
				centerButtons: [
					new Button({
						text: String(Loc.getMessage('NOTE_SIDEBAR_CANCEL') || 'Cancel'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: { testid: 'note-dialog-cancel' },
						onclick: () => {
							finish(false);
							dialog.hide();
						},
					}),
					new Button({
						text: String(confirmText || title || Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.PLAIN,
						useAirDesign: true,
						dataset: { testid: 'note-dialog-confirm' },
						onclick: () => {
							finish(true);
							dialog.hide();
						},
					}),
				],
				events: {
					onShow: () => nameDialog(content),
					onHide: () => {
						this.#openDialogs.delete(dialog);
						finish(false);
					},
				},
			});

			NoteThemeContext.themeDialog(dialog, content);
			this.#openDialogs.add(dialog);
			dialog.show();
		});
	}

	// The questions still open, answered as refusals: a page that goes away takes its questions with it.
	close(): void
	{
		[...this.#openDialogs].forEach((dialog) => dialog.hide());
		this.#openDialogs.clear();
		if (this.#sheetQuestions > 0)
		{
			this.#sheetPort.close();
		}
	}

	requestText({ title = '', value = '' }: { title?: string, value?: string }): Promise<string | null>
	{
		return new Promise((resolve) => {
			const input = document.createElement('input');
			input.className = 'ui-ctl-element';
			input.value = value;

			MessageBox.show({
				title,
				message: input,
				modal: true,
				buttons: MessageBoxButtons.OK_CANCEL,
				popupOptions: {
					designSystemContext: NoteThemeContext.getDesignSystemContext(),
				},
				onOk: (messageBox) => {
					const nextValue = String(input.value || '').trim();
					messageBox.close();
					resolve(nextValue || null);
				},
				onCancel: (messageBox) => {
					messageBox.close();
					resolve(null);
				},
			});

			setTimeout(() => {
				input.focus();
			}, 0);
		});
	}
}
