import { Type } from 'main.core';

import { hydrateSettingsPresentation, parseSettingsPresentation } from '../settings/mappers';
import {
	type HydratedSettingsHubBootstrap,
	type NavigationMetadata,
	type NavigationTarget,
	type NavigationTargets,
	type SettingsHubFeatures,
	type SettingsHubUpdatePresentation,
} from './types';

type UnknownRecord = Record<string, unknown>;

function fail(path: string, message: string): never
{
	throw new TypeError(`Invalid Settings Hub bootstrap at ${path}: ${message}`);
}

function readRecord(value: unknown, path: string): UnknownRecord
{
	return Type.isPlainObject(value) ? value as UnknownRecord : fail(path, 'plain object expected');
}

function assertExactKeys(record: UnknownRecord, keys: readonly string[], path: string): void
{
	const actualKeys = Object.keys(record);
	if (
		actualKeys.length !== keys.length
		|| actualKeys.some((key) => !keys.includes(key))
	)
	{
		fail(path, `expected fields ${keys.join(', ')}`);
	}
}

function parseNavigationMetadata(value: unknown, path: string): NavigationMetadata
{
	const meta = readRecord(value, path);
	assertExactKeys(meta, ['title', 'description', 'searchText'], path);
	if (!Type.isString(meta.title) || meta.title.trim() === '')
	{
		return fail(`${path}.title`, 'non-empty string expected');
	}

	if (meta.description !== null && !Type.isString(meta.description))
	{
		return fail(`${path}.description`, 'null or string expected');
	}

	if (!Type.isString(meta.searchText))
	{
		return fail(`${path}.searchText`, 'string expected');
	}

	return {
		title: meta.title,
		description: meta.description,
		searchText: meta.searchText,
	};
}

function parseNavigationTarget(value: unknown, path: string): NavigationTarget
{
	const target = readRecord(value, path);
	if (target.available === false)
	{
		assertExactKeys(target, ['available', 'disabledReason', 'restrictionSliderCode', 'meta'], path);
		if (!Type.isString(target.disabledReason) || target.disabledReason.trim() === '')
		{
			return fail(`${path}.disabledReason`, 'non-empty string expected');
		}

		if (
			target.restrictionSliderCode !== null
			&& (!Type.isString(target.restrictionSliderCode) || target.restrictionSliderCode.trim() === '')
		)
		{
			return fail(`${path}.restrictionSliderCode`, 'null or non-empty string expected');
		}

		return {
			available: false,
			disabledReason: target.disabledReason,
			restrictionSliderCode: target.restrictionSliderCode,
			meta: parseNavigationMetadata(target.meta, `${path}.meta`),
		};
	}

	if (target.available !== true)
	{
		return fail(`${path}.available`, 'boolean expected');
	}

	assertExactKeys(target, ['available', 'url', 'meta'], path);
	if (!Type.isString(target.url) || target.url.trim() === '')
	{
		return fail(`${path}.url`, 'non-empty string expected');
	}

	return { available: true, url: target.url, meta: parseNavigationMetadata(target.meta, `${path}.meta`) };
}

export function parseNavigationTargets(value: unknown, path: string): NavigationTargets
{
	const source = readRecord(value, path);
	const navigation: Record<string, NavigationTarget> = Object.create(null);

	for (const [navigationId, target] of Object.entries(source))
	{
		navigation[navigationId] = parseNavigationTarget(target, `${path}.${navigationId}`);
	}

	return navigation;
}

function parseFeatures(value: unknown, path: string): SettingsHubFeatures
{
	const features = readRecord(value, path);
	assertExactKeys(features, ['capabilitiesEnabled'], path);
	if (!Type.isBoolean(features.capabilitiesEnabled))
	{
		return fail(`${path}.capabilitiesEnabled`, 'boolean expected');
	}

	return { capabilitiesEnabled: features.capabilitiesEnabled };
}

export function hydrateSettingsHubBootstrap(value: unknown): HydratedSettingsHubBootstrap
{
	const bootstrap = readRecord(value, 'root');
	assertExactKeys(bootstrap, ['settings', 'navigation', 'features'], 'root');

	return {
		settings: hydrateSettingsPresentation({ settings: bootstrap.settings }),
		navigation: parseNavigationTargets(bootstrap.navigation, 'root.navigation'),
		features: parseFeatures(bootstrap.features, 'root.features'),
	};
}

export function parseSettingsHubUpdatePresentation(value: unknown): SettingsHubUpdatePresentation
{
	const presentation = readRecord(value, 'root');
	assertExactKeys(presentation, ['settings', 'navigation'], 'root');

	return {
		settings: parseSettingsPresentation({ settings: presentation.settings }),
		navigation: parseNavigationTargets(presentation.navigation, 'root.navigation'),
	};
}
