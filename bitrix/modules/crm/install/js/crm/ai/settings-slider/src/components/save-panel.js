// @vue/component
export const SavePanel = {
	name: 'SavePanel',
	emits: ['save', 'cancel'],
	props: {
		saving: {
			type: Boolean,
			default: false,
		},
		saveDisabled: {
			type: Boolean,
			default: false,
		},
	},
	// language=Vue
	template: `
		<div class="crm-ai-settings-slider__save-panel">
			<button
				type="button"
				:class="[
					'ui-btn ui-btn-md ui-btn-no-caps --air --style-filled',
					{ 'ui-btn-wait': saving },
				]"
				:disabled="saveDisabled"
				@click="$emit('save')"
			>
				<span class="ui-btn-text">
					{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SAVE_BUTTON') }}
				</span>
			</button>
			<button
				type="button"
				class="ui-btn ui-btn-md ui-btn-no-caps --air --style-plain"
				:disabled="saving"
				@click="$emit('cancel')"
			>
				<span class="ui-btn-text">
					{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_CANCEL_BUTTON') }}
				</span>
			</button>
		</div>
	`,
};
