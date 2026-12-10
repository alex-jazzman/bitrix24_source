export type LastActionType = 'rename' | 'favorite' | 'notify' | 'move' | 'archive' | 'delete';

export type LiftedChild = { id: number, title: string, hasChildren: boolean };

export type LastAction = {
	token: number,
	type: LastActionType,
	documentId: number,
	collectionId: number,
	parentId: ?number,
	position: ?number,
	title: string,
	hasChildren: boolean,
	withNested: boolean,
	liftedChildren: Array<LiftedChild> | null,
	after: { collectionId: number, parentId: ?number, title?: string },
	revert?: () => Promise<mixed>,
};

export type Recorder = {
	capture: (extra: Object) => void,
	commit: (after?: Object) => LastAction | null,
	discard: () => void,
};

export type LastActionRecord = {
	begin: (type: LastActionType, doc: Object) => Recorder,
	current: () => LastAction | null,
	take: (token: number) => LastAction | null,
	clear: (token: number) => void,
};

/**
 * The 1-based place of the article among its neighbours, as the drag gives it to the server. The loaded
 * part of a level is its beginning in the order of the server; the `position` field of the store has gaps.
 */
export function positionAmong(queries: Object, doc: Object): number | null
{
	const siblings = queries?.getChildren?.(Number(doc?.collectionId), toNullableId(doc?.parentId)) ?? [];
	const index = siblings.findIndex((item) => Number(item.id) === Number(doc?.id));

	return index < 0 ? null : index + 1;
}

/**
 * The only last action of the tree that can be undone. An action becomes the record when it commits and
 * replaces the previous one; a draft that is discarded leaves the record as it was.
 */
export function createLastActionRecord(): LastActionRecord
{
	let lastToken = 0;
	let record: LastAction | null = null;

	return {
		begin(type: LastActionType, doc: Object): Recorder
		{
			lastToken++;
			let draft = {
				token: lastToken,
				type,
				documentId: Number(doc?.id),
				collectionId: Number(doc?.collectionId),
				parentId: toNullableId(doc?.parentId),
				position: null,
				title: String(doc?.title ?? ''),
				hasChildren: Boolean(doc?.hasChildren),
				withNested: true,
				liftedChildren: null,
				after: {
					collectionId: Number(doc?.collectionId),
					parentId: toNullableId(doc?.parentId),
				},
			};

			return {
				capture(extra: Object = {}): void
				{
					if (draft !== null)
					{
						draft = { ...draft, ...extra };
					}
				},
				commit(after: Object = {}): LastAction | null
				{
					if (draft === null)
					{
						return null;
					}

					record = { ...draft, after: { ...draft.after, ...after } };
					draft = null;

					return record;
				},
				discard(): void
				{
					draft = null;
				},
			};
		},

		current(): LastAction | null
		{
			return record;
		},

		take(token: number): LastAction | null
		{
			if (record === null || record.token !== token)
			{
				return null;
			}

			const taken = record;
			record = null;

			return taken;
		},

		clear(token: number): void
		{
			if (record !== null && record.token === token)
			{
				record = null;
			}
		},
	};
}

export function toNullableId(value: mixed): number | null
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : null;
}
