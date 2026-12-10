import { Text } from 'main.core';

import { type DependencyRule } from 'bizproc.task.dependent-fields';

import { FALLBACK_RESPONSE_FIELD_TYPE, RESPONSE_FIELD_TYPE_SELECT } from '../constants';
import {
	type TaskNodeButton,
	type TaskNodeResponseField,
	type TaskNodeResponseFieldOption,
	type TaskNodeSettings,
} from '../types';

const ID_LENGTH = 9;

/** Phrase of the error the card shows on a dependency the node cannot be saved with. */
const DEPENDENCY_ERROR_PHRASE = 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_INVALID';

/** What a card of the constructor is allowed to change; the rest of the field is set at creation. */
export type ResponseFieldPatch = Partial<
	Pick<TaskNodeResponseField, 'title' | 'type' | 'multiple' | 'defaultValue' | 'description'>
>;

export function isAllowedResponseFieldType(type: string, settings: TaskNodeSettings): boolean
{
	return settings.responseFieldTypes.includes(type);
}

/**
 * A field the author has not typed yet asks for a multi-line answer (AC-015). A dialog whose whitelist
 * does not offer that type leaves the choice to its own first type.
 */
export function defaultResponseFieldType(settings: TaskNodeSettings): string
{
	if (isAllowedResponseFieldType(FALLBACK_RESPONSE_FIELD_TYPE, settings))
	{
		return FALLBACK_RESPONSE_FIELD_TYPE;
	}

	return settings.responseFieldTypes[0] ?? FALLBACK_RESPONSE_FIELD_TYPE;
}

/**
 * The id of a field is the name of its value in the answer of the executor and in the return properties
 * of the node, so it is unique inside the node and stays as it is once the field exists.
 */
function createResponseFieldId(fields: TaskNodeResponseField[]): string
{
	const usedIds = new Set(fields.map((field) => field.id));
	let id = `fld${Text.getRandom(ID_LENGTH)}`;

	while (usedIds.has(id))
	{
		id = `fld${Text.getRandom(ID_LENGTH)}`;
	}

	return id;
}

export function createResponseField(
	fields: TaskNodeResponseField[],
	settings: TaskNodeSettings,
	title: string = '',
): TaskNodeResponseField
{
	return {
		id: createResponseFieldId(fields),
		title,
		type: defaultResponseFieldType(settings),
		multiple: false,
		defaultValue: '',
		defaultValueList: null,
		description: '',
		requiredForButtons: [],
		options: [],
		dependency: null,
	};
}

/**
 * The list is bounded the way the buttons are (`ResponseFieldCollection::MAX_FIELDS`): the limit comes
 * from the activity, so the card offers exactly as many fields as the save accepts.
 */
export function canAddResponseField(
	fields: TaskNodeResponseField[],
	settings: TaskNodeSettings,
): boolean
{
	return fields.length < settings.responseFieldsLimit;
}

export function addResponseField(
	fields: TaskNodeResponseField[],
	settings: TaskNodeSettings,
): TaskNodeResponseField[]
{
	if (!canAddResponseField(fields, settings))
	{
		return fields;
	}

	return [...fields, createResponseField(fields, settings)];
}

/**
 * Switching to fields of their own with nothing in the list creates the field the author would have
 * created anyway (AC-015): a node with the mode on and no field at all is refused by the save. There is
 * no separate block for it outside the list (AC-014), so it is an ordinary field - renameable,
 * retypeable and removable (AC-016).
 */
export function withDefaultResponseField(
	fields: TaskNodeResponseField[],
	settings: TaskNodeSettings,
	title: string,
): TaskNodeResponseField[]
{
	return fields.length > 0 ? fields : [createResponseField(fields, settings, title)];
}

/** A type outside the whitelist the dialog declared is refused here as well as on save (DTO-01). */
export function updateResponseField(
	fields: TaskNodeResponseField[],
	fieldId: string,
	patch: ResponseFieldPatch,
	settings: TaskNodeSettings,
): TaskNodeResponseField[]
{
	if (patch.type !== undefined && !isAllowedResponseFieldType(patch.type, settings))
	{
		return fields;
	}

	return fields.map((field) => {
		if (field.id !== fieldId)
		{
			return field;
		}

		const patched = { ...field, ...patch };

		// options and a dependency belong to a list alone: another type has nowhere to draw them
		const typed = isSelectResponseField(patched) ? patched : { ...patched, options: [], dependency: null };

		// the line the author typed takes the place of the list default the card cannot show
		return patch.defaultValue === undefined ? typed : { ...typed, defaultValueList: null };
	});
}

