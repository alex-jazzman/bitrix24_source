import { Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import {
	createLastActionRecord,
	type LastAction,
	type LastActionRecord,
	type LastActionType,
	type LiftedChild,
	type Recorder,
} from './last-action';
import { buildUndoPlan, docForMove, isUndoable, liftedChildrenInPlace, type UndoStep } from './undo-plan';

// The pages of the roots of the bin read at most while looking for the entry of a deleted article:
// fresh deletions of others in the same base may come before it.
export const RECYCLE_LOOKUP_MAX_PAGES = 3;
// The nested articles left behind are read in one page; a longer list is not undone.
const CHILDREN_PAGE_SIZE = 50;

export type UndoResult = 'done' | 'failed' | 'stale';

/**
 * "Undo" of the last action of the tree with the calls the sidebar already has. One undo per record:
 * the record is taken before the first step, so a second press or a late clear finds nothing.
 */
export class LastActionService
{
	#api: Object;
	#store: Object;
	#record: LastActionRecord;
	#documentUseCases: Object;
	#moveUseCase: Object;
	#notifyError: (message: string) => void;
	#announce: (message: string) => void;
	#onCommit: (action: LastAction) => void;

	constructor({
		api,
		store,
		record = null,
		documentUseCases,
		moveUseCase,
		notifyError,
		announce = (message) => LiveAnnouncer.announce(message, 'polite'),
		onCommit = null,
	}: {
		api: Object,
		store: Object,
		record?: LastActionRecord | null,
		documentUseCases: Object,
		moveUseCase: Object,
		notifyError: (message: string) => void,
		announce?: (message: string) => void,
		onCommit?: ((action: LastAction) => void) | null,
	})
	{
		this.#api = api;
		this.#store = store;
		this.#record = record ?? createLastActionRecord();
		this.#documentUseCases = documentUseCases;
		this.#moveUseCase = moveUseCase;
		this.#notifyError = notifyError;
		this.#announce = announce;
		this.#onCommit = onCommit;
	}

	begin(type: LastActionType, doc: Object): Recorder
	{
		const recorder = this.#record.begin(type, doc);

		return {
			capture: (extra: Object) => recorder.capture(extra),
			commit: (after?: Object) => {
				const action = recorder.commit(after);
				if (action !== null && Type.isFunction(this.#onCommit))
				{
					this.#onCommit(action);
				}

				return action;
			},
			discard: () => recorder.discard(),
		};
	}

	current(): LastAction | null
	{
		return this.#record.current();
	}

	clear(token: number): void
	{
		this.#record.clear(token);
	}

	/**
	 * The nested articles that rise to the place of the article when it goes without them, in their
	 * order: from the store when the branch is loaded whole, else one page from the server. Null when they
	 * are not known in full; the action is then not undone.
	 */
	async prepareChildren(
		doc: Object,
		withNested: boolean,
		recorder: Recorder | null = null,
	): Promise<?Array<LiftedChild>>
	{
		const children = withNested === false && doc?.hasChildren === true
			? await this.#readChildren(doc)
			: null
		;
		recorder?.capture({ liftedChildren: children });

		return children;
	}

	async undo(token: number): Promise<UndoResult>
	{
		const action = this.#record.take(token);
		if (action === null)
		{
			return 'stale';
		}

		try
		{
			if (!isUndoable(action, this.#store.queries) || !liftedChildrenInPlace(action, this.#store.queries))
			{
				throw new Error('The tree changed since the action');
			}

			const context = { recycleBinEntryId: 0 };
			for (const step of buildUndoPlan(action))
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#runStep(step, action, context);
			}

			this.#forgetOwnBranch(action);
			this.#announceUndone();

			return 'done';
		}
		catch
		{
			this.#notifyError(Loc.getMessage('NOTE_SIDEBAR_UNDO_FAILED') ?? '');
			await this.#reloadBothParents(action);

			return 'failed';
		}
	}

	// The row coming back is seen, not heard: a reader of the screen is told the toast acted.
	#announceUndone(): void
	{
		const message = String(Loc.getMessage('NOTE_SIDEBAR_UNDO_DONE_ARIA') ?? '');
		if (message !== '')
		{
			this.#announce(message);
		}
	}

	// The restored article got its nested articles back on the server: its branch is read on the next expand.
	#forgetOwnBranch(action: LastAction): void
	{
		if (action.type === 'archive' || action.type === 'delete')
		{
			this.#store.actions.invalidateBranch(action.collectionId, action.documentId);
		}
	}

	async #readChildren(doc: Object): Promise<?Array<LiftedChild>>
	{
		const collectionId = Number(doc.collectionId);
		const id = Number(doc.id);
		const queries = this.#store.queries;
		if (queries.isChildrenHydrated?.(collectionId, id) && !queries.hasNextChildren?.(collectionId, id))
		{
			return queries.getChildren(collectionId, id).map((child) => toLiftedChild(child));
		}

		try
		{
			const page = await this.#api.listDocumentsByParent(collectionId, id, {
				limit: CHILDREN_PAGE_SIZE,
				fallbackToTree: false,
			});

			return page.hasNextPage ? null : page.items.map((child) => toLiftedChild(child));
		}
		catch
		{
			return null;
		}
	}

	async #runStep(step: UndoStep, action: LastAction, context: { recycleBinEntryId: number }): Promise<void>
	{
		switch (step.op)
		{
			case 'rename':
				ensure(await this.#documentUseCases.confirmRenameDocument(
					step.documentId,
					step.title,
					step.collectionId,
					{ silent: true },
				));
				break;
			case 'toggle':
				ensure(await step.revert() !== false);
				break;
			case 'move':
			{
				const doc = docForMove(action, this.#store.queries, step.documentId);
				const result = await this.#moveUseCase.moveTo(doc, { ...step.to, placement: 'inside', targetId: null });
				ensure(result?.moved === true);
				break;
			}

			case 'restoreArchived':
			{
				const result = await this.#api.restoreArchivedDocuments([step.documentId], step.withNested);
				ensure(result.processedCount > 0);
				break;
			}

			case 'findRecycled':
				context.recycleBinEntryId = await this.#findRecycleBinEntry(step.collectionId, step.documentId);
				break;
			case 'restoreRecycled':
			{
				const result = await this.#api.restoreRecycledDocuments([context.recycleBinEntryId], step.withNested);
				ensure(result.processedCount > 0);
				break;
			}

			case 'reload':
				await this.#reload(step.collectionId, step.parentId);
				break;
			default:
				throw new Error(`Unknown step ${step.op}`);
		}
	}

	async #findRecycleBinEntry(collectionId: number, documentId: number): Promise<number>
	{
		let cursor = null;
		for (let page = 0; page < RECYCLE_LOOKUP_MAX_PAGES; page++)
		{
			// eslint-disable-next-line no-await-in-loop
			const result = await this.#api.listRecycleBinRoots({ collectionId, cursor });
			const entry = result.items.find((item) => item.documentId === documentId);
			if (entry)
			{
				ensure(entry.canRestore === true && entry.recycleBinEntryId > 0);

				return entry.recycleBinEntryId;
			}

			if (result.nextCursor === null)
			{
				break;
			}

			cursor = result.nextCursor;
		}

		throw new Error('No entry of the article in the bin');
	}

	async #reload(collectionId: number, parentId: number | null): Promise<void>
	{
		this.#store.actions.invalidateBranch(collectionId, parentId);
		await this.#store.actions.loadDocuments(collectionId, parentId);
	}

	// After a failed undo the tree shows what the server has, where the article was and where it went.
	async #reloadBothParents(action: LastAction): Promise<void>
	{
		const places = new Map();
		places.set(`${action.collectionId}:${action.parentId}`, [action.collectionId, action.parentId]);
		const after = [Number(action.after.collectionId), action.after.parentId ?? null];
		places.set(`${after[0]}:${after[1]}`, after);

		for (const [collectionId, parentId] of places.values())
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#reload(collectionId, parentId);
			}
			catch
			{
				// The tree is read again with the next refresh.
			}
		}
	}
}

function ensure(condition: boolean): void
{
	if (!condition)
	{
		throw new Error('The step of the undo was refused');
	}
}

function toLiftedChild(child: Object): LiftedChild
{
	return {
		id: Number(child.id),
		title: String(child.title ?? ''),
		hasChildren: Boolean(child.hasChildren),
	};
}
