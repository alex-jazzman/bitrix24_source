import { Type } from 'main.core';
import { type Slider } from 'main.sidepanel';

import { Actions } from './actions';

import { SliderProvider } from './providers/slider-provider';
import { type FeaturePromoterShowOptions } from './types/configurations';

type InfoHelperInitParams = {
	frameUrlTemplate?: string;
};

export class InfoHelper
{
	/** @deprecated Never assigned by the extension; stays undefined. */
	static declare frameUrlTemplate?: string;
	/** @deprecated Not read by the extension: market and rest install pages still assign it. */
	static declare frameNode?: HTMLIFrameElement | null;
	/** @deprecated Never assigned by the extension; stays undefined. */
	static declare popupLoader?: HTMLElement;
	/** @deprecated Never assigned by the extension; stays undefined. */
	static declare availableDomainList?: string[];
	/** @deprecated Never assigned; frame actions use the address of the sending frame. */
	static declare frameUrl?: string;
	/** @deprecated Never assigned; isInited() always returns undefined. */
	static declare inited?: boolean;
	/** Undefined until init() or the first legacy call. */
	static declare sliderProviderForOldFormat: SliderProvider | null | undefined;

	static async activateDemoLicense(): Promise<void>
	{
		return Actions.activateDemoLicense();
	}

	static init(params: InfoHelperInitParams): void
	{
		this.sliderProviderForOldFormat = new SliderProvider({
			width: 700,
			frameUrlTemplate: params.frameUrlTemplate,
		});
	}

	static __showExternal(code: string, option?: FeaturePromoterShowOptions): void
	{
		if (!this.sliderProviderForOldFormat)
		{
			this.init({});
		}

		this.sliderProviderForOldFormat?.__showExternal(code, option);
	}

	static show(code: string, params?: FeaturePromoterShowOptions): void
	{
		if (!Type.isPlainObject(params))
		{
			params = {};
		}

		this.init({});
		this.sliderProviderForOldFormat?.show(code, params);
	}

	static close(): void
	{
		this.sliderProviderForOldFormat?.close();
	}

	static getContent(): HTMLElement | undefined
	{
		return this.sliderProviderForOldFormat?.getContent();
	}

	static getFrame(): HTMLIFrameElement | undefined
	{
		return this.sliderProviderForOldFormat?.getFrame();
	}

	static showFrame(frame?: HTMLIFrameElement): void
	{
		this.sliderProviderForOldFormat?.showFrame(frame);
	}

	static getLoader(): HTMLElement | undefined
	{
		return this.sliderProviderForOldFormat?.getLoader();
	}

	static getSliderId(): string | undefined
	{
		return this.sliderProviderForOldFormat?.getId();
	}

	static getSlider(): Slider | null | undefined
	{
		return this.sliderProviderForOldFormat?.getSlider();
	}

	static reloadParent(): void
	{
		let slider: Slider | null | false = false;
		const sliderTop = BX.SidePanel.Instance.getTopSlider();

		if (sliderTop)
		{
			slider = BX.SidePanel.Instance.getPreviousSlider(sliderTop);
		}

		if (slider)
		{
			slider.reload();
		}
		else
		{
			window.location.reload();
		}
	}

	static isOpen(): boolean | null | undefined
	{
		return this.sliderProviderForOldFormat?.isOpen();
	}

	static isInited(): boolean | undefined
	{
		return this.inited;
	}
}
