// The only dictionary of the meaning names of icons for the header, the sheets and the browser row.
// The shell keeps the second copy with the pictures, in
// `note/install/mobileapp/note/extensions/note/kb/src/icons.js`.
export const NOTE_ICON_NAMES = Object.freeze([
	'more',
	'toc',
	'edit',
	'done',
	'restore',
	'back',
	'create-nested',
	'favorite',
	'favorite-off',
	'rename',
	'copy-link',
	'export',
	'upload',
	'copy',
	'duplicate',
	'move',
	'template',
	'access',
	'archive',
	'delete',
	'history',
	'icon',
	'track',
	'track-off',
	'create',
	'document',
	'collection',
	'undo',
	'redo',
	'sort',
	'text',
	'person',
	'replace',
	'device',
	'disk',
]);

export function isNoteIconName(name: string): boolean
{
	return NOTE_ICON_NAMES.includes(name);
}
