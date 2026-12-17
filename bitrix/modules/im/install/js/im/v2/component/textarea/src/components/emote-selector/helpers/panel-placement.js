export type PanelPlacementParams = {
	triggerRect: DOMRect,
	containerRect: DOMRect,
	popupHeight: number,
	gap: number,
	screenHeight: number,
	screenMargin: number,
};

export type PanelPlacement = {
	top: number,
	maxHeight: number | null,
};

/**
 * Place of a popup rendered into a container, kept inside the screen.
 *
 * main.popup measures room against the container, not the screen, and flips a popup that does not fit
 * above the trigger inside a short container below it - past the bottom of the screen. Here the room is
 * the screen's: the popup goes `gap` pixels above the trigger (over the top of the container if need
 * be), else as far below it, else to the side with more room, cut to that room less `screenMargin`
 * (`maxHeight`; `null` when the popup keeps its own height). `top` is relative to the container.
 */
export function getPanelPlacement(params: PanelPlacementParams): PanelPlacement
{
	const { triggerRect, containerRect, popupHeight, gap, screenHeight, screenMargin } = params;

	const topAbove = triggerRect.top - gap - popupHeight;
	if (topAbove >= 0)
	{
		return { top: topAbove - containerRect.top, maxHeight: null };
	}

	const topBelow = triggerRect.bottom + gap;
	if (topBelow + popupHeight <= screenHeight)
	{
		return { top: topBelow - containerRect.top, maxHeight: null };
	}

	const roomAbove = triggerRect.top - gap - screenMargin;
	const roomBelow = screenHeight - screenMargin - topBelow;
	if (roomAbove >= roomBelow)
	{
		const maxHeight = Math.max(Math.floor(roomAbove), 0);

		return { top: triggerRect.top - gap - maxHeight - containerRect.top, maxHeight };
	}

	return { top: topBelow - containerRect.top, maxHeight: Math.max(Math.floor(roomBelow), 0) };
}
