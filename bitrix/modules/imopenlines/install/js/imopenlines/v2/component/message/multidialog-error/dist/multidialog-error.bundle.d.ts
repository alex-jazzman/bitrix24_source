/* eslint-disable */
type MultiDialogErrorItem = BX.Messenger.v2.Model.ImModelMessage & {
	componentParams: {
		messageId?: number;
		sessionStarted?: boolean;
	};
};

type JsonObject = Record<string, JsonValue>;

type JsonValue = string | number | boolean | {
	[x: string]: JsonValue;
} | Array<JsonValue>;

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
	closeIconSize?: (typeof BX.OpenLines.v2.Component.Message.CloseIconSize)[keyof typeof BX.OpenLines.v2.Component.Message.CloseIconSize];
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

type PopupButton = BX.OpenLines.v2.Component.Message.Button | BX.UI.Button;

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

type ReactionItem = {
	id: number;
	messageId: number;
	userId: number;
	reaction: string;
	dateReaction: string;
};

type ImModelMessage<K> = unknown<K>;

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

declare namespace BX.OpenLines.v2.Component.Message {
	const MultiDialogErrorMessage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<MultiDialogErrorItem>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>, {}, {
		isSessionRequested: boolean;
		isSessionStartedLocally: boolean;
	}, {
		ButtonSize: () => typeof BX.Vue3.Components.ButtonSize;
		AirButtonStyle: () => typeof BX.Vue3.Components.AirButtonStyle;
		sourceMessageId(): number;
		errorMessageId(): number;
		isSessionStarted(): boolean;
		isSystemMessage(): boolean;
		needShowButton(): boolean;
	}, {
		handleStartSession(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<MultiDialogErrorItem>;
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
					messageHasError(): boolean;
					canShowContextMenu(): boolean;
					isBulkActionsMode(): boolean;
				}, {
					onMenuClick(event: PointerEvent): void;
					getEmitter(): import("../../../../../../../../../main/install/js/main/core/events/src/events").EventEmitter;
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
					contextMenu: BX.OpenLines.v2.Component.Message.RetryContextMenu | null;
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
								data(): JsonObject;
								computed: {
									button(): import("../../../../../../../../../im/install/js/im/v2/const/src/keyboard").KeyboardButtonConfig;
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
								data(): JsonObject;
								template: string;
							};
						};
						data(): JsonObject;
						emits: string[];
						watch: {
							buttons(): void;
						};
						computed: {
							ButtonType: () => {
								button: string;
								newLine: string;
							};
							preparedButtons(): import("../../../../../../../../../im/install/js/im/v2/const/src/keyboard").KeyboardButtonConfig[];
						};
						methods: {
							onButtonActionClick(event: import("../../../../../../../../../im/install/js/im/v2/component/elements/keyboard/src/types/events").ActionEvent): void;
							onButtonCustomCommandClick(event: import("../../../../../../../../../im/install/js/im/v2/component/elements/keyboard/src/types/events").CustomCommandEvent): void;
							getActionManager(): BX.OpenLines.v2.Component.Message.ActionManager;
							getBotService(): BX.OpenLines.v2.Component.Message.BotService;
							getEmitter(): import("../../../../../../../../../main/install/js/main/core/events/src/events").EventEmitter;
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
					picker: BX.OpenLines.v2.Component.Message.ReactionPicker | null;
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
					onSelectorSelect(selectEvent: import("../../../../../../../../../main/install/js/main/core/events/src/events").BaseEvent): void;
					onSelectorExpand(): void;
					onSelectorHide(): void;
					startHideTimer(): void;
					clearHideTimer(): void;
					onIconClick(): void;
					getEmitter(): import("../../../../../../../../../main/install/js/main/core/events/src/events").EventEmitter;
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
					}, {
						closeIcon(): string;
						isVisible(): boolean;
						popupId(): string;
						position(): "top" | "bottom";
						width(): number;
						config(): PopupOptions;
					}, {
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
						MessengerPopup: typeof import("../../../../../../../../../im/install/js/im/v2/component/elements/popup/src/popup").MessengerPopup;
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
							reaction: BX.OpenLines.v2.Component.Message.Reaction | null;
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
			};
			methods: {
				onContainerClick(event: PointerEvent): void;
				openContextMenu(event: PointerEvent & {
					target: HTMLElement;
				}): void;
				onMessageMouseUp(message: BX.Messenger.v2.Model.ImModelMessage, event: MouseEvent): Promise<void>;
				hasSelectedText(): boolean;
				getEmitter(): import("../../../../../../../../../main/install/js/main/core/events/src/events").EventEmitter;
			};
			template: string;
		};
		DefaultMessageContent: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withMessageStatus: {
				type: BooleanConstructor;
				default: boolean;
			};
			withText: {
				type: BooleanConstructor;
				default: boolean;
			};
			withAttach: {
				type: BooleanConstructor;
				default: boolean;
			};
			withReply: {
				type: BooleanConstructor;
				default: boolean;
			};
			withBuilder: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {}, {
			message(): BX.Messenger.v2.Model.ImModelMessage;
			isReply(): boolean;
			formattedText(): string;
			canSetReactions(): boolean;
			isForward(): boolean;
			hasBuilderBlocks(): boolean;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withMessageStatus: {
				type: BooleanConstructor;
				default: boolean;
			};
			withText: {
				type: BooleanConstructor;
				default: boolean;
			};
			withAttach: {
				type: BooleanConstructor;
				default: boolean;
			};
			withReply: {
				type: BooleanConstructor;
				default: boolean;
			};
			withBuilder: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			withMessageStatus: boolean;
			withText: boolean;
			withAttach: boolean;
			withReply: boolean;
			withBuilder: boolean;
		}, {}, {
			MessageStatus: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				isOverlay: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				message(): BX.Messenger.v2.Model.ImModelMessage;
				formattedDate(): string;
				isSelfMessage(): boolean;
				messageStatus(): $Values<BX.OpenLines.v2.Component.Message.OwnMessageStatus>;
			}, {
				loc(phraseCode: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				isOverlay: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				isOverlay: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			MessageAttach: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				dialogId: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {}, {
				dialog(): import("im.v2.model").ImModelChat;
				user(): import("im.v2.model").ImModelUser;
				dialogColor(): string;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				dialogId: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {
				Attach: {
					name: string;
					components: {
						AttachDelimiter: {
							name: string;
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachDelimiterConfig;
								styles(): Object;
							};
							template: string;
						};
						AttachFile: {
							name: string;
							components: {
								AttachFileItem: {
									name: string;
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
									};
									computed: {
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachFileItemConfig;
										fileName(): string | null;
										fileSize(): number | null;
										link(): string;
										fileShortName(): string;
										formattedFileSize(): string;
										iconClasses(): string[];
										fileIcon(): string;
									};
									methods: {
										openLink(): void;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachFileConfig;
							};
							template: string;
						};
						AttachGrid: {
							name: string;
							components: {
								AttachGridItem: {
									name: string;
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
									};
									computed: {
										DisplayType: () => {
											block: string;
											line: string;
											row: string;
										};
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachGridItemConfig;
										display(): $Values<{
											block: string;
											line: string;
											row: string;
										}>;
										width(): string;
										value(): string;
										colorToken(): string;
										name(): string;
										link(): string;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachGridConfig;
							};
							template: string;
						};
						AttachHtml: {
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachHtmlConfig;
								html(): string;
							};
							template: string;
						};
						AttachImage: {
							name: string;
							components: {
								AttachImageItem: {
									name: string;
									directives: {
										lazyload: {
											beforeMount(element: any, bindings: any): void;
											updated(element: any): void;
											unmounted(element: any): void;
										};
									};
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
									};
									computed: {
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageItemConfig;
										width(): number;
										height(): number;
										link(): string;
										name(): string;
										preview(): string;
										source(): string;
										imageSize(): JsonObject;
										hasWidth(): boolean;
									};
									methods: {
										open(): void;
										lazyLoadCallback(event: {
											element: HTMLElement;
											state: string;
										}): void;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageConfig;
							};
							template: string;
						};
						AttachLink: {
							name: string;
							components: {
								AttachLinkItem: {
									name: string;
									components: {
										AttachImage: {
											name: string;
											components: {
												AttachImageItem: {
													name: string;
													directives: {
														lazyload: {
															beforeMount(element: any, bindings: any): void;
															updated(element: any): void;
															unmounted(element: any): void;
														};
													};
													props: {
														config: {
															type: ObjectConstructor;
															default: () => void;
														};
													};
													computed: {
														internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageItemConfig;
														width(): number;
														height(): number;
														link(): string;
														name(): string;
														preview(): string;
														source(): string;
														imageSize(): JsonObject;
														hasWidth(): boolean;
													};
													methods: {
														open(): void;
														lazyLoadCallback(event: {
															element: HTMLElement;
															state: string;
														}): void;
													};
													template: string;
												};
											};
											props: {
												config: {
													type: ObjectConstructor;
													default: () => void;
												};
											};
											computed: {
												internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageConfig;
											};
											template: string;
										};
									};
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
									};
									computed: {
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachLinkItemConfig;
										link(): string;
										name(): string;
										description(): string;
										html(): string;
										preview(): string;
										imageConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageConfig;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachLinkConfig;
							};
							template: string;
						};
						AttachMessage: {
							name: string;
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachMessageConfig;
								message(): string;
							};
							template: string;
						};
						AttachRich: {
							components: {
								AttachRichItem: {
									name: string;
									components: {
										AttachImage: {
											name: string;
											components: {
												AttachImageItem: {
													name: string;
													directives: {
														lazyload: {
															beforeMount(element: any, bindings: any): void;
															updated(element: any): void;
															unmounted(element: any): void;
														};
													};
													props: {
														config: {
															type: ObjectConstructor;
															default: () => void;
														};
													};
													computed: {
														internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageItemConfig;
														width(): number;
														height(): number;
														link(): string;
														name(): string;
														preview(): string;
														source(): string;
														imageSize(): JsonObject;
														hasWidth(): boolean;
													};
													methods: {
														open(): void;
														lazyLoadCallback(event: {
															element: HTMLElement;
															state: string;
														}): void;
													};
													template: string;
												};
											};
											props: {
												config: {
													type: ObjectConstructor;
													default: () => void;
												};
											};
											computed: {
												internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageConfig;
											};
											template: string;
										};
									};
									inject: string[];
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
										attachId: {
											type: StringConstructor;
											required: boolean;
										};
									};
									computed: {
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachRichItemConfig;
										link(): string;
										name(): string;
										description(): string;
										html(): string;
										preview(): string;
										previewSize(): {
											width: number;
											height: number;
										};
										imageConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachImageConfig;
										canShowDeleteIcon(): boolean;
										deleteRichLinkTitle(): string;
										imageStyles(): {
											width: string;
											height: string;
										} | {
											width?: undefined;
											height?: undefined;
										};
									};
									methods: {
										openLink(): void;
										deleteRichLink(): void;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
								attachId: {
									type: StringConstructor;
									required: boolean;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachRichConfig;
							};
							template: string;
						};
						AttachUser: {
							name: string;
							components: {
								AttachUserItem: {
									name: string;
									directives: {
										lazyload: {
											beforeMount(element: any, bindings: any): void;
											updated(element: any): void;
											unmounted(element: any): void;
										};
									};
									props: {
										config: {
											type: ObjectConstructor;
											default: () => void;
										};
									};
									computed: {
										internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachUserItemConfig;
										name(): string;
										avatar(): string;
										avatarType(): string;
										link(): string;
										avatarTypeClass(): string[] | string;
									};
									template: string;
								};
							};
							props: {
								config: {
									type: ObjectConstructor;
									default: () => void;
								};
							};
							computed: {
								internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachUserConfig;
							};
							template: string;
						};
					};
					props: {
						config: {
							type: ObjectConstructor;
							default: () => void;
						};
					};
					computed: {
						internalConfig(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachConfig;
						blocks(): import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachConfigBlock[];
						colorToken(): string;
					};
					methods: {
						getComponentForBlock(block: import("../../../../../../../../../im/install/js/im/v2/const/src/attach").AttachConfigBlock): import("ui.vue3").BitrixVueComponentProps | "";
					};
					template: string;
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			ReactionList: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				messageId: {
					type: (NumberConstructor | StringConstructor)[];
					required: true;
				};
			}>, {
				reactionService: BX.OpenLines.v2.Component.Message.ReactionService | null;
			}, {
				reactionsToAnimate: Set<string>;
			}, {
				message(): BX.Messenger.v2.Model.ImModelMessage;
				dialog(): import("im.v2.model").ImModelChat;
				reactionsData(): import("im.v2.model").ImModelReactions;
				reactionCounters(): {
					[key: string]: number;
				};
				ownReactions(): Set<string>;
				reactionListToShow(): string[];
				needToShowReactionsContainer(): boolean;
				isChannel(): boolean;
				showAvatars(): boolean;
			}, {
				onReactionClick(reaction: string): void;
				onPickerReactionSelected(event: import("../../../../../../../../../main/install/js/main/core/events/src/events").BaseEvent<{
					messageId: number;
					reaction: string;
				}>): Promise<void>;
				getReactionUsers(reaction: string): number[];
				getReactionService(): BX.OpenLines.v2.Component.Message.ReactionService;
				getEmitter(): import("../../../../../../../../../main/install/js/main/core/events/src/events").EventEmitter;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				messageId: {
					type: (NumberConstructor | StringConstructor)[];
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {
				ReactionItem: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					messageId: {
						type: (NumberConstructor | StringConstructor)[];
						required: true;
					};
					type: {
						type: StringConstructor;
						required: true;
					};
					counter: {
						type: NumberConstructor;
						required: true;
					};
					users: {
						type: BX.Vue3.PropType<number[]>;
						required: true;
					};
					selected: {
						type: BooleanConstructor;
						required: true;
					};
					animate: {
						type: BooleanConstructor;
						required: true;
					};
					showAvatars: {
						type: BooleanConstructor;
						required: false;
						default: boolean;
					};
				}>, {
					showUsersTimeout: number;
				}, {
					showAdditionalUsers: boolean;
				}, {
					REACTION_SIZE: () => 16;
					needToShowUsers(): boolean;
					preparedUsers(): number[];
				}, {
					startShowUsersTimer(): void;
					clearShowUsersTimer(): void;
					onClick(): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "animationFinish")[], "click" | "animationFinish", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					messageId: {
						type: (NumberConstructor | StringConstructor)[];
						required: true;
					};
					type: {
						type: StringConstructor;
						required: true;
					};
					counter: {
						type: NumberConstructor;
						required: true;
					};
					users: {
						type: BX.Vue3.PropType<number[]>;
						required: true;
					};
					selected: {
						type: BooleanConstructor;
						required: true;
					};
					animate: {
						type: BooleanConstructor;
						required: true;
					};
					showAvatars: {
						type: BooleanConstructor;
						required: false;
						default: boolean;
					};
				}>> & Readonly<{
					onClick?: ((...args: any[]) => any) | undefined;
					onAnimationFinish?: ((...args: any[]) => any) | undefined;
				}>, {
					showAvatars: boolean;
				}, {}, {
					ReactionUser: BX.OpenLines.v2.Component.Message.ReactionUser;
					AdditionalUsers: BX.OpenLines.v2.Component.Message.AdditionalUsers;
					Reaction: typeof import("../../../../../../../../../ui/install/js/ui/reaction/item/src/vue").Reaction;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			Reply: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				dialogId: {
					type: StringConstructor;
					required: true;
				};
				replyId: {
					type: NumberConstructor;
					required: true;
				};
				isForward: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {
				isExpanded: boolean;
				isExpandable: boolean;
			}, {
				dialog(): import("im.v2.model").ImModelChat;
				replyMessage(): BX.Messenger.v2.Model.ImModelMessage | null | undefined;
				replyMessageChat(): import("im.v2.model").ImModelChat | null | undefined;
				replyAuthor(): import("im.v2.model").ImModelUser | null | undefined;
				replyTitle(): string;
				messageFiles(): import("im.v2.model").ImModelFile[];
				messageFile(): import("im.v2.model").ImModelFile | null | undefined;
				isImage(): boolean;
				isVideo(): boolean;
				isVideoNote(): boolean;
				isFile(): boolean;
				isAudio(): boolean;
				isSticker(): boolean;
				stickerImageUri(): string | null;
				galleryCount(): number;
				galleryThumbnails(): import("im.v2.model").ImModelFile[];
				galleryRemainingCount(): number;
				galleryStackModifier(): string;
				isGallery(): boolean;
				showGalleryStack(): boolean;
				mediaCountText(): string;
				showIcon(): boolean;
				truncatedFileName(): string;
				iconClass(): string;
				fileSize(): string;
				isMessageDeleted(): boolean;
				replyText(): string;
				isQuoteFromTheSameChat(): boolean;
				replyContext(): string;
				canShowReply(): boolean;
				isActiveQuote(): boolean;
				quoteClasses(): Record<string, boolean>;
				toggleLabel(): string;
				isUnavailable(): boolean;
				hasOriginal(): boolean;
				isDeleted(): boolean;
				showMediaPreview(): boolean;
				showVideoNoteTypeLabel(): boolean;
				previewText(): string;
			}, {
				toggleExpanded(): void;
				updateToggleAvailability(): Promise<void>;
				hasSelectedText(): boolean;
				hasPreview(file: import("im.v2.model").ImModelFile): boolean;
				onQuoteClick(event: MouseEvent): void;
				onNavigateToOriginal(): void;
				onQuoteKeydown(event: KeyboardEvent): void;
				loc(phraseCode: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				dialogId: {
					type: StringConstructor;
					required: true;
				};
				replyId: {
					type: NumberConstructor;
					required: true;
				};
				isForward: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				isForward: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			TextContent: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				text: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				text: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			BuilderContent: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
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
				messageBlocks(): Array<{
					id: string;
					type: string;
					text: string;
				}>;
				hasBlocks(): boolean;
				maxWidthStyles(): {
					maxWidth?: string;
				};
			}, {
				getComponentNameByType(type: string): BX.Vue3.Component | string;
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
				SourceListButton: typeof import("im.v2.component.message.elements").SourceListButton;
				CardBlock: BX.OpenLines.v2.Component.Message.CardBlock;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		UiButton: import("ui.vue3").BitrixVueComponentProps | {
			button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	class EventEmitter {
		[key: symbol]: any;
		static GLOBAL_TARGET: {
			GLOBAL_TARGET: string;
		};
		static DEFAULT_MAX_LISTENERS: number;
		/** @private */
		static sequenceValue: number;
		constructor(...args: any[]);
		/**
		 * Makes a target observable
		 * @param {object} target
		 * @param {string} namespace
		 */
		static makeObservable(target: any, namespace: string): void;
		setEventNamespace(namespace: any): void;
		getEventNamespace(): string | null;
		/**
		 * Subscribes listener on specified global event
		 * @param {object} target
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 * @param {object} options
		 */
		static subscribe(target: any, eventName: any, listener?: any, options?: any): void;
		/**
		 * Subscribes a listener on a specified event
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 * @return {this}
		 */
		subscribe(eventName: string, listener: (event: BaseEvent) => void): this;
		/**
		 *
		 * @param {object} options
		 * @param {object} [aliases]
		 * @param {boolean} [compatMode=false]
		 */
		subscribeFromOptions(options: {
			[eventName: string]: Function;
		} | Array<{
			[eventName: string]: Function;
		}>, aliases?: {
			[alias: string]: {
				eventName: string;
				namespace: string;
			};
		}, compatMode?: boolean): void;
		/**
		 * Subscribes a listener that is called at
		 * most once for a specified event.
		 * @param {object} target
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 */
		static subscribeOnce(target: any, eventName: any, listener?: any): void;
		/**
		 * Subscribes a listener that is called at most once for a specified event.
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 * @return {this}
		 */
		subscribeOnce(eventName: string, listener: (event: BaseEvent) => void): this;
		/**
		 * Unsubscribes an event listener
		 * @param {object} target
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 * @param options
		 */
		static unsubscribe(target: any, eventName: any, listener?: any, options?: any): void;
		/**
		 * Unsubscribes an event listener
		 * @param {string} eventName
		 * @param {Function<BaseEvent>} listener
		 * @return {this}
		 */
		unsubscribe(eventName: string, listener: (event: BaseEvent) => void): this;
		/**
		 * Unsubscribes all event listeners
		 * @param {object} target
		 * @param {string} eventName
		 * @param options
		 */
		static unsubscribeAll(target: any, eventName?: any, options?: any): void;
		/**
		 * Unsubscribes all event listeners
		 * @param {string} [eventName]
		 */
		unsubscribeAll(eventName?: string): void;
		/**
		 *
		 * @param {object} target
		 * @param {string} eventName
		 * @param {BaseEvent | any} event
		 * @param {object} options
		 * @returns {Array}
		 */
		static emit(target: any, eventName?: any, event?: any, options?: any): Array<any>;
		/**
		 * Emits specified event with specified event object
		 * @param {string} eventName
		 * @param {BaseEvent | any} event
		 * @return {this}
		 */
		emit(eventName: string, event?: BaseEvent | {
			[key: string]: any;
		}): this;
		/**
		 * Emits global event and returns a promise that is resolved when
		 * all promise returned from event handlers are resolved,
		 * or rejected when at least one of the returned promise is rejected.
		 * Importantly. You can return any value from synchronous handlers, not just promise
		 * @param {object} target
		 * @param {string} eventName
		 * @param {BaseEvent | any} event
		 * @return {Promise<Array>}
		 */
		static emitAsync(target: any, eventName?: any, event?: any): Promise<Array<any>>;
		/**
		 * Emits event and returns a promise that is resolved when
		 * all promise returned from event handlers are resolved,
		 * or rejected when at least one of the returned promise is rejected.
		 * Importantly. You can return any value from synchronous handlers, not just promise
		 * @param {string} eventName
		 * @param {BaseEvent|any} event
		 * @return {Promise<Array>}
		 */
		emitAsync(eventName: string, event?: BaseEvent | {
			[key: string]: any;
		}): Promise<Array<any>>;
		/**
		 * @private
		 * @param {object} target
		 * @param {string} eventName
		 * @param {BaseEvent|any} event
		 * @returns {BaseEvent}
		 */
		static prepareEvent(target: any, eventName: string, event?: BaseEvent | {
			[key: string]: any;
		}): BaseEvent;
		/**
		 * @private
		 * @returns {number}
		 */
		static getNextSequenceValue(): number;
		/**
		 * Sets max global events listeners count
		 * Event.EventEmitter.setMaxListeners(10) - sets the default value for all events (global target)
		 * Event.EventEmitter.setMaxListeners("onClose", 10) - sets the value for onClose event (global target)
		 * Event.EventEmitter.setMaxListeners(obj, 10) - sets the default value for all events (obj target)
		 * Event.EventEmitter.setMaxListeners(obj, "onClose", 10); - sets the value for onClose event (obj target)
		 * @return {void}
		 * @param args
		 */
		static setMaxListeners(...args: any[]): void;
		/**
		 * Sets max events listeners count
		 * this.setMaxListeners(10) - sets the default value for all events
		 * this.setMaxListeners("onClose", 10) sets the value for onClose event
		 * @return {this}
		 * @param args
		 */
		setMaxListeners(...args: any[]): this;
		/**
		 * Returns max event listeners count
		 * @param {object} target
		 * @param {string} [eventName]
		 * @returns {number}
		 */
		static getMaxListeners(target: any, eventName?: string): number;
		/**
		 * Returns max event listeners count
		 * @param {string} [eventName]
		 * @returns {number}
		 */
		getMaxListeners(eventName?: string): number;
		/**
		 * Adds or subtracts max listeners count
		 * Event.EventEmitter.addMaxListeners() - adds one max listener for all events of global target
		 * Event.EventEmitter.addMaxListeners(3) - adds three max listeners for all events of global target
		 * Event.EventEmitter.addMaxListeners(-1) - subtracts one max listener for all events of global target
		 * Event.EventEmitter.addMaxListeners('onClose') - adds one max listener for onClose event of global target
		 * Event.EventEmitter.addMaxListeners('onClose', 2) - adds two max listeners for onClose event of global target
		 * Event.EventEmitter.addMaxListeners('onClose', -1) - subtracts one max listener for onClose event of global target
		 *
		 * Event.EventEmitter.addMaxListeners(obj) - adds one max listener for all events of 'obj' target
		 * Event.EventEmitter.addMaxListeners(obj, 3) - adds three max listeners for all events of 'obj' target
		 * Event.EventEmitter.addMaxListeners(obj, -1) - subtracts one max listener for all events of 'obj' target
		 * Event.EventEmitter.addMaxListeners(obj, 'onClose') - adds one max listener for onClose event of 'obj' target
		 * Event.EventEmitter.addMaxListeners(obj, 'onClose', 2) - adds two max listeners for onClose event of 'obj' target
		 * Event.EventEmitter.addMaxListeners(obj, 'onClose', -1) - subtracts one max listener
		 *   for onClose event of 'obj' target
		 * @param args
		 * @returns {number}
		 */
		static addMaxListeners(...args: any[]): number;
		/**
		 * Increases max listeners count
		 *
		 * Event.EventEmitter.incrementMaxListeners() - adds one max listener for all events of global target
		 * Event.EventEmitter.incrementMaxListeners(3) - adds three max listeners for all events of global target
		 * Event.EventEmitter.incrementMaxListeners('onClose') - adds one max listener for onClose event of global target
		 * Event.EventEmitter.incrementMaxListeners('onClose', 2) - adds two max listeners for onClose event of global target
		 *
		 * Event.EventEmitter.incrementMaxListeners(obj) - adds one max listener for all events of 'obj' target
		 * Event.EventEmitter.incrementMaxListeners(obj, 3) - adds three max listeners for all events of 'obj' target
		 * Event.EventEmitter.incrementMaxListeners(obj, 'onClose') - adds one max listener for onClose event of 'obj' target
		 * Event.EventEmitter.incrementMaxListeners(obj, 'onClose', 2) - adds two max listeners
		 *   for onClose event of 'obj' target
		 */
		static incrementMaxListeners(...args: any[]): number;
		/**
		 * Increases max listeners count
		 * this.incrementMaxListeners() - adds one max listener for all events
		 * this.incrementMaxListeners(3) - adds three max listeners for all events
		 * this.incrementMaxListeners('onClose') - adds one max listener for onClose event
		 * this.incrementMaxListeners('onClose', 2) - adds two max listeners for onClose event
		 */
		incrementMaxListeners(...args: any[]): number;
		/**
		 * Decreases max listeners count
		 *
		 * Event.EventEmitter.decrementMaxListeners() - subtracts one max listener for all events of global target
		 * Event.EventEmitter.decrementMaxListeners(3) - subtracts three max listeners for all events of global target
		 * Event.EventEmitter.decrementMaxListeners('onClose') - subtracts one max listener for onClose event of global target
		 * Event.EventEmitter.decrementMaxListeners('onClose', 2) - subtracts two max listeners
		 *   for onClose event of global target
		 *
		 * Event.EventEmitter.decrementMaxListeners(obj) - subtracts one max listener
		 *   for all events of 'obj' target
		 * Event.EventEmitter.decrementMaxListeners(obj, 3) - subtracts three max listeners
		 *   for all events of 'obj' target
		 * Event.EventEmitter.decrementMaxListeners(obj, 'onClose') - subtracts one max listener
		 *   for onClose event of 'obj' target
		 * Event.EventEmitter.decrementMaxListeners(obj, 'onClose', 2) - subtracts two max listeners
		 *   for onClose event of 'obj' target
		 */
		static decrementMaxListeners(...args: any[]): number;
		/**
		 * Increases max listeners count
		 * this.decrementMaxListeners() - subtracts one max listener for all events
		 * this.decrementMaxListeners(3) - subtracts three max listeners for all events
		 * this.decrementMaxListeners('onClose') - subtracts one max listener for onClose event
		 * this.decrementMaxListeners('onClose', 2) - subtracts two max listeners for onClose event
		 */
		decrementMaxListeners(...args: any[]): number;
		/**
		 * @private
		 * @param {Array} args
		 * @returns Array
		 */
		static destructMaxListenersArgs(...args: any[]): any[];
		/**
		 * Gets listeners list for a specified event
		 * @param {object} target
		 * @param {string} eventName
		 */
		static getListeners(target: any, eventName?: any): Map<any, any>;
		/**
		 * Gets listeners list for specified event
		 * @param {string} eventName
		 */
		getListeners(eventName: string): Map<any, any>;
		/**
		 * Returns a full event name with namespace
		 * @param {string} eventName
		 * @returns {string}
		 */
		getFullEventName(eventName: string): string;
		/**
		 * Registers aliases (old event names for BX.onCustomEvent)
		 * @param aliases
		 */
		static registerAliases(aliases: any): void;
		/**
		 * @private
		 * @param aliases
		 */
		static normalizeAliases(aliases: any): Record<string, any>;
		/**
		 * @private
		 */
		static mergeEventAliases(aliases: Record<string, any>): void;
		/**
		 * Returns true if the target is an instance of Event.EventEmitter
		 * @param {object} target
		 * @returns {boolean}
		 */
		static isEventEmitter(target: any): boolean;
		/**
		 * @private
		 * @param {string} eventName
		 * @returns {string}
		 */
		static normalizeEventName(eventName: string): string;
		/**
		 * @private
		 */
		static normalizeListener(listener: any): Function;
		/**
		 * @private
		 * @param eventName
		 * @param target
		 * @param useGlobalNaming
		 * @returns {string}
		 */
		static resolveEventName(eventName: string, target: any, useGlobalNaming?: boolean): string;
		/**
		 * @private
		 * @param {string} namespace
		 * @param {string} eventName
		 * @returns {string}
		 */
		static makeFullEventName(namespace: string | null, eventName: string): string;
	}

	/**
	 * Implements base event object interface
	 */
	class BaseEvent<DataType = any> {
		type: string;
		data: DataType | null;
		target: any;
		compatData: Array<any> | null;
		defaultPrevented: boolean;
		immediatePropagationStopped: boolean;
		errors: Array<BaseError>;
		constructor(options?: {
			data?: any;
			compatData?: Array<any>;
		});
		static create(options: any): BaseEvent;
		/**
		 * Returns the name of the event
		 * @returns {string}
		 */
		getType(): string;
		/**
		 *
		 * @param {string} type
		 */
		setType(type: string): this;
		/**
		 * Returns an event data
		 */
		getData(): DataType | null;
		/**
		 * Sets an event data
		 * @param data
		 */
		setData(data: any): this;
		/**
		 * Returns arguments for BX.addCustomEvent handlers (deprecated).
		 * @returns {array | null}
		 */
		getCompatData(): Array<any> | null;
		/**
		 * Sets arguments for BX.addCustomEvent handlers (deprecated)
		 * @param data
		 */
		setCompatData(data: any): this;
		/**
		 * Sets a event target
		 * @param target
		 */
		setTarget(target: any): this;
		/**
		 * Returns a event target
		 */
		getTarget(): any;
		/**
		 * Returns an array of event errors
		 * @returns {[]}
		 */
		getErrors(): Array<BaseError>;
		/**
		 * Adds an error of the event.
		 * Event listeners can prevent emitter's default action and set the reason of this behavior.
		 * @param error
		 */
		setError(error: BaseError): void;
		/**
		 * Prevents default action
		 */
		preventDefault(): void;
		/**
		 * Checks that is default action prevented
		 * @return {boolean}
		 */
		isDefaultPrevented(): boolean;
		/**
		 * Stops event immediate propagation
		 */
		stopImmediatePropagation(): void;
		/**
		 * Checks that is immediate propagation stopped
		 * @return {boolean}
		 */
		isImmediatePropagationStopped(): boolean;
	}

	/**
	 * @memberOf BX
	 */
	class BaseError {
		[isError]: boolean;
		message: string;
		code: string | null;
		customData: unknown;
		constructor(message?: string, code?: string, customData?: unknown);
		/**
		 * Returns a brief description of the error
		 * @returns {string}
		 */
		getMessage(): string;
		/**
		 * Sets a message of the error
		 * @param {string} message
		 * @returns {this}
		 */
		setMessage(message?: string): this;
		/**
		 * Returns a code of the error
		 * @returns {?string}
		 */
		getCode(): string | null;
		/**
		 * Sets a code of the error
		 * @param {string} code
		 * @returns {this}
		 */
		setCode(code?: string | null): this;
		/**
		 * Returns custom data of the error
		 * @returns {null|*}
		 */
		getCustomData(): unknown;
		/**
		 * Sets custom data of the error
		 * @returns {this}
		 */
		setCustomData(customData: unknown): this;
		toString(): string;
		/**
		 * Returns true if the object is an instance of BaseError
		 * @param error
		 * @returns {boolean}
		 */
		static isError(error: unknown): error is BaseError;
	}

	const isError: unique symbol;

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
		private animationCloseEventType;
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

	const OwnMessageStatus: Readonly<{
		sending: "sending";
		sent: "sent";
		viewed: "viewed";
		error: "error";
	}>;

	class ReactionService {
		setReaction(messageId: number, reaction: string): void;
		removeReaction(messageId: number, reaction: string): void;
	}

	const ReactionUser: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		userId: {
			type: NumberConstructor;
			required: true;
		};
	}>, {}, {}, {
		AvatarSize: () => Readonly<{
			XXS: "XXS";
			XS: "XS";
			S: "S";
			M: "M";
			L: "L";
			XL: "XL";
			XXL: "XXL";
			XXXL: "XXXL";
		}>;
		user(): BX.Messenger.v2.Model.ImModelUser;
		avatarStyle(): Object;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		userId: {
			type: NumberConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		ChatAvatar: {
			name: string;
			props: {
				avatarDialogId: {
					type: (NumberConstructor | StringConstructor)[];
					default: string;
				};
				contextDialogId: {
					type: (StringConstructor | null)[];
					default: null;
				};
				size: {
					type: StringConstructor;
					default: "M";
				};
				withAvatarLetters: {
					type: BooleanConstructor;
					default: boolean;
				};
				withSpecialTypes: {
					type: BooleanConstructor;
					default: boolean;
				};
				withSpecialTypeIcon: {
					type: BooleanConstructor;
					default: boolean;
				};
				withTooltip: {
					type: BooleanConstructor;
					default: boolean;
				};
				customType: {
					type: StringConstructor;
					default: string;
				};
			};
			computed: {
				isUser(): boolean;
				user(): BX.Messenger.v2.Model.ImModelUser;
				customAvatarUrl(): string;
				avatarDialog(): import("im.v2.model").ImModelChat;
				isCollabChat(): boolean;
				isCollaber(): boolean;
				isGuest(): boolean;
				isExtranetChat(): boolean;
				isExtranet(): boolean;
				isAiAssistantMarta(): boolean;
				isAiAssistantBitrixGptInChat(): boolean;
				isSelfChat(): boolean;
				copilotRoleAvatarUrl(): string;
				avatarComponentConfig(): {
					condition: () => boolean;
					component: import("ui.vue3").BitrixVueComponentProps;
				}[];
				isAirDesignEnabled(): boolean;
				defaultAvatarComponent(): import("ui.vue3").BitrixVueComponentProps;
				avatarComponent(): import("ui.vue3").BitrixVueComponentProps;
			};
			created(): void;
			template: string;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const AdditionalUsers: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		messageId: {
			type: (NumberConstructor | StringConstructor)[];
			required: true;
		};
		reaction: {
			type: StringConstructor;
			required: true;
		};
		show: {
			type: BooleanConstructor;
			required: true;
		};
		bindElement: {
			type: ObjectConstructor;
			required: true;
		};
	}>, {
		userService: UserService | null;
	}, {
		showPopup: boolean;
		loadingAdditionalUsers: boolean;
		additionalUsers: number[];
	}, {}, {
		loadUsers(): Promise<void>;
		onScroll(event: Event): Promise<void>;
		onPopupClose(): void;
		prepareAdditionalUsers(userIds: number[]): number[];
		getUserService(): UserService;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		messageId: {
			type: (NumberConstructor | StringConstructor)[];
			required: true;
		};
		reaction: {
			type: StringConstructor;
			required: true;
		};
		show: {
			type: BooleanConstructor;
			required: true;
		};
		bindElement: {
			type: ObjectConstructor;
			required: true;
		};
	}>> & Readonly<{
		onClose?: ((...args: any[]) => any) | undefined;
	}>, {}, {}, {
		UserListPopup: typeof BX.Messenger.v2.Component.Elements.UserListPopup;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	class UserService extends BX.Messenger.v2.Service.BaseUserService<{
		reactions: ReactionItem[];
	}> {
		loadFirstPage: (messageId: number | string) => Promise<number[]>;
		loadNextPage: (messageId: number | string) => Promise<number[] | null>;
		hasMoreItemsToLoad: () => boolean;
		constructor(reaction: string);
		getRequestFilter(firstPage?: boolean): Record<string, any>;
		getRestMethodName(): string;
		getLastId(result: {
			reactions: ReactionItem[];
		}): number;
	}

	const CardBlock: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		message: {
			type: ObjectConstructor;
			required: true;
		};
		block: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Const.CardBlockType>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>, {}, {}, {
		cardBlock(): BX.Messenger.v2.Const.CardBlockType;
		imageSource(): string;
		hasTitle(): boolean;
		hasText(): boolean;
		hasButtons(): boolean;
		formattedText(): string;
		purifiedText(): string;
		buttons(): BX.Messenger.v2.Const.AnyButtonBlock[][];
	}, {
		getButtonUniqueKey(button: BX.Messenger.v2.Const.AnyButtonBlock): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		message: {
			type: ObjectConstructor;
			required: true;
		};
		block: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Const.CardBlockType>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		BaseBlock: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			message: {
				type: ObjectConstructor;
				required: true;
			};
			block: {
				type: ObjectConstructor;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			message: {
				type: ObjectConstructor;
				required: true;
			};
			block: {
				type: ObjectConstructor;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		TextContent: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			text: {
				type: StringConstructor;
				required: true;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			text: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		ButtonBlock: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			message: {
				type: BX.Vue3.PropType<import("../../../../../../../model/src/registry").ImModelMessage>;
				required: true;
			};
			block: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Const.AnyButtonBlock>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: {
				type: BooleanConstructor;
				default: boolean;
			};
			wide: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {}, {
			ButtonSize: () => typeof import("../../../../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
			AirButtonStyle: () => typeof import("../../../../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			button(): BX.Messenger.v2.Const.AnyButtonBlock;
			buttonStyle(): $Values<typeof import("../../../../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle>;
		}, {
			onButtonClick(event: PointerEvent): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "click"[], "click", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			message: {
				type: BX.Vue3.PropType<import("../../../../../../../model/src/registry").ImModelMessage>;
				required: true;
			};
			block: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Const.AnyButtonBlock>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: {
				type: BooleanConstructor;
				default: boolean;
			};
			wide: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onClick?: ((...args: any[]) => any) | undefined;
		}>, {
			disabled: boolean;
			loading: boolean;
			wide: boolean;
		}, {}, {
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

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
