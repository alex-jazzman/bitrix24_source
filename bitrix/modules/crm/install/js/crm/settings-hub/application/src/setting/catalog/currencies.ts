import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'currencies';
const navigationId = 'currencies';

export const CrmSettingsHubCurrenciesLink = defineComponent({
	name: 'CrmSettingsHubCurrenciesSetting',
	components: {
		CrmSettingsHubSidePanelLink,
	},
	setup(): Object
	{
		return { navigationId, settingId };
	},
	template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
		/>
	`,
});

export const CrmSettingsHubCurrenciesSetting = CrmSettingsHubCurrenciesLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubCurrenciesLink,
};
