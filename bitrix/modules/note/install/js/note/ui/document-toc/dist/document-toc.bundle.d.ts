/* eslint-disable */
declare global {
	namespace BX.Note.Ui {
		type TocItem = {
			slug: string;
			level: number;
			text: string;
		};

		type TocViewport = {
			top: number;
			height: number;
		};

		type TocEntry = TocItem & {
			depth: number;
		};

		type TocPreview = {
			lead: string;
			leadKind: 'text' | 'table' | 'code' | 'file' | 'figure' | 'none';
			content: Node | null;
			bare: boolean;
			thumb: {
				src: string;
				kind: 'image' | 'video' | 'diagram';
				duration: number | null;
				more: number;
				pending: boolean;
				draw: (() => Promise<unknown>) | null;
				ratio: number | null;
				video?: string;
			} | null;
			holds: 'image' | 'video' | 'diagram' | null;
		};

		/**
		 * The table of contents of a document: a rail of ticks at the edge of the scroll area, one per section, the ticks
		 * themselves the way through, with the preview of the section under the pointer.
		 * Fills the band its parent gives it; the chosen section goes out as `navigate`.
		 */
		const DocumentToc: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			items: {
				type: BX.Vue3.PropType<TocItem[]>;
				required: true;
			};
			currentIndex: {
				type: NumberConstructor;
				default: number;
			};
			viewport: {
				type: BX.Vue3.PropType<TocViewport | null>;
				default: null;
			};
			previewOf: {
				type: FunctionConstructor;
				default: null;
			};
		}>, {
			entries: BX.Vue3.ComputedRef<BX.Note.Ui.TocEntry[]>;
			currentIndex: BX.Vue3.ComputedRef<number>;
			layoutStyle: BX.Vue3.ComputedRef<Record<string, string>>;
			previewCard: BX.Vue3.Ref<{
				$el: HTMLElement;
			} | null>;
			previewIndex: BX.Vue3.Ref<number>;
			previewShown: BX.Vue3.ComputedRef<boolean>;
			previewMoving: BX.Vue3.Ref<boolean>;
			previewStyle: BX.Vue3.ComputedRef<Record<string, string>>;
			placePreview: () => void;
			rail: BX.Vue3.Ref<null, null>;
			ticks: BX.Vue3.Ref<null, null>;
			touchHeld: BX.Vue3.Ref<boolean, boolean>;
			handleCardClick: () => void;
			railLabel: string;
		}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "navigate"[], "navigate", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			items: {
				type: BX.Vue3.PropType<TocItem[]>;
				required: true;
			};
			currentIndex: {
				type: NumberConstructor;
				default: number;
			};
			viewport: {
				type: BX.Vue3.PropType<TocViewport | null>;
				default: null;
			};
			previewOf: {
				type: FunctionConstructor;
				default: null;
			};
		}>> & Readonly<{
			onNavigate?: ((...args: any[]) => any) | undefined;
		}>, {
			currentIndex: number;
			viewport: TocViewport | null;
			previewOf: Function;
		}, {}, {
			DocumentTocPreview: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				entries: {
					type: BX.Vue3.PropType<BX.Note.Ui.TocEntry[]>;
					required: true;
				};
				index: {
					type: NumberConstructor;
					default: number;
				};
				shown: {
					type: BooleanConstructor;
					default: boolean;
				};
				previewOf: {
					type: FunctionConstructor;
					default: null;
				};
			}>, {}, {
				preview: TocPreview | null;
				appear: boolean;
				drawTimer: number | null;
				ratio: number | null;
			}, {
				entry(): BX.Note.Ui.TocEntry | null;
				text(): string;
				rich(): boolean;
				hint(): boolean;
				thumb(): TocPreview['thumb'];
				frameSrc(): string;
				duration(): string;
				thumbStyle(): Record<string, string>;
				more(): string;
			}, {
				stand(): string;
				directChildren(): string[];
				render(): void;
				fillBody(box: HTMLElement, preview: TocPreview | null, ratio: number | null): void;
				scheduleDraw(): void;
				learnRatio(event: globalThis.Event): void;
				cancelDraw(): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "rendered"[], "rendered", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				entries: {
					type: BX.Vue3.PropType<BX.Note.Ui.TocEntry[]>;
					required: true;
				};
				index: {
					type: NumberConstructor;
					default: number;
				};
				shown: {
					type: BooleanConstructor;
					default: boolean;
				};
				previewOf: {
					type: FunctionConstructor;
					default: null;
				};
			}>> & Readonly<{
				onRendered?: ((...args: any[]) => any) | undefined;
			}>, {
				index: number;
				shown: boolean;
				previewOf: Function;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

		function buildTocEntries(items: TocItem[]): TocEntry[];
	}
}

export {};
