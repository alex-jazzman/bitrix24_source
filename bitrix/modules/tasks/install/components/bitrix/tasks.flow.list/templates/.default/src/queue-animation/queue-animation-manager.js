import { Type } from 'main.core';

import { AnimationInfo, State } from './queue-animation';
import { MotionEnd, QueueAnimationHelper } from './queue-animation-helper';

import { EmptyState } from './state/empty-state';
import type { QueueState } from './state/queue-state';
import { SingleState } from './state/single-state';
import { DoubleState } from './state/double-state';
import { TripleState } from './state/triple-state';
import { CounterState } from './state/counter-state';

export type User = {
	id: number,
	name: string,
	pathToProfile: string,
	photo: Photo,
}

type Photo = {
	src: string,
}

// The longest motion of a status - two avatar transitions, the frames between them and a blink - takes under
// two seconds; past this limit the status is drawn in its final state.
const STATUS_MOTION_LIMIT = 4000;
const PAUSE_AFTER_MOTION = 500;

export class QueueAnimationManager
{
	#animationHelper: QueueAnimationHelper;

	constructor(rowId: number)
	{
		this.#animationHelper = new QueueAnimationHelper(rowId);
	}

	async animate(animationInfo: AnimationInfo): Promise
	{
		const animationStates = {
			0: (new EmptyState(this.#animationHelper)),
			1: (new SingleState(this.#animationHelper)),
			2: (new DoubleState(this.#animationHelper)),
			3: (new TripleState(this.#animationHelper)),
			default: (new CounterState(this.#animationHelper)),
		};

		let hasMoved = false;

		for (const [statusId: string, state: State] of animationInfo.newStateOfStatuses)
		{
			const animationState: QueueState = (
				animationStates[state.total]
				|| animationStates.default
			);
			const node = animationInfo.linkToNodes.get(statusId);
			const users = animationInfo.linkToQueueData.get(statusId) ?? [];

			if (Type.isElementNode(node))
			{
				// eslint-disable-next-line no-await-in-loop
				const motionEnd = await this.#animateStatus(animationState, statusId, node, users, state);
				hasMoved = hasMoved || motionEnd === MotionEnd.end;
			}
		}

		if (hasMoved)
		{
			await new Promise((resolve) => {
				setTimeout(resolve, PAUSE_AFTER_MOTION);
			});
		}
	}

	// The motion is chosen when each status starts: reduced motion or nothing to move draws the final state at once.
	async #animateStatus(
		animationState: QueueState,
		statusId: string,
		node: HTMLElement,
		users: Array<User>,
		state: State,
	): Promise<string>
	{
		if (!this.#animationHelper.canMoveMembers(node))
		{
			this.#animationHelper.applyFinalState(statusId, node, users, state);

			return MotionEnd.skipped;
		}

		const motion = new Promise((resolve) => {
			resolve(animationState.animate(node, users, state, statusId));
		});
		const motionEnd = await QueueAnimationHelper.settleMotion(node, motion, STATUS_MOTION_LIMIT);

		if (motionEnd === MotionEnd.end)
		{
			this.#animationHelper.changeNodeAttributes(statusId, node, state, state.total === 0);
		}
		else if (motionEnd !== MotionEnd.detached)
		{
			this.#animationHelper.applyFinalState(statusId, node, users, state);
		}

		return motionEnd;
	}
}
