/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/context/default
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/context/default', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { Loc } = require('im/messenger/loc');
	const { Alert, ButtonType, confirmDestructiveAction } = require('alert');
	const { Icon } = require('assets/icons');
	const { isOnline } = require('device/connection');
	const {
		CommentSubscriptionSource,
		Analytics,
		ErrorType,
		EventType,
		MessageMenuActionType,
		OpenDialogContextType,
		PinCount,
		BBCode,
		MessageMenuSectionId,
		Color: MessengerColor,
		ComponentCode,
	} = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const { showDeleteChannelPostAlert } = require('im/messenger/lib/ui/alert');
	const { UserProfile } = require('im/messenger/controller/user-profile');
	const { ForwardSelector } = require('im/messenger/controller/selector/forward');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	const { prepareTranscriptTextForClipboard } = require('im/messenger/lib/transcript-text');
	const { AiTaskIndicationManager } = require('im/messenger/controller/dialog/lib/ai-task-indication-manager');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { AiTaskRest } = require('im/messenger/provider/rest');
	const { getLogger } = require('im/messenger/lib/logger');
	const { Color } = require('tokens');

	const FEEDBACK_MESSAGE_MAX_LENGTH = 1000;

	// The value of `tapSource` the native side reports for a long tap on the speech of an opened
	// transcript. Every other value, the unknown one included, is a tap on the message itself.
	const TRANSCRIPT_TAP_SOURCE = 'transcript';

	const PERSONAL_PIN_ACTION_BY_PIN_ACTION = {
		[MessageMenuActionType.pin]: MessageMenuActionType.personalPin,
		[MessageMenuActionType.unpin]: MessageMenuActionType.personalUnpin,
	};

	const {
		ActionViewType,
		CopyAction,
		CopyLinkAction,
		MarkAction,
		PinAction,
		UnpinAction,
		PinForAllAction,
		PersonalPinAction,
		UnpinForAllAction,
		PersonalUnpinAction,
		ForwardAction,
		CreateAction,
		CreateEventAction,
		CreateTaskAction,
		CreateAiTaskAction,
		ReplyAction,
		ProfileAction,
		EditAction,
		DeleteAction,
		DownloadToDeviceAction,
		DownloadToDiskAction,
		FeedbackAction,
		ResendAction,
		SubscribeAction,
		CreateThreadAction,
		UnsubscribeAction,
		MultiSelectAction,
		FinishVoteAction,
		RevoteAction,
		OpenVoteResultAction,
		AskCopilotAction,
		GoToRootMessageAction,
		ReadInfoAction,
		MoreAction,
	} = require('im/messenger/controller/dialog/lib/message-menu/src/action');
	const { EntityManager } = require('im/messenger/controller/dialog/lib/entity-manager');
	const {
		MoreSection,
		MainSection,
		MainSubSection,
		ReadInfoSection,
		ReadInfoListSection,
	} = require('im/messenger/controller/dialog/lib/message-menu/src/section');
	const {
		MAX_STACK_AVATARS,
		REACTION_HEART_PREFIX,
	} = require('im/messenger/controller/dialog/lib/message-menu/src/read-info-menu-data');
	const { MessageMultiMenuView } = require('im/messenger/controller/dialog/lib/message-menu/src/multi-level/view');
	const { MessageCreateMenu } = require('im/messenger/controller/dialog/lib/message-create-menu');
	const { MessageHelper } = require('im/messenger/lib/helper');
	const { MessageContextMenu } = require('im/messenger/api/dialog-integration/message/context-menu');
	const { fileSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/file-saver');
	const { diskSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/disk-saver');

	const logger = getLogger('dialog--message-menu');

	function buildReadInfoNextMenu(readInfoMenuData, listItems = readInfoMenuData.getListItemsData())
	{
		if (listItems.length === 0)
		{
			return null;
		}

		const listView = new MessageMultiMenuView();
		listView.addSection(ReadInfoListSection);
		listItems.forEach((itemData) => {
			const item = {
				id: itemData.actionId,
				testId: `MESSAGE_MENU_ACTION_READ_INFO_USER_${itemData.userId}`,
				type: ActionViewType.subtitle,
				title: itemData.title,
				subtitle: itemData.subtitle,
				subtitleIconName: itemData.subtitleIconName ?? '',
				avatar: itemData.avatar,
				photo: itemData.reactionIconUrl ?? '',
			};
			listView.addAction(item, { sectionCode: MessageMenuSectionId.dialogReadInfoList });
		});

		const nextMenu = listView.toDialogWidgetMessageNextMenu();
		const heartPrefix = readInfoMenuData.getReactionsCount() > 0 ? REACTION_HEART_PREFIX : '';
		nextMenu.title = `${heartPrefix}${readInfoMenuData.getTitle()}`;

		return nextMenu;
	}

	/**
	 * @class DialogMessageContextMenu
	 * @implements {IMessageContextMenu}
	 */
	class DialogMessageContextMenu extends MessageContextMenu
	{
		/**
		 * @desc Guards against re-firing AI task creation while a request is in flight.
		 * @type {boolean}
		 */
		#isAiTaskCreationInProgress = false;

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * The ceiling comes from the pinLimits section of the feature set (CONTRACT-DTO-04); the
		 * constant is the fallback for the moment the set has not arrived yet.
		 *
		 * @return {number}
		 */
		get maxPins()
		{
			return MessengerParams.getImFeatures().pinLimits?.maxPinsPerChat ?? PinCount.max;
		}

		/**
		 * @return {number}
		 */
		get maxPersonalPins()
		{
			return MessengerParams.getImFeatures().pinLimits?.maxPersonalPinsPerChat ?? PinCount.maxPersonal;
		}

		/**
		 * @return {VoteManager}
		 */
		get voteManager()
		{
			return this.dialogLocator.get('vote-manager');
		}

		/**
		 * @param {DialogLocator} dialogLocator
		 */
		setDialogLocator(dialogLocator)
		{
			this.dialogLocator = dialogLocator;
		}

		/**
		 * @return {Array<MessageContextTreeSectionNode>}
		 */
		getOrderedActionTree(actionHelper)
		{
			return [
				{
					sectionId: MessageMenuSectionId.dialogMain,
					children: [
						MessageMenuActionType.reply,
						MessageMenuActionType.revote,
						MessageMenuActionType.openVoteResult,
						MessageMenuActionType.copy,
						MessageMenuActionType.createAiTask,
						MessageMenuActionType.edit,
						MessageMenuActionType.downloadToDevice,
						MessageMenuActionType.forward,
						MessageMenuActionType.askCopilot,
						MessageMenuActionType.finishVote,
						MessageMenuActionType.subscribe,
						MessageMenuActionType.unsubscribe,
						// last of the section on purpose: the item shows in threads only, and appending
						// it leaves the order of the items of every other chat as it is
						MessageMenuActionType.goToRootMessage,
						{
							sectionId: MessageMenuSectionId.dialogMore,
							nextMenuActionType: MessageMenuActionType.more,
							children: [
								MessageMenuActionType.createTask,
								// Both kinds of pin stand flat next to each other. A nested section of their own
								// would be a second level of nesting - these items already live inside the nested
								// more section - and the native menu does not open it: a tap on an item deeper
								// than the root is reported as a plain action and the whole menu closes.
								MessageMenuActionType.pin,
								MessageMenuActionType.personalPin,
								MessageMenuActionType.unpin,
								MessageMenuActionType.personalUnpin,
								MessageMenuActionType.copyLink,
								MessageMenuActionType.mark,
								MessageMenuActionType.createEvent,
								MessageMenuActionType.downloadToDisk,
								MessageMenuActionType.profile,
							],
						},
					],
				},
				{
					sectionId: MessageMenuSectionId.dialogFooter,
					children: [
						MessageMenuActionType.delete,
						MessageMenuActionType.multiselect,
					],
				},
				{
					sectionId: MessageMenuSectionId.dialogReadInfo,
					children: [
						MessageMenuActionType.readInfo,
					],
				},
			];
		}

		/**
		 * Every representation of the menu is flat here, so each kind of pin takes an item of its own
		 * next to the general one of the same operation.
		 *
		 * @param {MessageMenuActionHelper} actionHelper
		 * @return {Promise<Array<string>>}
		 */
		async getOrderedActions(actionHelper)
		{
			const orderedActions = await super.getOrderedActions(actionHelper);

			return orderedActions.flatMap((actionId) => {
				const personalActionId = PERSONAL_PIN_ACTION_BY_PIN_ACTION[actionId];

				return personalActionId ? [actionId, personalActionId] : [actionId];
			});
		}

		/**
		 * @return {Array<MessageContextTreeSectionNode>}
		 */
		getOrderedErrorActionTree()
		{
			return [
				{
					sectionId: MessageMenuSectionId.dialogMain,
					children: [
						MessageMenuActionType.delete,
						MessageMenuActionType.resend,
					],
				},
			];
		}

		/**
		 * @return {Array<MessageContextTreeSectionNode>}
		 */
		getOrderedSendingActionTree()
		{
			return [
				{
					sectionId: MessageMenuSectionId.dialogMain,
					children: [
						MessageMenuActionType.copy,
					],
				},
			];
		}

		/**
		 * @return {Record<string, (MessageMenuView, IMessageMenuActionHelper, object) => void>}
		 */
		getActions()
		{
			return {
				[MessageMenuActionType.copy]: this.addCopyAction.bind(this),
				[MessageMenuActionType.copyLink]: this.addCopyLinkAction.bind(this),
				[MessageMenuActionType.mark]: this.addMarkAction.bind(this),
				[MessageMenuActionType.pin]: this.addPinAction.bind(this),
				[MessageMenuActionType.unpin]: this.addUnpinAction.bind(this),
				[MessageMenuActionType.personalPin]: this.addPersonalPinAction.bind(this),
				[MessageMenuActionType.personalUnpin]: this.addPersonalUnpinAction.bind(this),
				[MessageMenuActionType.subscribe]: this.addSubscribeAction.bind(this),
				[MessageMenuActionType.unsubscribe]: this.addUnsubscribeAction.bind(this),
				[MessageMenuActionType.forward]: this.addForwardAction.bind(this),
				[MessageMenuActionType.askCopilot]: this.addAskCopilotAction.bind(this),
				[MessageMenuActionType.create]: this.addCreateAction.bind(this),
				[MessageMenuActionType.createEvent]: this.addCreateEventAction.bind(this),
				[MessageMenuActionType.createTask]: this.addCreateTaskAction.bind(this),
				[MessageMenuActionType.createAiTask]: this.addCreateAiTaskAction.bind(this),
				[MessageMenuActionType.reply]: this.addReplyAction.bind(this),
				[MessageMenuActionType.profile]: this.addProfileAction.bind(this),
				[MessageMenuActionType.edit]: this.addEditAction.bind(this),
				[MessageMenuActionType.delete]: this.addDeleteAction.bind(this),
				[MessageMenuActionType.downloadToDevice]: this.addDownloadToDeviceAction.bind(this),
				[MessageMenuActionType.downloadToDisk]: this.addDownloadToDiskAction.bind(this),
				[MessageMenuActionType.feedback]: this.addFeedbackAction.bind(this),
				[MessageMenuActionType.multiselect]: this.addMultiselectAction.bind(this),
				[MessageMenuActionType.resend]: this.addResendAction.bind(this),
				[MessageMenuActionType.finishVote]: this.addFinishVoteAction.bind(this),
				[MessageMenuActionType.revote]: this.addRevoteAction.bind(this),
				[MessageMenuActionType.openVoteResult]: this.addOpenVoteResultAction.bind(this),
				[MessageMenuActionType.goToRootMessage]: this.addGoToRootMessageAction.bind(this),
				[MessageMenuActionType.readInfo]: this.addReadInfoAction.bind(this),
				[MessageMenuActionType.more]: this.addNextMenuMoreAction.bind(this),
			};
		}

		/**
		 * @return {Record<string, (IMessageMenuActionHelper) => void>}
		 */
		getActionHandlers()
		{
			return {
				[MessageMenuActionType.copy]: this.onCopy.bind(this),
				[MessageMenuActionType.copyLink]: this.onCopyLink.bind(this),
				[MessageMenuActionType.reply]: this.onReply.bind(this),
				[MessageMenuActionType.mark]: this.onMark.bind(this),
				[MessageMenuActionType.pin]: this.onPin.bind(this),
				[MessageMenuActionType.unpin]: this.onUnpin.bind(this),
				[MessageMenuActionType.personalPin]: this.onPersonalPin.bind(this),
				[MessageMenuActionType.personalUnpin]: this.onPersonalUnpin.bind(this),
				[MessageMenuActionType.subscribe]: this.onSubscribe.bind(this),
				[MessageMenuActionType.unsubscribe]: this.onUnsubscribe.bind(this),
				[MessageMenuActionType.forward]: this.onForward.bind(this),
				[MessageMenuActionType.askCopilot]: this.onAskCopilot.bind(this),
				[MessageMenuActionType.create]: this.onCreate.bind(this),
				[MessageMenuActionType.createTask]: this.onCreateTask.bind(this),
				[MessageMenuActionType.createAiTask]: this.onCreateAiTask.bind(this),
				[MessageMenuActionType.createEvent]: this.onCreateEvent.bind(this),
				[MessageMenuActionType.profile]: this.onProfile.bind(this),
				[MessageMenuActionType.edit]: this.onEdit.bind(this),
				[MessageMenuActionType.delete]: this.onDelete.bind(this),
				[MessageMenuActionType.downloadToDevice]: this.onDownloadToDevice.bind(this),
				[MessageMenuActionType.downloadToDisk]: this.onDownloadToDisk.bind(this),
				[MessageMenuActionType.feedback]: this.onFeedback.bind(this),
				[MessageMenuActionType.multiselect]: this.onMultiSelect.bind(this),
				[MessageMenuActionType.resend]: this.onResend.bind(this),
				[MessageMenuActionType.finishVote]: this.onFinishVote.bind(this),
				[MessageMenuActionType.revote]: this.onRevote.bind(this),
				[MessageMenuActionType.openVoteResult]: this.onOpenVoteResult.bind(this),
				[MessageMenuActionType.goToMessage]: this.onGoToMessage.bind(this),
				[MessageMenuActionType.goToRootMessage]: this.onGoToRootMessage.bind(this),
				[MessageMenuActionType.readInfo]: this.onReadInfo.bind(this),
				[MessageMenuActionType.readInfoUser]: this.onReadInfoUser.bind(this),
				[MessageMenuActionType.more]: this.onNextMenuMore.bind(this),
			};
		}

		/**
		 * @return {Record<string, MessageContextMenuSectionItem>}
		 */
		getSection()
		{
			return {
				[MessageMenuSectionId.dialogMain]: MainSection,
				[MessageMenuSectionId.dialogMore]: MoreSection,
				[MessageMenuSectionId.dialogFooter]: MainSubSection,
				[MessageMenuSectionId.dialogReadInfo]: ReadInfoSection,
			};
		}

		/**
		 * @return {Record<string, MessageContextMenuSectionItem>}
		 */
		getErrorMenuSection()
		{
			return {
				[MessageMenuSectionId.dialogMain]: MainSection,
			};
		}

		/**
		 * @return {Record<string, MessageContextMenuSectionItem>}
		 */
		getSendingMenuSection()
		{
			return {
				[MessageMenuSectionId.dialogMain]: MainSection,
			};
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCopyAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleCopy())
			{
				menu.addAction(CopyAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addAskCopilotAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleAskCopilot())
			{
				const action = AskCopilotAction;
				if (Feature.isBitrixGptV2Available)
				{
					action.styles.title.font.colorGradient = MessengerColor.copilotGradient;
					action.styles.icon.colorGradient = MessengerColor.copilotGradient;
				}

				menu.addAction(action, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCopyLinkAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleCopyLink())
			{
				menu.addAction(CopyLinkAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addMarkAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleMark())
			{
				menu.addAction(MarkAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addPinAction(menu, actionHelper, options = {})
		{
			if (!actionHelper.isPossiblePin())
			{
				return;
			}

			if (!this.#hasPersonalPinVariant(actionHelper))
			{
				menu.addAction(PinAction, options);

				return;
			}

			menu.addAction(PinForAllAction, options);
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addUnpinAction(menu, actionHelper, options = {})
		{
			if (!actionHelper.isPossibleUnpin())
			{
				return;
			}

			menu.addAction(this.#hasPersonalPinVariant(actionHelper) ? UnpinForAllAction : UnpinAction, options);
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addPersonalPinAction(menu, actionHelper, options = {})
		{
			if (!actionHelper.isPossiblePersonalPin())
			{
				return;
			}

			menu.addAction(PersonalPinAction, options);
		}

		/**
		 * The removal of the personal mark is an item of its own in every representation: with both
		 * marks on the message the menu shows both removals (AC-029, AC-031).
		 *
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addPersonalUnpinAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossiblePersonalUnpin())
			{
				menu.addAction(PersonalUnpinAction, options);
			}
		}

		/**
		 * Whether the menu offers a personal variant next to the general one. The general pin names
		 * its scope only then: alone it keeps the title it has today.
		 *
		 * @param {MessageMenuActionHelper} actionHelper
		 * @return {boolean}
		 */
		#hasPersonalPinVariant(actionHelper)
		{
			return actionHelper.isPossiblePersonalPin() || actionHelper.isPossiblePersonalUnpin();
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addSubscribeAction(menu, actionHelper, options = {})
		{
			const isThreadCreation = this.#isThreadCreation(actionHelper);
			if (!actionHelper.isPossibleSubscribe() && !isThreadCreation)
			{
				return;
			}

			// The item is one for both gestures, so the rights are asked of the gesture it stands for:
			// creating a thread is weighed by the rules of the chat (AC-045), following a discussion
			// that is already there is not.
			if (isThreadCreation && !actionHelper.canCreateThread())
			{
				return;
			}

			menu.addAction(this.#getSubscribeAction(actionHelper), options);
		}

		/**
		 * @desc Following a message is what creates its thread, so the item is one and the same and
		 * only its caption tells the two gestures apart: a message without a discussion of its own
		 * offers creating the thread (AC-003), a message that already has one offers following it
		 * (AC-004). The comments of a channel keep the caption of today (AC-006).
		 * @param {MessageMenuActionHelper} actionHelper
		 * @return {MessageContextMultiLevelMenuActionItem}
		 */
		#getSubscribeAction(actionHelper)
		{
			if (!this.#isThreadCreation(actionHelper))
			{
				return SubscribeAction;
			}

			return CreateThreadAction;
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addUnsubscribeAction(menu, actionHelper, options = {})
		{
			if (!this.#isThreadCreation(actionHelper) && actionHelper.isPossibleUnsubscribe())
			{
				menu.addAction(UnsubscribeAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addForwardAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleForward())
			{
				menu.addAction(ForwardAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCreateAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleCreate() && MessageCreateMenu.hasActions())
			{
				menu.addAction(CreateAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCreateTaskAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleTaskCreate())
			{
				menu.addAction(CreateTaskAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCreateAiTaskAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleAiTaskCreate())
			{
				menu.addAction(CreateAiTaskAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addCreateEventAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleEventCreate())
			{
				menu.addAction(CreateEventAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addReplyAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleReply())
			{
				menu.addAction(ReplyAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addProfileAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleShowProfile())
			{
				menu.addAction(ProfileAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addEditAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleEdit())
			{
				menu.addAction(EditAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addDeleteAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleDelete() && actionHelper.isDialogCopilot() && menu.actions.length === 0)
			{
				menu.addAction(DeleteAction, options);

				return;
			}

			if (actionHelper.isPossibleDelete())
			{
				menu.addSeparator();
				menu.addAction(DeleteAction, options);
			}

			if (actionHelper.isPossibleMultiselect())
			{
				menu.addSeparator();
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addDownloadToDeviceAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleDownloadToDevice())
			{
				menu.addSeparator();
				menu.addAction(DownloadToDeviceAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addDownloadToDiskAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleSaveToDisk())
			{
				menu.addAction(DownloadToDiskAction, options);
				menu.addSeparator();
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addFeedbackAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleCallFeedback())
			{
				menu.addAction(FeedbackAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addMultiselectAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleMultiselect())
			{
				menu.addSeparator();
				menu.addAction(MultiSelectAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addResendAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleResend())
			{
				menu.addAction(ResendAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addFinishVoteAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleFinishVote())
			{
				menu.addAction(FinishVoteAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addRevoteAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleRevote())
			{
				menu.addAction(RevoteAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addOpenVoteResultAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleOpenVoteResult())
			{
				menu.addAction(OpenVoteResultAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addGoToRootMessageAction(menu, actionHelper, options = {})
		{
			if (actionHelper.isPossibleGoToRootMessage())
			{
				menu.addAction(GoToRootMessageAction, options);
			}
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addNextMenuMoreAction(menu, actionHelper, options = {})
		{
			menu.addAction(MoreAction, options);
		}

		/**
		 * @param {MessageMenuView} menu
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {object} [options]
		 */
		addReadInfoAction(menu, actionHelper, options = {})
		{
			const readInfoMenuData = actionHelper.readInfoMenuData;
			if (!readInfoMenuData || !readInfoMenuData.isVisible())
			{
				return;
			}

			const item = {
				...ReadInfoAction,
				title: readInfoMenuData.getTitle(),
				// Пока список едет, строка показывает скелетон и остаётся выключенной: тап по ней
				// закрывал бы меню целиком — подменю ещё не из чего собрать. Обновление после
				// загрузки пересобирает строку и включает её. Строка просмотра выключена всегда:
				// открывать ей нечего, и тап по ней не должен закрывать меню.
				disable: readInfoMenuData.isViewedOnlyRow()
					|| !readInfoMenuData.isClickable()
					|| readInfoMenuData.isSkeletonMode(),
				// …но гасить её нельзя: по макету это обычный текст, а не недоступный пункт.
				keepsEnabledAppearance: readInfoMenuData.isViewedOnlyRow(),
			};

			// Дата прочтения идёт подписью под заголовком, и строка становится двухэтажной.
			// Та же ячейка рисует эмодзи реакции собеседника в правой зоне.
			const subtitle = readInfoMenuData.getSubtitle();
			if (subtitle !== '')
			{
				item.type = ActionViewType.subtitle;
				item.subtitle = subtitle;
			}

			const icon = readInfoMenuData.getIcon();
			if (icon)
			{
				item.iconName = icon.iconName;
				item.iconUrl = icon.iconUrl;
			}

			// Реакция собеседника занимает правую зону вместо метки прочтения. Картинкой, а не
			// иконкой: иконку правой зоны обе платформы красят сплошным цветом.
			const photoUrl = readInfoMenuData.getPhotoUrl();
			if (photoUrl)
			{
				item.photo = photoUrl;
			}

			const leadingIcon = readInfoMenuData.getLeadingIcon();
			if (leadingIcon)
			{
				item.leadingIconName = leadingIcon.iconName;
				item.leadingIconUrl = leadingIcon.iconUrl;
			}

			// REST data is still loading; the native update replaces this row by id. The skeleton also
			// books the row height: the menu measures it once, at the show, so a row that grows a
			// second line later would be cut by the bottom edge.
			const skeleton = (readInfoMenuData.isSkeletonMode() || readInfoMenuData.isAwaitingSubtitle())
				? readInfoMenuData.getSkeleton()
				: null;
			if (skeleton)
			{
				item.skeleton = skeleton;

				menu.addAction(item, options);

				return;
			}

			const iconStack = readInfoMenuData.getIconStack();
			if (iconStack)
			{
				item.iconStack = iconStack;
				item.maxVisibleStackIcons = MAX_STACK_AVATARS;
			}

			const nextMenu = this.buildReadInfoNextMenu(readInfoMenuData);
			const actionOptions = nextMenu ? { ...options, nextMenu } : options;

			menu.addAction(item, actionOptions);
		}

		/**
		 * @param {IReadInfoMenuData} readInfoMenuData
		 * @return {?MessageContextMultiLevelNextMenuActionItem}
		 */
		buildReadInfoNextMenu(readInfoMenuData)
		{
			return buildReadInfoNextMenu(readInfoMenuData);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCopy(actionHelper, params)
		{
			const modelMessage = this.#getMessageModel(actionHelper.messageModel.id);

			DialogTextHelper.copyToClipboard(
				this.#getTextToCopy(actionHelper, modelMessage, params.tapSource),
				{
					parentWidget: this.#getUiView(),
				},
			);

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCopyTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * The text the copy item puts into the clipboard. A long tap on the speech of an opened
		 * transcript takes the transcript even when the message carries a caption of its own; every
		 * other tap takes the message, and falls back to the transcript only when there is no text
		 * to take -- a voice message without a caption.
		 *
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessagesModelState} messageModel
		 * @param {string} [tapSource]
		 * @return {string}
		 */
		#getTextToCopy(actionHelper, messageModel, tapSource)
		{
			if (tapSource !== TRANSCRIPT_TAP_SOURCE && Type.isStringFilled(messageModel.text))
			{
				return messageModel.text;
			}

			const transcriptText = prepareTranscriptTextForClipboard(actionHelper.getExpandedTranscriptText());

			return Type.isStringFilled(transcriptText) ? transcriptText : messageModel.text;
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCopyLink(actionHelper, params)
		{
			const messageHelper = MessageHelper.createById(actionHelper.messageModel.id);

			const link = messageHelper?.getLinkToMessage();
			if (!Type.isStringFilled(link))
			{
				return;
			}

			DialogTextHelper.copyToClipboard(
				link,
				{
					notificationText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_COPY_LINK_SUCCESS'),
					notificationIcon: Icon.LINK,
					parentWidget: this.#getUiView(),
				},
				true,
			);

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			if (messageHelper?.isVoteModelExist)
			{
				AnalyticsService.getInstance().sendVoteMessageLinkCopied(
					this.getDialog().dialogId,
					messageHelper.voteModel.voteId,
					isNestedSection,
				);

				return;
			}

			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onMark(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			// a refused mark is no mark, so the event goes out only once the action is under way; the
			// category tells a thread apart from the comments of a channel on its own
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection: this.isNestedSection(params.sectionId, actionHelper),
					...params,
				},
			);

			if (actionHelper.isDialogThread())
			{
				void this.#unreadThreadFromMessage(messageModel.id);

				return;
			}

			this.dialogLocator.get('mark-service')?.markMessage(messageModel.id);
		}

		/**
		 * @desc A thread has no recent row, so the mark is not the recent flag of
		 * im.v2.Chat.Message.mark but real unread messages of the thread chat itself (API-05).
		 * The mark service synchronizes the open dialog immediately; the chatUnread event supplies the
		 * authoritative counter for the discussion plate (CONTRACT-UNREAD-01).
		 * Every refusal is shown the same way - both access codes of the method, ACCESS_DENIED and
		 * READ_USER_NOT_IN_CHAT_ERROR, mean one and the same thing to the user.
		 * @param {MessageId} messageId
		 */
		async #unreadThreadFromMessage(messageId)
		{
			try
			{
				await this.dialogLocator.get('mark-service').unreadFromMessage(messageId);
			}
			catch (error)
			{
				logger.error('DialogMessageContextMenu.#unreadThreadFromMessage.catch:', error);
				Notification.showErrorToast();
			}
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onReply(actionHelper, params)
		{
			this.createReply(actionHelper);

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 */
		createReply(actionHelper)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const replyManager = this.dialogLocator.get('reply-manager');
			const messageModel = actionHelper.messageModel;
			if (
				replyManager.isQuoteInProcess
				&& messageModel.id === replyManager.getQuoteMessage().id
			)
			{
				return;
			}

			const textFieldManager = this.dialogLocator.get('text-field-manager');
			if (textFieldManager?.isHide())
			{
				return;
			}

			replyManager.startQuotingMessage(messageModel);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {GoToMessageContextEvent} [params={}]
		 * @return {Promise<void>}
		 */
		onGoToMessage(actionHelper, params = {})
		{
			const messageId = actionHelper.messageModel?.id;
			if (!messageId || !this.#checkOnlineStatus())
			{
				return Promise.reject();
			}

			const dialogId = this.getDialog().dialogId;

			return this.dialogLocator.get('context-manager').goToMessageContext({
				dialogId,
				messageId,
				...params,
			});
		}

		/**
		 * AC-033: the destination is the root message of the thread in the parent chat, the same as in
		 * the web - not a position inside the feed of the thread. Both clients lead out of the discussion
		 * to the message that carries it.
		 *
		 * The gesture is left unmarked here, as it is in the web: open_source_message counts the use of
		 * the menu of the thread, and this surface is a different one.
		 *
		 * @param {MessageMenuActionHelper} actionHelper
		 * @return {Promise<void>}
		 */
		onGoToRootMessage(actionHelper)
		{
			const threadRoot = actionHelper.getThreadRoot();
			if (!threadRoot || !this.#checkOnlineStatus())
			{
				return Promise.reject();
			}

			return this.dialogLocator.get('context-manager').goToMessageContext({
				dialogId: threadRoot.parentDialogId,
				messageId: threadRoot.rootMessageId,
				context: OpenDialogContextType.sourceMessage,
			});
		}

		/**
		 * @desc The list slides in as the row nextMenu inside the same popup, the tap itself needs no JS reaction.
		 */
		onReadInfo(actionHelper)
		{
			logger.log('onReadInfo');
			if (!actionHelper.readInfoMenuData?.isClickable())
			{
				return;
			}

			AnalyticsService.getInstance().sendMessageViewsClick(actionHelper.dialogModel.dialogId);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onReadInfoUser(actionHelper, params)
		{
			const userId = Number(params.actionId?.split(':')[1]);
			if (!Type.isNumber(userId) || Number.isNaN(userId) || userId <= 0)
			{
				return;
			}

			MessengerEmitter.emit(
				EventType.messenger.openDialog,
				{ dialogId: String(userId) },
				ComponentCode.imMessenger,
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onPin(actionHelper, params)
		{
			const dialogId = this.#getDialogId();

			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			if (this.#isPinsLimitReached(messageModel.chatId))
			{
				this.#showPinsLimitAlert();

				AnalyticsService.getInstance().sendPinnedMessageLimitException({ dialogId });

				return;
			}

			this.dialogLocator.get('message-service')
				.pinMessage(messageModel.id)
				.catch((errors) => this.#showPinRequestError(errors))
			;

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			AnalyticsService.getInstance().sendMessagePin({
				dialogId,
				chatId: messageModel.chatId,
				isNestedSection,
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onUnpin(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			this.dialogLocator.get('message-service')
				.unpinMessage(messageModel.id)
				.catch((errors) => this.#showPinRequestError(errors))
			;
			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			AnalyticsService.getInstance().sendMessageUnpin({
				dialogId: this.#getDialogId(),
				chatId: messageModel.chatId,
				isNestedSection,
				isContextMenu: true,
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onPersonalPin(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			if (this.#isPersonalPinsLimitReached(messageModel.chatId))
			{
				this.#showPersonalPinsLimitAlert();

				AnalyticsService.getInstance().sendPinnedMessageLimitException({
					dialogId: this.#getDialogId(),
					pinType: Analytics.MessagePinType.personal,
				});

				return;
			}

			this.dialogLocator.get('message-service')
				.pinMessagePersonally(messageModel.id)
				.then((isPinned) => this.#showPersonalPinToast(isPinned, ToastType.personalPinAdded))
				.catch((errors) => this.#showPinRequestError(errors))
			;

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			AnalyticsService.getInstance().sendMessagePin({
				dialogId: this.#getDialogId(),
				chatId: messageModel.chatId,
				isNestedSection,
				pinType: Analytics.MessagePinType.personal,
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onPersonalUnpin(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			this.dialogLocator.get('message-service')
				.unpinMessagePersonally(messageModel.id)
				.then((isUnpinned) => this.#showPersonalPinToast(isUnpinned, ToastType.personalPinRemoved))
				.catch((errors) => this.#showPinRequestError(errors))
			;

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			AnalyticsService.getInstance().sendMessageUnpin({
				dialogId: this.#getDialogId(),
				chatId: messageModel.chatId,
				isNestedSection,
				isContextMenu: true,
				pinType: Analytics.MessagePinType.personal,
			});
		}

		onSubscribe(actionHelper)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const modelMessage = this.#getMessageModel(actionHelper.messageModel.id);

			// asked before the request: the subscription moves the model at once, and afterwards the
			// answer would be that the discussion is already there
			const isThreadCreation = this.#isThreadCreation(actionHelper);
			if (isThreadCreation)
			{
				AnalyticsService.getInstance().threadActionsAnalytics.sendClickCreateThread(this.#getDialogId());
				void this.#openCreatedThread(modelMessage.id);

				return;
			}

			void this.#subscribeToComments(modelMessage.id, false);
		}

		/**
		 * @desc The confirmation follows the server and not the gesture: a refusal carries a text of
		 * its own, and the two would otherwise contradict each other. The optimistic flag of the
		 * model is taken back by the service, so it does not outlive the refusal either.
		 * @param {MessageId} postId
		 * @param {boolean} isThreadCreation
		 */
		async #subscribeToComments(postId, isThreadCreation)
		{
			try
			{
				await this.dialogLocator.get('chat-service').subscribeToCommentsByPostId(
					postId,
					CommentSubscriptionSource.contextMenu,
				);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.subscribeToComments:`, error);
				Notification.showErrorToast({}, this.#getUiView());

				return;
			}

			Notification.showToast(ToastType.subscribeToComments, this.#getUiView());

			if (isThreadCreation)
			{
				await this.#openCreatedThread(postId);
			}
		}

		/**
		 * @desc The item creates a thread of its own rather than following a discussion that is already
		 * there. One and the same condition gives the item its caption (AC-003) and opens the screen of
		 * the thread afterwards, so the two can never disagree: in the comments of a channel following
		 * stays what it was, and the reader is left in front of the post.
		 * @param {MessageMenuActionHelper} actionHelper
		 * @return {boolean}
		 */
		#isThreadCreation(actionHelper)
		{
			const commentInfo = this.#getCommentInfo(actionHelper.messageModel.id);

			return actionHelper.hostsThreads() && !(commentInfo?.replyCount > 0);
		}

		/**
		 * @desc The chat of the thread is created by the server, and the answer of the subscription
		 * carries no id of it - the pull event that does arrives whenever it arrives. So the id is asked
		 * of the same place the plate of the message asks it: the discussion is opened by the id of its
		 * root post, which the reader already holds.
		 * @param {MessageId} postId
		 */
		async #openCreatedThread(postId)
		{
			// the reader may have walked away while the chat was being created, and the screen of a
			// thread is never opened over a chat of somebody else
			const dialog = serviceLocator.get('dialog-manager')?.getLastOpenDialog();
			if (String(dialog?.getDialogId()) !== String(this.#getDialogId()))
			{
				logger.log(`${this.constructor.name}.openCreatedThread: the parent chat is left, skip`, postId);

				return;
			}

			await dialog.openDiscussionByPostId(postId);
		}

		onUnsubscribe(actionHelper)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			Notification.showToast(ToastType.unsubscribeFromComments, this.#getUiView());
			const modelMessage = this.#getMessageModel(actionHelper.messageModel.id);
			this.dialogLocator.get('chat-service').unsubscribeFromCommentsByPostId(
				modelMessage.id,
				CommentSubscriptionSource.contextMenu,
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 * @return {Promise}
		 */
		onForward(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return Promise.reject();
			}

			const { parentWidget, onItemSelected, closeOnSelect = true, sectionId = null, actionId = null } = params;

			const forwardSelector = new ForwardSelector({
				messageIds: [actionHelper.messageModel.id],
				fromDialogId: this.#getDialogId(),
				locator: this.dialogLocator,
				onDialogSelected: onItemSelected,
				closeOnSelect,
			});

			if (actionId && sectionId)
			{
				const isNestedSection = this.isNestedSection(sectionId, actionHelper);
				AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuForwardTap(
					actionHelper.messageModel.id,
					{
						dialogId: actionHelper.dialogModel.dialogId,
						isNestedSection,
						actionId,
					},
				);
			}

			return forwardSelector.open({ parentWidget });
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onAskCopilot(actionHelper, params)
		{
			const copilot = this.store.getters['usersModel/getCopilotData']();
			if (Type.isNil(copilot))
			{
				return;
			}

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);

			this.createReply(actionHelper);
			BX.postComponentEvent(EventType.dialog.external.mention, [copilot.id, BBCode.user, this.#getDialogId()]);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCreateEvent(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel)
			{
				return;
			}

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCreateActionTap(
				messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);

			try
			{
				const entityManager = new EntityManager(actionHelper.dialogModel.dialogId, this.store);

				entityManager.createMeeting(actionHelper.messageModel.id, { sendOpenAnalytics: false });
			}
			catch (error)
			{
				logger.log('onCreateEvent.createMeeting.catch:', error);
			}
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCreateTask(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel)
			{
				return;
			}

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCreateActionTap(
				messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);

			try
			{
				const entityManager = new EntityManager(actionHelper.dialogModel.dialogId, this.store);

				entityManager.createTaskFomMessage(actionHelper.messageModel);
			}
			catch (error)
			{
				logger.log('onCreateTask.createTaskFomMessage.catch:', error);
			}
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCreateAiTask(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel || !Type.isNumber(messageModel.id))
			{
				return;
			}

			if (this.#isAiTaskCreationInProgress)
			{
				logger.log('DialogMessageContextMenu.onCreateAiTask: creation in progress, skip', messageModel.id);

				return;
			}

			if (AiTaskIndicationManager.isOperationRunning(this.dialogLocator, messageModel.id))
			{
				logger.log('DialogMessageContextMenu.onCreateAiTask: indication active for anchor, skip', messageModel.id);

				return;
			}

			logger.log('DialogMessageContextMenu.onCreateAiTask', messageModel.id);

			// Started at the tap and closed on the frame: the whole wait between the two is one operation
			// for the user, and the Server Create sub-point tells the request apart from everything else.
			const point = new PerfPoint('IM AI Task Create', `message ${messageModel.id}`).start();

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCreateActionTap(
				messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);

			this.#isAiTaskCreationInProgress = true;

			point.startPoint('Server Create');

			AiTaskRest.createByMessage({ messageId: messageModel.id })
				.then(() => {
					point.endPoint('Server Create', { status: 'success' });

					this.#isAiTaskCreationInProgress = false;

					point.startPoint('Indication Start');
					this.#showAiTaskIndication(messageModel.id);
					point.endPoint('Indication Start');
					point.end();
				})
				.catch((errors) => {
					point.endPoint('Server Create', { status: 'error' });

					this.#isAiTaskCreationInProgress = false;
					logger.error('DialogMessageContextMenu.onCreateAiTask.catch:', errors);
					this.#showAiTaskRefusal(errors);

					point.end();
				})
			;
		}

		/**
		 * @desc Tells the refusals the user can act on apart from everything else. A slot already
		 * taken by an operation over the same message is a state of the chat rather than a failure of
		 * the tap, so it gets a plain toast instead of the red one.
		 * @param {Array<{code: string}>} errors
		 */
		#showAiTaskRefusal(errors)
		{
			const codes = Array.isArray(errors) ? errors.map((error) => error?.code) : [];

			// The transport stamps NETWORK_ERROR for any rejection with no parsed body -- a lost
			// network, a timeout, a gateway page, the 401 of a closed guest session. Only the
			// connection status tells the offline case apart from those, so both are checked here.
			if (codes.includes(ErrorType.networkError) && !isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			if (codes.includes(ErrorType.aiTask.creationInProgress))
			{
				Notification.showToastWithParams({
					message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_AI_TASK_ALREADY_CREATING'),
				});

				return;
			}

			if (codes.includes(ErrorType.aiTask.sourceNotSupported))
			{
				Notification.showErrorToast({
					message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_AI_TASK_SOURCE_NOT_SUPPORTED'),
				});

				return;
			}

			Notification.showErrorToast();
		}

		/**
		 * @param {number} anchor -- max message id of the creation request, used to correlate the pull event
		 */
		#showAiTaskIndication(anchor)
		{
			// A request out of a single message is its own set: the anchor is the only message of it.
			const isRaised = AiTaskIndicationManager.startOnAvailableTrack(this.dialogLocator, {
				anchor,
				messageIds: [anchor],
			});

			if (!isRaised)
			{
				logger.log('DialogMessageContextMenu.showAiTaskIndication: the build has no track, skip', anchor);
			}
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onCreate(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel)
			{
				return;
			}

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);

			MessageCreateMenu.open(this.#getDialogId(), messageModel, this.store);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 */
		onProfile(actionHelper)
		{
			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			UserProfile.show(messageModel.authorId, {
				backdrop: true,
				openingDialogId: this.#getDialogId(),
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onEdit(actionHelper, params)
		{
			this.dialogLocator.get('reply-manager').startEditingMessage(actionHelper.messageModel);

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 */
		onNextMenuMore(actionHelper)
		{
			logger.log('onNextMenuMore');
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onDelete(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.#getMessageModel(actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			if (Type.isNumber(messageModel.id))
			{
				const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
				AnalyticsService.getInstance().sendMessageDeleteActionClicked({
					messageId: messageModel.id,
					dialogId: this.#getDialogId(),
					isNestedSection,
				});
			}

			const helper = DialogHelper.createByDialogId(this.#getDialogId());

			if (helper?.isChannel)
			{
				showDeleteChannelPostAlert({
					deleteCallback: () => {
						this.dialogLocator.get('message-service')
							.delete(messageModel, this.#getDialogId())
						;
					},
					cancelCallback: () => {
						if (Type.isNumber(messageModel.id))
						{
							AnalyticsService.getInstance().sendMessageDeletingCanceled({
								messageId: messageModel.id,
								dialogId: this.#getDialogId(),
							});
						}
					},
				});

				return;
			}

			this.dialogLocator.get('message-service')
				.delete(messageModel, this.#getDialogId())
			;

			this.#deleteQuotingMessage(actionHelper.messageModel.id);
		}

		/**
		 * @param {string} messageId
		 */
		#deleteQuotingMessage(messageId)
		{
			const isQuoteInProcess = this.dialogLocator.get('reply-manager')?.isQuoteInProcess;
			if (!isQuoteInProcess)
			{
				return;
			}

			const quoteMessage = this.dialogLocator.get('reply-manager').getQuoteMessage();
			if (quoteMessage?.id !== messageId)
			{
				return;
			}

			this.dialogLocator.get('reply-manager').finishQuotingMessage();
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		async onDownloadToDevice(actionHelper, params)
		{
			const messageId = actionHelper.messageModel?.id;
			if (!messageId || !this.#checkOnlineStatus())
			{
				return;
			}

			const messageHelper = MessageHelper.createById(messageId);
			if (!messageHelper)
			{
				return;
			}

			const { sectionId = null } = params;

			const isNestedSection = this.isNestedSection(sectionId, actionHelper);

			this.#runSaver(fileSaver({
				locator: this.dialogLocator,
				dialogId: this.#getDialogId(),
				messageHelper,
				parentWidget: this.#getSaverParentWidget(params),
				isNestedSection,
			}));
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onDownloadToDisk(actionHelper, params)
		{
			const messageId = actionHelper.messageModel?.id;
			if (!messageId || !this.#checkOnlineStatus())
			{
				return;
			}

			const messageHelper = MessageHelper.createById(messageId);
			if (!messageHelper)
			{
				return;
			}

			const { sectionId = null } = params;

			const isNestedSection = this.isNestedSection(sectionId, actionHelper);

			this.#runSaver(diskSaver({
				locator: this.dialogLocator,
				dialogId: this.#getDialogId(),
				messageHelper,
				parentWidget: this.#getSaverParentWidget(params),
				isNestedSection,
			}));
		}

		/**
		 * Whether there is anything to save is asked of the saver: it is the saver that knows the set
		 * of the action. The media viewer offers both save actions with no check of its own, so a
		 * message the set of which came out empty stops here and no empty save reaches the server.
		 *
		 * @param {BaseSaver} saver
		 */
		#runSaver(saver)
		{
			if (saver.getFiles().length === 0)
			{
				return;
			}

			void saver.save();
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onFeedback(actionHelper, params)
		{
			let formId = 'copilotRoles';
			if (Feature.isBitrixGptV2Available)
			{
				formId = 'aiAssistantV2';
			}
			else if (actionHelper.isAiAssistantMessage())
			{
				formId = 'aiAssistant';
			}

			const messageModel = actionHelper.messageModel;
			const dialogModel = actionHelper.dialogModel;

			const extraHiddenFields = Feature.isBitrixGptV2Available
				? {
					message: messageModel.text.slice(0, FEEDBACK_MESSAGE_MAX_LENGTH),
					chat_id: dialogModel?.chatId ?? 0,
					message_id: messageModel.id,
					user_id: MessengerParams.getUserId(),
					sending_time: messageModel.date instanceof Date
						? messageModel.date.toISOString()
						: String(messageModel.date),
				}
				: {};

			const openFormFallback = () => {
				const hiddenFields = encodeURIComponent(JSON.stringify({
					from_domain: currentDomain,
					back_version: Application.getAppVersion(),
					os_phone: Application.getPlatform(),
					app_version: Application.getApiVersion(),
					region_model: env.languageId,
					phone_model: device.model,
					os_version: device.version,
					...extraHiddenFields,
				}));

				PageManager.openPage({
					backgroundColor: Color.bgSecondary.toHex(),
					url: `${env.siteDir}mobile/settings?formId=${formId}&hiddenFields=${hiddenFields}`,
					backdrop: {
						mediumPositionPercent: 80,
						onlyMediumPosition: true,
						forceDismissOnSwipeDown: true,
						swipeAllowed: true,
						swipeContentAllowed: true,
						horizontalSwipeAllowed: false,
						navigationBarColor: Color.bgSecondary.toHex(),
						enableNavigationBarBorder: false,
					},
					titleParams: {
						text: Loc.getMessage('FEEDBACK_FORM_TITLE'),
					},
					enableNavigationBarBorder: false,
					modal: true,
					cache: true,
				});
			};

			requireLazy('layout/ui/feedback-form-opener').then(({ FeedbackForm }) => {
				if (FeedbackForm)
				{
					(new FeedbackForm({
						formId,
						senderPage: 'MessageMenu',
						extraHiddenFields,
					})).openInBackdrop();
				}
				else
				{
					openFormFallback();
				}
			}).catch(() => {
				openFormFallback();
			});

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuFeedbackTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onMultiSelect(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			this.dialogLocator.get('select-manager')
				.enableMultiSelectMode(String(actionHelper.messageModel.id))
				.catch((error) => logger.error(
					`${this.constructor.name}.onMultiSelect(${String(actionHelper.messageModel.id)}).enableMultiSelectMode catch:`,
					error,
				))
			;

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);
			AnalyticsService.getInstance().messageMenuAnalytics.sendMessageMenuCommonTap(
				actionHelper.messageModel.id,
				{
					dialogId: actionHelper.dialogModel.dialogId,
					isNestedSection,
					...params,
				},
			);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 */
		onResend(actionHelper)
		{
			MessengerEmitter.emit(EventType.dialog.external.resend, {
				index: null,
				message: actionHelper.messageModel,
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onFinishVote(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.store.getters['messagesModel/getById'](actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			confirmDestructiveAction({
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_FINISH_VOTE_CONFIRM_TITLE'),
				description: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_FINISH_VOTE_CONFIRM_DESCRIPTION'),
				destructionText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_FINISH_VOTE_CONFIRM_FINISH'),
				onDestruct: () => this.voteManager?.finishVote(messageModel.id, isNestedSection),
			});
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {MessageMenuActionHandlerParams} params
		 */
		onRevote(actionHelper, params)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.store.getters['messagesModel/getById'](actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}
			const isNestedSection = this.isNestedSection(params.sectionId, actionHelper);

			void this.voteManager?.revote(messageModel.id, isNestedSection);
		}

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 */
		onOpenVoteResult(actionHelper)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			const messageModel = this.store.getters['messagesModel/getById'](actionHelper.messageModel.id);
			if (!messageModel.id)
			{
				return;
			}

			void this.voteManager?.openVoteResult(messageModel.id);
		}

		/**
		 * A warning check before the request: it counts the pins loaded into the model, so it can let
		 * an operation through. The source of truth about the refusal is the server (CONTRACT-DTO-05).
		 *
		 * @param {number} chatId
		 * @returns {boolean}
		 */
		#isPinsLimitReached(chatId)
		{
			const pinsCounter = this.store.getters['messagesModel/pinModel/getPinsCounter'](chatId);

			return pinsCounter >= this.maxPins;
		}

		/**
		 * The two kinds of pin never share a quota (AC-037): the personal set is counted by its own
		 * counter against its own ceiling.
		 *
		 * @param {number} chatId
		 * @returns {boolean}
		 */
		#isPersonalPinsLimitReached(chatId)
		{
			const pinsCounter = this.store.getters['messagesModel/personalPinModel/getPinsCounter'](chatId);

			return pinsCounter >= this.maxPersonalPins;
		}

		/**
		 * Only the personal kind confirms itself, and only once the operation is done: the service
		 * answers false when the mark was already as asked and nothing was requested.
		 *
		 * @param {boolean} isDone
		 * @param {string} toastType
		 */
		#showPersonalPinToast(isDone, toastType)
		{
			if (!isDone)
			{
				return;
			}

			Notification.showToast(toastType, this.#getUiView());
		}

		/**
		 * @param {Array<RunActionError>} errors
		 */
		#showPinRequestError(errors)
		{
			logger.error('DialogMessageContextMenu: pin request error', errors);

			const errorCode = Type.isArrayFilled(errors) ? errors[0]?.code : null;

			if (errorCode === ErrorType.pin.limitReached)
			{
				this.#showPinsLimitAlert();

				return;
			}

			if (errorCode === ErrorType.pin.personalLimitReached)
			{
				this.#showPersonalPinsLimitAlert();

				return;
			}

			// The standard failure toast of the module already offers to repeat the action (AC-042).
			Notification.showErrorToast();
		}

		#showPinsLimitAlert()
		{
			this.#showLimitAlert(
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PIN_LIMIT_ALERT_TITLE', {
					'#MAX_PINS#': this.maxPins,
				}),
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PIN_LIMIT_ALERT_DESCRIPTION'),
			);
		}

		#showPersonalPinsLimitAlert()
		{
			this.#showLimitAlert(
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PERSONAL_PIN_LIMIT_ALERT_TITLE', {
					'#MAX_PINS#': this.maxPersonalPins,
				}),
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PIN_LIMIT_ALERT_DESCRIPTION'),
			);
		}

		/**
		 * The refusal by the ceiling always offers the way out of it: the list of pinned messages is
		 * where something gets unpinned (AC-039). Without a reachable pin manager the alert keeps the
		 * plain acknowledge button instead of offering an action that would lead nowhere.
		 *
		 * @param {string} title
		 * @param {string} description
		 */
		#showLimitAlert(title, description)
		{
			const pinManager = this.dialogLocator.get('pin-manager');
			const buttons = [{
				type: ButtonType.CANCEL,
				text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PIN_LIMIT_ALERT_BUTTON_NAME'),
			}];

			if (pinManager)
			{
				buttons.unshift({
					type: ButtonType.DEFAULT,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_PIN_LIMIT_ALERT_OPEN_LIST'),
					onPress: () => {
						void pinManager.openPinList();
					},
				});
			}

			Alert.confirm(title, description, buttons);
		}

		/**
		 * @param {MessageId} messageId
		 * @returns {MessagesModelState|{}}
		 */
		#getMessageModel(messageId)
		{
			return this.store.getters['messagesModel/getById'](messageId);
		}

		/**
		 * @param {MessageId} messageId
		 * @returns {CommentInfoModelState|undefined}
		 */
		#getCommentInfo(messageId)
		{
			return this.store.getters['commentModel/getByMessageId'](messageId);
		}

		/**
		 * @param {MessageId} messageId
		 * @returns {Array<FilesModelState>}
		 */
		#getFilesModel(messageId)
		{
			return this.store.getters['messagesModel/getMessageFiles'](messageId);
		}

		#checkOnlineStatus()
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return false;
			}

			return true;
		}

		#getUiView()
		{
			return this.dialogLocator.get('view').ui;
		}

		/**
		 * The layer the toasts of a saver are shown in. The media viewer opens the save actions over a
		 * widget of its own and names it, while the menu of a message names nothing - and a saver left
		 * without a layer counts its offset from another geometry, so its toast stands a whole offset
		 * above the place every other toast of this menu takes.
		 *
		 * @param {MessageMenuActionHandlerParams} params
		 * @returns {object} the widget of the caller, the view of the dialog when there is none
		 */
		#getSaverParentWidget(params)
		{
			return params.parentWidget ?? this.#getUiView();
		}

		/**
		 * @returns {DialogId}
		 */
		#getDialogId()
		{
			return this.getDialog().dialogId;
		}

		/**
		 * @param {string|null} sectionId
		 * @param {IMessageMenuActionHelper} actionHelper
		 * @returns {boolean}
		 */
		isNestedSection(sectionId, actionHelper)
		{
			if (!sectionId)
			{
				return false;
			}

			const firstLevelSections = this.getOrderedActionTree(actionHelper)
				.map((sectionNode) => sectionNode.sectionId);

			return !firstLevelSections.includes(sectionId);
		}
	}

	module.exports = {
		DialogMessageContextMenu,
		buildReadInfoNextMenu,
	};
});
