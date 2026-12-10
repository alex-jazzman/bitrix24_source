import { Type } from 'main.core';

/**
 * What the server said about the module's own files of one editor: addresses, viewer attributes,
 * dimensions and the address of the reduced copy.
 *
 * Deliberately NOT part of the document: the dimensions and the copy are needed only to draw the
 * picture, and writing them into the collaborative model would send them to every co-editor through
 * every client, old ones included.
 *
 * Keyed by the editor instance, not by the document: the version preview opens a second editor over
 * the same document, and its files are those of the version, not of the current text.
 */

type FileMeta = {
	showUrl: string,
	downloadUrl: string,
	viewerAttrs: Object,
	width: number,
	height: number,
	previewUrl?: string,
	previewWidth?: number,
};

type EditorFiles = {
	entries: Map<number, FileMeta>,
	listeners: Map<number, Set<() => void>>,
};

const filesByEditor: WeakMap<Object, EditorFiles> = new WeakMap();

function isPositiveInteger(value: mixed): boolean
{
	return Number.isInteger(value) && value > 0;
}

function getEditorFiles(editor: Object): EditorFiles
{
	const known = filesByEditor.get(editor);
	if (known)
	{
		return known;
	}

	const created = { entries: new Map(), listeners: new Map() };
	filesByEditor.set(editor, created);

	return created;
}

// A map arrives from the document response (keyed by file id), a list from the resolve answer.
function toPairs(files: Object[] | Object<number, Object>): Array<[number, Object]>
{
	if (Array.isArray(files))
	{
		return files.map((file) => [Number(file?.fileId), file]);
	}

	return Object.entries(files).map(([key, file]) => [Number(key), file]);
}

export const FileMetaStore = {
	seed(editor: Object, files: Object[] | Object<number, Object>): void
	{
		if (!editor || !Type.isObject(files))
		{
			return;
		}

		const pairs = toPairs(files).filter(([fileId, file]) => isPositiveInteger(fileId) && Type.isPlainObject(file));
		if (pairs.length === 0)
		{
			return;
		}

		const { entries, listeners } = getEditorFiles(editor);
		for (const [fileId, file] of pairs)
		{
			entries.set(fileId, file);
		}

		for (const [fileId] of pairs)
		{
			listeners.get(fileId)?.forEach((listener) => listener());
		}
	},

	get(editor: Object, fileId: number): FileMeta | null
	{
		if (!editor || !isPositiveInteger(fileId))
		{
			return null;
		}

		return filesByEditor.get(editor)?.entries.get(fileId) ?? null;
	},

	subscribe(editor: Object, fileId: number, listener: () => void): () => void
	{
		if (!editor || !isPositiveInteger(fileId))
		{
			return () => {};
		}

		const { listeners } = getEditorFiles(editor);
		let forFile = listeners.get(fileId);
		if (!forFile)
		{
			forFile = new Set();
			listeners.set(fileId, forFile);
		}
		forFile.add(listener);

		return () => {
			const current = filesByEditor.get(editor)?.listeners.get(fileId);
			if (!current)
			{
				return;
			}

			current.delete(listener);
			if (current.size === 0)
			{
				filesByEditor.get(editor)?.listeners.delete(fileId);
			}
		};
	},

	snapshot(editor: Object): Object<number, FileMeta>
	{
		const entries = editor ? filesByEditor.get(editor)?.entries : null;

		return entries ? Object.fromEntries(entries) : {};
	},

	release(editor: Object): void
	{
		if (editor)
		{
			filesByEditor.delete(editor);
		}
	},
};
