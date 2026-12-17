import {
	computed,
	defineComponent,
	nextTick,
	onBeforeUnmount,
	ref,
	toRefs,
	watch,
	type PropType,
	type Ref,
} from 'ui.vue3';

import { CrmSettingsHubHubSidebar } from '../hub-sidebar/hub-sidebar';
import { CrmSettingsHubCapabilitiesPanel } from '../capabilities-panel/capabilities-panel';
import { CrmSettingsHubActiveCapabilityChip } from '../active-capability-chip/active-capability-chip';
import { CrmSettingsHubEmptyState } from '../empty-state/empty-state';
import { CrmSettingsHubMatrixDialog } from '../matrix-dialog/matrix-dialog';
import { CrmSettingsHubSettingsGroupPanel } from '../settings-group-panel/settings-group-panel';
import { type MatrixSettingAction } from '../setting-row/setting-row';
import { type NavigationContext, useNavigationContext } from '../../context/navigation';
import {
	provideSettingsState,
	type SettingsStateController,
	type SettingsStateInput,
} from '../../context/settings-state';
import {
	createUpdateSetting,
	type UpdateErrorKind,
	type SettingsUpdateService,
} from '../../feature/update-setting/update-setting';
import { type RefreshCoordinator } from '../../feature/realtime/refresh-coordinator';
import { activateConfigTarget, type ConfigTarget } from '../../lib/config-target';
import { HubFilter } from '../../model/hub-filter';
import {
	type SettingId,
	type Capability,
	type HubSectionRegistration,
	type SettingsSectionRegistration,
} from '../../model/types';
import { capabilitiesSection } from '../../registry/section-registry';
import { settingRegistry } from '../../registry/setting-registry';
import { settingsSectionRegistry } from '../../registry/settings-section-registry';

import './root.css';

type SettingAction = ConfigTarget | MatrixSettingAction;

const defaultSectionId = settingsSectionRegistry[0]?.id ?? null;
const customCalltoFormat = 3;
const customCalltoSettingIds = new Set(['callto_url_template', 'callto_click_handler']);
const independentCopilotChildIds = new Set([
	'copilot_fill_fields_lead',
	'copilot_fill_fields_contact',
	'copilot_fill_fields_company',
	'copilot_fill_fields_deal',
]);

function isVisibleByCalltoFormat(id: SettingId, settingsStateContext: SettingsStateController): boolean
{
	return !customCalltoSettingIds.has(id) || settingsStateContext.get('callto_frmt').raw === customCalltoFormat;
}

function collectVisibleSettingIds(
	section: SettingsSectionRegistration,
	filter: HubFilter,
	settingsStateContext: SettingsStateController,
	navigationContext: NavigationContext,
	capability: Capability | null = null,
): ReadonlySet<SettingId>
{
	const ids = new Set<SettingId>();
	const relatedIds = capability === null ? null : new Set(capability.relatedSettingIds);

	for (const block of section.blocks)
	{
		const availableSettings = block.settings
			.filter((setting) => (
				setting.navigationId === undefined
				|| navigationContext.get(setting.navigationId) !== null
			))
			.filter((setting) => (
				setting.navigationId !== undefined || settingsStateContext.isVisible(setting.id)
			))
			.filter((setting) => isVisibleByCalltoFormat(setting.id, settingsStateContext))
		;
		const availableIds = new Set(availableSettings.map((setting) => setting.id));
		const scopedIds = new Set(availableSettings
			.filter((setting) => relatedIds === null || relatedIds.has(setting.id))
			.map((setting) => setting.id));
		for (const setting of availableSettings)
		{
			if (setting.parentId !== undefined && scopedIds.has(setting.id))
			{
				scopedIds.add(setting.parentId);
			}
		}
		const scopedSettings = availableSettings
			.filter((setting) => scopedIds.has(setting.id))
			.filter((setting) => (
				setting.parentId === undefined
				|| availableIds.has(setting.parentId)
				|| independentCopilotChildIds.has(setting.id)
			))
			.map((setting) => ({
				...setting,
				searchText: setting.navigationId === undefined
					? settingsStateContext.getSearchText(setting.id)
					: navigationContext.get(setting.navigationId)?.meta.searchText ?? '',
			}))
		;
		for (const setting of filter.filterBlock(block.title, scopedSettings))
		{
			ids.add(setting.id);
		}
	}

	return ids;
}

function createRootState()
{
	return {
		rootElement: ref<HTMLElement | null>(null),
		contentElement: ref<HTMLElement | null>(null),
		query: ref(''),
		selectedSectionId: ref<string | null>(defaultSectionId),
		activeCapabilityId: ref<string | null>(null),
		activeMatrixSettingId: ref<SettingId | null>(null),
	};
}

