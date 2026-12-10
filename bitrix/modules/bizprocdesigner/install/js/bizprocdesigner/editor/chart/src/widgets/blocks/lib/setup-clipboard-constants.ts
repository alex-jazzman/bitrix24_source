import { Type } from 'main.core';

export function getSetupClipboardConstants(
	blocks,
	constants,
	getConstantIds,
)
{
	if (!Type.isPlainObject(constants))
	{
		return {};
	}

	const declarations = [];
	for (const block of blocks)
	{
		if (block.activity?.Type !== 'SetupTemplateActivity')
		{
			continue;
		}

		for (const id of getConstantIds(block))
		{
			if (Object.hasOwn(constants, id) && Type.isPlainObject(constants[id]))
			{
				declarations.push([id, constants[id]]);
			}
		}
	}

	return JSON.parse(JSON.stringify(Object.fromEntries(declarations)));
}
