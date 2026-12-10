import { Loc, Runtime, Text, Type } from 'main.core';
import { getNoteClient, NoteRequestError } from 'note.client';
import { notify as notifyInfo, notifyError, notifyWithAction } from 'note.ui.notify';

import { isDocumentTextEmpty } from '../../utils/is-document-text-empty';
import { applyImportedContent } from '../import/apply-imported-content';
import { ImportUndoHandle } from '../import/import-undo-handle';

const NOT_FOUND_CODE = 'NOTE_TEMPLATE_NOT_FOUND';

export type TemplateApplyToast = {
	content: string,
	error?: boolean,
	undo?: (() => void) | null,
	retry?: (() => void) | null,
	// Told once the notification is gone, whatever took it away.
	onClose?: (() => void) | null,
};

// The slot of the page that keeps the last insertion offered to be taken back.
export type TemplateUndoSlot = {
	put(entry: { id: string, step: 'template', undo: () => Promise<void>, dispose?: () => void }): void,
	take(id?: ?string): ?{ undo: () => Promise<void> },
	drop(id?: ?string): void,
};

export type TemplateTitleApi = {
	// Whether the article has no name of its own: the default one or none at all.
	isEmpty: () => boolean,
	get: () => string,
	set: (title: string) => Promise<void>,
	// Gives the article its default name back.
	reset: () => Promise<void>,
};

export type TemplateEmojiApi = {
	get: () => ?string,
	set: (emoji: ?string) => Promise<void>,
};

export type ApplyTemplateParams = {
	// The editor right before the text goes in: the request takes time, and the editor may be remounted.
	getEditor: () => ?Object,
	documentId: number,
	item: { id: number, title?: string },
	// The text of the template as its preview showed it; null takes the stored text.
	snapshot?: ?Object,
	titleApi: TemplateTitleApi,
	emojiApi: TemplateEmojiApi,
	notify?: (toast: TemplateApplyToast) => ?{ close: () => void },
	isCurrent?: () => boolean,
	// Called once the text is in, before the name and the icon are given.
	onInserted?: () => void,
	service?: Object | null,
	unlinkFiles?: (documentId: number, fileIds: number[]) => Promise<mixed>,
};

function message(code: string, replacements: Object = {}): string
{
	return Loc.getMessage(code, replacements) ?? '';
}

async function loadTemplateService(): Promise<Object>
{
	const exports = await Runtime.loadExtension('note.templates');

	return new exports.TemplateService();
}

function unlinkCopies(documentId: number, fileIds: number[]): Promise<mixed>
{
	return getNoteClient().run('note.infrastructure.FileController.unlinkBatch', { documentId, fileIds });
}

export function showTemplateApplyToast(toast: TemplateApplyToast): ?{ close: () => void }
{
	if (toast.error)
	{
		if (Type.isFunction(toast.retry))
		{
			return notifyWithAction({ content: toast.content, action: 'retry', error: true, onAction: toast.retry });
		}

		notifyError({ content: toast.content, position: 'top-right' });

		return null;
	}

	if (!Type.isFunction(toast.undo))
	{
		notifyInfo({ content: toast.content, position: 'top-right' });

		return null;
	}

	return notifyWithAction({
		content: toast.content,
		action: 'undo',
		onAction: toast.undo,
		onClose: toast.onClose ?? undefined,
	});
}

/**
 * The notification of an inserted template whose undo is also the one of the header: while it is on
 * screen, the undo waits in the slot, and either way takes the template back once.
 */
export function notifyIntoSlot(
	slot: TemplateUndoSlot,
	nextId: () => string,
	show: (toast: TemplateApplyToast) => ?{ close: () => void } = showTemplateApplyToast,
): (toast: TemplateApplyToast) => ?{ close: () => void }
{
	return (toast: TemplateApplyToast) => {
		if (toast.error || !Type.isFunction(toast.undo))
		{
			return show(toast);
		}

		const id = nextId();
		let handle = null;
		slot.put({
			id,
			step: 'template',
			undo: async () => {
				handle?.close();
				toast.undo();
			},
			dispose: () => handle?.close(),
		});
		handle = show({
			...toast,
			undo: () => {
				void slot.take(id)?.undo();
			},
			onClose: () => slot.drop(id),
		}) ?? null;

		return handle;
	};
}

