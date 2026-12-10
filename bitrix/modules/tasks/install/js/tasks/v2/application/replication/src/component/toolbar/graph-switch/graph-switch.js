import { Text } from 'main.core';
import { TextMd } from 'ui.system.typography.vue';
import { SwitcherSize, type SwitcherOptions } from 'ui.switcher';
import { Switcher } from 'ui.vue3.components.switcher';

import './graph-switch.css';

/**
 * "Schedule graph" toggle of the control bar. Off by default: the section is then a plain
 * list of recurrence rules. Turning it on brings back the period segment columns and
 * everything that reads them - cells, hover detail, the scale panel and the time navigation.
 *
 * Stateless: reflects the prop and emits intent. The state is personal and lives on the
 * server (in the saved grid view), so the section reloads the grid on a toggle.
 *
 * The DS switcher renders a bare control without a label or a keyboard path, so the switch
 * role and its handlers live on the wrapper - as in the task card's ForNewUserSwitcher.
 */
// @vue/component
export const GraphSwitch = {
	name: 'ReplicationGraphSwitch',
	components: {
		Switcher,
		TextMd,
	},
	props: {
		isChecked: {
			type: Boolean,
			required: true,
		},
		isDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:isChecked'],
	data(): Object
	{
		return {
			labelId: `tasks-replication-graph-switch-label-${Text.getRandom()}`,
		};
	},
	computed: {
		options(): SwitcherOptions
		{
			return {
				size: SwitcherSize.extraSmall,
				useAirDesign: true,
			};
		},
	},
	methods: {
		handleClick(): void
		{
			if (!this.isDisabled)
			{
				this.$emit('update:isChecked', !this.isChecked);
			}
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			this.handleClick();
		},
	},
	template: `
		<div
			class="tasks-replication-graph-switch"
			data-testid="tasks-replication-graph-switch"
			role="switch"
			:aria-checked="isChecked"
			:aria-labelledby="labelId"
			:aria-disabled="isDisabled ? 'true' : null"
			tabindex="0"
			@click="handleClick"
			@keydown="handleKeydown"
		>
			<TextMd :id="labelId">
				{{ loc('TASKS_V2_REPLICATION_GRAPH_SWITCH') }}
			</TextMd>
			<Switcher
				:isChecked="isChecked"
				:isDisabled="isDisabled"
				:options="options"
			/>
		</div>
	`,
};
