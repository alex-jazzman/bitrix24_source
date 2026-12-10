import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'enable_slider';

export const CrmSettingsHubEnableSliderSetting = defineComponent({
	name: 'CrmSettingsHubEnableSliderSetting',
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
			setting-id="enable_slider"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubEnableSliderSetting,
};
