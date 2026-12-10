import { DiskIconType } from 'ui.icon-set.api.disk';
import { DiskCompact } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';

// The glyph size of the file picker's rows: the two lists show a folder at the same size, so
// a row of one dialog is a row of the other. DiskIcon takes a number rather than a variable.
const GLYPH_SIZE = 24;

// The compact variants of the disk set - the ones the icon set itself picks for a box
// under 40px, which is the size a row draws. Only folder glyphs are listed: a row of the
// destination tree never points at a file.
const GLYPH_ICONS: { [key: string]: string } = Object.freeze({
	[DiskIconType.folder]: DiskCompact.FOLDER,
	[DiskIconType.folderGroup]: DiskCompact.FOLDER_GROUP,
	[DiskIconType.folderShared]: DiskCompact.FOLDER_SHARED,
	[DiskIconType.folderCollab]: DiskCompact.FOLDER_COLLAB,
	[DiskIconType.folder24]: DiskCompact.FOLDER_24,
	[DiskIconType.folderPerson]: DiskCompact.FOLDER_PERSON,
});

/**
 * The folder glyph of a tree row, drawn by the product icon set.
 *
 * Markup rather than a `DiskIcon` instance, the way `BIcon` draws an outline glyph: the
 * imperative builder costs two template parses and a rewrite of every attribute of the
 * node on each row, and the width of a level is not bounded. The wrapper repeats what
 * that builder produces, empty `title` included, so the row is drawn exactly as before.
 */
export const FolderGlyph = defineComponent({
	name: 'DiskDestinationPickerFolderGlyph',
	props: {
		type: {
			type: String,
			required: true,
		},
	},
	computed: {
		iconClass(): string[]
		{
			// The glyphs of the disk sets carry their own colours, so the icon set marks
			// every one of them as fixed-colour.
			return ['ui-icon-set', `--${GLYPH_ICONS[this.type] ?? DiskCompact.FOLDER}`, '--fixed-color'];
		},
		glyphStyle(): { [key: string]: string }
		{
			return { width: `${GLYPH_SIZE}px`, height: `${GLYPH_SIZE}px` };
		},
		iconStyle(): { [key: string]: string }
		{
			return { '--ui-icon-set__icon-size': `${GLYPH_SIZE}px` };
		},
	},
	template: `
		<span title="" class="ui-icon-set_disk-icon" :style="glyphStyle">
			<div :class="iconClass" :style="iconStyle"></div>
		</span>
	`,
});
