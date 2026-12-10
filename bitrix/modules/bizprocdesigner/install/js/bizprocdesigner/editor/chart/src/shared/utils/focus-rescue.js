/**
 * Keeps the focus alive when the application destroys a part of the right panel on its own
 * initiative: the agent-driven series replaces the content of the settings panel and removes the
 * data block section without the user asking for it, and a focus left inside such a subtree lands
 * on <body>.
 *
 * The panels register the containers involved, so the destroying code does not reach into the DOM
 * itself and the containers stay owned by the components that render them.
 */

import { toValue } from 'ui.vue3';

import { focusProgrammatically } from './focus';

// What a deletion of blocks needs of the canvas: the elements of the blocks, the root of the canvas
// and the menu the diagram holds open. Any of them may be a ref.
type DeletionFocusSource = {
	blockElMap?: mixed,
	blockDiagramRef?: mixed,
	contextMenuInstance?: mixed,
};

const anchors = new Map();

export const FocusAnchor = Object.freeze({
	// Section of the right panel: survives the settings content being replaced.
	settingsPanel: 'settingsPanel',
	// Header of the settings panel: the receiver whenever it outlives the destruction, which it does
	// when the data block section is removed. A replacement of the settings content takes the header
	// down together with the rest of it, and then the section of the panel is the receiver left.
	settingsHeader: 'settingsHeader',
	// Section of the data block, removed for the whole length of a series.
	dataInspectorPanel: 'dataInspectorPanel',
	// Button the debug panel opens from: it stays on the screen while the panel is taken down, so a
	// focus leaving the closing panel has somewhere to go when the canvas refuses it.
	debugButton: 'debugButton',
});

// Receivers of a rescued focus, best first: the header is named after the node the panel is about,
// the section of the panel only after the panel. Only the ones outliving the destruction are used.
const FOCUS_RECEIVERS = [FocusAnchor.settingsHeader, FocusAnchor.settingsPanel];

export function setFocusAnchor(key: string, element: ?HTMLElement): void
{
	if (element)
	{
		anchors.set(key, element);

		return;
	}

	anchors.delete(key);
}

// By identity: two panels share the header anchor, and the one being unmounted must not drop the
// registration of the one that has just replaced it.
export function clearFocusAnchor(key: string, element: HTMLElement): void
{
	if (anchors.get(key) === element)
	{
		anchors.delete(key);
	}
}

// The registered container outlives a replacement of its own content, so it may take the focus
// itself. Anything strictly inside the doomed subtree goes away with it and would lose the focus
// again the moment that happens.
function outlivesDestruction(element: ?HTMLElement, doomed: HTMLElement): boolean
{
	return Boolean(element) && (element === doomed || !doomed.contains(element));
}

// Hands the focus to a registered element by name. Nothing registered under that name means the
// application is not showing it right now, and then the focus stays where it stands.
export function focusAnchoredElement(key: string): boolean
{
	const element = anchors.get(key);

	if (!element)
	{
		return false;
	}

	element.focus({ preventScroll: true });

	return true;
}

/**
 * Moves the focus out of a subtree about to be destroyed, and only from there: taking the focus
 * away from a user working elsewhere on the page is never right.
 *
 * `doomedKey` names the registered container the destruction starts from, and the receiver is the
 * first one that outlives it. The header of the panel wins whenever it does — that is the removal
 * of the data block; the section of the panel itself receives the focus when the destruction is a
 * replacement of its content, header included.
 */
export function rescueFocus(doomedKey: string): boolean
{
	const doomed = anchors.get(doomedKey);
	const active = document.activeElement;

	if (!doomed || !active || active === doomed || !doomed.contains(active))
	{
		return false;
	}

	const receiver = FOCUS_RECEIVERS
		.map((key: string): ?HTMLElement => anchors.get(key))
		.find((element: ?HTMLElement): boolean => outlivesDestruction(element, doomed));

	if (!receiver)
	{
		return false;
	}

	receiver.focus({ preventScroll: true });

	return true;
}

/**
 * Hands the focus of a closing settings panel to the first available receiver, currently the canvas root.
 * The panel is removed from the DOM as it closes, so a focus standing inside it would otherwise
 * land on <body>.
 *
 * Runs only while the focus is still inside the panel: a user working elsewhere on the page keeps
 * their place, the same rule rescueFocus() follows.
 */
export function releaseFocusFromSettings(receivers: Array<?HTMLElement>): boolean
{
	const panel = anchors.get(FocusAnchor.settingsPanel);
	const active = document.activeElement;

	if (!panel || !(active instanceof HTMLElement) || !panel.contains(active))
	{
		return false;
	}

	// A receiver still registered may already be detached, and .focus() on it is silently a no-op:
	// only the focus that landed counts, or the next receiver never gets its turn.
	return receivers.some((element: ?HTMLElement): boolean => {
		return focusProgrammatically(element) && document.activeElement === element;
	});
}

function isInsideAny(element: ?Element, containers: Array<?HTMLElement>): boolean
{
	return element instanceof Element && containers.some((container: ?HTMLElement): boolean => {
		return container instanceof HTMLElement && container.contains(element);
	});
}

// The diagram holds one menu or popup open at a time; a menu keeps its popup behind getPopupWindow().
function getOpenMenuContainer(source: DeletionFocusSource): ?HTMLElement
{
	const instance = toValue(source.contextMenuInstance);
	const popup = instance?.getPopupWindow?.() ?? instance;

	return popup?.getPopupContainer?.() ?? null;
}

/**
 * Keeps the focus on the canvas through a deletion of blocks, whichever way it goes: the item of a
 * menu, the trash button, the keys. The elements of the blocks leave the DOM on the next render and
 * take a focus standing inside them to <body>; so does the menu the deletion was chosen from, whose
 * trap hands the focus back to the element that opened it, and the settings closing with the block,
 * which hand it to the block itself.
 *
 * Called before the deletion; the returned function is called once the deletion is done, the closing
 * of the settings included. It moves the focus to the canvas when the focus stood in a deleted block
 * or in the open menu, has been handed to a deleted block since, or is lost. A focus standing
 * elsewhere on the page is the place of the user and is left where it is.
 *
 * The focus goes right away, while the blocks are still in the DOM: a focus outside the menu is kept
 * by its trap when it closes, and nothing is left inside the blocks to fall to <body> later.
 */
export function trackFocusThroughDeletion(source: DeletionFocusSource, blockIds: Array<string>): () => boolean
{
	const blockElMap = toValue(source.blockElMap);
	const doomed = blockIds.map((blockId: string): ?HTMLElement => blockElMap?.get?.(blockId) ?? null);
	const hadFocus = isInsideAny(document.activeElement, [...doomed, getOpenMenuContainer(source)]);

	return (): boolean => {
		const active = document.activeElement;
		const isLost = !active || active === document.body || !active.isConnected;

		if (!hadFocus && !isLost && !isInsideAny(active, doomed))
		{
			return false;
		}

		return focusProgrammatically(toValue(source.blockDiagramRef));
	};
}
