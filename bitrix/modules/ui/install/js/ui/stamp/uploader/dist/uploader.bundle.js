/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core_events, main_core, ui_uploader_core, ui_dialogs_messagebox, ui_sidepanel_layout, ui_buttons, main_loader, ui_draganddrop_draggable) {
	'use strict';

	class Header {
		cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			this.setOptions(options);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		setValue(value) {
			if (main_core.Type.isString(value) || main_core.Type.isNumber(value)) {
				this.getValueLayout().textContent = value;
			}
		}
		getValueLayout() {
			return this.cache.remember('valueLayout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-header-text-value">
					<span title="${main_core.Text.encode(this.getOptions().contact.label)}">${main_core.Text.encode(this.getOptions().contact.label)}</span>
				</div>
			`;
			});
		}
		getChangeContactButton() {
			return this.cache.remember('changeContactButton', () => {
				return new ui_buttons.Button({
					text: main_core.Loc.getMessage('UI_STAMP_UPLOADER_HEADER_CHANGE_CONTACT_BUTTON_LABEL'),
					size: ui_buttons.Button.Size.EXTRA_SMALL,
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					round: true
				});
			});
		}
		getLayout() {
			return this.cache.remember('headerLayout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-header">
					<div class="ui-stamp-uploader-header-icon">
						<div class="ui-stamp-uploader-header-icon-image"></div>
					</div>
					<div class="ui-stamp-uploader-header-text">
						<div class="ui-stamp-uploader-header-text-label">
							${main_core.Loc.getMessage('UI_STAMP_UPLOADER_HEADER_TITLE')}
						</div>
						${this.getValueLayout()}
					</div>
					<div class="ui-stamp-uploader-header-action">
						
					</div>
				</div>
			`;
			});
		}
		appendTo(target) {
			if (main_core.Type.isDomNode(target)) {
				main_core.Dom.append(this.getLayout(), target);
			}
		}
		prependTo(target) {
			if (main_core.Type.isDomNode(target)) {
				main_core.Dom.prepend(this.getLayout(), target);
			}
		}
		renderTo(target) {
			this.appendTo(target);
		}
	}

	class UploadLayout {
		cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			this.setOptions(options);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-upload-layout">
					${this.getOptions().children.map(item => item.getLayout())}
				</div>
			`;
			});
		}
	}

	class Dropzone extends main_core_events.EventEmitter {
		cache = new main_core.Cache.MemoryCache();
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.UI.Stamp.Uploader.Dropzone');
			this.subscribeFromOptions(options.events);
			this.setOptions(options);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-dropzone">
					<div class="ui-stamp-uploader-dropzone-icon"></div>
					<div class="ui-stamp-uploader-dropzone-header">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_DROPZONE_HEADER')}
					</div>
					<div class="ui-stamp-uploader-dropzone-text">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_DROPZONE_TEXT')}
					</div>
				</div>
			`;
			});
		}
	}

	class ActionPanel extends main_core_events.EventEmitter {
		cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setEventNamespace('BX.UI.Stamp.Uploader.ActionPanel');
			this.subscribeFromOptions(options.events);
			this.setOptions(options);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getCropButton() {
			return this.cache.remember('cropButton', () => {
				const onClick = event => {
					event.preventDefault();
					this.emit('onCropClick');
				};
				return main_core.Tag.render`
				<div 
					class="ui-stamp-uploader-crop-button"
					onclick="${onClick}"
				>
					${main_core.Loc.getMessage('UI_STAMP_UPLOADER_CROP_BUTTON_LABEL')}
				</div>
			`;
			});
		}
		getApplyButton() {
			return this.cache.remember('applyButton', () => {
				return new ui_buttons.ApplyButton({
					color: ui_buttons.Button.Color.PRIMARY,
					size: ui_buttons.Button.Size.EXTRA_SMALL,
					round: true,
					onclick: () => {
						this.emit('onApplyClick');
					}
				});
			});
		}
		getCancelButton() {
			return this.cache.remember('cancelButton', () => {
				return new ui_buttons.CancelButton({
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					size: ui_buttons.Button.Size.EXTRA_SMALL,
					round: true,
					onclick: () => {
						this.emit('onCancelClick');
					}
				});
			});
		}
		getCropActionsLayout() {
			return this.cache.remember('cropActionsLayout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-action-crop-actions" hidden>
					${this.getApplyButton().render()}
					${this.getCancelButton().render()}
				</div>
			`;
			});
		}
		showCropAction() {
			main_core.Dom.show(this.getCropActionsLayout());
			main_core.Dom.hide(this.getCropButton());
		}
		hideCropActions() {
			main_core.Dom.hide(this.getCropActionsLayout());
			main_core.Dom.show(this.getCropButton());
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-action-panel">
					${this.getCropActionsLayout()}
					${this.getCropButton()}
				</div>
			`;
			});
		}
		disable() {
			main_core.Dom.addClass(this.getLayout(), 'ui-stamp-uploader-action-panel-disabled');
		}
		enable() {
			main_core.Dom.removeClass(this.getLayout(), 'ui-stamp-uploader-action-panel-disabled');
		}
	}

	class Status {
		cache = new main_core.Cache.MemoryCache();
		static formatSize(bytes) {
			if (bytes === 0) {
				return `0 ${main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE_B')}`;
			}
			const sizes = [main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE_B'), main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE_KB'), main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE_MB')];
			const textIndex = Math.floor(Math.log(bytes) / Math.log(1024));
			return {
				number: parseFloat((bytes / Math.pow(1024, textIndex)).toFixed(2)),
				text: sizes[textIndex]
			};
		}
		getUploadStatusLayout() {
			return this.cache.remember('statusLayout', () => {
				const loaderLayout = main_core.Tag.render`
				<div class="ui-stamp-uploader-upload-status-loader"></div>
			`;
				const loader = new main_loader.Loader({
					target: loaderLayout,
					mode: 'inline',
					size: 45
				});
				void loader.show();
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-upload-status">
					${loaderLayout}
					<div class="ui-stamp-uploader-upload-status-text">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_TEXT')}
					</div>
					<div class="ui-stamp-uploader-upload-status-percent">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_PERCENT')}
					</div>
					<div class="ui-stamp-uploader-upload-status-size">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE')}
					</div>
				</div>
			`;
			});
		}
		updateUploadStatus(options = {
			percent: 0,
			size: 0
		}) {
			const percentNode = this.cache.remember('percentNode', () => {
				return this.getUploadStatusLayout().querySelector('.ui-stamp-uploader-upload-status-percent');
			});
			const sizeNode = this.cache.remember('sizeNode', () => {
				return this.getUploadStatusLayout().querySelector('.ui-stamp-uploader-upload-status-size');
			});
			percentNode.innerHTML = main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_PERCENT').replace('{{number}}', `<strong>${main_core.Text.encode(options.percent)}</strong>`);
			const formatted = Status.formatSize(options.size);
			sizeNode.textContent = main_core.Loc.getMessage('UI_STAMP_UPLOADER_UPLOAD_STATUS_SIZE').replace('{{number}}', formatted.number).replace('{{text}}', formatted.text);
		}
		getPreparingStatusLayout() {
			return this.cache.remember('preparingStatusLayout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-preparing-status">
					<div class="ui-stamp-uploader-preparing-status-icon"></div>
					<div class="ui-stamp-uploader-preparing-status-text">
						${main_core.Loc.getMessage('UI_STAMP_UPLOADER_PREPARING_STATUS')}		
					</div>
				</div>
			`;
			});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-status"></div>
			`;
			});
		}
		showUploadStatus(options = {
			reset: false
		}) {
			const layout = this.getLayout();
			const uploadStatusLayout = this.getUploadStatusLayout();
			const preparingStatusLayout = this.getPreparingStatusLayout();
			main_core.Dom.remove(preparingStatusLayout);
			main_core.Dom.append(uploadStatusLayout, layout);
			if (options.reset === true) {
				this.updateUploadStatus({
					percent: 0,
					size: 0
				});
			}
			this.setOpacity(1);
			this.show();
		}
		showPreparingStatus() {
			const layout = this.getLayout();
			const uploadStatusLayout = this.getUploadStatusLayout();
			const preparingStatusLayout = this.getPreparingStatusLayout();
			main_core.Dom.remove(uploadStatusLayout);
			main_core.Dom.append(preparingStatusLayout, layout);
			this.setOpacity(.45);
			this.show();
		}
		setOpacity(value) {
			main_core.Dom.style(this.getLayout(), 'background-color', `rgba(255, 255, 255, ${value})`);
		}
		hide() {
			main_core.Dom.removeClass(this.getLayout(), 'ui-stamp-uploader-status-show');
		}
		show() {
			main_core.Dom.addClass(this.getLayout(), 'ui-stamp-uploader-status-show');
		}
	}

	class Preview extends main_core_events.EventEmitter {
		cache = new main_core.Cache.MemoryCache();
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.UI.Stamp.Uploader');
			this.subscribeFromOptions(options.events);
			this.setOptions(options);
			const draggable = this.cache.remember('draggable', () => {
				return new ui_draganddrop_draggable.Draggable({
					container: this.getLayout(),
					draggable: '.ui-stamp-uploader-preview-crop > div',
					type: ui_draganddrop_draggable.Draggable.HEADLESS,
					context: main_core.Page.getRootWindow()
				});
			});
			draggable.subscribe('start', this.onDragStart.bind(this));
			draggable.subscribe('move', this.onDragMove.bind(this));
			draggable.subscribe('end', this.onDragEnd.bind(this));
		}
		static #loadImage(file) {
			const fileReader = new FileReader();
			return new Promise(resolve => {
				fileReader.readAsDataURL(file);
				main_core.Event.bindOnce(fileReader, 'loadend', () => {
					const image = new Image();
					image.src = fileReader.result;
					main_core.Event.bindOnce(image, 'load', () => {
						resolve(image);
					});
				});
			});
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getDraggable() {
			return this.cache.get('draggable');
		}
		getDevicePixelRatio() {
			return window.devicePixelRatio;
		}
		getCanvas() {
			const canvas = this.cache.remember('canvas', () => {
				return main_core.Tag.render`
				<canvas class="ui-stamp-uploader-preview-canvas"></canvas>
			`;
			});
			const timeoutId = setTimeout(() => {
				if (main_core.Type.isDomNode(canvas.parentElement) && !this.cache.has('adjustCanvas')) {
					const parentRect = {
						width: canvas.parentElement.clientWidth,
						height: canvas.parentElement.clientHeight
					};
					if (parentRect.width > 0 && parentRect.height > 0) {
						void this.cache.remember('adjustCanvas', () => {
							const ratio = this.getDevicePixelRatio();
							canvas.width = parentRect.width * ratio;
							canvas.height = parentRect.height * ratio;
							main_core.Dom.style(canvas, {
								width: `${parentRect.width}px`,
								height: `${parentRect.height}px`
							});
							const context2d = canvas.getContext('2d');
							const {
								context2d: context2dOptions = {}
							} = this.getOptions();
							if (main_core.Type.isPlainObject(context2dOptions)) {
								Object.assign(context2d, context2dOptions);
							}
							context2d.scale(ratio, ratio);
						});
					}
				}
				clearTimeout(timeoutId);
			});
			return canvas;
		}
		getImagePreviewLayout() {
			return this.cache.remember('imagePreviewLayout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-preview-image">
					${this.getCanvas()}
				</div>
			`;
			});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div 
					class="ui-stamp-uploader-preview" 
					title="${main_core.Loc.getMessage('UI_STAMP_UPLOADER_PREVIEW_TITLE')}"
				>
					${this.getImagePreviewLayout()}
					${this.getCropControl()}
				</div>
			`;
			});
		}
		clear() {
			const canvas = this.getCanvas();
			const context = canvas.getContext('2d');
			context.clearRect(0, 0, canvas.width, canvas.height);
		}
		setSourceImage(image) {
			this.cache.set('sourceImage', image);
		}
		getSourceImage() {
			return this.cache.get('sourceImage', null);
		}
		setSourceImageRect(rect) {
			this.cache.set('sourceImageRect', rect);
		}
		getSourceImageRect() {
			return this.cache.get('sourceImageRect', {});
		}
		setCurrentDrawOptions(drawOptions) {
			this.cache.set('currentDrawOptions', drawOptions);
		}
		getCurrentDrawOptions() {
			return this.cache.get('currentDrawOptions', {});
		}
		applyCrop() {
			const cropRect = this.getCropRect();
			const drawOptions = this.getCurrentDrawOptions();
			const sourceImageRect = this.getSourceImageRect();
			const imageScaleRatio = sourceImageRect.width / drawOptions.dWidth;
			const canvas = this.getCanvas();
			const cropOptions = {
				sX: (cropRect.left - drawOptions.dX) * imageScaleRatio,
				sY: (cropRect.top - drawOptions.dY) * imageScaleRatio,
				sWidth: cropRect.width * imageScaleRatio,
				sHeight: cropRect.height * imageScaleRatio,
				dWidth: cropRect.width,
				dHeight: cropRect.height,
				dX: (canvas.clientWidth - cropRect.width) / 2,
				dY: (canvas.clientHeight - cropRect.height) / 2
			};
			return this.renderImage(this.getSourceImage(), cropOptions);
		}
		renderImage(file, drawOptions = {}) {
			const canvas = this.getCanvas();
			const context2d = canvas.getContext('2d');
			return Preview.#loadImage(file).then(sourceImage => {
				const sourceImageRect = {
					width: sourceImage.width,
					height: sourceImage.height
				};
				const scaleRatio = Math.min(canvas.clientWidth / sourceImageRect.width, canvas.clientHeight / sourceImageRect.height);
				const preparedDrawOptions = {
					sX: 0,
					sY: 0,
					sWidth: sourceImageRect.width,
					sHeight: sourceImageRect.height,
					dX: (canvas.clientWidth - sourceImageRect.width * scaleRatio) / 2,
					dY: (canvas.clientHeight - sourceImageRect.height * scaleRatio) / 2,
					dWidth: sourceImageRect.width * scaleRatio,
					dHeight: sourceImageRect.height * scaleRatio,
					...drawOptions
				};
				this.setSourceImageRect(sourceImageRect);
				this.setCurrentDrawOptions(preparedDrawOptions);
				this.clear();
				context2d.drawImage(sourceImage, preparedDrawOptions.sX, preparedDrawOptions.sY, preparedDrawOptions.sWidth, preparedDrawOptions.sHeight, preparedDrawOptions.dX, preparedDrawOptions.dY, preparedDrawOptions.dWidth, preparedDrawOptions.dHeight);
			});
		}
		setInitialCropRect(rect) {
			this.cache.set('initialCropRect', rect);
		}
		getInitialCropRect() {
			return this.cache.get('initialCropRect');
		}
		getCropControl() {
			return this.cache.remember('cropControl', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-preview-crop">
					<div class="ui-stamp-uploader-preview-crop-top"></div>
					<div class="ui-stamp-uploader-preview-crop-right"></div>
					<div class="ui-stamp-uploader-preview-crop-bottom"></div>
					<div class="ui-stamp-uploader-preview-crop-left"></div>
					<div class="ui-stamp-uploader-preview-crop-rotate"></div>
				</div>
			`;
			});
		}
		#setIsCropEnabled(value) {
			this.cache.set('isCropEnabled', value);
		}

		// The preview is shown either in a slider of the portal window or right in the document of a frame:
		// the handles are dragged with the mouse events of the window they are shown in.
		#bindDragToLayoutWindow() {
			const context = this.getLayout().ownerDocument.defaultView;
			const draggable = this.getDraggable();
			if (context && draggable.getOptions().context !== context) {
				draggable.setOptions({
					...draggable.getOptions(),
					context
				});
			}
		}
		isCropEnabled() {
			return this.cache.get('isCropEnabled', false);
		}
		enableCrop() {
			this.#bindDragToLayoutWindow();
			this.renderImage(this.getSourceImage()).then(() => {
				const control = this.getCropControl();
				const drawOptions = this.getCurrentDrawOptions();
				main_core.Dom.style(control, {
					top: `${drawOptions.dY}px`,
					bottom: `${drawOptions.dY}px`,
					left: `${drawOptions.dX}px`,
					right: `${drawOptions.dX}px`
				});
				main_core.Dom.addClass(control, 'ui-stamp-uploader-preview-crop-show');
				this.#setIsCropEnabled(true);
			});
		}
		disableCrop() {
			main_core.Dom.removeClass(this.getCropControl(), 'ui-stamp-uploader-preview-crop-show');
			this.#setIsCropEnabled(false);
		}
		onDragStart() {
			const cropControl = this.getCropControl();
			this.setInitialCropRect({
				top: main_core.Text.toNumber(main_core.Dom.style(cropControl, 'top')),
				left: main_core.Text.toNumber(main_core.Dom.style(cropControl, 'left')),
				right: main_core.Text.toNumber(main_core.Dom.style(cropControl, 'right')),
				bottom: main_core.Text.toNumber(main_core.Dom.style(cropControl, 'bottom'))
			});
		}
		onDragMove(event) {
			const data = event.getData();
			const initialRect = this.getInitialCropRect();
			const drawOptions = this.getCurrentDrawOptions();
			const requiredOffset = 20;
			const canvasWidth = drawOptions.dX + drawOptions.dWidth + drawOptions.dX;
			const canvasHeight = drawOptions.dY + drawOptions.dHeight + drawOptions.dY;
			if (data.source.matches('.ui-stamp-uploader-preview-crop-right')) {
				const position = Math.max(Math.min(initialRect.right - data.offsetX, canvasWidth - initialRect.left - requiredOffset), drawOptions.dX);
				main_core.Dom.style(this.getCropControl(), 'right', `${position}px`);
			}
			if (data.source.matches('.ui-stamp-uploader-preview-crop-left')) {
				const position = Math.max(Math.min(initialRect.left + data.offsetX, canvasWidth - initialRect.right - requiredOffset), drawOptions.dX);
				main_core.Dom.style(this.getCropControl(), 'left', `${position}px`);
			}
			if (data.source.matches('.ui-stamp-uploader-preview-crop-top')) {
				const position = Math.max(drawOptions.dY, Math.min(initialRect.top + data.offsetY, canvasHeight - initialRect.bottom - requiredOffset));
				main_core.Dom.style(this.getCropControl(), 'top', `${position}px`);
			}
			if (data.source.matches('.ui-stamp-uploader-preview-crop-bottom')) {
				const position = Math.max(Math.min(canvasHeight - initialRect.top - requiredOffset, initialRect.bottom - data.offsetY), drawOptions.dY);
				main_core.Dom.style(this.getCropControl(), 'bottom', `${position}px`);
			}
		}
		getCropRect() {
			const cropControl = this.getCropControl();
			const width = cropControl.clientWidth;
			const height = cropControl.clientHeight;
			const left = Math.round(main_core.Text.toNumber(main_core.Dom.style(cropControl, 'left')));
			const top = Math.round(main_core.Text.toNumber(main_core.Dom.style(cropControl, 'top')));
			const canvas = this.getCanvas();
			const canvasRect = canvas.getBoundingClientRect();
			const right = canvasRect.width - (left + width);
			const bottom = canvasRect.height - (top + height);
			return {
				width,
				height,
				top,
				left,
				right,
				bottom
			};
		}
		async getValue() {
			const canvas = this.getCanvas();
			return await new Promise(resolve => {
				canvas.toBlob(resolve, 'image/png');
			});
		}
		onDragEnd(event) {}
		show(file) {
			this.setSourceImage(file);
			void this.renderImage(file);
			main_core.Dom.addClass(this.getLayout(), 'ui-stamp-uploader-preview-show');
		}
		hide() {
			main_core.Dom.removeClass(this.getLayout(), 'ui-stamp-uploader-preview-show');
		}
		getFile() {
			const drawOptions = this.getCurrentDrawOptions();
			const canvas = document.createElement('canvas');
			const context2d = canvas.getContext('2d');
			return new Promise(resolve => {
				this.getCanvas().toBlob(blob => {
					void Preview.#loadImage(blob).then(image => {
						const ratio = this.getDevicePixelRatio();
						canvas.width = drawOptions.dWidth * ratio;
						canvas.height = drawOptions.dHeight * ratio;
						context2d.drawImage(image, 0, 0, image.width, image.height, -((image.width - canvas.width) / 2), -((image.height - canvas.height) / 2), image.width, image.height);
						canvas.toBlob(resultBlob => {
							resolve(resultBlob);
						});
					});
				});
			});
		}
	}

	class Message {
		cache = new main_core.Cache.MemoryCache();
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-message">
					<div class="ui-stamp-uploader-message-icon"></div>
					<div class="ui-stamp-uploader-message-text">
						<div class="ui-stamp-uploader-message-text-header">
							${main_core.Loc.getMessage('UI_STAMP_UPLOADER_SLIDER_MESSAGE_TITLE')}
						</div>
						<div class="ui-stamp-uploader-message-text-description">
							${main_core.Loc.getMessage('UI_STAMP_UPLOADER_SLIDER_MESSAGE_DESCRIPTION')}
						</div>
					</div>
				</div>
			`;
			});
		}
	}

	class FileSelect extends main_core_events.EventEmitter {
		cache = new main_core.Cache.MemoryCache();
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.UI.Stamp.Uploader.FileSelect');
			this.subscribeFromOptions(options.events);
			this.setOptions(options);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getTakePhotoButton() {
			return this.cache.remember('takePhotoButton', () => {
				return new ui_buttons.Button({
					text: main_core.Loc.getMessage('UI_STAMP_UPLOADER_TAKE_PHOTO_BUTTON_LABEL'),
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					size: ui_buttons.Button.Size.LARGE,
					icon: ui_buttons.Button.Icon.CAMERA,
					round: true,
					onclick: () => {
						this.emit('onTakePhotoClick');
					}
				});
			});
		}
		getSelectPhotoButton() {
			return this.cache.remember('selectPhotoButton', () => {
				return new ui_buttons.Button({
					text: main_core.Loc.getMessage('UI_STAMP_UPLOADER_SELECT_PHOTO_BUTTON_LABEL_1'),
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					size: ui_buttons.Button.Size.LARGE,
					icon: ui_buttons.Button.Icon.DOWNLOAD,
					round: true,
					onclick: () => {
						this.emit('onTakePhotoClick');
					}
				});
			});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div class="ui-stamp-uploader-file-select">
					<div class="ui-stamp-uploader-file-select-select-photo">
						${this.getSelectPhotoButton().render()}
					</div>
				</div>
			`;
			});
		}
	}

	/**
	 * @namespace BX.UI.Stamp
	 */
	class Uploader extends main_core_events.EventEmitter {
		static Mode = {
			SLIDER: 'slider',
			INLINE: 'inline'
		};
		cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setEventNamespace('BX.UI.Stamp.Uploader');
			this.subscribeFromOptions(options.events);
			this.setOptions(options);
			this.cache.remember('fileUploader', () => {
				const dropzoneLayout = this.getDropzone().getLayout();
				const previewLayout = this.getPreview().getLayout();
				const fileSelectButtonLayout = this.getFileSelect().getLayout();
				main_core.Event.bind(previewLayout, 'click', event => {
					if (this.getPreview().isCropEnabled()) {
						event.stopImmediatePropagation();
					}
				});
				const acceptedFileTypes = ['image/png', 'image/jpeg'];
				return new ui_uploader_core.Uploader({
					controller: this.getOptions().controller?.upload,
					assignAsFile: true,
					browseElement: [dropzoneLayout, previewLayout, fileSelectButtonLayout, this.getHiddenInput()],
					dropElement: [dropzoneLayout, previewLayout],
					imagePreviewHeight: 556,
					imagePreviewWidth: 1000,
					autoUpload: false,
					acceptedFileTypes,
					events: {
						[ui_uploader_core.UploaderEvent.FILE_ADD]: event => {
							const {
								file,
								error
							} = event.getData();
							if (main_core.Type.isNil(error) && ui_uploader_core.Helpers.isValidFileType(file.getBinary(), acceptedFileTypes)) {
								this.getPreview().show(file.getClientPreview());
								this.setUploaderFile(file);
								if (this.getMode() === Uploader.Mode.SLIDER) {
									this.getSliderButtons().saveButton.setDisabled(false);
									this.getActionPanel().enable();
								}
								if (this.getMode() === Uploader.Mode.INLINE) {
									this.getInlineSaveButton().setDisabled(false);
									this.getActionPanel().enable();
								}
								this.setIsChanged(true);
							}
						},
						[ui_uploader_core.UploaderEvent.FILE_UPLOAD_PROGRESS]: event => {
							const {
								progress,
								file
							} = event.getData();
							this.getStatus().updateUploadStatus({
								percent: progress,
								size: file.getSize() / 100 * progress
							});
						},
						[ui_uploader_core.UploaderEvent.FILE_ERROR]: function (event) {
							const {
								error
							} = event.getData();
							Uploader.showAlert(error.getMessage());
						}
					}
				});
			});
		}
		static showAlert(...args) {
			const MessageBox = main_core.Page.getRootWindow().BX?.UI?.Dialogs?.MessageBox;
			if (!main_core.Type.isNil(MessageBox)) {
				MessageBox.alert(...args);
			}
		}
		static showConfirm(options) {
			const Dialogs = main_core.Page.getRootWindow().BX?.UI?.Dialogs;
			const MessageBox = Dialogs?.MessageBox;
			if (!main_core.Type.isNil(MessageBox)) {
				MessageBox.show({
					modal: true,
					buttons: Dialogs.MessageBoxButtons?.OK_CANCEL,
					...options
				});
			}
		}
		setIsChanged(value) {
			this.cache.set('isChanged', value);
		}
		isChanged() {
			return this.cache.get('isChanged', false);
		}
		static #delay(callback, delay) {
			const timeoutId = setTimeout(() => {
				callback();
				clearTimeout(timeoutId);
			}, delay);
		}
		getFileUploader() {
			return this.cache.get('fileUploader');
		}
		setUploaderFile(file) {
			this.cache.set('uploaderFile', file);
		}
		getUploaderFile() {
			return this.cache.get('uploaderFile', null);
		}
		setOptions(options) {
			this.cache.set('options', {
				...options
			});
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getMode() {
			const {
				mode
			} = this.getOptions();
			if (Object.values(Uploader.Mode).includes(mode)) {
				return mode;
			}
			return Uploader.Mode.SLIDER;
		}
		getHeader() {
			return this.cache.remember('header', () => {
				return new Header(this.getOptions());
			});
		}
		getPreview() {
			return this.cache.remember('preview', () => {
				return new Preview({});
			});
		}
		getFileSelect() {
			return this.cache.remember('fileSelect', () => {
				return new FileSelect({
					events: {
						onTakePhotoClick: () => {
							this.emit('onTakePhotoClick');
						},
						onSelectPhotoClick: () => {}
					}
				});
			});
		}
		getUploadLayout() {
			return this.cache.remember('uploadLayout', () => {
				return new UploadLayout({
					children: [(() => {
						if (this.getMode() === Uploader.Mode.INLINE) {
							return this.getFileSelect();
						}
						return this.getDropzone();
					})(), this.getActionPanel(), this.getStatus(), this.getPreview()]
				});
			});
		}
		getDropzone() {
			return this.cache.remember('dropzone', () => {
				return new Dropzone({});
			});
		}
		getActionPanel() {
			return this.cache.remember('actionPanel', () => {
				return new ActionPanel({
					events: {
						onCropClick: this.onCropClick.bind(this),
						onApplyClick: this.onCropApplyClick.bind(this),
						onCancelClick: this.onCropCancelClick.bind(this)
					}
				});
			});
		}
		onCropApplyClick() {
			this.getPreview().applyCrop();
			this.getPreview().disableCrop();
			this.getActionPanel().hideCropActions();
			this.getInlineSaveButton().setDisabled(false);
			this.getActionPanel().enable();
		}
		onCropCancelClick() {
			this.getPreview().disableCrop();
			this.getActionPanel().hideCropActions();
			this.getInlineSaveButton().setDisabled(false);
			this.getActionPanel().enable();
		}
		onCropClick() {
			this.getPreview().enableCrop();
			this.getActionPanel().showCropAction();
			this.getInlineSaveButton().setDisabled(true);
			this.getActionPanel().enable();
		}
		getStatus() {
			return this.cache.remember('status', () => {
				return new Status();
			});
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				const mode = this.getMode();
				return main_core.Tag.render`
				<div class="ui-stamp-uploader ui-stamp-uploader-mode-${mode}">
					${(() => {
				if (mode === Uploader.Mode.SLIDER) {
					return this.getMessage().getLayout();
				}
				return '';
			})()}
					${this.getHeader().getLayout()}
					${this.getUploadLayout().getLayout()}
					${(() => {
				if (mode === Uploader.Mode.INLINE) {
					return main_core.Tag.render`
								<div class="ui-stamp-uploader-footer">
									${this.getInlineSaveButton().render()}
								</div>
							`;
				}
				return '';
			})()}
					${this.getHiddenInput()}
				</div>
			`;
			});
		}
		getHiddenInput() {
			return this.cache.remember('hiddenInput', () => {
				return main_core.Tag.render`
				<input type="file" name="STAMP_UPLOADER_INPUT" hidden>
			`;
			});
		}
		renderTo(target) {
			if (main_core.Type.isDomNode(target)) {
				main_core.Dom.append(this.getLayout(), target);
			}
		}
		upload() {
			return new Promise(resolve => {
				this.getPreview().getFile().then(blob => {
					this.getFileUploader().addFile(blob);
					const [resultFile] = this.getFileUploader().getFiles();
					resultFile.subscribeOnce(ui_uploader_core.FileEvent.LOAD_COMPLETE, () => {
						this.getPreview().hide();
						const {
							controller
						} = this.getOptions();
						if (!controller) {
							resolve(resultFile);
							return;
						}
						this.getStatus().showUploadStatus({
							reset: true
						});
						resultFile.upload({
							onComplete: () => {
								resolve(resultFile);
							},
							onError: console.error
						});
					});
				});
			});
		}
		getMessage() {
			return this.cache.remember('message', () => {
				return new Message();
			});
		}
		getInlineSaveButton() {
			return this.cache.remember('inlineSaveButton', () => {
				const button = new ui_buttons.Button({
					text: main_core.Loc.getMessage('UI_STAMP_UPLOADER_SAVE_BUTTON_LABEL'),
					color: ui_buttons.Button.Color.PRIMARY,
					size: ui_buttons.Button.Size.LARGE,
					round: true,
					onclick: () => {
						const saveButton = this.getInlineSaveButton();
						saveButton.setWaiting(true);
						this.upload().then(uploaderFile => {
							const {
								controller
							} = this.getOptions();
							if (!controller) {
								return this.emitAsync('onSaveAsync', {
									file: uploaderFile.toJSON()
								});
							}
							return Promise.all([new Promise(resolve => {
								Uploader.#delay(() => {
									this.getPreview().show(uploaderFile.getClientPreview());
									this.getStatus().showPreparingStatus();
									resolve();
								}, 1000);
							}), this.emitAsync('onSaveAsync', {
								file: uploaderFile.toJSON()
							})]);
						}).then(() => {
							this.getStatus().hide();
							Uploader.#delay(() => {
								saveButton.setWaiting(false);
								saveButton.setDisabled(true);
								this.getActionPanel().disable();
							}, 500);
						});
					}
				});
				button.setDisabled(true);
				this.getActionPanel().disable();
				return button;
			});
		}
		setSliderButtons(buttons) {
			this.cache.set('sliderButtons', buttons);
		}
		getSliderButtons() {
			return this.cache.get('sliderButtons', {
				saveButton: null,
				cancelButton: null
			});
		}
		#setPreventConfirmShow(value) {
			this.cache.set('preventConfirmShow', value);
		}
		#isConfirmShowPrevented() {
			return this.cache.get('preventConfirmShow', false);
		}
		show() {
			const SidePanelInstance = main_core.Reflection.getClass('BX.SidePanel.Instance');
			if (main_core.Type.isNil(SidePanelInstance)) {
				return;
			}
			this.getPreview().hide();
			this.getStatus().hide();
			this.getActionPanel().disable();
			SidePanelInstance.open('stampUploader', {
				width: 640,
				contentCallback: () => {
					return ui_sidepanel_layout.Layout.createContent({
						extensions: ['ui.stamp.uploader'],
						content: () => {
							return this.getLayout();
						},
						design: {
							section: false
						},
						buttons: ({
							cancelButton,
							SaveButton
						}) => {
							const saveButton = new SaveButton({
								onclick: () => {
									saveButton.setWaiting(true);
									this.setIsChanged(false);
									this.#setPreventConfirmShow(true);
									this.upload().then(uploaderFile => {
										return Promise.all([new Promise(resolve => {
											Uploader.#delay(() => {
												this.getPreview().show(uploaderFile.getClientPreview());
												this.getStatus().showPreparingStatus();
												resolve();
											}, 1000);
										}), this.emitAsync('onSaveAsync', {
											file: uploaderFile.toJSON()
										})]);
									}).then(() => {
										this.getStatus().hide();
										Uploader.#delay(() => {
											saveButton.setWaiting(false);
											saveButton.setDisabled(true);
											this.getActionPanel().disable();
											const topSlider = BX.SidePanel.Instance.getTopSlider();
											if (topSlider && topSlider.url === 'stampUploader') {
												topSlider.close();
											}
										}, 500);
									});
								}
							});
							saveButton.setDisabled(true);
							this.getActionPanel().disable();
							this.setSliderButtons({
								saveButton,
								cancelButton
							});
							return [saveButton, cancelButton];
						}
					});
				},
				events: {
					onClose: event => {
						if (this.isChanged()) {
							event.denyAction();
							if (!this.#isConfirmShowPrevented()) {
								Uploader.showConfirm({
									message: main_core.Loc.getMessage('UI_STAMP_UPLOADER_SLIDER_CLOSE_CONFIRM'),
									onOk: messageBox => {
										this.setIsChanged(false);
										event.getSlider().close();
										messageBox.close();
									},
									okCaption: main_core.Loc.getMessage('UI_STAMP_UPLOADER_SLIDER_CLOSE_CONFIRM_CLOSE'),
									onCancel: messageBox => {
										messageBox.close();
									},
									cancelCaption: main_core.Loc.getMessage('UI_STAMP_UPLOADER_SLIDER_CLOSE_CONFIRM_CANCEL')
								});
							} else {
								this.setIsChanged(false);
								event.getSlider().close();
							}
						}
					}
				}
			});
		}
	}

	exports.Uploader = Uploader;

})(this.BX.UI.Stamp = this.BX.UI.Stamp || {}, BX.Event, BX, BX.UI.Uploader, BX.UI.Dialogs, BX.UI.SidePanel, BX.UI, BX, BX.UI.DragAndDrop);
//# sourceMappingURL=uploader.bundle.js.map
