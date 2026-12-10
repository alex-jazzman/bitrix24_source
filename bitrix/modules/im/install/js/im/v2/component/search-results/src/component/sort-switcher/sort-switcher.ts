import { Text } from 'main.core';
import { BMenu } from 'ui.system.menu.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { SEARCH_OWN_POPUP_CLASS } from 'im.v2.component.search';
import { type MessageSearchSort } from 'im.v2.provider.service.message-search';

import { MessageSearchSortType } from '../../const/const';

import './sort-switcher.css';

const SortPhrase: Record<MessageSearchSort, string> = {
	[MessageSearchSortType.relevance]: 'IM_SEARCH_RESULTS_SORT_RELEVANCE',
	[MessageSearchSortType.date]: 'IM_SEARCH_RESULTS_SORT_DATE',
};

// What this switcher hands to its menu. `MenuOptions` describes the whole contract of `ui.system.menu`,
// every section of it required, so an object filling three keys of it is only typed by those three.
type SortMenuItem = {
	title: string,
	isSelected: boolean,
	dataset: { testid: string },
	onClick: () => void,
};

type SortMenuOptions = {
	bindElement: HTMLElement | null,
	className: string,
	items: SortMenuItem[],
};

type SortSwitcherSetup = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	menuOptions: SortMenuOptions | null,
};

type SortSwitcherData = {
	isMenuShown: boolean,
	triggerId: string,
};

// @vue/component
export const SortSwitcher = defineComponent({
	name: 'SortSwitcher',
	components: { BMenu, UiButton },
	props: {
		sort: {
			type: String as PropType<MessageSearchSort>,
			required: true,
		},
		// The title of the section this switcher sorts, to name the button together with its own value.
		groupTitleId: {
			type: String as PropType<string | null>,
			default: null,
		},
	},
	emits: ['update:sort'],
	setup(): SortSwitcherSetup
	{
		return {
			AirButtonStyle,
			ButtonSize,
			// The options carry the anchor node and the handlers of the items: neither takes part in the
			// render, and the reactive proxy has no business wrapping either of them.
			menuOptions: null,
		};
	},
	data(): SortSwitcherData
	{
		return {
			isMenuShown: false,
			triggerId: `im-search-results-sort-trigger-${Text.getRandom(8).toLowerCase()}`,
		};
	},
	computed: {
		triggerText(): string
		{
			return this.loc(SortPhrase[this.sort]);
		},
	},
	mounted(): void
	{
		// `UiButton` inserts the real button in its own `mounted()` and only then drops the placeholder it
		// rendered in its place, so the trigger is only the button from the tick after this one.
		void this.$nextTick(() => this.markTriggerAsMenuButton());
	},
	methods: {
		// The anchor of the menu is the real button and never the wrapper around it. `UiButton` renders that
		// button as a sibling of its own root and leaves a comment placeholder behind, so a ref can only be
		// put on the wrapper - while the menu decorates whatever it is bound to with `aria-haspopup` and
		// `aria-expanded`, and those are allowed on a control and not on a generic div (axe:
		// aria-allowed-attr). The wrapper stays the fallback: a menu bound to nothing has nowhere to open.
		getTriggerButton(): HTMLElement | null
		{
			const wrapper = this.$refs.trigger as HTMLElement | null;

			return wrapper?.querySelector('button') ?? wrapper;
		},
		// The switcher is a menu button in every state, while `Menu` marks it only while its menu is open:
		// it stamps `aria-haspopup` / `aria-expanded` on show and puts back whatever it found there once the
		// menu is destroyed. What it finds is written here, so a closed switcher never falls back to a plain
		// button. The open state stays the menu's - written from here it would become the snapshot the menu
		// restores, and the button would report an expanded menu that is already gone.
		markTriggerAsMenuButton(): void
		{
			const button = this.getTriggerButton();
			if (!button)
			{
				return;
			}

			button.setAttribute('aria-haspopup', 'menu');
			button.setAttribute('aria-expanded', 'false');

			// The value alone names the button and says nothing of what is sorted by it. The title of the
			// section standing next to it says the rest, and needs no phrase of its own to do so.
			if (this.groupTitleId !== null)
			{
				button.setAttribute('aria-labelledby', `${this.groupTitleId} ${this.triggerId}`);
			}
		},
		onTriggerClick(): void
		{
			// The anchor is taken at the moment of the opening: `$refs` are not reactive, and a value cached
			// before it would answer for the markup of a render that is already gone.
			this.menuOptions = this.buildMenuOptions();
			this.isMenuShown = true;
		},
		buildMenuOptions(): SortMenuOptions
		{
			return {
				bindElement: this.getTriggerButton(),
				// The list column closes its search on a press outside itself, and this menu is a popup of
				// the body: the mark tells it from every other floating layer of the portal.
				className: SEARCH_OWN_POPUP_CLASS,
				items: Object.values(MessageSearchSortType).map((sort: MessageSearchSort): SortMenuItem => {
					return {
						title: this.loc(SortPhrase[sort]),
						isSelected: sort === this.sort,
						dataset: { testid: `im-search-results-sort-${sort}` },
						onClick: () => {
							this.$emit('update:sort', sort);
						},
					};
				}),
			};
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div ref="trigger" class="bx-im-search-results-sort-switcher">
			<UiButton
				:id="triggerId"
				:text="triggerText"
				:size="ButtonSize.EXTRA_SMALL"
				:style="AirButtonStyle.PLAIN_ACCENT"
				:dataset="{ testid: 'im-search-results-sort-trigger' }"
				dropdown
				@click="onTriggerClick"
			/>
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="isMenuShown = false"/>
		</div>
	`,
});