type RootState = ReturnType<typeof createRootState>;

function createFilter(query: string): HubFilter
{
	const filter = new HubFilter();
	filter.setQuery(query);

	return filter;
}

function createRootDerived(
	state: RootState,
	settingsStateContext: SettingsStateController,
	navigationContext: NavigationContext,
	capabilitiesEnabled: Ref<boolean>,
)
{
	const activeCapability = computed<Capability | null>(() => {
		if (!capabilitiesEnabled.value || state.activeCapabilityId.value === null)
		{
			return null;
		}

		for (const group of capabilitiesSection.catalog.groups)
		{
			const capability = group.capabilities.find(({ id }) => id === state.activeCapabilityId.value);
			if (capability !== undefined)
			{
				return capability;
			}
		}

		return null;
	});
	const activeMatrix = computed(() => {
		const id = state.activeMatrixSettingId.value;

		return id === null ? null : settingsStateContext.get(id).matrix ?? null;
	});
	const filter = computed(() => createFilter(state.query.value));
	const visibleSettingIdsBySection = computed<ReadonlyMap<string, ReadonlySet<SettingId>>>(() => {
		const currentFilter = filter.value;

		return new Map<string, ReadonlySet<SettingId>>(settingsSectionRegistry.map((section) => [
			section.id,
			collectVisibleSettingIds(
				section,
				currentFilter,
				settingsStateContext,
				navigationContext,
				activeCapability.value,
			),
		]));
	});
	const visibleSections = computed<readonly HubSectionRegistration[]>(() => {
		const idsBySection = visibleSettingIdsBySection.value;
		const settingsSections = settingsSectionRegistry.filter((section) => (
			(idsBySection.get(section.id)?.size ?? 0) > 0
		));
		const showCapabilities = capabilitiesEnabled.value && activeCapability.value === null && (
			state.query.value === ''
			|| capabilitiesSection.catalog.groups.some((group) => (
				group.capabilities.some((capability) => filter.value.matchesCapability(capability))
			))
		);

		return showCapabilities ? [capabilitiesSection, ...settingsSections] : settingsSections;
	});
	const currentSection = computed<HubSectionRegistration | null>(() => {
		if (capabilitiesEnabled.value && activeCapability.value === null
			&& state.selectedSectionId.value === capabilitiesSection.id)
		{
			return capabilitiesSection;
		}

		return settingsSectionRegistry.find((section) => section.id === state.selectedSectionId.value) ?? null;
	});
	const visibleSettingIds = computed<ReadonlySet<SettingId>>(() => {
		if (currentSection.value?.type !== 'settings-group')
		{
			return new Set();
		}

		return visibleSettingIdsBySection.value.get(currentSection.value.id) ?? new Set();
	});
	const isNarrowed = computed(() => state.query.value !== '');
	const panelTitle = computed<string>(() => (
		currentSection.value?.type === 'settings-group'
			? currentSection.value.title
			: activeCapability.value?.title ?? ''
	));
	const titleId = computed<string | null>(() => {
		if (activeCapability.value !== null)
		{
			return currentSection.value?.type === 'settings-group'
				? `crm-settings-hub-settings-section-${currentSection.value.id}-title`
				: 'crm-settings-hub-application-active-capability-title';
		}

		if (currentSection.value?.type === 'capabilities-catalog')
		{
			return 'crm-settings-hub-application-capabilities-title';
		}

		return currentSection.value?.type === 'settings-group'
			? `crm-settings-hub-settings-section-${currentSection.value.id}-title`
			: null;
	});

	return {
		activeCapability,
		activeMatrix,
		currentSection,
		isNarrowed,
		panelTitle,
		titleId,
		visibleSections,
		visibleSettingIds,
	};
}

type RootDerived = ReturnType<typeof createRootDerived>;

function resetContentScroll(element: HTMLElement | null): void
{
	const scrollContainer = element;
	if (scrollContainer !== null)
	{
		scrollContainer.scrollTop = 0;
	}
}

function focusWithin(root: HTMLElement | null, selector: string): void
{
	root?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
}

