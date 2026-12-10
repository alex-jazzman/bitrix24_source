import { Event } from 'main.core';

// A finger held still on a row opens its menu. Only touch and pen count: a mouse has the right button and the
// "..." for that. The press is over once the finger travels, lifts, or the page scrolls under it; once it has
// fired, the click the release brings is not a tap on the row, nor a tap outside the menu it opened: it is
// stopped at the window, before the menu sees it.

export type LongPressOptions = {
	delay?: number,
	tolerance?: number,
	onPress: (element: HTMLElement) => void,
};

export type LongPress = {
	bind: (element: HTMLElement) => () => void,
	consumeClick: () => boolean,
};

function isTouchLike(event: PointerEvent): boolean
{
	return event.pointerType === 'touch' || event.pointerType === 'pen';
}

// The click the release of a fired press brings: stopped at the window once, forgotten at the next touch.
function createReleaseGuard(): { watch: (element: HTMLElement) => void, forget: () => void, consume: () => boolean }
{
	let pending = false;
	let stopWatching = null;

	function forget(): void
	{
		pending = false;
		stopWatching?.();
		stopWatching = null;
	}

	function consume(): boolean
	{
		const wasPending = pending;
		forget();

		return wasPending;
	}

	function watch(element: HTMLElement): void
	{
		forget();
		pending = true;

		const onClick = (event: MouseEvent) => {
			if (pending && element.contains(event.target))
			{
				event.preventDefault();
				event.stopPropagation();
			}
			forget();
		};
		// A new touch means the click of the release never came (Android sends none after a long press).
		const onPointerDown = () => forget();

		Event.bind(window, 'click', onClick, true);
		Event.bind(window, 'pointerdown', onPointerDown, true);
		stopWatching = () => {
			Event.unbind(window, 'click', onClick, true);
			Event.unbind(window, 'pointerdown', onPointerDown, true);
		};
	}

	return { watch, forget, consume };
}

export function createLongPress({ delay = 500, tolerance = 10, onPress }: LongPressOptions): LongPress
{
	const release = createReleaseGuard();

	function bind(element: HTMLElement): () => void
	{
		let timer = null;
		let pointerId = null;
		let startX = 0;
		let startY = 0;
		let lastTouchLike = false;

		const cancel = () => {
			if (timer !== null)
			{
				clearTimeout(timer);
				timer = null;
			}
			pointerId = null;
			Event.unbind(window, 'scroll', cancel, true);
		};

		const onPointerDown = (event: PointerEvent) => {
			cancel();
			release.forget();
			lastTouchLike = isTouchLike(event);
			if (!lastTouchLike || !event.isPrimary)
			{
				return;
			}

			pointerId = event.pointerId;
			startX = event.clientX;
			startY = event.clientY;
			Event.bind(window, 'scroll', cancel, true);
			// The press may click something of the row itself (the "..."): that click is not the release.
			timer = setTimeout(() => {
				cancel();
				onPress(element);
				release.watch(element);
			}, delay);
		};

		const onPointerMove = (event: PointerEvent) => {
			if (timer === null || event.pointerId !== pointerId)
			{
				return;
			}

			if (Math.hypot(event.clientX - startX, event.clientY - startY) > tolerance)
			{
				cancel();
			}
		};

		const onPointerEnd = (event: PointerEvent) => {
			if (event.pointerId === pointerId)
			{
				cancel();
			}
		};

		const onContextMenu = (event: MouseEvent) => {
			if (lastTouchLike)
			{
				event.preventDefault();
			}
		};

		Event.bind(element, 'pointerdown', onPointerDown);
		Event.bind(element, 'pointermove', onPointerMove);
		Event.bind(element, 'pointerup', onPointerEnd);
		Event.bind(element, 'pointercancel', onPointerEnd);
		Event.bind(element, 'contextmenu', onContextMenu);

		return () => {
			cancel();
			release.forget();
			Event.unbind(element, 'pointerdown', onPointerDown);
			Event.unbind(element, 'pointermove', onPointerMove);
			Event.unbind(element, 'pointerup', onPointerEnd);
			Event.unbind(element, 'pointercancel', onPointerEnd);
			Event.unbind(element, 'contextmenu', onContextMenu);
		};
	}

	return { bind, consumeClick: () => release.consume() };
}
