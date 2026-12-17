import { computed, defineComponent, type PropType } from 'ui.vue3';
import { Runtime, Type } from 'main.core';
import { type SliderOptions } from 'main.sidepanel';

import { CrmSettingsHubConfigSettingView } from '../setting-view/config-setting-view';
import {
	sidePanelOptionsByNavigationId,
	type SidePanelLinkOptions,
} from '../../const/side-panel-options';
import { useNavigationContext } from '../../context/navigation';
import { normalizeSafeUrl, type ConfigTarget } from '../../lib/config-target';
import { type SettingId } from '../../model/types';

type SidePanelExtensionExports = {
	SidePanel: {
		Instance: {
			open: (url: string, options: SliderOptions) => unknown,
		},
	},
};

type InfoHelperExtensionExports = {
	InfoHelper: {
		show: (code: string) => void,
	},
};

function sanitizeOptions(options: SidePanelLinkOptions): SliderOptions
{
	const sanitizedOptions: SliderOptions = {};

	if (Type.isBoolean(options.cacheable))
	{
		sanitizedOptions.cacheable = options.cacheable;
	}

	if (Type.isBoolean(options.allowChangeHistory))
	{
		sanitizedOptions.allowChangeHistory = options.allowChangeHistory;
	}

	if (Type.isNumber(options.width))
	{
		sanitizedOptions.width = options.width;
	}

	if (Type.isNumber(options.customLeftBoundary))
	{
		sanitizedOptions.customLeftBoundary = options.customLeftBoundary;
	}

	return sanitizedOptions;
}

export const CrmSettingsHubSidePanelLink = defineComponent({
	name: 'CrmSettingsHubSidePanelLink',
	components: { CrmSettingsHubConfigSettingView },
	inheritAttrs: false,
	props: {
		settingId: {
			type: String as PropType<SettingId>,
			required: true,
		},
		navigationId: {
			type: String,
			required: true,
		},
	},
	emits: ['activate'],
	setup(props): Object
	{
		const navigation = useNavigationContext();
		const navigationTarget = computed(() => navigation.get(props.navigationId));
		const title = computed(() => navigationTarget.value?.meta.title ?? '');
		const description = computed(() => navigationTarget.value?.meta.description ?? '');
		const normalizedUrl = computed((): string | null => {
			return navigationTarget.value?.available === true
				? normalizeSafeUrl(navigationTarget.value.url)
				: null
			;
		});
		const unavailable = computed(() => navigationTarget.value?.available === false);
		const disabledReason = computed(() => (
			navigationTarget.value?.available === false ? navigationTarget.value.disabledReason : null
		));
		const target = computed((): ConfigTarget => {
			if (navigationTarget.value?.available === false)
			{
				const code = navigationTarget.value.restrictionSliderCode;

				return code === null ? { type: 'unavailable' } : { type: 'helper', id: code };
			}

			return normalizedUrl.value === null
				? { type: 'unavailable' }
				: { type: 'url', href: normalizedUrl.value };
		});
		const activate = async (): Promise<void> => {
			const currentTarget = target.value;
			if (currentTarget.type === 'helper')
			{
				const exports = await Runtime
					.loadExtension('ui.info-helper')
					.catch(() => null) as Partial<InfoHelperExtensionExports> | null
				;
				if (Type.isFunction(exports?.InfoHelper?.show))
				{
					exports.InfoHelper.show(currentTarget.id);
				}

				return;
			}

			if (currentTarget.type !== 'url')
			{
				return;
			}

			const url = normalizedUrl.value;
			if (url !== null)
			{
				const exports = await Runtime
					.loadExtension('main.sidepanel')
					.catch(() => null) as Partial<SidePanelExtensionExports> | null
				;

				if (!Type.isFunction(exports?.SidePanel?.Instance?.open))
				{
					return;
				}

				exports.SidePanel.Instance.open(
					url,
					sanitizeOptions(sidePanelOptionsByNavigationId[props.navigationId] ?? {}),
				);
			}
		};

		return { activate, description, disabledReason, navigationTarget, target, title, unavailable };
	},
	template: `
		<CrmSettingsHubConfigSettingView
			v-if="navigationTarget !== null"
			:data-testid="$attrs['data-testid'] ?? ('crm-settings-hub-application-setting-' + settingId)"
			:setting-id="settingId"
			:title="title"
			:description="description"
			:target="target"
			:unavailable="unavailable"
			:disabled-reason="disabledReason"
			@activate="activate"
		/>
	`,
});
