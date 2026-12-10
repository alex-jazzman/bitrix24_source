import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextLg } from 'ui.system.typography.vue';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import 'ui.icon-set.outline';

import { PinnedSearch } from '../list/search';
import { PinFilter } from '../list/filter';

import './css/title.css';

const HEADER_ICON_SIZE = 20;

// @vue/component
export const HeaderTitle = {
	name: 'HeaderTitle',
	components: { BIcon, Chip, PinnedSearch, TextLg },
	props:
	{
		totalPinCounter: {
			type: Number,
			required: true,
		},
		commonCounter: {
			type: Number,
			required: true,
		},
		personalCounter: {
			type: Number,
			required: true,
		},
		filter: {
			type: String,
			required: true,
		},
		isSearchOpened: {
			type: Boolean,
			required: true,
		},
		searchQuery: {
			type: String,
			required: true,
		},
		// Reported by the list as soon as its body leaves the top: the name gives its row to the chips.
		isScrolled: {
			type: Boolean,
			required: true,
		},
		// The set of the chat is still being read. Until it is whole the panel shows the records and
		// nothing that counts over them - the count, the chips and the search would all answer wrongly.
		isSetComplete: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['toggleList', 'toggleSearch', 'update:searchQuery', 'update:filter'],
	data(): { everCompact: boolean }
	{
		return {
			// The chips grow back with a keyframe only after a compact state, so the first render never jumps.
			everCompact: false,
		};
	},
	computed:
	{
		Outline: () => Outline,
		HEADER_ICON_SIZE: () => HEADER_ICON_SIZE,
		PinFilter: () => PinFilter,
		isCompact(): boolean
		{
			return this.isScrolled;
		},
		// The field stands in the row of the header in compact only. Typing never moves it: under a
		// query the field stays where it was opened.
		isFieldInHeader(): boolean
		{
			return this.isSearchOpened && this.isCompact;
		},
		// The chips appear with the first personal mark and leave with the last: while every record is
		// of one kind the choice changes nothing. An open search takes them away without waiting for
		// a query.
		showFilters(): boolean
		{
			return this.personalCounter > 0 && !this.isSearchOpened && this.isSetComplete;
		},
		// The name leaves the DOM only for the field; on a scrolled list it dissolves in place.
		showTitle(): boolean
		{
			return !this.isFieldInHeader;
		},
		// The chips take the row of the name while the field is not there.
		areFiltersRaised(): boolean
		{
			return this.isCompact && !this.isFieldInHeader;
		},
		// The row stands as long as the search is open, so the field is one node that is never
		// recreated: the focus would go with the node.
		showSearchRow(): boolean
		{
			return this.isSearchOpened;
		},
		hasOwnFieldRow(): boolean
		{
			return this.showSearchRow && !this.isFieldInHeader;
		},
		chipSize(): string
		{
			return this.isCompact ? ChipSize.Xs : ChipSize.Sm;
		},
		// Every step of the size swaps one keyframe class for the other, so the animation starts anew
		// on the same nodes: a remount would take the pressed chip out from under the focus.
		chipsAnimationClass(): string
		{
			if (this.isCompact)
			{
				return '--to-xs';
			}

			return this.everCompact ? '--to-s' : '';
		},
		fieldQuery: {
			get(): string
			{
				return this.searchQuery;
			},
			set(value: string): void
			{
				this.$emit('update:searchQuery', value);
			},
		},
	},
	watch:
	{
		isScrolled(value: boolean): void
		{
			if (value)
			{
				this.everCompact = true;
			}
		},
	},
	methods:
	{
		// The cross does what the loupe does on an open search: the query goes and the field folds back.
		onClearClick(): void
		{
			this.fieldQuery = '';

			if (this.isSearchOpened)
			{
				this.$emit('toggleSearch');
			}
		},
		chipLabel(value: string): string
		{
			if (value === PinFilter.personal)
			{
				return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_PERSONAL')} ${this.personalCounter}`;
			}

			if (value === PinFilter.shared)
			{
				return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_SHARED')} ${this.commonCounter}`;
			}

			return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_ALL')} ${this.totalPinCounter}`;
		},
		// An outline without a fill, so the row reads as one set of chips and not as a filled block.
		chipDesign(value: string): string
		{
			return this.filter === value ? ChipDesign.OutlineAccent2 : ChipDesign.OutlineNoAccent;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			class="bx-im-dialog-chat__pin-header_list"
			:class="{ '--inline': isFieldInHeader, '--compact': isCompact, '--with-field-row': hasOwnFieldRow }"
			data-testid="im-pinned-list-header"
		>
			<!-- a column at rest, one row once the field stands in the header -->
			<div class="bx-im-dialog-chat__pin-header_top">
				<div class="bx-im-dialog-chat__pin-header_opened">
					<transition name="pin-header-title">
						<div
							v-if="showTitle"
							class="bx-im-dialog-chat__pin-header_name"
							:class="{ '--hidden': isCompact }"
							:aria-hidden="isCompact ? 'true' : null"
						>
							<TextLg accent>{{ loc('IM_DIALOG_CHAT_PINNED_LIST_HEADER') }}</TextLg>
							<TextLg
								v-if="isSetComplete"
								accent
								class="bx-im-dialog-chat__pin-header_counter-total"
							>{{ totalPinCounter }}</TextLg>
						</div>
					</transition>
					<div class="bx-im-dialog-chat__pin-header_spacer"></div>
					<button
						v-if="isSetComplete"
						type="button"
						class="bx-im-dialog-chat__pin-header_icon-button"
						:class="{ '--active': isSearchOpened }"
						data-testid="im-pinned-search-toggle"
						:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_PLACEHOLDER')"
						:aria-pressed="isSearchOpened ? 'true' : 'false'"
						@click="$emit('toggleSearch')"
					>
						<BIcon :name="Outline.SEARCH" :size="HEADER_ICON_SIZE" />
					</button>
					<button
						type="button"
						class="bx-im-dialog-chat__pin-header_icon-button"
						data-testid="im-pinned-list-close"
						:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_CLOSE')"
						@click="$emit('toggleList')"
					>
						<BIcon :name="Outline.CROSS_L" :size="HEADER_ICON_SIZE" />
					</button>
				</div>
				<transition name="pin-search-row">
					<div v-if="showSearchRow" class="bx-im-dialog-chat__pin-header_search-row">
						<PinnedSearch v-model:query="fieldQuery" @clear="onClearClick" />
					</div>
				</transition>
			</div>
			<!--
				The chip of the design system is a focusable div with no role and no state of its own,
				so the row names itself as a group and every chip says whether it is the one chosen.
				The press by Space is added here for the same reason: the chip answers Enter only.
			-->
			<transition name="pin-header-chips">
				<div
					v-if="showFilters"
					class="bx-im-dialog-chat__pinned_filters"
					:class="{ '--raised': areFiltersRaised }"
					data-testid="im-pinned-filters"
					role="group"
					:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_TITLE')"
				>
					<div
						class="bx-im-dialog-chat__pinned_filters_chips"
						:class="chipsAnimationClass"
					>
						<Chip
							v-for="value in [PinFilter.all, PinFilter.personal, PinFilter.shared]"
							:key="value"
							:text="chipLabel(value)"
							:size="chipSize"
							:design="chipDesign(value)"
							rounded
							:data-testid="'im-pinned-filter-' + value"
							role="button"
							:aria-pressed="filter === value ? 'true' : 'false'"
							@click="$emit('update:filter', value)"
							@keydown.space.prevent="$emit('update:filter', value)"
						/>
					</div>
				</div>
			</transition>
		</div>
	`,
};
