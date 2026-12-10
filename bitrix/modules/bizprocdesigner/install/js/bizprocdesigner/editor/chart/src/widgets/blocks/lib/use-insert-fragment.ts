import { Text, Type } from 'main.core';
import { nextTick, toValue } from 'ui.vue3';

import { canvasViewOffsetY, pointToView } from '../../../entities/blocks';
import { withForeignCollapsedFramesUnfolded } from '../../../entities/blocks/lib/frame-collapsed-members.ts';
import { fragmentLibraryApi } from '../../../entities/fragment-library';
import { fragmentLaneLists } from '../../../features/pool-lanes';
import { isBackdropBlockType } from '../../../shared/constants';
import { handleResponseError } from '../../../shared/utils';
import { getFallbackInsertPoint } from './get-fallback-insert-point.ts';

const refused = () => ({ isRefused: true, blocks: [] });
const inserted = (blocks) => ({ isRefused: false, blocks });

// A stock fragment is addressed by the code of its package, a fragment of the library by its row.
const isStockFragmentId = (fragmentId) => Type.isString(fragmentId);

// The type of a node as the scheme and the server spell it may differ in case and in the legacy prefix.
const normalizeActivityType = (type) => String(type ?? '').replace(/^cbp/i, '').toLowerCase();

// A reference to a constant of the process, `{=Constant:Key}` with any spacing, case and modifier.
const CONSTANT_REFERENCE = /^{=\s*constant\s*:\s*([^\s>}]+)/i;

/**
 * A stock fragment without a wizard refers to the fields of the stock wizards, which the server lists to
 * review: it does not see the unsaved draft. A field the process already has - brought by an earlier stock
 * fragment, say - is no place to review, so its references leave the list, and so does an entry left with
 * nothing to fix.
 */
function withoutKnownConstants(prepared, constants)
{
	if (!Type.isPlainObject(constants) || !Array.isArray(prepared.needsReview))
	{
		return prepared;
	}

	const isKnown = (reference) => {
		const match = CONSTANT_REFERENCE.exec(String(reference ?? ''));

		return match !== null && Object.hasOwn(constants, match[1]);
	};

	const needsReview = prepared.needsReview
		.map((entry) => ({
			...entry,
			references: (entry.references ?? []).filter((reference) => !isKnown(reference)),
		}))
		.filter((entry) => entry.references.length > 0 || Type.isStringFilled(entry.hint))
	;

	return { ...prepared, needsReview };
}

/**
 * The conditions of a stock fragment on the scheme of the receiver (the settings of a chat bot, for one)
 * are checked here and not by the server: it does not see the unsaved draft. The scheme is read with the
 * inserted blocks already on it, so a fragment that brings the node itself asks for nothing.
 */
function withMissingConditions(prepared, blocks)
{
	const conditions = prepared.reviewIfMissing;
	if (!Array.isArray(conditions) || conditions.length === 0)
	{
		return prepared;
	}

	const presentTypes = new Set(blocks.map((block) => normalizeActivityType(block?.activity?.Type)));
	const missing = conditions
		.filter((condition) => !presentTypes.has(normalizeActivityType(condition.nodeType)))
		.map(({ nodeName, title, hint }) => ({ nodeName, title, references: [], hint }))
	;

	return missing.length > 0
		? { ...prepared, needsReview: [...prepared.needsReview, ...missing] }
		: prepared
	;
}

// The answer of the server, or `null` once its refusal is told: the insertion is refused then.
async function prepareFragment(fragmentId, diagramStore)
{
	const { templateId, documentTypeSigned } = diagramStore;

	try
	{
		return await (
			isStockFragmentId(fragmentId)
				? fragmentLibraryApi.prepareStockInsert(fragmentId, templateId, documentTypeSigned)
				: fragmentLibraryApi.prepareInsert(fragmentId, templateId, documentTypeSigned)
		);
	}
	catch (error)
	{
		handleResponseError(error);

		return null;
	}
}

/**
 * The rule the paste from the buffer lays a fragment out by: origin is the position of the first
 * block, the rest keep their offsets from it, so the fragment moves as a whole. The point is only
 * rounded and never aligned to the grid, so the fragment lands exactly where it was aimed at.
 */
function layoutFragment(blocks, point)
{
	const insertPoint = { x: Math.round(point.x), y: Math.round(point.y) };
	const origin = { ...blocks[0].position };

	return blocks.map((block) => ({
		...block,
		position: {
			x: insertPoint.x + (block.position.x - origin.x),
			y: insertPoint.y + (block.position.y - origin.y),
		},
	}));
}

/**
 * The rectangle a pool or a frame of the fragment would occupy on the scheme. A block without finite
 * positive dimensions is not checked: there is no area to compare.
 */
function containerRect(block)
{
	if (!isBackdropBlockType(block.type))
	{
		return null;
	}

	const { width, height } = block.dimensions ?? {};
	const isSized = Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;

	return isSized ? { x: block.position.x, y: block.position.y, width, height } : null;
}

