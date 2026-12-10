import { toValue } from 'ui.vue3';
import { useBlockDiagram } from './block-diagram';
import { useCanvas } from './canvas';
import { useHistory } from './history';
import type {
	AnimationItem,
} from '../types';

import { ANIMATED_TYPES } from '../constants';

type Options = {
	items: Array<AnimationItem>;
	zoom: number;
};

type UseAnimatedQueue = {
	start: (options: Options) => void;
	pause: () => void;
	play: () => void;
	stop: () => void;
};

export function useAnimationQueue(): UseAnimatedQueue
{
	const {
		zoom,
		isPauseAnimation,
		isStopAnimation,
		animationQueue,
		currentAnimationItem,
		isRenderOptimizationAvailable,
		blockIntersections,
		animationStep,
		addConnection,
		deleteConnectionById,
		addBlock,
		deleteBlockById,
	} = useBlockDiagram();
	const { goToBlock } = useCanvas();
	const history = useHistory();

	// Advance the generator once per step; the controller arbitrates between transitions and the fallback timer.
	function advance(): void
	{
		const queue = animationQueue.value;
		if (!queue)
		{
			return;
		}

		const { done = false } = queue.next() ?? {};
		if (done)
		{
			animationQueue.value = null;
			// Take one history snapshot when the queue ends to avoid quadratic cloning and duplicate undo entries.
			history.makeSnapshot();
		}
	}

	animationStep.setAdvanceHandler(advance);

	// Rendering optimization limits mounted blocks to the visible set.
	function isBlockRendered(blockId: string): boolean
	{
		return !toValue(isRenderOptimizationAvailable)
			|| toValue(blockIntersections.visibleBlockIds).has(blockId);
	}

	// Only mounted elements can advance the queue through transition callbacks.
	function animateItem(animatedItem: AnimationItem): boolean
	{
		switch (animatedItem.type)
		{
			case ANIMATED_TYPES.BLOCK: {
				// Center the camera before mounting so offscreen blocks enter the visible set and trigger their transitions.
				// The enter hook refines the position after mounting.
				goToBlock(animatedItem.item);
				addBlock(animatedItem.item);

				return true;
			}

			case ANIMATED_TYPES.CONNECTION: {
				addConnection(animatedItem.item);

				return true;
			}

			case ANIMATED_TYPES.REMOVE_BLOCK: {
				// Offscreen blocks have no leave transition and must be removed without waiting.
				const willAnimate = isBlockRendered(animatedItem.item.id);
				deleteBlockById(animatedItem.item.id);

				return willAnimate;
			}

			case ANIMATED_TYPES.REMOVE_CONNECTION: {
				deleteConnectionById(animatedItem.item.id);

				return true;
			}

			default:
				return false;
		}
	}

	function* animationQueueFn(animatedQueueItems: Array<AnimationItem>): Generator<AnimationItem | undefined>
	{
		for (const animatedItem: AnimationItem of animatedQueueItems)
		{
			if (toValue(isPauseAnimation))
			{
				yield;
			}

			if (toValue(isStopAnimation))
			{
				break;
			}

			currentAnimationItem.value = animatedItem;

			if (animatedItem.type && animatedItem.item)
			{
				const willAnimate: boolean = animateItem(animatedItem);

				// Wait only when a transition will occur; skip unmounted blocks immediately.
				if (willAnimate)
				{
					// The first matching transition or fallback timer advances this token; subsequent requests are ignored.
					animationStep.openStep();
					yield animatedItem;
				}
			}
		}

		stop();
	}

	function start(options: Options): void
	{
		const {
			items: shouldAnimatedItems = [],
		} = options ?? {};

		zoom.value = 1;
		isStopAnimation.value = false;
		animationStep.stop();

		animationQueue.value = animationQueueFn(shouldAnimatedItems);
		if (shouldAnimatedItems.length > 0)
		{
			setTimeout((): void => play(), 100);
		}
		else
		{
			stop();
		}
	}

	function pause(): void
	{
		isPauseAnimation.value = true;
	}

	function play(): void
	{
		isPauseAnimation.value = false;
		animationQueue.value?.next();
	}

	function stop(): void
	{
		isStopAnimation.value = true;
		isPauseAnimation.value = false;
		currentAnimationItem.value = null;
		animationQueue.value = null;
		// Cancel the fallback timer and reset the current step.
		animationStep.stop();
	}

	return {
		start,
		pause,
		play,
		stop,
	};
}
