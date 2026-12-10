import { Loc, Type } from 'main.core';

import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { TextMd, TextXs } from 'ui.system.typography.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';

import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

// @vue/component
export const ReplicationAfterCompletion = {
	name: 'ReplicationAfterCompletion',
	components: {
		BInput,
		TextMd,
		TextXs,
		RichLoc,
	},
	inject: {
		replicateParams: {},
	},
	emits: ['update'],
	setup(): { InputDesign: typeof InputDesign, InputSize: typeof InputSize }
	{
		return {
			InputDesign,
			InputSize,
		};
	},
	computed: {
		completionDelay(): number
		{
			return Type.isNumber(this.replicateParams.completionDelay) ? this.replicateParams.completionDelay : 0;
		},
		delayLabel(): string
		{
			return Loc.getMessagePlural('TASKS_V2_REPLICATION_COMPLETION_DELAY', this.completionDelay);
		},
		// zero is the default, so the field shows it as a placeholder instead of a typed value
		delayValue(): string
		{
			return this.isImmediately ? '' : String(this.completionDelay);
		},
		isImmediately(): boolean
		{
			return this.completionDelay === 0;
		},
	},
	methods: {
		update(params: Partial<TaskReplicateParams>): void
		{
			this.$emit('update', params);
		},
		updateDelay(value: string): void
		{
			const digits = String(value).replaceAll(/\D/g, '');
			let delay = parseInt(digits, 10);
			if (!Type.isInteger(delay) || delay < 0)
			{
				delay = 0;
			}

			this.update({ completionDelay: delay });
		},
	},
	template: `
		<div class="tasks-field-replication-settings">
			<div class="tasks-field-replication-section">
				<TextMd tag="div" className="tasks-field-replication-row tasks-field-replication-secondary">
					<RichLoc
						class="tasks-field-replication-row"
						:text="delayLabel"
						:placeholder="['[count/]']"
					>
						<template #count>
							<BInput
								:modelValue="delayValue"
								placeholder="0"
								:ariaLabel="loc('TASKS_V2_REPLICATION_COMPLETION_DELAY_ARIA')"
								:size="InputSize.Md"
								:design="InputDesign.Grey"
								style="max-width: 4em; padding-bottom: 0;"
								@blur="updateDelay($event.target.value)"
							/>
						</template>
					</RichLoc>
				</TextMd>
				<TextXs v-if="isImmediately" tag="div" className="tasks-field-replication-secondary">
					{{ loc('TASKS_V2_REPLICATION_COMPLETION_DELAY_IMMEDIATELY') }}
				</TextXs>
			</div>
		</div>
	`,
};
