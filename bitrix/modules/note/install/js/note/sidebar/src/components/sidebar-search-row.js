import { Loc } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { SidebarCreateButton } from './sidebar-create-button';

export const SidebarSearchRow = {
	name: 'SidebarSearchRow',
	components: {
		SidebarCreateButton,
		BIcon,
	},
	props: {
		state: { type: Object, required: true },
		actions: { type: Object, required: true },
	},
	emits: ['open-search'],
	inject: {
		isPublicMode: { default: false },
	},
	methods: {
		focusInput(): void
		{
			this.$refs.searchButton?.focus();
		},
	},
	computed: {
		showSearchInput(): boolean
		{
			return !this.isPublicMode;
		},
		searchText(): string
		{
			return Loc.getMessage('NOTE_SIDEBAR_SEARCH_PLACEHOLDER') || '';
		},
		showCreateButton(): boolean
		{
			return Boolean(
				this.state?.permissions?.canEditCollections
				|| this.state?.permissions?.hasManageableCollection,
			);
		},
	},
	template: `
		<div
			v-if="showSearchInput || showCreateButton"
			class="sidebar-search-row"
			:class="{ 'sidebar-search-row--no-create': !showCreateButton }"
		>
			<button
				v-if="showSearchInput"
				ref="searchButton"
				type="button"
				class="note-sidebar-search note-sidebar-search-row note-sidebar-search-row--button"
				:aria-haspopup="state.isMobile ? null : 'dialog'"
				@click="$emit('open-search')"
			>
				<span class="note-sidebar-search-bg" aria-hidden="true"></span>
				<span class="note-sidebar-search-border" aria-hidden="true"></span>
				<BIcon name="o-search" :size="18" class="note-sidebar-search-icon" aria-hidden="true" />
				<span class="note-sidebar-search-input note-sidebar-search-input--placeholder">{{ searchText }}</span>
			</button>
			<SidebarCreateButton :state="state" :actions="actions" variant="row" />
		</div>
	`,
};
