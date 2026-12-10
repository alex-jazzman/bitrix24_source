/* eslint-disable */
type IssueBlock = {
	key: string;
	kind: string;
	issues: BX.Disk.DockedUploaderInternal.QueueIssue[];
};

type ChipOptions = {
	size?: string | undefined;
	design?: string | undefined;
	icon?: string | undefined;
	iconColor?: string | undefined;
	iconBackground?: string | undefined;
	image?: ChipImage | undefined;
	text?: string | undefined;
	rounded?: boolean | undefined;
	collapsed?: boolean | undefined;
	withClear?: boolean | undefined;
	dropdown?: boolean | undefined;
	dropdownActive?: boolean | undefined;
	lock?: boolean | undefined;
	compact?: boolean | undefined;
	trimmable?: boolean | undefined;
	onClick?: Function | undefined;
	onClear?: Function | undefined;
};

type ChipImage = unknown;

type PopupOptions = {
	id?: string;
	bindElement?: PopupTarget;
	bindOptions?: PopupTargetOptions;
	offsetTop?: number;
	offsetLeft?: number;
	content?: string | Element | Node;
	closeByEsc?: boolean;
	blockBackgroundEsc?: boolean;
	buttons?: PopupButton[];
	className?: string;
	width?: number;
	height?: number;
	minWidth?: number;
	minHeight?: number;
	maxWidth?: number;
	maxHeight?: number;
	resizable?: boolean;
	padding?: number;
	contentPadding?: number;
	borderRadius?: string;
	contentBorderRadius?: string;
	background?: string;
	cacheable?: boolean;
	contentBackground?: string;
	animation?: PopupAnimationOptions;
	closeIcon?: boolean | Record<string, string | number>;
	closeIconSize?: (typeof BX.Disk.DockedUploaderInternal.Component.CloseIconSize)[keyof typeof BX.Disk.DockedUploaderInternal.Component.CloseIconSize];
	autoHide?: boolean;
	autoHideHandler?: (event: MouseEvent) => boolean;
	zIndexOptions?: BX.ZIndexComponentOptions;
	toFrontOnShow?: boolean;
	events?: {
		[eventName: string]: (event: BX.Event.BaseEvent) => void;
	};
	titleBar?: PopupTitleBar;
	angle?: boolean | {
		offset: number;
		position?: 'top' | 'bottom' | 'left' | 'right';
	};
	overlay?: boolean | PopupOverlay;
	contentColor?: string;
	draggable?: boolean | PopupDraggable;
	darkMode?: boolean;
	fixed?: boolean;
	designSystemContext?: string;
	compatibleMode?: boolean;
	bindOnResize?: boolean;
	targetContainer?: HTMLElement;
	disableScroll?: boolean;
	isScrollBlock?: boolean;
	focusTrap?: boolean | BX.UI.Accessibility.FocusTrapOptions;
	ariaLabel?: string;
	ariaLabelledBy?: string;
	ariaDescribedBy?: string;
	role?: string;
	noAllPaddings?: boolean;
	contentNoPaddings?: boolean;
};

type PopupTarget = Element | {
	left: number;
	top: number;
} | null | MouseEvent;

type PopupTargetOptions = {
	forceBindPosition?: boolean;
	forceLeft?: boolean;
	forceTop?: boolean;
	position?: 'top' | 'bottom';
};

type PopupButton = BX.Disk.DockedUploaderInternal.Component.Button | BX.UI.Button;

type ButtonOptions = {
	id?: string;
	text?: string;
	className?: string;
	events?: ButtonEvents;
};

type ButtonEvents = {
	[event: string]: (event: Event) => void;
};

type PopupAnimationOptions = string | boolean | {
	showClassName?: string;
	closeClassName?: string;
	closeAnimationType: string | null | undefined;
};

type PopupTitleBar = string | Node | {
	content: string | Node;
};

type PopupOverlay = {
	backgroundColor?: string;
	opacity?: number;
	blur?: string;
};

type PopupDraggable = {
	restrict?: boolean;
	element?: HTMLElement;
};

type PopupLegacyOptions = PopupOptions & Record<string, unknown>;

type PopupAngleOptions = {
	offset?: number;
	position?: 'top' | 'bottom' | 'left' | 'right' | 'hide';
};

type BaseButtonOptions = unknown;

type ButtonCounterOptions = unknown;

type ButtonCounterOptions = {
	color: string | null;
	style: CounterStyle | null;
	value: number | null;
	maxValue: number | null;
	useSymbolPercent?: boolean | undefined;
};

type ButtonOptions = unknown;

type SystemMenuOptions = unknown;

type BizProcValidationError = {
	paramId: string;
	message: string;
};

