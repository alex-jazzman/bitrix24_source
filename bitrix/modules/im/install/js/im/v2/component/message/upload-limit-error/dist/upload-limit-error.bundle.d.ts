/* eslint-disable */
type PopupCloseHandler = (event: {
	getTarget: () => unknown;
}) => void;

type AiTaskIndicationLayoutValue = (typeof BX.Messenger.v2.Component.Message.AiTaskIndicationLayout)[keyof typeof BX.Messenger.v2.Component.Message.AiTaskIndicationLayout];

type AiTaskFrame = {
	name: string;
	matches: (operation: BX.Messenger.v2.Model.AiTaskOperation) => boolean;
	labelKey: string;
	icon: string;
	tone: string;
	isTerminal: boolean;
	extinguishesDecor: boolean;
	politeness: BX.UI.Accessibility.AriaLivePoliteness;
};

type MainReactionOnboardingGeometry = {
	popoverRect: DOMRect;
	selectorRect: DOMRect;
};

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
		handleRetry(): Promise<void>;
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
				AiTaskIndication: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					layout: {
						type: BX.Vue3.PropType<AiTaskIndicationLayoutValue>;
						default: "bubble";
					};
				}>, {}, {
					isOffscreen: boolean;
				}, {
					operation(): import("im.v2.model").AiTaskOperation | null;
					frame(): AiTaskFrame | null;
					frameName(): string | null;
					isCaptionPlace(): boolean;
					withStatusPlate(): boolean;
					sourceCount(): number;
					entryAnnouncement(): string;
					sourceMark(): string;
					decorClasses(): string[];
				}, {
					onMessageIsVisible(event: import("main.core.events").BaseEvent<{
						messageId: number;
					}>): void;
					onMessageIsNotVisible(event: import("main.core.events").BaseEvent<{
						messageId: number;
					}>): void;
					handleVisibilityEvent(event: import("main.core.events").BaseEvent<{
						messageId: number;
					}>, visible: boolean): void;
					reportAnchorVisibility(visible: boolean): void;
					announceFrame(previousName: string | null): void;
					loc(phraseCode: string): string;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					message: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					layout: {
						type: BX.Vue3.PropType<AiTaskIndicationLayoutValue>;
						default: "bubble";
					};
				}>> & Readonly<{}>, {
					layout: AiTaskIndicationLayoutValue;
				}, {}, {
					AiTaskStatusRow: BX.Messenger.v2.Component.Message.AiTaskStatusRow;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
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
					contextMenu: import("../../elements/src/retry-button/classes/retry-context-menu").RetryContextMenu | null;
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
					Keyboard: BX.Messenger.v2.Component.Elements.Keyboard;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				ReactionSelector: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					messageId: {
						type: (NumberConstructor | StringConstructor)[];
						required: true;
					};
				}>, {
					picker: BX.UI.Reaction.Picker.ReactionPicker | null;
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
					hideReactionSelector(): void;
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
					MainReactionOnboarding: typeof import("../../elements/src/reaction/components/main-reaction-onboarding").MainReactionOnboarding;
					Reaction: BX.UI.Reaction.Item.Vue.Reaction;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			};
			provide(): {
				[key: string]: string | null;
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
				withMediaFrame: {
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
				hasAiTaskUnderlay(): boolean;
				isTransparentBackground(): boolean;
				hasAiTaskIndication(): boolean;
				aiTaskIndicationLayout(): string;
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
						type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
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
						type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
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
		UiButton: {
			button: BX.UI.Button | null;
		} | import("ui.vue3").BitrixVueComponentProps;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
