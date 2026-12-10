import './connections-queue-transition.css';
import { toValue } from 'ui.vue3';
import { useBlockDiagram } from '../../composables';
import { matchesTransitionEl } from '../../utils';
import { ANIMATED_TYPES } from '../../constants';

type ConnectionsQueueTransitionSetup = {
	isAnimate: boolean;
	onBeforeEnter: () => void;
	onAfterEnter: (el: HTMLElement) => void;
	onAfterLeave: (el: HTMLElement) => void;
};

// @vue/component
export const ConnectionsQueueTransition = {
	name: 'connections-queue-transition',
	setup(): ConnectionsQueueTransitionSetup
	{
		const {
			isAnimate,
			currentAnimationItem,
			animationStep,
			updatePort,
			hooks,
		} = useBlockDiagram();

		// Match the connection root data-id; missing attributes retain the type-filter and timer fallback.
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
			const { item: connection } = toValue(currentAnimationItem) ?? {};
			// An unrelated transition may finish after stop() clears the connection item.
			if (!connection)
			{
				return;
			}

			hooks.connectionTransitionStart.trigger(connection);

			const {
				sourceBlockId,
				sourcePortId,
				targetBlockId,
				targetPortId,
			} = connection;

			// Refresh both port rectangles and segment sizes before entering.
			// During block animation, segment updates still wait for all blocks to mount.
			updatePort(sourceBlockId, sourcePortId);
			updatePort(targetBlockId, targetPortId);
		}

		function onAfterEnter(el: HTMLElement): void
		{
			hooks.connectionTransitionEnd.trigger(toValue(currentAnimationItem)?.item);
			// Only the current connection transition may advance the queue; ignore viewport culling transitions.
			if (toValue(currentAnimationItem)?.type === ANIMATED_TYPES.CONNECTION && isCurrentTransitionEl(el))
			{
				advanceForCurrent();
			}
		}

		function onAfterLeave(el: HTMLElement): void
		{
			if (toValue(currentAnimationItem)?.type === ANIMATED_TYPES.REMOVE_CONNECTION && isCurrentTransitionEl(el))
			{
				advanceForCurrent();
			}
		}

		return {
			isAnimate,
			onBeforeEnter,
			onAfterEnter,
			onAfterLeave,
		};
	},
	template: `
		<TransitionGroup
			v-if="isAnimate"
			name="ui-block-diagram-connections-queue-transition"
			@before-enter="onBeforeEnter"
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
