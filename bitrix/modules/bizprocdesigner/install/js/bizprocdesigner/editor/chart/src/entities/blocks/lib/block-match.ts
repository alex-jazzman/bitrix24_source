/**
 * A node matched against the query of the canvas search: by its title, by a substring of a value of the
 * Properties of its activity and of its Children, and by the name of a constant, a variable or a parameter
 * of the template a value refers to. Nothing here writes, reads the store or goes to the network.
 */

import { Type } from 'main.core';
import { toRaw } from 'ui.vue3';
import { normalizeSearchText } from 'bizprocdesigner.lib.search';

import { NODE_SERVICE_PROPERTIES } from '../../../shared/constants';
import { parseSegments, scanReferences } from '../../../shared/utils/expression-parser';
import { isPauseActivity, PAUSE_DATE_PROPERTY, toPauseTimestamp } from './pause-date.ts';

/**
 * @typedef {{ Constant: Set<string>, Variable: Set<string>, Parameter: Set<string> }} NamedReferenceCodes
 */

const TEMPLATE_SECTIONS = [
	['Constant', 'CONSTANTS'],
	['Variable', 'VARIABLES'],
	['Parameter', 'PARAMETERS'],
];

const REFERENCE_KINDS = new Map([
	['Constant', 'Constant'],
	['Variable', 'Variable'],
	['Template', 'Parameter'],
	['Parameter', 'Parameter'],
]);

/**
 * Objects of the references whose titles come from the catalogs loaded on demand: the fields of the document
 * of the template and its global constants and variables. Compared as they are, like `REFERENCE_KINDS`.
 */
export const CATALOG_REFERENCE_OBJECTS = Object.freeze({
	DOCUMENT: 'Document',
	GLOBAL_CONST: 'GlobalConst',
	GLOBAL_VAR: 'GlobalVar',
});

const FLAG_VALUES = new Set(['Y', 'N']);

// Of the service properties of a node only the condition and the filter are filled in by the user.
const SEARCHED_SERVICE_PROPERTIES = new Set(['NodeCondition', 'FilterSettings']);

/**
 * Keys of the top level of the Properties of an activity whose values are never searched. CheckName is the
 * mark the conversion of the rules puts on the activities it builds (ConvertRuleCommand).
 */
const SKIPPED_PROPERTY_KEYS = new Set([
	...NODE_SERVICE_PROPERTIES.filter((key) => !SEARCHED_SERVICE_PROPERTIES.has(key)),
	'CheckName',
]);

/**
 * Titles the conversion of the rules gives to the activities it builds (ConvertRuleCommand), compared as is.
 */
const SERVICE_TITLES = new Set([
	'ComplexActivityCondition',
	'ComplexActivityConditionGroup_Positive',
	'ComplexActivityConditionGroup_Negative',
	'ComplexActivityLoop',
	'ComplexChildrenStubActivity',
]);

/**
 * Codes of the constants, variables and parameters of the template whose name contains the needle.
 *
 * @param {?DiagramTemplate} template
 * @param {string} needle
 * @returns {NamedReferenceCodes}
 */
export function collectNamedReferenceCodes(template, needle)
{
	const codes = {
		Constant: new Set(),
		Variable: new Set(),
		Parameter: new Set(),
	};

	if (!Type.isStringFilled(needle))
	{
		return codes;
	}

	const rawTemplate = toRaw(template);

	for (const [kind, section] of TEMPLATE_SECTIONS)
	{
		const records = rawTemplate?.[section];
		if (!Type.isPlainObject(records))
		{
			continue;
		}

		for (const [code, record] of Object.entries(records))
		{
			if (Type.isString(record?.Name) && normalizeSearchText(record.Name).includes(needle))
			{
				codes[kind].add(code);
			}
		}
	}

	return codes;
}

/**
 * @param {Block} block
 * @param {string} needle - already normalized by `normalizeSearchText`
 * @param {function(): NamedReferenceCodes} codes - asked at most once and only when references are to be read
 * @param {?function(number): ?string} [pauseDateText] - the date of a TimeoutTime of a pause, asked anew for
 * every such value that is a timestamp; without it a pause is searched by its values only
 * @param {?function(): ?function(ExpressionRefSegment): boolean} [titledReference] - the supplier of a predicate
 * accepting a reference by the title of the record it points to; asked at most once, only when references are
 * to be read and after `codes`
 * @returns {boolean}
 */
