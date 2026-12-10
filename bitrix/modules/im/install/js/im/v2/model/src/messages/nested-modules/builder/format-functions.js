import { Type, type JsonObject, type JsonValue } from 'main.core';

import { type FieldsConfig, formatFieldsWithConfig } from 'im.v2.model';

export const prepareSources = (target: JsonObject, config: FieldsConfig): JsonObject => {
	const result = {};
	for (const [key, value] of Object.entries(target))
	{
		if (Type.isPlainObject(value))
		{
			result[key] = formatFieldsWithConfig(value, config);
		}
	}

	return result;
};

/**
 * Footer rows of a block (DTO-01). A row that is not an array, and an element that is not an object,
 * are broken layout rather than content: they are dropped so the rest of the block still arrives.
 * Elements themselves are kept as they came - an element the client cannot draw is skipped later,
 * when the footer is rendered.
 */
export const prepareFooter = (target: JsonValue[], config: FieldsConfig): JsonObject[][] => {
	return target
		.filter((row) => Type.isArray(row))
		.map((row) => {
			return row
				.filter((element) => Type.isPlainObject(element))
				.map((element) => formatFieldsWithConfig(element, config));
		});
};
