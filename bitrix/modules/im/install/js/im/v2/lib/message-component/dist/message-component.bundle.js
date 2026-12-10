/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, imopenlines_v2_lib_openlines, im_v2_application_core, im_v2_const, im_v2_lib_smileManager, im_v2_lib_utils) {
	'use strict';

	const serverComponentList = new Set([im_v2_const.MessageComponent.unsupported, im_v2_const.MessageComponent.error, im_v2_const.MessageComponent.chatCreation, im_v2_const.MessageComponent.ownChatCreation, im_v2_const.MessageComponent.conferenceCreation, im_v2_const.MessageComponent.callInvite, im_v2_const.MessageComponent.copilotCreation, im_v2_const.MessageComponent.copilotMessage, im_v2_const.MessageComponent.aiAssistantMessage, im_v2_const.MessageComponent.supportVote, im_v2_const.MessageComponent.supportSessionNumber, im_v2_const.MessageComponent.supportChatCreation, im_v2_const.MessageComponent.zoomInvite, im_v2_const.MessageComponent.copilotAddedUsers, im_v2_const.MessageComponent.supervisorUpdateFeature, im_v2_const.MessageComponent.supervisorEnableFeature, im_v2_const.MessageComponent.sign, im_v2_const.MessageComponent.admin, im_v2_const.MessageComponent.checkIn, im_v2_const.MessageComponent.generalChatCreationMessage, im_v2_const.MessageComponent.generalChannelCreationMessage, im_v2_const.MessageComponent.channelCreationMessage, im_v2_const.MessageComponent.callMessage, im_v2_const.MessageComponent.voteMessage, im_v2_const.MessageComponent.contactMessage, im_v2_const.MessageComponent.convertToCollabMessage, im_v2_const.MessageComponent.collabCreationMessage, im_v2_const.MessageComponent.sticker, im_v2_const.MessageComponent.aiBizprocMessage]);
	const demoComponentList = new Set([im_v2_const.MessageComponent.taskChatCreationMessage]);
	const localComponentList = new Set([im_v2_const.MessageComponent.uploadLimitError]);

	class MessageComponentManager {
		#message;
		#store;
		constructor(message) {
			this.#message = message;
			this.#store = im_v2_application_core.Core.getStore();
		}
		getName() {
			if (this.#isOpenLinesComponent()) {
				return this.#getOpenLinesComponent();
			}
			if (this.#isDeletedMessage()) {
				return im_v2_const.MessageComponent.deleted;
			}
			if (this.#isServerComponent() || this.#isDemoComponent() || this.#isLocalComponent()) {
				return this.#message.componentId;
			}
			if (this.#hasFiles()) {
				return im_v2_const.MessageComponent.file;
			}
			if (this.#isEmojiOnly() || this.#hasSmilesOnly()) {
				return im_v2_const.MessageComponent.smile;
			}
			if (this.#hasSticker()) {
				return im_v2_const.MessageComponent.sticker;
			}
			return im_v2_const.MessageComponent.default;
		}
		#isOpenLinesComponent() {
			return Boolean(imopenlines_v2_lib_openlines.OpenLinesManager?.getMessageName(this.#message));
		}
		#getOpenLinesComponent() {
			return imopenlines_v2_lib_openlines.OpenLinesManager.getMessageName(this.#message);
		}
		#isServerComponent() {
			return serverComponentList.has(this.#message.componentId);
		}
		#isDemoComponent() {
			return demoComponentList.has(this.#message.componentId);
		}
		#isLocalComponent() {
			return localComponentList.has(this.#message.componentId);
		}
		#hasFiles() {
			return this.#message.files.length > 0;
		}
		#hasText() {
			return this.#message.text.length > 0;
		}
		#hasAttach() {
			return this.#message.attach.length > 0;
		}
		#hasBuilderBlocks() {
			return this.#store.getters['messages/builder/hasBlocks'](this.#message.id);
		}
		#hasSticker() {
			return this.#store.getters['stickers/messages/isSticker'](this.#message.id);
		}
		#isEmptyMessage() {
			return !this.#hasText() && !this.#hasFiles() && !this.#hasAttach() && !this.#hasSticker() && !this.#hasBuilderBlocks();
		}
		#isDeletedMessage() {
			return this.#message.isDeleted || this.#isEmptyMessage();
		}
		#isEmojiOnly() {
			if (this.#isForward()) {
				return false;
			}
			if (!this.#hasOnlyText()) {
				return false;
			}
			return im_v2_lib_utils.Utils.text.isEmojiOnly(this.#message.text);
		}
		#hasSmilesOnly() {
			if (this.#isForward()) {
				return false;
			}
			if (!this.#hasOnlyText()) {
				return false;
			}

			// todo: need to sync with getSmileRatio in lib/parser/src/functions/smile.js
			const smileManager = im_v2_lib_smileManager.SmileManager.getInstance();
			const smiles = smileManager.smileList?.smiles ?? [];
			const sortedSmiles = [...smiles].sort((a, b) => {
				return b.typing.localeCompare(a.typing);
			});
			const pattern = sortedSmiles.map(smile => {
				return im_v2_lib_utils.Utils.text.escapeRegex(smile.typing);
			}).join('|');
			const replacedText = this.#message.text.replaceAll(new RegExp(pattern, 'g'), '');
			const hasOnlySmiles = replacedText.trim().length === 0;
			const matchOnlySmiles = new RegExp(`(?:(?:${pattern})\\s*){4,}`);
			return hasOnlySmiles && !matchOnlySmiles.test(this.#message.text);
		}
		#hasOnlyText() {
			if (!this.#hasText()) {
				return false;
			}
			return !this.#hasFiles() && !this.#hasAttach();
		}
		#isForward() {
			return this.#store.getters['messages/isForward'](this.#message.id);
		}
	}

	// AC-001, the core of the entry into a thread: the message itself must be able to hold a discussion.
	// Every surface asks this - the menu that offers the thread, the plate under the message, the silent
	// entry in the time row and the compact plate of a video note - and every fact below is read where
	// the model keeps it, not guessed from the component the feed draws:
	//   - a system message has no author (`prepareAuthorId()` zeroes it for `system: 'Y'`), and the
	//     component cannot tell it apart: `DefaultMessage` draws it like any other text;
	//   - a deleted message carries `isDeleted`;
	//   - a message on its way to the server carries `sending` or `error` (the sending and the uploading
	//     services set both), and until the server answers its id is a temporary one;
	//   - an unsupported message is a component and nothing else: `prepareComponentId()` writes the
	//     value for a component name the client does not know;
	//   - a message of a bot reporting an error is a component as well, and a fact of its own - neither
	//     the one above nor a message on its way to the server. The server names it
	//     (`COMPONENT_ID => 'ErrorMessage'`), and it has reached the chat like any other message.
	// The list of components that carry the entry is NOT here: it belongs to the menu alone - see
	// `isThreadEntryComponent()`.
	const NO_THREAD_ENTRY_COMPONENTS = new Set([im_v2_const.MessageComponent.unsupported, im_v2_const.MessageComponent.error]);
	const canHaveThreadEntry = message => {
		const isSystemMessage = message.authorId === 0;
		if (isSystemMessage || message.isDeleted) {
			return false;
		}
		const isRealMessage = im_v2_application_core.Core.getStore().getters['messages/isRealMessage'](message.id);
		if (message.sending || message.error || !isRealMessage) {
			return false;
		}
		return !NO_THREAD_ENTRY_COMPONENTS.has(message.componentId);
	};

	// The addition of the menu to the core, and of the menu alone: the item is offered only where a
	// thread, once created, can be reopened - and that is the plate under the message, which lives in
	// `DefaultMessage` and in the family of `FileMessage`. The question goes to the component the feed
	// actually draws the message with (the same resolver of `message-list.js`) and not to `componentId`
	// of the model: the server writes that field for special types alone, so an emoji-only message, a
	// message of smiles and a sticker keep the default value and pass a check made on the raw field.
	// The silent entry deliberately asks no such thing: a check-in, a poll and a document to sign get it
	// in the time row (the decision of 2026-09-15), and the way back into their thread is the list of
	// threads of the sidebar. A bubbleless type - an emoji, a sticker, a video note - carries the
	// compact pill beside its content instead, and that pill counts the replies and stays.
	const THREAD_ENTRY_COMPONENTS = new Set([im_v2_const.MessageComponent.default, im_v2_const.MessageComponent.file, im_v2_const.MessageComponent.smile, im_v2_const.MessageComponent.sticker]);
	const isThreadEntryComponent = message => {
		return THREAD_ENTRY_COMPONENTS.has(new MessageComponentManager(message).getName());
	};

	exports.MessageComponentManager = MessageComponentManager;
	exports.canHaveThreadEntry = canHaveThreadEntry;
	exports.isThreadEntryComponent = isThreadEntryComponent;
})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX?.OpenLines?.v2?.Lib??{}, BX?.Messenger?.v2?.Application??{}, BX?.Messenger?.v2?.Const??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{});;
//# sourceMappingURL=message-component.bundle.js.map
