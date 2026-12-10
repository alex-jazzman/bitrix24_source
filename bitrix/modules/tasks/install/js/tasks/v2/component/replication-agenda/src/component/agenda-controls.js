import { Runtime } from 'main.core';

import { DatePicker, DatePickerEvent } from 'ui.date-picker';
import { BInput, InputSize, InputDesign } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import {
	AgendaEffStatus,
	AgendaFilterOrder,
	AgendaFilterLocMessage,
} from '../lib/agenda-const';

const DAY = 86400;

// @vue/component
export const AgendaControls = {
	name: 'ReplicationAgendaControls',
	components: {
		BIcon,
		BInput,
		TextSm,
		BMenu,
		UiButton,
	},
	props: {
		range: {
			type: Object,
			default: () => ({ from: null, to: null }),
		},
		statusFilter: {
			type: String,
			default: AgendaEffStatus.All,
		},
		counts: {
			type: Object,
			default: () => ({}),
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
	},
	emits: ['update:range', 'update:statusFilter'],
	setup(): Object
	{
		return {
			Outline,
			InputSize,
			InputDesign,
			ButtonSize,
		};
	},
	data(): Object
	{
		return {
			isPickerShown: false,
			isMenuShown: false,
			filterButtonNode: null,
		};
	},
	computed: {
		fromLabel(): string
		{
			return this.toDisplay(this.range?.from);
		},
		toLabel(): string
		{
			return this.toDisplay(this.range?.to);
		},
		hasRange(): boolean
		{
			return this.range?.from !== null || this.range?.to !== null;
		},
		isFilterActive(): boolean
		{
			return this.statusFilter !== AgendaEffStatus.All || this.hasRange;
		},
		filterButtonStyle(): string
		{
			return this.isFilterActive ? AirButtonStyle.FILLED : AirButtonStyle.PLAIN_NO_ACCENT;
		},
		chips(): Object[]
		{
			return AgendaFilterOrder
				.filter((key: string) => key !== AgendaEffStatus.Error || (this.counts?.error ?? 0) > 0)
				.map((key: string) => ({
					key,
					label: this.loc(AgendaFilterLocMessage[key] ?? ''),
					count: this.countFor(key),
				}));
		},
		menuOptions(): Object
		{
			return {
				bindElement: this.filterButtonNode,
				items: this.chips.map((chip: Object) => ({
					title: `${chip.label} (${chip.count})`,
					isSelected: chip.key === this.statusFilter,
					onClick: (): void => this.handleSelectFilter(chip.key),
				})),
			};
		},
	},
	mounted(): void
	{
		const button = this.$refs.filterButton?.button;

		this.filterButtonNode = button?.getContainer() ?? null;
		button?.setProps({
			'aria-label': this.loc('TASKS_V2_REPLICATION_AGENDA_FILTER'),
			'aria-haspopup': 'menu',
			'aria-expanded': 'false',
		});
	},
	beforeUnmount(): void
	{
		this.datePicker?.destroy?.();
	},
	methods: {
		countFor(key: string): number
		{
			if (key === AgendaEffStatus.All)
			{
				return this.counts?.total ?? 0;
			}

			return this.counts?.[key] ?? 0;
		},
		// unix (viewer timezone) -> Date whose UTC getters return the local parts
		toParts(ts: ?number): ?{ y: number, m: number, d: number }
		{
			if (ts === null || ts === undefined)
			{
				return null;
			}

			const date = new Date((ts + this.tzOffset) * 1000);

			return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
		},
		// unix (viewer timezone) -> DD.MM.YYYY
		toDisplay(ts: ?number): string
		{
			const parts = this.toParts(ts);
			if (!parts)
			{
				return '';
			}

			const dd = String(parts.d).padStart(2, '0');
			const mm = String(parts.m).padStart(2, '0');

			return `${dd}.${mm}.${parts.y}`;
		},
		// y/m/d (viewer timezone) -> unix start of the day, or its end for the range end
		toUnix(y: number, m: number, d: number, endOfDay: boolean): number
		{
			const base = Math.floor(Date.UTC(y, m - 1, d) / 1000) - this.tzOffset;

			return endOfDay ? base + DAY - 1 : base;
		},
		getDatePicker(): DatePicker
		{
			this.handlePickerChangedDebounced ??= Runtime.debounce(this.handlePickerChanged, 10, this);
			this.datePicker ??= new DatePicker({
				enableTime: false,
				selectionMode: 'range',
				events: {
					[DatePickerEvent.SELECT]: this.handlePickerChangedDebounced,
					[DatePickerEvent.DESELECT]: this.handlePickerChangedDebounced,
					onShow: (): void => {
						this.isPickerShown = true;
					},
					onHide: (): void => {
						this.isPickerShown = false;
					},
				},
				popupOptions: {
					animation: 'fading',
					targetContainer: document.body,
				},
			});

			return this.datePicker;
		},
		handleDateClick({ currentTarget }: { currentTarget: HTMLElement }): void
		{
			const datePicker = this.getDatePicker();
			datePicker.setTargetNode(currentTarget);
			this.syncPickerSelection();
			datePicker.show();
		},
		// reflect the current range in the picker (local midnight, as DatePicker expects)
		syncPickerSelection(): void
		{
			const datePicker = this.getDatePicker();
			const fromParts = this.toParts(this.range?.from);
			const toParts = this.toParts(this.range?.to);
			const options = { emitEvents: false };
			if (!fromParts && !toParts)
			{
				datePicker.deselectAll(options);

				return;
			}

			const start = fromParts ? new Date(fromParts.y, fromParts.m - 1, fromParts.d) : null;
			const end = toParts ? new Date(toParts.y, toParts.m - 1, toParts.d) : null;
			datePicker.selectRange((start ?? end).getTime(), start ? (end?.getTime() ?? null) : null, options);
		},
		handlePickerChanged(): void
		{
			const start = this.datePicker.getRangeStart();
			const end = this.datePicker.getRangeEnd();

			this.$emit('update:range', {
				from: start ? this.toUnix(start.getFullYear(), start.getMonth() + 1, start.getDate(), false) : null,
				to: end ? this.toUnix(end.getFullYear(), end.getMonth() + 1, end.getDate(), true) : null,
			});
		},
		handleClearRange(): void
		{
			this.getDatePicker().deselectAll({ emitEvents: false });
			this.$emit('update:range', { from: null, to: null });
		},
		handleSelectFilter(key: string): void
		{
			this.isMenuShown = false;
			this.$emit('update:statusFilter', key);
		},
	},
	template: `
		<div class="tasks-replication-agenda-controls">
			<TextSm class="tasks-replication-agenda-controls__period-label">{{ loc('TASKS_V2_REPLICATION_AGENDA_PERIOD') }}</TextSm>
			<BInput
				class="tasks-replication-agenda-controls__date"
				:modelValue="fromLabel"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				:ariaLabel="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_FROM')"
				:placeholder="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_FROM')"
				:icon="Outline.CALENDAR_WITH_SLOTS"
				:active="isPickerShown"
				clickable
				@click="handleDateClick"
			/>
			<span class="tasks-replication-agenda-controls__dash">—</span>
			<BInput
				class="tasks-replication-agenda-controls__date"
				:modelValue="toLabel"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				:ariaLabel="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_TO')"
				:placeholder="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_TO')"
				:icon="Outline.CALENDAR_WITH_SLOTS"
				:active="isPickerShown"
				clickable
				@click="handleDateClick"
			/>
			<button
				v-if="hasRange"
				class="tasks-replication-agenda-controls__reset"
				type="button"
				:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_RESET')"
				:title="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_RESET')"
				@click="handleClearRange"
			>
				<BIcon
					:name="Outline.CROSS_M"
					:size="16"
					color="var(--ui-color-base-4)"
					hoverableAlt
					aria-hidden="true"
				/>
			</button>
			<div class="tasks-replication-agenda-controls__funnel">
				<UiButton
					ref="filterButton"
					:size="ButtonSize.SMALL"
					:style="filterButtonStyle"
					:leftIcon="Outline.FILTER_FUNNEL"
					@click="isMenuShown = !isMenuShown"
				/>
				<span
					v-if="isFilterActive"
					class="tasks-replication-agenda-controls__funnel-dot"
					aria-hidden="true"
				></span>
				<BMenu
					v-if="isMenuShown"
					:options="menuOptions"
					@close="isMenuShown = false"
				/>
			</div>
		</div>
	`,
};
