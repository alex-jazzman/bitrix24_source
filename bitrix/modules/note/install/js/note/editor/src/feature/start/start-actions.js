import { Loc, Runtime } from 'main.core';
import { ACCESS_DENIED_CODE } from 'note.client';
import { ARTICLE_IMPORT_FORMATS, createDocument, type CreatedDocumentDto } from 'note.core';

import {
	openImportToArticleDialog,
	type ImportDiskSource,
	type ImportSink,
	type ImportSource,
	type ImportToArticleDialogOptions,
} from '../../components/document/import-to-article-dialog';
import { showErrorToast } from '../../utils/show-error-toast';

const COLLECTION_READ_ONLY_CODE = 'NOTE_COLLECTION_READ_ONLY';

export type StartActionsContext = {
	collectionId: number,
	documentId: number,
	isMobile?: boolean,
	// The app draws the header of the page natively.
	nativeHeader?: boolean,
};

export type CreatedOptions = { open?: boolean, edit?: boolean };

export type StartActionsParams = {
	getContext: () => StartActionsContext,
	// The wide window stays with the file and hands its sink: the reading goes on in it up to "Done".
	importOne: (file: ImportSource, sink: ?ImportSink) => Promise<void>,
	// The link "or pick on Disk" of the wide window.
	importDisk?: ?ImportDiskSource,
	// The window of a file still loading was closed: the reading goes on over the article.
	onImportDetach?: () => void,
	// Takes the focus when the window closes and the control that opened it is gone.
	importReturnFocus?: () => ?HTMLElement,
	created: (dto: CreatedDocumentDto, options: CreatedOptions) => void,
	onAccessLost: () => void,
	// Puts the picked template into the article; the window of templates closes once it is done.
	// The snapshot is the text the preview of the window showed, null when it had none ready.
	applyTemplate?: (item: Object, snapshot: ?Object) => Promise<boolean>,
	// The read-only editor the window shows a template in.
	previewComponent?: Object | null,
	// Opens a template from the window: "Open and edit", or a new one ready for typing.
	openTemplate?: (item: Object, options: { edit: boolean }) => void,
	// The layers of the page the back press of the phone closes: the window of templates is one of them.
	navigationState?: ?{ openLayer(id: string, close: () => void): void, closeLayer(id: string): void },
	// The window of templates of the app takes the header of the shell while it is open, and gives it back.
	onTemplatesHeader?: (shown: boolean) => void,
	// "Use" of the template the window previews, for the header of the shell; null once the cards are back.
	onTemplatesPreview?: (preview: ?{ label: string, busy: boolean, press: () => void }) => void,
	openDialog?: (options: ImportToArticleDialogOptions) => { close(): void },
};

export type StartActions = {
	createChild: () => Promise<void>,
	openImportToArticle: () => { close(): void },
	closeImportToArticle: () => void,
	pickTemplate: () => Promise<void>,
	closeTemplates: () => void,
};

function isAccessLost(error: mixed): boolean
{
	const codes = Array.isArray(error?.codes) ? error.codes : [error?.code];

	return codes.includes(ACCESS_DENIED_CODE) || codes.includes(COLLECTION_READ_ONLY_CODE);
}

// The window of templates the row "Template" opens. note.templates is not a dependency of the editor:
// it is read when the window is first asked for.
class TemplatePicker
{
	#params: StartActionsParams;
	#dialog: ?{ close: () => void } = null;
	#opening: boolean = false;
	// Bumped by close(): an open still reading note.templates sees it and gives up.
	#turn: number = 0;

	constructor(params: StartActionsParams)
	{
		this.#params = params;
	}

