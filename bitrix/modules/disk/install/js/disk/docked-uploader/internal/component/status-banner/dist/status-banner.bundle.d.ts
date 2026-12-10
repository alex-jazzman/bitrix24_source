/* eslint-disable */
type BannerPresentation = {
	tone: string;
	illustration: string;
	titleKey: string;
	textKey: string;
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

declare namespace BX.Disk.DockedUploaderInternal.Component {
	/**
	 * Queue-level status block (P3.T2 / P6.T2 / P9.T4): a stop for space or a retriable-error
	 * state, read strictly from the DTO - queue displayStatus / quotaScenario / availableActions -
	 * never by decoding errorCode or by recomposing what the server composed. The fork itself
	 * lives in the model beside the predicate the section header paints itself with, so the two
	 * cannot disagree about the state of one queue.
	 *
	 * It is rendered as the active card of the single stack of attention blocks, which names the
	 * queue it belongs to with the `meta` caption (the block no longer stands inside its section).
	 *
	 * The commercial part belongs to an external module: the tariff path offers a details link
	 * that opens the limit popup by the queue infoHelperCode, and the widget never renders a
	 * buy-plan or enable-demo control of its own (AC-030/031/053). Retry-all delegates to the
	 * queue-actions use-case and stays scoped to the queues of the block (AC-075).
	 *
	 * One block stands for every queue in the same trouble: `queue` is the first of them and
	 * decides the kind, `queues` lists them all, and the ways out act on each of them.
	 */
	const StatusBanner: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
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
		AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
		ButtonSize: typeof BX.Vue3.Components.ButtonSize;
	}, {}, {
		presentation(): BannerPresentation | null;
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
		}, {}, {
			rootClass(): string;
		}, {
			destroyQueueChips(): void;
			renderQueueChips(): void;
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
	class ButtonSize {
		static EXTRA_LARGE: string;
		static LARGE: string;
		static MEDIUM: string;
		static SMALL: string;
		static EXTRA_SMALL: string;
		static EXTRA_EXTRA_SMALL: string;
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
}
