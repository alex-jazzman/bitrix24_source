import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubTextSettingView } from '../../component/setting-view/text-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'quote_days_before_close';

export const CrmSettingsHubQuoteDaysBeforeCloseSetting = defineComponent({
	name: 'CrmSettingsHubQuoteDaysBeforeCloseSetting',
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
			setting-id="quote_days_before_close"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubQuoteDaysBeforeCloseSetting,
};
