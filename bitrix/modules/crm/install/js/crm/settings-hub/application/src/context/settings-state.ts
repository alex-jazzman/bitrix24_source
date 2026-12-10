import { Type } from 'main.core';
import { inject, provide, shallowRef, type InjectionKey } from 'ui.vue3';

import {
	type HydratedSettingState,
	type HydratedSettingsPresentation,
	type SettingPresentation,
	type SettingValue,
	type SettingsPresentation,
} from '../infrastructure/service/settings/types';
import { hydrateSettingsPresentation } from '../infrastructure/service/settings/mappers';
import {
	type SettingId,
	type SettingState,
	type SettingsState,
} from '../model/types';

export type RuntimeSettingState = SettingState & Partial<Pick<
	HydratedSettingState,
	'id' | 'valuePath' | 'editable' | 'disabledReason' | 'title' | 'description' | 'note' | 'optionKey'
	| 'searchText' | 'schema' | 'setting'
>>;

export type UpdateSettingHandler = (id: SettingId, value: SettingValue) => Promise<void>;

export type RuntimeSettingsStateContext = Readonly<{
	get: (id: SettingId) => RuntimeSettingState,
	getSearchText: (id: SettingId) => string,
	isVisible: (id: SettingId) => boolean,
	update: (id: SettingId, value: SettingValue) => Promise<void>,
	isPending: (id: SettingId) => boolean,
	beginDraft?: (id: SettingId) => void,
	endDraft?: (id: SettingId) => void,
}>;

export type SettingsStateController = RuntimeSettingsStateContext & Readonly<{
	applyOptimisticValue: (id: string, value: SettingValue) => void,
	getHydrated: (id: SettingId) => HydratedSettingState | null,
	getPresentation: () => SettingsPresentation | null,
	isIdPending: (id: string) => boolean,
	replacePresentation: (presentation: SettingsPresentation) => void,
	replaceHydratedPresentation: (presentation: HydratedSettingsPresentation) => void,
	restoreSnapshot: (snapshot: SettingPresentation) => void,
	setPending: (id: string, pending: boolean) => void,
	setUpdateHandler: (handler: UpdateSettingHandler) => void,
}>;

export type SettingsStateInput = SettingsState | SettingsPresentation | HydratedSettingsPresentation;

const settingsStateKey: InjectionKey<RuntimeSettingsStateContext> = Symbol('crm-settings-hub-settings-state');
const unknownSettingState: SettingState = { state: 'undefined' };
const ignoreUpdate: UpdateSettingHandler = async () => {};

function isHydratedPresentation(value: SettingsStateInput): value is HydratedSettingsPresentation
{
	return 'settingsById' in value && value.settingsById instanceof Map;
}

function isPresentation(value: SettingsStateInput): value is SettingsPresentation
{
	return 'settings' in value && Array.isArray(value.settings);
}

function isRuntimeContext(value: SettingsStateInput | RuntimeSettingsStateContext): value is RuntimeSettingsStateContext
{
	if (!('get' in value) || !('update' in value) || !('isPending' in value))
	{
		return false;
	}

	return (
		Type.isFunction(value.get)
		&& Type.isFunction(value.update)
		&& Type.isFunction(value.isPending)
	);
}

function resolveHydratedPresentation(input: SettingsStateInput): HydratedSettingsPresentation | null
{
	if (isHydratedPresentation(input))
	{
		return input;
	}

	return isPresentation(input) ? hydrateSettingsPresentation(input) : null;
}

function replacePresentationSetting(
	presentation: SettingsPresentation,
	snapshot: SettingPresentation,
): SettingsPresentation
{
	const hasSetting = presentation.settings.some((setting) => setting.id === snapshot.id);
	const settings = presentation.settings.map((setting) => (
		setting.id === snapshot.id ? snapshot : setting
	));

	return { settings: hasSetting ? settings : [...settings, snapshot] };
}

function updatePendingIds(
	pendingIds: ReadonlySet<string>,
	id: string,
	pending: boolean,
): ReadonlySet<string>
{
	const nextPendingIds = new Set(pendingIds);
	if (pending)
	{
		nextPendingIds.add(id);
	}
	else
	{
		nextPendingIds.delete(id);
	}

	return nextPendingIds;
}

