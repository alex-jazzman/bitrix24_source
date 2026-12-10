import { Type } from 'main.core';

import { type SettingBinding, type SettingValuePath } from '../../../model/types';
import { settingBindingRegistry } from '../../../registry/setting-binding-registry';
import {
	type HydratedSettingState,
	type HydratedSettingsPresentation,
	type ObjectSettingField,
	type SettingObjectValue,
	type SettingOption,
	type SettingPresentation,
	type SettingScalarValue,
	type SettingSchema,
	type SettingValue,
	type SettingsPresentation,
} from './types';

type UnknownRecord = Record<string, unknown>;

function fail(path: string, message: string): never
{
	throw new TypeError(`Invalid settings presentation at ${path}: ${message}`);
}

function isPlainRecord(value: unknown): value is UnknownRecord
{
	return Type.isPlainObject(value);
}

function readRecord(value: unknown, path: string): UnknownRecord
{
	return isPlainRecord(value) ? value : fail(path, 'plain object expected');
}

function assertExactKeys(record: UnknownRecord, keys: readonly string[], path: string): void
{
	const actualKeys = Object.keys(record);
	if (
		actualKeys.length !== keys.length
		|| actualKeys.some((key) => !keys.includes(key))
	)
	{
		fail(path, `expected fields ${keys.join(', ')}`);
	}
}

function readString(value: unknown, path: string): string
{
	return Type.isString(value) ? value : fail(path, 'string expected');
}

function readNonEmptyString(value: unknown, path: string): string
{
	const result = readString(value, path);

	return result === '' ? fail(path, 'non-empty string expected') : result;
}

function readNullableString(value: unknown, path: string): string | null
{
	return value === null ? null : readString(value, path);
}

function readBoolean(value: unknown, path: string): boolean
{
	return Type.isBoolean(value) ? value : fail(path, 'boolean expected');
}

function readInteger(value: unknown, path: string): number
{
	return Number.isInteger(value) ? value as number : fail(path, 'integer expected');
}

function readNullableInteger(value: unknown, path: string): number | null
{
	return value === null ? null : readInteger(value, path);
}

function parseScalarValue(value: unknown, path: string): SettingScalarValue
{
	if (Type.isBoolean(value) || Type.isString(value))
	{
		return value;
	}

	return readInteger(value, path);
}

function parseOption(value: unknown, path: string): SettingOption
{
	const option = readRecord(value, path);
	assertExactKeys(option, ['value', 'title', 'description'], path);

	return {
		value: parseScalarValue(option.value, `${path}.value`),
		title: readString(option.title, `${path}.title`),
		description: readNullableString(option.description, `${path}.description`),
	};
}

function parseOptions(value: unknown, path: string): readonly SettingOption[]
{
	if (!Array.isArray(value) || value.length === 0)
	{
		fail(path, 'non-empty options list expected');
	}

	const options = value.map((option, index) => parseOption(option, `${path}[${index}]`));
	for (const [index, option] of options.entries())
	{
		if (options.slice(0, index).some((existing) => existing.value === option.value))
		{
			fail(`${path}[${index}].value`, 'duplicate option value');
		}
	}

	return options;
}

function parseObjectField(value: unknown, path: string): ObjectSettingField
{
	const field = readRecord(value, path);
	assertExactKeys(field, ['id', 'title', 'description', 'note', 'optionKey', 'searchText', 'required', 'schema'], path);

	return {
		id: readNonEmptyString(field.id, `${path}.id`),
		title: readString(field.title, `${path}.title`),
		description: readNullableString(field.description, `${path}.description`),
		note: readNullableString(field.note, `${path}.note`),
		optionKey: readNullableString(field.optionKey, `${path}.optionKey`),
		searchText: readString(field.searchText, `${path}.searchText`),
		required: readBoolean(field.required, `${path}.required`),
		schema: parseSettingSchema(field.schema, `${path}.schema`),
	};
}

