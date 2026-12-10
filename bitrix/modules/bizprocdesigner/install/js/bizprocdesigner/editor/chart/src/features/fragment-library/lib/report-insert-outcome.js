import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { BLOCK_TOAST_TYPES, diagramStore as useDiagramStore } from '../../../entities/blocks';
import { type PreparedFragment } from '../../../entities/fragment-library';
import { useToastStore } from '../../../shared/stores';

const ADDED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_ADDED';
const REVIEW_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_REVIEW';
const REVIEW_UNSPECIFIED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_REVIEW_UNSPECIFIED';
const NOTHING_TO_INSERT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_NOTHING';

/**
 * A line per hint a node to tune came with (a stock fragment names what exactly is left to tune). The
 * hints are listed in this order, each once. A node told by a hint alone is not counted among the ones
 * holding references to the source process: it has none, and its hint line already says why it is listed.
 * A hint this client does not know gives no line of its own, so such a node without references is
 * counted by a line that names no reason.
 */
const HINT_MESSAGE_IDS = Object.freeze({
	bot_not_configured: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_REVIEW_HINT_BOT_NOT_CONFIGURED',
	knowledge_base_not_selected: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_REVIEW_HINT_KNOWLEDGE_BASE_NOT_SELECTED',
});

type InsertOutcomeOptions = {
	nothingToInsert?: boolean,
};

/**
 * A line of the summary per reason of DTO-03. The tariff has a line of its own, as the statement of
 * the task requires (AC-008); the reasons are listed in this order regardless of the order the server
 * answered in, so two insertions of the same fragment read the same way.
 *
 * A reason this client does not know is counted as an unsupported node: that is what an unrecognised
 * verdict of a newer server means here, and dropping it would hide a node that never arrived.
 */
const SKIP_REASON_MESSAGE_IDS = Object.freeze({
	unsupported: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_SKIPPED_UNSUPPORTED',
	document_type: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_SKIPPED_DOCUMENT_TYPE',
	locked: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_SKIPPED_LOCKED',
	hidden_group: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_SKIPPED_HIDDEN_GROUP',
	restricted_settings: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_SKIPPED_RESTRICTED_SETTINGS',
});

const FALLBACK_SKIP_REASON = 'unsupported';

function countByReason(skipped: Array<{ reason: string }>): Map<string, number>
{
	const counts = new Map();

	for (const node of skipped)
	{
		// Own property only: a lookup by a computed key sees the prototype too, and a reason named
		// `toString` would pass as a known one and then fall out of the summary altogether.
		const reason = Object.hasOwn(SKIP_REASON_MESSAGE_IDS, node?.reason)
			? node.reason
			: FALLBACK_SKIP_REASON
		;

		counts.set(reason, (counts.get(reason) ?? 0) + 1);
	}

	return counts;
}

function countLine(messageId: string, count: number): string
{
	return Loc.getMessagePlural(messageId, count, { '#COUNT#': count }) ?? '';
}

const hasReferences = (node) => Array.isArray(node?.references) && node.references.length > 0;

// Own property only, for the reason the skip reasons are read that way.
const hasKnownHint = (node) => Object.hasOwn(HINT_MESSAGE_IDS, node?.hint);

function reviewLines(needsReview: Array<{ references?: Array<string>, hint?: string }>): Array<string>
{
	const lines = [];

	const withReferences = needsReview.filter((node) => hasReferences(node)).length;
	if (withReferences > 0)
	{
		lines.push(countLine(REVIEW_MESSAGE_ID, withReferences));
	}

	const unspecified = needsReview.filter((node) => !hasReferences(node) && !hasKnownHint(node)).length;
	if (unspecified > 0)
	{
		lines.push(countLine(REVIEW_UNSPECIFIED_MESSAGE_ID, unspecified));
	}

	return [...lines, ...hintLines(needsReview)];
}

function hintLines(needsReview: Array<{ hint?: string }>): Array<string>
{
	const hints = new Set(
		needsReview
			.filter((node) => hasKnownHint(node))
			.map((node) => node.hint),
	);

	return Object.entries(HINT_MESSAGE_IDS)
		.filter(([hint]) => hints.has(hint))
		.map(([, messageId]) => Loc.getMessage(messageId) ?? '')
	;
}

/**
 * The outcome of one insertion, a line per group. The queue of toasts shows only the item at its head,
 * so the toast joins them into one message: that is what lets the three groups be seen at once instead
 * of the last of three warnings replacing the two before it.
 */
function buildLines(prepared: PreparedFragment, nothingToInsert: boolean): Array<string>
{
	const lines = [];

	if (nothingToInsert)
	{
		lines.push(Loc.getMessage(NOTHING_TO_INSERT_MESSAGE_ID) ?? '');
	}

	if (prepared.blocks.length > 0)
	{
		lines.push(countLine(ADDED_MESSAGE_ID, prepared.blocks.length));
	}

	const counts = countByReason(prepared.skipped);
	for (const [reason, messageId] of Object.entries(SKIP_REASON_MESSAGE_IDS))
	{
		const count = counts.get(reason) ?? 0;
		if (count > 0)
		{
			lines.push(countLine(messageId, count));
		}
	}

	lines.push(...reviewLines(prepared.needsReview));

	return lines;
}

/**
 * What the user is told about an insertion from the library (AC-008). An insertion that lost nothing
 * and left nothing to tune is reported by the fragment on the canvas itself, so it raises no warning
 * at all - but it still takes the previous one down: the nodes it named belong to an insertion the
 * user has moved on from. A stock fragment that brought nothing is the exception: the canvas shows
 * nothing, so it is told in a line of its own even with nothing skipped.
 */
export function reportInsertOutcome(prepared: PreparedFragment, options: InsertOutcomeOptions = {}): void
{
	const diagram = useDiagramStore();
	diagram.clearFragmentInsertOutcome();

	const nothingToInsert = options?.nothingToInsert === true;
	if (!nothingToInsert && prepared.skipped.length === 0 && prepared.needsReview.length === 0)
	{
		return;
	}

	const lines = buildLines(prepared, nothingToInsert);

	diagram.markFragmentNodesForReview(prepared.needsReview);
	useToastStore().addCustom(lines.join('\n'), BLOCK_TOAST_TYPES.FRAGMENT_INSERT_OUTCOME);

	// The toast appears beside the canvas and takes no focus, so the summary of the insertion reaches a
	// screen reader only as an announcement. Announced line by line: the announcer cuts a message over
	// its own ceiling, and the line it cuts off is the last one - the one that says how many nodes are
	// left to tune. Its queue speaks the lines in the order they were handed over.
	for (const line of lines)
	{
		LiveAnnouncer.announce(line);
	}
}
