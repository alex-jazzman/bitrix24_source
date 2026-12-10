/**
 * @module im/messenger/db/table/link-personal-pin-message
 */
jn.define('im/messenger/db/table/link-personal-pin-message', (require, exports, module) => {
	const { LinkPinMessageTable } = require('im/messenger/db/table/link-pin-message');

	/**
	 * @class LinkPersonalPinMessageTable
	 * @typedef {ITable<PinMessageRaw>} LinkPersonalPinMessageTable
	 * @desc A copy of the pinned message kept for the personal set only: the columns come from
	 * LinkPinMessageTable, the rows are separate so that unpinning for everyone leaves the personal
	 * copy in place. The DDL of both tables lives in db/update.
	 */
	class LinkPersonalPinMessageTable extends LinkPinMessageTable
	{
		// see LinkPersonalPinTable: the native handle needs a slot of its own
		static databaseTable;

		getName()
		{
			return 'b_im_link_personal_pin_message';
		}

		async drop()
		{
			await super.drop();

			// the base drop() deletes the own slot, which would expose the inherited handle again
			this.constructor.databaseTable = undefined;
		}
	}

	module.exports = { LinkPersonalPinMessageTable };
});