/**
 * The insertion has no placement rule of its own to push a container aside, so a pool or a frame of
 * the fragment over a pool or a frame of the scheme is refused instead. Nodes are not checked: a node
 * under a container, or a container over nodes, is what the scheme allows anyway.
 */
function overlapsSchemeContainer(blocks, findOverlappingContainerIds)
{
	return blocks.some((block) => {
		const rect = containerRect(block);

		return rect !== null && findOverlappingContainerIds(rect).length > 0;
	});
}

// The whole canvas state, including the animation lock and the insertion currently in flight.
function canInsert(diagramStore, isDisabledBlockDiagram, expectedInsertionId = null)
{
	return !toValue(isDisabledBlockDiagram)
		&& diagramStore.isWriteLocked !== true
		&& diagramStore.insertingFragmentId === expectedInsertionId
	;
}

/**
 * Adds a fragment of the library to the canvas (ALG-01). It creates no copy machine of its own and
 * never touches the copy buffer: the fragment travels straight from the server to the public
 * interface of the canvas. The names of the nodes and the references between them are already
 * rewritten by the server, so the only ids issued here are the ones of the connections - those
 * belong to the canvas.
 *
 * The insertion answers with `{ isRefused, blocks }`: a refusal is not an empty insertion, and a
 * fragment whose every node was skipped is not a refusal either.
 */
export function useInsertFragment(options)
{
	const {
		diagramStore,
		blockDiagram,
		highlightedBlocks,
		history,
		afterFragmentAdded,
		createConnectionId = () => Text.getRandom(),
		reportOutcome = () => {},
		recordInsertedActivities = () => {},
		findOverlappingContainerIds = () => [],
		reportContainerOverlap = () => {},
	} = options;

	const { isDisabledBlockDiagram, addBlocks, addConnections } = blockDiagram;

	async function addFragment(fragmentId, point)
	{
		const prepared = await prepareFragment(fragmentId, diagramStore);
		if (prepared === null)
		{
			return refused();
		}

		// Asked again after the request: the lock and the animation of the layout both start while it
		// is in flight, and the answer is not worth a write the canvas would refuse now.
		if (!canInsert(diagramStore, isDisabledBlockDiagram, fragmentId))
		{
			return refused();
		}

		const isStock = isStockFragmentId(fragmentId);

		if (prepared.blocks.length === 0)
		{
			// Everything was skipped: the reasons are worth telling, the scheme is not touched. A stock
			// fragment says so in a line of its own: it may also have left the set while the library was open.
			if (isStock)
			{
				reportOutcome(prepared, { nothingToInsert: true });
			}
			else
			{
				reportOutcome(prepared);
			}

			return inserted([]);
		}

		// The point of the pointer is where the canvas draws; the place of the rule is the model.
		const fallbackPoint = getFallbackInsertPoint(diagramStore.blocks ?? []);
		// Unfolded first: the refusal below measures the frames at the size they are inserted with.
		const laidOutBlocks = withForeignCollapsedFramesUnfolded(layoutFragment(
			prepared.blocks,
			point ?? pointToView(fallbackPoint, canvasViewOffsetY(diagramStore)),
		));

		// Nothing is inserted, so there is no summary of skipped nodes to tell either.
		if (overlapsSchemeContainer(laidOutBlocks, findOverlappingContainerIds))
		{
			reportContainerOverlap();

			return refused();
		}

		const blocks = fragmentLaneLists(laidOutBlocks);
		const connections = prepared.connections.map((connection) => ({
			...connection,
			id: createConnectionId(),
		}));

		highlightedBlocks.clear();
		addBlocks(blocks);
		addConnections(connections);
		// Before the shared post-processing: its immediate save already carries the lanes.
		recordInsertedActivities(blocks);
		if (isStock)
		{
			// Before the post-processing as well: its save is the one that carries the template.
			diagramStore.addMissingTemplateConstants(prepared.constants ?? {});
		}
		afterFragmentAdded(blocks, connections);

		// The order of the canvas: the highlight is queued first and the snapshot, deferred to the
		// same queue, is registered after it, so the step of the history already carries the selection.
		void nextTick(() => {
			highlightedBlocks.replace(blocks.map((block) => block.id));
		});
		void history.makeSnapshot();

		reportOutcome(
			isStock
				? withMissingConditions(
					withoutKnownConstants(prepared, diagramStore.template?.CONSTANTS),
					diagramStore.blocks ?? [],
				)
				: prepared,
		);

		return inserted(blocks);
	}

	// A number is a row of the library, a string the code of a stock fragment.
	async function insertFragment(fragmentId, point = null)
	{
		if (!canInsert(diagramStore, isDisabledBlockDiagram))
		{
			return refused();
		}

		diagramStore.startFragmentInsert(fragmentId);
		try
		{
			return await addFragment(fragmentId, point);
		}
		finally
		{
			diagramStore.finishFragmentInsert();
		}
	}

	return { insertFragment };
}
