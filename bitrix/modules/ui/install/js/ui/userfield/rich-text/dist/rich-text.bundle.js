/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const RICH_TEXT_FORM_BLOCKING_EVENT = 'EVENT-CRM-RTF-DISK-BLOCKING-01';
	const RichTextBlockingReason = Object.freeze({
		LOADING: 'loading',
		PREPARING: 'preparing',
		UPLOADING: 'uploading',
		WAITING_INSERTION: 'waiting-insertion',
		ERROR: 'error'
	});
	const reasonOrder = Object.values(RichTextBlockingReason);
	const formStates = new WeakMap();
	function normalizeReasons(reasons) {
		const requested = new Set(Array.isArray(reasons) ? reasons : []);
		return reasonOrder.filter(reason => requested.has(reason));
	}
	function getAggregateReasons(state) {
		const aggregate = new Set();
		state.controls.forEach(control => {
			control.reasons.forEach(reason => {
				aggregate.add(reason);
			});
		});
		return reasonOrder.filter(reason => aggregate.has(reason));
	}
	function publish(state, controlId) {
		const reasons = getAggregateReasons(state);
		const signature = reasons.join('|');
		if (signature === state.lastSignature) {
			return;
		}
		if (state.lastSignature !== '' && signature === '') {
			state.controls.forEach(control => control.sync());
		}
		state.setLastSignature(signature);
		main_core_events.EventEmitter.emit(RICH_TEXT_FORM_BLOCKING_EVENT, {
			form: state.form,
			blocked: reasons.length > 0,
			reasons,
			controlId
		});
	}
	function createState(form) {
		const state = {
			form,
			controls: new Map(),
			lastSignature: '',
			onSubmit: null,
			setLastSignature(signature) {
				this.lastSignature = signature;
			}
		};
		if (form !== null) {
			state.onSubmit = event => {
				if (state.lastSignature !== '') {
					event.preventDefault();
					event.stopImmediatePropagation();
					return;
				}
				state.controls.forEach(control => control.sync());
			};
			main_core.Event.bind(form, 'submit', state.onSubmit, true);
		}
		return state;
	}
	class UploadStateCoordinator {
		static register(form, controlId, sync) {
			const state = form === null ? createState(null) : formStates.get(form) ?? createState(form);
			if (form !== null && !formStates.has(form)) {
				formStates.set(form, state);
			}
			const control = {
				reasons: [],
				sync
			};
			state.controls.set(controlId, control);
			let active = true;
			return {
				update: reasons => {
					if (!active) {
						return;
					}
					control.reasons = normalizeReasons(reasons);
					publish(state, controlId);
				},
				destroy: () => {
					if (!active) {
						return;
					}
					active = false;
					if (control.reasons.length > 0) {
						control.sync();
					}
					state.controls.delete(controlId);
					publish(state, controlId);
					if (form !== null && state.controls.size === 0) {
						const onSubmit = state.onSubmit;
						if (onSubmit !== null) {
							main_core.Event.unbind(form, 'submit', onSubmit, true);
						}
						formStates.delete(form);
					}
				}
			};
		}
	}

	function normalizeDiskFileInfo(info) {
		if (!main_core.Type.isPlainObject(info)) {
			return info;
		}
		if (info.treatImageAsFile === true && info.isImage === true) {
			return {
				...info,
				isImage: false
			};
		}
		if (!main_core.Type.isStringFilled(info.serverPreviewUrl) || main_core.Type.isStringFilled(info.previewUrl)) {
			return info;
		}
		return {
			...info,
			previewUrl: info.serverPreviewUrl,
			previewWidth: info.serverPreviewWidth,
			previewHeight: info.serverPreviewHeight
		};
	}

	const INPUT_SELECTOR = '.ui-field-rich-text__input';
	const CONTAINER_SELECTOR = '.ui-field-rich-text__editor';
	const ITEM_SELECTOR = '.ui-field-rich-text-item';
	const USER_TYPE_ID = 'rich_text';
	const READY_FLAG = 'richTextReady';
	const EDITOR_MIN_HEIGHT = 100;
	const SYNC_DELAY = 500;
	const initialized = new WeakSet();
	const controls = new WeakMap();
	const observedWraps = new WeakSet();
	let nextControlId = 0;
	let observingRemovals = false;
	class RichTextControl {
		static #libraryPromise = null;
		static loadLibrary() {
			RichTextControl.#libraryPromise ??= main_core.Runtime.loadExtension('ui.text-editor').then(exports => exports);
			return RichTextControl.#libraryPromise;
		}
		static createEditor = async options => {
			const {
				RichText
			} = await RichTextControl.loadLibrary();
			return new RichText(options);
		};
		static async createDiskUploadSurface(options) {
			const extension = await RichTextControl.loadDiskLibrary();
			return new extension.DiskUploadSurface(options);
		}
		static async loadDiskLibrary() {
			return await main_core.Runtime.loadExtension('ui.userfield.rich-text-disk');
		}
		#textarea;
		#container;
		#editor = null;
		#uploadSurface = null;
		#uploadState = null;
		#form = null;
		#hasDiskFileConfig = false;
		#destroyed = false;
		constructor(textarea) {
			this.#textarea = textarea;
			this.#container = textarea.parentElement ? textarea.parentElement.querySelector(CONTAINER_SELECTOR) : null;
		}
		async init() {
			if (this.#destroyed) {
				return false;
			}
			const config = this.#readConfig();
			if (config === null || !main_core.Type.isElementNode(this.#container)) {
				if (this.#hasSavedDiskReference()) {
					this.#protectValue();
				}
				return false;
			}
			const fileConfig = this.#getDiskFileConfig(config);
			this.#hasDiskFileConfig = fileConfig !== null;
			if (fileConfig === null && (config.protectDiskValue === true || config.file !== undefined) && this.#hasSavedDiskReference()) {
				this.#protectValue();
				return false;
			}
			const label = main_core.Type.isStringFilled(config.placeholder) ? config.placeholder : '';
			const options = {
				toolbar: main_core.Type.isArray(config.toolbar) ? config.toolbar : [],
				placeholder: '',
				ariaLabel: label,
				minHeight: EDITOR_MIN_HEIGHT,
				newLineMode: 'paragraph',
				extraPlugins: ['BlockToolbar']
			};
			if (main_core.Type.isPlainObject(config.copilot)) {
				options.copilot = config.copilot;
			}
			if (fileConfig !== null) {
				main_core.Dom.style(this.#textarea, 'display', 'none');
			}
			const fileCommands = fileConfig === null ? null : (await RichTextControl.loadLibrary()).Plugins?.File;
			if (fileConfig !== null) {
				const filePlugin = fileCommands?.FilePlugin;
				if (!filePlugin) {
					this.#protectValue();
					return false;
				}
				options.extraPlugins.push(filePlugin);
				options.file = {
					mode: 'disk',
					files: fileConfig.presentation.files.map(file => normalizeDiskFileInfo(file))
				};
			}
			if (fileConfig?.mode === 'upload' && !(await this.#preparePastePlugin(options))) {
				this.#protectValue();
				return false;
			}
			const editor = await RichTextControl.createEditor(options);
			if (this.#destroyed || !this.#textarea.isConnected) {
				editor.destroy?.();
				return false;
			}
			this.#editor = editor;
			main_core.Dom.clean(this.#container);
			editor.renderTo(this.#container);
			if (main_core.Type.isStringFilled(this.#textarea.value)) {
				editor.setText(this.#textarea.value);
			}
			main_core.Dom.style(this.#textarea, 'display', 'none');
			this.#textarea.dataset[READY_FLAG] = 'true';
			this.#bindSync(editor);
			if (fileConfig?.mode === 'upload' && !(await this.#mountUpload(fileConfig, fileCommands, editor))) {
				this.#protectValue();
				return false;
			}
			return true;
		}
		async #preparePastePlugin(options) {
			try {
				const {
					PendingPasteImagePlugin: plugin
				} = await RichTextControl.loadDiskLibrary();
				options.extraPlugins.push(plugin);
				return true;
			} catch {
				return false;
			}
		}
		async #mountUpload(fileConfig, fileCommands, editor) {
			if (!fileConfig.uploader || !fileConfig.selection || !fileConfig.proofFields || !fileCommands?.ADD_FILE_COMMAND || !fileCommands.INSERT_FILE_COMMAND || !fileCommands.GET_INSERTED_FILES_COMMAND || !fileCommands.REMOVE_FILE_COMMAND) {
				return false;
			}
			const stateToken = UploadStateCoordinator.register(this.#form, String(++nextControlId), this.#sync);
			this.#uploadState = stateToken;
			try {
				this.#uploadSurface = await RichTextControl.createDiskUploadSurface({
					editor: editor,
					container: this.#container,
					label: this.#textarea.dataset.fileButtonLabel || '',
					dropLabel: this.#textarea.dataset.fileDropLabel || '',
					selectionErrorLabel: this.#textarea.dataset.diskErrorLabel || '',
					uploader: fileConfig.uploader,
					selection: fileConfig.selection,
					proofFields: fileConfig.proofFields,
					fieldIdentity: fileConfig.fieldIdentity,
					savedFiles: fileConfig.presentation.files,
					maxFileCount: fileConfig.maxFileCount,
					commands: fileCommands,
					stateToken,
					onFileNodesChanged: this.#sync
				});
				if (this.#destroyed || !this.#textarea.isConnected) {
					this.#uploadSurface.destroy();
					this.#uploadSurface = null;
					return false;
				}
			} catch (error) {
				stateToken.destroy();
				if (this.#uploadState === stateToken) {
					this.#uploadState = null;
				}
				throw error;
			}
			return true;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#uploadSurface?.destroy();
			this.#uploadSurface = null;
			this.#uploadState?.destroy();
			this.#uploadState = null;
			if (this.#form) {
				main_core.Event.unbind(this.#form, 'submit', this.#sync);
				this.#form = null;
			}
			this.#editor?.destroy?.();
			this.#editor = null;
		}
		#getDiskFileConfig(config) {
			const file = config.file;
			if (!main_core.Type.isPlainObject(file) || file.version !== 1) {
				return null;
			}
			if (file.mode !== 'upload' && file.mode !== 'maintenance') {
				return null;
			}
			const identity = file.fieldIdentity;
			const presentation = file.presentation;
			const proofFields = file.proofFields;
			const inputFieldName = this.#textarea.name.endsWith('[]') ? this.#textarea.name.slice(0, -2) : this.#textarea.name;
			if (!main_core.Type.isPlainObject(identity) || !main_core.Type.isNumber(identity.ufId) || !Number.isInteger(identity.ufId) || identity.ufId < 1 || !main_core.Type.isNumber(identity.valueIndex) || !Number.isInteger(identity.valueIndex) || identity.valueIndex < 0 || identity.fieldName !== inputFieldName || !main_core.Type.isPlainObject(presentation) || !main_core.Type.isArray(presentation.files) || file.mode === 'upload' && (!main_core.Type.isPlainObject(proofFields) || !main_core.Type.isStringFilled(proofFields.scope) || !main_core.Type.isStringFilled(proofFields.proofs)) || file.maxFileCount !== 50) {
				return null;
			}
			return file;
		}
		#hasSavedDiskReference() {
			return /\[disk\s+(?:file\s+)?[^\]]*\bid\s*=/i.test(this.#textarea.value);
		}
		#protectValue() {
			this.#textarea.disabled = true;
			delete this.#textarea.dataset[READY_FLAG];
		}
		#readConfig() {
			const raw = this.#textarea.dataset.config;
			if (!main_core.Type.isStringFilled(raw)) {
				return null;
			}
			try {
				const parsed = JSON.parse(raw);
				return main_core.Type.isPlainObject(parsed) ? parsed : null;
			} catch {
				return null;
			}
		}
		#bindSync(editor) {
			editor.subscribe('onChange', this.#syncDebounced);
			const form = this.#textarea.closest('form');
			if (main_core.Type.isElementNode(form)) {
				// the last chance to sync, so it is never delayed
				main_core.Event.bind(form, 'submit', this.#sync);
				this.#form = form;
			}
		}
		#sync = () => {
			if (!this.#destroyed && this.#editor) {
				const value = this.#editor.getText();
				const changed = value !== this.#textarea.value;
				this.#textarea.value = value;
				this.#uploadSurface?.syncProofs();
				this.#textarea.dispatchEvent(new window.Event('change', {
					bubbles: true,
					cancelable: true
				}));
				if (changed && this.#hasDiskFileConfig) {
					const fieldName = this.#textarea.name.endsWith('[]') ? this.#textarea.name.slice(0, -2) : this.#textarea.name;
					const crmEditorClass = main_core.Reflection.getClass('BX.Crm.EntityEditor');
					crmEditorClass?.getDefault()?.getControlById(fieldName)?.markAsChanged();
				}
			}
		};
		// reading the value out of the editor exports the whole document to BBCode: on a document
		// with a large code block that is thousands of nodes walked and as many BBCode nodes built,
		// far too much to repeat on every keystroke
		#syncDebounced = main_core.Runtime.debounce(this.#sync, SYNC_DELAY);
		static boot() {
			RichTextControl.#registerCloneHandler();
			RichTextControl.#initExisting(document);
		}
		static initWrap(wrap) {
			if (!main_core.Type.isElementNode(wrap)) {
				return Promise.resolve();
			}
			RichTextControl.#registerCloneHandler();
			RichTextControl.#observeWrap(wrap);
			return RichTextControl.#initExisting(wrap);
		}
		static initField(textarea) {
			if (initialized.has(textarea)) {
				return Promise.resolve(false);
			}
			initialized.add(textarea);
			try {
				const control = new RichTextControl(textarea);
				controls.set(textarea, control);
				return control.init().catch(() => {
					if (control.#readConfig()?.file !== undefined) {
						control.#protectValue();
					}
					return false;
				});
			} catch {
				return Promise.resolve(false);
			}
		}
		static #initExisting(root) {
			const jobs = [];
			root.querySelectorAll(INPUT_SELECTOR).forEach(input => {
				if (input instanceof HTMLTextAreaElement) {
					jobs.push(RichTextControl.initField(input));
				}
			});
			return Promise.all(jobs).then(() => {});
		}
		static #observeWrap(wrap) {
			if (observedWraps.has(wrap)) {
				return;
			}
			observedWraps.add(wrap);
			RichTextControl.#observeRemovals();
			const observer = new MutationObserver(mutations => {
				mutations.forEach(mutation => {
					mutation.addedNodes.forEach(node => {
						if (!main_core.Type.isElementNode(node)) {
							return;
						}
						if (node instanceof HTMLTextAreaElement && node.matches(INPUT_SELECTOR)) {
							RichTextControl.initField(node);
						}
						node.querySelectorAll(INPUT_SELECTOR).forEach(input => {
							if (input instanceof HTMLTextAreaElement) {
								RichTextControl.initField(input);
							}
						});
					});
				});
			});
			observer.observe(wrap, {
				childList: true,
				subtree: true
			});
		}
		static #observeRemovals() {
			if (observingRemovals) {
				return;
			}
			observingRemovals = true;
			const observer = new MutationObserver(mutations => {
				mutations.forEach(mutation => {
					mutation.removedNodes.forEach(node => {
						if (!main_core.Type.isElementNode(node) || node.isConnected) {
							return;
						}
						const removed = node instanceof HTMLTextAreaElement && node.matches(INPUT_SELECTOR) ? [node] : [...node.querySelectorAll(INPUT_SELECTOR)];
						removed.forEach(input => {
							if (input instanceof HTMLTextAreaElement) {
								controls.get(input)?.destroy();
								controls.delete(input);
								initialized.delete(input);
							}
						});
					});
				});
			});
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		}
		static #registerCloneHandler() {
			const namespace = main_core.Reflection.getClass('BX.Main.UF');
			const factory = namespace ? namespace.Factory : null;
			const baseType = namespace ? namespace.BaseType : null;
			if (!factory || !main_core.Type.isFunction(factory.setTypeHandler) || !main_core.Type.isFunction(baseType)) {
				return;
			}
			factory.setTypeHandler(USER_TYPE_ID, RichTextControl.#createCloneHandler(baseType));
		}
		static #createCloneHandler(baseType) {
			const CloneHandler = function () {};
			CloneHandler.prototype = Object.create(baseType.prototype);
			CloneHandler.prototype.constructor = CloneHandler;
			CloneHandler.prototype.getClone = function (node) {
				const item = main_core.Type.isElementNode(node) ? node.closest(ITEM_SELECTOR) : null;
				const source = item || node;
				const clone = source.cloneNode(true);
				const nextValueIndex = RichTextControl.#nextValueIndex(source);
				const textarea = clone.querySelector(INPUT_SELECTOR);
				if (textarea instanceof HTMLTextAreaElement) {
					textarea.value = '';
					main_core.Dom.style(textarea, 'display', null);
					delete textarea.dataset[READY_FLAG];
					try {
						const config = JSON.parse(textarea.dataset.config || '{}');
						if (main_core.Type.isPlainObject(config.file) && main_core.Type.isPlainObject(config.file.fieldIdentity)) {
							const file = config.file;
							file.fieldIdentity.valueIndex = nextValueIndex;
							file.presentation = {
								files: []
							};
							textarea.dataset.config = JSON.stringify(config);
						}
					} catch {
						delete textarea.dataset.config;
					}
				}
				const container = clone.querySelector(CONTAINER_SELECTOR);
				if (main_core.Type.isElementNode(container)) {
					main_core.Dom.clean(container);
				}
				clone.querySelector('.ui-field-rich-text__files')?.remove();
				main_core.Dom.removeClass(clone, 'ui-field-rich-text-item--with-files');
				return clone;
			};
			return CloneHandler;
		}
		static #nextValueIndex(source) {
			let nextIndex = 1;
			for (const input of source.parentElement?.querySelectorAll(INPUT_SELECTOR) ?? []) {
				if (!(input instanceof HTMLTextAreaElement)) {
					continue;
				}
				try {
					const config = JSON.parse(input.dataset.config || '{}');
					const identity = main_core.Type.isPlainObject(config.file) ? config.file.fieldIdentity : null;
					if (main_core.Type.isPlainObject(identity) && main_core.Type.isNumber(identity.valueIndex) && Number.isInteger(identity.valueIndex)) {
						nextIndex = Math.max(nextIndex, identity.valueIndex + 1);
					}
				} catch {
					continue;
				}
			}
			return nextIndex;
		}
	}

	main_core.Event.ready(() => {
		RichTextControl.boot();
	});

	exports.RichTextControl = RichTextControl;

})(this.BX.UI.UserField = this.BX.UI.UserField || {}, BX, BX.Event);
//# sourceMappingURL=rich-text.bundle.js.map
