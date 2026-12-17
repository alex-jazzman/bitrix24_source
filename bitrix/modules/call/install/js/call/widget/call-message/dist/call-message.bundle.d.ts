/* eslint-disable */
type ComponentParams = {
	messageType: MessageType;
	messageText: string;
	callId: number;
	initiatorId: number;
	provider?: string;
};

type MessageType = typeof BX.Call.Widget.MESSAGE_TYPE[keyof typeof BX.Call.Widget.MESSAGE_TYPE];

type HintContent = {
	text: string;
	popupOptions: {
		bindOptions: {
			position: string;
		};
		angle: {
			position: string;
		};
		targetContainer: HTMLElement;
		offsetLeft: number;
		offsetTop: number;
	};
};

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

type SyncCallParams = {
	messageType?: unknown;
	syncCallKey?: unknown;
	roomUrl?: unknown;
};

type SyncCallAction = {
	kind: 'sdk';
	callKey: string;
} | {
	kind: 'link';
	url: string;
} | null;

declare namespace BX.Call.Widget {
	const CallMessage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		withTitle: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>, {
		hintTimeout: ReturnType<typeof setTimeout> | null;
	}, {
		showHint: boolean;
	}, {
		message(): BX.Messenger.v2.Model.ImModelMessage;
		componentParams(): ComponentParams;
		isSyncMessage(): boolean;
		messageIconClasses(): string[];
		messageText(): string;
		formattedDate(): string;
		hasActiveCurrentCall(): boolean;
		hasActiveAnotherCall(): boolean;
		hasActiveCallInDialog(): boolean;
		dialog(): BX.Messenger.v2.Model.ImModelChat;
		isConference(): boolean;
		isInteractive(): boolean;
		isBusy(): boolean;
		isActionable(): boolean;
		accessibleName(): string;
		hintTargetId(): string;
		activeCallHintText(): string;
		hintContent(): HintContent | null;
	}, {
		loc(phraseCode: string, replacements?: {
			[p: string]: string;
		}): string;
		onMessageClick(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		item: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		withTitle: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>> & Readonly<{}>, {
		withTitle: boolean;
	}, {}, {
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
					onMessageIsVisible(event: BX.Event.BaseEvent<{
						messageId: number;
					}>): void;
					onMessageIsNotVisible(event: BX.Event.BaseEvent<{
						messageId: number;
					}>): void;
					handleVisibilityEvent(event: BX.Event.BaseEvent<{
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
					AiTaskStatusRow: typeof import("im.v2.component.message.elements").AiTaskStatusRow;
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
					contextMenu: import("../../../../../../../im/install/js/im/v2/component/message/elements/src/retry-button/classes/retry-context-menu").RetryContextMenu | null;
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
					beforeActivate: {
						type: BX.Vue3.PropType<(button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>>;
						default: null;
					};
					buttons: {
						type: BX.Vue3.PropType<import("im.v2.const").KeyboardButtonConfig[]>;
						required: false;
					};
				}>, {}, {}, {
					message(): BX.Messenger.v2.Model.ImModelMessage;
					dialog(): BX.Messenger.v2.Model.ImModelChat;
					user(): import("im.v2.model").ImModelUser;
					keyboardButtons(): import("im.v2.const").KeyboardButtonConfig[];
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "click"[], "click", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					item: {
						type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
						required: true;
					};
					dialogId: {
						type: StringConstructor;
						required: true;
					};
					beforeActivate: {
						type: BX.Vue3.PropType<(button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>>;
						default: null;
					};
					buttons: {
						type: BX.Vue3.PropType<import("im.v2.const").KeyboardButtonConfig[]>;
						required: false;
					};
				}>> & Readonly<{
					onClick?: ((...args: any[]) => any) | undefined;
				}>, {
					beforeActivate: (button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>;
				}, {}, {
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
					dialog(): BX.Messenger.v2.Model.ImModelChat;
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
					onSelectorSelect(selectEvent: BX.Event.BaseEvent): void;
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
					MainReactionOnboarding: typeof import("../../../../../../../im/install/js/im/v2/component/message/elements/src/reaction/components/main-reaction-onboarding").MainReactionOnboarding;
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
				dialog(): BX.Messenger.v2.Model.ImModelChat;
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
				hasReactions(): boolean;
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
				hasExternalReactions(): boolean;
			};
			template: string;
		};
		MessageHeader: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			withTitle: {
				type: BooleanConstructor;
				default: boolean;
			};
			isOverlay: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {}, {
			OutlineIcons(): BX.UI.IconSet.Outline;
			Color: () => Readonly<{
				base: "#17a3ea";
				transparent: "transparent";
				white: "#fff";
				gray40: "#bdc1c6";
				gray90: "#525c69";
				collab70: "#00a94e";
				collab60: "#19cc45";
				collab50: "#6be860";
				collab10: "#f2fee2";
				orange50: "#ffa900";
				orangeExtra: "#e88c02";
				accentBlue: "#00ace3";
				accentExtraAqua: "#37C5D8";
				accentMainPrimaryAlt: "#1f86ff";
				accentSoftBorderBlue: "#88c8f8";
				accentMainSuccess: "#1bce7b";
				accentMainSuccessAlt: "#00a659";
				base4: "#a8adb4";
				blue60: "#11a9d9";
			}>;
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
			FORWARD_ICON_SIZE: () => 20;
			message(): BX.Messenger.v2.Model.ImModelMessage;
			forwardAuthorId(): number;
			forwardContextId(): string;
			isForwarded(): boolean;
			isChannelForward(): boolean;
			isDiscussionForward(): boolean;
			isCommentsForwardParent(): boolean;
			isThreadForward(): boolean;
			threadLinkParams(): URLSearchParams;
			forwardParentName(): string | null;
			forwardAuthorName(): string;
			forwardChatName(): string;
			isSystemMessage(): boolean;
			isSystemAuthor(): boolean;
			shouldShowAuthorTitle(): boolean;
			shouldShowForwardAvatar(): boolean;
			forwardAuthorTitle(): string;
			forwardDiscussionNoNamePhraseCode(): string;
			forwardDiscussionTitle(): string;
			forwardChannelTitle(): string;
			iconColor(): string;
		}, {
			onForwardClick(): void;
			getEmitter(): BX.Event.EventEmitter;
			loc(phraseCode: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			withTitle: {
				type: BooleanConstructor;
				default: boolean;
			};
			isOverlay: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			withTitle: boolean;
			isOverlay: boolean;
		}, {}, {
			AuthorTitle: typeof import("im.v2.component.message.elements").AuthorTitle;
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
			ChatAvatar: BX.Messenger.v2.Component.Elements.ChatAvatar;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		CallMessageBody: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			iconClasses: {
				type: BX.Vue3.PropType<string[]>;
				required: true;
			};
			text: {
				type: StringConstructor;
				required: true;
			};
			date: {
				type: StringConstructor;
				required: true;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			iconClasses: {
				type: BX.Vue3.PropType<string[]>;
				required: true;
			};
			text: {
				type: StringConstructor;
				required: true;
			};
			date: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		SyncCallMessage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withTitle: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {
			hasSession: boolean;
		}, {
			componentParams(): SyncCallParams & {
				messageText: string;
			};
			dialog(): BX.Messenger.v2.Model.ImModelChat;
			isSystemMessage(): boolean;
			action(): SyncCallAction;
			iconClasses(): string[];
			messageText(): string;
			formattedDate(): string;
			accessibleName(): string;
		}, {
			onSessionChange(): void;
			onClick(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			item: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withTitle: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			withTitle: boolean;
		}, {}, {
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
						onMessageIsVisible(event: BX.Event.BaseEvent<{
							messageId: number;
						}>): void;
						onMessageIsNotVisible(event: BX.Event.BaseEvent<{
							messageId: number;
						}>): void;
						handleVisibilityEvent(event: BX.Event.BaseEvent<{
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
						AiTaskStatusRow: typeof import("im.v2.component.message.elements").AiTaskStatusRow;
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
						contextMenu: import("../../../../../../../im/install/js/im/v2/component/message/elements/src/retry-button/classes/retry-context-menu").RetryContextMenu | null;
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
						beforeActivate: {
							type: BX.Vue3.PropType<(button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>>;
							default: null;
						};
						buttons: {
							type: BX.Vue3.PropType<import("im.v2.const").KeyboardButtonConfig[]>;
							required: false;
						};
					}>, {}, {}, {
						message(): BX.Messenger.v2.Model.ImModelMessage;
						dialog(): BX.Messenger.v2.Model.ImModelChat;
						user(): import("im.v2.model").ImModelUser;
						keyboardButtons(): import("im.v2.const").KeyboardButtonConfig[];
					}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "click"[], "click", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						item: {
							type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
							required: true;
						};
						dialogId: {
							type: StringConstructor;
							required: true;
						};
						beforeActivate: {
							type: BX.Vue3.PropType<(button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>>;
							default: null;
						};
						buttons: {
							type: BX.Vue3.PropType<import("im.v2.const").KeyboardButtonConfig[]>;
							required: false;
						};
					}>> & Readonly<{
						onClick?: ((...args: any[]) => any) | undefined;
					}>, {
						beforeActivate: (button: import("im.v2.const").KeyboardButtonConfig) => boolean | Promise<boolean>;
					}, {}, {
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
						dialog(): BX.Messenger.v2.Model.ImModelChat;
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
						onSelectorSelect(selectEvent: BX.Event.BaseEvent): void;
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
						MainReactionOnboarding: typeof import("../../../../../../../im/install/js/im/v2/component/message/elements/src/reaction/components/main-reaction-onboarding").MainReactionOnboarding;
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
					dialog(): BX.Messenger.v2.Model.ImModelChat;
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
					hasReactions(): boolean;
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
					hasExternalReactions(): boolean;
				};
				template: string;
			};
			MessageHeader: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				withTitle: {
					type: BooleanConstructor;
					default: boolean;
				};
				isOverlay: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				OutlineIcons(): BX.UI.IconSet.Outline;
				Color: () => Readonly<{
					base: "#17a3ea";
					transparent: "transparent";
					white: "#fff";
					gray40: "#bdc1c6";
					gray90: "#525c69";
					collab70: "#00a94e";
					collab60: "#19cc45";
					collab50: "#6be860";
					collab10: "#f2fee2";
					orange50: "#ffa900";
					orangeExtra: "#e88c02";
					accentBlue: "#00ace3";
					accentExtraAqua: "#37C5D8";
					accentMainPrimaryAlt: "#1f86ff";
					accentSoftBorderBlue: "#88c8f8";
					accentMainSuccess: "#1bce7b";
					accentMainSuccessAlt: "#00a659";
					base4: "#a8adb4";
					blue60: "#11a9d9";
				}>;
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
				FORWARD_ICON_SIZE: () => 20;
				message(): BX.Messenger.v2.Model.ImModelMessage;
				forwardAuthorId(): number;
				forwardContextId(): string;
				isForwarded(): boolean;
				isChannelForward(): boolean;
				isDiscussionForward(): boolean;
				isCommentsForwardParent(): boolean;
				isThreadForward(): boolean;
				threadLinkParams(): URLSearchParams;
				forwardParentName(): string | null;
				forwardAuthorName(): string;
				forwardChatName(): string;
				isSystemMessage(): boolean;
				isSystemAuthor(): boolean;
				shouldShowAuthorTitle(): boolean;
				shouldShowForwardAvatar(): boolean;
				forwardAuthorTitle(): string;
				forwardDiscussionNoNamePhraseCode(): string;
				forwardDiscussionTitle(): string;
				forwardChannelTitle(): string;
				iconColor(): string;
			}, {
				onForwardClick(): void;
				getEmitter(): BX.Event.EventEmitter;
				loc(phraseCode: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				withTitle: {
					type: BooleanConstructor;
					default: boolean;
				};
				isOverlay: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				withTitle: boolean;
				isOverlay: boolean;
			}, {}, {
				AuthorTitle: typeof import("im.v2.component.message.elements").AuthorTitle;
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
				ChatAvatar: BX.Messenger.v2.Component.Elements.ChatAvatar;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			CallMessageBody: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				iconClasses: {
					type: BX.Vue3.PropType<string[]>;
					required: true;
				};
				text: {
					type: StringConstructor;
					required: true;
				};
				date: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				iconClasses: {
					type: BX.Vue3.PropType<string[]>;
					required: true;
				};
				text: {
					type: StringConstructor;
					required: true;
				};
				date: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {
		hint: {
			mounted(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintParams | Function;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintParams | Function;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const MESSAGE_TYPE: {
		readonly start: 'START';
		readonly finish: 'FINISH';
		readonly declined: 'DECLINED';
		readonly busy: 'BUSY';
		readonly missed: 'MISSED';
		readonly cancelled: 'CANCELLED';
	};
}
