import { Loc, Tag, Text, Type } from 'main.core';
import { PopupManager } from 'main.popup';
import { Dialog as SystemDialog } from 'ui.system.dialog';
import type { DialogOptions } from 'ui.system.dialog';
import {
	AirButtonStyle,
	Button,
	ButtonSize,
	CancelButton,
} from 'ui.buttons';
import type { ButtonOptions } from 'ui.buttons';
import type { FocusTrap } from 'ui.a11y';
import { DialogA11y } from 'biconnector.dialog-a11y';
import { nextTick } from 'ui.vue3';

import { captureOpener, isFocusTarget, makeRestoreFocus } from '../lib/focus-return';

export type FileActionConfirmOptions = {
	fileName: string,
	onConfirm: () => void,
	onCancel?: () => void,
	opener?: HTMLElement | null,
	fallback?: () => HTMLElement | null,
	/**
	 * Where focus goes after the confirm action; false leaves focus alone (the closing slider returns it).
	 */
	confirmTarget?: (() => HTMLElement | null) | false,
	/**
	 * Run onConfirm before hiding the dialog, so the confirm target can be rendered first.
	 */
	confirmFirst?: boolean,
};

export type DeleteFileConfirmOptions = FileActionConfirmOptions;

type FileActionConfirmPhrases = {
	title: string,
	textTemplate: string,
	confirm: string,
	cancel: string,
};

const DIALOG_WIDTH = 470;
const DIALOG_SCREEN_GAP = 48;
const POPUP_SELECTOR = '.popup-window';

function getDialogWidth(): number
{
	return Math.min(DIALOG_WIDTH, window.innerWidth - DIALOG_SCREEN_GAP);
}

/**
 * Returns the focus once: to the confirm target after the confirm action, otherwise to the opener. The window
 * itself — its name, its trap and its first focus — is DialogA11y; the platform trap, where the portal has one,
 * is told the same place to return to.
 */
class ConfirmFocus
{
	#getConfirmTarget: (() => HTMLElement | null) | false | null;
	#restoreToOpener: () => HTMLElement | null;
	#isConfirmed: boolean = false;
	#container: HTMLElement | null = null;
	#platformTrap: FocusTrap | null = null;

	constructor(options: FileActionConfirmOptions)
	{
		const opener = options.opener ?? captureOpener();
		const fallback = options.fallback ?? ((): HTMLElement | null => null);
		this.#getConfirmTarget = options.confirmTarget ?? null;
		this.#restoreToOpener = makeRestoreFocus(opener, fallback, () => this.#container);
	}

	restore = (): HTMLElement | null => {
		if (this.#isConfirmed && Type.isFunction(this.#getConfirmTarget))
		{
			const target = (this.#getConfirmTarget as () => HTMLElement | null)();

			return isFocusTarget(target) ? target : this.#restoreToOpener();
		}

		return this.#restoreToOpener();
	};

	/**
	 * Returns true when the focus is left alone after the confirm action: the closing slider returns it.
	 */
	markConfirmed(): boolean
	{
		this.#isConfirmed = true;
		if (this.#getConfirmTarget === false)
		{
			this.#platformTrap?.setRestoreFocus(false);

			return true;
		}

		return false;
	}

	onShow(content: HTMLElement): void
	{
		this.#container = content.closest(POPUP_SELECTOR);
	}

	onAfterShow(cancelNode: HTMLElement): void
	{
		cancelNode.setAttribute('data-autofocus', 'true');
		const popup = this.#container ? PopupManager.getPopupById(this.#container.id) : null;
		this.#platformTrap = popup?.getFocusTrap() ?? null;
		this.#platformTrap?.setRestoreFocus(this.restore);
	}
}

function showFileActionConfirm(options: FileActionConfirmOptions, phrases: FileActionConfirmPhrases): void
{
	const focus = new ConfirmFocus(options);
	const message = Loc.getMessage(phrases.textTemplate, {
		'#FILE_NAME#': `<span class="biconnector-dataset-import-v2-popup__file-name">${Text.encode(options.fileName)}</span>`,
	}) ?? '';

	const content = Tag.render`<div class="biconnector-dataset-import-v2-popup__message"></div>`;
	content.innerHTML = message;

	const confirmButtonOptions: Partial<ButtonOptions> = {
		text: Loc.getMessage(phrases.confirm) ?? '',
		useAirDesign: true,
		size: ButtonSize.LARGE,
		style: AirButtonStyle.FILLED,
		onclick: (): {} => {
			if (focus.markConfirmed())
			{
				dialogA11y.skipRestore();
			}

			if (options.confirmFirst)
			{
				options.onConfirm();
				void nextTick(() => dialog.hide());
			}
			else
			{
				dialog.hide();
				options.onConfirm();
			}

			return {};
		},
	};
	const cancelButtonOptions: Partial<ButtonOptions> = {
		text: Loc.getMessage(phrases.cancel) ?? '',
		useAirDesign: true,
		size: ButtonSize.LARGE,
		style: AirButtonStyle.PLAIN,
		onclick: (): {} => {
			dialog.hide();
			options.onCancel?.();

			return {};
		},
	};
	const cancelButton = new CancelButton(cancelButtonOptions as ButtonOptions);
	const dialog = new SystemDialog({
		title: Loc.getMessage(phrases.title) ?? '',
		content,
		width: getDialogWidth(),
		hasCloseButton: true,
		closeByEsc: true,
		hasOverlay: true,
		centerButtons: [
			new Button(confirmButtonOptions as ButtonOptions),
			cancelButton,
		],
	} as DialogOptions);
	dialog.subscribe('onShow', (): void => focus.onShow(content));
	dialog.subscribe('onAfterShow', (): void => focus.onAfterShow(cancelButton.render()));
	// The opener is not given: the return goes through ConfirmFocus, which knows the target of the confirm action.
	const dialogA11y = DialogA11y.bind(dialog, content, {
		opener: null,
		initialFocus: (): HTMLElement => cancelButton.render(),
		restoreTarget: focus.restore,
	});

	dialog.show();
}

export function showDeleteFileConfirm(options: FileActionConfirmOptions): void
{
	showFileActionConfirm(options, {
		title: 'DATASET_IMPORT_V2_DELETE_FILE_TITLE',
		textTemplate: 'DATASET_IMPORT_V2_DELETE_FILE_TEXT_TEMPLATE',
		confirm: 'DATASET_IMPORT_V2_DELETE_FILE_CONFIRM',
		cancel: 'DATASET_IMPORT_V2_DELETE_FILE_CANCEL',
	});
}

export function showReplaceFileConfirm(options: FileActionConfirmOptions): void
{
	showFileActionConfirm(options, {
		title: 'DATASET_IMPORT_V2_REPLACE_FILE_TITLE',
		textTemplate: 'DATASET_IMPORT_V2_REPLACE_FILE_TEXT_TEMPLATE',
		confirm: 'DATASET_IMPORT_V2_REPLACE_FILE_CONFIRM',
		cancel: 'DATASET_IMPORT_V2_REPLACE_FILE_CANCEL',
	});
}
