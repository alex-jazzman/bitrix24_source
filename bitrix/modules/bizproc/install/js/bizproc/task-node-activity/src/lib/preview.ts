import { Type } from 'main.core';

import { type DependencyRule, resolveDependencyState } from 'bizproc.task.dependent-fields';

import { FIELDS_MODE_CUSTOM, PREVIEW_CONSTANT_TYPES, RESPONSE_FIELD_TYPE_SELECT } from '../constants';
import {
	type TaskNodeButton,
	type TaskNodeChainRules,
	type TaskNodePreview,
	type TaskNodePreviewButton,
	type TaskNodePreviewDraft,
	type TaskNodePreviewField,
	type TaskNodePreviewLabels,
	type TaskNodeResponseField,
} from '../types';
import { orderButtons } from './buttons';
import { toDependencyRule } from './response-fields';

/**
 * References to the document and computed expressions (`{=Document:TITLE}`, `{{=dateadd(...)}}`): the
 * preview runs on no document, so their place in the text is taken by a test value (AC-044).
 */
const EXPRESSION_PATTERN = /{{=[\S\s]*?}}|{=[^{}]*}/g;

/**
 * Text of the task as the preview shows it: every expression is replaced by the placeholder, so the
 * author reads the wording without a document behind it.
 */
export function replaceExpressions(
	text: unknown,
	placeholder: string,
): { text: string, hasTestValues: boolean }
{
	if (!Type.isStringFilled(text))
	{
		return { text: '', hasTestValues: false };
	}

	const source = text as string;
	const replaced = source.replaceAll(EXPRESSION_PATTERN, placeholder);

	return { text: replaced, hasTestValues: replaced !== source };
}

function toPreviewField(
	field: TaskNodeResponseField,
	labels: TaskNodePreviewLabels,
): TaskNodePreviewField
{
	const isTitleMissing = field.title.trim() === '';
	const title = isTitleMissing ? labels.unnamedField : field.title;
	// Own key only: a type named after a member of `Object.prototype` is not a control of the form.
	const constantType = Object.hasOwn(PREVIEW_CONSTANT_TYPES, field.type)
		? PREVIEW_CONSTANT_TYPES[field.type]
		: null
	;
	const description = replaceExpressions(field.description, labels.testValue).text;
	const defaultValue = replaceExpressions(field.defaultValue, labels.testValue).text;
	// A list with no option yet has nothing to draw: it lands on the read-only control like an unknown type.
	const isEmptyList = field.type === RESPONSE_FIELD_TYPE_SELECT && field.options.length === 0;

	return {
		id: field.id,
		title,
		isTitleMissing,
		isRenderable: constantType !== null && !isEmptyList,
		defaultValue,
		description,
		requiredForButtons: [...field.requiredForButtons],
		item: {
			itemType: 'constant',
			id: field.id,
			name: title,
			constantType: constantType ?? field.type,
			multiple: field.multiple,
			default: defaultValue,
			description,
			// A field mandatory for any of the answers carries the mark of a mandatory one; which
			// answer exactly needs it is shown by the button itself (AC-046).
			required: field.requiredForButtons.length > 0,
			options: Object.fromEntries(field.options.map((option) => [option.id, option.title])),
		},
		rule: toDependencyRule(field),
		isInteractive: false,
		isUnavailable: false,
		stateMessage: '',
	};
}

function toPreviewButton(
	button: TaskNodeButton,
	labels: TaskNodePreviewLabels,
	chainRules: TaskNodeChainRules | null,
): TaskNodePreviewButton
{
	const isTitleMissing = button.title.trim() === '';

	return {
		id: button.id,
		slot: button.slot,
		title: isTitleMissing ? labels.unnamedButton : button.title,
		isTitleMissing,
		style: button.style,
		isChainContinue: chainRules !== null && chainRules.continueButtonId === button.id,
	};
}

