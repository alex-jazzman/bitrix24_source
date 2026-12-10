import { Loc, Runtime, Text, Type } from 'main.core';
import { NoteRequestError } from 'note.client';
import { notify as notifyInfo, notifyError, notifyWithAction } from 'note.ui.notify';

import { getDocumentService } from '../../application/document-service';
import { isDocumentTextEmpty } from '../../utils/is-document-text-empty';
import { takeDuplicateSnapshot, writeGenesis } from '../duplicate/duplicate-document';

const EMPTY_CODE = 'NOTE_TEMPLATE_EMPTY';
const ABORTED = 'duplicate:aborted';
const NOT_READY = 'duplicate:not-ready';

export type TemplateToast = {
	content: string,
	error?: boolean,
	undo?: (() => void) | null,
	retry?: (() => void) | null,
	open?: (() => void) | null,
};

export type SaveAsTemplateParams = {
	documentId: number,
	editor: Object | null,
	provider: Object | null,
	nonCollaborativeHint: boolean,
	notify?: (toast: TemplateToast) => void,
	// The web offers to open the new template; the phone does not (AC-012).
	onOpen?: ((template: Object) => void) | null,
	service?: Object | null,
	documentService?: Object,
	isCurrent?: () => boolean,
	signal?: AbortSignal | null,
};

function message(code: string, replacements: Object = {}): string
{
	return Loc.getMessage(code, replacements) ?? '';
}

// note.templates is not a dependency of the editor: it is read when the user saves the first template.
async function loadTemplateService(): Promise<Object>
{
	const exports = await Runtime.loadExtension('note.templates');

	return new exports.TemplateService();
}

/**
 * A toast of the scenario as the web draws it. Two actions need the balloon of the platform itself:
 * the message helper of the module carries one.
 */
export function showTemplateToast(toast: TemplateToast): void
{
	if (toast.error)
	{
		if (Type.isFunction(toast.retry))
		{
			notifyWithAction({ content: toast.content, action: 'retry', error: true, onAction: toast.retry });

			return;
		}

		notifyError({ content: toast.content, position: 'top-right' });

		return;
	}

	if (!Type.isFunction(toast.undo))
	{
		notifyInfo({ content: toast.content, position: 'top-right' });

		return;
	}

	if (!Type.isFunction(toast.open))
	{
		notifyWithAction({ content: toast.content, action: 'undo', onAction: toast.undo });

		return;
	}

	let acted = false;
	const act = (callback: () => void) => (event: ?Event, balloon: ?Object) => {
		event?.preventDefault?.();
		balloon?.close?.();
		if (!acted)
		{
			acted = true;
			callback();
		}
	};

	notifyInfo({
		content: toast.content,
		position: 'top-right',
		autoHideDelay: 8000,
		actions: [
			{
				title: message('NOTE_UI_NOTIFY_ACTION_UNDO'),
				testId: 'note-template-saved-undo',
				events: { click: act(toast.undo) },
			},
			{
				title: message('NOTE_EDITOR_TEMPLATE_OPEN'),
				testId: 'note-template-saved-open',
				events: { click: act(toast.open) },
			},
		],
	});
}

// A refusal of the server is said in its own words, already localized; a request that got no answer
// is offered again. The text goes into a balloon that renders HTML, so it is escaped.
function describeFailure(error: unknown, fallback: string): { content: string, network: boolean }
{
	const failure = NoteRequestError.fromRejection(error);
	if (failure.code === EMPTY_CODE)
	{
		return { content: message('NOTE_EDITOR_TEMPLATE_EMPTY'), network: false };
	}

	if (failure.isRequestFailure)
	{
		return { content: fallback, network: true };
	}

	return {
		content: Type.isStringFilled(failure.message) ? Text.encode(failure.message) : fallback,
		network: false,
	};
}

async function undo(templateId: number, service: Object, notify: (toast: TemplateToast) => void): Promise<void>
{
	try
	{
		await service.undoSave(templateId);
	}
	catch (error)
	{
		const { content, network } = describeFailure(error, message('NOTE_EDITOR_TEMPLATE_UNDO_FAILED'));
		notify({
			content,
			error: true,
			retry: network ? () => {
				void undo(templateId, service, notify);
			} : null,
		});
	}
}

async function announce(
	result: Object,
	snapshot: Object,
	context: { service: Object, documentService: Object, notify: Function, onOpen: ?Function },
): Promise<void>
{
	const { service, documentService, notify, onOpen } = context;
	const template = result?.template ?? {};
	const templateId = Number(template.id) || 0;
	if (templateId > 0)
	{
		// Whatever the genesis answers, the template exists and opens from its markdown.
		await writeGenesis(documentService, snapshot.json, {
			id: templateId,
			files: result.files ?? [],
			skipped: result.skipped ?? [],
			markdownChecksum: result.markdownChecksum,
		});
		notify({
			content: message('NOTE_EDITOR_TEMPLATE_SAVED'),
			undo: () => {
				void undo(templateId, service, notify);
			},
			open: Type.isFunction(onOpen) ? () => onOpen(template) : null,
		});

		return;
	}

	notify({ content: message('NOTE_EDITOR_TEMPLATE_SAVE_FAILED'), error: true });
}

/**
 * Saves the article open in the editor as a new personal template, every time. The text is taken the way
 * a copy takes it (the snapshot of duplication), the server copies the files, and the new template gets
 * the collaborative state of that same snapshot before the user is told it is there.
 */
export async function saveAsTemplate(params: SaveAsTemplateParams): Promise<void>
{
	const {
		documentId,
		editor,
		provider = null,
		nonCollaborativeHint = false,
		notify = showTemplateToast,
		onOpen = null,
		documentService = getDocumentService(),
		isCurrent = () => true,
		signal = null,
	} = params;

	if (editor && isDocumentTextEmpty(editor.state.doc))
	{
		notify({ content: message('NOTE_EDITOR_TEMPLATE_EMPTY'), error: true });

		return;
	}

	let service = params.service ?? null;
	let snapshot = null;
	let result = null;
	try
	{
		if (!editor)
		{
			throw new Error(NOT_READY);
		}

		snapshot = await takeDuplicateSnapshot({
			editor,
			provider,
			nonCollaborativeHint,
			signal,
			throwIfCancelled: () => {
				if (signal?.aborted || !isCurrent())
				{
					throw new Error(ABORTED);
				}
			},
		});
		service = service ?? await loadTemplateService();
		result = await service.save({
			sourceDocumentId: Number(documentId),
			markdown: snapshot.markdown,
			fileIds: snapshot.fileIds,
			diskObjectIds: snapshot.diskObjectIds,
			snapshotMode: snapshot.snapshotMode,
		});
	}
	catch (error)
	{
		if (error?.message !== ABORTED)
		{
			const { content, network } = describeFailure(error, message('NOTE_EDITOR_TEMPLATE_SAVE_FAILED'));
			const retry = () => {
				void saveAsTemplate(params);
			};
			notify({ content, error: true, retry: network || error?.message === NOT_READY ? retry : null });
		}

		return;
	}

	await announce(result, snapshot, { service, documentService, notify, onOpen });
}
