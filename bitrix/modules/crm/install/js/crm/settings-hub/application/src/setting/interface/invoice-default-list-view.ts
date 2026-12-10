import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSelectSettingView } from '../../component/setting-view/select-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'invoice_default_list_view';

export const CrmSettingsHubInvoiceDefaultListViewSetting = defineComponent({
	name: 'CrmSettingsHubInvoiceDefaultListViewSetting',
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
			setting-id="invoice_default_list_view"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubInvoiceDefaultListViewSetting,
};
