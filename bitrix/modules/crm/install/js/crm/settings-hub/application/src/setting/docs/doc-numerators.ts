import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'doc_numerators';
const navigationId = 'document-numerators';

export const CrmSettingsHubDocNumeratorsLink = defineComponent({
	name: 'CrmSettingsHubDocNumeratorsSetting',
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

export const CrmSettingsHubDocNumeratorsSetting = CrmSettingsHubDocNumeratorsLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubDocNumeratorsLink,
};
