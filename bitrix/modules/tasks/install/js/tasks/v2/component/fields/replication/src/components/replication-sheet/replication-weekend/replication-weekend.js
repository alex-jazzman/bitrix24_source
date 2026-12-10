import { TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { SwitcherSize, type SwitcherOptions } from 'ui.switcher';
import { Switcher } from 'ui.vue3.components.switcher';

import { QuestionMark } from 'tasks.v2.component.elements.question-mark';

// @vue/component
export const ReplicationWeekend = {
	name: 'ReplicationWeekend',
	components: {
		TextMd,
		BIcon,
		Switcher,
		QuestionMark,
	},
	inject: {
		replicateParams: {},
	},
	emits: ['update'],
	setup(): { Outline: typeof Outline }
	{
		return {
			Outline,
		};
	},
	computed: {
		isChecked(): boolean
		{
			return this.replicateParams.workdayOnly === 'Y';
		},
		switcherOptions(): SwitcherOptions
		{
			return {
				size: SwitcherSize.extraSmall,
				useAirDesign: true,
			};
		},
	},
	methods: {
		update(checked: boolean): void
		{
			this.$emit('update', {
				workdayOnly: checked ? 'Y' : 'N',
				matchesWorkTime: checked,
			});
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar')
			{
				return;
			}

			event.preventDefault();
			this.update(!this.isChecked);
		},
	},
	template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CALENDAR"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_WORK_TIME') }}
				</TextMd>
				<QuestionMark :hintText="loc('TASKS_V2_REPLICATION_ROW_WORK_TIME_HINT')"/>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<div
					class="tasks-field-replication-work-time-control"
					role="switch"
					tabindex="0"
					:aria-label="loc('TASKS_V2_REPLICATION_ROW_WORK_TIME')"
					:aria-checked="String(isChecked)"
					data-testid="tasks-replication-weekend-btn"
					@click="update(!isChecked)"
					@keydown="handleKeydown"
				>
					<Switcher
						:isChecked="isChecked"
						:options="switcherOptions"
						aria-hidden="true"
					/>
				</div>
			</div>
		</div>
	`,
};
