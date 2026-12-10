import { computed, nextTick, onBeforeUnmount, ref, toValue, watch } from 'ui.vue3';
import { useBlockDiagram } from 'bizprocdesigner.block-diagram';

import { diagramStore } from '../../../entities/blocks';
import { projectScopePins, useTemplateBlocksStore } from '../../../entities/template-blocks/index.ts';
import { layoutScopePins } from '../lib/pin-geometry.ts';

function measureMountedPort(element, layout, zoom)
{
	if (!layout?.isConnected || !layout.contains(element) || !Number.isFinite(zoom) || zoom <= 0)
	{
		return null;
	}

	const origin = layout.getBoundingClientRect();
	const rect = element.getBoundingClientRect();

	return {
		x: (rect.x - origin.x) / zoom,
		y: (rect.y - origin.y) / zoom,
		width: rect.width / zoom,
		height: rect.height / zoom,
	};
}

function measurementKey(blockId, portId)
{
	return JSON.stringify([blockId, portId]);
}

function rectCoordinates(rect)
{
	return rect ? [rect.x, rect.y, rect.width, rect.height] : [];
}

function matchesMeasurement(measurement, rect)
{
	return measurement && measurement.rect === rect
		&& measurement.coordinates.every((value, index) => value === rectCoordinates(rect)[index])
	;
}

function blockGeometry(blocks, blockId)
{
	const block = blocks.find(({ id }) => id === blockId);

	return block ? JSON.stringify([block.position, block.dimensions, block.ports?.map(({ id }) => id)]) : '';
}

function collectMeasurements(portsElMap, portsRectMap)
{
	const measurements = new Map();
	for (const [blockId, ports] of toValue(portsElMap))
	{
		for (const [portId, element] of ports)
		{
			const rect = toValue(portsRectMap)[blockId]?.[portId];
			measurements.set(measurementKey(blockId, portId), {
				element,
				rect,
				coordinates: rectCoordinates(rect),
			});
		}
	}

	return measurements;
}

function discardStaleMeasurements(retainedMeasurements, previousKey, key, diagram)
{
	for (const [measurement, retained] of retainedMeasurements)
	{
		if (previousKey !== key || retained.geometry !== blockGeometry(diagram.scopeBlocks, retained.blockId))
		{
			retainedMeasurements.delete(measurement);
		}
	}
}

/**
 * @typedef {import('../../../entities/template-blocks/scope-pins.ts').ScopePinProjection} ScopePinProjection
 * @returns {{ scopeKey: import('ui.vue3').ComputedRef<string>,
 * projection: import('ui.vue3').ComputedRef<ScopePinProjection>,
 * layout: import('ui.vue3').ComputedRef<import('../lib/pin-geometry.ts').ScopePinLayout> }}
 */
export function useScopePins()
{
	const diagram = diagramStore();
	const definitions = useTemplateBlocksStore();
	const { portsRectMap, portsElMap, portsGeometryVersion, transformLayoutRef, zoom } = useBlockDiagram();
	const scopeKey = computed(() => {
		const scope = diagram.templateBlockScope;

		return scope ? JSON.stringify([scope.definitionId, scope.usageId]) : '';
	});
	const definition = computed(() => definitions.getDefinition(diagram.templateBlockScope?.definitionId));
	const projection = computed(() => (scopeKey.value && definition.value
		? projectScopePins(scopeKey.value, definition.value) : { pins: [], edges: [] }))
	;
	const ready = ref(false);
	const mounted = ref(true);
	let generation = 0;
	let initialized = false;
	let previousMeasurements = new Map();
	const retainedMeasurements = new Map();

	watch([scopeKey, definition, () => diagram.graphRevision], async ([key], previous) => {
		const pendingGeneration = ++generation;
		ready.value = false;
		previousMeasurements = new Map();
		// Undo and redo replace the definition object: a culled node keeps its retained
		// coordinates while its model geometry is the same, otherwise they are stale.
		discardStaleMeasurements(retainedMeasurements, previous?.[0], key, diagram);

		if (initialized)
		{
			previousMeasurements = collectMeasurements(portsElMap, portsRectMap);
		}
		initialized = true;
		await nextTick();
		if (mounted.value && generation === pendingGeneration)
		{
			ready.value = true;
		}
	}, { immediate: true, flush: 'sync' });

	const layout = computed(() => {
		if (!mounted.value)
		{
			return { pins: [], edges: [] };
		}

		const rects = {};
		toValue(portsGeometryVersion);
		if (ready.value)
		{
			for (const edge of projection.value.edges)
			{
				const { blockId, portId } = edge;
				const key = measurementKey(blockId, portId);
				const element = toValue(portsElMap).get(blockId)?.get(portId);
				const rect = toValue(portsRectMap)[blockId]?.[portId];
				const previous = previousMeasurements.get(key);
				const retained = retainedMeasurements.get(key);
				const unchanged = previous?.element === element && matchesMeasurement(previous, rect);
				const remounted = retained && retained.element !== element && matchesMeasurement(retained, rect);
				let currentRect = retained && rect
					? (matchesMeasurement(retained, rect) ? retained.currentRect : rect) : null
				;
				if (element?.isConnected)
				{
					currentRect = unchanged || remounted || !rect
						? measureMountedPort(element, toValue(transformLayoutRef), toValue(zoom)) : rect
					;
				}

				if (!currentRect)
				{
					retainedMeasurements.delete(key);

					continue;
				}
				retainedMeasurements.set(key, {
					element: element?.isConnected ? element : retained?.element,
					rect,
					coordinates: rectCoordinates(rect),
					currentRect: { ...currentRect },
					blockId,
					geometry: blockGeometry(diagram.scopeBlocks, blockId),
				});

				if (!Object.prototype.hasOwnProperty.call(rects, blockId))
				{
					Object.defineProperty(rects, blockId, { value: {}, enumerable: true });
				}
				Object.defineProperty(rects[blockId], portId, {
					value: currentRect, enumerable: true, configurable: true,
				});
			}
		}

		return layoutScopePins(projection.value, diagram.scopeBlocks, rects);
	});
	onBeforeUnmount(() => {
		mounted.value = false;
		ready.value = false;
		generation += 1;
		previousMeasurements.clear();
		retainedMeasurements.clear();
	});

	return { scopeKey, projection, layout };
}
