import { Loc } from 'main.core';
import { InputSize } from 'ui.system.input.vue';
import { TextMd } from 'ui.system.typography.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';

import { UiSelect } from 'tasks.v2.component.elements.select';
import type { Item as SelectItem, MenuOptions } from 'tasks.v2.component.elements.select';
import { ReplicationPeriod, ReplicationMonthlyType } from 'tasks.v2.const';
import { ReplicateCreator } from 'tasks.v2.provider.service.task-service';
import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import { ReplicationInterval } from './interval/interval';
import { ReplicationSettingsMonth } from './replication-settings-month/replication-settings-month';
import { ReplicationSettingsWeek } from './replication-settings-week/replication-settings-week';
import { ReplicationSettingsYear } from './replication-settings-year/replication-settings-year';

import './replication-settings.css';

type Period = $Values<typeof ReplicationPeriod>;

type PeriodSelectItem = SelectItem & {
	component: Object,
};

// @vue/component
export const ReplicationSettings = {
	name: 'ReplicationSettings',
	components: {
		TextMd,
		UiSelect,
		ReplicationInterval,
		ReplicationSettingsMonth,
		ReplicationSettingsWeek,
		ReplicationSettingsYear,
		RichLoc,
	},
	inject: {
		replicateParams: {},
	},
	props: {
		titleBaseKey: {
			type: String,
			default: 'TASKS_V2_REPLICATION_SETTINGS_EVERY',
		},
	},
	emits: ['update'],
	setup(): { InputSize: typeof InputSize }
	{
		return {
			InputSize,
		};
	},
	computed: {
		period: {
			get(): Period
			{
				return this.replicateParams.period;
			},
			set(period: Period): void
			{
				const prevPeriod = this.replicateParams.period;
				const defaultTabData = this.getDefaultTabData(period);

				this.update({
					period,
					...this.getEmptyPrevTabData(prevPeriod),
					...defaultTabData,
					...(prevPeriod === ReplicationPeriod.Yearly
						? {}
						: this.getIntervalData(period, this.interval, defaultTabData.monthlyType)
					),
				});
			},
		},
		interval: {
			get(): number
			{
				switch (this.period)
				{
					case ReplicationPeriod.Daily:
						return this.replicateParams.everyDay || 1;
					case ReplicationPeriod.Weekly:
						return this.replicateParams.everyWeek || 1;
					case ReplicationPeriod.Monthly:
						return (
							this.replicateParams.monthlyType === ReplicationMonthlyType.Absolute
								? this.replicateParams.monthlyMonthNum1
								: this.replicateParams.monthlyMonthNum2
						) || 1;
					default:
						return 1;
				}
			},
			set(value: number): void
			{
				switch (this.period)
				{
					case ReplicationPeriod.Daily:
						this.update({ everyDay: value });
						break;
					case ReplicationPeriod.Weekly:
						this.update({ everyWeek: value });
						break;
					case ReplicationPeriod.Monthly:
						if (this.replicateParams.monthlyType === ReplicationMonthlyType.Absolute)
						{
							this.update({ monthlyMonthNum1: value });
						}
						else
						{
							this.update({ monthlyMonthNum2: value });
						}
						break;
					default:
						break;
				}
			},
		},
		selectWidth(): number
		{
			return 160;
		},
		showInterval(): boolean
		{
			return this.period !== ReplicationPeriod.Yearly;
		},
		title(): string
		{
			return this.loc(this.titleMessageKey);
		},
		titleMessageKey(): string
		{
			if (this.period === ReplicationPeriod.Yearly)
			{
				return `${this.titleBaseKey}_YEAR`;
			}

			const pluralForm = Loc.getPluralForm(this.interval);
			if (pluralForm === 0)
			{
				const gender = this.period === ReplicationPeriod.Weekly ? 'FEM' : 'MASC';

				return `${this.titleBaseKey}_${gender}_PLURAL_0`;
			}

			return `${this.titleBaseKey}_PLURAL_${pluralForm}`;
		},
		items(): PeriodSelectItem[]
		{
			return [
				{
					id: ReplicationPeriod.Daily,
					title: this.unitTitle(ReplicationPeriod.Daily),
					component: null,
				},
				{
					id: ReplicationPeriod.Weekly,
					title: this.unitTitle(ReplicationPeriod.Weekly),
					component: ReplicationSettingsWeek,
				},
				{
					id: ReplicationPeriod.Monthly,
					title: this.unitTitle(ReplicationPeriod.Monthly),
					component: ReplicationSettingsMonth,
				},
				{
					id: ReplicationPeriod.Yearly,
					title: this.unitTitle(ReplicationPeriod.Yearly),
					component: ReplicationSettingsYear,
				},
			];
		},
		item(): PeriodSelectItem
		{
			return this.items.find(({ id }) => id === this.replicateParams.period) ?? this.items[0];
		},
		menuOptions(): MenuOptions
		{
			return {
				width: this.selectWidth,
			};
		},
	},
	methods: {
		update(params: Partial<TaskReplicateParams>): void
		{
			this.$emit('update', params);
		},
		unitTitle(period: Period): string
		{
			const unit = {
				[ReplicationPeriod.Daily]: 'DAY',
				[ReplicationPeriod.Weekly]: 'WEEK',
				[ReplicationPeriod.Monthly]: 'MONTH',
				[ReplicationPeriod.Yearly]: 'YEAR',
			}[period];

			return Loc.getMessagePlural(`TASKS_V2_REPLICATION_SETTINGS_UNIT_${unit}`, this.interval);
		},
		onSelectItem(selectedItem: PeriodSelectItem): void
		{
			const prevPeriod = this.replicateParams.period;
			const newPeriod = selectedItem.id;

			if (prevPeriod === newPeriod)
			{
				return;
			}

			const defaultTabData = this.getDefaultTabData(newPeriod);

			this.update({
				period: newPeriod,
				...this.getEmptyPrevTabData(prevPeriod),
				...defaultTabData,
				...(prevPeriod === ReplicationPeriod.Yearly
					? {}
					: this.getIntervalData(newPeriod, this.interval, defaultTabData.monthlyType)
				),
			});
		},
		getIntervalData(period: Period, interval: number, monthlyType: ?string): Partial<TaskReplicateParams>
		{
			switch (period)
			{
				case ReplicationPeriod.Daily:
					return { everyDay: interval };
				case ReplicationPeriod.Weekly:
					return { everyWeek: interval };
				case ReplicationPeriod.Monthly:
					return monthlyType === ReplicationMonthlyType.Relative
						? { monthlyMonthNum2: interval }
						: { monthlyMonthNum1: interval };
				default:
					return {};
			}
		},
		getEmptyPrevTabData(prevPeriod: Period): Partial<TaskReplicateParams>
		{
			switch (prevPeriod)
			{
				case ReplicationPeriod.Daily:
					return ReplicateCreator.createReplicateParamsDaily();
				case ReplicationPeriod.Weekly:
					return ReplicateCreator.createReplicateParamsWeekly();
				case ReplicationPeriod.Monthly:
					return ReplicateCreator.createReplicateParamsMonthly();
				case ReplicationPeriod.Yearly:
					return ReplicateCreator.createReplicateParamsYearly();
				default:
					return {};
			}
		},
		getDefaultTabData(period: Period): Partial<TaskReplicateParams>
		{
			switch (period)
			{
				case ReplicationPeriod.Daily:
					return ReplicateCreator.createDefaultReplicationParamsDaily();
				case ReplicationPeriod.Weekly:
					return ReplicateCreator.createDefaultReplicationParamsWeekly();
				case ReplicationPeriod.Monthly:
					return ReplicateCreator.createDefaultReplicationParamsMonthly();
				case ReplicationPeriod.Yearly:
					return ReplicateCreator.createDefaultReplicationParamsYearly();
				default:
					return {};
			}
		},
	},
	template: `
		<div class="tasks-field-replication-settings">
			<div class="tasks-field-replication-repeat-select">
				<TextMd tag="div">
					<RichLoc
						class="tasks-field-replication-repeat-phrase"
						:text="title"
						:placeholder="['[interval/]', '[unit/]']"
					>
						<template #interval>
							<ReplicationInterval
								v-if="showInterval"
								v-model:interval="interval"
								:period="period"
							/>
						</template>
						<template #unit>
							<div class="tasks-field-replication-period-select">
								<UiSelect
									:item="item"
									:items="items"
									:ariaLabel="loc('TASKS_V2_REPLICATION_PERIOD_ARIA')"
									:size="InputSize.Md"
									:style="{ width: selectWidth }"
									:menuOptions="menuOptions"
									data-testid="tasks-replication-period-select"
									@update:item="onSelectItem"
								/>
							</div>
						</template>
					</RichLoc>
				</TextMd>
			</div>
			<component
				:is="item.component"
				@update="$emit('update', $event)"
			/>
		</div>
	`,
};
