import { defineStore } from 'ui.vue3.pinia';

import type { Field } from '../rule/types';

export type CatalogState = {
	field: Field | null,
};

// The descriptor of the column chosen in one rule window: each window has a store of its own.
export const useCatalogStore = defineStore('biconnector-row-rules-catalog', {
	state: (): CatalogState => ({
		field: null,
	}),
	getters: {
		findField: (state) => (fieldCode: string): Field | null => {
			return state.field?.code === fieldCode ? state.field : null;
		},
	},
	actions: {
		setField(field: Field | null): void
		{
			this.field = field;
		},
	},
});
