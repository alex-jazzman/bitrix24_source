import { Type } from 'main.core';
import { ACCESS_DENIED_CODE, getNoteClient } from 'note.client';
import { waitForDuplicateGenesis } from 'note.editor';
import type { DocumentData } from 'note.editor';
import type { ResolveResult } from '../type';

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

// The public read action. The knowledge base is not a parameter of it: the scope of the link
// is one base, and the document outside that scope answers "not found" like anything else.
const PUBLIC_ACTION_DOCUMENT = 'note.external.DocumentController.get';

export class RouteDocumentResolver
{
	#inFlightById: Map<number, Promise<DocumentData | null>> = new Map();

	// The application builds the resolver itself, so the client comes from the module point.
	#client: ApiClient = getNoteClient();

	#publicMode: boolean = false;

	// The base the link leads to. The public answer carries no knowledge base of its own,
	// and the only one it can be is this one.
	#publicCollectionId: number = 0;

	constructor({ publicMode = false, collectionId = 0 }: { publicMode?: boolean, collectionId?: number } = {})
	{
		this.#publicMode = publicMode === true;
		this.#publicCollectionId = this.#toPositiveInt(collectionId) ?? 0;
	}

	async resolve(
		docId: mixed,
		{ fullContext = false }: { fullContext?: boolean } = {},
	): Promise<ResolveResult>
	{
		const normalizedDocId = this.#toPositiveInt(docId);
		if (normalizedDocId === null)
		{
			return this.#emptyResult('not_found');
		}

		// A copy made in this tab may still be getting its collaborative state: read before that, it would
		// come back as bare markdown and its opening would start a baseline of its own next to the genesis.
		await waitForDuplicateGenesis(normalizedDocId);

		try
		{
			// A visitor has no full opening context and needs none: views, the last change with its
			// author, subscriptions and favorites are exactly what the public answer does not carry,
			// and the breadcrumbs the client builds from the tree itself.
			if (fullContext && !this.#publicMode)
			{
				return await this.#resolveWithOpenContext(normalizedDocId);
			}

			const document = await this.#getDocument(normalizedDocId);
			if (!document)
			{
				return this.#emptyResult('not_found');
			}

			return {
				status: 'ready',
				document,
				ancestors: document.ancestors,
				openContext: null,
				errorMessage: '',
			};
		}
		catch (error)
		{
			// A refusal by rights is the only failure the page turns into an actionable screen, so it
			// is taken from the machine code alone — never from a message or a transport failure.
			if (error?.code === ACCESS_DENIED_CODE)
			{
				return this.#emptyResult('access_denied');
			}

			const message = Type.isStringFilled(error?.message)
				? error.message
				: ''
			;

			return {
				...this.#emptyResult('error'),
				errorMessage: message,
			};
		}
	}

	async #resolveWithOpenContext(docId: number): Promise<ResolveResult>
	{
		const context = await this.#client.run('note.infrastructure.DocumentController.getOpenContext', { id: docId });
		if (!Type.isPlainObject(context))
		{
			return this.#emptyResult('not_found');
		}

		// The open context answers with the document, and how much lies inside it is part of that
		// answer - the level itself is read later, on demand. The fields are taken from the document
		// the context carries; a context that names them beside it is honoured too, and a field
		// missing from both leaves the document as it came.
		const rawDocument = Type.isPlainObject(context.document) ? context.document : {};
		const document = this.#normalizeDocument({
			...rawDocument,
			childCount: Number(rawDocument.childCount ?? context.childCount) || 0,
			hasChildren: (rawDocument.hasChildren ?? context.hasChildren) === true,
			trashedAt: rawDocument.trashedAt ?? context.trashedAt ?? null,
			trashExpiresAt: rawDocument.trashExpiresAt ?? context.trashExpiresAt ?? null,
		});
		if (!document)
		{
			return this.#emptyResult('not_found');
		}

