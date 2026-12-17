import { Page } from 'main.core';
import { type Popup as MainPopup } from 'main.popup';
import { type BaseEvent } from 'main.core.events';

// What the integration needs from the Popup component.
export type FreezablePopup = {
	getPopupInstance(): MainPopup;
	freezeBy(owner: string): void;
	unfreezeBy(owner: string): void;
};

// The owner of the freeze the integration holds while sliders are open over the popup.
const SIDE_PANEL_FREEZE = 'sidePanel';

// What the integration needs from a slider of main.sidepanel.
type SidePanelSlider = {
	getFrameWindow(): Window | null;
	getContainer(): HTMLElement;
};

type SliderEvent = {
	getSlider(): SidePanelSlider;
};

type SliderEventHandler = (event: BaseEvent) => void;

// Sliders live in the portal window: their events are emitted there. A site may frame it, so it is not always top.
type TopEventEmitter = {
	subscribe(eventName: string, handler: SliderEventHandler): void;
	unsubscribe(eventName: string, handler: SliderEventHandler): void;
};

const getTopEventEmitter = (): TopEventEmitter | null => {
	return (Page.getRootWindow() as any).BX?.Event?.EventEmitter ?? null;
};

export class SidePanelIntegration
{
	popup: FreezablePopup;
	sliders: Set<SidePanelSlider> = new Set();

	constructor(popup: FreezablePopup)
	{
		this.popup = popup;

		this.getPopup().subscribe('onShow', this.onPopupShow.bind(this));
		this.getPopup().subscribe('onClose', this.onPopupClose.bind(this));
		this.getPopup().subscribe('onDestroy', this.onPopupClose.bind(this));

		this.handleSliderOpen = this.handleSliderOpen.bind(this);
		this.handleSliderClose = this.handleSliderClose.bind(this);
		this.handleSliderDestroy = this.handleSliderDestroy.bind(this);
	}

	bindEvents(): void
	{
		this.unbindEvents();

		const eventEmitter = getTopEventEmitter();
		if (eventEmitter)
		{
			eventEmitter.subscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
			eventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.handleSliderClose);
			eventEmitter.subscribe('SidePanel.Slider:onDestroy', this.handleSliderDestroy);
		}
	}

	unbindEvents(): void
	{
		const eventEmitter = getTopEventEmitter();
		if (eventEmitter)
		{
			eventEmitter.unsubscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
			eventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.handleSliderClose);
			eventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.handleSliderDestroy);
		}
	}

	onPopupShow(): void
	{
		this.bindEvents();
	}

	onPopupClose(): void
	{
		this.unbindEvents();
		this.sliders.clear();
		this.popup.unfreezeBy(SIDE_PANEL_FREEZE);
	}

	handleSliderOpen(event: BaseEvent): void
	{
		const [sliderEvent] = event.getData() as [SliderEvent];
		const slider = sliderEvent.getSlider();

		if (!this.isPopupInSlider(slider))
		{
			this.sliders.add(slider);
			this.popup.freezeBy(SIDE_PANEL_FREEZE);
		}
	}

	handleSliderClose(event: BaseEvent): void
	{
		const [sliderEvent] = event.getData() as [SliderEvent];

		this.releaseSlider(sliderEvent.getSlider());
	}

	handleSliderDestroy(event: BaseEvent): void
	{
		const [sliderEvent] = event.getData() as [SliderEvent];
		const slider = sliderEvent.getSlider();

		if (this.isPopupInSlider(slider))
		{
			this.unbindEvents();
			this.getPopup().destroy();
		}
		else
		{
			this.releaseSlider(slider);
		}
	}

	releaseSlider(slider: SidePanelSlider): void
	{
		this.sliders.delete(slider);
		if (this.sliders.size === 0)
		{
			this.popup.unfreezeBy(SIDE_PANEL_FREEZE);
		}
	}

	isPopupInSlider(slider: SidePanelSlider): boolean
	{
		const frameWindow = slider.getFrameWindow();
		if (frameWindow)
		{
			try
			{
				return frameWindow.document.contains(this.getPopup().getPopupContainer());
			}
			catch
			{
				// The frame of a slider with allowCrossOrigin holds a page of another origin, never this popup.
				return false;
			}
		}

		return slider.getContainer().contains(this.getPopup().getPopupContainer());
	}

	getPopup(): MainPopup
	{
		return this.popup.getPopupInstance();
	}
}
