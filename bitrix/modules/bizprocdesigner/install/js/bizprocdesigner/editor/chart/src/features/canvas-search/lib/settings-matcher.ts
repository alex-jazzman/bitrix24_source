/**
 * The canvas search predicate over the settings of a node and the data of the template.
 *
 * `bizprocdesigner.block-diagram` runs the predicate over the blocks in one synchronous loop, while every
 * write to the template happens outside of it. Codes of the template records matching the needle are
 * therefore kept for one pass only: a microtask queued on the first computation forgets them, and the next
 * pass reads the template anew. The predicate of the titles of references, built only when readers are given,
 * lives for the same pass.
 *
 * The name of the server time zone is read every time the date of a pause is built, not when the matcher is
 * created: the matcher may exist before the opening data of the diagram arrives.
 */

import { blockMatchesSearch, collectNamedReferenceCodes, formatPauseDate } from '../../../entities/blocks/lib';
import { createTitledReferencePredicate } from './titled-references.ts';

/**
 * @typedef {import('../../../entities/blocks/lib/block-match').NamedReferenceCodes} NamedReferenceCodes
 */

/**
 * @typedef {{
 *     readBlocks: function(): ?Array<Block>,
 *     readDocumentType: function(): ?Array<string>,
 *     readDocumentTypeSigned: function(): ?string,
 *     documentFields: { get: function(Array<string>): ?Array<DocumentField> },
 *     globalFields: { find: function(string, string, string): ?GlobalField },
 * }} SettingsMatcherReaders
 */

/**
 * @typedef {{
 *     needle: string,
 *     codes: ?NamedReferenceCodes,
 *     predicate: ?function(ExpressionRefSegment): boolean,
 * }} SearchPass
 */

/**
 * @param {function(): ?DiagramTemplate} readTemplate
 * @param {function(): ?string} [readServerTimeZone]
 * @param {?SettingsMatcherReaders} [readers] - the sources of the titles of references; without them a reference
 * is matched by the names of the template records only
 * @returns {function(Block, string): boolean}
 */
export function createSettingsMatcher(readTemplate, readServerTimeZone = () => null, readers = null)
{
	/** @type {?SearchPass} */
	let pass = null;

	function getPass(needle)
	{
		if (pass?.needle === needle)
		{
			return pass;
		}

		const isNewPass = pass === null;
		pass = { needle, codes: null, predicate: null };

		if (isNewPass)
		{
			queueMicrotask(() => {
				pass = null;
			});
		}

		return pass;
	}

	function getCodes(needle)
	{
		const current = getPass(needle);
		current.codes ??= collectNamedReferenceCodes(readTemplate(), needle);

		return current.codes;
	}

	function getTitledPredicate(needle)
	{
		const current = getPass(needle);
		current.predicate ??= createTitledReferencePredicate(needle, {
			blocks: readers.readBlocks(),
			documentType: readers.readDocumentType(),
			documentTypeSigned: readers.readDocumentTypeSigned(),
			documentFields: readers.documentFields,
			globalFields: readers.globalFields,
		});

		return current.predicate;
	}

	const pauseDateText = (timestamp) => formatPauseDate(timestamp, readServerTimeZone());

	if (readers === null)
	{
		return (block, needle) => blockMatchesSearch(block, needle, () => getCodes(needle), pauseDateText);
	}

	return (block, needle) => blockMatchesSearch(
		block,
		needle,
		() => getCodes(needle),
		pauseDateText,
		() => getTitledPredicate(needle),
	);
}
