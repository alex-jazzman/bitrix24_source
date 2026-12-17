/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/model
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/model', (require, exports, module) => {
	const { Type } = require('type');

	/**
	 * @class StickerModelService
	 */
	class StickerModelService
	{
		/** @type {MessengerCoreStore} */
		#store;

		constructor(store) {
			this.#store = store;
		}

		isCurrentPacksLoaded()
		{
			return this.#store.getters['stickerPackModel/isCurrentStickersLoaded']();
		}

		isPackLoaded(packId, packType)
		{
			return this.#store.getters['stickerPackModel/isPackLoaded'](packId, packType);
		}

		/**
		 * @param packId
		 * @param packType
		 * @return {StickerPackState}
		 */
		getPack(packId, packType)
		{
			return this.#store.getters['stickerPackModel/getPack'](packId, packType);
		}

		getAllStickers()
		{
			return this.#store.getters['stickerPackModel/getAllStickers']();
		}

		getStickerData(stickerParams)
		{
			return this.#store.getters['stickerPackModel/getStickerData'](stickerParams);
		}

		/**
		 * @param packId
		 * @param packType
		 * @return {Array<StickerState>}
		 */
		getPackStickers(packId, packType)
		{
			return this.#store.getters['stickerPackModel/getPackStickers'](packId, packType);
		}

		async setState(state)
		{
			await this.#store.dispatch('stickerPackModel/setState', state);
		}

		/**
		 * @param {StickerPackTailResult} pageData
		 * @return {Promise<{packs: Array<PackWithStickers>, hasNextPage: boolean}>}
		 */
		async setPage(pageData)
		{
			return this.#store.dispatch('stickerPackModel/setPage', pageData);
		}

		async setPack(packData)
		{
			await this.#store.dispatch('stickerPackModel/setPack', packData);
		}

		async addRecentSticker(stickerData)
		{
			await this.#store.dispatch('stickerPackModel/addRecentSticker', stickerData);
		}

		async deleteRecentSticker(stickerData)
		{
			await this.#store.dispatch('stickerPackModel/deleteRecentSticker', stickerData);
		}

		async deleteAllRecentStickers()
		{
			await this.#store.dispatch('stickerPackModel/deleteAllRecentStickers');
		}

		async createPack(packData)
		{
			await this.#store.dispatch('stickerPackModel/createPack', { pack: packData.pack, stickers: packData.stickers });
		}

		async linkPack(packData)
		{
			const { packId, packType } = packData;

			const pack = this.getPack(packId, packType);
			await this.#store.dispatch('stickerPackModel/linkPack', { pack });
		}

		async deletePack(packData)
		{
			await this.#store.dispatch('stickerPackModel/deletePack', packData);
		}

		async unlinkPack(packData)
		{
			await this.#store.dispatch('stickerPackModel/unlinkPack', packData);
		}

		async renamePack(packData)
		{
			await this.#store.dispatch('stickerPackModel/renamePack', packData);
		}

		async deleteStickers(stickerData)
		{
			await this.#store.dispatch('stickerPackModel/deleteStickers', stickerData);
		}

		/**
		 * The batch answers with a part of its own for every change it was asked for, and a part
		 * that came back without an error is applied on the server.
		 *
		 * @param {?{error: ?object}} part
		 * @return {boolean}
		 */
		static isChangePartApplied(part)
		{
			return !Type.isNil(part) && Type.isNil(part.error);
		}

		/**
		 * @param {{rename: {error, data}, addStickers: {error, data}, deleteStickers: {error, data}}} changeData
		 * @return {Promise<void>}
		 */
		async changePack(changeData)
		{
			if (StickerModelService.isChangePartApplied(changeData.rename))
			{
				await this.renamePack(changeData.rename.data);
			}

			if (StickerModelService.isChangePartApplied(changeData.addStickers))
			{
				await this.#store.dispatch('stickerPackModel/addStickers', changeData.addStickers.data);
			}

			// the removals are read by the stickers they name rather than by the reason that came
			// with them: a removal refused halfway still took the ones it names, and a store keeping
			// them draws tiles of stickers the pack no longer has
			if (Type.isArrayFilled(changeData.deleteStickers?.data?.ids))
			{
				await this.deleteStickers(changeData.deleteStickers.data);
			}
		}
	}

	module.exports = { StickerModelService };
});
