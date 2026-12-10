import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubSelectSettingView } from '../../component/setting-view/select-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'activity_outgoing_email_owner_type';

export const CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting = defineComponent({
	name: 'CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting',
	components: {
		CrmSettingsHubSelectSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubSelectSettingView
			setting-id="activity_outgoing_email_owner_type"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting,
	parentId: 'activity_enable_unconnected_recipients',
};
