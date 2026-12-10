import { toValue } from 'ui.vue3';
import { useBlockDiagram, useCanvas, useHighlightedBlocks } from 'bizprocdesigner.block-diagram';

import { canvasViewOffsetY, diagramStore, pointToView } from '../../../entities/blocks';

export function useShowUsage()
{
	const diagram = diagramStore();
	const state = useBlockDiagram();
	const { setCamera } = useCanvas();
	const { replace } = useHighlightedBlocks();

	/**
	 * @param {string} targetId
	 * @param {string} definitionId
	 * @param {string} currentUsageId
	 * @returns {void}
	 */
	function showUsage(targetId, definitionId, currentUsageId)
	{
		if (diagram.templateBlockScope || targetId === currentUsageId)
		{
			return;
		}

		const current = diagram.blocks.find(({ id }) => id === currentUsageId);
		const target = diagram.blocks.find(({ id }) => id === targetId);
		const belongsToDefinition = (block) => block?.activity?.Type === 'NodeSubWorkflowActivity'
			&& block.activity.Properties?.DefinitionId === definitionId;
		if (!definitionId || !belongsToDefinition(current) || !belongsToDefinition(target))
		{
			return;
		}

		replace([targetId]);

		const insets = toValue(state.viewportInsets);
		const left = insets?.left ?? 0;
		const top = insets?.top ?? 0;
		const freeWidth = toValue(state.canvasWidth) - left - (insets?.right ?? 0);
		const freeHeight = toValue(state.canvasHeight) - top - (insets?.bottom ?? 0);
		if (!Number.isFinite(freeWidth) || !Number.isFinite(freeHeight) || freeWidth <= 0 || freeHeight <= 0)
		{
			return;
		}

		const rectMap = toValue(state.blocksRectMap);
		const measured = rectMap instanceof Map ? rectMap.get(targetId) : rectMap?.[targetId];
		const dimensions = Number.isFinite(measured?.width) && Number.isFinite(measured?.height)
			&& measured.width > 0 && measured.height > 0 ? measured : target.dimensions;
		const { width, height } = dimensions ?? {};
		const { x, y } = target.position ? pointToView(target.position, canvasViewOffsetY(diagram)) : {};
		if (![x, y, width, height].every((value) => Number.isFinite(value)) || width <= 0 || height <= 0)
		{
			return;
		}

		const zoom = Math.max(toValue(state.minZoom), Math.min(
			toValue(state.maxZoom),
			toValue(state.zoom),
			freeWidth / width,
			freeHeight / height,
		));
		const centerX = left + freeWidth / 2;
		const centerY = top + freeHeight / 2;
		setCamera({
			x: x + width / 2 - (centerX + toValue(state.blockDiagramLeft)) / zoom,
			y: y + height / 2 - (centerY + toValue(state.blockDiagramTop)) / zoom,
			zoom,
			anchorToViewport: false,
		});
	}

	return { showUsage };
}
