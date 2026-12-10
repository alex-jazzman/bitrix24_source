import { computed, ref, toRaw, toValue, watch, type Ref } from 'ui.vue3';
import { diagramStore } from '../../../entities/blocks/stores/diagram';
import {
	type HistoryIdentitySnapshot,
	createDiagramHistoryIdentity,
} from '../../../shared/utils/diagram-history-identity';
import {
	isProcessNavigationNode,
	processBranches,
	processIncoming,
	processNodeId,
	processOrder,
	startBlockIds,
} from '../lib/describe-diagram';
import { useDiagramA11yStore } from './diagram-a11y-store';

type Step = { fromKey: string, targetKey: string, connectionKey: string };
type Pending = Step & { direction: 'down' | 'up' };
type Identity = Object;
type Center = { x: number, y: number };

type Options = {
	activeBlockId: Ref<string | null>,
	identity: Identity,
	getCenter: (block: Object) => Center | null,
};

// eslint-disable-next-line max-lines-per-function
export function useProcessNavigation({ activeBlockId, identity, getCenter }: Options): Object
{
	const a11y = useDiagramA11yStore();
	const path: Array<Step> = [];
	const selected = ref(new Map());
	let pending: Pending | null = null;
	let revertBefore: HistoryIdentitySnapshot | null = null;
	let observedSequence: number | null = null;
	let lastActiveId: string | null = null;
	let lastActiveKey: string | null = null;
	let observedStructure: HistoryIdentitySnapshot | null = null;
	let observedConnections: Array<Object> | null = null;
	let observedSource: string | null = null;
	let scopeIdentity: Identity | null = null;
	let scopeIdentitySource: string | null = null;

	// The keys follow the graph of the current canvas. Inside a template-block scope it is the graph of
	// the definition, keyed by an identity of its own: the one of the root also serves its history.
	function sourceKey(): string | null
	{
		const scope = diagramStore().templateBlockScope;

		return scope ? JSON.stringify([scope.definitionId, scope.usageId]) : null;
	}

	function sourceIdentity(source: string | null): Identity
	{
		if (source === null)
		{
			return identity;
		}

		if (scopeIdentity === null || scopeIdentitySource !== source)
		{
			scopeIdentity = createDiagramHistoryIdentity();
			scopeIdentitySource = source;
		}

		return scopeIdentity;
	}

	function snapshot(source: string | null = sourceKey()): HistoryIdentitySnapshot
	{
		const current = sourceIdentity(source);
		current.reconcile(diagramStore().scopeBlocks, diagramStore().scopeConnections);

		return current.capture();
	}

	function isStructural(
		source: string | null,
		before: HistoryIdentitySnapshot,
		after: HistoryIdentitySnapshot,
	): boolean
	{
		return source !== observedSource || sourceIdentity(source).classify(before, after) === 'structural';
	}

	function blockKey(id: string | null, state: HistoryIdentitySnapshot): string | null
	{
		return state.blocks.find((block) => block.id === id)?.key ?? null;
	}

	function blockId(key: string, state: HistoryIdentitySnapshot): string | null
	{
		return state.blocks.find((block) => block.key === key)?.id ?? null;
	}

	function connectionKey(id: string, state: HistoryIdentitySnapshot): string | null
	{
		return state.connections.find((connection) => connection.id === id)?.key ?? null;
	}

	function branches(id: string): Array<Object>
	{
		return processBranches(id, a11y.graph);
	}

	// A collapsed frame stands in for a start it hides.
	function starts(): Array<string>
	{
		const ids = startBlockIds(a11y.graph).map((id) => processNodeId(id, a11y.graph));

		return [...new Set(ids)].filter((id) => isProcessNavigationNode(id, a11y.graph));
	}

	function incoming(id: string): Array<Object>
	{
		return processIncoming(id, a11y.graph);
	}

	function nodeOf(id: string): string
	{
		return processNodeId(id, a11y.graph);
	}

	function clear(): void
	{
		path.length = 0;
		selected.value.clear();
		pending = null;
	}

	function observeStructure(): HistoryIdentitySnapshot
	{
		if (revertBefore !== null)
		{
			return revertBefore;
		}

		const source = sourceKey();
		const state = snapshot(source);
		if (observedStructure !== null && isStructural(source, observedStructure, state))
		{
			clear();
		}

		if (source !== observedSource)
		{
			lastActiveId = null;
			lastActiveKey = null;
		}
		observedStructure = state;
		observedConnections = diagramStore().scopeConnections;
		observedSource = source;

		return state;
	}

	// A group move writes its blocks one by one. A write that keeps the connections and the block ids of the
	// last observation in place cannot change the structure, so it skips the full pass over the graph.
	function keepsObservedStructure(): boolean
	{
		const blocks = toRaw(diagramStore().scopeBlocks);
		const observed = observedStructure?.blocks ?? [];

		return diagramStore().scopeConnections === observedConnections
			&& sourceKey() === observedSource
			&& blocks.length === observed.length
			&& blocks.every((block, index) => block.id === observed[index].id);
	}

	observedStructure = snapshot();
	observedConnections = diagramStore().scopeConnections;
	observedSource = sourceKey();
	watch(
		() => [diagramStore().templateBlockScope, diagramStore().scopeBlocks, diagramStore().scopeConnections],
		() => {
			if (!keepsObservedStructure())
			{
				observeStructure();
			}
		},
		{ flush: 'sync' },
	);

	function orderTail(): Array<string>
	{
		const graph = a11y.graph;
		const { reachable, terminals } = processOrder(graph);
		const known = new Set(reachable);
		const tail = graph.order.filter((id) => !known.has(id) && isProcessNavigationNode(id, graph));
		tail.sort((left, right) => {
			const a = getCenter(graph.blocks.get(left));
			const b = getCenter(graph.blocks.get(right));

			return (a?.y ?? 0) - (b?.y ?? 0) || (a?.x ?? 0) - (b?.x ?? 0)
				|| graph.order.indexOf(left) - graph.order.indexOf(right);
		});

		return starts().length === 0 ? tail : (terminals.length > 0 ? terminals : reachable);
	}

	// eslint-disable-next-line sonarjs/cognitive-complexity
	function navigationOrder(direction: string, id: string | null): string | null
	{
		pending = null;
		const state = observeStructure();
		const key = blockKey(id, state);
		lastActiveId = id;
		lastActiveKey = key;
		if (direction === 'first' || direction === 'Home')
		{
			return starts()[0] ?? orderTail()[0] ?? null;
		}

		if (direction === 'last' || direction === 'End')
		{
			return orderTail().at(-1) ?? null;
		}

		if (key === null || id === null)
		{
			return null;
		}

		if (direction === 'left' || direction === 'right' || direction === 'ArrowLeft' || direction === 'ArrowRight')
		{
			const choices = branches(id);
			if (choices.length === 0)
			{
				return null;
			}
			const current = selected.value.get(key);
			const index = choices.findIndex((connection) => connectionKey(connection.id, state) === current);
			const isRight = direction === 'right' || direction === 'ArrowRight';
			const next = index < 0 ? (isRight ? 0 : choices.length - 1)
				: (index + (isRight ? 1 : choices.length - 1)) % choices.length;
			const chosenKey = connectionKey(choices[next].id, state);
			if (chosenKey === null)
			{
				return null;
			}
			selected.value.set(key, chosenKey);

			return null;
		}

		if (direction === 'down' || direction === 'ArrowDown')
		{
			const choices = branches(id);
			const choice = choices.find((connection) => connectionKey(connection.id, state) === selected.value.get(key))
				?? choices[0];
			if (choice === undefined)
			{
				return null;
			}
			const targetId = nodeOf(choice.targetBlockId);
			const targetKey = blockKey(targetId, state);
			const chosenKey = connectionKey(choice.id, state);
			if (targetKey === null || chosenKey === null)
			{
				return null;
			}
			pending = {
				fromKey: key,
				targetKey,
				connectionKey: chosenKey,
				direction: 'down',
			};

			return targetId;
		}

		if (direction === 'up' || direction === 'ArrowUp')
		{
			const last = path.at(-1);
			const remembered = last?.targetKey === key && !a11y.graph.hidden.has(blockId(last.fromKey, state))
				? last : null;
			const fallback = incoming(id)[0];
			const fromKey = remembered?.fromKey ?? blockKey(fallback ? nodeOf(fallback.sourceBlockId) : null, state);
			const edgeKey = remembered?.connectionKey ?? connectionKey(fallback?.id ?? '', state);
			if (fromKey === null || edgeKey === null)
			{
				return null;
			}
			pending = { fromKey, targetKey: key, connectionKey: edgeKey, direction: 'up' };

			return blockId(fromKey, state);
		}

		return null;
	}

	function observeTransition({ sequence, source, before, after }: Object): void
	{
		if (observedSequence === sequence)
		{
			return;
		}
		observedSequence = sequence;
		const state = observeStructure();
		const beforeKey = blockKey(before, state)
			?? (before === lastActiveId ? lastActiveKey : null);
		const afterKey = blockKey(after, state);
		lastActiveId = after;
		lastActiveKey = afterKey;
		const step = pending;
		pending = null;
		if (beforeKey === afterKey)
		{
			return;
		}

		if (source === 'canvas' && step !== null)
		{
			if (step.direction === 'down' && step.fromKey === beforeKey && step.targetKey === afterKey)
			{
				path.push(step);

				return;
			}

			if (step.direction === 'up' && step.targetKey === beforeKey && step.fromKey === afterKey)
			{
				if (path.at(-1)?.targetKey === beforeKey)
				{
					path.pop();
				}
				selected.value.set(step.fromKey, step.connectionKey);

				return;
			}
		}
		clear();
	}

	function beginRevert(): void
	{
		revertBefore = observeStructure();
		pending = null;
	}

	function endRevert(): void
	{
		if (revertBefore === null)
		{
			return;
		}
		const before = revertBefore;
		revertBefore = null;
		const source = sourceKey();
		const after = snapshot(source);
		const isChanged = isStructural(source, before, after);
		observedStructure = after;
		observedConnections = diagramStore().scopeConnections;
		observedSource = source;
		if (isChanged)
		{
			clear();
		}
	}

	const currentConnectionId = computed(() => {
		const id = toValue(activeBlockId);
		const state = snapshot();
		const key = blockKey(id, state);
		if (id === null || key === null)
		{
			return null;
		}
		const choices = branches(id);

		return choices.find((connection) => connectionKey(connection.id, state) === selected.value.get(key))?.id
			?? choices[0]?.id ?? null;
	});

	return { navigationOrder, currentConnectionId, observeTransition, beginRevert, endRevert, clear };
}
