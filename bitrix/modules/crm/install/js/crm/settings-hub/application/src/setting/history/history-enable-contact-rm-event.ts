import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'history_enable_contact_rm_event';

export const CrmSettingsHubHistoryEnableContactRmEventSetting = defineComponent({
	name: 'CrmSettingsHubHistoryEnableContactRmEventSetting',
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
			setting-id="history_enable_contact_rm_event"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubHistoryEnableContactRmEventSetting,
};
