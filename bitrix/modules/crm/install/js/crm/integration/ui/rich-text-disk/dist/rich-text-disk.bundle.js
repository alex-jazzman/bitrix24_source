/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.Integration = this.BX.Crm.Integration || {};
(function (exports, crm_entityEditor, main_core, main_core_events, ui_notification) {
	'use strict';

	const guardedMethods = ['performSaveAction', 'performInnerSaveAction', 'saveControl'];
	const RICH_TEXT_DISK_BLOCKING_EVENT = 'EVENT-CRM-RTF-DISK-BLOCKING-01';
	let instance = null;
	function getSaveGuard(options) {
		instance ??= new SaveGuardImpl(options);
		return instance;
	}
	function registerRichTextDiskSaveGuard(options) {
		if (!isSupportedConfig(options.richTextDiskConfig)) {
			return () => {};
		}
		const editor = options.editor;
		const guard = getSaveGuard({
			blockingEvent: RICH_TEXT_DISK_BLOCKING_EVENT,
			editorPrototype: options.editorPrototype ?? BX.Crm.EntityEditor.prototype,
			onBlocked: options.onBlocked
		});
		const unregister = guard.register({
			controlId: options.controlId,
			form: editor.getFormElement?.() ?? null,
			editor
		});
		const originalRelease = editor.release;
		let active = true;
		const cleanup = () => {
			if (!active) {
				return;
			}
			active = false;
			unregister();
			if (editor.release === wrappedRelease) {
				editor.release = originalRelease;
			}
		};
		const wrappedRelease = function (...args) {
			cleanup();
			return originalRelease?.apply(this, args);
		};
		if (main_core.Type.isFunction(originalRelease)) {
			editor.release = wrappedRelease;
		}
		return cleanup;
	}
	function isSupportedConfig(config) {
		return main_core.Type.isPlainObject(config) && config.version === 1 && (config.mode === 'upload' || config.mode === 'maintenance');
	}
	class SaveGuardImpl {
		#blockingEvent;
		#autoRegisterForms;
		#editorPrototype;
		#onBlocked;
		#registrations = new Map();
		#registeredForms = new Map();
		#autoRegisteredForms = new WeakSet();
		#blockedForms = new WeakSet();
		#blockedControls = new Set();
		#originalMethods = new Map();
		#wrappedMethods = new Map();
		#onBlockingChange;
		constructor(options) {
			this.#blockingEvent = options.blockingEvent;
			this.#autoRegisterForms = options.autoRegisterForms === true;
			this.#editorPrototype = options.editorPrototype ?? BX.Crm.EntityEditor.prototype;
			this.#onBlocked = options.onBlocked ?? (() => {
				const content = main_core.Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT');
				if (content !== null) {
					ui_notification.Center.notify({
						content
					});
				}
			});
			this.#onBlockingChange = this.#handleBlockingChange.bind(this);
			guardedMethods.forEach(methodName => this.#wrapMethod(methodName));
			this.#wrapSaveSuccess();
			main_core_events.EventEmitter.subscribe(this.#blockingEvent, this.#onBlockingChange);
		}
		register(options) {
			const current = this.#registrations.get(options.controlId);
			if (current?.form === options.form) {
				current.editor = options.editor ?? null;
				return () => this.unregister(options.controlId);
			}
			this.unregister(options.controlId);
			this.#registrations.set(options.controlId, {
				form: options.form,
				editor: options.editor ?? null
			});
			if (options.form !== null) {
				this.#registeredForms.set(options.form, (this.#registeredForms.get(options.form) ?? 0) + 1);
			}
			return () => this.unregister(options.controlId);
		}
		unregister(controlId) {
			const registration = this.#registrations.get(controlId);
			if (!registration) {
				return;
			}
			this.#registrations.delete(controlId);
			this.#blockedControls.delete(controlId);
			if (registration.form !== null) {
				const count = (this.#registeredForms.get(registration.form) ?? 1) - 1;
				if (count === 0) {
					this.#registeredForms.delete(registration.form);
					this.#blockedForms.delete(registration.form);
				} else {
					this.#registeredForms.set(registration.form, count);
				}
			}
		}
		destroy() {
			main_core_events.EventEmitter.unsubscribe(this.#blockingEvent, this.#onBlockingChange);
			this.#wrappedMethods.forEach((wrapped, methodName) => {
				const original = this.#originalMethods.get(methodName);
				if (this.#editorPrototype[methodName] === wrapped && original) {
					this.#editorPrototype[methodName] = original;
				}
			});
			this.#registrations.clear();
			this.#registeredForms.clear();
			this.#blockedControls.clear();
			if (instance === this) {
				instance = null;
			}
		}
		#wrapMethod(methodName) {
			const original = this.#editorPrototype[methodName];
			if (!main_core.Type.isFunction(original)) {
				return;
			}
			const isBlocked = this.#isBlocked.bind(this);
			const onBlocked = this.#onBlocked;
			const wrapped = function (...args) {
				if (isBlocked(this)) {
					onBlocked();
					return methodName === 'performInnerSaveAction' ? false : undefined;
				}
				return original.apply(this, args);
			};
			this.#originalMethods.set(methodName, original);
			this.#wrappedMethods.set(methodName, wrapped);
			this.#editorPrototype[methodName] = wrapped;
		}
		#wrapSaveSuccess() {
			const original = this.#editorPrototype.onSaveSuccess;
			if (!main_core.Type.isFunction(original)) {
				return;
			}
			const applyFieldInfos = this.#applyFieldInfos.bind(this);
			const wrapped = function (result, ...args) {
				applyFieldInfos(this, result);
				return original.apply(this, [result, ...args]);
			};
			this.#originalMethods.set('onSaveSuccess', original);
			this.#wrappedMethods.set('onSaveSuccess', wrapped);
			this.#editorPrototype.onSaveSuccess = wrapped;
		}
		#applyFieldInfos(editor, result) {
			if (!main_core.Type.isPlainObject(result) || result.ERROR || result.CHECK_ERRORS || result.RESTRICTION || !main_core.Type.isStringFilled(result.RICH_TEXT_FILE_FIELD_INFOS_JSON) || !main_core.Type.isFunction(editor.getSchemeElementByName)) {
				return;
			}
			let fieldInfos = null;
			try {
				fieldInfos = JSON.parse(result.RICH_TEXT_FILE_FIELD_INFOS_JSON);
			} catch {
				return;
			}
			if (!main_core.Type.isPlainObject(fieldInfos)) {
				return;
			}
			Object.entries(fieldInfos).forEach(([fieldName, fieldInfo]) => {
				if (!main_core.Type.isPlainObject(fieldInfo) || fieldInfo.USER_TYPE_ID !== 'rich_text') {
					return;
				}
				const config = main_core.Type.isPlainObject(fieldInfo.ADDITIONAL) ? fieldInfo.ADDITIONAL.richTextFileConfig : null;
				const schemeElement = editor.getSchemeElementByName?.(fieldName);
				const currentFieldInfo = schemeElement?.getDataParam('fieldInfo', null);
				if (isSupportedConfig(config) && main_core.Type.isPlainObject(currentFieldInfo) && currentFieldInfo.USER_TYPE_ID === 'rich_text' && main_core.Type.isFunction(schemeElement?.setDataParam)) {
					schemeElement.setDataParam('fieldInfo', fieldInfo);
				}
			});
		}
		#handleBlockingChange(event) {
			const data = event.getData();
			if (data.form !== null) {
				const isExplicitlyRegistered = this.#registeredForms.has(data.form);
				if (!isExplicitlyRegistered && !this.#autoRegisterForms) {
					return;
				}
				if (data.blocked) {
					if (!isExplicitlyRegistered) {
						this.#autoRegisteredForms.add(data.form);
					}
					this.#blockedForms.add(data.form);
				} else {
					this.#blockedForms.delete(data.form);
					this.#autoRegisteredForms.delete(data.form);
				}
				return;
			}
			const registration = this.#registrations.get(data.controlId);
			if (!registration || registration.form !== null) {
				return;
			}
			if (data.blocked) {
				this.#blockedControls.add(data.controlId);
			} else {
				this.#blockedControls.delete(data.controlId);
			}
		}
		#isBlocked(editor) {
			const form = editor.getFormElement?.() ?? null;
			if (form !== null) {
				return (this.#registeredForms.has(form) || this.#autoRegisteredForms.has(form)) && this.#blockedForms.has(form);
			}
			return [...this.#registrations].some(([controlId, registration]) => {
				return registration.editor === editor && this.#blockedControls.has(controlId);
			});
		}
	}

	getSaveGuard({
		blockingEvent: RICH_TEXT_DISK_BLOCKING_EVENT,
		autoRegisterForms: true
	});

	exports.RICH_TEXT_DISK_BLOCKING_EVENT = RICH_TEXT_DISK_BLOCKING_EVENT;
	exports.getSaveGuard = getSaveGuard;
	exports.registerRichTextDiskSaveGuard = registerRichTextDiskSaveGuard;

})(this.BX.Crm.Integration.UI = this.BX.Crm.Integration.UI || {}, BX, BX, BX.Event, BX.UI.Notification);
//# sourceMappingURL=rich-text-disk.bundle.js.map
