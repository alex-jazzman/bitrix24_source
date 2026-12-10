import { Runtime, Type } from 'main.core';

import { buildOutgoingCatalog, hasCompleteOutputDescription } from './output-catalog.ts';
import { reconcileOutputVisibility } from './output-visibility.ts';

function getOutputDependencies(block)
{
	return {
		id: block.id,
		type: block.type,
		activity: block.activity,
		outputVisibility: block.node?.outputVisibility,
		ports: block.ports?.map(({ id, type, isDraft }) => ({ id, type, isDraft })),
	};
}

function sameData(left, right)
{
	if (left === right)
	{
		return true;
	}

	if (Type.isArray(left) && Type.isArray(right))
	{
		return left.length === right.length && left.every((value, index) => sameData(value, right[index]));
	}

	if (Type.isPlainObject(left) && Type.isPlainObject(right))
	{
		const keys = Object.keys(left);

		return keys.length === Object.keys(right).length
			&& keys.every((key) => Object.hasOwn(right, key) && sameData(left[key], right[key]));
	}

	return false;
}

function prepareScope(
	blocks,
	requestBlocks,
	definitionId,
	definition,
	guards,
)
{
	blocks.forEach((block, index) => {
		if (block.node?.outputVisibility?.version !== 1 || !hasCompleteOutputDescription(block.activity))
		{
			return;
		}

		guards.push({
			definitionId,
			definition,
			definitionName: definition?.id ?? null,
			block,
			node: block.node,
			activity: block.activity,
			outputVisibility: block.node.outputVisibility,
			ports: block.ports,
			dependencies: Runtime.clone(getOutputDependencies(block)),
		});
		const requestBlock = requestBlocks[index];
		requestBlock.node.outputVisibility = reconcileOutputVisibility(
			requestBlock.node.outputVisibility,
			buildOutgoingCatalog(requestBlock),
		);
	});
}

export function prepareDraftOutputSnapshot(data)
{
	const requestData = Runtime.clone(data);
	const guards = [];
	prepareScope(data.blocks, requestData.blocks, null, null, guards);
	Object.entries(data.templateBlocks ?? {}).forEach(([definitionId, definition]) => {
		prepareScope(
			definition.blocks,
			requestData.templateBlocks[definitionId].blocks,
			definitionId,
			definition,
			guards,
		);
	});

	return { requestData, guards };
}

export function applyDraftOutputPatches(saved, guards, resolve)
{
	const savedScopes = new Map();
	guards.forEach((guard) => {
		const target = resolve(guard.definitionId, guard.dependencies.id);
		const block = target?.blocks[target.index];
		if (!block
			|| target.definition !== guard.definition
			|| (target.definition?.id ?? null) !== guard.definitionName
			|| block !== guard.block
			|| block.node !== guard.node
			|| block.activity !== guard.activity
			|| block.node?.outputVisibility !== guard.outputVisibility
			|| block.ports !== guard.ports
			|| !sameData(getOutputDependencies(block), guard.dependencies))
		{
			return;
		}

		if (!savedScopes.has(guard.definitionId))
		{
			const blocks = Type.isNull(guard.definitionId)
				? saved.blocks : saved.templateBlocks?.[guard.definitionId]?.blocks ?? [];
			savedScopes.set(guard.definitionId, new Map(blocks.map((item) => [item.id, item])));
		}

		const visibility = savedScopes.get(guard.definitionId).get(guard.dependencies.id)?.node?.outputVisibility;
		if (visibility && !sameData(block.node.outputVisibility, visibility))
		{
			block.node = { ...block.node, outputVisibility: Runtime.clone(visibility) };
		}
	});
}