export function createSettingsStateContext(
	input: SettingsStateInput,
	drafts: Pick<RuntimeSettingsStateContext, 'beginDraft' | 'endDraft'> = {},
): SettingsStateController
{
	const initialHydrated = resolveHydratedPresentation(input);
	const hydrated = shallowRef<HydratedSettingsPresentation | null>(initialHydrated);
	const legacyState = shallowRef<SettingsState>(initialHydrated === null ? input as SettingsState : {});
	const pendingIds = shallowRef<ReadonlySet<string>>(new Set());
	let updateHandler = ignoreUpdate;

	function replacePresentation(presentation: SettingsPresentation): void
	{
		replaceHydratedPresentation(hydrateSettingsPresentation(presentation));
	}

	function replaceHydratedPresentation(presentation: HydratedSettingsPresentation): void
	{
		hydrated.value = presentation;
		legacyState.value = {};
	}

	function replaceSetting(snapshot: SettingPresentation): void
	{
		const current = hydrated.value;
		if (current === null)
		{
			return;
		}

		replacePresentation(replacePresentationSetting(current.presentation, snapshot));
	}

	const controller: SettingsStateController = {
		beginDraft: drafts.beginDraft,
		endDraft: drafts.endDraft,
		get(id: SettingId): RuntimeSettingState
		{
			return hydrated.value?.settingsState[id] ?? legacyState.value[id] ?? unknownSettingState;
		},
		async update(id: SettingId, value: SettingValue): Promise<void>
		{
			await updateHandler(id, value);
		},
		isPending(id: SettingId): boolean
		{
			const backendId = hydrated.value?.settingsState[id]?.id;

			return backendId !== undefined && pendingIds.value.has(backendId);
		},
		applyOptimisticValue(id: string, value: SettingValue): void
		{
			const setting = hydrated.value?.settingsById.get(id);
			if (setting === undefined)
			{
				throw new TypeError(`Unknown setting id: "${id}"`);
			}

			replaceSetting({ ...setting, value });
		},
		getHydrated(id: SettingId): HydratedSettingState | null
		{
			return hydrated.value?.settingsState[id] ?? null;
		},
		getPresentation(): SettingsPresentation | null
		{
			return hydrated.value?.presentation ?? null;
		},
		getSearchText(id: SettingId): string
		{
			const state = hydrated.value?.settingsState[id]
				?? legacyState.value[id] as RuntimeSettingState | undefined;
			if (!Type.isString(state?.searchText))
			{
				return '';
			}

			return state.searchText;
		},
		isIdPending(id: string): boolean
		{
			return pendingIds.value.has(id);
		},
		isVisible(id: SettingId): boolean
		{
			return hydrated.value?.visibleSettingIds.has(id) ?? Object.hasOwn(legacyState.value, id);
		},
		replacePresentation,
		replaceHydratedPresentation,
		restoreSnapshot(snapshot: SettingPresentation): void
		{
			replaceSetting(snapshot);
		},
		setPending(id: string, pending: boolean): void
		{
			pendingIds.value = updatePendingIds(pendingIds.value, id, pending);
		},
		setUpdateHandler(handler: UpdateSettingHandler): void
		{
			updateHandler = handler;
		},
	};

	return controller;
}

export function provideSettingsState(
	input: SettingsStateInput,
	drafts?: Pick<RuntimeSettingsStateContext, 'beginDraft' | 'endDraft'>,
): SettingsStateController;
export function provideSettingsState(input: RuntimeSettingsStateContext): RuntimeSettingsStateContext;
export function provideSettingsState(
	input: SettingsStateInput | RuntimeSettingsStateContext,
	drafts: Pick<RuntimeSettingsStateContext, 'beginDraft' | 'endDraft'> = {},
): SettingsStateController | RuntimeSettingsStateContext
{
	const context = isRuntimeContext(input) ? input : createSettingsStateContext(input, drafts);
	provide(settingsStateKey, context);

	return context;
}

export function useSettingsStateContext(): RuntimeSettingsStateContext
{
	const context = inject(settingsStateKey, null);
	if (context === null)
	{
		throw new Error('CRM Settings Hub settings state provider is missing');
	}

	return context;
}

export function useSettingState(id: SettingId): RuntimeSettingState
{
	return useSettingsStateContext().get(id);
}
