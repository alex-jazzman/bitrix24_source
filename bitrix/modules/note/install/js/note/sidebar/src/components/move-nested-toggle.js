import { Vue as CheckboxVue } from 'ui.system.checkbox';

let toggleCount = 0;

// "With nested articles" of the "Move article" window: whether what lies under the moved articles goes
// along. Unticked, it says what becomes of the nested articles instead.
export const MoveNestedToggle = {
	name: 'MoveNestedToggle',
	components: {
		UiCheckbox: CheckboxVue.Checkbox,
	},
	props: {
		checked: { type: Boolean, required: true },
		disabled: { type: Boolean, default: false },
		label: { type: String, required: true },
		keepsChildren: { type: String, required: true },
	},
	emits: ['update:checked'],
	data(): Object
	{
		toggleCount += 1;

		return {
			inputId: `note-move-dialog-nested-${toggleCount}`,
			noteId: `note-move-dialog-nested-note-${toggleCount}`,
		};
	},
	template: `
		<div class="note-move-dialog__nested" data-testid="note-move-dialog-nested">
			<div class="note-move-dialog__nested-row">
				<UiCheckbox
					:id="inputId"
					:model-value="checked"
					:disabled="disabled"
					:aria-describedby="checked ? null : noteId"
					data-testid="note-move-dialog-nested-input"
					@update:model-value="$emit('update:checked', $event)"
				/>
				<label :for="inputId" class="note-move-dialog__nested-label">{{ label }}</label>
			</div>
			<p
				v-if="!checked"
				:id="noteId"
				class="note-move-dialog__nested-note"
				data-testid="note-move-dialog-nested-note"
			>{{ keepsChildren }}</p>
		</div>
	`,
};
