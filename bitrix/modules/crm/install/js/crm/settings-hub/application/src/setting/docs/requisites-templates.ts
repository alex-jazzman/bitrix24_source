import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'requisites_templates';
const navigationId = 'requisite-templates';

export const CrmSettingsHubRequisitesTemplatesLink = defineComponent({
	name: 'CrmSettingsHubRequisitesTemplatesSetting',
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

export const CrmSettingsHubRequisitesTemplatesSetting = CrmSettingsHubRequisitesTemplatesLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubRequisitesTemplatesLink,
};
