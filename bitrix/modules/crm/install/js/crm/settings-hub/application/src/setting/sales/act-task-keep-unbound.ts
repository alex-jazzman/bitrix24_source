import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'act_task_keep_unbound';

export const CrmSettingsHubActTaskKeepUnboundSetting = defineComponent({
	name: 'CrmSettingsHubActTaskKeepUnboundSetting',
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
			setting-id="act_task_keep_unbound"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubActTaskKeepUnboundSetting,
};
