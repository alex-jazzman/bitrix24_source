import { Loc, Type } from 'main.core';

import {
	announceSequence,
	cancelAnnounceSequence,
	reserveNativeAnnouncement,
} from '../../../shared/a11y/announce';
import { formatTemplateBlockCount } from '../../../shared/utils/template-block-count.ts';
import { poolLaneTitle } from '../../../entities/blocks/lib/pool-lane-title';
import {
	describeConnectionMessages,
	describeNodeName,
	describeNodeNameMessages,
	describeNodeRelationsMessages,
	processBranches,
} from '../lib/describe-diagram';

type StreamName = 'navigation' | 'selection';
type Stream = { revision: number, messages: Array<string>, delivered: number };

const OWNER = 'diagram-navigation';
const PHRASE = 'BIZPROCDESIGNER_EDITOR_ARIA_';
let nextGeneration = 0;

function equalIds(left: Array<string>, right: Array<string>): boolean
{
	return left.length === right.length && left.every((id) => right.includes(id));
}

function message(suffix: string, values: Object = {}): Array<string>
{
	const result = Loc.getMessage(`${PHRASE}${suffix}`, values);

	return Type.isStringFilled(result) ? [result] : [];
}

function hasRelations(id: string, graph: Object): boolean
{
	return (graph.incoming.get(id)?.length ?? 0) > 0
		|| (graph.outgoing.get(id)?.length ?? 0) > 0
		|| (graph.aux.get(id)?.length ?? 0) > 0;
}

