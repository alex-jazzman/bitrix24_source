import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MenuManager, Popup } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { UI } from 'ui.notification';
import { type Api } from 'sign.v2.api';

import { ReplaceConfirm } from './components/replace-confirm';

export { getAllowedReplaceExtensions } from './allowed-extensions';

import mixedDocumentItemIcon from './images/sign-wizard-block-file-icon.svg';
import placeholderDocumentItemIcon from './images/sign-wizard-placeholder-file-icon.svg';

import './style.css';

const DocumentBlockType = Object.freeze({
	placeholder: 'placeholder',
	mixed: 'mixed',
});

const loadingClass = '--loading';

export type DocumentBlockOptions = {
	isPlaceholderDocument?: boolean,
	isLoading?: boolean,
};

export type DocumentBlockConfig = {
	documentData: Object,
	options?: DocumentBlockOptions,
	api: Api,
	isTemplateMode: boolean,
};

let documentBlockInstanceCounter = 0;

export class DocumentBlock extends EventEmitter
{
	#documentData: Object;
	#options: DocumentBlockOptions;
	#api: Api;
	#isTemplateMode: boolean;
	#layout: HTMLElement | null = null;
	#menuId: string;
	#menuButton: HTMLElement | null = null;
	#replaceConfirm: ReplaceConfirm | null = null;

	constructor(config: DocumentBlockConfig)
	{
		super();
		this.setEventNamespace('BX.Sign.V2.B2e.DocumentBlock');

		this.#documentData = { ...config.documentData };
		this.#options = {
			...config.options,
			isPlaceholderDocument: Type.isBoolean(this.#documentData.hasPlaceholders)
				? this.#documentData.hasPlaceholders
				: config.options?.isPlaceholderDocument === true,
		};
		this.#api = config.api;
		this.#isTemplateMode = config.isTemplateMode ?? false;

		documentBlockInstanceCounter += 1;
		this.#menuId = `document-block-menu-${documentBlockInstanceCounter}`;
	}

