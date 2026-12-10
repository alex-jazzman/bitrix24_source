import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { toValue } from 'ui.vue3';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode } from 'bizprocdesigner.feature';

import { canvasViewOffsetY, pointToView } from '../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../entities/template-blocks/stores/template-blocks.ts';
import { useFeature } from '../../../shared/composables';

import { getFallbackInsertPoint } from './get-fallback-insert-point.ts';

/**
 * Adds a node of the catalog to the canvas without a drag. The keyboard stays in the catalog, so the
 * node is announced instead of being pointed at: what moved is the camera and the scheme, not the
 * focus.
 *
 * `afterBlockAdded` is the place for whatever the drop of a node does to the block once the canvas
 * holds it: it runs before the block is saved, so both ways of adding a node save the same thing.
 */
export function useAddCatalogNode(options)
{
	const {
		diagramStore,
		blockDiagram,
		canvas,
		highlightedBlocks,
		afterBlockAdded = () => {},
	} = options;
	const { isDisabledBlockDiagram, addBlock } = blockDiagram;
	const { isFeatureAvailable } = useFeature();

	// The same admission the insertion of a fragment asks for: the state of the canvas as a whole and
	// not the ban on writing alone.
	function canAdd()
	{
		return !toValue(isDisabledBlockDiagram) && diagramStore.isWriteLocked !== true
			&& !diagramStore.templateBlockScope;
	}

	/**
	 * The history step is not taken here: `ADD_BLOCK` is one of the hooks the canvas makes a snapshot
	 * by, and the wrapper of the canvas does not redefine that set - a snapshot taken here would be
	 * the second one, and undoing a single insertion would take two presses.
	 */
	function addCatalogNode(block)
	{
		if (!canAdd() || (block.activity?.Type === 'NodeSubWorkflowActivity'
			&& (!isFeatureAvailable(FeatureCode.templateBlocks)
				|| !useTemplateBlocksStore().getDefinition(block.activity.Properties?.DefinitionId))))
		{
			return false;
		}

		// The declaration of a container travels with the drag and stops at the canvas, which strips it
		// at the drop (`onDrop` in bizprocdesigner.block-diagram): the model keeps no such field, and the draft is
		// saved from the block as it stands here.
		const { isBackdrop, ...blockToAdd } = block;
		// The place of the rule is the model; the canvas takes the view, lower by the canvas offset.
		const fallbackPoint = getFallbackInsertPoint(diagramStore.blocks ?? []);
		const addedBlock = { ...blockToAdd, position: pointToView(fallbackPoint, canvasViewOffsetY(diagramStore)) };

		addBlock(addedBlock);
		afterBlockAdded(addedBlock);
		// The side effect of a node dropped on the canvas: the mark of the edit and an immediate save
		// instead of the deferred one.
		void diagramStore.updateBlockPublishStatus(addedBlock);
		highlightedBlocks.replace([addedBlock.id]);
		canvas.goToBlock(addedBlock);
		LiveAnnouncer.announce(
			Loc.getMessage('BIZPROCDESIGNER_EDITOR_CATALOG_NODE_ADDED_ARIA', {
				'#TITLE#': addedBlock.node?.title ?? '',
			}) ?? '',
			'polite',
		);

		return true;
	}

	return { addCatalogNode };
}