// eslint-disable-next-line max-lines-per-function
export function useNavigationAnnouncements({ graph, root, connectionId, selectedIds, laneSelection }: Object): Object
{
	const streams: { [StreamName]: Stream } = {
		navigation: { revision: 0, messages: [], delivered: 0 },
		selection: { revision: 0, messages: [], delivered: 0 },
	};
	let currentGeneration: ?number = null;
	let delivery: Array<{ stream: StreamName, revision: number, index: number }> = [];
	let searchOpen = false;
	let searchClosing = false;
	let pendingActive: ?string = null;
	let hasPendingActive = false;
	let pendingSelection: ?Array<string> = null;
	let pendingSearch: ?Object = null;
	let flushScheduled = false;
	let disposed = false;
	let lastSelection = [...selectedIds()];

	function clear(): void
	{
		for (const stream of Object.values(streams))
		{
			stream.messages = [];
			stream.delivered = 0;
		}

		currentGeneration = null;
		delivery = [];
		pendingActive = null;
		hasPendingActive = false;
		pendingSelection = null;
		pendingSearch = null;
	}

	function publish(): void
	{
		const messages = [];
		const nextDelivery = [];
		for (const name of ['navigation', 'selection'])
		{
			const stream = streams[name];
			for (let index = stream.delivered; index < stream.messages.length; index++)
			{
				messages.push(stream.messages[index]);
				nextDelivery.push({ stream: name, revision: stream.revision, index });
			}
		}

		if (messages.length === 0)
		{
			if (currentGeneration !== null)
			{
				cancelAnnounceSequence({ owner: OWNER, generation: currentGeneration, byOwner: OWNER });
				currentGeneration = null;
			}

			return;
		}

		const generation = ++nextGeneration;
		delivery = nextDelivery;
		currentGeneration = generation;
		announceSequence(messages, {
			owner: OWNER,
			generation,
			onDelivered: ({ generation: deliveredGeneration, index }) => {
				if (currentGeneration !== deliveredGeneration)
				{
					return;
				}
				const cursor = delivery[index];
				const stream = cursor && streams[cursor.stream];
				if (stream && stream.revision === cursor.revision)
				{
					stream.delivered = Math.max(stream.delivered, cursor.index + 1);
				}
			},
			onReplaced: ({ byOwner }) => {
				if (byOwner !== OWNER)
				{
					clear();
				}
			},
			onCancelled: ({ byOwner }) => {
				if (byOwner !== OWNER)
				{
					clear();
				}
			},
		});
	}

	function replace(name: StreamName, messages: Array<string>): void
	{
		const stream = streams[name];
		stream.revision++;
		stream.messages = messages.filter((part) => Type.isStringFilled(part));
		stream.delivered = 0;
		publish();
	}

	function nodeMessages(id: ?string, outsideRoot: boolean): Array<string>
	{
		if (id === null)
		{
			return [];
		}

		const currentGraph = graph();
		const block = currentGraph.blocks.get(id);
		if (!block)
		{
			return [];
		}

		if (!outsideRoot)
		{
			reserveNativeAnnouncement(describeNodeName(block, currentGraph));
		}

		return [
			...(outsideRoot ? describeNodeNameMessages(block, currentGraph) : []),
			...(hasRelations(id, currentGraph) ? describeNodeRelationsMessages(id, currentGraph) : []),
		];
	}

	function selectedMessages(ids: Array<string>): Array<string>
	{
		if (ids.length === 0)
		{
			return message('SELECTION_CLEARED');
		}

		if (ids.length === 1)
		{
			const currentGraph = graph();
			const block = currentGraph.blocks.get(ids[0]);
			const named = block && describeNodeNameMessages(block, currentGraph);
			if (named?.length)
			{
				return named;
			}
		}

		return message('SELECTION_COUNT', { '#COUNT#': formatTemplateBlockCount(ids.length) });
	}

	function flushSearch(search: Object): void
	{
		const { kind, before, after } = search;
		const selectionChanged = !equalIds(before.selectedIds, after.selectedIds);
		lastSelection = [...after.selectedIds];
		pendingSelection = null;
		hasPendingActive = false;
		if (kind === 'result')
		{
			const id = after.activeId ?? after.selectedIds[0] ?? null;
			const messages = nodeMessages(id, true);
			replace('navigation', messages.length === 0 && id !== null
				? selectedMessages([id]) : messages);
		}
		else if (kind === 'cancel')
		{
			if (before.activeId !== after.activeId)
			{
				replace('navigation', nodeMessages(after.activeId, root() !== document.activeElement));
			}

			if (selectionChanged)
			{
				replace('selection', selectedMessages(after.selectedIds));
			}
		}
	}

	function flush(): void
	{
		flushScheduled = false;
		if (disposed)
		{
			return;
		}

		const search = pendingSearch;
		pendingSearch = null;
		if (search)
		{
			flushSearch(search);

			return;
		}

		if (hasPendingActive)
		{
			const id = pendingActive;
			hasPendingActive = false;
			pendingActive = null;
			if (id === null)
			{
				replace('navigation', []);
			}
			else
			{
				const messages = nodeMessages(id, root() !== document.activeElement);
				replace('navigation', messages);
			}
		}

		if (pendingSelection && !searchOpen && !searchClosing)
		{
			const ids = pendingSelection;
			pendingSelection = null;
			if (!equalIds(ids, lastSelection))
			{
				lastSelection = [...ids];
				replace('selection', selectedMessages(ids));
			}
		}
	}

	function schedule(): void
	{
		if (!flushScheduled)
		{
			flushScheduled = true;
			queueMicrotask(flush);
		}
	}

	function observeActive(after: ?string): void
	{
		pendingActive = after;
		hasPendingActive = true;
		schedule();
	}

	function observeSelection(ids: Array<string>, dragging: boolean = false): void
	{
		pendingSelection = [...ids];
		if (!dragging)
		{
			schedule();
		}
	}

	function observeSearch(transition: Object): void
	{
		pendingSearch = transition;
		searchClosing = false;
		schedule();
	}

	function setSearchOpen(opened: boolean): void
	{
		searchOpen = opened;
		if (!opened)
		{
			searchClosing = true;
			queueMicrotask(() => {
				queueMicrotask(() => {
					searchClosing = false;
					schedule();
				});
			});
		}
	}

	function branch(id: ?string): void
	{
		if (id === null)
		{
			replace('navigation', []);

			return;
		}

		const currentGraph = graph();
		const connection = processBranches(id, currentGraph).find((edge) => edge.id === connectionId());
		if (connection)
		{
			replace('navigation', describeConnectionMessages(connection, currentGraph));
		}
		else
		{
			replace('navigation', []);
		}
	}

	function lane(): void
	{
		const { pool, laneId } = laneSelection();
		const index = pool?.node?.poolLanes?.findIndex((item) => item.id === laneId) ?? -1;
		if (index < 0)
		{
			replace('navigation', []);

			return;
		}

		const title = poolLaneTitle(pool.node.poolLanes[index], index);
		replace('navigation', message('LANE_SELECTED', { '#TITLE#': title }));
	}

	function noTarget(direction: string): void
	{
		const names = {
			down: 'DOWN',
			up: 'UP',
			left: 'LEFT',
			right: 'RIGHT',
			ArrowDown: 'DOWN',
			ArrowUp: 'UP',
			ArrowLeft: 'LEFT',
			ArrowRight: 'RIGHT',
		};
		const suffix = names[direction];
		if (suffix)
		{
			replace('navigation', message(`NO_CONNECTION_${suffix}`));
		}
	}

	function dispose(): void
	{
		disposed = true;
		if (currentGeneration !== null)
		{
			cancelAnnounceSequence({ owner: OWNER, generation: currentGeneration, byOwner: OWNER });
		}
	}

	return {
		observeActive,
		observeSelection,
		observeSearch,
		setSearchOpen,
		branch,
		lane,
		noTarget,
		dispose,
	};
}
