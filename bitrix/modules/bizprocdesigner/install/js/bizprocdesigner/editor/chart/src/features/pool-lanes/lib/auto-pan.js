/**
 * Panning of the canvas under a gesture that reached the edge of the scheme.
 *
 * The engine has a loop of its own for the gestures it drives itself, and keeps it to itself: a
 * gesture written over the canvas gets no access to it. The numbers here are the numbers of that
 * loop, so a boundary dragged past the edge of the scheme behaves as a block dragged there does.
 *
 * The frame has no event of its own, so the last screen position of the pointer is kept and the
 * rectangle of the canvas is measured anew every frame: the canvas moves out from under a pointer
 * that never moved again.
 */

const PAN_THRESHOLD = 80;
const BASE_SPEED = 8;
const HARD_CAP = 20;

export type AutoPan = {
	+start: (event: MouseEvent) => void,
	+update: (event: MouseEvent) => void,
	+stop: () => void,
};

/** Quadratic run-up from the threshold, capped: a deep dive past the edge is still readable. */
function axisSpeed(penetration: number): number
{
	if (penetration <= 0)
	{
		return 0;
	}

	const depth = penetration / PAN_THRESHOLD;

	return Math.min(BASE_SPEED * depth * depth, HARD_CAP);
}

export function createAutoPan(
	panBy: (dxScreen: number, dyScreen: number) => void,
	getCanvasRect: () => ?DOMRect,
): AutoPan
{
	let frameId = null;
	let isArmed = false;
	let pointerY = 0;

	const frame = (): void => {
		const rect = getCanvasRect();
		if (!rect)
		{
			// Leaving the loop has to clear the frame id, or the next update sees it as running.
			frameId = null;

			return;
		}

		const above = (rect.top + PAN_THRESHOLD) - pointerY;
		const below = pointerY - (rect.bottom - PAN_THRESHOLD);

		let dy = 0;
		if (above > 0)
		{
			dy = -axisSpeed(above);
		}
		else if (below > 0)
		{
			dy = axisSpeed(below);
		}

		if (dy !== 0)
		{
			// Only along y: the gesture this serves moves a horizontal boundary, and a scheme
			// sliding sideways under it would move nothing the user is dragging.
			panBy(0, dy);
		}

		frameId = requestAnimationFrame(frame);
	};

	// The press only arms the loop. Started here it would carry the canvas away under a gesture that
	// has not begun: a press landing inside the edge threshold is still just a press.
	const start = (event: MouseEvent): void => {
		pointerY = event.clientY;
		isArmed = true;
	};

	const update = (event: MouseEvent): void => {
		pointerY = event.clientY;

		// Nothing to measure against yet: a later move asks again.
		if (!isArmed || frameId !== null || !getCanvasRect())
		{
			return;
		}

		frameId = requestAnimationFrame(frame);
	};

	const stop = (): void => {
		if (frameId !== null)
		{
			cancelAnimationFrame(frameId);
			frameId = null;
		}

		isArmed = false;
	};

	return { start, update, stop };
}
