import { Type } from 'main.core';

import { DEADLINE_MODE_DATE, DEADLINE_MODE_DURATION, DEFAULT_DURATION_TYPE } from '../constants';
import {
	type TaskNodeButton,
	type TaskNodeDeadline,
	type TaskNodeDuration,
	type TaskNodeOverdueAction,
	type TaskNodeResponseField,
	type TaskNodeResponseFieldDependency,
	type TaskNodeResponseFieldOption,
	type TaskNodeSettings,
} from '../types';
import { defaultButtonStyle, isAllowedButtonStyle } from './buttons';
import { createDeadline, isDateDeadline, isFilledDeadline } from './deadline';
import { isAllowedDurationType, isFilledDuration } from './duration';
import {
	createOverdueAction,
	isAutoRejectAction,
	isReassignAction,
	setOverdueActionType,
} from './overdue-action';
import {
	defaultResponseFieldType,
	isAllowedResponseFieldType,
	pruneDependencies,
} from './response-fields';
import { toItemList, toNumberValue, toStringValue, toStructure } from './wire-format';

/**
 * The rules of the chain are read and written in the module that holds the rest of what the form knows
 * about them (C2), and they are decoded the way every structured property is - by `lib/wire-format`.
 * Every structured property of the node is still reached through this one module.
 */
export { parseChainRules, serializeChainRules } from './chain-rules';

/** A style outside the palette the dialog declared is shown as the default one of the palette. */
function toButtonStyle(value: unknown, settings: TaskNodeSettings): string
{
	const style = toStringValue(value);

	return isAllowedButtonStyle(style, settings) ? style : defaultButtonStyle(settings);
}

export function parseButtons(value: unknown, settings: TaskNodeSettings): TaskNodeButton[]
{
	return toItemList(value)
		.map((raw): TaskNodeButton => ({
			id: toStringValue(raw.Id),
			slot: toNumberValue(raw.Slot, 0),
			title: toStringValue(raw.Title),
			style: toButtonStyle(raw.Style, settings),
			sort: toNumberValue(raw.Sort, 0),
		}))
		.sort((first, second) => first.sort - second.sort)
	;
}

/**
 * An empty collection goes to the form as an empty value: that is how the activity reads "not set", and
 * a node without a single button is refused by its validation.
 */
export function serializeButtons(buttons: TaskNodeButton[]): string
{
	if (buttons.length === 0)
	{
		return '';
	}

	return JSON.stringify(buttons.map((button) => ({
		Id: button.id,
		Slot: button.slot,
		Title: button.title,
		Style: button.style,
		Sort: button.sort,
	})));
}

/** A type outside the whitelist the dialog declared is shown as the default one of the whitelist. */
function toResponseFieldType(value: unknown, settings: TaskNodeSettings): string
{
	const type = toStringValue(value);

	return isAllowedResponseFieldType(type, settings) ? type : defaultResponseFieldType(settings);
}

/**
 * An option is a pair [id, title], the shape `Bizproc\BaseType\Select` accepts as it is and the one a
 * list keeps the order of the options in. A pair that is not one describes no option and is left out,
 * the way the activity reads a broken value - by degrading instead of failing to open the form.
 */
function toOptions(value: unknown): TaskNodeResponseFieldOption[]
{
	if (!Type.isArray(value))
	{
		return [];
	}

	const options: TaskNodeResponseFieldOption[] = [];

	value.forEach((raw) => {
		if (!Type.isArray(raw) || raw.length !== 2)
		{
			return;
		}

		const id = toStringValue(raw[0]);
		const title = toStringValue(raw[1]);

		if (id !== '' && title !== '')
		{
			options.push({ id, title });
		}
	});

	return options;
}

/** A dependency with no parent named is no dependency: the key is optional and so is its content. */
function toDependency(value: unknown): TaskNodeResponseFieldDependency | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const fieldId = toStringValue(value.FieldId);
	if (fieldId === '')
	{
		return null;
	}

	const rawMap = Type.isPlainObject(value.Map) ? value.Map : {};
	const map: Record<string, string[]> = {};

	Object.keys(rawMap).forEach((parentOptionId) => {
		const optionIds = rawMap[parentOptionId];
		if (parentOptionId === '' || !Type.isArray(optionIds))
		{
			return;
		}

		map[parentOptionId] = optionIds.map((id) => toStringValue(id)).filter((id) => id !== '');
	});

	return { fieldId, map };
}

/**
 * Unlike a button a field carries no sort key: the order of the list is the order of the form the
 * executor sees, so the fields keep the order they were saved in.
 *
 * The default of a multiple field is a list on the server (`ResponseField::$default` is `string|array`),
 * and the card edits a single line: such a value is set aside as it was read instead of being read as
 * an empty line, so saving the node writes it back untouched.
 */
