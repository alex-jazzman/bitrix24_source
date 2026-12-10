import { Disk } from 'ui.icon-set.api.core';

// Every row of a folder wears the same glyph, whatever the folder holds.
export const FOLDER_GLYPH: string = Disk.FOLDER;

// A file whose extension is not in the table below, and a name that carries no extension
// at all, wear the neutral file of the same `Disk` set - a blank sheet, no type on it - so
// an unknown type stands among the known ones in their style rather than as a line glyph.
export const GENERIC_GLYPH: string = Disk.EMPTY;

/**
 * Lower-case extension -> icon of the `Disk` set (the file-type glyphs of the layout).
 * Grouped by family so an addition is one line in the right group; families the set has no
 * artwork for are deliberately absent - they fall through to the generic glyph.
 */
const GLYPH_BY_EXTENSION: Record<string, string> = {
	doc: Disk.DOC,
	docx: Disk.DOCX,
	odt: Disk.ODT,
	xls: Disk.XLS,
	xlsx: Disk.XLSX,
	ods: Disk.ODS,
	ppt: Disk.PPT,
	pptx: Disk.PPTX,
	odp: Disk.ODP,
	odf: Disk.ODF,
	pdf: Disk.PDF,
	txt: Disk.TXT,
	rtf: Disk.TEXT,
	zip: Disk.ZIP,
	rar: Disk.RAR,
	'7z': Disk.ARCHIVE,
	gz: Disk.ARCHIVE,
	gzip: Disk.ARCHIVE,
	tar: Disk.ARCHIVE,
	png: Disk.IMAGE,
	jpg: Disk.IMAGE,
	jpeg: Disk.IMAGE,
	gif: Disk.IMAGE,
	bmp: Disk.IMAGE,
	webp: Disk.IMAGE,
	heic: Disk.IMAGE,
	mp4: Disk.VIDEO,
	mov: Disk.VIDEO,
	avi: Disk.VIDEO,
	wmv: Disk.VIDEO,
	webm: Disk.VIDEO,
	mkv: Disk.VIDEO,
	mp3: Disk.AUDIO,
	wav: Disk.AUDIO,
	ogg: Disk.AUDIO,
	flac: Disk.AUDIO,
	m4a: Disk.AUDIO,
	psd: Disk.PSD,
	php: Disk.PHP,
};

/**
 * The glyph of a file, chosen by the extension of its name (MD-22). Pure lookup: the name
 * is all the row knows about a file before the server has said anything about it, and the
 * table is the only place a new type is added.
 *
 * The extension is what follows the LAST dot ("archive.tar.gz" is an archive), and a name
 * that starts with a dot has none at all (".gitignore" is not a "gitignore file").
 */
export function fileGlyph(fileName: string): string
{
	const dot = fileName.lastIndexOf('.');
	if (dot <= 0)
	{
		return GENERIC_GLYPH;
	}

	// Own keys only: an extension named after a member of Object.prototype ("__proto__",
	// "constructor") would otherwise return a value the icon set knows nothing about.
	const extension = fileName.slice(dot + 1).toLowerCase();

	return Object.hasOwn(GLYPH_BY_EXTENSION, extension) ? GLYPH_BY_EXTENSION[extension] : GENERIC_GLYPH;
}