// A refusal of the server is said in its own words, already localized; a request that got no answer
// is offered again. The text goes into a balloon that renders HTML, so it is escaped.
function describeFailure(error: unknown): { content: string, network: boolean }
{
	const failure = NoteRequestError.fromRejection(error);
	if (failure.code === NOT_FOUND_CODE)
	{
		return { content: message('NOTE_EDITOR_TEMPLATE_GONE'), network: false };
	}

	const fallback = message('NOTE_EDITOR_TEMPLATE_APPLY_FAILED');
	if (failure.isRequestFailure)
	{
		return { content: fallback, network: true };
	}

	return {
		content: Type.isStringFilled(failure.message) ? Text.encode(failure.message) : fallback,
		network: false,
	};
}

// The copies of the files were made for this article; text that never went in leaves them to nobody.
function dropCopies(params: ApplyTemplateParams, prepared: Object): void
{
	const fileIds = (Array.isArray(prepared?.files) ? prepared.files : [])
		.map((file) => Number(file?.fileId))
		.filter((id) => id > 0);
	if (fileIds.length === 0)
	{
		return;
	}

	const unlink = params.unlinkFiles ?? unlinkCopies;
	unlink(Number(params.documentId), fileIds).catch(() => {
		// Unreferenced copies are left to the reachability sweep.
	});
}

// The name and the icon of the template go only where the article has none of its own, and only while
// the article is still the open one: each of them is awaited, and the person may have left meanwhile.
async function fillLooks(prepared: Object, params: ApplyTemplateParams): Promise<Object>
{
	const { titleApi, emojiApi, isCurrent = () => true } = params;
	const title = String(prepared?.title ?? '');
	const emoji = Type.isStringFilled(prepared?.emoji) ? prepared.emoji : null;
	let titleFilled = false;
	let emojiFilled = false;

	if (title !== '' && isCurrent() && titleApi.isEmpty())
	{
		await titleApi.set(title);
		titleFilled = isCurrent() && titleApi.get() === title;
	}

	if (emoji !== null && isCurrent() && !Type.isStringFilled(emojiApi.get()))
	{
		await emojiApi.set(emoji);
		emojiFilled = isCurrent() && emojiApi.get() === emoji;
	}

	return { title, emoji, titleFilled, emojiFilled };
}

// One undo takes back the text and whatever of the name and the icon the template gave and nobody has
// changed since, as the undo of a loaded file does (AC-021).
async function takeBack(undo: ImportUndoHandle, looks: Object, params: ApplyTemplateParams): Promise<void>
{
	const { isCurrent = () => true, titleApi, emojiApi } = params;
	if (!isCurrent() || !undo.undo())
	{
		return;
	}

	if (looks.titleFilled && titleApi.get() === looks.title)
	{
		await titleApi.reset();
	}

	if (looks.emojiFilled && isCurrent() && emojiApi.get() === looks.emoji)
	{
		await emojiApi.set(null);
	}
}

/**
 * Puts the text of a template into the empty article open in the editor, as one undo step, with the
 * name and the icon of the template where the article has none. The server has copied the files of
 * the template for the article; when the text cannot go in, the copies are let go.
 */
export async function applyTemplate(params: ApplyTemplateParams): Promise<boolean>
{
	const {
		getEditor,
		documentId,
		item,
		notify = showTemplateApplyToast,
		isCurrent = () => true,
		onInserted = null,
	} = params;

	let prepared = null;
	try
	{
		const service = params.service ?? await loadTemplateService();
		prepared = await service.prepareApply(Number(item?.id), Number(documentId), params.snapshot ?? null);
	}
	catch (error)
	{
		const { content, network } = describeFailure(error);
		notify({
			content,
			error: true,
			retry: network ? () => {
				void applyTemplate(params);
			} : null,
		});

		return false;
	}

	const editor = isCurrent() ? getEditor() : null;
	if (!editor)
	{
		dropCopies(params, prepared);

		return false;
	}

	// Emptiness is judged right before the text goes in, with what collaborators typed meanwhile.
	if (!isDocumentTextEmpty(editor.state.doc))
	{
		dropCopies(params, prepared);
		notify({ content: message('NOTE_EDITOR_TEMPLATE_NOT_EMPTY'), error: true });

		return false;
	}

	applyImportedContent(editor, String(prepared?.markdown ?? ''), 'replace', 'template');
	let toast = null;
	const undo = new ImportUndoHandle(editor, { onExpire: () => toast?.close() });
	onInserted?.();

	const looks = await fillLooks(prepared, params);
	const name = looks.title === '' ? String(item?.title ?? '') : looks.title;
	// Text typed by now is the last own step: there is nothing left to take back.
	toast = notify({
		content: message('NOTE_EDITOR_TEMPLATE_INSERTED', { '#TITLE#': Text.encode(name) }),
		undo: undo.isAlive() ? () => {
			void takeBack(undo, looks, params);
		} : null,
	}) ?? null;

	return true;
}