export function parseResponseFields(
	value: unknown,
	settings: TaskNodeSettings,
): TaskNodeResponseField[]
{
	return toItemList(value).map((raw): TaskNodeResponseField => {
		const defaultValueList = Type.isArray(raw.Default) ? raw.Default : null;

		return {
			id: toStringValue(raw.Id),
			title: toStringValue(raw.Title),
			type: toResponseFieldType(raw.Type, settings),
			multiple: raw.Multiple === true,
			defaultValue: defaultValueList === null ? toStringValue(raw.Default) : '',
			defaultValueList,
			description: toStringValue(raw.Description),
			requiredForButtons: Type.isArray(raw.RequiredForButtons)
				? raw.RequiredForButtons.map((buttonId) => toStringValue(buttonId)).filter((id) => id !== '')
				: [],
			options: toOptions(raw.Options),
			dependency: toDependency(raw.DependsOn),
		};
	});
}

/**
 * An empty list goes to the form as an empty value, the way an unset property does. A field carries its
 * options always - an empty list of them is what a field of another type is saved with - and a
 * dependency only where there is one. Invalid parent references reach the server validation unchanged.
 */
export function serializeResponseFields(fields: TaskNodeResponseField[]): string
{
	if (fields.length === 0)
	{
		return '';
	}

	return JSON.stringify(pruneDependencies(fields).map((field) => ({
		Id: field.id,
		Title: field.title,
		Type: field.type,
		Multiple: field.multiple,
		Default: field.defaultValueList ?? field.defaultValue,
		Description: field.description,
		RequiredForButtons: field.requiredForButtons,
		Options: field.options.map((option) => [option.id, option.title]),
		...(field.dependency === null
			? {}
			: { DependsOn: { FieldId: field.dependency.fieldId, Map: field.dependency.map } }
		),
	})));
}

/** A unit outside the enum of the activity is shown as the default one instead of as a blank choice. */
function toDurationType(value: unknown): string
{
	const type = toStringValue(value);

	return isAllowedDurationType(type) ? type : DEFAULT_DURATION_TYPE;
}

function toDuration(value: unknown, unit: unknown): TaskNodeDuration
{
	return {
		value: toNumberValue(value, 0),
		type: toDurationType(unit),
	};
}

/**
 * A saved deadline is one of the two shapes of DTO-01, and which one it is decides how the form opens: a
 * date is edited as a date, everything else as an interval from the moment the task is created.
 */
export function parseDeadline(value: unknown): TaskNodeDeadline
{
	const raw = toStructure(value);
	if (raw === null)
	{
		return createDeadline();
	}

	const date = toStringValue(raw.Date);

	return {
		mode: date === '' ? DEADLINE_MODE_DURATION : DEADLINE_MODE_DATE,
		duration: toDuration(raw.Duration, raw.DurationType),
		date,
	};
}

function fromDeadline(deadline: TaskNodeDeadline): Record<string, unknown> | null
{
	if (!isFilledDeadline(deadline))
	{
		return null;
	}

	if (isDateDeadline(deadline))
	{
		return { Date: deadline.date };
	}

	return { Duration: deadline.duration.value, DurationType: deadline.duration.type };
}

/** An unfilled deadline goes to the form as an empty value: that is how the activity reads "not set". */
export function serializeDeadline(deadline: TaskNodeDeadline): string
{
	const raw = fromDeadline(deadline);

	return raw === null ? '' : JSON.stringify(raw);
}

export function parseOverdueAction(value: unknown): TaskNodeOverdueAction
{
	const raw = toStructure(value);
	if (raw === null)
	{
		return createOverdueAction();
	}

	const newDeadline = toStructure(raw.NewDeadline);

	return {
		...setOverdueActionType(createOverdueAction(), toStringValue(raw.Type)),
		buttonId: toStringValue(raw.ButtonId),
		newDeadline: newDeadline === null ? null : parseDeadline(newDeadline),
	};
}

/**
 * Only the settings of the chosen action travel: an automatic rejection is finished by a button of the
 * node, a reassignment may bring a new deadline (DTO-01). Its recipients are not here - they are a field
 * of the form of their own, and the server merges them into the value. An unfilled part is not left out
 * of the value on purpose - the save has to refuse it and say which setting is missing (AC-035/AC-036).
 */
export function serializeOverdueAction(action: TaskNodeOverdueAction): string
{
	if (isAutoRejectAction(action))
	{
		return JSON.stringify({ Type: action.type, ButtonId: action.buttonId });
	}

	if (!isReassignAction(action))
	{
		return '';
	}

	const newDeadline = action.newDeadline === null ? null : fromDeadline(action.newDeadline);

	return JSON.stringify({
		Type: action.type,
		...(newDeadline === null ? {} : { NewDeadline: newDeadline }),
	});
}

export function parseReminders(value: unknown): TaskNodeDuration[]
{
	return toItemList(value).map((raw) => toDuration(raw.Offset, raw.OffsetType));
}

/**
 * Reminders are offsets from the deadline. A row nothing was typed into is not a reminder and does not
 * travel: the runtime would send nothing for it anyway, and the sequence of the constructor says so
 * before the save (AC-040).
 */
export function serializeReminders(reminders: TaskNodeDuration[]): string
{
	const filled = reminders.filter((reminder) => isFilledDuration(reminder));

	if (filled.length === 0)
	{
		return '';
	}

	return JSON.stringify(filled.map((reminder) => ({
		Offset: reminder.value,
		OffsetType: reminder.type,
	})));
}