function parseIntegerSchema(schema: UnknownRecord, path: string): SettingSchema
{
	assertExactKeys(schema, ['type', 'min', 'max', 'step'], path);
	const min = readNullableInteger(schema.min, `${path}.min`);
	const max = readNullableInteger(schema.max, `${path}.max`);
	const step = readInteger(schema.step, `${path}.step`);
	if (step < 1 || (min !== null && max !== null && min > max))
	{
		fail(path, 'invalid integer constraints');
	}

	return { type: 'integer', min, max, step };
}

function parseStringSchema(schema: UnknownRecord, path: string): SettingSchema
{
	assertExactKeys(schema, ['type', 'minLength', 'maxLength'], path);
	const minLength = readNullableInteger(schema.minLength, `${path}.minLength`);
	const maxLength = readNullableInteger(schema.maxLength, `${path}.maxLength`);
	if (
		(minLength !== null && minLength < 0)
		|| (maxLength !== null && maxLength < 0)
		|| (minLength !== null && maxLength !== null && minLength > maxLength)
	)
	{
		fail(path, 'invalid string constraints');
	}

	return { type: 'string', minLength, maxLength };
}

function parseObjectSchema(schema: UnknownRecord, path: string): SettingSchema
{
	assertExactKeys(schema, ['type', 'fields'], path);
	if (!Array.isArray(schema.fields) || schema.fields.length === 0)
	{
		fail(`${path}.fields`, 'non-empty fields list expected');
	}

	const fields = schema.fields.map((field, index) => parseObjectField(field, `${path}.fields[${index}]`));
	for (const [index, field] of fields.entries())
	{
		if (fields.slice(0, index).some((existing) => existing.id === field.id))
		{
			fail(`${path}.fields[${index}].id`, 'duplicate object field');
		}
	}

	return { type: 'object', fields };
}

function parseSettingSchema(value: unknown, path: string): SettingSchema
{
	const schema = readRecord(value, path);
	const type = readString(schema.type, `${path}.type`);

	switch (type)
	{
		case 'boolean':
			assertExactKeys(schema, ['type'], path);

			return { type };
		case 'integer':
			return parseIntegerSchema(schema, path);
		case 'string':
			return parseStringSchema(schema, path);
		case 'select':
		case 'multiSelect':
			assertExactKeys(schema, ['type', 'options'], path);

			return { type, options: parseOptions(schema.options, `${path}.options`) };
		case 'object':
			return parseObjectSchema(schema, path);
		default:
			return fail(`${path}.type`, `unknown schema type "${type}"`);
	}
}

function parseIntegerValue(value: unknown, schema: Extract<SettingSchema, { type: 'integer' }>, path: string): number
{
	const integer = readInteger(value, path);
	const stepBase = schema.min ?? 0;
	if (
		(schema.min !== null && integer < schema.min)
		|| (schema.max !== null && integer > schema.max)
		|| ((integer - stepBase) % schema.step !== 0)
	)
	{
		fail(path, 'integer violates schema constraints');
	}

	return integer;
}

function parseStringValue(value: unknown, schema: Extract<SettingSchema, { type: 'string' }>, path: string): string
{
	const string = readString(value, path);
	const length = [...string].length;
	if (
		(schema.minLength !== null && length < schema.minLength)
		|| (schema.maxLength !== null && length > schema.maxLength)
	)
	{
		fail(path, 'string violates schema constraints');
	}

	return string;
}

function parseSelectValue(
	value: unknown,
	schema: Extract<SettingSchema, { type: 'select' }>,
	path: string,
): SettingScalarValue
{
	const scalar = parseScalarValue(value, path);
	if (!schema.options.some((option) => option.value === scalar))
	{
		fail(path, 'value is not an allowed option');
	}

	return scalar;
}

