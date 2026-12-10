import { defineComponent, type PropType } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { CrmSettingsHubDependentSetting } from '../../component/dependent-setting/dependent-setting';
import { CrmSettingsHubCopilotFillFieldsLeadSetting } from './fill-fields-lead';
import { CrmSettingsHubCopilotFillFieldsContactSetting } from './fill-fields-contact';
import { CrmSettingsHubCopilotFillFieldsCompanySetting } from './fill-fields-company';
import { CrmSettingsHubCopilotFillFieldsDealSetting } from './fill-fields-deal';
import { useSettingState } from '../../context/settings-state';
import { type SettingId, type SettingRegistration } from '../../model/types';

const settingId = 'copilot_fill_item_from_call';

export const CrmSettingsHubCopilotFillItemFromCallSetting = defineComponent({
	name: 'CrmSettingsHubCopilotFillItemFromCallSetting',
	components: {
		CrmSettingsHubToggleSettingView,
		CrmSettingsHubDependentSetting,
		CrmSettingsHubCopilotFillFieldsLeadSetting,
		CrmSettingsHubCopilotFillFieldsContactSetting,
		CrmSettingsHubCopilotFillFieldsCompanySetting,
		CrmSettingsHubCopilotFillFieldsDealSetting,
	},
	props: {
		visibleDependentIds: {
			type: Set as PropType<ReadonlySet<SettingId>>,
			default: () => new Set(),
		},
	},
	setup(): Object
	{
		useSettingState(settingId);

		return {};
	},
	template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_item_from_call"
		>
			<template #dependents>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_lead')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsLeadSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_lead"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_contact')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsContactSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_contact"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_company')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsCompanySetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_company"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_deal')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsDealSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_deal"
					/>
				</CrmSettingsHubDependentSetting>
			</template>
		</CrmSettingsHubToggleSettingView>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubCopilotFillItemFromCallSetting,
};
