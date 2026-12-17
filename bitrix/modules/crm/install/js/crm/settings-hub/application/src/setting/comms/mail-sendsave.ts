import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'mail_sendsave';
const navigationId = 'mail-sendsave';

export const CrmSettingsHubMailSendsaveLink = defineComponent({
	name: 'CrmSettingsHubMailSendsaveSetting',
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

export const CrmSettingsHubMailSendsaveSetting = CrmSettingsHubMailSendsaveLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubMailSendsaveLink,
};
