import { Type } from 'main.core';

export const SCOPE_PIN_TYPE = 'templateBlockScopePin';

/**
 * @typedef {Object} ScopePin
 * @property {string} id
 * @property {'templateBlockScopePin'} type
 * @property {'input' | 'output'} direction
 * @property {string} portId
 * @property {string} title
 * @property {number} contractIndex
 *
 * @typedef {Object} ScopePinEdge
 * @property {string} id
 * @property {string} pinId
 * @property {'input' | 'output'} direction
 * @property {string} blockId
 * @property {string} portId
 * @property {number} endpointIndex
 *
 * @typedef {{ pins: ScopePin[], edges: ScopePinEdge[] }} ScopePinProjection
 */

function asDescriptor(value)
{
	return Type.isObjectLike(value) && !Array.isArray(value) ? value : null;
}

function asList(value)
{
	return Array.isArray(value) ? value : [];
}

function indexUnique(items, key)
{
	const index = new Map();
	for (const value of items)
	{
		const item = asDescriptor(value);
		const id = item?.[key];
		if (Type.isStringFilled(id))
		{
			index.set(id, index.has(id) ? null : item);
		}
	}

	return index;
}

function uniqueId(tuple, usedIds)
{
	const base = `${SCOPE_PIN_TYPE}:${JSON.stringify(tuple)}`;
	let id = base;
	let suffix = 0;
	while (usedIds.has(id))
	{
		suffix += 1;
		id = `${base}:${suffix}`;
	}
	usedIds.add(id);

	return id;
}

/**
 * @param {string} scopeKey
 * @param {unknown} definition
 * @returns {ScopePinProjection}
 */
export function projectScopePins(scopeKey, definition)
{
	const source = asDescriptor(definition);
	const contract = asDescriptor(source?.contract);
	const blocks = indexUnique(asList(source?.blocks), 'id');
	const ports = new Map();
	for (const [blockId, block] of blocks)
	{
		if (block)
		{
			ports.set(blockId, indexUnique(asList(block.ports), 'id'));
		}
	}

	const usedIds = new Set(blocks.keys());
	const result = { pins: [], edges: [] };
	for (const direction of ['input', 'output'])
	{
		const controls = asList(contract?.[direction === 'input' ? 'ControlInputs' : 'ControlOutputs']);
		const descriptors = indexUnique(controls, 'Id');
		const portPattern = direction === 'input' ? /^i\d+$/ : /^o\d+$/;
		const endpointPattern = direction === 'input' ? /^([^:]+):(i\d+)$/ : /^([^:]+):(o\d+)$/;
		controls.forEach((value, contractIndex) => {
			const descriptor = asDescriptor(value);
			const portId = descriptor?.Id;
			if (!descriptor || !Type.isStringFilled(portId) || !portPattern.test(portId) || !descriptors.get(portId))
			{
				return;
			}

			const title = Type.isStringFilled(descriptor.Title) ? descriptor.Title : portId;
			const pin = {
				id: uniqueId(['pin', scopeKey, direction, portId], usedIds),
				type: SCOPE_PIN_TYPE,
				direction,
				portId,
				title,
				contractIndex,
			};
			result.pins.push(pin);
			const endpoints = asList(descriptor[direction === 'input' ? 'Targets' : 'Sources']);
			endpoints.forEach((endpoint, endpointIndex) => {
				const match = Type.isString(endpoint) ? endpointPattern.exec(endpoint) : null;
				if (!match)
				{
					return;
				}

				const [, blockId, innerPortId] = match;
				if (ports.get(blockId)?.get(innerPortId)?.type !== direction)
				{
					return;
				}

				result.edges.push({
					id: uniqueId(['edge', scopeKey, direction, portId, endpointIndex], usedIds),
					pinId: pin.id,
					direction,
					blockId,
					portId: innerPortId,
					endpointIndex,
				});
			});
		});
	}

	return result;
}
