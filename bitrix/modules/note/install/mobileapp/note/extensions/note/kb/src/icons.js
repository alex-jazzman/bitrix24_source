/**
 * @module note/kb/src/icons
 */
jn.define('note/kb/src/icons', (require, exports, module) => {
	const { Icon } = require('assets/icons');

	// The second copy of the dictionary of the page (`note.ui.mobile-bridge`, `icon-names.js`),
	// one map for the header and the sheets alike.
	const NOTE_ICON_NAMES = Object.freeze([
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

	// The set of the app has no own picture of an archive or of a restore: the nearest ones stand in.
	const APP_ICON_KEYS = Object.freeze({
		more: 'MORE',
		toc: 'BULLETED_LIST',
		edit: 'EDIT',
		done: 'CHECK',
		restore: 'UNDO',
		back: 'CHEVRON_TO_THE_LEFT',
		'create-nested': 'PLUS',
		favorite: 'FAVORITE',
		'favorite-off': 'NON_FAVORITE',
		rename: 'EDIT',
		'copy-link': 'LINK',
		export: 'DOWNLOAD',
		upload: 'UPLOAD',
		copy: 'COPY',
		duplicate: 'DUPLICATE',
		move: 'MOVE_TO',
		template: 'SAVE_TEMPLATE',
		access: 'SETTINGS',
		archive: 'BOX',
		delete: 'TRASHCAN',
		history: 'CLOCK_BACK',
		icon: 'SMILE',
		track: 'NOTIFICATION',
		'track-off': 'NOTIFICATION_OFF',
		create: 'PLUS',
		document: 'FILE',
		collection: 'LIBRARY_BASE',
		undo: 'UNDO',
		redo: 'REDO',
		sort: 'A_LETTER_SORT_DOWN',
		text: 'TEXT',
		person: 'PERSON',
		replace: 'REFRESH',
		device: 'MOBILE',
		disk: 'CLOUD',
	});

	/**
	 * @param {string} name meaning name of the icon from the page
	 * @return {?Icon}
	 */
	function resolveNoteIcon(name)
	{
		if (!NOTE_ICON_NAMES.includes(name))
		{
			return null;
		}

		return Icon[APP_ICON_KEYS[name]] ?? null;
	}

	module.exports = {
		NOTE_ICON_NAMES,
		resolveNoteIcon,
	};
});
