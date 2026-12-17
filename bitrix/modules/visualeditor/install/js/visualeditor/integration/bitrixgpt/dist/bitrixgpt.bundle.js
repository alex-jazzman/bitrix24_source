/* eslint-disable */
this.BX = this.BX || {};
this.BX.VisualEditor = this.BX.VisualEditor || {};
this.BX.VisualEditor.Integration = this.BX.VisualEditor.Integration || {};
(function (exports, main_core, main_core_events, im_v2_application_core, im_v2_const, im_public, ui_pageContext) {
	'use strict';

	class EditorAdapter {
		#editor;
		constructor(editor) {
			if (!main_core.Type.isObject(editor)) {
				throw new TypeError('Editor must be an object');
			}
			this.#editor = editor;
		}
		get activeCycleId() {
			return this.#editor.ai?.activeCycleId ?? null;
		}
		prepare() {
			if (!main_core.Type.isFunction(this.#editor.ai?.prepare)) {
				throw new TypeError('Editor does not expose AI preparation');
			}
			return this.#editor.ai.prepare();
		}
		cancel(cycleId) {
			return this.#editor.ai?.cancel?.(cycleId);
		}
		isActive(cycleId) {
			return this.activeCycleId === cycleId;
		}
	}

	class MessengerAdapter {
		async openCopilot(chatId) {
			if (!main_core.Type.isNumber(chatId) || !Number.isSafeInteger(chatId) || chatId <= 0) {
				throw new TypeError('Invalid BitrixGPT chat ID');
			}
			const dialogId = `chat${chatId}`;
			const {
				ChatService
			} = await main_core.Runtime.loadExtension('im.v2.provider.service.chat');
			const loadedChat = await new ChatService().loadChat(dialogId);
			if (loadedChat?.chatId !== chatId || loadedChat?.dialogId !== dialogId) {
				throw new Error('BitrixGPT chat was not loaded');
			}
			const template = main_core.Reflection.getClass('BX.Intranet.Bitrix24.Template');
			const panel = template?.getRightPanelAiChat?.();
			if (!panel) {
				throw new Error('BitrixGPT right panel is unavailable');
			}
			const application = await panel.preload();
			panel.expand({
				chatId
			});
			await this.#waitFor(() => application.bitrixVue && document.querySelector('#app__right-panel .right-panel-ai-chat__content'));
			if (!(await application.changeDialog({
				chatId
			}))) {
				throw new Error('BitrixGPT chat did not open in the right panel');
			}
			await this.#waitFor(() => document.querySelector('#app__right-panel [data-testid="im-textarea-input"]'));
			await new Promise(resolve => {
				requestAnimationFrame(resolve);
			});
		}
		#waitFor(condition) {
			return new Promise((resolve, reject) => {
				const deadline = Date.now() + 15000;
				const check = () => {
					if (condition()) {
						resolve();
					} else if (Date.now() >= deadline) {
						reject(new Error('BitrixGPT right panel did not load'));
					} else {
						requestAnimationFrame(check);
					}
				};
				check();
			});
		}
		insertText(chatId, text) {
			im_public.Messenger.textarea.insertText(chatId, text, {
				replace: false
			});
		}
		isCopilotChat(dialogId) {
			if (!main_core.Type.isString(dialogId)) {
				return false;
			}
			return im_v2_application_core.Core.getStore().getters['chats/get'](dialogId)?.type === im_v2_const.ChatType.copilot;
		}
		subscribeBeforeSend(handler) {
			const listener = event => handler(event.getData());
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.textarea.onBeforeSendMessage, listener);
			return () => main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.textarea.onBeforeSendMessage, listener);
		}
		async cancelKeepText() {
			const {
				BeforeSendMessageAction
			} = await main_core.Runtime.loadExtension('im.v2.component.textarea');
			return BeforeSendMessageAction.cancelKeepText;
		}
		async proceed() {
			const {
				BeforeSendMessageAction
			} = await main_core.Runtime.loadExtension('im.v2.component.textarea');
			return BeforeSendMessageAction.proceed;
		}
		subscribeChatActions(listener) {
			return im_v2_application_core.Core.getStore().subscribeAction(listener);
		}
	}

	const publications = new Map();
	const DEFAULT_KEY = {
		namespace: 'visualeditor',
		name: 'selection'
	};
	class SelectionPageContext {
		#key;
		#registryKey;
		#owner = Symbol('selection');
		constructor(key = DEFAULT_KEY) {
			if (!main_core.Type.isStringFilled(key?.namespace) || !main_core.Type.isStringFilled(key?.name)) {
				throw new TypeError('Invalid context key');
			}
			this.#key = {
				namespace: key.namespace,
				name: key.name
			};
			this.#registryKey = JSON.stringify([key.namespace, key.name]);
		}
		set(snapshot) {
			if (main_core.Type.isNil(snapshot)) {
				this.delete();
				return;
			}
			const serialized = JSON.parse(JSON.stringify(snapshot));
			const value = main_core.Type.isObject(serialized) ? serialized : null;
			if (!value || !main_core.Type.isStringFilled(value.text) && (!main_core.Type.isArray(value.selection) || value.selection.length === 0)) {
				this.delete();
				return;
			}
			delete value.prompt;
			ui_pageContext.PageContext.set(this.#key.namespace, this.#key.name, value);
			publications.set(this.#registryKey, {
				owner: this.#owner,
				value
			});
		}
		delete() {
			const publication = publications.get(this.#registryKey);
			if (publication?.owner !== this.#owner) {
				return;
			}
			if (ui_pageContext.PageContext.getCustom(this.#key.namespace, this.#key.name) === publication.value) {
				ui_pageContext.PageContext.delete(this.#key.namespace, this.#key.name);
			}
			publications.delete(this.#registryKey);
		}
	}

	class BitrixGptIntegration {
		#editor = null;
		#messenger = new MessengerAdapter();
		#context;
		#contextKey;
		#getChatIdForOpen;
		#unsubscribeBeforeSend = null;
		#destroyed = false;
		constructor(options = {}) {
			this.#getChatIdForOpen = options.getChatIdForOpen;
			this.#contextKey = options.contextKey ? {
				...options.contextKey
			} : undefined;
			this.#context = new SelectionPageContext(options.contextKey);
		}
		setEditor(editor) {
			if (this.#destroyed || this.#editor !== null) {
				throw new Error('Integration cannot attach another editor');
			}
			this.#editor = new EditorAdapter(editor);
			this.#unsubscribeBeforeSend = this.#messenger.subscribeBeforeSend(this.#beforeSend);
		}
		onSelection = _payload => {};
		onRequest = async payload => {
			if (this.#destroyed) {
				return;
			}
			if (!this.#editor) {
				throw new Error('Editor is not attached');
			}
			const prompt = main_core.Type.isObject(payload) ? payload.prompt : null;
			const text = main_core.Type.isObject(prompt) ? prompt.text : null;
			if (!main_core.Type.isString(text)) {
				throw new TypeError('VisualEditor request text is unavailable');
			}
			const chatId = await this.openChat();
			if (chatId !== null && !this.#destroyed) {
				this.#messenger.insertText(chatId, text);
			}
		};
		async openChat() {
			if (this.#destroyed) {
				return null;
			}
			if (!this.#editor) {
				throw new Error('Editor is not attached');
			}
			const getChatIdForOpen = this.#getChatIdForOpen;
			if (!main_core.Type.isFunction(getChatIdForOpen)) {
				throw new TypeError('getChatIdForOpen is required');
			}
			const chatId = await getChatIdForOpen();
			if (this.#destroyed) {
				return null;
			}
			await this.#messenger.openCopilot(chatId);
			return chatId;
		}
		destroy = async () => {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#unsubscribeBeforeSend?.();
			this.#unsubscribeBeforeSend = null;
			this.#context.delete();
			this.#editor = null;
		};
		#beforeSend = async ({
			dialogId
		}) => {
			if (!this.#messenger.isCopilotChat(dialogId)) {
				return this.#messenger.proceed();
			}
			const editor = this.#editor;
			let context = this.#context;
			if (this.#destroyed || !editor) {
				context.delete();
				return this.#messenger.cancelKeepText();
			}
			try {
				const activeCycleId = editor.activeCycleId;
				const result = await editor.prepare();
				if (!result.ok || !main_core.Type.isStringFilled(result.cycleId) || this.#destroyed || this.#editor !== editor || !editor.isActive(result.cycleId)) {
					context.delete();
					if (!result.ok && activeCycleId === null && result.code !== 'cycle-active' && main_core.Type.isStringFilled(result.cycleId) && editor.isActive(result.cycleId)) {
						void editor.cancel(result.cycleId)?.catch(() => {});
					}
					return this.#messenger.cancelKeepText();
				}
				context.delete();
				context = new SelectionPageContext(this.#contextKey);
				context.set(result.context);
				this.#context = context;
				const decision = await this.#messenger.proceed();
				if (this.#destroyed || this.#editor !== editor || !editor.isActive(result.cycleId)) {
					context.delete();
					return this.#messenger.cancelKeepText();
				}
				return decision;
			} catch {
				context.delete();
				return this.#messenger.cancelKeepText();
			}
		};
	}

	exports.BitrixGptIntegration = BitrixGptIntegration;

})(this.BX.VisualEditor.Integration.BitrixGpt = this.BX.VisualEditor.Integration.BitrixGpt || {}, BX, BX.Event, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.UI.PageContext);
//# sourceMappingURL=bitrixgpt.bundle.js.map
