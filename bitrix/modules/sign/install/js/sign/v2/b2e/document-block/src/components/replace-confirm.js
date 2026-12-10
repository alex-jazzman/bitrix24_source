import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { getAllowedReplaceExtensions } from '../allowed-extensions';

export type ReplaceConfirmConfig = {
	documentId: string | number,
	isPlaceholderDocument: boolean,
	autoDetectType?: boolean,
	sourceFileIsDocx?: boolean | null,
	loadSourceFileIsDocx?: () => Promise<boolean | null>,
	returnFocusElement?: HTMLElement,
};

export type ReplaceConfirmResult = File[] | { error: 'invalid-extension' | 'source-unavailable' } | null;

export class ReplaceConfirm
{
	#documentId: string | number;
	#isPlaceholderDocument: boolean;
	#autoDetectType: boolean;
	#sourceFileIsDocx: boolean | null;
	#loadSourceFileIsDocx: (() => Promise<boolean | null>) | null;
	#returnFocusElement: HTMLElement | null;
	#fileInput: HTMLInputElement | null = null;
	#messageBox: MessageBox | null = null;
	#resolve: ((result: ReplaceConfirmResult) => void) | null = null;
	#focusTimer: number | null = null;
	#boundHandleFileChange: (event: Event) => void;
	#boundHandleWindowFocus: () => void;
	#boundHandleFileCancel: () => void;

	constructor(config: ReplaceConfirmConfig)
	{
		this.#documentId = config.documentId;
		this.#isPlaceholderDocument = config.isPlaceholderDocument;
		this.#autoDetectType = config.autoDetectType === true;
		this.#sourceFileIsDocx = config.sourceFileIsDocx ?? null;
		this.#loadSourceFileIsDocx = config.loadSourceFileIsDocx ?? null;
		this.#returnFocusElement = config.returnFocusElement ?? document.activeElement;
		this.#boundHandleFileChange = this.#handleFileChange.bind(this);
		this.#boundHandleWindowFocus = this.#handleWindowFocus.bind(this);
		this.#boundHandleFileCancel = () => this.#finish(null);
	}

	open(): Promise<ReplaceConfirmResult>
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			this.#openFileDialog();
		});
	}

	confirm(newFileIsDocx: boolean): Promise<ReplaceConfirmResult>
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			void this.#confirmFiles([], newFileIsDocx);
		});
	}

	destroy(): void
	{
		this.#finish(null);
	}

	#openFileDialog(): void
	{
		const accept = getAllowedReplaceExtensions(this.#isPlaceholderDocument, this.#autoDetectType)
			.map((extension) => `.${extension}`)
			.join(',')
		;
		this.#fileInput = Tag.render`
			<input type="file" accept="${accept}" style="display: none;" />
		`;

		Event.bind(this.#fileInput, 'change', this.#boundHandleFileChange);
		Event.bind(this.#fileInput, 'cancel', this.#boundHandleFileCancel);
		Event.bind(window, 'focus', this.#boundHandleWindowFocus);
		Dom.append(this.#fileInput, document.body);
		this.#fileInput.click();
	}

	#removeFileInput(): void
	{
		clearTimeout(this.#focusTimer);
		this.#focusTimer = null;
		if (this.#fileInput)
		{
			Event.unbind(this.#fileInput, 'change', this.#boundHandleFileChange);
			Event.unbind(this.#fileInput, 'cancel', this.#boundHandleFileCancel);
			Dom.remove(this.#fileInput);
			this.#fileInput = null;
		}
		Event.unbind(window, 'focus', this.#boundHandleWindowFocus);
	}

	#handleWindowFocus(): void
	{
		clearTimeout(this.#focusTimer);
		this.#focusTimer = setTimeout(() => {
			if (this.#fileInput && this.#fileInput.files.length === 0)
			{
				this.#finish(null);
			}
		}, 300);
	}

	#handleFileChange(event: Event): void
	{
		const files = [...(event.target.files ?? [])];
		this.#removeFileInput();
		if (files.length === 0)
		{
			this.#finish(null);

			return;
		}

		const allowedExtensions = getAllowedReplaceExtensions(this.#isPlaceholderDocument, this.#autoDetectType);
		if (!files.every((file) => allowedExtensions.includes(this.#getExtension(file))))
		{
			this.#finish({ error: 'invalid-extension' });

			return;
		}

		void this.#confirmFiles(files, this.#getExtension(files[0]) === 'docx');
	}

	#getExtension(file: File): string
	{
		const name = file.name || '';
		const dotIndex = name.lastIndexOf('.');

		return dotIndex >= 0 ? name.slice(dotIndex + 1).toLowerCase() : '';
	}

	async #confirmFiles(files: File[], newFileIsDocx: boolean): Promise<void>
	{
		if (this.#autoDetectType && !Type.isBoolean(this.#sourceFileIsDocx))
		{
			try
			{
				this.#sourceFileIsDocx = (await this.#loadSourceFileIsDocx?.()) ?? null;
			}
			catch
			{
				this.#finish({ error: 'source-unavailable' });

				return;
			}

			if (!Type.isBoolean(this.#sourceFileIsDocx))
			{
				this.#finish({ error: 'source-unavailable' });

				return;
			}
		}

		if (!this.#resolve)
		{
			return;
		}

		if (this.#autoDetectType && this.#sourceFileIsDocx && newFileIsDocx)
		{
			this.#finish(files);

			return;
		}

		let messageCode = this.#isPlaceholderDocument
			? 'SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TEXT'
			: 'SIGN_DOCUMENT_BLOCK_REPLACE_MIXED_DOCUMENT_CONFIRM_TEXT'
		;
		if (this.#autoDetectType)
		{
			messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_MIXED_DOCUMENT_CONFIRM_TEXT';
			if (this.#sourceFileIsDocx)
			{
				messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_CODES_WITH_BLOCKS_CONFIRM_TEXT';
			}
			else if (newFileIsDocx)
			{
				messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_BLOCKS_WITH_CODES_CONFIRM_TEXT';
			}
		}

		this.#showConfirm(files, messageCode);
	}

	#showConfirm(selectedFiles: File[], messageCode: string): void
	{
		this.#messageBox = MessageBox.create({
			message: Loc.getMessage(messageCode),
			title: Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TITLE'),
			okCaption: Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_OK'),
			cancelCaption: Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_CANCEL'),
			buttons: MessageBoxButtons.OK_CANCEL,
			useAirDesign: true,
			onOk: () => this.#finish(selectedFiles),
			onCancel: () => this.#finish(null),
			popupOptions: {
				id: `sign-b2e-document-replace-confirm-${this.#documentId}`,
				closeByEsc: true,
				autoHide: false,
				ariaLabel: Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TITLE'),
				focusTrap: {
					initialFocus: () => this.#messageBox?.getCancelButton().getContainer(),
					restoreFocus: false,
				},
				events: {
					onPopupAfterClose: () => this.#finish(null),
					onPopupDestroy: () => this.#finish(null),
				},
			},
		});
		this.#messageBox.show();
	}

	#finish(result: ReplaceConfirmResult): void
	{
		if (!this.#resolve)
		{
			return;
		}

		const resolve = this.#resolve;
		this.#resolve = null;
		this.#removeFileInput();
		const messageBox = this.#messageBox;
		this.#messageBox = null;
		messageBox?.close();
		if (this.#returnFocusElement?.isConnected)
		{
			this.#returnFocusElement.focus();
		}
		resolve(result);
	}
}
