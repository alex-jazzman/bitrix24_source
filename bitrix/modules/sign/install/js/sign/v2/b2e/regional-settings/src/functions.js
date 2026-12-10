type Slider = {
	getContainer(): HTMLElement,
	...
};

type SliderCloseEvent = {
	getData(): Array<{ getSlider?: () => ?Slider }>,
	...
};

type SliderManager = {
	getSliderByWindow(targetWindow: Window): Slider | null,
	...
};

/**
 * Slider close events are global, so a step has to tell its own slider from any other one
 * closed on top of it. The step lives either in the slider frame or in its container.
 */
export function isOwnSliderCloseEvent(
	event: SliderCloseEvent,
	sliderManager: ?SliderManager,
	targetWindow: Window,
	container: ?HTMLElement,
): boolean
{
	const [eventDataItem] = event?.getData?.() ?? [];
	const closedSlider = eventDataItem?.getSlider?.();
	if (!closedSlider || !sliderManager)
	{
		return false;
	}

	if (sliderManager.getSliderByWindow(targetWindow) === closedSlider)
	{
		return true;
	}

	return Boolean(container) && closedSlider.getContainer().contains(container);
}
