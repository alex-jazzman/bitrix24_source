/* eslint-disable es/no-nullish-coalescing-operators */
/* eslint-disable es/no-optional-chaining */

/**
 * @module im/messenger/controller/dialog/chat/dialog
 */
jn.define('im/messenger/controller/dialog/chat/dialog', (require, exports, module) => {
	/* global include */
	/* region external import */

	/* region native import */
	include('InAppNotifier');

	/* endregion native import */

	/* region mobile import */
	const AppTheme = require('apptheme');
	const { Type } = require('type');
	const { Loc } = require('im/messenger/controller/dialog/lib/loc');
	const { Haptics } = require('haptics');
	const { inAppUrl } = require('in-app-url');
	const { clone, isEmpty, mergeImmutable } = require('utils/object');
	const { Uuid } = require('utils/uuid');
	const { throttle, mapPromise } = require('utils/function');
	const { openPhoneMenu } = require('communication/phone-menu');
	const { isOnline } = require('device/connection');
	const { CollabAccessService } = require('collab/service/access');
	const { BottomSheet } = require('bottom-sheet');
	const { requireLazy } = require('require-lazy');
	const { Color } = require('tokens');
	const { Icon } = require('assets/icons');
	const { PerfPoint } = require('debug/prism');
	const { syncEntryLoader, SYNC_AVAILABILITY_CHANGED_EVENT } = require('syncconnector-loader');
	/* endregion mobile import */

	/* region immobile import */
	const { serviceLocator, ServiceLocator } = require('im/messenger/lib/di/service-locator');

	const {
		Analytics,
		EventType,
		FileType,
		ErrorType,
		DialogType,
		DialogWidgetType,
		UserRole,
		ComponentCode,
		Setting,
		OpenDialogContextType,
		MessageIdType,
		AttachPickerId,
		DialogActionType,
		BBCode,
		BBCodeEntity,
		NavigationTabId,
		CopilotButtonType,
		AiTasksStatusType,
		DialogViewUpdatingBlocksType,
		UserType,
		ScheduledMessageChatTypes,
		ScheduledMessageEntryPointId,
		Promo,
	} = require('im/messenger/const');

	const { Promotion } = require('im/messenger/lib/promotion');
	const { MARKDOWN_TABLE_URL_PREFIX } = require('im/messenger/lib/parser');
	const { MessageUiConverter } = require('im/messenger/lib/converter/ui/message');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const {
		DialogHelper,
		MessageHelper,
		UserHelper,
		Url,
		getAudioRecordFormat,
		isCopilotMentionByGestureAvailable,
		isGuestOpeningByLink,
		OpenlineHelper,
	} = require('im/messenger/lib/helper');
	const { MessengerParams } = require('im/messenger/lib/params');
	const {
		ObjectUtils,
		createPromiseWithResolvers,
	} = require('im/messenger/lib/utils');
	const { Feature } = require('im/messenger/lib/feature');
	const { CallManager } = require('im/messenger/lib/integration/callmobile/call-manager');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { OpenlineHeaderMenuController } = require('im/messenger/controller/dialog/lib/openline-menu');
	const {
		StatusField,
		CheckInMessageHandler,
		BannerMessageHandler,
		CallMessageHandler,
		VoteMessageHandler,
		AiBizprocMessageHandler,
		BlockMessageHandler,
	} = require('im/messenger/lib/element/dialog');

	const { getLogger } = require('im/messenger/lib/logger');

	const { MessageService } = require('im/messenger/provider/services/message');
	const { MarkService } = require('im/messenger/provider/services/message/mark');
	const { ChatService } = require('im/messenger/provider/services/chat');
	const { DiskService } = require('im/messenger/provider/services/disk');
	const { SendingService } = require('im/messenger/provider/services/sending');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { AnchorService } = require('im/messenger/provider/services/anchor');
	require('im/messenger/provider/services/openline');

	const { FileDownloadMenu } = require('im/messenger/controller/file-download-menu');
	const { UsersReadMessageList } = require('im/messenger/controller/users-read-message-list');
	const { ScheduledMessageSheet } = require('im/messenger/controller/scheduled-message/sheet');

	const {
		DialogView,
		AfterScrollMessagePosition,
	} = require('im/messenger/view/dialog');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const { ChatDataProvider, RecentDataProvider } = require('im/messenger/provider/data');
	const { openPlanLimitsWidgetByError } = require('im/messenger/lib/plan-limit');
	const { ThreadLocalMarkStore } = require('im/messenger/lib/thread-local-mark');
	const { whenOnline } = require('im/messenger/lib/when-online');

	/* endregion immobile import */
	/* endregion external import */

	/* region lib import */
	const { AttachManager } = require('im/messenger/controller/dialog/lib/attach-manager');
	const { KeyboardManager } = require('im/messenger/controller/dialog/lib/keyboard-manager');
	const { MentionManager } = require('im/messenger/controller/dialog/lib/mention');
	const { AddToChatPopupManager } = require('im/messenger/controller/dialog/lib/add-to-chat-popup');
	const { SlashCommandManager } = require('im/messenger/controller/dialog/lib/slash-command');
	const { DraftManager } = require('im/messenger/controller/dialog/lib/draft-manager');
	const { DialogTextFieldManager } = require('im/messenger/controller/dialog/lib/text-field');
	const { getSendButtonConfig, getDefaultSendButtonConfig } = require('im/messenger/controller/dialog/lib/text-field/src/const/send-button');
	const { TextFormatManager } = require('im/messenger/controller/dialog/lib/text-format');
	const { ReplyManager } = require('im/messenger/controller/dialog/lib/reply-manager');
	const { ScrollManager } = require('im/messenger/controller/dialog/lib/scroll-manager');
	const { ContextManager } = require('im/messenger/controller/dialog/lib/context-manager');
	const { MessageRenderer } = require('im/messenger/controller/dialog/lib/message-renderer');
	const { AudioMessagePlayer } = require('im/messenger/controller/dialog/lib/audio-player');
	const { AudioPanel } = require('im/messenger/controller/dialog/lib/audio-panel');
	const { MessageAvatarMenu } = require('im/messenger/controller/dialog/lib/message-avatar-menu');
	const { WebDialog } = require('im/messenger/controller/dialog/lib/web');
	const { MessageMenuController, fileSaver } = require('im/messenger/controller/dialog/lib/message-menu');
	const { PinManager } = require('im/messenger/controller/dialog/lib/pin');
	const { BackgroundManager } = require('im/messenger/controller/dialog/lib/background');
	const { PullWatchManager } = require('im/messenger/controller/dialog/lib/pull-watch-manager');
	const { CommentButton } = require('im/messenger/controller/dialog/lib/comment-button');
	const { DialogEmitter } = require('im/messenger/controller/dialog/lib/emitter');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	const { EntityManager } = require('im/messenger/controller/dialog/lib/entity-manager');
	const { SelectManager } = require('im/messenger/controller/dialog/lib/select-manager');
	const { VisibilityManager } = require('im/messenger/lib/visibility-manager');
	const { MarkdownTableView } = require('im/messenger/controller/dialog/lib/markdown-table');
	const {
		SidebarSearchAnalytics,
		SidebarSearchMemoryStorage,
	} = require('im/messenger/controller/sidebar-v2/search');
	const {
		DateCalendarJump,
		DateCalendarJumpLocatorKey,
		DateCalendarSeparatorEntry,
		DateCalendarWidget,
	} = require('im/messenger/controller/dialog/lib/date-calendar');
	const { VideoNoteMessageManager } = require('im/messenger/controller/dialog/lib/video-note-message-manager');
	const { MessagePlaybackManager } = require('im/messenger/controller/dialog/lib/message-playback-manager');
	const { DialogConfigurator, configs } = require('im/messenger/controller/dialog/lib/configurator');
	const { HeaderButtonsController } = require('im/messenger/controller/dialog/lib/header/buttons/controller');
	const { HeaderTitleController } = require('im/messenger/controller/dialog/lib/header/title/controller');
	const { SidebarManager } = require('im/messenger/controller/dialog/lib/sidebar');
	const { VoteManager } = require('im/messenger/controller/dialog/lib/vote-manager');
	const { AppRatingClient } = require('im/messenger/controller/dialog/lib/app-rating-client');
	const { FloatingButtonsBarManager } = require('im/messenger/controller/dialog/lib/floating-buttons-bar-manager');
	const { DialogMediaGallery } = require('im/messenger/controller/dialog/lib/media-gallery');
	const { TranscriptManager } = require('im/messenger/controller/dialog/lib/transcript-manager');
	const { ReactionManager } = require('im/messenger/controller/dialog/lib/reaction');
	const { ReactionAssetsManager } = require('im/messenger/lib/reaction-assets-manager');
	const { Onboarding, CaseName } = require('im/messenger/controller/dialog/lib/onboarding');
	const { InputActionManager } = require('im/messenger/controller/dialog/lib/input-action');
	const { MessageSender } = require('im/messenger/controller/dialog/lib/message-sender');
	const { StickerManager } = require('im/messenger/controller/dialog/lib/sticker');
	const {
		AssistantButtonManager,
		DICTATION_INPUT_BUTTON_ID,
	} = require('im/messenger/controller/dialog/lib/assistant-button-manager');
	const { AiTaskIndicationManager } = require('im/messenger/controller/dialog/lib/ai-task-indication-manager');
	const { CopilotReasoningManager } = require('im/messenger/controller/dialog/lib/copilot-reasoning-manager');
	const { InputRecordManager } = require('im/messenger/controller/dialog/lib/input-record');
	const { ClipboardImageManager } = require('im/messenger/controller/dialog/lib/clipboard-image');
	const { TextSelectionManager } = require('im/messenger/controller/dialog/lib/text-selection');
	const { SuggestsManager } = require('im/messenger/controller/dialog/lib/suggests-manager');
	const { MessageFooterActionManager } = require('im/messenger/controller/dialog/lib/message-footer-action');
	const { OptimisticChatManager, TextFieldOptimisticHandler } = require('im/messenger/controller/dialog/lib/optimistic-chat-manager');
	const {
		ScheduledMessagePresenceManager,
	} = require('im/messenger/controller/dialog/lib/scheduled-message-presence');

	/* endregion lib import */

	/* region internal import */
	const {
		isCheckInAttachItemVisible,
		openCheckInDrawer,
	} = require('im/messenger/controller/dialog/chat/check-in-attach');
	/* endregion internal import */

	const logger = getLogger('dialog--dialog');

	const OPENLINE_BLOCK_REBUILD_MARGIN = 500;
	const OPENLINE_BLOCK_TIMER_MAX_DELAY = 60 * 60 * 1000;

	// the native menu groups its items by sections; the feature has one group and no heading
	const SCHEDULED_MESSAGE_MENU_SECTION_CODE = 'scheduledMessage';

	/**
	 * @desc The extensions of the paperclip path: our own sheet, the link to the native attachment preview
	 * and the publication of its result. They are reached only after the tap on the paperclip and the check
	 * of the flag, so they are not loaded before that and do not weigh on the opening of a chat. The three
	 * are requested together, so the first tap waits for one load instead of three in a row. The exports
	 * are kept for the openings that follow; a load that did not happen is not kept, and the next tap
	 * tries it again.
	 */
	const AttachExtensions = {
		names: Object.freeze({
			sheet: 'im:messenger/controller/attach-sheet',
			preview: 'im:messenger/controller/dialog/lib/attach-preview',
			previewSend: 'im:messenger/provider/services/sending/preview-send',
		}),
		/** @type {{ sheet: ?Object, preview: ?Object, previewSend: ?Object }} */
		loaded: { sheet: null, preview: null, previewSend: null },
		requireLazy,

		/**
		 * @return {Promise<{ sheet: ?Object, preview: ?Object, previewSend: ?Object }>}
		 */
		async load()
		{
			const keys = Object.keys(this.names);
			const extensions = await Promise.all(keys.map((key) => this.loadOne(key)));
			// a concurrent tap may have loaded what this one could not: a success is never overwritten
			keys.forEach((key, index) => {
				this.loaded[key] ||= extensions[index];
			});

			return this.loaded;
		},

		/**
		 * @param {string} key
		 * @return {Promise<?Object>}
		 */
		async loadOne(key)
		{
			if (this.loaded[key])
			{
				return this.loaded[key];
			}

			try
			{
				return await this.requireLazy(this.names[key]) ?? null;
			}
			catch (error)
			{
				logger.error('AttachExtensions.loadOne:', this.names[key], error);

				return null;
			}
		},
	};

	/**
	 * @desc Loads the whole path, not only the sheet: the tap on the paperclip makes one load.
	 * @return {Promise<?Function>}
	 */
	const requireAttachSheet = async () => {
		const { sheet } = await AttachExtensions.load();

		return sheet?.AttachSheet ?? null;
	};

	/**
	 * @desc Reads what the tap has already loaded with the sheet and does not load again: an extension
	 * that did not come is tried on the next tap, not twice within one.
	 * @return {Promise<?{ AttachPreviewLink: Function, getNativeApi: Function, PreviewSendService: Function }>}
	 */
	const requireAttachPreview = async () => {
		const { preview, previewSend } = AttachExtensions.loaded;

		const { AttachPreviewLink, getNativeApi } = preview ?? {};
		const { PreviewSendService } = previewSend ?? {};
		if (!AttachPreviewLink || !getNativeApi || !PreviewSendService)
		{
			return null;
		}

		return { AttachPreviewLink, getNativeApi, PreviewSendService };
	};

	/**
	 * DTO-05: the refusals of a discussion are told apart by the code of the server, the only source of
	 * the text the client has (ERR-005, ERR-006). The refusals of the chat itself, no access and not
	 * found, are absent on purpose: the machinery of chat opening answers those with its own texts.
	 */
	const DiscussionErrorPhrase = {
		[ErrorType.message.accessDenied]: 'IMMOBILE_MESSENGER_DIALOG_DISCUSSION_MESSAGE_ACCESS_ERROR',
		[ErrorType.thread.wrongParentChat]: 'IMMOBILE_MESSENGER_DIALOG_DISCUSSION_UNAVAILABLE_ERROR',
		[ErrorType.thread.notAvailable]: 'IMMOBILE_MESSENGER_DIALOG_THREADS_FEATURE_OFF_ERROR',
		[ErrorType.thread.disabled]: 'IMMOBILE_MESSENGER_DIALOG_THREADS_DISABLED_ERROR',
		[ErrorType.thread.createAccessDenied]: 'IMMOBILE_MESSENGER_DIALOG_THREAD_CREATE_ACCESS_ERROR',
	};

	/**
	 * @param {Array<Error>|Error} errors - runAction rejects with the whole list of the server
	 */
	const showDiscussionErrorToast = (errors) => {
		const errorList = Type.isArray(errors) ? errors : [errors];
		const phraseCode = errorList.map((error) => DiscussionErrorPhrase[error?.code]).find(Boolean);

		Notification.showErrorToast(phraseCode ? { message: Loc.getMessage(phraseCode) } : {});
	};

	/**
	 * @class Dialog
	 */
	class Dialog
	{
		/**  @type {SendingService} */
		#sendingService = null;

		constructor()
		{
			/**
			 * @protected
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
			/**
			 * @protected
			 * @type {MessengerCoreStoreManager}
			 */
			this.storeManager = serviceLocator.get('core').getStoreManager();
			/**
			 * @protected
			 * @type {DialogId}
			 */
			this.dialogId = 0;

			/**
			 * @protected
			 * @type {number}
			 */
			this.chatId = 0;

			/**
			 * @desc static data of the object instance in case the data has been erased from storage
			 * @protected
			 * @type {{chatId: number, parentChatId: number, chatType: string}}
			 */
			this.internalState = {
				chatId: 0,
				parentChatId: 0,
				chatType: DialogType.chat,
			};

			/**
			 *
			 * @type {DialogLocator}
			 */
			this.locator = new ServiceLocator();

			/**
			 * @private
			 * @type {DialogRepository}
			 */
			this.dialogRepository = serviceLocator.get('core').getRepository().dialog;

			/**
			 * @private
			 * @type {MessageRepository}
			 */
			this.messageRepository = serviceLocator.get('core').getRepository().message;

			/**
			 * @private
			 * @type {CommentRepository}
			 */
			this.commentRepository = serviceLocator.get('core').getRepository().comment;

			/**
			 * @private
			 * @type {DialogHeaderTitleParams}
			 */
			this.titleParams = null;

			/**
			 * @protected
			 * @type {ChatService}
			 */
			this.chatService = new ChatService();
			/**
			 * @private
			 * @type {DiskService}
			 */
			this.diskService = new DiskService();
			/**
			 * @protected
			 * @type {MessageService}
			 */
			this.messageService = null;
			/**
			 * @protected
			 * @type {AnchorService}
			 */
			this.anchorService = null;
			/**
			 * @private
			 * @type {MessageRenderer}
			 */
			this.messageRenderer = null;
			/**
			 * @private
			 * @type {HeaderTitleController}
			 */
			this.headerTitle = null;
			/**
			 * @private
			 * @type {HeaderButtonsController}
			 */
			this.headerButtons = null;
			/**
			 * @private
			 * @type {DialogTextFieldManager}
			 */
			this.textField = null;
			this.hadDictationInputButton = false;
			/**
			 * @private
			 * @type {number|null}
			 */
			this.openlineBlockRebuildTimerId = null;
			/**
			 * @private
			 * @type {number|null}
			 */
			this.openlineBlockRebuildDate = null;
			/**
			 * @private
			 * @type {ScrollManager}
			 */
			this.scrollManager = null;
			/**
			 * @private
			 * @type {DraftManager}
			 */
			this.draftManager = null;
			/**
			 * @desc Grows with every edit the user makes in the input row. The native side raises no
			 * text-change event for a text set or cleared by the client, so only the user moves it.
			 * @private
			 * @type {number}
			 */
			this.inputTextVersion = 0;
			/**
			 * @protected
			 * @type {AttachManager}
			 */
			this.attachManager = null;
			/**
			 * @protected
			 * @type {KeyboardManager}
			 */
			this.keyboardManager = null;
			/**
			 * @protected
			 * @type {MentionManager}
			 */
			this.mentionManager = null;
			/**
			 * @protected
			 * @type {SlashCommandManager}
			 */
			this.slashCommandManager = null;
			/**
			 * @desc Whether the slash-command panel is open; drives the "/" input button tint.
			 * @protected
			 * @type {boolean}
			 */
			this.isSlashCommandPanelOpen = false;
			/**
			 * @desc Drives the tint of the scheduling button of the input row.
			 * @private
			 * @type {ScheduledMessagePresenceManager|null}
			 */
			this.scheduledMessagePresenceManager = null;

			/**
			 * @protected
			 * @type {TextFormatManager}
			 */
			this.textFormatManager = null;

			/**
			 * @protected
			 * @type {PinManager}
			 */
			this.pinManager = null;

			/**
			 * @protected
			 * @type {VideoNoteMessageManager}
			 */
			this.videoNoteMessageManager = null;

			/**
			 * @protected
			 * @type {MessagePlaybackManager}
			 */
			this.messagePlaybackManager = null;

			/**
			 * @protected
			 * @type {SelectManager}
			 */
			this.selectManager = null;

			/**
			 * @protected
			 * @type {BackgroundManager}
			 */
			this.backgroundManager = null;

			/**
			 * @protected
			 * @type {?AttachPreviewLink}
			 */
			this.attachPreviewLink = null;

			/**
			 * @protected
			 * @type {?PreviewSendService}
			 */
			this.previewSendService = null;

			/**
			 * @protected
			 * @type {CheckInMessageHandler}
			 */
			this.checkInMessageHandler = null;

			/** @type {ContactMessageHandler} */
			this.contactMessageHandler = null;

			/**
			 * @protected
			 * @type {BannerMessageHandler}
			 */
			this.bannerMessageHandler = null;

			/**
			 * @protected
			 * @type {BlockMessageHandler}
			 */
			this.blockMessageHandler = null;

			/**
			 * @protected
			 * @type {CallMessageHandler}
			 */
			this.callMessageHandler = null;

			/**
			 * @protected
			 * @type {DialogConfigurator}
			 */
			this.configurator = null;

			/**
			 * @protected
			 * @type {VoteMessageHandler}
			 */
			this.voteMessageHandler = null;

			// eslint-disable-next-line no-undef
			this.emitter = new DialogEmitter();
			/**
			 * @private
			 * @type {AudioPanel}
			 */
			this.audioPlayer = null;

			this.pullWatchManager = null;

			/**
			 * @protected
			 * @type {number|string|null}
			 */
			this.contextMessageId = null;
			/**
			 * @protected
			 * @type {boolean}
			 */
			this.withMessageHighlight = false;
			/**
			 * @private
			 * @type {boolean}
			 */
			this.isMarkedContext = false;

			/**
			 * @private
			 * @type {boolean}
			 */
			this.needScrollToBottom = false;

			this.firstDbPagePromise = null;

			this.chatType = null;

			/**
			 * @desc it's need for show notification and close chat if deleting chat on the stack
			 * @private
			 * @type {boolean}
			 */
			this.isChatDeleted = false;
			/**
			 * @desc it's need for skip notifications about chat deleting
			 * @private
			 * @type {boolean}
			 */
			this.isChatDeletedByCurrentUserFromMobile = false;
			/**
			 * @desc A deleted chat goes back once: a repeated deletion signal must not leave the next screen.
			 * @private
			 * @type {boolean}
			 */
			this.isDeletionBackRequested = false;
			/**
			 * @desc Set by the close of the screen: a lazy load awaited before it must not open anything after it.
			 * @private
			 * @type {boolean}
			 */
			this.isClosed = false;

			this.isShown = true;
			this.voiceButtonSuppressed = false;
			this.voiceBrokerReadyHandler = () => {
				if (this.voiceButtonSuppressed)
				{
					this.syncVoiceButtonSuppression(this.getDialog()?.type, true);
				}
			};

			this.openingContext = OpenDialogContextType.default;
			/** @type {?DialogOpenAnalytics} labels of the screen that opened the dialog, e.g. the voice widget */
			this.openingAnalytics = null;

			/**
			 * @protected
			 * @type {VoteManager}
			 */
			this.voteManager = null;

			/**
			 * @protected
			 * @type {ReactionManager}
			 */
			this.reactionManager = null;

			/**
			 * @type {FloatingButtonsBarManager|null}
			 */
			this.floatingButtonsBarManager = null;

			/**
			 * @private
			 * @type {TranscriptManager}
			 */
			this.transcriptManager = null;

			/**
			 * @private
			 * @type {AssistantButtonManager}
			 */
			this.assistantButtonManager = null;

			/**
			 * @type {InputRecordManager}
			 */
			this.inputRecordManager = null;

			/**
			 * @protected
			 * @type {OptimisticChatManager}
			 */
			this.optimisticChatManager = null;

			/**
			 * @protected
			 * @type {AiBizprocMessageHandler}
			 */
			this.aiBizprocMessageHandler = null;

			/**
			 * @private
			 * @type {boolean}
			 */
			this.isSyncAvailabilitySubscribed = false;

			this.bindMethods();

			this.startWriting = throttle(this.startWriting, 5000, this);
			this.startRecordVoiceMessage = throttle(this.startRecordVoiceMessage, 3000, this);
			this.joinUserChat = throttle(this.joinUserChat, 5000, this);

			const { promise, resolve } = createPromiseWithResolvers();
			this.headerButtonsControllerInitedPromise = promise;
			this.resolveHeaderButtonsControllerInit = resolve;

			this.locator
				.add('chat-service', this.chatService)
				.add('disk-service', this.diskService)
				.add('store', this.store)
			;
		}

		get isOpenInContext()
		{
			return !Type.isNull(this.contextMessageId);
		}

		/**
		 * @return {SendingService}
		 */
		get sendingService()
		{
			this.#sendingService = this.#sendingService ?? serviceLocator.get('sending-service');

			return this.#sendingService;
		}

		bindMethods()
		{
			/** @private */
			this.deleteDialogHandler = this.deleteDialogHandler.bind(this);
			/** @private */
			this.changeTextHandler = this.changeTextHandler.bind(this);
			/** @private */
			this.textSetHandler = this.textSetHandler.bind(this);
			/** @private */
			this.attachTapHandler = this.attachTapHandler.bind(this);
			/** @private */
			this.loadTopPageHandler = this.loadTopPage.bind(this);
			/** @private */
			this.loadBottomPageHandler = this.loadBottomPage.bind(this);
			/** @private */
			this.scrollBeginHandler = this.scrollBeginHandler.bind(this);
			/** @private */
			this.scrollEndHandler = this.scrollEndHandler.bind(this);
			this.replyHandler = this.replyHandler.bind(this);
			/** @private */
			this.readyToReplyHandler = this.readyToReplyHandler.bind(this);
			/** @private */
			this.quoteTapHandler = this.quoteTapHandler.bind(this);
			/** @private */
			this.cancelReplyHandler = this.cancelReplyHandler.bind(this);
			/** @private */
			this.visibleMessagesChangedHandler = this.visibleMessagesChangedHandler.bind(this);
			/** @private */
			this.messageReadHandler = this.messageReadHandler.bind(this);
			/** @private */
			this.scrollToNewMessagesHandler = this.scrollToNewMessagesHandler.bind(this);
			/** @private */
			this.playbackCompletedHandler = this.playbackCompletedHandler.bind(this);
			/** @private */
			this.urlTapHandler = this.urlTapHandler.bind(this);
			/** @private */
			this.audioRecordingStartHandler = this.audioRecordingStartHandler.bind(this);
			/** @private */
			this.submitAudioHandler = this.sendAudio.bind(this);
			/** @private */
			this.mentionTapHandler = this.mentionTapHandler.bind(this);
			/** @protected */
			this.statusFieldTapHandler = this.statusFieldTapHandler.bind(this);
			/** @private */
			this.chatJoinButtonTapHandler = this.chatJoinButtonTapHandler.bind(this);
			/** @private */
			this.bottomButtonsPanelTapHandler = this.bottomButtonsPanelTapHandler.bind(this);
			/** @private */
			this.bottomButtonsPanelDisabledTapHandler = this.bottomButtonsPanelDisabledTapHandler.bind(this);
			/**
			 * @private
			 * @type {string|null}
			 */
			this.openlineBottomPanelPendingAction = null;
			/** @private */
			this.messageAvatarTapHandler = this.messageAvatarTapHandler.bind(this);
			/** @private */
			this.messageUserNameTapHandler = this.messageUserNameTapHandler.bind(this);
			/** @private */
			this.messageQuoteTapHandler = this.messageQuoteTapHandler.bind(this);
			/** @private */
			this.fileDownloadTapHandler = this.fileDownloadTapHandler.bind(this);
			/** @private */
			this.builderFileBlockDownloadTapHandler = this.builderFileBlockDownloadTapHandler.bind(this);
			/** @private */
			this.messageFileUploadCancelTapHandler = this.messageFileUploadCancelTapHandler.bind(this);
			/** @private */
			this.imageTapHandler = this.imageTapHandler.bind(this);
			/** @private */
			this.audioTapHandler = this.audioTapHandler.bind(this);
			/** @private */
			this.audioRateTapHandler = this.audioRateTapHandler.bind(this);
			/** @private */
			this.videoTapHandler = this.videoTapHandler.bind(this);
			/** @private */
			this.fileTapHandler = this.fileTapHandler.bind(this);
			/** @private */
			this.forwardTapHandler = this.forwardTapHandler.bind(this);
			/** @private */
			this.sendTapHandler = this.sendTapHandler.bind(this);
			/** @private */
			this.putTapHandler = this.putTapHandler.bind(this);
			/** @private */
			this.phoneTapHandler = this.phoneTapHandler.bind(this);
			/** @private */
			this.bbcodeImgTapHandler = this.bbcodeImgTapHandler.bind(this);
			/** @private */
			this.channelCommentTapHandler = this.channelCommentTapHandler.bind(this);
			/** @private */
			this.closeHandler = this.closeHandler.bind(this);
			/** @private */
			this.hiddenHandler = this.hiddenHandler.bind(this);
			/** @private */
			this.showHandler = this.showHandler.bind(this);
			/** @private */
			this.setChatCollectionHandler = this.drawMessageList.bind(this);
			/** @private */
			this.messageUpdateHandler = this.messageUpdateHandlerRouter.bind(this);
			/** @private */
			this.blockUpdateHandler = this.blockUpdateHandler.bind(this);
			this.deleteHandler = this.deleteMessage.bind(this);
			this.deleteMessagesByChatIdHandler = this.deleteMessagesByChatId.bind(this);
			/** @private */
			this.dialogUpdateHandlerRouter = this.dialogUpdateHandlerRouter.bind(this);
			/** @private */
			this.openlineStateUpdateHandler = this.openlineStateUpdateHandler.bind(this);
			/** @private */
			this.applicationStatusHandler = this.applicationStatusHandler.bind(this);
			/** @private */
			this.applicationOpenDialogIdHandler = this.applicationOpenDialogIdHandler.bind(this);
			/** @private */
			this.updateCommentRouter = this.updateCommentRouter.bind(this);
			/** @private */
			this.deleteChannelCountersHandler = this.deleteChannelCountersHandler.bind(this);
			/** @private */
			this.openSidebar = this.openSidebar.bind(this);
			/** @private */
			this.insertTextHandler = this.insertTextHandler.bind(this);
			/** @private */
			this.sendMessageExternalHandler = this.sendMessageExternalHandler.bind(this);
			/** @private */
			this.collabInfoUpdateHandler = this.collabInfoUpdateHandler.bind(this);
			/** @private */
			this.voteMessageUpdateHandler = this.voteMessageUpdateHandler.bind(this);
			/** @private */
			this.dialogClearAllCountersHandler = this.dialogClearAllCountersHandler.bind(this);
			/** @private */
			this.closeDialogHandler = this.closeDialogHandler.bind(this);
			/** @private */
			this.callViewOpenedHandler = this.callViewOpenedHandler.bind(this);
			/** @private */
			this.callViewClosedHandler = this.callViewClosedHandler.bind(this);
			/** @private */
			this.appActiveHandler = this.appActiveHandler.bind(this);
			/** @private */
			this.syncAvailabilityChangedHandler = this.syncAvailabilityChangedHandler.bind(this);
			/** @protected */
			this.messageButtonTapHandler = this.messageButtonTapHandler.bind(this);
			/** @protected */
			this.copilotFootnoteTapHandler = this.copilotFootnoteTapHandler.bind(this);
			/** @protected */
			this.stickerPackDeleteHandler = this.stickerPackDeleteHandler.bind(this);
			/** @protected */
			this.stickerPackDeleteStickersHandler = this.stickerPackDeleteStickersHandler.bind(this);
			/** @protected */
			this.stickerPackUpdateHandler = this.stickerPackUpdateHandler.bind(this);
			/** @private */
			this.scheduledMessageButtonTapHandler = this.scheduledMessageButtonTapHandler.bind(this);
			/** @private */
			this.scheduledMessageMenuItemTapHandler = this.scheduledMessageMenuItemTapHandler.bind(this);
			/** @private */
			this.sendButtonLongTapHandler = this.sendButtonLongTapHandler.bind(this);
		}

		/**
		 * @param {LayoutWidget} widget
		 */
		subscribeWidgetEvents(widget)
		{
			widget.setBackButtonHandler(() => {
				if (this.selectManager?.isSelectMessagesModeEnabled())
				{
					this.selectManager.disableSelectMessagesMode()
						.catch((error) => logger.error(
							`${this.constructor.name}.setBackButtonHandler.disableSelectMessagesMode`,
							error,
						));

					return true;
				}

				widget.back();

				return true;
			});
		}

		/** @protected */
		subscribeLifecycleEvents()
		{
			this.view
				.on(EventType.view.close, this.closeHandler)
				.on(EventType.view.hidden, this.hiddenHandler)
				.on(EventType.view.show, this.showHandler);
		}

		unsubscribeLifecycleEvents()
		{
			this.view
				.off(EventType.view.close, this.closeHandler)
				.off(EventType.view.hidden, this.hiddenHandler)
				.off(EventType.view.show, this.showHandler);
		}

		subscribeViewEvents()
		{
			this.view
				.on(EventType.dialog.attachTap, this.attachTapHandler)
				.on(EventType.dialog.loadTopPage, this.loadTopPageHandler)
				.on(EventType.dialog.loadBottomPage, this.loadBottomPageHandler)
				.on(EventType.dialog.scrollBegin, this.scrollBeginHandler)
				.on(EventType.dialog.scrollEnd, this.scrollEndHandler)
				.on(EventType.dialog.reply, this.replyHandler)
				.on(EventType.dialog.readyToReply, this.readyToReplyHandler)
				.on(EventType.dialog.visibleMessagesChanged, this.visibleMessagesChangedHandler)
				.on(EventType.dialog.messageRead, this.messageReadHandler)
				.on(EventType.dialog.scrollToNewMessages, this.scrollToNewMessagesHandler)
				.on(EventType.dialog.playbackCompleted, this.playbackCompletedHandler)
				.on(EventType.dialog.urlTap, this.urlTapHandler)
				.on(EventType.dialog.audioRecordingStart, this.audioRecordingStartHandler)
				.on(EventType.dialog.submitAudio, this.submitAudioHandler)
				.on(EventType.dialog.mentionTap, this.mentionTapHandler)
				.on(EventType.dialog.messageAvatarTap, this.messageAvatarTapHandler)
				.on(EventType.dialog.messageUserNameTap, this.messageUserNameTapHandler)
				.on(EventType.dialog.messageAvatarLongTap, this.messageAvatarTapHandler)
				.on(EventType.dialog.messageQuoteTap, this.messageQuoteTapHandler)
				.on(EventType.dialog.fileDownloadTap, this.fileDownloadTapHandler)
				.on(EventType.dialog.builderFileBlockDownloadTap, this.builderFileBlockDownloadTapHandler)
				.on(EventType.dialog.messageFileUploadCancelTap, this.messageFileUploadCancelTapHandler)
				.on(EventType.dialog.audioTap, this.audioTapHandler)
				.on(EventType.dialog.audioRateTap, this.audioRateTapHandler)
				.on(EventType.dialog.imageTap, this.mediaTapHandler(FileType.image))
				.on(EventType.dialog.fileTap, this.fileTapHandler)
				.on(EventType.dialog.sendTap, this.sendTapHandler)
				.on(EventType.dialog.putTap, this.putTapHandler)
				.on(EventType.dialog.phoneTap, this.phoneTapHandler)
				.on(EventType.dialog.videoTap, this.mediaTapHandler(FileType.video))
				.on(EventType.dialog.forwardTap, this.forwardTapHandler)
				.on(EventType.dialog.channelCommentTap, this.channelCommentTapHandler)
				.on(EventType.dialog.titleClick, this.openSidebar)
				.on(EventType.dialog.bbcodeImgTap, this.bbcodeImgTapHandler)
				.on(EventType.dialog.messageButtonTap, this.messageButtonTapHandler)
				.on(EventType.dialog.copilotFootnoteTap, this.copilotFootnoteTapHandler)
				.on(EventType.dialog.messageBuilderImageTap, this.mediaTapHandler(FileType.image))
				.on(EventType.dialog.messageBuilderVideoTap, this.mediaTapHandler(FileType.video))
			;

			if (this.dateCalendarSeparatorEntry)
			{
				// rows that are not date separators are sifted out by the handler and reach their own
				// consumers untouched
				this.view.on(EventType.dialog.messageTap, this.dateCalendarSeparatorEntry.onMessageTap);
			}

			this.view.textField.on(EventType.dialog.textField.quoteTap, this.quoteTapHandler);
			this.view.textField.on(EventType.dialog.textField.changeText, this.changeTextHandler);
			this.view.textField.on(EventType.dialog.textField.textSet, this.textSetHandler);
			this.view.textField.on(EventType.dialog.textField.cancelQuote, this.cancelReplyHandler);
			this.view.textField.on(EventType.dialog.textField.buttonTap, this.scheduledMessageButtonTapHandler);
			this.view.textField.on(
				EventType.dialog.textField.actionButtonMenuItemTap,
				this.scheduledMessageMenuItemTapHandler,
			);
			this.view.textField.on(EventType.dialog.textField.submitLongTap, this.sendButtonLongTapHandler);

			this.view.statusField.on(EventType.dialog.statusField.tap, this.statusFieldTapHandler);
			this.view.chatJoinButton.on(EventType.dialog.chatJoinButton.tap, this.chatJoinButtonTapHandler);
			this.subscribeBottomButtonsPanelEvents();

			this.headerButtonsControllerInitedPromise.then(() => {
				this.headerButtons.subscribeViewEvents();
			});

			this.messageMenu.subscribeEvents();
			this.pinManager?.subscribeViewEvents();
			this.checkInMessageHandler?.subscribeEvents();
			this.contactMessageHandler?.subscribeEvents();
			this.bannerMessageHandler?.subscribeEvents();
			this.blockMessageHandler?.subscribeEvents();
			this.callMessageHandler?.subscribeEvents();
			this.videoNoteMessageManager?.subscribeViewEvents();
			this.voteMessageHandler?.subscribeEvents();
			this.reactionManager?.subscribeViewEvents();
			this.stickerManager?.subscribeViewEvents();
			this.messageSender?.subscribeViewEvents();
			this.assistantButtonManager?.subscribeViewEvents();
			this.inputRecordManager?.subscribeViewEvents();
			this.clipboardImageManager?.subscribeViewEvents();
			this.aiBizprocMessageHandler?.subscribeEvents();
			this.textField?.subscribeViewEvents();
			this.aiTaskIndicationManager?.subscribeViewEvents();
			this.suggestsManager?.subscribeViewEvents();
			this.textFormatManager?.subscribeViewEvents();
			this.footerActionManager?.subscribeEvents();
			this.textSelectionManager?.subscribeEvents();
		}

		/** @private */
		unsubscribeViewEvents()
		{
			this.mentionManager?.unsubscribeEvents();
			this.addToChatPopupManager?.unsubscribeViewEvents();
			this.slashCommandManager?.unsubscribeEvents();
			this.videoNoteMessageManager?.unsubscribeEvents();
			this.checkInMessageHandler?.unsubscribeEvents();
			this.contactMessageHandler?.unsubscribeEvents();
			this.bannerMessageHandler?.unsubscribeEvents();
			this.blockMessageHandler?.unsubscribeEvents();
			this.callMessageHandler?.unsubscribeEvents();
			this.voteMessageHandler?.unsubscribeEvents();
			this.messageMenu?.unsubscribeEvents();
			this.transcriptManager?.unsubscribeEvents();
			this.assistantButtonManager?.unsubscribeViewEvents();
			this.reactionManager?.unsubscribeViewEvents();
			this.messageSender?.unsubscribeViewEvents();
			this.inputRecordManager?.unsubscribeViewEvents();
			this.clipboardImageManager?.unsubscribeViewEvents();
			this.aiTaskIndicationManager?.unsubscribeViewEvents();
			// The operation lives inside the open dialog: the indication is taken down with it, so the
			// timers of a closed dialog cannot write a frame over an operation of the next one.
			this.aiTaskIndicationManager?.finish();
			this.textField?.unsubscribeViewEvents();
			this.suggestsManager?.unsubscribeViewEvents();
			this.unsubscribeBottomButtonsPanelEvents();
			this.aiBizprocMessageHandler?.unsubscribeEvents();
			this.footerActionManager?.unsubscribeEvents();
			this.textSelectionManager?.unsubscribeEvents();

			// removeAll below drops the own events of the view only, not those of its text field
			this.view.textField.off(EventType.dialog.textField.buttonTap, this.scheduledMessageButtonTapHandler);
			this.view.textField.off(
				EventType.dialog.textField.actionButtonMenuItemTap,
				this.scheduledMessageMenuItemTapHandler,
			);
			this.view.textField.off(EventType.dialog.textField.submitLongTap, this.sendButtonLongTapHandler);
			if (this.dateCalendarSeparatorEntry)
			{
				this.view.off(EventType.dialog.messageTap, this.dateCalendarSeparatorEntry.onMessageTap);
			}

			this.view.removeAll();
		}

		/** @protected */
		subscribeStoreEvents()
		{
			this.storeManager
				.on('messagesModel/setChatCollection', this.setChatCollectionHandler)
				.on('messagesModel/update', this.messageUpdateHandler)
				.on('messagesModel/updateWithId', this.messageUpdateHandler)
				.on('messagesModel/blockModel/update', this.blockUpdateHandler)
				.on('messagesModel/delete', this.deleteHandler)
				.on('messagesModel/deleteByChatId', this.deleteMessagesByChatIdHandler)
				.on('messagesModel/voteModel/set', this.voteMessageUpdateHandler)
				.on('dialoguesModel/add', this.dialogUpdateHandlerRouter)
				.on('dialoguesModel/update', this.dialogUpdateHandlerRouter)
				.on('dialoguesModel/clearAllCounters', this.dialogClearAllCountersHandler)
				.on('usersModel/set', this.dialogUpdateHandlerRouter)
				.on('dialoguesModel/openlinesModel/add', this.openlineStateUpdateHandler)
				.on('dialoguesModel/openlinesModel/update', this.openlineStateUpdateHandler)
				.on('dialoguesModel/update', this.openlineStateUpdateHandler)
				.on('dialoguesModel/collabModel/setGuestCount', this.collabInfoUpdateHandler)
				.on('applicationModel/setStatus', this.applicationStatusHandler)
				.on('applicationModel/openDialogId', this.applicationOpenDialogIdHandler)
				.on('commentModel/setComments', this.updateCommentRouter)
				.on('commentModel/setCounters', this.updateCommentRouter)
				.on('commentModel/setCommentsWithCounters', this.updateCommentRouter)
				.on('commentModel/deleteChannelCounters', this.deleteChannelCountersHandler)
				.on('counterModel/set', this.setCounterHandler)
				.on('counterModel/delete', this.deleteCounterHandler)
				.on('stickerPackModel/deletePack', this.stickerPackDeleteHandler)
				.on('stickerPackModel/deleteStickers', this.stickerPackDeleteStickersHandler)
				.on('stickerPackModel/addStickers', this.stickerPackUpdateHandler)
				.on('stickerPackModel/setState', this.stickerPackUpdateHandler)
				.on('stickerPackModel/setPack', this.stickerPackUpdateHandler)
			;

			this.footerActionManager?.subscribeStoreEvents();
			this.assistantButtonManager?.subscribeStoreEvents();
			this.messageSender?.subscribeStoreEvents();
			this.pinManager?.subscribeStoreEvents();
			this.transcriptManager?.subscribeStoreEvents();
			this.reactionManager?.subscribeStoreEvents();
			this.messagePlaybackManager?.subscribeStoreEvents();
			this.suggestsManager?.subscribeStoreEvents();
			this.copilotReasoningManager?.subscribeStoreEvents();

			this.planOpenlineBlockRebuild();
		}

		/** @protected */
		unsubscribeStoreEvents()
		{
			this.storeManager
				.off('messagesModel/setChatCollection', this.setChatCollectionHandler)
				.off('messagesModel/update', this.messageUpdateHandler)
				.off('messagesModel/updateWithId', this.messageUpdateHandler)
				.off('messagesModel/blockModel/update', this.blockUpdateHandler)
				.off('messagesModel/delete', this.deleteHandler)
				.off('messagesModel/deleteByChatId', this.deleteMessagesByChatIdHandler)
				.off('messagesModel/voteModel/set', this.voteMessageUpdateHandler)
				.off('dialoguesModel/add', this.dialogUpdateHandlerRouter)
				.off('dialoguesModel/update', this.dialogUpdateHandlerRouter)
				.off('dialoguesModel/clearAllCounters', this.dialogClearAllCountersHandler)
				.off('usersModel/set', this.dialogUpdateHandlerRouter)
				.off('dialoguesModel/openlinesModel/add', this.openlineStateUpdateHandler)
				.off('dialoguesModel/openlinesModel/update', this.openlineStateUpdateHandler)
				.off('dialoguesModel/update', this.openlineStateUpdateHandler)
				.off('applicationModel/setStatus', this.applicationStatusHandler)
				.off('applicationModel/openDialogId', this.applicationOpenDialogIdHandler)
				.off('commentModel/setComments', this.updateCommentRouter)
				.off('commentModel/setCounters', this.updateCommentRouter)
				.off('commentModel/setCommentsWithCounters', this.updateCommentRouter)
				.off('commentModel/deleteChannelCounters', this.deleteChannelCountersHandler)
				.off('counterModel/set', this.setCounterHandler)
				.off('counterModel/delete', this.deleteCounterHandler)
				.off('stickerPackModel/deletePack', this.stickerPackDeleteHandler)
				.off('stickerPackModel/deleteStickers', this.stickerPackDeleteStickersHandler)
				.off('stickerPackModel/addStickers', this.stickerPackUpdateHandler)
				.off('stickerPackModel/setState', this.stickerPackUpdateHandler)
				.off('stickerPackModel/setPack', this.stickerPackUpdateHandler)
			;

			this.footerActionManager?.unsubscribeStoreEvents();
			this.assistantButtonManager?.unsubscribeStoreEvents();
			this.messageSender?.unsubscribeStoreEvents();
			this.pinManager?.unsubscribeStoreEvents();
			this.floatingButtonsBarManager?.unsubscribeStoreEvents();
			this.transcriptManager?.unsubscribeStoreEvents();
			this.reactionManager?.unsubscribeStoreEvents();
			this.mentionManager?.unsubscribeStoreEvents();
			this.messagePlaybackManager?.unsubscribeStoreEvents();
			this.suggestsManager?.unsubscribeStoreEvents();
			this.copilotReasoningManager?.unsubscribeStoreEvents();

			this.cancelOpenlineBlockRebuild();
		}

		/** @private */
		subscribeExternalEvents()
		{
			this.scrollManager.subscribeEvents();

			BX.addCustomEvent(EventType.dialog.external.delete, this.deleteDialogHandler);
			BX.addCustomEvent(EventType.dialog.external.sendMessage, this.sendMessageExternalHandler);
			BX.addCustomEvent(EventType.dialog.external.textarea.insertText, this.insertTextHandler);
			BX.addCustomEvent(EventType.dialog.external.close, this.closeDialogHandler);
			BX.addCustomEvent(EventType.call.viewOpened, this.callViewOpenedHandler);
			BX.addCustomEvent(EventType.call.viewClosed, this.callViewClosedHandler);
			BX.addCustomEvent(EventType.app.active, this.appActiveHandler);

			if (this.shouldWatchSyncAvailability() && !this.isSyncAvailabilitySubscribed)
			{
				BX.addCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.syncAvailabilityChangedHandler);
				this.isSyncAvailabilitySubscribed = true;
				void syncEntryLoader.request();
			}

			this.messageSender?.subscribeExternalEvents();
			this.copilotReasoningManager?.subscribeExternalEvents();
			this.scheduledMessagePresenceManager?.subscribeExternalEvents();
		}

		/**
		 * The menu of the call buttons reads the entry of Sync at the first tap, so the chat asks for it at
		 * opening. The type of a dialog with no data yet is unknown: only a type known to have no call
		 * buttons does not ask. The list stays here: suites inlining this file stub part of its modules.
		 *
		 * @private
		 * @return {boolean}
		 */
		shouldWatchSyncAvailability()
		{
			if (!DialogHelper.isDialogId(this.getDialogId()))
			{
				return true;
			}

			const type = this.store.getters['dialoguesModel/getById'](this.getDialogId())?.type;

			return ![
				DialogType.comment,
				DialogType.copilot,
				DialogType.lines,
				DialogType.channel,
				DialogType.openChannel,
				DialogType.generalChannel,
			].includes(type);
		}

		/** @private */
		unsubscribeExternalEvents()
		{
			this.scrollManager.unsubscribeEvents();

			BX.removeCustomEvent(EventType.dialog.external.delete, this.deleteDialogHandler);
			BX.removeCustomEvent(EventType.dialog.external.sendMessage, this.sendMessageExternalHandler);
			BX.removeCustomEvent(EventType.dialog.external.textarea.insertText, this.insertTextHandler);
			BX.removeCustomEvent(EventType.dialog.external.close, this.closeDialogHandler);
			BX.removeCustomEvent(EventType.call.viewOpened, this.callViewOpenedHandler);
			BX.removeCustomEvent(EventType.call.viewClosed, this.callViewClosedHandler);
			BX.removeCustomEvent(EventType.app.active, this.appActiveHandler);

			if (this.isSyncAvailabilitySubscribed)
			{
				BX.removeCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.syncAvailabilityChangedHandler);
				this.isSyncAvailabilitySubscribed = false;
			}

			this.messageSender?.unsubscribeExternalEvents();
			this.copilotReasoningManager?.unsubscribeExternalEvents();
			this.scheduledMessagePresenceManager?.unsubscribeExternalEvents();
		}

		/**
		 * @protected
		 * @return {Promise<void>}
		 */
		async loadDraftFromDb()
		{
			const dialogId = this.getDialogId();
			if (!Feature.isLocalStorageEnabled || this.store.getters['draftModel/getById'](dialogId))
			{
				return;
			}

			try
			{
				const draft = await serviceLocator.get('core').getRepository().draft.getByDialogId(dialogId);
				if (draft)
				{
					await this.store.dispatch('draftModel/restoreFromLocalDatabase', draft);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.loadDraftFromDb error:`, error);
			}
		}

		/** @protected */
		async initManagers()
		{
			// DraftManager restores the field from the model: a chat opened bypassing the recent list has no draft there yet
			await this.loadDraftFromDb();

			/**
			 * @protected
			 * @type {AttachManager}
			 */
			this.attachManager = new AttachManager(serviceLocator, this.locator);

			/**
			 * @protected
			 * @type {KeyboardManager}
			 */
			this.keyboardManager = new KeyboardManager(this.locator);

			/**
			 * @private
			 * @type {ScrollManager}
			 */
			this.scrollManager = new ScrollManager({
				view: this.view,
				dialogId: this.getDialogId(),
				skipFirstScrollToFirstUnreadMessages: Boolean(this.contextMessageId),
			});

			/**
			 * @private
			 * @type {ContextManager}
			 */
			this.contextManager = new ContextManager({
				dialogId: this.getDialogId(),
				dialogLocator: this.locator,
			});

			/**
			 * @private
			 * @type {VideoNoteMessageManager}
			 */
			this.videoNoteMessageManager = new VideoNoteMessageManager({
				dialogId: this.getDialogId(),
				chatId: this.getChatId(),
				dialogLocator: this.locator,
				sendingService: this.sendingService,
			});

			/**
			 * @private
			 * @type {MessagePlaybackManager}
			 */
			this.messagePlaybackManager = new MessagePlaybackManager({
				dialogLocator: this.locator,
				dialogId: this.getDialogId(),
			});

			/**
			 * @private
			 * @type {ReplyManager}
			 */
			this.replyManager = new ReplyManager({
				store: this.store,
				dialogView: this.view,
				dialogLocator: this.locator,
			});

			/**
			 * @private
			 * @type {EntityManager}
			 */
			this.entityManager = new EntityManager(this.dialogId, this.store);
			this.createTextFormatManager();

			/**
			 * @private
			 * @type {DraftManager}
			 */
			this.draftManager = new DraftManager({
				store: this.store,
				view: this.view,
				dialogId: this.getDialogId(),
				replyManager: this.replyManager,
				prepareDraftText: (text) => this.textFormatManager.prepareDraftText(text),
				initWithExternalForward: this.forwardMessageIds?.length > 0,
			});
			this.pullWatchManager = new PullWatchManager(this.dialogId);
			this.initMentionManager();
			this.initSlashCommandManager();

			this.replyManager.setDraftManager(this.draftManager);
			if (this.forwardMessageIds?.length > 0)
			{
				this.replyManager.startForwardingMessages(this.forwardMessageIds);
			}

			/**
			 * @private
			 * @type {SelectManager}
			 */
			this.selectManager = new SelectManager(this.locator, this.dialogId);

			/**
			 * @private
			 * @type {SidebarManager}
			 */
			this.sidebarManager = new SidebarManager(this.locator, this.dialogId);

			/**
			 * @private
			 * @type {ClipboardImageManager}
			 */
			this.clipboardImageManager = new ClipboardImageManager(this.locator);

			/**
			 * @private
			 * @type {TextSelectionManager}
			 */
			this.textSelectionManager = new TextSelectionManager({ dialogLocator: this.locator });

			this.headerTitleControllerClassLoadPromise = null;
			this.headerButtonsControllerClassLoadPromise = null;

			this.voteManager = new VoteManager(this.locator, this.getChatId());
			this.reactionManager = new ReactionManager(this.locator, this.dialogId, this.chatId);

			/**
			 * @private
			 * @type {TranscriptManager}
			 */
			this.transcriptManager = new TranscriptManager({
				chatId: this.getChatId(),
				dialogId: this.getDialogId(),
				dialogLocator: this.locator,
				audioMessagePlayer: this.audioPlayer,
				isLocalStorageSupported: this.isLocalStorageSupported(),
				validateQuote: this.validateQuote.bind(this),
			});

			this.stickerManager = new StickerManager(this.locator);

			this.inputActionManager = new InputActionManager(this.locator);

			this.initTextFormatManager();

			this.messageSender = new MessageSender(this.locator);

			/**
			 * @private
			 * @type {AssistantButtonManager}
			 */
			if (Feature.isAssistantButtonsSupported)
			{
				this.assistantButtonManager = new AssistantButtonManager({
					dialogLocator: this.locator,
					dialogType: this.getDialogWidgetType(),
					getInputButtons: () => this.buildInputButtons(),
				});
			}

			if (Feature.isAiTaskMessageIndicationSupported)
			{
				/**
				 * @protected
				 * @type {AiTaskIndicationManager}
				 */
				this.aiTaskIndicationManager = new AiTaskIndicationManager({
					dialogLocator: this.locator,
				});
			}

			if (Feature.isBitrixGptV2Enabled)
			{
				this.suggestsManager = new SuggestsManager(this.locator);
			}

			// Gated the way the server gates sending the plan. No native capability is involved: the
			// reasoning block comes with the message and is drawn by the ordinary block pipeline.
			if (Feature.isBitrixGptV2Available)
			{
				/**
				 * @protected
				 * @type {CopilotReasoningManager}
				 */
				this.copilotReasoningManager = new CopilotReasoningManager({
					dialogLocator: this.locator,
				});
			}

			if (Feature.isMessageActionsSupported)
			{
				this.footerActionManager = new MessageFooterActionManager({
					dialogLocator: this.locator,
				});
			}

			if (Feature.isScheduledMessagesAvailable)
			{
				this.scheduledMessagePresenceManager = new ScheduledMessagePresenceManager({
					getChatId: () => this.getChatId(),
					isAvailable: () => this.checkCanShowScheduledMessageButton(this.getDialogHelper()),
					onChange: () => this.textField?.updateInputButtons(),
				});
			}

			if (Feature.isMessageDateNavigationEnabled)
			{
				this.initDateCalendarSeparatorEntry();
			}

			this.locator
				.add('text-field-manager', this.textField)
				.add('reply-manager', this.replyManager)
				.add('mention-manager', this.mentionManager)
				.add('select-manager', this.selectManager)
				.add('context-manager', this.contextManager)
				.add('vote-manager', this.voteManager)
				.add('assistant-button-manager', this.assistantButtonManager)
				.add('reaction-manager', this.reactionManager)
				.add('draft-manager', this.draftManager)
				.add('input-action-manager', this.inputActionManager)
				.add('message-sender', this.messageSender)
				.add('suggests-manager', this.suggestsManager)
				.add('ai-task-indication-manager', this.aiTaskIndicationManager)
				.add('copilot-reasoning-manager', this.copilotReasoningManager)
				.add('text-selection-manager', this.textSelectionManager)
			;

			this.anchorService = new AnchorService(this.dialogId, this.locator);

			if (Feature.isFloatingButtonsBarAvailable)
			{
				this.isFloatingButtonsBarShown = false;
				this.floatingButtonsBarManager = new FloatingButtonsBarManager(
					this.view.ui.floatingButtonsBar,
					this.scrollToNewMessagesHandler,
					this.locator,
				);

				this.showFloatingButtonsBarIfNeeded();
			}
		}

		showFloatingButtonsBarIfNeeded()
		{
			if (
				Feature.isFloatingButtonsBarAvailable
				&& this.floatingButtonsBarManager
				&& this.getChatId() > 0
				&& !this.isFloatingButtonsBarShown
			)
			{
				this.floatingButtonsBarManager.showFloatingButtonsBar();
				this.isFloatingButtonsBarShown = true;
			}
		}

		initMentionManager()
		{
			/**
			 * @private
			 * @type {AddToChatPopupManager}
			 */
			this.addToChatPopupManager = new AddToChatPopupManager({
				dialogId: this.getDialogId(),
			});

			/**
			 * @private
			 * @type {MentionManager}
			 */
			this.mentionManager = new MentionManager({
				view: this.view,
				dialogId: this.getDialogId(),
				addToChatPopupManager: this.addToChatPopupManager,
			});

			this.addToChatPopupManager.setOnClose(() => this.mentionManager?.clearAddToChatCandidate());

			this.replyManager.setDraftManager(this.draftManager);

			this.locator
				.add('mention-manager', this.mentionManager)
				.add('add-to-chat-popup-manager', this.addToChatPopupManager)
			;
		}

		initSlashCommandManager()
		{
			const dialogHelper = DialogHelper.createByDialogId(this.getDialogId());
			if (!SlashCommandManager.isAvailableForDialog(dialogHelper))
			{
				return;
			}

			this.slashCommandManager = new SlashCommandManager({
				view: this.view,
				dialogId: this.getDialogId(),
				dialogLocator: this.locator,
				onPanelStateChange: (isOpened) => this.onSlashCommandPanelStateChange(isOpened),
			});

			this.locator
				.add('slash-command-manager', this.slashCommandManager)
			;
		}

		/**
		 * @desc Keeps the "/" input button tint in sync with the slash-command panel: rebuilds the
		 * input-buttons set (via the native updateButtons path) so the icon turns accent while the
		 * panel is open and reverts once it closes.
		 * @param {boolean} isOpened
		 */
		onSlashCommandPanelStateChange(isOpened)
		{
			if (this.isSlashCommandPanelOpen === isOpened)
			{
				return;
			}

			this.isSlashCommandPanelOpen = isOpened;
			this.textField?.update();
		}

		createTextFormatManager()
		{
			this.textFormatManager = new TextFormatManager({
				textField: this.view.textField,
				getDialogId: () => this.getDialogId(),
			});

			this.locator
				.add('text-format-manager', this.textFormatManager)
			;
		}

		/**
		 * Second entry point of the date calendar: a tap on the date separator of the feed. The jump
		 * itself is the one of the dialog, shared with the entry from the search panel, and only the
		 * entry point of the analytics is of its own.
		 *
		 * @private
		 */
		initDateCalendarSeparatorEntry()
		{
			const dialogId = this.getDialogId();
			const jump = DateCalendarJump.forDialog({ dialogId, dialogLocator: this.locator });

			this.dateCalendarSeparatorEntry = new DateCalendarSeparatorEntry({
				openCalendar: (day) => {
					DateCalendarWidget.open({
						dialogId,
						dialogLocator: this.locator,
						// the calendar opens with the day of the tapped separator selected
						preselectedDay: day,
						// the jump is torn down together with this dialog, so it is also what tells
						// an opening still waiting that there is no feed left to open a sheet over.
						// The separator is a row of that very feed, so the feed leaving is the only
						// way this entry point goes away
						isOpeningRelevant: () => !jump.isDestroyed,
						onDaySelected: (pickedDay) => {
							void jump.goToDate(pickedDay, {
								entryPoint: Analytics.DateNavigationEntryPoint.dateDivider,
								// built at the moment of the event and not once ahead: on a cold open
								// the chat model arrives later than the managers, and an emitter built
								// ahead of it would report every jump as a chat of an unknown type
								analytics: {
									sendGoToDateEvent: (params) => {
										new SidebarSearchAnalytics(DialogHelper.createByDialogId(dialogId))
											.sendGoToDateEvent(params)
										;
									},
								},
							});
						},
					}).catch((error) => logger.error(error));
				},
			});
		}

		initTextFormatManager()
		{
			this.textFormatManager.init();
			this.textFormatManager.onAfterFormat((text) => this.updateDraft(text));
		}

		async initComponents()
		{
			this.messageMenu = this.createMessageMenu();

			this.checkInMessageHandler = new CheckInMessageHandler(serviceLocator, this.locator);
			if (Feature.isContactSaveSupported)
			{
				const { ContactMessageHandler } = await requireLazy(
					'im:messenger/lib/element/dialog/message/contact/handler',
					false,
				);
				this.contactMessageHandler = new ContactMessageHandler(serviceLocator, this.locator);
			}
			this.bannerMessageHandler = new BannerMessageHandler(serviceLocator, this.locator);
			this.callMessageHandler = new CallMessageHandler(serviceLocator, this.locator);
			this.voteMessageHandler = new VoteMessageHandler(serviceLocator, this.locator);
			this.commentButton = new CommentButton(this.view, this.getDialogId(), this.locator);
			this.blockMessageHandler = new BlockMessageHandler(serviceLocator, this.locator);
			this.audioPlayer = this.createAudioPlayer();
			this.locator.add('audio-player', this.audioPlayer);
			this.aiBizprocMessageHandler = new AiBizprocMessageHandler(serviceLocator, this.locator);
		}

		/**
		 * @returns {AudioPanel|AudioMessagePlayer}
		 */
		createAudioPlayer()
		{
			if (Feature.isAudioPanelSupported())
			{
				return new AudioPanel({
					store: this.store,
					chatId: this.getChatId(),
					dialogId: this.getDialogId(),
					getViewableMessages: this.view.getViewableMessages,
					// The play button of the native panel does not go through the dialog, so the
					// panel itself has to mute the video note the same way audioTapHandler does.
					stopConcurrentMedia: () => this.videoNoteMessageManager?.player?.stop(),
				});
			}

			// The locator, not the renderer itself: the renderer joins it later, and this player
			// redraws the playing voice message to bring a new rate to the native cell.
			return new AudioMessagePlayer(this.store, this.locator);
		}

		/**
		 * @return {MessageMenuController}
		 */
		createMessageMenu()
		{
			return new MessageMenuController(this.getMessageMenuParams());
		}

		/**
		 * @return {MessageMenuControllerCreateParams}
		 */
		getMessageMenuParams()
		{
			return {
				dialogLocator: this.locator,
				getDialog: this.getDialog.bind(this),
			};
		}

		/**
		 * @param {DialogOpenOptions} options
		 * @param {PageManager} parentWidget
		 * @param {PerfPoint} [openPerfPoint]
		 * @return {Promise<void>}
		 */
		async open(options, parentWidget = PageManager, openPerfPoint = null)
		{
			const {
				dialogId,
				messageId,
				withMessageHighlight,
				dialogTitleParams,
				forwardMessageIds,
				botContextData,
				chatType = DialogType.chat,
				context = OpenDialogContextType.default,
				integrationSettings,
				actionsAfterOpen,
				analytics = null,
				onClose = () => {},
			} = options;

			this.openPerfPoint = openPerfPoint;

			this.dialogId = dialogId;
			this.onClose = onClose;

			if (this.getDialogWidgetType() === DialogWidgetType.collab)
			{
				const isCollabToolEnabled = await CollabAccessService.checkAccess();

				if (!isCollabToolEnabled)
				{
					void CollabAccessService.openAccessDeniedBox();
					this.endOpenPerfPoint();

					return;
				}
			}

			this.initConfigurator(integrationSettings, chatType);
			this.headerTitleControllerClassLoadPromise = this.configurator.getHeaderTitleControllerClass();
			this.headerButtonsControllerClassLoadPromise = this.configurator.getHeaderButtonsControllerClass();
			this.messageContextMenuControllerClassLoadPromise = this.configurator.getMessageContextMenuControllerClass();

			this.dialogCode = `im.dialog-${this.getDialogId()}-${Uuid.getV4()}`;

			this.locator.add('dialogId', this.dialogId);
			this.locator.add('dialogCode', this.dialogCode);
			this.messageUiConverter = new MessageUiConverter({ dialogId, dialogCode: this.dialogCode });
			this.locator.add('message-ui-converter', this.messageUiConverter);
			serviceLocator.add(this.getDialogId(), this);
			this.contextMessageId = messageId ?? null;
			this.botContextData = botContextData ?? null;
			this.withMessageHighlight = withMessageHighlight ?? false;
			this.openingContext = context;
			this.openingAnalytics = analytics;

			this.chatType = chatType;
			await this.store.dispatch('applicationModel/openDialogId', dialogId);
			await this.store.dispatch('recentModel/like', {
				id: dialogId,
				liked: false,
			});

			const isOpenlinesChat = OpenlineHelper.shouldUseWebDialog(
				dialogTitleParams?.chatType === DialogType.lines ? DialogType.lines : this.getDialog()?.type,
			);
			if (isOpenlinesChat)
			{
				this.openWebDialog(options);
				this.endOpenPerfPoint();

				return;
			}

			if (forwardMessageIds)
			{
				this.forwardMessageIds = forwardMessageIds;
			}

			this.pinManager = new PinManager({
				dialogId: this.dialogId,
				dialogLocator: this.locator,
				chatType: this.chatType,
			});
			this.locator.add('pin-manager', this.pinManager);

			this.backgroundManager = new BackgroundManager({
				dialogId: this.dialogId,
				dialogLocator: this.locator,
			});

			this.openPerfPoint?.startPoint('load-messages-from-db');
			this.openPerfPoint?.startPoint('load-dialog-from-db');
			const restoredDialog = await this.loadDialogFromDb();
			this.openPerfPoint?.endPoint('load-dialog-from-db', { source: restoredDialog ? 'sqlite' : 'miss' });
			const hasDialog = restoredDialog || this.getChatId();
			if (hasDialog)
			{
				this.setInternalState();
				this.messageService = new MessageService({
					store: this.store,
					chatId: this.getChatId(),
					dialogId: this.getDialogId(),
				});

				this.locator.add('message-service', this.messageService);

				// before the history is read and drawn: the plate of the mark is put into the feed from
				// the chat itself on the first render, and the read that follows takes the counter down
				// without taking the plate away for this look at the feed
				await ThreadLocalMarkStore.restore(dialogId);

				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!this.contextMessageId && dialog?.markedId > 0)
				{
					this.contextMessageId = this.store.getters['dialoguesModel/getInitialMessageId'](dialogId);
					this.isMarkedContext = true;
				}
			}

			await this.loadApplicationSettingsFromDb();
			await this.loadCommentFromDb();
			this.firstDbPagePromise = this.loadHistoryMessagesFromDb()
				.then((result) => {
					this.openPerfPoint?.endPoint('load-messages-from-db');

					return result;
				})
			;

			let titleParams = null;
			if (dialogTitleParams)
			{
				titleParams = {
					text: dialogTitleParams.name,
					detailText: dialogTitleParams.description,
					imageUrl: dialogTitleParams.avatar,
					useLetterImage: true,
				};

				if (!dialogTitleParams.avatar || dialogTitleParams.avatar === '')
				{
					titleParams.imageColor = dialogTitleParams.color;
				}
			}

			this.openPerfPoint?.startPoint('create-widget');
			await this.createWidget(titleParams, parentWidget)
				.catch((error) => {
					logger.error(`${this.constructor.name}.createWidget error:`, error);
				});
			this.openPerfPoint?.endPoint('create-widget');

			await this.executeAfterOpen(actionsAfterOpen)
				.catch((error) => {
					logger.error(`${this.constructor.name}.executeAfterOpen error:`, error);
				});
		}

		/**
		 * @protected
		 * @param {?ChatIntegrationSettings} integrationSettings
		 * @param {string} chatType
		 */
		initConfigurator(integrationSettings, chatType)
		{
			/**
			 * @type {?ChatIntegrationSettings} integrationSettings
			 */
			const chatTypeConfig = chatType === DialogType.comment
				? configs.channelCommentDialogConfig
				: {}
			;

			this.configurator = new DialogConfigurator(mergeImmutable(chatTypeConfig, integrationSettings));
			this.locator.add('configurator', this.configurator);
		}

		/**
		 * @return {Object}
		 */
		getOptimisticTitleParams()
		{
			throw new Error(`${this.constructor.name}.getOptimisticTitleParams() must be overridden`);
		}

		/**
		 * @param {DialogOpenOptimisticOptions} options
		 * @return {Promise<void>}
		 */
		async openOptimistic(options)
		{
			const {
				onClose,
				chatType = DialogType.chat,
				loadingPromise,
				integrationSettings,
			} = options;

			this.chatType = chatType;
			this.onClose = onClose;

			this.initConfigurator(integrationSettings, chatType);
			this.headerTitleControllerClassLoadPromise = this.configurator.getHeaderTitleControllerClass();
			this.headerButtonsControllerClassLoadPromise = this.configurator.getHeaderButtonsControllerClass();

			this.dialogCode = `im.dialog-optimistic-${this.getDialogWidgetType()}-${Uuid.getV4()}`;
			this.locator.add('dialogCode', this.dialogCode);
			this.openingContext = OpenDialogContextType.chatCreation;

			const textFieldHandler = new TextFieldOptimisticHandler({
				chatType: this.getDialogWidgetType(),
				dialogLocator: this.locator,
			});
			this.optimisticChatManager = new OptimisticChatManager({
				loadingPromise,
				dialogLocator: this.locator,
				handlers: [textFieldHandler],
			});

			this.optimisticTitleParams = this.getOptimisticTitleParams();

			await this.initHeaderButtons();
			this.inputRecordManager = new InputRecordManager(this.locator);
			const rightButtons = await this.headerButtons.getButtonsForOptimisticChat(this.getDialogWidgetType());
			const background = BackgroundManager.getOptimisticConfiguration(this.getDialogWidgetType());

			await this.createOptimisticWidget({
				titleParams: this.optimisticTitleParams,
				rightButtons,
				background,
			})
				.catch((error) => {
					logger.error(`${this.constructor.name}.openOptimistic createWidget error:`, error);
				});
		}

		/**
		 * @param {DialogCreateOptimisticWidgetOptions} options
		 * @return {Promise<void>}
		 */
		createOptimisticWidget(options)
		{
			return PageManager.openWidget(
				'chat.dialog',
				this.getWidgetSettings(options),
			)
				.then(this.onOptimisticWidgetReady.bind(this))
				.catch((error) => logger.error(error));
		}

		/**
		 * @param {Object} params
		 * @param {number} params.chatId
		 */
		async completeOptimisticOpen({ chatId })
		{
			this.dialogId = `chat${chatId}`;
			this.locator.add('dialogId', this.dialogId);
			serviceLocator.add(this.dialogId, this);

			this.messageUiConverter = new MessageUiConverter({
				dialogId: this.dialogId,
				dialogCode: this.dialogCode,
			});
			this.locator.add('message-ui-converter', this.messageUiConverter);

			void this.store.dispatch('applicationModel/openDialogId', this.dialogId);

			this.pinManager = new PinManager({
				dialogId: this.dialogId,
				dialogLocator: this.locator,
				chatType: this.chatType,
			});
			this.locator.add('pin-manager', this.pinManager);

			this.backgroundManager = new BackgroundManager({
				dialogId: this.dialogId,
				dialogLocator: this.locator,
			});

			this.view.dialogId = this.dialogId;
			this.view.chatId = this.getChatId();

			this.textField = new DialogTextFieldManager({
				dialogId: this.getDialogId(),
				locator: this.locator,
				getInputButtons: () => this.buildInputButtons(),
			});

			await this.saveVisibleDialogInfo();

			this.messageRenderer = new MessageRenderer({
				chatId: this.getChatId(),
				dialogLocator: this.locator,
				validateQuote: this.validateQuote.bind(this),
			});
			this.locator.add('message-renderer', this.messageRenderer);

			await this.initHeaderTitle();

			await this.initComponents();
			await this.initManagers();
			void this.setAssistantButtons();

			this.subscribeStoreEvents();
			this.subscribeExternalEvents();
			this.updateReactionRestriction();

			try
			{
				await this.loadChatWithMessages();
				await this.handleLoadChatWithMessages();
			}
			catch (error)
			{
				this.handleLoadChatWithMessagesError(error);
			}

			this.subscribeViewEvents();

			this.handleMessageNotFoundError();
			this.view.readDelayedMessageList();

			this.headerTitle?.startRender();

			const { pendingText } = this.optimisticChatManager.complete();
			if (pendingText)
			{
				this.view.textField.setText(pendingText);
			}
		}

		/**
		 * @param {DialogOptionActionsAfterOpen} actions
		 */
		async executeAfterOpen(actions)
		{
			if (!Type.isArray(actions))
			{
				logger.warn(`${this.constructor.name}.executeAfterOpen actions should be an array`);

				return Promise.resolve(false);
			}

			return mapPromise(actions, (action) => {
				if (action.type === DialogActionType.goToMessage)
				{
					return this.goToMessage({
						messageId: action.messageId,
						targetMessagePosition: action.targetMessagePosition,
					});
				}

				if (action.type === DialogActionType.reply)
				{
					return new Promise((resolve) => {
						this.replyManager.startQuotingMessage({
							id: action.messageId,
						});
						resolve();
					});
				}

				// a link that asks for the thread of a post opens the parent chat first (LINK-01)
				if (action.type === DialogActionType.openComments)
				{
					return this.openDiscussionByPostId(action.messageId);
				}

				return Promise.resolve(true);
			});
		}

		/**
		 * @param {GoToMessageContextEvent} options
		 * @returns {Promise<void>}
		 */
		goToMessage = (options) => {
			return this.contextManager.goToMessageContext({
				dialogId: this.dialogId,
				...options,
			});
		};

		closeDialogHandler({ dialogId })
		{
			if (String(this.getDialogId()) === String(dialogId))
			{
				this.view.back();

				logger.info(`${this.constructor.name}.closeDialogHandler: `, dialogId, ' complete');
			}
		}

		/**
		 * @param {DialoguesModelState} dialog
		 */
		onBeforeFirstPageRenderFromServer(dialog)
		{
			logger.log(`${this.constructor.name}.beforeFirstPageRenderFromServer`, dialog);

			this.view.setMessageIdToScrollAfterSet(dialog.lastReadId);
		}

		openLine(options)
		{
			this.openWebDialog(options);
		}

		/**
		 *
		 * @return {DialogId}
		 */
		getDialogId()
		{
			return this.dialogId;
		}

		/**
		 * @desc Return check is bot by current user dialog ( if is not group dialog )
		 * @return {boolean}
		 */
		isBot()
		{
			let isBot = false;
			const isGroupDialog = DialogHelper.isDialogId(this.dialogId);
			if (!isGroupDialog)
			{
				const userModel = this.store.getters['usersModel/getById'](this.dialogId);
				if (!Type.isUndefined(userModel))
				{
					isBot = userModel.bot;
				}
			}

			return isBot;
		}

		/**
		 * @return {DialoguesModelState|{}}
		 */
		getDialog()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId) || {};

			return clone(dialog);
		}

		/**
		 * @return {number}
		 */
		getCounter()
		{
			const dialog = this.getDialog();

			if ((dialog?.chatId ?? 0) === 0)
			{
				return 0;
			}

			return this.store.getters['counterModel/getCounterByChatId'](dialog.chatId);
		}

		/**
		 * @return {CollabItem|{}}
		 */
		getCollabInfo()
		{
			const collabInfo = this.store.getters['dialoguesModel/collabModel/getByDialogId'](this.dialogId);

			return collabInfo || {};
		}

		/**
		 * @param {String} [chatId=null]
		 * @return {DialoguesModelState|{}}
		 */
		getDialogByChatId(chatId = null)
		{
			const dialog = this.store.getters['dialoguesModel/getByChatId'](chatId || this.getDialog()?.chatId);

			return dialog || {};
		}

		/**
		 * @param dialogData
		 * @returns {MessagesModelState | null}
		 */
		getParentMessage(dialogData = this.getDialog())
		{
			if (!this.isComment(dialogData))
			{
				return null;
			}

			const message = this.store.getters['messagesModel/getById'](dialogData.parentMessageId);
			if (!message.id)
			{
				return null;
			}

			return message;
		}

		/**
		 * @return {boolean}
		 */
		isOpenChat()
		{
			return Boolean(DialogHelper.createByDialogId(this.getDialogId())?.isOpenChat);
		}

		/**
		 * @param {DialoguesModelState} [dialogData=this.getDialog()]
		 * @return {boolean}
		 */
		isChannel(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.isChannel);
		}

		/**
		 * @desc The chat hosts discussions: channel comments or threads.
		 * @param {DialoguesModelState} [dialogData=this.getDialog()]
		 * @return {boolean}
		 */
		hostsDiscussions(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.hostsDiscussions);
		}

		/**
		 * @param {DialoguesModelState} [dialogData=this.getDialog()]
		 * @return {boolean}
		 */
		isComment(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.isComment);
		}

		/**
		 * @param {DialoguesModelState} [dialogData=this.getDialog()]
		 * @return {boolean}
		 */
		isTaskComment(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.isTaskComment);
		}

		/**
		 * @param {DialoguesModelState} [dialogData=this.getDialog()]
		 * @return {boolean}
		 */
		isNotes(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.isNotes);
		}

		/**
		 * @param {DialoguesModelState} dialogData
		 * @return {boolean}
		 */
		isLocalStorageSupported(dialogData = this.getDialog())
		{
			return Boolean(DialogHelper.createByModel(dialogData)?.isLocalStorageSupported);
		}

		getDialogHelper()
		{
			return DialogHelper.createByDialogId(this.getDialogId());
		}

		isMuted()
		{
			const dialog = this.getDialog();

			return dialog.muteList?.includes(MessengerParams.getUserId());
		}

		/**
		 * @desc
		 */
		setInternalState()
		{
			const chatData = this.getDialog();
			if (!chatData.chatId)
			{
				return;
			}

			this.internalState = {
				chatId: chatData.chatId,
				chatType: chatData.type,
				parentChatId: chatData.parentChatId ?? 0,
			};
		}

		getChatId()
		{
			if (this.chatId === 0)
			{
				this.chatId = this.getChatIdFromStore();
			}

			const dialogId = this.getDialogId();
			if (this.chatId === 0 && DialogHelper.isDialogId(dialogId))
			{
				this.chatId = Number(dialogId.slice(4));
			}

			return this.chatId;
		}

		getChatIdFromStore()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			if (dialog && dialog.chatId && dialog.chatId > 0)
			{
				return dialog.chatId;
			}

			return 0;
		}

		/**
		 * @return {DialogWidgetReactionSettings}
		 */
		buildReactionWidgetSettings()
		{
			return ReactionAssetsManager.getInstance().getWidgetSettings();
		}

		getDialogWidgetType()
		{
			if (this.getDialog().type === DialogType.collab)
			{
				return DialogWidgetType.collab;
			}

			return DialogWidgetType.chat;
		}

		/**
		 * @returns {boolean}
		 */
		checkCanHaveAttachments()
		{
			return true;
		}

		/**
		 * @returns {Array<string>}
		 */
		visibleAttachItems()
		{
			if (UserHelper.isCurrentUserGuest())
			{
				return [];
			}

			const items = [
				AttachPickerId.camera,
				AttachPickerId.disk,
				AttachPickerId.task,
				AttachPickerId.meeting,
				AttachPickerId.vote,
			];
			const allowedContactChatTypes = new Set([
				DialogType.user,
				DialogType.private,
				DialogType.chat,
				DialogType.open,
				DialogType.general,
				DialogType.channel,
				DialogType.openChannel,
				DialogType.generalChannel,
				DialogType.comment,
				DialogType.collab,
				DialogType.tasksTask,
			]);
			const canSendContact = MessengerParams.getImFeatures().isContactCardAvailable === true
				&& Feature.isContactCardSupported
				&& allowedContactChatTypes.has(this.getDialog().type)
				&& !this.dialogHelper?.isBot
			;
			if (canSendContact)
			{
				items.push(AttachPickerId.contact);
			}

			if (this.canAttachCheckIn())
			{
				items.push(AttachPickerId.checkIn);
			}

			return items;
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		canAttachCheckIn()
		{
			const dialogHelper = this.getDialogHelper();

			return isCheckInAttachItemVisible({
				isCheckInAvailable: Feature.isCheckInAvailable,
				dialogType: dialogHelper?.dialogModel?.type,
				currentUser: UserHelper.createByUserId(MessengerParams.getUserId()),
				// the text field manager owns the verdict that hides the field by permission, and it is
				// built together with the field itself - an absent manager is not a refusal
				canWriteToChat: this.textField?.isHide() !== true,
				// a chat with a bot is typed as a private one, and the helper is what tells them apart
				isChatWithPeople: dialogHelper?.isBot === false,
			});
		}

		/**
		 * @return {?AttachPickerRestrictions}
		 */
		getAttachPickerRestrictions()
		{
			return null;
		}

		/**
		 * @desc Voice messages are not sent to copilot chats (direct and group); the dictation there
		 *       has its own input button. The widget type covers the optimistic first open, when the
		 *       dialog model is not in the store yet.
		 * @returns {boolean}
		 */
		checkCanRecordAudio()
		{
			if (this.getDialogWidgetType() === DialogWidgetType.copilot)
			{
				return false;
			}

			return !this.getDialogHelper()?.isCopilot;
		}

		/**
		 * @returns {boolean}
		 */
		checkCanRecordVideo()
		{
			return Boolean(Feature.isVideoNoteSupported) && !this.isBot();
		}

		/**
		 * @returns {boolean}
		 */
		checkCanShowStickerButton()
		{
			return Feature.isStickersEnabled;
		}

		/**
		 * @returns {boolean}
		 */
		checkNeedKeyboardOverContent()
		{
			return false;
		}

		/** @private */
		async createWidget(titleParams = null, parentWidget = PageManager)
		{
			if (!isEmpty(this.configurator.getHeaderTitleParams()))
			{
				// eslint-disable-next-line no-param-reassign
				titleParams = this.configurator.getHeaderTitleParams();
			}

			if (this.configurator.checkIsHeaderTitleControllerClassLoaded())
			{
				await this.initHeaderTitle();
				// eslint-disable-next-line no-param-reassign
				titleParams = await this.headerTitle.createTitleParams();
			}

			this.headerTitle?.setTitleParams(titleParams);

			let rightButtons = [];
			if (this.configurator.checkIsHeaderButtonControllerClassLoaded())
			{
				await this.initHeaderButtons();
				rightButtons = await this.headerButtons.getButtonsByCurrentDialogState();
			}

			this.textField = new DialogTextFieldManager({
				dialogId: this.getDialogId(),
				locator: this.locator,
				getInputButtons: () => this.buildInputButtons(),
			});

			this.inputRecordManager = new InputRecordManager(this.locator);

			return PageManager.openWidget(
				'chat.dialog',
				{
					...this.getWidgetSettings({
						titleParams,
						rightButtons,
					}),
				},
				parentWidget,
			)
				.then(this.onWidgetReady.bind(this))
				.catch((error) => logger.error(error))
			;
		}

		/**
		 * @private
		 * @param {LayoutWidget} widget
		 */
		async onWidgetReady(widget)
		{
			let removed = false;
			let lifecycleTransferred = false;
			const earlyHidden = () => {
				this.isShown = false;
				this.syncVoiceButtonSuppression();
			};
			const earlyShown = () => {
				if (!removed)
				{
					this.isShown = true;
					this.syncVoiceButtonSuppression();
				}
			};
			const earlyRemoved = () => {
				removed = true;
				earlyHidden();
			};
			widget.on(EventType.view.hidden, earlyHidden);
			widget.on(EventType.view.show, earlyShown);
			widget.on(EventType.view.close, earlyRemoved);
			BX.addCustomEvent('BitrixGPT.Button:ready', this.voiceBrokerReadyHandler);
			this.syncVoiceButtonSuppression();

			try
			{
				this.visibilityManager = VisibilityManager.getInstance();
				await this.saveVisibleDialogInfo(); // onViewShown can be called after setMessages() so we duplicate save here
				if (removed) return;

				await this.createView(widget);
				if (removed) return;

				await this.initComponents();
				if (removed) return;

				await this.initManagers();
				if (removed) return;

				void this.setAssistantButtons();
				this.subscribeWidgetEvents(widget);
				this.subscribeLifecycleEvents();
				lifecycleTransferred = true;
			}
			finally
			{
				widget.off(EventType.view.hidden, earlyHidden);
				widget.off(EventType.view.show, earlyShown);
				widget.off(EventType.view.close, earlyRemoved);
				if (!lifecycleTransferred)
				{
					this.isShown = false;
					this.syncVoiceButtonSuppression();
					BX.removeCustomEvent('BitrixGPT.Button:ready', this.voiceBrokerReadyHandler);
				}
			}
			this.syncVoiceButtonSuppression();
			this.subscribeViewEvents();
			this.subscribeStoreEvents();
			this.subscribeExternalEvents();
			this.updateReactionRestriction();
			this.showGuestIntroductionIfNeeded();

			if ((this.isComment()) && this.getChatId() > 0)
			{
				void await this.store.dispatch('messagesModel/clearChatCollection', { chatId: this.getChatId() });
			}

			const lastReadId = this.getDialog()?.lastReadId;
			if (Type.isNumber(lastReadId) && lastReadId > 0)
			{
				const hasSavedMessages = await this.loadSavedMessages();
				if (!hasSavedMessages)
				{
					this.renderRecentMessage();
				}
			}
			else
			{
				this.view.showMessageListLoader();
			}

			this.openPerfPoint?.startPoint('load-messages-from-server');
			this.loadChatWithMessages()
				.then(() => {
					this.openPerfPoint?.endPoint('load-messages-from-server');
					this.handleLoadChatWithMessages();
				})
				.catch((error) => {
					this.openPerfPoint?.endPoint('load-messages-from-server', { error: error?.message });
					this.handleLoadChatWithMessagesError(error);
				})
				.finally(() => {
					this.handleMessageNotFoundError();
					this.view.readDelayedMessageList();
					this.endOpenPerfPoint();
				})
			;

			void Onboarding.tryToShowCasesBatch([
				{
					id: CaseName.ON_FILES_APPEARS_IN_CHAT,
					context: {
						dialogId: this.getDialogId(),
						chatId: this.getChatId(),
					},
				},
				{
					id: CaseName.ON_ONE_TO_ONE_CHAT_VIEW,
					context: {
						canHaveAttachments: this.checkCanHaveAttachments(),
						dialogId: this.getDialogId(),
						chatId: this.getChatId(),
					},
				},
				{
					id: CaseName.ON_GROUP_CHAT_VIEW,
					context: {
						canHaveAttachments: this.checkCanHaveAttachments(),
						dialogId: this.getDialogId(),
						chatId: this.getChatId(),
					},
				},
				{
					id: CaseName.ON_CHECK_IN_ATTACH_VIEW,
					context: {
						canHaveAttachments: this.checkCanHaveAttachments(),
						// the hint follows the item: the same verdict decides both
						canAttachCheckIn: this.canAttachCheckIn(),
						dialogId: this.getDialogId(),
						chatId: this.getChatId(),
					},
				},
			]);

			this.showScheduledMessagePromoIfNeeded();
			this.scheduledMessagePresenceManager?.load();

			OptimisticChatManager.restore(this.getDialogWidgetType(), this.locator);
		}

		/**
		 * @desc The hint of the scheduling button, shown when the queue of the promotions lets it
		 * through. A button that is not in the row of this chat gets no hint: it would point at an
		 * empty spot.
		 * @private
		 */
		showScheduledMessagePromoIfNeeded()
		{
			if (!this.checkCanShowScheduledMessageButton(this.getDialogHelper()))
			{
				return;
			}

			const promotion = serviceLocator.get('promotion');
			promotion.addToPromoQueue({
				promoId: Promo.scheduledMessage,
				callback: () => promotion.showScheduledMessageInputButtonPromotion(),
			});
		}

		/**
		 * @private
		 */
		async showGuestIntroductionIfNeeded()
		{
			if (!Feature.isChatWithGuestsAvailable)
			{
				return;
			}

			const needOpenIntroduction = MessengerParams.shouldRequestGuestName();
			if (needOpenIntroduction)
			{
				const { GuestIntroduction } = await requireLazy('im:messenger/controller/guest-introduction');
				GuestIntroduction.open({
					dialogId: this.dialogId,
					parentWidget: this.view.ui,
				});

				AnalyticsService.getInstance().sendViewJoinPopup(this.dialogId);

				return;
			}

			// Guest already identified, the introduction sheet won't be shown: emit the event directly.
			if (isGuestOpeningByLink({
				isCurrentUserGuest: UserHelper.isCurrentUserGuest(),
				openingContext: this.openingContext,
			}))
			{
				BX.postComponentEvent(
					EventType.callManager.guestIdentified,
					[{ dialogId: this.dialogId }],
					'calls',
				);
			}
		}

		/**
		 * @private
		 * @param {LayoutWidget} widget
		 */
		onOptimisticWidgetReady(widget)
		{
			this.visibilityManager = VisibilityManager.getInstance();

			this.view = new DialogView({
				dialogCode: this.dialogCode,
				ui: widget,
				dialogId: this.getDialogId(),
				chatId: this.getChatId(),
				lastReadId: 0,
				onShowScrollToNewMessageButton: this.onShowScrollToNewMessageButton,
				onHideScrollToNewMessageButton: this.onHideScrollToNewMessageButton,
				visibleAttachItems: this.visibleAttachItems(),
				attachPickerRestrictions: this.getAttachPickerRestrictions(),
			});
			this.locator.add('view', this.view);

			this.subscribeWidgetEvents(widget);
			this.subscribeLifecycleEvents();

			this.view.showMessageListLoader();

			this.optimisticChatManager.start()
				.then((result) => {
					if (Type.isNil(result))
					{
						return;
					}

					// eslint-disable-next-line consistent-return
					return this.completeOptimisticOpen(result);
				})
				.catch((error) => {
					logger.error(`${this.constructor.name}: optimistic chat creation failed`, error);
					Notification.showErrorToast();
					this.view.back();
				});
		}

		renderRecentMessage()
		{
			logger.info(`Dialog: dialogId: ${this.dialogId} first load`);

			const recentMessage = this.messageUiConverter.createMessageFromRecent();
			if (
				recentMessage
				&& this.isOpenInContext === false
				&& MessengerParams.isFullChatHistoryAvailable()
			)
			{
				this.view.ui.setMessages([recentMessage]);
			}
			else
			{
				this.view.showMessageListLoader();
			}
		}

		async loadChatWithMessages()
		{
			if (this.contextMessageId)
			{
				try
				{
					await this.chatService.loadChatWithContext(this.dialogId, this.contextMessageId);

					return true;
				}
				catch (error)
				{
					logger.error(
						`Dialog.loadChatWithMessages dialogId=${this.dialogId} contextMessageId=${this.contextMessageId} error`,
						error,
					);

					if (!Type.isArray(error))
					{
						// eslint-disable-next-line no-ex-assign
						error = [error];
					}
					this.isMessageNotFoundError = error.some((currentError) => {
						return currentError?.code === 'MESSAGE_NOT_FOUND';
					});

					this.contextMessageId = null;
					this.withMessageHighlight = false;
					this.view.resetContextOptions();

					await openPlanLimitsWidgetByError(error[0]);

					return this.chatService.loadChatWithMessages(this.dialogId);
				}
			}

			if (this.chatType === DialogType.comment)
			{
				const commentInfo = this.store.getters['commentModel/getCommentInfoByCommentChatId'](this.getChatId());

				if (!Type.isNumber(commentInfo?.messageId) || commentInfo.messageId <= 0)
				{
					logger.warn(
						`${this.constructor.name}.loadChatWithMessages: messageId is missing for comment chat, falling back to dialogId`,
						{ chatId: this.getChatId(), commentInfo },
					);

					return this.chatService.loadCommentChatWithMessages(this.dialogId);
				}

				return this.chatService.loadCommentChatWithMessagesByPostId(commentInfo.messageId);
			}

			return this.chatService.loadChatWithMessages(this.dialogId);
		}

		async handleLoadChatWithMessages()
		{
			const hasMessages = Type.isArrayFilled(this.getModelMessages());
			if (!hasMessages)
			{
				if (this.isHistoryLimitExceeded())
				{
					logger.log(`${this.constructor.name}.handleLoadChatWithMessages set PlanLimitMessage`);
					await this.setPlanLimitsBanner();
					this.sendAnalyticsShowBannerByStart();
				}
				else
				{
					this.showWelcomeScreenOrSuggests();
				}
			}
			this.pullWatchManager.subscribe();
			this.scheduledMessagePresenceManager?.load();
			this.setInternalState();
			void this.draftManager?.reapplyDraft();

			// the chat reaches the model only now when there is no local database to open it from, and
			// the plate of the mark is then put into the feed by the update of the chat
			await ThreadLocalMarkStore.restore(this.getDialogId());

			this.view.hideMessageListLoader();
			this.textField.setPlaceholder();
			this.view.setReadingMessageId(this.getDialog().lastReadId);
			this.messageService = new MessageService({
				store: this.store,
				chatId: this.getChatId(),
				dialogId: this.getDialogId(),
			});

			this.locator.add('message-service', this.messageService);

			this.markService = new MarkService({
				chatId: this.getChatId(),
				dialogId: this.getDialogId(),
				dialogLocator: this.locator,
			});
			this.locator.add('mark-service', this.markService);

			this.showFloatingButtonsBarIfNeeded();

			const counter = this.getCounter();
			if (counter > 0)
			{
				if (this.floatingButtonsBarManager)
				{
					this.floatingButtonsBarManager.setNewMessageCounter(counter);
				}
				else
				{
					this.view.setNewMessageCounter(counter);
				}
			}

			if (this.isComment())
			{
				this.pinManager.showDiscussionMessage(this.getDialog().parentMessageId);
			}

			if (this.hostsDiscussions())
			{
				this.commentButton.redraw();
			}

			if (this.isChannel())
			{
				this.view.setSendButtonColors({
					enabled: AppTheme.colors.accentExtraAqua,
					disabled: AppTheme.colors.accentExtraAqua,
				});
			}

			void this.headerTitle.renderTitle();
			void this.redrawHeaderButtons();
			this.drawStatusField();
			this.messageSender.tryResendMessages();
			void this.replyManager.refreshQuoteMediaPreviewIfNeeded();
			this.checkOpeningBotContext();
			this.audioPlayer.initialPlayerState?.();
			this.sendAnalyticsOpenDialog();
			this.locator.get('mark-service')?.clearMark();
			BX.postComponentEvent(EventType.messenger.openDialogComplete, [
				{
					chatData: this.getDialog(),
					error: null,
				},
			]);
		}

		handleLoadChatWithMessagesError(loadChatError)
		{
			logger.error(`${this.constructor.name}.loadMessages error: `, loadChatError);

			/**
			 * @type {Array<Error>}
			 */
			let errors = loadChatError;
			if (!Type.isArray(loadChatError))
			{
				errors = [loadChatError];
			}

			BX.postComponentEvent(EventType.messenger.openDialogComplete, [
				{
					chatData: {
						...this.getDialog(),
						dialogId: this.getDialogId(),
					},
					error: errors[0].message,
				},
			]);

			for (const error of errors)
			{
				if ([ErrorType.dialog.accessDenied, ErrorType.dialog.chatNotFound].includes(error.code))
				{
					const chatProvider = new ChatDataProvider();
					const recentProvider = new RecentDataProvider();

					recentProvider.delete({ dialogId: this.getDialogId() })
						.then(() => chatProvider.delete({ dialogId: this.getDialogId() }))
						.then(() => {
							Notification.showToast(ToastType.chatAccessDenied);
							this.view.back();
						})
						.catch((deleteChatError) => {
							logger.error(
								`${this.constructor.name}.handleLoadChatWithMessagesError error`,
								deleteChatError,
							);
						})
					;

					return;
				}
			}

			// Only chats without local storage need retry on reconnect.
			// Other chats recover messages through the SyncService.
			const isLocalStorageEnabled = Feature.isLocalStorageEnabled;
			const dialogHelper = this.getDialogHelper();
			const isLocalStorageSupported = dialogHelper?.isLocalStorageSupported;
			if (
				this.chatType === DialogType.comment
				|| !isLocalStorageEnabled
				|| (dialogHelper && !isLocalStorageSupported)
			)
			{
				this.retryLoadChatWithMessagesWhenOnline();

				return;
			}

			throw loadChatError;
		}

		retryLoadChatWithMessagesWhenOnline()
		{
			const retryWhenOnline = whenOnline(() => {
				logger.log(`${this.constructor.name}.retryLoadChatWithMessagesWhenOnline: connection restored, retrying`);

				this.loadChatWithMessages()
					.then(() => this.handleLoadChatWithMessages())
					.catch((retryError) => {
						logger.error(
							`${this.constructor.name}.retryLoadChatWithMessagesWhenOnline error:`,
							retryError,
						);
					})
				;
			});

			this.cancelRetryLoadChatWithMessages = retryWhenOnline();
		}

		handleMessageNotFoundError()
		{
			if (!this.isMessageNotFoundError)
			{
				return;
			}

			Notification.showToast(ToastType.messageNotFound, this.view.ui);

			AnalyticsService.getInstance().sendToastShownMessageNotFound({
				dialogId: this.getDialogId(),
				context: this.openingContext,
			});
		}

		async loadSavedMessages()
		{
			await this.firstDbPagePromise;

			if (!Feature.isLocalStorageEnabled && !this.getDialog().inited)
			{
				return false;
			}

			const savedMessages = this.getModelMessages();
			if (Type.isArrayFilled(savedMessages))
			{
				logger.info(`Dialog: dialogId: ${this.dialogId} rerender`);
				await this.store.dispatch('messagesModel/forceUpdateByChatId', { chatId: this.getChatId() });
				this.drawStatusField();

				return true;
			}

			return false;
		}

		async loadChatWithMessagesFromServer()
		{
			if (this.chatType === DialogType.comment)
			{
				return this.chatService.loadCommentChatWithMessages(this.dialogId);
			}

			return this.chatService.loadChatWithMessages(this.dialogId);
		}

		getModelMessages()
		{
			if (this.getChatId() > 0)
			{
				return this.store.getters['messagesModel/getByChatId'](this.getChatId());
			}

			return [];
		}

		async loadDialogFromDb()
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return false;
			}

			const dialog = await this.dialogRepository.getByDialogId(this.getDialogId());

			logger.log(`${this.constructor.name}.loadDialogFromDb`, dialog);
			if (dialog)
			{
				await this.store.dispatch('dialoguesModel/setFromLocalDatabase', dialog);

				return true;
			}

			return false;
		}

		async loadCommentFromDb()
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return false;
			}

			if (!this.hostsDiscussions())
			{
				return false;
			}

			// the read runs on every open of a thread capable chat and before the server answers, so
			// the query and the restore of the model are measured apart: the first grows with the rows
			// stored for the chat, the second with the cells the validator has to rebuild
			this.openPerfPoint?.startPoint('read-comment-info-from-db');
			const comments = await this.commentRepository.getByParentChatId(this.getChatId());
			this.openPerfPoint?.endPoint('read-comment-info-from-db', { itemsCount: comments?.length ?? 0 });

			logger.log(`${this.constructor.name}.loadCommentFromDb`, comments);
			if (Type.isArrayFilled(comments))
			{
				this.openPerfPoint?.startPoint('restore-comment-info-model');
				await this.store.dispatch('commentModel/setFromLocalDatabase', { commentList: comments });
				this.openPerfPoint?.endPoint('restore-comment-info-model', { itemsCount: comments.length });

				return true;
			}

			return false;
		}

		async loadHistoryMessagesFromDb()
		{
			if (
				!Feature.isLocalStorageEnabled
				|| !this.isLocalStorageSupported()
			)
			{
				return;
			}

			const chatId = this.getChatId();
			if (!chatId)
			{
				logger.warn(`${this.constructor.name}.loadHistoryMessagesFromDb: we don't have a chatId for dialog ${this.getDialogId()}`);

				return;
			}

			const lastReadId = this.getDialog().lastReadId ?? 0;
			const contextMessageId = this.contextMessageId ?? lastReadId;
			logger.info(
				`${this.constructor.name}.loadHistoryMessagesFromDb lastReadId`,
				lastReadId,
				'contextMessageId',
				contextMessageId,
			);
			if (contextMessageId === 0)
			{
				logger.error(`
					Dialog.loadHistoryMessagesFromDb
					received the latest messages because where is no lastReadId for dialog ${this.getDialogId()}
				`, this.getDialog());

				return;
			}
			let context = null;
			if (Feature.isInstantPushEnabled)
			{
				context = await this.messageService?.loadLocalStorageContextWithPush(contextMessageId);
			}
			else
			{
				context = await this.messageService?.loadLocalStorageContext(contextMessageId);
			}

			if (Type.isNil(context))
			{
				return;
			}

			const result = context.result;

			logger.info(`${this.constructor.name}.loadHistoryMessagesFromDb result by lastReadId`, result);

			if (!Type.isUndefined(result.dialogFields))
			{
				await this.store.dispatch('dialoguesModel/update', {
					dialogId: this.dialogId,
					fields: result.dialogFields,
				});
			}

			if (Type.isArrayFilled(result.userList))
			{
				await this.store.dispatch('usersModel/setFromLocalDatabase', result.userList);
			}

			if (Type.isArrayFilled(result.fileList))
			{
				await this.store.dispatch('filesModel/setFromLocalDatabase', result.fileList);
			}

			if (Type.isArrayFilled(result.reactionList))
			{
				await this.store.dispatch('messagesModel/reactionsModel/setFromLocalDatabase', {
					reactions: result.reactionList,
				});
			}

			if (Type.isArrayFilled(result.voteList))
			{
				await this.store.dispatch('messagesModel/voteModel/setFromLocalDatabase', {
					votes: result.voteList,
				});
			}

			if (Type.isArrayFilled(result.stickerList))
			{
				await this.store.dispatch('stickerPackModel/addStickers', {
					stickers: result.stickerList,
				});
			}

			if (Type.isArrayFilled(result.additionalMessageList))
			{
				await this.store.dispatch('messagesModel/store', result.additionalMessageList);
			}

			if (Type.isArrayFilled(result.messageList))
			{
				/** @type {Map<number, Array<MessagesModelState>>} */
				const uploadingCollection = new Map();
				const uploadingMessageList = this.store.getters['messagesModel/getUploadingMessages'](chatId);
				for (const uploadingMessage of uploadingMessageList)
				{
					if (!uploadingCollection.has(uploadingMessage.previousId))
					{
						uploadingCollection.set(uploadingMessage.previousId, []);
					}
					uploadingCollection.get(uploadingMessage.previousId).push(uploadingMessage);
				}

				for (const [messageId, uploadingMessages] of uploadingCollection.entries())
				{
					const messageIndex = result.messageList
						.findIndex((message) => message.id === messageId)
					;
					if (messageIndex === -1)
					{
						continue;
					}

					if (messageIndex === result.messageList.length - 1)
					{
						result.messageList.push(...uploadingMessages);
					}
					else
					{
						result.messageList.splice(messageIndex + 1, 0, ...uploadingMessages);
					}
				}

				const sendingMessageList = this.store.getters['messagesModel/getSendingMessages'](chatId);
				const updatedSendingMessageList = sendingMessageList.map((message, index, array) => ({
					...message,
					date: new Date(Date.now() - array.length),
				}));

				result.messageList.push(...updatedSendingMessageList);

				await this.store.dispatch('messagesModel/setFromLocalDatabase', {
					messages: result.messageList,
					clearCollection: true,
				});
			}

			await this.loadPinMessagesFromDb();
			await this.loadPersonalPinMessagesFromDb();
		}

		async loadPinMessagesFromDb()
		{
			await this.markPinSetAsIncomplete('messagesModel/pinModel/setHasNextPage');

			const result = await serviceLocator.get('core').getRepository().pinMessage.getByChatId(this.getChatId());
			logger.info(`${this.constructor.name}.loadPinMessagesFromDb result`, result);

			if (Type.isArrayFilled(result.users))
			{
				await this.store.dispatch('usersModel/setFromLocalDatabase', result.users);
			}

			if (Type.isArrayFilled(result.files))
			{
				await this.store.dispatch('filesModel/setFromLocalDatabase', result.files);
			}

			if (Type.isArrayFilled(result.pins))
			{
				await this.store.dispatch('messagesModel/pinModel/setFromLocalDatabase', {
					pins: result.pins,
					messages: result.messages,
				});
			}
		}

		/**
		 * Boundary of the personal pin switch (CONTRACT-FEAT-01): with the flag down the personal set
		 * is not raised from the local base either. The rows themselves stay: they come back into the
		 * model once the flag is raised.
		 */
		async loadPersonalPinMessagesFromDb()
		{
			if (!Feature.isPersonalPinAvailable)
			{
				return;
			}

			await this.markPinSetAsIncomplete('messagesModel/personalPinModel/setHasNextPage');

			const result = await serviceLocator.get('core').getRepository()
				.personalPinMessage.getByChatId(this.getChatId())
			;
			logger.info(`${this.constructor.name}.loadPersonalPinMessagesFromDb result`, result);

			if (Type.isArrayFilled(result.users))
			{
				await this.store.dispatch('usersModel/setFromLocalDatabase', result.users);
			}

			if (Type.isArrayFilled(result.files))
			{
				await this.store.dispatch('filesModel/setFromLocalDatabase', result.files);
			}

			if (Type.isArrayFilled(result.pins))
			{
				await this.store.dispatch('messagesModel/personalPinModel/setFromLocalDatabase', {
					pins: result.pins,
					messages: result.messages,
				});
			}
		}

		/**
		 * The completeness of a set is told by the answer of the server alone, and the local base is
		 * read before it, in offline instead of it. So a set raised from the base is marked
		 * incomplete: its record numbers stay hidden until the answer confirms the set.
		 *
		 * @param {string} action
		 */
		markPinSetAsIncomplete(action)
		{
			return this.store.dispatch(action, {
				chatId: this.getChatId(),
				hasNextPage: true,
			});
		}

		async loadApplicationSettingsFromDb()
		{
			const optionRepository = serviceLocator.get('core').getRepository().option;

			const audioRate = await optionRepository.get(Setting.option.APP_SETTING_AUDIO_RATE, 1);
			logger.info(`${this.constructor.name}.loadApplicationSettingsFromDb result`, audioRate);

			if (!Type.isUndefined(audioRate))
			{
				await this.store.dispatch('applicationModel/setAudioRateSetting', Number(audioRate))
					.catch((error) => logger.error(
						`${this.constructor.name}.loadApplicationSettingsFromDb.applicationModel/setAudioRateSetting.catch:`,
						error,
					));
			}

			const recordMediaType = await optionRepository.get(Setting.option.APP_SETTING_RECORD_MEDIA_TYPE, null);
			logger.info(`${this.constructor.name}.loadApplicationSettingsFromDb recordMediaType`, recordMediaType);

			if (Type.isStringFilled(recordMediaType))
			{
				await this.store.dispatch('applicationModel/setRecordMediaType', recordMediaType)
					.catch((error) => logger.error(
						`${this.constructor.name}.loadApplicationSettingsFromDb.applicationModel/setRecordMediaType.catch:`,
						error,
					));
			}
		}

		/**
		 * @private
		 * @param widget
		 */
		async createView(widget)
		{
			this.view = new DialogView({
				dialogCode: this.dialogCode,
				ui: widget,
				dialogId: this.getDialogId(),
				chatId: this.getChatId(),
				lastReadId: this.getDialog().lastReadId,
				onShowScrollToNewMessageButton: this.onShowScrollToNewMessageButton,
				onHideScrollToNewMessageButton: this.onHideScrollToNewMessageButton,
				visibleAttachItems: this.visibleAttachItems(),
				attachPickerRestrictions: this.getAttachPickerRestrictions(),
			});
			if (this.contextMessageId && !this.isMarkedContext)
			{
				this.view.setContextOptions(
					this.contextMessageId,
					this.withMessageHighlight,
					AfterScrollMessagePosition.top,
				);
			}

			this.locator.add('view', this.view);

			this.messageRenderer = new MessageRenderer({
				chatId: this.getChatId(),
				dialogLocator: this.locator,
				validateQuote: this.validateQuote.bind(this),
			});

			this.locator.add('message-renderer', this.messageRenderer);

			void this.initHeaderTitle().then(() => {
				this.headerTitle.startRender();
			});

			void this.initHeaderButtons().then(() => {
				this.redrawHeaderButtons();
			});

			this.textField.setPlaceholder();
			this.textField.update();
		}

		async initHeaderTitle()
		{
			if (this.headerTitle)
			{
				return;
			}

			await this.headerTitleControllerClassLoadPromise;
			this.headerTitle = new HeaderTitleController({
				getDialog: this.getDialog.bind(this),
				dialogLocator: this.locator,
			});
		}

		async initHeaderButtons()
		{
			if (this.headerButtons)
			{
				return;
			}

			await this.headerButtonsControllerClassLoadPromise;
			this.headerButtons = new HeaderButtonsController({
				getDialog: this.getDialog.bind(this),
				dialogLocator: this.locator,
			});

			this.locator.add('header-buttons', this.headerButtons);

			this.resolveHeaderButtonsControllerInit();
		}

		/**
		 * @desc Method manage text field
		 * @param {boolean} [isFirstCall=false]
		 * @private
		 */
		manageTextField(isFirstCall = false)
		{
			const isNeedHide = this.isNeedHideTextFieldByPermission();

			if (!isNeedHide)
			{
				this.view.showTextField(false);
				this.view.hideChatJoinButton();

				return;
			}

			this.view.hideTextField(false);

			// if (isFirstCall)
			// {
			// 	return;
			// }

			const dialogModel = this.getDialog();

			if (dialogModel.role === UserRole.guest)
			{
				if (this.isOpenChat())
				{
					this.view.showChatJoinButton({
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_JOIN_BUTTON_TEXT'),
						backgroundColor: transparent(AppTheme.colors.accentMainPrimaryalt, 1),
						testId: 'DIALOG_OPEN_CHAT_JOIN_BUTTON',
					});

					return;
				}

				if (this.isChannel() || this.isComment())
				{
					this.view.showChatJoinButton({
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_TEXT'),
						backgroundColor: transparent(AppTheme.colors.accentMainPrimaryalt, 1),
						testId: 'DIALOG_OPEN_CHANNEL_JOIN_BUTTON',
					});

					return;
				}
			}

			if (this.isMuted())
			{
				this.view.showChatJoinButton({
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_UNMUTE_TEXT'),
					backgroundColor: AppTheme.colors.chatOverallTech3.length === 7
						? transparent(AppTheme.colors.chatOverallTech3, 0.16)
						: AppTheme.colors.chatOverallTech3,
					testId: 'DIALOG_UNMUTE_BUTTON',
				});

				return;
			}

			this.view.showChatJoinButton({
				text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_MUTE_TEXT'),
				backgroundColor: AppTheme.colors.chatOverallTech3.length === 7
					? transparent(AppTheme.colors.chatOverallTech3, 0.16)
					: AppTheme.colors.chatOverallTech3,
				testId: 'DIALOG_MUTE_BUTTON',
			});
		}

		setInputPlaceholder()
		{
			let placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_INPUT_PLACEHOLDER_TEXT_V2');

			if (this.isChannel())
			{
				placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_INPUT_PLACEHOLDER_TEXT');
			}
			else if (this.isComment())
			{
				placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_COMMENT_INPUT_PLACEHOLDER_TEXT');
			}

			this.view.setInputPlaceholder(placeholder);
		}

		/**
		 * @desc Method check permission user for use text field
		 * @return {boolean}
		 * @private
		 */
		isNeedHideTextFieldByPermission()
		{
			// AC-045: the rules of a thread live on the chat that carries it, and the reply field must
			// go away with them - the send filter of the server answers POST_IN_THREAD_ACCESS_DENIED
			const canPost = ChatPermission.canPost(this.getDialog())
				&& this.getDialogHelper()?.allowsThreadPosting !== false;
			const isGroupDialog = DialogHelper.isDialogId(this.getDialogId());

			return !canPost && isGroupDialog;
		}

		isNeedDeleteMessages()
		{
			if (this.getChatId() === 0)
			{
				return false;
			}

			if (this.isComment())
			{
				return true;
			}

			if (this.isChannel() && this.getDialogHelper()?.isCurrentUserGuest)
			{
				return true;
			}

			return false;
		}

		/* region event handlers */
		/**
		 * @private
		 */
		async closeHandler()
		{
			this.isClosed = true;
			this.disposeAttachPreview();

			try
			{
				await this.draftManager?.close();
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.closeHandler draftManager.close error:`, error);
			}

			if (this.optimisticChatManager?.isPending)
			{
				await this.optimisticChatManager.cancelWithSave(this.onClose);

				return;
			}

			this.isShown = false;
			this.syncVoiceButtonSuppression();
			BX.removeCustomEvent('BitrixGPT.Button:ready', this.voiceBrokerReadyHandler);

			try
			{
				this.onClose();
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.closeHandler onClose error:`, error);
			}

			// The chat may be closed before its first load has answered.
			this.endOpenPerfPoint();
			this.clearOpenlineBottomPanelPendingAction();

			await this.visibilityManager.removeVisibleDialogInfoByDialogCode(this.dialogCode);
			const dialogId = this.getDialogId();
			await SidebarSearchMemoryStorage.forget(dialogId);
			serviceLocator.delete(dialogId);
			this.cancelRetryLoadChatWithMessages?.();
			this.unsubscribeExternalEvents();
			this.unsubscribeStoreEvents();
			this.unsubscribeViewEvents();
			this.textFormatManager?.destructor();
			this.audioPlayer.stopPlayingMessage?.();
			this.videoNoteMessageManager.player?.stop();
			this.headerTitle.stopRender();
			// the jump outlives the calendar it was started from, but not the dialog - and it goes
			// before the manager it moves the feed through: an attempt still in flight would
			// otherwise reach a context manager already destroyed.
			// It is taken from the locator and never from a field of this dialog: the feature is
			// read again inside a running session, so a dialog opened while it was off never built
			// an entry of its own, and the jump of such a dialog is the one the chat search asked
			// `forDialog` for - registered in the locator and nowhere else
			this.locator.get(DateCalendarJumpLocatorKey)?.destructor();
			this.contextManager.destructor();
			this.voteManager.destructor();
			this.copilotReasoningManager?.destructor();
			this.audioPlayer.closeDialog?.();
			this.pullWatchManager.unsubscribe();

			const chatId = this.getChatId();
			if (this.isNeedDeleteMessages())
			{
				if (this.hostsDiscussions())
				{
					this.store.dispatch('commentModel/deleteComments');
				}

				this.store.dispatch('messagesModel/clearChatCollection', { chatId });
				this.store.dispatch('dialoguesModel/update', {
					dialogId,
					fields: {
						inited: false,
					},
				});
			}

			// stays channel-only on purpose: auto-reading threads on chat close would drop the
			// "view later" mark and leave the unread indicator alive only while the chat is open
			if (this.isChannel())
			{
				this.chatService.readChannelComments(this.getDialogId());
			}

			this.anchorService.readChatAnchors();

			this.store.dispatch('applicationModel/closeDialogId', dialogId);
			AppRatingClient.tryOpenAppRatingAfterChatClose(this.getDialogHelper().isCopilot);
		}

		async hiddenHandler()
		{
			this.isShown = false;
			this.syncVoiceButtonSuppression();
			this.audioPlayer?.hiddenDialog();
			this.mentionManager?.onDialogHidden();
			this.videoNoteMessageManager.player?.stop();
			await this.visibilityManager.removeVisibleDialogInfoByDialogCode(this.dialogCode);
		}

		syncVoiceButtonSuppression(chatType = this.getDialog()?.type, force = false)
		{
			const active = this.isShown && chatType === DialogType.tasksTask;
			if (!this.dialogCode || (!force && active === this.voiceButtonSuppressed))
			{
				return;
			}

			this.voiceButtonSuppressed = active;
			BX.postComponentEvent('BitrixGPT.Button:taskChat', [{ dialogCode: this.dialogCode, active }], 'background');
		}

		/**
		 * @private
		 * @description Call card is shown on top via widget layer and does NOT trigger
		 * onViewHidden on the underlying dialog.
		 */
		async callViewOpenedHandler()
		{
			if (!this.isShown)
			{
				return;
			}

			await this.hiddenHandler();
		}

		/** @private */
		async callViewClosedHandler()
		{
			if (this.isShown)
			{
				return;
			}

			await this.showHandler();
		}

		async showHandler()
		{
			this.isShown = true;
			this.syncVoiceButtonSuppression();
			this.resumeReadingAfterMark();
			this.audioPlayer?.showDialog();
			this.audioPlayer?.initialPlayerState?.();
			this.mentionManager?.onDialogShow();

			if (this.isChatDeleted)
			{
				this.backOnDeletion();

				if (!this.isChatDeletedByCurrentUserFromMobile)
				{
					this.showDeletionToast();
				}
			}

			await this.saveVisibleDialogInfo();
		}

		saveVisibleDialogInfo()
		{
			return this.visibilityManager.saveVisibleDialogInfo({
				dialogId: this.dialogId,
				dialogCode: this.dialogCode,
				parentComponentCode: MessengerParams.getComponentCode(),
			});
		}

		/**
		 * @private
		 */
		visibleMessagesChangedHandler({ indexList = [], messageList = [] })
		{
			if (!this.view.scrollToFirstUnreadCompleted)
			{
				return;
			}

			const date = this.store.getters['messagesModel/getById'](this.view.getTopMessageOnScreen().id).date;
			if (date)
			{
				const dateText = DateFormatter.getDateGroupFormat(date);

				this.view.setFloatingText(dateText);
			}

			this.anchorService.debouncedReadMessageListAnchors(messageList);
			this.audioPlayer.readMessageList?.(messageList);
		}

		/**
		 * @private
		 */
		messageReadHandler(messageIdList)
		{
			if (!this.view.scrollToFirstUnreadCompleted)
			{
				return;
			}

			if (
				this.getDialog().role === UserRole.guest
				&& (this.isChannel() || this.isOpenChat() || this.isComment())
				&& !this.isThread()
			)
			{
				return;
			}

			messageIdList.forEach((messageId) => {
				this.chatService.readMessage(this.getChatId(), messageId);
			});
		}

		/**
		 * @private
		 * @desc A discussion of a chat, told from the comments of a channel by the chat that keeps
		 * the thread rules, the way every branch of the feature is told apart (CONTRACT-UNREAD-01).
		 * The answer is no while the parent is not in the model: a reader of channel comments then
		 * keeps the gate that was there.
		 * @return {boolean}
		 */
		isThread()
		{
			return Boolean(this.getDialogHelper()?.threadSettingsOwner);
		}

		/**
		 * @private
		 */
		scrollToNewMessagesHandler = async () => {
			logger.log(`${this.constructor.name}.scrollToNewMessagesHandler`);

			if (this.scrollManager.shouldBackToReplyMessage())
			{
				await this.contextManager.goToMessageContext({
					dialogId: this.dialogId,
					messageId: this.scrollManager.replyMessageId,
					targetMessagePosition: AfterScrollMessagePosition.center,
				});

				this.scrollManager.clearReplyMessageId();

				return;
			}

			if (this.needScrollToBottom)
			{
				await this.contextManager.goToBottomMessageContext();
				this.needScrollToBottom = false;
			}
			else
			{
				await this.contextManager.goToLastReadMessageContext();
				this.needScrollToBottom = true;
			}
		};

		/**
		 * @private
		 */
		scrollBeginHandler()
		{
			this.needScrollToBottom = false;
			this.resumeReadingAfterMark();

			this.view.showFloatingText();
		}

		/**
		 * @private
		 * @desc A mark of "view later" stops the automatic reading that its own redraw of the feed
		 * would start, and that hold belongs to the look at the feed the mark was made in. The hand
		 * of the reader ends that look: a drag of the list and a return to a screen that was left
		 * both mean the reader came back to the replies rather than was shown them, so from here on
		 * they are read as any other unread (task 256909).
		 */
		resumeReadingAfterMark()
		{
			this.chatService?.resumeReading?.(this.getChatId());
		}

		/**
		 * @private
		 */
		scrollEndHandler()
		{
			this.view.hideFloatingText();
		}

		/**
		 * @private
		 */
		playbackCompletedHandler()
		{
			this.audioPlayer.playNext?.();
		}

		async urlTapHandler(url)
		{
			logger.log(`${this.constructor.name}.urlTapHandler: `, url);
			const isProcessed = await this.handleInternalUrl(url);
			if (isProcessed === true)
			{
				logger.log(`${this.constructor.name}: internal url was processed`, url);

				return;
			}

			inAppUrl.open(url);
		}

		/**
		 * @param {string} url
		 * @return {Promise<boolean>}
		 */
		async handleInternalUrl(url)
		{
			const urlObject = new Url(url);

			// Only treat this as the internal "show markdown table" route when the URL is
			// local AND the prefix anchors the start of the path. An external link that
			// merely contains the prefix as a substring
			// (https://attacker.example/immobile/in-app/message/markdown-table/<payload>)
			// must NOT be handled as an internal table — that would allow UI-spoofing and
			// forcing a large payload through the WebView.
			const markdownTablePrefix = [
				MARKDOWN_TABLE_URL_PREFIX,
				`${currentDomain}${MARKDOWN_TABLE_URL_PREFIX}`,
			].find((prefix) => url.startsWith(prefix));
			if (urlObject.isLocal && markdownTablePrefix)
			{
				const payload = url.slice(markdownTablePrefix.length);
				if (payload)
				{
					this.openMarkdownTable(payload);

					return true;
				}
			}

			// checking for a link to a message in the current dialog.
			if (urlObject.isLocal && url.includes('/online/'))
			{
				const queryParams = urlObject.queryParams;
				const isCurrentDialogMessage = (
					[queryParams.IM_DIALOG, queryParams.IM_TASK].includes(this.getDialogId())
					&& queryParams.IM_MESSAGE
					&& Type.isNumber(parseInt(queryParams.IM_MESSAGE, 10))
				);

				if (isCurrentDialogMessage)
				{
					const messageId = parseInt(queryParams.IM_MESSAGE, 10);
					await this.contextManager.goToMessageContext({
						dialogId: this.getDialogId(),
						messageId,
					});

					return true;
				}
			}

			return false;
		}

		/**
		 * @param {string} payload - inert-encoded table JSON from the in-app link
		 */
		openMarkdownTable(payload)
		{
			// Defensive ceiling on the inline payload: the converter already refuses to
			// emit an over-sized table, so anything far beyond that is hostile — reject it
			// before JSON.parse to avoid parsing/rendering an unbounded structure.
			const MAX_TABLE_PAYLOAD_LENGTH = 200000;
			const MAX_TABLE_ROWS = 200;
			const MAX_TABLE_COLUMNS = 24;

			if (payload.length > MAX_TABLE_PAYLOAD_LENGTH)
			{
				return;
			}

			let tableData;
			try
			{
				tableData = JSON.parse(decodeURIComponent(payload));
			}
			catch (error)
			{
				return;
			}

			if (!tableData || !Array.isArray(tableData.headers) || !Array.isArray(tableData.rows))
			{
				return;
			}

			// Defensive row/column ceiling (mirrors the parser caps) so a crafted payload
			// can never materialize an unbounded WebView grid.
			tableData.headers = tableData.headers.slice(0, MAX_TABLE_COLUMNS);
			tableData.rows = tableData.rows
				.slice(0, MAX_TABLE_ROWS)
				.map((row) => (Array.isArray(row) ? row.slice(0, MAX_TABLE_COLUMNS) : row));

			void new BottomSheet({
				titleParams: {
					type: 'dialog',
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MARKDOWN_TABLE_TITLE'),
				},
				component: (layout) => {
					return new MarkdownTableView({
						tableData,
						parentWidget: layout,
					});
				},
			})
				.setParentWidget(this.view?.ui || PageManager)
				.disableOnlyMediumPosition()
				.setMediumPositionPercent(35)
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setNavigationBarColor(Color.bgContentPrimary.toHex())
				.open()
				.then((widget) => {
					widget.setRightButtons([
						{
							id: 'close',
							type: Icon.CROSS.getIconName(),
							callback: () => widget.close(),
						},
					]);
				})
			;
		}

		/**
		 * @private
		 */
		audioRecordingStartHandler()
		{
			this.videoNoteMessageManager.player?.stop();
			if (this.view.checkIsScrollToNewMessageButtonVisible())
			{
				this.view.hideScrollToNewMessagesButton();
			}
			this.startRecordVoiceMessage();
		}

		/**
		 * @private
		 * @param {DialogSendAudioHandlerEventData} audioFile
		 */
		sendAudio(audioFile)
		{
			const file = {
				url: audioFile.localAudioUrl,
				isVoiceNote: true,
			};

			if (Feature.isAudioRecordM4AEnabled || Application.getPlatform() === 'ios')
			{
				file.isTranscribable = true;
			}

			if (Feature.isAiTaskCreationEnabled && Feature.isAiTaskCreationUISupported && file.isTranscribable)
			{
				this.store.dispatch('messagesModel/interruptTaskAnimationMessages', { chatId: this.getChatId() });
			}

			// Preserve the reply link for voice, like text/sticker (the link is never gated). Capture the
			// replyId synchronously, before resetting the reply state, so the plaque leaves and the next
			// message is not sent as a reply.
			const sendParams = {};
			if (this.replyManager.isQuoteInProcess || this.replyManager.isQuoteInBackground)
			{
				const replyId = Number(this.replyManager.getQuoteMessage()?.id);
				if (Number.isInteger(replyId) && replyId > 0)
				{
					sendParams.replyId = replyId;
					this.cancelReplyHandler();
				}
			}

			this.sendingService.sendFiles(this.getDialogId(), [file], '', sendParams)
				.then(() => {
					if (Type.isNumber(audioFile?.duration))
					{
						AnalyticsService.getInstance().sendRecordAudioInChat({
							dialogId: this.getDialogId(),
							recordLength: Math.round(audioFile.duration / 1000),
						});
					}
				})
				.catch((error) => logger.error(`${this.constructor.name}.sendAudio.sendFiles`, error))
			;
		}

		/**
		 * @private
		 * @param {{entityId: string, entityType: string} || string} params
		 */
		mentionTapHandler(params)
		{
			logger.log(`${this.constructor.name}.mentionTapHandler params:`, params);

			if (typeof params === 'string')
			{
				if (params === 'sidebar')
				{
					void this.openSidebar();

					return;
				}

				MessengerEmitter.emit(
					EventType.messenger.openDialog,
					{ dialogId: params.toString() },
					ComponentCode.imMessenger,
				);

				return;
			}

			if (params.entityId === BBCodeEntity.all)
			{
				void this.openSidebar();

				return;
			}

			if (['user', 'copilot'].includes(params.entityType) && params.entityId === 'sidebar')
			{
				void this.openSidebar();

				return;
			}

			if (params.entityId.includes('copy:id'))
			{
				try
				{
					let messageId = params.entityId.split('id')[1];
					messageId = parseInt(messageId, 10);
					const modelMessage = this.store.getters['messagesModel/getById'](messageId);
					const descAttach = modelMessage?.params?.ATTACH[0]?.DESCRIPTION;
					const text = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_COPY_LINK_TEXT');
					DialogTextHelper.copyToClipboard(
						descAttach,
						{
							notificationText: text,
							parentWidget: this.view.ui,
						},
					);
				}
				catch (error)
				{
					logger.error(
						`${this.constructor.name}.mentionTapHandler.DialogTextHelper.copyToClipboard.catch:`,
						error,
					);
				}

				return;
			}

			if (params.entityType === 'chat')
			{
				const dialogId = DialogHelper.isDialogId(params.entityId) ? params.entityId : `chat${params.entityId}`;

				MessengerEmitter.emit(
					EventType.messenger.openDialog,
					{
						dialogId,
						context: OpenDialogContextType.mention,
					},
					ComponentCode.imMessenger,
				);

				return;
			}

			const isCopilotBot = UserHelper.createByUserId(Number(params.entityId))?.isCopilotBot;
			if (params.entityType === 'user' && isCopilotBot)
			{
				const navigationManager = serviceLocator.get('navigation-manager');
				if (!navigationManager)
				{
					return;
				}

				navigationManager.setActiveTab(NavigationTabId.copilot)
					.then(() => navigationManager.closeAllWidgets())
					.catch((error) => {
						logger.error(`${this.constructor.name}.mentionTapHandler go to copilot tab error`, error);
					})
				;

				return;
			}

			MessengerEmitter.emit(
				EventType.messenger.openDialog,
				{
					dialogId: String(params.entityId),
					context: OpenDialogContextType.mention,
				},
				ComponentCode.imMessenger,
			);
		}

		/**
		 * @param {string} mediaType
		 * @returns {function(string, string, string=): void}
		 */
		mediaTapHandler = (mediaType) => (mediaId, messageId, localUrl = null) => {
			DialogMediaGallery.open({
				localUrl,
				mediaId,
				messageId,
				mediaType,
				dialogLocator: this.locator,
				dialogModel: this.getDialog(),
			});
		};

		/**
		 * @param {string} messageId
		 * @param {string} localUrl
		 */
		async bbcodeImgTapHandler(messageId, localUrl)
		{
			logger.log(`${this.constructor.name}.bbcodeImgTapHandler`, messageId, localUrl);
			if (!Type.isStringFilled(localUrl))
			{
				return;
			}

			const urlHelper = new Url(localUrl);
			const message = this.store.getters['messagesModel/getById'](messageId);
			const isUrlInMessageText = message.text?.includes(urlHelper.href);
			if (isUrlInMessageText)
			{
				viewer.openImage(localUrl, '');

				return;
			}

			const isSmileUrl = await urlHelper.isSmileUrlAsync();
			if (isSmileUrl)
			{
				return;
			}

			viewer.openImage(localUrl, '');
		}

		/**
		 * @param {string} imageId
		 * @param {string} messageId
		 * @param {string} localUrl
		 */
		imageTapHandler(imageId, messageId, localUrl = null)
		{
			logger.log(`${this.constructor.name}.imageTapHandler`, imageId, messageId, localUrl);

			if (Type.isStringFilled(localUrl))
			{
				viewer.openImage(localUrl);

				return;
			}

			const messageList = this.store.getters['messagesModel/getByChatId'](this.getChatId());
			const parentMessage = this.getParentMessage();
			if (parentMessage)
			{
				messageList.unshift(parentMessage);
			}

			const fileIdList = [];
			messageList.forEach((message) => {
				if (Type.isArrayFilled(message.files))
				{
					fileIdList.push(...message.files);
				}
			});

			const fileList = this.store.getters['filesModel/getByIdList'](fileIdList);
			// file?.type here needed after 205400 bug fix for already broken messages with disk files
			const imageList = fileList.filter((file) => file?.type === FileType.image);

			const imageCollection = [];
			imageList.forEach((image) => {
				imageCollection.push({
					url: image.urlShow,
					previewUrl: image.urlPreview,
					default: image.id === Number(imageId),
					description: image.name,
				});
			});

			logger.log('Dialog.imageTapHandler: openImageCollection', imageCollection);

			viewer.openImageCollection(imageCollection);
		}

		/**
		 *
		 * @param audioId
		 * @param messageId
		 * @param isPlaying
		 * @param playingTime
		 */
		async audioTapHandler(audioId, messageId, isPlaying, playingTime)
		{
			logger.log(`${this.constructor.name}.audioTapHandler`, audioId, messageId, isPlaying, playingTime);

			const messageHelper = MessageHelper.createById(messageId);
			if (messageHelper.isVideoNoteText)
			{
				// video note starts playing with a delay, stop the voice synchronously to avoid overlap
				this.audioPlayer?.stopPlayback();
				await this.transcriptManager.setReadyStatusStorage(audioId);
				// it takes longer to render the message before playback
				setTimeout(() => {
					this.videoNoteMessageManager.play(messageId);
				}, 300);

				return;
			}

			const fileModel = this.store.getters['filesModel/getById'](audioId);
			if (!fileModel || fileModel.type !== FileType.audio)
			{
				return;
			}

			const analyticsService = AnalyticsService.getInstance();
			const playingOptions = { messageId, fileId: Number(audioId), playingTime };
			const analyticsOptions = { dialogId: this.getDialogId() };
			if (isPlaying)
			{
				analyticsService.sendClickToPauseAudioInChat(analyticsOptions);
				this.audioPlayer.pause?.(playingOptions);
			}
			else
			{
				this.videoNoteMessageManager.player?.stop();
				analyticsService.sendClickToPlayAudioInChat(analyticsOptions);
				this.audioPlayer.play?.(playingOptions);
			}
		}

		/**
		 * @param {string} audioId
		 * @param {number} messageId
		 * @param {number} playingTime
		 */
		async audioRateTapHandler(audioId, messageId, playingTime)
		{
			logger.log(`${this.constructor.name}.audioRateTapHandler`, audioId, messageId);
			const playingMessageModel = this.store.getters['messagesModel/getById'](messageId);
			// the rate is an application setting and does not depend on the file, while the redraw is
			// addressed by the message: a block message keeps its audio file outside `message.files`
			if (!playingMessageModel?.id)
			{
				return;
			}
			playingMessageModel.playingTime = playingTime;

			try
			{
				await this.audioPlayer.changeRate();
				await this.messageRenderer.render([playingMessageModel]);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.audioRateTapHandler.changeRate.catch:`, error);
			}
		}

		/**
		 *
		 * @param videoId
		 * @param messageId
		 * @param {string|null} localUrl
		 */
		videoTapHandler(videoId, messageId, localUrl = null)
		{
			logger.log(`${this.constructor.name}.videoTapHandler`, videoId, messageId, localUrl);
			if (Type.isStringFilled(localUrl))
			{
				viewer.openVideo(localUrl);

				return;
			}

			const fileModel = this.store.getters['filesModel/getById'](Number(videoId));

			if (!fileModel || fileModel.type !== FileType.video)
			{
				return;
			}

			viewer.openVideo(fileModel.urlDownload);
		}

		/**
		 *
		 * @param fileId
		 * @param messageId
		 */
		async fileTapHandler(fileId, messageId)
		{
			logger.log(`${this.constructor.name}.fileTapHandler`, fileId, messageId);
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const fileModel = this.store.getters['filesModel/getById'](fileId);
			if (!fileModel)
			{
				return;
			}

			const isFile = fileModel.type === FileType.file;
			const isBoard = isFile && fileModel.extension === 'board';

			if (isBoard)
			{
				try
				{
					const { boardOpener } = await requireLazy('disk:opener/board') ?? {};
					if (boardOpener)
					{
						void boardOpener?.({
							id: fileId,
							title: fileModel.name,
							analytics: {
								moduleId: 'immobile',
							},
						});

						return;
					}
				}
				catch (e)
				{
					logger.error(e);
				}
			}

			const isDocument = isFile || fileModel.type === FileType.audio;
			if (isDocument)
			{
				viewer.openDocument(fileModel.urlDownload, fileModel.name);

				return;
			}

			const isImage = fileModel.type === FileType.image;
			if (isImage)
			{
				viewer.openImage(fileModel.urlDownload);

				return;
			}

			const isVideo = fileModel.type === FileType.video;
			if (isVideo)
			{
				viewer.openVideo(fileModel.urlDownload);
			}
		}

		/**
		 *
		 * @param {number} messageIndex
		 * @param message
		 */
		async forwardTapHandler(messageIndex, message)
		{
			logger.log(`${this.constructor.name}.forwardTapHandler`, messageIndex, message);

			const modelMessage = this.store.getters['messagesModel/getById'](message.id);
			// eslint-disable-next-line es/no-optional-chaining
			const forwardIdData = modelMessage?.forward?.id.split('/');
			let dialogId = forwardIdData[0];
			if (dialogId.includes(':')) // forwarded personal message
			{
				const users = dialogId.split(':');
				const user1 = users[0];
				const user2 = users[1];
				const currentUserId = serviceLocator.get('core').getUserId();

				if (currentUserId === Number(user1))
				{
					dialogId = user2;
				}
				else if (currentUserId === Number(user2))
				{
					dialogId = user1;
				}
			}

			const messageId = forwardIdData[1];
			logger.log(`${this.constructor.name}.forwardTapHandler: forwardIdData: `, dialogId, messageId);

			await this.contextManager.goToMessageContext({
				dialogId,
				messageId,
				parentMessageId: message.id,
				context: OpenDialogContextType.forward,
			});
		}

		/**
		 * @description tap on bb-code [SEND] in message
		 * @param {string} sendText
		 */
		async sendTapHandler(sendText)
		{
			await this.sendMessage(sendText, null, false);
		}

		/**
		 * @description tap on bb-code [PUT] in message
		 * @param {string} putText
		 */
		putTapHandler(putText)
		{
			logger.log('Dialog.putTapHandler', putText);

			this.view.setInput(putText);
		}

		/**
		 * @param {string} phoneText
		 */
		phoneTapHandler(phoneText)
		{
			logger.log('Dialog.phoneTapHandler', phoneText);
			openPhoneMenu({
				number: phoneText,
				canUseTelephony: MessengerParams.canUseTelephony(),
				analyticsSection: 'chat',
			});
		}

		/**
		 * @param {string} commentDialogId
		 */
		openCommentDialog(commentDialogId)
		{
			const parentChatName = this.getDialog()?.name ?? '';
			const parentChatId = this.getChatId();

			MessengerEmitter.emit(EventType.messenger.openDialog, {
				dialogId: commentDialogId,
				chatType: DialogType.comment,
				integrationSettings: {
					relatedEntity: {
						type: 'chat',
						id: parentChatId,
						customData: { parentChatName },
					},
				},
			});
		}

		async channelCommentTapHandler(messageId)
		{
			logger.log(`Dialog.channelCommentTapHandler: ${messageId}`);

			await this.openDiscussionByPostId(messageId);
		}

		/**
		 * The screen of a discussion is opened by its root post: the plate of the post, a link that asks
		 * for the thread of the post (LINK-01) and a thread just created out of the message menu all come
		 * here. The chat of the discussion is taken from the plate while it is loaded, and from the server
		 * while it is not - the load creates the chat when the post has none yet.
		 *
		 * A refusal of the server is told by its code: the reader is left in the parent chat with a text
		 * of its own instead of an empty screen (ERR-005, ERR-006). A missing network is told before the
		 * load rather than by the code of a request that could not leave: the load has no optimistic path
		 * of its own, so it is refused at the tap with the offline toast, as every such action is.
		 *
		 * @param {MessageId} messageId of the root post
		 */
		async openDiscussionByPostId(messageId)
		{
			// the gesture is measured up to the hand over of the chat to the dialog manager, which
			// carries its own open-dialog point from there on
			const openThreadPoint = new PerfPoint('open-thread', `post ${messageId}`).start();

			const commentInfo = this.store.getters['commentModel/getByMessageId'](messageId);

			if (commentInfo && commentInfo.chatId > 0)
			{
				logger.log(`${this.constructor.name}.openDiscussionByPostId: comment info`, commentInfo);
				this.openCommentDialog(commentInfo.dialogId);
				openThreadPoint.end();

				return;
			}

			// Only the load needs the network: a discussion already known to the model is entered
			// from the local base like any other chat.
			if (!isOnline())
			{
				Notification.showOfflineToast();
				openThreadPoint.end();

				return;
			}

			await this.store.dispatch('commentModel/showLoader', { messageId })
				.catch((error) => {
					logger.error(`${this.constructor.name}.openDiscussionByPostId: show loader error`, error);
				})
			;

			logger.log(`${this.constructor.name}.openDiscussionByPostId: comment info is not found, load comment chat by post id`);

			try
			{
				const commentDialogId = await this.chatService.loadCommentChatWithMessagesByPostId(
					Number(messageId),
					openThreadPoint,
				);
				logger.log(`${this.constructor.name}.openDiscussionByPostId: loaded comment dialogId ${commentDialogId}`);

				if (!Type.isStringFilled(commentDialogId))
				{
					logger.error(`${this.constructor.name}.openDiscussionByPostId: loaded chat is missing from the model`);
					Notification.showErrorToast();

					return;
				}

				this.openCommentDialog(commentDialogId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.openDiscussionByPostId.catch:`, error);
				showDiscussionErrorToast(error);
			}
			finally
			{
				openThreadPoint.end();
				this.store.dispatch('commentModel/hideLoader', { messageId })
					.catch((error) => {
						logger.error(`${this.constructor.name}.openDiscussionByPostId: hide loader error`, error);
					})
				;
			}
		}

		/**
		 *
		 * @param messageId
		 * @param {MessageButton} button
		 */
		async messageButtonTapHandler(messageId, button)
		{
			logger.log('Dialog.messageButtonTapHandler', messageId, button);

			if (button.id === CopilotButtonType.copy)
			{
				const modelMessage = this.store.getters['messagesModel/getById'](messageId);
				DialogTextHelper.copyToClipboard(
					modelMessage.text,
					{
						parentWidget: this.view.ui,
					},
				);

				return true;
			}

			if (button.id === CopilotButtonType.promptEdit)
			{
				const currentText = this.view.textField.getText();
				const text = (currentText.endsWith(' ') ? button.text : ` ${button.text}`)
					.replace('...', ' ')
				;
				this.view.textField.replaceText(currentText.length, currentText.length, text);
				this.view.textField.showKeyboard();

				return true;
			}

			if (button.id === CopilotButtonType.promptSend)
			{
				await this.sendMessage(button.text, button.code);
			}
		}

		copilotFootnoteTapHandler()
		{
			const articleCode = '20418172';
			logger.log('Dialog.copilotFootnoteTapHandler, articleCode:', articleCode);
			helpdesk.openHelpArticle(articleCode, 'helpdesk');
		}

		/**
		 * @private
		 */
		async openSidebar()
		{
			return this.sidebarManager.open();
		}

		/**
		 * @private
		 */
		statusFieldTapHandler()
		{
			const dialog = this.getDialog();
			const messageId = dialog.lastMessageId;
			const isGroupDialog = DialogHelper.isDialogId(this.getDialogId());
			if (
				!isGroupDialog
				|| !dialog.lastMessageId
				|| !dialog.lastMessageViews
				|| !dialog.lastMessageViews.firstViewer
			)
			{
				return;
			}

			UsersReadMessageList.open(messageId, this.messageService.statusService.readMessageUsersCache);
		}

		/**
		 * @desc The switch of a thread lives on the chat that keeps its settings, so turning threads off
		 * updates that chat and not the thread the reader has open: without this the reply field of an
		 * open thread outlives the switch until the thread is reopened (ERR-002).
		 * @param {Object} mutation
		 * @param {string} mutationDialogId
		 * @return {boolean}
		 * @private
		 */
		isThreadSettingsOwnerUpdate(mutation, mutationDialogId)
		{
			if (Type.isUndefined(mutation.payload.data?.fields?.threadsEnabled))
			{
				return false;
			}

			const settingsOwner = DialogHelper.createByDialogId(this.getDialogId())?.threadSettingsOwner;

			return String(settingsOwner?.dialogId) === mutationDialogId;
		}

		/**
		 * @private
		 */
		chatJoinButtonTapHandler()
		{
			if (this.getDialogHelper()?.isOpenlines)
			{
				void this.handleOpenlineBottomButtonTap();

				return;
			}

			// the bar of a thread with the switch off carries an explanation, not an action
			if (this.getDialogHelper()?.threadsTurnedOff)
			{
				return;
			}

			const dialog = this.getDialog();

			if (dialog.role === UserRole.guest)
			{
				this.joinUserChat();
				this.updateReactionRestriction();

				return;
			}

			if (this.isMuted())
			{
				this.chatService.unmuteChat(this.getDialogId());
			}
			else
			{
				this.chatService.muteChat(this.getDialogId());
			}
		}

		/**
		 * @private
		 */
		subscribeBottomButtonsPanelEvents()
		{
			if (!Feature.isChatBottomButtonsPanelSupported)
			{
				return;
			}

			this.view.bottomButtonsPanel
				.on(EventType.dialog.bottomButtonsPanel.buttonTap, this.bottomButtonsPanelTapHandler)
				.on(EventType.dialog.bottomButtonsPanel.disabledButtonTap, this.bottomButtonsPanelDisabledTapHandler)
			;
		}

		/**
		 * @private
		 */
		unsubscribeBottomButtonsPanelEvents()
		{
			if (!Feature.isChatBottomButtonsPanelSupported)
			{
				return;
			}

			this.view.bottomButtonsPanel
				.off(EventType.dialog.bottomButtonsPanel.buttonTap, this.bottomButtonsPanelTapHandler)
				.off(EventType.dialog.bottomButtonsPanel.disabledButtonTap, this.bottomButtonsPanelDisabledTapHandler)
			;
		}

		/**
		 * @private
		 * @param {string} buttonId
		 */
		bottomButtonsPanelTapHandler(buttonId)
		{
			void this.handleOpenlineBottomPanelTap(buttonId);
		}

		/**
		 * @private
		 * @param {string} buttonId
		 */
		bottomButtonsPanelDisabledTapHandler(buttonId)
		{
			logger.log(`${this.constructor.name}.bottomButtonsPanelDisabledTapHandler: the button is disabled`, buttonId);
		}

		/**
		 * @desc The button is looked up in the panel of the current model, so a stale tap only rereads the panel.
		 * A done skip or finish keeps the loader: the finalizer closes the screen, and a reread would flash the input.
		 * @private
		 * @param {string} buttonId
		 * @return {Promise<void>}
		 */
		async handleOpenlineBottomPanelTap(buttonId)
		{
			if (this.openlineBottomPanelPendingAction)
			{
				return;
			}

			const dialogId = this.getDialogId();
			const panel = OpenlineHelper.resolveBottomPanel(ChatPermission.getOpenlineActions(dialogId));
			if (!panel?.buttons.some(({ id }) => id === buttonId))
			{
				this.textField?.update();

				return;
			}

			if (buttonId === 'transfer')
			{
				try
				{
					await OpenlineHeaderMenuController.getOrCreate({ dialogId, dialogLocator: this.locator })
						.handleAction('transfer');
				}
				catch (error)
				{
					logger.error(`${this.constructor.name}.handleOpenlineBottomPanelTap transfer error:`, error);
				}

				return;
			}

			this.setOpenlineBottomPanelPendingAction(buttonId);

			const service = serviceLocator.get('openline-service');
			let isFinalized = false;
			try
			{
				let isDone = false;
				switch (buttonId)
				{
					case 'answer':
						await service.answer(dialogId);
						break;
					case 'skip':
						isDone = await service.skip(dialogId);
						break;
					case 'finish':
						isDone = await service.finish(dialogId);
						break;
					default:
						break;
				}

				if (isDone)
				{
					isFinalized = await service.finalizeClosedChat(dialogId);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.handleOpenlineBottomPanelTap error:`, error);
			}

			// The finalizer reports whether it closed the screen: if it did not, the chat stays on screen,
			// and the loader is taken off so that its buttons act again.
			if (isFinalized)
			{
				return;
			}

			this.setOpenlineBottomPanelPendingAction(null);
		}

		/**
		 * @private
		 * @param {string|null} action
		 */
		setOpenlineBottomPanelPendingAction(action)
		{
			this.openlineBottomPanelPendingAction = action;
			this.textField?.setOpenlinePendingAction(action);
			this.textField?.update();
		}

		/**
		 * @desc A request still in flight when the screen closes must not leave the panel locked for the next open.
		 * @private
		 */
		clearOpenlineBottomPanelPendingAction()
		{
			this.openlineBottomPanelPendingAction = null;
			this.textField?.setOpenlinePendingAction(null);
		}

		/**
		 * @desc The button is resolved from the current model, so a stale tap does nothing,
		 * and the panel is reread after the service has written or rolled back the model.
		 * @private
		 * @return {Promise<void>}
		 */
		async handleOpenlineBottomButtonTap()
		{
			const dialogId = this.getDialogId();
			const button = OpenlineHelper.resolveBottomButton(ChatPermission.getOpenlineActions(dialogId));
			if (!button)
			{
				this.textField?.update();

				return;
			}

			const service = serviceLocator.get('openline-service');
			let isFinalized = false;
			try
			{
				if (button.action === 'answer')
				{
					await service.answer(dialogId);
				}
				else
				{
					const isDone = await service.finish(dialogId);
					if (isDone)
					{
						isFinalized = true;
						await service.finalizeClosedChat(dialogId);
					}
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.handleOpenlineBottomButtonTap error:`, error);
			}

			// Without the dialog in the store the text field would flash the input for a moment.
			if (isFinalized)
			{
				return;
			}

			this.textField?.update();
		}

		messageAvatarTapHandler(index, message)
		{
			const messageId = Number(message.id);
			const modelMessage = this.store.getters['messagesModel/getById'](messageId);
			if (!modelMessage)
			{
				return;
			}

			if (modelMessage.id === this.getDialog().parentMessageId)
			{
				return;
			}

			const authorId = modelMessage.authorId;
			if (authorId === 0)
			{
				return;
			}

			const user = this.store.getters['usersModel/getById'](authorId);
			if (!user)
			{
				return;
			}

			if (isCopilotMentionByGestureAvailable(this.getDialog(), user))
			{
				this.mentionCopilotBotByGesture(authorId);

				return;
			}

			if (user.bot)
			{
				return;
			}

			if (!ChatPermission.canOpenAvatarMenu(this.getDialog()))
			{
				return;
			}

			MessageAvatarMenu.createByAuthorId(authorId, {
				isBot: user.bot,
				canMention: ChatPermission.canMention(this.getDialog()),
				dialogId: this.getDialogId(),
			}).open();
			Haptics.impactMedium();
		}

		/**
		 * @private
		 * @desc Handler of a tap on the message author name (EVENT-01: [messageIndex, message.id]).
		 * @param {number} index
		 * @param {number|string} messageId
		 */
		messageUserNameTapHandler(index, messageId)
		{
			const modelMessage = this.store.getters['messagesModel/getById'](Number(messageId));
			if (!modelMessage)
			{
				return;
			}

			const authorId = modelMessage.authorId;
			if (authorId === 0)
			{
				return;
			}

			const user = this.store.getters['usersModel/getById'](authorId);
			if (!user)
			{
				return;
			}

			if (isCopilotMentionByGestureAvailable(this.getDialog(), user))
			{
				this.mentionCopilotBotByGesture(authorId);
			}
		}

		/**
		 * @private
		 * @param {number} authorId
		 */
		mentionCopilotBotByGesture(authorId)
		{
			BX.onCustomEvent(
				EventType.dialog.external.mention,
				[authorId, BBCode.user, this.getDialogId(), { atCursor: true, dedupe: true }],
			);
		}

		/**
		 * @desc Handler change text in input message zone ( native region )
		 * @param {string} text
		 */
		changeTextHandler(text)
		{
			this.inputTextVersion++;

			if (text && !ObjectUtils.isStringFullSpace(text))
			{
				this.startWriting();
				this.sendAnalyticsTypeMessageIfChatIsNotes();
			}

			this.updateDraft(text);
		}

		/**
		 * @desc Handler of the text set into the input field by the code
		 * @param {string} text
		 */
		textSetHandler(text)
		{
			this.draftManager?.textSetHandler(text);
		}

		/**
		 * @param {string} text
		 */
		updateDraft(text)
		{
			this.draftManager.changeTextHandler(text);
		}

		updateReactionRestriction()
		{
			const canSetReaction = ChatPermission.canSetReaction(this.getDialogId());
			this.view.updateRestrictions({ reaction: canSetReaction });
		}

		/**
		 * @private
		 */
		attachTapHandler()
		{
			if (this.checkCanUseAttachSheet())
			{
				void this.openAttachSheet();

				return;
			}

			this.openNativeAttachPicker();
		}

		/**
		 * Our own sheet is built for the ordinary chat only. The copilot and the AI assistant keep
		 * their own attach policy and their own entry point, and the feature does not open them.
		 *
		 * @private
		 * @return {boolean}
		 */
		checkCanUseAttachSheet()
		{
			return Feature.isAttachSurfaceAvailable
				&& [DialogWidgetType.chat, DialogWidgetType.collab].includes(this.getDialogWidgetType())
			;
		}

		/**
		 * The extension of the sheet arrives here, on the first opening. An extension that did not load
		 * leaves the tap on the native picker - the way it works with the feature switched off. The same
		 * goes for the native methods of the preview: the flag promises them, and their absence is an
		 * integration error, not a reason for a half of the new path (`AC-043`).
		 *
		 * @private
		 * @return {Promise<void>}
		 */
		async openAttachSheet()
		{
			const AttachSheet = await requireAttachSheet();
			// the first tap waits for the load, and the chat may be closed by its end
			if (this.isClosed)
			{
				return;
			}

			if (!AttachSheet)
			{
				logger.error(`${this.constructor.name}.openAttachSheet: attach sheet is unavailable`);
				this.openNativeAttachPicker();

				return;
			}

			if (!await this.prepareAttachPreview())
			{
				logger.error(`${this.constructor.name}.openAttachSheet: attachment preview is unavailable`);
				this.openNativeAttachPicker();

				return;
			}

			AttachSheet.open({
				dialogId: this.getDialogId(),
				allowedItems: this.visibleAttachItems(),
				parentWidget: this.view.ui,
				onItemSelected: (itemId) => this.attachSheetItemSelectedHandler(itemId),
			});
		}

		/**
		 * The sheet is already closed by the time the handler runs, so an action item starts exactly
		 * where it starts today: after the picker is gone.
		 *
		 * @private
		 * @param {string} itemId
		 */
		attachSheetItemSelectedHandler(itemId)
		{
			const action = this.getAttachItemAction(itemId);
			if (!action)
			{
				AnalyticsService.getInstance().sendOpenAttachSource(this.getDialogId(), itemId);
				void this.openAttachPreviewFromSheet(itemId);

				return;
			}

			void Promise.resolve()
				.then(() => action())
				.catch((error) => logger.error(
					`${this.constructor.name}.attachSheetItemSelectedHandler.catch:`,
					error,
				));
		}

		/**
		 * The link is built anew for every opening of the paperclip while no path is open, so the
		 * background and the type of the chat it passes to the preview are the current ones.
		 *
		 * @private
		 * @return {Promise<boolean>} false when the extensions or the native methods are missing
		 */
		async prepareAttachPreview()
		{
			const attachPreview = await requireAttachPreview();
			const nativeApi = attachPreview?.getNativeApi({ chatDialog: this.view.ui }) ?? null;
			if (!nativeApi)
			{
				return false;
			}

			this.previewSendService ??= new attachPreview.PreviewSendService(this.locator);
			if (!this.attachPreviewLink?.active)
			{
				this.attachPreviewLink = new attachPreview.AttachPreviewLink({
					dialogId: this.getDialogId(),
					nativeApi,
					getText: () => this.view.getInput(),
					chatContext: this.getAttachPreviewChatContext(),
					onAttachRequested: (context, onItemSelected) => {
						this.attachPreviewSheetRequestedHandler(context, onItemSelected);
					},
				});
			}

			return true;
		}

		/**
		 * @private
		 * @return {AttachPreviewChatContext}
		 */
		getAttachPreviewChatContext()
		{
			const chatContext = { dialogType: this.getDialogWidgetType() };
			const background = this.backgroundManager?.getConfiguration();
			if (Type.isPlainObject(background) && Object.keys(background).length > 0)
			{
				chatContext.background = background;
			}

			return chatContext;
		}

		/**
		 * A source tile of the sheet opens the path of the link; the result of the preview goes to the
		 * publication, an opening that ended without a preview gives nothing.
		 *
		 * @private
		 * @param {string} sourceId
		 * @return {Promise<void>}
		 */
		async openAttachPreviewFromSheet(sourceId)
		{
			const link = this.attachPreviewLink;
			if (!link)
			{
				logger.error(`${this.constructor.name}.openAttachPreviewFromSheet: no link`, sourceId);

				return;
			}

			try
			{
				const result = await link.openFromSheet(sourceId);
				// a link disposed together with the dialog has nowhere to put its result
				if (result && link === this.attachPreviewLink)
				{
					await this.previewSendService.handleResult(result);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.openAttachPreviewFromSheet.catch:`, error);
			}
		}

		/**
		 * The sheet the link asks for. The paperclip event of the sheet is sent only by the tap on the
		 * paperclip of the chat, so these openings show the sheet without it. The full sheet comes back over
		 * the chat after a source closed empty (`AC-051`); the device one is raised over the native preview
		 * and gives its choice back to the link.
		 *
		 * @private
		 * @param {AttachSheetContextId} context
		 * @param {?function(string): void} onItemSelected
		 */
		attachPreviewSheetRequestedHandler(context, onItemSelected)
		{
			const { AttachSheet, AttachSheetContext } = AttachExtensions.loaded.sheet ?? {};
			if (!AttachSheet)
			{
				logger.error(`${this.constructor.name}.attachPreviewSheetRequestedHandler: no sheet`, context);

				return;
			}

			const options = {
				context,
				dialogId: this.getDialogId(),
				allowedItems: this.visibleAttachItems(),
			};

			if (context === AttachSheetContext.full)
			{
				AttachSheet.showSheet({
					...options,
					parentWidget: this.view.ui,
					onItemSelected: (itemId) => this.attachSheetItemSelectedHandler(itemId),
				});

				return;
			}

			AttachSheet.showSheet({ ...options, onItemSelected });
		}

		/**
		 * @private
		 */
		disposeAttachPreview()
		{
			this.attachPreviewLink?.dispose();
			this.attachPreviewLink = null;
			this.previewSendService?.dispose();
			this.previewSendService = null;
		}

		/**
		 * @private
		 * @param {string} itemId
		 * @return {?Function}
		 */
		getAttachItemAction(itemId)
		{
			const actions = {
				[AttachPickerId.task]: () => this.entityManager.createTask(),
				[AttachPickerId.meeting]: () => this.entityManager.createMeeting(),
				[AttachPickerId.checkIn]: () => openCheckInDrawer(this.getDialogId()),
				[AttachPickerId.vote]: () => {
					this.entityManager.createVote((data) => this.voteManager.onVoteCreate(data));
				},
				[AttachPickerId.contact]: async () => {
					const { ContactSender } = await requireLazy(
						'im:messenger/controller/dialog/lib/contact-sender',
					) ?? {};
					if (!ContactSender)
					{
						logger.error(`${this.constructor.name}.getAttachItemAction: ContactSender is not available.`);

						return;
					}

					return new ContactSender({
						dialogId: this.getDialogId(),
						messageSender: this.messageSender,
						parentLayout: this.view.ui,
					}).open();
				},
			};

			return actions[itemId] ?? null;
		}

		/**
		 * @private
		 */
		openNativeAttachPicker()
		{
			let resolveImagePickerPromise = null;
			const closeImagePickerPromise = new Promise((resolve) => {
				resolveImagePickerPromise = resolve;
			});

			const selectedFilesHandler = (fileList) => {
				this.replyManager.startAttachingFiles(fileList);
			};

			const closeCallback = () => resolveImagePickerPromise();

			const itemSelectedCallback = (id) => {
				const action = this.getAttachItemAction(id);
				if (action)
				{
					void closeImagePickerPromise
						.then(() => action())
						.catch((error) => logger.error(
							`${this.constructor.name}.openNativeAttachPicker.closeImagePickerPromise.catch:`,
							error,
						));
				}
			};

			// the chat state the verdict is built on keeps changing after the view is created: a write
			// permission granted to an open subscriber, a bot flag that arrives late
			this.view.setAttachItemVisible(AttachPickerId.checkIn, this.canAttachCheckIn());

			this.view.showAttachPicker(
				selectedFilesHandler,
				closeCallback,
				itemSelectedCallback,
			);
		}

		/**
		 * @param {object} options
		 * @param {string} options.dialogId
		 * @param {string} options.text
		 */
		insertTextHandler({ dialogId, text })
		{
			if (dialogId !== this.getDialogId())
			{
				return;
			}

			const inputText = `${this.view.getInput()} ${text}`;
			this.view.setInput(inputText);
		}

		/**
		 * @param {object} options
		 * @param {string} options.dialogId
		 * @param {string} options.text
		 * @param {boolean} options.shouldFinishTextFieldActions
		 */
		async sendMessageExternalHandler({ dialogId, text, shouldFinishTextFieldActions = false })
		{
			if (dialogId !== this.getDialogId())
			{
				return;
			}

			await this.sendMessage(text, null, shouldFinishTextFieldActions);
		}

		async sendMessage(text, promptCode = null, shouldFinishTextFieldActions = true)
		{
			this.suggestsManager?.hide();

			return this.messageSender.sendTextMessage(text, promptCode, shouldFinishTextFieldActions);
		}

		checkOpeningBotContext()
		{
			if (!this.botContextData)
			{
				return;
			}

			logger.log(`${this.constructor.name}.checkOpeningBotContext botContextData:`, this.botContextData);

			try
			{
				if (Type.isStringFilled(this.botContextData))
				{
					this.botContextData = JSON.parse(this.botContextData);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.checkOpeningBotContext JSON.parse() error:`, error);

				return;
			}

			this.chatService.sendContext(this.getDialogId(), this.botContextData)
				.catch((error) => logger.error(
					`${this.constructor.name}.checkOpeningBotContext.sendContext.catch:`,
					error,
				));
		}

		sendAnalyticsOpenDialog()
		{
			// which contexts report no open at all is decided by the label itself, not here
			AnalyticsService.getInstance().sendChatOpen({
				dialogId: this.getDialogId(),
				context: this.openingContext,
			});
		}

		/**
		 * @private
		 */
		fileDownloadTapHandler(fileId, messageId)
		{
			logger.log('Dialog.fileDownloadTapHandler: ', fileId, messageId);
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const file = this.store.getters['filesModel/getById'](fileId);
			if (!file)
			{
				return;
			}

			void FileDownloadMenu
				.create({
					fileId: file.id,
					dialogId: this.getDialogId(),
				})
				.open();
		}

		/**
		 * Tap on the batch download caption of a file block (EVENT-02). Native runs no action of its
		 * own and only sends the message and the block ids, so the client resolves the files of that
		 * block and downloads them to the device.
		 *
		 * @private
		 * @param {string} messageId
		 * @param {string} blockId
		 */
		builderFileBlockDownloadTapHandler(messageId, blockId)
		{
			logger.log(`${this.constructor.name}.builderFileBlockDownloadTapHandler:`, messageId, blockId);
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageHelper = MessageHelper.createById(messageId);
			const files = messageHelper?.getBlockFilesByElementId(blockId) ?? [];
			if (files.length === 0)
			{
				Notification.showErrorToast();

				return;
			}

			void fileSaver({
				locator: this.locator,
				dialogId: this.getDialogId(),
				messageHelper,
				files,
				parentWidget: this.view.ui,
				isNestedSection: false,
			}).save();
		}

		/**
		 * @private
		 */
		messageFileUploadCancelTapHandler(index, message, mediaId)
		{
			logger.log(`${this.constructor.name}.messageFileUploadCancelTapHandler: `, index, message, mediaId);
			const modelMessage = this.store.getters['messagesModel/getById'](message.id);
			if (!modelMessage || !modelMessage.id || !modelMessage.files || !modelMessage.files[0])
			{
				return;
			}

			this.sendingService.cancelFileUpload(modelMessage.id, modelMessage.files, mediaId)
				.catch((error) => logger.error(
					`${this.constructor.name}.messageFileUploadCancelTapHandler.cancelFileUpload catch:`,
					error,
				));
		}

		/**
		 * @private
		 */
		replyHandler(index, message)
		{
			if (
				this.replyManager.isQuoteInProcess
				&& message.id === this.replyManager.getQuoteMessage().id
			)
			{
				return;
			}

			if (this.textField?.isHide())
			{
				return;
			}

			if (!ChatPermission.canReply(this.getDialog()))
			{
				return;
			}

			if (this.isChannel())
			{
				return;
			}

			if (this.isComment() && this.getDialog().parentMessageId === Number(message.id))
			{
				return;
			}

			this.replyManager.startQuotingMessage(message);
			this.#interruptMessageAnimation(Number(message.id));
		}

		/**
		 * @private
		 */
		readyToReplyHandler(index, message)
		{
			if (!ChatPermission.canReply(this.getDialog()))
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isChannel())
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isComment() && this.getDialog().parentMessageId === Number(message.id))
			{
				Haptics.notifyFailure();

				return;
			}

			Haptics.impactMedium();
		}

		/**
		 * @private
		 */
		async quoteTapHandler(message)
		{
			logger.log(`${this.constructor.name}.quoteTapHandler:`, message);

			if (this.replyManager.isAttachInProcess)
			{
				return;
			}

			const messageId = message.id;
			const modelMessage = this.store.getters['messagesModel/getById'](messageId);
			if (!modelMessage)
			{
				return;
			}

			await this.contextManager.goToMessageContext({
				dialogId: this.getDialogId(),
				messageId,
			});
		}

		/**
		 * @private
		 * @param {DialogId} dialogId
		 * @param {MessageId} messageId
		 * @param {MessageId} replyMessageId
		 */
		async messageQuoteTapHandler(dialogId, messageId, replyMessageId)
		{
			logger.log(`${this.constructor.name}.messageQuoteTapHandler:`, dialogId, messageId, replyMessageId);
			this.scrollManager.saveReplyMessageId(dialogId, messageId, replyMessageId);

			await this.contextManager.goToMessageContext({
				dialogId,
				messageId,
			});
		}

		/**
		 * @private
		 */
		cancelReplyHandler()
		{
			if (this.replyManager.isAttachInProcess)
			{
				this.replyManager.finishAttachingFiles();

				return;
			}

			if (this.replyManager.isEditInProcess)
			{
				this.replyManager.finishEditingMessage();

				return;
			}

			if (this.replyManager.isQuoteInProcess)
			{
				this.replyManager.finishQuotingMessage();
			}

			if (this.replyManager.isForwardInProcess)
			{
				this.replyManager.finishForwardingMessage();
			}
		}

		async deleteDialogHandler({
			dialogId,
			shouldSendDeleteAnalytics = true,
			shouldShowAlert = true,
			deleteByCurrentUserFromMobile = false,
			skipViewBack = false,
		})
		{
			if (String(this.getDialogId()) !== String(dialogId))
			{
				return;
			}

			// the chat is gone or the user is out of it (ERR-006): the open preview is asked to close
			this.attachPreviewLink?.close();

			if (deleteByCurrentUserFromMobile)
			{
				this.isChatDeletedByCurrentUserFromMobile = true;
			}

			this.isChatDeleted = true;

			if (!this.isShown)
			{
				return;
			}

			// When navigation will close this screen via popTo (nested navigation),
			// the emitter sets skipViewBack so we don't race it with our own back().
			if (!skipViewBack)
			{
				this.backOnDeletion();
			}

			if (shouldShowAlert && !this.isChatDeletedByCurrentUserFromMobile)
			{
				this.showDeletionToast();

				if (shouldSendDeleteAnalytics)
				{
					this.sendDeletionAnalytics();
				}
			}
		}

		/* endregion event handlers */

		/**
		 * @private
		 */
		backOnDeletion()
		{
			if (this.isDeletionBackRequested)
			{
				return;
			}

			this.isDeletionBackRequested = true;
			this.view.back();
		}

		/**
		 * @desc PerfPoint allows a repeated end; the point is dropped so that every exit ends it once.
		 * @private
		 */
		endOpenPerfPoint()
		{
			this.openPerfPoint?.end();
			this.openPerfPoint = null;
		}

		showDeletionToast()
		{
			if (this.internalState.chatType === DialogType.comment)
			{
				Notification.showToast(ToastType.messageNotFound);

				return;
			}

			Notification.showToast(ToastType.chatAccessDenied);
		}

		sendDeletionAnalytics()
		{
			if (this.internalState.chatType === DialogType.comment)
			{
				AnalyticsService.getInstance().sendToastShownChannelPublicationNotFound({
					chatId: this.internalState.chatId,
					parentChatId: this.internalState.parentChatId,
				});

				return;
			}

			AnalyticsService.getInstance().sendToastShownChatDelete({
				dialogId: this.getDialogId(),
				parentChatId: this.internalState.parentChatId,
				chatType: this.internalState.chatType,
				isChatOpened: true,
			});
		}

		async loadTopPage()
		{
			if (!this.messageService)
			{
				return;
			}

			await this.messageService.loadHistory();

			// The reply original may live outside the first page; rebuild its preview once the top page is in the store.
			void this.replyManager.refreshQuoteMediaPreviewIfNeeded();
		}

		loadBottomPage()
		{
			if (!this.messageService)
			{
				return;
			}

			this.messageService.loadUnread();
		}

		/**
		 * @param {object} mutation
		 * @param {object} mutation.payload
		 * @param {Array<MessagesModelState>} mutation.payload.data.messageList
		 */
		async drawMessageList(mutation)
		{
			logger.log(`${this.constructor.name}.drawMessageList`, mutation);
			const messageList = clone(mutation.payload.data.messageList);
			const breakMessages = this.store.getters['messagesModel/getBreakMessages'](this.getChatId());

			let currentDialogMessageList = [];
			messageList.forEach((message) => {
				if (message.chatId !== this.getChatId())
				{
					return;
				}

				const validateQuoteMessage = this.validateQuote(message);
				currentDialogMessageList.push({
					...validateQuoteMessage,
					reactions: this.store.getters['messagesModel/reactionsModel/getByMessageId'](message.id),
					block: this.store.getters['messagesModel/blockModel/getByMessageId'](message.id),
				});
			});

			if (!Type.isArrayFilled(currentDialogMessageList))
			{
				return;
			}

			const uniqBreakMessage = breakMessages.filter((message) => {
				return !currentDialogMessageList.some((messageObj) => messageObj.id === message.id);
			});

			if (mutation.type === 'messagesModel/setChatCollection')
			{
				let endedMessageId = mutation.payload.data.messageList[mutation.payload.data.messageList.length - 1].id;
				if (mutation.payload.actionName === 'setChatCollection' && this.view.getBottomMessage())
				{
					endedMessageId = this.view.getBottomMessage().id;
				}

				this.removeStatusFieldByEndedMessage(endedMessageId);

				if (['addList', 'add'].includes(mutation.payload.actionName))
				{
					const messages = mutation.payload.data.messageList;
					const message = messages[messages.length - 1];
					if (message.authorId === MessengerParams.getUserId())
					{
						this.setRecentNewMessage(message.id)
							.catch((err) => logger.log(
								`${this.constructor.name}.drawMessageList.setRecentNewMessage.err`,
								err,
							));
					}
				}
			}

			if (uniqBreakMessage.length > 0)
			{
				currentDialogMessageList.push(...uniqBreakMessage);
				currentDialogMessageList = currentDialogMessageList.sort(
					(a, b) => a.date.getTime() - b.date.getTime(),
				);
			}

			const parentMessage = this.getInitialPostMessage();
			if (parentMessage)
			{
				currentDialogMessageList.unshift(parentMessage);
			}

			const isOpenInTopContext = this.getDialog().lastReadId === 0 && !this.contextMessageId && this.isComment();
			if (isOpenInTopContext)
			{
				const commentInfo = this.store.getters['commentModel/getCommentInfoByCommentChatId'](this.getChatId());
				if (commentInfo?.messageId)
				{
					this.view.setContextOptions(commentInfo.messageId);
				}
			}
			await this.messageRenderer.render(currentDialogMessageList);
			this.drawStatusField();
		}

		/**
		 * @return {MessagesModelState|null}
		 */
		getInitialPostMessage()
		{
			if (!this.isComment())
			{
				return null;
			}

			const dialog = this.getDialog();

			if (dialog.hasPrevPage || Number(dialog.parentMessageId) === 0)
			{
				return null;
			}
			const message = this.store.getters['messagesModel/getById'](this.getDialog().parentMessageId);

			const validateQuoteMessage = this.validateQuote(message);

			return {
				...validateQuoteMessage,
				reactions: this.store.getters['messagesModel/reactionsModel/getByMessageId'](message.id),
				block: this.store.getters['messagesModel/blockModel/getByMessageId'](message.id),
			};
		}

		isParentMessage(messageId)
		{
			return Number(this.getDialog().parentMessageId) === Number(messageId);
		}

		/**
		 * @desc Check and validate text message quote.
		 * Does not mutate the passed message: callers may pass a store model.
		 * @param {MessagesModelState} message
		 * @return {MessagesModelState} validateQuoteMessage
		 */
		validateQuote(message)
		{
			const validateQuoteMessage = clone(message);
			if (this.replyManager.isHasQuote(validateQuoteMessage))
			{
				// Transitional gate: media/file replies arrive only from web (mobile send is gated).
				// Until native reply-with-media support ships (Feature.isReplyWithMediaAvailable),
				// render such replies as before — without the quote block. Text/sticker replies are not affected.
				if (Type.isArrayFilled(validateQuoteMessage.files) && !Feature.isReplyWithMediaAvailable)
				{
					return validateQuoteMessage;
				}

				const replyId = Number(message.params?.replyId);
				const quoteText = this.replyManager.getQuoteText({ id: replyId });
				if (Type.isStringFilled(quoteText))
				{
					// Original is in store — render the real quote.
					validateQuoteMessage.text = `${quoteText}${message.text}`;
				}
				else
				{
					// Original is absent → inaccessible to the current user. The server bundles every
					// accessible original together with the reply (additionalEntities/additionalMessages),
					// so a missing original means no access — show a neutral fallback without revealing content.
					const unavailableText = Loc.getMessage('IMMOBILE_PARSER_MESSAGE_UNAVAILABLE');
					const quoteDelimiter = '-'.repeat(54);
					const unavailableQuote = `${quoteDelimiter}\n${unavailableText}\n${quoteDelimiter}\n`;
					validateQuoteMessage.text = `${unavailableQuote}${message.text}`;
				}
			}

			return validateQuoteMessage;
		}

		/**
		 * @desc Rebuilds the text field of an open openline chat when its session or owner changes,
		 * since the right to post depends on them.
		 * @param {{ type: string, payload: MutationPayload }} mutation
		 * @private
		 */
		openlineStateUpdateHandler(mutation)
		{
			if (!this.getDialogHelper()?.isOpenlines)
			{
				return;
			}

			const { type, payload } = mutation;
			if (type === 'dialoguesModel/openlinesModel/add' || type === 'dialoguesModel/openlinesModel/update')
			{
				const chatId = this.getChatId();
				const isCurrentChatSession = Type.isArray(payload.data)
					&& payload.data.some((item) => Number(item.chatId) === chatId);
				if (isCurrentChatSession)
				{
					this.rebuildOpenlinePanel();
				}

				return;
			}

			if (
				type === 'dialoguesModel/update'
				&& String(payload.data?.dialogId) === String(this.getDialogId())
				&& !Type.isUndefined(payload.data?.fields?.owner)
			)
			{
				this.rebuildOpenlinePanel();
			}
		}

		/**
		 * @desc The text field, the header and its "more" menu depend on the session and the owner.
		 * @private
		 */
		rebuildOpenlinePanel()
		{
			this.textField?.update();
			void this.redrawHeaderButtons();
			void this.headerTitle?.renderTitle();
			this.locator?.get('openline-header-menu')?.refresh();
			this.planOpenlineBlockRebuild();
		}

		/**
		 * @desc The session gets blocked by the clock when its reply window ends, with no mutation to rebuild
		 * the panel, so the rebuild is planned for that moment. A long wait is split into portions
		 * that recount the delay, since timers do not run while the app is suspended.
		 * @private
		 */
		planOpenlineBlockRebuild()
		{
			this.cancelOpenlineBlockRebuild();
			if (!this.getDialogHelper()?.isOpenlines)
			{
				return;
			}

			const session = this.store.getters['dialoguesModel/openlinesModel/getSession'](this.getChatId());
			const blockDate = session?.blockDate ?? 0;
			const delay = blockDate * 1000 - Date.now();
			if (blockDate <= 0 || delay < 0)
			{
				return;
			}

			this.openlineBlockRebuildDate = blockDate;
			if (delay + OPENLINE_BLOCK_REBUILD_MARGIN > OPENLINE_BLOCK_TIMER_MAX_DELAY)
			{
				this.openlineBlockRebuildTimerId = setTimeout(() => {
					this.checkOpenlineBlockEnd();
				}, OPENLINE_BLOCK_TIMER_MAX_DELAY);

				return;
			}

			this.openlineBlockRebuildTimerId = setTimeout(() => {
				this.openlineBlockRebuildTimerId = null;
				this.openlineBlockRebuildDate = null;
				this.rebuildOpenlinePanel();
			}, delay + OPENLINE_BLOCK_REBUILD_MARGIN);
		}

		/**
		 * @desc A portion timer or a resumed app can come after the planned reply window end:
		 * then the panel is reread at once, otherwise the rebuild is planned again from the current clock.
		 * @private
		 */
		checkOpenlineBlockEnd()
		{
			const plannedDate = this.openlineBlockRebuildDate;
			if (plannedDate > 0 && plannedDate * 1000 < Date.now())
			{
				this.rebuildOpenlinePanel();

				return;
			}

			this.planOpenlineBlockRebuild();
		}

		/** @private */
		cancelOpenlineBlockRebuild()
		{
			if (this.openlineBlockRebuildTimerId)
			{
				clearTimeout(this.openlineBlockRebuildTimerId);
				this.openlineBlockRebuildTimerId = null;
			}

			this.openlineBlockRebuildDate = null;
		}

		/** @private */
		appActiveHandler()
		{
			this.checkOpenlineBlockEnd();
		}

		/** @private */
		syncAvailabilityChangedHandler()
		{
			void syncEntryLoader.requestOnEvent();
		}

		/**
		 * @desc The method routes the dialog handlers by the name of the action from the store
		 * @param {Object} mutation
		 * @param {MutationPayload<
		 * DialoguesUpdateData | DialoguesAddData | UsersSetData,
		 * DialoguesUpdateActions | DialoguesAddActions | UsersSetActions | CopilotUpdateData
		 * >} mutation.payload
		 * @return {Boolean}
		 * @private
		 */
		dialogUpdateHandlerRouter(mutation)
		{
			const isDialogType = mutation.type.startsWith('dialoguesModel');
			if (isDialogType && mutation.payload.data.dialogId)
			{
				const currentDialogId = String(this.getDialogId());
				const mutationDialogId = String(mutation.payload.data.dialogId);
				if (mutationDialogId !== currentDialogId)
				{
					if (this.isThreadSettingsOwnerUpdate(mutation, mutationDialogId))
					{
						this.textField.update();
					}

					return false;
				}

				this.assistantButtonManager?.cancelDictationIfUnavailable();
			}

			if (mutation.payload.data.fields?.type)
			{
				this.internalState.chatType = mutation.payload.data.fields?.type;
				if (isDialogType)
				{
					this.syncVoiceButtonSuppression(mutation.payload.data.fields.type);
				}
			}

			if (mutation.type === 'usersModel/set')
			{
				mutation.payload.data.userList.forEach((user) => {
					if (user.id === MessengerParams.getUserId())
					{
						this.view.setCurrentUserAvatar(ReactionAssetsManager.getInstance().getCurrentUserAvatarForReactions());
					}

					if (String(user.id) === this.dialogId
						&& !Type.isUndefined(user.botData.backgroundId)
					)
					{
						this.backgroundManager?.update();
					}
				});
			}

			if (
				mutation.payload.data?.fields?.role
				|| mutation.payload.data?.fields?.muteList
			)
			{
				this.textField.update();
				this.updateReactionRestriction();
			}

			if (!Type.isUndefined(mutation.payload.data?.fields?.textFieldEnabled)
				|| !Type.isUndefined(mutation.payload.data?.fields?.backgroundId)
			)
			{
				this.textField.update();
				this.backgroundManager?.update();
			}

			if (!Type.isUndefined(mutation.payload.data?.fields?.threadsEnabled))
			{
				this.redrawThreadEntryPoints();
			}

			if (!Type.isUndefined(mutation.payload.data?.fields?.containsCollaber)
				&& DialogHelper.createByDialogId(this.getDialogId())?.isCollab
			)
			{
				this.backgroundManager?.update();
			}

			if (!Type.isUndefined(mutation.payload.data?.fields?.markedId))
			{
				const markedId = Number(mutation.payload.data.fields.markedId);
				if (markedId > 0)
				{
					void this.messageRenderer.addMarkedSeparatorDynamic(markedId);
				}
			}

			// the mark of a chat without a recent row lives on the client alone, and its plate behaves
			// like the plate of a recent mark: it is drawn when the mark appears and stays for the
			// look at the feed it belongs to, even after the marked reply has been read out and the
			// mark itself is gone (CONTRACT-UNREAD-01)
			if (!Type.isUndefined(mutation.payload.data?.fields?.localMarkedId))
			{
				const localMarkedId = Number(mutation.payload.data.fields.localMarkedId);
				if (localMarkedId > 0)
				{
					void this.messageRenderer.addMarkedSeparatorDynamic(localMarkedId);
				}
			}

			switch (mutation.payload.actionName)
			{
				case 'setLastMessageViews':
				case 'incrementLastMessageViews':
					this.drawStatusField();
					break;
				case 'clearHistory':
					this.removeStatusFieldByClearedHistory(mutation.payload.data?.fields);
					break;
				case 'addParticipants':
				case 'removeParticipants':
				case 'set':
					this.checkAvailableMention(mutation);
					this.redrawHeader(mutation);
					void this.redrawHeaderButtons();
				if (mutation.payload.actionName !== 'set'
					|| !Type.isUndefined(mutation.payload.data?.fields?.userCounter)
					|| !Type.isUndefined(mutation.payload.data?.fields?.type)
				)
				{
					this.textField.update();
				}
					break;
				case 'mute':
				case 'unmute':
				{
					void this.redrawHeaderButtons();

					break;
				}

				case 'updateTariffRestrictions':
				{
					return this.messageRenderer.pushPlanLimitMessage();
				}
				case 'setCopilotGenerationState':
					break;
				default:
					this.redrawHeader(mutation);
					break;
			}

			return true;
		}

		/**
		 * @param {object} mutation
		 * @param {MutationPayload<CollabSetGuestCountData, CollabSetGuestCountActions>} mutation.payload
		 * @param {CollabSetGuestCountData} mutation.payload.data
		 */
		collabInfoUpdateHandler(mutation)
		{
			const { dialogId } = mutation.payload.data;

			if (this.dialogId !== dialogId)
			{
				return;
			}

			void this.headerTitle.renderTitle();
		}

		/**
		 * @desc The handler change status application model
		 * @param {Object} mutation
		 * @private
		 */
		applicationStatusHandler(mutation)
		{
			this.redrawHeader(mutation);

			if (mutation.payload.data && mutation.payload.data.status && !mutation.payload.data.status.value)
			{
				this.messageSender.tryResendMessages();
			}
		}

		async applicationOpenDialogIdHandler()
		{
			if (this.selectManager.isSelectMessagesModeEnabled())
			{
				await this.selectManager.disableSelectMessagesMode()
					.catch((error) => logger.error(
						`${this.constructor.name}.applicationOpenDialogIdHandler.disableSelectMessagesMode catch:`,
						error,
					));
			}
		}

		/**
		 * @desc Create new status field by current dialog data and draw it in view
		 * @param {boolean} [isCheckBottom=true]
		 * @return void
		 */
		drawStatusField(isCheckBottom = true)
		{
			const dialogModelState = this.getDialog();
			if (!dialogModelState.lastMessageId
				|| !dialogModelState.lastMessageViews
				|| !dialogModelState.lastMessageViews.firstViewer
				|| !dialogModelState.lastMessageViews.messageId)
			{
				return;
			}

			const message = this.store.getters['messagesModel/getById'](dialogModelState.lastMessageViews.messageId);
			if (Type.isNil(message?.id))
			{
				return;
			}

			const bottomMessage = this.view.getBottomMessage();
			const isDifferentFromBottomMessage = isCheckBottom && bottomMessage && message.id !== Number(bottomMessage.id);
			if (isDifferentFromBottomMessage || bottomMessage.id === MessageIdType.planLimitBanner)
			{
				return;
			}

			const isGroupDialog = DialogHelper.isDialogId(this.getDialogId());
			const statusField = new StatusField({
				lastMessageViews: dialogModelState.lastMessageViews,
				isGroupDialog,
			});

			if (this.messageService !== null)
			{
				this.messageService.createUsersReadCache();
			}
			this.view.setStatusField(statusField.type, statusField.text, statusField.additionalText);
		}

		/**
		 * @desc Remove status field in view by check equal ended message id
		 * @param {number|string} endedMessageId
		 * @return void
		 */
		removeStatusFieldByEndedMessage(endedMessageId)
		{
			const newMessageId = String(endedMessageId);
			const currentMessageId = this.messageRenderer.messageIdsStack[this.messageRenderer.messageIdsStack.length - 1];
			if (Type.isUndefined(currentMessageId) || String(currentMessageId) !== newMessageId)
			{
				this.removeStatusField();
			}
		}

		/**
		 * @desc Remove status field of a cleared history. A clear up to a border keeps the last message
		 * above it, and its views are not reset either: the field of the view stays with them.
		 * @param {?Partial<DialoguesModelState>} fields the fields the clear changed
		 * @return void
		 */
		removeStatusFieldByClearedHistory(fields)
		{
			if (!Type.isUndefined(fields?.lastMessageViews))
			{
				this.removeStatusField();
			}
		}

		/**
		 * @desc Remove status field in view
		 * @return void
		 */
		removeStatusField()
		{
			this.view.clearStatusField();
		}

		/**
		 * @param {MutationPayload<
		 * CommentsSetCommentsData | CommentsSetCountersData,
		 * CommentsSetCommentsActions | CommentsSetCountersActions
		 * >} mutation.payload
		 */
		async updateCommentRouter(mutation)
		{
			logger.log(`Dialog.updateCommentRouter ${this.dialogId}`, mutation);
			this.commentButton.redraw();
			this.floatingButtonsBarManager?.updateCommentsButton();
			const { data, actionName } = mutation.payload;
			if (!this.getDialog().inited)
			{
				return;
			}

			const actionListToRerenderHeader = [
				'subscribe',
				'unsubscribe',
			];

			// A subscribe/unsubscribe action may carry an empty list - a subscription to a discussion
			// the model knows nothing about yet.
			if (
				actionListToRerenderHeader.includes(actionName)
				&& data.commentList?.[0]?.dialogId === this.getDialogId()
			)
			{
				this.headerTitle.renderTitle()
					.catch((error) => {
						logger.error('renderTitle by subscribe/unsubscribe action error', error);
					})
				;

				this.headerButtons.render()
					.catch((error) => {
						logger.error('renderButtons by subscribe/unsubscribe action error', error);
					})
				;

				return;
			}

			const actionListToRerenderMessages = [
				'setComments',
				'setCommentsFromSync',
				'setCommentWithCounter',
				'updateComment',
				'setComment',
				'showLoader',
				'hideLoader',
			];

			if (actionListToRerenderMessages.includes(actionName))
			{
				const messageList = [];
				data.commentList.forEach((comment) => {
					const messageId = Type.isNumber(Number(comment.messageId))
						? Number(comment.messageId)
						: comment.messageId
					;

					if (this.messageRenderer.isMessageRendered(Number(messageId)))
					{
						const message = this.store.getters['messagesModel/getById'](messageId);
						messageList.push(this.validateQuote(message));
					}
				});
				logger.log(
					`${this.constructor.name}.updateCommentRouter: update messages by comment info data`,
					messageList,
				);

				if (messageList.length === 0)
				{
					return;
				}

				await this.messageRenderer.render(messageList, 'commentInfo');

				return;
			}

			if (actionName === 'setCounters')
			{
				const messageList = [];
				Object.entries(data.chatCounterMap).forEach(([channelChatId, countersMap]) => {
					if (this.getChatId() !== Number(channelChatId))
					{
						return;
					}

					Object.entries(countersMap).forEach(([commentChatId, counter]) => {
						const comment = this.store.getters['commentModel/getCommentInfoByCommentChatId'](Number(
							commentChatId,
						));
						if (this.messageRenderer.isMessageRendered(comment?.messageId))
						{
							const message = this.store.getters['messagesModel/getById'](comment.messageId);
							messageList.push(this.validateQuote(message));
						}
					});
				});
				logger.log(
					`${this.constructor.name}.updateCommentRouter: update messages by new unread comment counters`,
					messageList,
				);
				if (messageList.length === 0)
				{
					return;
				}

				await this.messageRenderer.render(messageList, 'commentInfo');
			}
		}

		/**
		 *
		 * @param {MutationPayload<
		 * CommentsDeleteChannelCountersData,
		 * CommentsDeleteChannelCountersActions
		 * >} mutation.payload
		 */
		deleteChannelCountersHandler(mutation)
		{
			logger.log(`Dialog.deleteChannelCountersHandler ${this.dialogId}`, mutation);
			this.commentButton.redraw();

			if (mutation.payload.data.channelId !== this.getChatId())
			{
				return;
			}
			const { commentChatIdList } = mutation.payload.data;
			this.updateMessagesByCommentChatIdList(commentChatIdList);
		}

		/**
		 * @param {MutationPayload<CounterSetData, CounterSetActions>} payload
		 */
		setCounterHandler = ({ payload }) => {
			const { data } = payload;

			const chatId = this.getChatId();

			if (chatId === 0)
			{
				return;
			}

			if (this.hostsDiscussions())
			{
				const hasUpdatingChannelComments = data.counterList
					.some((counterState) => counterState.parentChatId === chatId);

				if (hasUpdatingChannelComments)
				{
					this.floatingButtonsBarManager?.updateCommentsButton();

					const commentChatIdList = data.counterList.map((counterState) => counterState.chatId);

					this.updateMessagesByCommentChatIdList(commentChatIdList);
				}
			}

			const currentChatCounterState = data.counterList
				.find((counterState) => counterState.chatId === chatId)
			;
			if (!Type.isPlainObject(currentChatCounterState))
			{
				return;
			}

			const counter = currentChatCounterState.counter;
			if (this.floatingButtonsBarManager)
			{
				this.floatingButtonsBarManager.setNewMessageCounter(counter);
			}
			else
			{
				this.view.setNewMessageCounter(counter);
			}
		};

		/**
		 * @param {MutationPayload<CounterDeleteData, CounterDeleteActions>} payload
		 */
		deleteCounterHandler = ({ payload }) => {
			const { chatIdList, parentChatIdList } = payload.data;

			const currentChatId = this.getChatId();

			if (this.hostsDiscussions())
			{
				// The mirror of the prefilter of setCounterHandler: the action of the model names the
				// parents the deleted counters hung on, so a chat that fathers none of them walks
				// neither the collection of the plates nor the button. A payload without the key is
				// read as "not known" and keeps the work, the same way it happened before.
				const hasDeletedDiscussionCounters = !Type.isArray(parentChatIdList)
					|| parentChatIdList.includes(currentChatId);

				if (hasDeletedDiscussionCounters)
				{
					this.updateMessagesByCommentChatIdList(chatIdList);
					this.floatingButtonsBarManager?.updateCommentsButton();
				}
			}

			if (!chatIdList.includes(currentChatId))
			{
				return;
			}

			if (this.floatingButtonsBarManager)
			{
				this.floatingButtonsBarManager.setNewMessageCounter(0);
			}
			else
			{
				this.view.setNewMessageCounter(0);
			}
		};

		stickerPackUpdateHandler = () => {
			void this.replyManager.refreshQuoteMediaPreviewIfNeeded();
		};

		stickerPackDeleteHandler = ({ payload }) => {
			const { packId, packType } = payload.data;

			const messageList = this.store.getters['messagesModel/getByChatId'](this.getChatId());

			const messagesToUpdate = messageList
				.filter((message) => {
					if (!Type.isPlainObject(message.stickerParams))
					{
						return false;
					}

					return message.stickerParams.packId === packId && message.stickerParams.packType === packType;
				})
				.map((message) => this.validateQuote(message))
			;

			this.messageRenderer.render(messagesToUpdate);
		};

		stickerPackDeleteStickersHandler = ({ payload }) => {
			const { packId, packType, ids } = payload.data;

			const messageList = this.store.getters['messagesModel/getByChatId'](this.getChatId());

			const messagesToUpdate = messageList
				.filter((message) => {
					if (!Type.isPlainObject(message.stickerParams))
					{
						return false;
					}

					return message.stickerParams.packId === packId
						&& message.stickerParams.packType === packType
						&& ids.includes(message.stickerParams.id)
					;
				})
				.map((message) => this.validateQuote(message))
			;

			this.messageRenderer.render(messagesToUpdate);
		};

		updateMessagesByCommentChatIdList(commentChatIdList)
		{
			const updateMessageList = [];
			for (const commentChatId of commentChatIdList)
			{
				const commentInfo = this.store.getters['commentModel/getCommentInfoByCommentChatId'](commentChatId);
				if (!commentInfo)
				{
					continue;
				}

				const modelMessage = this.store.getters['messagesModel/getById'](commentInfo.messageId);
				if ('id' in modelMessage)
				{
					updateMessageList.push(this.validateQuote(modelMessage));
				}
			}

			if (updateMessageList.length === 0)
			{
				return;
			}

			this.messageRenderer.render(updateMessageList, 'commentInfo')
				.catch((error) => {
					logger.error(`${this.constructor.name}.deleteChannelCountersHandler error`, error);
				})
			;
		}

		/**
		 * @desc The point a thread is started from is drawn per message, from the switch of the chat
		 * that keeps the thread settings. The switch belongs to the chat and not to any message, so
		 * nothing else brings the change to the messages already on screen: without this they keep
		 * the entry they were drawn with until the chat is reopened (AC-041, AC-042).
		 * @private
		 */
		redrawThreadEntryPoints()
		{
			this.messageRenderer.redrawRenderedMessages()
				.catch((error) => {
					logger.error(`${this.constructor.name}.redrawThreadEntryPoints error`, error);
				})
			;
		}

		/**
		 * @desc The method routes the handlers by the name of the action from the store
		 * @param {Object} mutation
		 * @private
		 */
		messageUpdateHandlerRouter(mutation)
		{
			if (mutation.payload.actionName === 'updateReactionState')
			{
				return;
			}

			if (mutation.payload.actionName === 'updateBlockState')
			{
				return;
			}

			if (mutation.payload.actionName === 'notifyVideoProcessingProgress')
			{
				this.updateVideoProcessingProgressHandler(mutation);

				return;
			}

			if (mutation.payload.actionName === 'updateLoadTextProgress')
			{
				this.updateProgressFileHandler(mutation);
			}
			else
			{
				void this.redrawMessage(mutation);
			}
		}

		/**
		 * @param {Object} mutation
		 */
		async blockUpdateHandler(mutation)
		{
			const { messageId, elementId } = mutation.payload.data;
			const { actionName } = mutation.payload;

			if (!this.messageRenderer.isMessageRendered(messageId))
			{
				return;
			}

			const modelMessage = this.store.getters['messagesModel/getById'](messageId);
			if (!modelMessage)
			{
				return;
			}

			const animated = actionName !== 'updateElement';

			// renderMessageBlock is a native API that expects "blockId" parameter
			await this.messageRenderer.renderMessageBlock(
				modelMessage,
				elementId,
				{
					animated,
				},
			);
		}

		async voteMessageUpdateHandler(mutation)
		{
			const { actionName, data } = mutation.payload;

			if (actionName === 'add')
			{
				return;
			}

			const preparedMessages = data.voteList.map((vote) => this.getPreparedRedrawMessage(vote)).filter(Boolean);

			if (Type.isArrayFilled(preparedMessages))
			{
				await this.messageRenderer.render(preparedMessages, 'vote');
			}
		}

		/**
		 *  @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
		 */
		async redrawMessage({ payload } = {})
		{
			const messages = this.getMessagesWithReplied(payload);
			const validateQuoteMessages = messages.map((message) => this.getPreparedRedrawMessage(message));

			const filteredValidateQuoteMessages = validateQuoteMessages.filter(
				(validateQuoteMessage) => validateQuoteMessage !== null,
			);

			if (filteredValidateQuoteMessages.length !== validateQuoteMessages.length)
			{
				logger.warn(
					`${this.constructor.name}.redrawMessage.getPreparedRedrawMessage: missed messages:`,
					payload.data.messageList.length - validateQuoteMessages.length,
				);
			}

			await this.messageRenderer.render(
				filteredValidateQuoteMessages,
				this.getSectionUpdateBlock(payload),
			);
		}

		/**
		 * @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
		 * @return {string|null}
		 */
		getSectionUpdateBlock(payload)
		{
			let sectionCodeToUpdate = null;
			if (payload.actionName === 'updateVisualState')
			{
				sectionCodeToUpdate = DialogViewUpdatingBlocksType.aiAnimation;
			}

			return sectionCodeToUpdate;
		}

		/**
		 * @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
		 * @return {Array<MessagesModelState>}
		 */
		getMessagesWithReplied(payload)
		{
			const messages = [];
			const messagesId = [];
			if (payload.actionName === 'updateList')
			{
				payload.data.messageList.forEach((message) => {
					messages.push(message);
					messagesId.push(message.id);
				});
			}
			else
			{
				messagesId.push(payload.data.id);
				messages.push(payload.data);
			}

			const repliedMessages = this.store.getters['messagesModel/getByReplyIds'](messagesId, this.getChatId());

			return [...messages, ...repliedMessages];
		}

		/**
		 *  @param {MessageUpdateData} messagesUpdateData
		 *  @return {MessagesModelState|null}
		 */
		getPreparedRedrawMessage(messagesUpdateData)
		{
			let messageId = messagesUpdateData.id;
			if (Uuid.isV4(messageId))
			{
				messageId = messagesUpdateData.fields.id || messageId;
			}

			const message = this.store.getters['messagesModel/getById'](messageId);
			if (message?.chatId !== this.getChatId() && !this.isParentMessage(messageId))
			{
				return null;
			}

			return this.validateQuote(message);
		}

		/**
		 * @desc Method is calling view -> native method for update load text progress in message
		 * @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
		 * @return {Boolean}
		 * @private
		 */
		updateProgressFileHandler({ payload = {} })
		{
			const messageId = payload?.data?.id;
			const fields = payload?.data?.fields;

			const message = this.store.getters['messagesModel/getById'](messageId);
			if (!message || message.chatId !== this.getChatId())
			{
				return false;
			}
			const isGallery = message.files.length > 1;

			const file = this.store.getters['filesModel/getById'](fields.uploadFileId || message.files[0]);
			if (!file)
			{
				return false;
			}

			const data = {
				messageId,
				currentBytes: file.uploadData.byteSent,
				totalBytes: file.uploadData.byteTotal,
				textProgress: isGallery ? '' : fields.loadText,
				mediaId: fields.uploadFileId,
			};

			return this.view.updateUploadProgressByMessageId(data);
		}

		/**
		 * @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
		 * @return {boolean}
		 */
		updateVideoProcessingProgressHandler({ payload = {} })
		{
			const messageId = payload?.data?.id;
			const text = payload?.data?.text;
			const uploadFileId = payload?.data?.uploadFileId;

			if (
				!Type.isStringFilled(messageId)
				|| !Type.isStringFilled(text)
				|| !Type.isStringFilled(uploadFileId)
			)
			{
				return false;
			}

			const message = this.store.getters['messagesModel/getById'](messageId);
			if (
				!message
				|| message.chatId !== this.getChatId()
				|| !Type.isArrayFilled(message.files)
				|| !message.files.includes(uploadFileId)
				|| !this.store.getters['filesModel/getById'](uploadFileId)
			)
			{
				return false;
			}

			if (message.files.length > 1)
			{
				return this.view.updateLoadTextByMessageId({
					messageId,
					text,
					mediaId: uploadFileId,
				});
			}

			return this.view.updateLoadTextByMessageId({ messageId, text });
		}

		/**
		 * @param {MutationPayload<MessagesDeleteData, MessagesDeleteActions>} payload
		 */
		async deleteMessage({ payload })
		{
			this.messageMenu.hide();
			const { id: messageId, messageIdList } = payload.data;
			if (this.isEditedMessageDeleted(messageId, messageIdList))
			{
				this.replyManager.finishEditingMessage();
			}

			const removedDraft = await this.draftManager.removeDraftByMessageId(messageId);

			if (removedDraft)
			{
				this.view.clearInput();
				void this.view.removeInputQuote();
			}

			await this.messageRenderer.delete(messageIdList);
		}

		/**
		 * @param {number|string} messageId
		 * @param {Array<number|string>} messageIdList
		 * @return {boolean}
		 */
		isEditedMessageDeleted(messageId, messageIdList)
		{
			if (!this.replyManager?.isEditInProcess)
			{
				return false;
			}

			const editMessageId = this.replyManager.getEditMessage()?.id;
			if (!editMessageId)
			{
				return false;
			}

			const deletedIdList = Type.isArray(messageIdList) ? [...messageIdList, messageId] : [messageId];

			return deletedIdList.some((id) => String(id) === String(editMessageId));
		}

		/**
		 * @param {MutationPayload<MessagesDeleteByChatIdData, MessagesDeleteByChatIdActions>} payload
		 */
		async deleteMessagesByChatId({ payload })
		{
			const { chatId } = payload.data;
			if (chatId !== this.getChatId())
			{
				return;
			}

			this.messageMenu.hide();
			await this.messageRenderer.clearHistory();
			this.showWelcomeScreenOrSuggests();
			this.pinManager?.redrawPinPanel();
			if (this.selectManager.isSelectMessagesModeEnabled())
			{
				await this.selectManager.disableSelectMessagesMode()
					.catch((error) => logger.error(
						`${this.constructor.name}.deleteMessagesByChatId.disableSelectMessagesMode catch:`,
						error,
					));
			}

			this.view.hideScrollToNewMessagesButton();
		}

		showWelcomeScreenOrSuggests()
		{
			this.suggestsManager?.show();
			if (!this.suggestsManager?.isShown)
			{
				this.view.showWelcomeScreen();
			}
		}

		/**
		 * @private
		 * @param {Object} mutation
		 * @param {MessengerStoreMutation} mutation.type
		 * @param {any} mutation.payload
		 */
		redrawHeader(mutation)
		{
			if (mutation.type === 'usersModel/set')
			{
				const opponent = mutation.payload.data.userList
					.find((user) => user.id.toString() === this.getDialogId().toString())
				;
				if (opponent)
				{
					void this.headerTitle.renderTitle();
				}
			}
			else if (mutation.type === 'applicationModel/setStatus')
			{
				void this.headerTitle.renderTitle();
			}
			else
			{
				const dialogId = mutation.payload.data.dialogId;
				if (dialogId === this.getDialogId() || String(dialogId) === this.getDialogId())
				{
					void this.headerTitle.renderTitle();
				}
			}
		}

		async redrawHeaderButtons()
		{
			await this.headerButtonsControllerInitedPromise;

			return this.headerButtons.render();
		}

		/**
		 * @private
		 * @param {Object} mutation
		 * @void
		 */
		checkAvailableMention(mutation)
		{
		}

		/**
		 * @param {MutationPayload<DialoguesClearAllCountersData, DialoguesClearAllCountersActions>} mutation.payload
		 */
		dialogClearAllCountersHandler(mutation)
		{
			this.view.setNewMessageCounter(0);
		}

		deleteCurrentDialog()
		{
			this.store.dispatch('recentModel/delete', { id: this.getDialogId() })
				.then(() => serviceLocator.get('tab-counters').update())
				.catch((err) => logger.log(
					`${this.constructor.name}.deleteCurrentDialog.recentModel/delete.catch:`,
					err,
				))
			;
			this.store.dispatch('dialoguesModel/delete', { id: this.getDialogId() });
			this.store.dispatch('usersModel/delete', { id: this.getDialogId() });
		}

		openWebDialog(options)
		{
			return new Promise((resolve) => {
				if (Type.isStringFilled(options.userCode))
				{
					WebDialog.getOpenlineDialogByUserCode(options.userCode)
						.then((dialog) => {
							// eslint-disable-next-line no-param-reassign
							options.dialogId = dialog.dialog_id;
							if (options.dialogId === 0 && Type.isStringFilled(options.fallbackUrl))
							{
								Application.openUrl(options.fallbackUrl);

								return;
							}

							WebDialog.open(options);
						})
						.catch((err) => {
							logger.log(
								`${this.constructor.name}.openWebDialog.getOpenlineDialogByUserCode.catch:`,
								err,
							);
						})
					;

					return;
				}

				if (Type.isNumber(options.sessionId))
				{
					WebDialog.getOpenlineDialogBySessionId(options.sessionId)
						.then((dialog) => {
							// eslint-disable-next-line no-param-reassign
							options.dialogId = dialog.dialog_id;
							if (options.dialogId === 0 && Type.isStringFilled(options.fallbackUrl))
							{
								Application.openUrl(options.fallbackUrl);

								return;
							}

							WebDialog.open(options);
						})
						.catch((err) => {
							logger.log(
								`${this.constructor.name}.openWebDialog.getOpenlineDialogBySessionId.catch:`,
								err,
							);
						})
					;

					return;
				}

				WebDialog.open(options);
				resolve();
			});
		}

		static getOpenDialogParams(options = {})
		{
			const {
				dialogId,
				dialogTitleParams,
			} = options;

			return WebDialog.getOpenDialogParams(dialogId, dialogTitleParams);
		}

		static getOpenLineParams(options)
		{
			return WebDialog.getOpenLineParams(options);
		}

		createAudioCall()
		{
			void CallManager.getInstance().createAudioCall(this.getDialogId());
		}

		createVideoCall()
		{
			void CallManager.getInstance().createVideoCall(this.getDialogId());
		}

		/**
		 * @desc Call dialog rest request writing message method
		 * @param {string} dialogId
		 */
		startWriting(dialogId = this.getDialogId())
		{
			if (!this.isAvailableInternet())
			{
				return;
			}

			this.inputActionManager.startWriting();
		}

		isAvailableInternet()
		{
			return this.store.getters['applicationModel/getNetworkStatus']();
		}

		/**
		 * @desc Call dialog rest request record voice message method
		 * @param {string} dialogId
		 */
		startRecordVoiceMessage(dialogId = this.getDialogId())
		{
			if (!this.isAvailableInternet())
			{
				return;
			}

			this.inputActionManager.startRecordVoice();
		}

		/**
		 * @desc Join to chat current user
		 * @private
		 */
		joinUserChat()
		{
			this.chatService.joinChat(this.getDialogId())
				.catch((data) => logger.error(`${this.constructor.name}.joinUserChat.joinChat.error`, data))
			;
		}

		/**
		 * @desc Set recent item new message
		 * @param {string|number} messageId
		 * @return {Promise}
		 */
		async setRecentNewMessage(messageId)
		{
			return this.messageSender.setRecentNewMessage(messageId);
		}

		/**
		 * @return {boolean}
		 */
		isHistoryLimitExceeded()
		{
			return DialogHelper.createByModel(this.getDialog())?.isHistoryLimitExceeded;
		}

		/**
		 * @return {Promise}
		 */
		setPlanLimitsBanner()
		{
			// FIXME change to pushMessages, when Android is ready to add,
			//  an empty field for the status field in the push\add methods
			return this.view.setMessages([this.messageRenderer.getPlanLimitMessage()])
				.catch((error) => logger.error(
					`${this.constructor.name}.setPlanLimitsBanner catch:`,
					error,
				));
		}

		/**
		 * @return {void}
		 */
		sendAnalyticsShowBannerByStart()
		{
			AnalyticsService.getInstance().sendAnalyticsShowBannerByStart({ dialog: this.getDialog() });
		}

		sendAnalyticsTypeMessageIfChatIsNotes()
		{
			const draftModel = this.store.getters['draftModel/getById'](this.getDialogId());
			if (!draftModel && this.isNotes())
			{
				AnalyticsService.getInstance().sendTypeMessageChatNotes();
			}
		}

		onShowScrollToNewMessageButton = () => {
			this.floatingButtonsBarManager?.showScrollToNewMessagesButton();
		};

		onHideScrollToNewMessageButton = () => {
			this.floatingButtonsBarManager?.hideScrollToNewMessagesButton();
		};

		setAssistantButtons()
		{
			this.assistantButtonManager?.buildInitialButtons();
		}

		/**
		 * @param {number} messageId
		 */
		#interruptMessageAnimation(messageId)
		{
			if (this.aiTaskIndicationManager?.isMessageOfOperation?.(messageId))
			{
				// Every message the task is built from is left alone, not the anchor alone: the indication
				// frame lives in the very visualState the interruption overwrites, and an interrupted status
				// makes the frame builder return null -- the glow of that message would go dark until the next
				// status arrives, and after the terminal frame it would not come back at all.
				logger.log(`${this.constructor.name}.interruptMessageAnimation skipped: ai task message`, messageId);

				return;
			}

			const payloadParams = {
				id: messageId,
				fields: {
					visualState: { aiTaskStatus: AiTasksStatusType.animationInterrupted },
				},
			};

			this.store.dispatch('messagesModel/updateVisualState', payloadParams);
		}

		/**
		 * @desc Send button v2 config (native feature 'chat_send_button_v2') is delivered at widget
		 *       open time only for the one-on-one copilot dialog where the stop state is actually
		 *       activated (matches MessageSender.isStopStateActive), so the ordinary send button in
		 *       other chats keeps its native default rendering. The native side registers the state
		 *       models at open time only, so the optimistic first open of a new copilot chat (when
		 *       the dialog model is not yet in the store and isCopilotDirect can't be resolved) is
		 *       detected by widget type instead.
		 * @return {boolean}
		 */
		checkCanConfigureStopSendButton()
		{
			if (!Feature.isStopGenerationAvailable)
			{
				return false;
			}

			return Boolean(this.getDialogHelper()?.isCopilotDirect)
				|| this.isOptimisticCopilotDirectOpen();
		}

		/**
		 * @desc Optimistic first open of a newly created one-on-one copilot chat: the widget type
		 *       is copilot and the chat is being created, so it is always direct (user + bot).
		 * @return {boolean}
		 */
		isOptimisticCopilotDirectOpen()
		{
			return this.openingContext === OpenDialogContextType.chatCreation
				&& this.getDialogWidgetType() === DialogWidgetType.copilot;
		}

		/**
		 * @desc Builds the native input buttons for dictation, bot commands and scheduled messages.
		 * An explicit model replaces the native button set, so it includes attach and sticker.
		 * @return {{ left: object[], right: object[] } | undefined}
		 */
		buildInputButtons()
		{
			if (this.assistantButtonManager?.isDictationEnabled === true)
			{
				this.hadDictationInputButton = true;
				// the dictation mode takes the attachments away while it is on (SC-001, step 3)
				const isDictationOn = this.assistantButtonManager?.isDictationBusy === true;
				const left = this.checkCanHaveAttachments() && !isDictationOn ? [{ id: 'attach' }] : [];
				// an explicit model replaces the whole native set, so everything the set used to hold
				// has to be reproduced here
				const right = [];
				if (this.checkCanShowStickerButton())
				{
					right.push({ id: 'sticker' });
				}

				// while the speech is recorded the button leaves the panel: the row of the mode is in charge;
				// while it is recognised the button comes back disabled
				const isDictationTranscribing = this.assistantButtonManager?.isDictationTranscribing === true;
				if (!isDictationOn || isDictationTranscribing)
				{
					right.push({
						id: DICTATION_INPUT_BUTTON_ID,
						icon: {
							name: Icon.VOICE_TO_MESSAGE_AI.getIconName(),
							tintColor: Color.base3.toHex(),
						},
						// the native side dims a disabled button and drops its taps
						enabled: !isDictationTranscribing,
					});
				}

				return { left, right };
			}

			const dialogHelper = this.getDialogHelper();
			const withSlashCommand = this.checkCanShowSlashCommandButton(dialogHelper);
			const withScheduledMessage = this.checkCanShowScheduledMessageButton(dialogHelper);

			if (!withSlashCommand && !withScheduledMessage)
			{
				if (!this.hadDictationInputButton)
				{
					return undefined;
				}

				const left = this.checkCanHaveAttachments() ? [{ id: 'attach' }] : [];
				const right = this.checkCanShowStickerButton() ? [{ id: 'sticker' }] : [];

				return { left, right };
			}

			const left = [];
			if (this.checkCanHaveAttachments())
			{
				left.push({ id: 'attach' });
			}

			if (withSlashCommand)
			{
				left.push({
					id: 'slashCommand',
					icon: {
						name: Icon.COMMANDS.getIconName(),
						tintColor: (this.isSlashCommandPanelOpen ? Color.accentMainPrimaryalt : Color.base4).toHex(),
					},
				});
			}

			const right = [];
			if (withScheduledMessage)
			{
				const hasScheduledMessages = this.scheduledMessagePresenceManager?.getButtonValue() === true;
				right.push({
					id: ScheduledMessageEntryPointId.inputButton,
					icon: {
						// the glyph of the feature, the same one the sidebar row and the rows of
						// the section carry
						name: Icon.PLANNING_2.getIconName(),
						// accented only while the chat holds scheduled messages of the current user
						tintColor: (hasScheduledMessages ? Color.accentMainPrimary : Color.base4).toHex(),
					},
				});
			}

			if (this.checkCanShowStickerButton())
			{
				right.push({ id: 'sticker' });
			}

			return { left, right };
		}

		/**
		 * @desc Whether the "/" button of the bot commands belongs in the input row: a 1:1 bot chat
		 * on a build and a portal that have the commands. Copilot and the AI assistant are bots of
		 * their own kind with their own UX and stay out.
		 * @param {DialogHelper|null} dialogHelper
		 * @return {boolean}
		 */
		checkCanShowSlashCommandButton(dialogHelper)
		{
			if (!Feature.isChatBotCommandsButtonAvailable)
			{
				return false;
			}

			return dialogHelper?.isBot === true && !dialogHelper.isCopilot && !dialogHelper.isAiAssistant;
		}

		/**
		 * @desc Whether the scheduling button belongs in the input row: the common gate of the
		 * feature and a chat type from the whitelist - the same pair the sidebar row asks about.
		 * Copilot and the AI assistant are left out with their input row: it is arranged natively,
		 * and an explicit model would replace what the native side draws there.
		 *
		 * The right to post is deliberately not asked here: the text field hides itself by that very
		 * right in the same update pass, while a dialog opened from a cold cache has no permissions
		 * yet and would lose the button until something else redrew the row.
		 * @param {DialogHelper|null} dialogHelper
		 * @return {boolean}
		 */
		checkCanShowScheduledMessageButton(dialogHelper)
		{
			if (!Feature.isScheduledMessagesAvailable)
			{
				return false;
			}

			if (!dialogHelper || dialogHelper.isCopilot || dialogHelper.isAiAssistant)
			{
				return false;
			}

			return ScheduledMessageChatTypes.includes(dialogHelper.dialogModel?.type);
		}

		/**
		 * @desc A tap on a button of the input row. The event is shared by the whole row, the
		 * built-in buttons included, so a foreign identifier is left to its owner.
		 *
		 * The button leads to the records of the chat and to nothing else: planning the text being
		 * typed belongs to the send button, the way the web keeps it behind the send button too.
		 * @private
		 * @param {string} id
		 */
		scheduledMessageButtonTapHandler(id)
		{
			if (id !== ScheduledMessageEntryPointId.inputButton)
			{
				return;
			}

			void this.openScheduledMessageSection();
		}

		/**
		 * @desc The v2 send button is delivered at widget open time: for the copilot dialog because
		 * of its stop state, for a chat with scheduling because the native side attaches the long
		 * press of the send button to the v2 button alone - the legacy button has no such gesture.
		 * The copilot set comes first: it carries the look of the assistant.
		 * @private
		 * @return {{ disabled: SendButtonModel, filled: SendButtonModel, edit: SendButtonModel, stop: SendButtonModel }|null}
		 */
		getSendButtonWidgetConfig()
		{
			if (this.checkCanConfigureStopSendButton())
			{
				return getSendButtonConfig();
			}

			if (this.checkCanShowScheduledMessageButton(this.getDialogHelper()))
			{
				return getDefaultSendButtonConfig();
			}

			return null;
		}

		/**
		 * @desc The long press of the send button, the mobile counterpart of the send menu of the
		 * web. The native side swallows the send that would follow the press, so the menu is the
		 * whole answer to the gesture. With the row standing empty there is nothing to plan
		 * (AC-001), and no menu is shown.
		 * @private
		 */
		sendButtonLongTapHandler()
		{
			if (!this.checkCanShowScheduledMessageButton(this.getDialogHelper()))
			{
				return;
			}

			if (!Type.isStringFilled(this.view.textField.getText().trim()))
			{
				return;
			}

			this.view.textField.showActionButtonPopupMenu(
				this.getScheduledMessageMenuItems(),
				[{ id: SCHEDULED_MESSAGE_MENU_SECTION_CODE, title: '' }],
			);
		}

		/**
		 * @desc The choice made in the menu of the input row. The menu channel is one for the whole
		 * text field, so an identifier of somebody else's item is left to its owner.
		 * @private
		 * @param {string} itemId
		 */
		scheduledMessageMenuItemTapHandler(itemId)
		{
			if (itemId === ScheduledMessageEntryPointId.menuSendLater)
			{
				this.openScheduledMessageSheet();
			}
		}

		/**
		 * @private
		 * @return {Array<TextFieldMenuItem>}
		 */
		getScheduledMessageMenuItems()
		{
			return [
				{
					id: ScheduledMessageEntryPointId.menuSendLater,
					title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_SCHEDULED_MESSAGE_MENU_SEND_LATER'),
					sectionCode: SCHEDULED_MESSAGE_MENU_SECTION_CODE,
					iconName: Icon.CLOCK.getIconName(),
				},
			];
		}

		/**
		 * @desc The text of the input row is the whole record, so the chat has nothing left to ask
		 * about and the item leads straight to the choice of the moment. The text is handed over as
		 * it is and stays where it is: the scheduling decides for itself whether the network allows
		 * it, and a refused attempt must leave the user everything typed.
		 * @private
		 */
		openScheduledMessageSheet()
		{
			const scheduledTextVersion = this.inputTextVersion;

			ScheduledMessageSheet.open({
				chatId: this.getChatId(),
				dialogId: this.getDialogId(),
				text: this.view.textField.getText(),
				parentWidget: this.view.ui,
				onScheduled: () => {
					this.clearInputAfterScheduling(scheduledTextVersion);
				},
			});
		}

		/**
		 * @desc The section is a screen of its own and is loaded on demand, the way the sidebar
		 * loads it.
		 * @private
		 * @return {Promise<void>}
		 */
		async openScheduledMessageSection()
		{
			const { ScheduledMessageSection } = await requireLazy(
				'im:messenger/controller/scheduled-message/section',
			) ?? {};

			if (!ScheduledMessageSection)
			{
				logger.error(`${this.constructor.name}.openScheduledMessageSection: section is not available`);

				return;
			}

			void new ScheduledMessageSection({ dialogId: this.getDialogId() }).open(this.view.ui);
		}

		/**
		 * @desc The text has left the chat for the server, so the input row parts with it - the draft
		 * included, or the next opening of the chat would restore a text that is already planned.
		 * Clearing the field raises no native text-change event, so the draft is dropped by hand
		 * instead of through the handler that usually keeps it in step with the field.
		 * A text edited while the server was answering is not the planned one, and both stay.
		 * The version is compared instead of the text: a chat closed in the meantime has no field
		 * to read, while its version stopped with the last edit.
		 * @private
		 * @param {number} scheduledTextVersion
		 */
		clearInputAfterScheduling(scheduledTextVersion)
		{
			if (this.inputTextVersion !== scheduledTextVersion)
			{
				return;
			}

			this.view.clearInput();
			void this.draftManager?.clearDraft();
		}

		/**
		 * Контекстное меню сообщения в личном чате уже: списка аудитории с именами в нём нет.
		 * @return {boolean}
		 */
		checkIsPrivateChat()
		{
			const dialogType = this.getDialog()?.type;

			return dialogType === DialogType.user || dialogType === DialogType.private;
		}

		getWidgetSettings(props)
		{
			const inputButtons = this.buildInputButtons();

			return {
				dialogId: this.getDialogId(),
				reactions: this.buildReactionWidgetSettings(),
				autoplayVideo: Feature.isAutoplayVideoEnabled,
				autoSaveFiles: Feature.isAutoSaveFilesEnabled,
				isBitrixGptV1Enabled: Feature.isBitrixGptV2Available,
				textField: {
					showStickerButton: this.checkCanShowStickerButton(),
					...(this.getSendButtonWidgetConfig() ? { sendButton: this.getSendButtonWidgetConfig() } : {}),
				},
				code: this.dialogCode,
				dialogType: this.getDialogWidgetType(),
				// The raw dialog.type, the only thing the native side has to pick the glyph of the
				// discussion pill: dialogType above answers messenger/collab and reports every channel
				// as a messenger. An absent or unknown value is read there as a channel, which is what
				// keeps the plate of channel comments looking as it did (AC-006).
				chatType: this.store.getters['dialoguesModel/getById'](this.getDialogId())?.type ?? '',
				canHaveAttachments: this.checkCanHaveAttachments(),
				defaultRecordMediaType: this.inputRecordManager.recordMediaType,
				canRecordAudio: this.checkCanRecordAudio(),
				keyboardOverContent: this.checkNeedKeyboardOverContent(),
				canRecordVideo: this.checkCanRecordVideo(),
				audioRecordFormat: getAudioRecordFormat(),
				pinPanel: this.pinManager?.getPinPanelParams(),
				background: this.backgroundManager?.getConfiguration(),
				isQuoteCompact: true,
				linkLongTap: Feature.isMessageTextSelectionAvailable,
				isPrivateChat: this.checkIsPrivateChat(),
				...(inputButtons ? { inputButtons } : {}),
				...props,
			};
		}
	}

	module.exports = { Dialog, AttachExtensions };
});
