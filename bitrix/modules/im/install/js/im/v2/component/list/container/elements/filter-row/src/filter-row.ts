import { CounterSize, CounterStyle } from 'ui.cnt';
import { Chip as UiChip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { Counter as BCounter } from 'ui.vue3.components.counter';

import { CounterManager } from 'im.v2.lib.counter';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { ReadAllMenu, ReadAllOperation } from 'im.v2.lib.menu';
import { type ImModelFolder } from 'im.v2.model';

import 'im.v2.css.classes';

import './filter-row.css';

export const FilterMode = {
	all: 'all',
	unread: 'unread',
} as const;

export type FilterModeItem = typeof FilterMode[keyof typeof FilterMode];

type FilterRowState = {
	FilterMode: typeof FilterMode,
	ChipSize: typeof ChipSize,
	CounterSize: typeof CounterSize,
};

type FilterRowData = {
	readAllMenu: ReadAllMenu | null,
};

// The container owns the active mode and the counter; the row shows them.
// @vue/component
export const FilterRow = defineComponent({
	name: 'ImListContainerFilterRow',
	components: { UiChip, BCounter } as { UiChip: typeof UiChip, BCounter: typeof BCounter },
	props: {
		mode: {
			type: String as PropType<FilterModeItem>,
			required: true,
			validator: (value: string): boolean => Object.values(FilterMode).includes(value as FilterModeItem),
		},
		counter: {
			type: Number,
			default: 0,
		},
		folderId: {
			type: Number as PropType<number | null>,
			default: null,
		},
	},
	emits: ['changeMode'],
	setup(): FilterRowState
	{
		return { FilterMode, ChipSize, CounterSize };
	},
	data(): FilterRowData
	{
		return {
			readAllMenu: null,
		};
	},
	computed: {
		folder(): ImModelFolder | null
		{
			return this.$store.getters['recent/folders/getById'](this.folderId) ?? null;
		},
		isReadAllMenuAvailable(): boolean
		{
			return ReadAllOperation.isAvailableFor(this.folder)
				&& !FeatureManager.isFeatureAvailable(Feature.isReadAllButtonAvailable);
		},
		showCounter(): boolean
		{
			return this.counter > 0;
		},
		// The badge follows the chip state: accent on the active chip, neutral on the inactive one.
		counterStyle(): string
		{
			return this.isActive(FilterMode.unread) ? CounterStyle.FILLED : CounterStyle.FILLED_NO_ACCENT;
		},
		// Same limit as the recent item counters, so the chip and the folder badge overflow together.
		maxCounterValue(): number
		{
			return CounterManager.getCounterDisplayLimit() - 1;
		},
		unreadAriaLabel(): string
		{
			if (!this.showCounter)
			{
				return this.loc('IM_LIST_CONTAINER_FILTER_ROW_UNREAD');
			}

			return this.loc('IM_LIST_CONTAINER_FILTER_ROW_UNREAD_ARIA', { '#COUNT#': String(this.counter) });
		},
	},
	created(): void
	{
		this.readAllMenu = markRaw(new ReadAllMenu());
	},
	beforeUnmount(): void
	{
		this.readAllMenu?.destroy();
	},
	methods: {
		isActive(mode: FilterModeItem): boolean
		{
			return this.mode === mode;
		},
		chipDesign(mode: FilterModeItem): string
		{
			return this.isActive(mode) ? ChipDesign.OutlineAccent : ChipDesign.OutlineNoAccent;
		},
		ariaPressed(mode: FilterModeItem): string
		{
			return this.isActive(mode) ? 'true' : 'false';
		},
		handleSelect(mode: FilterModeItem): void
		{
			if (this.isActive(mode))
			{
				return;
			}

			this.$emit('changeMode', mode);
		},
		// Enter is handled by the chip itself; Space is the second activation key of a button.
		handleKeydown(event: KeyboardEvent, mode: FilterModeItem): void
		{
			if (event.key === ' ')
			{
				event.preventDefault();
				this.handleSelect(mode);
			}
		},
		handleUnreadContextMenu(event: MouseEvent): void
		{
			if (!this.isReadAllMenuAvailable)
			{
				return;
			}

			event.preventDefault();

			const context = { folder: this.folder };
			const raisedByPointer = event.button === 2;
			if (raisedByPointer)
			{
				this.readAllMenu?.openMenu(context, { left: event.pageX, top: event.pageY });

				return;
			}

			this.readAllMenu?.openMenuFromKeyboard(context, event.currentTarget as HTMLElement);
		},
		loc(phraseCode: string, replacements: Record<string, string> = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			class="bx-im-list-container-filter-row__container --hidden-scroll"
			role="group"
			:aria-label="loc('IM_LIST_CONTAINER_FILTER_ROW_ARIA')"
			data-testid="im-list-filter-row"
		>
			<UiChip
				class="bx-im-list-container-filter-row__chip --focus-visible"
				:text="loc('IM_LIST_CONTAINER_FILTER_ROW_ALL')"
				:design="chipDesign(FilterMode.all)"
				:size="ChipSize.Md"
				rounded
				role="button"
				:aria-pressed="ariaPressed(FilterMode.all)"
				data-testid="im-list-filter-all"
				@click="handleSelect(FilterMode.all)"
				@keydown="handleKeydown($event, FilterMode.all)"
			/>
			<div class="bx-im-list-container-filter-row__unread">
				<UiChip
					class="bx-im-list-container-filter-row__chip --focus-visible"
					:text="loc('IM_LIST_CONTAINER_FILTER_ROW_UNREAD')"
					:design="chipDesign(FilterMode.unread)"
					:size="ChipSize.Md"
					rounded
					role="button"
					:aria-pressed="ariaPressed(FilterMode.unread)"
					:aria-label="unreadAriaLabel"
					:aria-haspopup="isReadAllMenuAvailable ? 'menu' : null"
					data-testid="im-list-filter-unread"
					@click="handleSelect(FilterMode.unread)"
					@keydown="handleKeydown($event, FilterMode.unread)"
					@contextmenu="handleUnreadContextMenu"
				/>
				<div
					v-if="showCounter"
					class="bx-im-list-container-filter-row__counter"
					data-testid="im-list-filter-unread-counter"
					aria-hidden="true"
				>
					<BCounter
						:value="counter"
						:maxValue="maxCounterValue"
						:style="counterStyle"
						:size="CounterSize.SMALL"
					/>
				</div>
			</div>
		</div>
	`,
});
