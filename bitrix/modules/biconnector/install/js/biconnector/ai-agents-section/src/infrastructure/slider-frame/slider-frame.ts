import { Dom, Type } from 'main.core';

/** The window starts 10px into the frame; the close label stands 20px below its top edge. */
const LABELS_TOP = 30;

type SliderSurface = {
	getContainer: () => HTMLElement,
	getLabelsContainer: () => HTMLElement,
	setWidth: (width: number) => void,
	adjustLayout: () => void,
};

export type AiAgentsSliderFrameParams = {
	width: number,
	// The light section keeps the labels where the slider puts them.
	keepLabels?: boolean,
};

type SliderManager = {
	getSliderByWindow: (frameWindow: Window) => SliderSurface | null,
};

const findSlider = (frameWindow: Window): SliderSurface | null => {
	try
	{
		const manager = (frameWindow.top as Window & { BX?: { SidePanel?: { Instance?: SliderManager } } })
			?.BX?.SidePanel?.Instance
		;
		if (!Type.isFunction(manager?.getSliderByWindow))
		{
			return null;
		}

		return manager.getSliderByWindow(frameWindow) ?? null;
	}
	catch
	{
		// The top window of another origin cannot be read.
		return null;
	}
};

/**
 * The dark window of the section is the drawer itself: the slider frame loses its background and shadow,
 * so the dimmed page shows above the window and at its rounded corners, and the labels go down along the window.
 * The drawer keeps the width of the layout however the slider was opened.
 */
export class AiAgentsSliderFrame
{
	static adapt(params: AiAgentsSliderFrameParams, frameWindow: Window = window): boolean
	{
		const slider = findSlider(frameWindow);
		if (slider === null)
		{
			return false;
		}

		// The slider reopened from the history or a direct link has no width of its own.
		if (Type.isNumber(params?.width) && params.width > 0)
		{
			slider.setWidth(params.width);
			slider.adjustLayout();
		}

		// The content container takes the transparent theme background of the section page itself.
		Dom.style(slider.getContainer(), {
			background: 'transparent',
			boxShadow: 'none',
		});
		if (params?.keepLabels !== true)
		{
			Dom.style(slider.getLabelsContainer(), 'top', `${LABELS_TOP}px`);
		}

		return true;
	}
}
