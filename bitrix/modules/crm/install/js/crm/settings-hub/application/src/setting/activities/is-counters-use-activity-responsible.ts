import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSelectSettingView } from '../../component/setting-view/select-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'is_counters_use_activity_responsible';

export const CrmSettingsHubIsCountersUseActivityResponsibleSetting = defineComponent({
	name: 'CrmSettingsHubIsCountersUseActivityResponsibleSetting',
	components: {
		CrmSettingsHubSelectSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubSelectSettingView
			setting-id="is_counters_use_activity_responsible"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubIsCountersUseActivityResponsibleSetting,
};
