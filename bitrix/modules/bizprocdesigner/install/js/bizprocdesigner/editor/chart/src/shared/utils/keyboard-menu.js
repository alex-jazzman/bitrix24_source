/**
 * Options of a block menu the keyboard works in: the menus opened through `showMenu` of
 * `bizprocdesigner.block-diagram` on a block and on its «More» buttons.
 */

import { Event } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type MenuOptions, type Popup } from 'main.popup';
import { type InputState } from 'bizprocdesigner.block-diagram';

// Explicit trap, not the default one: the default is only put on when the installation has
// ui.a11y.useFocusTrapInDialogs turned on, and without it the keyboard never gets into the menu.
const MENU_FOCUS_TRAP = { initialFocus: 'container' };

const ARROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

// The canvas pans by the arrows while the focus is anywhere inside its root, and the menu is drawn
// into a container inside that root: an arrow walking the items would carry the camera along.
// Stopped on the container of the popup, the press still reaches MenuNavigation, which listens on
// the same element. Only keydown is kept: the keyup of an arrow is a release, and a release has to
// reach the input state whatever holds the focus, or the key would stick down.
function keepArrowInMenu(event: KeyboardEvent, inputState: ?InputState): void
{
	if (!ARROW_KEYS.has(event.key))
	{
		return;
	}

	event.stopPropagation();

	// While any operation holds an exclusive claim - an opened group of the catalog holds Escape - the
	// input state also listens on the capture phase of the window and records the press before the
	// menu gets it. A recorded arrow is a held one, and the camera follows it; released here, in the
	// same dispatch, it is dropped before the first frame of the pan. The state has no release of a
	// single key, and the other holds it drops with it steer nothing while the focus is in the menu.
	if (inputState?.isPressed(event.key) === true)
	{
		inputState.reset();
	}
}

export function getKeyboardMenuOptions(inputState: ?InputState, focusReturn: ?Object = null): MenuOptions
{
	let container: ?HTMLElement = null;
	const onKeyDown = (event: KeyboardEvent): void => keepArrowInMenu(event, inputState);
	const onKeyUp = (event: KeyboardEvent): void => {
		if (event.key === 'ContextMenu')
		{
			// Windows sends its contextmenu on release at the now-focused menu.
			event.preventDefault();
		}
	};

	return {
		focusTrap: MENU_FOCUS_TRAP,
		events: {
			onFirstShow: (event: BaseEvent): void => {
				const popup: Popup = event.getTarget();
				container = popup.getPopupContainer();
				Event.bind(container, 'keydown', onKeyDown);
				Event.bind(container, 'keyup', onKeyUp);
			},
			onDestroy: (): void => {
				setTimeout(() => focusReturn?.finishMenu(), 0);
				if (container)
				{
					Event.unbind(container, 'keydown', onKeyDown);
					Event.unbind(container, 'keyup', onKeyUp);
					container = null;
				}
			},
		},
	};
}
