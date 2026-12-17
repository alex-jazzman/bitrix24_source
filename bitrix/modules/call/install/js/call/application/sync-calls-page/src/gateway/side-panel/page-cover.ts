import { Page, Type } from 'main.core';

// The cover of the page by a slider of the portal, read out of the stack of its sliders. The stack lives in the
// root window of the portal: BX.SidePanel.Instance of a page in a frame resolves there too. A page opened in a slider
// of its own stands in that stack as well, and its own slider is no cover.

export type SliderStack = {
	getTopSlider: () => unknown;
	getSliderByWindow: (window: Window) => unknown;
};

export type SidePanelPageCoverOptions = {
	// the unit suite hands doubles in; the stack of the root window and the window of the page otherwise
	getSliderStack?: () => SliderStack | null;
	pageWindow?: Window;
};

type RootWindow = {
	BX?: { SidePanel?: { Instance?: Partial<SliderStack> } };
};

function rootSliderStack(): SliderStack | null
{
	const stack = (Page.getRootWindow() as unknown as RootWindow).BX?.SidePanel?.Instance;

	if (!Type.isFunction(stack?.getTopSlider) || !Type.isFunction(stack?.getSliderByWindow))
	{
		return null;
	}

	return stack as SliderStack;
}

export function createSidePanelPageCover(options: SidePanelPageCoverOptions = {}): () => boolean
{
	const getSliderStack = options.getSliderStack ?? rootSliderStack;
	const pageWindow = options.pageWindow ?? window;

	return (): boolean => {
		const stack = getSliderStack();
		if (stack === null)
		{
			return false;
		}

		const topSlider = stack.getTopSlider() ?? null;

		return topSlider !== null && topSlider !== stack.getSliderByWindow(pageWindow);
	};
}
