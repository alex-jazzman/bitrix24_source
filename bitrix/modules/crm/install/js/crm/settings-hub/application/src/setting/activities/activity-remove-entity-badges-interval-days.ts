import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSelectSettingView } from '../../component/setting-view/select-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'activity_remove_entity_badges_interval_days';

export const CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting = defineComponent({
	name: 'CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting',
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
			setting-id="activity_remove_entity_badges_interval_days"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting,
};
