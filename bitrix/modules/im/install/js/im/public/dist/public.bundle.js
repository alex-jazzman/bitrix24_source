/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	/* eslint-disable no-console */
	const legacyMessenger = {};
	legacyMessenger.openMessenger = function (...args) {
		console.warn("Developer: method BXIM.openMessenger is deprecated. Use method 'Messenger.openChat' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.openChat(...args);
	};
	legacyMessenger.openMessengerSlider = function (dialogId) {
		console.warn("Developer: method BXIM.openMessengerSlider is deprecated. Use method 'Messenger.openChat' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.openChat(dialogId);
	};
	legacyMessenger.openHistory = function (...args) {
		console.warn("Developer: method BXIM.openHistory is deprecated. Use method 'Messenger.openChat' from 'im.public' or 'im.public.iframe' extension.");
		const Opener = main_core.Reflection.getClass('BX.Messenger.v2.Lib.Opener');
		return Opener?.openHistory(...args);
	};
	legacyMessenger.openNotify = function (...args) {
		console.warn("Developer: method BXIM.openNotify is deprecated. Use method 'Messenger.openNotifications' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.openNotifications(...args);
	};
	legacyMessenger.openSettings = function (...args) {
		console.warn("Developer: method BXIM.openSettings is deprecated. Use method 'Messenger.openSettings' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.openSettings(...args);
	};
	legacyMessenger.openVideoconf = function (code) {
		console.warn("Developer: method BXIM.openVideoconf is deprecated. Use method 'Messenger.openConference' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.openConference({
			code
		});
	};
	legacyMessenger.openVideoconfByUrl = function (link) {
		console.warn("Developer: method BXIM.openVideoconfByUrl is deprecated. Use method 'Messenger.openConference' from 'im.public' or 'im.public.iframe' extension.");
		const Utils = main_core.Reflection.getClass('BX.Messenger.v2.Lib.Utils');
		if (Utils && main_core.Type.isStringFilled(link) && !Utils.conference.isCurrentPortal(link)) {
			return false;
		}
		messenger.openConference({
			link
		});
		return true;
	};
	legacyMessenger.callTo = function (...args) {
		console.warn("Developer: method BXIM.callTo is deprecated. Use method 'Messenger.startVideoCall' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.startVideoCall(...args);
	};
	legacyMessenger.phoneTo = function (...args) {
		console.warn("Developer: method BXIM.phoneTo is deprecated. Use method 'Messenger.startPhoneCall' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.startPhoneCall(...args);
	};
	legacyMessenger.startCallList = function (...args) {
		console.warn("Developer: method BXIM.startCallList is deprecated. Use method 'Messenger.startCallList' from 'im.public' or 'im.public.iframe' extension.");
		return messenger.startCallList(...args);
	};
	legacyMessenger.disk = {
		saveToDiskAction(...args) {
			console.warn("Developer: method BXIM.disk.saveToDiskAction is deprecated. Use method 'Messenger.saveFileToDisk' from 'im.public' or 'im.public.iframe' extension.");
			const [, params] = args;
			if (!params || !params.fileId) {
				return Promise.reject();
			}
			return messenger.saveFileToDisk(params.fileId);
		}
	};
	legacyMessenger.messenger = {};
	legacyMessenger.messenger.popupPopupMenu = false;
	legacyMessenger.settings = {};
	const legacyDesktop = {
		init: () => {},
		enableInVersion: () => false,
		getApiVersion: () => 0,
		addCustomEvent: () => {},
		onCustomEvent: () => {},
		ready: () => true,
		log: () => {}
	};

	class Desktop {
		constructor() {
			const settings = main_core.Extension.getSettings('im.public');
			this.v2enabled = settings.get('v2enabled', false);
		}
		async openPage(url, options = {}) {
			if (!this.v2enabled) {
				return Promise.resolve(false);
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			if (DesktopManager.isDesktop()) {
				return Promise.resolve(true);
			}
			const targetUrl = new URL(url);
			if (targetUrl.host !== location.host) {
				return Promise.resolve(false);
			}
			const skipNativeBrowser = Boolean(options.skipNativeBrowser);
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForOpenBrowserPage();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().openPage(targetUrl.href, {
					skipNativeBrowser
				});
			}
			if (skipNativeBrowser === true) {
				return Promise.resolve(false);
			}
			window.open(targetUrl.href, '_blank');
			return Promise.resolve(true);
		}
	}

	const AvailableSectionNameMap = {
		appearance: 'appearance',
		sound: 'sound',
		notify: 'notification',
		notification: 'notification',
		hotkey: 'hotkey',
		recent: 'recent',
		desktop: 'desktop'
	};
	const prepareSettingsSection = rawSectionName => {
		return AvailableSectionNameMap[rawSectionName] ?? '';
	};

	class Textarea {
		async getText(chatId) {
			const {
				EventType
			} = main_core.Reflection.getClass('BX.Messenger.v2.Const');
			if (!EventType) {
				return '';
			}
			const dialogId = this.#getDialogIdByChatId(chatId);
			if (!dialogId) {
				return '';
			}
			const result = await main_core_events.EventEmitter.emitAsync(EventType.textarea.getText, {
				dialogId
			});
			return result.find(text => text !== '') ?? '';
		}
		insertQuote(chatId, text, options = {}) {
			const {
				Quote
			} = main_core.Reflection.getClass('BX.Messenger.v2.Lib');
			if (!Quote) {
				return;
			}
			const formattedText = Quote.wrapWithDelimiters(text);
			this.insertText(chatId, formattedText, {
				withNewLine: true,
				...options
			});
		}
		insertText(chatId, text, options = {}) {
			const {
				EventType
			} = main_core.Reflection.getClass('BX.Messenger.v2.Const');
			if (!EventType) {
				return;
			}
			const dialogId = this.#getDialogIdByChatId(chatId);
			if (!dialogId) {
				return;
			}
			const config = {
				dialogId,
				text,
				withNewLine: false,
				replace: false,
				...options
			};
			main_core_events.EventEmitter.emit(EventType.textarea.insertText, config);
		}
		#getDialogIdByChatId(chatId) {
			const {
				Core
			} = main_core.Reflection.getClass('BX.Messenger.v2.Application');
			if (!Core) {
				return '';
			}
			const dialog = Core.getStore().getters['chats/getByChatId'](chatId);
			if (!dialog) {
				return '';
			}
			return dialog.dialogId;
		}
	}

	class SharedLinkService {
		joinChatByCode(code) {
			const {
				runAction
			} = main_core.Reflection.getClass('BX.Messenger.v2.Lib');
			const {
				RestMethod
			} = main_core.Reflection.getClass('BX.Messenger.v2.Const');
			if (!runAction || !RestMethod) {
				return Promise.resolve();
			}
			return runAction(RestMethod.imV2ChatJoinByCode, {
				data: {
					code
				}
			}).catch(([error]) => {
				console.error('SharedLinkService: joinChatByCode error', error);
				throw error;
			});
		}
	}

	const SYNC_CALL_STARTER = 'BX.SyncConnector.startCall';
	const CALL_MANAGER = 'BX.Messenger.v2.Lib.CallManager';
	const NOTIFICATION_CENTER = 'BX.UI.Notification.Center';
	const NOTIFICATION_EXTENSION = 'ui.notification';

	// Values of ChatType from im.v2.const, which this facade does not depend on
	const PRIVATE_CHAT_TYPE = 'user';
	const VIDEOCONF_CHAT_TYPE = 'videoconf';

	// Shape of the public method of syncconnector; see its call-start-api spec for the contract

	/**
	 * A call of Sync started through the facade instead of a call of the messenger.
	 * The call module, the messenger and syncconnector are looked up at runtime: the facade is loaded on every page
	 * and depends on none of them.
	 */
	class SyncCall {
		#startInFlight = false;

		/**
		 * A call in a chat of this type goes to Sync: a private chat and a group chat alike, a videoconference never.
		 * With `beforeRequest` it is asked in a click, before the request of a chat: the browser must report
		 * the activation of the click, and the user must have no call of their own.
		 */
		isPrimary(chatType, options = {}) {
			if (chatType === VIDEOCONF_CHAT_TYPE) {
				return false;
			}
			if (!this.#isFlagEnabled() || this.#getStarter() === null) {
				return false;
			}
			if (options?.beforeRequest !== true) {
				return true;
			}
			return this.#hasActivationApi() && !this.#getCallManager()?.hasCurrentCall();
		}

		/**
		 * The item of Sync in the menu of a call may be offered: the flag of the user and the start function
		 * of the SDK on the page. Whether the chat already goes to Sync by its main button is asked by the facade.
		 */
		isMenuItemEnabled() {
			return this.#isMenuItemFlagEnabled() && this.#getStarter() !== null;
		}

		/**
		 * A private chat is called by its companion, not by the chat.
		 */
		isPrivateChat(chatType) {
			return chatType === PRIVATE_CHAT_TYPE;
		}

		/**
		 * A call of the messenger of the user in this tab.
		 */
		hasCurrentCall() {
			return Boolean(this.#getCallManager()?.hasCurrentCall());
		}

		/**
		 * The tab of Sync opens only while the click that asked for it is still in effect for the window.
		 */
		hasActivation() {
			return window.navigator.userActivation?.isActive === true;
		}
		isStartInFlight() {
			return this.#startInFlight;
		}

		/**
		 * A call of the messenger in the dialog, own or started by others.
		 */
		hasLegacyCallInDialog(dialogId) {
			return Boolean(this.#getCallManager()?.hasActiveCallInDialog(dialogId));
		}

		/**
		 * A call of the messenger the user must keep to: any in the dialog, or their own in another one.
		 */
		hasLegacyCall(dialogId) {
			const callManager = this.#getCallManager();
			return Boolean(callManager?.hasActiveCallInDialog(dialogId) || callManager?.hasActiveCurrentCall(dialogId) || callManager?.hasActiveAnotherCall(dialogId));
		}

		/**
		 * The SDK opens the tab of the caller before it awaits anything, and a browser allows that only inside
		 * the click that asked for it: call this with nothing awaited since the click.
		 */
		start(chatId) {
			this.#startTarget({
				type: 'chat',
				chatId
			});
		}

		/**
		 * Starts a call of Sync with the user. Like the start in a chat, call this with nothing awaited since the click.
		 * One start at a time: a start, in a chat or with a user, made while another one is in flight is ignored,
		 * so a double click or a repeated Enter opens one tab of Sync.
		 */
		startUserCall(userId) {
			if (this.#startInFlight) {
				return;
			}
			this.#startTarget({
				type: 'user',
				userId
			});
		}
		#startTarget(target) {
			const startCall = this.#getStarter();
			if (startCall === null) {
				this.#notifyStartError();
				return;
			}
			this.#startInFlight = true;
			void startCall(target).catch(error => this.#handleStartError(error)).finally(() => {
				this.#startInFlight = false;
			});
		}

		// Read on every check: the settings are replaced whole in the tests of the consumers
		#isFlagEnabled() {
			return main_core.Extension.getSettings('im.public').get('syncPrimaryCallEnabled', false) === true;
		}
		#isMenuItemFlagEnabled() {
			return main_core.Extension.getSettings('im.public').get('syncCallEnabled', false) === true;
		}
		#hasActivationApi() {
			return !main_core.Type.isNil(window.navigator.userActivation);
		}

		/**
		 * syncconnector.embed is absent from documents its own embedding refuses, so the published function
		 * is looked up instead of being declared a dependency.
		 */
		#getStarter() {
			const starter = main_core.Reflection.getClass(SYNC_CALL_STARTER);
			return main_core.Type.isFunction(starter) ? starter : null;
		}

		// No wrapper of the calls on the page means no call of the messenger on it either
		#getCallManager() {
			return main_core.Reflection.getClass(CALL_MANAGER)?.getInstance() ?? null;
		}
		#handleStartError(error) {
			// The call tab was asked to show the reason itself: a toast would be a second message
			if (error?.reasonSentToTab === true) {
				return;
			}
			this.#notifyStartError();
		}
		#notifyStartError() {
			const options = {
				content: main_core.Loc.getMessage('IM_PUBLIC_SYNC_CALL_START_ERROR') ?? ''
			};
			const NotificationCenter = main_core.Reflection.getClass(NOTIFICATION_CENTER);
			if (NotificationCenter) {
				NotificationCenter.notify(options);
				return;
			}

			// The message is rare, so the facade loaded on every page does not depend on the notifications
			void main_core.Runtime.loadExtension(NOTIFICATION_EXTENSION).then(() => {
				main_core.Reflection.getClass(NOTIFICATION_CENTER)?.notify(options);
			});
		}
	}

	class Messenger {
		v2enabled = false;
		desktop = new Desktop();
		textarea = new Textarea();
		#syncCall = new SyncCall();
		constructor() {
			const settings = main_core.Extension.getSettings('im.public');
			this.v2enabled = settings.get('v2enabled', false);
		}
		async openChat(dialogId = '', messageId = 0) {
			if (!this.v2enabled) {
				window.BXIM.openMessenger(dialogId);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToChat(dialogId, messageId);
			}
			return getOpener()?.openChat(dialogId, messageId);
		}
		async openChatWithBotContext(dialogId = '', context = {}) {
			if (!this.v2enabled) {
				window.BXIM.openMessenger(dialogId);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToChatWithBotContext(dialogId, context);
			}
			return getOpener()?.openChatWithBotContext(dialogId, context);
		}
		async openLines(dialogId = '', messageId = 0) {
			if (!this.v2enabled) {
				const preparedDialogId = dialogId === '' ? 0 : dialogId;
				window.BXIM.openMessenger(preparedDialogId, 'im-ol');
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToLines(dialogId, messageId);
			}
			return getOpener()?.openLines(dialogId, messageId);
		}
		async openCopilot(dialogId = '', contextId = 0) {
			if (!this.v2enabled) {
				window.BXIM.openMessenger(dialogId);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToCopilot(dialogId);
			}
			return getOpener()?.openCopilot(dialogId, contextId);
		}
		async openCollab(dialogId = '', options = {}) {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToCollab(dialogId, options);
			}
			return getOpener()?.openCollab(dialogId, options);
		}
		async openChannel(dialogId = '') {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToChannel(dialogId);
			}
			return getOpener()?.openChannel(dialogId);
		}

		// Opens a reply of a channel post in the panel of comments over its parent channel. Called from the
		// message search of an already open messenger only, so it has neither the desktop redirect nor the
		// new-tab branch of `openChat`, and the legacy stack carries no comments panel at all. The optional
		// layout names the section the parent channel opens in; without it the channel goes where regular
		// chats live.
		async openChannelComments(channelDialogId = '', postId = 0, commentMessageId = 0, layout = null) {
			if (!this.v2enabled) {
				return Promise.resolve();
			}
			return getOpener()?.openChannelComments(channelDialogId, postId, commentMessageId, layout);
		}
		async openTaskComments(dialogId = '', messageId = 0) {
			const FeatureManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.FeatureManager');
			const Feature = main_core.Reflection.getClass('BX.Messenger.v2.Lib.Feature');
			if (!FeatureManager?.isFeatureAvailable(Feature.isTasksRecentListAvailable)) {
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToTaskComments(dialogId, messageId);
			}
			return getOpener()?.openTaskComments(dialogId, messageId);
		}
		async openLinesHistory(dialogId = '') {
			if (!this.v2enabled) {
				window.BXIM.openHistory(dialogId);
				return Promise.resolve();
			}
			return getOpener()?.openHistory(dialogId);
		}
		async openNotifications() {
			if (!this.v2enabled) {
				window.BXIM.openNotify();
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToNotifications();
			}
			return getOpener()?.openNotifications();
		}
		async openRecentSearch() {
			if (!this.v2enabled) {
				window.BXIM.openMessenger();
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToRecentSearch();
			}
			return getOpener()?.openRecentSearch();
		}
		async openSettings(options = {}) {
			if (!this.v2enabled) {
				const params = {};
				if (main_core.Type.isPlainObject(options)) {
					if (main_core.Type.isStringFilled(options.selected)) {
						params.active = options.selected;
					}
					if (main_core.Type.isStringFilled(options.section)) {
						params.onlyPanel = options.section;
					}
				}
				window.BXIM.openSettings(params);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToSettings(options.onlyPanel ?? '');
			}
			const settingsSection = prepareSettingsSection(options.onlyPanel ?? '');
			return getOpener()?.openSettings(settingsSection);
		}
		async openConference(options = {}) {
			let windowHandled = false;
			try {
				if (!this.v2enabled) {
					if (main_core.Type.isPlainObject(options)) {
						if (main_core.Type.isStringFilled(options.code)) {
							window.BXIM.openVideoconf(options.code);
						}
						if (main_core.Type.isStringFilled(options.link)) {
							window.BXIM.openVideoconfByUrl(options.link);
						}
					}
					return Promise.resolve();
				}
				const Utils = main_core.Reflection.getClass('BX.Messenger.v2.Lib.Utils');
				if (main_core.Type.isStringFilled(options.url) && !Utils.conference.isCurrentPortal(options.url)) {
					Utils.browser.openLink(options.url);
					return Promise.resolve();
				}
				const code = Utils.conference.getCodeByOptions(options);
				const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
				if (DesktopManager?.isDesktop()) {
					return DesktopManager?.getInstance().openConference(code);
				}
				const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
				if (isRedirectAllowed) {
					return DesktopManager?.getInstance().redirectToConference(code);
				}
				const opener = getOpener();
				if (options.window && !opener) {
					return Promise.reject();
				}
				const result = options.window ? await opener.openConference(...(main_core.Type.isBoolean(options.windowOwned) ? [code, options.window, {
					windowOwned: options.windowOwned
				}] : [code, options.window])) : await opener?.openConference(code);
				windowHandled = true;
				return result;
			} finally {
				if (!windowHandled && options?.window) {
					try {
						if (!options.window.closed && (options.windowOwned === true || options.windowOwned === undefined && !options.window.name) && options.window.location.href === 'about:blank') {
							options.window.close();
						}
					} catch {
						// A user-navigated window is no longer owned by this request.
					}
				}
			}
		}
		async openChatCreation(chatType, params = {}) {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = !params.onCreate && (await DesktopManager?.getInstance().checkForRedirect());
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToChatCreation(chatType);
			}
			return getOpener()?.openChatCreation(chatType, params);
		}
		async openChatUpdate(dialogId) {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToChatUpdate(dialogId);
			}
			return getOpener()?.openChatUpdate(dialogId);
		}
		async startVideoCall(dialogId = '', withVideo = true, callOptions = null) {
			if (!this.v2enabled) {
				window.BXIM.callTo(dialogId, withVideo);
				return Promise.resolve();
			}

			// Decided before anything is awaited: the tab of Sync opens only inside the click
			if (this.#startSyncCallInDialog(dialogId)) {
				return Promise.resolve();
			}
			return this.#startLegacyVideoCall(dialogId, withVideo, callOptions);
		}

		/**
		 * A call in a chat of this type goes to Sync instead of a call of the messenger.
		 * An entry that learns its chat from the server after the click asks it in the click with `beforeRequest`.
		 */
		isSyncPrimaryCall(chatType, options = {}) {
			return this.#syncCall.isPrimary(chatType, options);
		}

		/**
		 * Starts Sync in the group chat the server has just returned for an entry that chose Sync in its click.
		 * Returns false only when the click is no longer in effect, and the entry asks for another one.
		 */
		startSyncCall(chatId) {
			if (this.#syncCall.isStartInFlight()) {
				return true;
			}
			const dialogId = `chat${chatId}`;
			if (this.#syncCall.hasLegacyCallInDialog(dialogId)) {
				void this.#startLegacyVideoCall(dialogId);
				return true;
			}
			if (!this.#syncCall.hasActivation()) {
				return false;
			}
			this.#syncCall.start(chatId);
			return true;
		}

		/**
		 * The menu of a call in a chat of this type may offer the item of Sync. Not while the call of the chat goes
		 * to Sync by its main button. With `withoutCurrentCall` not while the user has a call of the messenger
		 * in this tab either.
		 */
		isSyncCallMenuItemEnabled(chatType, options = {}) {
			if (!this.#syncCall.isMenuItemEnabled() || this.isSyncPrimaryCall(chatType)) {
				return false;
			}
			return options?.withoutCurrentCall !== true || !this.#syncCall.hasCurrentCall();
		}

		/**
		 * Starts a call of Sync with the user: the companion of a private chat by the main button of its header,
		 * or the user chosen in the menu of a call. Call it in the click, with nothing awaited: the tab of Sync opens
		 * only inside the click.
		 */
		startSyncUserCall(userId) {
			this.#syncCall.startUserCall(userId);
		}
		#startSyncCallInDialog(dialogId) {
			const chat = getChatFromStore(dialogId);
			// The mini profile of a user calls a private chat the messenger has not loaded: its dialog id is the user id
			const chatType = chat?.type ?? (isPrivateDialogId(dialogId) ? PRIVATE_CHAT_TYPE : null);
			if (chatType === null || !this.#syncCall.isPrimary(chatType) || !this.#syncCall.hasActivation() || this.#syncCall.hasLegacyCall(dialogId)) {
				return false;
			}
			if (this.#syncCall.isPrivateChat(chatType)) {
				this.#syncCall.startUserCall(dialogId);
				return true;
			}
			if (!this.#syncCall.isStartInFlight()) {
				this.#syncCall.start(chat.chatId);
			}
			return true;
		}
		async #startLegacyVideoCall(dialogId, withVideo = true, callOptions = null) {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed) {
				return DesktopManager?.getInstance().redirectToVideoCall(dialogId, withVideo, callOptions);
			}
			return getOpener()?.startVideoCall(dialogId, withVideo, callOptions);
		}
		async startPhoneCall(number, params) {
			if (!this.v2enabled) {
				window.BXIM.phoneTo(number, params);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const desktopIsActive = await DesktopManager?.getInstance().checkStatusInDifferentContext();
			if (desktopIsActive && !DesktopManager.isDesktop()) {
				return DesktopManager?.getInstance().redirectToPhoneCall(number, params);
			}
			return getOpener()?.startPhoneCall(number, params);
		}
		async startCallList(callListId, params) {
			if (!this.v2enabled) {
				window.BXIM.startCallList(callListId, params);
				return Promise.resolve();
			}
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const desktopIsActive = await DesktopManager?.getInstance().checkStatusInDifferentContext();
			if (desktopIsActive && !DesktopManager.isDesktop()) {
				return DesktopManager?.getInstance().redirectToCallList(callListId, params);
			}
			return getOpener()?.startCallList(callListId, params);
		}
		enableDesktopRedirect() {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			DesktopManager?.getInstance().enableRedirect();
		}
		disableDesktopRedirect() {
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			DesktopManager?.getInstance().disableRedirect();
		}
		setWebRTCDebug(debug = false) {
			if (!this.v2enabled) {
				return;
			}
			const PhoneManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.PhoneManager');
			PhoneManager?.getInstance().toggleDebugFlag(debug);
			const CallManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.CallManager');
			CallManager?.getInstance().toggleDebugFlag(debug);
		}
		async joinChatByCode(code) {
			const {
				Notifier
			} = main_core.Reflection.getClass('BX.Messenger.v2.Lib');
			try {
				const {
					dialogId
				} = await new SharedLinkService().joinChatByCode(code);
				void this.openChat(dialogId);
			} catch {
				if (Notifier) {
					Notifier.sharedLink.onClickInvalidLinkError();
				}
				console.error('Messenger.joinChatByCode error');
			}
		}
		async saveFileToDisk(fileId) {
			const {
				DiskService
			} = main_core.Reflection.getClass('BX.Messenger.v2.Service');
			if (!DiskService) {
				return;
			}
			await new DiskService().save([fileId]).catch(error => {
				console.error('Messenger.saveFileToDisk error:', error);
			});
			const Notifier = main_core.Reflection.getClass('BX.Messenger.v2.Lib.Notifier');
			Notifier?.file.onDiskSaveComplete();
		}
		async openNavigationItem(payload) {
			const {
				id,
				entityId
			} = payload;
			const DesktopManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			const LayoutManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.LayoutManager');
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			const isLayout = LayoutManager?.getInstance().isValidLayout(id);
			if (isRedirectAllowed && isLayout) {
				return DesktopManager?.getInstance().redirectToLayout({
					id,
					entityId
				});
			}
			if (DesktopManager?.isChatWindow()) {
				return getOpener()?.openNavigationItem({
					...payload,
					asLink: false
				});
			}
			return getOpener()?.openNavigationItem(payload);
		}

		// Opens the phone keypad next to the anchor without the messenger slider when telephony
		// is already initialized on the page; otherwise falls back to the messenger "call" item.
		async openPhoneKeyPad(params = {}) {
			const {
				bindElement
			} = params;
			const Core = main_core.Reflection.getClass('BX.Messenger.v2.Application.Core');
			const PhoneManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.PhoneManager');
			const phoneSettings = Core?.getApplicationData()?.phoneSettings;
			if (phoneSettings && PhoneManager) {
				PhoneManager.getInstance().openKeyPad({
					bindElement
				});
				return Promise.resolve();
			}
			return this.openNavigationItem({
				id: 'call',
				target: bindElement
			});
		}
		getNavigationItemId(layoutName) {
			const NavigationManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.NavigationManager');
			if (!NavigationManager) {
				return '';
			}
			return NavigationManager.getNavigationItemId(layoutName);
		}
		isEmbeddedMode() {
			const LayoutManager = main_core.Reflection.getClass('BX.Messenger.v2.Lib.LayoutManager');
			if (!LayoutManager) {
				return false;
			}
			return LayoutManager.getInstance().isEmbeddedMode();
		}
		isMessengerSliderOpened() {
			const MessengerSlider = main_core.Reflection.getClass('BX.Messenger.v2.Lib.MessengerSlider');
			if (!MessengerSlider) {
				return false;
			}
			return MessengerSlider.getInstance().isOpened();
		}
		isChatOpened(dialogId) {
			return getOpener()?.isChatOpened(dialogId);
		}
		async initApplication(applicationName, config = {}) {
			const launch = main_core.Reflection.getClass('BX.Messenger.v2.Application.Launch');
			if (!launch) {
				return Promise.reject();
			}
			return launch(applicationName, {
				...config,
				embedded: true
			});
		}
	}
	const getOpener = () => {
		return main_core.Reflection.getClass('BX.Messenger.v2.Lib.Opener');
	};

	// null when the messenger is not on the page or has not loaded the chat
	const getChatFromStore = dialogId => {
		const Core = main_core.Reflection.getClass('BX.Messenger.v2.Application.Core');
		return Core?.getStore()?.getters['chats/get'](dialogId) ?? null;
	};

	// The dialog id of a private chat is the id of the companion
	const isPrivateDialogId = dialogId => /^\d+$/.test(dialogId);
	const messenger = new Messenger();

	// pretty export
	const namespace = main_core.Reflection.getClass('BX.Messenger');
	if (namespace) {
		namespace.Public = messenger;
	}

	// compatibility layer
	if (messenger.v2enabled && main_core.Type.isUndefined(window.BXIM) && window.parent === window) {
		window.BXIM = legacyMessenger;
	}
	if (messenger.v2enabled && main_core.Type.isUndefined(window.BX.desktop) && main_core.Type.isObject(window.BXDesktopSystem) && window.parent === window) {
		window.BX.desktop = legacyDesktop;
	}

	exports.Messenger = messenger;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Event);
//# sourceMappingURL=public.bundle.js.map