export function removeResponseField(
	fields: TaskNodeResponseField[],
	fieldId: string,
): TaskNodeResponseField[]
{
	return fields.filter((field) => field.id !== fieldId);
}

/**
 * Moves a field one position: unlike a button a field carries no sort key, the order of the list is the
 * order of the form the executor sees.
 */
export function moveResponseField(
	fields: TaskNodeResponseField[],
	fieldId: string,
	offset: number,
): TaskNodeResponseField[]
{
	const index = fields.findIndex((field) => field.id === fieldId);
	const targetIndex = index + offset;

	if (index === -1 || targetIndex < 0 || targetIndex >= fields.length)
	{
		return fields;
	}

	const reordered = [...fields];
	const [moved] = reordered.splice(index, 1);
	reordered.splice(targetIndex, 0, moved);

	return reordered;
}

export function isRequiredForButton(field: TaskNodeResponseField, buttonId: string): boolean
{
	return field.requiredForButtons.includes(buttonId);
}

export function toggleResponseFieldRequirement(
	fields: TaskNodeResponseField[],
	fieldId: string,
	buttonId: string,
): TaskNodeResponseField[]
{
	return fields.map((field) => {
		if (field.id !== fieldId)
		{
			return field;
		}

		return {
			...field,
			requiredForButtons: isRequiredForButton(field, buttonId)
				? field.requiredForButtons.filter((id) => id !== buttonId)
				: [...field.requiredForButtons, buttonId],
		};
	});
}

/**
 * The same fields without the requirements by buttons the node no longer has: a button that left the
 * node cannot keep making an answer mandatory (ERR-012). The matrix is cleaned where it is read out
 * instead of on the deletion of the button, so it stays clean whichever way a button disappears.
 */
export function pruneRequiredForButtons(
	fields: TaskNodeResponseField[],
	buttons: TaskNodeButton[],
): TaskNodeResponseField[]
{
	const buttonIds = new Set(buttons.map((button) => button.id));

	return fields.map((field) => (
		field.requiredForButtons.every((buttonId) => buttonIds.has(buttonId))
			? field
			: { ...field, requiredForButtons: field.requiredForButtons.filter((id) => buttonIds.has(id)) }
	));
}

export function isSelectResponseField(field: TaskNodeResponseField): boolean
{
	return field.type === RESPONSE_FIELD_TYPE_SELECT;
}

export function isResponseFieldOptionTitleEmpty(option: TaskNodeResponseFieldOption): boolean
{
	return option.title.trim() === '';
}

export function hasEmptyResponseFieldOptionTitles(fields: TaskNodeResponseField[]): boolean
{
	return fields.some((field) => (
		isSelectResponseField(field) && field.options.some((option) => isResponseFieldOptionTitleEmpty(option))
	));
}

function changeResponseField(
	fields: TaskNodeResponseField[],
	fieldId: string,
	change: (field: TaskNodeResponseField) => TaskNodeResponseField,
): TaskNodeResponseField[]
{
	return fields.map((field) => (field.id === fieldId ? change(field) : field));
}

/**
 * The id of an option is written into the answer of the executor and into the map of a dependency, so it
 * is assigned once and a renaming leaves it as it is.
 */
function createOptionId(options: TaskNodeResponseFieldOption[]): string
{
	const usedIds = new Set(options.map((option) => option.id));
	let id = `opt${Text.getRandom(ID_LENGTH)}`;

	while (usedIds.has(id))
	{
		id = `opt${Text.getRandom(ID_LENGTH)}`;
	}

	return id;
}

/** The options of one field are bounded the way its fields are (`ResponseField::MAX_OPTIONS`). */
export function canAddResponseFieldOption(
	field: TaskNodeResponseField,
	settings: TaskNodeSettings,
): boolean
{
	return field.options.length < settings.responseFieldOptionsLimit;
}

export function addResponseFieldOption(
	fields: TaskNodeResponseField[],
	fieldId: string,
	settings: TaskNodeSettings,
): TaskNodeResponseField[]
{
	const field = fields.find((item) => item.id === fieldId);
	if (!field || !canAddResponseFieldOption(field, settings))
	{
		return fields;
	}

	return changeResponseField(fields, fieldId, (item) => ({
		...item,
		options: [...item.options, { id: createOptionId(item.options), title: '' }],
	}));
}

