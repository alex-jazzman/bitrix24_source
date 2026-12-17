import { defineComponent, useId } from 'ui.vue3';

import { CallIcon } from 'call.component.ui.icon';
import { type LocFunction } from 'call.plugin.loc';

import { FILTER_PHRASES, FilterMenu, type FilterMenuCloseReason } from '../../components/filter-menu/filter-menu';
import { useCallHistoryStore } from '../../store/call-history-store';
import { CallListFilter, type CallListFilterType } from '../../types/call-list-enums';

import '../../css/call-list-header.css';

type CallListHeaderSetup = {
	callHistoryStore: ReturnType<typeof useCallHistoryStore>;
	menuId: string;
	CLEAR_ICON_SIZE: number;
	SEARCH_MAX_LENGTH: number;
};

type CallListHeaderState = {
	isMenuOpen: boolean;
	// the pending reload of the list; null while none is due
	reloadTimerId: ReturnType<typeof setTimeout> | null;
	// A press of the pointer landed on the button of the filter, and the focus has not moved since.
	isFilterButtonPressed: boolean;
};

// What the header reaches of the menu: the focus on an item, and the node it is drawn in -- only to
// answer whether a focus or a press is still inside the menu.
type FilterMenuInstance = {
	focusSelected: () => void;
	focusLast: () => void;
	$el: HTMLElement;
};

// The header raises two reasons of its own beside those of the menu: a focus walked out of the pair of
// the button and the menu, and a press that landed past it.
type MenuCloseReason = FilterMenuCloseReason | 'tab' | 'outside';

// On Tab the focus has already moved on, and on a press outside the reader put it somewhere themselves:
// only the two reasons of the menu itself give the focus back to the button.
const FOCUS_RETURNING_REASONS: Set<MenuCloseReason> = new Set(['escape', 'select']);

// The size of the magnifier standing at the other end of the field.
const CLEAR_ICON_SIZE = 18;

// Long enough for a word to be typed out into one request, short enough not to read as a stall.
const SEARCH_RELOAD_DELAY = 300;

// The journal cuts a longer search anyway; the field does not let it be typed.
const SEARCH_MAX_LENGTH = 255;

