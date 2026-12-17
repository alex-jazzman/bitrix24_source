/* eslint-disable */
declare global {
	namespace BX.UI.System.Popover {
		type PopoverOptions = {
			content: PopoverContent;
			target?: PopoverTarget;
			positioning?: PopoverPositioning;
			className?: PopoverClassName;
			designContext?: PopoverDesignContext;
			container?: HTMLElement;
			closeByClickOutside?: boolean;
			closeByEsc?: boolean;
			events?: {
				[eventName: string]: (event: BX.Event.BaseEvent) => void;
			};
		};

		type PopoverContent = string | HTMLElement | (() => HTMLElement);

		type PopoverTarget = Element | PopoverPointTarget | PopoverRectTarget | null;

		type PopoverRect = {
			top: number;
			right: number;
			bottom: number;
			left: number;
			width: number;
			height: number;
		};

		type PopoverPositioning = {
			position?: PopoverPosition | null;
			alignment?: PopoverAlignment;
			offset?: PopoverOffset;
			flip?: boolean | PopoverFlipOptions;
			slide?: boolean;
			stretch?: PopoverStretch;
			constrainSize?: boolean;
			pointer?: boolean | PopoverPointerOptions;
			onAxisFlip?: PopoverAxisFlipOverrides;
			boundary?: PopoverBoundary;
			boundaryPadding?: number;
			whenAnchorHidden?: PopoverWhenAnchorHidden;
			strategy?: PopoverStrategy;
			tracking?: PopoverTracking;
		};

		type PopoverPosition = typeof PopoverPosition[keyof typeof PopoverPosition];

		type PopoverAlignment = typeof PopoverAlignment[keyof typeof PopoverAlignment];

		type PopoverOffset = number | PopoverOffsetValue;

		type PopoverOffsetValue = {
			main?: number;
			cross?: number;
		};

		type PopoverFlipOptions = {
			fallbacks?: PopoverFlipTactic[];
		};

		type PopoverFlipTactic = 'flip-position' | 'flip-axis';

		type PopoverStretch = typeof PopoverStretch[keyof typeof PopoverStretch];

		type PopoverPointerOptions = {
			alignment?: PopoverPointerAlignment;
			pointsTo?: PopoverPointerAlignment;
		};

		type PopoverPointerAlignment = 'auto' | PopoverAlignment;

		type PopoverAxisFlipOverrides = {
			offset?: PopoverOffsetValue;
			pointer?: PopoverPointerOptions;
		};

		type PopoverBoundary = HTMLElement | 'viewport' | 'clipping-ancestors';

		type PopoverWhenAnchorHidden = 'hide' | 'close';

		type PopoverStrategy = typeof PopoverStrategy[keyof typeof PopoverStrategy];

		type PopoverTracking = typeof PopoverTracking[keyof typeof PopoverTracking];

		type PopoverClassName = string | string[] | {
			[cls: string]: boolean;
		};

		type PopoverDesignContext = typeof PopoverDesignContext[keyof typeof PopoverDesignContext];

		type PopoverState = {
			shown: boolean;
			positioned: boolean;
			position: PopoverPosition | null;
			alignment: PopoverAlignment;
			flipped: boolean;
			slide: {
				x: number;
				y: number;
			};
			anchorHidden: boolean;
			pointerHidden: boolean;
			constrained: {
				maxWidth: number;
				maxHeight: number;
			} | null;
			rect: PopoverRect | null;
		};

		type PopoverStateChangePayload = {
			state: PopoverState;
			changed: Array<keyof PopoverState>;
		};

		class Popover extends BX.Event.EventEmitter {
			constructor(options: PopoverOptions);
			show(): void;
			hide(): void;
			destroy(): void;
			isShown(): boolean;
			setTarget(target: PopoverTarget): void;
			setPositioning(positioning: PopoverPositioning): void;
			setClassName(className: PopoverClassName): void;
			setDesignContext(designContext: PopoverDesignContext | null): void;
			setCloseByClickOutside(value: boolean): void;
			setCloseByEsc(value: boolean): void;
			adjustPosition(): void;
			getState(): PopoverState;
		}

		const PopoverPosition: Readonly<{
			Top: "top";
			Right: "right";
			Bottom: "bottom";
			Left: "left";
		}>;

		const PopoverAlignment: Readonly<{
			Start: "start";
			Center: "center";
			End: "end";
		}>;

		const PopoverStretch: Readonly<{
			None: "none";
			Width: "width";
			MinWidth: "min-width";
			Height: "height";
		}>;

		const PopoverStrategy: Readonly<{
			Absolute: "absolute";
			Fixed: "fixed";
		}>;

		const PopoverTracking: Readonly<{
			Observers: "observers";
			AnimationFrame: "animation-frame";
		}>;

		const PopoverDesignContext: Readonly<{
			ContentLight: "content-light";
			ContentDark: "content-dark";
			EdgeLight: "edge-light";
			EdgeDark: "edge-dark";
		}>;

		const POINTER_DEPTH: number;

		const POINTER_PROTRUSION: number;

		const POINTER_WIDTH: number;

		const BUBBLE_ATTRIBUTE: string;
	}
}

type PopoverPointTarget = {
	x: number;
	y: number;
};

type PopoverRectTarget = {
	getBoundingClientRect: () => BX.UI.System.Popover.PopoverRect;
	contextElement?: Element;
};

export {};
