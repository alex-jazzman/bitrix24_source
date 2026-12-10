/* eslint-disable */
type PopupCloseHandler = (event: {
	getTarget: () => unknown;
}) => void;

type ActionEvent = unknown;

type CustomCommandEvent = unknown;

type ReactionPickerOptions = {
	target: ReactionPickerTarget;
	priorityReaction?: string | undefined;
	reactions?: string[] | undefined;
	contextAction?: {
		title: string;
		onClick: (reaction: string) => void;
	} | undefined;
};

type ReactionPickerTarget = HTMLElement | {
	top: number;
	left: number;
};

type MainReactionOnboardingGeometry = {
	popoverRect: DOMRect;
	selectorRect: DOMRect;
};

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
	closeIconSize?: (typeof BX.IM.V2.Component.Message.CloseIconSize)[keyof typeof BX.IM.V2.Component.Message.CloseIconSize];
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

type PopupButton = BX.IM.V2.Component.Message.Button | BX.UI.Button;

type PopupLegacyOptions = PopupOptions & Record<string, unknown>;

type PopupAngleOptions = {
	offset?: number;
	position?: 'top' | 'bottom' | 'left' | 'right' | 'hide';
};

type PopupTitleBar = string | Node | {
	content: string | Node;
};

type PopupDraggable = {
	restrict?: boolean;
	element?: HTMLElement;
};

type PopupOverlay = {
	backgroundColor?: string;
	opacity?: number;
	blur?: string;
};

type PopupAnimationOptions = string | boolean | {
	showClassName?: string;
	closeClassName?: string;
	closeAnimationType: string | null | undefined;
};

type ButtonOptions = {
	id?: string;
	text?: string;
	className?: string;
	events?: ButtonEvents;
};

type ButtonEvents = {
	[event: string]: (event: Event) => void;
};

type EmojiOptions = {
	name: ReactionName;
	size: number;
	animation?: EmojiAnimateOptions | undefined;
};

