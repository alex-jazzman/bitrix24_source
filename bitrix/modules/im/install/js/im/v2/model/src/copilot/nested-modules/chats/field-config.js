import { Type } from 'main.core';

import { CopilotMcpSelectionStatus } from 'im.v2.const';
import type { FieldsConfig } from 'im.v2.model';

const isAvailable = (mcpAuth): boolean => mcpAuth?.available !== false;

// the server still sends the single-selection field through the transition period, and null there
// is the server saying the selection is cleared
const toAuthList = (target) => {
	if (Type.isArray(target))
	{
		return target;
	}

	return target ? [target] : [];
};

export const chatFieldsConfig: FieldsConfig = [
	{
		fieldName: 'dialogId',
		targetFieldName: 'dialogId',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'role',
		targetFieldName: 'role',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'engine',
		targetFieldName: 'aiModel',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'titleIsCustom',
		targetFieldName: 'titleIsCustom',
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: 'titleIsDefault',
		targetFieldName: 'titleIsDefault',
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: ['mcpAuths', 'mcpAuth'],
		targetFieldName: 'mcpAuths',
		checkFunction: [Type.isArray, Type.isPlainObject, Type.isNull],
		formatFunction: (target) => {
			// an unavailable connection stays in the set: otherwise it disappears silently and
			// there is nothing left to remove it with
			return toAuthList(target).map((mcpAuth) => {
				return {
					id: mcpAuth.id,
					name: mcpAuth.name,
					icon: mcpAuth.icon ?? null,
					available: isAvailable(mcpAuth),
				};
			});
		},
	},
	{
		fieldName: ['mcpAuths', 'mcpAuth'],
		targetFieldName: 'mcpSelectionStatus',
		checkFunction: [Type.isArray, Type.isPlainObject, Type.isNull],
		formatFunction: (target) => {
			const authList = toAuthList(target);
			const availableCount = authList.filter((mcpAuth) => isAvailable(mcpAuth)).length;
			if (availableCount === authList.length)
			{
				return CopilotMcpSelectionStatus.ready;
			}

			return availableCount > 0
				? CopilotMcpSelectionStatus.partial
				: CopilotMcpSelectionStatus.unavailable;
		},
	},
];
