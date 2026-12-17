/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, ui_vue3_vuex, booking_const) {
	'use strict';

	class ResourceTypes extends ui_vue3_vuex.BuilderModel {
		getName() {
			return booking_const.Model.ResourceTypes;
		}
		getState() {
			return {
				collection: {},
				movedTo: {}
			};
		}
		getElementState() {
			return {
				id: 0,
				moduleId: '',
				name: '',
				code: '',
				resourcesCnt: 0
			};
		}
		getGetters() {
			return {
				/** @function resourceTypes/get */
				get: state => Object.values(state.collection),
				/** @function resourceTypes/getById */
				getById: state => id => state.collection[id],
				/**
				 * The type a removed one took its resources into, or `null` when it was removed without
				 * a transfer and there is nowhere to follow. The target can have been removed with a
				 * transfer of its own in the meantime, so the chain is walked to its end (AC-082).
				 *
				 * @function resourceTypes/getMovedToId
				 */
				getMovedToId: state => id => {
					let typeId = Number(id);
					if (state.movedTo[typeId] === undefined) {
						return null;
					}

					// A chain the server never builds, but the store is written by several tabs at
					// once: a loop in it must not hang the wizard.
					const visited = new Set();
					while (state.movedTo[typeId] !== undefined && !visited.has(typeId)) {
						visited.add(typeId);
						typeId = Number(state.movedTo[typeId]);
					}
					return state.collection[typeId] === undefined ? null : typeId;
				}
			};
		}
		getActions() {
			return {
				/** @function resourceTypes/upsert */
				upsert: (store, resourceType) => {
					store.commit('upsert', resourceType);
				},
				/** @function resourceTypes/upsertMany */
				upsertMany: (store, resourceTypes) => {
					resourceTypes.forEach(resourceType => store.commit('upsert', resourceType));
				},
				/** @function resourceTypes/remove */
				remove: (store, {
					id,
					movedToTypeId = null
				}) => {
					store.commit('remove', {
						id,
						movedToTypeId
					});
				},
				/** @function resourceTypes/setSenderCodeForAll */
				setSenderCodeForAll: (store, senderCode) => {
					store.commit('setSenderCodeForAll', senderCode);
				}
			};
		}
		getMutations() {
			return {
				upsert: (state, resourceType) => {
					state.collection[resourceType.id] ??= resourceType;
					Object.assign(state.collection[resourceType.id], resourceType);
				},
				// The transfer is remembered and not only carried out: everything that was showing the
				// removed type — the "Type" field of an open wizard above all — has to be able to find
				// out where its resources went, and the removal is the only place that knows (AC-082).
				remove: (state, {
					id,
					movedToTypeId
				}) => {
					delete state.collection[id];
					if (movedToTypeId !== null && movedToTypeId !== undefined) {
						Object.assign(state.movedTo, {
							[id]: Number(movedToTypeId)
						});
					}
				},
				setSenderCodeForAll: (state, senderCode) => {
					for (const resourceType of Object.values(state.collection)) {
						resourceType.senderCode = senderCode;
					}
				}
			};
		}
	}

	exports.ResourceTypes = ResourceTypes;

})(this.BX.Booking.Model = this.BX.Booking.Model || {}, BX.Vue3.Vuex, BX.Booking.Const);
//# sourceMappingURL=resource-types.bundle.js.map