function createQueryCommands(state: RootState, derived: RootDerived)
{
	const { contentElement, query, selectedSectionId } = state;
	let queryTimer: number | null = null;

	function cancelPendingQuery(): void
	{
		if (queryTimer !== null)
		{
			window.clearTimeout(queryTimer);
			queryTimer = null;
		}
	}

	function applyQuery(value: string): void
	{
		query.value = createFilter(value).query;
		queryTimer = null;
		if (derived.visibleSections.value.some((section) => section.id === selectedSectionId.value))
		{
			return;
		}

		const [firstVisibleSection] = derived.visibleSections.value;
		if (firstVisibleSection !== undefined)
		{
			selectedSectionId.value = firstVisibleSection.id;
			nextTick(() => resetContentScroll(contentElement.value));
		}
	}

	function updateQuery(value: string): void
	{
		cancelPendingQuery();
		queryTimer = window.setTimeout(() => applyQuery(value), 150);
	}

	function resetQuery(): void
	{
		cancelPendingQuery();
		query.value = '';
		if (!derived.visibleSections.value.some((section) => section.id === selectedSectionId.value))
		{
			selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
			nextTick(() => resetContentScroll(contentElement.value));
		}
	}

	return { cancelPendingQuery, resetQuery, updateQuery };
}

function createNavigationCommands(
	state: RootState,
	derived: RootDerived,
)
{
	const {
		contentElement,
		rootElement,
		selectedSectionId,
	} = state;

	function selectSection(id: string): void
	{
		if (!derived.visibleSections.value.some((section) => section.id === id))
		{
			return;
		}

		selectedSectionId.value = id;
		nextTick(() => {
			resetContentScroll(contentElement.value);
			focusWithin(
				rootElement.value,
				'.crm-settings-hub-application__menu-item[aria-current="page"]',
			);
		});
	}

	return { selectSection };
}

function createSettingCommands(state: RootState, settingsStateContext: SettingsStateController)
{
	const { activeMatrixSettingId } = state;

	function activate(action: SettingAction): void
	{
		if (action.type === 'matrix')
		{
			const matrix = settingRegistry.has(action.settingId)
				? settingsStateContext.get(action.settingId).matrix ?? null
				: null;
			activeMatrixSettingId.value = matrix === null ? null : action.settingId;

			return;
		}

		activateConfigTarget(action);
	}

	function closeMatrix(): void
	{
		activeMatrixSettingId.value = null;
	}

	return { activate, closeMatrix };
}

function createCapabilityCommands(
	state: RootState,
	derived: RootDerived,
	settingsStateContext: SettingsStateController,
	navigationContext: NavigationContext,
	queryCommands: ReturnType<typeof createQueryCommands>,
	capabilitiesEnabled: Ref<boolean>,
)
{
	const { activeCapabilityId, contentElement, rootElement, selectedSectionId } = state;

	function selectCapability(capability: Capability): void
	{
		if (!capabilitiesEnabled.value || !capabilitiesSection.catalog.groups.some((group) => (
			group.capabilities.some(({ id }) => id === capability.id)
		)))
		{
			return;
		}

		const hasVisibleSettings = settingsSectionRegistry.some((section) => (
			collectVisibleSettingIds(
				section,
				createFilter(''),
				settingsStateContext,
				navigationContext,
				capability,
			).size > 0
		));
		if (!hasVisibleSettings)
		{
			return;
		}

		queryCommands.resetQuery();
		activeCapabilityId.value = capability.id;
		selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
		nextTick(() => {
			resetContentScroll(contentElement.value);
			focusWithin(rootElement.value, '[data-testid="crm-settings-hub-application-active-capability-clear"]');
		});
	}

	function clearCapability(): void
	{
		queryCommands.cancelPendingQuery();
		activeCapabilityId.value = null;
		selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
		nextTick(() => {
			resetContentScroll(contentElement.value);
			focusWithin(rootElement.value, '.crm-settings-hub-application__menu-item[aria-current="page"]');
		});
	}

	return { selectCapability, clearCapability };
}

const ignoreUpdateError = (): void => {};

