import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSidePanelLink } from '../../component/side-panel-link/side-panel-link';
import { type SettingRegistration } from '../../model/types';

const settingId = 'measures';
const navigationId = 'measures';

export const CrmSettingsHubMeasuresLink = defineComponent({
	name: 'CrmSettingsHubMeasuresSetting',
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

export const CrmSettingsHubMeasuresSetting = CrmSettingsHubMeasuresLink;

export const registration: SettingRegistration = {
	id: settingId,
	navigationId,
	component: CrmSettingsHubMeasuresLink,
};
