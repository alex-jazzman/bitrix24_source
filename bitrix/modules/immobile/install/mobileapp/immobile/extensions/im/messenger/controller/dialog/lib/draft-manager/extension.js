/**
 * @module im/messenger/controller/dialog/lib/draft-manager
 */
jn.define('im/messenger/controller/dialog/lib/draft-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { throttle, debounce } = require('utils/function');
	const { DraftType, EventType } = require('im/messenger/const');
	const { ObjectUtils, AsyncQueue } = require('im/messenger/lib/utils');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { RecentService } = require('im/messenger/provider/services/recent');
	const { isDraftTextFilled } = require('im/messenger/model/recent');

	class DraftManager
	{
		/**
		 * @param {MessengerStore} store
		 * @param {DialogView} view
		 * @param {ReplyManager} replyManager
		 * @param {string|number} dialogId
		 * @param {(text: string) => string} prepareDraftText
		 * @param {boolean} initWithExternalForward
		 * @param {RecentService} [recentService] the collaborator, given by a test in place of its own
		 */
		constructor({
			store,
			view,
			replyManager,
			dialogId,
			prepareDraftText,
			initWithExternalForward,
			recentService,
		})
		{
			this.logger = getLoggerWithContext('dialog--draft-manager', this);

			this.store = store;
			this.view = view;
			this.dialogId = dialogId;
			this.replyManager = replyManager;
			this.prepareDraftText = prepareDraftText;
			this.initWithExternalForward = initWithExternalForward;
			this.recentService = recentService ?? new RecentService();

			this.saveDraftThrottled = throttle(this.saveDraft, 3000, this);
			this.saveDraftDebounced = debounce(this.saveDraft, 1500, this);
			this.changeTextHandler = this.changeTextHandler.bind(this);
			this.textSetHandler = this.textSetHandler.bind(this);
			this.onAppPaused = this.onAppPaused.bind(this);

			this.queue = new AsyncQueue();
			this.isSaveDraftCanceled = false;
			this.isClosed = false;
			/** @type {?string} */
			this.lastText = null;
			/** @type {?{messageId: MessageId, text: string}} */
			this.failedCaption = null;

			if (initWithExternalForward)
			{
				void this.clearDraft();
			}
			this.start();

			BX.addCustomEvent(EventType.app.paused, this.onAppPaused);
		}

		start()
		{
			const sourceDraft = this.store.getters['draftModel/getById'](this.dialogId);

			if (!sourceDraft)
			{
				return;
			}
			const draft = this.prepareDraft(sourceDraft);
			const isDraftRepaired = draft !== sourceDraft;

			const draftMessage = {
				id: draft.messageId,
				type: draft.messageType,
				username: draft.userName,
				message: draft.message,
				image: draft.image,
				video: draft.video,
			};

			if (!ObjectUtils.isStringFullSpace(draft.text))
			{
				this.view.setInput(draft.text);
			}

			if (isDraftRepaired && !this.initWithExternalForward)
			{
				void this.saveRepairedDraft(draft);
			}

			if (draft.type === DraftType.reply)
			{
				this.replyManager.initializeQuotingMessage(draftMessage, this.initWithExternalForward);
			}
		}

		/**
		 * @param {DraftModelState} draft
		 * @returns {DraftModelState}
		 */
		prepareDraft(draft)
		{
			try
			{
				const text = this.prepareDraftText(draft.text);
				if (text !== draft.text)
				{
					return { ...draft, text };
				}
			}
			catch (error)
			{
				this.logger.error('start: draft repair failed');
			}

			return draft;
		}

		/**
		 * @param {DraftModelState} draft
		 * @returns {Promise<void>}
		 */
		saveRepairedDraft(draft)
		{
			return this.queue.enqueue(async () => {
				try
				{
					await this.setRepairedDraftInStore(draft);
				}
				catch (error)
				{
					this.logger.error('start: repaired draft save failed');
				}
			});
		}

		changeTextHandler(message)
		{
			// the field holds the text of the edited message: it is never the draft of the chat
			if (this.replyManager.isEditInProcess)
			{
				return;
			}

			this.lastText = message;
			this.isSaveDraftCanceled = false;
			this.saveDraftThrottled(message);
			this.saveDraftDebounced(message);
		}

		/**
		 * @desc The field was filled or emptied by the code, not by typing: no changeText follows, so the text
		 *   to write on the close or the pause is taken from here.
		 * @param {string} text
		 */
		textSetHandler(text)
		{
			if (this.replyManager.isEditInProcess)
			{
				return;
			}

			this.lastText = text;
		}

		/**
		 * @param {string} message
		 */
		saveDraft(message)
		{
			if (this.isSaveDraftCanceled || this.isClosed || this.replyManager.isEditInProcess)
			{
				this.logger.log('saveDraft skipped', message);

				return Promise.resolve();
			}

			this.logger.log('saveDraft', message);

			return this.queue.enqueue(() => this.setInStore(this.createDraft(message)));
		}

		/**
		 * @desc Writes the draft right away, bypassing the timers of changeTextHandler.
		 * @param {?string} text
		 * @return {Promise<void>}
		 */
		flush(text = this.lastText)
		{
			if (this.isClosed || this.replyManager.isEditInProcess || typeof text !== 'string')
			{
				return Promise.resolve();
			}

			// a new edit starts from here, so the caption of the previous failed one no longer applies
			this.failedCaption = null;
			this.lastText = text;

			return this.writeText(text);
		}

		/**
		 * @desc The app may be unloaded from the background without any other event, so the draft is written
		 *   right away. During the edit the draft is the text the edit took the field over from.
		 */
		onAppPaused()
		{
			if (this.isClosed)
			{
				return;
			}

			if (!this.replyManager.isEditInProcess)
			{
				void this.flush();

				return;
			}

			const bufferText = this.replyManager.inputTextBuffer;
			if (Type.isStringFilled(bufferText))
			{
				void this.writeText(bufferText);
			}
		}

		/**
		 * @param {string} text
		 * @return {Promise<void>}
		 */
		writeText(text)
		{
			this.isSaveDraftCanceled = false;

			const draft = this.createDraft(text);
			if (!this.isDraftChanged(draft))
			{
				return Promise.resolve();
			}

			if (draft.type === DraftType.text && ObjectUtils.isStringFullSpace(text))
			{
				return this.queue.enqueue(() => this.clearDraft());
			}

			return this.queue.enqueue(() => this.setInStore(draft));
		}

		/**
		 * @desc Writes the last typed text and mutes the writes scheduled before the chat was closed.
		 * @return {Promise<void>}
		 */
		async close()
		{
			const writePromise = this.replyManager.isEditInProcess ? this.saveFailedCaption() : this.flush();
			this.isClosed = true;
			BX.removeCustomEvent(EventType.app.paused, this.onAppPaused);

			await writePromise;
		}

		/**
		 * @desc The caption of a failed edit was returned into the edit mode: when the chat is left from that
		 *   edit, the caption goes to the draft as plain text instead of being lost.
		 * @param {MessageId} messageId
		 * @param {string} text
		 */
		rememberFailedCaption(messageId, text)
		{
			this.failedCaption = { messageId, text };
		}

		/**
		 * @return {Promise<void>}
		 */
		saveFailedCaption()
		{
			const caption = this.failedCaption;
			this.failedCaption = null;

			const editMessageId = this.replyManager.getEditMessage()?.id;
			if (!caption || String(editMessageId) !== String(caption.messageId))
			{
				return Promise.resolve();
			}

			return this.saveTextToEmptyDraft(caption.text);
		}

		/**
		 * @desc The text of a failed edit may not replace a draft of the user, so it fills an empty draft only.
		 * @param {string} text
		 * @return {Promise<void>}
		 */
		saveTextToEmptyDraft(text)
		{
			const draft = this.getDraft();
			if (Type.isStringFilled(draft?.text?.trim()))
			{
				return Promise.resolve();
			}

			// the field may stay open and empty: the close or the pause keeps the caption instead of erasing it
			this.lastText = text;

			// an empty reply draft keeps its quote, the text only fills it
			return this.setInStore({
				dialogId: this.dialogId,
				type: draft?.type === DraftType.reply ? DraftType.reply : DraftType.text,
				text,
			});
		}

		/**
		 * @param {string} text
		 * @return {DraftModelState}
		 */
		createDraft(text)
		{
			/** @type DraftModelState */
			const draft = {
				dialogId: this.dialogId,
				type: DraftType.text,
				text,
			};

			// during the edit the reply quote waits in the background and still belongs to the draft
			const isQuoteInBackground = this.replyManager.isEditInProcess && this.replyManager.isQuoteInBackground;
			if (this.replyManager.isQuoteInProcess || isQuoteInBackground)
			{
				const quoteMessage = this.replyManager.quoteMessage;
				draft.type = DraftType.reply;
				draft.messageId = quoteMessage.id;
				draft.messageType = quoteMessage.type;
				draft.message = quoteMessage.message;
				draft.userName = quoteMessage.username;
				draft.video = quoteMessage.video ?? null;
				draft.image = quoteMessage.image ?? null;
			}

			return draft;
		}

		/**
		 * @param {DraftModelState} draft
		 * @return {boolean}
		 */
		isDraftChanged(draft)
		{
			const storedDraft = this.getDraft();
			const storedText = storedDraft?.text ?? '';
			const storedQuoteId = storedDraft?.type === DraftType.reply ? storedDraft.messageId : null;
			const quoteId = draft.type === DraftType.reply ? draft.messageId : null;

			return storedText !== draft.text || String(storedQuoteId) !== String(quoteId);
		}

		/**
		 * @param {string} text
		 *
		 * @returns {Promise}
		 */
		cancelReply(text)
		{
			if (!text.trim())
			{
				return this.clearDraft();
			}

			return this.queue.enqueue(() => this.setInStore({
				text,
				type: DraftType.text,
				dialogId: this.dialogId,
			}));
		}

		/**
		 *
		 * @param {Message} message
		 * @param {typeof InputQuoteType} type
		 * @param {string} text
		 *
		 * @returns {Promise}
		 */
		setQuotMessageInStore(message, type, text)
		{
			if (type === DraftType.edit)
			{
				return Promise.resolve();
			}

			/** @type {DraftModelState} */
			const draft = {
				dialogId: this.dialogId,
				text,
				messageType: message.type,
				messageId: message.id,
				message: message.message,
				userName: message.username,
				type,
			};

			return this.queue.enqueue(() => this.setInStore(draft));
		}

		/**
		 * @param {{isSent?: boolean}} [options] isSent - the draft is cleared because it goes out as
		 *   a message: the row the draft held stays for that message. Anything else in the argument,
		 *   such as the dialogId some callers pass, means no send.
		 * @returns {Promise}
		 */
		async clearDraft(options)
		{
			this.logger.log('clearDraft');
			this.isSaveDraftCanceled = true;
			// lastText is left alone: the field is emptied through textSet, and the text typed after the clear
			// still has to reach the draft on the close
			const isSent = Type.isPlainObject(options) && options.isSent === true;

			await this.deleteDraft();
			await this.updateRecent({ isSent });
		}

		/**
		 * @returns {Promise}
		 */
		async setInStore(draft)
		{
			await this.store.dispatch('draftModel/set', draft);
			await this.updateRecent();
		}

		/**
		 * @returns {Promise}
		 */
		async setRepairedDraftInStore(draft)
		{
			await this.store.dispatch('draftModel/setPreservingLastActivityDate', draft);
			await this.updateRecent();
		}

		/**
		 * @desc The single point where the row a draft holds is switched on. The branch is chosen by
		 *   the service from the state of the draft, not by the name of the method that got here.
		 *   Saving, clearing, restoring and removing the draft end in this call, and so does the load
		 *   of a chat whose draft has text.
		 * @param {{isSent?: boolean}} [options]
		 * @returns {Promise<void>}
		 */
		updateRecent(options)
		{
			return this.recentService.applyDraft(this.dialogId, options);
		}

		/**
		 * @desc The data of the chat - its type, role and recentConfig - come with the load of the
		 *   chat, and a draft saved before that may have been refused the row for want of them. Called
		 *   once the chat has loaded; a draft without text writes nothing.
		 * @returns {Promise<void>}
		 */
		reapplyDraft()
		{
			return this.queue.enqueue(async () => {
				if (!isDraftTextFilled(this.getDraft()?.text))
				{
					return;
				}

				await this.updateRecent();
			});
		}

		/**
		 * @returns {DraftModelState}
		 */
		getDraft()
		{
			return this.store.getters['draftModel/getById'](this.dialogId);
		}

		/**
		 * @returns {Promise<Boolean>}
		 */
		deleteDraft()
		{
			return this.store.dispatch('draftModel/delete', { dialogId: this.dialogId });
		}

		/**
		 * @desc Removes the draft that quotes or edits the message, and then lets the service take off
		 *   the row the draft held, as clearing does. The message is not sent, so neither is the draft.
		 * @param {number} messageId
		 * @returns {Promise<Boolean>} the result of the removal, false when the draft is of another message
		 */
		async removeDraftByMessageId(messageId)
		{
			const draftModel = this.getDraft();

			if (
				messageId
				&& draftModel?.messageId
				&& String(draftModel?.messageId) === String(messageId))
			{
				const isRemoved = await this.deleteDraft();
				await this.updateRecent({ isSent: false });

				return isRemoved;
			}

			return false;
		}
	}

	module.exports = { DraftManager };
});
