import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { CrmSettingsHubToggleSettingView } from '../../component/setting-view/toggle-setting-view';
import { useSettingState } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'conversion_enable_autocreate';
const readonlyTrueLabel = Loc.getMessage('CRM_SETTINGS_HUB_VALUE_YES') ?? '';

export const CrmSettingsHubConversionEnableAutocreateSetting = defineComponent({
	name: 'CrmSettingsHubConversionEnableAutocreateSetting',
	components: {
		CrmSettingsHubToggleSettingView,
	},
	setup(): Object
	{
		useSettingState(settingId);

		return { readonlyTrueLabel };
	},
	template: `
		<CrmSettingsHubToggleSettingView
			setting-id="conversion_enable_autocreate"
			:readonly-true-label="readonlyTrueLabel"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubConversionEnableAutocreateSetting,
};
