/**
 * @module disk/destination-picker/src/storage-name
 */
jn.define('disk/destination-picker/src/storage-name', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { AvatarShape } = require('ui-system/blocks/avatar');

	const PERSONAL_STORAGE = 'user';
	const COLLAB_STORAGE = 'collab';

	/**
	 * Whether the disk belongs to one person. The picker draws such a disk by its owner twice over: the
	 * name is a wording of its own instead of the name of the person, and the chip of the path carries the
	 * avatar of that person.
	 *
	 * @param {{ type: ?string }} storage of the slice or of the destination domain
	 * @return {boolean}
	 */
	function isPersonalStorage(storage)
	{
		return storage?.type === PERSONAL_STORAGE;
	}

	/**
	 * Whether the disk belongs to a collab. The design system draws a collab by a hexagon wherever it
	 * appears, and the picker keeps that sign on the disk of one.
	 *
	 * @param {{ type: ?string }} storage of the slice or of the destination domain
	 * @return {boolean}
	 */
	function isCollabStorage(storage)
	{
		return storage?.type === COLLAB_STORAGE;
	}

	/**
	 * The shape the avatar of a disk is drawn in. The list of the disks and the chip of the path ask it from
	 * one place, so that the same disk never looks like two on two surfaces.
	 *
	 * @param {{ type: ?string }} storage of the slice or of the destination domain
	 * @return {AvatarShape}
	 */
	function resolveStorageAvatarShape(storage)
	{
		return isCollabStorage(storage) ? AvatarShape.HEXAGON : AvatarShape.CIRCLE;
	}

	/**
	 * The name of a disk as the picker shows it.
	 *
	 * The personal disk arrives from the server under the name of its owner, and the browser of the disk has
	 * a wording of its own for it. The path and the list of disks repeat that wording instead of showing a
	 * person where a place is expected - and they repeat it from one place, so that the two cannot drift
	 * apart and leave the same disk named twice.
	 *
	 * @param {{ type: ?string, name: ?string }} storage of the slice or of the destination domain
	 * @param {string} [fallbackName] shown when the storage itself carries no name
	 * @return {string}
	 */
	function resolveStorageName(storage, fallbackName = '')
	{
		if (isPersonalStorage(storage))
		{
			return Loc.getMessage('M_DISK_DESTINATION_PICKER_PERSONAL_STORAGE');
		}

		return Type.isStringFilled(storage?.name) ? storage.name : fallbackName;
	}

	module.exports = {
		isCollabStorage,
		isPersonalStorage,
		resolveStorageAvatarShape,
		resolveStorageName,
	};
});
