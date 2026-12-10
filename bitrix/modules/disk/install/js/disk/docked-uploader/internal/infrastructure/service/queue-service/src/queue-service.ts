import { ajax, Loc, Type } from 'main.core';

import { type ItemView, type MappedQueue, type QueueChange } from 'disk.docked-uploader.internal.model';
import { type ConflictPolicyValue } from 'disk.docked-uploader.internal.const.conflict-policy';

import { mapDtoToModel, mapItemDtoToModel, mapQueueChange } from './mappers';
import {
	type CreateItemDto,
	type FolderTreeDto,
	type FolderTreeResult,
	type ItemDto,
	type QueueChangeDto,
	type QueueDto,
	type QueueServiceError,
	type ReleaseRow,
	type RestoreResponse,
	type ServiceResult,
	type UpdateItemParams,
	type UpdateItemsResponseDto,
	type UpdateItemsRowResult,
} from './types';

const CONTROLLER = 'disk.dockeduploader.queue';
const UNKNOWN_ERROR_CODE = 'DISK_DOCKED_UNKNOWN';
// Where ajax.runAction posts a named action; spelled out here because a beacon builds its own
// request instead of going through it.
const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';

function normalizeError(response: unknown): QueueServiceError
{
	const errors = (response as { errors?: Array<{ code?: string; message?: string }> })?.errors;
	if (Type.isArrayFilled<{ code?: string; message?: string }>(errors))
	{
		const [first] = errors;

		return {
			code: Type.isStringFilled(first.code) ? first.code : UNKNOWN_ERROR_CODE,
			message: Type.isStringFilled(first.message) ? first.message : '',
		};
	}

	return { code: UNKNOWN_ERROR_CODE, message: '' };
}

async function runQueueAction<T>(action: string, data: Record<string, unknown> = {}): Promise<ServiceResult<T>>
{
	try
	{
		const response = await ajax.runAction(`${CONTROLLER}.${action}`, { data });

		return [null, (response.data as T)];
	}
	catch (response)
	{
		return [normalizeError(response), null];
	}
}

/**
 * Group of wrappers over the docked-uploader queue controller (API-01/02/04). HTTP
 * lives only here; each method returns a parsed [error, data] envelope so features
 * can route the domain error code (quota, duplicate_conflict, permission, ...)
 * without reimplementing its decode for display (displayStatus is ready in DTO-01).
 *
 * create / updateItem also unwrap the response envelope and map DTO -> model here
 * (ALG-F2: "the queue-service unpacks the envelope"): create returns the mapped
 * queue, updateItem the single mapped item with its terminal status.
 */
