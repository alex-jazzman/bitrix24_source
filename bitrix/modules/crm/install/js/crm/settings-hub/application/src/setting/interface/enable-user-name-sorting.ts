import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'enable_user_name_sorting';

export const CrmSettingsHubEnableUserNameSortingSetting = defineComponent({
	name: 'CrmSettingsHubEnableUserNameSortingSetting',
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
			setting-id="enable_user_name_sorting"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubEnableUserNameSortingSetting,
};
