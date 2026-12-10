import { BuilderModel, type ActionTree, type GetterTree, type MutationTree } from 'ui.vue3.vuex';

import { type LineSettings as ImolModelLineSettings } from '../type/line-settings';

type LineSettingsState = {
	collection: { [lineId: number]: ImolModelLineSettings }
}

/* eslint-disable no-param-reassign */
export class LineSettingsModel extends BuilderModel
{
	getName(): string
	{
		return 'lineSettings';
	}

	getState(): LineSettingsState
	{
		return {
			collection: {},
		};
	}

	getElementState(): ImolModelLineSettings
	{
		return {
			lineId: 0,
			confirmClose: false,
		};
	}

	getGetters(): GetterTree<LineSettingsState>
	{
		return {
			/** @function openLines/lineSettings/getByLineId */
			getByLineId: (state: LineSettingsState) => (lineId: number): ?ImolModelLineSettings => {
				return state.collection[lineId] ?? null;
			},
			/** @function openLines/lineSettings/needsCloseConfirm */
			needsCloseConfirm: (state: LineSettingsState, getters) => (lineId: number): boolean => {
				if (lineId <= 0)
				{
					return false;
				}

				return getters.getByLineId(lineId)?.confirmClose === true;
			},
		};
	}

	getActions(): ActionTree<LineSettingsState>
	{
		return {
			/** @function openLines/lineSettings/set */
			set: (store, payload: ImolModelLineSettings) => {
				// the settings are self-describing: an unknown line means there is nothing to apply them to
				if (!payload?.lineId || payload.lineId <= 0)
				{
					return;
				}

				store.commit('set', payload);
			},
		};
	}

	getMutations(): MutationTree<LineSettingsState>
	{
		return {
			set: (state: LineSettingsState, payload: ImolModelLineSettings) => {
				const currentElement = state.collection[payload.lineId] ?? this.getElementState();
				state.collection[payload.lineId] = { ...currentElement, ...payload };
			},
		};
	}
}
