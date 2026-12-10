import { computed } from 'ui.vue3';

import { useLoc, type GetMessage } from '../../../../shared/composables';
import { type CatalogMenuItem } from '../../types';

import './search-results-layout.css';

export type SearchResultsLayoutSetup = {
	titleClassNames: { [string]: boolean },
	getMessage: GetMessage,
}

const TITLE_CLASS_NAMES = {
	base: 'editor-chart-search-results-layout__title',
	collapsed: '--collapsed',
};

// @vue/component
export const SearchResultsLayout = {
	name: 'search-results-layout',
	props: {
		/** @type Array<CatalogMenuGroup> */
		groups: {
			type: Array,
			default: () => ([]),
		},
		/** @type Array<CatalogMenuItem> */
		items: {
			type: Array,
			default: () => ([]),
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): SearchResultsLayoutSetup
	{
		const { getMessage } = useLoc();

		const titleClassNames = computed((): { [string]: boolean } => ({
			[TITLE_CLASS_NAMES.base]: true,
			[TITLE_CLASS_NAMES.collapsed]: props.collapsed,
		}));

		const makeUniqueItemKey = ({ presetId, id }: CatalogMenuItem) => (presetId ? `${id}_${presetId}` : id);

		return {
			getMessage,
			titleClassNames,
			makeUniqueItemKey,
		};
	},
	template: `
		<div class="editor-chart-search-results-layout">

			<!-- Found groups and found nodes are two headings of one level: the arrows walk them as
				a single list, so the zone of the roving focus is built on the pair. The explicit tabindex
				keeps the scroller out of the Tab order, as the list of groups does: Chrome makes a
				scroller with no tabbable content a Tab stop of its own. -->
			<div
				v-if="groups.length > 0 || items.length > 0"
				class="editor-chart-search-results-layout__content"
				data-catalog-level="search-results"
				role="group"
				tabindex="-1"
				:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_SEARCH_RESULTS')"
			>
				<div
					v-if="groups.length > 0"
					class="editor-chart-search-results-layout__groups">
					<h2 :class="titleClassNames">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_SEARCH_GROUPS') }}
					</h2>
					<slot
						v-for="group in groups"
						:key="group.id"
						:group="group"
						name="group"
					/>
				</div>

				<div
					v-if="items.length > 0"
					class="editor-chart-search-results-layout__items"
				>
					<h2 :class="titleClassNames">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_SEARCH_NODES') }}
					</h2>
					<slot
						v-for="item in items"
						:key="makeUniqueItemKey(item)"
						:item="item"
						name="item"
					/>
				</div>
			</div>

			<div
				v-else-if="!collapsed"
				class="editor-chart-search-results-layout__empty"
			>
				<slot name="empty-label"/>
			</div>
		</div>
	`,
};
