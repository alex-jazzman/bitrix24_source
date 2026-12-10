import { Type } from 'main.core';
import type { SidebarDocument } from '../../../type';
import { mergeIntoLoaded } from '../shared/document-utils';

export type BranchPage = { documents: SidebarDocument[], nextCursor: { position: number, id: number } | null };

export class SidebarExpansionActions
{
	#state;
	#keyOf: (collectionId: number, parentId: number | null) => string;
	#getChildren: (collectionId: number, parentId: number | null) => SidebarDocument[];
	#ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>;
	#loadOpenBranches: ((collectionId: number, parentId: number | null) => Promise<void>) | null;

	constructor({ state, keyOf, getChildren, ensureChildrenLoaded, loadOpenBranches = null }: {
		state: Object,
		keyOf: (collectionId: number, parentId: number | null) => string,
		getChildren: (collectionId: number, parentId: number | null) => SidebarDocument[],
		ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>,
		loadOpenBranches?: ((collectionId: number, parentId: number | null) => Promise<void>) | null,
	})
	{
		this.#state = state;
		this.#keyOf = keyOf;
		this.#getChildren = getChildren;
		this.#ensureChildrenLoaded = ensureChildrenLoaded;
		this.#loadOpenBranches = loadOpenBranches;
	}

	// Descendants keep their expanded flags, so reopening restores the subtree; they render
	// only when every ancestor is open.
	async toggleDocExpanded(doc: SidebarDocument): Promise<void>
	{
		const docId = Number(doc.id);
		const isNextExpanded = !this.#state.expandedDocs[docId];
		this.#state.expandedDocs[docId] = isNextExpanded;
		if (!isNextExpanded)
		{
			return;
		}

		if (this.#loadOpenBranches !== null)
		{
			await this.#loadOpenBranches(Number(doc.collectionId), docId);

			return;
		}

		await this.#loadExpandedBranch(Number(doc.collectionId), docId, new Set());
	}

	// Branches read in one batch, laid into the store in one go: rows, cursors and the open flags of their
	// parents together, so a remembered branch never stands open over a loader. A branch already in hand is
	// merged into, not replaced. `isKeptClosed` names the rows the reader closed while the batch was on its
	// way: their rows are taken, their flags are not.
	applyBranches(
		branches: { [key: string]: BranchPage },
		isKeptClosed: (docId: number) => boolean = () => false,
	): { collectionIds: number[] }
	{
		const collectionIds = [];
		for (const [rawKey, page] of Object.entries(Type.isPlainObject(branches) ? branches : {}))
		{
			const match = /^([1-9]\d*):(root|[1-9]\d*)$/.exec(rawKey);
			if (match === null || !Array.isArray(page?.documents))
			{
				continue;
			}

			const collectionId = Number(match[1]);
			const parentId = match[2] === 'root' ? null : Number(match[2]);
			this.#layBranch(collectionId, parentId, page);
			if (parentId === null)
			{
				collectionIds.push(collectionId);
			}
			else if (page.documents.length > 0 && !isKeptClosed(parentId))
			{
				this.#state.expandedDocs[parentId] = true;
			}
		}

		return { collectionIds };
	}

	setBranchLoading(collectionId: number, parentId: number | null, loading: boolean): void
	{
		this.#state.docsLoadingByParent[this.#keyOf(collectionId, parentId)] = loading === true;
	}

	#layBranch(collectionId: number, parentId: number | null, page: BranchPage): void
	{
		const key = this.#keyOf(collectionId, parentId);
		const loaded = this.#state.docsByParent[key];
		if (
			this.#state.docsHydratedByParent[key] === true
			&& this.#state.docsStaleByParent[key] !== true
			&& Array.isArray(loaded)
		)
		{
			this.#state.docsByParent[key] = mergeIntoLoaded(loaded, page.documents);
			this.#state.docsOffsetByParent[key] = this.#state.docsByParent[key].length;

			return;
		}

		const cursor = Type.isPlainObject(page.nextCursor) ? page.nextCursor : null;
		this.#state.docsByParent[key] = page.documents;
		this.#state.docsOffsetByParent[key] = page.documents.length;
		this.#state.docsLoadingByParent[key] = false;
		this.#state.docsCursorByParent[key] = cursor;
		this.#state.docsHasNextPageByParent[key] = cursor !== null;
		this.#state.docsHydratedByParent[key] = true;
		this.#state.docsStaleByParent[key] = false;
	}

	// A re-read of the base drops the branches folded away under a closed row while their rows keep
	// the expanded flag: reopened, such a row would stand open over nothing. So every descendant the
	// reopening reveals open has its branch read too; a branch already in hand costs no request.
	// The tree without remembered branches goes this way; with them one batch does the same.
	async #loadExpandedBranch(collectionId: number, parentId: number, visited: Set<number>): Promise<void>
	{
		visited.add(parentId);
		await this.#ensureChildrenLoaded(collectionId, parentId);
		const expanded = this.#getChildren(collectionId, parentId)
			.filter((child) => Boolean(child.hasChildren))
			.map((child) => Number(child.id))
			.filter((childId) => this.#state.expandedDocs[childId] === true && !visited.has(childId))
		;
		await Promise.all(expanded.map((childId) => this.#loadExpandedBranch(collectionId, childId, visited)));
	}
}
