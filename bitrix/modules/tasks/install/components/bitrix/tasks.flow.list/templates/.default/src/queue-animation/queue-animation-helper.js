import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';

import { State } from './queue-animation';
import { User } from './queue-animation-manager';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
// How long past its declared duration the end event of a motion is waited for.
const MOTION_END_GRACE = 500;

const MEMBER_SELECTOR = '.tasks-flow__list-members-icon_element';
const MEMBERS_LIST_SELECTOR = '.tasks-flow__list-members';
// The members a status draws without motion, as column/users_avatar.php draws them.
const VISIBLE_MEMBERS = 3;
const VISIBLE_MEMBERS_BESIDE_COUNTER = 2;
const MAX_COUNTER = 99;
const COUNTER_CLASSES = {
	AT_WORK: '--at-work',
	COMPLETED: '--completed',
};

export const MotionEnd = {
	end: 'end',
	cancel: 'cancel',
	detached: 'detached',
	limit: 'limit',
	skipped: 'skipped',
};

function toMilliseconds(times: string): Array<number>
{
	return times.split(',').map((time: string) => {
		const value = time.trim();
		const amount = Number.parseFloat(value) || 0;

		return value.endsWith('ms') ? amount : amount * 1000;
	});
}

function getDeclaredDuration(node: HTMLElement, eventName: string): number
{
	const kind = eventName.startsWith('animation') ? 'animation' : 'transition';
	const nameProperty = kind === 'animation' ? 'animationName' : 'transitionProperty';

	return [null, '::before', '::after'].reduce((longest: number, pseudoElement: ?string) => {
		const style = getComputedStyle(node, pseudoElement);
		if (!Type.isStringFilled(style[nameProperty]) || style[nameProperty] === 'none')
		{
			return longest;
		}

		const durations = toMilliseconds(style[`${kind}Duration`] || '0s');
		const delays = toMilliseconds(style[`${kind}Delay`] || '0s');

		return durations.reduce((result: number, duration: number, index: number) => {
			return Math.max(result, duration + Math.max(0, delays[index % delays.length]));
		}, longest);
	}, 0);
}

function isMotionReduced(): boolean
{
	return window.matchMedia?.(REDUCED_MOTION_QUERY).matches === true;
}

function isMoving(node: HTMLElement, eventName: string): boolean
{
	return (
		!isMotionReduced()
		&& node.isConnected
		&& node.getClientRects().length > 0
		&& getDeclaredDuration(node, eventName) > 0
	);
}

// Settles once, with the first of: the end bound by bindEnd, the node leaving the document or the limit.
// Whatever comes first releases the end listeners, the observer and the timer.
function settle(
	node: HTMLElement,
	limit: number,
	bindEnd: (finish: (reason: string) => void) => () => void,
): Promise<string>
{
	return new Promise((resolve) => {
		let isSettled = false;
		let unbindEnd: ?Function = null;
		let observer: ?MutationObserver = null;
		let timer: ?number = null;

		const finish = (reason: string): void => {
			if (isSettled)
			{
				return;
			}

			isSettled = true;
			unbindEnd?.();
			observer?.disconnect();
			clearTimeout(timer);
			resolve(reason);
		};

		observer = new MutationObserver(() => {
			if (!node.isConnected)
			{
				finish(MotionEnd.detached);
			}
		});
		observer.observe(node.ownerDocument.documentElement, { childList: true, subtree: true });
		timer = setTimeout(() => finish(MotionEnd.limit), limit);

		unbindEnd = bindEnd(finish);
		if (isSettled)
		{
			unbindEnd();
		}
		else if (!node.isConnected)
		{
			finish(MotionEnd.detached);
		}
	});
}

export class QueueAnimationHelper
{
	#rowId: number;

	constructor(rowId: number)
	{
		this.#rowId = rowId;
	}

	// Without a motion to wait for - reduced motion, nothing declared, a node out of the document or not drawn -
	// the wait is over at once.
	static waitForMotionEnd(node: HTMLElement, eventName: 'transitionend' | 'animationend'): Promise<string>
	{
		if (!isMoving(node, eventName))
		{
			return Promise.resolve(MotionEnd.skipped);
		}

		const cancelEventName = eventName === 'animationend' ? 'animationcancel' : 'transitioncancel';
		const limit = getDeclaredDuration(node, eventName) + MOTION_END_GRACE;

		return settle(node, limit, (finish) => {
			const onEnd = (event: TransitionEvent | AnimationEvent) => {
				if (event.target === node)
				{
					finish(MotionEnd.end);
				}
			};

			const onCancel = (event: TransitionEvent | AnimationEvent) => {
				if (event.target === node)
				{
					finish(MotionEnd.cancel);
				}
			};

			Event.bind(node, eventName, onEnd);
			Event.bind(node, cancelEventName, onCancel);

			return () => {
				Event.unbind(node, eventName, onEnd);
				Event.unbind(node, cancelEventName, onCancel);
			};
		});
	}