/**
 * The task as its executor would see it, built from the draft of the open settings form - the settings
 * not saved yet included (AC-043). A pure function: it reads no store, no document and no form, so the
 * preview it feeds cannot reach the server (AC-041).
 *
 * A configuration that is not finished yet is not refused: the parts that exist are shown, and the
 * parts that are missing are named as missing (ERR-013).
 *
 * The rules of the chain come as an argument and not as a part of the draft: they are edited by an
 * application of their own, and the preview only marks the answer that leads the chain on. Nothing is
 * marked outside the sequential mode - the caller passes no rules there.
 */
export function makeTaskPreview(
	draft: TaskNodePreviewDraft,
	labels: TaskNodePreviewLabels,
	chainRules: TaskNodeChainRules | null = null,
): TaskNodePreview
{
	const title = replaceExpressions(draft.taskName, labels.testValue);
	const description = replaceExpressions(draft.taskDescription, labels.testValue);

	const fields = draft.fieldsMode === FIELDS_MODE_CUSTOM
		? draft.responseFields.map((field) => toPreviewField(field, labels))
		: []
	;

	return {
		title: title.text,
		isTitleMissing: title.text.trim() === '',
		description: description.text,
		hasDescription: description.text.trim() !== '',
		hasTestValues: title.hasTestValues || description.hasTestValues,
		hasExecutors: draft.executors.trim() !== '',
		/** The mode asks for fields of its own, and the list is empty: that is worth saying (ERR-013). */
		areFieldsMissing: draft.fieldsMode === FIELDS_MODE_CUSTOM && fields.length === 0,
		fields,
		/** Values the fields are shown with: the defaults of the configuration and nothing else. */
		formData: Object.fromEntries(fields.map((field) => [field.id, field.defaultValue])),
		buttons: orderButtons(draft.buttons).map(
			(button) => toPreviewButton(button, labels, chainRules),
		),
	};
}

function linkedOptions(options: Record<string, string>, optionIds: string[]): Record<string, string>
{
	return Object.fromEntries(Object.entries(options).filter(([id]) => optionIds.includes(id)));
}

/**
 * The preview of the same task with the links applied: a child list is asked of RULE-01 what it holds
 * right now, and the answer decides its options, its availability, the words it says and the value it is
 * left with. No rule of its own lives here - the surface only puts the state where it is seen, the way the
 * form of the executor does with its own controls.
 *
 * Both fields of a link take the answer of the author: that is what makes the behaviour visible without
 * saving the template and opening the task.
 */
export function applyDependencies(
	preview: TaskNodePreview,
	formData: Record<string, string | string[]>,
): TaskNodePreview
{
	const rules: DependencyRule[] = preview.fields
		.map((field) => field.rule)
		.filter((rule): rule is DependencyRule => rule !== null)
	;

	if (rules.length === 0)
	{
		return preview;
	}

	const parentIds = new Set(rules.map((rule) => rule.parentFieldId));
	const titles = new Map(preview.fields.map((field) => [field.id, field.title]));
	const values: Record<string, string | string[]> = { ...formData };

	const fields = preview.fields.map((field) => {
		const rule = field.rule;
		if (rule === null)
		{
			return parentIds.has(field.id) ? { ...field, isInteractive: true } : field;
		}

		const state = resolveDependencyState(
			rule,
			dependencyValues(values[rule.parentFieldId]),
			dependencyValues(values[field.id]),
			titles.get(rule.parentFieldId) ?? '',
		);

		values[field.id] = field.item.multiple ? state.values : state.values[0] ?? '';

		return {
			...field,
			isInteractive: true,
			isUnavailable: state.status !== 'ready',
			stateMessage: state.message,
			item: { ...field.item, options: linkedOptions(field.item.options, state.optionIds) },
		};
	});

	return { ...preview, fields, formData: values };
}

function dependencyValues(value: string | string[] | undefined): string[]
{
	return Array.isArray(value) ? value : [value ?? ''];
}
