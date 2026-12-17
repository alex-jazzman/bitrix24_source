import { FocusKeys, type FocusZone } from 'ui.a11y';

import { createListFocusZone } from 'im.v2.lib.a11y';

import { activateWhenVisible } from '../../emote-selector/helpers/deferred-activation';

// the set replaces the default one instead of adding to it, so Home and End have to be named here too
const BAR_BIND_KEYS: number = FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd;

/**
 * One stop of the Tab walk leads into the bar, and the horizontal arrows carry focus between its buttons.
 * Home and End jump to the ends of the row, the way the other lists of the messenger answer them.
 */
export class BarFocusZone
{
	#bar: ?HTMLElement = null;
	#zone: ?FocusZone = null;
	#cancelActivation: (() => void) | null = null;

	// Over a bar with no box yet the zone collects an empty set and stays dead, so it waits for the layout;
	// a redraw hands the same element over, and a zone raised anew would drag the stop to the first button.
	setBar(bar: HTMLElement): void
	{
		if (this.#bar === bar)
		{
			return;
		}

		this.clearBar();
		this.#bar = bar;
		this.#zone = createListFocusZone(bar, { bindKeys: BAR_BIND_KEYS });
		this.#cancelActivation = activateWhenVisible(this.#zone, bar);
	}

	clearBar(): void
	{
		// a frame left pending would wake the zone of a bar that is already out of the markup
		this.#cancelActivation?.();
		this.#cancelActivation = null;

		this.#zone?.deactivate();
		this.#zone = null;
		this.#bar = null;
	}

	destroy(): void
	{
		this.clearBar();
	}
}
