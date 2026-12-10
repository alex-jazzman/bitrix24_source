import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubTextSettingView } from '../../component/setting-view/text-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'deal_days_before_close';

export const CrmSettingsHubDealDaysBeforeCloseSetting = defineComponent({
	name: 'CrmSettingsHubDealDaysBeforeCloseSetting',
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
			setting-id="deal_days_before_close"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubDealDaysBeforeCloseSetting,
};
