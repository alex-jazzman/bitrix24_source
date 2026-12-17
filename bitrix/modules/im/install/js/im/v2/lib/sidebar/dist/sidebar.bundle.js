/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_lib_feature, im_v2_const, im_v2_lib_channel, im_v2_lib_market, main_core, im_v2_lib_collab) {
	'use strict';

	class BlockFilter {
		#dialogId;
		#chat;
		#blocks;
		constructor(dialogId, blocks) {
			this.#dialogId = dialogId;
			this.#chat = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			this.#blocks = blocks;
		}
		run() {
			const blocksSet = new Set(this.#blocks);
			if (this.#isFileMigrationFinished()) {
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.fileUnsortedList);
			} else {
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.fileList);
			}
			if (!this.#hasMarketApps()) {
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.marketAppList);
			}
			if (!this.#hasHistoryLimit()) {
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.tariffLimit);
			}
			if (this.#isGuest()) {
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.taskList);
				blocksSet.delete(im_v2_const.SidebarMainPanelBlock.meetingList);
			}
			return [...blocksSet];
		}
		#isFileMigrationFinished() {
			return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.sidebarFiles);
		}
		#hasMarketApps() {
			return im_v2_lib_market.MarketManager.getInstance().getAvailablePlacementsByType(im_v2_const.PlacementType.sidebar, this.#dialogId).length > 0;
		}
		#hasHistoryLimit() {
			if (im_v2_lib_feature.TariffManager.chatHistory.isAvailable()) {
				return false;
			}
			const ruleOwner = this.#getChatOwningHistoryRule();
			if (!ruleOwner || im_v2_lib_channel.ChannelManager.isChannel(ruleOwner.dialogId)) {
				return false;
			}

			// the flags belong to the panels of this very chat: the rule of the owner decides whether the
			// server fills them, the rows they hide are the rows of the discussion itself
			return im_v2_application_core.Core.getStore().getters['sidebar/hasHistoryLimit'](this.#chat.chatId);
		}

		// Server rule (Limit::isChatTypeAllowed()): a discussion keeps no history rule of its own and is
		// weighed by the rule of the chat it belongs to - one step up and no further. The comments of a
		// channel reach the channel this way and keep the exception it has.
		// A parent the store does not hold answers nothing, and the block stays away: a discussion is only
		// ever opened from its parent, so this is the state before the tree is loaded, not a chat without one.
		#getChatOwningHistoryRule() {
			if (this.#chat.type !== im_v2_const.ChatType.comment) {
				return this.#chat;
			}
			return im_v2_application_core.Core.getStore().getters['chats/getParent'](this.#dialogId);
		}
		#isGuest() {
			return im_v2_application_core.Core.getStore().getters['users/isGuest'](im_v2_application_core.Core.getUserId());
		}
	}

	const baseBlocks = [im_v2_const.SidebarMainPanelBlock.chat, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList, im_v2_const.SidebarMainPanelBlock.marketAppList];

	class SidebarPreset {
		#configTemplate;
		constructor(rawConfig = {}) {
			this.#configTemplate = {
				...this.#getDefaultConfig(),
				...rawConfig
			};
		}
		get() {
			return this.#configTemplate;
		}
		#getDefaultConfig() {
			return {
				blocks: baseBlocks,
				getHeaderTitle: () => main_core.Loc.getMessage('IM_SIDEBAR_HEADER_TITLE'),
				isHeaderMenuEnabled: () => true,
				areSharedChatsEnabled: () => true,
				areCallsEnabled: () => true,
				areChatMembersEnabled: () => true,
				isAutoDeleteEnabled: () => true,
				getCustomDescription: () => '',
				getHeaderMenu: () => null,
				getMembersMenu: () => null,
				getCustomBlocks: () => []
			};
		}
	}

	class SidebarConfig {
		#dialogId;
		#blocks;
		#getHeaderTitle;
		#getCustomDescription;
		#areChatMembersEnabled;
		#isHeaderMenuEnabled;
		#areSharedChatsEnabled;
		#areCallsEnabled;
		#isAutoDeleteEnabled;
		#getHeaderMenu;
		#getMembersMenu;
		#getCustomBlocks;
		constructor(dialogId, preset) {
			const presetInstance = preset ?? new SidebarPreset();
			const {
				blocks,
				getHeaderTitle,
				isHeaderMenuEnabled,
				getCustomDescription,
				areSharedChatsEnabled,
				areCallsEnabled,
				areChatMembersEnabled,
				isAutoDeleteEnabled,
				getHeaderMenu,
				getMembersMenu,
				getCustomBlocks
			} = presetInstance.get();
			this.#dialogId = dialogId;
			this.#blocks = blocks;
			this.#getHeaderTitle = getHeaderTitle;
			this.#areSharedChatsEnabled = areSharedChatsEnabled;
			this.#areCallsEnabled = areCallsEnabled;
			this.#areChatMembersEnabled = areChatMembersEnabled;
			this.#getCustomDescription = getCustomDescription;
			this.#isHeaderMenuEnabled = isHeaderMenuEnabled;
			this.#isAutoDeleteEnabled = isAutoDeleteEnabled;
			this.#getHeaderMenu = getHeaderMenu;
			this.#getMembersMenu = getMembersMenu;
			this.#getCustomBlocks = getCustomBlocks;
		}
		getBlocks() {
			return new BlockFilter(this.#dialogId, this.#blocks).run();
		}
		getHeaderTitle() {
			return this.#getHeaderTitle();
		}
		getCustomDescription() {
			return this.#getCustomDescription(this.#dialogId);
		}
		isHeaderMenuEnabled() {
			return this.#isHeaderMenuEnabled(this.#dialogId);
		}
		isAutoDeleteEnabled() {
			return this.#isAutoDeleteEnabled();
		}
		areSharedChatsEnabled() {
			return this.#areSharedChatsEnabled();
		}
		areCallsEnabled() {
			return this.#areCallsEnabled();
		}
		areChatMembersEnabled() {
			return this.#areChatMembersEnabled(this.#dialogId);
		}
		getHeaderMenuClass() {
			return this.#getHeaderMenu();
		}
		getMembersMenuClass() {
			return this.#getMembersMenu();
		}
		getCustomBlocks() {
			return this.#getCustomBlocks();
		}
	}

	const isAiAssistantBot = chatContext => im_v2_application_core.Core.getStore().getters['users/bots/isAiAssistant'](chatContext.dialogId);
	const aiAssistantBotPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.user, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList],
		areSharedChatsEnabled: () => false,
		getCustomDescription: () => {
			return main_core.Loc.getMessage('IM_SIDEBAR_AI_ASSISTANT_DESCRIPTION');
		}
	});

	const isBot = chatContext => {
		const user = im_v2_application_core.Core.getStore().getters['users/get'](chatContext.dialogId);
		return user?.type === im_v2_const.UserType.bot;
	};
	const botPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.user, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.marketAppList]
	});

	const isChannel = chatContext => im_v2_lib_channel.ChannelManager.isChannel(chatContext.dialogId);
	const channelPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.chat, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList],
		getHeaderTitle: () => main_core.Loc.getMessage('IM_SIDEBAR_CHANNEL_HEADER_TITLE')
	});

	const isChat = chatContext => chatContext.type === im_v2_const.ChatType.chat;
	const chatPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.chat, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList, im_v2_const.SidebarMainPanelBlock.marketAppList]
	});

	const isCollab = chatContext => chatContext.type === im_v2_const.ChatType.collab;
	const collabPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.chat, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.collabHelpdesk],
		getHeaderTitle: () => im_v2_lib_collab.CollabManager.getSidebarHeaderText()
	});

	const isComment = chatContext => chatContext.type === im_v2_const.ChatType.comment;

	// Q-2: the sidebar of a thread keeps the header menu for the sake of one action - the identifier of
	// its chat (AC-031). Comments of a channel keep the menu off, as they are today (LBS 86).
	const isHeaderMenuEnabled = dialogId => {
		if (!im_v2_lib_channel.ThreadManager.isThread(dialogId)) {
			return false;
		}

		// The only item of the menu is hidden from a guest, and an empty menu would leave a dangling icon
		return !im_v2_application_core.Core.getStore().getters['users/isGuest'](im_v2_application_core.Core.getUserId());
	};
	const commentPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.post,
		// A thread outside a channel is weighed by the history rule of its parent, so the row has to be
		// reachable here; BlockFilter takes it away where the rule of the owner does not apply, and the
		// comments of a channel keep the exception of the channel.
		im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList],
		getHeaderTitle: () => main_core.Loc.getMessage('IM_SIDEBAR_COMMENTS_HEADER_TITLE'),
		isHeaderMenuEnabled
	});

	const isCopilot = chatContext => chatContext.type === im_v2_const.ChatType.copilot;
	const copilotPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.copilot, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList],
		areCallsEnabled: () => false
	});

	const isSelfChat = chatContext => {
		return im_v2_application_core.Core.getStore().getters['chats/isSelfChat'](chatContext.dialogId);
	};
	const selfChatPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.selfChat, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList]
	});

	const isSupport = chatContext => im_v2_application_core.Core.getStore().getters['sidebar/multidialog/isSupport'](chatContext.dialogId);
	const supportPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.support, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.multidialog, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList]
	});

	const isTaskComments = chatContext => chatContext.type === im_v2_const.ChatType.taskComments;
	const taskCommentsPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.task, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.meetingList, im_v2_const.SidebarMainPanelBlock.taskCommentsHistory],
		isHeaderMenuEnabled: () => false,
		getHeaderTitle: () => main_core.Loc.getMessage('IM_SIDEBAR_TASK_COMMENTS_HEADER_TITLE')
	});

	const isUser = chatContext => chatContext.type === im_v2_const.ChatType.user;
	const userPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.user, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList, im_v2_const.SidebarMainPanelBlock.marketAppList]
	});

	const isGuest = chatContext => {
		return im_v2_application_core.Core.getStore().getters['users/isGuest'](chatContext.dialogId);
	};
	const guestPreset = new SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.user, im_v2_const.SidebarMainPanelBlock.tariffLimit, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.fileUnsortedList]
	});

	const isVibecodeApp = chatContext => chatContext.type === im_v2_const.ChatType.vibecodeApp;
	const vibecodeAppPreset = new SidebarPreset({
		...chatPreset.get(),
		blocks: [...chatPreset.get().blocks, im_v2_const.SidebarMainPanelBlock.vibecodeAppBanner]
	});

	class SidebarManager {
		static #instance = null;
		#defaultConfigMap = new Map();
		#customConfigMap = new Map();
		static getInstance() {
			if (!this.#instance) {
				this.#instance = new SidebarManager();
			}
			return this.#instance;
		}
		constructor() {
			this.#checkMigrationStatus();
			this.#registerDefaultConfigs();
		}
		registerConfig(callback, sidebarPreset) {
			if (this.#customConfigMap.has(callback)) {
				return;
			}
			this.#customConfigMap.set(callback, sidebarPreset);
		}
		getConfig(dialogId) {
			const chat = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			const allConfigEntries = [...this.#customConfigMap.entries(), ...this.#defaultConfigMap.entries()];
			for (const [callback, preset] of allConfigEntries) {
				if (callback(chat)) {
					return new SidebarConfig(dialogId, preset);
				}
			}
			return new SidebarConfig(dialogId);
		}
		#checkMigrationStatus() {
			const filesMigrated = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.sidebarFiles);
			const linksMigrated = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.sidebarLinks);
			void im_v2_application_core.Core.getStore().dispatch('sidebar/setFilesMigrated', filesMigrated);
			void im_v2_application_core.Core.getStore().dispatch('sidebar/setLinksMigrated', linksMigrated);
		}
		#registerDefaultConfigs() {
			// most specific configs first
			this.#defaultConfigMap.set(isTaskComments, taskCommentsPreset);
			this.#defaultConfigMap.set(isCopilot, copilotPreset);
			this.#defaultConfigMap.set(isChannel, channelPreset);
			this.#defaultConfigMap.set(isComment, commentPreset);
			this.#defaultConfigMap.set(isSupport, supportPreset);
			this.#defaultConfigMap.set(isAiAssistantBot, aiAssistantBotPreset);
			this.#defaultConfigMap.set(isBot, botPreset);
			this.#defaultConfigMap.set(isSelfChat, selfChatPreset);
			this.#defaultConfigMap.set(isCollab, collabPreset);
			this.#defaultConfigMap.set(isGuest, guestPreset);
			this.#defaultConfigMap.set(isUser, userPreset);
			this.#defaultConfigMap.set(isVibecodeApp, vibecodeAppPreset);
			this.#defaultConfigMap.set(isChat, chatPreset);
		}
	}

	exports.SidebarConfig = SidebarConfig;
	exports.SidebarManager = SidebarManager;
	exports.SidebarPreset = SidebarPreset;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX, BX.Messenger.v2.Lib);
//# sourceMappingURL=sidebar.bundle.js.map
