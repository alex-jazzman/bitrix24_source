import { nextTick, toValue, onUnmounted } from 'ui.vue3';
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { isKeyboardBusyByOverlay, useBlockDiagram, useCanvas } from 'bizprocdesigner.block-diagram';

import { nodeTitleEditServices } from '../../../entities/blocks';
import { useEditComment } from '../../../features/blocks/composables/use-edit-comment';
import { canEditPoolLanes, useActivePoolLane } from '../../../features/pool-lanes';
import { diagramStore } from '../../../entities/blocks/stores/diagram';
import { BLOCK_TYPES } from '../../../shared/constants';
import { beginCanvasFocusReturn, markCanvasMenuEvent } from '../../../shared/utils/canvas-action-focus';

const LANE_TITLE_SELECTOR = '.editor-chart-pool-lane__title';
const BLOCK_CONTAINER_SELECTOR = '.editor-chart-block-container';

function isRootKey(event: Event, root: ?HTMLElement, disabled: boolean): boolean
{
	return root instanceof HTMLElement
		&& event.target === root
		&& document.activeElement === root
		&& !disabled
		&& !isKeyboardBusyByOverlay();
}

function blockContainer(root: HTMLElement, blockId: string): ?HTMLElement
{
	const ids = new Set([
		`bizprocdesigner-block-${blockId}`,
		`bizprocdesigner-block-frame-${blockId}`,
		`bizprocdesigner-block-pool-${blockId}`,
	]);
	const node = [...root.querySelectorAll('[data-testid]')].find((item) => {
		return ids.has(item.dataset.testid);
	});

	return node instanceof HTMLElement ? node.closest(BLOCK_CONTAINER_SELECTOR) : null;
}

function createMenuActions({
	root, disabled, activeBlockId, getActive, goToBlockById, activePoolLane, dispatchLaneAction,
}: Object): Object
{
	let menuKeyPressed = false;

	function onMenuKey(event: KeyboardEvent | MouseEvent): void
	{
		const suppressNativeEcho = event instanceof KeyboardEvent;
		const canvasRoot = toValue(root);
		const block = getActive();
		if (!isRootKey(event, canvasRoot, toValue(disabled)) || !block)
		{
			return;
		}

		const laneId = activePoolLane.selectedLaneId.value;
		const focusReturn = beginCanvasFocusReturn({ root: canvasRoot, blockId: block.id, source: 'keyboard-menu' });
		menuKeyPressed = suppressNativeEcho;
		goToBlockById(block.id);
		void nextTick().then(() => new Promise((resolve) => {
			requestAnimationFrame(resolve);
		})).then(() => {
			if (toValue(root) !== canvasRoot || toValue(activeBlockId) !== block.id)
			{
				menuKeyPressed = false;
				focusReturn.cancel();

				return;
			}

			if (block.type === BLOCK_TYPES.POOL && laneId !== null)
			{
				menuKeyPressed = dispatchLaneAction('bizprocdesigner:lane-menu', block.id, laneId) && suppressNativeEcho;
				focusReturn.cancel();

				return;
			}

			const container = blockContainer(canvasRoot, block.id);
			if (!container)
			{
				menuKeyPressed = false;
				focusReturn.cancel();

				return;
			}

			const point = container.getBoundingClientRect();
			const menuEvent = new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: point.left,
				clientY: point.bottom,
			});
			markCanvasMenuEvent(menuEvent, focusReturn);
			container.dispatchEvent(menuEvent);
			menuKeyPressed = suppressNativeEcho;
		});

		event.preventDefault();
	}

	function onRootContextMenu(event: MouseEvent): void
	{
		if (event.target !== toValue(root))
		{
			return;
		}

		if (menuKeyPressed)
		{
			menuKeyPressed = false;
			event.preventDefault();

			return;
		}

		// Assistive technology can request a context menu without a preceding keydown.
		if (event.button === 0 && !event.ctrlKey)
		{
			onMenuKey(event);
		}
	}

	function onRootPointerDown(): void
	{
		menuKeyPressed = false;
	}

	function onRootFocus(event: FocusEvent): void
	{
		if (event.target === toValue(root))
		{
			menuKeyPressed = false;
		}
	}

	return { onMenuKey, onRootContextMenu, onRootPointerDown, onRootFocus };
}

