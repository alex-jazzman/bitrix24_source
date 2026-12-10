import { defineStore } from 'ui.vue3.pinia';

import {
	type CompositionModel,
	type CompositionState,
	HeaderElement,
	type HeaderElementValue,
} from 'disk.document-header';

export const useCompositionStore = defineStore('diskDocumentHeaderComposition', {
	state: (): CompositionState => ({
		composition: null,
	}),
	getters: {
		// the header renders exactly what the server put into the composition, nothing else
		hasElement: (state: CompositionState) => (element: HeaderElementValue): boolean => {
			if (element === HeaderElement.BitrixGpt)
			{
				const fileId = state.composition?.fileChat?.fileId;
				if (!Number.isSafeInteger(fileId) || (fileId ?? 0) <= 0)
				{
					return false;
				}
			}

			return state.composition?.elements.includes(element) ?? false;
		},
	},
	actions: {
		setComposition(composition: CompositionModel): void
		{
			this.composition = composition;
		},
		setObjectName(name: string): void
		{
			if (this.composition !== null)
			{
				this.composition.object.name = name;
			}
		},
		/** A page which writes the object itself hands out what it has written last. */
		setDownloadUrl(url: string): void
		{
			if (this.composition !== null)
			{
				this.composition.urls.download = url;
			}
		},
	},
});
