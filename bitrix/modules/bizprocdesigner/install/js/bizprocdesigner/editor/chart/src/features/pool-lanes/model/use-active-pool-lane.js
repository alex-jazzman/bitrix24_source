import { computed, getCurrentInstance, ref, toValue, watch } from 'ui.vue3';
import { useBlockDiagram } from 'bizprocdesigner.block-diagram';

function createSelection(activeBlockId, blocks): Object
{
	const selectedLaneId = ref(null);
	const pool = computed(() => (toValue(blocks) ?? []).find((block) => block.id === activeBlockId.value) ?? null);
	const laneIds = computed(() => pool.value?.node?.poolLanes?.map((lane) => lane.id) ?? []);

	function clear(): void
	{
		selectedLaneId.value = null;
	}

	function select(laneId: ?string): void
	{
		selectedLaneId.value = laneId && laneIds.value.includes(laneId) ? laneId : null;
	}

	function step(direction: number): ?string
	{
		const ids = laneIds.value;
		if (ids.length === 0)
		{
			clear();

			return null;
		}

		const index = ids.indexOf(selectedLaneId.value);
		const next = index < 0
			? (direction > 0 ? 0 : ids.length - 1)
			: (index + (direction > 0 ? 1 : ids.length - 1)) % ids.length;
		selectedLaneId.value = ids[next];

		return selectedLaneId.value;
	}

	function onLaneDeleted(poolKey: string, laneId: string, index: number): ?string
	{
		if (pool.value?.id !== poolKey || selectedLaneId.value !== laneId)
		{
			return selectedLaneId.value;
		}

		const remaining = laneIds.value.filter((id) => id !== laneId);
		selectedLaneId.value = remaining[Math.min(index, remaining.length - 1)] ?? null;

		return selectedLaneId.value;
	}

	watch(activeBlockId, clear, { flush: 'sync' });
	watch(laneIds, (ids) => {
		if (selectedLaneId.value !== null && !ids.includes(selectedLaneId.value))
		{
			clear();
		}
	}, { flush: 'post' });

	return { selectedLaneId, step, clear, select, onLaneDeleted };
}

export function useActivePoolLane(options: ?Object = null): Object
{
	if (options)
	{
		return createSelection(options.activeBlockId, options.blocks);
	}

	const app = getCurrentInstance()?.appContext.app;
	if (!app)
	{
		throw new Error('Pool lane selection needs the editor app');
	}

	if (!app.config.globalProperties.$activePoolLane)
	{
		const { activeBlockId, blocks } = useBlockDiagram();
		app.config.globalProperties.$activePoolLane = createSelection(activeBlockId, blocks);
	}

	return app.config.globalProperties.$activePoolLane;
}