export function updateResponseFieldOption(
	fields: TaskNodeResponseField[],
	fieldId: string,
	optionId: string,
	title: string,
): TaskNodeResponseField[]
{
	return changeResponseField(fields, fieldId, (field) => ({
		...field,
		options: field.options.map((option) => (option.id === optionId ? { ...option, title } : option)),
	}));
}

export function removeResponseFieldOption(
	fields: TaskNodeResponseField[],
	fieldId: string,
	optionId: string,
): TaskNodeResponseField[]
{
	return changeResponseField(fields, fieldId, (field) => ({
		...field,
		options: field.options.filter((option) => option.id !== optionId),
	}));
}

/**
 * Fields a list field may depend on: a list of this very node, neither the field itself nor one with a
 * dependency of its own - chains are out of the scope of the first version, and the save refuses them.
 */
export function parentCandidates(
	fields: TaskNodeResponseField[],
	field: TaskNodeResponseField,
): TaskNodeResponseField[]
{
	return fields.filter((candidate) => (
		candidate.id !== field.id && isSelectResponseField(candidate) && candidate.dependency === null
	));
}

/** A parent just chosen leaves the map empty: every value of it leaves the child without options yet. */
export function setResponseFieldParent(
	fields: TaskNodeResponseField[],
	fieldId: string,
	parentId: string | null,
): TaskNodeResponseField[]
{
	return changeResponseField(fields, fieldId, (field) => ({
		...field,
		dependency: parentId === null ? null : { fieldId: parentId, map: {} },
	}));
}

export function toggleDependencyOption(
	fields: TaskNodeResponseField[],
	fieldId: string,
	parentOptionId: string,
	optionId: string,
): TaskNodeResponseField[]
{
	return changeResponseField(fields, fieldId, (field) => {
		const dependency = field.dependency;
		if (dependency === null)
		{
			return field;
		}

		const allowed = dependency.map[parentOptionId] ?? [];

		return {
			...field,
			dependency: {
				...dependency,
				map: {
					...dependency.map,
					[parentOptionId]: allowed.includes(optionId)
						? allowed.filter((id) => id !== optionId)
						: [...allowed, optionId]
					,
				},
			},
		};
	});
}

/** The dependency of the card as RULE-01 spells it: the preview filters the options by that rule. */
export function toDependencyRule(field: TaskNodeResponseField): DependencyRule | null
{
	if (field.dependency === null)
	{
		return null;
	}

	return {
		fieldId: field.id,
		parentFieldId: field.dependency.fieldId,
		map: field.dependency.map,
	};
}

/** Remove stale option ids while preserving invalid parents for server validation. */
export function pruneDependencies(fields: TaskNodeResponseField[]): TaskNodeResponseField[]
{
	const byId = new Map(fields.map((field) => [field.id, field]));

	return fields.map((field) => {
		const dependency = field.dependency;
		if (dependency === null)
		{
			return field;
		}

		const parent = byId.get(dependency.fieldId);
		if (parent === undefined || parent.id === field.id || !isSelectResponseField(parent))
		{
			return field;
		}

		const parentOptionIds = new Set(parent.options.map((option) => option.id));
		const ownOptionIds = new Set(field.options.map((option) => option.id));
		const map: Record<string, string[]> = {};

		Object.keys(dependency.map).forEach((parentOptionId) => {
			if (!parentOptionIds.has(parentOptionId))
			{
				return;
			}

			map[parentOptionId] = dependency.map[parentOptionId].filter((id) => ownOptionIds.has(id));
		});

		return { ...field, dependency: { ...dependency, map } };
	});
}

/**
 * The dependency as the card holds it right now, checked by the rules of the save: a parent that is gone
 * or is no longer a list is named before the node is sent. Returns the phrase of the error or an empty
 * line - the card says it in words itself.
 */
export function dependencyError(
	field: TaskNodeResponseField,
	fields: TaskNodeResponseField[],
): string
{
	const dependency = field.dependency;
	if (dependency === null)
	{
		return '';
	}

	const parent = fields.find((candidate) => candidate.id === dependency.fieldId);
	if (parent === undefined || parent.id === field.id || !isSelectResponseField(parent) || parent.dependency !== null)
	{
		return DEPENDENCY_ERROR_PHRASE;
	}

	return '';
}