	// A motion made of several steps ends when its promise does; a rejected motion counts as cancelled.
	static settleMotion(node: HTMLElement, motion: Promise, limit: number): Promise<string>
	{
		return settle(node, limit, (finish) => {
			motion
				.then(() => finish(MotionEnd.end))
				.catch(() => finish(MotionEnd.cancel))
			;

			return () => {};
		});
	}

	canMoveMembers(node: HTMLElement): boolean
	{
		const member = node.querySelector(MEMBER_SELECTOR);

		return Type.isElementNode(member) && isMoving(member, 'transitionend');
	}

	// The final members go into a new list: a motion still under way keeps the old list and its live children,
	// so its late steps touch the old nodes only.
	applyFinalState(statusId: string, node: HTMLElement, users: Array<User>, state: State): void
	{
		const list = node.querySelector(MEMBERS_LIST_SELECTOR);
		if (Type.isElementNode(list))
		{
			const finalList = list.cloneNode(false);
			this.#renderFinalMembers(statusId, users, state.total).forEach((member: HTMLElement) => {
				Dom.append(member, finalList);
			});
			Dom.replace(list, finalList);
		}

		this.changeNodeAttributes(statusId, node, state, state.total === 0);
	}

	changeAvatarsToEmpty(nodes: Array<HTMLElement>): Promise
	{
		const promises = nodes.map((node) => {
			Dom.addClass(node, '--icon');

			return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend').then(() => {
				Dom.style(node, null);
				Dom.append(this.#renderPersonNode(), node);

				return new Promise((resolve) => {
					requestAnimationFrame(() => {
						resolve();
					});
				});
			});
		});

		return Promise.all(promises);
	}

	async showAvatars(nodes: Array<HTMLElement>): Promise
	{
		const promises = nodes.map((node) => {
			Dom.removeClass(node, '--hidden');

			return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend');
		});

		return Promise.all(promises);
	}

	async hideAvatars(nodes: Array<HTMLElement>): Promise
	{
		const promises = nodes.map((node) => {
			Dom.addClass(node, '--hidden');

			return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend').then(() => node);
		});

		return Promise.all(promises);
	}

	renderHiddenEmptyAvatar(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-flow__list-members-icon_element --icon --hidden --center">
				${this.#renderPersonNode()}
			</div>
		`;
	}

	renderHiddenAvatar(user: User, extraClass: string = ''): HTMLElement
	{
		if ('src' in user.photo)
		{
			return Tag.render`
				<div
					class="tasks-flow__list-members-icon_element --hidden ${extraClass}"
					style="background-image: url('${encodeURI(user.photo.src)}')"
				></div>
			`;
		}

		const uiClasses = 'ui-icon ui-icon-common-user ui-icon-xs';

		return Tag.render`
			<div
				class="tasks-flow__list-members-icon_element ${uiClasses} --hidden ${extraClass}"
			>
				<i></i>
			</div>
		`;
	}

	async changeAvatarsToUser(nodes: Array<HTMLElement>, users: Array<User>): Promise
	{
		return new Promise((resolve, reject) => {
			nodes.forEach((node: HTMLElement, index) => {
				const user = users[index];

				Dom.removeClass(node, ['--icon', '--count', '--at-work']);
				Dom.clean(node);

				if ('src' in user.photo)
				{
					Dom.style(node, 'background-image', `url('${encodeURI(user.photo.src)}')`);
				}
				else
				{
					Dom.addClass(node, ['ui-icon', 'ui-icon-common-user', 'ui-icon-xs']);
					Dom.append(Tag.render`<i></i>`, node);
				}
			});

			requestAnimationFrame(() => {
				resolve();
			});
		});
	}

	changeAvatarToCounter(node: HTMLElement, count: number, memberClass: string = ''): Promise
	{
		return new Promise((resolve, reject) => {
			Dom.removeClass(node, ['ui-icon', 'ui-icon-common-user', 'ui-icon-xs']);
			Dom.addClass(node, ['--count', memberClass]);

			Dom.clean(node);

			Dom.style(node, null);

			Dom.append(Tag.render`
				<span class="tasks-flow__warning-icon_element-plus">+</span>
			`, node);
			Dom.append(Tag.render`
				<span class="tasks-flow__warning-icon_element-number">${parseInt(count, 10)}</span>
			`, node);

			requestAnimationFrame(() => {
				resolve();
			});
		});
	}

	changeNodeAttributes(statusId: string, node: HTMLElement, state: State, isEmpty: boolean): void
	{
		const wrapper = node.querySelector('.tasks-flow__list-members_wrapper');
		const label = node.querySelector('.tasks-flow__list-members_info');
		const list = node.querySelector('.tasks-flow__list-members');

		Dom.attr(list, 'data-total', state.total);
		Dom.attr(list, 'data-subsequence', state.subsequence.join(','));

		if (isEmpty)
		{
			Dom.removeClass(wrapper, '--link');
			Dom.attr(wrapper, 'onclick', null);

			this.#changeLabel(label, Loc.getMessage('TASKS_FLOW_LIST_NO_TASKS'), true);
		}
		else
		{
			Dom.addClass(wrapper, '--link');
			wrapper.setAttribute(
				'onclick',
				`BX.Tasks.Flow.Grid.showTaskQueue('${this.#rowId}', '${statusId}', this)`,
			);

			this.#changeLabel(label, state.label);
		}
	}

	blinkAvatar(node: HTMLElement): Promise
	{
		Dom.addClass(node, ['--blink']);

		return QueueAnimationHelper.waitForMotionEnd(node, 'animationend').then(() => {
			Dom.removeClass(node, ['--blink']);
		});
	}

	removeClassesWithoutAnimation(node: HTMLElement, classes: Array<string>): void
	{
		Dom.style(node, 'transition', 'none');
		Dom.removeClass(node, classes);
		// eslint-disable-next-line no-unused-expressions
		node.offsetHeight;
		Dom.style(node, 'transition', '');
	}

	defineSubsequenceIndices(
		currentSubsequence: Array<number>,
		newSubsequence: Array<number>,
	): { presentIndices: [], absentIndices: [] }
	{
		const iteratedSequence = (
			currentSubsequence.length >= newSubsequence.length
				? currentSubsequence
				: newSubsequence
		);
		const comparedSequence = (
			currentSubsequence.length >= newSubsequence.length
				? newSubsequence
				: currentSubsequence
		);

		return iteratedSequence.reduce((result, value, index) => {
			if (comparedSequence.includes(value))
			{
				result.presentIndices.push(index);
			}
			else
			{
				result.absentIndices.push(index);
			}

			return result;
		}, { presentIndices: [], absentIndices: [] });
	}

	#changeLabel(node: HTMLElement, text: string, isEmpty: boolean = false): void
	{
		// eslint-disable-next-line no-param-reassign
		node.textContent = Text.encode(text);

		if (isEmpty)
		{
			Dom.removeClass(node, '--link');
		}
		else
		{
			Dom.addClass(node, '--link');
		}
	}

	#renderFinalMembers(statusId: string, users: Array<User>, total: number): Array<HTMLElement>
	{
		if (total <= 0)
		{
			return Array.from({ length: VISIBLE_MEMBERS }, () => this.#renderEmptyMember());
		}

		if (total <= VISIBLE_MEMBERS)
		{
			return users.slice(0, total).map((user: User) => this.#renderMember(user));
		}

		const counter = Math.min(total - VISIBLE_MEMBERS_BESIDE_COUNTER, MAX_COUNTER);

		return [
			...users.slice(0, VISIBLE_MEMBERS_BESIDE_COUNTER).map((user: User) => this.#renderMember(user)),
			this.#renderCounter(statusId, counter),
		];
	}

	#renderMember(user: User): HTMLElement
	{
		const photo = user?.photo?.src;
		if (!Type.isStringFilled(photo))
		{
			return Tag.render`
				<div class="tasks-flow__list-members-icon_element ui-icon ui-icon-common-user ui-icon-xs">
					<i></i>
				</div>
			`;
		}

		const member = Tag.render`<div class="tasks-flow__list-members-icon_element"></div>`;
		Dom.style(member, 'background-image', `url('${encodeURI(photo)}')`);

		return member;
	}

	#renderEmptyMember(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-flow__list-members-icon_element --icon">
				${this.#renderPersonNode()}
			</div>
		`;
	}

	#renderCounter(statusId: string, counter: number): HTMLElement
	{
		const statusClass = Object.hasOwn(COUNTER_CLASSES, statusId) ? COUNTER_CLASSES[statusId] : '';

		return Tag.render`
			<div class="tasks-flow__list-members-icon_element --count ${statusClass}">
				<span class="tasks-flow__warning-icon_element-plus">+</span>
				<span class="tasks-flow__warning-icon_element-number">${counter}</span>
			</div>
		`;
	}

	#renderPersonNode(): HTMLElement
	{
		return Tag.render`
			<div
				class="ui-icon-set --person"
				style="--ui-icon-set__icon-color: var(--ui-color-base-50);"
			></div>
		`;
	}
}
