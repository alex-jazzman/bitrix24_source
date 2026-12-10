import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { SearchInput } from 'im.v2.component.elements.search-input';

import { DateNavigationButton } from './date-navigation-button';

import './css/search-header.css';

const ICON_SIZE = 24;

// @vue/component
export const SearchHeader = {
	name: 'SearchHeader',
	components: { SearchInput, BIcon, DateNavigationButton },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['back', 'changeQuery'],
	computed:
	{
		Outline: () => Outline,
		ICON_SIZE: () => ICON_SIZE,
		// The leading button carries an icon alone, and the same button leaves the second level of the
		// panel and closes the panel on the first one: a screen reader has to tell those two apart.
		backTitle(): string
		{
			return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_BACK_ARIA');
		},
		closeTitle(): string
		{
			return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_CLOSE_ARIA');
		},
	},
	methods:
	{
		// the field focuses itself with a delay, and the calendar is a dialog that takes the focus on
		// open: the delayed focus is called off before the dialog appears
		onDateNavigationOpen()
		{
			this.$refs.searchInput.cancelFocusOnStart();
		},
	},
	template: `
		<div class="bx-im-sidebar-search-header__container bx-im-sidebar-search-header__scope">
			<div class="bx-im-sidebar-search-header__title-container">
				<button
					v-if="secondLevel"
					type="button"
					class="bx-im-sidebar-search-header__ds-icon"
					:aria-label="backTitle"
					@click="$emit('back')"
					data-testid="im-sidebar-search-header-back-button"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="ICON_SIZE" />
				</button>
				<button
					v-else
					type="button"
					class="bx-im-sidebar-search-header__ds-icon"
					:aria-label="closeTitle"
					@click="$emit('back')"
					data-testid="im-sidebar-search-header-close-button"
				>
					<BIcon :name="Outline.CROSS_L" :size="ICON_SIZE" />
				</button>
				<SearchInput
					ref="searchInput"
					:placeholder="$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_PLACEHOLDER')"
					:withIcon="false"
					:delayForFocusOnStart="300"
					@queryChange="$emit('changeQuery', $event)"
					@closeByEsc="$emit('back')"
					class="bx-im-sidebar-search-header__input"
				/>
			</div>
			<DateNavigationButton :dialogId="dialogId" @open="onDateNavigationOpen" />
		</div>
	`,
};
