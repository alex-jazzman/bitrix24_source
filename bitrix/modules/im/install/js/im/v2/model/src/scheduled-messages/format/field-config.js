import { Type } from 'main.core';

import { Utils } from 'im.v2.lib.utils';

import type { FieldsConfig } from '../../utils/validate';

export const scheduledMessageFieldsConfig: FieldsConfig = [
	{
		fieldName: 'id',
		targetFieldName: 'id',
		checkFunction: Type.isNumber,
	},
	{
		fieldName: 'chatId',
		targetFieldName: 'chatId',
		checkFunction: Type.isNumber,
	},
	{
		fieldName: 'authorId',
		targetFieldName: 'authorId',
		checkFunction: Type.isNumber,
	},
	{
		fieldName: 'uuid',
		targetFieldName: 'uuid',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'message',
		targetFieldName: 'message',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'sendAt',
		targetFieldName: 'sendAt',
		checkFunction: [Type.isString, Type.isDate],
		formatFunction: (sendAt) => Utils.date.cast(sendAt),
	},
	{
		fieldName: 'status',
		targetFieldName: 'status',
		checkFunction: Type.isString,
	},
];
