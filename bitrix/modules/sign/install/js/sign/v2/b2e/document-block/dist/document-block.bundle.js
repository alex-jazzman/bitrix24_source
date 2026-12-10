/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_events, main_popup, ui_a11y, ui_notification, ui_dialogs_messagebox) {
	'use strict';

	const placeholderExtensions = Object.freeze(['docx']);
	// The order is shown to the user: the upload area lists these formats as it is. Text documents come
	// first because only they carry symbolic codes, so the format that decides the filling mode is read
	// before the rest.
	const mixedExtensions = Object.freeze(['docx', 'doc', 'jpeg', 'jpg', 'png', 'pdf', 'rtf', 'odt']);
	function getAllowedReplaceExtensions(isPlaceholderDocument, autoDetectType = false) {
		return isPlaceholderDocument && !autoDetectType ? [...placeholderExtensions] : [...mixedExtensions];
	}

	class ReplaceConfirm {
		#documentId;
		#isPlaceholderDocument;
		#autoDetectType;
		#sourceFileIsDocx;
		#loadSourceFileIsDocx;
		#returnFocusElement;
		#fileInput = null;
		#messageBox = null;
		#resolve = null;
		#focusTimer = null;
		#boundHandleFileChange;
		#boundHandleWindowFocus;
		#boundHandleFileCancel;
		constructor(config) {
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
		open() {
			return new Promise(resolve => {
				this.#resolve = resolve;
				this.#openFileDialog();
			});
		}
		confirm(newFileIsDocx) {
			return new Promise(resolve => {
				this.#resolve = resolve;
				void this.#confirmFiles([], newFileIsDocx);
			});
		}
		destroy() {
			this.#finish(null);
		}
		#openFileDialog() {
			const accept = getAllowedReplaceExtensions(this.#isPlaceholderDocument, this.#autoDetectType).map(extension => `.${extension}`).join(',');
			this.#fileInput = main_core.Tag.render`
			<input type="file" accept="${accept}" style="display: none;" />
		`;
			main_core.Event.bind(this.#fileInput, 'change', this.#boundHandleFileChange);
			main_core.Event.bind(this.#fileInput, 'cancel', this.#boundHandleFileCancel);
			main_core.Event.bind(window, 'focus', this.#boundHandleWindowFocus);
			main_core.Dom.append(this.#fileInput, document.body);
			this.#fileInput.click();
		}
		#removeFileInput() {
			clearTimeout(this.#focusTimer);
			this.#focusTimer = null;
			if (this.#fileInput) {
				main_core.Event.unbind(this.#fileInput, 'change', this.#boundHandleFileChange);
				main_core.Event.unbind(this.#fileInput, 'cancel', this.#boundHandleFileCancel);
				main_core.Dom.remove(this.#fileInput);
				this.#fileInput = null;
			}
			main_core.Event.unbind(window, 'focus', this.#boundHandleWindowFocus);
		}
		#handleWindowFocus() {
			clearTimeout(this.#focusTimer);
			this.#focusTimer = setTimeout(() => {
				if (this.#fileInput && this.#fileInput.files.length === 0) {
					this.#finish(null);
				}
			}, 300);
		}
		#handleFileChange(event) {
			const files = [...(event.target.files ?? [])];
			this.#removeFileInput();
			if (files.length === 0) {
				this.#finish(null);
				return;
			}
			const allowedExtensions = getAllowedReplaceExtensions(this.#isPlaceholderDocument, this.#autoDetectType);
			if (!files.every(file => allowedExtensions.includes(this.#getExtension(file)))) {
				this.#finish({
					error: 'invalid-extension'
				});
				return;
			}
			void this.#confirmFiles(files, this.#getExtension(files[0]) === 'docx');
		}
		#getExtension(file) {
			const name = file.name || '';
			const dotIndex = name.lastIndexOf('.');
			return dotIndex >= 0 ? name.slice(dotIndex + 1).toLowerCase() : '';
		}
		async #confirmFiles(files, newFileIsDocx) {
			if (this.#autoDetectType && !main_core.Type.isBoolean(this.#sourceFileIsDocx)) {
				try {
					this.#sourceFileIsDocx = (await this.#loadSourceFileIsDocx?.()) ?? null;
				} catch {
					this.#finish({
						error: 'source-unavailable'
					});
					return;
				}
				if (!main_core.Type.isBoolean(this.#sourceFileIsDocx)) {
					this.#finish({
						error: 'source-unavailable'
					});
					return;
				}
			}
			if (!this.#resolve) {
				return;
			}
			if (this.#autoDetectType && this.#sourceFileIsDocx && newFileIsDocx) {
				this.#finish(files);
				return;
			}
			let messageCode = this.#isPlaceholderDocument ? 'SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TEXT' : 'SIGN_DOCUMENT_BLOCK_REPLACE_MIXED_DOCUMENT_CONFIRM_TEXT';
			if (this.#autoDetectType) {
				messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_MIXED_DOCUMENT_CONFIRM_TEXT';
				if (this.#sourceFileIsDocx) {
					messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_CODES_WITH_BLOCKS_CONFIRM_TEXT';
				} else if (newFileIsDocx) {
					messageCode = 'SIGN_DOCUMENT_BLOCK_REPLACE_BLOCKS_WITH_CODES_CONFIRM_TEXT';
				}
			}
			this.#showConfirm(files, messageCode);
		}
		#showConfirm(selectedFiles, messageCode) {
			this.#messageBox = ui_dialogs_messagebox.MessageBox.create({
				message: main_core.Loc.getMessage(messageCode),
				title: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TITLE'),
				okCaption: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_OK'),
				cancelCaption: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_CANCEL'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				useAirDesign: true,
				onOk: () => this.#finish(selectedFiles),
				onCancel: () => this.#finish(null),
				popupOptions: {
					id: `sign-b2e-document-replace-confirm-${this.#documentId}`,
					closeByEsc: true,
					autoHide: false,
					ariaLabel: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_CONFIRM_TITLE'),
					focusTrap: {
						initialFocus: () => this.#messageBox?.getCancelButton().getContainer(),
						restoreFocus: false
					},
					events: {
						onPopupAfterClose: () => this.#finish(null),
						onPopupDestroy: () => this.#finish(null)
					}
				}
			});
			this.#messageBox.show();
		}
		#finish(result) {
			if (!this.#resolve) {
				return;
			}
			const resolve = this.#resolve;
			this.#resolve = null;
			this.#removeFileInput();
			const messageBox = this.#messageBox;
			this.#messageBox = null;
			messageBox?.close();
			if (this.#returnFocusElement?.isConnected) {
				this.#returnFocusElement.focus();
			}
			resolve(result);
		}
	}

	var mixedDocumentItemIcon = "/bitrix/js/sign/v2/b2e/document-block/dist/assets/sign-wizard-block-file-icon.svg";

	var placeholderDocumentItemIcon = "/bitrix/js/sign/v2/b2e/document-block/dist/assets/sign-wizard-placeholder-file-icon.svg";

	const DocumentBlockType = Object.freeze({
		placeholder: 'placeholder',
		mixed: 'mixed'
	});
	const loadingClass = '--loading';
	let documentBlockInstanceCounter = 0;
	class DocumentBlock extends main_core_events.EventEmitter {
		#documentData;
		#options;
		#api;
		#isTemplateMode;
		#layout = null;
		#menuId;
		#menuButton = null;
		#replaceConfirm = null;
		constructor(config) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.DocumentBlock');
			this.#documentData = {
				...config.documentData
			};
			this.#options = {
				...config.options,
				isPlaceholderDocument: main_core.Type.isBoolean(this.#documentData.hasPlaceholders) ? this.#documentData.hasPlaceholders : config.options?.isPlaceholderDocument === true
			};
			this.#api = config.api;
			this.#isTemplateMode = config.isTemplateMode ?? false;
			documentBlockInstanceCounter += 1;
			this.#menuId = `document-block-menu-${documentBlockInstanceCounter}`;
		}
		getLayout() {
			if (!this.#layout) {
				this.#layout = this.#render();
			}
			return this.#layout;
		}
		getId() {
			return this.#documentData.id;
		}
		setTitle(newTitle) {
			if (!main_core.Type.isString(newTitle) || this.#documentData.title === newTitle) {
				return;
			}
			this.#documentData.title = newTitle;
			if (!this.#layout) {
				return;
			}
			const titleNode = this.#layout.querySelector('.sign-b2e-document-setup__document-block_title');
			if (titleNode) {
				titleNode.textContent = newTitle;
				titleNode.setAttribute('title', newTitle);
			}
		}
		destroy() {
			this.#replaceConfirm?.destroy();
			this.#replaceConfirm = null;
			if (this.#layout) {
				main_core.Dom.remove(this.#layout);
				this.#layout = null;
			}
			main_popup.MenuManager.getMenuById(this.#menuId)?.destroy();
		}
		#render() {
			const documentId = main_core.Text.encode(this.#documentData.id);
			const menuId = this.#menuId;
			const documentIcon = main_core.Text.encode(this.#getIcon());
			const documentType = main_core.Text.encode(this.#getDocumentType());
			const menuButton = main_core.Tag.render`
			<button
				class="ui-btn ui-btn-round ui-btn-sm ui-btn-light-border sign-b2e-document-setup__menu-btn"
				type="button"
				aria-haspopup="menu"
				aria-expanded="false"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_MENU_BUTTON'))}"
				data-test-id="sign-document-block__menu-btn"
			>
				<span class="sign-b2e-document-setup__menu-btn-icon"></span>
			</button>
		`;
			this.#menuButton = menuButton;
			main_core.Event.bind(menuButton, 'click', () => {
				this.#showMenu(menuId, menuButton);
			});
			return main_core.Tag.render`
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
						${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_LOADING_INFO'))}
					</span>
				</div>
				<div class="sign-b2e-document-setup__document-block_btn">
					${menuButton}
				</div>
			</div>
		`;
		}
		setLoading(loading) {
			this.#options.isLoading = loading;
			if (!this.#layout) {
				return;
			}
			const fillingModeInfo = this.#layout.querySelector('.sign-b2e-document-setup__document-block_info');
			fillingModeInfo.hidden = loading || !main_core.Type.isBoolean(this.#documentData.hasPlaceholders);
			if (loading) {
				main_core.Dom.addClass(this.#layout, loadingClass);
			} else {
				main_core.Dom.removeClass(this.#layout, loadingClass);
			}

			// the busy card is released last: the mode line inside it announces the mode that came with
			// the loading only once the card stops being busy
			main_core.Dom.attr(this.#layout, 'aria-busy', loading ? 'true' : 'false');
		}
		#getIcon() {
			return this.#options.isPlaceholderDocument ? placeholderDocumentItemIcon : mixedDocumentItemIcon;
		}
		#getDocumentType() {
			return this.#options.isPlaceholderDocument ? DocumentBlockType.placeholder : DocumentBlockType.mixed;
		}
		#createFillingModeInfo() {
			const messageCode = this.#documentData.hasPlaceholders === true ? 'SIGN_DOCUMENT_BLOCK_FILLING_MODE_CODES' : 'SIGN_DOCUMENT_BLOCK_FILLING_MODE_BLOCKS';
			// the mode changes in place after an upload or a replacement, so the line announces itself
			const info = main_core.Tag.render`
			<div
				class="sign-b2e-document-setup__document-block_info"
				aria-live="polite"
				data-test-id="sign-document-block__filling-mode"
			>
			</div>
		`;
			info.textContent = main_core.Type.isBoolean(this.#documentData.hasPlaceholders) ? main_core.Loc.getMessage(messageCode) : '';
			info.hidden = this.#options.isLoading || !main_core.Type.isBoolean(this.#documentData.hasPlaceholders);
			return info;
		}
		#createTitleWithEdit() {
			const title = main_core.Text.encode(this.#documentData.title);

			// The pencil is the control of the renaming: a real button keeps it in the Tab order and
			// gives it a name, while Enter and Space come from the native semantics. Its click bubbles
			// to the wrapper, which stays clickable for the pointer, so both ways share one handler.
			return main_core.Tag.render`
			<div
				class="sign-b2e-document-setup__document-block_title-wrapper"
				data-test-id="sign-document-block__title-wrapper"
				onclick="${({
			currentTarget
		}) => {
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
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_EDIT_BUTTON'))}"
					data-test-id="sign-document-block__edit-title-btn"
				>
				</button>
			</div>
		`;
		}
		#createTitleEditor() {
			const input = main_core.Tag.render`
			<input
				type="text"
				class="sign-b2e-document-setup__title-editor-input"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_INPUT_LABEL'))}"
				data-test-id="sign-document-block__title-input"
				maxlength="255"
			/>
		`;
			const saveButton = main_core.Tag.render`
			<button
				type="button"
				class="ui-btn ui-btn-sm ui-btn --air sign-b2e-document-setup__title-editor_ok-btn"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_SAVE_BUTTON'))}"
				data-test-id="sign-document-block__title-ok-btn"
			>
			</button>
		`;
			input.value = this.#documentData.title ?? '';
			this.#focusInput(input);
			main_core.Event.bind(input, 'keydown', this.#handleTitleInputKeydown.bind(this, input, saveButton));
			main_core.Event.bind(saveButton, 'click', this.#handleTitleSaveButtonClick.bind(this, input, saveButton));
			return main_core.Tag.render`
			<div class="sign-b2e-document-setup__title-editor" data-test-id="sign-document-block__title-editor">
				<div class="sign-b2e-document-setup__title-editor_controls">
					<span class="sign-b2e-document-setup__title-editor-control">
						${input}
					</span>
					${saveButton}
					<button
						type="button"
						class="sign-b2e-document-setup__title-editor_discard-btn"
						aria-label="${main_core.Text.encode(main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_TITLE_DISCARD_BUTTON'))}"
						data-test-id="sign-document-block__title-discard-btn"
						onclick="${({
			currentTarget
		}) => {
			this.#toggleTitleEditor(currentTarget, false);
		}}"
					>
					</button>
				</div>
			</div>
		`;
		}
		#toggleTitleEditor(button, shouldShow) {
			const documentBlock = button.closest('.sign-b2e-document-setup__document-block');
			const titleSelector = shouldShow ? '.sign-b2e-document-setup__document-block_title-wrapper' : '.sign-b2e-document-setup__title-editor';
			const replaced = documentBlock.querySelector(titleSelector);
			const heldFocus = replaced?.contains(document.activeElement) === true;
			const replacement = shouldShow ? this.#createTitleEditor() : this.#createTitleWithEdit();
			main_core.Dom.replace(replaced, replacement);
			if (heldFocus) {
				this.#focusEditorEntryPoint(replacement, shouldShow);
			}
		}

		/**
		 * The replaced node takes the focus away with itself, so the control that continues the
		 * scenario takes it over in the same task: the field of the editor when it opens, the pencil
		 * that opened it when it closes. The focus never reaches the body, and closing returns it to
		 * the initiator instead of to a container that says nothing.
		 */
		#focusEditorEntryPoint(replacement, shouldShow) {
			const target = shouldShow ? replacement.querySelector('.sign-b2e-document-setup__title-editor-input') : replacement.querySelector('.sign-b2e-document-setup__document-block_edit-title-btn');
			target?.focus();
		}
		#focusInput(input) {
			const observer = new MutationObserver(() => {
				if (input.isConnected) {
					input.focus();
					observer.disconnect();
				}
			});
			observer.observe(document.body, {
				childList: true,
				subtree: true
			});
		}
		async #handleTitleInputKeydown(input, saveButton, event) {
			if (event.key !== 'Enter') {
				return;
			}
			event.preventDefault();
			await this.#saveTitle(input, saveButton);
		}
		async #handleTitleSaveButtonClick(input, saveButton) {
			await this.#saveTitle(input, saveButton);
		}
		async #saveTitle(input, saveButton) {
			if (main_core.Dom.hasClass(saveButton, 'ui-btn-wait')) {
				return;
			}
			main_core.Dom.addClass(saveButton, 'ui-btn-wait');
			try {
				await this.#modifyTitle(input.value);
			} finally {
				main_core.Dom.removeClass(saveButton, 'ui-btn-wait');
				this.#toggleTitleEditor(saveButton, false);
			}
		}
		async #modifyTitle(newValue) {
			if (this.#documentData.title === newValue) {
				return;
			}
			try {
				const titleData = await this.#api.modifyTitle(this.#documentData.uid, newValue);
				this.#documentData.title = newValue;
				this.emit('titleChange', {
					uid: this.#documentData.uid,
					title: newValue,
					blankTitle: titleData.blankTitle
				});
			} catch (e) {
				console.error(e);
			}
		}
		#showMenu(menuId, bindElement) {
			let menu = main_popup.MenuManager.getMenuById(menuId);
			if (!menu) {
				menu = main_popup.MenuManager.create({
					id: menuId,
					bindElement,
					items: this.#getMenuItems(menuId, bindElement),
					autoHide: true,
					events: {
						onPopupClose: () => main_core.Dom.attr(bindElement, 'aria-expanded', 'false')
					}
				});
			}
			menu.getPopupWindow().setBindElement(bindElement);
			main_core.Dom.attr(bindElement, 'aria-expanded', menu.getPopupWindow().isShown() ? 'false' : 'true');
			menu.toggle();
		}
		#getMenuItems(menuId, bindElement) {
			const closeMenu = () => main_popup.MenuManager.getMenuById(menuId)?.close();
			const menuButtons = [{
				text: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_EDIT_BUTTON'),
				dataset: {
					testid: 'sign-document-block-menu-edit'
				},
				onclick: (event, item) => {
					this.emit('edit', {
						documentData: this.#documentData,
						bindElement: event?.currentTarget ?? item?.getLayout?.()?.item ?? bindElement,
						closeMenu
					});
				}
			}, {
				text: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_BUTTON'),
				dataset: {
					testid: 'sign-document-block-menu-replace'
				},
				onclick: () => {
					closeMenu();
					this.#openReplaceFileDialog();
				}
			}];
			if (!this.#isTemplateMode) {
				menuButtons.push({
					text: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_DELETE_BUTTON'),
					dataset: {
						testid: 'sign-document-block-menu-delete'
					},
					onclick: () => {
						closeMenu();
						this.emit('delete', {
							id: this.#documentData.id,
							uid: this.#documentData.uid,
							blankId: this.#documentData.blankId
						});
					}
				});
			}
			if (this.#documentData.id) {
				menuButtons.push({
					text: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_DOWNLOAD_BUTTON'),
					dataset: {
						testid: 'sign-document-block-menu-download'
					},
					onclick: () => {
						closeMenu();
						this.#downloadBlank();
					}
				});
			}
			return menuButtons;
		}
		#downloadBlank() {
			if (!this.#documentData.isBlankDownloadable) {
				ui_notification.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_DOWNLOAD_ERROR')
				});
				return;
			}
			const url = this.#api.getBlankDownloadUrlByDocument(this.#documentData.id);
			const link = document.createElement('a');
			link.href = url;
			link.download = '';
			main_core.Dom.style(link, 'display', 'none');
			main_core.Dom.append(link, document.body);
			link.click();
			main_core.Dom.remove(link);
		}
		#createReplaceConfirm() {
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
				returnFocusElement: this.#menuButton
			});
		}
		async #openReplaceFileDialog() {
			if (this.#replaceConfirm || this.#options.isLoading) {
				return;
			}
			this.#replaceConfirm = this.#createReplaceConfirm();
			const result = await this.#replaceConfirm.open();
			this.#replaceConfirm = null;
			if (!result) {
				return;
			}
			if (!Array.isArray(result)) {
				if (result.error === 'invalid-extension') {
					this.#showReplaceInvalidExtensionPopup();
				} else {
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
				confirmReplacement: actualNewFileIsDocx => {
					return this.#confirmReplacement(actualNewFileIsDocx, newFileIsDocx);
				}
			});
		}
		async #confirmReplacement(newFileIsDocx, confirmedFileIsDocx) {
			if (this.#replaceConfirm || !main_core.Type.isBoolean(newFileIsDocx) || !this.#layout?.isConnected) {
				return false;
			}
			if (newFileIsDocx === confirmedFileIsDocx) {
				return true;
			}
			this.#replaceConfirm = this.#createReplaceConfirm();
			const result = await this.#replaceConfirm.confirm(newFileIsDocx);
			this.#replaceConfirm = null;
			if (result && !Array.isArray(result)) {
				this.#showReplaceSourceError();
			}
			return Array.isArray(result);
		}
		#showReplaceSourceError() {
			const message = main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_SOURCE_UNAVAILABLE');
			// the balloon carries the outcome for the eye only and takes no focus
			ui_a11y.LiveAnnouncer.announce(message, 'assertive');
			ui_notification.UI.Notification.Center.notify({
				content: message
			});
		}
		#showReplaceInvalidExtensionPopup() {
			const message = main_core.Loc.getMessage('SIGN_DOCUMENT_BLOCK_REPLACE_INVALID_EXTENSION_AUTO_HINT');
			// the popup closes itself in seconds and never takes the focus, so the rejected file is
			// announced separately - and the announcement reaches the user even without the anchor
			ui_a11y.LiveAnnouncer.announce(message, 'assertive');
			if (!this.#menuButton || !this.#menuButton.isConnected) {
				return;
			}
			setTimeout(() => {
				if (!this.#menuButton?.isConnected) {
					return;
				}
				const buttonWidth = this.#menuButton.getBoundingClientRect().width;
				const popupWidth = 280;
				const angleLeftOffset = 40;
				const arrowHalfWidth = 15;
				const offsetLeft = Math.round((buttonWidth - popupWidth) / 2 + angleLeftOffset);
				const angleOffset = Math.round(popupWidth / 2 - arrowHalfWidth);
				const popup = new main_popup.Popup({
					id: `sign-b2e-document-replace-invalid-ext-${this.#documentData.id}`,
					bindElement: this.#menuButton,
					content: message,
					padding: 10,
					offsetLeft,
					angle: {
						position: 'top',
						offset: angleOffset
					},
					darkMode: true,
					width: popupWidth,
					autoHide: true,
					cacheable: false,
					bindOptions: {
						position: 'bottom'
					}
				});
				popup.show();
				setTimeout(() => popup.close(), 7000);
			}, 200);
		}
	}

	exports.DocumentBlock = DocumentBlock;
	exports.getAllowedReplaceExtensions = getAllowedReplaceExtensions;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Event, BX.Main, BX.UI.Accessibility, BX.UI.Notification, BX.UI.Dialogs);
//# sourceMappingURL=document-block.bundle.js.map
