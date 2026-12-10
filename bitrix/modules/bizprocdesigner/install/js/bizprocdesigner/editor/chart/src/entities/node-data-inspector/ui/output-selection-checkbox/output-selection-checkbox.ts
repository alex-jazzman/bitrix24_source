import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';

import './style.css';

export const OutputSelectionCheckbox = defineComponent({
	name: 'BizprocdesignerOutputSelectionCheckbox',
	components: { Checkbox },
	inject: {
		selectionControl: { from: 'bizprocdesignerOutputSelection', default: null },
	},
	props: {
		selection: { type: Object, required: true },
		disabled: { type: Boolean, default: false },
		label: { type: String, required: true },
	},
	emits: ['change'],
	setup()
	{
		return { CheckboxSize };
	},
	computed: {
		isDisabled()
		{
			return this.disabled || this.selection.keys.length === 0 || this.selectionControl?.isDisabled() === true;
		},
		accessibleName()
		{
			return Loc.getMessage('BIZPROCDESIGNER_EDITOR_OUTPUT_SELECTION_LABEL', { '#NAME#': this.label });
		},
	},
	methods: {
		handleChange(selected)
		{
			if (this.isDisabled)
			{
				return;
			}

			const intent = { keys: this.selection.keys, selected };
			this.$emit('change', intent);
			this.selectionControl?.change(intent);
		},
	},
	template: `
		<div
			class="bizprocdesigner-output-selection-checkbox"
			@click.stop
			@mousedown.stop
			@pointerdown.stop
			@keydown.stop
		>
			<Checkbox
				:modelValue="selection.state === 'all'"
				:indeterminate="selection.state === 'partial'"
				:disabled="isDisabled"
				:size="CheckboxSize.Sm"
				:aria-label="accessibleName"
				@update:modelValue="handleChange"
			/>
		</div>
	`,
});
