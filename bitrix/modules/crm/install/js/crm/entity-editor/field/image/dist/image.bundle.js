/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core_events, main_core) {
	'use strict';

	/* eslint-disable max-classes-per-file -- The accepted PHOTO subtype shares the image extension entry point. */
	class EntityEditorImage extends BX.UI.EntityEditorImage {
		loadInput() {
			const context = {};
			if (this._schemeElement) {
				context.ownerEntityTypeId = this._schemeElement.getDataIntegerParam('ownerEntityTypeId', null);
				context.ownerEntityId = this._schemeElement.getDataIntegerParam('ownerEntityId', null);
				context.ownerEntityCategoryId = this._schemeElement.getDataIntegerParam('ownerEntityCategoryId', null);
				context.permissionToken = this._schemeElement.getDataStringParam('permissionToken', null);
			}
			main_core.ajax.runAction('crm.entity.renderImageInput', {
				data: {
					entityTypeName: this._editor.getEntityTypeName(),
					entityId: this._editor.getEntityId(),
					fieldName: this.getDataKey(),
					fieldValue: this.getValue(),
					context
				}
			}).then(result => {
				const assets = result.data.assets;
				const assetsToLoad = [...(assets.hasOwnProperty('css') ? assets.css : []), ...(assets.hasOwnProperty('js') ? assets.js : [])];
				BX.load(assetsToLoad, () => {
					if (assets.hasOwnProperty('string')) {
						Promise.all(assets.string.map(stringValue => main_core.Runtime.html(null, stringValue))).then(() => {
							this.onEditorHtmlLoad(result.data.html);
						});
					} else {
						this.onEditorHtmlLoad(result.data.html);
					}
				});
			}, result => {
				this.onEditorHtmlLoad(result.errors[0].message);
			});
		}
		onEditorHtmlLoad(html) {
			if (this._mode === BX.UI.EntityEditorMode.edit && this._innerWrapper) {
				main_core.Runtime.html(this._innerWrapper, html);
				BX.addCustomEvent(window, "onAfterPopupShow", this._dialogShowHandler);
				BX.addCustomEvent(window, "onPopupClose", this._dialogCloseHandler);
				setTimeout(() => {
					this.bindFileEvents();
				}, 500);
			}
		}
		static create(id, settings) {
			const self = new BX.Crm.EntityEditorImage();
			self.initialize(id, settings);
			return self;
		}
	}

	/* eslint-disable no-underscore-dangle -- Inherited UI entity-editor model and layout slots are a legacy ABI. */
	class EntityEditorPersonPhoto extends EntityEditorImage {
		#photoValue;
		#photoUploader = null;
		#photoWidget = null;
		#photoPending = false;
		#photoReleased = false;
		#photoInputGeneration = 0;
		async loadInput() {
			const generation = ++this.#photoInputGeneration;
			const wrapper = this._innerWrapper;
			this.unbindFileEvents();
			try {
				const [result, uploader, widget] = await Promise.all([main_core.ajax.runAction('crm.entity.renderImageInput', {
					data: {
						entityTypeName: this._editor.getEntityTypeName(),
						entityId: this._editor.getEntityId(),
						fieldName: this.getDataKey(),
						fieldValue: 0,
						context: {
							categoryId: this._model.getField('CATEGORY_ID', 0)
						}
					}
				}), main_core.Runtime.loadExtension('ui.uploader.core'), main_core.Runtime.loadExtension('ui.uploader.tile-widget')]);
				if (this.#isCurrentInput(generation, wrapper)) {
					this.#renderInput(result.data.additionalParams, generation, wrapper, uploader, widget);
				}
			} catch (result) {
				if (this.#isCurrentInput(generation, wrapper)) {
					wrapper.textContent = result?.errors?.[0]?.message || main_core.Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT');
				}
			}
		}
		#isCurrentInput(generation, wrapper) {
			return generation === this.#photoInputGeneration && !this.#photoReleased && main_core.Type.isDomNode(wrapper) && wrapper === this._innerWrapper && this._mode === BX.UI.EntityEditorMode.edit;
		}
		#renderInput(metadata, generation, wrapper, uploader, widget) {
			const {
				FileOrigin,
				UploaderEvent
			} = uploader;
			const {
				TileWidget
			} = widget;
			main_core.Dom.clean(wrapper);
			const isCurrentFile = file => this.#isCurrentInput(generation, wrapper) && this.#photoUploader?.getFiles()[0] === file;
			let replacing = false;
			this.#photoWidget = new TileWidget({
				controller: metadata.controller,
				controllerOptions: metadata.controllerOptions,
				multiple: false,
				allowReplaceSingle: false,
				maxFileCount: 1,
				acceptOnlyImages: true,
				maxFileSize: 3_145_728,
				imageMaxFileSize: 3_145_728,
				events: {
					[UploaderEvent.BEFORE_FILES_ADD]: event => {
						if (event.getData().files.length === 1) {
							replacing = true;
							this.#photoUploader.removeFiles({
								removeFromServer: false
							});
							replacing = false;
						}
					},
					[UploaderEvent.FILE_REMOVE]: () => {
						if (!replacing && this.#isCurrentInput(generation, wrapper) && this.#photoUploader?.getFiles().length === 0) {
							this.handlePhotoDelete();
						}
					},
					[UploaderEvent.FILE_ADD_START]: event => {
						if (event.getData().file.getOrigin() === FileOrigin.CLIENT) {
							this.#setPhotoPending(true);
						}
					},
					[UploaderEvent.FILE_UPLOAD_COMPLETE]: event => {
						return this.#adoptPhoto(event.getData().file, metadata, isCurrentFile, uploader);
					},
					[UploaderEvent.FILE_ERROR]: event => {
						const {
							file
						} = event.getData();
						if (isCurrentFile(file)) {
							this.#setPhotoPending(false);
						}
					}
				}
			}, {
				compact: true,
				removeFromServer: false,
				fieldLabel: this.getTitle()
			});
			this.#photoWidget.getAdapter().setRemoveFilesFromServerWhenDestroy(false);
			this.#photoUploader = this.#photoWidget.getUploader();
			if (metadata.savedFile) {
				this.#photoUploader.addFile(metadata.savedFile);
			}
			const widgetContainer = main_core.Dom.create('div');
			main_core.Dom.append(widgetContainer, wrapper);
			this.#photoWidget.renderTo(widgetContainer);
		}
		async #adoptPhoto(file, metadata, isCurrentFile, uploader) {
			if (!isCurrentFile(file)) {
				return;
			}
			try {
				const result = await main_core.ajax.runAction('crm.personphotoupload.adopt', {
					data: {
						nativeToken: file.getServerFileId(),
						uploadToken: metadata.uploadToken,
						context: metadata.context
					}
				});
				if (isCurrentFile(file)) {
					const {
						fileId,
						uploadToken,
						context,
						stagedPreviewUrl
					} = result.data;
					this.#photoValue = {
						fileId,
						uploadToken,
						context
					};
					file.setServerPreview(stagedPreviewUrl, file.getPreviewWidth(), file.getPreviewHeight());
					file.setClientPreview(null);
					this.writePhotoInputs();
					this.markAsChanged();
				}
			} catch (result) {
				if (isCurrentFile(file)) {
					const {
						UploaderEvent,
						UploaderError
					} = uploader;
					this.#photoUploader.emit(UploaderEvent.ERROR, {
						error: new UploaderError('PHOTO_ADOPTION_ERROR', main_core.Text.encode(result?.errors?.[0]?.message || main_core.Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT')))
					});
				}
			} finally {
				if (isCurrentFile(file)) {
					this.#setPhotoPending(false);
				}
			}
		}
		#setPhotoPending(pending) {
			if (this.#photoPending === pending) {
				return;
			}
			this.#photoPending = pending;
			const event = new main_core_events.BaseEvent({
				data: {
					fieldName: this.getDataKey()
				}
			});
			if (pending) {
				this._editor.onUploaderUploadStart(event);
			} else {
				this._editor.onUploaderUploadComplete(event);
			}
		}
		unbindFileEvents() {
			const widget = this.#photoWidget;
			this.#photoWidget = null;
			this.#photoUploader = null;
			widget?.getVueApp().unmount();
			widget?.getAdapter().destroy();
			this.#setPhotoPending(false);
		}
		handlePhotoDelete() {
			if (this.#photoUploader?.getFiles().length > 0) {
				this.#photoUploader.removeFiles({
					removeFromServer: false
				});
				return;
			}
			this.#setPhotoPending(false);
			this.#photoValue = 0;
			this.writePhotoInputs();
			this.markAsChanged();
		}
		hasContentToDisplay() {
			return this._mode === BX.UI.EntityEditorMode.edit || main_core.Type.isStringFilled(this.getValue()?.url);
		}
		layoutViewMode() {
			main_core.Dom.append(this.createTitleNode(this.getTitle()), this._wrapper);
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-pseudo-private -- Populate the inherited layout slot.
			this._innerWrapper = main_core.Dom.create('div', {
				props: {
					className: 'crm-entity-widget-content-block-inner'
				}
			});
			if (this.hasContentToDisplay()) {
				main_core.Dom.append(main_core.Dom.create('img', {
					props: {
						className: 'crm-entity-widget-content-block-photo',
						src: this.getValue().url,
						alt: this.getTitle()
					}
				}), this._innerWrapper);
			} else {
				this._innerWrapper.textContent = this.getMessage('isEmpty');
			}
			main_core.Dom.append(this._innerWrapper, this._wrapper);
		}
		validate(result) {
			if (this.#photoPending) {
				result.addError(BX.UI.EntityValidationError.create({
					field: this
				}));
				return false;
			}
			const hasPhoto = this.#photoValue === undefined ? this.getValue()?.id > 0 : this.#photoValue !== 0;
			const isValid = !(this.isRequired() || this.isRequiredByAttribute()) || hasPhoto;
			if (!isValid) {
				result.addError(BX.UI.EntityValidationError.create({
					field: this
				}));
				this.showRequiredFieldError(this._input);
			}
			return isValid;
		}
		prepareSaveData(data) {
			if (this.#photoValue === undefined) {
				// eslint-disable-next-line no-param-reassign -- The entity-editor API supplies a shared save accumulator.
				delete data[this.getDataKey()];
			} else {
				// eslint-disable-next-line no-param-reassign -- The entity-editor API supplies a shared save accumulator.
				data[this.getDataKey()] = this.#photoValue;
			}
		}
		save() {
			this.writePhotoInputs();
		}
		rollback() {
			this.#photoInputGeneration++;
			this.unbindFileEvents();
			this.#photoValue = undefined;
			this.writePhotoInputs();
		}
		doSetMode(mode) {
			super.doSetMode(mode);
			if (mode !== BX.UI.EntityEditorMode.edit) {
				this.#photoValue = undefined;
			}
		}
		writePhotoInputs() {
			if (!this._innerWrapper) {
				return;
			}
			const name = this.getDataKey();
			this._innerWrapper.querySelectorAll('input[name]').forEach(input => {
				if (input.name === name || input.name.startsWith(`${name}[`)) {
					main_core.Dom.remove(input);
				}
			});
			if (this.#photoValue === undefined) {
				return;
			}
			const values = this.#photoValue === 0 ? {
				[name]: 0
			} : {
				[`${name}[fileId]`]: this.#photoValue.fileId,
				[`${name}[uploadToken]`]: this.#photoValue.uploadToken,
				[`${name}[context][cid]`]: this.#photoValue.context.cid,
				[`${name}[context][draftKey]`]: this.#photoValue.context.draftKey
			};
			Object.entries(values).forEach(([key, value]) => {
				main_core.Dom.append(main_core.Dom.create('input', {
					props: {
						type: 'hidden',
						name: key,
						value
					}
				}), this._innerWrapper);
			});
		}
		doClearLayout(options) {
			this.#photoInputGeneration++;
			super.doClearLayout(options);
		}
		release() {
			this.#photoInputGeneration++;
			this.#photoReleased = true;
			this.unbindFileEvents();
			super.release();
		}
		static create(id, settings) {
			const self = new EntityEditorPersonPhoto();
			self.initialize(id, settings);
			return self;
		}
	}
	/* eslint-enable no-underscore-dangle */

	const registerPersonPhoto = event => {
		const data = event.getData();
		if (data[0]) {
			data[0].methods.crm_person_photo = (type, controlId, settings) => {
				if (type === 'crm_person_photo' && settings.schemeElement?.getName() === 'PHOTO' && settings.editor?.getEntityTypeName().startsWith('DYNAMIC_')) {
					return EntityEditorPersonPhoto.create(controlId, settings);
				}
				return null;
			};
		}
		event.setData(data);
	};
	main_core_events.EventEmitter.subscribe('BX.Crm.EntityEditorControlFactory:onInitialize', registerPersonPhoto);
	main_core_events.EventEmitter.subscribe('BX.UI.EntityEditorControlFactory:onInitialize', registerPersonPhoto);

	// crm implementation of image field for ui version of entity editor
	main_core_events.EventEmitter.subscribe('BX.UI.EntityEditorControlFactory:onInitialize', event => {
		const data = event.getData();
		if (data[0]) {
			data[0].methods['crm_image'] = (type, controlId, settings) => {
				if (type === 'crm_image') {
					return BX.Crm.EntityEditorImage.create(controlId, settings);
				}
				return null;
			};
		}
		event.setData(data);
	});

	exports.EntityEditorImage = EntityEditorImage;
	exports.EntityEditorPersonPhoto = EntityEditorPersonPhoto;

})(this.BX.Crm = this.BX.Crm || {}, BX.Event, BX);
//# sourceMappingURL=image.bundle.js.map