export function blockMatchesSearch(block, needle, codes, pauseDateText = null, titledReference = null)
{
	if (!Type.isStringFilled(needle))
	{
		return false;
	}

	const rawBlock = toRaw(block);
	const title = rawBlock?.node?.title;
	if (Type.isString(title) && normalizeSearchText(title).includes(needle))
	{
		return true;
	}

	const walk = {
		needle,
		texts: [],
		pauseDateText,
	};

	if (walkActivity(rawBlock?.activity, new WeakSet(), (value, isPauseDate) => visitLeaf(value, walk, isPauseDate)))
	{
		return true;
	}

	if (walk.texts.length === 0)
	{
		return false;
	}

	const namedCodes = codes();
	const hasNamedCodes = namedCodes.Constant.size > 0
		|| namedCodes.Variable.size > 0
		|| namedCodes.Parameter.size > 0
	;
	const titledPredicate = Type.isFunction(titledReference) ? titledReference() : null;
	if (!hasNamedCodes && !Type.isFunction(titledPredicate))
	{
		return false;
	}

	const matchesReference = (reference) => isNamedReference(reference, namedCodes)
		|| (Type.isFunction(titledPredicate) && titledPredicate(reference) === true)
	;

	return walk.texts.some((text) => someReference(text, matchesReference));
}

/**
 * Which of the `objects` the references of the values, texts and formulas of the blocks point to. The blocks
 * are walked the way the search walks them, and the walk ends once every one of the `objects` is found.
 *
 * @param {Iterable<Block>} blocks
 * @param {ReadonlySet<string>} objects - compared with the object of a reference as they are
 * @returns {Set<string>}
 */
export function collectReferencedObjects(blocks, objects)
{
	const found = new Set();
	if (!blocks || objects.size === 0)
	{
		return found;
	}

	const visited = new WeakSet();
	const collect = (reference) => {
		if (objects.has(reference.object))
		{
			found.add(reference.object);
		}

		return found.size === objects.size;
	};
	const visit = (value) => Type.isString(value) && !FLAG_VALUES.has(value) && someReference(value, collect);

	for (const block of blocks)
	{
		if (walkActivity(toRaw(block)?.activity, visited, visit))
		{
			break;
		}
	}

	return found;
}

/**
 * @typedef {{
 *     needle: string,
 *     texts: Array<string>,
 *     pauseDateText: ?function(number): ?string,
 * }} SearchWalk
 */

/**
 * @typedef {{ isActivity: boolean, item: mixed, isPauseDate?: boolean }} SearchStep
 */

/**
 * @typedef {function(string | number, boolean): boolean} LeafVisitor - gets a string or a number of a value and
 * whether it is the TimeoutTime of a pause; `true` ends the walk
 */

/**
 * Walks the activity, its Properties and its Children depth-first, in the order a recursive pre-order walk
 * would take, on a stack of its own, so neither the depth of Children nor the depth of a value is bounded
 * by the call stack. Every string and number of a value goes to `onLeaf`. The service data of the rules
 * and the graph of a node is left out of the walk.
 *
 * @param {mixed} activity
 * @param {WeakSet<Object>} visited
 * @param {LeafVisitor} onLeaf
 * @returns {boolean} whether `onLeaf` ended the walk
 */
function walkActivity(activity, visited, onLeaf)
{
	/** @type {Array<SearchStep>} */
	const stack = [{ isActivity: true, item: activity }];

	while (stack.length > 0)
	{
		const { isActivity, item, isPauseDate = false } = stack.pop();
		const found = isActivity
			? visitActivity(item, stack, visited)
			: visitValue(item, stack, visited, onLeaf, isPauseDate)
		;
		if (found)
		{
			return true;
		}
	}

	return false;
}

/**
 * Puts the values of the Properties and then the Children of the activity on the stack. They are pushed in
 * reverse, so they are popped in their own order and a value is walked through before the next one.
 * The TimeoutTime of a pause is marked to be searched by its date as well.
 *
 * @param {mixed} activity
 * @param {Array<SearchStep>} stack
 * @param {WeakSet<Object>} visited
 * @returns {boolean} always false: an activity itself never matches
 */