export const QueueService = {
	// API-02: all actionable queues of the user, regardless of the open folder.
	restore(): Promise<ServiceResult<RestoreResponse>>
	{
		return runQueueAction<RestoreResponse>('restore');
	},
	// API-01 create: response is a QueueDto ({ queueId, items: ItemDto[], ... }); the
	// items[] are the whole flat batch (nested leaves included), each echoing clientId.
	async create(items: CreateItemDto[], conflictPolicy?: ConflictPolicyValue): Promise<ServiceResult<MappedQueue>>
	{
		const [error, data] = await runQueueAction<QueueDto>('create', { items, conflictPolicy });
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null)
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, mapDtoToModel(data)];
	},
	// API-01 updateItem: response envelope is { item: ItemDto } with a terminal status,
	// plus the additive change tail (folder rows + queue actions the commit moved).
	async updateItem(params: UpdateItemParams): Promise<ServiceResult<{ item: ItemView; change: QueueChange }>>
	{
		const { itemId, ...fields } = params;
		const [error, data] = await runQueueAction<{ item: ItemDto } & QueueChangeDto>(
			'updateItem',
			{ itemId, ...fields },
		);
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null || !Type.isObjectLike(data.item))
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, { item: mapItemDtoToModel(data.item), change: mapQueueChange(data) }];
	},
	// API-01 updateItems (CONTRACT-API-06): the batched mutation surface. Every row passes
	// the exact guards of the single updateItem in request order; results answer in the
	// same order with item/error mutually exclusive (a lost CAS answers an item carrying
	// the actual row state, not an error), and ONE change tail covers the whole envelope.
	// The itemId echo of each row is carried through, with the request row as the
	// fallback should a malformed answer drop it.
	async updateItems(rows: UpdateItemParams[]): Promise<ServiceResult<{
		results: UpdateItemsRowResult[];
		change: QueueChange;
	}>>
	{
		const [error, data] = await runQueueAction<UpdateItemsResponseDto>('updateItems', { items: rows });
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null || !Array.isArray(data.results))
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		const answers = data.results;
		const results = rows.map((row, index): UpdateItemsRowResult => {
			const answer = answers[index] ?? {};
			const itemId = Type.isStringFilled(answer.itemId) ? answer.itemId : row.itemId;
			if (answer.item !== undefined && Type.isObjectLike(answer.item))
			{
				return { itemId, item: mapItemDtoToModel(answer.item), error: null };
			}

			const code = answer.error?.code;
			const message = answer.error?.message;

			return {
				itemId,
				item: null,
				error: {
					code: Type.isStringFilled(code) ? code : UNKNOWN_ERROR_CODE,
					message: Type.isStringFilled(message) ? message : '',
				},
			};
		});

		return [null, { results, change: mapQueueChange(data) }];
	},
	/**
	 * The release a closing page fires (API-01 updateItems with ownerAction release), sent
	 * through navigator.sendBeacon.
	 *
	 * ajax.runAction cannot carry it: a request started in `pagehide` is an ordinary
	 * asynchronous XHR, and the browser drops whatever it has not dispatched by the time the
	 * document goes - so the rows of a lost request keep the dead tab as their owner AND its
	 * transport status until the server's own 120 s heartbeat threshold. A beacon is handed to
	 * the browser, which sends it independently of the page. Nothing is read back: the store
	 * dies with the page, so there is nobody left to apply an answer.
	 *
	 * CSRF travels in the body rather than in the X-Bitrix-Csrf-Token header ajax.runAction
	 * sets - a beacon carries no headers of its own - which is the other form
	 * check_bitrix_sessid accepts (main/tools.php).
	 *
	 * A row carries its temp token when this tab holds one the server has not answered for yet:
	 * the server writes it under the owner and releasable-status guards BEFORE it reclassifies,
	 * so the element lands in uploaded_to_temp rather than being sent back for a file whose
	 * bytes are already in temp.
	 *
	 * Answers whether the browser TOOK the beacon: it refuses one that no longer fits the
	 * pending-beacon quota of the page, and the caller then falls back to the ordinary request.
	 */
	releaseItemsOnUnload(rows: ReleaseRow[], ownerClientId: string): boolean
	{
		if (rows.length === 0 || !Type.isFunction(navigator.sendBeacon))
		{
			return false;
		}

		const body = new URLSearchParams();
		body.set('sessid', Loc.getMessage('bitrix_sessid') ?? '');
		const siteId = Loc.getMessage('SITE_ID');
		if (Type.isStringFilled(siteId))
		{
			body.set('SITE_ID', siteId);
		}

		rows.forEach((row, index) => {
			body.set(`items[${index}][itemId]`, row.itemId);
			body.set(`items[${index}][ownerClientId]`, ownerClientId);
			body.set(`items[${index}][ownerAction]`, 'release');
			// Only where this tab really holds one: the beacon is measured against the pending
			// quota of the whole document, so a field on every row would buy weight for nothing.
			if (Type.isStringFilled(row.tempToken))
			{
				body.set(`items[${index}][tempToken]`, row.tempToken);
			}
		});

		return navigator.sendBeacon(`${AJAX_ENDPOINT}?action=${CONTROLLER}.updateItems`, body);
	},
	// API-01 cancel: response envelope is { queue: QueueDto } (the whole queue re-derived
	// server-side). itemId / queueId are the server string keys carried by the store.
	// itemIds (CONTRACT-API-06) is the batched form of the single-item branch, mutually
	// exclusive with itemId/queueId: every named element is closed with its own sub-tree by
	// the same cascade, and the answer stays ONE queue - a batch is single-queue by build.
	async cancel(
		target: { queueId?: string; itemId?: string; itemIds?: string[] },
	): Promise<ServiceResult<{ queue: MappedQueue }>>
	{
		const [error, data] = await runQueueAction<{ queue: QueueDto }>('cancel', { ...target });
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null || !Type.isObjectLike(data.queue))
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, { queue: mapDtoToModel(data.queue) }];
	},
	// API-01 dismiss: the confirmed close of the WHOLE widget, so the request carries no
	// target - the server applies it to every queue of the user (AC-075/086). Response
	// envelope is { ok: true }; the queues are then dropped from view.
	async dismiss(): Promise<ServiceResult<{ ok: boolean }>>
	{
		const [error, data] = await runQueueAction<{ ok?: boolean }>('dismiss');
		if (error !== null)
		{
			return [error, null];
		}

		return [null, { ok: (data as { ok?: boolean } | null)?.ok === true }];
	},
	// API-07 resume: restores ONE queue stopped for lack of space (AC-054/094). Response
	// envelope is { queue: QueueDto } - the same whole-queue answer cancel gives, since the
	// server re-derives the queue it moved. Domain refusals (DISK_DOCKED_QUEUE_NOT_FOUND /
	// _NOT_RESUMABLE) come through the ordinary error branch.
	async resume(target: { queueId: string }): Promise<ServiceResult<{ queue: MappedQueue }>>
	{
		const [error, data] = await runQueueAction<{ queue: QueueDto }>('resume', { ...target });
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null || !Type.isObjectLike(data.queue))
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, { queue: mapDtoToModel(data.queue) }];
	},
	// API-01 retry: response envelope is { items: ItemDto[] } - the requeued/terminal
	// items - plus the change tail. scope:failed is addressed by queueId (the retry-all
	// affordance belongs to one queue); without it the server spans every active queue.
	// itemIds (CONTRACT-API-06) is the batched form of the single-item branch, mutually
	// exclusive with itemId/scope; the answer keeps this very shape.
	async retry(
		target: { itemId?: string; scope?: string; queueId?: string; itemIds?: string[] } = {},
	): Promise<ServiceResult<{ items: ItemView[]; change: QueueChange }>>
	{
		const [error, data] = await runQueueAction<{ items?: ItemDto[] } & QueueChangeDto>('retry', { ...target });
		if (error !== null)
		{
			return [error, null];
		}

		const items = Array.isArray(data?.items) ? data.items.map(mapItemDtoToModel) : [];

		return [null, { items, change: mapQueueChange(data ?? {}) }];
	},
	// API-01 resolveConflict: response envelope is { item: ItemDto } (replace | cancel
	// outcome) plus the change tail. replace commits an edit, so the collected BizProc
	// parameters of the edit scenario (P3.T4/SC-012) ride the request when present; the
	// field is additive and omitted otherwise (cancel never carries it).
	async resolveConflict(
		itemId: string,
		action: string,
		bizProcParameters?: Record<string, unknown>,
	): Promise<ServiceResult<{ item: ItemView; change: QueueChange }>>
	{
		const [error, data] = await runQueueAction<{ item: ItemDto } & QueueChangeDto>(
			'resolveConflict',
			{ itemId, action, ...(bizProcParameters === undefined ? {} : { bizProcParameters }) },
		);
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null || !Type.isObjectLike(data.item))
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, { item: mapItemDtoToModel(data.item), change: mapQueueChange(data) }];
	},
	// API-04 createFolderTree: the synchronous branch answers the tree it built
	// (createdFolders, fileItemBindings, queueStatus) AND the server's verdict on the
	// branches it could not build - the failed leaves plus the same change tail an item
	// answer carries, mapped here by the very mappers updateItem uses. Callers chunk below
	// the node threshold (P2.T3), so the async stepperToken branch is not expected here; it
	// answers the verdict keys empty and is surfaced as-is if it ever appears.
	async createFolderTree(payload: {
		queueId: string;
		rootFolderId: number;
		folderItemId: string;
		relativePaths: string[];
		conflictPolicy?: ConflictPolicyValue;
	}): Promise<ServiceResult<FolderTreeResult>>
	{
		const [error, data] = await runQueueAction<FolderTreeDto>('createFolderTree', { ...payload });
		if (error !== null)
		{
			return [error, null];
		}

		if (data === null)
		{
			return [{ code: UNKNOWN_ERROR_CODE, message: '' }, null];
		}

		return [null, {
			createdFolders: Array.isArray(data.createdFolders) ? data.createdFolders : [],
			fileItemBindings: Array.isArray(data.fileItemBindings) ? data.fileItemBindings : [],
			queueStatus: Type.isStringFilled(data.queueStatus) ? data.queueStatus : null,
			queueDisplayStatus: Type.isStringFilled(data.queueDisplayStatus) ? data.queueDisplayStatus : null,
			stepperToken: data.stepperToken ?? null,
			failedItems: Array.isArray(data.failedItems) ? data.failedItems.map(mapItemDtoToModel) : [],
			change: mapQueueChange(data),
		}];
	},
};
