/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Provider = this.BX.Messenger.v2.Provider || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_rest, im_v2_lib_logger, im_v2_lib_notifier, im_v2_lib_sticker) {
	'use strict';

	/** A file to become a sticker; an animated one comes with the frame that represents it. */

	/** What the server saved and the refusals that came along with it. */

	/**
	 * What a save of the pack came to. The files the server took are in the pack whatever the rest of the
	 * answer was - a refused name, a refused file beside them - and are named by their uuids, so the form
	 * lets them go: sent a second time they would be refused as files nobody can find any more.
	 */

	const PACKS_REQUEST_LIMIT = 10;
	class StickerService {
		#lastPackId = null;
		#lastPackType = '';
		#hasMore = true;
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		async initFirstPage() {
			if (this.#lastPackId) {
				return Promise.resolve();
			}
			return this.#requestItems();
		}
		async loadNextPage() {
			if (!this.#hasMore) {
				return Promise.resolve();
			}
			return this.#requestItems();
		}

		// The answer loadNextPage short-circuits on, for callers that have to decide before asking. A consumer
		// that shows a loading state around the call needs it: otherwise it flashes the state for a request
		// that never happens.
		hasMorePages() {
			return this.#hasMore;
		}
		async loadPack({
			id,
			type
		}) {
			const hasPack = im_v2_application_core.Core.getStore().getters['stickers/packs/hasPack']({
				id,
				type
			});
			if (hasPack) {
				return Promise.resolve();
			}
			const rawData = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerPackGet, {
				data: {
					id,
					type
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: pack request error', error);
			});
			const {
				pack,
				stickers
			} = rawData;
			const packsPromise = im_v2_application_core.Core.getStore().dispatch('stickers/packs/set', [pack]);
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/set', stickers);
			return Promise.all([stickersPromise, packsPromise]);
		}
		async linkPack({
			id,
			type
		}) {
			void im_v2_application_core.Core.getStore().dispatch('stickers/packs/link', {
				id,
				type
			});
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerPackLink, {
				data: {
					id,
					type
				}
			}).catch(errors => {
				const [firstError] = errors;
				im_v2_lib_notifier.Notifier.sticker.handleLimits(firstError);
				im_v2_lib_logger.Logger.warn('StickerService: link pack error', errors);
				im_v2_lib_notifier.Notifier.sticker.onLinkPackError();
			});
		}

		/**
		 * The server saves the pack before it judges the files, so a pack that got none of them is
		 * removed instead of shown: an empty pack is not what the user asked to create.
		 */
		async createPack({
			items,
			type,
			name
		}) {
			let saved;
			try {
				saved = await this.#sendStickerItems(im_v2_const.RestMethod.imV2StickerPackAdd, {
					items,
					type,
					name
				});
			} catch (errors) {
				return this.#refusedOutcome(errors);
			}
			const {
				data,
				refusals
			} = saved;
			if (!main_core.Type.isArrayFilled(data.stickers)) {
				await this.deletePack({
					id: data.pack.id,
					type: data.pack.type
				});
				return this.#refusedOutcome(refusals);
			}
			await this.#setPackWithStickers(data);
			// the newest pack comes first from the server, so a created one takes the head of the list
			void im_v2_application_core.Core.getStore().dispatch('stickers/packs/prependSortOrder', [data.pack]);
			return {
				isSaved: true,
				refusals,
				acceptedUuids: this.#getAcceptedUuids(data)
			};
		}

		/**
		 * The new name is shown before the server has agreed to it, so a refusal has to take it back:
		 * left in the store it would outlive the refusal - the pack is read from the store once it is
		 * there, and the name of a pack is asked of the server again only by a new load of the page.
		 * The refusal is told here, where the reason is known, and passed on so the form learns the
		 * save did not go through.
		 */
		async renamePack({
			id,
			type,
			name
		}) {
			const previousName = im_v2_application_core.Core.getStore().getters['stickers/packs/getByIdentifier']({
				id,
				type
			})?.name ?? '';
			void im_v2_application_core.Core.getStore().dispatch('stickers/packs/rename', {
				id,
				type,
				name
			});
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerPackRename, {
					data: {
						id,
						type,
						name
					}
				});
			} catch (error) {
				void im_v2_application_core.Core.getStore().dispatch('stickers/packs/rename', {
					id,
					type,
					name: previousName
				});
				const errors = main_core.Type.isArray(error) ? error : [];
				im_v2_lib_notifier.Notifier.sticker.onUploadErrors(errors);
				im_v2_lib_logger.Logger.warn('StickerService: rename pack error', error);
				throw errors;
			}
		}
		async addStickers({
			items,
			id,
			type
		}) {
			let saved;
			try {
				saved = await this.#sendStickerItems(im_v2_const.RestMethod.imV2StickerAdd, {
					items,
					packId: id,
					packType: type
				});
			} catch (errors) {
				return this.#refusedOutcome(errors);
			}
			await this.#setPackWithStickers(saved.data);
			return {
				isSaved: true,
				refusals: saved.refusals,
				acceptedUuids: this.#getAcceptedUuids(saved.data)
			};
		}

		/**
		 * The files and the name go their own ways, and the answer is made of both: the files the server
		 * took are in the pack whatever became of the name, so they are named as accepted even when the
		 * pack as a whole was not updated - a refused rename must not swallow the outcome of the files,
		 * as the form shows the refusals at their tiles and lets the accepted ones go.
		 */
		async updatePack({
			items,
			id,
			type,
			name
		}) {
			const renaming = this.#wasPackRenamed({
				id,
				type,
				name
			}) ? this.renamePack({
				id,
				type,
				name
			}) : Promise.resolve();
			const [addition, renamed] = await Promise.allSettled([main_core.Type.isArrayFilled(items) ? this.addStickers({
				items,
				id,
				type
			}) : Promise.resolve({
				isSaved: true,
				refusals: [],
				acceptedUuids: []
			}), renaming]);
			const stickers = addition.status === 'fulfilled' ? addition.value : this.#refusedOutcome(addition.reason);
			const renameRefusals = renamed.status === 'rejected' ? renamed.reason ?? [] : [];
			return {
				isSaved: stickers.isSaved && renamed.status === 'fulfilled',
				refusals: [...stickers.refusals, ...renameRefusals],
				acceptedUuids: stickers.acceptedUuids
			};
		}
		async deletePack({
			id,
			type
		}) {
			void im_v2_application_core.Core.getStore().dispatch('stickers/packs/delete', {
				id,
				type
			});
			void im_v2_application_core.Core.getStore().dispatch('stickers/deleteByPack', {
				id,
				type
			});
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerPackDelete, {
				data: {
					id,
					type
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: delete pack error', error);
			});
		}
		async unlinkPack({
			id,
			type
		}) {
			void im_v2_application_core.Core.getStore().dispatch('stickers/packs/unlink', {
				id,
				type
			});
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerPackUnlink, {
				data: {
					id,
					type
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: unlink pack error', error);
			});
		}
		async clearRecent() {
			void im_v2_application_core.Core.getStore().dispatch('stickers/recent/clear');
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerRecentDeleteAll, {
				data: {}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: clear recent error', error);
			});
		}
		async removeFromRecent({
			id,
			packType,
			packId
		}) {
			void im_v2_application_core.Core.getStore().dispatch('stickers/recent/delete', {
				id,
				packType,
				packId
			});
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerRecentDelete, {
				data: {
					id,
					packId,
					packType
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: remove sticker from recent error', error);
			});
		}
		async deleteStickerFromPack({
			ids,
			packId,
			packType
		}) {
			void im_v2_application_core.Core.getStore().dispatch('stickers/delete', {
				ids,
				packType,
				packId
			});
			const remainingStickers = im_v2_application_core.Core.getStore().getters['stickers/getByPack']({
				id: packId,
				type: packType
			});
			if (!main_core.Type.isArrayFilled(remainingStickers)) {
				void im_v2_application_core.Core.getStore().dispatch('stickers/packs/delete', {
					id: packId,
					type: packType
				});
			}
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2StickerDelete, {
				data: {
					ids,
					packId,
					packType
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: remove sticker from pack error', error);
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
		async #sendStickerItems(action, requestData) {
			const response = await im_v2_lib_rest.runActionWithResponse(action, {
				data: requestData
			}).catch(errorResponse => errorResponse);
			const errors = response.errors ?? [];
			if (errors.length > 0) {
				im_v2_lib_notifier.Notifier.sticker.onUploadErrors(errors.filter(error => !im_v2_lib_sticker.isFileRefusal(error)));
				im_v2_lib_logger.Logger.warn('StickerService: sticker upload error', action, errors);
			}
			const rawData = response.data;
			if (!rawData?.pack) {
				throw errors;
			}
			return {
				data: rawData,
				refusals: errors
			};
		}

		// a refusal the request ended in names no accepted file: a pack that was not saved took none
		#refusedOutcome(errors) {
			return {
				isSaved: false,
				refusals: main_core.Type.isArray(errors) ? errors : [],
				acceptedUuids: []
			};
		}

		// the server names the upload every sticker it saved was made of
		#getAcceptedUuids({
			uuids
		}) {
			return (uuids ?? []).map(({
				uuid
			}) => uuid).filter(uuid => main_core.Type.isStringFilled(uuid));
		}
		#setPackWithStickers({
			pack,
			stickers
		}) {
			const packsPromise = im_v2_application_core.Core.getStore().dispatch('stickers/packs/set', [pack]);
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/set', stickers);
			return Promise.all([packsPromise, stickersPromise]);
		}
		#getQueryParams() {
			const params = {
				limit: PACKS_REQUEST_LIMIT
			};
			const isFirstPage = !this.#lastPackId && !this.#lastPackType;
			if (!isFirstPage) {
				params.id = this.#lastPackId;
				params.type = this.#lastPackType;
			}
			return params;
		}
		async #requestItems() {
			const query = {
				data: this.#getQueryParams()
			};
			const isFirstPage = !this.#lastPackId && !this.#lastPackType;
			const method = isFirstPage ? im_v2_const.RestMethod.imV2StickerPackLoad : im_v2_const.RestMethod.imV2StickerPackTail;
			const rawData = await im_v2_lib_rest.runAction(method, query).catch(error => {
				im_v2_lib_logger.Logger.warn('StickerService: page request error', error);
			});
			this.#handlePagination(rawData);
			this.#updateModels(rawData);
		}
		#handlePagination(response) {
			this.#hasMore = response.hasNextPage;
			const lastPack = response.packs[response.packs.length - 1];
			if (lastPack) {
				this.#lastPackId = lastPack.id;
				this.#lastPackType = lastPack.type;
			}
		}
		#updateModels(response) {
			const {
				packs,
				stickers,
				recentStickers = []
			} = response;
			const packsPromise = im_v2_application_core.Core.getStore().dispatch('stickers/packs/set', packs);
			const orderPromise = im_v2_application_core.Core.getStore().dispatch('stickers/packs/addSortOrder', packs);
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/set', stickers);
			const recentPromise = im_v2_application_core.Core.getStore().dispatch('stickers/recent/set', recentStickers);
			return Promise.all([stickersPromise, packsPromise, orderPromise, recentPromise]);
		}
		#wasPackRenamed({
			id,
			type,
			name
		}) {
			const pack = im_v2_application_core.Core.getStore().getters['stickers/packs/getByIdentifier']({
				id,
				type
			});
			if (!pack) {
				return false;
			}
			return pack.name !== name;
		}
	}

	exports.StickerService = StickerService;

})(this.BX.Messenger.v2.Provider.Service = this.BX.Messenger.v2.Provider.Service || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=sticker.bundle.js.map
