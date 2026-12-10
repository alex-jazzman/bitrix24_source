import { mapState } from 'ui.vue3.pinia';
import { AirButtonStyle, Button as UiButton } from 'ui.vue3.components.button';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';
import { useRequestPublication } from '../../composables/use-request-publication.ts';

// @vue/component
export const RequestPublicationButton = {
	name: 'BizprocdesignerRequestPublicationButton',
	components: { UiButton },
	props: {
		readonly: { type: Boolean, default: false },
	},
	setup(props)
	{
		return useRequestPublication(() => props.readonly);
	},
	computed: {
		...mapState(useDiagramStore, ['hasUnpublishedChanges']),
		buttonStyle()
		{
			return this.hasUnpublishedChanges
				? AirButtonStyle.FILLED
				: AirButtonStyle.OUTLINE_ACCENT_2
			;
		},
	},
	template: `
		<UiButton
			:text="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION')"
			:style="buttonStyle"
			:loading="isChecking"
			:disabled="isDisabled"
			:dataset="{ testid: 'bizprocdesigner-editor-request-publication-button' }"
			@click="requestPublication"
		/>
	`,
};
