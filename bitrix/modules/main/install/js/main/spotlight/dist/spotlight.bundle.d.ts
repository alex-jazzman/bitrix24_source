/* eslint-disable */
declare global {
	namespace BX {
		type SpotLightOptions = {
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

		type SpotLightEvents = Record<string, ((this: SpotLight, spotlight: SpotLight) => void) | string>;

		type SpotLightRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width' | 'height'>;

		class SpotLight {
			container: HTMLElement | null;
			popup: BX.Main.Popup | null;
			id: string;
			options: SpotLightOptions;
			targetElement: HTMLElement | null;
			renderTo: HTMLElement;
			targetElementRect: SpotLightRect | null;
			private targetElementFixed;
			private targetElementVisible;
			targetVertex: string;
			content: string | HTMLElement | null;
			title: string | null;
			top: number;
			left: number;
			lightMode: boolean;
			autoSave: boolean;
			zIndex: number | null;
			color: string | null | undefined;
			observerTimeoutId: ReturnType<typeof setInterval> | null;
			observerTimeout: number;
			private closing;
			private closed;
			private readonly instanceKey;
			constructor(options: SpotLightOptions);
			setOptions(inputOptions: SpotLightOptions): void;
			bindEvents(events?: SpotLightEvents): void;
			unbindEvents(events?: SpotLightEvents): void;
			private forEachHandler;
			getOptions(): SpotLightOptions;
			getId(): string;
			setId(id?: string): void;
			getZindex(): number;
			getGlobalIndex(target: HTMLElement): number;
			setZindex(zIndex?: number | null): void;
			private getAncestor;
			isFixedPosition(element: HTMLElement): boolean;
			getContent(): string | HTMLElement | null;
			setContent(content?: string | HTMLElement | null): void;
			getTitle(): string | null;
			setTitle(title?: string | null): void;
			getTargetElement(): HTMLElement;
			setTargetElement(target?: HTMLElement | string | null): void;
			private findBySelector;
			getOffsetLeft(): number;
			setOffsetLeft(offset?: number): void;
			getOffsetTop(): number;
			setOffsetTop(offset?: number): void;
			getLightMode(): boolean;
			setLightMode(mode?: boolean): void;
			getColor(): string | null | undefined;
			setColor(color?: string | null): void;
			getAutoSave(): boolean;
			setAutoSave(mode?: boolean): void;
			getObserverTimeout(): number;
			setObserverTimeout(timeout?: number): void;
			getTargetVertex(): string;
			setTargetVertex(vertex?: string): void;
			getPopup(): BX.Main.Popup;
			getTargetContainer(): HTMLElement;
			adjustPosition(): void;
			handlePageResize(): void;
			handleTargetMouseEnter(): void;
			handleTargetMouseLeave(): void;
			private getTargetElementRect;
			private isTargetElementVisible;
			handleTargetElementResize(): void;
			show(): void;
			close(): void;
			private removeMarker;
			destroy(): void;
			private stopObserver;
			save(): void;
			fireEvent(eventName: string): void;
			private emitCompat;
			getFullEventName(shortName: string): string;
			static Manager: {
				spotlights: Record<string, SpotLight>;
				create(inputOptions: SpotLightOptions): SpotLight;
				get(id: string): SpotLight | null;
				remove(id: string): void;
			};
		}
	}
}

export {};
