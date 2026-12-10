import { Type } from 'main.core';

// Key of a stored rule record (Properties.Rules of the node) telling that its block of the general
// settings was taken off and the node saved so: the opening of the panel does not seed it back.
// The server keeps the record as the client sent it and does not read the key.
export const BASE_SETTINGS_REMOVED_KEY = 'baseSettingsRemoved';

// Written into a plain object it replaces the prototype instead of naming a rule.
const PROTOTYPE_KEY = '__proto__';

/**
 * @param {Object} object
 * @param {string} key
 * @returns {boolean}
 */
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * @param {ActivityData | null | undefined} activity Activity data of the node.
 * @param {PortId} ruleKey Key of the rule in Properties.Rules.
 * @returns {boolean}
 */
export const isBaseSettingsRemovalStored = (activity, ruleKey) => {
	const rules = activity?.Properties?.Rules;
	if (!Type.isPlainObject(rules) || ruleKey === PROTOTYPE_KEY || !hasOwn(rules, ruleKey))
	{
		return false;
	}

	const record = rules[ruleKey];

	return Type.isPlainObject(record)
		&& hasOwn(record, BASE_SETTINGS_REMOVED_KEY)
		&& record[BASE_SETTINGS_REMOVED_KEY] === true
	;
};

/**
 * Copy of the rules for the save request: the records the predicate points at carry the mark, every
 * other one goes without it - a mark left from an earlier save included. Neither the collection nor
 * its records are changed.
 *
 * @param {Map<PortId, Rule>} rules Rules of the panel keyed by port id.
 * @param {function(Rule, PortId): boolean} isRemoved Whether the block of the rule was taken off.
 * @returns {Map<PortId, Rule>}
 */
export const withBaseSettingsRemovalMarks = (rules, isRemoved) => {
	return new Map(
		[...rules].map(([ruleKey, rule]) => {
			const record = { ...rule };
			delete record[BASE_SETTINGS_REMOVED_KEY];

			return [ruleKey, isRemoved(rule, ruleKey) ? { ...record, [BASE_SETTINGS_REMOVED_KEY]: true } : record];
		}),
	);
};
