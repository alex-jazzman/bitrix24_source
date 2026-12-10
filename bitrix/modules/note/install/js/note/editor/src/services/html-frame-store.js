import { Type } from 'main.core';
import { reactive } from 'ui.vue3';

import { getDocumentService } from '../application/document-service';
import { DESCRIPTION_OWNER_ID } from './disk-attachment-store';

/**
 * The addresses of the frames the HTML files are shown in: the sandbox of Disk over a hidden mirror of
 * the file (C2). Not part of the document - an address is made per file and per reader, so it is asked for
 * on every open and kept here, outside the shared model.
 *
 * Asked for in batches: every block asks within one frame and the requests of that frame go out together,
 * at most two hundred ids each. Keyed by document as well as file - the same file in another document is
 * another question; the description of a knowledge base is the owner DESCRIPTION_OWNER_ID.
 */

export type HtmlFrameStatus = 'loading' | 'ready' | 'unavailable' | 'too_large' | 'not_html';
export type HtmlFrameEntry = { status: HtmlFrameStatus, url: string | null };

export const HTML_FRAME_BATCH_LIMIT = 200;
// A mirror the server did not get to make yet is asked for again at once; past this many such answers in
// a row for one file it is not going to be made.
export const HTML_FRAME_DEFERRED_LIMIT = 10;

export const FRAME_URL_PATH = '/bitrix/services/main/ajax.php';
const DEFERRED_REASON = 'deferred';
const FINAL_REASONS: Set<string> = new Set(['too_large', 'not_html', 'unavailable']);

const LOADING: HtmlFrameEntry = Object.freeze({ status: 'loading', url: null });

function keyOf(documentId: number, fileId: number): string
{
	return `${documentId}:${fileId}`;
}

function isOwnerId(documentId: mixed): boolean
{
	return Number.isInteger(documentId) && documentId >= 0;
}

function isFileId(fileId: mixed): boolean
{
	return Number.isInteger(fileId) && fileId > 0;
}

function currentOrigin(): string
{
	return globalThis.location?.origin ?? '';
}

// Only the Disk HTML viewer address may be loaded inside the wrapper.
export function isAllowedFrameUrl(url: mixed, origin: string = currentOrigin()): boolean
{
	if (!Type.isStringFilled(url) || !Type.isStringFilled(origin))
	{
		return false;
	}

	let parsed = null;
	try
	{
		parsed = new URL(url, origin);
	}
	catch
	{
		return false;
	}

	return parsed.origin === origin
		&& parsed.pathname === FRAME_URL_PATH
		&& !parsed.href.includes('#')
		&& isFrameQuery(parsed.searchParams)
	;
}

function isFrameQuery(query: URLSearchParams): boolean
{
	const names = [...query.keys()];

	return names.length === (query.has('SITE_ID') ? 3 : 2)
		&& new Set(names).size === names.length
		&& query.get('action') === 'disk.attachedObject.showHtml'
		&& /^[1-9]\d{0,18}(?![\s\S])/.test(query.get('attachedObjectId') ?? '')
		&& (!query.has('SITE_ID') || /^[A-Za-z0-9_]{2}(?![\s\S])/.test(query.get('SITE_ID')))
	;
}

export class HtmlFrameStore
{
	#entries: Map<string, HtmlFrameEntry> = reactive(new Map());
	// Ids waiting for the next batch, per owner, in the order they were asked for: the server makes mirrors
	// in that order, and the blocks nearest to the view ask first.
	#pending: Map<number, Set<number>> = new Map();
	#deferredCounts: Map<string, number> = new Map();
	#flushScheduled: boolean = false;
	#getService: () => Object;
	#schedule: (callback: () => void) => void;
	#getOrigin: () => string;

	constructor({
		getService = getDocumentService,
		schedule = (callback) => requestAnimationFrame(callback),
		getOrigin = currentOrigin,
	}: {
		getService?: () => Object,
		schedule?: (callback: () => void) => void,
		getOrigin?: () => string,
	} = {})
	{
		this.#getService = getService;
		this.#schedule = schedule;
		this.#getOrigin = getOrigin;
	}

	/**
	 * What is known about the frame of one file. Reactive: a component reading it is redrawn when the
	 * answer comes. A file never asked about reads as loading.
	 */
	get(documentId: number, fileId: number): HtmlFrameEntry
	{
		if (!isOwnerId(documentId) || !isFileId(fileId))
		{
			return LOADING;
		}

		return this.#entries.get(keyOf(documentId, fileId)) ?? LOADING;
	}

