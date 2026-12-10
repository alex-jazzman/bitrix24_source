import { type BaseEvent } from 'main.core.events';

/**
 * A callback or the name of a global function resolved with Reflection.getClass().
 */
export type TourEventHandler = ((event?: BaseEvent) => void) | string;

export type StepTarget = string | HTMLElement | (() => HTMLElement | null);

export type StepPosition = 'top' | 'bottom' | 'left' | 'right' | 'center';

export type StepConditionOptions = {
	color?: string;
	top?: boolean;
	bottom?: boolean;
};

/**
 * A color name ('warning', 'alert', 'primary', 'copilot') or an object with the color and condition borders.
 */
export type StepCondition = string | StepConditionOptions;

export type StepButton = {
	text: string;
	event?: (event: Event) => void;
};

export type StepOptions = {
	target?: StepTarget | null;
	id?: string | null;
	text?: string;
	title?: string | null;
	areaPadding?: number;
	link?: string;
	linkTitle?: string | null;
	rounded?: boolean;
	iconSrc?: string | null;
	article?: string | number | null;
	articleAnchor?: string | null;
	infoHelperCode?: string | null;
	position?: StepPosition | null;
	cursorMode?: boolean;
	targetEvent?: string | (() => void) | null;
	buttons?: StepButton[];
	condition?: StepCondition | null;
	events?: Record<string, TourEventHandler>;
};

export type GuideFinalButton = {
	text: string;
	class?: string;
	events?: {
		click?: (event: MouseEvent) => void;
	};
};

export type GuideOptions = {
	steps: StepOptions[];
	id?: string;
	buttons?: GuideFinalButton[];
	onEvents?: boolean;
	targetContainer?: HTMLElement | null;
	overlay?: boolean;
	canShowWithoutTarget?: boolean;
	finalStep?: boolean;
	finalText?: string;
	finalTitle?: string;
	simpleMode?: boolean;
	autoSave?: boolean;
	events?: Record<string, TourEventHandler>;
};
