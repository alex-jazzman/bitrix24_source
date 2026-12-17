/* eslint-disable */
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

type ContactMessageContext = {
	item: BX.Messenger.v2.Model.ImModelMessage;
	displayedAvatarUrl: string;
	contactParams: ContactParams;
	contactName: string;
	contactPhone: string;
	contactCardLine: string;
	caption: string;
	formattedCaption: string;
	avatarTitle: string;
	avatarUrl: string;
	loc: (phraseCode: string) => string;
	$store: {
		getters: {
			'files/get': (fileId: number, withDefault?: boolean) => BX.Messenger.v2.Model.ImModelFile;
			'messages/isForward': (messageId: number | string) => boolean;
		};
	};
	$Bitrix: {
		Loc: {
			getMessage: (phraseCode: string, replacements: {
				[key: string]: string;
			}) => string;
		};
	};
};

type ContactParams = {
	firstName?: string;
	lastName?: string;
	phones?: string[];
};

declare namespace BX.Messenger.v2.Component.Message {
	const ContactMessage: {
		name: string;
		components: {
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
			BaseUiAvatar: {
				props: {
					type: {
						type: StringConstructor;
						required: boolean;
						validator(value: any): boolean;
					};
					avatarClass: {
						type: FunctionConstructor;
						default: null;
					};
					size: {
						type: StringConstructor;
						default: "M";
					};
					url: {
						type: StringConstructor;
						default: string;
					};
					title: {
						type: StringConstructor;
						default: string;
					};
					backgroundColor: {
						type: StringConstructor;
						default: string;
					};
					withDefaultUserpic: {
						type: BooleanConstructor;
						default: boolean;
					};
				};
				emits: string[];
				data(): Object;
				computed: {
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
					isAirDesignEnabled(): boolean;
					calculatedSize(): number;
				};
				watch: {
					type(): void;
					avatarClass(): void;
					title(): void;
					url(): void;
					backgroundColor(): void;
				};
				created(): void;
				mounted(): void;
				beforeUnmount(): void;
				methods: {
					initAvatarClass(): void;
					renderAvatar(): void;
					setAvatarImage(): void;
					handleAvatarImageLoad(): void;
					handleAvatarImageError(): void;
					setImageDisplayState(isDisplayed: boolean): void;
					unbindAvatarImageEvents(): void;
					setBackgroundColor(): void;
					updateAvatarType(): void;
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
				withReactions: {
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
				aiTaskStatusLayout(): AiTaskIndicationLayoutValue | null;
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
				withReactions: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				withMessageStatus: boolean;
				withText: boolean;
				withAttach: boolean;
				withReply: boolean;
				withBuilder: boolean;
				withReactions: boolean;
			}, {}, {
				AiTaskStatusRow: typeof import("im.v2.component.message.elements").AiTaskStatusRow;
				MessageStatus: typeof import("im.v2.component.message.elements").MessageStatus;
				MessageAttach: typeof import("im.v2.component.message.elements").MessageAttach;
				ReactionList: typeof import("im.v2.component.message.elements").ReactionList;
				Reply: typeof BX.Messenger.v2.Component.Message.Reply;
				TextContent: typeof BX.Messenger.v2.Component.Message.TextContent;
				BuilderContent: typeof import("im.v2.component.message.elements").BuilderContent;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			MessageFooter: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelMessage>;
					required: true;
				};
				dialogId: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {
				plateAppearedLater: boolean;
			}, {
				dialog(): import("im.v2.model").ImModelChat;
				message(): BX.Messenger.v2.Model.ImModelMessage;
				showCommentsPanel(): boolean;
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
				CommentsPanel: typeof import("../../elements/src/comments-panel/comments-panel").CommentsPanel;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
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
				ChatAvatar: typeof import("im.v2.component.elements.avatar").ChatAvatar;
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
			}>, {
				resizeObserver: ResizeObserver | null;
				containerWidth: number;
			}, {
				isExpanded: boolean;
				isExpandable: boolean;
			}, {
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
				dialog(): import("im.v2.model").ImModelChat;
				replyMessage(): BX.Messenger.v2.Model.ImModelMessage | null | undefined;
				replyMessageChat(): import("im.v2.model").ImModelChat | null | undefined;
				replyAuthor(): import("im.v2.model").ImModelUser | null | undefined;
				replyTitle(): string;
				messageFiles(): BX.Messenger.v2.Model.ImModelFile[];
				messageFile(): BX.Messenger.v2.Model.ImModelFile | null | undefined;
				contactAvatarTitle(): string;
				contactAvatarUrl(): string;
				isImage(): boolean;
				isVideo(): boolean;
				isVideoNote(): boolean;
				isFile(): boolean;
				isAudio(): boolean;
				isSticker(): boolean;
				stickerImageUri(): string | null;
				galleryCount(): number;
				galleryThumbnails(): BX.Messenger.v2.Model.ImModelFile[];
				galleryRemainingCount(): number;
				galleryStackModifier(): string;
				isGallery(): boolean;
				showGalleryStack(): boolean;
				mediaCountText(): string;
				showIcon(): boolean;
				fileNameParts(): {
					base: string;
					extension: string;
				};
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
				useCompactContactLayout(): boolean;
				isContactMessage(): boolean;
				showVideoNoteTypeLabel(): boolean;
				previewText(): string;
			}, {
				initResizeObserver(): void;
				toggleExpanded(): void;
				updateToggleAvailability(force?: boolean): Promise<void>;
				hasSelectedText(): boolean;
				hasPreview(file: BX.Messenger.v2.Model.ImModelFile): boolean;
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
			}, {}, {
				BaseUiAvatar: {
					props: {
						type: {
							type: StringConstructor;
							required: boolean;
							validator(value: any): boolean;
						};
						avatarClass: {
							type: FunctionConstructor;
							default: null;
						};
						size: {
							type: StringConstructor;
							default: "M";
						};
						url: {
							type: StringConstructor;
							default: string;
						};
						title: {
							type: StringConstructor;
							default: string;
						};
						backgroundColor: {
							type: StringConstructor;
							default: string;
						};
						withDefaultUserpic: {
							type: BooleanConstructor;
							default: boolean;
						};
					};
					emits: string[];
					data(): Object;
					computed: {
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
						isAirDesignEnabled(): boolean;
						calculatedSize(): number;
					};
					watch: {
						type(): void;
						avatarClass(): void;
						title(): void;
						url(): void;
						backgroundColor(): void;
					};
					created(): void;
					mounted(): void;
					beforeUnmount(): void;
					methods: {
						initAvatarClass(): void;
						renderAvatar(): void;
						setAvatarImage(): void;
						handleAvatarImageLoad(): void;
						handleAvatarImageError(): void;
						setImageDisplayState(isDisplayed: boolean): void;
						unbindAvatarImageEvents(): void;
						setBackgroundColor(): void;
						updateAvatarType(): void;
					};
					template: string;
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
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
		};
		directives: {
			lazyload: {
				beforeMount(element: any, bindings: any): void;
				updated(element: any): void;
				unmounted(element: any): void;
			};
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
			withTitle: {
				type: BooleanConstructor;
				default: boolean;
			};
		};
		data(): Object;
		computed: {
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
			contactParams(this: ContactMessageContext): ContactParams;
			contactName(this: ContactMessageContext): string;
			contactPhone(this: ContactMessageContext): string;
			contactCardLine(this: ContactMessageContext): string;
			caption(this: ContactMessageContext): string;
			formattedCaption(this: ContactMessageContext): string;
			isReply(this: ContactMessageContext): boolean;
			isForward(this: ContactMessageContext): boolean;
			avatarTitle(this: ContactMessageContext): string;
			avatarUrl(this: ContactMessageContext): string;
			cardAriaLabel(this: ContactMessageContext): string;
			nameAccessibilityLabel(this: ContactMessageContext): string;
			phoneAccessibilityLabel(this: ContactMessageContext): string;
		};
		methods: {
			handleAvatarLazyLoad(this: ContactMessageContext, event: {
				element: HTMLImageElement;
				state: 'success' | 'error';
			}): void;
			loc(this: ContactMessageContext, phraseCode: string): string;
		};
		template: string;
	};
}
