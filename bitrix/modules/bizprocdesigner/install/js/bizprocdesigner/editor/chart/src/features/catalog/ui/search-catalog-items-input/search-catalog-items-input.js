import { BIcon, Outline } from 'ui.icon-set.api.vue';
import {
	mapState,
	mapWritableState,
	mapActions,
} from 'ui.vue3.pinia';

import {
	TextInput,
	useCatalogStore,
} from '../../../../entities/catalog';
import { useLoc, type GetMessage } from '../../../../shared/composables';
import { useSearchResultsAnnouncement } from '../../composables/use-search-results-announcement';

import './search-catalog-items-input.css';

type SearchCatalogItemsInputSetup = {
	iconSet: { [string]: string },
	getMessage: GetMessage,
};

// @vue/component
export const SearchCatalogItemsInput = {
	name: 'SearchCatalogItemsInput',
	components: {
		TextInput,
		BIcon,
	},
	props: {
		focusable: {
			type: Boolean,
			default: false,
		},
	},
	setup(): SearchCatalogItemsInputSetup
	{
		const { getMessage } = useLoc();
		useSearchResultsAnnouncement();

		return {
			iconSet: Outline,
			getMessage,
		};
	},
	data() {
		return {
			isFocused: false,
		};
	},
	computed: {
		...mapWritableState(useCatalogStore, [
			'searchText',
			'canSearch',
		]),
		...mapState(useCatalogStore, [
			'isShowFoundedGroupItems',
		]),
		iconColor(): string
		{
			return this.isFocused || this.searchText.length > 0
				? 'var(--ui-color-accent-main-primary)'
				: 'var(--ui-color-gray-50)'
			;
		},
		showClearButton(): boolean
		{
			// Only while there is something to clear: a button shown for the focus alone takes the next
			// Tab stop from an empty field and goes away with that focus, so the keyboard never gets past it.
			return this.searchText.length > 0;
		},
	},
	watch: {
		searchText(): void
		{
			if (this.isShowFoundedGroupItems)
			{
				this.resetFoundedGroupView();
			}
		},
		canSearch(value: boolean): void
		{
			if (!value)
			{
				this.resetFoundedGroupView();
			}
		},
	},
	methods: {
		...mapActions(useCatalogStore, [
			'resetFoundedGroupView',
		]),
		onInputSearchText(input: string): void
		{
			this.searchText = input;
		},
		onClear(): void
		{
			this.searchText = '';
			// The button goes away with the text: without the focus back in the field it would drop to
			// the body, and an unpinned catalog folds when the focus leaves it.
			this.$refs.textInput?.focus();
		},
		onFocus(): void
		{
			this.isFocused = true;
		},
		onBlur(): void
		{
			this.isFocused = false;
		},
	},
	template: `
		<BIcon
			:name="iconSet.SEARCH"
			:size="24"
			:color="iconColor"
			class="ui-node-catalog-icon"
		/>
		<TextInput
			ref="textInput"
			:modelValue="searchText"
			:ariaLabel="getMessage('BIZPROCDESIGNER_EDITOR_CATALOG_SEARCH_ARIA')"
			:focusable="isFocused && focusable"
			@update:modelValue="onInputSearchText"
			@focus="onFocus"
			@blur="onBlur"
		/>
		<button
			v-if="showClearButton"
			type="button"
			class="editor-chart-catalog-input__clear-btn"
			:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_CATALOG_SEARCH_CLEAR_ARIA')"
			:data-test-id="$testId('catalogSearchClearBtn')"
			@click="onClear"
		>
			<BIcon
				:name="iconSet.CROSS_L"
				:size="24"
				class="ui-block-diagram-search-input__clear-btn-icon"
				aria-hidden="true"
			/>
		</button>
	`,
};
