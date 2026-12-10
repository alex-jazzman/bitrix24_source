/**
 * @module im/messenger/controller/scheduled-message/sheet/src/time-picker
 */
jn.define('im/messenger/controller/scheduled-message/sheet/src/time-picker', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');

	const SECOND = 1000;
	const MINUTE = 60 * SECOND;
	const HOUR = 60 * MINUTE;

	// the bounds come from ScheduledMessageService; the defaults hold while the server names none
	const DEFAULT_MIN_DELAY_SECONDS = 0;
	const DEFAULT_MAX_DELAY_SECONDS = 365 * 24 * 60 * 60;

	const DEFAULT_DELAY = HOUR;
	const MORNING_HOUR = 9;
	const EVENING_HOUR = 18;

	/**
	 * The system date and time dialog and the window rules of the feature.
	 *
	 * The dialog does hold its bounds on the wheels, but it hands an untouched `value` back exactly
	 * as it came, bounds or no bounds, and the values of `items` are returned verbatim too. So the
	 * bounds here are a hint for the person choosing, never a guarantee: everything this class
	 * offers as a value lies inside the window, and the window is asked again at confirmation,
	 * where the caller compares against a fresh `now`.
	 */
	class ScheduledMessageTimePicker
	{
		/**
		 * @param {number} [now]
		 * @return {{minAt: number, maxAt: number}}
		 */
		static getWindow(now = Date.now())
		{
			const {
				minDelaySeconds = DEFAULT_MIN_DELAY_SECONDS,
				maxDelaySeconds = DEFAULT_MAX_DELAY_SECONDS,
			} = jnExtensionData?.get('im:messenger/controller/scheduled-message/sheet') ?? {};

			return {
				minAt: now + minDelaySeconds * SECOND,
				maxAt: now + maxDelaySeconds * SECOND,
			};
		}

		/**
		 * @param {number} sendAt
		 * @param {number} [now]
		 * @return {boolean}
		 */
		static isWithinWindow(sendAt, now = Date.now())
		{
			if (!Type.isNumber(sendAt))
			{
				return false;
			}

			const { minAt, maxAt } = ScheduledMessageTimePicker.getWindow(now);

			return sendAt >= minAt && sendAt <= maxAt;
		}

		/**
		 * The moment the picker opens on: the last one created in this chat while the memory of it
		 * is still reachable, an hour from now otherwise.
		 *
		 * @param {number|null} rememberedAt
		 * @param {number} [now]
		 * @return {number}
		 */
		static getDefaultSendAt(rememberedAt, now = Date.now())
		{
			return ScheduledMessageTimePicker.isWithinWindow(rememberedAt, now)
				? rememberedAt
				: now + DEFAULT_DELAY;
		}

		/**
		 * @param {number} [now]
		 * @return {Array<{value: number, name: string}>}
		 */
		static getQuickItems(now = Date.now())
		{
			return [
				{
					value: now + DEFAULT_DELAY,
					name: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_PICKER_ITEM_IN_HOUR'),
				},
				ScheduledMessageTimePicker.#createTomorrowItem(now, MORNING_HOUR),
				ScheduledMessageTimePicker.#createTomorrowItem(now, EVENING_HOUR),
			];
		}

		/**
		 * @param {object} params
		 * @param {number} params.value
		 * @param {function(number)} params.onPick
		 */
		static show({ value, onPick })
		{
			const now = Date.now();
			const { minAt, maxAt } = ScheduledMessageTimePicker.getWindow(now);

			dialogs.showDatePicker(
				{
					title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_PICKER_TITLE'),
					rightButtonName: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SHEET_PICKER_CONFIRM'),
					// 'date' would zero the time down to the local midnight, and the midnight of the
					// day of the lower bound lies before that bound
					type: 'datetime',
					minDate: minAt,
					maxDate: maxAt,
					value,
					items: ScheduledMessageTimePicker.getQuickItems(now),
				},
				(eventName, timestamp) => {
					if (eventName === 'onClose' || !Type.isNumber(timestamp))
					{
						return;
					}

					onPick(timestamp);
				},
			);
		}

		/**
		 * Tomorrow at the given hour of the device is never closer than nine hours from now, so the
		 * item always lies inside the window.
		 *
		 * @param {number} now
		 * @param {number} hour
		 * @return {{value: number, name: string}}
		 */
		static #createTomorrowItem(now, hour)
		{
			const date = new Date(now);
			date.setDate(date.getDate() + 1);
			date.setHours(hour, 0, 0, 0);

			return {
				value: date.getTime(),
				name: Loc.getMessage(
					'IMMOBILE_SCHEDULED_MESSAGE_SHEET_PICKER_ITEM_TOMORROW',
					{ '#TIME#': DateFormatter.getShortTime(date) },
				),
			};
		}
	}

	module.exports = { ScheduledMessageTimePicker };
});