declare namespace BX.Disk.DockedUploaderInternal.Component {
	/**
	 * The single stack of attention blocks of the widget (MD-07..MD-10), between the summary
	 * progress and the list of queue sections.
	 *
	 * The blocks are ordered by importance (KIND_RANK): the stop for space first, then the
	 * failure, then the process parameters; blocks of one kind keep the order of their queues.
	 *
	 * Only ONE block is live - the first, most important of them; the rest are represented by up
	 * to two purely decorative layers peeking out from under it. The user works the stack down:
	 * a block whose reason is gone disappears and the next one takes its place, which is why the
	 * layers carry no content and no gesture of their own (nothing to click there, per the layout).
	 *
	 * Every block names its queue with the caption of that queue's section - with one block on
	 * screen at a time, that caption is the only thing tying it to a section.
	 */
	const IssueStack: BX.Vue3.DefineComponent<{}, {}, {}, {
		issues(): BX.Disk.DockedUploaderInternal.QueueIssue[];
		blocks(): IssueBlock[];
		activeBlock(): IssueBlock | null;
		active(): BX.Disk.DockedUploaderInternal.QueueIssue | null;
		activeQueues(): BX.Disk.DockedUploaderInternal.QueueView[];
		queueChips(): BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
		layerCount(): number;
		isBizProcIssue(): boolean;
		bizProcMode(): string;
		innerClass(): string;
		caption(): string;
		isCaptionForReader(): boolean;
		activeQueueId(): string;
		queueList: () => BX.Disk.DockedUploaderInternal.QueueView[];
		queuesNeedingBizProcParams: () => Set<string>;
		queuesWaitingForBizProcParams: () => Set<string>;
		queuesWithActiveBizProcParams: () => Set<string>;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("collectBizProc" | "changeBizProc")[], "collectBizProc" | "changeBizProc", BX.Vue3.PublicProps, Readonly<{}> & Readonly<{
		onCollectBizProc?: ((...args: any[]) => any) | undefined;
		onChangeBizProc?: ((...args: any[]) => any) | undefined;
	}>, {}, {}, {
		StatusBanner: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			queue: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView>;
				required: true;
			};
			queues: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView[]>;
				default: () => never[];
			};
			queueChips: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
				default: () => never[];
			};
			meta: {
				type: StringConstructor;
				default: string;
			};
			metaForReader: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
		}, {}, {
			presentation(): {
				tone: string;
				illustration: string;
				titleKey: string;
				textKey: string;
			} | null;
			textKey(): string;
			showDetails(): boolean;
			showRetryAll(): boolean;
			showResume(): boolean;
			blockQueues(): BX.Disk.DockedUploaderInternal.QueueView[];
			hasActions(): boolean;
		}, {
			onDetails(): void;
			onRetryAll(): void;
			onResume(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			queue: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView>;
				required: true;
			};
			queues: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView[]>;
				default: () => never[];
			};
			queueChips: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
				default: () => never[];
			};
			meta: {
				type: StringConstructor;
				default: string;
			};
			metaForReader: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			meta: string;
			queues: BX.Disk.DockedUploaderInternal.QueueView[];
			queueChips: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
			metaForReader: boolean;
		}, {}, {
			IssueCard: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				nodePrefix: {
					type: StringConstructor;
					required: true;
				};
				illustration: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				meta: {
					type: StringConstructor;
					default: string;
				};
				queueChips: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
					default: () => never[];
				};
				metaForReader: {
					type: BooleanConstructor;
					default: boolean;
				};
				tone: {
					type: BX.Vue3.PropType<"alert" | "neutral">;
					default: string;
				};
			}>, {
				ART_SIZE: number;
				overflow: {
					observer: ResizeObserver | null;
					observedHost: HTMLElement | null;
					width: number;
					visibleCount: number;
					more: BX.Disk.DockedUploaderInternal.Component.Chip | null;
					popup: BX.Disk.DockedUploaderInternal.Component.Popup | null;
					closeTimer: ReturnType<typeof setTimeout> | null;
				};
			}, {}, {
				rootClass(): string;
			}, {
				destroyQueueChips(): void;
				renderQueueChips(): void;
				renderChip(item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): HTMLElement;
				markChipCaption(node: HTMLElement, marked: boolean): void;
				setChipHidden(node: HTMLElement, hidden: boolean): void;
				layoutQueueChips(): void;
				renderMoreChip(count: number): HTMLElement;
				removeMoreChip(): void;
				handleMoreBlur(): void;
				handleMoreKeydown(event: KeyboardEvent): void;
				openMorePopup(): void;
				scheduleMorePopupClose(): void;
				cancelMorePopupClose(): void;
				closeMorePopup(): void;
				destroyMorePopup(): void;
				observeChips(host: HTMLElement | null): void;
				drawCaptionArrow(text: HTMLElement, item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): void;
				renderChipAvatar(item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): HTMLElement;
				nodeId(suffix: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				nodePrefix: {
					type: StringConstructor;
					required: true;
				};
				illustration: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				meta: {
					type: StringConstructor;
					default: string;
				};
				queueChips: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
					default: () => never[];
				};
				metaForReader: {
					type: BooleanConstructor;
					default: boolean;
				};
				tone: {
					type: BX.Vue3.PropType<"alert" | "neutral">;
					default: string;
				};
			}>> & Readonly<{}>, {
				text: string;
				meta: string;
				queueChips: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
				metaForReader: boolean;
				tone: "alert" | "neutral";
			}, {}, {
				UiIllustration: {
					name: string;
					props: {
						name: {
							type: StringConstructor;
							required: boolean;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
						};
						ariaLabel: {
							type: StringConstructor;
							default: string;
						};
					};
					template: string;
				};
				HeadlineXs: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): any[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
				TextSm: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): string[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
				TextXs: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): string[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
			TextSm: {
				extends: {
					name: string;
					inheritAttrs: boolean;
					props: {
						size: {
							type: StringConstructor;
							required: boolean;
							validator: (value: any) => boolean;
						};
						accent: {
							type: BooleanConstructor;
							default: boolean;
						};
						tag: {
							type: StringConstructor;
							default: string;
						};
						align: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						transform: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						wrap: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						className: {
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
							default: null;
						};
					};
					computed: {
						classes(): string[];
					};
					template: string;
				};
				props: {
					size: {
						default: string;
					};
				};
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		BizProcBanner: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			errors: {
				type: BX.Vue3.PropType<BizProcValidationError[]>;
				default: () => never[];
			};
			mode: {
				type: BX.Vue3.PropType<"fill" | "change">;
				default: string;
			};
			meta: {
				type: StringConstructor;
				default: string;
			};
			queueChips: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
				default: () => never[];
			};
			metaForReader: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
		}, {
			collecting: boolean;
		}, {
			isChange(): boolean;
			illustration(): string;
			tone(): string;
			titleKey(): string;
			textKey(): string;
			buttonTextKey(): string;
			buttonTestId(): string;
			hasErrors(): boolean;
		}, {
			handleCollect(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("change" | "collect")[], "change" | "collect", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			errors: {
				type: BX.Vue3.PropType<BizProcValidationError[]>;
				default: () => never[];
			};
			mode: {
				type: BX.Vue3.PropType<"fill" | "change">;
				default: string;
			};
			meta: {
				type: StringConstructor;
				default: string;
			};
			queueChips: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
				default: () => never[];
			};
			metaForReader: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onChange?: ((...args: any[]) => any) | undefined;
			onCollect?: ((...args: any[]) => any) | undefined;
		}>, {
			meta: string;
			errors: BizProcValidationError[];
			mode: "fill" | "change";
			queueChips: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
			metaForReader: boolean;
		}, {}, {
			IssueCard: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				nodePrefix: {
					type: StringConstructor;
					required: true;
				};
				illustration: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				meta: {
					type: StringConstructor;
					default: string;
				};
				queueChips: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
					default: () => never[];
				};
				metaForReader: {
					type: BooleanConstructor;
					default: boolean;
				};
				tone: {
					type: BX.Vue3.PropType<"alert" | "neutral">;
					default: string;
				};
			}>, {
				ART_SIZE: number;
				overflow: {
					observer: ResizeObserver | null;
					observedHost: HTMLElement | null;
					width: number;
					visibleCount: number;
					more: BX.Disk.DockedUploaderInternal.Component.Chip | null;
					popup: BX.Disk.DockedUploaderInternal.Component.Popup | null;
					closeTimer: ReturnType<typeof setTimeout> | null;
				};
			}, {}, {
				rootClass(): string;
			}, {
				destroyQueueChips(): void;
				renderQueueChips(): void;
				renderChip(item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): HTMLElement;
				markChipCaption(node: HTMLElement, marked: boolean): void;
				setChipHidden(node: HTMLElement, hidden: boolean): void;
				layoutQueueChips(): void;
				renderMoreChip(count: number): HTMLElement;
				removeMoreChip(): void;
				handleMoreBlur(): void;
				handleMoreKeydown(event: KeyboardEvent): void;
				openMorePopup(): void;
				scheduleMorePopupClose(): void;
				cancelMorePopupClose(): void;
				closeMorePopup(): void;
				destroyMorePopup(): void;
				observeChips(host: HTMLElement | null): void;
				drawCaptionArrow(text: HTMLElement, item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): void;
				renderChipAvatar(item: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip): HTMLElement;
				nodeId(suffix: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				nodePrefix: {
					type: StringConstructor;
					required: true;
				};
				illustration: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				meta: {
					type: StringConstructor;
					default: string;
				};
				queueChips: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[]>;
					default: () => never[];
				};
				metaForReader: {
					type: BooleanConstructor;
					default: boolean;
				};
				tone: {
					type: BX.Vue3.PropType<"alert" | "neutral">;
					default: string;
				};
			}>> & Readonly<{}>, {
				text: string;
				meta: string;
				queueChips: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
				metaForReader: boolean;
				tone: "alert" | "neutral";
			}, {}, {
				UiIllustration: {
					name: string;
					props: {
						name: {
							type: StringConstructor;
							required: boolean;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
						};
						ariaLabel: {
							type: StringConstructor;
							default: string;
						};
					};
					template: string;
				};
				HeadlineXs: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): any[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
				TextSm: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): string[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
				TextXs: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: any) => boolean;
							};
							accent: {
								type: BooleanConstructor;
								default: boolean;
							};
							tag: {
								type: StringConstructor;
								default: string;
							};
							align: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: any) => boolean;
							};
							className: {
								type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(): string[];
						};
						template: string;
					};
					props: {
						size: {
							default: string;
						};
					};
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
			TextXs: {
				extends: {
					name: string;
					inheritAttrs: boolean;
					props: {
						size: {
							type: StringConstructor;
							required: boolean;
							validator: (value: any) => boolean;
						};
						accent: {
							type: BooleanConstructor;
							default: boolean;
						};
						tag: {
							type: StringConstructor;
							default: string;
						};
						align: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						transform: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						wrap: {
							type: StringConstructor;
							default: null;
							validator: (value: any) => boolean;
						};
						className: {
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
							default: null;
						};
					};
					computed: {
						classes(): string[];
					};
					template: string;
				};
				props: {
					size: {
						default: string;
					};
				};
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * @namespace {BX.UI}
	 */
	class AirButtonStyle {
		static FILLED: string;
		static FILLED_WHITE: string;
		static FILLED_BITRIX_GPT: string;
		static TINTED: string;
		static TINTED_ALERT: string;
		static TINTED_BITRIX_GPT: string;
		static OUTLINE_ACCENT_1: string;
		static OUTLINE_ACCENT_2: string;
		static OUTLINE: string;
		static OUTLINE_NO_ACCENT: string;
		static OUTLINE_BITRIX_GPT: string;
		static PLAIN_ACCENT: string;
		static PLAIN: string;
		static PLAIN_NO_ACCENT: string;
		static SELECTION: string;
		static FILLED_COPILOT: string;
		static FILLED_SUCCESS: string;
		static FILLED_ALERT: string;
		static FILLED_BOOST: string;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonSize {
		static EXTRA_LARGE: string;
		static LARGE: string;
		static MEDIUM: string;
		static SMALL: string;
		static EXTRA_SMALL: string;
		static EXTRA_EXTRA_SMALL: string;
	}

	class Chip {
		static "__#private@#instances": WeakMap<HTMLElement, Chip>;
		static getByNode(node: HTMLElement): Chip | null;
		constructor(options?: ChipOptions);
		render(): HTMLElement;
		getWrapper(): HTMLElement | null;
		setSize(size: string): void;
		getSize(): string;
		setDesign(design: string): void;
		getDesign(): string;
		setIcon(icon: string | null): void;
		getIcon(): string | null;
		setIconColor(color: string | null): void;
		getIconColor(): string | null;
		setIconBackground(background: string | null): void;
		getIconBackground(): string | null;
		setImage(image: ChipImage | null): void;
		getImage(): ChipImage | null;
		setText(text: string): void;
		getText(): string;
		setRounded(rounded: boolean): void;
		isRounded(): boolean;
		setCollapsed(collapsed: boolean): void;
		isCollapsed(): boolean;
		setWithClear(withClear: boolean): void;
		isWithClear(): boolean;
		setDropdown(dropdown: boolean): void;
		isDropdown(): boolean;
		setDropdownActive(active: boolean): void;
		isDropdownActive(): boolean;
		setLock(lock: boolean): void;
		isLock(): boolean;
		setCompact(compact?: boolean): void;
		isCompact(): boolean;
		setTrimmable(trimmable: boolean): void;
		isTrimmable(): boolean;
		setOnClick(callback: Function | null): void;
		setOnClear(callback: Function | null): void;
		destroy(): void;
	}

	/**
	 * @memberof BX.Main
	 */
	class Popup extends BX.Event.EventEmitter {
		private static options;
		private static fullscreenStatus;
		private static defaultOptions;
		static setOptions(options: Record<string, string | number>): void;
		static getOption(option: string, defaultValue?: string | number | null): string | number | null | undefined;
		private readonly compatibleMode;
		private params;
		private uniquePopupId;
		private buttons;
		private offsetTop;
		private offsetLeft;
		private firstShow;
		private bordersWidth;
		private bindElementPos;
		private bindElement;
		private closeIcon;
		private resizeIcon;
		private angle;
		private angleArrowElement;
		private overlay;
		private overlayTimeout;
		private titleBar;
		private bindOptions;
		private autoHide;
		private disableScroll;
		private autoHideHandler;
		private isAutoHideBound;
		private closeByEsc;
		private blockBackgroundEsc;
		private isCloseByEscBound;
		private toFrontOnShow;
		private cacheable;
		private destroyed;
		private fixed;
		private width;
		private height;
		private minWidth;
		private minHeight;
		private maxWidth;
		private maxHeight;
		private padding;
		private contentPadding;
		private background;
		private contentBackground;
		private borderRadius;
		private contentBorderRadius;
		private targetContainer;
		private dragOptions;
		private dragged;
		private dragPageX;
		private dragPageY;
		private animationShowClassName;
		private animationCloseClassName;
		private designSystemContext;
		private contentContainer;
		private popupContainer;
		private zIndexComponent;
		private buttonsContainer;
		private resizeContentPos;
		private resizeContentOffset;
		/**
		 * Modern signature: a single options object.
		 */
		constructor(options?: PopupOptions);
		/**
		 * Legacy positional signature `(id, bindElement, params)`. Kept for backward
		 * compatibility: enables compatible mode unless `params.compatibleMode === false`.
		 * `params` is an extensible options bag and may carry legacy keys that are not
		 * part of {@link PopupOptions}.
		 */
		constructor(id: string | null, bindElement?: PopupTarget, params?: PopupLegacyOptions);
		private initializeState;
		subscribeFromOptions(events: {
			[eventName: string]: Function;
		}): void;
		getId(): string;
		isCompatibleMode(): boolean;
		setContent(content: string | Element | Node | undefined): void;
		setButtons(buttons: PopupButton[] | undefined): void;
		getButtons(): PopupButton[];
		getButton(id: string): PopupButton | null;
		setBindElement(bindElement: PopupTarget | undefined): void;
		private getBindElementPos;
		/**
		 * @internal
		 */
		getPositionRelativeToTarget(element: HTMLElement): DOMRect;
		getWindowSize(): {
			innerWidth: number;
			innerHeight: number;
		};
		getWindowScroll(): {
			scrollLeft: number;
			scrollTop: number;
		};
		setAngle(params: PopupAngleOptions | boolean): void;
		private removeAngle;
		private createAngle;
		private setAnglePosition;
		private setAngleOffset;
		private setVerticalAngleOffset;
		private setSideAngleOffset;
		private calculateAngleOffset;
		getWidth(): number | null;
		setWidth(width: number | null | false | undefined): void;
		getHeight(): number | null;
		setHeight(height: number | null | false | undefined): void;
		getMinWidth(): number | null;
		setMinWidth(width: number | null | false | undefined): void;
		getMinHeight(): number | null;
		setMinHeight(height: number | null | false | undefined): void;
		getMaxWidth(): number | null;
		setMaxWidth(width: number | null | false | undefined): void;
		getMaxHeight(): number | null;
		setMaxHeight(height: number | null | false | undefined): void;
		private setWidthProperty;
		private setHeightProperty;
		setPadding(padding: number | null | undefined): void;
		getPadding(): number | null;
		setContentPadding(padding: number | null | undefined): void;
		getContentPadding(): number | null;
		setBorderRadius(radius: string | null | undefined): void;
		getBorderRadius(): string | null;
		setContentBorderRadius(radius: string | null | undefined): void;
		getContentBorderRadius(): string | null;
		setContentColor(color: string | null): void;
		setBackground(background: string | null | undefined): void;
		getBackground(): string | null;
		setContentBackground(background: string | null | undefined): void;
		getContentBackground(): string | null;
		isDestroyed(): boolean;
		setCacheable(cacheable: boolean | undefined): void;
		isCacheable(): boolean;
		static shouldUseFocusTrapByDefault(): boolean;
		getFocusTrap(): BX.UI.Accessibility.FocusTrap | null;
		setToFrontOnShow(flag: boolean | undefined): void;
		shouldFrontOnShow(): boolean;
		setFixed(flag: boolean | undefined): void;
		isFixed(): boolean;
		setResizeMode(mode: boolean | {
			minWidth?: number;
			minHeight?: number;
		} | undefined): void;
		getDesignSystemContext(): string;
		setDesignSystemContext(context: string | undefined): void;
		setTargetContainer(targetContainer: HTMLElement | undefined): void;
		getTargetContainer(): HTMLElement;
		isTargetDocumentBody(): boolean;
		getPopupContainer(): HTMLElement;
		getContentContainer(): HTMLElement;
		getResizableContainer(): HTMLElement;
		getTitleContainer(): HTMLElement;
		private onTitleMouseDown;
		private handleResizeMouseDown;
		private handleResize;
		isTopAngle(): boolean;
		isBottomAngle(): boolean;
		isTopOrBottomAngle(): boolean;
		private getAngleHeight;
		setOffset(params: {
			offsetTop?: number;
			offsetLeft?: number;
		}): void;
		setTitleBar(params: PopupTitleBar | undefined): void;
		setDraggable(draggable: PopupDraggable | boolean | undefined): void;
		setClosingByEsc(enable: boolean): void;
		private bindClosingByEsc;
		private unbindClosingByEsc;
		setAutoHide(enable: boolean): void;
		private bindAutoHide;
		private unbindAutoHide;
		private handleAutoHide;
		/** CRM consumers replace it at runtime. */
		private _tryCloseByEvent;
		private tryCloseByEvent;
		private handleOverlayClick;
		setOverlay(params: PopupOverlay | boolean | undefined): void;
		isModal(): boolean;
		hasOverlay(): boolean;
		removeOverlay(): void;
		hideOverlay(): void;
		showOverlay(): void;
		resizeOverlay(): void;
		getZindex(): number;
		getZIndexComponent(): BX.ZIndexComponent;
		setDisableScroll(flag: boolean): void;
		show(): void;
		close(): void;
		bringToFront(): void;
		toggle(): void;
		private bindAnimationEnd;
		private animateOpening;
		private animateClosing;
		setAnimation(options: PopupAnimationOptions | undefined): void;
		isShown(): boolean;
		shouldBlockBackgroundEsc(): boolean;
		destroy(): void;
		adjustPosition(bindOptions?: PopupTargetOptions): void;
		private hasUnchangedBindPosition;
		private updateBindElementPosition;
		private calculatePopupLeft;
		private calculatePopupTop;
		private calculatePopupTopFromAbove;
		private calculatePopupTopFromBelow;
		enterFullScreen(): void;
		private handleFullScreen;
		private handleCloseIconClick;
		private handleContainerClick;
		private handleDocumentKeyUp;
		private handleResizeWindow;
		private handleMove;
		private handleDocumentMouseMove;
		private handleDocumentMouseUp;
	}

	/**
	 * @memberOf BX.Main.Popup
	 * @deprecated use BX.UI.Button
	 */
	class Button {
		popupWindow: Popup | null;
		params: ButtonOptions;
		text: string;
		id: string;
		className: string;
		events: ButtonEvents;
		contextEvents: ButtonEvents;
		buttonNode: HTMLElement;
		constructor(params: ButtonOptions);
		render(): Element;
		getId(): string;
		getContainer(): Element;
		getName(): string;
		setName(name: string): void;
		setClassName(className: string): void;
		addClassName(className: string): void;
		removeClassName(className: string): void;
	}

	/**
	 * @namespace {BX.Main.Popup}
	 */
	const CloseIconSize: Readonly<{
		LARGE: "large";
		SMALL: "small";
	}>;

	/**
	 * @namespace {BX.UI}
	 */
	class Button extends BaseButton {
		static BASE_CLASS: string;
		static Size: typeof ButtonSize;
		static Color: typeof ButtonColor;
		static State: typeof ButtonState;
		static Icon: typeof ButtonIcon;
		static Tag: typeof ButtonTag;
		static Style: typeof ButtonStyle;
		static AirStyle: typeof AirButtonStyle;
		constructor(options: ButtonOptions);
		isDependOnTheme: any;
		size: any;
		color: any;
		icon: any;
		state: any;
		id: string | null;
		context: any;
		menuWindow: Object | null;
		/**
		 * @protected
		 */
		protected handleMenuClick(event: MouseEvent): void;
		setText(text: string): this;
		setProps(props: {
			[propertyName: string]: string;
		}): this;
		setDataSet(props: {
			[propertyName: string]: string;
		}): this;
		setSize(size: ButtonSize | null): this;
		getSize(): ButtonSize | null;
		setColor(color: ButtonColor | null): this;
		getColor(): ButtonColor | null;
		setIcon(icon: string | null, iconPosition?: "right" | "left"): this;
		setCollapsedIcon(icon: ButtonIcon | null): this;
		getIcon(): ButtonIcon | null;
		setState(state: ButtonState | null): this;
		getState(): ButtonState | null;
		setNoCaps(noCaps?: boolean): this;
		isNoCaps(): boolean;
		setRound(round?: boolean): this;
		isRound(): boolean;
		setDependOnTheme(dependOnTheme?: boolean): this;
		setDropdown(dropdown?: boolean): this;
		isDropdown(): boolean;
		setCollapsed(collapsed?: boolean): this;
		isCollapsed(): boolean;
		setLeftCorners(withLeftCorners?: boolean): this;
		setRightCorners(withRightCorners?: boolean): this;
		/**
		 * @protected
		 */
		protected setMenu(options: BX.Main.MenuOptions): this;
		/**
		 * Sets a menu rendered by the ui.system.menu extension instead of the main.popup one.
		 * Passing false removes it, while the PHP setter takes null for that. The arrow is a caller's
		 * concern here, unlike the PHP setter, which keeps it in sync itself.
		 */
		setSystemMenu(options: SystemMenuOptions | false): this;
		/**
		 * Returns the menu instance, which is created on the first opening: the ui.system.menu class
		 * is available at runtime only. A menu that has never been opened gives null, unlike
		 * getMenuWindow(), which has its instance right after setMenu().
		 */
		getSystemMenu(): Object | null;
		/**
		 * Unlike getSystemMenu(), tells a kind of the set menu apart even before its first opening.
		 */
		hasSystemMenu(): boolean;
		getMenuBindElement(): HTMLElement;
		getMenuClickElement(): HTMLElement;
		/**
		 * @protected
		 */
		protected handleMenuShow(): void;
		/**
		 * @protected
		 */
		protected handleMenuClose(): void;
		getMenuWindow(): BX.Main.Menu | null;
		setId(id: string | null): this;
		getId(): string | null;
		setActive(active?: boolean): this;
		isActive(): boolean;
		setHovered(hovered?: boolean): this;
		isHover(): boolean;
		setDisabled(disabled?: boolean): this;
		setWaiting(waiting?: boolean): this;
		isWaiting(): boolean;
		setClocking(clocking?: boolean): this;
		isClocking(): boolean;
		/**
		 * @protected
		 */
		protected setProperty(property: string, value?: any, enumeration: Object): this;
		setContext(context: any): this;
		getContext(): any;
		setWide(isWide: boolean): this;
		isWide(): boolean;
		setStyle(style: string): void;
		getStyle(): string;
		setLeftCounter(options: BX.UI.ButtonCounterOptions | null): this;
		setRightCounter(options: BX.UI.ButtonCounterOptions | null): this;
		/**
		 * @protected
		 */
		protected prepareCounterOptions(options: BX.UI.ButtonCounterOptions | null): BX.UI.ButtonCounterOptions | null;
		startShimmer(): void;
		stopShimmer(): void;
	}

	class BaseButton {
		constructor(options: BaseButtonOptions);
		options: Object & BaseButtonOptions;
		/**
		 * 'buttonNode', 'textNode' and counterNode options use only in ButtonManager.createFromNode
		 */
		button: any;
		textNode: any;
		counterNode: any;
		text: string;
		counter: string | number | null;
		events: {};
		link: string;
		maxWidth: number | null;
		tag: ButtonTag | undefined;
		baseClass: string;
		disabled: boolean;
		/**
		 * @protected
		 */
		protected init(): void;
		setAirDesign(use: boolean): void;
		hasAirDesign(): boolean;
		/**
		 * @protected
		 */
		protected getDefaultOptions(): Object;
		render(): HTMLElement;
		renderTo(node: HTMLElement): HTMLElement;
		getContainer(): HTMLElement;
		/**
		 * @protected
		 */
		protected getBaseClass(): string;
		setText(text: string): this;
		getTextContainer(): HTMLElement;
		getText(): string;
		/**
		 * Use for buttons with air option
		 * Use only to create or delete a counter. Update counter value via getLeftCounter() method.
		 *
		 * @param options Object | null Object for creating. null for deleting.
		 */
		setLeftCounter(options: ButtonCounterOptions | null): this;
		/**
		 * Use for buttons with air option
		 * Use only to create or delete a counter. Update counter value via getRightCounter() method.
		 *
		 * @param options Object | null Object for creating. null for deleting.
		 */
		setRightCounter(options: ButtonCounterOptions | null): this;
		getLeftCounter(): ButtonCounter;
		getRightCounter(): ButtonCounter;
		/**
		 * use for old buttons (without useAirTheme option)
		 */
		setCounter(counter: number | string): this;
		getCounter(): number | string | null;
		setLink(link: string): this;
		getLink(): string;
		setMaxWidth(maxWidth: number): this;
		getMaxWidth(): number | null;
		getTag(): ButtonTag;
		setProps(props: {
			[propertyName: string]: string;
		}): this;
		getProps(): {
			[property: string]: string;
		};
		setDataSet(props: {
			[propertyName: string]: string;
		}): this;
		getDataSet(): DOMStringMap;
		addClass(className: string): this;
		removeClass(className: string): this;
		setDisabled(disabled?: boolean): this;
		isDisabled(): boolean;
		isInputType(): boolean;
		bindEvents(events: {
			[event: string]: (button: this, event: MouseEvent) => {};
		}): this;
		unbindEvents(events: string[]): this;
		bindEvent(eventName: string, fn: (button: this, event: MouseEvent) => {}): this;
		unbindEvent(eventName: string): this;
		/**
		 * @protected
		 */
		protected isEnumValue(value: any, enumeration: Object): boolean;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonTag {
		static BUTTON: number;
		static LINK: number;
		static SUBMIT: number;
		static INPUT: number;
		static DIV: number;
		static SPAN: number;
	}

	class ButtonCounter {
		constructor(options: ButtonCounterOptions);
		render(): HTMLElement;
		getValue(): number;
		setValue(value: number): void;
		setColor(color: string): void;
		setStyle(style: BX.UI.CounterStyle): void;
		validateOptions(options: ButtonCounterOptions): void;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonColor {
		static DANGER: string;
		static DANGER_DARK: string;
		static DANGER_LIGHT: string;
		static SUCCESS: string;
		static SUCCESS_DARK: string;
		static SUCCESS_LIGHT: string;
		static PRIMARY_DARK: string;
		static PRIMARY: string;
		static SECONDARY: string;
		static SECONDARY_LIGHT: string;
		static WARNING_LIGHT: string;
		static LINK: string;
		static LIGHT: string;
		static LIGHT_BORDER: string;
		static AI: string;
		static BASE_LIGHT: string;
		static COLLAB: string;
		static PRIMARY_BORDER: string;
		static CURTAIN_PRIMARY: string;
		static CURTAIN_WARNING: string;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonState {
		static HOVER: string;
		static ACTIVE: string;
		static DISABLED: string;
		static CLOCKING: string;
		static WAITING: string;
		static AI_WAITING: string;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonIcon {
		static UNFOLLOW: string;
		static FOLLOW: string;
		static ADD: string;
		static ADD_M: string;
		static STOP: string;
		static START: string;
		static PAUSE: string;
		static ADD_FOLDER: string;
		static SETTING: string;
		static TASK: string;
		static INFO: string;
		static SEARCH: string;
		static PRINT: string;
		static LIST: string;
		static BUSINESS: string;
		static BUSINESS_CONFIRM: string;
		static BUSINESS_WARNING: string;
		static CAMERA: string;
		static PHONE_UP: string;
		static PHONE_DOWN: string;
		static PHONE_CALL: string;
		static BACK: string;
		static REMOVE: string;
		static DOWNLOAD: string;
		static DOTS: string;
		static DONE: string;
		static CANCEL: string;
		static DISK: string;
		static LOCK: string;
		static MAIL: string;
		static CHAT: string;
		static PAGE: string;
		static CLOUD: string;
		static EDIT: string;
		static SHARE: string;
		static ANGLE_UP: string;
		static ANGLE_DOWN: string;
		static EYE_OPENED: string;
		static EYE_CLOSED: string;
		static ALERT: string;
		static FAIL: string;
		static SUCCESS: string;
		static PLAN: string;
		static TARIFF: string;
		static BATTERY: string;
		static NO_BATTERY: string;
		static HALF_BATTERY: string;
		static LOW_BATTERY: string;
		static CRIT_BATTERY: string;
		static DEMO: string;
		static ROBOTS: string;
		static NOTE: string;
		static SCRIPT: string;
		static PRINT2: string;
		static FUNNEL: string;
		static FORWARD: string;
		static COPY: string;
		static AI: string;
		static BUSINESS_NEW: string;
		static OUTLINE_ADD: string;
		static HELP: string;
		static CHECK: string;
		static CHEVRON_LEFT_S: string;
		static CHEVRON_RIGHT_S: string;
		static REFRESH: string;
		static APPS: string;
		static IMAGE: string;
		static CITY: string;
		static TWO_PERSONS: string;
		static COPILOT: string;
		static RELOAD: string;
		static WORKFLOW: string;
		static PERSON: string;
		static WORKFLOW_STOP: string;
		static MARKET: string;
		static KEY: string;
		static MAIL_PLUS: string;
		static FUNNEL_FILTER: string;
		static CALENDAR_WITH_SLOTS: string;
		static CHATS: string;
		static CALENDAR_WITH_CHECKS: string;
		static EXCLAMATION: string;
		static VIBECODE: string;
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonStyle {
		static NO_CAPS: string;
		static ROUND: string;
		static DROPDOWN: string;
		static COLLAPSED: string;
		static DEPEND_ON_THEME: string;
	}
}
