import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubTextSettingView } from '../../component/setting-view/text-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'history_view_event_group_interval';

export const CrmSettingsHubHistoryViewEventGroupIntervalSetting = defineComponent({
	name: 'CrmSettingsHubHistoryViewEventGroupIntervalSetting',
	components: {
		CrmSettingsHubTextSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubTextSettingView
			setting-id="history_view_event_group_interval"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubHistoryViewEventGroupIntervalSetting,
};
