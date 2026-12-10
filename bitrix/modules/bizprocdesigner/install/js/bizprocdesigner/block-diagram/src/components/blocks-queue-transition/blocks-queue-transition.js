import './blocks-queue-transition.css';
import { onUnmounted, toValue, watch } from 'ui.vue3';
import { useBlockDiagram, useCanvas, useTransientHighlightedBlocks } from '../../composables';
import { matchesTransitionEl } from '../../utils';
import { ANIMATED_TYPES } from '../../constants';

type BlocksQueueTransitionSetup = {
	isAnimate: boolean;
	onEnter: () => void;
	onAfterEnter: (el: HTMLElement) => void;
	onBeforeEnter: () => void;
	onAfterLeave: (el: HTMLElement) => void;
};

// @vue/component
export const BlocksQueueTransition = {
	name: 'blocks-queue-transition',
	setup(): BlocksQueueTransitionSetup
	{
		const {
			isAnimate,
			currentAnimationItem,
			animationStep,
			hooks,
		} = useBlockDiagram();
		const canvas = useCanvas();
		const transientHighlightedBlocks = useTransientHighlightedBlocks();

		// The temporary highlight is set on enter here, so it is dropped here too — and with the
		// lifetime of this component, not of the diagram state. Sync flush keeps the drop in the
		// same tick as the stop() that ends the queue, so no code that runs right after it sees
		// a block still highlighted by a queue that is already over.
		watch(
			() => toValue(isAnimate),
			(animating: boolean): void => {
				if (animating === false)
				{
					transientHighlightedBlocks.clear();
				}
			},
			{ flush: 'sync' },
		);

		// The other way a queue ends is this component going away mid-queue: the watcher above never
		// fires then, so drop the highlight here as well and let nothing of it outlive the component.
		onUnmounted(() => {
			transientHighlightedBlocks.clear();
		});

		// Match data-id so unrelated transitions caused by viewport culling cannot advance this step.
		function isCurrentTransitionEl(el: HTMLElement): boolean
		{
			return matchesTransitionEl(el, toValue(currentAnimationItem)?.item);
		}

		function advanceForCurrent(): void
		{
			// The controller advances each step once, whether the transition or fallback timer finishes first.
			animationStep.settle(animationStep.currentToken);
		}

		function onBeforeEnter(): void
		{
			hooks.blockTransitionStart.trigger(toValue(currentAnimationItem)?.item);
		}

		function onEnter(): void
		{
			// Viewport culling may finish an unrelated transition after stop() clears the queue item.
			const current = toValue(currentAnimationItem);
			if (!current?.item)
			{
				return;
			}

			transientHighlightedBlocks.clear();
			transientHighlightedBlocks.add(current.item.id);
			// Use the queued block directly to avoid a linear identifier lookup for each block.
			canvas.goToBlock(current.item);
		}

		function onAfterEnter(el: HTMLElement): void
		{
			hooks.blockTransitionEnd.trigger(toValue(currentAnimationItem)?.item);
			// Filter unrelated viewport transitions by type and identifier; the controller prevents duplicate advances.
			if (toValue(currentAnimationItem)?.type === ANIMATED_TYPES.BLOCK && isCurrentTransitionEl(el))
			{
				advanceForCurrent();
			}
		}

		function onAfterLeave(el: HTMLElement): void
		{
			if (toValue(currentAnimationItem)?.type === ANIMATED_TYPES.REMOVE_BLOCK && isCurrentTransitionEl(el))
			{
				advanceForCurrent();
			}
		}

		return {
			isAnimate,
			onBeforeEnter,
			onEnter,
			onAfterEnter,
			onAfterLeave,
		};
	},
	template: `
		<TransitionGroup
			v-if="isAnimate"
			name="ui-block-diagram-blocks-queue-transition"
			@before-enter="onBeforeEnter"
			@enter="onEnter"
			@after-enter="onAfterEnter"
			@after-leave="onAfterLeave"
		>
			<slot/>
		</TransitionGroup>
		<template v-else>
			<slot/>
		</template>
	`,
};