function parseMultiSelectValue(
	value: unknown,
	schema: Extract<SettingSchema, { type: 'multiSelect' }>,
	path: string,
): readonly SettingScalarValue[]
{
	if (!Array.isArray(value))
	{
		fail(path, 'list expected');
	}

	const result = value.map((item, index) => parseScalarValue(item, `${path}[${index}]`));
	for (const [index, item] of result.entries())
	{
		if (!schema.options.some((option) => option.value === item))
		{
			fail(`${path}[${index}]`, 'value is not an allowed option');
		}

		if (result.slice(0, index).includes(item))
		{
			fail(`${path}[${index}]`, 'duplicate value');
		}
	}

	return result;
}

function parseObjectValue(
	value: unknown,
	schema: Extract<SettingSchema, { type: 'object' }>,
	path: string,
): SettingObjectValue
{
	const object = readRecord(value, path);
	const fieldsById = new Map(schema.fields.map((field) => [field.id, field]));
	for (const id of Object.keys(object))
	{
		if (!fieldsById.has(id))
		{
			fail(`${path}.${id}`, 'unknown object field');
		}
	}

	const result: Record<string, SettingValue> = {};
	for (const field of schema.fields)
	{
		if (!Object.hasOwn(object, field.id))
		{
			if (field.required)
			{
				fail(`${path}.${field.id}`, 'required object field is missing');
			}

			continue;
		}

		result[field.id] = parseValue(object[field.id], field.schema, `${path}.${field.id}`);
	}

	return result;
}

function parseValue(value: unknown, schema: SettingSchema, path: string): SettingValue
{
	switch (schema.type)
	{
		case 'boolean':
			return readBoolean(value, path);
		case 'integer':
			return parseIntegerValue(value, schema, path);
		case 'string':
			return parseStringValue(value, schema, path);
		case 'select':
			return parseSelectValue(value, schema, path);
		case 'multiSelect':
			return parseMultiSelectValue(value, schema, path);
		case 'object':
			return parseObjectValue(value, schema, path);
		default:
			return fail(path, 'unknown schema type');
	}
}

function parseSettingPresentation(value: unknown, path: string): SettingPresentation
{
	const setting = readRecord(value, path);
	assertExactKeys(setting, ['id', 'value', 'visible', 'editable', 'disabledReason', 'meta'], path);
	if (setting.visible !== true)
	{
		fail(`${path}.visible`, 'literal true expected');
	}

	const editable = readBoolean(setting.editable, `${path}.editable`);
	const disabledReason = setting.disabledReason === null
		? null
		: readString(setting.disabledReason, `${path}.disabledReason`);
	if (editable ? disabledReason !== null : disabledReason === null || disabledReason.trim() === '')
	{
		fail(`${path}.disabledReason`, 'incompatible with editable');
	}

	const meta = readRecord(setting.meta, `${path}.meta`);
	assertExactKeys(meta, ['title', 'description', 'note', 'optionKey', 'searchText', 'schema'], `${path}.meta`);
	const schema = parseSettingSchema(meta.schema, `${path}.meta.schema`);

	return {
		id: readNonEmptyString(setting.id, `${path}.id`),
		value: parseValue(setting.value, schema, `${path}.value`),
		visible: true,
		editable,
		disabledReason,
		meta: {
			title: readString(meta.title, `${path}.meta.title`),
			description: readNullableString(meta.description, `${path}.meta.description`),
			note: readNullableString(meta.note, `${path}.meta.note`),
			optionKey: readNullableString(meta.optionKey, `${path}.meta.optionKey`),
			searchText: readString(meta.searchText, `${path}.meta.searchText`),
			schema,
		},
	};
}

