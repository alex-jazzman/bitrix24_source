/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const CopilotAdapterMode = Object.freeze({
		EDIT: 'edit',
		READONLY: 'readonly'
	});

	const MODULE_ID = 'note';
	const CONTEXT_ID = Object.freeze({
		[CopilotAdapterMode.EDIT]: 'note_document_editor',
		[CopilotAdapterMode.READONLY]: 'note_document_readonly'
	});
	const INIT_TIMEOUT = 45000;
	class CopilotAdapter {
		#category;
		#mode;
		#withImage;
		#ports;
		#onClose;
		#copilot = null;
		#shown = false;
		#opening = null;
		#closeRequested = false;
		#subscriptions = [];
		#imageUrl = null;
		constructor(options) {
			this.#category = options.category;
			this.#mode = options.mode ?? CopilotAdapterMode.EDIT;
			this.#withImage = options.withImage === true;
			this.#ports = options.ports;
			this.#onClose = main_core.Type.isFunction(options.onClose) ? options.onClose : null;
		}
		open(showOptions = {}) {
			if (this.#copilot?.isShown() === true) {
				return Promise.resolve();
			}
			if (!this.#opening) {
				this.#closeRequested = false;
				this.#opening = this.#show(showOptions).catch(error => {
					console.error('note.ai-copilot: failed to open the AI dialog', error);
				}).finally(() => {
					this.#opening = null;
					if (!this.#shown) {
						this.#onClose?.();
					}
				});
			}
			return this.#opening;
		}
		close() {
			this.#closeRequested = true;
			this.#copilot?.hide();
		}
		destroy() {
			this.close();
			this.#unsubscribe();
			this.#copilot = null;
			this.#shown = false;
			this.#dropResult();
		}
		async #show(showOptions) {
			const request = this.#ports.collectContext();
			const copilot = this.#copilot ?? (await this.#build(request));
			if (this.#closeRequested) {
				return;
			}
			copilot.setSelectedText(request.selectedText);
			copilot.setContext(request.context);
			this.#shown = true;
			const bindElement = showOptions.resolveBindRect?.() ?? showOptions.bindElement ?? null;
			copilot.show({
				bindElement,
				width: showOptions.width
			});
		}
		async #build(request) {
			const {
				Copilot,
				CopilotEvents
			} = await main_core.Runtime.loadExtension('ai.copilot');
			const copilot = new Copilot({
				moduleId: MODULE_ID,
				contextId: CONTEXT_ID[this.#mode],
				contextParameters: {},
				category: this.#category,
				readonly: this.#mode === CopilotAdapterMode.READONLY,
				selectedText: request.selectedText,
				context: request.context,
				useText: true,
				useImage: this.#withImage,
				autoHide: true,
				showResultInCopilot: true
			});
			await this.#init(copilot, CopilotEvents);
			this.#subscribe(copilot, CopilotEvents);
			this.#copilot = copilot;
			return copilot;
		}
		#init(copilot, events) {
			return new Promise((resolve, reject) => {
				const initListeners = [];
				let timer = 0;
				const stopListening = () => {
					clearTimeout(timer);
					for (const [eventName, handler] of initListeners) {
						copilot.unsubscribe(eventName, handler);
					}
				};
				initListeners.push([events.FINISH_INIT, () => {
					stopListening();
					resolve();
				}], [events.FAILED_INIT, () => {
					stopListening();
					reject(new Error('ai.copilot failed to initialize'));
				}]);
				for (const [eventName, handler] of initListeners) {
					copilot.subscribe(eventName, handler);
				}
				timer = setTimeout(() => {
					stopListening();
					reject(new Error(`ai.copilot did not finish initialization within ${INIT_TIMEOUT} ms`));
				}, INIT_TIMEOUT);
				copilot.init();
			});
		}
		#subscribe(copilot, events) {
			this.#subscriptions = [[events.TEXT_SAVE, event => this.#applyText(event, 'replace')], [events.TEXT_PLACE_BELOW, event => this.#applyText(event, 'below')], [events.TEXT_CANCEL, () => this.#dropResult()], [events.IMAGE_COMPLETION_RESULT, event => this.#rememberImage(event)], [events.IMAGE_SAVE, event => {
				this.#rememberImage(event);
				this.#saveImage('save');
			}], [events.IMAGE_PLACE_ABOVE, () => this.#saveImage('above')], [events.IMAGE_PLACE_UNDER, () => this.#saveImage('below')], [events.IMAGE_CANCEL, () => this.#dropResult()], [events.HIDE, () => this.#release()]];
			for (const [eventName, handler] of this.#subscriptions) {
				copilot.subscribe(eventName, handler);
			}
		}
		#applyText(event, mode) {
			const text = event?.getData()?.result;
			if (!main_core.Type.isStringFilled(text) || !this.#ports.applyText) {
				return;
			}
			this.#ports.applyText(text, mode);
		}
		#rememberImage(event) {
			const imageUrl = event?.getData()?.imageUrl;
			this.#imageUrl = main_core.Type.isStringFilled(imageUrl) ? imageUrl : null;
		}
		#saveImage(mode) {
			if (!this.#imageUrl || !this.#ports.saveImage) {
				return;
			}
			this.#ports.saveImage(this.#imageUrl, mode).catch(error => {
				console.error('note.ai-copilot: the editor failed to save the generated image', error);
			});
		}
		#dropResult() {
			this.#imageUrl = null;
		}
		#release() {
			if (!this.#shown) {
				return;
			}
			this.#shown = false;
			this.#dropResult();
			this.#onClose?.();
		}
		#unsubscribe() {
			for (const [eventName, handler] of this.#subscriptions) {
				this.#copilot?.unsubscribe(eventName, handler);
			}
			this.#subscriptions = [];
		}
	}

	class CopilotReadonlyMenuAdapter {
		#category;
		#ports;
		#menu = null;
		#opening = null;
		#closeRequested = false;
		constructor(options) {
			this.#category = options.category;
			this.#ports = options.ports;
		}
		open(showOptions = {}) {
			if (this.#menu) {
				this.#closeRequested = false;
				this.#show(this.#menu, showOptions);
				return Promise.resolve();
			}
			if (!this.#opening) {
				this.#closeRequested = false;
				this.#opening = this.#create(showOptions).catch(error => {
					console.error('note.ai-copilot: failed to open the AI command menu', error);
				}).finally(() => {
					this.#opening = null;
				});
			}
			return this.#opening;
		}
		close() {
			this.#closeRequested = true;
			this.#menu?.hide();
		}
		async #create(showOptions) {
			const {
				CopilotContextMenu
			} = await main_core.Runtime.loadExtension('ai.copilot');
			const menu = new CopilotContextMenu({
				moduleId: MODULE_ID,
				contextId: CONTEXT_ID[CopilotAdapterMode.READONLY],
				category: this.#category,
				bindElement: showOptions.bindElement ?? null,
				angle: true
			});
			await menu.init();
			if (this.#closeRequested) {
				return;
			}
			this.#menu = menu;
			this.#show(menu, showOptions);
		}
		#show(menu, showOptions) {
			const {
				selectedText,
				context
			} = this.#ports.collectContext();
			menu.setContext(selectedText || context);
			const bindElement = showOptions.resolveBindRect?.() ?? showOptions.bindElement ?? null;
			if (bindElement) {
				menu.setBindElement(bindElement);
			}
			menu.show();
		}
	}

	exports.CopilotAdapter = CopilotAdapter;
	exports.CopilotAdapterMode = CopilotAdapterMode;
	exports.CopilotReadonlyMenuAdapter = CopilotReadonlyMenuAdapter;

})(this.BX.Note = this.BX.Note || {}, BX);
//# sourceMappingURL=ai-copilot.bundle.js.map
