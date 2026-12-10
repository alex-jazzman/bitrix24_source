/* eslint-disable */
(function (main_core, main_core_events) {
	'use strict';

	class ImageInput {
		onUploaderIsInitedHandler = this.handleOnUploaderIsInited.bind(this);
		values = new Map();
		newValues = new Map();
		static imageInputInstances = new Map();
		static PROCESS_STATUS = 'PROCESS';
		static WAIT_STATUS = 'WAIT';
		static getById(id) {
			return ImageInput.imageInputInstances.get(id) || null;
		}
		constructor(id, options = {}) {
			this.id = id;
			this.wrapper = BX(id);
			if (!this.wrapper) {
				return;
			}
			this.productId = options.productId;
			this.skuId = options.skuId;
			this.iblockId = options.iblockId;
			this.saveable = options.saveable;
			this.inputId = options.inputId;
			this.inputAriaLabel = options.inputAriaLabel;
			this.ajaxStatus = ImageInput.WAIT_STATUS;
			if (options.hideAddButton === true) {
				const addButton = this.wrapper.querySelector('[data-role="image-add-button"]');
				if (main_core.Type.isDomNode(addButton)) {
					addButton.style.display = 'none';
				}
			}
			if (main_core.Type.isObject(options.values)) {
				for (const key in options.values) {
					if (!options.values.hasOwnProperty(key)) {
						continue;
					}
					this.values.set(key, options.values[key]);
				}
			}
			const isLabelled = this.labelFileInput();
			if (this.isSaveable() || !isLabelled) {
				main_core_events.EventEmitter.subscribe('onUploaderIsInited', this.onUploaderIsInitedHandler);
			}
			ImageInput.imageInputInstances.set(this.id, this);
		}
		isSaveable() {
			return this.saveable === true;
		}
		labelFileInput() {
			if (!main_core.Type.isStringFilled(this.inputId) || !main_core.Type.isStringFilled(this.inputAriaLabel)) {
				return true;
			}

			// The file input is created by BX.UI.FileInput (main) without a label
			const fileInput = document.getElementById(`${this.inputId}_input`);
			if (main_core.Type.isDomNode(fileInput)) {
				fileInput.setAttribute('aria-label', this.inputAriaLabel);
				return true;
			}
			return false;
		}
		handleOnUploaderIsInited(event) {
			const [id, uploader] = event.getCompatData();
			if (!main_core.Type.isStringFilled(this.inputId) || this.inputId !== id) {
				return;
			}
			this.labelFileInput();
			if (!this.isSaveable()) {
				this.unsubscribeEvents();
				return;
			}
			this.uploaderFieldMap = new Map();
			main_core_events.EventEmitter.subscribe(uploader, 'onFileIsDeleted', this.onFileDelete.bind(this));
			main_core_events.EventEmitter.subscribe(uploader, 'onFileIsUploaded', this.onFileUpload.bind(this));
			main_core_events.EventEmitter.subscribe(uploader, 'onDone', this.onDone.bind(this));
			main_core_events.EventEmitter.subscribe(uploader, 'onQueueIsChanged', this.onQueueIsChanged.bind(this));
		}
		unsubscribeEvents() {
			main_core_events.EventEmitter.unsubscribe('onUploaderIsInited', this.onUploaderIsInitedHandler);
		}
		unsubscribeImageInputEvents() {
			if (main_core.Reflection.getClass('BX.UI.ImageInput')) {
				const imageInput = BX.UI.ImageInput.getById(this.inputId);
				if (imageInput) {
					imageInput.unsubscribeEvents();
				}
			}
		}
		getId() {
			return this.id;
		}
		setId(id) {
			this.id = id;
		}
		onFileDelete(event) {
			const [,,, file] = event.getCompatData();
			const inputName = file.input_name;
			if (main_core.Type.isNil(inputName)) {
				return null;
			}
			this.values.delete(inputName);
			if (this.isSaveable()) {
				this.save();
			}
		}
		onQueueIsChanged(event) {
			const [, type, itemId, uploaderItem] = event.getCompatData();
			const image = uploaderItem.file;
			if (type === 'add' && 'input_name' in image && main_core.Type.isNil(this.uploaderFieldMap.get(itemId))) {
				this.uploaderFieldMap.set(itemId, image['input_name']);
			}
		}
		onDone() {
			if (this.newValues.size > 0 && this.isSaveable()) {
				this.save();
			}
			this.newValues.clear();
		}
		onFileUpload(event) {
			const [itemId,, params] = event.getCompatData();
			if (!this.isSaveable() || !main_core.Type.isObject(params) || !('file' in params) || !('files' in params.file) || !('default' in params.file.files)) {
				return;
			}
			this.#sendEvent({
				tool: 'catalog',
				category: 'product_selector',
				event: 'image_upload'
			});
			const currentUploadedFile = params['file']['files']['default'];
			const photoItem = {
				fileId: itemId,
				data: {
					name: currentUploadedFile.name,
					type: currentUploadedFile.type,
					tmp_name: currentUploadedFile.path,
					size: currentUploadedFile.size,
					error: null
				}
			};
			const fileFieldName = this.uploaderFieldMap.get(itemId) || itemId;
			this.values.set(fileFieldName, photoItem);
			this.newValues.set(fileFieldName, photoItem);
		}
		save() {
			if (this.submitFileTimeOut) {
				clearTimeout(this.submitFileTimeOut);
			}
			const requestId = main_core.Text.getRandom(20);
			this.refreshImageSelectorId = requestId;
			this.submitFileTimeOut = setTimeout(() => {
				const values = {};
				this.values.forEach((file, id) => {
					values[id] = file;
				});
				main_core.ajax.runAction('catalog.productSelector.saveMorePhoto', {
					json: {
						productId: this.productId,
						variationId: this.skuId,
						iblockId: this.iblockId,
						imageValues: values
					}
				}).then(response => {
					if (!this.refreshImageSelectorId === requestId) {
						return;
					}
					this.values.clear();
					if (main_core.Type.isObject(response.data?.values)) {
						for (const key in response.data.values) {
							if (!response.data.values.hasOwnProperty(key)) {
								continue;
							}
							this.values.set(key, response.data.values[key]);
						}
					}
					main_core.Runtime.html(this.wrapper, response.data.input);
					main_core_events.EventEmitter.emit('Catalog.ImageInput::save', [this.id, this.inputId, response]);
				});
			}, 500);
		}
		#sendEvent(data) {
			main_core.Runtime.loadExtension('ui.analytics').then(exports => {
				const {
					sendData
				} = exports;
				sendData(data);
			}).catch(() => {
				console.error("catalog.image.input: can't load ui.analytics");
			});
		}
	}
	main_core.Reflection.namespace('BX.Catalog').ImageInput = ImageInput;

})(BX, BX.Event);
//# sourceMappingURL=script.js.map
