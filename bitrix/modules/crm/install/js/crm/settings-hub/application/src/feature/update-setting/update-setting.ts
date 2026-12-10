import { Type } from 'main.core';

import { type RefreshCoordinator, type SaveReservation } from '../realtime/refresh-coordinator';
import { type NavigationContext } from '../../context/navigation';
import { type SettingsStateController, type UpdateSettingHandler } from '../../context/settings-state';
import { hydrateSettingsPresentation } from '../../infrastructure/service/settings/mappers';
import { SettingsPresentationRefreshError } from '../../infrastructure/service/settings/settings-service';
import {
	type HydratedSettingsPresentation,
	type SettingObjectValue,
	type SettingPresentation,
	type SettingValue,
	type SettingsPresentation,
} from '../../infrastructure/service/settings/types';
import { type SettingsHubUpdatePresentation } from '../../infrastructure/service/navigation/types';
import { type SettingBinding, type SettingId } from '../../model/types';
import { settingBindingRegistry } from '../../registry/setting-binding-registry';

export type SettingsUpdateService = Readonly<{
	update: (id: string, value: SettingValue, eventId?: string) => Promise<SettingsHubUpdatePresentation>,
}>;

export type UpdateErrorKind = 'write' | 'refresh';
type UpdateErrorHandler = (kind: UpdateErrorKind) => void;

const ignoreUpdateError: UpdateErrorHandler = () => {};
const copilotFillFieldIds = new Set([
	'copilot_fill_fields_lead',
	'copilot_fill_fields_contact',
	'copilot_fill_fields_company',
	'copilot_fill_fields_deal',
]);

function isBlockedByCopilotParent(context: SettingsStateController, id: SettingId): boolean
{
	return copilotFillFieldIds.has(id)
		&& context.isVisible('copilot_fill_item_from_call')
		&& (
			context.get('copilot_fill_item_from_call').raw !== true
			|| context.isPending('copilot_fill_item_from_call')
		);
}

function isSettingObjectValue(value: SettingValue): value is SettingObjectValue
{
	return Type.isPlainObject(value);
}

function applyOptimisticValues(
	presentation: SettingsPresentation,
	optimisticValues: ReadonlyMap<string, SettingValue>,
): SettingsPresentation
{
	return {
		settings: presentation.settings.map((setting) => {
			const optimisticValue = optimisticValues.get(setting.id);

			return optimisticValue === undefined
				? setting
				: { ...setting, value: optimisticValue };
		}),
	};
}

function hydrateUpdatePresentation(
	presentation: SettingsPresentation,
	optimisticValues: ReadonlyMap<string, SettingValue>,
): HydratedSettingsPresentation
{
	try
	{
		return hydrateSettingsPresentation(applyOptimisticValues(presentation, optimisticValues));
	}
	catch
	{
		throw new SettingsPresentationRefreshError();
	}
}

function discardQueuedOptimisticValue(
	context: SettingsStateController,
	id: string,
	snapshot: SettingsPresentation,
	optimisticValues: Map<string, SettingValue>,
): void
{
	optimisticValues.delete(id);
	context.replaceHydratedPresentation(hydrateUpdatePresentation(snapshot, optimisticValues));
	context.setPending(id, false);
}

type UpdateExecution = {
	context: SettingsStateController,
	navigationContext: NavigationContext,
	service: SettingsUpdateService,
	onError: UpdateErrorHandler,
	coordinator: RefreshCoordinator | null,
	reservation: SaveReservation | undefined,
	binding: Extract<SettingBinding, { kind: 'v2' }>,
	id: SettingId,
	value: SettingValue,
	snapshot: SettingPresentation,
	state: {
		optimisticValues: Map<string, SettingValue>,
		authoritativePresentation: SettingsPresentation | null,
		refreshRequired: boolean,
	},
};

