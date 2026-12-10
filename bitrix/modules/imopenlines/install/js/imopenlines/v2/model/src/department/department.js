import { BuilderModel, type ActionTree, type GetterTree, type MutationTree } from 'ui.vue3.vuex';
import { type ImolModelDepartment } from 'imopenlines.v2.model';

type DepartmentState = {
	collection: { [id: number]: ImolModelDepartment },
}

/* eslint-disable no-param-reassign */
export class DepartmentModel extends BuilderModel
{
	getName(): string
	{
		return 'department';
	}

	getState(): DepartmentState
	{
		return {
			collection: {},
		};
	}

	getElementState(): ImolModelDepartment
	{
		return {
			id: 0,
			name: '',
		};
	}

	getGetters(): GetterTree<DepartmentState>
	{
		return {
			/** @function openLines/department/getList */
			getList: (state: DepartmentState) => (): ImolModelDepartment[] => {
				return Object.values(state.collection);
			},
		};
	}

	getActions(): ActionTree<DepartmentState>
	{
		return {
			/** @function openLines/department/set */
			set: (store, payload: ImolModelDepartment[]) => {
				store.commit('set', payload);
			},
		};
	}

	getMutations(): MutationTree<DepartmentState>
	{
		return {
			set: (state: DepartmentState, payload: ImolModelDepartment[]) => {
				const collection = {};
				payload.forEach((item: ImolModelDepartment) => {
					collection[item.id] = { ...this.getElementState(), ...item };
				});
				state.collection = collection;
			},
		};
	}
}
