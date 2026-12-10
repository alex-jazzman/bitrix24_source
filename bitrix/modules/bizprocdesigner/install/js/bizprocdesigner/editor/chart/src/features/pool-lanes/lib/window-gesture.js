/**
 * The binding shared by the gestures of pool lanes. They are not driven by the engine's gesture
 * runner, so each takes the pointer stream and Escape for itself, and both are taken here once.
 */

import { Event } from 'main.core';
import { KEY_TOKEN, isKeyboardBusyByOverlay, type InputState } from 'bizprocdesigner.block-diagram';

/**
 * The subscriptions of a live gesture, taken the way the engine takes its own
 * (`ui/install/js/ui/block-diagram/src/composables/gesture/`): the pointer stream on the window and
 * not on the document, because a `mouseup` dispatched on the window never travels down to it and a
 * gesture that misses its release stays live over the whole page; and beside the stream the
 * cancellations that come from outside it - a pointer the browser took away and a window that lost
 * focus. Escape is a claim of the input state and is taken by `claimEscapeWhenFree`.
 */
export function bindWindowGesture(
	onMove: (event: MouseEvent) => void,
	onUp: (event: MouseEvent) => void,
	onCancel: () => void,
): () => void
{
	const cancel = (): void => onCancel();

	Event.bind(window, 'mousemove', onMove);
	Event.bind(window, 'mouseup', onUp);
	Event.bind(document, 'pointercancel', cancel);
	Event.bind(window, 'blur', cancel);

	return (): void => {
		Event.unbind(window, 'mousemove', onMove);
		Event.unbind(window, 'mouseup', onUp);
		Event.unbind(document, 'pointercancel', cancel);
		Event.unbind(window, 'blur', cancel);
	};
}

/**
 * Escape belongs to the gesture for as long as it lives, and a layer above the canvas holding the
 * keyboard keeps the key for itself. The window of a lane name is such a layer, and the press that
 * starts the gesture is the very press that closes it: the window outlives that press by its closing
 * animation, so the key is not there to take at the start. The claim is asked for again on every
 * frame, whether the pointer moves or not, and lands the frame after the layer lets go. The loop
 * stops once the key is held or the claim is released, so a gesture ends up with one claim and one
 * release. The release may be called any number of times.
 */
export function claimEscapeWhenFree(inputState: InputState, onEscape: () => void): () => void
{
	let frameId: ?number = null;
	let releaseKey: ?(() => void) = null;
	let isReleased = false;

	const claim = (): void => {
		frameId = null;
		if (isKeyboardBusyByOverlay())
		{
			frameId = requestAnimationFrame(claim);

			return;
		}

		releaseKey = inputState.onExclusive(KEY_TOKEN.ESCAPE, (): void => onEscape());
	};

	claim();

	return (): void => {
		if (isReleased)
		{
			return;
		}

		isReleased = true;
		if (frameId !== null)
		{
			cancelAnimationFrame(frameId);
			frameId = null;
		}

		releaseKey?.();
		releaseKey = null;
	};
}
