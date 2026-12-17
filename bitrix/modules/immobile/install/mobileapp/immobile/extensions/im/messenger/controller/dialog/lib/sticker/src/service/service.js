/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/service
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/service', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { StickerHelper } = require('im/messenger/lib/helper');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const {
		ANIMATED_STICKER_CONTAINER,
		DEVICE_WIDTH,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { StickerApiService } = require('im/messenger/controller/dialog/lib/sticker/src/service/api');
	const { StickerFactory } = require('im/messenger/controller/dialog/lib/sticker/src/service/factory');
	const { StickerModelService } = require('im/messenger/controller/dialog/lib/sticker/src/service/model');
	const { StickerFilePreparer } = require('im/messenger/controller/dialog/lib/sticker/src/service/preparer');
	const { StickerNavigationUtils } = require('im/messenger/controller/dialog/lib/sticker/src/utils/navigation');
	const { StickerRefusalText } = require('im/messenger/controller/dialog/lib/sticker/src/utils/refusal');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerService');

	/** The code of a refusal that came with no code of its own: it is told by the common phrase. */
	const UNKNOWN_REFUSAL_CODE = 'UNKNOWN';

	/**
	 * The uploader names a file by a signed token, while the server answers with the guid alone -
	 * the part of that token before the dot. A token without a signature stays as it is.
	 *
	 * @param {?string} serverFileId
	 * @return {?string}
	 */
	function getFileGuid(serverFileId)
	{
		return Type.isStringFilled(serverFileId) ? serverFileId.split('.')[0] : null;
	}

	/**
	 * The files of the form by the guid the server names them with. A file without an id of the
	 * uploader is nameable by no refusal.
	 *
	 * @param {Array<UploadingStickerData>} stickers
	 * @return {Map<string, UploadingStickerData>}
	 */
	function mapStickersByFileGuid(stickers)
	{
		return new Map(
			stickers
				.filter((sticker) => Type.isStringFilled(sticker.serverFileId))
				.map((sticker) => [getFileGuid(sticker.serverFileId), sticker]),
		);
	}

	/**
	 * @class StickerService
	 */
	class StickerService
	{
		/** @type {StickerModelService} */
		#modelService;
		/** @type {StickerApiService} */
		#apiService;
		/** @type {StickerFilePreparer} */
		#filePreparer;
		#messageSender;

		/**
		 * The form knows whether this build can make an animated sticker - it draws its tiles by
		 * the same answer - and hands it over instead of asking again: reading the gate is a walk
		 * over the features the server sent.
		 *
		 * @param {{dialogLocator: object, isAnimationAvailable?: boolean}} params
		 */
		constructor({ dialogLocator, isAnimationAvailable })
		{
			const store = serviceLocator.get('core').getStore();

			this.#modelService = new StickerModelService(store);
			this.#apiService = new StickerApiService();
			this.#filePreparer = new StickerFilePreparer({
				isAnimationAvailable: isAnimationAvailable ?? Feature.isAnimatedStickerUploadAvailable,
			});
			this.#messageSender = dialogLocator.get('message-sender');
		}

		/**
		 * Refusals that name a file belong to that file: the uuid of a refusal is the id the
		 * uploader gave the sticker itself, never the one of its frame. A refusal about the pack
		 * as a whole names no file and belongs to none. The code comes back read against the file
		 * it was matched with, so the reason quotes the limits of that very kind of file.
		 *
		 * @param {Array<StickerRefusal>} refusals
		 * @param {Array<UploadingStickerData>} stickers
		 * @return {Array<{sticker: UploadingStickerData, code: string}>} in the order of the refusals
		 */
		static matchRefusals(refusals, stickers)
		{
			const stickerByUuid = mapStickersByFileGuid(stickers);

			const matched = new Map();
			refusals.forEach((refusal) => {
				const sticker = stickerByUuid.get(refusal?.customData?.uuid);
				if (!Type.isNil(sticker) && !matched.has(sticker.stickerId))
				{
					matched.set(sticker.stickerId, {
						sticker,
						code: StickerRefusalText.readForFile(refusal?.code, sticker),
					});
				}
			});

			return [...matched.values()];
		}

		/**
		 * The same refusals, each read against the file it names - the shape the notification is
		 * told from, where a refusal belonging to no file of the form is told as well.
		 *
		 * @param {Array<StickerRefusal>} refusals
		 * @param {Array<UploadingStickerData>} stickers
		 * @return {Array<StickerRefusal>} in the order of the refusals
		 */
		static readRefusals(refusals, stickers)
		{
			const stickerByUuid = mapStickersByFileGuid(stickers);

			return refusals.map((refusal) => ({
				...refusal,
				code: StickerRefusalText.readForFile(refusal?.code, stickerByUuid.get(refusal?.customData?.uuid)),
			}));
		}

		/**
		 * The still picture of a picked file, read by the rule every surface of a pack follows: an
		 * animated file is shown by its frame, and a file whose frame was not extracted has no
		 * still picture at all - its own address points at a video, which no image surface draws.
		 *
		 * @param {?UploadingStickerData} sticker
		 * @return {?string}
		 */
		static getStillUrl(sticker)
		{
			return StickerHelper.getStillUri({
				// a picked file names its format by a flag, a sticker of a pack by its type
				type: sticker?.isAnimated ? ANIMATED_STICKER_CONTAINER : null,
				uri: sticker?.localUrl,
				previewUri: sticker?.previewLocalUrl,
			});
		}

		isCurrentPacksLoaded()
		{
			return this.#modelService.isCurrentPacksLoaded();
		}

		/**
		 * @param {StickerPackId} packId
		 * @param {StickerPackType} packType
		 * @return {Boolean}
		 */
		isPackLoaded(packId, packType)
		{
			return this.#modelService.isPackLoaded(packId, packType);
		}

		/**
		 * @param {StickerPackId} packId
		 * @param {StickerPackType} packType
		 * @return {StickerPackState}
		 */
		getPack(packId, packType)
		{
			return this.#modelService.getPack(packId, packType);
		}

		getPackStickers(packId, packType)
		{
			return this.#modelService.getPackStickers(packId, packType);
		}

		/**
		 * @return {{recentStickers: Array<StickerState>, packs: Array<PackWithStickers>, hasNextPage: boolean}}
		 */
		getCurrentStickers()
		{
			return this.#modelService.getAllStickers();
		}

		async loadInitialStickers()
		{
			const limit = StickerNavigationUtils.calculatePackPageSize(DEVICE_WIDTH);
			const result = await this.#apiService.loadInitialStickers(limit);
			logger.log('loadInitialStickers', result);

			await this.#modelService.setState(result);

			return this.getCurrentStickers();
		}

		/**
		 * @param {{id: StickerPackId, type: StickerPackType}} pack
		 * @return {Promise<{packs: Array<PackWithStickers>, hasNextPage: boolean}>}
		 */
		async loadNextPage({ id, type })
		{
			const limit = StickerNavigationUtils.calculatePackPageSize(DEVICE_WIDTH);

			const apiResult = await this.#apiService.loadNextPage(id, type, limit);

			const storeResult = await this.#modelService.setPage(apiResult);

			return {
				packs: storeResult.packs.filter((pack) => pack.pack.id !== id || pack.pack.type !== type),
				hasNextPage: storeResult.hasNextPage,
			};
		}

		/**
		 * @param {StickerPackId} packId
		 * @param {StickerPackType} packType
		 * @return {Promise<PackWithStickers>}
		 */
		async loadStickerPack(packId, packType)
		{
			const result = await this.#apiService.loadStickerPack(packId, packType);

			await this.#modelService.setPack(result);

			return {
				pack: this.#modelService.getPack(packId, packType),
				stickers: this.#modelService.getPackStickers(packId, packType),
			};
		}

		/**
		 * @param {{stickerId: number, packId: StickerPackId, packType: StickerPackType, uri: string}} stickerParams
		 * @return {Promise<void>}
		 */
		async sendSticker(stickerParams)
		{
			logger.log('sendSticker', stickerParams);
			const stickerData = this.#modelService.getStickerData({
				id: stickerParams.stickerId,
				packId: stickerParams.packId,
				packType: stickerParams.packType,
			});

			if (Type.isNil(stickerData))
			{
				logger.warn('Sticker not found for sending', stickerParams);

				return;
			}

			this.#modelService.addRecentSticker(stickerData)
				.catch((error) => {
					logger.error('sendSticker local error', error);
				});

			await this.#messageSender.sendStickerMessage(stickerData);
		}

		/**
		 * Turns picked files into upload data: every file is recognized first and then judged by
		 * the rules of its kind. Every picked file comes back, the refused ones carrying the reason
		 * instead of a file to upload - a file that silently disappears from the form is a file
		 * nobody can ask about.
		 *
		 * @param {Array<DeviceFile>} files
		 * @return {Promise<Array<UploadingStickerData>>} in the order the files were picked
		 */
		async prepareStickers(files)
		{
			const prepared = await this.#filePreparer.prepareList(files);

			return StickerFactory.createUploadDataList(prepared);
		}

		/**
		 * @param {string} title
		 * @param {Array<StickerUploadItem>} items
		 * @return {Promise<StickerSaveResult>}
		 */
		async createPack(title, items)
		{
			const point = new PerfPoint('sticker-create-pack', `${items.length} stickers`).start();

			try
			{
				const { data, refusals } = await this.#apiService.createPack(title, items);
				logger.log('createPack', data, refusals);

				if (Type.isNil(data?.pack))
				{
					return { isSaved: false, refusals };
				}

				// a pack the server took no file into is no pack: it would hold a place of the user
				// and give nothing to manage, so it leaves at once and the answer is a refusal
				if (!Type.isArrayFilled(data.stickers))
				{
					await this.#apiService.deletePack(data.pack.id, data.pack.type)
						.catch((error) => logger.error('createPack: empty pack is not deleted', error));

					return { isSaved: false, refusals };
				}

				await this.#modelService.createPack(data);

				return { isSaved: true, refusals };
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @param {StickerPackState} pack
		 * @param {{
		 *     title?: string,
		 *     addedStickers?: Array<StickerUploadItem>,
		 *     deletedStickers?: Array<number>,
		 * }} changedFields
		 * @return {Promise<StickerSaveResult & {isFullyApplied: boolean, rename?: object, deleteStickers?: object}>}
		 */
		async changePack(pack, changedFields)
		{
			const point = new PerfPoint('sticker-change-pack', `pack ${pack.id}`).start();

			try
			{
				const { addedStickers, deletedStickers, ...packFields } = changedFields;

				// the removals go first: the room they free is the room the additions take, so a full
				// pack swaps a sticker in one press. The last sticker of the pack waits though: a pack
				// left with no sticker is deleted by the server, and the additions would find no pack
				// to join
				const removal = this.#splitRemoval(pack, deletedStickers);
				const result = await this.#changePackFields(pack, { ...packFields, deletedStickers: removal.now });

				// the batch has answered by now, and what it applied stays applied whatever becomes of
				// the files: a failure of the addition is read as its refusal, so the applied parts
				// reach the store and the form the way an answer does instead of being lost with it
				const { stickers, ...addition } = await this.#addStickers(pack, addedStickers)
					.catch((failure) => StickerService.#readAdditionFailure(failure));
				if (Type.isArrayFilled(stickers))
				{
					// the model service takes added stickers in the shape the batch used to bring them
					result.addStickers = { error: null, data: { stickers } };
				}

				// the sticker held back leaves for the files that take its place, and only for them: asked
				// for alone, it would empty the pack and the server would answer by deleting the pack
				if (!Type.isNil(removal.last) && Type.isArrayFilled(addedStickers))
				{
					result.deleteStickers = await this.#deleteLastSticker(pack, result.deleteStickers, removal.last, addition);
				}

				await this.#modelService.changePack(result);

				return {
					...result,
					...addition,
					// a change the server took in part is a change: the applied parts are not sent again
					isSaved: addition.isSaved || StickerService.#hasAppliedPart(result),
					isFullyApplied: StickerService.isChangeFullyApplied(result, addition),
				};
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * Tells the removals that can go as they are from the one that has to wait: when the removals
		 * name every sticker of the pack, the last of them stays behind. A pack asked to part with its
		 * every sticker is deleted whole by the server, so the last one waits whatever the removals came
		 * with - for the files that take its place, and, when they were never asked for or the pack took
		 * none of them, for a press that brings some.
		 *
		 * @param {StickerPackState} pack
		 * @param {Array<number>} [deletedStickers]
		 * @return {{now: Array<number> | undefined, last: number | null}}
		 */
		#splitRemoval(pack, deletedStickers)
		{
			if (!Type.isArrayFilled(deletedStickers))
			{
				return { now: deletedStickers, last: null };
			}

			const packStickerIds = this.#modelService.getPackStickers(pack.id, pack.type).map((sticker) => sticker.id);
			const removesEveryOne = Type.isArrayFilled(packStickerIds)
				&& packStickerIds.every((stickerId) => deletedStickers.includes(stickerId))
			;
			if (!removesEveryOne)
			{
				return { now: deletedStickers, last: null };
			}

			const last = packStickerIds.at(-1);
			const now = deletedStickers.filter((stickerId) => stickerId !== last);

			return { now: Type.isArrayFilled(now) ? now : undefined, last };
		}

		/**
		 * The batch of the fields: the name and the removals. Nothing to change on the pack itself
		 * is nothing to ask the server about.
		 *
		 * @param {StickerPackState} pack
		 * @param {{title?: string, deletedStickers?: Array<number>}} packFields
		 * @return {Promise<{rename?: object, deleteStickers?: object}>}
		 */
		async #changePackFields(pack, packFields)
		{
			if (Type.isNil(packFields.title) && !Type.isArrayFilled(packFields.deletedStickers))
			{
				return {};
			}

			return this.#apiService.changePack(pack, packFields);
		}

		/**
		 * The last sticker of the pack leaves once the additions are in, and is asked about only when
		 * they were asked for. Additions the server took none of leave the pack as it was, and the
		 * sticker stays pending on the form: the removal answers with the stickers it did remove, so
		 * the form keeps the rest for the next press.
		 *
		 * @param {StickerPackState} pack
		 * @param {?{error: ?object, data: {ids: Array<number>}}} removal outcome of the removals that went first
		 * @param {number} stickerId
		 * @param {StickerSaveResult} addition
		 * @return {Promise<{error: ?object, data: {packId: StickerPackId, packType: StickerPackType, ids: Array<number>}}>}
		 */
		async #deleteLastSticker(pack, removal, stickerId, addition)
		{
			const removedIds = StickerModelService.isChangePartApplied(removal) ? (removal.data?.ids ?? []) : [];
			const part = {
				error: removal?.error ?? null,
				data: { packId: pack.id, packType: pack.type, ids: removedIds },
			};

			if (!addition.isSaved)
			{
				return part;
			}

			const error = await this.#apiService.deleteStickers([stickerId], pack.id, pack.type)
				.then(() => null, (response) => response ?? { code: UNKNOWN_REFUSAL_CODE })
			;
			if (Type.isNil(error))
			{
				part.data.ids = [...removedIds, stickerId];
			}

			return { ...part, error: part.error ?? error };
		}

		/**
		 * Parts of the change that were asked for by the batch: added stickers go their own way and
		 * are answered for by the addition itself.
		 *
		 * @param {{rename?: {error: ?object}, deleteStickers?: {error: ?object}}} result
		 * @return {boolean}
		 */
		static #hasAppliedPart(result)
		{
			return [result.rename, result.deleteStickers]
				.some((part) => StickerModelService.isChangePartApplied(part))
			;
		}

		/**
		 * The change went through whole. Only such a change lets the form go: a part the server
		 * refused keeps the form with its reason and with the name typed into it, while the parts
		 * that were applied are already off the form and are never sent a second time. A part
		 * nobody asked for is absent from the answer of the batch and refuses nothing.
		 *
		 * @param {{rename?: {error: ?object}, deleteStickers?: {error: ?object}}} result
		 * @param {StickerSaveResult} addition outcome of the files the pack was asked to take
		 * @return {boolean}
		 */
		static isChangeFullyApplied(result, addition)
		{
			if (!addition.isSaved || Type.isArrayFilled(addition.refusals))
			{
				return false;
			}

			return [result.rename, result.deleteStickers]
				.filter((part) => !Type.isNil(part))
				.every((part) => StickerModelService.isChangePartApplied(part))
			;
		}

		/**
		 * An addition that reached no verdict - a broken connection, an exception, an answer of an
		 * unforeseen shape - is refused whole, by a reason naming no file: the files stay on the form
		 * for the next press, and the form is told the save did not happen rather than left silent.
		 *
		 * @param {?{code?: string, message?: string}} failure
		 * @return {StickerSaveResult & {stickers: Array<StickerState>}}
		 */
		static #readAdditionFailure(failure)
		{
			logger.error('addStickers failure', failure);

			return {
				isSaved: false,
				refusals: [{ code: failure?.code ?? UNKNOWN_REFUSAL_CODE, message: failure?.message }],
				stickers: [],
			};
		}

		/**
		 * Added stickers go through the direct action rather than the batch: only it carries the
		 * frame of an animated sticker and names the file behind every refusal.
		 *
		 * @param {StickerPackState} pack
		 * @param {Array<StickerUploadItem>} [items]
		 * @return {Promise<StickerSaveResult & {stickers: Array<StickerState>}>}
		 */
		async #addStickers(pack, items)
		{
			if (!Type.isArrayFilled(items))
			{
				return { isSaved: true, refusals: [], stickers: [] };
			}

			const point = new PerfPoint('sticker-add-stickers', `${items.length} stickers`).start();

			try
			{
				const { data, refusals } = await this.#apiService.addStickers(pack.id, pack.type, items);
				logger.log('addStickers', data, refusals);

				return {
					isSaved: !Type.isNil(data?.pack),
					refusals,
					stickers: data?.stickers ?? [],
				};
			}
			finally
			{
				point.end();
			}
		}

		async linkPack(packId, packType)
		{
			await this.#apiService.linkPack(packId, packType);
			await this.#modelService.linkPack({ packId, packType });
		}

		async deletePack(packId, packType)
		{
			await this.#apiService.deletePack(packId, packType);

			await this.#modelService.deletePack({
				packId,
				packType,
			});

			return {
				...this.#modelService.getAllStickers(),
			};
		}

		async unlinkPack(packId, packType)
		{
			await this.#apiService.unlinkPack(packId, packType);
			await this.#modelService.unlinkPack({ packId, packType });
		}

		async deleteSticker(stickerId, packId, packType)
		{
			await this.#apiService.deleteSticker(stickerId, packId, packType);

			await this.#modelService.deleteStickers({
				packId,
				packType,
				ids: [stickerId],
			});

			return {
				...this.#modelService.getAllStickers(),
			};
		}

		/**
		 * @param {number} stickerId
		 * @param {StickerPackId} packId
		 * @param {StickerPackType} packType
		 * @return {Promise<*>}
		 */
		async deleteRecentSticker(stickerId, packId, packType)
		{
			await this.#apiService.deleteRecentSticker(stickerId, packId, packType);

			await this.#modelService.deleteRecentSticker({
				stickerId,
				packId,
				packType,
			});

			return {
				...this.#modelService.getAllStickers(),
			};
		}

		async deleteAllRecentStickers()
		{
			await this.#apiService.deleteAllRecentStickers();
			await this.#modelService.deleteAllRecentStickers();

			return {
				...this.#modelService.getAllStickers(),
				recentStickers: [],
			};
		}

		async renamePack(packId, packType, name)
		{
			await this.#apiService.renamePack(packId, packType, name);

			await this.#modelService.renamePack({
				packId,
				packType,
				name,
			});

			return name;
		}
	}

	module.exports = { StickerService };
});