export const CrmSettingsHubRoot = defineComponent({
	name: 'CrmSettingsHubRoot',
	components: {
		CrmSettingsHubActiveCapabilityChip,
		CrmSettingsHubCapabilitiesPanel,
		CrmSettingsHubEmptyState,
		CrmSettingsHubHubSidebar,
		CrmSettingsHubMatrixDialog,
		CrmSettingsHubSettingsGroupPanel,
	},
	props: {
		capabilitiesEnabled: {
			type: Boolean,
			required: true,
		},
		settingsState: {
			type: Object as PropType<SettingsStateInput>,
			required: true,
		},
		settingsService: {
			type: Object as PropType<SettingsUpdateService | null>,
			default: null,
		},
		refreshCoordinator: {
			type: Object as PropType<RefreshCoordinator | null>,
			default: null,
		},
		onUpdateError: {
			type: Function as PropType<(kind: UpdateErrorKind) => void>,
			default: ignoreUpdateError,
		},
		readOnly: {
			type: Boolean,
			default: true,
		},
	},
	setup(props): Object
	{
		const { capabilitiesEnabled, onUpdateError, refreshCoordinator, settingsService, settingsState } = toRefs(props);
		const navigationContext = useNavigationContext();
		const settingsStateContext = provideSettingsState(settingsState.value, {
			beginDraft: (id) => refreshCoordinator.value?.beginDraft(id),
			endDraft: (id) => refreshCoordinator.value?.endDraft(id),
		});
		refreshCoordinator.value?.setApplyPresentation(settingsStateContext.replacePresentation);
		if (settingsService.value !== null)
		{
			settingsStateContext.setUpdateHandler(createUpdateSetting(
				settingsStateContext,
				navigationContext,
				settingsService.value,
				onUpdateError.value,
				refreshCoordinator.value,
			));
		}

		const state = createRootState();
		const derived = createRootDerived(
			state,
			settingsStateContext,
			navigationContext,
			capabilitiesEnabled,
		);
		const queryCommands = createQueryCommands(state, derived);
		const capabilityCommands = createCapabilityCommands(
			state,
			derived,
			settingsStateContext,
			navigationContext,
			queryCommands,
			capabilitiesEnabled,
		);
		const navigationCommands = createNavigationCommands(state, derived);
		const settingCommands = createSettingCommands(state, settingsStateContext);

		onBeforeUnmount(() => {
			queryCommands.cancelPendingQuery();
			state.activeMatrixSettingId.value = null;
		});
		watch(capabilitiesEnabled, (enabled) => {
			if (!enabled && state.activeCapabilityId.value !== null)
			{
				capabilityCommands.clearCapability();
			}
		});

		return {
			...state,
			...derived,
			activate: settingCommands.activate,
			clearCapability: capabilityCommands.clearCapability,
			closeMatrix: settingCommands.closeMatrix,
			resetQuery: queryCommands.resetQuery,
			selectSection: navigationCommands.selectSection,
			selectCapability: capabilityCommands.selectCapability,
			capabilitiesSection,
			updateQuery: queryCommands.updateQuery,
		};
	},
	template: `
		<div
			ref="rootElement"
			class="crm-settings-hub-application"
			data-testid="crm-settings-hub-application-root"
		>
			<div
				class="crm-settings-hub-application__layout"
				data-testid="crm-settings-hub-application-layout"
			>
				<CrmSettingsHubHubSidebar
					:sections="visibleSections"
					:selected-id="selectedSectionId"
					:query="query"
					@select-section="selectSection"
					@update-query="updateQuery"
					@clear-query="resetQuery"
				/>
				<div
					ref="contentElement"
					class="crm-settings-hub-application__content"
					data-testid="crm-settings-hub-application-content"
				>
					<CrmSettingsHubActiveCapabilityChip
						v-if="activeCapability !== null"
						:title="activeCapability.title"
						@clear="clearCapability"
					/>
					<section
						class="crm-settings-hub-application__panel"
						data-testid="crm-settings-hub-application-panel"
						:class="{ '--catalog': currentSection?.type === 'capabilities-catalog' }"
						role="region"
						tabindex="-1"
						:aria-labelledby="titleId"
					>
						<h1
							v-if="activeCapability !== null"
							:id="titleId"
							class="crm-settings-hub-application__title crm-settings-hub-application__sr-only"
						>{{ panelTitle }}</h1>
						<CrmSettingsHubCapabilitiesPanel
							v-if="capabilitiesEnabled && (activeCapability !== null || currentSection?.type === 'capabilities-catalog')"
							:section="capabilitiesSection"
							:query="query"
							:active-capability-id="activeCapabilityId"
							:selected-section-id="selectedSectionId"
							@select-capability="selectCapability"
							@reset-search="resetQuery"
							@activate="activate"
						/>
						<CrmSettingsHubEmptyState
							v-if="visibleSections.length === 0 && (activeCapability !== null || currentSection === null)"
							:narrowed="isNarrowed"
							@reset="resetQuery"
						/>
						<CrmSettingsHubSettingsGroupPanel
							v-if="activeCapability === null && currentSection?.type === 'settings-group'"
							:section="currentSection"
							:visible-setting-ids="visibleSettingIds"
							:is-narrowed="isNarrowed"
							@reset-search="resetQuery"
							@activate="activate"
						/>
					</section>
				</div>
			</div>
			<CrmSettingsHubMatrixDialog
				:setting-id="activeMatrixSettingId"
				:matrix="activeMatrix"
				:open="activeMatrix !== null"
				@close="closeMatrix"
			/>
		</div>
	`,
});
