import { Dom } from 'main.core';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { defineComponent } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { AutosavePermissions, FIELD_WRITE_DELAY } from '../../feature/autosave-permissions/autosave-permissions';
import { useNotePermissionsStore } from '../../model/permissions';

import './name-field.css';

const NAME_MAX_LENGTH = 255;

/**
 * The name of the knowledge base is the heading of the window: it stands over the tab bar, so it is
 * seen and edited whichever tab is open.
 */
export const NotePermissionsNameField = defineComponent({
	name: 'NotePermissionsNameField',
	components: { BInput },
	setup(): Object
	{
		return { InputDesign, InputSize };
	},
	computed: {
		...mapState(useNotePermissionsStore, ['name']),
	},
	mounted(): void
	{
		this.markNameInput();
	},
	methods: {
		...mapActions(useNotePermissionsStore, ['setName']),

		// A field applies itself once the typing stops; the batch it starts is the batch of the tab.
		changeName(name: string): void
		{
			this.setName(name);
			AutosavePermissions.schedule(FIELD_WRITE_DELAY);
		},

		// The e2e page object and the window CSS address the field itself, while BInput hands its own
		// class down to the wrapper it renders around the field. The name of the field is set here
		// too: in the heading of the window there is no label beside it to carry one.
		markNameInput(): void
		{
			const input = (this.$refs.nameField as HTMLElement | undefined)?.querySelector('input');
			if (!input)
			{
				return;
			}

			Dom.addClass(input, 'note-permissions-popup__name-input');
			Dom.attr(input, 'aria-label', this.loc('NOTE_PERMISSIONS_POPUP_NAME_PLACEHOLDER'));
			input.maxLength = NAME_MAX_LENGTH;
			input.focus();
		},
	},
	template: `
		<div ref="nameField" class="note-permissions-popup__name">
			<BInput
				:modelValue="name"
				:design="InputDesign.Naked"
				:size="InputSize.Lg"
				:placeholder="loc('NOTE_PERMISSIONS_POPUP_NAME_PLACEHOLDER')"
				stretched
				@update:modelValue="changeName"
			/>
		</div>
	`,
});
