import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'act_mark_fwd_emai_outgoing';

export const CrmSettingsHubActMarkFwdEmaiOutgoingSetting = defineComponent({
	name: 'CrmSettingsHubActMarkFwdEmaiOutgoingSetting',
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
			setting-id="act_mark_fwd_emai_outgoing"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubActMarkFwdEmaiOutgoingSetting,
};
