import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'is_create_calendar_event_for_call';

export const CrmSettingsHubIsCreateCalendarEventForCallSetting = defineComponent({
	name: 'CrmSettingsHubIsCreateCalendarEventForCallSetting',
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
			setting-id="is_create_calendar_event_for_call"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubIsCreateCalendarEventForCallSetting,
};
