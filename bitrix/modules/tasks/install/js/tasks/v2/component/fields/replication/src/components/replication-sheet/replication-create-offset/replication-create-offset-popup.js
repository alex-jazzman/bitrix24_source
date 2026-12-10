import { Loc, Type } from 'main.core';
import type { PopupOptions } from 'main.popup';

import { Popup } from 'ui.vue3.components.popup';
import { BInput } from 'ui.system.input.vue';
import { Chip, ChipDesign } from 'ui.system.chip.vue';
import { TextMd, TextSm } from 'ui.system.typography.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';

import './replication-create-offset.css';

const MaxOffsetDays = 999;

// @vue/component
export const ReplicationCreateOffsetPopup = {
	name: 'ReplicationCreateOffsetPopup',
	components: {
		Popup,
		BInput,
		Chip,
		RichLoc,
		TextMd,
		TextSm,
	},
	props: {
		createOffset: {
			type: Number,
			default: 0,
		},
		bindElement: {
			type: HTMLElement,
			required: true,
		},
	},
	emits: ['update:createOffset', 'close'],
	setup(): { ChipDesign: typeof ChipDesign }
	{
		return {
			ChipDesign,
		};
	},
	data(): Object
	{
		return {
			offsetValue: '',
		};
	},
	computed: {
		options(): PopupOptions
		{
			return {
				id: 'tasks-field-replication-create-offset-popup',
				bindElement: this.bindElement,
				width: 300,
				padding: 24,
				offsetTop: 5,
				targetContainer: document.body,
				focusTrap: true,
				closeByEsc: true,
				ariaLabel: this.loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL'),
			};
		},
		offsetLabel(): string
		{
			return Loc.getMessagePlural('TASKS_V2_REPLICATION_CREATE_OFFSET_UNIT', Number(this.offsetValue) || 0);
		},
	},
	created(): void
	{
		this.offsetValue = this.createOffset > 0 ? String(this.createOffset) : '';
	},
	methods: {
		applyDeadlineDay(): void
		{
			this.$emit('update:createOffset', 0);
			this.$emit('close');
		},
		handleInput(): void
		{
			const digits = this.offsetValue.replaceAll(/\D/g, '');
			const offset = Number.parseInt(digits, 10);
			if (Type.isInteger(offset) && offset > MaxOffsetDays)
			{
				this.offsetValue = String(MaxOffsetDays);
			}
			else
			{
				this.offsetValue = digits;
			}

			this.$emit('update:createOffset', Number(this.offsetValue) || 0);
		},
	},
	template: `
		<Popup :options @close="$emit('close')">
			<TextSm tag="div" className="tasks-field-replication-create-offset-text">
				{{ loc('TASKS_V2_REPLICATION_CREATE_OFFSET_POPUP_TEXT') }}
			</TextSm>
			<div class="tasks-field-replication-create-offset-chips">
				<Chip
					:text="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_DEADLINE_DAY')"
					:design="ChipDesign.Outline"
					:compact="false"
					@click="applyDeadlineDay"
				/>
			</div>
			<TextMd tag="div" className="tasks-field-replication-create-offset-phrase">
				<RichLoc
					class="tasks-field-replication-create-offset-custom"
					:text="offsetLabel"
					placeholder="[offset/]"
				>
					<template #offset>
						<BInput
							v-model="offsetValue"
							:label="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_CUSTOM')"
							:ariaLabel="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_ARIA')"
							placeholder="0"
							stretched
							@input="handleInput"
						/>
					</template>
				</RichLoc>
			</TextMd>
		</Popup>
	`,
};
