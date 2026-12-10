import { Dom, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { TextMd } from 'ui.system.typography.vue';
import { BMenu, type MenuOptions, type MenuItemOptions } from 'ui.system.menu.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';

import { ReplicationRepeatTill } from 'tasks.v2.const';
import { calendar } from 'tasks.v2.lib.calendar';

import { ReplicationDatepicker } from '../replication-datepicker/replication-datepicker';
import './replication-finish.css';

type RepeatTill = 'endless' | 'times' | 'date';
type ReplicateParamsPatch = {
	repeatTill?: RepeatTill,
	times?: ?number,
	endless?: ?boolean,
	endDate?: ?string,
	endTs?: number,
};

// @vue/component
export const ReplicationFinish = {
	name: 'ReplicationFinish',
	components: {
		BIcon,
		BInput,
		BMenu,
		ReplicationDatepicker,
		RichLoc,
		TextMd,
	},
	inject: {
		replicateParams: {},
	},
	emits: ['update'],
	setup(): Object
	{
		return {
			Outline,
			InputDesign,
			InputSize,
			ReplicationRepeatTill,
		};
	},
	data(): { prevTimes: number, isDatepickerOpened: boolean, isMenuShown: boolean }
	{
		return {
			isDatepickerOpened: false,
			isMenuShown: false,
			prevTimes: this.replicateParams.times || 1,
		};
	},
	computed: {
		repeatTill: {
			get(): RepeatTill
			{
				return this.replicateParams.repeatTill;
			},
			set(value: RepeatTill): void
			{
				const prevValue = this.repeatTill;

				this.update({ repeatTill: value });

				if (prevValue !== value)
				{
					this.updateFieldsByRepeatTill(value);
				}
			},
		},
		finishItems(): MenuItemOptions[]
		{
			const items = [
				{
					id: ReplicationRepeatTill.Endless,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_HAND'),
				},
				{
					id: ReplicationRepeatTill.Times,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_TIMES'),
				},
				{
					id: ReplicationRepeatTill.Date,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_DATE'),
				},
			];

			return items.map((option) => ({
				id: option.id,
				title: option.value,
				isSelected: option.id === this.repeatTill,
				onClick: (): void => {
					this.repeatTill = option.id;
					this.isMenuShown = false;
				},
			}));
		},
		currentFinishItem(): ?MenuItemOptions
		{
			return this.finishItems.find((item) => item.id === this.repeatTill);
		},
		options(): MenuOptions
		{
			return {
				id: 'replication-finish-type-popup',
				bindElement: this.$refs.finishType.$el,
				items: this.finishItems,
				offsetTop: 5,
				targetContainer: document.body,
			};
		},
		endDateTs(): number
		{
			return Type.isNil(this.replicateParams.endTs)
				? (Date.now() + 5 * 24 * 60 * 60 * 1000)
				: this.replicateParams.endTs;
		},
		endDateLabel(): string
		{
			return this.endDateTs
				? calendar.formatDate(this.endDateTs)
				: this.loc('TASKS_V2_REPLICATION_FINISH_DATE_UNSET');
		},
	},
	watch: {
		isMenuShown(): void
		{
			void this.$nextTick(this.syncFinishTypeAria);
		},
		isDatepickerOpened(): void
		{
			void this.$nextTick(this.syncEndDateAria);
		},
	},
	mounted(): void
	{
		this.syncFinishTypeAria();
		this.syncEndDateAria();
	},
	methods: {
		syncTriggerAria(refName: string, role: string, hasPopup: string, expanded: boolean): void
		{
			const trigger = this.$refs[refName]?.$el;
			const input = trigger?.querySelector('input');
			if (!trigger || !input)
			{
				return;
			}

			Dom.attr(trigger, 'role', role);
			Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_FINISH'));
			Dom.attr(trigger, 'aria-haspopup', hasPopup);
			Dom.attr(trigger, 'aria-expanded', String(expanded));
			Dom.attr(trigger, 'tabindex', '0');
			Dom.attr(input, 'tabindex', '-1');
		},
		syncFinishTypeAria(): void
		{
			this.syncTriggerAria('finishType', 'combobox', 'menu', this.isMenuShown);
		},
		syncEndDateAria(): void
		{
			this.syncTriggerAria('datepickerFinishOpener', 'button', 'dialog', this.isDatepickerOpened);
		},
		handleFinishTypeKeydown(event: KeyboardEvent): void
		{
			if (!['Enter', ' ', 'ArrowDown'].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.isMenuShown = !this.isMenuShown;
		},
		handleEndDateKeydown(event: KeyboardEvent): void
		{
			if (!['Enter', ' '].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.togglePopup();
		},
		update(params: ReplicateParamsPatch): void
		{
			this.$emit('update', params);
		},
		updateTimes(value: string): void
		{
			let times = parseInt(value.replaceAll(/\D/g, ''), 10) ?? 0;

			if (!Type.isInteger(times) || times < 1)
			{
				times = this.prevTimes;
			}

			this.prevTimes = times;
			this.update({ times });
		},
		updateEndDate(endTs: number): void
		{
			this.update({ endTs });
		},
		updateFieldsByRepeatTill(repeatTill: RepeatTill): void
		{
			if (repeatTill === ReplicationRepeatTill.Endless)
			{
				this.update({
					times: null,
					endless: null,
				});
			}

			if (repeatTill === ReplicationRepeatTill.Times)
			{
				this.prevTimes = 1;
				this.update({
					times: 1,
					endDate: null,
				});
			}

			if (repeatTill === ReplicationRepeatTill.Date)
			{
				this.update({
					times: null,
					endDate: DateTimeFormat.format('m-d-Y', (Date.now() + 5 * 24 * 60 * 60 * 1000) / 1000),
				});
			}
		},
		togglePopup(): void
		{
			this.isDatepickerOpened = !this.isDatepickerOpened;
		},
		isRowActive(repeatTill: RepeatTill): boolean
		{
			return repeatTill === this.repeatTill;
		},
	},
	template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.HOURGLASS"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_FINISH') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="finishType"
					class="tasks-field-replication-value-select"
					:modelValue="currentFinishItem?.title || ''"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isMenuShown"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_FINISH')"
					data-testid="tasks-replication-finish-type-select"
					@click="isMenuShown = true"
					@keydown="handleFinishTypeKeydown"
				/>
				<BMenu v-if="isMenuShown" :options @vue:mounted="syncFinishTypeAria" @close="isMenuShown = false"/>
				<RichLoc
					v-if="isRowActive(ReplicationRepeatTill.Times)"
					class="tasks-field-replication-rich-value"
					:text="loc('TASKS_V2_REPLICATION_FINISH_TIMES_UNIT')"
					placeholder="[count/]"
				>
					<template #count>
						<BInput
							:modelValue="String(replicateParams.times ?? '')"
							:ariaLabel="loc('TASKS_V2_REPLICATION_FINISH_TIMES_ARIA')"
							:size="InputSize.Md"
							:design="InputDesign.Grey"
							data-testid="tasks-replication-times-input"
							style="max-width: 4em; padding-bottom: 0;"
							@blur="updateTimes($event.target.value)"
						/>
					</template>
				</RichLoc>
				<template v-if="isRowActive(ReplicationRepeatTill.Date)">
					<BInput
						ref="datepickerFinishOpener"
						class="tasks-field-replication-value-select"
						:modelValue="endDateLabel"
						:design="InputDesign.Naked"
						:size="InputSize.Md"
						readonly
						clickable
						dropdown
						:active="isDatepickerOpened"
						:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_FINISH')"
						data-testid="tasks-replication-finish-date-btn"
						@click="togglePopup"
						@keydown="handleEndDateKeydown"
					/>
					<ReplicationDatepicker
						v-if="isDatepickerOpened"
						class="tasks-field-replication-value-picker"
						:dateTs="endDateTs"
						:bindElement="$refs.datepickerFinishOpener.$el"
						@update:dateTs="updateEndDate"
						@close="isDatepickerOpened = false"
					/>
				</template>
			</div>
		</div>
	`,
};
