import { Dom, Type } from 'main.core';

import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { TextMd } from 'ui.system.typography.vue';

import { formatCreateOffset } from '../../../lib/create-offset-label';

import { ReplicationCreateOffsetPopup } from './replication-create-offset-popup';

import './replication-create-offset.css';

// @vue/component
export const ReplicationCreateOffset = {
	name: 'ReplicationCreateOffset',
	components: {
		BInput,
		TextMd,
		ReplicationCreateOffsetPopup,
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
	data(): Object
	{
		return {
			isPopupShown: false,
		};
	},
	computed: {
		createOffset(): number
		{
			return Type.isNumber(this.replicateParams.createOffset) ? this.replicateParams.createOffset : 0;
		},
		offsetLabel(): string
		{
			return formatCreateOffset(this.createOffset);
		},
	},
	watch: {
		isPopupShown(): void
		{
			void this.$nextTick(this.syncAria);
		},
	},
	mounted(): void
	{
		this.syncAria();
	},
	methods: {
		syncAria(): void
		{
			const trigger = this.$refs.offset?.$el;
			const input = trigger?.querySelector('input');
			if (!trigger || !input)
			{
				return;
			}

			Dom.attr(trigger, 'role', 'button');
			Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL'));
			Dom.attr(trigger, 'aria-haspopup', 'dialog');
			Dom.attr(trigger, 'aria-expanded', String(this.isPopupShown));
			Dom.attr(trigger, 'tabindex', '0');
			Dom.attr(input, 'tabindex', '-1');
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (!['Enter', ' '].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.isPopupShown = true;
		},
		updateOffset(createOffset: number): void
		{
			this.$emit('update', { createOffset });
		},
	},
	template: `
		<div class="tasks-field-replication-row tasks-field-replication-create-offset">
			<TextMd tag="span" className="tasks-field-replication-secondary">
				{{ loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL') }}
			</TextMd>
			<BInput
				ref="offset"
				class="tasks-field-replication-value-select"
				:modelValue="offsetLabel"
				:design="InputDesign.Naked"
				:size="InputSize.Md"
				readonly
				clickable
				dropdown
				:active="isPopupShown"
				:ariaLabel="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL')"
				data-testid="tasks-replication-create-offset-btn"
				@click="isPopupShown = true"
				@keydown="handleKeydown"
			/>
			<ReplicationCreateOffsetPopup
				v-if="isPopupShown"
				:createOffset
				:bindElement="$refs.offset.$el"
				@update:createOffset="updateOffset"
				@close="isPopupShown = false"
			/>
		</div>
	`,
};
