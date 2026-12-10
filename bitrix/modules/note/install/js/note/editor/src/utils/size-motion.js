import { Dom, Event } from 'main.core';

const running: WeakMap<HTMLElement, () => void> = new WeakMap();

export function prefersReducedMotion(): boolean
{
	return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

// The longest transition the element has, in ms: the duration itself lives in the styles (tokens).
function transitionTimeMs(element: HTMLElement): number
{
	const style = getComputedStyle(element);
	const seconds = (value: string): number[] => value.split(',').map((part) => {
		const time = parseFloat(part);

		return part.trim().endsWith('ms') ? time / 1000 : time;
	});
	const durations = seconds(style.transitionDuration);
	const delays = seconds(style.transitionDelay);
	const longest = durations.reduce((max, duration, index) => {
		return Math.max(max, (duration || 0) + (delays[index % delays.length] || 0));
	}, 0);

	return longest * 1000;
}

/**
 * Plays one size of an element from one value to another by the transition its `className` gives it, then
 * hands the size back to the styles. A move started on the same element ends the one under way first.
 * Without motion (reduced by the reader, nothing to move, the element out of the page) it resolves at once.
 */
export function playSize(
	element: HTMLElement,
	property: 'width' | 'height',
	from: number,
	to: number,
	className: string,
): Promise<void>
{
	running.get(element)?.();

	return new Promise((resolve) => {
		if (prefersReducedMotion() || !element.isConnected || Math.abs(to - from) < 1)
		{
			resolve();

			return;
		}

		let timer = null;
		const finish = (event?: TransitionEvent): void => {
			if (event && (event.target !== element || event.propertyName !== property))
			{
				return;
			}

			Event.unbind(element, 'transitionend', finish);
			clearTimeout(timer);
			running.delete(element);
			Dom.removeClass(element, className);
			Dom.style(element, property, null);
			resolve();
		};

		// The start size is laid out without the transition, which comes with the end one: a transition
		// present at the start would move the element to the start size first and lose the move itself.
		Dom.style(element, property, `${from}px`);
		void element.offsetHeight;
		Dom.addClass(element, className);
		Dom.style(element, property, `${to}px`);
		running.set(element, finish);
		Event.bind(element, 'transitionend', finish);
		// transitionend does not come when the move is cut short by the styles: the timer ends it then.
		timer = setTimeout(finish, transitionTimeMs(element) + 50);
	});
}

// headSpace: the room at the top of the block, moved by layout as the width is (the head of a window stands there,
// the card drawn below it follows).
type BoxState = { width: number, dy: number, headSpace?: number };

// The room for the head and the card under it move together; null gives both back to the styles. Only the
// variable is moved: the padding follows it (a padding moved by itself does not go along with it in WebKit).
export function setHeadSpace(element: HTMLElement, space: ?number): void
{
	Dom.style(element, '--note-editor-frame-head-space', space === null ? null : `${space}px`);
	Dom.style(element, 'padding-top', space === null ? null : 'var(--note-editor-frame-head-space)');
}

const translate = (dy: number): ?string => (Math.abs(dy) < 0.5 ? null : `translateY(${dy}px)`);

/**
 * Plays a block from one box to another (FLIP): the width by layout - so a block centred by auto margins
 * stays centred and an aligned one keeps its edge - and the shift of its top by a transform, both by the
 * one transition its `className` gives it. The element is laid out at its end state when it is called;
 * `from` and `to` are boxes relative to that state. When it ends the width and the transform go back to the
 * styles. Without motion it resolves at once, the element untouched.
 */
export function playBox(element: HTMLElement, from: BoxState, to: BoxState, className: string): Promise<void>
{
	running.get(element)?.();

	return new Promise((resolve) => {
		const heads = Number.isFinite(from.headSpace) && Number.isFinite(to.headSpace);
		const still = Math.abs(to.width - from.width) < 1
			&& Math.abs(to.dy - from.dy) < 1
			&& (!heads || Math.abs(to.headSpace - from.headSpace) < 1)
		;
		if (prefersReducedMotion() || !element.isConnected || still)
		{
			resolve();

			return;
		}

		let timer = null;
		const finish = (event?: TransitionEvent): void => {
			if (event && (event.target !== element || !['width', 'transform'].includes(event.propertyName)))
			{
				return;
			}

			Event.unbind(element, 'transitionend', finish);
			clearTimeout(timer);
			running.delete(element);
			Dom.removeClass(element, className);
			Dom.style(element, 'width', null);
			Dom.style(element, 'transform', null);
			setHeadSpace(element, null);
			resolve();
		};

		// The start box is laid out without the transition, which comes with the end one (see playSize).
		Dom.style(element, 'width', `${from.width}px`);
		Dom.style(element, 'transform', translate(from.dy));
		if (heads)
		{
			setHeadSpace(element, from.headSpace);
		}
		void element.offsetHeight;
		Dom.addClass(element, className);
		Dom.style(element, 'width', `${to.width}px`);
		Dom.style(element, 'transform', translate(to.dy));
		if (heads)
		{
			setHeadSpace(element, to.headSpace);
		}
		running.set(element, finish);
		Event.bind(element, 'transitionend', finish);
		timer = setTimeout(finish, transitionTimeMs(element) + 50);
	});
}

// Ends the move under way on the element at once: its sizes go back to the styles.
export function endMotion(element: HTMLElement): void
{
	running.get(element)?.();
}
