/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/message-action-helper
 */

jn.define('im/messenger/controller/dialog/lib/message-menu/src/message-action-helper', (require, exports, module) => {
	const { Type } = require('type');
	const { isModuleInstalled } = require('module');
	const {
		DialogType,
		ActionByUserType,
		MessageComponent,
		TranscriptStatus,
	} = require('im/messenger/const');

	const { Feature, MobileFeature } = require('im/messenger/lib/feature');
	const { ChatPermission, UserPermission } = require('im/messenger/lib/permission-manager');
	const { MessageHelper, DialogHelper } = require('im/messenger/lib/helper');
	const { selectDownloadableFiles } = require(
		'im/messenger/controller/dialog/lib/message-menu/src/saver/base-saver',
	);

	/**
	 * @class MessageMenuActionHelper
	 * @implements IMessageMenuActionHelper
	 */
	class MessageMenuActionHelper
	{
		/** @type {MessageHelper} */
		#messageHelper;
		/** @type {DialogHelper} */
		#dialogHelper;
		/** @type {number|undefined} */
		#downloadableFileCount;

		/**
		 * @param {MessagesModelState} messageModel
		 * @param {FilesModelState || undefined} fileModel
		 * @param {TranscriptModelState || undefined} transcriptModel
		 * @param {DialoguesModelState} dialogModel
		 * @param {UsersModelState} userModel
		 * @param {boolean} isPinned
		 * @param {boolean} [isPersonallyPinned]
		 * @param {boolean} isUserSubscribed
		 */
		constructor({
			messageModel,
			fileModel,
			transcriptModel,
			dialogModel,
			userModel,
			isPinned,
			isPersonallyPinned = false,
			isUserSubscribed,
		})
		{
			this.messageModel = messageModel;
			this.fileModel = fileModel;
			this.transcriptModel = transcriptModel;
			this.dialogModel = dialogModel;
			this.userModel = userModel;
			this.isPinned = isPinned;
			this.isPersonallyPinned = isPersonallyPinned;
			this.isUserSubscribed = isUserSubscribed;
			/** @type {?IReadInfoMenuData} filled by the menu manager before the menu is built */
			this.readInfoMenuData = null;
			this.#messageHelper = MessageHelper.createByModel(messageModel);
			this.#dialogHelper = DialogHelper.createByModel(dialogModel);
		}

		isPossibleReact()
		{
			if (this.#dialogHelper.isBot && this.#isYour())
			{
				return false;
			}

			if (this.#isCopilot())
			{
				return true;
			}

			if (this.#isBot())
			{
				return UserPermission.canBotSetReactions(this.userModel);
			}

			return true;
		}

		isPossibleReply()
		{
			if (this.#isChannel())
			{
				return false;
			}

			if (this.#isRootMessage())
			{
				return false;
			}

			return ChatPermission.canReply(this.dialogModel);
		}

		/**
		 * CAP-01: Public helper — gate for UI affordances that lead to reply-with-media scenarios
		 * (e.g. file/image/video attach options shown while in reply mode).
		 * Returns true only when both native build and server support media reply
		 * (Feature.isReplyWithMediaAvailable = native chat_reply_with_media && server FEAT-01).
		 * Regular text reply (isPossibleReply) is NOT affected — no regression on AC-022.
		 *
		 * Active protection: send-side degradation in sendFilesWithText already suppresses the
		 * replyId when the flag is off. On mobile, reply is a unified action (enter reply mode,
		 * then optionally attach) — there is no separate "reply-with-media" menu item to gate today.
		 * This method is the designated hook point for that gate once native-side integration
		 * exposes a dedicated reply-with-media affordance or menu entry (planned Q-3 native integration).
		 * @returns {boolean}
		 */
		isPossibleReplyWithMedia()
		{
			return this.isPossibleReply() && Feature.isReplyWithMediaAvailable;
		}

		isPossibleCopy()
		{
			if (this.isDialogCopilot())
			{
				return this.#hasSelectableText() && !this.#isDeleted();
			}

			return this.#hasSelectableText() && !this.#isVote();
		}

		/**
		 * The speech of a transcript the user has opened, and an empty string in every other state:
		 * a transcript still running, one that ended in an error and one left collapsed give nothing
		 * to take, so they must not bring the copy item into the menu either.
		 *
		 * @return {string}
		 */
		getExpandedTranscriptText()
		{
			if (this.transcriptModel?.status !== TranscriptStatus.expanded)
			{
				return '';
			}

			return Type.isStringFilled(this.transcriptModel.text) ? this.transcriptModel.text : '';
		}

		/**
		 * Whether the native side may put this message into text selection mode. The selection takes
		 * the same text as the copy item, so it is offered for the same messages: a vote, and a
		 * deleted message of a CoPilot dialog, give their text away through neither. The speech of an
		 * opened transcript is a surface of its own: a voice message without a caption is selected
		 * there and nowhere else, so the flag has to be up for it too.
		 *
		 * @return {boolean}
		 */
		isPossibleTextSelection()
		{
			if (this.#isSystem() || this.#isTemporary())
			{
				return false;
			}

			return this.isPossibleCopy();
		}

		isPossibleCopyLink()
		{
			if (this.isDialogCopilot())
			{
				return false;
			}

			return !this.#isComment() || this.isDialogThread();
		}

		/**
		 * In a thread the mark is real unread messages of the thread chat (CONTRACT-UNREAD-01), not
		 * the recent flag, so the root message stays out: it belongs to the parent chat and would
		 * unread the parent instead. The comments of a channel keep the ban whole (AC-006).
		 *
		 * @returns {boolean}
		 */
		isPossibleMark()
		{
			if (this.#isComment() && (!this.isDialogThread() || this.#isRootMessage()))
			{
				return false;
			}

			if (!this.#isViewed() || this.#isYour())
			{
				return false;
			}

			return Number(this.messageModel.id) !== Number(this.dialogModel.markedId);
		}

		isPossiblePin()
		{
			if (this.dialogModel.type === DialogType.comment)
			{
				return false;
			}

			if (!ChatPermission.canPost(this.dialogModel))
			{
				return false;
			}

			return !this.isPinned;
		}

		isPossibleUnpin()
		{
			if (this.dialogModel.type === DialogType.comment)
			{
				return false;
			}

			if (!ChatPermission.canPost(this.dialogModel))
			{
				return false;
			}

			return this.isPinned;
		}

		/**
		 * The personal mark asks for no right to post: it is offered wherever the message itself is
		 * (AC-002). The general and the personal mark are independent, so an already pinned message
		 * still offers the personal variant.
		 *
		 * @return {boolean}
		 */
		isPossiblePersonalPin()
		{
			if (!this.#isPersonalPinAvailableInDialog())
			{
				return false;
			}

			return !this.isPersonallyPinned;
		}

		/**
		 * @return {boolean}
		 */
		isPossiblePersonalUnpin()
		{
			if (!this.#isPersonalPinAvailableInDialog())
			{
				return false;
			}

			return this.isPersonallyPinned;
		}

		isPossibleForward()
		{
			if (this.#isVote())
			{
				return false;
			}

			// a vote inside a discussion stays unavailable whatever the feature says: the ban on votes
			// is ours and does not depend on the server, which would let one through
			return this.dialogModel.type !== DialogType.comment || Feature.isChatThreadsAvailable;
		}

		isPossibleCreate()
		{
			if (this.#isChannel())
			{
				return false;
			}

			return !this.#isDeleted()
				&& !this.#isVote()
				&& !this.#isSticker()
				&& !this.#isDeletedSticker()
			;
		}

		isPossibleTaskCreate()
		{
			return this.isPossibleCreate()
				&& Feature.isMultilevelMessageMenuSupported
				&& isModuleInstalled('tasks')
				&& UserPermission.canPerformActionByUserType(ActionByUserType.createAnyTask);
		}

		isPossibleAiTaskCreate()
		{
			// The server refuses a system message as an unsupported source, so the item is kept out of
			// the menu rather than offered and answered with a toast. Excluded here and not in
			// isPossibleCreate(): the neighbouring create items go to services with rules of their own.
			return this.isPossibleCreate()
				&& !this.#isSystem()
				&& Feature.isAiTaskCreationFromMessagesEntryPointAvailable
				&& !this.#isEmojiOrSmileOnly();
		}

		isPossibleEventCreate()
		{
			return this.isPossibleCreate()
				&& Feature.isMultilevelMessageMenuSupported
				&& isModuleInstalled('calendar')
				&& UserPermission.canPerformActionByUserType(ActionByUserType.createCalendarEvent);
		}

		isPossibleSaveFile()
		{
			return this.#getDownloadableFileCount() > 0 && !this.#isDeleted();
		}

		isPossibleSaveToDisk()
		{
			return this.isPossibleSaveFile()
				&& UserPermission.canPerformActionByUserType(ActionByUserType.saveFileToDisk);
		}

		isPossibleDownloadToDevice()
		{
			return (this.#isSingleDownloadableFileMessage() && this.isPossibleSaveFile())
				|| (this.isPossibleSaveSeveralFiles() && this.#isSeveralFilesDownloadPossible());
		}

		/**
		 * Several files to act on at once. The message keeps its own attachments and the files of its
		 * blocks in different places, so the count comes from the file source of the menu, not from
		 * the attachment list alone. Unlike `#isGallery()`, which looks at the attachments only.
		 *
		 * @returns {boolean}
		 */
		isPossibleSaveSeveralFiles()
		{
			return this.#getDownloadableFileCount() > 1 && !this.#isDeleted();
		}

		isPossibleSaveToLibrary()
		{
			return this.isPossibleSaveMediaToLibrary() && !this.#isGallery();
		}

		isPossibleSaveMediaToLibrary()
		{
			return (this.#isImage() || this.#isVideo() || this.#isAudio()) && !this.#isDeleted();
		}

		isPossibleShowProfile()
		{
			return !this.#isYour()
				&& !this.#isSystem()
				&& !this.isDialogCopilot()
				&& !this.#isBot()
				&& UserPermission.canPerformActionByUserType(ActionByUserType.openProfile)
				&& UserPermission.canPerformActionByUserType(ActionByUserType.openProfile, this.userModel);
		}

		isPossibleCallFeedback()
		{
			return !this.#isYour() && !this.#isSystem() && (this.isDialogCopilot() || this.isAiAssistantMessage());
		}

		/**
		 * AC-033: a reply of a thread leads to the message the thread hangs on. In the comments of a
		 * channel the item stays absent - there the gesture belongs to the post, which the comment
		 * screen shows above the feed anyway.
		 *
		 * @returns {boolean}
		 */
		isPossibleGoToRootMessage()
		{
			return this.getThreadRoot() !== null;
		}

		/**
		 * The parent chat that carries the thread and the root message it hangs on. Null wherever the
		 * pair cannot be told, the comments of a channel included: no item is offered that would fail
		 * on tap (AC-045).
		 *
		 * @returns {?{parentDialogId: DialogId, rootMessageId: number}}
		 */
		getThreadRoot()
		{
			const parentDialogId = this.#getThreadParent()?.dialogId;
			const rootMessageId = Number(this.dialogModel.parentMessageId);
			if (!Type.isStringFilled(parentDialogId) || !Type.isNumber(rootMessageId) || rootMessageId <= 0)
			{
				return null;
			}

			return { parentDialogId, rootMessageId };
		}

		isPossibleMultiselect()
		{
			if (this.#isComment() && !this.isDialogThread())
			{
				return false;
			}

			if (this.#isVote())
			{
				return false;
			}

			return !this.messageModel.sending;
		}

		isPossibleEdit()
		{
			if (this.isDialogCopilot() && this.#isMessageToCopilot())
			{
				return false;
			}

			// CAP-02: a video note is editable only where its caption is rendered
			return this.#isYour()
				&& !this.#isDeleted()
				&& !this.#isSystem()
				&& !this.#isForward()
				&& !this.#isVote()
				&& (!this.#isVideoNote() || Feature.isVideoNoteCaptionAvailable)
				&& !this.#isSticker()
				&& !this.#isDeletedSticker()
				&& !this.#isBlock()
				&& !this.#isContact()
			;
		}

		isPossibleDelete()
		{
			const canDeleteOtherMessage = ChatPermission.canDeleteOtherMessage(this.dialogModel);

			if (this.#isYour())
			{
				if (this.#isDeleted())
				{
					return false;
				}

				return ChatPermission.canDeleteOwnMessage(this.dialogModel);
			}

			return canDeleteOtherMessage;
		}

		isPossibleSubscribe()
		{
			return (
				this.#hostsDiscussions()
				&& !this.isUserSubscribed
				&& !this.#isSystem()
				&& !this.#isVote()
				&& !this.#isDeletedSticker()
			);
		}

		isPossibleUnsubscribe()
		{
			return (
				this.#hostsDiscussions()
				&& this.isUserSubscribed
				&& !this.#isSystem()
				&& !this.#isVote()
				&& !this.#isDeletedSticker()
			);
		}

		isPossibleResend()
		{
			return this.#isSendError();
		}

		isPossibleFinishVote()
		{
			return (
				Feature.isVoteMessageAvailable
				&& this.#isYour()
				&& this.#isVoteModelExist()
				&& !this.#isFinishedVote()
			);
		}

		isPossibleRevote()
		{
			return (
				Feature.isVoteMessageAvailable
				&& this.#isVotedVote()
				&& this.#isRevotingVote()
				&& !this.#isFinishedVote()
			);
		}

		isPossibleOpenVoteResult()
		{
			return (
				Feature.isVoteMessageAvailable
				&& this.#isYour()
				&& this.#isVoteModelExist()
				&& !this.#isEmptyVote()
			);
		}

		isPossibleAskCopilot()
		{
			if (!Feature.isCopilotMentionAvailable)
			{
				return false;
			}

			if (!this.#dialogHelper?.isCopilotMentionSupported)
			{
				return false;
			}

			if (
				this.#isSticker()
				|| this.#isDeletedSticker()
			)
			{
				return false;
			}

			return ChatPermission.canReply(this.dialogModel);
		}

		#isDeleted()
		{
			return this.#messageHelper.isDeleted;
		}

		#isForward()
		{
			return this.#messageHelper.isForward;
		}

		#isGallery()
		{
			return this.#messageHelper.isGallery;
		}

		/**
		 * Number of files the menu actions work on: the attachments of the message plus the files of
		 * its blocks, less what the download policy does not allow to save. A file id without a model
		 * in the store is not counted, because no action can reach such a file. Memoized for the
		 * lifetime of the helper, which is one menu build: both halves of the file set behind the
		 * count are memoized by the message helper the same way.
		 *
		 * @returns {number}
		 */
		#getDownloadableFileCount()
		{
			this.#downloadableFileCount ??= selectDownloadableFiles(this.#messageHelper.getAllFiles()).length;

			return this.#downloadableFileCount;
		}

		#isVideo()
		{
			return this.#messageHelper.isVideo;
		}

		#isImage()
		{
			return this.#messageHelper.isImage;
		}

		#isAudio()
		{
			return this.#messageHelper.isAudio;
		}

		#isSystem()
		{
			return this.#messageHelper.isSystem;
		}

		#isText()
		{
			return this.#messageHelper.isText;
		}

		/**
		 * A message the server has not answered for yet: its id is not a number, and the actions of
		 * the selection have nothing to address.
		 *
		 * @return {boolean}
		 */
		#isTemporary()
		{
			return this.messageModel.sending === true || !Type.isNumber(Number(this.messageModel.id));
		}

		/**
		 * Text the user can take from the message: its own text, or the speech of a transcript kept
		 * open next to it. A deleted message keeps a placeholder text of its own, but its transcript
		 * is no longer the speech of anything on screen, so there the transcript counts for nothing.
		 *
		 * @return {boolean}
		 */
		#hasSelectableText()
		{
			return this.#isText() || (!this.#isDeleted() && this.getExpandedTranscriptText() !== '');
		}

		#isViewed()
		{
			return this.#messageHelper.isViewed;
		}

		#isYour()
		{
			return this.#messageHelper.isYour;
		}

		#isVote()
		{
			return this.#messageHelper.isVote;
		}

		#isVoteModelExist()
		{
			return this.#messageHelper.isVoteModelExist;
		}

		#isFinishedVote()
		{
			return this.#messageHelper.isFinishedVote;
		}

		#isVotedVote()
		{
			return this.#messageHelper.isVotedVote;
		}

		#isRevotingVote()
		{
			return this.#messageHelper.isRevotingVote;
		}

		#isEmptyVote()
		{
			return this.#messageHelper.isEmptyVote;
		}

		#isVideoNote()
		{
			return this.#messageHelper.isVideoNote;
		}

		#isSticker()
		{
			return this.#messageHelper.isSticker;
		}

		#isDeletedSticker()
		{
			return this.#messageHelper.isDeletedSticker;
		}

		#isBlock()
		{
			return this.#messageHelper.isBlock;
		}

		#isContact()
		{
			return this.#messageHelper.getComponentId() === MessageComponent.contact;
		}

		isDialogCopilot()
		{
			return this.dialogModel.type === DialogType.copilot;
		}

		/**
		 * The dialog is a thread rather than the comments of a channel. Both are the same type of
		 * chat, so the answer belongs to the parent (ALG-04) and is asked of it. A parent absent from
		 * the store answers no: where the client cannot tell the two apart the bans of the comment
		 * machinery stay in force, and no item appears that would fail on tap (AC-045).
		 *
		 * @returns {boolean}
		 */
		isDialogThread()
		{
			return this.#getThreadParent() !== null;
		}

		/**
		 * @returns {?DialogHelper} the parent chat while it is one that hosts threads
		 */
		#getThreadParent()
		{
			if (!this.#isComment())
			{
				return null;
			}

			const parentChatId = Number(this.dialogModel.parentChatId);
			if (!Type.isNumber(parentChatId) || parentChatId <= 0)
			{
				return null;
			}

			const parentHelper = DialogHelper.createByChatId(parentChatId);

			return parentHelper?.hostsThreads ? parentHelper : null;
		}

		/**
		 * The dialog hosts threads rather than the comments of a channel: there the caption of the
		 * discussion item differs, its composition does not (AC-006).
		 *
		 * @returns {boolean}
		 */
		hostsThreads()
		{
			return Boolean(this.#dialogHelper?.hostsThreads);
		}

		/**
		 * The rules of the chat leave a thread to be started on its messages: the switch of the chat
		 * and the rule manageThreadCreate, the pair the server refuses by (AC-045). Following a
		 * discussion that is already there is no creation and is not weighed by it.
		 *
		 * @returns {boolean}
		 */
		canCreateThread()
		{
			return Boolean(this.#dialogHelper?.canCreateThread);
		}

		isAiAssistantMessage()
		{
			return this.#messageHelper.isAiAssistant;
		}

		#isBot()
		{
			return Boolean(this.userModel?.bot);
		}

		#isCopilot()
		{
			return this.#messageHelper.isCopilot;
		}

		#isMessageToCopilot()
		{
			return !(this.messageModel.text.includes('[USER') || this.messageModel.text.includes('[user'));
		}

		isAdmin()
		{
			return this.#dialogHelper?.isCurrentUserOwner;
		}

		isManager()
		{
			return this.#dialogHelper?.isCurrentUserManager;
		}

		#isChannel()
		{
			return this.#dialogHelper?.isChannel;
		}

		#hostsDiscussions()
		{
			return Boolean(this.#dialogHelper?.hostsDiscussions);
		}

		#isComment()
		{
			return this.#dialogHelper?.isComment;
		}

		#isRootMessage()
		{
			return Number(this.dialogModel.parentMessageId) === Number(this.messageModel.id);
		}

		/**
		 * The server flag is the full switch of the personal pin, so with it down neither the mark
		 * nor its removal reaches the menu. Pins of a comment chat are out of the scope of the
		 * feature: neither the header nor the list appears there, so the mark would stay invisible.
		 *
		 * @return {boolean}
		 */
		#isPersonalPinAvailableInDialog()
		{
			if (!Feature.isPersonalPinAvailable)
			{
				return false;
			}

			return this.dialogModel.type !== DialogType.comment;
		}

		#isEmojiOrSmileOnly()
		{
			return this.#messageHelper.isEmojiOrSmileOnlyForAiTask;
		}

		#isSendError()
		{
			return this.messageModel.error === true;
		}

		#isSingleDownloadableFileMessage()
		{
			return this.#getDownloadableFileCount() === 1;
		}

		#isSingleAttachmentMessage()
		{
			return this.#messageHelper.files.length === 1;
		}

		/**
		 * Several files reach the device only when the native build downloads them at once (API 60+).
		 * Below that a message is saved when it carries a single attachment of its own — a block
		 * message never gets there, its native support ('chat_builder') is newer than API 60.
		 *
		 * @returns {boolean}
		 */
		#isSeveralFilesDownloadPossible()
		{
			return MobileFeature.isMultipleFilesDownloadSupported() || this.#isSingleAttachmentMessage();
		}
	}

	module.exports = { MessageMenuActionHelper };
});
