import { mapGetters } from 'ui.vue3.vuex';

import { Model } from 'booking.const';
import { EmptyRichLoc } from 'booking.component.help-desk-loc';
import { UiErrorMessage } from 'booking.component.ui-error-message';

import '../css/name-field.css';

// @vue/component
export const NameField = {
	name: 'ResourceNameField',
	components: {
		UiErrorMessage,
		EmptyRichLoc,
	},
	props: {
		resourceName: { type: String, default: '' },
		invalid: { type: Boolean, default: false },
	},
	emits: ['nameUpdate'],
	computed: {
		...mapGetters({
			isCopyMode: `${Model.ResourceCreationWizard}/isCopyMode`,
			invalidIntegrationCalendarRoom: `${Model.ResourceCreationWizard}/invalidIntegrationCalendarRoom`,
		}),
		localName: {
			get(): string
			{
				return this.resourceName;
			},
			set(value: string): void
			{
				this.$emit('nameUpdate', value);
			},
		},
		descriptionId(): string | null
		{
			return this.isCopyMode ? 'brcw-settings-resource-name-description' : null;
		},
	},
	mounted(): void
	{
		// on the way back from a rejected room the integration field claims focus itself
		if (!this.isCopyMode || this.invalidIntegrationCalendarRoom)
		{
			return;
		}

		const input = this.$refs.nameInput;

		input?.focus();
		input?.select();
	},
	template: `
		<div class="ui-form-row booking--rcw--name-field">
			<div class="ui-form-label">
				<label class="ui-ctl-label-text" for="brcw-settings-resource-name">
					{{ loc('BRCW_SETTINGS_CARD_NAME_LABEL') }}
				</label>
			</div>
			<div class="ui-form-content booking--rcw--field-with-validation">
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<input
						ref="nameInput"
						data-id="brcw-settings-resource-name-input"
						v-model.trim="localName"
						id="brcw-settings-resource-name"
						type="text"
						class="ui-ctl-element"
						:class="{ '--error': invalid }"
						:placeholder="loc('BRCW_SETTINGS_CARD_NAME_LABEL')"
						:aria-describedby="descriptionId"
					/>
				</div>
				<div
					v-if="isCopyMode"
					:id="descriptionId"
					class="booking--rcw--resource-name-description"
					data-testid="booking-resource-wizard-name-copy-hint"
				>
					{{ loc('BRCW_SETTINGS_CARD_NAME_COPY_DESCRIPTION') }}
				</div>
				<UiErrorMessage
					v-if="invalid"
					data-testid="booking-resource-wizard-name-error"
					:message="loc('BRCW_SETTINGS_CARD_REQUIRED_FIELD')"
				/>
			</div>
		</div>
	`,
};
