import { Type, Extension, Reflection, type JsonObject } from 'main.core';

import { type NavigationMenuItemParams } from 'im.v2.lib.navigation';
import { type OpenChatCreationParams, type CreatableChatTypeItem } from 'im.v2.lib.create-chat';
import { type ChatEmbeddedApplicationType, type ChatEmbeddedApplicationInstance } from 'im.v2.application.launch';
import { type OpenCollabOptions, type LayoutType, type NavigationMenuItemType } from 'im.v2.const';
import { type ImModelChat, type ImModelLayout } from 'im.v2.model';

import { legacyMessenger, legacyDesktop } from './legacy';
import { Desktop } from './classes/desktop';
import { prepareSettingsSection } from './functions/settings';
import { Textarea } from './classes/textarea';
import { SharedLinkService, type JoinChatResult } from './classes/shared-link';
import {
	SyncCall,
	PRIVATE_CHAT_TYPE,
	type SyncPrimaryCallOptions,
	type SyncCallMenuItemOptions,
} from './classes/sync-call';

type Opener = {
	openChat: (dialogId?: string, messageId?: number) => Promise,
	openNavigationItem: (menuItem: NavigationMenuItemParams) => Promise,
	openChatWithBotContext: (dialogId: string, context: JsonObject) => Promise,
	openLines: (dialogId?: string, messageId?: number) => Promise,
	openCopilot: (dialogId?: string) => Promise,
	openCollab: (dialogId?: string, options: OpenCollabOptions) => Promise,
	openChannel: (dialogId?: string) => Promise,
	openChannelComments: (
		channelDialogId?: string,
		postId?: number,
		commentMessageId?: number,
		layout?: ?ImModelLayout,
	) => Promise,
	openTaskComments: (dialogId?: string) => Promise,
	openLinesHistory: (dialogId?: string) => Promise,
	openNotifications: () => Promise,
	openRecentSearch: () => Promise,
	openSettings: ({ onlyPanel?: string }) => Promise,
	openConference: (code?: string, conferenceWindow?: Window) => Promise,
	openChatCreation: (chatType: CreatableChatTypeItem) => Promise,
	openChatUpdate: (dialogId: string) => Promise,
	startVideoCall: (dialogId?: string, withVideo?: boolean, callOptions?: ?Object) => Promise,
	startPhoneCall: (number: string, params: JsonObject) => Promise,
	startCallList: (callListId: number, params: JsonObject) => Promise,
	enableDesktopRedirect: () => void,
	disableDesktopRedirect: () => void,
	isChatOpened: (dialogId: string) => boolean,
};

class Messenger
{
	v2enabled: boolean = false;

	desktop: Desktop = new Desktop();
	textarea: Textarea = new Textarea();

	#syncCall: SyncCall = new SyncCall();

	constructor()
	{
		const settings = Extension.getSettings('im.public');
		this.v2enabled = settings.get('v2enabled', false);
	}

