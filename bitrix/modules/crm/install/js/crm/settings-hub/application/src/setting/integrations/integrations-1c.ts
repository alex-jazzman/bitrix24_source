import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'integrations_1c';
const navigationId = 'exchange-1c';

export const CrmSettingsHubIntegrations1cLink = defineComponent({
	name: 'CrmSettingsHubIntegrations1cSetting',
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

export const CrmSettingsHubIntegrations1cSetting = CrmSettingsHubIntegrations1cLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubIntegrations1cLink,
};
