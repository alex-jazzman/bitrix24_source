import {
	type SettingBinding,
	type CapabilityCatalog,
	type SettingId,
	type SettingRegistration,
	type SettingValuePath,
	type SettingsSectionRegistration,
} from '../model/types';
import { settingsSectionRegistry } from './settings-section-registry';
import { settingBindingRegistry } from './setting-binding-registry';

const callToId = 'crm.format.callto';
const callToValuePaths: readonly SettingValuePath[] = [
	'format',
	'urlTemplate',
	'clickHandler',
	'normalizeNumber',
];

type V2SettingBinding = Extract<SettingBinding, { kind: 'v2' }>;

function validateBindingIds(
	registry: ReadonlyMap<SettingId, SettingRegistration>,
	bindings: ReadonlyMap<SettingId, SettingBinding>,
): void
{
	for (const id of registry.keys())
	{
		if (!bindings.has(id))
		{
			throw new Error(`Missing setting binding: "${id}"`);
		}
	}

	for (const id of bindings.keys())
	{
		if (!registry.has(id))
		{
			throw new Error(`Unknown setting binding id: "${id}"`);
		}
	}
}

function validateValuePath(id: SettingId, binding: V2SettingBinding): void
{
	if (binding.valuePath === undefined)
	{
		if (binding.id === callToId)
		{
			throw new Error(`Missing value path for setting binding: "${id}"`);
		}

		return;
	}

	if (binding.id !== callToId || !callToValuePaths.includes(binding.valuePath))
	{
		throw new Error(`Unknown setting binding value path: "${binding.valuePath}"`);
	}
}

function validateIdCounts(idCounts: ReadonlyMap<string, number>): void
{
	for (const [id, count] of idCounts)
	{
		if (count > 1 && id !== callToId)
		{
			throw new Error(`Duplicate setting binding id: "${id}"`);
		}
	}
}

function validateV2Bindings(bindings: ReadonlyMap<SettingId, SettingBinding>): void
{
	const idCounts = new Map<string, number>();
	const actualCallToPaths = new Set<SettingValuePath>();

	for (const [id, binding] of bindings)
	{
		if (binding.kind !== 'v2')
		{
			continue;
		}

		validateValuePath(id, binding);
		idCounts.set(binding.id, (idCounts.get(binding.id) ?? 0) + 1);
		if (binding.valuePath !== undefined)
		{
			actualCallToPaths.add(binding.valuePath);
		}
	}

	validateIdCounts(idCounts);

	if (
		idCounts.get(callToId) !== callToValuePaths.length
		|| actualCallToPaths.size !== callToValuePaths.length
	)
	{
		throw new Error(`Invalid repeated setting binding id: "${callToId}"`);
	}
}

function validateNavigationBindings(
	registry: ReadonlyMap<SettingId, SettingRegistration>,
	bindings: ReadonlyMap<SettingId, SettingBinding>,
): void
{
	const navigationIds = new Set<string>();

	for (const [id, registration] of registry)
	{
		const binding = bindings.get(id);
		if (binding === undefined)
		{
			throw new Error(`Missing setting binding: "${id}"`);
		}

		const { navigationId } = registration;
		if (binding.kind === 'navigation')
		{
			if (navigationId === undefined || navigationId.trim() === '')
			{
				throw new Error(`Missing navigation id for setting registration: "${id}"`);
			}
		}
		else if (navigationId !== undefined)
		{
			throw new Error(`Unexpected navigation id for setting registration: "${id}"`);
		}

		if (navigationId !== undefined)
		{
			if (navigationIds.has(navigationId))
			{
				throw new Error(`Duplicate setting navigation id: "${navigationId}"`);
			}

			navigationIds.add(navigationId);
		}
	}
}

function validateSettingBindings(
	registry: ReadonlyMap<SettingId, SettingRegistration>,
	bindings: ReadonlyMap<SettingId, SettingBinding>,
): void
{
	validateBindingIds(registry, bindings);
	validateNavigationBindings(registry, bindings);
	validateV2Bindings(bindings);
}

function validateParentIds(registry: ReadonlyMap<SettingId, SettingRegistration>): void
{
	for (const [id] of registry)
	{
		const visited = new Set<SettingId>([id]);
		let parentId = registry.get(id)?.parentId;
		while (parentId !== undefined)
		{
			if (!registry.has(parentId))
			{
				throw new Error(`Unknown setting parent id: "${parentId}"`);
			}

			if (visited.has(parentId))
			{
				throw new Error(`Circular setting parent: "${id}"`);
			}
			visited.add(parentId);
			parentId = registry.get(parentId)?.parentId;
		}
	}
}

function validateCapabilitySettingIds(
	ids: readonly SettingId[],
	registry: ReadonlyMap<SettingId, SettingRegistration>,
	bindings: ReadonlyMap<SettingId, SettingBinding>,
): void
{
	const seen = new Set<SettingId>();
	for (const id of ids)
	{
		if (!registry.has(id))
		{
			throw new Error(`Unknown capability setting id: "${id}"`);
		}

		const binding = bindings.get(id);
		if (binding === undefined || binding.kind === 'unsupported')
		{
			throw new Error(`Unsupported capability setting binding: "${id}"`);
		}

		const registration = registry.get(id);
		if ((registration?.navigationId === undefined) !== (binding.kind === 'v2'))
		{
			throw new Error(`Incompatible capability setting binding: "${id}"`);
		}

		if (seen.has(id))
		{
			throw new Error(`Duplicate capability setting id: "${id}"`);
		}

		seen.add(id);
	}
}

export function validateCapabilityLinks(
	catalog: CapabilityCatalog,
	registry: ReadonlyMap<SettingId, SettingRegistration>,
	bindings: ReadonlyMap<SettingId, SettingBinding>,
): void
{
	for (const group of catalog.groups)
	{
		for (const capability of group.capabilities)
		{
			validateCapabilitySettingIds(capability.relatedSettingIds, registry, bindings);
		}
	}
}

export function createSettingRegistry(
	sections: readonly SettingsSectionRegistration[],
	bindings: ReadonlyMap<SettingId, SettingBinding> = settingBindingRegistry,
): ReadonlyMap<SettingId, SettingRegistration>
{
	const registry = new Map<SettingId, SettingRegistration>();

	for (const section of sections)
	{
		for (const block of section.blocks)
		{
			for (const setting of block.settings)
			{
				if (registry.has(setting.id))
				{
					throw new Error(`Duplicate setting registration id: "${setting.id}"`);
				}

				registry.set(setting.id, setting);
			}
		}
	}

	validateSettingBindings(registry, bindings);
	validateParentIds(registry);

	return registry;
}

export const settingRegistry = createSettingRegistry(settingsSectionRegistry);
