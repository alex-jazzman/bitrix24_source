import { Type, type JsonObject } from 'main.core';

import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { runAction, runActionWithResponse } from 'im.v2.lib.rest';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { isFileRefusal } from 'im.v2.lib.sticker';

import type { RunActionError, RunActionResult } from 'im.v2.lib.rest';
import type { ImModelStickerPackIdentifier, ImModelStickerIdentifier, ImModelStickerPack } from 'im.v2.model';
import type { RawSticker, RawStickerPack } from 'im.v2.provider.service.types';

/** A file to become a sticker; an animated one comes with the frame that represents it. */
export type StickerItem = {
	uuid: string,
	previewUuid: string | null,
};

type StickerPackLoadResponse = {
	packs: RawStickerPack[],
	stickers: RawSticker[],
	recentStickers?: RawSticker[],
	hasNextPage: boolean,
};

type CreatePackResponse = {
	pack: RawStickerPack,
	stickers: RawSticker[],
	uuids: Array<{
		id: number,
		packId: number,
		packType: string,
		uuid: string,
	}>,
};

type LoadPackResponse = { pack: RawStickerPack, stickers: RawSticker[] };

/** What the server saved and the refusals that came along with it. */
type SavedStickers = {
	data: CreatePackResponse,
	refusals: RunActionError[],
};

/**
 * What a save of the pack came to. The files the server took are in the pack whatever the rest of the
 * answer was - a refused name, a refused file beside them - and are named by their uuids, so the form
 * lets them go: sent a second time they would be refused as files nobody can find any more.
 */
export type PackSaveOutcome = {
	isSaved: boolean,
	refusals: RunActionError[],
	acceptedUuids: string[],
};

const PACKS_REQUEST_LIMIT = 10;

export class StickerService
{
	static instance: StickerService;

	#lastPackId: number | null = null;
	#lastPackType: string = '';
	#hasMore: boolean = true;

