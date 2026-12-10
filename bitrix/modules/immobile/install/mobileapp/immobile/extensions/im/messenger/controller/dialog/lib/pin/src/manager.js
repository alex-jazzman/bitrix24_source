/**
 * @module im/messenger/controller/dialog/lib/pin/manager
 */
jn.define('im/messenger/controller/dialog/lib/pin/manager', (require, exports, module) => {
	const { Type } = require('type');
	const { isOnline } = require('device/connection');
	const { isEqual } = require('utils/object');
	const { intersection } = require('utils/array');

	const { Loc } = require('im/messenger/loc');
	const { Analytics, DialogType, EventType, PinCount } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { parser } = require('im/messenger/lib/parser');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');

	const { PinList } = require('im/messenger/controller/dialog/lib/pin/list');
	const { PinListSource } = require('im/messenger/controller/dialog/lib/pin/list-source');
	const { PinOrder } = require('im/messenger/controller/dialog/lib/pin/order');

	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('dialog--pin-manager');

	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	const ButtonType = {
		delete: 'delete',
		edit: 'edit',
	};

	// a set the server has not closed yet is drawn without numbers: a position and a denominator
	// counted over it would be wrong (CONTRACT-ALG-01, rule 6)
	const NO_PLACE = Object.freeze({ position: 0, total: 0 });

	/**
	 * @class PinManager
	 */
	class PinManager
	{
		/**
		 *
		 * @param {DialogId} dialogId
		 * @param {DialogLocator} locator
		 * @param {string} chatType
		 */
		constructor({ dialogId, dialogLocator, chatType })
		{
			this.dialogId = dialogId;
			this.chatType = chatType;
			this.store = serviceLocator.get('core').getStore();
			/** @type {PinOrderEntry|null} */
			this.currentPin = null;

			/** @type {DialogLocator} */
			this.dialogLocator = dialogLocator;

			this.pinList = null;

			/** @type {Message[]} */
			this.pinnedMessagesState = [];
			this.discussionMessageId = null;
			this.isShowDiscussionPanel = false;
			this.canEditPin = false;
			this.bindStoreEventHandlers();
			this.bindViewEventHandlers();
		}

		bindStoreEventHandlers()
		{
			this.onSetChatCollection = this.onSetChatCollection.bind(this);
			this.onAddPin = this.onAddPin.bind(this);
			this.onDeletePin = this.onDeletePin.bind(this);
			this.onDeleteByIdList = this.onDeleteByIdList.bind(this);
			this.onUpdatePin = this.onUpdatePin.bind(this);
			this.onUpdateMessages = this.onUpdateMessages.bind(this);
			this.onUpdatePersonalPin = this.onUpdatePersonalPin.bind(this);
			this.onUpdatePersonalMessages = this.onUpdatePersonalMessages.bind(this);
			this.onDeleteMessagesByIdList = this.onDeleteMessagesByIdList.bind(this);
			this.onSetHasNextPage = this.onSetHasNextPage.bind(this);
			this.onUpdateDiscussionMessage = this.onUpdateDiscussionMessage.bind(this);
			this.onUpdateDialog = this.onUpdateDialog.bind(this);
		}

		bindViewEventHandlers()
		{
			this.onButtonTap = this.onButtonTap.bind(this);
			this.onPinPanelTap = this.onPinPanelTap.bind(this);
			this.onDiscussionPanelTap = this.onDiscussionPanelTap.bind(this);
			this.onSelectListItem = this.onSelectListItem.bind(this);
		}

		subscribeStoreEvents()
		{
			if (this.#isCommentChat())
			{
				return;
			}

			serviceLocator.get('core').getStoreManager()
				.on('messagesModel/pinModel/setChatCollection', this.onSetChatCollection)
				.on('messagesModel/pinModel/add', this.onAddPin)
				.on('messagesModel/pinModel/addInOrder', this.onAddPin)
				.on('messagesModel/pinModel/delete', this.onDeletePin)
				.on('messagesModel/pinModel/deleteByIdList', this.onDeleteByIdList)
				.on('messagesModel/pinModel/updateMessages', this.onUpdateMessages)
				.on('messagesModel/pinModel/updatePin', this.onUpdatePin)
				.on('messagesModel/pinModel/deleteMessagesByIdList', this.onDeleteMessagesByIdList)
				.on('messagesModel/pinModel/setHasNextPage', this.onSetHasNextPage)
				.on('messagesModel/personalPinModel/setChatCollection', this.onSetChatCollection)
				.on('messagesModel/personalPinModel/add', this.onAddPin)
				.on('messagesModel/personalPinModel/addInOrder', this.onAddPin)
				.on('messagesModel/personalPinModel/delete', this.onDeletePin)
				.on('messagesModel/personalPinModel/deleteByIdList', this.onDeleteByIdList)
				.on('messagesModel/personalPinModel/updateMessages', this.onUpdatePersonalMessages)
				.on('messagesModel/personalPinModel/updatePin', this.onUpdatePersonalPin)
				.on('messagesModel/personalPinModel/deleteMessagesByIdList', this.onDeleteMessagesByIdList)
				.on('messagesModel/personalPinModel/setHasNextPage', this.onSetHasNextPage)
				.on('dialoguesModel/update', this.onUpdateDialog)
			;
		}

		unsubscribeStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.off('messagesModel/pinModel/setChatCollection', this.onSetChatCollection)
				.off('messagesModel/pinModel/add', this.onAddPin)
				.off('messagesModel/pinModel/addInOrder', this.onAddPin)
				.off('messagesModel/pinModel/delete', this.onDeletePin)
				.off('messagesModel/pinModel/deleteByIdList', this.onDeleteByIdList)
				.off('messagesModel/pinModel/updateMessages', this.onUpdateMessages)
				.off('messagesModel/pinModel/updatePin', this.onUpdatePin)
				.off('messagesModel/pinModel/deleteMessagesByIdList', this.onDeleteMessagesByIdList)
				.off('messagesModel/pinModel/setHasNextPage', this.onSetHasNextPage)
				.off('messagesModel/personalPinModel/setChatCollection', this.onSetChatCollection)
				.off('messagesModel/personalPinModel/add', this.onAddPin)
				.off('messagesModel/personalPinModel/addInOrder', this.onAddPin)
				.off('messagesModel/personalPinModel/delete', this.onDeletePin)
				.off('messagesModel/personalPinModel/deleteByIdList', this.onDeleteByIdList)
				.off('messagesModel/personalPinModel/updateMessages', this.onUpdatePersonalMessages)
				.off('messagesModel/personalPinModel/updatePin', this.onUpdatePersonalPin)
				.off('messagesModel/personalPinModel/deleteMessagesByIdList', this.onDeleteMessagesByIdList)
				.off('messagesModel/personalPinModel/setHasNextPage', this.onSetHasNextPage)
				.off('dialoguesModel/update', this.onUpdateDialog)
			;

			this.unsubscribeDiscussionStoreEvents();
		}

		subscribeViewEvents()
		{
			if (this.#isCommentChat())
			{
				return;
			}

			this.dialogLocator.get('view').pinPanel.on(EventType.dialog.pinPanel.buttonTap, this.onButtonTap);
			this.dialogLocator.get('view').pinPanel.on(EventType.dialog.pinPanel.itemTap, this.onPinPanelTap);
		}

		subscribeDiscussionViewEvents()
		{
			this.dialogLocator.get('view').on(
				EventType.dialog.viewAreaMessagesChanged,
				this.onViewAreaMessagesChanged.bind(this),
			);
			this.dialogLocator.get('view').pinPanel.on(EventType.dialog.pinPanel.itemTap, this.onDiscussionPanelTap);
		}

		subscribeDiscussionStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.on('messagesModel/update', this.onUpdateDiscussionMessage)
				.on('messagesModel/updateWithId', this.onUpdateDiscussionMessage)
			;
		}

		unsubscribeDiscussionStoreEvents()
		{
			serviceLocator.get('core').getStoreManager()
				.off('messagesModel/update', this.onUpdateDiscussionMessage)
				.off('messagesModel/updateWithId', this.onUpdateDiscussionMessage)
			;
		}

		/**
		 *
		 * @param {MutationPayload<
		 * MessagesUpdateData | MessagesUpdateWithIdData,
		 * MessagesUpdateActions | MessagesUpdateWithIdActions
		 * >} mutation.payload
		 */
		onUpdateDiscussionMessage(mutation)
		{
			if (mutation.payload.actionName === 'updateList')
			{
				const messageList = mutation.payload.data.messageList;
				messageList.forEach((message) => {
					if (Number(message.id) === Number(this.discussionMessageId))
					{
						this.updateDiscussionMessage();
					}
				});

				return;
			}

			if (Number(mutation.payload.data.id) !== Number(this.discussionMessageId))
			{
				return;
			}

			this.updateDiscussionMessage();
		}

		deletePin()
		{
			const firstEntry = this.getFirstPin();

			if (!firstEntry)
			{
				this.hidePinPanel();

				return;
			}

			this.currentPin = firstEntry;

			logger.log(`${this.constructor.name}.deletePin`, firstEntry.messageId);

			this.updatePinItem(firstEntry);
		}

		/**
		 * @param {PinOrderEntry|null} entry
		 */
		redrawPinPanel(entry = null)
		{
			if (!this.hasPins())
			{
				this.hidePinPanel();
				this.pinList?.tryToUpdateState();

				return;
			}

			this.currentPin = entry || this.getFirstPin();

			this.updatePinPanel();
			this.redrawPinPanelMessage(this.currentPin);
		}

		hidePinPanel()
		{
			this.currentPin = null;

			this.dialogLocator.get('view').pinPanel.hide();
		}

		/**
		 * @param {PinOrderEntry} entry
		 */
		redrawPinPanelMessage(entry)
		{
			this.currentPin = entry;

			this.updatePinItem(entry);
		}

		showPinPanel()
		{
			const pinPanelParams = this.getPinPanelParams();

			if (!pinPanelParams)
			{
				this.hidePinPanel();

				return;
			}

			this.pinnedMessagesState = pinPanelParams.itemList || pinPanelParams.items;

			this.dialogLocator.get('view').pinPanel.show(pinPanelParams);
		}

		updatePinPanel()
		{
			const pinPanelParams = this.getPinPanelParams();

			if (!pinPanelParams)
			{
				this.hidePinPanel();

				return;
			}

			this.pinnedMessagesState = pinPanelParams.itemList || pinPanelParams.items;

			if (Feature.isPinPanelNewAPIAvailable)
			{
				this.dialogLocator.get('view').pinPanel.update(pinPanelParams);
			}
			else
			{
				this.dialogLocator.get('view').pinPanel.show(pinPanelParams);
			}
		}

		/**
		 * @param {PinOrderEntry} entry
		 */
		updatePinItem(entry)
		{
			this.dialogLocator.get('view').pinPanel.updateItem(this.preparePinPanelItem(entry));
		}

		/**
		 * @param {number} messageId
		 */
		showDiscussionMessage(messageId)
		{
			setTimeout(() => {
				// timeout is necessary because the messages do not have time to be processed by the native
				this.#processAfterShowDiscussionMessage(messageId)
					.catch((error) => {
						logger.error(`${this.constructor.name}..#processAfterShowDiscussionMessage`, error);
					});
			}, 50);
		}

		hideDiscussionPanel()
		{
			this.isShowDiscussionPanel = false;
			this.dialogLocator.get('view').pinPanel.hide();
		}

		showDiscussionPanel()
		{
			this.isShowDiscussionPanel = true;

			const modelMessage = this.store.getters['messagesModel/getById'](this.discussionMessageId);

			if (!modelMessage)
			{
				logger.error(`${this.constructor.name}.showDiscussionPanel error: Message with id ${this.discussionMessageId} not found`);

				return;
			}

			const title = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_DISCUSSION_MESSAGE_TITLE');
			const preparedMessage = this.prepareMessage(modelMessage);
			const params = {
				selectedItemId: String(this.discussionMessageId),
			};

			if (Feature.isPinPanelNewAPIAvailable)
			{
				const pinPanelItem = this.prepareDiscussionPanelItem(preparedMessage);
				params.items = [pinPanelItem];
			}
			else
			{
				params.title = title;
				params.itemList = [preparedMessage];
			}

			this.dialogLocator.get('view').pinPanel.show(params);
		}

		updateDiscussionMessage()
		{
			if (!this.discussionMessageId)
			{
				return;
			}

			const modelMessage = this.store.getters['messagesModel/getById'](this.discussionMessageId);

			if (!('id' in modelMessage))
			{
				logger.error(`${this.constructor.name}.showDiscussionPanel error: Message with id ${this.discussionMessageId} not found`);

				return;
			}

			const preparedMessage = this.prepareMessage(modelMessage);
			const discussionPanelItem = this.prepareDiscussionPanelItem(preparedMessage);
			this.dialogLocator.get('view').pinPanel.updateItem(discussionPanelItem);
		}

		/**
		 * @return {PinOrderEntry|null}
		 */
		getFirstPin()
		{
			return this.getPinPanelSequence()[0] ?? null;
		}

		getPinPanelParams()
		{
			if (!this.hasPins())
			{
				return null;
			}

			const pinPanelParams = this.preparePinPanelParams();

			logger.log(`${this.constructor.name}.getPinPanelParams`, pinPanelParams);

			return pinPanelParams;
		}

		/**
		 * The panel is assembled from the merged sequence of the two blocks, so a message carrying
		 * both marks gives two entries in a row, the shared one first (CONTRACT-ALG-01, rule 3).
		 *
		 * @return {{
		 * 	itemList: Array<Message>,
		 * 	selectedItemId: string,
		 * 	title: string,
		 * 	buttonType: 'delete' | 'edit'
		 * }}
		 */
		preparePinPanelParams()
		{
			const blocks = this.getPinBlocks();
			const sequence = PinOrder.headerSequence(blocks);
			const isNumbered = this.isSequenceComplete(blocks);
			const selectedEntry = this.currentPin ?? sequence[0];
			const preparedSelectedMessage = this.prepareMessage(selectedEntry.message);
			const params = {
				selectedItemId: preparedSelectedMessage.id,
				buttonType: this.getButtonType(selectedEntry),
				// the panel neither trims the set by this number nor shows it (checked on a device
				// 2026-09-02), so the sum of the two ceilings is enough even for a chat that has
				// outgrown it (AC-038)
				maxCount: PinCount.max + PinCount.maxPersonal,
			};

			if (Feature.isPinPanelNewAPIAvailable)
			{
				params.items = sequence.map((entry, index) => this.preparePinPanelItem(
					entry,
					isNumbered ? { position: index + 1, total: sequence.length } : NO_PLACE,
				));
			}
			else
			{
				const place = isNumbered ? PinOrder.placeInSequence(selectedEntry, sequence) : NO_PLACE;

				params.title = this.getPinPanelTitle(place.position, selectedEntry.isPersonal, place.total);
				params.itemList = sequence.map((entry) => this.prepareMessage(entry.message));
			}

			return params;
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {Message}
		 */
		prepareMessage(modelMessage)
		{
			let messageFiles = [];
			if (Type.isArrayFilled(modelMessage.files))
			{
				messageFiles = modelMessage.files
					.map((fileId) => this.store.getters['filesModel/getById'](fileId))
				;
			}

			const user = this.store.getters['usersModel/getById'](modelMessage.authorId);
			const messegeData = this.dialogLocator.get('message-ui-converter').createMessage(modelMessage);

			if (user)
			{
				messegeData.username = user.id === serviceLocator.get('core').getUserId()
					? Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_YOU_MSGVER_1')
					: `${user.firstName}:`
				;
			}

			const simplifyMessage = parser.simplify({
				text: modelMessage.text,
				attach: modelMessage?.params?.ATTACH ?? false,
				files: messageFiles,
				showFilePrefix: false,
				sticker: Type.isPlainObject(modelMessage.stickerParams),
			});

			messegeData.message = [
				{
					type: 'text',
					text: simplifyMessage,
				},
			];

			return messegeData;
		}

		/**
		 * `place` is passed by a caller that has already merged the sequence: without it the place
		 * of every record costs another merge of both blocks, and the panel is rebuilt on each
		 * mutation of the set.
		 *
		 * @param {PinOrderEntry} entry
		 * @param {PinOrderPosition|null} place
		 * @returns {PinPanelItem<Message>}
		 */
		preparePinPanelItem(entry, place = null)
		{
			const { position, total } = place ?? this.#placeOfEntry(entry);

			return {
				title: this.getPinPanelTitle(position, entry.isPersonal, total),
				item: this.prepareMessage(entry.message),
			};
		}

		/**
		 * @param {PinOrderEntry} entry
		 * @returns {PinOrderPosition}
		 */
		#placeOfEntry(entry)
		{
			const blocks = this.getPinBlocks();

			return this.isSequenceComplete(blocks)
				? PinOrder.positionInSequence(entry, blocks)
				: NO_PLACE
			;
		}

		/**
		 * @param {Message} message
		 * @returns {PinPanelItem<Message>}
		 */
		prepareDiscussionPanelItem(message)
		{
			return {
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_DISCUSSION_MESSAGE_TITLE'),
				item: message,
			};
		}

		isPinInCurrentDialog(chatId)
		{
			const dialog = this.store.getters['dialoguesModel/getByChatId'](chatId);

			return dialog.dialogId === this.dialogId;
		}

		/**
		 * Both sets come ordered by messageId DESC and are given out as they came: re-sorting them
		 * on the client is what made the platforms disagree (CONTRACT-ALG-01, rule 1).
		 * With CONTRACT-FEAT-01 down the personal set is omitted even if the sub-model still holds
		 * records, so position and total stay those of the shared block.
		 *
		 * @returns {PinOrderBlocks}
		 */
		getPinBlocks()
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](this.dialogId);

			if (!dialogModel)
			{
				return { commonPins: [], personalPins: [] };
			}

			return {
				commonPins: this.store.getters['messagesModel/pinModel/getListByChatId'](dialogModel.chatId),
				personalPins: Feature.isPersonalPinAvailable
					? this.store.getters['messagesModel/personalPinModel/getListByChatId'](dialogModel.chatId)
					: [],
			};
		}

		/**
		 * The order the header steps through. With the personal set empty it is the shared block
		 * itself.
		 *
		 * @returns {Array<PinOrderEntry>}
		 */
		getPinPanelSequence()
		{
			return PinOrder.headerSequence(this.getPinBlocks());
		}

		/**
		 * A place is shown only over a set the answer of the server has confirmed complete: while a
		 * block is still being read, a position and a denominator over it would be wrong
		 * (CONTRACT-ALG-01, rule 6). The predicate is the one the list already reads, so the two
		 * surfaces hide the numbers at the same moment.
		 *
		 * @param {PinOrderBlocks} blocks
		 * @returns {boolean}
		 */
		isSequenceComplete(blocks)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](this.dialogId);

			if (!dialogModel)
			{
				return false;
			}

			return PinListSource.isComplete({
				...blocks,
				commonHasNextPage: this.store.getters['messagesModel/pinModel/hasNextPage'](dialogModel.chatId),
				personalHasNextPage: this.store.getters['messagesModel/personalPinModel/hasNextPage'](dialogModel.chatId),
			});
		}

		/**
		 *
		 * @param {number} id
		 * @returns {PinModelState | null}
		 */
		getPinByMessageId(id)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](this.dialogId);

			if (!dialogModel)
			{
				return null;
			}

			const pin = this.store.getters['messagesModel/pinModel/getPin'](dialogModel.chatId, id);

			return pin || null;
		}

		/**
		 * @returns {boolean}
		 */
		hasPins()
		{
			const { commonPins, personalPins } = this.getPinBlocks();

			return commonPins.length + personalPins.length > 0;
		}

		/**
		 * @param {number} id
		 * @returns {boolean}
		 */
		hasPinByMessageId(id)
		{
			const pin = this.getPinByMessageId(id);

			return Boolean(pin);
		}

		/**
		 * The kind of the mark and, when the merge has more than one record, its place in that
		 * merge share the only text slot the native panel gives (CONTRACT-ALG-01, rule 5).
		 *
		 * @param {number} position
		 * @param {boolean} isPersonal
		 * @param {number} total
		 * @returns {string}
		 */
		getPinPanelTitle(position = 0, isPersonal = false, total = 0)
		{
			if (position > 0 && total > 1)
			{
				return Loc.getMessage(
					isPersonal
						? 'IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_PERSONAL_TITLE_WITH_POSITION'
						: 'IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_TITLE_WITH_POSITION',
					{
						'#POSITION#': position,
						'#TOTAL#': total,
					},
				);
			}

			return Loc.getMessage(
				isPersonal
					? 'IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_PERSONAL_TITLE'
					: 'IMMOBILE_MESSENGER_DIALOG_PIN_PANEL_TITLE',
			);
		}

		/**
		 * @param {PinOrderEntry|null} entry
		 * @returns {string|null}
		 */
		getButtonType(entry = this.currentPin)
		{
			this.canEditPin = ChatPermission.canPost(this.dialogId);

			// the owner takes their own mark off anywhere the message is visible, channels they may
			// not write to included (AC-022)
			if (!this.canEditPin && !entry?.isPersonal)
			{
				return null;
			}

			const hasManyPins = this.getPinPanelSequence().length > 1;

			if (hasManyPins)
			{
				return ButtonType.edit;
			}

			return ButtonType.delete;
		}

		showNextPinPanelItem()
		{
			if (!this.hasPins())
			{
				return;
			}

			const nextPin = this.getNextPinPanelItem(this.currentPin);

			this.currentPin = nextPin;
			this.dialogLocator.get('view').pinPanel.showNextItem();
			this.updatePinPanel();
		}

		/**
		 * @param {PinOrderEntry} entry
		 * @returns {PinOrderEntry|null}
		 */
		getNextPinPanelItem(entry)
		{
			return PinOrder.nextEntry(entry, this.getPinBlocks());
		}

		// region View EventHandlers

		onViewAreaMessagesChanged(indexList, messageList)
		{
			const isDiscussionMessageOnScreen = messageList
				.some((message) => Number(message.id) === this.discussionMessageId)
			;

			if (isDiscussionMessageOnScreen && this.isShowDiscussionPanel)
			{
				this.hideDiscussionPanel();

				return;
			}

			if (!isDiscussionMessageOnScreen && !this.isShowDiscussionPanel)
			{
				this.showDiscussionPanel();
			}
		}

		/**
		 *
		 * @param {number | string} messageId
		 * @param {'delete' | 'edit'} buttonType
		 */
		async onButtonTap(messageId, buttonType)
		{
			if (buttonType === ButtonType.edit)
			{
				await this.openPinList();

				return;
			}

			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			// the two kinds of mark are taken off by different operations, and the button belongs to
			// the entry currently shown
			if (this.currentPin.isPersonal)
			{
				const personalPinChatId = this.currentPin.chatId;
				this.dialogLocator.get('message-service')
					.unpinMessagePersonally(Number(this.currentPin.messageId))
					.then((isUnpinned) => {
						this.#showPersonalUnpinToast(isUnpinned);

						// the removal is what the event counts, on the same condition the confirming
						// toast waits for: a set without the mark asks nothing of the server
						if (isUnpinned)
						{
							AnalyticsService.getInstance().sendMessageUnpin({
								dialogId: this.dialogId,
								chatId: personalPinChatId,
								pinType: Analytics.MessagePinType.personal,
							});
						}
					})
					.catch((errors) => this.#showUnpinError(errors))
				;

				return;
			}

			const chatId = this.currentPin.chatId;
			this.dialogLocator.get('message-service')
				.unpinMessage(Number(this.currentPin.messageId))
				.catch((errors) => this.#showUnpinError(errors))
			;

			AnalyticsService.getInstance().sendMessageUnpin({
				dialogId: this.dialogId,
				chatId,
			});
		}

		/**
		 * @return {Promise<void>}
		 */
		async openPinList()
		{
			const chatId = this.currentPin?.chatId ?? this.store.getters['dialoguesModel/getById'](this.dialogId)?.chatId;
			if (!chatId)
			{
				return;
			}

			this.pinList = new PinList({
				dialogId: this.dialogId,
				chatId,
				locator: this.dialogLocator,
				onSelectListItem: this.onSelectListItem,
			});

			await this.pinList.openWidget();
		}

		onSelectListItem(item)
		{
			const selectedMessageId = Number(item.messageId ?? item.id);
			const isPersonal = Boolean(item.isPersonal);
			const selectedEntry = this.getPinPanelSequence()
				.find((entry) => entry.messageId === selectedMessageId && entry.isPersonal === isPersonal)
			;

			this.redrawPinPanel(this.getNextPinPanelItem(selectedEntry));
		}

		/**
		 *
		 * @param {number | string} messageId
		 */
		async onPinPanelTap(messageId)
		{
			if (!this.currentPin)
			{
				return;
			}

			await this.dialogLocator.get('context-manager').goToMessageContext({
				dialogId: this.dialogId,
				messageId: this.currentPin.messageId,
			});

			this.showNextPinPanelItem();
		}

		/**
		 *
		 * @param {number | string} messageId
		 */
		async onDiscussionPanelTap(messageId)
		{
			await this.dialogLocator.get('context-manager').goToPostMessageContext({
				postMessageId: Number(this.discussionMessageId),
			});
		}
		// endregion

		// region Store Event Handlers

		/**
		 *
		 * @param {MutationPayload<PinSetChatCollectionData, PinSetChatCollectionActions>} payload
		 */
		onSetChatCollection({ payload })
		{
			if (!this.isPinInCurrentDialog(payload.data.chatId))
			{
				return;
			}

			// the personal sub-model commits an empty set on purpose, and a chat without marks is a
			// normal state, not a failure: there is nothing to show, and the redraw below hides the
			// panel instead
			if (Feature.isPinPanelNewAPIAvailable && this.hasPins())
			{
				this.showPinPanel();
			}

			this.redrawPinPanel();
		}

		/**
		 * @param {MutationPayload<PinDeleteMessagesByIdListData, PinDeleteMessagesByIdListActions>} payload
		 */
		onDeleteMessagesByIdList({ payload })
		{
			const pinnedMessageIdsInState = this.pinnedMessagesState.map((message) => Number(message.id));
			const intersectionPinnedMessageIds = intersection(payload.data.idList, pinnedMessageIdsInState);

			if (!Type.isArrayFilled(intersectionPinnedMessageIds))
			{
				return;
			}

			this.redrawPinPanel();
		}

		/**
		 * @param {MutationPayload<PinUpdateMessagesData, PinUpdateMessageActions>} payload
		 */
		onUpdateMessages({ payload })
		{
			const { messageList } = payload.data;
			const chatId = messageList[0]?.chatId;
			if (!this.isPinInCurrentDialog(chatId))
			{
				return;
			}

			const existingPinnedMessageList = messageList.filter((message) => this.hasPinByMessageId(message.id));
			if (!Type.isArrayFilled(existingPinnedMessageList))
			{
				return;
			}

			const foundNotEqualMessages = existingPinnedMessageList.filter((message) => {
				const prevMessageState = this.pinnedMessagesState.find((item) => message.id === Number(item.id));
				const currentMessageState = this.prepareMessage(this.store.getters['messagesModel/getById'](message.id));

				return !isEqual(prevMessageState, currentMessageState);
			});
			if (!Type.isArrayFilled(foundNotEqualMessages))
			{
				return;
			}

			foundNotEqualMessages.forEach((message) => {
				if (message.fields.params.IS_DELETED === 'Y')
				{
					// A cleanup after a deleted message, not a user action: a refusal only gets logged,
					// the service has already restored the pin in the model.
					this.dialogLocator.get('message-service')
						.unpinMessage(Number(message.id))
						.catch((errors) => {
							logger.error(`${this.constructor.name}.onUpdateMessages unpin error:`, errors);
						})
					;
				}
			});

			this.redrawPinPanel();
		}

		/**
		 * Completeness changes no record of the panel, only whether the entries carry a number, so
		 * the panel is reassembled and the entry shown is kept.
		 *
		 * @param {MutationPayload<PinSetHasNextPageData, PinSetHasNextPageActions>} payload
		 */
		onSetHasNextPage({ payload })
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](this.dialogId);

			if (dialogModel?.chatId !== payload.data.chatId || !this.hasPins())
			{
				return;
			}

			this.updatePinPanel();
		}

		/**
		 * @param {MutationPayload<PinAddData, PinAddActions>} payload
		 */
		onAddPin({ payload })
		{
			if (!this.isPinInCurrentDialog(payload.data.chatId))
			{
				return;
			}

			const isAddedFirstPin = this.getPinPanelSequence().length === 1;
			if (isAddedFirstPin)
			{
				this.showPinPanel();
			}
			else
			{
				this.redrawPinPanel();
			}
		}

		/**
		 * @param {MutationPayload<PinUpdatePinData, PinUpdatePinActions>} payload
		 */
		onUpdatePin({ payload })
		{
			this.#refreshCurrentPin(payload.data, false);
		}

		/**
		 * The personal record lives in its own sub-model, so the entry currently shown is refreshed
		 * from there and a shared entry of the same message is left alone.
		 *
		 * @param {MutationPayload<PersonalPinUpdatePinData, PersonalPinUpdatePinActions>} payload
		 */
		onUpdatePersonalPin({ payload })
		{
			this.#refreshCurrentPin(payload.data, true);
		}

		/**
		 * The message list of the personal mutation carries no chatId, and the cleanup of a deleted
		 * message belongs to the shared pin: the personal set is emptied of it by the message
		 * deleter itself.
		 *
		 * @param {MutationPayload<PersonalPinUpdateMessagesData, PersonalPinUpdateMessagesActions>} payload
		 */
		onUpdatePersonalMessages({ payload })
		{
			const { personalPins } = this.getPinBlocks();
			const isPanelMessage = payload.data.messageList
				.some((message) => personalPins.some((pin) => pin.messageId === Number(message.id)))
			;

			if (!isPanelMessage)
			{
				return;
			}

			this.redrawPinPanel();
		}

		/**
		 *
		 * @param {MutationPayload<PinDeleteData, PinDeleteActions>} payload
		 */
		onDeletePin({ payload })
		{
			if (!this.isPinInCurrentDialog(payload.data.chatId))
			{
				return;
			}

			this.deletePin();
			this.redrawPinPanel();
		}

		/**
		 * A batch delete comes from the synchronization: its list carries the ids of the pin rows, not
		 * of the messages they mark, and it names no chat at all. So the records that went away cannot
		 * be recognized in the payload - the panel is redrawn from the model the mutation has already
		 * left behind, and the entry on screen is replaced only when that very entry is the one gone.
		 */
		onDeleteByIdList()
		{
			const isShownEntryAlive = this.currentPin !== null
				&& PinOrder.placeInSequence(this.currentPin, this.getPinPanelSequence()).position > 0;

			this.redrawPinPanel(isShownEntryAlive ? this.currentPin : null);
		}

		/**
		 * @param {MutationPayload<DialoguesUpdateData, DialoguesUpdateActions>} payload
		 */
		onUpdateDialog({ payload })
		{
			if (this.canEditPin === ChatPermission.canPost(payload.data.dialogId))
			{
				return;
			}

			const firstPin = this.getFirstPin();
			if (!firstPin)
			{
				return;
			}

			this.showPinPanel();
		}
		// endregion

		/**
		 * The confirmation waits for the operation to be done: the service answers false when there
		 * was no mark to take off and nothing was requested. The shared kind stays silent (Q-013).
		 *
		 * @param {boolean} isUnpinned
		 */
		#showPersonalUnpinToast(isUnpinned)
		{
			if (!isUnpinned)
			{
				return;
			}

			Notification.showToast(ToastType.personalPinRemoved, this.dialogLocator.get('view').ui);
		}

		/**
		 * The panel does not change on a refusal: the service has already restored the pin in the
		 * model, and the panel is redrawn from it.
		 *
		 * @param {Array<RunActionError>} errors
		 */
		#showUnpinError(errors)
		{
			logger.error(`${this.constructor.name}.onButtonTap unpin error:`, errors);

			Notification.showErrorToast();
		}

		/**
		 * @param {PinUpdatePinData|PersonalPinUpdatePinData} data
		 * @param {boolean} isPersonal
		 */
		#refreshCurrentPin(data, isPersonal)
		{
			if (!this.isPinInCurrentDialog(data.chatId))
			{
				return;
			}

			const isCurrentEntry = Boolean(this.currentPin?.isPersonal) === isPersonal
				&& this.currentPin?.messageId === data.pin.messageId
			;

			if (!isCurrentEntry)
			{
				return;
			}

			this.currentPin = this.getPinPanelSequence().find(
				(entry) => entry.messageId === data.pin.messageId && entry.isPersonal === isPersonal,
			) ?? null;
		}

		/**
		 * @returns {boolean}
		 */
		#isCommentChat()
		{
			return this.chatType === DialogType.comment;
		}

		/**
		 * @param {number} messageId
		 * @returns {Promise<void>}
		 */
		async #processAfterShowDiscussionMessage(messageId)
		{
			this.discussionMessageId = messageId;
			const { messageList } = await this.dialogLocator.get('view').getViewableMessages();

			if (!messageList.some((message) => Number(message.id) === messageId))
			{
				this.showDiscussionPanel();
			}

			this.subscribeDiscussionViewEvents();
			this.subscribeDiscussionStoreEvents();
		}
	}

	module.exports = { PinManager };
});
