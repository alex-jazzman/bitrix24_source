import { defineComponent } from 'ui.vue3';
import { Type } from 'main.core';
import { highlightTextNodes, registerHighlightsForRoot } from '../../lib/search-highlight';

export const Search = defineComponent({
	name: 'Search',

	props: {
		testIdPrefix: {
			type: String,
			default: '',
		},
		searchArea: {
			type: [HTMLElement, null],
			required: true,
		},
	},

	data(): {
		searchText: string,
		highlightTimeoutId: null | number,
		highlightCleanup: null | (() => void),
		unregisterHighlights: null | (() => void),
	}
	{
		return {
			searchText: '',
			highlightTimeoutId: null,
			highlightCleanup: null,
			unregisterHighlights: null,
		};
	},

	computed: {
		hasSearchText(): boolean
		{
			return this.searchText.length > 0;
		},
	},

	methods:
	{
		registerSearchArea(): void
		{
			this.unregisterHighlights?.();
			this.unregisterHighlights = null;
			const root = this.searchArea as HTMLElement | null;
			if (Type.isNull(root))
			{
				return;
			}
			this.unregisterHighlights = registerHighlightsForRoot(root, {
				clear: () => this.removeHighlight(),
				refresh: () => this.highlightSearchText(),
			});
			this.highlightSearchText();
		},
		clearSearch(): void
		{
			this.searchText = '';
			this.cancelHighlightUpdate();
			this.removeHighlight();

			const input = this.$refs.searchInput as HTMLInputElement | undefined;
			input?.focus();
		},
		cancelHighlightUpdate(): void
		{
			if (this.highlightTimeoutId === null)
			{
				return;
			}

			window.clearTimeout(this.highlightTimeoutId);
			this.highlightTimeoutId = null;
		},
		scheduleHighlightUpdate(): void
		{
			this.cancelHighlightUpdate();

			this.highlightTimeoutId = window.setTimeout(() => {
				this.removeHighlight();
				this.highlightSearchText();
				this.highlightTimeoutId = null;
			}, 250);
		},
		highlightSearchText(): void
		{
			this.removeHighlight();
			const searchText = this.searchText.trim();
			const searchArea = this.$props.searchArea;

			if (searchText === '' || Type.isNull(searchArea))
			{
				return;
			}

			this.highlightCleanup = highlightTextNodes(searchArea, searchText);
		},
		removeHighlight(): void
		{
			this.highlightCleanup?.();
			this.highlightCleanup = null;
		},
	},

	watch: {
		searchArea(): void
		{
			this.registerSearchArea();
		},
		searchText(): void
		{
			if (this.searchText.trim() === '')
			{
				this.cancelHighlightUpdate();
				this.removeHighlight();

				return;
			}

			this.scheduleHighlightUpdate();
		},
	},

	mounted(): void
	{
		this.registerSearchArea();
	},

	beforeUnmount(): void
	{
		this.cancelHighlightUpdate();
		this.unregisterHighlights?.();
		this.unregisterHighlights = null;
		this.removeHighlight();
	},

	template: `
		<div
			class="crm-ai-report-drawer__content-block-header-search ui-ctl ui-ctl-sm ui-ctl-w100 ui-ctl-textbox ui-ctl-after-icon"
			:data-testid="testIdPrefix ? testIdPrefix + '-search' : null"
		>
			<input
				ref="searchInput"
				type="text"
				class="ui-ctl-element"
				:data-testid="testIdPrefix ? testIdPrefix + '-search-input' : null"
				:placeholder="loc('CRM_AI_REPORT_DRAWER_SEARCH_PLACEHOLDER')"
				v-model="searchText"
			>
			<button
				v-if="hasSearchText"
				type="button"
				class="ui-ctl-after ui-ctl-icon-clear"
				:data-testid="testIdPrefix ? testIdPrefix + '-search-clear-button' : null"
				:aria-label="loc('CRM_AI_REPORT_DRAWER_SEARCH_CLEAR')"
				@click.stop.prevent="clearSearch"
			/>
			<span v-else class="ui-ctl-icon ui-ctl-icon-search ui-ctl-after"></span>
		</div>
	`,
});