export const CallListHeader = defineComponent({
	name: 'CallSyncCallsListHeader',
	components: { CallIcon, FilterMenu },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	setup(): CallListHeaderSetup
	{
		return {
			callHistoryStore: useCallHistoryStore(),
			menuId: useId(),
			CLEAR_ICON_SIZE,
			SEARCH_MAX_LENGTH,
		};
	},
	data(): CallListHeaderState
	{
		return {
			isMenuOpen: false,
			reloadTimerId: null,
			isFilterButtonPressed: false,
		};
	},
	computed: {
		// An injection reaches the options api untyped, so the narrowing is done once here
		getMessage(): LocFunction
		{
			return this.loc as LocFunction;
		},
		filter(): CallListFilterType
		{
			return this.callHistoryStore.filter;
		},
		// The picture of the button is one and the same over every choice, the whole journal included.
		isFiltered(): boolean
		{
			return this.filter !== CallListFilter.All;
		},
		search(): string
		{
			return this.callHistoryStore.search;
		},
		// A reload is told on the place of the magnifier, and nothing else is: the first page and a next page
		// are told by the column. The screen reader hears the reload from the column as well.
		isReloading(): boolean
		{
			return this.callHistoryStore.isReloading;
		},
		filterButtonLabel(): string
		{
			return this.getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_VALUE_ARIA', {
				'#VALUE#': this.getMessage(FILTER_PHRASES[this.filter]),
			});
		},
	},
	// The press outside is caught on the document: the menu never learns of a press that missed it. The
	// binding is native since main.core is kept out of the dependencies of this view.
	mounted(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
		document.addEventListener('pointerdown', this.handleDocumentPointerDown);
	},
	beforeUnmount(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
		document.removeEventListener('pointerdown', this.handleDocumentPointerDown);

		this.stopReloadTimer();
	},
	methods: {
		// Enter and Space reach a native button as a click with a detail of 0: the keyboard walks into the
		// menu at once, while the mouse leaves the focus where the hand put it.
		toggleMenu(event: MouseEvent): void
		{
			if (this.isMenuOpen)
			{
				this.isMenuOpen = false;

				return;
			}

			if (event.detail === 0)
			{
				void this.openMenuOnSelected();

				return;
			}

			this.isMenuOpen = true;
		},
		// A menu opened with the mouse leaves the focus on the button, so Escape is answered here too. Over a
		// closed menu the key is left to whoever stands above the page.
		handleButtonEscape(event: KeyboardEvent): void
		{
			if (!this.isMenuOpen)
			{
				return;
			}

			event.stopPropagation();

			this.handleClose('escape');
		},
		// The menu is not in the dom while the key is handled, so the focus is put a tick later.
		async openMenuOnSelected(): Promise<void>
		{
			this.isMenuOpen = true;

			await this.$nextTick();

			const menu = this.$refs.menu as FilterMenuInstance | undefined;

			menu?.focusSelected();
		},
		async openMenuOnLast(): Promise<void>
		{
			this.isMenuOpen = true;

			await this.$nextTick();

			const menu = this.$refs.menu as FilterMenuInstance | undefined;

			menu?.focusLast();
		},
		// The search stays: a filter picked over a string is no reason to drop the string.
		handleSelect(value: CallListFilterType): void
		{
			this.callHistoryStore.setFilter(value);

			this.reloadListNow();
		},
		handleClose(reason: MenuCloseReason): void
		{
			this.isMenuOpen = false;

			if (!FOCUS_RETURNING_REASONS.has(reason))
			{
				return;
			}

			const button = this.$refs.filterButton as HTMLElement | undefined;

			button?.focus();
		},
		// The letter is written down at once and the reload waits: a value held back by a timer types stickily.
		handleSearchInput(event: Event): void
		{
			const field = event.target as HTMLInputElement;

			this.callHistoryStore.setSearch(field.value);

			this.scheduleReload();
		},
		// The cross goes away with the last letter it wipes, and a focus left on it would fall onto the body.
		clearSearch(): void
		{
			this.callHistoryStore.setSearch('');

			const field = this.$refs.searchField as HTMLElement | undefined;

			field?.focus();

			this.reloadListNow();
		},
		// Over an empty field the key belongs to whoever stands above the page: the slider closes by it. The cross
		// answers the key the same way, and it stands only over a field that holds text.
		handleSearchEscape(event: KeyboardEvent): void
		{
			if (this.search === '')
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();

			this.clearSearch();
		},
		// Asked on every keystroke, the journal would be searched for each prefix of the word.
		scheduleReload(): void
		{
			this.stopReloadTimer();

			this.reloadTimerId = setTimeout((): void => {
				this.reloadTimerId = null;

				void this.callHistoryStore.reloadList();
			}, SEARCH_RELOAD_DELAY);
		},
		// A press is no typing letter by letter, and a pause would read there as a stall.
		reloadListNow(): void
		{
			this.stopReloadTimer();

			void this.callHistoryStore.reloadList();
		},
		stopReloadTimer(): void
		{
			if (this.reloadTimerId === null)
			{
				return;
			}

			clearTimeout(this.reloadTimerId);
			this.reloadTimerId = null;
		},
		// A press on the empty place of the bar moves no focus, so nothing but this listener takes the menu
		// down there; the rest of the header counts as outside all the same. A press on the button is written
		// down for the focusout it brings along (handleFocusOut()).
		handleDocumentPointerDown(event: PointerEvent): void
		{
			const target = event.target as Node | null;

			this.isFilterButtonPressed = target !== null && this.isOnFilterButton(target);

			if (!this.isMenuOpen)
			{
				return;
			}

			if (target !== null && this.staysWithMenu(target))
			{
				return;
			}

			this.handleClose('outside');
		},
		// A focus that walked past the button and the menu has left the menu behind, and the keys of the
		// closing live on those two alone. Tab itself is left to the browser, so the focus reaches its next
		// stop before the menu goes away.
		//
		// Shift+Tab from an item lands on the button and leaves the menu all the same, as APG asks. A press on
		// the button walks the focus there too, before its click: the click is the one to close the menu then,
		// and a menu closed here would be opened again by it. The focus event tells the two apart by nothing
		// but the press written down a moment before; any focusout uses the mark up.
		handleFocusOut(event: FocusEvent): void
		{
			const isFilterButtonPressed = this.isFilterButtonPressed;

			this.isFilterButtonPressed = false;

			if (!this.isMenuOpen)
			{
				return;
			}

			const next = event.relatedTarget as Node | null;
			const isWalkOntoButton = next !== null && this.isOnFilterButton(next) && !isFilterButtonPressed;

			if (next !== null && this.staysWithMenu(next) && !isWalkOntoButton)
			{
				return;
			}

			this.handleClose('tab');
		},
		staysWithMenu(node: Node): boolean
		{
			if (this.isOnFilterButton(node))
			{
				return true;
			}

			const menu = this.$refs.menu as FilterMenuInstance | undefined;

			return menu !== undefined && menu.$el.contains(node);
		},
		isOnFilterButton(node: Node): boolean
		{
			const button = this.$refs.filterButton as HTMLElement | undefined;

			return button !== undefined && button.contains(node);
		},
	},
	// aria-controls is declared only while the menu is drawn: a closed one is not on the page.
	//
	// The field carries a name beside the placeholder: the placeholder is gone with the first letter.
	// The cross stands beside the label and not inside it: a button is not allowed within a label.
	template: /* HTML */ `
		<div
			class="call-sync-calls-list-header"
			data-testid="call-sync-calls-list-header"
			@focusout="handleFocusOut"
		>
			<button
				ref="filterButton"
				type="button"
				class="call-sync-calls-list-header__filter-button"
				:class="{ '--open': isMenuOpen, '--filtered': isFiltered }"
				data-testid="call-sync-calls-list-header-filter-button"
				aria-haspopup="menu"
				:aria-expanded="isMenuOpen ? 'true' : 'false'"
				:aria-controls="isMenuOpen ? menuId : null"
				:aria-label="filterButtonLabel"
				@click="toggleMenu"
				@keydown.down.prevent="openMenuOnSelected"
				@keydown.up.prevent="openMenuOnLast"
				@keydown.esc="handleButtonEscape"
			>
				<span class="call-sync-calls-list-header__filter-icon" aria-hidden="true"></span>
			</button>
			<FilterMenu
				v-if="isMenuOpen"
				ref="menu"
				:menu-id="menuId"
				:value="filter"
				@select="handleSelect"
				@close="handleClose"
			/>
			<div class="call-sync-calls-list-header__search">
				<label
					class="call-sync-calls-list-header__search-area"
					:class="{ '--busy': isReloading }"
					data-testid="call-sync-calls-list-header-search-area"
				>
					<input
						ref="searchField"
						type="search"
						class="call-sync-calls-list-header__search-field"
						data-testid="call-sync-calls-list-header-search"
						:maxlength="SEARCH_MAX_LENGTH"
						:placeholder="getMessage('CALL_SYNC_CALLS_SEARCH_PLACEHOLDER')"
						:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_LABEL_ARIA')"
						:value="search"
						@input="handleSearchInput"
						@keydown.esc="handleSearchEscape"
					>
				</label>
				<button
					v-if="search !== ''"
					type="button"
					class="call-sync-calls-list-header__search-clear"
					data-testid="call-sync-calls-list-header-search-clear"
					:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_CLEAR_ARIA')"
					@click="clearSearch"
					@keydown.esc="handleSearchEscape"
				>
					<CallIcon icon="cross" :size="CLEAR_ICON_SIZE"/>
				</button>
			</div>
		</div>
	`,
});