	static getInstance(): StickerService
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	async initFirstPage(): Promise
	{
		if (this.#lastPackId)
		{
			return Promise.resolve();
		}

		return this.#requestItems();
	}

	async loadNextPage(): Promise
	{
		if (!this.#hasMore)
		{
			return Promise.resolve();
		}

		return this.#requestItems();
	}

	// The answer loadNextPage short-circuits on, for callers that have to decide before asking. A consumer
	// that shows a loading state around the call needs it: otherwise it flashes the state for a request
	// that never happens.
	hasMorePages(): boolean
	{
		return this.#hasMore;
	}

	async loadPack({ id, type }: ImModelStickerPackIdentifier): Promise
	{
		const hasPack = Core.getStore().getters['stickers/packs/hasPack']({ id, type });
		if (hasPack)
		{
			return Promise.resolve();
		}

		const rawData: LoadPackResponse = await runAction(RestMethod.imV2StickerPackGet, {
			data: { id, type },
		}).catch((error) => {
			Logger.warn('StickerService: pack request error', error);
		});

		const { pack, stickers } = rawData;

		const packsPromise = Core.getStore().dispatch('stickers/packs/set', [pack]);
		const stickersPromise = Core.getStore().dispatch('stickers/set', stickers);

		return Promise.all([stickersPromise, packsPromise]);
	}

	async linkPack({ id, type }: ImModelStickerPackIdentifier): Promise
	{
		void Core.getStore().dispatch('stickers/packs/link', { id, type });
		await runAction(RestMethod.imV2StickerPackLink, {
			data: { id, type },
		}).catch((errors) => {
			const [firstError] = errors;
			Notifier.sticker.handleLimits(firstError);
			Logger.warn('StickerService: link pack error', errors);
			Notifier.sticker.onLinkPackError();
		});
	}

	/**
	 * The server saves the pack before it judges the files, so a pack that got none of them is
	 * removed instead of shown: an empty pack is not what the user asked to create.
	 */
	async createPack(
		{ items, type, name }: { items: StickerItem[], type: string, name: string },
	): Promise<PackSaveOutcome>
	{
		let saved: SavedStickers;
		try
		{
			saved = await this.#sendStickerItems(RestMethod.imV2StickerPackAdd, { items, type, name });
		}
		catch (errors)
		{
			return this.#refusedOutcome(errors);
		}

		const { data, refusals } = saved;
		if (!Type.isArrayFilled(data.stickers))
		{
			await this.deletePack({ id: data.pack.id, type: data.pack.type });

			return this.#refusedOutcome(refusals);
		}

		await this.#setPackWithStickers(data);
		// the newest pack comes first from the server, so a created one takes the head of the list
		void Core.getStore().dispatch('stickers/packs/prependSortOrder', [data.pack]);

		return { isSaved: true, refusals, acceptedUuids: this.#getAcceptedUuids(data) };
	}

	/**
	 * The new name is shown before the server has agreed to it, so a refusal has to take it back:
	 * left in the store it would outlive the refusal - the pack is read from the store once it is
	 * there, and the name of a pack is asked of the server again only by a new load of the page.
	 * The refusal is told here, where the reason is known, and passed on so the form learns the
	 * save did not go through.
	 */
	async renamePack({ id, type, name }: ImModelStickerPackIdentifier & {name: string}): Promise
	{
		const previousName = Core.getStore().getters['stickers/packs/getByIdentifier']({ id, type })?.name ?? '';

		void Core.getStore().dispatch('stickers/packs/rename', { id, type, name });

		try
		{
			await runAction(RestMethod.imV2StickerPackRename, {
				data: { id, type, name },
			});
		}
		catch (error)
		{
			void Core.getStore().dispatch('stickers/packs/rename', { id, type, name: previousName });

			const errors: RunActionError[] = Type.isArray(error) ? error : [];
			Notifier.sticker.onUploadErrors(errors);
			Logger.warn('StickerService: rename pack error', error);

			throw errors;
		}
	}

	async addStickers({ items, id, type }: { items: StickerItem[], id: number, type: string }): Promise<PackSaveOutcome>
	{
		let saved: SavedStickers;
		try
		{
			saved = await this.#sendStickerItems(RestMethod.imV2StickerAdd, { items, packId: id, packType: type });
		}
		catch (errors)
		{
			return this.#refusedOutcome(errors);
		}

		await this.#setPackWithStickers(saved.data);

		return { isSaved: true, refusals: saved.refusals, acceptedUuids: this.#getAcceptedUuids(saved.data) };
	}

	/**
	 * The files and the name go their own ways, and the answer is made of both: the files the server
	 * took are in the pack whatever became of the name, so they are named as accepted even when the
	 * pack as a whole was not updated - a refused rename must not swallow the outcome of the files,
	 * as the form shows the refusals at their tiles and lets the accepted ones go.
	 */
	async updatePack(
		{ items, id, type, name }: { items: StickerItem[], id: number, type: string, name: string },
	): Promise<PackSaveOutcome>
	{
		const renaming = this.#wasPackRenamed({ id, type, name })
			? this.renamePack({ id, type, name })
			: Promise.resolve();

		const [addition, renamed] = await Promise.allSettled([
			Type.isArrayFilled(items)
				? this.addStickers({ items, id, type })
				: Promise.resolve({ isSaved: true, refusals: [], acceptedUuids: [] }),
			renaming,
		]);

		const stickers: PackSaveOutcome = addition.status === 'fulfilled'
			? addition.value
			: this.#refusedOutcome(addition.reason);
		const renameRefusals: RunActionError[] = renamed.status === 'rejected' ? (renamed.reason ?? []) : [];

		return {
			isSaved: stickers.isSaved && renamed.status === 'fulfilled',
			refusals: [...stickers.refusals, ...renameRefusals],
			acceptedUuids: stickers.acceptedUuids,
		};
	}

	async deletePack({ id, type }: ImModelStickerPackIdentifier): Promise
	{
		void Core.getStore().dispatch('stickers/packs/delete', { id, type });
		void Core.getStore().dispatch('stickers/deleteByPack', { id, type });
		await runAction(RestMethod.imV2StickerPackDelete, {
			data: { id, type },
		}).catch((error) => {
			Logger.warn('StickerService: delete pack error', error);
		});
	}

	async unlinkPack({ id, type }: ImModelStickerPackIdentifier): Promise
	{
		void Core.getStore().dispatch('stickers/packs/unlink', { id, type });

		await runAction(RestMethod.imV2StickerPackUnlink, {
			data: { id, type },
		}).catch((error) => {
			Logger.warn('StickerService: unlink pack error', error);
		});
	}

	async clearRecent(): Promise
	{
		void Core.getStore().dispatch('stickers/recent/clear');
		await runAction(RestMethod.imV2StickerRecentDeleteAll, { data: {} }).catch((error) => {
			Logger.warn('StickerService: clear recent error', error);
		});
	}

	async removeFromRecent({ id, packType, packId }: ImModelStickerIdentifier): Promise
	{
		void Core.getStore().dispatch('stickers/recent/delete', { id, packType, packId });

		await runAction(RestMethod.imV2StickerRecentDelete, {
			data: { id, packId, packType },
		}).catch((error) => {
			Logger.warn('StickerService: remove sticker from recent error', error);
		});
	}

	async deleteStickerFromPack({ ids, packId, packType }: { ids: number[], packId: number, packType: string }): Promise
	{
		void Core.getStore().dispatch('stickers/delete', { ids, packType, packId });
		const remainingStickers = Core.getStore().getters['stickers/getByPack']({ id: packId, type: packType });
		if (!Type.isArrayFilled(remainingStickers))
		{
			void Core.getStore().dispatch('stickers/packs/delete', { id: packId, type: packType });
		}

		await runAction(RestMethod.imV2StickerDelete, {
			data: { ids, packId, packType },
		}).catch((error) => {
			Logger.warn('StickerService: remove sticker from pack error', error);
		});
	}

	/**
	 * Uploads are judged file by file, so the answer can carry the pack and refusals at once:
	 * the stickers the server took are kept, every refusal is handed to the caller - a refusal
	 * naming a file belongs at that file, and only the form there knows which file it is, down
	 * to the limits its kind is held to. What names no file is told about from here.
	 *
	 * @throws RunActionError[] when nothing was accepted
	 */
	async #sendStickerItems(action: string, requestData: JsonObject): Promise<SavedStickers>
	{
		const response: RunActionResult = await runActionWithResponse(action, { data: requestData })
			.catch((errorResponse: RunActionResult) => errorResponse);

		const errors: RunActionError[] = response.errors ?? [];
		if (errors.length > 0)
		{
			Notifier.sticker.onUploadErrors(errors.filter((error: RunActionError) => !isFileRefusal(error)));
			Logger.warn('StickerService: sticker upload error', action, errors);
		}

		const rawData: ?CreatePackResponse = response.data;
		if (!rawData?.pack)
		{
			throw errors;
		}

		return { data: rawData, refusals: errors };
	}

	// a refusal the request ended in names no accepted file: a pack that was not saved took none
	#refusedOutcome(errors: RunActionError[] | mixed): PackSaveOutcome
	{
		return { isSaved: false, refusals: Type.isArray(errors) ? errors : [], acceptedUuids: [] };
	}

	// the server names the upload every sticker it saved was made of
	#getAcceptedUuids({ uuids }: CreatePackResponse): string[]
	{
		return (uuids ?? [])
			.map(({ uuid }) => uuid)
			.filter((uuid: ?string) => Type.isStringFilled(uuid))
		;
	}

	#setPackWithStickers({ pack, stickers }: CreatePackResponse): Promise
	{
		const packsPromise = Core.getStore().dispatch('stickers/packs/set', [pack]);
		const stickersPromise = Core.getStore().dispatch('stickers/set', stickers);

		return Promise.all([packsPromise, stickersPromise]);
	}

	#getQueryParams(): { limit: number, id?: number, type?: string }
	{
		const params = { limit: PACKS_REQUEST_LIMIT };
		const isFirstPage = !this.#lastPackId && !this.#lastPackType;
		if (!isFirstPage)
		{
			params.id = this.#lastPackId;
			params.type = this.#lastPackType;
		}

		return params;
	}

	async #requestItems(): Promise<void>
	{
		const query = { data: this.#getQueryParams() };
		const isFirstPage = !this.#lastPackId && !this.#lastPackType;
		const method = isFirstPage ? RestMethod.imV2StickerPackLoad : RestMethod.imV2StickerPackTail;

		const rawData: StickerPackLoadResponse = await runAction(method, query).catch((error) => {
			Logger.warn('StickerService: page request error', error);
		});
		this.#handlePagination(rawData);
		this.#updateModels(rawData);
	}

	#handlePagination(response: StickerPackLoadResponse): void
	{
		this.#hasMore = response.hasNextPage;
		const lastPack = response.packs[response.packs.length - 1];
		if (lastPack)
		{
			this.#lastPackId = lastPack.id;
			this.#lastPackType = lastPack.type;
		}
	}

	#updateModels(response: StickerPackLoadResponse): void
	{
		const { packs, stickers, recentStickers = [] } = response;
		const packsPromise = Core.getStore().dispatch('stickers/packs/set', packs);
		const orderPromise = Core.getStore().dispatch('stickers/packs/addSortOrder', packs);
		const stickersPromise = Core.getStore().dispatch('stickers/set', stickers);
		const recentPromise = Core.getStore().dispatch('stickers/recent/set', recentStickers);

		return Promise.all([stickersPromise, packsPromise, orderPromise, recentPromise]);
	}

	#wasPackRenamed({ id, type, name }: ImModelStickerPackIdentifier & {name: string}): boolean
	{
		const pack: ?ImModelStickerPack = Core.getStore().getters['stickers/packs/getByIdentifier']({ id, type });
		if (!pack)
		{
			return false;
		}

		return pack.name !== name;
	}
}
