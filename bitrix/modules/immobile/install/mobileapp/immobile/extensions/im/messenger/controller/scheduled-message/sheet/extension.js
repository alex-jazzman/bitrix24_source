/**
 * @module im/messenger/controller/scheduled-message/sheet
 */
jn.define('im/messenger/controller/scheduled-message/sheet', (require, exports, module) => {
	const { isOnline } = require('device/connection');
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { Moment } = require('utils/date');
	const { capitalize } = require('utils/string');
	const { Uuid } = require('utils/uuid');
	const { Haptics } = require('haptics');
	const { confirmClosing } = require('alert');
	const { BottomSheet } = require('bottom-sheet');
	const { Loc } = require('im/messenger/loc');
	const { Analytics, ErrorType, ScheduledMessageSheetMode } = require('im/messenger/const');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { ScheduledMessageService } = require('im/messenger/provider/services/scheduled-message');
	const { ScheduledMessageSheetView } = require('im/messenger/controller/scheduled-message/sheet/src/sheet');
	const {
		ScheduledMessageTimePicker,
	} = require('im/messenger/controller/scheduled-message/sheet/src/time-picker');

	const logger = getLoggerWithContext('controller--scheduled-message-sheet', 'ScheduledMessageSheet');

	const ISO_SECONDS_END = 19;
	const RFC3339_UTC_OFFSET = '+00:00';

	const SHEET_HEIGHT = 320;

	/**
	 * How many chats are remembered at once: a chat coming to a full memory pushes out the one
	 * planned in longest ago. The count is generous next to the chats one session plans in and
	 * keeps the memory from growing for as long as the client runs.
	 */
	const REMEMBERED_CHAT_LIMIT = 20;

	/**
	 * What the client knows about planning in a chat, kept for the lifetime of the client only: the
	 * moment of the last record created there, so that the next record of the same chat opens the
	 * picker where the previous one was left, and the key of a creation the server has not answered
	 * for. Moving the moment writes nothing here - the memory belongs to creation.
	 *
	 * @type {Map<number, ScheduledMessageChatMemory>}
	 */
	const rememberedChats = new Map();

	/**
	 * Whose planning the memory holds. The client outlives the session it was started in - switching
	 * the account brings the authorization form up and leaves the context running - so the owner is
	 * asked for on every touch of the memory instead of being taken once.
	 *
	 * @type {number|null}
	 */
	let memoryOwnerId = null;

	/**
	 * The memory belongs to the user who wrote it: a session of somebody else starts with nothing
	 * remembered, or the moment of a stranger would open the picker and their pending key would be
	 * repeated. There is no event of a user change in the module, and none is needed here - the
	 * memory is read and written from one place only.
	 */
	function forgetMemoryOfAnotherUser()
	{
		const userId = MessengerParams.getUserId();
		if (userId === memoryOwnerId)
		{
			return;
		}

		rememberedChats.clear();
		memoryOwnerId = userId;
	}

	/**
	 * A write brings the chat to the front of the memory, so the chat that leaves a full one is the
	 * chat planned in longest ago.
	 *
	 * @param {number} chatId
	 * @param {Partial<ScheduledMessageChatMemory>} fields
	 */
	function rememberChat(chatId, fields)
	{
		forgetMemoryOfAnotherUser();

		const memory = { ...rememberedChats.get(chatId), ...fields };

		rememberedChats.delete(chatId);
		rememberedChats.set(chatId, memory);

		if (rememberedChats.size > REMEMBERED_CHAT_LIMIT)
		{
			const [forgotten] = rememberedChats.keys();

			rememberedChats.delete(forgotten);
		}
	}

	/**
	 * @param {number} chatId
	 * @return {ScheduledMessageChatMemory} a chat nothing is known about is a memory saying nothing
	 */
	function getChatMemory(chatId)
	{
		forgetMemoryOfAnotherUser();

		return rememberedChats.get(chatId) ?? {};
	}

	/**
	 * What a scenario is made of: the phrases of its sheet and the text of a record its operation
	 * carries. Both scenarios choose the moment in the picker, and only creation carries a text -
	 * moving the moment leaves the text of the record alone and never asks about it.
	 *
	 * Carrying a text and asking for one are not the same thing, so the phrases of the sheet belong
	 * to creation without belonging to its every way in: see #asksForText.
	 */
	const Scenario = Object.freeze({
		[ScheduledMessageSheetMode.create]: Object.freeze({
			withMessage: true,
			titlePhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_TITLE',
			confirmPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_BUTTON_SCHEDULE',
			successPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_TOAST_SCHEDULED',
			closingTitlePhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_CLOSING_ALERT_TITLE',
			closingDescriptionPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_CLOSING_ALERT_DESCRIPTION',
		}),
		[ScheduledMessageSheetMode.reschedule]: Object.freeze({
			withMessage: false,
			successPhrase: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_TOAST_RESCHEDULED',
		}),
	});

	/**
	 * The codes of the contract the sheet has words of its own for. Anything else, a code of a
	 * newer server included, falls back to the common failure text of the module.
	 */
	const ErrorPhrase = Object.freeze({
		[ErrorType.scheduledMessage.sendAtOutOfRange]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_SEND_AT_OUT_OF_RANGE',
		[ErrorType.scheduledMessage.invalidSendAt]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_SEND_AT_OUT_OF_RANGE',
		[ErrorType.scheduledMessage.validation.sendAt]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_SEND_AT_OUT_OF_RANGE',
		[ErrorType.scheduledMessage.chatNotFound]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_CHAT_NOT_FOUND',
		[ErrorType.scheduledMessage.accessDenied]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_ACCESS_DENIED',
		[ErrorType.scheduledMessage.perChatLimitExceeded]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_CHAT_LIMIT',
		[ErrorType.scheduledMessage.notFound]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_NOT_FOUND',
		[ErrorType.scheduledMessage.validation.message]: 'IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_MESSAGE_TOO_LONG',
	});

	/**
	 * One operation over an entry of the feature, from the tap on the entry point to the answer of
	 * the server: planning a new record or moving the moment of one that exists.
	 *
	 * The scenario decides what the flow is made of, and nothing else changes with it - the guards,
	 * the toasts and the way out are the same for both. The picker is the one step every way in goes
	 * through, and the choice made in it is the confirmation of the whole flow; the sheet stands
	 * between the two only where the text of the record still has to be asked for.
	 */
	class ScheduledMessageSheet
	{
		/**
		 * @param {ScheduledMessageSheetParams} params
		 */
		static open(params)
		{
			void new ScheduledMessageSheet(params).start();
		}

		/**
		 * @param {number} chatId
		 * @param {number} [now]
		 * @return {number}
		 */
		static getDefaultSendAt(chatId, now = Date.now())
		{
			return ScheduledMessageTimePicker.getDefaultSendAt(getChatMemory(chatId).sendAt ?? null, now);
		}

		/**
		 * @param {number} chatId
		 * @param {number} sendAt
		 */
		static rememberSendAt(chatId, sendAt)
		{
			rememberChat(chatId, { sendAt });
		}

		/**
		 * @param {ScheduledMessageSheetParams} params
		 */
		constructor(params)
		{
			this.mode = params.mode ?? ScheduledMessageSheetMode.create;
			this.chatId = params.chatId;
			this.dialogId = params.dialogId;
			this.scheduledMessage = params.scheduledMessage ?? null;
			this.text = params.text;
			this.parentWidget = params.parentWidget ?? PageManager;

			// creation came first and calls the answer of the server onScheduled; every scenario
			// reports its outcome through the same pair
			this.onDone = params.onDone ?? params.onScheduled;
			this.onFail = params.onFail;

			/** @type {ScheduledMessageAttempt|null} */
			this.attempt = null;
			this.layoutWidget = null;
			this.view = null;
			this.isSubmitting = false;
		}

		/**
		 * The tap on the entry point: the button of the input row, the item behind the long tap and
		 * the items of the menu of the section all come here.
		 */
		start()
		{
			if (!this.#canStart())
			{
				return;
			}

			// the entry point of creation is the only one this class answers for: 'change time' is
			// chosen in the menu of the section, which sends the event of that item itself
			if (this.mode === ScheduledMessageSheetMode.create)
			{
				this.sendEntryAnalytics();
			}

			if (!this.isOnline())
			{
				this.showOfflineToast();

				return;
			}

			this.attempt = this.#createAttempt();
			this.openTimePicker();
		}

		openTimePicker()
		{
			if (!this.attempt)
			{
				return;
			}

			this.showTimePicker({
				value: this.attempt.sendAt,
				onPick: (pickedAt) => this.onPickerResult(pickedAt),
			});
		}

		/**
		 * @param {number} pickedAt
		 */
		onPickerResult(pickedAt)
		{
			if (!this.attempt)
			{
				return;
			}

			this.attempt.sendAt = pickedAt;

			// with nothing left to ask the choice made in the picker is the confirmation itself
			if (!this.#asksForText())
			{
				void this.confirm(this.text);

				return;
			}

			if (this.view)
			{
				this.view.setSendAtText(this.formatSendAtForRow(pickedAt));

				return;
			}

			this.showSheet();
		}

		/**
		 * @param {string} [message] the text of the record: the field of the sheet where there is
		 *   one, the text the entry point handed over where there is not
		 * @return {Promise<void>}
		 */
		async confirm(message)
		{
			if (this.isSubmitting || !this.attempt)
			{
				return;
			}

			// an empty text is never saved, and the confirmation button of the sheet is off with it
			if (this.scenario.withMessage && !Type.isStringFilled(message?.trim()))
			{
				return;
			}

			if (!this.isOnline())
			{
				this.showOfflineToast();

				return;
			}

			// the bounds of the dialog were counted when it opened and go stale while it stands
			// open, so the window is the client word only here, right before the request
			if (!ScheduledMessageTimePicker.isWithinWindow(this.attempt.sendAt))
			{
				this.showErrorToast(Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_ERROR_SEND_AT_OUT_OF_RANGE'));

				return;
			}

			this.isSubmitting = true;
			const { sendAt } = this.attempt;

			try
			{
				const scheduledMessage = await this.#request(message);

				this.attempt = null;
				this.onDone?.(scheduledMessage);
				this.closeSheet(() => this.showSuccessToast(this.#getSuccessMessage(sendAt)));
			}
			catch (error)
			{
				logger.error('confirm error', error);
				this.onFail?.(error?.code ?? null);
				this.showErrorToast(this.getErrorMessage(error));
			}
			finally
			{
				this.isSubmitting = false;
			}
		}

		/**
		 * The row reads the moment the way the row of the section reads it, against the clock of
		 * the device: one and the same moment would otherwise be said two ways on screens standing
		 * next to each other - 'tomorrow, 9:00' on the row of the record and '5 September, 9:00'
		 * in the sheet it was planned in.
		 *
		 * The near days are written in lower case, because the sheet says them inside a sentence
		 * ('Sending tomorrow, 9:00'). Here the same words stand alone as the value of a field and
		 * open it, so the row is the one to raise the first letter.
		 *
		 * @param {number} sendAt
		 * @return {string}
		 */
		formatSendAtForRow(sendAt)
		{
			return capitalize(DateFormatter.getScheduledFormat(new Date(sendAt)));
		}

		/**
		 * The toast names the moment by the calendar: its phrase is built around a date, and the
		 * relative reading would turn 'Scheduled for #DATE#' into 'Scheduled for today, 16:50'.
		 *
		 * @param {number} sendAt
		 * @return {string}
		 */
		formatSendAtForToast(sendAt)
		{
			const date = new Date(sendAt);

			return (new Moment(date)).inThisYear
				? DateFormatter.getMediaFormat(date)
				: `${DateFormatter.getLongDate(date)}, ${DateFormatter.getShortTime(date)}`;
		}

		/**
		 * @param {ScheduledMessageServiceError} error
		 * @return {string|null}
		 */
		getErrorMessage(error)
		{
			const phrase = ErrorPhrase[error?.code];

			return phrase ? Loc.getMessage(phrase) : null;
		}

		/** @protected */
		isOnline()
		{
			return isOnline();
		}

		/**
		 * @protected
		 * @param {{value: number, onPick: function(number)}} params
		 */
		showTimePicker(params)
		{
			ScheduledMessageTimePicker.show(params);
		}

		/** @protected */
		showSheet()
		{
			void new BottomSheet({
				titleParams: {
					text: Loc.getMessage(this.scenario.titlePhrase),
					type: 'dialog',
				},
				component: (layout) => {
					this.layoutWidget = layout;
					this.view = new ScheduledMessageSheetView({
						// the sheet opens where there was no text to begin with, so the field is empty
						text: '',
						sendAtText: this.formatSendAtForRow(this.attempt.sendAt),
						confirmText: Loc.getMessage(this.scenario.confirmPhrase),
						onSendAtClick: () => this.openTimePicker(),
						onConfirm: (message) => this.confirm(message),
						onTextFilledChange: (hasText) => this.layoutWidget?.preventBottomSheetDismiss(hasText),
					});

					return this.view;
				},
			})
				.setParentWidget(this.parentWidget)
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setNavigationBarColor(Color.bgContentPrimary.toHex())
				.disableOnlyMediumPosition()
				.setMediumPositionHeight(SHEET_HEIGHT)
				.enableAdoptHeightByKeyboard()
				.preventBottomSheetDismiss()
				.open()
				.then((widget) => widget.on('preventDismiss', () => this.onPreventDismiss()))
				.catch((error) => logger.error('showSheet error', error))
			;
		}

		/**
		 * @protected
		 * @param {function} [callback]
		 */
		closeSheet(callback)
		{
			if (!this.layoutWidget)
			{
				// a flow that went by the picker alone has no sheet of its own to close
				callback?.();

				return;
			}

			this.layoutWidget.close(callback);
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
			Notification.showToastWithParams({ message }, this.parentWidget);
		}

		/**
		 * @protected
		 * @param {{uuid: string, message: string, sendAt: number}} params
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		requestCreate({ uuid, message, sendAt })
		{
			return ScheduledMessageService.create({
				chatId: this.chatId,
				uuid,
				message,
				sendAt: this.#toRfc3339(sendAt),
			});
		}

		/**
		 * @protected
		 * @param {{id: number, sendAt: number}} params
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		requestReschedule({ id, sendAt })
		{
			return ScheduledMessageService.reschedule({ id, sendAt: this.#toRfc3339(sendAt) });
		}

		/**
		 * The event of the entry point is one for both ways into creation, and the markup tells them
		 * apart: the chat reports the input row it was tapped in, the section reports its own window.
		 * The chat is the default of the service, so it is named nowhere here.
		 *
		 * @protected
		 */
		sendEntryAnalytics()
		{
			const analytics = AnalyticsService.getInstance();

			if (this.#isEnteredFromSection())
			{
				analytics.sendClickSendLater(
					this.dialogId,
					Analytics.Section.scheduledMessages,
					Analytics.SubSection.window,
				);

				return;
			}

			analytics.sendClickSendLater(this.dialogId);
		}

		onPreventDismiss()
		{
			Haptics.impactLight();

			confirmClosing({
				hasSaveAndClose: false,
				title: Loc.getMessage(this.scenario.closingTitlePhrase),
				description: Loc.getMessage(this.scenario.closingDescriptionPhrase),
				onClose: () => this.closeSheet(),
			});
		}

		get scenario()
		{
			return Scenario[this.mode];
		}

		/**
		 * A toast of an open sheet belongs to its widget: addressed to the parent it would go out
		 * under the sheet.
		 */
		get toastWidget()
		{
			return this.layoutWidget ?? this.parentWidget;
		}

		/**
		 * The operations of the contract do not mix: the request of the moving carries the moment
		 * alone, and the text of the record the server leaves as it was.
		 *
		 * @param {string} [message]
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		async #request(message)
		{
			if (this.mode === ScheduledMessageSheetMode.reschedule)
			{
				return this.requestReschedule({
					id: this.scheduledMessage.id,
					sendAt: this.attempt.sendAt,
				});
			}

			const { uuid, sendAt } = this.attempt;

			// the answer of a create can be lost on the way, and the instance the chat opened does
			// not live to see the repeat: the key waits in the memory of the chat until the server
			// has answered for it
			rememberChat(this.chatId, { creationKey: { uuid, text: message } });

			const scheduledMessage = await this.requestCreate({ uuid, message, sendAt });

			// the record is in, so the key that brought it in is spent: the next record of the chat
			// must not be answered with this one
			rememberChat(this.chatId, { creationKey: null });
			ScheduledMessageSheet.rememberSendAt(this.chatId, sendAt);

			return scheduledMessage;
		}

		/**
		 * @return {ScheduledMessageAttempt}
		 */
		#createAttempt()
		{
			return {
				// the key belongs to a record being born, and only creation gives birth to one
				uuid: this.mode === ScheduledMessageSheetMode.create ? this.#getCreationKey() : null,
				sendAt: this.#getInitialSendAt(),
			};
		}

		/**
		 * A creation the server has not answered for left its key in the memory of the chat, and the
		 * attempt repeating it has to go with that key: the server knows the record by it and answers
		 * with the one it already has instead of writing a second.
		 *
		 * The attempt repeated is the same text in the same chat: the chat keeps the text of its
		 * input row through a refusal, so a repeat is the same text by itself, and a text changed
		 * since is a different record and takes a key of its own. The moment is left out of the
		 * likeness on purpose - a repeat chosen for another moment is still the same record, and
		 * counting the moment in would give it a new key and a second record with it.
		 *
		 * The section is asked for its text in the sheet and hands none over, so it never takes a key
		 * of somebody else's text: its own sheet outlives the refusal and keeps the key in the
		 * attempt.
		 *
		 * @return {string}
		 */
		#getCreationKey()
		{
			const { creationKey } = getChatMemory(this.chatId);
			const isSameAttempt = Type.isStringFilled(this.text) && creationKey?.text === this.text;

			return isSameAttempt ? creationKey.uuid : Uuid.getV4();
		}

		/**
		 * The picker opens on a moment that is allowed for certain: the one of the record while it
		 * still lies inside the window, an hour from now once it does not - the moment of a record
		 * being sent or left unsent lies in the past.
		 *
		 * @return {number}
		 */
		#getInitialSendAt()
		{
			return this.scheduledMessage
				? ScheduledMessageTimePicker.getDefaultSendAt(Date.parse(this.scheduledMessage.sendAt))
				: ScheduledMessageSheet.getDefaultSendAt(this.chatId);
		}

		/**
		 * @param {number} sendAt
		 * @return {string}
		 */
		#getSuccessMessage(sendAt)
		{
			return Loc.getMessage(this.scenario.successPhrase, { '#DATE#': this.formatSendAtForToast(sendAt) });
		}

		#canStart()
		{
			if (!this.scenario)
			{
				logger.error('start error: unknown mode', this.mode);

				return false;
			}

			if (!this.#isAddressed())
			{
				return false;
			}

			return !this.scenario.withMessage || this.#hasStartingText();
		}

		/**
		 * Creation is entered from the chat with the text of its input row and from the section with
		 * no text at all - the section has no input row to hand over. A text handed over blank is the
		 * input row of the chat standing empty: there is nothing to plan, and the flow does not start.
		 *
		 * @return {boolean}
		 */
		#hasStartingText()
		{
			return Type.isNil(this.text) || Type.isStringFilled(this.text.trim());
		}

		/**
		 * The sheet exists to ask for the text of a record, and only the section has to ask: it comes
		 * with no text and has nowhere else to type one. The chat hands its input row over at the tap
		 * and gets the picker alone, moving a moment asks about no text at all.
		 *
		 * @return {boolean}
		 */
		#asksForText()
		{
			return this.scenario.withMessage && this.#isEnteredFromSection();
		}

		/**
		 * Which way in the flow came is told by the text: the chat hands the input row over, the
		 * section has none to hand over. An empty input row of the chat is a text all the same and
		 * never reaches here - such a flow does not start at all.
		 *
		 * @return {boolean}
		 */
		#isEnteredFromSection()
		{
			return Type.isNil(this.text);
		}

		/**
		 * Creation is addressed to a chat, the moving of the moment - to the record itself.
		 *
		 * @return {boolean}
		 */
		#isAddressed()
		{
			if (this.mode === ScheduledMessageSheetMode.create)
			{
				if (Type.isInteger(this.chatId) && this.chatId > 0 && Type.isStringFilled(this.dialogId))
				{
					return true;
				}

				logger.error('start error: the chat is not addressed', this.chatId, this.dialogId);

				return false;
			}

			if (Type.isInteger(this.scheduledMessage?.id) && this.scheduledMessage.id > 0)
			{
				return true;
			}

			logger.error('start error: the record is not addressed', this.scheduledMessage?.id);

			return false;
		}

		/**
		 * The moment goes out as the absolute one it is: the server reads RFC3339 and nothing else,
		 * and reads the offset written in full.
		 *
		 * @param {number} sendAt
		 * @return {string}
		 */
		#toRfc3339(sendAt)
		{
			return `${new Date(sendAt).toISOString().slice(0, ISO_SECONDS_END)}${RFC3339_UTC_OFFSET}`;
		}
	}

	module.exports = { ScheduledMessageSheet, ScheduledMessageTimePicker };
});
