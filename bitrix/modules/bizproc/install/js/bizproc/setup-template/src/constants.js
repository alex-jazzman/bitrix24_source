import { type ConstantType, type DelimiterType, type ItemType } from './types';

export const ITEM_TYPES: { [string]: ItemType } = Object.freeze({
	DELIMITER: 'delimiter',
	TITLE: 'title',
	TITLE_WITH_ICON: 'titleWithIcon',
	DESCRIPTION: 'description',
	CONSTANT: 'constant',
});

export const CONSTANT_TYPES: { [string]: ConstantType } = Object.freeze({
	STRING: 'string',
	INT: 'int',
	USER: 'user',
	FILE: 'file',
	TEXT: 'text',
	SELECT: 'select',
	KNOWLEDGE: 'rag_knowledge_base',
	PROJECT: 'project',
	ENTITY_SELECTOR: 'entityselector',
	TIME: 'time',
	DATE: 'date',
	DATETIME: 'datetime',
	BOOL: 'bool',
	BI_DASHBOARD: 'bi_dashboard',
});

export const DELIMITER_TYPES: { [string]: DelimiterType } = Object.freeze({
	LINE: 'line',
});

// Keys of the value rule inside the settings of a constant: bounds of an integer, length limit of a string.
export const VALUE_RULE_KEYS: { [string]: string } = Object.freeze({
	ROOT: 'ValueRule',
	MIN: 'Min',
	MAX: 'Max',
	MAX_LENGTH: 'MaxLength',
});

export const TEMPLATE_SETUP_EVENT_NAME = {
	SUCCESS: 'Bizproc.AiAgentsGrid.TemplateSetup:success',
};

export const PRESET_TITLE_ICONS = {
	IMAGE: 'o-image',
	ATTACH: 'o-attach',
	SETTINGS: 'o-settings',
	STARS: 'o-ai-stars',
};
