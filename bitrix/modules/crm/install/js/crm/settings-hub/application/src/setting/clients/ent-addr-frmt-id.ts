import { computed, defineComponent } from 'ui.vue3';

import { CrmSettingsHubSelectSettingView } from '../../component/setting-view/select-setting-view';
import { useSettingsStateContext } from '../../context/settings-state';
import { type SettingRegistration } from '../../model/types';

const settingId = 'ent_addr_frmt_id';

export const CrmSettingsHubEntAddrFrmtIdSetting = defineComponent({
	name: 'CrmSettingsHubEntAddrFrmtIdSetting',
	components: {
		CrmSettingsHubSelectSettingView,
	},
	setup(): Object
	{
		const settingsStateContext = useSettingsStateContext();
		const note = computed(() => settingsStateContext.get(settingId).note ?? '');

		return { note };
	},
	template: `
		<CrmSettingsHubSelectSettingView
			setting-id="ent_addr_frmt_id"
			:show-selected-option-hint="true"
			:unavailable-note="note"
		/>
	`,
});

export const registration: SettingRegistration = {
	id: settingId,
	component: CrmSettingsHubEntAddrFrmtIdSetting,
};
