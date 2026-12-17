import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'my_companies_requisites';
const navigationId = 'my-companies';

export const CrmSettingsHubMyCompaniesRequisitesLink = defineComponent({
	name: 'CrmSettingsHubMyCompaniesRequisitesSetting',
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

export const CrmSettingsHubMyCompaniesRequisitesSetting = CrmSettingsHubMyCompaniesRequisitesLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubMyCompaniesRequisitesLink,
};