type EmojiAnimateOptions = {
	animate: boolean;
	infinite: boolean | null;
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

declare namespace BX.IM.V2.Component.Message {
	const UploadLimitErrorMessage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>, {
		AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
		ButtonSize: typeof BX.Vue3.Components.ButtonSize;
		TEST_IDS: {
			root: string;
			tariffLink: string;
			retryButton: string;
		};
	}, {
		isRetrying: boolean;
		popupCloseHandler: PopupCloseHandler | null;
	}, {
		message(): BX.Messenger.v2.Model.ImModelMessage;
		batchId(): string;
		infoHelperCode(): string;
		hasTariffLink(): boolean;
		title(): string;
		description(): string;
		retryButtonText(): string;
	}, {
		handleRetry(): Promise<void>;
		handleTariffClick(this: {
			$refs: {
				tariffLink?: Node;
			};
			infoHelperCode: string;
			popupCloseHandler: ((event: {
				getTarget: () => unknown;
			}) => void) | null;
			handleTariffClick: () => void;
			showPopupRaised: (show: () => void) => {
				getPopupContainer: () => HTMLElement;
			} | null;
			bindPopupClose: (initiator: HTMLElement, popup: {
				getPopupContainer: () => HTMLElement;
			}) => void;
			unbindPopupClose: () => void;
		}): void;
		handleTariffKeydown(this: {
			$refs: {
				tariffLink?: Node;
			};
			infoHelperCode: string;
			popupCloseHandler: ((event: {
				getTarget: () => unknown;
			}) => void) | null;
			handleTariffClick: () => void;
			showPopupRaised: (show: () => void) => {
				getPopupContainer: () => HTMLElement;
			} | null;
			bindPopupClose: (initiator: HTMLElement, popup: {
				getPopupContainer: () => HTMLElement;
			}) => void;
			unbindPopupClose: () => void;
		}, event: KeyboardEvent): void;
		showPopupRaised(show: () => void): {
			getPopupContainer: () => HTMLElement;
		} | null;
		bindPopupClose(this: {
			$refs: {
				tariffLink?: Node;
			};
			infoHelperCode: string;
			popupCloseHandler: ((event: {
				getTarget: () => unknown;
			}) => void) | null;
			handleTariffClick: () => void;
			showPopupRaised: (show: () => void) => {
				getPopupContainer: () => HTMLElement;
			} | null;
			bindPopupClose: (initiator: HTMLElement, popup: {
				getPopupContainer: () => HTMLElement;
			}) => void;
			unbindPopupClose: () => void;
		}, initiator: HTMLElement, popup: {
			getPopupContainer: () => HTMLElement;
		}): void;
		unbindPopupClose(this: {
			$refs: {
				tariffLink?: Node;
			};
			infoHelperCode: string;
			popupCloseHandler: ((event: {
				getTarget: () => unknown;
			}) => void) | null;
			handleTariffClick: () => void;
			showPopupRaised: (show: () => void) => {
				getPopupContainer: () => HTMLElement;
			} | null;
			bindPopupClose: (initiator: HTMLElement, popup: {
				getPopupContainer: () => HTMLElement;
			}) => void;
			unbindPopupClose: () => void;
		}): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		BaseMessage: {
			name: string;
			components: {
				ContextMenu: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					dialogId: {
						type: StringConstructor;
						required: true;
					};
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					showContextMenu: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {}, {}, {
					menuTitle(): string;
					messageItem(): BX.Messenger.v2.Model.ImModelMessage;
					canShowContextMenu(): boolean;
					isBulkActionsMode(): boolean;
				}, {
					onMenuClick(event: PointerEvent): void;
					getEmitter(): BX.Event.EventEmitter;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					dialogId: {
						type: StringConstructor;
						required: true;
					};
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					showContextMenu: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					showContextMenu: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				RetryButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					dialogId: {
						type: StringConstructor;
						required: true;
					};
				}>, {
					contextMenu: BX.IM.V2.Component.Message.RetryContextMenu | null;
				}, {}, {
					messageItem(): BX.Messenger.v2.Model.ImModelMessage;
					menuTitle(): string;
				}, {
					onClick(event: MouseEvent): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					dialogId: {
						type: StringConstructor;
						required: true;
					};
				}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				MessageKeyboard: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					item: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					dialogId: {
						type: StringConstructor;
						required: true;
					};
				}>, {}, {}, {
					message(): BX.Messenger.v2.Model.ImModelMessage;
					dialog(): import("im.v2.model").ImModelChat;
					user(): import("im.v2.model").ImModelUser;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "click"[], "click", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					item: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					dialogId: {
						type: StringConstructor;
						required: true;
					};
				}>> & Readonly<{
					onClick?: ((...args: any[]) => any) | undefined;
				}>, {}, {}, {
					Keyboard: {
						props: {
							buttons: {
								type: ArrayConstructor;
								required: boolean;
							};
							dialogId: {
								type: StringConstructor;
								required: boolean;
							};
							messageId: {
								type: (NumberConstructor | StringConstructor)[];
								required: boolean;
							};
						};
						components: {
							KeyboardButton: {
								name: string;
								props: {
									config: {
										type: ObjectConstructor;
										required: boolean;
									};
									keyboardBlocked: {
										type: BooleanConstructor;
										required: boolean;
									};
								};
								emits: string[];
								data(): import("main.core").JsonObject;
								computed: {
									button(): import("im.v2.const").KeyboardButtonConfig;
									commonAttributes(): {
										class: string[];
										style: {
											width?: string;
											backgroundColor?: string;
										};
									};
									buttonClasses(): string[];
									buttonStyles(): {
										width?: string;
										backgroundColor?: string;
									};
									preparedLink(): string;
								};
								methods: {
									onClick(event: PointerEvent): void;
									handleAction(): void;
									handleCustomCommand(): void;
								};
								template: string;
							};
							KeyboardSeparator: {
								name: string;
								data(): import("main.core").JsonObject;
								template: string;
							};
						};
						data(): import("main.core").JsonObject;
						emits: string[];
						watch: {
							buttons(): void;
						};
						computed: {
							ButtonType: () => {
								button: string;
								newLine: string;
							};
							preparedButtons(): import("im.v2.const").KeyboardButtonConfig[];
						};
						methods: {
							onButtonActionClick(event: import("../../../elements/keyboard/src/types/events").ActionEvent): void;
							onButtonCustomCommandClick(event: import("../../../elements/keyboard/src/types/events").CustomCommandEvent): void;
							getActionManager(): BX.IM.V2.Component.Message.ActionManager;
							getBotService(): BX.IM.V2.Component.Message.BotService;
							getEmitter(): BX.Event.EventEmitter;
						};
						template: string;
					};
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				ReactionSelector: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					messageId: {
						type: (NumberConstructor | StringConstructor)[];
						required: true;
					};
				}>, {
					picker: BX.IM.V2.Component.Message.ReactionPicker | null;
					showTimeout: number;
					hideTimeout: number;
				}, {
					mainReactionOnboardingGeometry: MainReactionOnboardingGeometry | null;
				}, {
					message(): BX.Messenger.v2.Model.ImModelMessage;
					dialog(): import("im.v2.model").ImModelChat;
					currentReaction(): string;
					isChatWithBot(): boolean;
					areBotReactionsEnabled(): boolean;
					hasError(): boolean;
					isRealMessage(): boolean;
					canSetReactions(): boolean;
					canSetReactionsByRole(): boolean;
				}, {
					loc(phraseCode: string): string;
					startShowTimer(): void;
					clearShowTimer(): void;
					showSelector(): void;
					setMainReaction(reaction: string): Promise<void>;
					subscribeToSelectorEvents(): void;
					onSelectorSelect(selectEvent: import("main.core.events").BaseEvent): void;
					onSelectorExpand(): void;
					onSelectorHide(): void;
					startHideTimer(): void;
					clearHideTimer(): void;
					onIconClick(): void;
					getEmitter(): BX.Event.EventEmitter;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					messageId: {
						type: (NumberConstructor | StringConstructor)[];
						required: true;
					};
				}>> & Readonly<{}>, {}, {}, {
					MainReactionOnboarding: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						geometry: {
							type: BX.Vue3.PropType<MainReactionOnboardingGeometry | null>;
							default: null;
						};
						messageId: {
							type: (NumberConstructor | StringConstructor)[];
							required: true;
						};
					}>, {}, {
						isClosed: boolean;
						isDisplayConfirmed: boolean;
					}, {
						closeIcon(): string;
						isVisible(): boolean;
						popupId(): string;
						position(): "top" | "bottom";
						width(): number;
						config(): PopupOptions;
					}, {
						confirmDisplay(): Promise<void>;
						close(): void;
						complete(): void;
						loc(phraseCode: string): string;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("mouseEnter" | "mouseLeave")[], "mouseEnter" | "mouseLeave", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						geometry: {
							type: BX.Vue3.PropType<MainReactionOnboardingGeometry | null>;
							default: null;
						};
						messageId: {
							type: (NumberConstructor | StringConstructor)[];
							required: true;
						};
					}>> & Readonly<{
						onMouseEnter?: ((...args: any[]) => any) | undefined;
						onMouseLeave?: ((...args: any[]) => any) | undefined;
					}>, {
						geometry: MainReactionOnboardingGeometry | null;
					}, {}, {
						MessengerPopup: typeof import("../../../elements/popup/src/popup").MessengerPopup;
						BIcon: {
							props: {
								name: {
									type: StringConstructor;
									required: boolean;
									validator(value: string): boolean;
								};
								color: {
									type: StringConstructor;
									required: boolean;
									default: null;
								};
								size: {
									type: NumberConstructor;
									required: boolean;
									default: null;
								};
								hoverable: {
									type: BooleanConstructor;
									default: boolean;
								};
								hoverableAlt: {
									type: BooleanConstructor;
									default: boolean;
								};
								responsive: {
									type: BooleanConstructor;
									default: boolean;
								};
							};
							computed: {
								className(): string[];
								hoverableClassnameModifier(): string;
								responsiveClassnameModifier(): string;
								inlineSize(): string;
								inlineColor(): string;
								inlineStyle(): string;
							};
							template: string;
						};
					}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					Reaction: {
						emits: string[];
						props: {
							name: {
								required: boolean;
								type: StringConstructor;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								required: boolean;
								default: number;
							};
							animate: {
								type: BooleanConstructor;
								required: boolean;
								default: boolean;
							};
							infiniteAnimate: {
								type: BooleanConstructor;
								required: boolean;
								default: boolean;
							};
						};
						data(): {
							reaction: BX.IM.V2.Component.Message.Reaction | null;
						};
						watch: {
							animate(newValue: any): void;
							infiniteAnimate(newValue: any): void;
							size(newSize: any): void;
						};
						mounted(): void;
						unmounted(): void;
						methods: {
							playAnimation(): void;
							pauseAnimation(): void;
						};
						template: string;
					};
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			};
			props: {
				item: {
					type: ObjectConstructor;
					required: boolean;
				};
				dialogId: {
					type: StringConstructor;
					required: boolean;
				};
				withBackground: {
					type: BooleanConstructor;
					default: boolean;
				};
				withContextMenu: {
					type: BooleanConstructor;
					default: boolean;
				};
				withReactions: {
					type: BooleanConstructor;
					default: boolean;
				};
				withRetryButton: {
					type: BooleanConstructor;
					default: boolean;
				};
				afterMessageWidthLimit: {
					type: BooleanConstructor;
					default: boolean;
				};
				withError: {
					type: BooleanConstructor;
					default: boolean;
				};
			};
			computed: {
				dialog(): import("im.v2.model").ImModelChat;
				message(): BX.Messenger.v2.Model.ImModelMessage;
				isSystemMessage(): boolean;
				isSelfMessage(): boolean;
				isOpponentMessage(): boolean;
				isChannelPost(): boolean;
				isBulkActionsMode(): boolean;
				isMessageSelected(): boolean;
				showMessageAngle(): boolean;
				containerClasses(): {
					[className: string]: boolean;
				};
				shouldForceBackground(): boolean;
				bodyClasses(): {
					[className: string]: boolean;
				};
				isTransparentBackground(): boolean;
				showRetryButton(): boolean;
				showContextMenu(): boolean;
				canOpenContextMenu(): boolean;
				hasError(): boolean;
				hasSendError(): boolean;
			};
			methods: {
				onContainerClick(event: PointerEvent): void;
				openContextMenu(event: PointerEvent & {
					target: HTMLElement;
				}): void;
				onMessageMouseUp(message: BX.Messenger.v2.Model.ImModelMessage, event: MouseEvent): Promise<void>;
				hasSelectedText(): boolean;
				getEmitter(): BX.Event.EventEmitter;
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
		RichLoc: typeof BX.UI.Vue3.Components.RichLoc;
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
		UiButton: import("ui.vue3").BitrixVueComponentProps | {
			button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	class RetryContextMenu extends BX.Messenger.v2.Lib.BaseMenu {
		context: BX.Messenger.v2.Model.ImModelMessage & {
			dialogId: string;
		};
		constructor();
		getMenuItems(): BX.UI.System.MenuItemOptions[] | null[];
		getRetryItem(): BX.UI.System.MenuItemOptions | null;
		getDeleteItem(): BX.UI.System.MenuItemOptions | null | undefined;
	}

	class ActionManager {
		constructor(payload: {
			dialogId: string;
			context: BX.Messenger.v2.Const.ApplicationContext;
		});
		handleAction(event: ActionEvent): void;
	}

	class BotService {
		constructor(params: {
			messageId: string | number;
			dialogId: string;
		});
		sendCommand(event: CustomCommandEvent): void;
	}

	class ReactionPicker extends BX.Event.EventEmitter {
		static "__#private@#rowSize": number;
		static "__#private@#minHeight": number;
		static "__#private@#offsetBetweenTargetElement": number;
		/**
		 * `aria-expanded` is only honoured on an element whose role supports it, and an element no
		 * keyboard can reach is not a control to report a state of. The public contract takes any
		 * element - an owner may hang the picker on a plain div - and on one of those the states are
		 * left unwritten rather than written where nothing reads them.
		 */
		static "__#private@#menuStateTargetSelector": string;
		constructor(options: ReactionPickerOptions);
		show(options?: {
			focus?: boolean;
		}): void;
		focus(): void;
		hide(): void;
		/**
		 * Tears the picker down at once, for an owner that goes away without hiding it first: the
		 * popover of an orphaned picker keeps its focus trap, and a trap left behind takes over the
		 * Tab navigation of the whole page.
		 */
		destroy(): void;
		isShown(): boolean;
		adjustPosition(): void;
		getPopoverRect(): DOMRect | null;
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
	 * @namespace {BX.Main.Popup}
	 */
	const CloseIconSize: Readonly<{
		LARGE: "large";
		SMALL: "small";
	}>;

	class Reaction extends BX.Event.EventEmitter {
		static "__#private@#LottieInstance": null;
		constructor(options?: EmojiOptions);
		render(): HTMLElement;
		/**
		 * @deprecated used only for a vue component
		 */
		renderOnNode(node: HTMLElement): void;
		setSize(size: number): void;
		setInfiniteAnimate(value: boolean): void;
		playAnimation(): void;
		pauseAnimation(): void;
		destroy(): void;
	}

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