		return {
			status: 'ready',
			document,
			ancestors: document.ancestors,
			openContext: context,
			errorMessage: '',
		};
	}

	#emptyResult(status: 'not_found' | 'access_denied' | 'error'): ResolveResult
	{
		return {
			status,
			document: null,
			ancestors: [],
			openContext: null,
			errorMessage: '',
		};
	}

	async #getDocument(docId: number): Promise<DocumentData | null>
	{
		if (this.#inFlightById.has(docId))
		{
			return this.#inFlightById.get(docId);
		}

		let request = null;
		request = (async () => {
			try
			{
				if (this.#publicMode)
				{
					return this.#normalizePublicDocument(
						await this.#client.run(PUBLIC_ACTION_DOCUMENT, { documentId: docId }),
					);
				}

				const document = await this.#client.run('note.infrastructure.DocumentController.get', { id: docId });

				return this.#normalizeDocument(document ?? null);
			}
			finally
			{
				if (this.#inFlightById.get(docId) === request)
				{
					this.#inFlightById.delete(docId);
				}
			}
		})();

		this.#inFlightById.set(docId, request);

		return request;
	}

	// The white list of the public answer is narrower than the combat one on purpose, so the fields
	// the page reads are substituted rather than guessed from their absence: the base is the base of
	// the link, the rights are false (the dictionary of a visitor is all-false), and the
	// breadcrumbs stay empty - the client builds them from the tree.
	#normalizePublicDocument(row: mixed): DocumentData | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		return this.#normalizeDocument({
			...row,
			collectionId: this.#publicCollectionId,
			canEdit: false,
			canEditCollection: false,
			ancestors: [],
		});
	}

	#normalizeDocument(row: mixed): DocumentData | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		const id = this.#toPositiveInt(row.id);
		if (id === null)
		{
			return null;
		}

		const sharedAccess = Boolean(row.sharedAccess);
		const isTrashed = Boolean(row.isTrashed);
		// A template comes without its base: the system base of templates is not shown to anyone.
		const isTemplate = row.isTemplate === true;
		const collectionId = this.#toPositiveInt(row.collectionId);
		if (collectionId === null && !sharedAccess && !isTrashed && !isTemplate)
		{
			return null;
		}

		const markdown = Type.isArray(row.markdown)
			|| Type.isPlainObject(row.markdown)
			|| Type.isString(row.markdown)
			? row.markdown
			: null;

		return {
			...row,
			id,
			collectionId: collectionId ?? 0,
			// Container id of a shared document: keys its branch in the accessible-tree namespace.
			// Reported apart from collectionId, which stays absent so the breadcrumb container is
			// rendered as plain text.
			sharedCollectionId: this.#toPositiveInt(row.sharedCollectionId) ?? 0,
			collectionTitle: String(row.collectionTitle ?? ''),
			ancestors: this.#normalizeAncestors(row.ancestors),
			canEdit: Boolean(row.canEdit),
			canEditCollection: Boolean(row.canEditCollection),
			sharedAccess,
			parentId: this.#toNullableInt(row.parentId),
			title: String(row.title ?? ''),
			markdown,
			position: this.#toInt(row.position) ?? 0,
			isArchived: Boolean(row.isArchived),
			archivedAt: typeof row.archivedAt === 'string' && row.archivedAt !== '' ? row.archivedAt : null,
			isTrashed,
			trashedAt: typeof row.trashedAt === 'string' && row.trashedAt !== '' ? row.trashedAt : null,
			isOrphan: Boolean(row.isOrphan),
			canRestore: Boolean(row.canRestore),
			views: this.#normalizeViews(row.views),
			lastChange: this.#normalizeLastChange(row.lastChange),
			subscription: this.#normalizeSubscription(row.subscription),
			// The files map rides along as the server built it; an answer without it resolves every file.
			files: Type.isPlainObject(row.files) ? row.files : null,
		};
	}

	// Bell state bundled with the bootstrap payload (see DocumentSubscriptionStateResolver) — the
	// subscription bell adopts this instead of its own getState request on mount.
	#normalizeSubscription(value: mixed): Object | null
	{
		if (!Type.isPlainObject(value))
		{
			return null;
		}

		return {
			subscribed: Boolean(value.subscribed),
			mode: typeof value.mode === 'string' ? value.mode : null,
			muted: Boolean(value.muted),
			inherited: Boolean(value.inherited),
			inheritedSource: typeof value.inheritedSource === 'string' ? value.inheritedSource : null,
			inheritedTitle: typeof value.inheritedTitle === 'string' ? value.inheritedTitle : '',
		};
	}

	// [#2] `{ authors: [{id,name,avatar}], time: <ISO 8601 string> } | null` — feeds
	// note.ui.document-history's ActivityLineComponent chip (see note.editor's `lastChange`
	// state/prop). Missing authors or an unparsable time both collapse to null: the chip's own
	// `hasChipInfo` check treats a partial snapshot the same as "nothing to show yet".
	#normalizeLastChange(value: mixed): { authors: Array<Object>, time: string } | null
	{
		if (!Type.isPlainObject(value))
		{
			return null;
		}

		const rawAuthors = Array.isArray(value.authors) ? value.authors : [];
		const authors = [];
		for (const author of rawAuthors)
		{
			if (!Type.isPlainObject(author))
			{
				continue;
			}

			const id = this.#toPositiveInt(author.id);
			if (id === null)
			{
				continue;
			}

			authors.push({
				id,
				name: String(author.name ?? ''),
				avatar: author.avatar || null,
				// Server identity color (matches the caret / timeline) — keep it so the bootstrap chip
				// avatar isn't the palette fallback.
				color: author.color || null,
			});
		}

		const time = typeof value.time === 'string' ? value.time : '';
		if (authors.length === 0 || time === '')
		{
			return null;
		}

		return { authors, time };
	}

	#normalizeViews(value: mixed): { uniqueCount: number, viewers: Array<Object> } | null
	{
		if (!Type.isPlainObject(value))
		{
			return null;
		}

		const viewers = Array.isArray(value.viewers) ? value.viewers : [];
		const normalizedViewers = [];
		for (const viewer of viewers)
		{
			if (!Type.isPlainObject(viewer))
			{
				continue;
			}

			const userId = this.#toPositiveInt(viewer.userId);
			if (userId === null)
			{
				continue;
			}

			normalizedViewers.push({
				userId,
				name: String(viewer.name ?? ''),
				avatar: viewer.avatar || null,
				// Server identity color (matches the caret / avatar stack) — keep it so bootstrap
				// viewers aren't palette-colored while live/paginated rows use the real color.
				color: viewer.color || null,
				viewedAt: typeof viewer.viewedAt === 'string' ? viewer.viewedAt : '',
			});
		}

		return {
			uniqueCount: Number.isInteger(value.uniqueCount) ? value.uniqueCount : normalizedViewers.length,
			viewers: normalizedViewers,
		};
	}

	#normalizeAncestors(value: mixed): Array<{id: number, title: string, emoji?: ?string}>
	{
		if (!Array.isArray(value))
		{
			return [];
		}

		const result = [];
		for (const item of value)
		{
			if (!Type.isPlainObject(item))
			{
				continue;
			}

			const id = this.#toPositiveInt(item.id);
			if (id === null)
			{
				continue;
			}

			result.push({
				id,
				title: String(item.title ?? ''),
				// A response without the field must not wipe an emoji the page already shows.
				...('emoji' in item ? { emoji: Type.isStringFilled(item.emoji) ? item.emoji : null } : {}),
			});
		}

		return result;
	}

	#toInt(value: mixed): number | null
	{
		const parsed = Number(value);
		if (!Number.isFinite(parsed))
		{
			return null;
		}

		return Math.trunc(parsed);
	}

	#toPositiveInt(value: mixed): number | null
	{
		const normalized = this.#toInt(value);

		return normalized !== null && normalized > 0 ? normalized : null;
	}

	#toNullableInt(value: mixed): number | null
	{
		if (value === null || value === undefined || value === '')
		{
			return null;
		}

		return this.#toInt(value);
	}
}
