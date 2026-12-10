/* eslint-disable */
declare global {
	namespace BX.UI.Tour {
		type StepTarget = string | HTMLElement | (() => HTMLElement | null);

		type StepPosition = 'top' | 'bottom' | 'left' | 'right' | 'center';

		type StepButton = {
			text: string;
			event?: (event: globalThis.Event) => void;
		};

		/**
		 * A color name ('warning', 'alert', 'primary', 'copilot') or an object with the color and condition borders.
		 */
		type StepCondition = string | StepConditionOptions;

		type StepConditionOptions = {
			color?: string;
			top?: boolean;
			bottom?: boolean;
		};

		type StepOptions = {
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

		/**
		 * A callback or the name of a global function resolved with Reflection.getClass().
		 */
		type TourEventHandler = ((event?: BX.Event.BaseEvent) => void) | string;

		type GuideFinalButton = {
			text: string;
			class?: string;
			events?: {
				click?: (event: MouseEvent) => void;
			};
		};

		type GuideOptions = {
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

		class Guide extends Event.EventEmitter {
			static ConditionColor: typeof GuideConditionColor;
			steps: Step[];
			id: string;
			autoSave: boolean;
			popup: BX.Main.Popup | null;
			layout: GuideLayout;
			buttons: GuideFinalButton[] | '';
			onEvents: boolean;
			currentStepIndex: number;
			targetPos: DOMRect | null;
			clickOnBackBtn: boolean;
			private timeoutIds;
			private targetClick;
			helper: {
				show(url: string): void;
			} | undefined;
			targetContainer: HTMLElement | null;
			overlay: boolean;
			canShowWithoutTarget: boolean;
			finalStep: boolean;
			finalText: string;
			finalTitle: string;
			simpleMode: boolean;
			cursorPaddingTop: number;
			constructor(options?: GuideOptions);
			/**
			 * @public
			 * @returns {string}
			 */
			getId(): string;
			setId(id: string | undefined): void;
			/**
			 * @public
			 * @returns {Boolean}
			 */
			getAutoSave(): boolean;
			setAutoSave(mode: boolean | undefined): void;
			save(): void;
			/**
			 * @public
			 */
			start(): void;
			/**
			 * @public
			 */
			close(): void;
			/**
			 * @private
			 */
			showStep(): void;
			/**
			 * @public
			 */
			showNextStep(): void;
			/**
			 * @private
			 */
			adjustEvents(): void;
			/**
			 * Delayed step updates are dropped once the tour is closed.
			 * @private
			 */
			private setStepTimeout;
			/**
			 * @private
			 */
			private clearStepTimeouts;
			/**
			 * Unbinds from the node the handler was bound to: a selector or function target may resolve to another node now.
			 * @private
			 */
			private unbindTargetClick;
			/**
			 * @private
			 */
			closeStep(): void;
			setPopupPosition(): void;
			/**
			 * @private
			 */
			setOverlay(): void;
			setOverlayElementForm(): SVGElement | null;
			handleResizeWindow(): void;
			/**
			 * @private
			 * @param {Element} node
			 */
			setCoords(node: HTMLElement | null): void;
			getAreaPadding(): number;
			/**
			 * @private
			 */
			increaseCurrentStepIndex(): void;
			/**
			 * @private
			 */
			reduceCurrentStepIndex(): void;
			/**
			 * @public
			 */
			getPopup(): BX.Main.Popup;
			/**
			 * The popup is shared by all steps, so the condition of the previous step is replaced.
			 */
			private setPopupCondition;
			/**
			 * Accepts both a color name ('warning') and a Guide.ConditionColor constant ('--condition-warning').
			 * @private
			 */
			private getConditionColorName;
			/**
			 * @private
			 */
			getContent(): HTMLElement;
			/**
			 * @private
			 */
			setPopupData(): void;
			/**
			 * @public
			 */
			handleClickLink(event?: MouseEvent): void;
			handleInfoHelperCodeClickLink(event?: MouseEvent): void;
			/**
			 * @public
			 */
			getTitle(): HTMLElement;
			/**
			 * @public
			 */
			getText(): HTMLElement;
			/**
			 * @public
			 */
			getLink(): HTMLElement;
			/**
			 * @public
			 */
			getCurrentCounter(): HTMLElement;
			/**
			 * @private
			 */
			getNextBtnCaption(): string;
			/**
			 * @private
			 */
			getBtnContainer(): HTMLElement;
			getCounterItems(): HTMLElement;
			/**
			 * @returns {Step}
			 */
			getCurrentStep(): Step | undefined;
			/**
			 * @returns {Step}
			 */
			getPreviousStep(): Step | undefined;
			handleClickOnNextBtn(): void;
			handleClickOnBackBtn(): void;
			setFinalStep(): void;
			/**
			 * @public
			 */
			getFinalPopup(): BX.Main.Popup;
			getFinalContent(): HTMLElement;
			getFinalBtn(): HTMLElement[];
			/**
			 * @private
			 */
			isTargetVisible(node: {
				top: number;
				left: number;
				bottom: number;
				right: number;
			}): boolean;
			/**
			 * @private
			 */
			scrollToTarget(target: {
				y: number;
			}): void;
			/**
			 * @private
			 */
			static getFullEventName(shortName: string): string;
			showCursor(): void;
			getCursor(): HTMLElement;
			setCursorPos(): void;
			animateCursor(): void;
		}

		class Step extends Event.EventEmitter {
			target: StepTarget | null;
			id: string | null;
			text: string | undefined;
			areaPadding: number | undefined;
			link: string;
			linkTitle: string | null;
			rounded: boolean;
			title: string | null;
			iconSrc: string | null;
			article: string | number | null;
			articleAnchor: string | null;
			infoHelperCode: string | null;
			position: StepPosition | null;
			cursorMode: boolean;
			targetEvent: string | (() => void) | null;
			buttons: StepButton[];
			condition: StepCondition | null;
			constructor(options: StepOptions);
			getCondition(): StepCondition | null;
			getTarget(): HTMLElement | null;
			getTargetPos(): DOMRect | undefined;
			isTargetVisible(): boolean;
			getId(): string | null;
			getButtons(): StepButton[];
			getAreaPadding(): number | undefined;
			getRounded(): boolean;
			getText(): string | undefined;
			getLink(): string;
			getLinkTitle(): string | null;
			getTitle(): string | null;
			getIconSrc(): string | null;
			getPosition(): StepPosition | null;
			getArticle(): string | number | null;
			getArticleAnchor(): string | null;
			getInfoHelperCode(): string | null;
			getCursorMode(): boolean;
			getTargetEvent(): string | (() => void) | null;
			static getFullEventName(shortName: string): string;
			setTarget(target: StepTarget | null): void;
			initTargetEvent(): void;
		}

		const Manager: Manager$1;
	}
}

type GuideLayout = {
	overlay: HTMLElement | null;
	element: SVGElement | null;
	title: HTMLElement | null;
	text: HTMLElement | null;
	link: HTMLElement | null;
	closeIcon: {
		right: string;
		top: string;
	};
	btnContainer: HTMLElement | null;
	nextBtn: HTMLElement | null;
	backBtn: HTMLElement | null;
	content: HTMLElement | null;
	finalContent: HTMLElement | null;
	counter: HTMLElement | null;
	currentCounter: HTMLElement | null;
	counterItems: HTMLElement[];
	cursor?: HTMLElement | null;
};

/**
 * @namespace {BX.UI}
 */
declare class GuideConditionColor {
	static WARNING: string;
	static ALERT: string;
	static PRIMARY: string;
	static COPILOT: string;
}

declare class Manager$1 {
	guides: Map<string, BX.UI.Tour.Guide>;
	autoStartQueue: BX.UI.Tour.Guide[];
	currentGuide: BX.UI.Tour.Guide | null;
	constructor();
	create(options: BX.UI.Tour.GuideOptions): BX.UI.Tour.Guide;
	add(options: BX.UI.Tour.GuideOptions): void;
	/**
	 * @public
	 * @param {string} id
	 * @returns {Guide|undefined}
	 */
	get(id: string): BX.UI.Tour.Guide | undefined;
	/**
	 * @public
	 * @param {string} id
	 */
	remove(id: string): void;
	/**
	 * @public
	 * @returns {Guide|null}
	 */
	getCurrentGuide(): BX.UI.Tour.Guide | null;
	/**
	 * @private
	 * @param {Guide} guide
	 */
	handleTourFinish(guide: BX.UI.Tour.Guide): void;
}

export {};
