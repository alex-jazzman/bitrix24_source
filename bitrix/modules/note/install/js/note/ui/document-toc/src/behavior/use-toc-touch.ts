import { Event } from 'main.core';
import { onBeforeUnmount, ref, watch, type Ref } from 'ui.vue3';

import { type TocProbe } from './use-toc-probe';

// A finger that moved less than this is a tap, not a drag along the rail.
const TOC_TOUCH_SLOP_PX = 8;

export type TocTouchBoxes = {
	ticks: Ref<HTMLElement | null>,
	card: () => HTMLElement | null,
};

export type TocTouch = {
	// A tap left the preview of its tick shown, and the card takes taps.
	touchHeld: Ref<boolean>,
	// A finger or a pen is down on the rail.
	touchActive: () => boolean,
	release: () => void,
	handleTouchPointerDown: (event: PointerEvent) => void,
	handleTouchPointerMove: (event: PointerEvent) => boolean,
	handleTouchPointerUp: (event: PointerEvent) => void,
	handleTouchPointerCancel: (event: PointerEvent) => void,
	handleTouchClick: (event: MouseEvent) => boolean,
	handleCardClick: (index: number) => void,
};

type Gesture = {
	id: number,
	x: number,
	y: number,
	moved: boolean,
};

type TocHeld = {
	touchHeld: Ref<boolean>,
	release: () => void,
	hide: () => void,
};

function isTouch(event: PointerEvent): boolean
{
	return event.pointerType === 'touch' || event.pointerType === 'pen';
}

// The preview a tap left shown goes with a tap anywhere but the rail and the card, and with any scroll.
function useHeldPreview(probe: TocProbe, boxes: TocTouchBoxes): TocHeld
{
	const touchHeld = ref(false);
	const release = (): void => {
		touchHeld.value = false;
	};

	const hide = (): void => {
		release();
		probe.reset();
	};

	const handleOutsidePointerDown = (event: PointerEvent): void => {
		const target = event.target;
		const inside = target instanceof Node
			&& (boxes.ticks.value?.contains(target) || boxes.card()?.contains(target));
		if (!inside)
		{
			hide();
		}
	};

	const bindOutside = (bound: boolean): void => {
		const toggle = bound ? Event.bind : Event.unbind;
		toggle(document, 'pointerdown', handleOutsidePointerDown, { capture: true });
		toggle(document, 'scroll', hide, { capture: true, passive: true });
	};

	watch(touchHeld, bindOutside);
	onBeforeUnmount(() => bindOutside(false));

	return { touchHeld, release, hide };
}

/**
 * The rail under a finger or a pen: the probe follows it along the ticks and the reader lets go over the rail to go
 * to the hot section, or off it to go nowhere. A tap without a move leaves the preview of its tick shown until
 * the card is tapped, which goes there, or the reader taps elsewhere or scrolls.
 */
export function useTocTouch(probe: TocProbe, boxes: TocTouchBoxes, navigate: (index: number) => void): TocTouch
{
	const { touchHeld, release, hide } = useHeldPreview(probe, boxes);
	let gesture: Gesture | null = null;
	// The click a browser fires after a touch is the touch already handled.
	let clickTaken = false;

	// Beside the rail or beyond either of its ends: a finger let go there goes nowhere.
	const overRail = (event: PointerEvent): boolean => {
		const rect = probe.ticksRect();

		return rect !== null
			&& event.clientX >= rect.left && event.clientX <= rect.right
			&& event.clientY >= rect.top && event.clientY <= rect.bottom;
	};

	const ownGesture = (event: PointerEvent): boolean => gesture !== null && event.pointerId === gesture.id;

	return {
		touchHeld,
		touchActive: (): boolean => gesture !== null,
		release,
		handleTouchPointerDown: (event: PointerEvent): void => {
			clickTaken = false;
			if (isTouch(event) && event.isPrimary && event.button === 0)
			{
				gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
				release();
				boxes.ticks.value?.setPointerCapture(event.pointerId);
				probe.follow(event.clientY, true);
			}
		},
		handleTouchPointerMove: (event: PointerEvent): boolean => {
			if (!gesture || !ownGesture(event))
			{
				return false;
			}

			const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
			gesture.moved = gesture.moved || distance > TOC_TOUCH_SLOP_PX;
			if (overRail(event))
			{
				probe.followLater(event.clientY);
			}
			else
			{
				probe.reset();
			}

			return true;
		},
		handleTouchPointerUp: (event: PointerEvent): void => {
			if (!gesture || !ownGesture(event))
			{
				return;
			}

			const { moved } = gesture;
			gesture = null;
			clickTaken = true;
			probe.flush();
			if (!moved)
			{
				touchHeld.value = probe.hot.value >= 0;

				return;
			}

			if (overRail(event))
			{
				probe.go();
			}

			probe.reset();
		},
		handleTouchPointerCancel: (event: PointerEvent): void => {
			if (ownGesture(event))
			{
				gesture = null;
				hide();
			}
		},
		handleTouchClick: (event: MouseEvent): boolean => {
			const type = (event as PointerEvent).pointerType;
			const taken = clickTaken || type === 'touch' || type === 'pen';
			clickTaken = false;

			return taken;
		},
		handleCardClick: (index: number): void => {
			if (touchHeld.value)
			{
				hide();
				navigate(index);
			}
		},
	};
}
