import { Type } from 'main.core';
import { computed, toValue } from 'ui.vue3';

import { CONNECTION_GROUP_DEFAULT_NAME } from '../constants';
import { GRID_SUBDIVISION } from '../utils';
import type {
	Getters,
	GroupedConnections,
	ConnectionGroupNames,
	DiagramBlockId,
	DiagramConnection,
	DiagramConnectionId,
	DiagramConnectionProxyRects,
	Rect,
	Transform,
} from '../types';

function isUsableRect(rect: ?Object): boolean
{
	return Type.isObjectLike(rect)
		&& [rect.x, rect.y, rect.width, rect.height].every((value) => Number.isFinite(value));
}

// eslint-disable-next-line max-lines-per-function
export function useGetters(state): Getters
{
	const transform = computed((): Transform => ({
		x: state.transformX,
		y: state.transformY,
		zoom: state.zoom,
		viewportX: state.viewportX,
		viewportY: state.viewportY,
	}));

	const canvasId = computed((): string | null => {
		return state.canvasRef?.canvasId ?? null;
	});

	const isMakeNewConnection = computed((): boolean => {
		return state.newConnection !== null;
	});

	const groupedConnections = computed((): GroupedConnections => {
		return state.connections
			.reduce((acc, connection) => {
				const type = connection?.type ?? CONNECTION_GROUP_DEFAULT_NAME;

				if (type in acc)
				{
					acc[type] = [...acc[type], connection];
				}
				else
				{
					acc[type] = [connection];
				}

				return acc;
			}, { [CONNECTION_GROUP_DEFAULT_NAME]: [] });
	});

	const connectionGroupNames = computed((): ConnectionGroupNames => {
		return Object.keys(toValue(groupedConnections));
	});

	const blockIdsInModel = computed((): Set<DiagramBlockId> => {
		return new Set(state.blocks.map((block) => block.id));
	});

	const isAnimate = computed((): boolean => {
		return state.animationQueue !== null;
	});

	const isDisabledBlockDiagram = computed((): boolean => {
		return state.isDisabled || toValue(isAnimate);
	});

	// The only place deciding which snap step is in effect. A step other than null merely permits
	// snapping; whether a gesture applies it is decided by the caller together with the Shift
	// modifier (`isSnapApplied`).
	// Counted from the base grid size (`canvasStyle.size`), so the step ignores zoom by design.
	// The default zoom ladder derives its finest level from the same divisor, so the step is a
	// line the canvas draws rather than a value of its own; a consumer passing a ladder of its
	// own has to keep that agreement. `snapSize` sets the step explicitly.
	const snapStep = computed((): number | null => {
		if (!state.snapToGrid)
		{
			return null;
		}

		if (Number.isFinite(state.snapSize) && state.snapSize > 0)
		{
			return state.snapSize;
		}

		return state.canvasGridSize / GRID_SUBDIVISION;
	});

	function getHiddenProxyId(blockId: DiagramBlockId): DiagramBlockId | null
	{
		return state.hiddenBlocks?.get(blockId) ?? null;
	}

	function isBlockHidden(blockId: DiagramBlockId): boolean
	{
		return getHiddenProxyId(blockId) !== null;
	}

	// Read per block, so a new map wakes only the nodes whose slot it changed.
	function getBlockLayerSlot(blockId: DiagramBlockId): number | null
	{
		const slot = state.blockLayers?.get(blockId);

		return Number.isInteger(slot) ? slot : null;
	}

	// The proxy as it stands right now: a gesture keeps the measured position up to date while the
	// model waits for mouseup, and the model states the size, which a collapse changes without a
	// fresh measure.
	function getProxyRect(proxyId: DiagramBlockId): Rect | null
	{
		const measured = state.blocksRectMap?.[proxyId] ?? {};
		const block = state.blocks.find((item) => item.id === proxyId) ?? null;
		const pick = (primary: ?number, fallback: ?number): ?number => {
			return Number.isFinite(primary) ? primary : fallback;
		};
		const rect = {
			x: pick(measured.x, block?.position?.x),
			y: pick(measured.y, block?.position?.y),
			width: pick(block?.dimensions?.width, measured.width),
			height: pick(block?.dimensions?.height, measured.height),
		};

		return isUsableRect(rect) ? rect : null;
	}

	// Null for a connection with no hidden end, so the route of an ordinary one is left alone.
	function getConnectionProxyRects(connection: DiagramConnection): DiagramConnectionProxyRects | null
	{
		const sourceProxyId = getHiddenProxyId(connection.sourceBlockId);
		const targetProxyId = getHiddenProxyId(connection.targetBlockId);

		if (sourceProxyId === null && targetProxyId === null)
		{
			return null;
		}

		const proxyRects = {};

		if (sourceProxyId !== null)
		{
			proxyRects.source = getProxyRect(sourceProxyId);
		}

		if (targetProxyId !== null)
		{
			proxyRects.target = getProxyRect(targetProxyId);
		}

		return proxyRects;
	}

	const proxiedConnectionIds = computed((): Set<DiagramConnectionId> => {
		if ((state.hiddenBlocks?.size ?? 0) === 0)
		{
			return new Set();
		}

		return new Set(
			state.connections
				.filter((connection) => {
					return isBlockHidden(connection.sourceBlockId) || isBlockHidden(connection.targetBlockId);
				})
				.map((connection) => connection.id),
		);
	});

	return {
		transform,
		canvasId,
		groupedConnections,
		connectionGroupNames,
		blockIdsInModel,
		isAnimate,
		isDisabledBlockDiagram,
		isMakeNewConnection,
		snapStep,
		proxiedConnectionIds,
		isBlockHidden,
		getBlockLayerSlot,
		getHiddenProxyId,
		getConnectionProxyRects,
	};
}
