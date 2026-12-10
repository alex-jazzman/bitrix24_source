/**
 * @module disk/destination-picker
 */
jn.define('disk/destination-picker', (require, exports, module) => {
	const { DestinationPickerDrawer } = require('disk/destination-picker/src/picker-drawer');

	/**
	 * Opens the drawer where the place for the object is picked.
	 *
	 * The branch is chosen before the call: the picker belongs to the portal option, and the row menu sends
	 * an object here only once it has decided that the option is on and the row is not a unified link.
	 *
	 * `order` belongs to the call of the previous path and is not read: the order of a level is the
	 * server's, and the client never sorts it again.
	 *
	 * @param {Object} params
	 * @param {number} params.objectId of the file or the folder being moved or copied
	 * @param {DestinationOperation} params.operation
	 * @param {string} [params.order] sorting of the screen the call came from
	 * @param {Object} [params.context] of the row: the storage of the screen it was shown on
	 * @param {LayoutWidget} [params.parentWidget]
	 */
	function openDestinationPicker(params)
	{
		const { objectId, operation, context, parentWidget } = params;

		DestinationPickerDrawer.open({ objectId, operation, context }, parentWidget);
	}

	module.exports = { openDestinationPicker };
});
