import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubMatrixSettingView } from '../../component/setting-view/matrix-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'lead_act_completion_cfg';

export const CrmSettingsHubLeadActCompletionCfgSetting = defineComponent({
	name: 'CrmSettingsHubLeadActCompletionCfgSetting',
	components: {
		CrmSettingsHubMatrixSettingView,
	},
	emits: ['activate'],
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubMatrixSettingView
			setting-id="lead_act_completion_cfg"
			@activate="$emit('activate', $event)"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubLeadActCompletionCfgSetting,
};