	getLayout(): HTMLElement
	{
		if (!this.#layout)
		{
			this.#layout = this.#render();
		}

		return this.#layout;
	}

	getId(): string | number
	{
		return this.#documentData.id;
	}

	setTitle(newTitle: string): void
	{
		if (!Type.isString(newTitle) || this.#documentData.title === newTitle)
		{
			return;
		}

		this.#documentData.title = newTitle;

		if (!this.#layout)
		{
			return;
		}

		const titleNode = this.#layout.querySelector('.sign-b2e-document-setup__document-block_title');
		if (titleNode)
		{
			titleNode.textContent = newTitle;
			titleNode.setAttribute('title', newTitle);
		}
	}

	destroy(): void
	{
		this.#replaceConfirm?.destroy();
		this.#replaceConfirm = null;
		if (this.#layout)
		{
			Dom.remove(this.#layout);
			this.#layout = null;
		}
		MenuManager.getMenuById(this.#menuId)?.destroy();
	}

	#render(): HTMLElement
	{
		const documentId = Text.encode(this.#documentData.id);
		const menuId = this.#menuId;
		const documentIcon = Text.encode(this.#getIcon());
		const documentType = Text.encode(this.#getDocumentType());
		const menuButton = Tag.render`
			<button
				class="ui-btn ui-btn-round ui-btn-sm ui-btn-light-border sign-b2e-document-setup__menu-btn"
				type="button"
				aria-haspopup="menu"
				aria-expanded="false"
				aria-label="${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_MENU_BUTTON'))}"
				data-test-id="sign-document-block__menu-btn"
			>
				<span class="sign-b2e-document-setup__menu-btn-icon"></span>
			</button>
		`;
		this.#menuButton = menuButton;

		Event.bind(menuButton, 'click', () => {
			this.#showMenu(menuId, menuButton);
		});

		return Tag.render`
			<div
				class="sign-b2e-document-setup__document-block${this.#options.isLoading ? ` ${loadingClass}` : ''}"
				aria-busy="${this.#options.isLoading === true ? 'true' : 'false'}"
				data-id="document-id-${documentId}"
				data-test-id="sign-document-block__item-${documentType}-${documentId}"
			>
				<span class="sign-b2e-document-setup__document-block_icon-wrap">
					<img
						class="sign-b2e-document-setup__document-block_icon"
						src="${documentIcon}"
						alt=""
						data-test-id="sign-document-block__icon-${documentType}"
					>
					<span class="sign-b2e-document-setup__document-block_loader" aria-hidden="true"></span>
				</span>
				<div class="sign-b2e-document-setup__document-block_inner">
					${this.#createTitleWithEdit()}
					${this.#createFillingModeInfo()}
					<span class="sign-b2e-document-setup__document-block_loading-info">
						${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_LOADING_INFO'))}
					</span>
				</div>
				<div class="sign-b2e-document-setup__document-block_btn">
					${menuButton}
				</div>
			</div>
		`;
	}

	setLoading(loading: boolean): void
	{
		this.#options.isLoading = loading;
		if (!this.#layout)
		{
			return;
		}

		const fillingModeInfo = this.#layout.querySelector('.sign-b2e-document-setup__document-block_info');
		fillingModeInfo.hidden = loading || !Type.isBoolean(this.#documentData.hasPlaceholders);

		if (loading)
		{
			Dom.addClass(this.#layout, loadingClass);
		}
		else
		{
			Dom.removeClass(this.#layout, loadingClass);
		}

		// the busy card is released last: the mode line inside it announces the mode that came with
		// the loading only once the card stops being busy
		Dom.attr(this.#layout, 'aria-busy', loading ? 'true' : 'false');
	}

	#getIcon(): string
	{
		return this.#options.isPlaceholderDocument
			? placeholderDocumentItemIcon
			: mixedDocumentItemIcon
		;
	}

	#getDocumentType(): string
	{
		return this.#options.isPlaceholderDocument
			? DocumentBlockType.placeholder
			: DocumentBlockType.mixed
		;
	}

	#createFillingModeInfo(): HTMLElement
	{
		const messageCode = this.#documentData.hasPlaceholders === true
			? 'SIGN_DOCUMENT_BLOCK_FILLING_MODE_CODES'
			: 'SIGN_DOCUMENT_BLOCK_FILLING_MODE_BLOCKS'
		;
		// the mode changes in place after an upload or a replacement, so the line announces itself
		const info = Tag.render`
			<div
				class="sign-b2e-document-setup__document-block_info"
				aria-live="polite"
				data-test-id="sign-document-block__filling-mode"
			>
			</div>
		`;
		info.textContent = Type.isBoolean(this.#documentData.hasPlaceholders) ? Loc.getMessage(messageCode) : '';
		info.hidden = this.#options.isLoading || !Type.isBoolean(this.#documentData.hasPlaceholders);

		return info;
	}

	#createTitleWithEdit(): HTMLElement
	{
		const title = Text.encode(this.#documentData.title);

		// The pencil is the control of the renaming: a real button keeps it in the Tab order and
		// gives it a name, while Enter and Space come from the native semantics. Its click bubbles
		// to the wrapper, which stays clickable for the pointer, so both ways share one handler.
		return Tag.render`
			<div
				class="sign-b2e-document-setup__document-block_title-wrapper"
				data-test-id="sign-document-block__title-wrapper"
				onclick="${({ currentTarget }) => {
					this.#toggleTitleEditor(currentTarget, true);
				}}"
			>
				<span
					class="sign-b2e-document-setup__document-block_title"
					data-test-id="sign-document-block__title"
					title="${title}"
				>
					${title}
				</span>
				<button
					type="button"
					class="sign-b2e-document-setup__document-block_edit-title-btn"
					aria-label="${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_EDIT_BUTTON'))}"
					data-test-id="sign-document-block__edit-title-btn"
				>
				</button>
			</div>
		`;
	}

	#createTitleEditor(): HTMLElement
	{
		const input = Tag.render`
			<input
				type="text"
				class="sign-b2e-document-setup__title-editor-input"
				aria-label="${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_INPUT_LABEL'))}"
				data-test-id="sign-document-block__title-input"
				maxlength="255"
			/>
		`;
		const saveButton = Tag.render`
			<button
				type="button"
				class="ui-btn ui-btn-sm ui-btn --air sign-b2e-document-setup__title-editor_ok-btn"
				aria-label="${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_SAVE_BUTTON'))}"
				data-test-id="sign-document-block__title-ok-btn"
			>
			</button>
		`;

		input.value = this.#documentData.title ?? '';
		this.#focusInput(input);
		Event.bind(input, 'keydown', this.#handleTitleInputKeydown.bind(this, input, saveButton));
		Event.bind(saveButton, 'click', this.#handleTitleSaveButtonClick.bind(this, input, saveButton));

		return Tag.render`
			<div class="sign-b2e-document-setup__title-editor" data-test-id="sign-document-block__title-editor">
				<div class="sign-b2e-document-setup__title-editor_controls">
					<span class="sign-b2e-document-setup__title-editor-control">
						${input}
					</span>
					${saveButton}
					<button
						type="button"
						class="sign-b2e-document-setup__title-editor_discard-btn"
						aria-label="${Text.encode(Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_DISCARD_BUTTON'))}"
						data-test-id="sign-document-block__title-discard-btn"
						onclick="${({ currentTarget }) => {
							this.#toggleTitleEditor(currentTarget, false);
						}}"
					>
					</button>
				</div>
			</div>
		`;
	}

	#toggleTitleEditor(button: HTMLElement, shouldShow: boolean): void
	{
		const documentBlock = button.closest('.sign-b2e-document-setup__document-block');
		const titleSelector = shouldShow
			? '.sign-b2e-document-setup__document-block_title-wrapper'
			: '.sign-b2e-document-setup__title-editor'
		;
		const replaced = documentBlock.querySelector(titleSelector);
		const heldFocus = replaced?.contains(document.activeElement) === true;
		const replacement = shouldShow ? this.#createTitleEditor() : this.#createTitleWithEdit();
		Dom.replace(replaced, replacement);

		if (heldFocus)
		{
			this.#focusEditorEntryPoint(replacement, shouldShow);
		}
	}

	/**
	 * The replaced node takes the focus away with itself, so the control that continues the
	 * scenario takes it over in the same task: the field of the editor when it opens, the pencil
	 * that opened it when it closes. The focus never reaches the body, and closing returns it to
	 * the initiator instead of to a container that says nothing.
	 */
	#focusEditorEntryPoint(replacement: HTMLElement, shouldShow: boolean): void
	{
		const target = shouldShow
			? replacement.querySelector('.sign-b2e-document-setup__title-editor-input')
			: replacement.querySelector('.sign-b2e-document-setup__document-block_edit-title-btn')
		;
		target?.focus();
	}

	#focusInput(input: HTMLElement): void
	{
		const observer = new MutationObserver(() => {
			if (input.isConnected)
			{
				input.focus();
				observer.disconnect();
			}
		});
		observer.observe(document.body, { childList: true, subtree: true });
	}

	async #handleTitleInputKeydown(
		input: HTMLInputElement,
		saveButton: HTMLElement,
		event: KeyboardEvent,
	): Promise<void>
	{
		if (event.key !== 'Enter')
		{
			return;
		}

		event.preventDefault();
		await this.#saveTitle(input, saveButton);
	}

	async #handleTitleSaveButtonClick(
		input: HTMLInputElement,
		saveButton: HTMLElement,
	): Promise<void>
	{
		await this.#saveTitle(input, saveButton);
	}

	async #saveTitle(input: HTMLInputElement, saveButton: HTMLElement): Promise<void>
	{
		if (Dom.hasClass(saveButton, 'ui-btn-wait'))
		{
			return;
		}

		Dom.addClass(saveButton, 'ui-btn-wait');
		try
		{
			await this.#modifyTitle(input.value);
		}
		finally
		{
			Dom.removeClass(saveButton, 'ui-btn-wait');
			this.#toggleTitleEditor(saveButton, false);
		}
	}

	async #modifyTitle(newValue: string): Promise<void>
	{
		if (this.#documentData.title === newValue)
		{
			return;
		}

		try
		{
			const titleData = await this.#api.modifyTitle(this.#documentData.uid, newValue);
			this.#documentData.title = newValue;
			this.emit('titleChange', {
				uid: this.#documentData.uid,
				title: newValue,
				blankTitle: titleData.blankTitle,
			});
		}
		catch (e)
		{
			console.error(e);
		}
	}

	#showMenu(menuId: string, bindElement: HTMLElement): void
	{
		let menu = MenuManager.getMenuById(menuId);
		if (!menu)
		{
			menu = MenuManager.create({
				id: menuId,
				bindElement,
				items: this.#getMenuItems(menuId, bindElement),
				autoHide: true,
				events: {
					onPopupClose: () => Dom.attr(bindElement, 'aria-expanded', 'false'),
				},
			});
		}

		menu.getPopupWindow().setBindElement(bindElement);

		Dom.attr(bindElement, 'aria-expanded', menu.getPopupWindow().isShown() ? 'false' : 'true');
		menu.toggle();
	}

	#getMenuItems(menuId: string, bindElement: HTMLElement): Array<Object>
	{
		const closeMenu = () => MenuManager.getMenuById(menuId)?.close();

		const menuButtons = [
			{
				text: Loc.getMessage('SIGN_DOCUMENT_BLOCK_EDIT_BUTTON'),
				dataset: { testid: 'sign-document-block-menu-edit' },
				onclick: (event, item) => {
					this.emit('edit', {
						documentData: this.#documentData,
						bindElement: event?.currentTarget ?? item?.getLayout?.()?.item ?? bindElement,
						closeMenu,
					});
				},
			},
			{
				text: Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_BUTTON'),
				dataset: { testid: 'sign-document-block-menu-replace' },
				onclick: () => {
					closeMenu();
					this.#openReplaceFileDialog();
				},
			},
		];

		if (!this.#isTemplateMode)
		{
			menuButtons.push({
				text: Loc.getMessage('SIGN_DOCUMENT_BLOCK_DELETE_BUTTON'),
				dataset: { testid: 'sign-document-block-menu-delete' },
				onclick: () => {
					closeMenu();
					this.emit('delete', {
						id: this.#documentData.id,
						uid: this.#documentData.uid,
						blankId: this.#documentData.blankId,
					});
				},
			});
		}

		if (this.#documentData.id)
		{
			menuButtons.push({
				text: Loc.getMessage('SIGN_DOCUMENT_BLOCK_DOWNLOAD_BUTTON'),
				dataset: { testid: 'sign-document-block-menu-download' },
				onclick: () => {
					closeMenu();
					this.#downloadBlank();
				},
			});
		}

		return menuButtons;
	}

	#downloadBlank(): void
	{
		if (!this.#documentData.isBlankDownloadable)
		{
			UI.Notification.Center.notify({
				content: Loc.getMessage('SIGN_DOCUMENT_BLOCK_DOWNLOAD_ERROR'),
			});

			return;
		}

		const url = this.#api.getBlankDownloadUrlByDocument(this.#documentData.id);
		const link = document.createElement('a');
		link.href = url;
		link.download = '';
		Dom.style(link, 'display', 'none');
		Dom.append(link, document.body);
		link.click();
		Dom.remove(link);
	}

	#createReplaceConfirm(): ReplaceConfirm
	{
		return new ReplaceConfirm({
			documentId: this.#documentData.id,
			isPlaceholderDocument: this.#options.isPlaceholderDocument,
			autoDetectType: true,
			sourceFileIsDocx: this.#documentData.sourceFileIsDocx,
			loadSourceFileIsDocx: async () => {
				const documentData = await this.#api.loadDocument(this.#documentData.uid);
				this.#documentData.sourceFileIsDocx = documentData.sourceFileIsDocx;

				return documentData.sourceFileIsDocx;
			},
			returnFocusElement: this.#menuButton,
		});
	}

	async #openReplaceFileDialog(): Promise<void>
	{
		if (this.#replaceConfirm || this.#options.isLoading)
		{
			return;
		}

		this.#replaceConfirm = this.#createReplaceConfirm();
		const result = await this.#replaceConfirm.open();
		this.#replaceConfirm = null;
		if (!result)
		{
			return;
		}

		if (!Array.isArray(result))
		{
			if (result.error === 'invalid-extension')
			{
				this.#showReplaceInvalidExtensionPopup();
			}
			else
			{
				this.#showReplaceSourceError();
			}

			return;
		}

		const newFileIsDocx = result[0].name.toLowerCase().endsWith('.docx');
		this.emit('replaceConfirmed', {
			documentData: this.#documentData,
			isPlaceholderDocument: this.#options.isPlaceholderDocument,
			files: result,
			newFileIsDocx,
			confirmReplacement: (actualNewFileIsDocx: boolean) => {
				return this.#confirmReplacement(actualNewFileIsDocx, newFileIsDocx);
			},
		});
	}

	async #confirmReplacement(newFileIsDocx: boolean, confirmedFileIsDocx: boolean): Promise<boolean>
	{
		if (this.#replaceConfirm || !Type.isBoolean(newFileIsDocx) || !this.#layout?.isConnected)
		{
			return false;
		}

		if (newFileIsDocx === confirmedFileIsDocx)
		{
			return true;
		}

		this.#replaceConfirm = this.#createReplaceConfirm();
		const result = await this.#replaceConfirm.confirm(newFileIsDocx);
		this.#replaceConfirm = null;
		if (result && !Array.isArray(result))
		{
			this.#showReplaceSourceError();
		}

		return Array.isArray(result);
	}

	#showReplaceSourceError(): void
	{
		const message = Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_SOURCE_UNAVAILABLE');
		// the balloon carries the outcome for the eye only and takes no focus
		LiveAnnouncer.announce(message, 'assertive');
		UI.Notification.Center.notify({
			content: message,
		});
	}

	#showReplaceInvalidExtensionPopup(): void
	{
		const message = Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_INVALID_EXTENSION_AUTO_HINT');
		// the popup closes itself in seconds and never takes the focus, so the rejected file is
		// announced separately - and the announcement reaches the user even without the anchor
		LiveAnnouncer.announce(message, 'assertive');
		if (!this.#menuButton || !this.#menuButton.isConnected)
		{
			return;
		}

		setTimeout(() => {
			if (!this.#menuButton?.isConnected)
			{
				return;
			}

			const buttonWidth = this.#menuButton.getBoundingClientRect().width;
			const popupWidth = 280;
			const angleLeftOffset = 40;
			const arrowHalfWidth = 15;
			const offsetLeft = Math.round((buttonWidth - popupWidth) / 2 + angleLeftOffset);
			const angleOffset = Math.round(popupWidth / 2 - arrowHalfWidth);

			const popup = new Popup({
				id: `sign-b2e-document-replace-invalid-ext-${this.#documentData.id}`,
				bindElement: this.#menuButton,
				content: message,
				padding: 10,
				offsetLeft,
				angle: {
					position: 'top',
					offset: angleOffset,
				},
				darkMode: true,
				width: popupWidth,
				autoHide: true,
				cacheable: false,
				bindOptions: {
					position: 'bottom',
				},
			});
			popup.show();
			setTimeout(() => popup.close(), 7000);
		}, 200);
	}
}
