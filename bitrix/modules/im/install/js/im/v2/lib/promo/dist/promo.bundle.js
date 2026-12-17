/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_lib_logger, im_v2_const, im_v2_lib_rest) {
	'use strict';

	class Promo {
		constructor(id, params) {
			this.id = id;
			this.params = params;
		}
		static createFromRawPromoData(data) {
			return new Promo(data.id, data.params);
		}

		// a promo without params matches the promo of every chat
		isEqual(promo) {
			if (this.id !== promo.id) {
				return false;
			}
			if (this.#isEmptyParams()) {
				return true;
			}
			return this.#isParamsEqual(promo.params);
		}
		#isEmptyParams() {
			return Object.keys(this.params).length === 0;
		}
		#isParamsEqual(params) {
			return Number(this.params.chatId ?? null) === Number(params.chatId ?? null);
		}
	}

	class PromoService {
		static markAsWatched(promo) {
			im_v2_lib_logger.Logger.warn('PromoService: markAsWatched:', promo);
			const payload = {
				data: {
					id: promo.id,
					params: promo.params
				}
			};
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2PromotionRead, payload).catch(([error]) => {
				console.error('PromoService: markAsWatched error:', error);
			});
		}
	}

	class PromoManager {
		static #instance;
		#promoList;
		#watchedPromos = [];
		static getInstance() {
			if (!this.#instance) {
				this.#instance = new this();
			}
			return this.#instance;
		}
		static init() {
			PromoManager.getInstance();
		}
		constructor() {
			const {
				promoList = []
			} = im_v2_application_core.Core.getApplicationData();
			im_v2_lib_logger.Logger.warn('PromoManager: promoList', promoList);
			this.#init(promoList);
		}
		needToShow(promoId, promoParams = {}) {
			const promo = new Promo(promoId, promoParams);
			return Boolean(this.#get(promo));
		}
		async markAsWatched(promoId, promoParams = {}) {
			const promo = new Promo(promoId, promoParams);
			if (!this.#get(promo)) {
				return;
			}
			this.#remove(promo);
			this.#watchedPromos.push(promo);
			void PromoService.markAsWatched(promo);
		}
		onPromotionUpdated(params) {
			const deletedPromotions = this.#createPromoList(params.deletedPromotions);
			const addedPromotions = this.#createPromoList(params.addedPromotions);
			this.#promoList = [...this.#promoList.filter(promo => !this.#isDeleted(promo, deletedPromotions)), ...addedPromotions.filter(promo => !this.#hasWatched(promo))];
		}
		#init(promoList) {
			this.#promoList = this.#createPromoList(promoList);
		}
		#createPromoList(promoList) {
			return promoList.map(promoData => Promo.createFromRawPromoData(promoData));
		}
		#get(promo) {
			return this.#promoList.find(item => item.isEqual(promo));
		}
		#hasWatched(promo) {
			return this.#watchedPromos.some(watchedPromo => watchedPromo.isEqual(promo));
		}
		#remove(promo) {
			this.#promoList = this.#promoList.filter(item => !item.isEqual(promo));
		}
		#isDeleted(promo, deletedPromotions) {
			return deletedPromotions.some(deleted => deleted.isEqual(promo));
		}
	}

	exports.PromoManager = PromoManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib);
//# sourceMappingURL=promo.bundle.js.map
