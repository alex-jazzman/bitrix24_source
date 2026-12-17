/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/api
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/api', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { createPromiseWithResolvers } = require('im/messenger/lib/utils');
	const { runAction, runActionWithResponse } = require('im/messenger/lib/rest');

	/**
	 * @class StickerApiService
	 */
	class StickerApiService
	{
		/**
		 * @param {number} limit
		 * @return {Promise<StickerPackLoadResult>}
		 */
		async loadInitialStickers(limit = 10)
		{
			return runAction(RestMethod.imV2StickerPackLoad, {
				data: { limit },
			});
		}

		/**
		 * @param {StickerPackId} id
		 * @param {StickerPackType} type
		 * @return {Promise<StickerPackGetResult>}
		 */
		async loadStickerPack(id, type)
		{
			return runAction(RestMethod.imV2StickerPackGet, {
				data: { id, type },
			});
		}

		/**
		 * @param {StickerPackId} id
		 * @param {StickerPackType} type
		 * @param {number} limit
		 * @return {Promise<StickerPackTailResult>}
		 */
		async loadNextPage(id, type, limit)
		{
			return runAction(RestMethod.imV2StickerPackTail, {
				data: { id, type, limit },
			});
		}

		async deleteRecentSticker(stickerId, packId, packType)
		{
			return runAction(RestMethod.imV2StickerRecentDelete, {
				data: { id: stickerId, packId, packType },
			});
		}

		async deleteAllRecentStickers()
		{
			return runAction(RestMethod.imV2StickerRecentDeleteAll, { data: {} });
		}

		/**
		 * @param {string} title
		 * @param {Array<StickerUploadItem>} items
		 * @param {StickerPackType} [packType]
		 * @return {Promise<StickerUploadOutcome>}
		 */
		async createPack(title, items, packType = 'custom')
		{
			return this.#sendItems(RestMethod.imV2StickerPackAdd, {
				name: title,
				type: packType,
				items,
			});
		}

		async linkPack(packId, packType)
		{
			return runAction(RestMethod.imV2StickerPackLink, {
				data: { id: packId, type: packType },
			});
		}

		async deletePack(packId, packType)
		{
			return runAction(RestMethod.imV2StickerPackDelete, {
				data: { id: packId, type: packType },
			});
		}

		async unlinkPack(packId, packType)
		{
			return runAction(RestMethod.imV2StickerPackUnlink, {
				data: { id: packId, type: packType },
			});
		}

		async renamePack(packId, packType, name)
		{
			return runAction(RestMethod.imV2StickerPackRename, {
				data: { id: packId, type: packType, name },
			});
		}

		async deleteSticker(stickerId, packId, packType)
		{
			return runAction(RestMethod.imV2StickerDelete, {
				data: { ids: [stickerId], packId, packType },
			});
		}

		async deleteStickers(stickers, packId, packType)
		{
			return runAction(RestMethod.imV2StickerDelete, {
				data: { ids: stickers, packId, packType },
			});
		}

		async changePack(pack, changedFields)
		{
			const requestData = [];

			if (!Type.isNil(changedFields.title))
			{
				requestData.push({
					method: RestMethod.imV2StickerPackRename,
					params: {
						id: pack.id,
						type: pack.type,
						name: changedFields.title,
					},
				});
			}

			if (!Type.isNil(changedFields.deletedStickers))
			{
				requestData.push({
					method: RestMethod.imV2StickerDelete,
					params: {
						packId: pack.id,
						packType: pack.type,
						ids: changedFields.deletedStickers,
					},
				});
			}

			requestData.push({
				method: RestMethod.imV2StickerPackGet,
				params: {
					id: pack.id,
					type: pack.type,
				},
			});

			const { promise, resolve } = createPromiseWithResolvers();
			BX.rest.callBatch(requestData, (result) => {
				const data = {};
				for (const ajaxResult of result)
				{
					if (ajaxResult.query.method === RestMethod.imV2StickerPackRename)
					{
						data.rename = {
							error: ajaxResult.error(),
							data: {
								packId: pack.id,
								packType: pack.type,
								name: changedFields.title,
							},
						};
					}

					if (ajaxResult.query.method === RestMethod.imV2StickerDelete)
					{
						const error = ajaxResult.error();

						data.deleteStickers = {
							error,
							data: {
								packId: pack.id,
								packType: pack.type,
								// the removal answers with the stickers it did take, and a refused
								// one took none of them: the pack still holds every one it was asked about
								ids: Type.isNil(error) ? changedFields.deletedStickers : [],
							},
						};
					}
				}

				resolve(data);
			});

			return promise;
		}

		/**
		 * @param {StickerPackId} packId
		 * @param {StickerPackType} packType
		 * @param {Array<StickerUploadItem>} items
		 * @return {Promise<StickerUploadOutcome>}
		 */
		async addStickers(packId, packType, items)
		{
			return this.#sendItems(RestMethod.imV2StickerAdd, { items, packId, packType });
		}

		/**
		 * Uploads are judged file by file, so the answer can carry the pack and the refusals at
		 * once - and the transport brings such an answer rejected. The data the server did accept
		 * is kept either way, and every refusal goes to the caller.
		 *
		 * Only an answer that did judge the files is read as one: it names its verdicts, and a
		 * request that never reached a verdict - a broken connection, an exception, an answer of an
		 * unforeseen shape - names none. Such a failure stays a failure and is passed on to the
		 * caller, because an outcome carrying neither a pack nor a single reason leaves the form
		 * with nothing to show for a save that did not happen.
		 *
		 * The items are kept out of the device log: every one of them carries the signed upload
		 * tokens of a file and of its frame.
		 *
		 * @param {string} action
		 * @param {object} data
		 * @return {Promise<StickerUploadOutcome>}
		 */
		async #sendItems(action, data)
		{
			const response = await runActionWithResponse(action, { data }, { maskDataKeysInLog: ['items'] })
				.catch((refusedResponse) => {
					if (!Type.isArrayFilled(refusedResponse?.errors))
					{
						throw refusedResponse;
					}

					return refusedResponse;
				})
			;

			return {
				data: response?.data ?? null,
				refusals: response?.errors ?? [],
			};
		}
	}

	module.exports = { StickerApiService };
});
