import { Loc } from 'main.core';

export const InspectorViewItemTypeDict = Object.freeze({
	GROUP: 'group',
	SECTION: 'section',
	NODE: 'node',
	DATA_GROUP: 'data-group',
	DATA: 'data',
	FOUND_ITEMS: 'foundItems',
});

export const DataTypeBaseType = Object.freeze({
	BOOL: 'bool',
	DATE: 'date',
	DATETIME: 'datetime',
	DOUBLE: 'double',
	DOCUMENT: 'document',
	FILE: 'file',
	INT: 'int',
	SELECT: 'select',
	INTERNALSELECT: 'internalselect',
	STRING: 'string',
	TEXT: 'text',
	USER: 'user',
	TIME: 'time',
});

function dataTypeLabel(messageId: string, fallback: string): string
{
	const message = Loc.getMessage(messageId);

	return message && message !== messageId ? message : fallback;
}

export const DataTypeLabelMap: { [string]: string } = Object.freeze({
	[DataTypeBaseType.BOOL]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_BOOL'),
	[DataTypeBaseType.DATE]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_DATE'),
	[DataTypeBaseType.DATETIME]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_DATETIME'),
	[DataTypeBaseType.DOUBLE]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_DOUBLE'),
	[DataTypeBaseType.FILE]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_FILE'),
	[DataTypeBaseType.INT]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_INT'),
	[DataTypeBaseType.SELECT]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_SELECT'),
	[DataTypeBaseType.INTERNALSELECT]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_INTERNALSELECT'),
	[DataTypeBaseType.STRING]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_STRING'),
	[DataTypeBaseType.TEXT]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_TEXT'),
	[DataTypeBaseType.USER]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_USER'),
	[DataTypeBaseType.TIME]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_TIME'),
	[DataTypeBaseType.DOCUMENT]: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_TYPE_DOCUMENT'),
	rag_knowledge_base: dataTypeLabel(
		'BIZPROCDESIGNER_EDITOR_PROCESS_DATA_FORM_TYPE_RAG_KNOWLEDGE_BASE',
		'\u0411\u0430\u0437\u0430 \u0437\u043D\u0430\u043D\u0438\u0439 RAG',
	),
	project: dataTypeLabel('BIZPROCDESIGNER_EDITOR_PROCESS_DATA_FORM_TYPE_PROJECT', '\u041F\u0440\u043E\u0435\u043A\u0442'),
});

export const InspectorViewItemGroupColorDict = Object.freeze({
	GREEN: 'green',
	BLUE: 'blue',
	ORANGE: 'orange',
	GRAY: 'gray',
});