	async open(): Promise<void>
	{
		if (this.#opening || this.#dialog)
		{
			return;
		}

		this.#opening = true;
		const turn = this.#turn;
		let openTemplatesDialog = null;
		try
		{
			({ openTemplatesDialog } = await Runtime.loadExtension('note.templates'));
		}
		catch
		{
			if (turn === this.#turn)
			{
				showErrorToast(Loc.getMessage('NOTE_EDITOR_TEMPLATE_APPLY_FAILED'));
			}

			return;
		}
		finally
		{
			this.#opening = false;
		}

		if (turn !== this.#turn)
		{
			return;
		}

		const context = this.#params.getContext();
		const phone = context.isMobile === true;
		const nativeHeader = phone && context.nativeHeader === true;
		const dialog = openTemplatesDialog({
			previewComponent: this.#params.previewComponent ?? null,
			phone,
			nativeHeader,
			layers: phone ? (this.#params.navigationState ?? null) : null,
			onPreviewHeader: nativeHeader ? (header) => this.#params.onTemplatesPreview?.(header) : undefined,
			onUse: async (item, snapshot) => {
				const applied = await this.#params.applyTemplate?.(item, snapshot);
				// On the phone a refused template leaves the window for another pick; the toast tells why.
				if (phone && applied === false)
				{
					throw new Error('note.editor: the template was not applied');
				}
			},
			onOpen: (item, options) => {
				this.#params.openTemplate?.(item, { edit: options?.edit === true });
			},
			onClose: () => {
				if (this.#dialog === dialog)
				{
					this.#dialog = null;
				}

				if (nativeHeader)
				{
					this.#params.onTemplatesPreview?.(null);
					this.#params.onTemplatesHeader?.(false);
				}
			},
		});
		this.#dialog = dialog;
		if (nativeHeader)
		{
			this.#params.onTemplatesHeader?.(true);
		}
	}

	close(): void
	{
		this.#turn += 1;
		this.#dialog?.close();
		this.#dialog = null;
	}
}

export function createStartActions(params: StartActionsParams): StartActions
{
	const { getContext, importOne, created, onAccessLost, openDialog = openImportToArticleDialog } = params;
	// The block stays on screen until the new article opens: a second click meanwhile makes no second one.
	let isCreatingChild = false;
	const picker = new TemplatePicker(params);
	let importDialog = null;

	return {
		async createChild(): Promise<void>
		{
			if (isCreatingChild)
			{
				return;
			}

			const { collectionId, documentId } = getContext();
			let dto = null;
			isCreatingChild = true;
			try
			{
				dto = await createDocument({ collectionId, parentId: documentId });
			}
			catch (error)
			{
				// A refusal carries its own text; a request that never got an answer has none worth showing.
				const message = error?.isRequestFailure ? '' : String(error?.message ?? '');
				showErrorToast(message || Loc.getMessage('NOTE_EDITOR_START_CHILD_ERROR'));
				if (isAccessLost(error))
				{
					onAccessLost();
				}

				return;
			}
			finally
			{
				isCreatingChild = false;
			}

			// Whoever has moved on to another page meanwhile stays there: the article only joins the tree.
			const isStillHere = getContext().documentId === documentId;
			created(dto, isStillHere ? { open: true, edit: true } : { open: false });
		},

		// The window takes one file into the open article, whoever opens it: several files become nested
		// articles only by a drop on the tree.
		openImportToArticle(): { close(): void }
		{
			importDialog?.close();
			const phone = getContext().isMobile === true;
			let dialog = null;
			const forget = (): void => {
				if (importDialog === dialog)
				{
					importDialog = null;
				}
			};
			dialog = openDialog({
				formats: ARTICLE_IMPORT_FORMATS,
				phone,
				progress: !phone,
				disk: phone ? null : (params.importDisk ?? null),
				returnFocus: params.importReturnFocus ?? null,
				onFile: (file, sink) => {
					// Without a sink the window has closed on the file; with one it stays up to "Done".
					if (!sink)
					{
						forget();
					}

					void importOne(file, sink ?? null);
				},
				onDetach: () => {
					forget();
					params.onImportDetach?.();
				},
			});
			importDialog = dialog;

			return dialog;
		},

		closeImportToArticle(): void
		{
			importDialog?.close();
			importDialog = null;
		},

		pickTemplate: () => picker.open(),

		closeTemplates(): void
		{
			picker.close();
		},
	};
}
