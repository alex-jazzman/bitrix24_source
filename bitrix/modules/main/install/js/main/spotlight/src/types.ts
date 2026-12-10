import { type SpotLight } from './spotlight';

export type SpotLightEvents = Record<string, ((this: SpotLight, spotlight: SpotLight) => void) | string>;

export type SpotLightOptions = {
	id?: string;
	targetElement?: HTMLElement | string | null;
	renderTo?: HTMLElement | string | null;
	targetVertex?: string;
	zIndex?: number | null;
	lightMode?: boolean;
	content?: string | HTMLElement | null;
	title?: string | null;
	color?: string | null;
	left?: number;
	top?: number;
	autoSave?: boolean;
	observerTimeout?: number;
	events?: SpotLightEvents;
};

export type SpotLightRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width' | 'height'>;
