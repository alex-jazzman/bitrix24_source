/**
 * @module im/messenger/provider/services/sending/preview-send/src/service
 */
jn.define('im/messenger/provider/services/sending/preview-send/src/service', (require, exports, module) => {
	const { Type } = require('type');
	const { chunk } = require('utils/array');
	const { Uuid } = require('utils/uuid');

	const { PerfPoint } = require('debug/prism');
	const { EventType, ErrorCode } = require('im/messenger/const');
	const { FilesUploadServiceEvent } = require('im/messenger/provider/services/sending/files');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { LoggerManager } = require('im/messenger/lib/logger');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { Loc } = require('im/messenger/loc');
	const { ObjectUtils } = require('im/messenger/lib/utils');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { AfterScrollMessagePosition } = require('im/messenger/view/dialog');

	const logger = LoggerManager.getInstance().getLogger('service--sending');

	// repeats UPLOAD_FILES_CHUNK_SIZE of the today path: the constant lives inside the module of
	// `sending/service` and is not exported, so the value is kept in step by hand
	const FILES_CHUNK_SIZE = 10;

	const SEND_REASON = 'send';

	const MESSAGE_UPDATE_MUTATION = 'messagesModel/update';
	const MESSAGE_DELETE_MUTATION = 'messagesModel/delete';

	/**
	 * Publishes the result of the attachment preview (`completed` of the native screen).
	 *
	 * The path is added beside the today one instead of replacing it - sending files is the hottest
	 * scenario of the messenger. The Disk keeps going through `SendingService.sendFiles`; the files of
	 * the device are cut into messages of ten in the order of the screen, the caption rides the last one.
	 * The native file objects are published as they came, without any conversion.
	 *
	 * @class PreviewSendService
	 */
	class PreviewSendService
	{
		/**
		 * @param {DialogLocator} dialogLocator
		 */
		constructor(dialogLocator)
		{
			/** @private */
			this.dialogLocator = dialogLocator;

			/**
			 * @private
			 * @type {Map<string, AttachSetAnalyticsData>}
			 */
			this.setsAwaitingCommit = new Map();

			/** @private */
			this.commitDoneHandler = this.#handleCommitDone.bind(this);
			/** @private */
			this.commitErrorHandler = this.#handleCommitError.bind(this);
			/** @private */
			this.messageUpdateHandler = this.#handleMessageUpdate.bind(this);
			/** @private */
			this.messageDeleteHandler = this.#handleMessageDelete.bind(this);

			/** @private */
			this.isDisposed = false;
		}

		// region getters
		/**
		 * @private
		 * @return {DialogId}
		 */
		get dialogId()
		{
			return this.dialogLocator.get('dialogId');
		}

		/**
		 * @private
		 * @return {DialogView}
		 */
		get view()
		{
			return this.dialogLocator.get('view');
		}

		/**
		 * @private
		 * @return {DraftManager}
		 */
		get draftManager()
		{
			return this.dialogLocator.get('draft-manager');
		}

		/**
		 * @private
		 * @return {ReplyManager}
		 */
		get replyManager()
		{
			return this.dialogLocator.get('reply-manager');
		}

		/**
		 * @private
		 * @return {MessageSender}
		 */
		get messageSender()
		{
			return this.dialogLocator.get('message-sender');
		}

		/**
		 * @private
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @private
		 * @return {MessengerCoreStoreManager}
		 */
		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}

		/**
		 * @private
		 * @return {FilesUploadService}
		 */
		get filesUploadService()
		{
			return serviceLocator.get('sending-service').filesUploadService;
		}
		// endregion getters

		/**
		 * @desc The dialog is gone: the sets still awaited are dropped from the metric together with the
		 * subscriptions, because the services they are made on belong to the application and would keep the
		 * closed dialog alive through this one. A publication still running ends without waiting for anything.
		 */
		dispose()
		{
			this.isDisposed = true;

			if (this.setsAwaitingCommit.size === 0)
			{
				return;
			}

			this.setsAwaitingCommit.clear();
			this.#unsubscribeFromCommit();
		}

		/**
		 * @desc The single return of one opening: publishes the set, or gives the caption back to the
		 * input when the screen was closed without sending.
		 * @param {PreviewResult} result
		 * @return {Promise<void>}
		 */
		async handleResult(result)
		{
			logger.log(`${this.constructor.name}.handleResult:`, this.dialogId, result);

			if (result.reason !== SEND_REASON)
			{
				this.#restoreInput(result.text);

				return;
			}

			if (!Type.isArrayFilled(result.items))
			{
				await this.#sendCaptionAlone(result.text);

				return;
			}

			const diskFiles = result.items.filter((item) => Boolean(item.dataAttributes));
			const hasDeviceFiles = diskFiles.length < result.items.length;

			if (diskFiles.length > 0 && hasDeviceFiles)
			{
				this.#rejectMixedSources(result);

				return;
			}

			// read before the input actions: closing the quote drops the message standing behind it
			const replyId = this.#getReplyId();

			if (diskFiles.length > 0)
			{
				await this.#sendFromDisk(diskFiles, result.text, replyId);

				return;
			}

			this.#finishTextFieldActions();

			const point = new PerfPoint('IM Gallery Send Publish', `dialog ${this.dialogId}`).start();
			try
			{
				await this.#publish(result, replyId, point);
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @desc ERR-015: files of the Disk and of the device cannot go as one send yet, and sending one half
		 * would lose the other silently. The screen is expected to block it; if it did not, nothing is
		 * published, the user is told why and the caption comes back to the input.
		 * @private
		 * @param {PreviewResult} result
		 */
		#rejectMixedSources({ items, text })
		{
			const fromDisk = items.filter((item) => Boolean(item.dataAttributes)).length;
			logger.error(`${this.constructor.name}.rejectMixedSources:`, {
				total: items.length,
				fromDisk,
				fromDevice: items.length - fromDisk,
			});

			Notification.showToastWithParams({
				message: Loc.getMessage('IMMOBILE_MESSENGER_PROVIDER_SERVICES_PREVIEW_SEND_MIXED_SOURCES'),
			});

			this.#restoreInput(text);
		}

		/**
		 * @desc The files of the Disk go the today way: `SendingService.sendFiles` tells them by
		 * `dataAttributes` and commits them from the Disk with the caption.
		 *
		 * The input is cleared before the call, as on the path of the device: the call lasts until the
		 * commit. A refusal that came before the message of the set reached the chat leaves nothing to
		 * repeat, so the caption comes back to the composer (AC-042). A refusal after it keeps the caption
		 * on the failed message for the today repeat. The message is told by the temporary id handed to
		 * `sendFiles`, so a parallel send of other files does not pass for it.
		 *
		 * The composer is judged only after the modes displaced for the send have left it: a plaque takes
		 * its background quote away asynchronously, and a refusal can come sooner than that.
		 * @private
		 * @param {Array<Object>} diskFiles
		 * @param {string} text
		 * @param {?number} replyId
		 * @return {Promise<void>}
		 */
		async #sendFromDisk(diskFiles, text, replyId)
		{
			const temporaryMessageId = Uuid.getV4();
			const params = replyId ? { replyId, temporaryMessageId } : { temporaryMessageId };
			const quoteMessage = this.#getOpenQuoteMessage();

			const displaced = this.#finishTextFieldActions();

			try
			{
				const sendingService = serviceLocator.get('sending-service');
				const result = await sendingService.sendFiles(this.dialogId, diskFiles, text, params);
				if (!(result instanceof Error))
				{
					return;
				}

				logger.error(`${this.constructor.name}.sendFromDisk:`, result);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.sendFromDisk:`, error);
			}

			if (this.#hasMessageOfSend(temporaryMessageId))
			{
				return;
			}

			try
			{
				await displaced;
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.sendFromDisk: displacing the composer modes failed`, error);
			}

			if (this.#isComposerUntouched())
			{
				this.#restoreComposer(text, quoteMessage);

				return;
			}

			this.#returnCaptionToTouchedComposer(text);
		}

		/**
		 * @desc The user typed or opened something in the composer while the files were prepared. That is
		 * kept as it is, and the caption of the refused set is put in front of the typed text; the quote of
		 * the refused set is not brought back, so the modes the user opened stay. An edit is the exception:
		 * the field holds the text of the message being edited, and a caption mixed into it would change
		 * that message, so the field is left alone.
		 * @private
		 * @param {?string} text
		 */
		#returnCaptionToTouchedComposer(text)
		{
			if (!Type.isStringFilled(text))
			{
				return;
			}

			if (this.replyManager.isEditInProcess)
			{
				logger.warn(`${this.constructor.name}.sendFromDisk: an edit is in process, no caption restore`);

				return;
			}

			try
			{
				const typedText = this.view.getInput();
				const inputText = Type.isStringFilled(typedText) ? `${text}\n${typedText}` : text;

				this.view.setInput(inputText);
				this.draftManager.changeTextHandler(inputText);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.returnCaptionToTouchedComposer:`, error);
			}
		}

		/**
		 * @private
		 * @return {?Object}
		 */
		#getOpenQuoteMessage()
		{
			const { replyManager } = this;
			if (!replyManager.isQuoteInProcess && !replyManager.isQuoteInBackground)
			{
				return null;
			}

			return replyManager.getQuoteMessage() ?? null;
		}

		/**
		 * @desc The message keeps its temporary id as `templateId` after the commit gives it the real one.
		 * @private
		 * @param {string} temporaryMessageId
		 * @return {boolean}
		 */
		#hasMessageOfSend(temporaryMessageId)
		{
			if (this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId))
			{
				return true;
			}

			const { chatId } = this.#getDialog(this.dialogId);

			return this.store.getters['messagesModel/getByChatId'](chatId).some((message) => {
				return message.templateId === temporaryMessageId;
			});
		}

		/**
		 * @desc `#finishTextFieldActions` left the input empty and every mode of the composer closed once
		 * its displacement ended; anything else there came from the user after it.
		 * @private
		 * @return {boolean}
		 */
		#isComposerUntouched()
		{
			const { replyManager } = this;
			if (
				replyManager.isQuoteInProcess
				|| replyManager.isQuoteInBackground
				|| replyManager.isEditInProcess
				|| replyManager.isForwardInProcess
				|| replyManager.isAttachInProcess
			)
			{
				return false;
			}

			return !Type.isStringFilled(this.view.getInput());
		}

		/**
		 * @desc Gives back what `#finishTextFieldActions` cleared: the caption to the input, the quote to
		 * the field and the draft to the store. The quote is restored only while its message is known
		 * to the model.
		 * @private
		 * @param {?string} text
		 * @param {?Object} quoteMessage
		 */
		#restoreComposer(text, quoteMessage)
		{
			try
			{
				this.#restoreInput(text);

				if (quoteMessage && this.store.getters['messagesModel/getById'](quoteMessage.id).id)
				{
					// writes the draft of the reply together with the text of the input
					this.replyManager.startQuotingMessage(quoteMessage, false);

					return;
				}

				if (Type.isStringFilled(text))
				{
					this.draftManager.changeTextHandler(text);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.restoreComposer:`, error);
			}
		}

		/**
		 * @desc AC-042: the text typed on the screen comes back to the input and is lost in no case. An
		 * absent text means the surface said nothing about the input, and then the input is not touched
		 * at all; an empty one legitimately clears it.
		 * @private
		 * @param {?string} text
		 */
		#restoreInput(text)
		{
			if (!Type.isString(text))
			{
				return;
			}

			this.view.setInput(text);
		}

		/**
		 * @desc AC-017: the screen keeps the send available while there is a caption, so an empty set with
		 * a caption goes as an ordinary text message. That path clears the input and the draft itself.
		 *
		 * The modes of the composer are displaced first, and for the same reason the set displaces them:
		 * the caption belongs to the screen the user has just left, not to what the field was holding
		 * before it opened. Left alone, `sendTextMessage` would carry the caption into the plaque of an
		 * earlier set, or write it over the message being edited instead of sending a new one.
		 *
		 * The quote is the exception and stays: a text message is an ordinary reply, without the gate the
		 * file path carries, so a quote - active or pushed to the background under a plaque - keeps its
		 * meaning and the caption goes as an answer to the same message.
		 * @private
		 * @param {?string} text
		 * @return {Promise<void>}
		 */
		async #sendCaptionAlone(text)
		{
			if (!Type.isStringFilled(text) || ObjectUtils.isStringFullSpace(text))
			{
				return;
			}

			// awaited: the quote returns from the background only after the plaque above it is removed, and
			// a send that overtakes that would lose the reply
			await this.#displaceComposerModes({ keepQuote: true });

			await this.messageSender.sendTextMessage(text);
		}

		/**
		 * @desc The state of the input is reset synchronously, before the upload. The set enters the chat
		 * without raising the plaque of the today path, so the modes that plaque would have displaced are
		 * displaced right here, by the same rules `startAttachingFiles` follows: the edit is dropped, the
		 * forward is dropped, and the quote is closed - an active one directly, one already pushed to the
		 * background by an edit or by a plaque of files together with that plaque. Without the last step
		 * the quote would ride into the next message, which the user did not make a reply.
		 *
		 * The displacement itself ends asynchronously; its promise is returned for the caller that has to
		 * judge the composer afterwards and is not awaited here, so the send does not wait for the view.
		 * @private
		 * @return {Promise<void>}
		 */
		#finishTextFieldActions()
		{
			this.view.clearInput();
			this.draftManager.clearDraft();

			// the quote is not kept here: its message has already been read into `replyId` and is applied to
			// the message being published, so leaving it open would carry it into the next one as well
			return this.#displaceComposerModes({ keepQuote: false });
		}

		/**
		 * @desc Displaces the modes of the composer the way `startAttachingFiles` displaces them: the edit
		 * is dropped, the forward is dropped, and the plaque of an earlier set goes away with it.
		 *
		 * `keepQuote` decides the fate of the quote alone. The file path takes its message beforehand and
		 * closes it here; the path of a caption alone leaves it standing - including the one pushed to the
		 * background under a plaque, which comes back to the field once that plaque is removed.
		 * @private
		 * @param {{ keepQuote: boolean }} options
		 * @return {Promise<void>}
		 */
		#displaceComposerModes({ keepQuote })
		{
			const { replyManager } = this;
			const { isEditInProcess } = replyManager;

			if (isEditInProcess)
			{
				replyManager.resetEditingMessageProcess();
			}

			let displaced = Promise.resolve();

			// a plaque raised before the gallery was opened - of the edit or of a set collected earlier -
			// goes away with the mode behind it, and the quote that went to the background under it is
			// brought back only when the caption goes on its own
			if (isEditInProcess || replyManager.isAttachInProcess || replyManager.isQuoteInBackground)
			{
				displaced = replyManager.finishAttachingFiles(keepQuote);
			}
			else if (!keepQuote && replyManager.isQuoteInProcess)
			{
				displaced = replyManager.finishQuotingMessage();
			}

			if (replyManager.isForwardInProcess)
			{
				replyManager.finishForwardingMessage();
			}

			return displaced;
		}

		/**
		 * @desc Repeats the condition of the today file path: the link to the replied message travels only
		 * when the native build and the server both support a reply with media. An ordinary text reply is
		 * not affected by this gate.
		 * @private
		 * @return {?number}
		 */
		#getReplyId()
		{
			if (!Feature.isReplyWithMediaAvailable)
			{
				return null;
			}

			const { replyManager } = this;
			if (!replyManager.isQuoteInProcess && !replyManager.isQuoteInBackground)
			{
				return null;
			}

			const quoteMessageId = Number(replyManager.getQuoteMessage()?.id);

			return (Number.isFinite(quoteMessageId) && quoteMessageId > 0) ? quoteMessageId : null;
		}

		/**
		 * @desc Success metric of the feature - the share of sends where the composition or the order was
		 * changed. The flag arrives with the event of the surface and nowhere else, and a send of a caption
		 * alone carries no set, so it stays out of the denominator.
		 *
		 * The event waits for the commit of the message: the publication returns once the upload is queued,
		 * and counting it there would put into the metric the sets that never reached the chat. The dialog
		 * is remembered together with the set - by the time the answer comes the user may be reading another
		 * chat, and the metric belongs to the one the set was sent to.
		 * @private
		 * @param {string} temporaryMessageId - the message of the first part of the set
		 * @param {PreviewResult} result
		 */
		#awaitCommitForAnalytics(temporaryMessageId, { items, compositionChanged })
		{
			if (this.isDisposed)
			{
				return;
			}

			if (this.setsAwaitingCommit.size === 0)
			{
				this.#subscribeToCommit();
			}

			this.setsAwaitingCommit.set(temporaryMessageId, {
				dialogId: this.dialogId,
				filesCount: items.length,
				compositionChanged,
			});
		}

		/**
		 * @private
		 * @param {string} temporaryMessageId
		 */
		#handleCommitDone(temporaryMessageId)
		{
			const pendingSet = this.setsAwaitingCommit.get(temporaryMessageId);
			if (!pendingSet)
			{
				return;
			}

			this.#forgetAwaitedSet(temporaryMessageId);

			AnalyticsService.getInstance().sendAttachSetPublished(pendingSet);
		}

		/**
		 * @desc A refused commit leaves the message in the chat marked as failed: the set did not reach the
		 * chat, so it is dropped from the metric instead of being counted on the repeat.
		 * @private
		 * @param {string} temporaryMessageId
		 */
		#handleCommitError(temporaryMessageId)
		{
			this.#forgetAwaitedSet(temporaryMessageId);
		}

		/**
		 * @desc Without a batch a failed upload marks the message as failed and asks for no commit at all,
		 * so no answer about the set would ever come. The set did not reach the chat and is dropped from the
		 * metric, the same way as after a refused commit. The progress of the upload goes through the same
		 * mutation and keeps the set awaited.
		 * @private
		 * @param {{ payload: MutationPayload<MessagesUpdateData, MessagesUpdateActions> }} mutation
		 */
		#handleMessageUpdate(mutation)
		{
			const data = mutation?.payload?.data ?? {};
			const updates = Type.isArrayFilled(data.messageList) ? data.messageList : [data];

			updates
				.filter((update) => update?.fields?.error === true)
				.forEach((update) => this.#forgetAwaitedSet(update.id))
			;
		}

		/**
		 * @desc The cancel of the upload by the user removes the message of the set, and no commit follows.
		 * @private
		 * @param {{ payload: MutationPayload<MessagesDeleteData, MessagesDeleteActions> }} mutation
		 */
		#handleMessageDelete(mutation)
		{
			const messageIdList = mutation?.payload?.data?.messageIdList;
			if (!Type.isArrayFilled(messageIdList))
			{
				return;
			}

			messageIdList.forEach((messageId) => this.#forgetAwaitedSet(messageId));
		}

		/**
		 * @private
		 * @param {string} temporaryMessageId
		 */
		#forgetAwaitedSet(temporaryMessageId)
		{
			if (!this.setsAwaitingCommit.delete(temporaryMessageId))
			{
				return;
			}

			if (this.setsAwaitingCommit.size === 0)
			{
				this.#unsubscribeFromCommit();
			}
		}

		/**
		 * @desc The service of the upload and the store are singletons of the application: they are listened
		 * to only while a set is awaited, otherwise a dialog that is gone would outlive itself in them.
		 * @private
		 */
		#subscribeToCommit()
		{
			this.filesUploadService
				.on(FilesUploadServiceEvent.commitDone, this.commitDoneHandler)
				.on(FilesUploadServiceEvent.commitError, this.commitErrorHandler)
			;

			this.storeManager
				.on(MESSAGE_UPDATE_MUTATION, this.messageUpdateHandler)
				.on(MESSAGE_DELETE_MUTATION, this.messageDeleteHandler)
			;
		}

		/**
		 * @private
		 */
		#unsubscribeFromCommit()
		{
			this.filesUploadService
				.off(FilesUploadServiceEvent.commitDone, this.commitDoneHandler)
				.off(FilesUploadServiceEvent.commitError, this.commitErrorHandler)
			;

			this.storeManager
				.off(MESSAGE_UPDATE_MUTATION, this.messageUpdateHandler)
				.off(MESSAGE_DELETE_MUTATION, this.messageDeleteHandler)
			;
		}

		/**
		 * @desc The set is cut into messages of ten in the order of the screen, one after another the way
		 * the today path leads them: every part gets its own temporary id and optimistic message, the
		 * caption rides the last part, the quote the first one, and the flag of sending without compression
		 * every one of them. The optimistic message, the upload tasks and the commit that follows them
		 * repeat the today path of the device files.
		 *
		 * A part that fails does not stop the series: its message is marked failed and gets the today
		 * repeat, and a caption whose part never reached the chat comes back to the input.
		 *
		 * The metric counts the sets the server accepted, not the attempts, by the commit of the first part.
		 * The set is registered before that part starts: without a batch every part commits on its own, and
		 * the first one may be accepted while the next ones are still being prepared. A set without a folder
		 * stops at the failed messages and is not awaited at all.
		 * @private
		 * @param {PreviewResult} result
		 * @param {?number} replyId
		 * @param {PerfPoint} point
		 * @return {Promise<void>}
		 */
		async #publish(result, replyId, point)
		{
			const { items, text, asFile } = result;
			const { dialogId } = this;

			point.startPoint('disk-folder-id');
			const diskFolderId = await this.#getDiskFolderId(dialogId);
			point.endPoint('disk-folder-id', { diskFolderId });

			const parts = chunk(items, FILES_CHUNK_SIZE);

			for (const [index, part] of parts.entries())
			{
				const isFirst = index === 0;
				const isLast = index === parts.length - 1;
				const temporaryMessageId = Uuid.getV4();
				const partText = isLast ? text : '';

				if (isFirst && diskFolderId)
				{
					this.#awaitCommitForAnalytics(temporaryMessageId, result);
				}

				try
				{
					// the parts follow one another on purpose: no more than ten calls to the file system are in flight
					// eslint-disable-next-line no-await-in-loop
					await this.#publishPart({
						dialogId,
						temporaryMessageId,
						files: part,
						text: partText,
						diskFolderId,
						replyId: isFirst ? replyId : null,
						asFile,
						point,
					});
				}
				catch (error)
				{
					logger.error(`${this.constructor.name}.publish: part ${index + 1} of ${parts.length}`, error);
					this.#forgetAwaitedSet(temporaryMessageId);
					// eslint-disable-next-line no-await-in-loop
					await this.#failPart(temporaryMessageId, partText);
				}
			}
		}

		/**
		 * @desc A part that threw after its message reached the chat would stay sending forever: it is
		 * marked failed the way the today upload marks it, and the caption stays on it for the repeat.
		 * A part that threw earlier left no message, so its caption goes back to the input (AC-042).
		 * @private
		 * @param {string} temporaryMessageId
		 * @param {string} text
		 * @return {Promise<void>}
		 */
		async #failPart(temporaryMessageId, text)
		{
			if (!this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId))
			{
				if (Type.isStringFilled(text))
				{
					this.#restoreInput(text);
				}

				return;
			}

			try
			{
				await this.store.dispatch('messagesModel/update', {
					id: temporaryMessageId,
					fields: { error: true, errorReason: ErrorCode.INTERNAL_SERVER_ERROR, loadText: '' },
				});
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.failPart:`, error);
			}
		}

		/**
		 * @private
		 * @param {{
		 *     dialogId: DialogId,
		 *     temporaryMessageId: string,
		 *     files: Array<Object>,
		 *     text: string,
		 *     diskFolderId: number,
		 *     replyId: ?number,
		 *     asFile: boolean,
		 *     point: PerfPoint,
		 * }} params
		 * @return {Promise<void>}
		 */
		async #publishPart({ dialogId, temporaryMessageId, files, text, diskFolderId, replyId, asFile, point })
		{
			// the flag rides on the element: the upload task reads it to decide about the downscale, and
			// the commit reads it back from the upload registry. There is no second channel for it
			const preparedFiles = files.map((deviceFile) => ({
				dialogId,
				deviceFile,
				diskFolderId,
				temporaryMessageId,
				temporaryFileId: Uuid.getV4(),
				asFile,
			}));

			point.startPoint('add-files-to-store');
			await this.filesUploadService.addFilesToStore(preparedFiles);
			point.endPoint('add-files-to-store', { itemsCount: preparedFiles.length });

			point.startPoint('add-message-to-store');
			await this.#addMessageToStore({
				dialogId,
				temporaryMessageId,
				fileIds: preparedFiles.map((file) => file.temporaryFileId),
				text,
				diskFolderId,
				replyId,
				asFile,
			});
			point.endPoint('add-message-to-store');

			if (!diskFolderId)
			{
				return;
			}

			point.startPoint('prepare-tasks');
			const tasks = await this.filesUploadService.prepareTasks(preparedFiles);
			point.endPoint('prepare-tasks');

			point.startPoint('start-upload');
			await this.filesUploadService.startUploadFiles(tasks);
			point.endPoint('start-upload');
		}

		/**
		 * @private
		 * @param {DialogId} dialogId
		 * @return {Promise<number>}
		 */
		async #getDiskFolderId(dialogId)
		{
			try
			{
				return await this.filesUploadService.getDiskFolderId(dialogId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.getDiskFolderId:`, error);

				return 0;
			}
		}

		/**
		 * @private
		 * @param {PreviewSendMessageParams} params
		 * @return {Promise<void>}
		 */
		async #addMessageToStore(params)
		{
			await this.#handlePagination();
			await this.store.dispatch('messagesModel/add', this.#prepareMessage(params));
			this.#sendScrollEvent(params.dialogId);
		}

		/**
		 * @private
		 * @param {PreviewSendMessageParams} params
		 * @return {MessagesModelState}
		 */
		#prepareMessage({ dialogId, temporaryMessageId, fileIds, text, diskFolderId, replyId, asFile })
		{
			const { chatId } = this.#getDialog(dialogId);
			const messageParams = { FILE_ID: fileIds };

			if (Number.isFinite(replyId) && replyId > 0)
			{
				messageParams.replyId = replyId;
			}

			// the flag rides on the element of the set, and the elements are gone by the time the user
			// repeats a failed send: the repeat rebuilds them from the model of the files, which knows
			// nothing about the compression. The message is what survives the failure, so the choice of the
			// user is kept on it and read back in `resendMessageWithFiles`
			if (asFile === true)
			{
				messageParams.asFile = true;
			}

			const fields = {
				templateId: temporaryMessageId,
				chatId,
				dialogId,
				authorId: serviceLocator.get('core').getUserId(),
				text: Type.isStringFilled(text) ? text.trim() : '',
				date: new Date(),
				params: messageParams,
				withFile: true,
				unread: false,
				sending: true,
				error: false,
				previousId: this.store.getters['messagesModel/getLastId'](chatId),
			};

			if (diskFolderId === 0)
			{
				Object.assign(fields, { error: true, errorReason: ErrorCode.NO_INTERNET_CONNECTION, loadText: '' });
			}

			return fields;
		}

		/**
		 * @desc There are unread pages below: the chat is moved to its end, otherwise the published message
		 * lands outside the loaded history. Repeats the today path.
		 * @private
		 * @return {Promise<void>}
		 */
		async #handlePagination()
		{
			if (!this.#getDialog(this.dialogId).hasNextPage)
			{
				return;
			}

			const contextManager = this.dialogLocator.get('context-manager');
			if (contextManager)
			{
				await contextManager.goToBottomMessageContext();
			}
		}

		/**
		 * @private
		 * @param {DialogId} dialogId
		 */
		#sendScrollEvent(dialogId)
		{
			/** @type {ScrollToBottomEvent} */
			const scrollToBottomEventData = {
				dialogId,
				withAnimation: true,
				force: true,
				position: AfterScrollMessagePosition.bottom,
			};

			BX.postComponentEvent(EventType.dialog.external.scrollToBottom, [scrollToBottomEventData]);
		}

		/**
		 * @private
		 * @param {DialogId} dialogId
		 * @return {DialoguesModelState|{}}
		 */
		#getDialog(dialogId)
		{
			return this.store.getters['dialoguesModel/getById'](dialogId) || {};
		}
	}

	module.exports = { PreviewSendService };
});
