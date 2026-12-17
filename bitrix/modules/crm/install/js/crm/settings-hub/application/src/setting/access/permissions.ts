import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'permissions';
const navigationId = 'crm-permissions';

export const CrmSettingsHubPermissionsLink = defineComponent({
	name: 'CrmSettingsHubPermissionsSetting',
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

export const CrmSettingsHubPermissionsSetting = CrmSettingsHubPermissionsLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubPermissionsLink,
};
