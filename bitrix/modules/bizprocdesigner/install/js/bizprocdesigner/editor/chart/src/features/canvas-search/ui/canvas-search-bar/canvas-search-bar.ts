import { ref } from 'ui.vue3';

import { diagramStore } from '../../../../entities/blocks';
import { SearchBar } from '../../../../shared/ui/search-bar/search-bar';
import { documentFieldsCache } from '../../../../shared/utils/document-fields-cache';
import { globalFieldsCache } from '../../../../shared/utils/global-fields-cache';
import { createCatalogLoader } from '../../lib/catalog-loader.ts';
import { createSettingsMatcher } from '../../lib/settings-matcher.ts';

// @vue/component
export const CanvasSearchBar = {
	name: 'BizprocdesignerCanvasSearchBar',
	components: {
		SearchBar,
	},
	setup()
	{
		const store = diagramStore();
		// Grows once a catalog request settles: the diagram search bar then runs the current query again.
		const refreshKey = ref(0);

		// The type of the document is the one of the template, kept by the store in the editor and in the view.
		const readers = {
			readBlocks: () => store.blocks,
			readDocumentType: () => store.documentType,
			readDocumentTypeSigned: () => store.documentTypeSigned,
		};

		const loader = createCatalogLoader({
			...readers,
			onSettled: () => {
				refreshKey.value++;
			},
			documentFields: documentFieldsCache,
			globalFields: globalFieldsCache,
		});

		return {
			matchBlock: createSettingsMatcher(() => store.template, () => store.serverTimeZone, {
				...readers,
				documentFields: documentFieldsCache,
				globalFields: globalFieldsCache,
			}),
			onSearchPass: loader.onSearchPass,
			refreshKey,
		};
	},
	template: `
		<SearchBar
			:matchBlock="matchBlock"
			:searchPassHandler="onSearchPass"
			:searchRefreshKey="refreshKey"
		/>
	`,
};