export function parseSettingsPresentation(value: unknown): SettingsPresentation
{
	const presentation = readRecord(value, 'root');
	assertExactKeys(presentation, ['settings'], 'root');
	if (!Array.isArray(presentation.settings))
	{
		fail('root.settings', 'list expected');
	}
	const settings = presentation.settings.map((setting, index) => (
		parseSettingPresentation(setting, `root.settings[${index}]`)
	));
	const ids = new Set<string>();
	for (const setting of settings)
	{
		if (ids.has(setting.id))
		{
			fail('root.settings', `duplicate setting id "${setting.id}"`);
		}

		ids.add(setting.id);
	}

	return { settings };
}

function getProjectedSetting(
	setting: SettingPresentation,
	valuePath: SettingValuePath | undefined,
): Readonly<{
	value: SettingValue,
	title: string,
	description: string | null,
	note: string | null,
	optionKey: string | null,
	searchText: string,
	schema: SettingSchema,
}>
{
	if (valuePath === undefined)
	{
		return {
			value: setting.value,
			title: setting.meta.title,
			description: setting.meta.description,
			note: setting.meta.note,
			optionKey: setting.meta.optionKey,
			searchText: setting.meta.searchText,
			schema: setting.meta.schema,
		};
	}

	if (setting.meta.schema.type !== 'object' || !isPlainRecord(setting.value))
	{
		return fail(setting.id, `object schema expected for value path "${valuePath}"`);
	}

	const field = setting.meta.schema.fields.find((item) => item.id === valuePath);
	if (field === undefined || !Object.hasOwn(setting.value, valuePath))
	{
		return fail(setting.id, `value path "${valuePath}" is missing`);
	}

	return {
		value: setting.value[valuePath] as SettingValue,
		title: field.title,
		description: field.description,
		note: field.note,
		optionKey: field.optionKey,
		searchText: field.searchText,
		schema: field.schema,
	};
}

function createHydratedState(
	setting: SettingPresentation,
	binding: Extract<SettingBinding, { kind: 'v2' }>,
): HydratedSettingState
{
	const projected = getProjectedSetting(setting, binding.valuePath);
	const commonState = {
		state: 'explicit' as const,
		raw: projected.value,
		id: setting.id,
		valuePath: binding.valuePath,
		editable: setting.editable,
		disabledReason: setting.disabledReason,
		title: projected.title,
		description: projected.description,
		note: projected.note,
		optionKey: projected.optionKey,
		searchText: projected.searchText,
		schema: projected.schema,
		setting,
	};

	if (projected.schema.type === 'select')
	{
		return {
			...commonState,
			label: projected.schema.options.find((option) => option.value === projected.value)?.title,
		};
	}

	if (projected.schema.type === 'string' || projected.schema.type === 'integer')
	{
		return { ...commonState, label: String(projected.value) };
	}

	if (projected.schema.type === 'multiSelect' && Array.isArray(projected.value))
	{
		const selectedValues: readonly SettingScalarValue[] = projected.value;

		return {
			...commonState,
			matrix: {
				types: projected.schema.options.map((option) => ({
					id: String(option.value),
					name: option.title,
					checked: selectedValues.includes(option.value),
				})),
			},
		};
	}

	return commonState;
}

export function hydrateSettingsPresentation(value: unknown): HydratedSettingsPresentation
{
	const presentation = parseSettingsPresentation(value);
	const settingsById = new Map<string, SettingPresentation>(
		presentation.settings.map((setting) => [setting.id, setting]),
	);
	const settingsState: Record<string, HydratedSettingState> = {};
	const visibleSettingIds = new Set<string>();

	for (const [id, binding] of settingBindingRegistry)
	{
		if (binding.kind === 'navigation')
		{
			visibleSettingIds.add(id);
			continue;
		}

		if (binding.kind === 'unsupported')
		{
			continue;
		}

		const setting = settingsById.get(binding.id);
		if (setting === undefined)
		{
			continue;
		}

		settingsState[id] = createHydratedState(setting, binding);
		visibleSettingIds.add(id);
	}

	return {
		presentation,
		settingsById,
		settingsState,
		visibleSettingIds,
	};
}
