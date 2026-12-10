/**
 * @module im/messenger/db/table/link-personal-pin
 */
jn.define('im/messenger/db/table/link-personal-pin', (require, exports, module) => {
	const { LinkPinTable } = require('im/messenger/db/table/link-pin');

	/**
	 * @class LinkPersonalPinTable
	 * @typedef {ITable<RawPin>} LinkPersonalPinTable
	 * @desc The personal mark shares the columns of the shared pin, so only the table name differs:
	 * a column added to LinkPinTable reaches this class on its own. The rows stay apart, so a cascade
	 * of the shared set never touches a personal mark. The DDL of both tables lives in db/update.
	 */
	class LinkPersonalPinTable extends LinkPinTable
	{
		// Table stores the native handle in a static of the class that created it. Without a slot of its
		// own this class would read the handle of b_im_link_pin through the prototype chain and write
		// the shared rows.
		static databaseTable;

		getName()
		{
			return 'b_im_link_personal_pin';
		}

		async drop()
		{
			await super.drop();

			// the base drop() deletes the own slot, which would expose the inherited handle again
			this.constructor.databaseTable = undefined;
		}
	}

	module.exports = { LinkPersonalPinTable };
});
