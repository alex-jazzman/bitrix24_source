import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'enable_auto_using_finished_lead';

export const CrmSettingsHubEnableAutoUsingFinishedLeadSetting = defineComponent({
	name: 'CrmSettingsHubEnableAutoUsingFinishedLeadSetting',
	components: {
		CrmSettingsHubToggleSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_auto_using_finished_lead"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubEnableAutoUsingFinishedLeadSetting,
};
