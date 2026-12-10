// The half of the announcement that never moves: the arrows pan the camera and belong to the surface
// itself rather than to the registry, so no one reassigns them.
export const PAN_KEY_SHORTCUTS = 'ArrowUp ArrowDown ArrowLeft ArrowRight';

// The keys that move the active node. Only the root of the canvas answers them: the minimap pans only.
export const ACTIVE_BLOCK_KEY_SHORTCUTS = 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight Home End';

/**
 * The `aria-keyshortcuts` of a surface of the canvas: the panning of the camera, which is its own, and
 * the fit of the whole scheme, which runs here as well but is registered by the zoom bar the consumer
 * mounts next to the diagram (`components/zoom-bar/zoom-bar.js`). The fit is an action of the registry:
 * what announces it follows a reassignment, and an action left without a combo adds nothing to the list.
 * The keys of the active node close the list of the surface that answers them.
 *
 * @param {string | null} fitToViewCombo combo of the fit as `aria-keyshortcuts` spells it
 * @param {{ withActiveBlockKeys?: boolean, additionalAriaKeyshortcuts?: string[] }} [options]
 * @returns {string}
 */
export function buildCanvasKeyShortcuts(fitToViewCombo, options = {})
{
	const shortcuts = [PAN_KEY_SHORTCUTS];

	if (fitToViewCombo !== null)
	{
		shortcuts.push(fitToViewCombo);
	}

	if (options.withActiveBlockKeys === true)
	{
		shortcuts.push(ACTIVE_BLOCK_KEY_SHORTCUTS);
	}

	return [...new Set([
		...shortcuts.join(' ').split(' '),
		...(options.additionalAriaKeyshortcuts ?? []),
	].filter(Boolean))].join(' ');
}
