import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

// Web pictures of the meaning names of NOTE_ICON_NAMES; the shell maps the same names to its own.
const WEB_ICONS = Object.freeze({
	more: Outline.MORE_L,
	toc: Outline.BULLETED_LIST,
	edit: Outline.EDIT_L,
	done: Outline.CHECK_L,
	restore: Outline.UNDO,
	back: Outline.CHEVRON_LEFT_L,
	'create-nested': Outline.CIRCLE_PLUS,
	favorite: Outline.FAVORITE,
	'favorite-off': Outline.NON_FAVORITE,
	rename: Outline.EDIT_L,
	'copy-link': Outline.COPY_LINK,
	export: Outline.DOWNLOAD,
	upload: Outline.UPLOAD,
	copy: Outline.COPY,
	duplicate: Outline.DUPLICATE,
	move: Outline.MOVE_TO,
	template: Outline.SAVE_TEMPLATE,
	access: Outline.SETTINGS,
	archive: Outline.BOX_WITH_LID,
	delete: Outline.TRASHCAN,
	history: Outline.CLOCK_BACK,
	icon: Outline.SMILE,
	track: Outline.NOTIFICATION,
	'track-off': Outline.NOTIFICATION_OFF,
	create: Outline.PLUS_L,
	document: Outline.FILE,
	collection: Outline.LIBRARY_BASE,
	undo: Outline.UNDO,
	redo: Outline.REDO,
	sort: Outline.A_LETTER_SORT_DOWN,
	text: Outline.TEXT,
	person: Outline.PERSON,
	// The sheets of the shell use these, the header does not yet; the pictures are those of the shell.
	replace: Outline.REFRESH,
	device: Outline.MOBILE,
	disk: Outline.CLOUD,
});

export function toWebIcon(name: string): ?string
{
	return Object.prototype.hasOwnProperty.call(WEB_ICONS, name) ? WEB_ICONS[name] : null;
}
