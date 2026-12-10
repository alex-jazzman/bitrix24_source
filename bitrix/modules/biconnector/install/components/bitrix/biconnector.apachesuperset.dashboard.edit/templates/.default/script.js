/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, biconnector_dashboardParametersSelector, biconnector_apacheSupersetAnalytics, ui_a11y, biconnector_ahaMoment, biconnector_errorMessage, ui_buttons, ui_entitySelector, main_popup, ui_textEditor, main_loader, ui_uploader_core, ui_uploader_tileWidget, biconnector_shareSetting) {
	'use strict';

	const HINT_DESCRIPTION_ID = 'dashboard-title-field-hint';
	class TitleField {
		#defaultValue;
		#fieldNode;
		#labelNode;
		#hintNode;
		#hintDescriptionNode;
		constructor(defaultValue = '') {
			this.#defaultValue = main_core.Type.isString(defaultValue) ? defaultValue : '';
			this.#fieldNode = null;
			this.#labelNode = null;
			this.#hintNode = null;
			this.#hintDescriptionNode = null;
		}
		render() {
			return main_core.Tag.render`
			<div>
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title">
						<label for="dashboard-title-field">${main_core.Loc.getMessage('DASHBOARD_EDIT_NAME')}</label>
					</div>
				</div>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100 dashboard-title-wrapper">
					<input
						type="text"
						class="ui-ctl-element"
						id="dashboard-title-field"
						data-testid="biconnector-dashboard-edit-title-field"
					>
				</div>
			</div>
		`;
		}
		bind(rootNode) {
			if (!main_core.Type.isDomNode(rootNode)) {
				return;
			}
			this.#fieldNode = rootNode.querySelector('#dashboard-title-field');
			if (main_core.Type.isDomNode(this.#fieldNode)) {
				this.#fieldNode.value = this.#defaultValue;
			}
			this.#labelNode = rootNode.querySelector('.dashboard-params-title');
		}
		setHintVisible(visible) {
			if (visible) {
				this.#showHint();
			} else {
				this.#hideHint();
			}
		}
		#showHint() {
			const hintText = main_core.Loc.getMessage('DASHBOARD_EDIT_TITLE_ATTACH_HINT') ?? '';
			this.#showHintDescription(hintText);
			if (this.#hintNode || !main_core.Type.isDomNode(this.#labelNode)) {
				return;
			}
			if (!BX?.UI?.Hint || !main_core.Type.isFunction(BX.UI.Hint.initNode)) {
				return;
			}
			this.#hintNode = this.#renderHintButton(hintText);
			main_core.Dom.append(this.#hintNode, this.#labelNode);
		}

		/**
		 * The "?" of the name is a button, as the "?" of the groups and the parameters: the focus from the keyboard,
		 * Enter and Space show the hint too; blur and Esc hide it, and Esc then goes no further.
		 */
		#renderHintButton(hintText) {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="dashboard-params-hint-button dashboard-title-hint"
				data-hint="${main_core.Text.encode(hintText)}"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('DASHBOARD_EDIT_TITLE_HINT_ARIA') ?? '')}"
				aria-describedby="${HINT_DESCRIPTION_ID}"
			></button>
		`;
			BX.UI.Hint.initNode(button);
			let isShownByKeyboard = false;
			const show = () => {
				isShownByKeyboard = true;
				BX.UI.Hint.show(button, main_core.Text.encode(hintText), false);
			};
			const hide = () => {
				if (isShownByKeyboard) {
					isShownByKeyboard = false;
					BX.UI.Hint.hide(button);
				}
			};
			main_core.Event.bind(button, 'focus', () => {
				if (button.matches(':focus-visible')) {
					show();
				}
			});
			main_core.Event.bind(button, 'blur', hide);
			main_core.Event.bind(button, 'click', event => {
				if (event.detail === 0) {
					show();
				}
			});
			main_core.Event.bind(button, 'keydown', event => {
				if (event.key === 'Escape' && isShownByKeyboard) {
					event.preventDefault();
					event.stopPropagation();
					hide();
				}
			});
			return main_core.Tag.render`<span class="dashboard-params-hint">${button}</span>`;
		}

		/** The hint opens by the pointer only, so the field is described by a hidden copy of its text. */
		#showHintDescription(hintText) {
			if (this.#hintDescriptionNode || !main_core.Type.isDomNode(this.#fieldNode) || hintText === '') {
				return;
			}
			this.#hintDescriptionNode = new ui_a11y.VisuallyHidden();
			this.#hintDescriptionNode.id = HINT_DESCRIPTION_ID;
			this.#hintDescriptionNode.textContent = hintText;
			main_core.Dom.insertAfter(this.#hintDescriptionNode, this.#fieldNode);
			main_core.Dom.attr(this.#fieldNode, 'aria-describedby', HINT_DESCRIPTION_ID);
		}
		#hideHint() {
			if (this.#hintDescriptionNode) {
				main_core.Dom.remove(this.#hintDescriptionNode);
				this.#hintDescriptionNode = null;
				main_core.Dom.attr(this.#fieldNode, 'aria-describedby', null);
			}
			if (!this.#hintNode) {
				return;
			}
			main_core.Dom.remove(this.#hintNode);
			this.#hintNode = null;
		}
		getValue() {
			return this.#fieldNode?.value ?? '';
		}
		setValue(value) {
			if (this.#fieldNode) {
				this.#fieldNode.value = value;
			}
		}
	}

	class DescriptionField {
		#defaultValue;
		#fieldNode;
		#editor;
		constructor(defaultValue = '') {
			this.#defaultValue = main_core.Type.isString(defaultValue) ? defaultValue : '';
			this.#fieldNode = null;
			this.#editor = null;
		}
		render() {
			return main_core.Tag.render`
			<div
				class="dashboard-description-wrapper dashboard-description-editor"
				id="dashboard-description-field"
			>
			</div>
		`;
		}
		bind(rootNode, labelId = null) {
			if (!main_core.Type.isDomNode(rootNode)) {
				return;
			}
			this.#fieldNode = rootNode.querySelector('#dashboard-description-field');
			if (!main_core.Type.isDomNode(this.#fieldNode)) {
				return;
			}
			this.#editor = new ui_textEditor.BasicEditor({
				content: this.#defaultValue,
				minHeight: 120,
				maxHeight: 360,
				removePlugins: ['BlockToolbar'],
				toolbar: ['bold', 'italic', 'underline', 'strikethrough', '|', 'numbered-list', 'bulleted-list', '|', 'link', 'copilot']
			});
			this.#editor.renderTo(this.#fieldNode);
			// The toolbar is shown under the text, so it follows the text in the DOM too: Tab and a screen reader
			// reach it after the field, as it is seen.
			main_core.Dom.insertAfter(this.#editor.getToolbarContainer(), this.#editor.getScrollerContainer());
			if (main_core.Type.isStringFilled(labelId)) {
				main_core.Dom.attr(this.#editor.getEditableContainer(), 'aria-labelledby', labelId);
			}
		}
		getValue() {
			return this.#editor?.getText() ?? '';
		}
	}

	class GroupsField {
		#defaultValues;
		constructor(defaultValues = {}) {
			this.#defaultValues = main_core.Type.isPlainObject(defaultValues) ? defaultValues : {};
		}
		getDefaultValue() {
			const groupIds = this.#defaultValues?.groups;
			if (!main_core.Type.isArray(groupIds)) {
				return [];
			}
			return this.#normalize(groupIds);
		}
		getValue(selectorValues) {
			const groups = selectorValues?.groups;
			if (!(groups instanceof Set)) {
				return [];
			}
			return this.#normalize([...groups]);
		}
		hasValue(selectorValues) {
			return this.getValue(selectorValues).length > 0;
		}
		#normalize(groupIds) {
			return groupIds.map(groupId => Number(groupId)).filter(groupId => Number.isInteger(groupId) && groupId > 0);
		}
	}

	class ParametersField {
		#defaultValues;
		constructor(defaultValues = {}) {
			this.#defaultValues = main_core.Type.isPlainObject(defaultValues) ? defaultValues : {};
		}
		getDefaultScopes() {
			return this.#normalize(this.#defaultValues?.scopes);
		}
		getDefaultParams() {
			return this.#normalize(this.#defaultValues?.params);
		}
		getValue(selectorValues) {
			const scopes = selectorValues?.scopes;
			const params = selectorValues?.params;
			return {
				scopes: this.#normalize(scopes instanceof Set ? [...scopes] : []),
				params: this.#normalize(params instanceof Set ? [...params] : [])
			};
		}
		#normalize(items) {
			if (!main_core.Type.isArray(items)) {
				return [];
			}
			return items.filter(item => main_core.Type.isStringFilled(item));
		}
	}

	class CoverField {
		static MAX_FILE_SIZE = 10_485_760; // 10 * 1024 * 1024;
		static UPLOADER_CONTROLLER = 'biconnector.integration.ui.fileUploaderController.dashboardInfoUploaderController';
		static TITLE_ID = 'dashboard-cover-field-title';
		#coverImageId;
		#coverImageTempFileId;
		#coverImageSrc;
		#emptyIconPath;
		#dashboardId;
		#fieldNode;
		#previewWrapperNode;
		#previewNode;
		#emptyNode;
		#changeButtonNode;
		#removeButtonNode;
		#loader;
		#uploader;
		#isUploading;
		constructor(defaultValues = {}, dashboardId = 0) {
			this.#coverImageId = this.#normalizeImageId(defaultValues?.coverImageId);
			this.#coverImageTempFileId = null;
			this.#coverImageSrc = main_core.Type.isStringFilled(defaultValues?.coverImageSrc) ? defaultValues.coverImageSrc : '';
			this.#emptyIconPath = main_core.Type.isStringFilled(defaultValues?.emptyIconPath) ? defaultValues.emptyIconPath : '';
			this.#dashboardId = Number.isInteger(dashboardId) ? dashboardId : 0;
			this.#fieldNode = null;
			this.#previewWrapperNode = null;
			this.#previewNode = null;
			this.#emptyNode = null;
			this.#changeButtonNode = null;
			this.#removeButtonNode = null;
			this.#loader = null;
			this.#uploader = null;
			this.#isUploading = false;
		}
		render() {
			const safeEmptyIconPath = main_core.Text.encode(this.#emptyIconPath);
			return main_core.Tag.render`
			<div
				class="dashboard-cover-field"
				id="dashboard-cover-field"
				role="group"
				aria-labelledby="${CoverField.TITLE_ID}"
			>
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title" id="${CoverField.TITLE_ID}">
						${main_core.Loc.getMessage('DASHBOARD_EDIT_COVER')}
					</div>
				</div>
				<div class="dashboard-cover-field-body">
					<div class="dashboard-cover-preview-wrapper">
						<img
							class="dashboard-cover-preview-image"
							data-role="dashboard-cover-preview-image"
							alt=""
						>
						<div class="dashboard-cover-preview-empty" data-role="dashboard-cover-preview-empty">
							<img class="dashboard-cover-preview-empty-image" src="${safeEmptyIconPath}" alt="">
						</div>
					</div>
					<div class="dashboard-cover-actions">
						<div class="dashboard-cover-actions-row">
							<button
								type="button"
								class="ui-btn ui-btn-md --air ui-btn-no-caps --style-outline-accent-2 --with-left-icon dashboard-cover-change-btn"
							>
								<span
									class="ui-icon-set --o-image dashboard-cover-change-btn-icon"
									aria-hidden="true"
								></span>
								<span>${main_core.Loc.getMessage('DASHBOARD_EDIT_COVER_CHANGE')}</span>
							</button>
							<button
								type="button"
								class="ui-btn ui-btn-md --air ui-btn-no-caps --style-outline-no-accent dashboard-cover-remove-btn"
								data-role="dashboard-cover-remove-btn"
								aria-label="${main_core.Loc.getMessage('DASHBOARD_EDIT_COVER_REMOVE')}"
							>
								<span
									class="ui-icon-set --o-trashcan dashboard-cover-remove-btn-icon"
									aria-hidden="true"
								></span>
							</button>
						</div>
						<div class="dashboard-cover-hint">
							${main_core.Loc.getMessage('DASHBOARD_EDIT_COVER_HINT')}
						</div>
					</div>
				</div>
			</div>
		`;
		}
		bind(rootNode) {
			if (!main_core.Type.isDomNode(rootNode)) {
				return;
			}
			this.#fieldNode = rootNode.querySelector('#dashboard-cover-field');
			if (!main_core.Type.isDomNode(this.#fieldNode)) {
				return;
			}
			this.#previewNode = this.#fieldNode.querySelector('[data-role="dashboard-cover-preview-image"]');
			this.#previewWrapperNode = this.#fieldNode.querySelector('.dashboard-cover-preview-wrapper');
			this.#emptyNode = this.#fieldNode.querySelector('[data-role="dashboard-cover-preview-empty"]');
			this.#changeButtonNode = this.#fieldNode.querySelector('.dashboard-cover-change-btn');
			this.#removeButtonNode = this.#fieldNode.querySelector('[data-role="dashboard-cover-remove-btn"]');
			if (main_core.Type.isDomNode(this.#removeButtonNode)) {
				main_core.Event.bind(this.#removeButtonNode, 'click', this.#handleRemoveClick.bind(this));
			}
			this.#initUploader();
			this.#renderState();
		}
		getValue() {
			return this.#coverImageId;
		}
		getTempFileId() {
			return this.#coverImageTempFileId;
		}
		#initUploader() {
			if (!main_core.Type.isDomNode(this.#changeButtonNode)) {
				return;
			}
			this.#uploader = new ui_uploader_core.Uploader({
				controller: CoverField.UPLOADER_CONTROLLER,
				controllerOptions: {
					dashboardId: this.#dashboardId
				},
				multiple: false,
				allowReplaceSingle: true,
				autoUpload: true,
				acceptOnlyImages: true,
				maxFileSize: CoverField.MAX_FILE_SIZE,
				events: {
					onBeforeBrowse: this.#handleBeforeBrowse.bind(this),
					onUploadStart: this.#handleUploadStart.bind(this),
					onUploadComplete: this.#handleUploadComplete.bind(this),
					onError: this.#handleUploadError.bind(this),
					'File:onError': this.#handleUploadError.bind(this)
				}
			});
			const browseElements = [this.#changeButtonNode];
			if (main_core.Type.isDomNode(this.#emptyNode)) {
				browseElements.push(this.#emptyNode);
			}
			this.#uploader.assignBrowse(browseElements);
			if (main_core.Type.isDomNode(this.#previewWrapperNode)) {
				this.#uploader.assignDropzone(this.#previewWrapperNode);
			}
		}
		#handleBeforeBrowse(event) {
			// "Change" stays focusable while a file is uploaded, so its click is turned down here.
			if (this.#isUploading) {
				event.preventDefault();
			}
		}
		#handleUploadStart() {
			this.#setUploading(true);
		}
		#handleUploadComplete() {
			this.#setUploading(false);
			const file = this.#uploader?.getFiles()?.[0];
			if (!file || !file.isComplete()) {
				return;
			}
			const realFileId = this.#normalizeImageId(file.getCustomData('realFileId'));
			if (realFileId === null) {
				this.#showUploadError();
				return;
			}
			this.#coverImageId = realFileId;
			this.#coverImageTempFileId = this.#resolveTempFileId(file);
			this.#coverImageSrc = main_core.Type.isStringFilled(file.getPreviewUrl()) ? file.getPreviewUrl() : '';
			this.#renderState();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DASHBOARD_EDIT_COVER_UPLOADED_ARIA') ?? '');
		}
		#handleUploadError(event) {
			this.#setUploading(false);
			const message = event?.getData?.()?.error?.getMessage?.();
			this.#showUploadError(message);
		}
		#handleRemoveClick(event) {
			event.preventDefault();
			if (this.#isUploading) {
				return;
			}
			const file = this.#uploader?.getFiles()?.[0];
			if (file) {
				this.#uploader?.removeFile(file);
			}
			this.#coverImageId = null;
			this.#coverImageTempFileId = null;
			this.#coverImageSrc = '';
			this.#renderState();
		}
		#renderState() {
			const hasCover = this.#coverImageId !== null;
			const hasPreview = hasCover && main_core.Type.isStringFilled(this.#coverImageSrc);
			if (main_core.Type.isDomNode(this.#previewNode)) {
				if (hasPreview) {
					this.#previewNode.src = this.#coverImageSrc;
					main_core.Dom.style(this.#previewNode, 'display', 'block');
				} else {
					this.#previewNode.removeAttribute('src');
					main_core.Dom.style(this.#previewNode, 'display', 'none');
				}
			}
			if (main_core.Type.isDomNode(this.#emptyNode)) {
				main_core.Dom.style(this.#emptyNode, 'display', hasPreview ? 'none' : 'flex');
			}
			if (main_core.Type.isDomNode(this.#removeButtonNode)) {
				const isRemoveDisabled = !hasCover || this.#isUploading;
				// A disabled button drops the focus to the page, so the focus goes on to "Change" first.
				if (isRemoveDisabled && document.activeElement === this.#removeButtonNode) {
					this.#changeButtonNode?.focus();
				}
				this.#removeButtonNode.disabled = isRemoveDisabled;
				main_core.Dom.toggleClass(this.#removeButtonNode, 'ui-btn-disabled', isRemoveDisabled);
			}
		}
		#setUploading(isUploading) {
			this.#isUploading = isUploading;
			if (main_core.Type.isDomNode(this.#fieldNode)) {
				main_core.Dom.toggleClass(this.#fieldNode, 'dashboard-cover-field-uploading', isUploading);
				main_core.Dom.attr(this.#fieldNode, 'aria-busy', isUploading ? 'true' : null);
			}
			if (main_core.Type.isDomNode(this.#changeButtonNode)) {
				// Not disabled natively: the focus stays on the button while the file is uploaded.
				main_core.Dom.attr(this.#changeButtonNode, 'aria-disabled', isUploading ? 'true' : null);
				main_core.Dom.toggleClass(this.#changeButtonNode, 'ui-btn-disabled', isUploading);
			}
			if (isUploading) {
				this.#getLoader()?.show();
			} else if (this.#loader?.isShown()) {
				this.#loader.hide();
			}
			this.#renderState();
		}
		#getLoader() {
			if (!main_core.Type.isDomNode(this.#previewWrapperNode)) {
				return null;
			}
			if (!(this.#loader instanceof main_loader.Loader)) {
				this.#loader = new main_loader.Loader({
					target: this.#previewWrapperNode,
					size: 48,
					strokeWidth: 3,
					color: 'rgba(255, 255, 255, 0.92)'
				});
			}
			return this.#loader;
		}
		#normalizeImageId(value) {
			const imageId = Number(value);
			return Number.isInteger(imageId) && imageId > 0 ? imageId : null;
		}
		#resolveTempFileId(file) {
			const tempFileId = file?.getServerFileId?.() ?? file?.getServerId?.();
			if (!main_core.Type.isStringFilled(tempFileId)) {
				return null;
			}
			return tempFileId.includes('.') ? tempFileId : null;
		}
		#showUploadError(message = null) {
			const errorMessage = main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('DASHBOARD_EDIT_COVER_UPLOAD_ERROR');
			BX.UI.Notification.Center.notify({
				content: main_core.Text.encode(errorMessage)
			});
		}
	}

	class GalleryField {
		static MAX_FILE_SIZE = 10_485_760; // 10 * 1024 * 1024;
		static MAX_FILE_COUNT = 20;
		static UPLOADER_CONTROLLER = 'biconnector.integration.ui.fileUploaderController.dashboardInfoUploaderController';
		#dashboardId;
		#defaultImageIds;
		#defaultFiles;
		#fieldNode;
		#widgetContainerNode;
		#widget;
		constructor(defaultValues = {}, dashboardId = 0) {
			this.#dashboardId = Number.isInteger(dashboardId) ? dashboardId : 0;
			this.#defaultImageIds = this.#normalizeImageIds(defaultValues?.galleryImageIds);
			this.#defaultFiles = this.#normalizeInitialFiles(defaultValues?.galleryImages);
			this.#fieldNode = null;
			this.#widgetContainerNode = null;
			this.#widget = null;
		}
		render() {
			return main_core.Tag.render`
			<div class="dashboard-gallery-field" id="dashboard-gallery-field">
				<div class="dashboard-gallery-field-widget" data-role="dashboard-gallery-widget"></div>
			</div>
		`;
		}
		bind(rootNode) {
			if (!main_core.Type.isDomNode(rootNode)) {
				return;
			}
			this.#fieldNode = rootNode.querySelector('#dashboard-gallery-field');
			if (!main_core.Type.isDomNode(this.#fieldNode)) {
				return;
			}
			this.#widgetContainerNode = this.#fieldNode.querySelector('[data-role="dashboard-gallery-widget"]');
			if (!main_core.Type.isDomNode(this.#widgetContainerNode)) {
				return;
			}
			this.#initWidget();
			this.#customizeDropAreaLabel();
		}
		getValue() {
			const files = this.#widget?.getUploader()?.getFiles();
			if (!main_core.Type.isArray(files)) {
				return [];
			}
			const imageIds = [];
			files.forEach(file => {
				const imageId = this.#resolveImageId(file);
				if (imageId !== null) {
					imageIds.push(imageId);
				}
			});
			return this.#normalizeImageIds(imageIds);
		}
		getTempFileIds() {
			const files = this.#widget?.getUploader()?.getFiles();
			if (!main_core.Type.isArray(files)) {
				return [];
			}
			const tempFileIds = [];
			files.forEach(file => {
				const tempFileId = this.#resolveTempFileId(file);
				if (tempFileId !== null) {
					tempFileIds.push(tempFileId);
				}
			});
			return [...new Set(tempFileIds)];
		}
		hasPendingUploads() {
			const files = this.#widget?.getUploader()?.getFiles();
			if (!main_core.Type.isArray(files)) {
				return false;
			}
			return files.some(file => {
				const isClientFile = file?.getOrigin?.() === ui_uploader_core.FileOrigin.CLIENT;
				const isCompleted = file?.isComplete?.() === true;
				const isFailed = file?.isFailed?.() === true;
				return isClientFile && !isCompleted && !isFailed;
			});
		}
		#initWidget() {
			if (!main_core.Type.isDomNode(this.#widgetContainerNode)) {
				return;
			}
			this.#widget = new ui_uploader_tileWidget.TileWidget({
				controller: GalleryField.UPLOADER_CONTROLLER,
				controllerOptions: {
					dashboardId: this.#dashboardId
				},
				files: main_core.Type.isArrayFilled(this.#defaultFiles) ? this.#defaultFiles : this.#defaultImageIds,
				multiple: true,
				autoUpload: true,
				acceptOnlyImages: true,
				maxFileSize: GalleryField.MAX_FILE_SIZE,
				maxFileCount: GalleryField.MAX_FILE_COUNT,
				events: {
					onError: this.#handleUploadError.bind(this),
					'File:onError': this.#handleUploadError.bind(this)
				}
			}, {
				showSettingsButton: false,
				showItemMenuButton: true,
				removeFromServer: false
			});
			this.#widget.renderTo(this.#widgetContainerNode);
			this.#widget.getAdapter().subscribe('Item:onAdd', this.#customizeDropAreaLabel.bind(this));
			this.#widget.getAdapter().subscribe('Item:onRemove', this.#customizeDropAreaLabel.bind(this));
		}
		#customizeDropAreaLabel() {
			const dropLabelNode = this.#fieldNode?.querySelector('.ui-tile-uploader-drop-label');
			if (!main_core.Type.isDomNode(dropLabelNode)) {
				return;
			}
			const message = main_core.Loc.getMessage('DASHBOARD_EDIT_GALLERY_DROP_TEXT') ?? '';
			dropLabelNode.innerHTML = main_core.Text.encode(message).replace('#LINK_START#', '<span class="dashboard-gallery-upload-link" ' + 'data-testid="biconnector-dashboard-gallery-upload-link">').replace('#LINK_END#', '</span>');
		}
		#resolveImageId(file) {
			const realFileId = this.#normalizeImageId(file?.getCustomData?.('realFileId'));
			if (realFileId !== null) {
				return realFileId;
			}
			const serverFileId = this.#normalizeImageId(file?.getServerFileId?.() ?? file?.getServerId?.());
			if (serverFileId !== null) {
				return serverFileId;
			}
			return null;
		}
		#resolveTempFileId(file) {
			const tempFileId = file?.getServerFileId?.() ?? file?.getServerId?.();
			if (!main_core.Type.isStringFilled(tempFileId)) {
				return null;
			}
			return tempFileId.includes('.') ? tempFileId : null;
		}
		#normalizeImageIds(values) {
			if (!main_core.Type.isArray(values)) {
				return [];
			}
			const unique = new Set();
			values.forEach(value => {
				const imageId = Number(value);
				if (Number.isInteger(imageId) && imageId > 0) {
					unique.add(imageId);
				}
			});
			return [...unique];
		}
		#normalizeInitialFiles(values) {
			if (!main_core.Type.isArray(values)) {
				return [];
			}
			return values.filter(item => main_core.Type.isPlainObject(item)).map(item => {
				const imageId = this.#normalizeImageId(item.serverFileId ?? item.serverId ?? item.id ?? item?.customData?.realFileId);
				if (imageId === null) {
					return null;
				}
				const file = {
					serverFileId: imageId,
					name: main_core.Type.isStringFilled(item.name) ? item.name : `${imageId}.jpg`,
					customData: {
						...(main_core.Type.isPlainObject(item.customData) ? item.customData : {}),
						realFileId: imageId
					}
				};
				if (main_core.Type.isStringFilled(item.type)) {
					file.type = item.type;
				}
				if (main_core.Type.isNumber(item.size) && item.size >= 0) {
					file.size = item.size;
				}
				if (main_core.Type.isStringFilled(item.serverPreviewUrl)) {
					file.serverPreviewUrl = item.serverPreviewUrl;
				}
				if (main_core.Type.isStringFilled(item.downloadUrl)) {
					file.downloadUrl = item.downloadUrl;
				}
				if (main_core.Type.isNumber(item.width) && item.width > 0) {
					file.width = item.width;
					file.serverPreviewWidth = item.width;
				}
				if (main_core.Type.isNumber(item.height) && item.height > 0) {
					file.height = item.height;
					file.serverPreviewHeight = item.height;
				}
				return file;
			}).filter(item => item !== null);
		}
		#normalizeImageId(value) {
			if (main_core.Type.isNumber(value) && Number.isInteger(value) && value > 0) {
				return value;
			}
			if (!main_core.Type.isString(value)) {
				return null;
			}
			const normalizedValue = value.trim();
			if (!/^\d+$/.test(normalizedValue)) {
				return null;
			}
			const imageId = Number(normalizedValue);
			return Number.isInteger(imageId) && imageId > 0 ? imageId : null;
		}
		#handleUploadError(event) {
			const message = event?.getData?.()?.error?.getMessage?.();
			const errorMessage = main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('DASHBOARD_EDIT_GALLERY_UPLOAD_ERROR');
			BX.UI.Notification.Center.notify({
				content: main_core.Text.encode(errorMessage)
			});
		}
	}

	// The block applies the setting by its own request, so the field takes no part in the form save.
	class ShareSettingField {
		#block;
		constructor(dashboardId, state) {
			this.#block = new biconnector_shareSetting.ShareSettingBlock({
				dashboardId,
				state
			});
		}
		render() {
			return main_core.Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-share-setting-section">
				<div class="ui-entity-editor-section-content">
					<div class="ui-entity-editor-content-block">
						${this.#block.render()}
					</div>
				</div>
			</div>
		`;
		}
	}

	const DESCRIPTION_TITLE_ID = 'dashboard-edit-description-title';
	const SAVE_REASON_ID = 'dashboard-edit-save-reason';
	class SupersetDashboardEditManager {
		#props;
		#node;
		#paramsSelector;
		#saveButton;
		#saveReasonNode = null;
		#isSaving = false;
		#isSaveUnavailable = false;
		#attachedExternalId = null;
		#attachedPublished = null;
		#snapshotTitle = null;
		#attachedCardNode = null;
		#detachButton = null;
		#attachAhaMomentShown = false;
		#titleField;
		#descriptionField;
		#groupsField;
		#parametersField;
		#coverField;
		#galleryField;
		constructor(props) {
			this.#props = props;
			this.#node = document.querySelector(`#${this.#props.nodeId}`);
			this.#paramsSelector = null;
			this.#saveButton = null;
			this.#titleField = new TitleField(this.#props?.defaultValues?.title ?? '');
			this.#descriptionField = new DescriptionField(this.#props?.defaultValues?.description ?? '');
			this.#groupsField = new GroupsField(this.#props?.defaultValues ?? {});
			this.#parametersField = new ParametersField(this.#props?.defaultValues ?? {});
			this.#coverField = new CoverField({
				...(this.#props?.defaultValues ?? {}),
				emptyIconPath: this.#props?.emptyCoverIconPath ?? ''
			}, this.#props?.dashboardId ?? 0);
			this.#galleryField = new GalleryField(this.#props?.defaultValues ?? {}, this.#props?.dashboardId ?? 0);
			if (!main_core.Type.isDomNode(this.#node)) {
				return;
			}
			this.#render();
			this.#saveButton = ui_buttons.ButtonManager.createFromNode(document.querySelector('#dashboard-button-save'));
			this.#saveButton?.getContainer().setAttribute('data-testid', 'biconnector-dashboard-edit-save-button');
			this.#bindUnavailableSave();
			this.#setSaveUnavailable(true);
			this.#describeSaveReason(this.#isGroupMissing(this.#paramsSelector?.getValues()));
			main_core_events.EventEmitter.subscribe('BIConnector.DashboardParamsSelector:initCompleted', this.#onParamSelectorInit.bind(this));
			main_core_events.EventEmitter.subscribe('BIConnector.DashboardParamsSelector:onChange', this.#onSelectorChange.bind(this));
		}
		#render() {
			const mainSection = this.#getMainSection();
			main_core.Dom.append(mainSection, this.#node);
			this.#titleField.bind(this.#node);
			this.#coverField.bind(this.#node);
			this.#paramsSelector = new biconnector_dashboardParametersSelector.DashboardParametersSelector({
				groups: new Set(this.#groupsField.getDefaultValue()),
				scopes: new Set(this.#parametersField.getDefaultScopes()),
				params: new Set(this.#parametersField.getDefaultParams()),
				paramList: this.#props.paramList,
				requiredParamList: this.#props.requiredParamList,
				activeUrlParamsSelector: this.#props.activeUrlParamsSelector,
				isAllowedClearGroups: this.#props.isAllowedClearGroups,
				isNewDashboard: !this.#props.isEditMode
			});
			const parametersContainer = mainSection.querySelector('[data-role="dashboard-main-parameters"]');
			if (main_core.Type.isDomNode(parametersContainer)) {
				main_core.Dom.append(this.#paramsSelector.getLayout(), parametersContainer);
			}
			main_core.Dom.append(this.#getDescriptionSection(), this.#node);
			this.#descriptionField.bind(this.#node, DESCRIPTION_TITLE_ID);
			main_core.Dom.append(this.#getGallerySection(), this.#node);
			this.#galleryField.bind(this.#node);
			if (this.#props.isEditMode && this.#props.shareSetting) {
				const shareSettingField = new ShareSettingField(this.#props.dashboardId, this.#props.shareSetting);
				main_core.Dom.append(shareSettingField.render(), this.#node);
			}
		}
		#getTopBlock() {
			return main_core.Tag.render`
			<div class="dashboard-edit-top-block">
				<div class="dashboard-edit-top-block-text">
					${main_core.Loc.getMessage('DASHBOARD_EDIT_TOP_BLOCK')}
				</div>
			</div>
		`;
		}
		onMoreButtonClick() {
			const button = document.querySelector('.dashboard-edit-more-btn');
			if (!button) {
				return;
			}
			const menuId = 'dashboard-edit-more-menu';
			const openedMenu = main_popup.MenuManager.getMenuById(menuId);
			if (openedMenu) {
				openedMenu.close();
				return;
			}
			const angleOffset = Math.round(button.offsetWidth / 2 + main_popup.Popup.getOption('angleMinTop'));
			const setExpanded = expanded => {
				button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			};
			const menu = main_popup.MenuManager.create({
				id: menuId,
				// The menu is named as the button that opens it.
				ariaLabel: main_core.Loc.getMessage('DASHBOARD_EDIT_MORE_BUTTON_ARIA'),
				closeByEsc: true,
				focusTrap: {
					initialFocus: 'container'
				},
				cacheable: false,
				angle: {
					offset: angleOffset
				},
				autoHide: true,
				bindElement: button,
				items: [{
					text: main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_MENU_ITEM'),
					dataset: {
						testid: 'biconnector-dashboard-edit-attach-menu-item'
					},
					onclick: () => {
						menu.close();
						this.#openAttachPopup();
					}
				}],
				events: {
					onShow: () => setExpanded(true),
					onClose: () => setExpanded(false),
					onDestroy: () => setExpanded(false)
				}
			});
			menu.show();
		}
		#openAttachPopup() {
			let selectedItem = null;
			let attached = false;
			const returnFocus = () => {
				if (!attached) {
					this.#focusMoreButton();
				}
			};
			const attachButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_CONFIRM'),
				dataset: {
					testid: 'biconnector-dashboard-edit-attach-confirm'
				},
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => {
					attached = Boolean(selectedItem);
					this.#handleAttachConfirm(selectedItem, dialog);
				}
			});
			attachButton.setDisabled(true);
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_CANCEL'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => {
					dialog.hide();
					dialog.destroy();
					returnFocus();
				}
			});
			const buttonsContainer = main_core.Tag.render`
			<div class="dashboard-attach-popup-buttons"></div>
		`;
			main_core.Dom.append(attachButton.getContainer(), buttonsContainer);
			main_core.Dom.append(cancelButton.getContainer(), buttonsContainer);
			const closeButton = this.#renderAttachCloseButton();
			const titleId = `dashboard-attach-popup-title-${main_core.Text.getRandom(8)}`;
			const headerContent = main_core.Tag.render`
			<div class="dashboard-attach-popup-header">
				<div class="dashboard-attach-popup-header-text">
					<div class="dashboard-attach-popup-header-title" id="${titleId}">
						${main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_DIALOG_TITLE')}
					</div>
					<div class="dashboard-attach-popup-header-subtitle">
						${main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_DIALOG_SUBTITLE')}
					</div>
				</div>
				${closeButton}
			</div>
		`;
			main_core.Event.bind(closeButton, 'click', () => {
				dialog.hide();
				dialog.destroy();
				returnFocus();
			});
			const dialog = new ui_entitySelector.Dialog({
				id: 'biconnector-attach-superset-dashboard',
				multiple: false,
				hideOnSelect: false,
				hideOnDeselect: false,
				enableSearch: true,
				showAvatars: true,
				compactView: false,
				dynamicLoad: true,
				width: 512,
				height: 470,
				entities: [{
					id: 'biconnector-superset-unlinked-dashboard',
					dynamicLoad: true
				}],
				recentTabOptions: {
					stub: true,
					stubOptions: {
						title: main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_EMPTY_TITLE')
					}
				},
				header: headerContent,
				headerOptions: {
					containerClass: 'dashboard-attach-popup-header-container'
				},
				footer: buttonsContainer,
				footerOptions: {
					containerClass: 'dashboard-attach-popup-footer-container'
				},
				popupOptions: {
					overlay: true,
					autoHide: false,
					animation: 'fading-slide',
					className: 'dashboard-attach-popup biconnector-dashboard-attach-dialog',
					ariaLabelledBy: titleId
				},
				events: {
					// Esc only hides the dialog; the focus would otherwise drop to the body when no focus trap restores it.
					onHide: returnFocus,
					'Item:onSelect': event => {
						selectedItem = event.getData().item;
						attachButton.setDisabled(false);
					},
					'Item:onDeselect': () => {
						selectedItem = null;
						attachButton.setDisabled(true);
					}
				}
			});
			dialog.show();
		}
		#renderAttachCloseButton() {
			return main_core.Tag.render`
			<button
				type="button"
				class="dashboard-attach-popup-close"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACH_CLOSE_ARIA') ?? '')}"
			>
				<span class="ui-icon-set --cross-l" aria-hidden="true"></span>
			</button>
		`;
		}
		#handleAttachConfirm(selectedItem, dialog) {
			if (!selectedItem) {
				return;
			}
			const customData = selectedItem.getCustomData();
			const externalId = Number(customData.get('externalId'));
			const published = Boolean(customData.get('published'));
			const title = String(customData.get('title') ?? '');
			dialog.hide();
			dialog.destroy();
			if (this.#attachedExternalId === null) {
				this.#snapshotTitle = this.#titleField.getValue();
			}
			this.#attachedExternalId = externalId;
			this.#attachedPublished = published;
			this.#titleField.setValue(title);
			this.#titleField.setHintVisible(true);
			this.#renderAttachedCard(title);
			this.#detachButton?.getContainer().focus();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACHED_ANNOUNCE_ARIA', {
				'#TITLE#': title
			}) ?? '');
			this.#showAttachAhaMoment();
		}
		#renderAttachedCard(title) {
			this.#removeAttachedCard();
			const container = this.#node;
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			this.#detachButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACHED_CARD_DETACH'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.MEDIUM,
				onclick: () => this.#detachDashboard()
			});
			this.#attachedCardNode = main_core.Tag.render`
			<div class="dashboard-edit-attached-card" data-testid="biconnector-dashboard-edit-attached-card">
				<div class="dashboard-edit-attached-card-text">
					<div class="dashboard-edit-attached-card-title">${main_core.Loc.getMessage('DASHBOARD_EDIT_ATTACHED_CARD_TITLE')}</div>
					<div
						class="dashboard-edit-attached-card-subtitle"
						data-testid="biconnector-dashboard-edit-attached-card-title"
					>${main_core.Text.encode(title ?? '')}</div>
				</div>
			</div>
		`;
			main_core.Dom.append(this.#detachButton.getContainer(), this.#attachedCardNode);
			main_core.Dom.prepend(this.#attachedCardNode, container);
		}
		#removeAttachedCard() {
			if (this.#attachedCardNode) {
				main_core.Dom.remove(this.#attachedCardNode);
				this.#attachedCardNode = null;
				this.#detachButton = null;
			}
		}
		#showAttachAhaMoment() {
			if (this.#attachAhaMomentShown) {
				return;
			}
			const options = this.#props.attachAhaMoment;
			if (!main_core.Type.isPlainObject(options) || options.canShow !== true) {
				return;
			}
			const bindElement = this.#attachedCardNode?.querySelector('.dashboard-edit-attached-card-subtitle');
			if (!main_core.Type.isDomNode(bindElement)) {
				return;
			}
			this.#attachAhaMomentShown = true;
			const ahaMoment = new biconnector_ahaMoment.AhaMoment({
				...options,
				compact: true,
				title: main_core.Loc.getMessage('DASHBOARD_EDIT_AHA_TITLE'),
				description: main_core.Loc.getMessage('DASHBOARD_EDIT_AHA_TEXT'),
				bindElement,
				popupAlignment: 'start'
			});
			ahaMoment.show();
		}
		#detachDashboard() {
			if (this.#snapshotTitle !== null) {
				this.#titleField.setValue(this.#snapshotTitle);
				this.#snapshotTitle = null;
			}
			this.#attachedExternalId = null;
			this.#attachedPublished = null;
			this.#titleField.setHintVisible(false);
			this.#removeAttachedCard();
			document.querySelector('.dashboard-edit-more-btn')?.focus();
		}
		#focusMoreButton() {
			document.querySelector('.dashboard-edit-more-btn')?.focus({
				preventScroll: true
			});
		}
		#getDescriptionSection() {
			return main_core.Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-description-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-info-circle dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span id="${DESCRIPTION_TITLE_ID}">
								${main_core.Loc.getMessage('DASHBOARD_EDIT_DESCRIPTION_SECTION_TITLE') ?? ''}
							</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="dashboard-edit-description-alert">
						${main_core.Loc.getMessage('DASHBOARD_EDIT_DESCRIPTION_SECTION_HINT') ?? ''}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#descriptionField.render()}
					</div>
				</div>
			</div>
		`;
		}
		#getMainSection() {
			return main_core.Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-main-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-file dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span>${main_core.Loc.getMessage('DASHBOARD_EDIT_MAIN_SECTION_TITLE') ?? ''}</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="ui-entity-editor-content-block dashboard-edit-main-top-block">
						${this.#getTopBlock()}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#titleField.render()}
					</div>
					<div class="ui-entity-editor-content-block" data-role="dashboard-main-parameters"></div>
					<div class="ui-entity-editor-content-block">
						${this.#coverField.render()}
					</div>
				</div>
			</div>
		`;
		}
		#getGallerySection() {
			return main_core.Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-gallery-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-image dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span>${main_core.Loc.getMessage('DASHBOARD_EDIT_GALLERY_SECTION_TITLE') ?? ''}</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="dashboard-edit-gallery-alert">
						${main_core.Loc.getMessage('DASHBOARD_EDIT_GALLERY_SECTION_HINT') ?? ''}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#galleryField.render()}
					</div>
				</div>
			</div>
		`;
		}
		#onParamSelectorInit() {
			this.#updateSaveButtonState();
		}
		#onSelectorChange() {
			this.#updateSaveButtonState();
		}
		#updateSaveButtonState() {
			if (!this.#saveButton || this.#isSaving) {
				return;
			}
			const isDisabled = this.#isGroupMissing(this.#paramsSelector?.getValues());
			this.#setSaveUnavailable(isDisabled);
			this.#describeSaveReason(isDisabled);
		}

		/**
		 * The unavailable save keeps the look of a disabled button but stays in Tab, so its reason can be heard:
		 * `aria-disabled` instead of the native disabled.
		 */
		#setSaveUnavailable(isUnavailable) {
			const saveButtonNode = this.#saveButton?.getContainer();
			if (!main_core.Type.isDomNode(saveButtonNode)) {
				return;
			}
			this.#isSaveUnavailable = isUnavailable;
			this.#saveButton.setState(isUnavailable ? ui_buttons.ButtonState.DISABLED : null);
			main_core.Dom.attr(saveButtonNode, 'aria-disabled', isUnavailable ? 'true' : null);
		}

		/**
		 * A click on the unavailable save (a mouse, Enter or Space) reaches neither the save of the form
		 * nor the button panel, which would put the button into waiting.
		 */
		#bindUnavailableSave() {
			const saveButtonNode = this.#saveButton?.getContainer();
			if (!main_core.Type.isDomNode(saveButtonNode)) {
				return;
			}
			main_core.Event.bind(saveButtonNode, 'click', event => {
				if (this.#isSaveUnavailable) {
					event.preventDefault();
					event.stopImmediatePropagation();
				}
			}, {
				capture: true
			});
		}
		#isGroupMissing(selectorData) {
			const hasGroups = this.#groupsField.hasValue(selectorData);
			return !hasGroups && (!this.#props.isEditMode || !this.#props.isAllowedClearGroups);
		}

		/**
		 * Why the save is unavailable is the description of the button and of the groups.
		 */
		#describeSaveReason(isGroupMissing) {
			const saveButtonNode = this.#saveButton?.getContainer();
			if (!main_core.Type.isDomNode(saveButtonNode)) {
				return;
			}
			if (!isGroupMissing) {
				saveButtonNode.removeAttribute('aria-describedby');
				this.#paramsSelector?.setGroupsDescription(null);
				return;
			}
			if (!this.#saveReasonNode) {
				const reason = main_core.Loc.getMessage('DASHBOARD_EDIT_SAVE_NEED_GROUP_ARIA') ?? '';
				this.#saveReasonNode = main_core.Tag.render`<span id="${SAVE_REASON_ID}" hidden>${main_core.Text.encode(reason)}</span>`;
				main_core.Dom.insertAfter(this.#saveReasonNode, saveButtonNode);
			}
			main_core.Dom.attr(saveButtonNode, 'aria-describedby', SAVE_REASON_ID);
			this.#paramsSelector?.setGroupsDescription(SAVE_REASON_ID);
		}

		/**
		 * The button stays focusable while the form is saved: a native disabled would drop the focus to the body.
		 */
		#setSaving(isSaving) {
			this.#isSaving = isSaving;
			this.#saveButton.setState(isSaving ? ui_buttons.ButtonState.WAITING : null);
			main_core.Dom.attr(this.#saveButton.getContainer(), 'aria-disabled', isSaving ? 'true' : null);
		}
		#onSaveFailed(errorHtml) {
			BX.UI.Notification.Center.notify({
				content: errorHtml
			});
			this.#setSaving(false);
			this.#updateSaveButtonState();
			this.#saveButton.getContainer().focus();
		}

		// noinspection JSUnusedGlobalSymbols
		onClickSave() {
			if (!this.#saveButton || this.#isSaving || this.#isSaveUnavailable) {
				return;
			}
			const selectorData = this.#paramsSelector?.getValues() ?? {
				groups: new Set(),
				scopes: new Set(),
				params: new Set()
			};
			if (this.#galleryField.hasPendingUploads()) {
				BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(main_core.Loc.getMessage('DASHBOARD_EDIT_GALLERY_UPLOAD_IN_PROGRESS') ?? '')
				});
				setTimeout(() => {
					const saveButtonContainer = this.#saveButton.getContainer();
					main_core.Dom.removeClass(saveButtonContainer, ui_buttons.ButtonState.WAITING);
				}, 0);
				return;
			}
			const currentTitle = this.#titleField.getValue();
			const currentDescription = this.#descriptionField.getValue();
			const currentGroups = this.#groupsField.getValue(selectorData);
			const currentGalleryIds = this.#galleryField.getValue();
			const saveData = {
				title: currentTitle,
				description: currentDescription,
				coverImage: {
					id: this.#coverField.getValue(),
					tempFileId: this.#coverField.getTempFileId()
				},
				galleryImage: {
					ids: currentGalleryIds,
					tempFileIds: this.#galleryField.getTempFileIds()
				},
				groups: currentGroups,
				...this.#parametersField.getValue(selectorData)
			};
			if (this.#attachedExternalId !== null) {
				saveData.externalId = this.#attachedExternalId;
				saveData.externalPublished = this.#attachedPublished;
			}
			this.#setSaving(true);
			main_core.ajax.runComponentAction(this.#props.componentName, 'save', {
				mode: 'class',
				signedParameters: this.#props.signedParameters,
				data: {
					data: saveData
				}
			}).then(response => {
				const dashboard = response?.data?.dashboard;
				if (!dashboard) {
					this.#onSaveFailed(main_core.Text.encode(main_core.Loc.getMessage('DASHBOARD_EDIT_SAVE_RESPONSE_ERROR') ?? ''));
					return;
				}
				if (!this.#props.isEditMode) {
					biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('new', 'report_new', {
						type: 'custom',
						c_element: 'new_button'
					});
					window.open(dashboard.detailUrl, '_blank')?.focus();
				} else {
					this.#sendEditAnalytics(currentTitle, currentDescription, currentGroups, currentGalleryIds);
				}
				parent.BX.Event.EventEmitter.emit('BIConnector.CreateForm:onDashboardCreated', {
					dashboard
				});
				parent.BX.Event.EventEmitter.emit('BIConnector.CreateForm:onDashboardSaved', {
					dashboard,
					isEditMode: this.#props.isEditMode
				});
				BX.SidePanel.Instance.getTopSlider().close();
			}).catch(response => {
				this.#onSaveFailed(biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('DASHBOARD_EDIT_SAVE_ERROR')));
			});
		}
		#sendEditAnalytics(currentTitle, currentDescription, currentGroups, currentGalleryIds) {
			const defaults = this.#props.defaultValues ?? {};
			const analyticsBase = {
				type: 'custom',
				c_element: 'edit_card_report'
			};
			if (currentTitle !== (defaults.title ?? '')) {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'change_name', {
					...analyticsBase,
					status: 'success'
				});
			}
			const defaultGroups = (defaults.groups ?? []).map(Number).sort().join(',');
			const newGroups = currentGroups.map(Number).sort().join(',');
			if (newGroups !== defaultGroups) {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'change_group', {
					...analyticsBase,
					status: 'success'
				});
			}
			if (currentDescription !== (defaults.description ?? '')) {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'change_description', {
					...analyticsBase,
					status: 'success'
				});
			}
			const defaultGalleryIds = (defaults.galleryImageIds ?? []).map(Number).sort().join(',');
			const newGalleryIds = currentGalleryIds.map(Number).sort().join(',');
			if (newGalleryIds !== defaultGalleryIds) {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'change_files', {
					...analyticsBase,
					status: 'success'
				});
			}
		}
	}

	main_core.Reflection.namespace('BX.BIConnector').SupersetDashboardEditManager = SupersetDashboardEditManager;

	exports.SupersetDashboardEditManager = SupersetDashboardEditManager;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX.BIConnector, BX.BIConnector, BX.UI.Accessibility, BX.BIConnector, BX.BIConnector, BX.UI, BX.UI.EntitySelector, BX.Main, BX.UI.TextEditor, BX, BX.UI.Uploader, BX.UI.Uploader, BX.BIConnector.ShareSetting);