function visitActivity(activity, stack, visited)
{
	if (!Type.isObjectLike(activity) || visited.has(activity))
	{
		return false;
	}

	visited.add(activity);

	const children = childrenOf(activity);
	for (let index = children.length - 1; index >= 0; index--)
	{
		stack.push({ isActivity: true, item: children[index] });
	}

	const properties = activity.Properties;
	if (Type.isObjectLike(properties) && !visited.has(properties))
	{
		visited.add(properties);
		const pauseDateKey = isPauseActivity(activity) ? PAUSE_DATE_PROPERTY : null;
		pushEntries(Object.entries(properties), stack, SKIPPED_PROPERTY_KEYS, pauseDateKey);
	}

	return false;
}

/**
 * @param {ActivityData} activity
 * @returns {Array<mixed>}
 */
function childrenOf(activity)
{
	const children = activity.Children;
	if (Array.isArray(children))
	{
		return children;
	}

	return Type.isPlainObject(children) ? Object.values(children) : [];
}

/**
 * @param {mixed} value
 * @param {Array<SearchStep>} stack
 * @param {WeakSet<Object>} visited
 * @param {LeafVisitor} onLeaf
 * @param {boolean} isPauseDate - the value is the TimeoutTime of a pause
 * @returns {boolean}
 */
function visitValue(value, stack, visited, onLeaf, isPauseDate = false)
{
	if (Type.isString(value) || Type.isNumber(value))
	{
		return onLeaf(value, isPauseDate);
	}

	if (!Type.isObjectLike(value) || visited.has(value))
	{
		return false;
	}

	visited.add(value);
	pushEntries(Object.entries(value), stack);

	return false;
}

/**
 * Strings that do not contain the needle are kept in `walk.texts` for the check of references.
 *
 * @param {string | number} value
 * @param {SearchWalk} walk
 * @param {boolean} isPauseDate - the value is the TimeoutTime of a pause
 * @returns {boolean}
 */
function visitLeaf(value, walk, isPauseDate)
{
	if (Type.isString(value))
	{
		if (FLAG_VALUES.has(value))
		{
			return false;
		}

		if (normalizeSearchText(value).includes(walk.needle))
		{
			return true;
		}

		walk.texts.push(value);

		return isPauseDate && pauseDateMatches(value, walk);
	}

	if (normalizeSearchText(String(value)).includes(walk.needle))
	{
		return true;
	}

	return isPauseDate && pauseDateMatches(value, walk);
}

/**
 * @param {mixed} value
 * @param {SearchWalk} walk
 * @returns {boolean}
 */
function pauseDateMatches(value, walk)
{
	if (!Type.isFunction(walk.pauseDateText))
	{
		return false;
	}

	const timestamp = toPauseTimestamp(value);
	if (timestamp === null)
	{
		return false;
	}

	const date = walk.pauseDateText(timestamp);

	return Type.isString(date) && normalizeSearchText(date).includes(walk.needle);
}

/**
 * @param {Array<[string, mixed]>} entries
 * @param {Array<SearchStep>} stack
 * @param {?Set<string>} skippedKeys
 * @param {?string} pauseDateKey - the key whose value is the TimeoutTime of a pause
 */
function pushEntries(entries, stack, skippedKeys = null, pauseDateKey = null)
{
	for (let index = entries.length - 1; index >= 0; index--)
	{
		const [key, value] = entries[index];
		if (skippedKeys?.has(key) || (key === 'Title' && SERVICE_TITLES.has(value)))
		{
			continue;
		}

		stack.push({ isActivity: false, item: value, isPauseDate: key === pauseDateKey });
	}
}

/**
 * Whether a reference of the text, standing alone or inside a formula, satisfies the check.
 *
 * @param {string} text
 * @param {function(ExpressionRefSegment): boolean} check
 * @returns {boolean}
 */
function someReference(text, check)
{
	return parseSegments(text).some((segment) => {
		if (segment.kind === 'ref')
		{
			return check(segment);
		}

		return segment.kind === 'formula' && scanReferences(segment.text).some((reference) => check(reference));
	});
}

/**
 * @param {ExpressionRefSegment} reference
 * @param {NamedReferenceCodes} namedCodes
 * @returns {boolean}
 */
function isNamedReference(reference, namedCodes)
{
	const kind = REFERENCE_KINDS.get(reference.object);

	return Type.isString(kind) && namedCodes[kind].has(reference.field);
}
