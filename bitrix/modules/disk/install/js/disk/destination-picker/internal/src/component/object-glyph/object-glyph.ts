import { DiskCompact } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';

// The glyph size of a tree row (`folder-glyph.ts`): the name in the header and the name of
// a first-level folder stand on one line, which they only do if the glyph before each is
// the same size.
// The glyph of a tree row: the object being moved is drawn at the size of the folders it
// is moved between, so the header and the list read as one list.
const GLYPH_SIZE = 24;

// The compact variants of the disk set, as the tree row uses them: the ones the icon set
// itself picks for a box under 40px. Keyed by the extension of the name, because that is
// all the popup knows about a file - the server says whether the object is a folder, and
// nothing more.
const GLYPH_BY_EXTENSION: { [key: string]: string } = Object.freeze({
	doc: DiskCompact.DOC,
	docx: DiskCompact.DOCX,
	odt: DiskCompact.ODT,
	pdf: DiskCompact.PDF,
	ppt: DiskCompact.PPT,
	pptx: DiskCompact.PPTX,
	odp: DiskCompact.ODP,
	xls: DiskCompact.XLS,
	xlsx: DiskCompact.XLSX,
	ods: DiskCompact.ODS,
	txt: DiskCompact.TXT,
	php: DiskCompact.PHP,
	psd: DiskCompact.PSD,
	zip: DiskCompact.ZIP,
	rar: DiskCompact.RAR,
	'7z': DiskCompact.ARCHIVE,
	tar: DiskCompact.ARCHIVE,
	gz: DiskCompact.ARCHIVE,
	jpg: DiskCompact.IMAGE,
	jpeg: DiskCompact.IMAGE,
	png: DiskCompact.IMAGE,
	gif: DiskCompact.IMAGE,
	webp: DiskCompact.IMAGE,
	svg: DiskCompact.IMAGE,
	mp4: DiskCompact.VIDEO,
	mov: DiskCompact.VIDEO,
	avi: DiskCompact.VIDEO,
	mkv: DiskCompact.VIDEO,
	mp3: DiskCompact.AUDIO,
	wav: DiskCompact.AUDIO,
	m4a: DiskCompact.AUDIO,
});

/**
 * The glyph of the object the popup was opened for, beside its name in the header.
 *
 * Markup rather than a `DiskIcon` instance, for the same reason as `FolderGlyph`: the
 * imperative builder costs a template parse and a rewrite of every attribute of the node.
 * A name whose extension the set does not know falls back to the blank-document glyph, so
 * the header never draws an empty box.
 */
export const ObjectGlyph = defineComponent({
	name: 'DiskDestinationPickerObjectGlyph',
	props: {
		name: {
			type: String,
			required: true,
		},
		isFolder: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		iconClass(): string[]
		{
			// The glyphs of the disk sets carry their own colours, so the icon set marks
			// every one of them as fixed-colour.
			return ['ui-icon-set', `--${this.glyphName}`, '--fixed-color'];
		},
		glyphName(): string
		{
			if (this.isFolder)
			{
				return DiskCompact.FOLDER;
			}

			const dot = this.name.lastIndexOf('.');
			const extension = dot > 0 ? this.name.slice(dot + 1).toLowerCase() : '';

			return GLYPH_BY_EXTENSION[extension] ?? DiskCompact.EMPTY;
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
