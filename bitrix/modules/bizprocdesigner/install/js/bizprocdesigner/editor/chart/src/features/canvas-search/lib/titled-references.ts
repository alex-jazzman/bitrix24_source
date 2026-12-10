/**
 * A reference accepted by the canvas search for the title of the record it points to: a saved result of an
 * activity, a field of the document of the template, a global constant or variable. The titles are read the way
 * the settings of a node read them, off the data at hand only: the catalogs are asked by `get` and `find`, and
 * nothing is loaded from here.
 */

import { Type } from 'main.core';
import { toRaw } from 'ui.vue3';
import { normalizeSearchText } from 'bizprocdesigner.lib.search';

import { CATALOG_REFERENCE_OBJECTS } from '../../../entities/blocks/lib';
import {
	FIELD_LOOKUP_STEPS,
	OBJECT_NAMES,
	findDocumentField,
	indexActivitiesByName,
	resolveSavedActivityReturnProperty,
} from '../../../entities/node-settings/utils/readable-expressions';
import { GLOBAL_FIELD_MODES } from '../../../shared/utils/global-fields-cache';

/**
 * @typedef {{
 *     blocks: ?Iterable<Block>,
 *     documentType: ?Array<string>,
 *     documentTypeSigned: ?string,
 *     documentFields: { get: function(Array<string>): ?Array<DocumentField> },
 *     globalFields: { find: function(string, string, string): ?GlobalField },
 * }} TitledReferenceSources
 */

const GLOBAL_FIELD_MODE_BY_OBJECT = Object.freeze({
	[CATALOG_REFERENCE_OBJECTS.GLOBAL_CONST]: GLOBAL_FIELD_MODES.CONSTANT,
	[CATALOG_REFERENCE_OBJECTS.GLOBAL_VAR]: GLOBAL_FIELD_MODES.VARIABLE,
});

// A field found only in another case is resolved by nothing on the server, so its title is not the title of the value.
const TITLED_LOOKUP_STEPS = new Set([FIELD_LOOKUP_STEPS.EXACT, FIELD_LOOKUP_STEPS.ALIAS]);

/**
 * @param {string} needle - already normalized by `normalizeSearchText`
 * @param {TitledReferenceSources} sources
 * @returns {function(ExpressionRefSegment): boolean}
 */
export function createTitledReferencePredicate(needle, sources)
{
	/** @type {?Map<string, ActivityData>} */
	let activities = null;
	const getActivities = () => {
		activities ??= indexActivitiesByName(toRaw(sources.blocks));

		return activities;
	};

	const titleOf = (reference) => {
		const { object, field } = reference;
		if (object === CATALOG_REFERENCE_OBJECTS.DOCUMENT)
		{
			return documentFieldTitle(sources, field);
		}

		if (Object.hasOwn(GLOBAL_FIELD_MODE_BY_OBJECT, object))
		{
			return globalFieldTitle(sources, GLOBAL_FIELD_MODE_BY_OBJECT[object], field);
		}

		if (Object.hasOwn(OBJECT_NAMES, object.toLowerCase()))
		{
			return null;
		}

		return activityResultTitle(getActivities().get(object), field);
	};

	// The sources stay as they are for the pass the predicate lives in, so the answer for one reference is
	// computed once: the properties of an activity and the normalization of a title are not rebuilt for every
	// repetition of the reference.
	/** @type {Map<string, Map<string, boolean>>} */
	const answers = new Map();
	const acceptsTitle = (reference) => {
		const title = titleOf(reference);

		return Type.isStringFilled(title) && normalizeSearchText(title).includes(needle);
	};

	return (reference) => {
		if (!Type.isStringFilled(needle) || !Type.isString(reference?.object) || !Type.isString(reference?.field))
		{
			return false;
		}

		const { object, field } = reference;
		let answersOfObject = answers.get(object);
		if (!answersOfObject)
		{
			answersOfObject = new Map();
			answers.set(object, answersOfObject);
		}

		if (!answersOfObject.has(field))
		{
			answersOfObject.set(field, acceptsTitle(reference));
		}

		return answersOfObject.get(field);
	};
}

/**
 * @param {TitledReferenceSources} sources
 * @param {string} fieldKey
 * @returns {?string}
 */
function documentFieldTitle(sources, fieldKey)
{
	const { documentType, documentFields } = sources;
	if (!Type.isArrayFilled(documentType))
	{
		return null;
	}

	const fields = documentFields.get(documentType);
	if (!Type.isArrayFilled(fields))
	{
		return null;
	}

	const found = findDocumentField(fields, fieldKey);

	return found && TITLED_LOOKUP_STEPS.has(found.step) ? found.field.name : null;
}

/**
 * @param {TitledReferenceSources} sources
 * @param {string} mode
 * @param {string} id
 * @returns {?string}
 */
function globalFieldTitle(sources, mode, id)
{
	const { documentTypeSigned, globalFields } = sources;
	if (!Type.isStringFilled(documentTypeSigned))
	{
		return null;
	}

	return globalFields.find(mode, documentTypeSigned, id)?.Name ?? null;
}

/**
 * @param {?ActivityData} activity
 * @param {string} field
 * @returns {?string}
 */
function activityResultTitle(activity, field)
{
	if (!activity)
	{
		return null;
	}

	const { property, tailParts } = resolveSavedActivityReturnProperty(activity, field);

	return tailParts.length === 0 ? property?.Name ?? null : null;
}