export function useActiveNodeActions({ root, isNotesMode, disabled }: Object): Object
{
	const { inputState, activeBlockId, blocks } = useBlockDiagram();
	const { goToBlockById } = useCanvas();
	const activePoolLane = useActivePoolLane();
	const editComment = useEditComment();

	function getRoot(): ?HTMLElement
	{
		return toValue(root);
	}

	function getActive(): ?Object
	{
		return (toValue(blocks) ?? []).find((block) => block.id === toValue(activeBlockId)) ?? null;
	}

	function getLaneTitle(poolId: string, laneId: string): ?HTMLElement
	{
		const container = blockContainer(getRoot(), poolId);
		const lane = [...(container?.querySelectorAll('.editor-chart-pool-lane') ?? [])].find((item) => {
			return item.dataset.testid?.endsWith(`-${laneId}`);
		});
		const title = lane?.querySelector(LANE_TITLE_SELECTOR);

		return title instanceof HTMLElement ? title : null;
	}

	function dispatchLaneAction(type: string, poolId: string, laneId: string, point?: Object): boolean
	{
		const title = getLaneTitle(poolId, laneId);
		if (!title)
		{
			return false;
		}

		title.dispatchEvent(new CustomEvent(type, { bubbles: false, detail: point }));

		return true;
	}

	function onEnter(event: KeyboardEvent): void
	{
		if (!isRootKey(event, getRoot(), toValue(disabled)) || toValue(isNotesMode))
		{
			return;
		}

		const block = getActive();
		if (!block)
		{
			return;
		}

		if (block.type === BLOCK_TYPES.COMMENT)
		{
			if (editComment.canEditComment())
			{
				event.preventDefault();
				editComment.enter(block.id);
			}

			return;
		}

		if (diagramStore().isWriteLocked)
		{
			return;
		}

		const laneId = activePoolLane.selectedLaneId.value;
		if (block.type === BLOCK_TYPES.POOL && laneId !== null)
		{
			if (canEditPoolLanes() && dispatchLaneAction('bizprocdesigner:lane-edit', block.id, laneId))
			{
				event.preventDefault();
			}

			return;
		}

		if (block.type !== BLOCK_TYPES.FRAME && block.type !== BLOCK_TYPES.POOL)
		{
			return;
		}

		event.preventDefault();
		nodeTitleEditServices.get(block.id).startEdit();
	}

	function onLaneStep(event: KeyboardEvent, direction: number): void
	{
		if (!isRootKey(event, getRoot(), toValue(disabled)) || getActive()?.type !== BLOCK_TYPES.POOL)
		{
			return;
		}

		event.preventDefault();
		activePoolLane.step(direction);
	}

	const menu = createMenuActions({
		root, disabled, activeBlockId, getActive, goToBlockById, activePoolLane, dispatchLaneAction,
	});

	const release = [
		inputState.on('Enter', onEnter, { preventDefault: false }),
		inputState.on('PageUp', (event) => onLaneStep(event, -1), { preventDefault: false }),
		inputState.on('PageDown', (event) => onLaneStep(event, 1), { preventDefault: false }),
		inputState.on('shift+F10', menu.onMenuKey, { preventDefault: false }),
		inputState.on('ContextMenu', menu.onMenuKey, { preventDefault: false }),
	];
	onUnmounted(() => release.forEach((unsubscribe) => unsubscribe()));

	return {
		onRootContextMenu: menu.onRootContextMenu,
		onRootPointerDown: menu.onRootPointerDown,
		onRootFocus: menu.onRootFocus,
	};
}
