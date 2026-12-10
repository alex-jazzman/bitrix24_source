/* eslint-disable */
declare global {
	namespace BX.UI {
		type HintManager = Manager;

		type HintCursorPosition = {
			x: number;
			y: number;
		};

		type HintManagerParams = {
			id?: string;
			attributeName?: string;
			attributeInitName?: string;
			classNameIcon?: string;
			className?: string;
			content?: HTMLElement;
			popup?: BX.Main.Popup;
			popupParameters?: BX.Main.PopupOptions;
			icon?: string;
			iconResolver?: (node: HTMLElement) => string | null;
		};

		const Hint: Manager;
	}
}

declare class Manager {
	id: string;
	attributeName: string;
	attributeHtmlName: string;
	attributeInitName: string;
	attributeInteractivityName: string;
	classNameContent: string;
	private popup;
	private content;
	private popupParameters;
	private ownerDocument;
	constructor(params?: BX.UI.HintManagerParams);
	initPage(): void;
	createInstance(params?: BX.UI.HintManagerParams): Manager;
	initByClassName(context?: HTMLElement | Document): void;
	init(context?: HTMLElement | Document): void;
	initOwnerDocument(element: HTMLElement | Document): void;
	private get cursorPosition();
	private set cursorPosition(value);
	createNode(text: string): HTMLElement;
	initNode(node: HTMLElement): void;
	fixPopupAngle(anchorNode?: HTMLElement): void;
	show(anchorNode: HTMLElement, html?: string, centerPos?: boolean, checkAttribute?: boolean): void;
	hide(anchorNode?: HTMLElement): void;
}

export {};
