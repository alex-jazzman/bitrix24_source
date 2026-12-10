/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core, ui_a11y, ui_designTokens, ui_uploader_core, ui_uploader_tileWidget) {
	'use strict';

	const DROP_INPUT_SELECTOR = 'input.ui-tile-uploader-drop-input';
	const DEFAULT_TEST_ID = 'task-file-field';
	const TaskFileTileWidget = ui_uploader_tileWidget.TileWidget;
	class TaskFileControl {
		#node;
		#config;
		#options;
		#hiddenFields;
		#controlNode;
		#seededHiddenFields = new WeakMap();
		#replacedFiles = new WeakMap();
		#replacing = null;
		#widget = null;
		#requirementNote = null;
		#refusalNote = null;
		#released = false;
		#uploading = false;
		constructor(node, config, options = {}) {
			this.#node = node;
			this.#config = config;
			this.#options = options;
			this.#hiddenFields = main_core.Tag.render`
			<fieldset class="bizproc-task-file-field__hidden-fields" hidden></fieldset>
		`;
			const testId = main_core.Type.isStringFilled(config.testId) ? config.testId : DEFAULT_TEST_ID;
			main_core.Dom.attr(this.#hiddenFields, 'data-testid', `${testId}-values`);
			if (this.#isReadonly()) {
				main_core.Dom.attr(this.#hiddenFields, 'disabled', '');
			}
			this.#controlNode = main_core.Tag.render`<div class="bizproc-task-file-field__control"></div>`;
			main_core.Dom.append(this.#hiddenFields, node);
			main_core.Dom.append(this.#controlNode, node);
			this.#widget = this.createWidget(this.#getUploaderOptions(), this.#getWidgetOptions(), this.#controlNode);
			this.#assignSeededHiddenFields();
			this.#uploading = this.isUploading();
			this.#syncBusyValidity();
			if (config.required && !this.#isReadonly()) {
				this.#describeRequirement();
			}
		}
		createWidget(uploaderOptions, widgetOptions, node) {
			const widget = new TaskFileTileWidget(uploaderOptions, widgetOptions);
			widget.renderTo(node);
			return widget;
		}
		getValue() {
			return this.#getFiles().filter(file => TaskFileControl.#belongsToValue(file)).map(file => file.getServerFileId()).filter(id => TaskFileControl.#isFileIdentifier(id)).map(id => String(id));
		}
		isUploading() {
			return this.#getFiles().some(file => TaskFileControl.#isUploadInFlight(file));
		}
		destroy() {
			const widget = this.#widget;
			if (main_core.Type.isNull(widget)) {
				return;
			}
			this.#released = true;
			this.#widget = null;
			widget.getAdapter().setRemoveFilesFromServerWhenDestroy(false);
			if (!main_core.Type.isNull(widget.getRootComponent())) {
				widget.getVueApp().unmount();
			}
			widget.getAdapter().destroy();
			main_core.Dom.remove(this.#controlNode);
			main_core.Dom.remove(this.#hiddenFields);
			main_core.Dom.remove(this.#requirementNote);
			this.#requirementNote = null;
			this.#clearRefusal();
		}
		#isReadonly() {
			return this.#config.readonly === true;
		}
		#getWidgetOptions() {
			const options = {
				autoCollapse: true,
				compact: true,
				removeFromServer: false
			};
			if (main_core.Type.isStringFilled(this.#config.label)) {
				options.fieldLabel = this.#config.label;
			}
			if (this.#isReadonly()) {
				return {
					...options,
					readonly: true,
					hideDropArea: true,
					enableDropzone: false
				};
			}
			return options;
		}
		#getFiles() {
			return this.#widget?.getUploader()?.getFiles() ?? [];
		}
		#getUploaderOptions() {
			return {
				controller: this.#config.controller,
				controllerOptions: this.#config.controllerOptions,
				multiple: this.#config.multiple,
				autoUpload: true,
				assignServerFile: false,
				hiddenFieldsContainer: this.#hiddenFields,
				hiddenFieldName: this.#config.hiddenFieldName,
				files: this.#getSeedFiles(),
				events: {
					[ui_uploader_core.UploaderEvent.BEFORE_FILES_ADD]: this.#handleBeforeFilesAdd,
					[ui_uploader_core.UploaderEvent.FILE_ADD_START]: this.#handleFileAddStart,
					[ui_uploader_core.UploaderEvent.FILE_COMPLETE]: this.#handleFileComplete,
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: this.#handleFileError,
					[ui_uploader_core.UploaderEvent.FILE_REMOVE]: this.#handleFileRemove,
					[ui_uploader_core.UploaderEvent.FILE_STATUS_CHANGE]: this.#handleFileStatusChange
				}
			};
		}
		#getSeedFiles() {
			const seeded = this.#config.files.filter(file => {
				return main_core.Type.isPlainObject(file) && TaskFileControl.#isFileIdentifier(file.serverFileId);
			});
			return this.#config.multiple ? seeded : seeded.slice(0, 1);
		}
		#assignSeededHiddenFields() {
			this.#getFiles().forEach(file => this.#assignSeededHiddenField(file));
		}
		#assignSeededHiddenField(file) {
			const fileId = file.getServerFileId();
			if (file.getOrigin() !== ui_uploader_core.FileOrigin.SERVER || !TaskFileControl.#isFileIdentifier(fileId)) {
				return;
			}
			const input = main_core.Tag.render`<input type="hidden">`;
			input.name = this.#config.hiddenFieldName + (this.#config.multiple ? '[]' : '');
			input.value = String(fileId);
			main_core.Dom.append(input, this.#hiddenFields);
			this.#seededHiddenFields.set(file, input);
		}
		#dropSeededHiddenField(file) {
			const input = this.#seededHiddenFields.get(file);
			if (main_core.Type.isUndefined(input)) {
				return;
			}
			this.#seededHiddenFields.delete(file);
			main_core.Dom.remove(input);
		}
		#handleFileComplete = event => {
			const file = event.getData()?.file;
			this.#syncUploading();
			if (file?.getOrigin() === ui_uploader_core.FileOrigin.SERVER) {
				return;
			}
			this.#scheduleChange();
		};
		#handleFileRemove = event => {
			const file = event.getData()?.file;
			if (!main_core.Type.isUndefined(file)) {
				this.#dropSeededHiddenField(file);
			}
			this.#clearRefusal();
			this.#syncUploading();
			if (this.#released) {
				return;
			}
			this.#scheduleChange();
		};
		#handleBeforeFilesAdd = () => {
			this.#clearRefusal();
			if (this.#config.multiple) {
				return;
			}
			const [held] = this.#getFiles();
			if (main_core.Type.isUndefined(held)) {
				this.#replacing = null;
				return;
			}
			this.#keepTemporaryFile(held);
			this.#replacing = this.#getValueBehind(held);
			void Promise.resolve().then(() => {
				this.#replacing = null;
			});
		};
		#keepTemporaryFile(held) {
			if (held.getOrigin() === ui_uploader_core.FileOrigin.CLIENT && held.isComplete()) {
				held.setRemoveController(null);
			}
		}
		#handleFileAddStart = event => {
			const file = event.getData()?.file;
			const replaced = this.#replacing;
			this.#replacing = null;
			if (!main_core.Type.isNull(replaced) && file?.getOrigin() === ui_uploader_core.FileOrigin.CLIENT) {
				this.#replacedFiles.set(file, replaced);
			}
		};
		#handleFileError = event => {
			const {
				file,
				error
			} = event.getData() ?? {};
			const replaced = main_core.Type.isUndefined(file) ? undefined : this.#replacedFiles.get(file);
			if (main_core.Type.isUndefined(replaced)) {
				return;
			}
			this.#replacedFiles.delete(file);
			void Promise.resolve().then(() => this.#restoreReplaced(file, replaced, error));
		};
		#getValueBehind(file) {
			if (TaskFileControl.#belongsToValue(file) && TaskFileControl.#isFileIdentifier(file.getServerFileId())) {
				return TaskFileControl.#getRestoreOptions(file);
			}
			return this.#replacedFiles.get(file) ?? null;
		}
		#restoreReplaced(refused, replaced, error) {
			const uploader = this.#widget?.getUploader();
			if (this.#released || main_core.Type.isNil(uploader) || !uploader.getFiles().includes(refused)) {
				return;
			}
			const refusedName = refused.getName();
			const restored = this.#runQuietly(() => uploader.addFile(replaced));
			if (main_core.Type.isNull(restored)) {
				return;
			}
			this.#assignSeededHiddenField(restored);
			this.#showRefusal(refusedName, error);
		}
		#runQuietly(action) {
			const widget = this.#widget;
			if (!main_core.Type.isNull(widget) && main_core.Type.isFunction(widget.runQuietly)) {
				return widget.runQuietly(action);
			}
			return action();
		}
		#showRefusal(fileName, error) {
			const reason = error instanceof ui_uploader_core.UploaderError ? [error.getMessage(), error.getDescription()].map(part => main_core.Type.isString(part) ? part.trim() : '').filter(part => part !== '').map(part => /[!.?…]$/u.test(part) ? part : `${part}.`).join(' ') : '';
			const phrase = main_core.Loc.getMessage('BIZPROC_TASK_FILE_FIELD_REFUSED', {
				'#FILE_NAME#': fileName,
				'#REASON#': reason
			}) ?? '';
			const text = phrase.replaceAll(/\s+/g, ' ').trim();
			if (!main_core.Type.isStringFilled(text)) {
				return;
			}
			const noteId = `bizproc-task-file-refused-${main_core.Text.getRandom().toLowerCase()}`;
			const note = main_core.Tag.render`<div class="bizproc-task-file-field__refusal" id="${noteId}"></div>`;
			note.textContent = text;
			main_core.Dom.append(note, this.#node);
			this.#refusalNote = note;
			const input = this.#node.querySelector(DROP_INPUT_SELECTOR);
			const describedBy = input?.getAttribute('aria-describedby');
			if (!main_core.Type.isNull(input)) {
				main_core.Dom.attr(input, 'aria-describedby', main_core.Type.isStringFilled(describedBy) ? `${describedBy} ${noteId}` : noteId);
			}
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		}
		#clearRefusal() {
			const note = this.#refusalNote;
			if (main_core.Type.isNull(note)) {
				return;
			}
			this.#refusalNote = null;
			main_core.Dom.remove(note);
			const input = this.#node.querySelector(DROP_INPUT_SELECTOR);
			if (main_core.Type.isNull(input)) {
				return;
			}
			const describedBy = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(id => id !== '' && id !== note.id).join(' ');
			if (describedBy === '') {
				input.removeAttribute('aria-describedby');
			} else {
				main_core.Dom.attr(input, 'aria-describedby', describedBy);
			}
		}
		#handleFileStatusChange = () => {
			this.#syncUploading();
		};
		#scheduleChange() {
			void Promise.resolve().then(() => {
				if (this.#released) {
					return;
				}
				this.#options.onChange?.();
			});
		}
		#syncUploading() {
			if (this.#released) {
				return;
			}
			const uploading = this.isUploading();
			if (uploading === this.#uploading) {
				return;
			}
			this.#uploading = uploading;
			this.#syncBusyValidity();
			this.#options.onUploadingChange?.(uploading);
		}
		#syncBusyValidity() {
			const message = this.#options.busyValidityMessage;
			if (!main_core.Type.isStringFilled(message) || this.#isReadonly()) {
				return;
			}
			const input = this.#node.querySelector(DROP_INPUT_SELECTOR);
			if (main_core.Type.isNull(input)) {
				if (this.#uploading) {
					console.error(`bizproc.task.file-field: no ${DROP_INPUT_SELECTOR} to hold the submit back on`, this.#node);
				}
				return;
			}
			input.setCustomValidity(this.#uploading ? message : '');
		}
		#describeRequirement() {
			const input = this.#node.querySelector(DROP_INPUT_SELECTOR);
			if (main_core.Type.isNull(input)) {
				console.error(`bizproc.task.file-field: no ${DROP_INPUT_SELECTOR} to describe as required`, this.#node);
				return;
			}
			const phrase = main_core.Loc.getMessage('BIZPROC_TASK_FILE_FIELD_REQUIRED');
			if (!main_core.Type.isStringFilled(phrase)) {
				return;
			}
			const noteId = `bizproc-task-file-required-${main_core.Text.getRandom().toLowerCase()}`;
			const note = main_core.Tag.render`<span id="${noteId}" hidden>${main_core.Text.encode(phrase)}</span>`;
			main_core.Dom.append(note, this.#node);
			this.#requirementNote = note;
			const describedBy = input.getAttribute('aria-describedby');
			main_core.Dom.attr(input, 'aria-describedby', main_core.Type.isStringFilled(describedBy) ? `${describedBy} ${noteId}` : noteId);
		}
		static #belongsToValue(file) {
			return file.getOrigin() === ui_uploader_core.FileOrigin.SERVER || file.isComplete();
		}
		static #getRestoreOptions(file) {
			const {
				serverFileId,
				name,
				size,
				type,
				width,
				height,
				serverPreviewUrl,
				serverPreviewWidth,
				serverPreviewHeight,
				downloadUrl,
				customData,
				viewerAttrs
			} = file.getState();
			return {
				serverFileId,
				name,
				size,
				type,
				width,
				height,
				serverPreviewUrl,
				serverPreviewWidth,
				serverPreviewHeight,
				downloadUrl,
				customData,
				viewerAttrs
			};
		}
		static #isFileIdentifier(fileId) {
			return main_core.Type.isStringFilled(fileId) || main_core.Type.isNumber(fileId);
		}
		static #isUploadInFlight(file) {
			return !TaskFileControl.#belongsToValue(file) && !file.isFailed();
		}
	}
	const readConfig = node => {
		let parsed = null;
		try {
			parsed = JSON.parse(node.dataset.config ?? '');
		} catch {
			return null;
		}
		if (!main_core.Type.isPlainObject(parsed)) {
			return null;
		}
		const config = parsed;
		if (!main_core.Type.isStringFilled(config.controller) || !main_core.Type.isStringFilled(config.hiddenFieldName)) {
			return null;
		}
		return {
			controller: config.controller,
			controllerOptions: main_core.Type.isPlainObject(config.controllerOptions) ? config.controllerOptions : {},
			hiddenFieldName: config.hiddenFieldName,
			multiple: config.multiple === true,
			required: config.required === true,
			readonly: config.readonly === true,
			testId: main_core.Type.isStringFilled(config.testId) ? config.testId : undefined,
			label: main_core.Type.isStringFilled(config.label) ? config.label : undefined,
			files: main_core.Type.isArray(config.files) ? config.files : []
		};
	};
	const mountTaskFileControl = (node, options = {}) => {
		const config = readConfig(node);
		return main_core.Type.isNull(config) ? null : new TaskFileControl(node, config, options);
	};

	exports.TaskFileControl = TaskFileControl;
	exports.mountTaskFileControl = mountTaskFileControl;

})(this.BX.Bizproc.Task = this.BX.Bizproc.Task || {}, BX, BX.UI.Accessibility, window, BX.UI.Uploader, BX.UI.Uploader);
//# sourceMappingURL=file-field.bundle.js.map