	async openChat(dialogId: string = '', messageId: number = 0): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openMessenger(dialogId);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToChat(dialogId, messageId);
		}

		return getOpener()?.openChat(dialogId, messageId);
	}

	async openChatWithBotContext(dialogId: string = '', context: JsonObject = {}): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openMessenger(dialogId);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToChatWithBotContext(dialogId, context);
		}

		return getOpener()?.openChatWithBotContext(dialogId, context);
	}

	async openLines(dialogId: string = '', messageId: number = 0): Promise
	{
		if (!this.v2enabled)
		{
			const preparedDialogId = dialogId === '' ? 0 : dialogId;
			window.BXIM.openMessenger(preparedDialogId, 'im-ol');

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToLines(dialogId, messageId);
		}

		return getOpener()?.openLines(dialogId, messageId);
	}

	async openCopilot(dialogId: string = '', contextId: number = 0): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openMessenger(dialogId);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToCopilot(dialogId);
		}

		return getOpener()?.openCopilot(dialogId, contextId);
	}

	async openCollab(dialogId: string = '', options: OpenCollabOptions = {}): Promise
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToCollab(dialogId, options);
		}

		return getOpener()?.openCollab(dialogId, options);
	}

	async openChannel(dialogId: string = ''): Promise
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToChannel(dialogId);
		}

		return getOpener()?.openChannel(dialogId);
	}

	// Opens a reply of a channel post in the panel of comments over its parent channel. Called from the
	// message search of an already open messenger only, so it has neither the desktop redirect nor the
	// new-tab branch of `openChat`, and the legacy stack carries no comments panel at all. The optional
	// layout names the section the parent channel opens in; without it the channel goes where regular
	// chats live.
	async openChannelComments(
		channelDialogId: string = '',
		postId: number = 0,
		commentMessageId: number = 0,
		layout: ?ImModelLayout = null,
	): Promise
	{
		if (!this.v2enabled)
		{
			return Promise.resolve();
		}

		return getOpener()?.openChannelComments(channelDialogId, postId, commentMessageId, layout);
	}

	async openTaskComments(dialogId: string = '', messageId: number = 0): Promise
	{
		const FeatureManager = Reflection.getClass('BX.Messenger.v2.Lib.FeatureManager');
		const Feature = Reflection.getClass('BX.Messenger.v2.Lib.Feature');
		if (!FeatureManager?.isFeatureAvailable(Feature.isTasksRecentListAvailable))
		{
			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToTaskComments(dialogId, messageId);
		}

		return getOpener()?.openTaskComments(dialogId, messageId);
	}

	async openLinesHistory(dialogId: string = ''): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openHistory(dialogId);

			return Promise.resolve();
		}

		return getOpener()?.openHistory(dialogId);
	}

	async openNotifications(): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openNotify();

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToNotifications();
		}

		return getOpener()?.openNotifications();
	}

	async openRecentSearch(): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.openMessenger();

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToRecentSearch();
		}

		return getOpener()?.openRecentSearch();
	}

	async openSettings(options: { onlyPanel?: string } = {}): Promise
	{
		if (!this.v2enabled)
		{
			const params = {};
			if (Type.isPlainObject(options))
			{
				if (Type.isStringFilled(options.selected))
				{
					params.active = options.selected;
				}

				if (Type.isStringFilled(options.section))
				{
					params.onlyPanel = options.section;
				}
			}
			window.BXIM.openSettings(params);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToSettings(options.onlyPanel ?? '');
		}

		const settingsSection = prepareSettingsSection(options.onlyPanel ?? '');

		return getOpener()?.openSettings(settingsSection);
	}

	async openConference(options: { code?: string, link?: string, window?: Window } = {}): Promise
	{
		let windowHandled = false;
		try
		{
			if (!this.v2enabled)
			{
				if (Type.isPlainObject(options))
				{
					if (Type.isStringFilled(options.code))
					{
						window.BXIM.openVideoconf(options.code);
					}

					if (Type.isStringFilled(options.link))
					{
						window.BXIM.openVideoconfByUrl(options.link);
					}
				}

				return Promise.resolve();
			}

			const Utils = Reflection.getClass('BX.Messenger.v2.Lib.Utils');
			if (Type.isStringFilled(options.url) && !Utils.conference.isCurrentPortal(options.url))
			{
				Utils.browser.openLink(options.url);

				return Promise.resolve();
			}

			const code = Utils.conference.getCodeByOptions(options);

			const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
			if (DesktopManager?.isDesktop())
			{
				return DesktopManager?.getInstance().openConference(code);
			}
			const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
			if (isRedirectAllowed)
			{
				return DesktopManager?.getInstance().redirectToConference(code);
			}

			const opener = getOpener();
			if (options.window && !opener)
			{
				return Promise.reject();
			}

			const result = options.window
				? await opener.openConference(...(Type.isBoolean(options.windowOwned)
					? [code, options.window, { windowOwned: options.windowOwned }]
					: [code, options.window]))
				: await opener?.openConference(code)
			;
			windowHandled = true;

			return result;
		}
		finally
		{
			if (!windowHandled && options?.window)
			{
				try
				{
					if (!options.window.closed
						&& (options.windowOwned === true
							|| (options.windowOwned === undefined && !options.window.name))
						&& options.window.location.href === 'about:blank')
					{
						options.window.close();
					}
				}
				catch
				{
					// A user-navigated window is no longer owned by this request.
				}
			}
		}
	}

	async openChatCreation(
		chatType: CreatableChatTypeItem,
		params: OpenChatCreationParams = {},
	): Promise
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = !params.onCreate && await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToChatCreation(chatType);
		}

		return getOpener()?.openChatCreation(chatType, params);
	}

	async openChatUpdate(dialogId: string): Promise
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToChatUpdate(dialogId);
		}

		return getOpener()?.openChatUpdate(dialogId);
	}

	async startVideoCall(dialogId: string = '', withVideo: boolean = true, callOptions: ?Object = null): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.callTo(dialogId, withVideo);

			return Promise.resolve();
		}

		// Decided before anything is awaited: the tab of Sync opens only inside the click
		if (this.#startSyncCallInDialog(dialogId))
		{
			return Promise.resolve();
		}

		return this.#startLegacyVideoCall(dialogId, withVideo, callOptions);
	}

	/**
	 * A call in a chat of this type goes to Sync instead of a call of the messenger.
	 * An entry that learns its chat from the server after the click asks it in the click with `beforeRequest`.
	 */
	isSyncPrimaryCall(chatType: string, options: SyncPrimaryCallOptions = {}): boolean
	{
		return this.#syncCall.isPrimary(chatType, options);
	}

	/**
	 * Starts Sync in the group chat the server has just returned for an entry that chose Sync in its click.
	 * Returns false only when the click is no longer in effect, and the entry asks for another one.
	 */
	startSyncCall(chatId: number): boolean
	{
		if (this.#syncCall.isStartInFlight())
		{
			return true;
		}

		const dialogId = `chat${chatId}`;
		if (this.#syncCall.hasLegacyCallInDialog(dialogId))
		{
			void this.#startLegacyVideoCall(dialogId);

			return true;
		}

		if (!this.#syncCall.hasActivation())
		{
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
	isSyncCallMenuItemEnabled(chatType: string, options: SyncCallMenuItemOptions = {}): boolean
	{
		if (!this.#syncCall.isMenuItemEnabled() || this.isSyncPrimaryCall(chatType))
		{
			return false;
		}

		return options?.withoutCurrentCall !== true || !this.#syncCall.hasCurrentCall();
	}

	/**
	 * Starts a call of Sync with the user: the companion of a private chat by the main button of its header,
	 * or the user chosen in the menu of a call. Call it in the click, with nothing awaited: the tab of Sync opens
	 * only inside the click.
	 */
	startSyncUserCall(userId: number | string): void
	{
		this.#syncCall.startUserCall(userId);
	}

	#startSyncCallInDialog(dialogId: string): boolean
	{
		const chat = getChatFromStore(dialogId);
		// The mini profile of a user calls a private chat the messenger has not loaded: its dialog id is the user id
		const chatType = chat?.type ?? (isPrivateDialogId(dialogId) ? PRIVATE_CHAT_TYPE : null);
		if (
			chatType === null
			|| !this.#syncCall.isPrimary(chatType)
			|| !this.#syncCall.hasActivation()
			|| this.#syncCall.hasLegacyCall(dialogId)
		)
		{
			return false;
		}

		if (this.#syncCall.isPrivateChat(chatType))
		{
			this.#syncCall.startUserCall(dialogId);

			return true;
		}

		if (!this.#syncCall.isStartInFlight())
		{
			this.#syncCall.start(chat.chatId);
		}

		return true;
	}

	async #startLegacyVideoCall(
		dialogId: string,
		withVideo: boolean = true,
		callOptions: ?StartVideoCallOptions = null,
	): Promise
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		if (isRedirectAllowed)
		{
			return DesktopManager?.getInstance().redirectToVideoCall(dialogId, withVideo, callOptions);
		}

		return getOpener()?.startVideoCall(dialogId, withVideo, callOptions);
	}

	async startPhoneCall(number: string, params: JsonObject): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.phoneTo(number, params);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const desktopIsActive = await DesktopManager?.getInstance().checkStatusInDifferentContext();
		if (desktopIsActive && !DesktopManager.isDesktop())
		{
			return DesktopManager?.getInstance().redirectToPhoneCall(number, params);
		}

		return getOpener()?.startPhoneCall(number, params);
	}

	async startCallList(callListId: number, params: JsonObject): Promise
	{
		if (!this.v2enabled)
		{
			window.BXIM.startCallList(callListId, params);

			return Promise.resolve();
		}

		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const desktopIsActive = await DesktopManager?.getInstance().checkStatusInDifferentContext();
		if (desktopIsActive && !DesktopManager.isDesktop())
		{
			return DesktopManager?.getInstance().redirectToCallList(callListId, params);
		}

		return getOpener()?.startCallList(callListId, params);
	}

	enableDesktopRedirect()
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		DesktopManager?.getInstance().enableRedirect();
	}

	disableDesktopRedirect()
	{
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		DesktopManager?.getInstance().disableRedirect();
	}

	setWebRTCDebug(debug: boolean = false)
	{
		if (!this.v2enabled)
		{
			return;
		}

		const PhoneManager = Reflection.getClass('BX.Messenger.v2.Lib.PhoneManager');
		PhoneManager?.getInstance().toggleDebugFlag(debug);

		const CallManager = Reflection.getClass('BX.Messenger.v2.Lib.CallManager');
		CallManager?.getInstance().toggleDebugFlag(debug);
	}

	async joinChatByCode(code: string): Promise<void>
	{
		const { Notifier } = Reflection.getClass('BX.Messenger.v2.Lib');

		try
		{
			const { dialogId }: JoinChatResult = await (new SharedLinkService()).joinChatByCode(code);
			void this.openChat(dialogId);
		}
		catch
		{
			if (Notifier)
			{
				Notifier.sharedLink.onClickInvalidLinkError();
			}

			console.error('Messenger.joinChatByCode error');
		}
	}

	async saveFileToDisk(fileId: number | string): Promise<void>
	{
		const { DiskService } = Reflection.getClass('BX.Messenger.v2.Service');
		if (!DiskService)
		{
			return;
		}

		await (new DiskService()).save([fileId]).catch((error) => {
			console.error('Messenger.saveFileToDisk error:', error);
		});

		const Notifier = Reflection.getClass('BX.Messenger.v2.Lib.Notifier');
		Notifier?.file.onDiskSaveComplete();
	}

	async openNavigationItem(payload: NavigationMenuItemParams): Promise<void>
	{
		const { id, entityId } = payload;
		const DesktopManager = Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager');
		const LayoutManager = Reflection.getClass('BX.Messenger.v2.Lib.LayoutManager');

		const isRedirectAllowed = await DesktopManager?.getInstance().checkForRedirect();
		const isLayout = LayoutManager?.getInstance().isValidLayout(id);
		if (isRedirectAllowed && isLayout)
		{
			return DesktopManager?.getInstance().redirectToLayout({ id, entityId });
		}

		if (DesktopManager?.isChatWindow())
		{
			return getOpener()?.openNavigationItem({ ...payload, asLink: false });
		}

		return getOpener()?.openNavigationItem(payload);
	}

	// Opens the phone keypad next to the anchor without the messenger slider when telephony
	// is already initialized on the page; otherwise falls back to the messenger "call" item.
	async openPhoneKeyPad(params: { bindElement?: HTMLElement } = {}): Promise<void>
	{
		const { bindElement } = params;
		const Core = Reflection.getClass('BX.Messenger.v2.Application.Core');
		const PhoneManager = Reflection.getClass('BX.Messenger.v2.Lib.PhoneManager');
		const phoneSettings = Core?.getApplicationData()?.phoneSettings;
		if (phoneSettings && PhoneManager)
		{
			PhoneManager.getInstance().openKeyPad({ bindElement });

			return Promise.resolve();
		}

		return this.openNavigationItem({ id: 'call', target: bindElement });
	}

	getNavigationItemId(layoutName: LayoutType): NavigationMenuItemType | ''
	{
		const NavigationManager = Reflection.getClass('BX.Messenger.v2.Lib.NavigationManager');
		if (!NavigationManager)
		{
			return '';
		}

		return NavigationManager.getNavigationItemId(layoutName);
	}

	isEmbeddedMode(): boolean
	{
		const LayoutManager = Reflection.getClass('BX.Messenger.v2.Lib.LayoutManager');
		if (!LayoutManager)
		{
			return false;
		}

		return LayoutManager.getInstance().isEmbeddedMode();
	}

	isMessengerSliderOpened(): boolean
	{
		const MessengerSlider = Reflection.getClass('BX.Messenger.v2.Lib.MessengerSlider');
		if (!MessengerSlider)
		{
			return false;
		}

		return MessengerSlider.getInstance().isOpened();
	}

	isChatOpened(dialogId: string): boolean
	{
		return getOpener()?.isChatOpened(dialogId);
	}

	async initApplication(
		applicationName: ChatEmbeddedApplicationType,
		config: JsonObject = {},
	): Promise<ChatEmbeddedApplicationInstance>
	{
		const launch = Reflection.getClass('BX.Messenger.v2.Application.Launch');
		if (!launch)
		{
			return Promise.reject();
		}

		return launch(applicationName, {
			...config,
			embedded: true,
		});
	}
}

const getOpener = (): ?Opener => {
	return Reflection.getClass('BX.Messenger.v2.Lib.Opener');
};

// null when the messenger is not on the page or has not loaded the chat
const getChatFromStore = (dialogId: string): ?ImModelChat => {
	const Core = Reflection.getClass('BX.Messenger.v2.Application.Core');

	return Core?.getStore()?.getters['chats/get'](dialogId) ?? null;
};

// The dialog id of a private chat is the id of the companion
const isPrivateDialogId = (dialogId: string): boolean => /^\d+$/.test(dialogId);

const messenger = new Messenger();
export { messenger as Messenger };

// pretty export
const namespace = Reflection.getClass('BX.Messenger');
if (namespace)
{
	namespace.Public = messenger;
}

// compatibility layer
if (
	messenger.v2enabled
	&& Type.isUndefined(window.BXIM)
	&& window.parent === window
)
{
	window.BXIM = legacyMessenger;
}

if (
	messenger.v2enabled
	&& Type.isUndefined(window.BX.desktop)
	&& Type.isObject(window.BXDesktopSystem)
	&& window.parent === window
)
{
	window.BX.desktop = legacyDesktop;
}