	// A newly mounted block must resolve its mirror again; in-flight requests still belong to its batch.
	invalidateReady(documentId: number, fileId: number): void
	{
		const key = keyOf(documentId, fileId);
		if (this.#entries.get(key)?.status === 'ready')
		{
			this.#entries.delete(key);
		}
	}

	/**
	 * Asks for the frame of one file. A file already asked about is not asked again, except an unavailable
	 * one: that is never retried by itself, only when its block is mounted anew and asks again.
	 */
	request(documentId: number, fileId: number): void
	{
		if (!isOwnerId(documentId) || !isFileId(fileId))
		{
			return;
		}

		const key = keyOf(documentId, fileId);
		const entry = this.#entries.get(key);
		if (entry && entry.status !== 'unavailable')
		{
			return;
		}

		this.#entries.set(key, LOADING);
		this.#deferredCounts.delete(key);
		this.#enqueue(documentId, fileId);
	}

	#enqueue(documentId: number, fileId: number): void
	{
		let ids = this.#pending.get(documentId);
		if (!ids)
		{
			ids = new Set();
			this.#pending.set(documentId, ids);
		}
		ids.add(fileId);

		if (!this.#flushScheduled)
		{
			this.#flushScheduled = true;
			this.#schedule(() => this.#flush());
		}
	}

	#flush(): void
	{
		this.#flushScheduled = false;
		const pending = [...this.#pending.entries()];
		this.#pending.clear();

		for (const [documentId, ids] of pending)
		{
			const all = [...ids];
			for (let start = 0; start < all.length; start += HTML_FRAME_BATCH_LIMIT)
			{
				void this.#send(documentId, all.slice(start, start + HTML_FRAME_BATCH_LIMIT));
			}
		}
	}

	async #send(documentId: number, fileIds: number[]): Promise<void>
	{
		let answer = null;
		try
		{
			const service = this.#getService();
			answer = documentId === DESCRIPTION_OWNER_ID
				? await service.resolveDescriptionHtmlFrames(fileIds)
				: await service.resolveHtmlFrames(documentId, fileIds)
			;
		}
		catch
		{
			answer = null;
		}

		this.#apply(documentId, fileIds, answer);
	}

	#apply(documentId: number, fileIds: number[], answer: mixed): void
	{
		const asked = new Set(fileIds);
		const settled = new Set();
		// The first word about an id asked in this batch counts; anything else in the answer is ignored.
		const takeFirst = (items: mixed): Object[] => (Array.isArray(items) ? items : []).filter((item) => {
			const fileId = Number(item?.fileId);
			if (!asked.has(fileId) || settled.has(fileId))
			{
				return false;
			}
			settled.add(fileId);

			return true;
		});
		const origin = this.#getOrigin();

		for (const { fileId, url } of takeFirst(answer?.frames))
		{
			this.#settle(documentId, Number(fileId), isAllowedFrameUrl(url, origin)
				? { status: 'ready', url }
				: { status: 'unavailable', url: null });
		}

		for (const { fileId, reason } of takeFirst(answer?.failed))
		{
			this.#fail(documentId, Number(fileId), reason);
		}

		// An id the answer is silent about - a lost request among them - is not going to be shown.
		for (const fileId of fileIds)
		{
			if (!settled.has(fileId))
			{
				this.#settle(documentId, fileId, { status: 'unavailable', url: null });
			}
		}
	}

	#fail(documentId: number, fileId: number, reason: mixed): void
	{
		if (reason !== DEFERRED_REASON)
		{
			const status = FINAL_REASONS.has(reason) ? reason : 'unavailable';
			this.#settle(documentId, fileId, { status, url: null });

			return;
		}

		const key = keyOf(documentId, fileId);
		const count = (this.#deferredCounts.get(key) ?? 0) + 1;
		if (count > HTML_FRAME_DEFERRED_LIMIT)
		{
			this.#settle(documentId, fileId, { status: 'unavailable', url: null });

			return;
		}

		this.#deferredCounts.set(key, count);
		this.#enqueue(documentId, fileId);
	}

	#settle(documentId: number, fileId: number, entry: HtmlFrameEntry): void
	{
		const key = keyOf(documentId, fileId);
		this.#deferredCounts.delete(key);
		this.#entries.set(key, Object.freeze(entry));
	}
}

let currentStore: HtmlFrameStore | null = null;

/** The one store of the page: blocks of every editor ask through it, so one frame makes one batch. */
export function getHtmlFrameStore(): HtmlFrameStore
{
	currentStore ??= new HtmlFrameStore();

	return currentStore;
}

/** Test seam: a test puts in a store of its own, null brings the default back. */
export function setHtmlFrameStore(store: HtmlFrameStore | null): void
{
	currentStore = store;
}
