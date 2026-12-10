import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { composeNavigationSearchText } from '../../model/hub-filter';
import { type SettingRegistration } from '../../model/types';

function getMessage(key: string): string
{
	return Loc.getMessage(key) ?? '';
}

const settingId = 'numerator_invoices';
const navigationId = 'smart-invoice-numerator';
const title = getMessage(
	'CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_TITLE',
);
const why = getMessage(
	'CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_WHY',
);
const note = '';
const optionKey = '';
const description = why || note || optionKey;

export const CrmSettingsHubNumeratorInvoicesSetting = defineComponent({
	name: 'CrmSettingsHubNumeratorInvoicesSetting',
	components: {
		CrmSettingsHubSidePanelLink,
	},
	setup(): Object
	{
		return { description, navigationId, settingId, title };
	},
	template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubNumeratorInvoicesSetting,
	searchText: composeNavigationSearchText(title, optionKey, note, why),
};
