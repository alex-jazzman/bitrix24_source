import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubTextSettingView } from '../../component/setting-view/text-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'smart_invoice_days_before_close';

export const CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting = defineComponent({
	name: 'CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting',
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
			setting-id="smart_invoice_days_before_close"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting,
};
