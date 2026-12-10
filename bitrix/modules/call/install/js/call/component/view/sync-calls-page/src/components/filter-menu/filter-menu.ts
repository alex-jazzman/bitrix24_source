import { defineComponent } from 'ui.vue3';

import { CallIcon } from 'call.component.ui.icon';
import { type LocFunction } from 'call.plugin.loc';

import { CallListFilter, type CallListFilterType } from '../../types/call-list-enums';

import '../../css/filter-menu.css';

type FilterMenuItem = {
	value: CallListFilterType;
	label: string;
	testId: string;
};

type FilterMenuSetup = {
	CHECK_ICON_SIZE: number;
};

// What the menu itself has to say about a close. The other reasons belong to the header that opens it.
export type FilterMenuCloseReason = 'escape' | 'select';

// The order of the mockup.
const ITEM_VALUES: CallListFilterType[] = [
	CallListFilter.All,
	CallListFilter.Outgoing,
	CallListFilter.Incoming,
	CallListFilter.Missed,
];

// One phrase per filter: the header names its button by the same map, so a filter reads the same
// wherever it is spoken.
export const FILTER_PHRASES: Record<CallListFilterType, string> = {
	[CallListFilter.All]: 'CALL_SYNC_CALLS_FILTER_ALL',
	[CallListFilter.Outgoing]: 'CALL_SYNC_CALLS_FILTER_OUTGOING',
	[CallListFilter.Incoming]: 'CALL_SYNC_CALLS_FILTER_INCOMING',
	[CallListFilter.Missed]: 'CALL_SYNC_CALLS_FILTER_MISSED',
};

// The icon zone of the mockup is 24 px and would raise the 35 px cell to 40; 18 is the size of
// CallIconSizes that keeps the cell at the height of the mockup.
const CHECK_ICON_SIZE = 18;

export const FilterMenu = defineComponent({
	name: 'CallSyncCallsFilterMenu',
	components: { CallIcon },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	props: {
		value: {
			type: String,
			required: true,
		},
		// The button of the header points aria-controls at this node, so the identifier comes from outside.
		menuId: {
			type: String,
			required: true,
		},
	},
	emits: ['select', 'close'],
	setup(): FilterMenuSetup
	{
		return { CHECK_ICON_SIZE };
	},
	computed: {
		// An injection reaches the options api untyped, so the narrowing is done once here
		getMessage(): LocFunction
		{
			return this.loc as LocFunction;
		},
		items(): FilterMenuItem[]
		{
			return ITEM_VALUES.map((value: CallListFilterType): FilterMenuItem => ({
				value,
				label: this.getMessage(FILTER_PHRASES[value]),
				testId: `call-sync-calls-filter-menu-item-${value}`,
			}));
		},
	},
	methods: {
		// Read off the root instead of a ref: a ref inside v-for gives an array of no promised order.
		itemButtons(): HTMLButtonElement[]
		{
			const root = this.$el as HTMLElement | null;

			if (root === null)
			{
				return [];
			}

			return [...root.querySelectorAll('button')];
		},
		focusItemAt(index: number): void
		{
			this.itemButtons()[index]?.focus();
		},
		// A value that matches no item still leaves the focus a place to enter: the first item.
		focusSelected(): void
		{
			const index = this.items.findIndex((item: FilterMenuItem): boolean => item.value === this.value);

			this.focusItemAt(index === -1 ? 0 : index);
		},
		focusFirst(): void
		{
			this.focusItemAt(0);
		},
		focusLast(): void
		{
			this.focusItemAt(this.items.length - 1);
		},
		// The walk closes into a circle at both ends.
		moveFocus(event: KeyboardEvent, step: number): void
		{
			const buttons = this.itemButtons();
			const target = event.target as HTMLElement | null;

			if (buttons.length === 0 || target === null)
			{
				return;
			}

			const current = buttons.findIndex((button: HTMLButtonElement): boolean => button.contains(target));

			if (current === -1)
			{
				return;
			}

			buttons[(current + step + buttons.length) % buttons.length].focus();
		},
		emitClose(reason: FilterMenuCloseReason): void
		{
			this.$emit('close', reason);
		},
		// The choice and the closing are two facts: the header writes the value down and decides on its
		// own where the focus goes.
		handleSelect(value: CallListFilterType): void
		{
			this.$emit('select', value);
			this.emitClose('select');
		},
		// Above the page the key would close the slider the section is drawn in as well.
		handleEscape(event: KeyboardEvent): void
		{
			event.stopPropagation();

			this.emitClose('escape');
		},
	},
	// The items are native buttons and act on click alone: a keydown of their own would run the choice
	// twice. The keys are handled by the root, which knows the whole set. Tab is left to the browser.
	//
	// The name of the menu is the phrase of the button that opens it. The group of the choice is left
	// without a name: the menu carries one, and a second would be read out right after it.
	template: /* HTML */ `
		<div
			:id="menuId"
			class="call-sync-calls-filter-menu"
			data-testid="call-sync-calls-filter-menu"
			role="menu"
			aria-orientation="vertical"
			:aria-label="getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_ARIA')"
			@keydown.down.prevent="moveFocus($event, 1)"
			@keydown.up.prevent="moveFocus($event, -1)"
			@keydown.home.prevent="focusFirst"
			@keydown.end.prevent="focusLast"
			@keydown.esc="handleEscape"
		>
			<div
				class="call-sync-calls-filter-menu__group"
				data-testid="call-sync-calls-filter-menu-group"
				role="group"
			>
				<button
					v-for="item in items"
					:key="item.value"
					type="button"
					class="call-sync-calls-filter-menu__item"
					:data-testid="item.testId"
					role="menuitemradio"
					:aria-checked="item.value === value ? 'true' : 'false'"
					tabindex="-1"
					@click="handleSelect(item.value)"
				>
					<span class="call-sync-calls-filter-menu__label">{{ item.label }}</span>
					<CallIcon
						v-if="item.value === value"
						class="call-sync-calls-filter-menu__check"
						icon="check"
						color="black"
						:size="CHECK_ICON_SIZE"
					/>
				</button>
			</div>
		</div>
	`,
});
