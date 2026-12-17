/**
 * @module settings-v2/ui/items/src/confirmed-value
 */
jn.define('settings-v2/ui/items/src/confirmed-value', (require, exports, module) => {
	const { SettingApplyStatus } = require('settings-v2/const');

	/**
	 * The last value an item's controller has applied. An item shows the chosen value at once and returns
	 * to this one when the change fails or is cancelled. Answers to earlier changes do not move the item
	 * while a later change is still being applied.
	 */
	class ConfirmedValue
	{
		/**
		 * @param {*} value
		 */
		constructor(value)
		{
			this.value = value;
			this.pendingCount = 0;
			this.lastChange = 0;
			this.confirmedChange = 0;
		}

		/**
		 * @return {boolean}
		 */
		hasPending()
		{
			return this.pendingCount > 0;
		}

		/**
		 * @param {*} value
		 */
		reset(value)
		{
			this.value = value;
		}

		/**
		 * @param {*} value
		 * @param {function(): (Promise<?SettingApplyResult>|*)} applyChange
		 * @return {Promise<{ settled: boolean, value: * }>} settled once no change is pending,
		 *     value is the one to show then
		 */
		async apply(value, applyChange)
		{
			this.lastChange += 1;
			this.pendingCount += 1;

			const change = this.lastChange;

			try
			{
				const { status } = await applyChange() ?? {};

				// controllers without an apply result report no status and keep the new value
				const applied = status !== SettingApplyStatus.ERROR && status !== SettingApplyStatus.CANCELLED;

				if (applied && change > this.confirmedChange)
				{
					this.value = value;
					this.confirmedChange = change;
				}
			}
			finally
			{
				this.pendingCount -= 1;
			}

			return {
				settled: this.pendingCount === 0,
				value: this.value,
			};
		}
	}

	module.exports = {
		ConfirmedValue,
	};
});
