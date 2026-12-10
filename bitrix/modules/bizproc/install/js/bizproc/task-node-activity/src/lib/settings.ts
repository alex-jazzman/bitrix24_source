import { Type } from 'main.core';

import {
	DEFAULT_BUTTONS_LIMIT,
	DEFAULT_REMINDERS_LIMIT,
	DEFAULT_RESPONSE_FIELD_OPTIONS_LIMIT,
	DEFAULT_RESPONSE_FIELDS_LIMIT,
	DEFAULT_SEQUENTIAL_ENABLED_VALUE,
	DEFAULT_SEQUENTIAL_PROPERTY,
	FALLBACK_BUTTON_STYLE,
	FALLBACK_RESPONSE_FIELD_TYPE,
} from '../constants';
import { type TaskNodeSettings } from '../types';

function limit(value: unknown, fallback: number): number
{
	return Type.isNumber(value) && value > 0 ? value : fallback;
}

function name(value: unknown, fallback: string): string
{
	return Type.isStringFilled(value) ? value : fallback;
}

function stringList(value: unknown): string[]
{
	return Type.isArray(value)
		? value.filter((item): item is string => Type.isStringFilled(item))
		: []
	;
}

/**
 * Limits of the constructors come from the activity (`runtimeData.taskNodeSettings`), so the palette,
 * the limit and the types of the fields the author works within are the very ones the save validates
 * against. The switch of the sequential mode arrives the same way (C3): the constructor follows the
 * field the activity names, so renaming the property on the server does not silently leave the switch
 * unwatched. A dialog that brought none - an older portal, a failed load - falls back to the values of
 * DTO-01 instead of leaving the constructor with nothing to offer.
 */
export function normalizeSettings(raw: unknown): TaskNodeSettings
{
	const settings = Type.isPlainObject(raw) ? raw : {};
	const styles = stringList(settings.buttonStyles);
	const fieldTypes = stringList(settings.responseFieldTypes);

	return {
		buttonsLimit: limit(settings.buttonsLimit, DEFAULT_BUTTONS_LIMIT),
		responseFieldsLimit: limit(settings.responseFieldsLimit, DEFAULT_RESPONSE_FIELDS_LIMIT),
		responseFieldOptionsLimit: limit(
			settings.responseFieldOptionsLimit,
			DEFAULT_RESPONSE_FIELD_OPTIONS_LIMIT,
		),
		remindersLimit: limit(settings.remindersLimit, DEFAULT_REMINDERS_LIMIT),
		buttonStyles: styles.length > 0 ? styles : [FALLBACK_BUTTON_STYLE],
		responseFieldTypes: fieldTypes.length > 0 ? fieldTypes : [FALLBACK_RESPONSE_FIELD_TYPE],
		sequentialProperty: name(settings.sequentialProperty, DEFAULT_SEQUENTIAL_PROPERTY),
		sequentialEnabledValue: name(settings.sequentialEnabledValue, DEFAULT_SEQUENTIAL_ENABLED_VALUE),
	};
}
