import { Type } from 'main.core';

import { Utils } from 'im.v2.lib.utils';

import { convertToNumber, isNumberOrString } from '../../../../utils/format';

import type { FieldsConfig } from '../../../../utils/validate';

// DTO-04. unreadCount is not kept here: the unread of a thread is read from the counters model, the
// same source the plate under the message and the sidebar row use, so pull keeps all three in step.
export const sidebarThreadFieldsConfig: FieldsConfig = [
	{
		fieldName: 'chatId',
		targetFieldName: 'chatId',
		checkFunction: isNumberOrString,
		formatFunction: convertToNumber,
	},
	{
		fieldName: 'dialogId',
		targetFieldName: 'dialogId',
		checkFunction: Type.isString,
	},
	{
		fieldName: 'parentMessageId',
		targetFieldName: 'parentMessageId',
		checkFunction: isNumberOrString,
		formatFunction: convertToNumber,
	},
	{
		fieldName: 'messageCount',
		targetFieldName: 'messageCount',
		checkFunction: isNumberOrString,
		formatFunction: convertToNumber,
	},
	{
		fieldName: 'replyCount',
		targetFieldName: 'replyCount',
		checkFunction: isNumberOrString,
		formatFunction: convertToNumber,
	},
	{
		fieldName: 'lastMessageDate',
		targetFieldName: 'lastMessageDate',
		checkFunction: Type.isString,
		formatFunction: Utils.date.cast,
	},
	{
		fieldName: 'lastUserIds',
		targetFieldName: 'lastUserIds',
		checkFunction: Type.isArray,
		formatFunction: (userIds) => userIds.map((userId) => convertToNumber(userId)),
	},
	{
		fieldName: 'isUserSubscribed',
		targetFieldName: 'isUserSubscribed',
		checkFunction: Type.isBoolean,
	},
];
