import { computed, defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { CrmSettingsHubDependentSetting } from '../../component/dependent-setting/dependent-setting';
import {
	CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting,
} from './activity-outgoing-email-owner-type';
import { useSettingsStateContext } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'activity_enable_unconnected_recipients';

export const CrmSettingsHubActivityEnableUnconnectedRecipientsSetting = defineComponent({
	name: 'CrmSettingsHubActivityEnableUnconnectedRecipientsSetting',
	components: {
		CrmSettingsHubToggleSettingView,
		CrmSettingsHubDependentSetting,
		CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting,
	},
	props: {
		showDependent: {
			type: Boolean,
			default: true,
		},
	},
	setup(): Object
	{
		const settingsStateContext = useSettingsStateContext();

		return {
			dependentVisible: computed(() => settingsStateContext.get(settingId).raw === true),
		};
	},
	template: `
		<CrmSettingsHubToggleSettingView
			setting-id="activity_enable_unconnected_recipients"
		>
			<template #dependents>
				<CrmSettingsHubDependentSetting v-if="showDependent" :visible="dependentVisible">
					<CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting
						data-testid="crm-settings-hub-application-setting-activity_outgoing_email_owner_type"
					/>
				</CrmSettingsHubDependentSetting>
			</template>
		</CrmSettingsHubToggleSettingView>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubActivityEnableUnconnectedRecipientsSetting,
};
