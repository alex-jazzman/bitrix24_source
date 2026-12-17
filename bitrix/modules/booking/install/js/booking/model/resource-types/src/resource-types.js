import {
	BuilderModel,
	type GetterTree,
	type ActionTree,
	type MutationTree,
	type Store,
} from 'ui.vue3.vuex';

import { Model } from 'booking.const';
import { type ResourceTypeModel, type ResourceTypesState } from './types';

export class ResourceTypes extends BuilderModel
{
	getName(): string
	{
		return Model.ResourceTypes;
	}

	getState(): ResourceTypesState
	{
		return {
			collection: {},
			movedTo: {},
		};
	}

	getElementState(): ResourceTypeModel
	{
		return {
			id: 0,
			moduleId: '',
			name: '',
			code: '',
			resourcesCnt: 0,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/** @function resourceTypes/get */
			get: (state: ResourceTypesState): ResourceTypeModel[] => Object.values(state.collection),
			/** @function resourceTypes/getById */
			getById: (state: ResourceTypesState) => (id: number): ResourceTypeModel => state.collection[id],
			/**
			 * The type a removed one took its resources into, or `null` when it was removed without
			 * a transfer and there is nowhere to follow. The target can have been removed with a
			 * transfer of its own in the meantime, so the chain is walked to its end (AC-082).
			 *
			 * @function resourceTypes/getMovedToId
			 */
			getMovedToId: (state: ResourceTypesState) => (id: number): number | null => {
				let typeId = Number(id);

				if (state.movedTo[typeId] === undefined)
				{
					return null;
				}

				// A chain the server never builds, but the store is written by several tabs at
				// once: a loop in it must not hang the wizard.
				const visited = new Set();

				while (state.movedTo[typeId] !== undefined && !visited.has(typeId))
				{
					visited.add(typeId);
					typeId = Number(state.movedTo[typeId]);
				}

				return state.collection[typeId] === undefined ? null : typeId;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function resourceTypes/upsert */
			upsert: (store: Store, resourceType: ResourceTypeModel): void => {
				store.commit('upsert', resourceType);
			},
			/** @function resourceTypes/upsertMany */
			upsertMany: (store: Store, resourceTypes: ResourceTypeModel[]): void => {
				resourceTypes.forEach((resourceType: ResourceTypeModel) => store.commit('upsert', resourceType));
			},
			/** @function resourceTypes/remove */
			remove: (store: Store, { id, movedToTypeId = null }: { id: number, movedToTypeId?: number | null }): void => {
				store.commit('remove', { id, movedToTypeId });
			},
			/** @function resourceTypes/setSenderCodeForAll */
			setSenderCodeForAll: (store: Store, senderCode: string): void => {
				store.commit('setSenderCodeForAll', senderCode);
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			upsert: (state: ResourceTypesState, resourceType: ResourceTypeModel): void => {
				state.collection[resourceType.id] ??= resourceType;
				Object.assign(state.collection[resourceType.id], resourceType);
			},
			// The transfer is remembered and not only carried out: everything that was showing the
			// removed type — the "Type" field of an open wizard above all — has to be able to find
			// out where its resources went, and the removal is the only place that knows (AC-082).
			remove: (
				state: ResourceTypesState,
				{ id, movedToTypeId }: { id: number, movedToTypeId: number | null },
			): void => {
				delete state.collection[id];

				if (movedToTypeId !== null && movedToTypeId !== undefined)
				{
					Object.assign(state.movedTo, { [id]: Number(movedToTypeId) });
				}
			},
			setSenderCodeForAll: (state: ResourceTypesState, senderCode: string): void => {
				for (const resourceType of Object.values(state.collection))
				{
					resourceType.senderCode = senderCode;
				}
			},
		};
	}
}
