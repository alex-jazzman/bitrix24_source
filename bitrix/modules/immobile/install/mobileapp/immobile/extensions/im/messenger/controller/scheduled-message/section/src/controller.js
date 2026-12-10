/**
 * @module im/messenger/controller/scheduled-message/section/src/controller
 */
jn.define('im/messenger/controller/scheduled-message/section/src/controller', (require, exports, module) => {
	const { isOnline } = require('device/connection');
	const {
		ErrorType,
		EventType,
		ScheduledMessagePageSize,
		ScheduledMessageSheetMode,
	} = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { ScheduledMessageService } = require('im/messenger/provider/services/scheduled-message');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	const { ScheduledMessageSheet } = require('im/messenger/controller/scheduled-message/sheet');
	const {
		ScheduledMessageSectionActionMenu,
	} = require('im/messenger/controller/scheduled-message/section/src/action-menu');
	const {
		ScheduledMessageSectionDataProvider,
	} = require('im/messenger/controller/scheduled-message/section/src/data-provider');
	const {
		ScheduledMessageSectionView,
	} = require('im/messenger/controller/scheduled-message/section/src/view');

	const logger = getLoggerWithContext('controller--scheduled-message-section', 'ScheduledMessageSection');

	/**
	 * The codes of the contract the section has words of its own for. Anything else, a code of a
	 * newer server included, falls back to the common failure text of the module.
	 */
	const ErrorPhrase = Object.freeze({
		[ErrorType.scheduledMessage.notFound]: 'IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_NOT_FOUND',
		[ErrorType.scheduledMessage.accessDenied]: 'IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_ACCESS_DENIED',
		[ErrorType.scheduledMessage.sendingFailed]: 'IMMOBILE_SCHEDULED_MESSAGE_SECTION_ERROR_SENDING_FAILED',
	});

	/**
	 * Mutations that change the number in the header of the section: everything that lays records
	 * down, takes one away or empties the chat.
	 */
	const COUNTER_MUTATIONS = [
		'scheduledMessageModel/set',
		'scheduledMessageModel/setFromPagination',
		'scheduledMessageModel/add',
		'scheduledMessageModel/delete',
		'scheduledMessageModel/clearByChatId',
	];

	/**
	 * The number of the header stands for the records of the chat, and the client has counted only
	 * the ones it has read: a chat with a page still to come carries the reading of the badge of the
	 * sidebar instead of a number it has never counted.
	 */
	const OVERFLOW_COUNTER = `${ScheduledMessagePageSize}+`;

	/**
	 * Screen of the section: a widget of its own over the chat, opened from the row of the sidebar.
	 *
	 * It owns the widget and the operations over a record - the list is drawn by the view, loading
	 * belongs to the source of data and the transport to the service. The screen opens already
	 * filled with the page the batch of the sidebar has laid into the model, and asks for the first
	 * page anew at the same time.
	 */
	class ScheduledMessageSection
	{
		/**
		 * Records with a request of their own in flight. The menu closes on the choice of an item, so
		 * a second tap on the row opens a menu that knows nothing of the first request - without a
		 * guard the second choice would leave as a second request.
		 *
		 * @type {Set<number>}
		 */
		#busyRecordIds = new Set();

		/**
		 * @param {ScheduledMessageSectionParams} params
		 */
		constructor(params)
		{
			this.dialogId = params.dialogId;

			this.chatId = this.#getChatId();
			this.widget = null;
			this.view = null;

			this.dataProvider = new ScheduledMessageSectionDataProvider({ chatId: this.chatId });
			this.onCounterMutation = this.onCounterMutation.bind(this);
		}

		/**
		 * The widget is a child of the chat: closing the section brings the author back to the chat
		 * and not to the sidebar it was opened from.
		 *
		 * @public
		 * @param {PageManager} [parentWidget] widget of the chat; a chat opened without one of its
		 *   own leaves the section as a child of the root
		 * @return {Promise<void>}
		 */
		async open(parentWidget)
		{
			// the way back to the chat is already made, so the refusal has to be said out loud
			if (this.chatId === 0)
			{
				logger.error('open: the chat is not addressed', this.dialogId);
				this.showErrorToast(null);

				return;
			}

			try
			{
				this.widget = await this.openWidget(parentWidget ?? PageManager);
				this.onWidgetReady();
			}
			catch (error)
			{
				logger.error('open', error);
			}
		}

		/**
		 * @protected
		 * @param {PageManager} parentWidget
		 * @return {Promise<PageManager>}
		 */
		openWidget(parentWidget)
		{
			return parentWidget.openWidget('layout', {
				titleParams: this.getTitleParams(),
			});
		}

		/**
		 * @protected
		 */
		onWidgetReady()
		{
			this.view = new ScheduledMessageSectionView({
				chatId: this.chatId,
				dataProvider: this.dataProvider,
				onItemClick: (payload) => this.onItemClick(payload),
				onCreate: () => this.onCreate(),
			});

			this.widget.showComponent(this.view);
			this.widget.on(EventType.view.close, () => this.onWidgetClose());
			this.subscribeStoreEvents();

			AnalyticsService.getInstance().sendViewScheduled(this.dialogId);

			void this.view.loadFirstPage();
		}

		/**
		 * The header of the section carries the number of the records beside its name, the way the
		 * pinned messages of a chat do. The number is read anew on every change of the model: the
		 * section outlives the operations over its records and the events of other devices alike.
		 *
		 * @protected
		 * @return {{text: string, detailText: string, type: string}}
		 */
		getTitleParams()
		{
			return {
				text: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_TITLE'),
				detailText: String(this.getCounter()),
				type: 'section',
			};
		}

		/**
		 * The rule of the number is the one of the badge of the sidebar: a chat whose list is over
		 * shows its size, a chat with a page still to come shows the ready reading of the overflow.
		 *
		 * @protected
		 * @return {number|string}
		 */
		getCounter()
		{
			const store = serviceLocator.get('core').getStore();
			if (!store.getters['scheduledMessageModel/isChatLoaded'](this.chatId))
			{
				return 0;
			}

			return store.getters['scheduledMessageModel/hasNextPage'](this.chatId)
				? OVERFLOW_COUNTER
				: store.getters['scheduledMessageModel/getSize'](this.chatId);
		}

		/**
		 * @protected
		 */
		subscribeStoreEvents()
		{
			COUNTER_MUTATIONS.forEach((mutation) => this.storeManager.on(mutation, this.onCounterMutation));
		}

		/**
		 * @protected
		 */
		unsubscribeStoreEvents()
		{
			COUNTER_MUTATIONS.forEach((mutation) => this.storeManager.off(mutation, this.onCounterMutation));
		}

		/**
		 * @protected
		 * @param {{payload: {data: {chatId: number}}}} mutation
		 */
		onCounterMutation(mutation)
		{
			if (mutation.payload.data.chatId !== this.chatId)
			{
				return;
			}

			this.widget?.setTitle(this.getTitleParams());
		}

		/**
		 * The section hands no text over - it has no input row of its own - so the picker is
		 * followed by the sheet that asks for one. The section stays where it is: the record the
		 * server answers with is laid into the model by the service, and the list follows the model.
		 *
		 * @protected
		 */
		onCreate()
		{
			ScheduledMessageSheet.open({
				chatId: this.chatId,
				dialogId: this.dialogId,
				parentWidget: this.widget,
			});
		}

		/**
		 * @protected
		 */
		onWidgetClose()
		{
			this.unsubscribeStoreEvents();
			this.widget = null;
			this.view = null;
		}

		/**
		 * @protected
		 * @param {ScheduledMessageSectionItemClick} payload
		 */
		onItemClick({ scheduledMessage, target })
		{
			this.showActionMenu(scheduledMessage, target);
		}

		/**
		 * The menu is built anew for every tap, so its items always speak of the record as it is now.
		 *
		 * @protected
		 * @param {ScheduledMessageModelState} scheduledMessage
		 * @param {object} target ref of the row the menu is anchored to
		 */
		showActionMenu(scheduledMessage, target)
		{
			new ScheduledMessageSectionActionMenu({
				scheduledMessage,
				onSendNow: () => {
					void this.onSendNow(scheduledMessage);
				},
				onReschedule: () => this.onReschedule(scheduledMessage),
				onCopy: () => this.onCopy(scheduledMessage),
				onDelete: () => {
					void this.onDelete(scheduledMessage);
				},
			}).show(target);
		}

		/**
		 * The answer carries the number of the published message, and the record leaves the model
		 * inside the service - the section has nothing to do with the list beyond its toast.
		 *
		 * @protected
		 * @param {ScheduledMessageModelState} scheduledMessage
		 * @return {Promise<ScheduledMessageSectionOperationOutcome>}
		 */
		async onSendNow(scheduledMessage)
		{
			return this.runOperation({
				scheduledMessage,
				request: (id) => ScheduledMessageService.sendNow({ id }),
				successPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SECTION_TOAST_SENT',
				reportOutcome: (outcome) => AnalyticsService.getInstance().sendScheduledNow(this.dialogId, outcome),
			});
		}

		/**
		 * @protected
		 * @param {ScheduledMessageModelState} scheduledMessage
		 * @return {Promise<ScheduledMessageSectionOperationOutcome>}
		 */
		async onDelete(scheduledMessage)
		{
			AnalyticsService.getInstance().sendScheduledClickDelete(this.dialogId);

			return this.runOperation({
				scheduledMessage,
				request: (id) => ScheduledMessageService.delete({ id }),
				successPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SECTION_TOAST_DELETED',
			});
		}

		/**
		 * Copying asks the server nothing, so it needs neither the network nor the guard of the
		 * requests, and the record it copies stays as it is.
		 *
		 * @protected
		 * @param {ScheduledMessageModelState} scheduledMessage
		 */
		onCopy(scheduledMessage)
		{
			AnalyticsService.getInstance().sendScheduledClickCopy(this.dialogId);

			this.copyText(scheduledMessage.message);
		}

		/**
		 * The sheet answers for its own scenario: it asks about the network and the window, saves and
		 * says the word of the success. The section is left with the outcome of the request.
		 *
		 * A record with a request of its own in flight is not opened for the moving: the two would
		 * reach the server side by side, and the loser of the race would be answered with a refusal.
		 *
		 * @protected
		 * @param {ScheduledMessageModelState} scheduledMessage
		 */
		onReschedule(scheduledMessage)
		{
			AnalyticsService.getInstance().sendScheduledClickChangeTime(this.dialogId);

			if (this.isRecordBusy(scheduledMessage.id))
			{
				return;
			}

			ScheduledMessageSheet.open({
				mode: ScheduledMessageSheetMode.reschedule,
				scheduledMessage,
				parentWidget: this.widget,
				onFail: (code) => this.reloadOnMissingRecord(code),
			});
		}

		/**
		 * One operation over a record, from the choice of the item to the answer of the server. What
		 * changes with the operation is the request and the word of its success; the guards, the
		 * failures and the way the section learns it is stale are the same for all of them.
		 *
		 * Nothing is written into the model here - the service lays the answer down itself, and the
		 * list follows the model. A rejected operation leaves the record exactly as it was.
		 *
		 * `reportOutcome` is called by the answer of the server and only by it: a refusal of the
		 * client - no network, a request of this record already in flight - asked the server nothing
		 * and has no outcome to tell about.
		 *
		 * @protected
		 * @param {ScheduledMessageSectionOperationParams} params
		 * @return {Promise<ScheduledMessageSectionOperationOutcome>}
		 */
		async runOperation({ scheduledMessage, request, successPhrase, reportOutcome })
		{
			const { id } = scheduledMessage;
			if (this.isRecordBusy(id))
			{
				return { done: false, errorCode: null };
			}

			if (!this.isOnline())
			{
				this.showOfflineToast();

				return { done: false, errorCode: null };
			}

			this.#busyRecordIds.add(id);

			try
			{
				await request(id);
				this.showSuccessToast(Loc.getMessage(successPhrase));

				const outcome = { done: true, errorCode: null };
				reportOutcome?.(outcome);

				return outcome;
			}
			catch (error)
			{
				logger.error('runOperation', error);

				const errorCode = error?.code ?? null;
				this.showErrorToast(this.getErrorMessage(errorCode));
				this.reloadOnMissingRecord(errorCode);

				const outcome = { done: false, errorCode };
				reportOutcome?.(outcome);

				return outcome;
			}
			finally
			{
				this.#busyRecordIds.delete(id);
			}
		}

		/**
		 * @protected
		 * @param {number} id
		 * @return {boolean}
		 */
		isRecordBusy(id)
		{
			return this.#busyRecordIds.has(id);
		}

		/**
		 * A record the server no longer has means the section is stale: the record was published or
		 * deleted elsewhere, and neither of those comes as an event. The whole first page is read
		 * anew instead of patching the item - what else has gone is unknown from here.
		 *
		 * @protected
		 * @param {string|null} code
		 */
		reloadOnMissingRecord(code)
		{
			if (code === ErrorType.scheduledMessage.notFound)
			{
				void this.view?.loadFirstPage();
			}
		}

		/**
		 * @protected
		 * @param {string|null} code
		 * @return {string|null}
		 */
		getErrorMessage(code)
		{
			const phrase = ErrorPhrase[code];

			return phrase ? Loc.getMessage(phrase) : null;
		}

		/** @protected */
		isOnline()
		{
			return isOnline();
		}

		/**
		 * @protected
		 * @param {string} text
		 */
		copyText(text)
		{
			// the helper says the word of the copying itself, so the section adds no toast of its own
			DialogTextHelper.copyToClipboard(text, {
				notificationText: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_TOAST_COPIED'),
				parentWidget: this.toastWidget,
			});
		}

		/** @protected */
		showOfflineToast()
		{
			Notification.showOfflineToast({}, this.toastWidget);
		}

		/**
		 * @protected
		 * @param {string|null} message
		 */
		showErrorToast(message)
		{
			Notification.showErrorToast(message ? { message } : {}, this.toastWidget);
		}

		/**
		 * @protected
		 * @param {string} message
		 */
		showSuccessToast(message)
		{
			Notification.showToastWithParams({ message }, this.toastWidget);
		}

		/**
		 * A toast of the section belongs to its widget: addressed to the root it would go out under
		 * the screen.
		 *
		 * @return {PageManager}
		 */
		get toastWidget()
		{
			return this.widget ?? PageManager;
		}

		/**
		 * @return {MessengerCoreStoreManager}
		 */
		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}

		/**
		 * @return {number}
		 */
		#getChatId()
		{
			const store = serviceLocator.get('core').getStore();

			return store.getters['dialoguesModel/getById'](this.dialogId)?.chatId ?? 0;
		}
	}

	module.exports = { ScheduledMessageSection };
});