function skipQueuedUpdate(execution: UpdateExecution): boolean
{
	const { context, binding, id, snapshot, state } = execution;
	const { coordinator, reservation } = execution;
	const current = context.getHydrated(id);
	if (state.refreshRequired)
	{
		state.optimisticValues.delete(binding.id);
		context.restoreSnapshot(snapshot);
		context.setPending(binding.id, false);
		if (reservation !== undefined)
		{
			coordinator?.cancelSave(reservation);
		}

		return true;
	}

	const authoritative = state.authoritativePresentation?.settings.find((setting) => setting.id === binding.id);
	const lostAccess = state.authoritativePresentation !== null
		&& (authoritative?.editable !== true || !authoritative.visible);
	if (current?.editable !== true || !context.isVisible(id) || lostAccess || isBlockedByCopilotParent(context, id))
	{
		if (state.authoritativePresentation !== null && coordinator === null)
		{
			discardQueuedOptimisticValue(context, binding.id, state.authoritativePresentation, state.optimisticValues);
		}

		state.optimisticValues.delete(binding.id);
		context.setPending(binding.id, false);
		if (reservation !== undefined)
		{
			coordinator?.cancelSave(reservation);
		}

		return true;
	}

	return false;
}

async function runUpdate(execution: UpdateExecution): Promise<void>
{
	if (skipQueuedUpdate(execution))
	{
		return;
	}

	const { context, navigationContext, service, onError, binding, value, snapshot, state } = execution;
	const { coordinator, reservation } = execution;
	try
	{
		if (reservation !== undefined)
		{
			coordinator?.sentSave(reservation);
		}
		const presentation = await service.update(binding.id, value, reservation?.eventId);
		state.optimisticValues.delete(binding.id);
		const hydrated = hydrateUpdatePresentation(presentation.settings, state.optimisticValues);
		state.authoritativePresentation = presentation.settings;
		if (coordinator === null || reservation === undefined)
		{
			context.replaceHydratedPresentation(hydrated);
		}
		else
		{
			coordinator.finishSave(reservation, presentation.settings);
		}
		navigationContext.replaceTargets(presentation.navigation);
	}
	catch (error)
	{
		state.optimisticValues.delete(binding.id);
		if (reservation !== undefined)
		{
			coordinator?.finishSave(reservation, null);
		}

		if (error instanceof SettingsPresentationRefreshError)
		{
			state.refreshRequired = true;
			onError('refresh');
		}
		else
		{
			context.restoreSnapshot(snapshot);
			onError('write');
		}
	}
	finally
	{
		context.setPending(binding.id, false);
	}
}

export function createUpdateSetting(
	context: SettingsStateController,
	navigationContext: NavigationContext,
	service: SettingsUpdateService,
	onError: UpdateErrorHandler = ignoreUpdateError,
	coordinator: RefreshCoordinator | null = null,
): UpdateSettingHandler
{
	let saveQueue: Promise<void> | null = null;
	const state = {
		optimisticValues: new Map<string, SettingValue>(),
		authoritativePresentation: context.getPresentation(),
		refreshRequired: false,
	};

	return async (id, projectedValue): Promise<void> => {
		const binding = settingBindingRegistry.get(id);
		const currentState = context.getHydrated(id);
		if (
			binding?.kind !== 'v2'
			|| currentState === null
			|| !currentState.editable
			|| context.isIdPending(binding.id)
			|| isBlockedByCopilotParent(context, id)
			|| state.refreshRequired
		)
		{
			return;
		}

		if (saveQueue === null)
		{
			state.authoritativePresentation = context.getPresentation();
		}

		const snapshot = currentState.setting;
		let value = projectedValue;
		if (binding.valuePath !== undefined)
		{
			if (!isSettingObjectValue(snapshot.value))
			{
				return;
			}

			value = { ...snapshot.value, [binding.valuePath]: projectedValue };
		}

		try
		{
			context.applyOptimisticValue(binding.id, value);
		}
		catch
		{
			return;
		}
		state.optimisticValues.set(binding.id, value);
		const reservation = coordinator?.reserveSave(coordinator.createEventId());
		const update = (): Promise<void> => runUpdate({
			context, navigationContext, service, onError, binding, id, value, snapshot, state, coordinator, reservation,
		});

		context.setPending(binding.id, true);
		const queued = saveQueue === null ? update() : saveQueue.then(update, update);
		saveQueue = queued;
		await queued;
		if (saveQueue === queued)
		{
			saveQueue = null;
		}
	};
}
