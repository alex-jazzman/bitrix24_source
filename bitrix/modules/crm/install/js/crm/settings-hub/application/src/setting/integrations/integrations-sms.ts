import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'integrations_sms';
const navigationId = 'sms-integrations';

export const CrmSettingsHubIntegrationsSmsLink = defineComponent({
	name: 'CrmSettingsHubIntegrationsSmsSetting',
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

export const CrmSettingsHubIntegrationsSmsSetting = CrmSettingsHubIntegrationsSmsLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubIntegrationsSmsLink,
};
