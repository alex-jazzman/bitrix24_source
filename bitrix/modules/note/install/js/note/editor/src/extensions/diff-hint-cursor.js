import { Tooltip, TooltipTrigger } from 'ui.system.tooltip';

/**
 * The bubble that names the version a run of the difference belongs to, shown next to the cursor.
 *
 * The design-system tooltip anchors to the element it belongs to, and a run of changed text is one
 * inline span however long it is: over a phrase wrapped across three lines the bubble landed above
 * the middle of the whole run, sometimes a screen away from the cursor that asked for it. So the
 * anchor here is not the text but a point — an empty box parked where the cursor entered the run —
 * and the bubble is raised by hand against it.
 *
 * The marked-up tooltip is not removed from the runs, only narrowed to the focus trigger (see
 * diff-change-mark.js), so that its own hover does not show a second bubble. The runs are not
 * focusable, so that trigger never fires: the bubble is a hover aid only, with no keyboard path and
 * no aria-describedby link. The version on screen is named by the strip above the document.
 */

// The attribute the runs carry their text in — the design system's own, so nothing has to be kept
// in step between the two surfaces.
const HINT_ATTRIBUTE = 'data-ui-tooltip';

// The bubble itself. A parameter with a default rather than a bare `new`, so the rules of the
// delegation below can be checked without a design-system bubble in the way of the assertions.
const designSystemTooltip = (target: HTMLElement): Object => {
	return new Tooltip({
		target,
		content: '',
		trigger: TooltipTrigger.Manual,
	});
};

export function createDiffHintCursorTooltip(root: HTMLElement, options: Object = {}): Object
{
	if (!(root instanceof HTMLElement))
	{
		return { destroy: () => {} };
	}

	const createTooltip = typeof options.createTooltip === 'function'
		? options.createTooltip
		: designSystemTooltip
	;

	// Parked outside the flow and deaf to the cursor: it exists to be a position, not an element.
	const anchor = document.createElement('span');
	anchor.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;';
	anchor.setAttribute('aria-hidden', 'true');
	document.body.appendChild(anchor);

	const tooltip = createTooltip(anchor);

	let shownFor = null;

	const hintedAncestor = (node) => {
		if (!(node instanceof Element))
		{
			return null;
		}

		const hinted = node.closest(`[${HINT_ATTRIBUTE}]`);

		return hinted !== null && root.contains(hinted) ? hinted : null;
	};

	const handleOver = (event) => {
		const hinted = hintedAncestor(event.target);
		if (hinted === null)
		{
			return;
		}

		const text = hinted.getAttribute(HINT_ATTRIBUTE);
		if (text === null || text === '')
		{
			return;
		}

		// The cursor may travel the same run for a while; the bubble is placed once, where the run
		// was entered, instead of trailing the pointer across the paragraph.
		if (shownFor === hinted)
		{
			return;
		}

		anchor.style.left = `${event.clientX}px`;
		anchor.style.top = `${event.clientY}px`;
		tooltip.setOptions({ content: text });
		tooltip.show();
		shownFor = hinted;
	};

	const handleOut = (event) => {
		if (shownFor === null)
		{
			return;
		}

		// Leaving for a node still inside the same run is no leaving at all — a run holds nested
		// elements, and the cursor crosses their edges without ever leaving the text.
		if (event.relatedTarget instanceof Node && shownFor.contains(event.relatedTarget))
		{
			return;
		}

		tooltip.hide();
		shownFor = null;
	};

	root.addEventListener('pointerover', handleOver);
	root.addEventListener('pointerout', handleOut);

	return {
		destroy(): void
		{
			root.removeEventListener('pointerover', handleOver);
			root.removeEventListener('pointerout', handleOut);
			tooltip.destroy();
			anchor.remove();
			shownFor = null;
		},
	};
}
