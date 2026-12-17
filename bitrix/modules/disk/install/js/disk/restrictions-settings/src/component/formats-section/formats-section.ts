import { defineComponent, type PropType } from 'ui.vue3';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
// The Vue control lives inside the bundle of its vanilla extension, which its own Vue extension
// does not ask for.
import 'ui.system.checkbox';
import { HeadlineXl, TextSm, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { type FormatPolicy } from '../../model/format-policy/format-policy';
import { FormatPicker } from '../format-picker/format-picker';

import './formats-section.css';

// The checkbox is a bare box, and the text next to it names it through this id.
const NO_EXTENSION_ID = 'disk-restrictions-settings-formats-global-no-extension';

/**
 * The section of the forbidden formats: its title and the card of the global rule, edited right in
 * place and applied by the save of the card.
 */
export const FormatsSection = defineComponent({
	name: 'DiskRestrictionsSettingsFormatsSection',
	components: {
		Alert,
		Checkbox,
		FormatPicker,
		HeadlineXl,
		TextSm,
		TextXs,
		UiButton,
	},
	props: {
		// The global rule as the page edits it: the card adds to it and takes from it in place.
		policy: {
			type: Object as PropType<FormatPolicy>,
			required: true,
		},
		isSaving: {
			type: Boolean,
			default: false,
		},
		// The global rule has edits the saved one does not: the button is offered for them alone.
		canSave: {
			type: Boolean,
			default: false,
		},
		// The refusal of a save made from the card.
		failureText: {
			type: String,
			default: '',
		},
	},
	emits: ['saveGlobal'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			CheckboxSize,
			noExtensionId: NO_EXTENSION_ID,
		};
	},
	data(): { cardHeldFocus: boolean }
	{
		return {
			cardHeldFocus: false,
		};
	},
	watch: {
		/**
		 * The field of the card stands still while its edit is saved and lets the focus go: once the
		 * save is over, the focus is given back, so formats are added one after another.
		 */
		isSaving(isSaving: boolean): void
		{
			const card = this.$refs.globalCard as HTMLElement | undefined;
			if (isSaving)
			{
				this.cardHeldFocus = card?.contains(document.activeElement) ?? false;

				return;
			}

			if (this.cardHeldFocus)
			{
				this.cardHeldFocus = false;
				void this.$nextTick((): void => {
					(card?.querySelector('input') as HTMLInputElement | null)?.focus();
				});
			}
		},
	},
	methods: {
		clearList(): void
		{
			(this.$refs.globalPicker as { clearAll: () => void } | undefined)?.clearAll();
		},
	},
	template: `
		<section class="disk-restrictions-settings-formats" data-testid="disk-restrictions-formats-section">
			<div class="disk-restrictions-settings-formats__heading" data-testid="disk-restrictions-formats-head-box">
				<HeadlineXl tag="h1" class="disk-restrictions-settings-formats__title" data-testid="disk-restrictions-formats-title">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE') }}
				</HeadlineXl>
				<TextXs class="disk-restrictions-settings-formats__subtitle" data-testid="disk-restrictions-formats-subtitle">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_SECTION_SUBTITLE') }}
				</TextXs>
			</div>
			<div
				ref="globalCard"
				class="disk-restrictions-settings-formats__global"
				data-testid="disk-restrictions-formats-global-card"
			>
				<FormatPicker
					ref="globalPicker"
					:policy="policy"
					:withClear="false"
					:busy="isSaving"
				/>
				<div class="disk-restrictions-settings-formats__actions">
					<div class="disk-restrictions-settings-formats__option">
						<Checkbox
							:id="noExtensionId"
							:modelValue="policy.blockNoExtension"
							:disabled="isSaving"
							:size="CheckboxSize.Md"
							data-testid="disk-restrictions-formats-global-no-extension-checkbox"
							@update:modelValue="policy.setBlockNoExtension($event)"
						/>
						<TextSm tag="label" :for="noExtensionId" data-testid="disk-restrictions-formats-global-no-extension-label">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
						</TextSm>
					</div>
					<div class="disk-restrictions-settings-formats__buttons">
						<UiButton
							v-if="policy.extensions.length > 0"
							:text="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_CLEAR')"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							:size="ButtonSize.MEDIUM"
							:dataset="{ testid: 'disk-restrictions-formats-clear-btn' }"
							@click="clearList"
						/>
						<div class="disk-restrictions-settings-formats__save">
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
								:style="AirButtonStyle.FILLED"
								:size="ButtonSize.MEDIUM"
								:disabled="!canSave || isSaving"
								:loading="isSaving"
								:dataset="{ testid: 'disk-restrictions-formats-global-save-btn' }"
								@click="$emit('saveGlobal')"
							/>
						</div>
					</div>
				</div>
				<Alert
					v-if="failureText !== ''"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-formats-save-error"
				>
					{{ failureText }}
				</Alert>
			</div>
		</section>
	`,
});
