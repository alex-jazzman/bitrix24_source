import { computed, defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingsStateContext } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'copilot_fill_fields_contact';

export const CrmSettingsHubCopilotFillFieldsContactSetting = defineComponent({
	name: 'CrmSettingsHubCopilotFillFieldsContactSetting',
	components: {
		CrmSettingsHubToggleSettingView,
	},
	setup(): Object
	{
		const context = useSettingsStateContext();

		return {
			parentDisabled: computed(() => context.isVisible('copilot_fill_item_from_call') && (
				context.get('copilot_fill_item_from_call').raw !== true
				|| context.isPending('copilot_fill_item_from_call')
			)),
		};
	},
	template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_fields_contact"
			:additional-disabled="parentDisabled"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubCopilotFillFieldsContactSetting,
	parentId: 'copilot_fill_item_from_call',
};
