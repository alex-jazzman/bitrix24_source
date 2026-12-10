import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubTextSettingView } from '../../component/setting-view/text-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'callto_url_template';

export const CrmSettingsHubCalltoUrlTemplateSetting = defineComponent({
	name: 'CrmSettingsHubCalltoUrlTemplateSetting',
	components: {
		CrmSettingsHubTextSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubTextSettingView
			setting-id="callto_url_template"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubCalltoUrlTemplateSetting,
};
