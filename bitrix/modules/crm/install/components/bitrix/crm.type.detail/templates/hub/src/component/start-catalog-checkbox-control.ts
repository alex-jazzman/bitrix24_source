import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { TextSm, TextXs } from 'ui.system.typography.vue';

import { type ScalarRecord } from 'crm.settings-hub';

import { type HubBaseline } from '../lib/hub-baseline/hub-baseline';

export const CrmTypeHubStartCatalogCheckboxControl = defineComponent({
	name: 'CrmTypeHubStartCatalogCheckboxControl',
	components: { TextSm, TextXs },
	mixins: [locMixin],
	props: {
		descriptor: {
			type: Object as PropType<ScalarRecord>,
			required: true,
		},
		snapshot: {
			type: Object as PropType<HubBaseline>,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		description: {
			type: String,
			default: '',
		},
	},
	emits: ['update'],
	computed: {
		checked(): boolean
		{
			return Boolean(this.snapshot[this.descriptor.valueKey]);
		},
		isDisabled(): boolean
		{
			return this.disabled || this.readOnly;
		},
		inputId(): string
		{
			return `crm-type-hub-start-catalog-checkbox-${this.descriptor.id}`;
		},
		labelId(): string
		{
			return `${this.inputId}-label`;
		},
		descriptionId(): string
		{
			return `${this.inputId}-description`;
		},
	},
	methods: {
		handleChange(event: Event): void
		{
			this.$emit('update', (event.target as HTMLInputElement).checked);
		},
	},
	template: `
		<div class="crm-type-hub-start-catalog-checkbox-control">
			<label
				class="crm-type-hub-start-catalog-checkbox-control__label"
				:for="inputId"
			>
				<input
					:id="inputId"
					type="checkbox"
					:checked="checked"
					:disabled="isDisabled"
					:aria-describedby="description ? descriptionId : null"
					:data-testid="'crm-type-hub-start-catalog-checkbox-' + descriptor.id"
					@change="handleChange"
				/>
				<TextSm :id="labelId" class="crm-type-hub-start-catalog-checkbox-control__title">
					{{ loc(descriptor.title) }}
				</TextSm>
			</label>
			<TextXs
				v-if="description"
				:id="descriptionId"
				class="crm-type-hub-start-catalog-checkbox-control__description"
			>
				{{ loc(description) }}
			</TextXs>
		</div>
	`,
});
