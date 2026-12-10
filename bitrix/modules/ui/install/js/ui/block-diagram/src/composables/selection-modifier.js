// Kept in JS on purpose: chef takes the package language from the entry point (src/index.js), so
// every source of this extension is parsed as JavaScript - a .ts one included, type syntax and all.
import { Browser } from 'main.core';
import { onBeforeUnmount, onMounted, ref, type Ref } from 'ui.vue3';

import { useBlockDiagram } from './block-diagram';

export type UseSelectionModifier = {
	isPressed: () => boolean,
	isHeld: Ref<boolean>,
};

const SELECTION_MODIFIER_TOKEN = 'mod';

// Collecting a selection by hand asks for the platform modifier - Cmd on macOS, Ctrl elsewhere.
// Both mouse and keyboard events carry the flag, so a single predicate answers for a caller holding
// an event. The platform is a parameter so that the answer is testable without a browser of that
// platform; a caller in the application never passes it.
export function isSelectionModifier(
	event: MouseEvent | KeyboardEvent | null,
	isMac: boolean = Browser.isMac(),
): boolean
{
	return isMac ? event?.metaKey === true : event?.ctrlKey === true;
}

// The input state refreshes its modifiers on pointer events, which the browser fires ahead of their
// mouse counterparts; a synthesized mouse event with no pointer event before it reads a stale one.
export function useSelectionModifierPress(): () => boolean
{
	const { inputState } = useBlockDiagram();

	return (): boolean => inputState.isPressed(SELECTION_MODIFIER_TOKEN);
}

export function useSelectionModifier(): UseSelectionModifier
{
	const { inputState } = useBlockDiagram();
	const isPressed = useSelectionModifierPress();

	// Seeded from the state: a component may mount under an already held key, and the subscription
	// alone would report nothing until the next edge.
	const isHeld: Ref<boolean> = ref(isPressed());
	let unsubscribe = null;

	onMounted(() => {
		unsubscribe = inputState.onChange(SELECTION_MODIFIER_TOKEN, (isDown: boolean) => {
			isHeld.value = isDown;
		});
	});

	onBeforeUnmount(() => {
		unsubscribe?.();
		unsubscribe = null;
	});

	return {
		isPressed,
		isHeld,
	};
}
