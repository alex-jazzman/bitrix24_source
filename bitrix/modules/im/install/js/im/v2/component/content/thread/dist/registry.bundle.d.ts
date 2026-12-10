/* eslint-disable */
type MembersPage = {
	ids: number[];
	subscribersCount: number | null;
};

type ThreadParticipantsSetup = {
	POPUP_ID: string;
	POP_STAGGER: number;
	membersService: BX.Messenger.v2.Component.Content.ThreadMembersService | null;
	loadRequestId: number;
	unsubscribePull: (() => void) | null;
};

type ThreadParticipantsData = {
	showPopup: boolean;
	isLoading: boolean;
	memberIds: number[];
	subscribersCount: number | null;
};

type ThreadSubscribePanelData = {
	chatService: BX.Vue3.Raw<BX.Messenger.v2.Service.ChatService> | null;
};

declare namespace BX.Messenger.v2.Component.Content {
	const ThreadDialog: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
		contextId: {
			type: NumberConstructor;
			default: number;
		};
	}>, {}, {}, {
		dialog(): BX.Messenger.v2.Model.ImModelChat;
		dialogInited(): boolean;
	}, {
		goToContextMessage(): Promise<void>;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
		contextId: {
			type: NumberConstructor;
			default: number;
		};
	}>> & Readonly<{}>, {
		contextId: number;
	}, {}, {
		ChatDialog: BX.Vue3.Component;
		ThreadMessageList: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			postId: {
				type: NumberConstructor;
				required: true;
			};
		}>, {}, {}, {
			dialog(): BX.Messenger.v2.Model.ImModelChat;
			showRootMessage(): boolean;
			rootMessage(): import("im.v2.model").ImModelMessage;
			rootAuthorGroup(): Object | null;
		}, {
			getMessageComponentName(message: import("im.v2.model").ImModelMessage): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			postId: {
				type: NumberConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * ERR-002: the owner may turn threads off while a thread is open. The thread stays readable, and the
	 * place of the reply field is taken by the reason it is gone - without it the field simply vanishes.
	 */
	const ThreadDisabledPanel: BX.Vue3.DefineComponent<{}, {}, {}, {}, {
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const ThreadHeader: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		parentDialogId: {
			type: StringConstructor;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			default: string;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
		titleId: {
			type: StringConstructor;
			default: string;
		};
		secondLevel: {
			type: BooleanConstructor;
			default: boolean;
		};
		isExpanded: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>, {
		Outline: typeof BX.UI.IconSet.Outline;
		ACTION_ICON_SIZE: number;
		CommentSubscriptionSource: typeof BX.Messenger.v2.Service.CommentSubscriptionSource;
		contextMenu: BX.Messenger.v2.Lib.ThreadMenu | null;
	}, {
		isMenuOpened: boolean;
	}, {
		commentInfo(): BX.Messenger.v2.Model.ImModelCommentInfo;
		replyCount(): number;
		replyCountText(): string;
		showSubscribeToggle(): boolean;
		showParticipants(): boolean;
		leadingActionTitle(): string;
		expandActionTitle(): string;
		expandActionIcon(): string;
		showMenu(): boolean;
	}, {
		onMenuClick(event: PointerEvent): void;
		onMenuClose(): void;
		loc(phraseCode: string): string;
		locPlural(phraseCode: string, count: number): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("back" | "toggleExpand")[], "back" | "toggleExpand", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		parentDialogId: {
			type: StringConstructor;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			default: string;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
		titleId: {
			type: StringConstructor;
			default: string;
		};
		secondLevel: {
			type: BooleanConstructor;
			default: boolean;
		};
		isExpanded: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>> & Readonly<{
		onBack?: ((...args: any[]) => any) | undefined;
		onToggleExpand?: ((...args: any[]) => any) | undefined;
	}>, {
		dialogId: string;
		isExpanded: boolean;
		titleId: string;
		secondLevel: boolean;
	}, {}, {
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
		SubscribeToggle: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withLabel: {
				type: BooleanConstructor;
				default: boolean;
			};
			source: {
				type: StringConstructor;
				default: string;
			};
		}>, Object, {}, {
			dialog(): import("im.v2.model").ImModelChat;
			postMessageId(): number | undefined;
			isSubscribed(): boolean;
			followIcon(): string;
			followLabel(): string;
			chipDesign(): string;
		}, {
			onToggleClick(): void;
			loc(phraseCode: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			dialogId: {
				type: StringConstructor;
				required: true;
			};
			withLabel: {
				type: BooleanConstructor;
				default: boolean;
			};
			source: {
				type: StringConstructor;
				default: string;
			};
		}>> & Readonly<{}>, {
			source: string;
			withLabel: boolean;
		}, {}, {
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
			Chip: {
				name: string;
				components: {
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
				};
				props: {
					size: {
						type: StringConstructor;
						default: "l";
					};
					design: {
						type: StringConstructor;
						default: "outline";
					};
					icon: {
						type: StringConstructor;
						default: null;
					};
					iconColor: {
						type: StringConstructor;
						default: null;
					};
					iconBackground: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: ChipImage;
						default: null;
					};
					text: {
						type: StringConstructor;
						default: string;
					};
					rounded: {
						type: BooleanConstructor;
						default: boolean;
					};
					collapsed: {
						type: BooleanConstructor;
						default: boolean;
					};
					withClear: {
						type: BooleanConstructor;
						default: boolean;
					};
					dropdown: {
						type: BooleanConstructor;
						default: boolean;
					};
					lock: {
						type: BooleanConstructor;
						default: boolean;
					};
					compact: {
						type: BooleanConstructor;
						default: boolean;
					};
					trimmable: {
						type: BooleanConstructor;
						default: boolean;
					};
				};
				emits: string[];
				setup(): Object;
				methods: {
					handleKeydown(event: KeyboardEvent): void;
				};
				template: string;
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		ThreadParticipants: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			parentDialogId: {
				type: StringConstructor;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				default: string;
			};
			postId: {
				type: NumberConstructor;
				required: true;
			};
		}>, {
			POPUP_ID: string;
			POP_STAGGER: number;
			membersService: BX.Messenger.v2.Component.Content.ThreadMembersService | null;
			loadRequestId: number;
			unsubscribePull: (() => void) | null;
		}, {
			showPopup: boolean;
			isLoading: boolean;
			memberIds: number[];
			subscribersCount: number | null;
		}, {
			participants(): import("im.v2.model").ImModelUser[];
			memberCount(): number | null;
			hiddenCount(): number;
			canOpenList(): boolean;
			avatarSize(): string;
			stackLabel(): string;
		}, {
			resetMembers(): void;
			loadMembers(): Promise<void>;
			onSubscriptionChange(params: {
				dialogId: string;
				messageId: number;
			}): void;
			onStackClick(): Promise<void>;
			onScroll(event: Event): Promise<void>;
			onPopupClose(): void;
			getMembersService(): BX.Messenger.v2.Component.Content.ThreadMembersService;
			loc(phraseCode: string, replacements?: Record<string, string | number>): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			parentDialogId: {
				type: StringConstructor;
				required: true;
			};
			dialogId: {
				type: StringConstructor;
				default: string;
			};
			postId: {
				type: NumberConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {
			dialogId: string;
		}, {}, {
			ChatAvatar: typeof import("../../../../elements/avatar/src/chat-avatar").ChatAvatar;
			UserListPopup: typeof import("../../../../elements/user-list-popup/src/user-list-popup").UserListPopup;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	class ThreadMembersService {
		constructor(dialogId: string);
		loadFirstPage(): Promise<MembersPage | null>;
		loadNextPage(): Promise<MembersPage | null>;
		hasMoreItemsToLoad(): boolean;
	}

	const ThreadParticipants: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		parentDialogId: {
			type: StringConstructor;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			default: string;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
	}>, ThreadParticipantsSetup, ThreadParticipantsData, {
		participants(): BX.Messenger.v2.Model.ImModelUser[];
		memberCount(): number | null;
		hiddenCount(): number;
		canOpenList(): boolean;
		avatarSize(): string;
		stackLabel(): string;
	}, {
		resetMembers(): void;
		loadMembers(): Promise<void>;
		onSubscriptionChange(params: {
			dialogId: string;
			messageId: number;
		}): void;
		onStackClick(): Promise<void>;
		onScroll(event: Event): Promise<void>;
		onPopupClose(): void;
		getMembersService(): ThreadMembersService;
		loc(phraseCode: string, replacements?: Record<string, string | number>): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		parentDialogId: {
			type: StringConstructor;
			required: true;
		};
		dialogId: {
			type: StringConstructor;
			default: string;
		};
		postId: {
			type: NumberConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {
		dialogId: string;
	}, {}, {
		ChatAvatar: typeof BX.Messenger.v2.Component.Elements.ChatAvatar;
		UserListPopup: typeof BX.Messenger.v2.Component.Elements.UserListPopup;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const ThreadSubscribePanel: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>, Object, ThreadSubscribePanelData, {
		canWriteAfterJoin(): boolean;
		hintText(): string;
	}, {
		handleSubscribeClick(): void;
		getChatService(): BX.Messenger.v2.Service.ChatService;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		ChatButton: {
			name: string;
			props: {
				size: {
					type: StringConstructor;
					required: boolean;
				};
				text: {
					type: StringConstructor;
					required: boolean;
					default: string;
				};
				icon: {
					type: StringConstructor;
					required: boolean;
					default: string;
				};
				color: {
					type: StringConstructor;
					required: boolean;
					default: string;
				};
				customColorScheme: {
					type: ObjectConstructor;
					required: boolean;
					default: () => import("im.v2.component.elements.button").CustomColorScheme;
				};
				isRounded: {
					type: BooleanConstructor;
					required: boolean;
					default: boolean;
				};
				isDisabled: {
					type: BooleanConstructor;
					required: boolean;
					default: boolean;
				};
				isLoading: {
					type: BooleanConstructor;
					required: boolean;
					default: boolean;
				};
				isUppercase: {
					type: BooleanConstructor;
					required: boolean;
					default: boolean;
				};
			};
			emits: string[];
			computed: {
				buttonStyles(): {
					'--im-button__border-color': any;
					'--im-button__background-color': any;
					'--im-button__color': any;
					'--im-button__background-color_hover': any;
					'--im-button__color_hover': any;
				};
				buttonClasses(): string[];
				iconStyles(): {
					backgroundColor: any;
				};
				iconClasses(): string[];
				hasCustomColorScheme(): boolean;
			};
			methods: {
				onClick(event: PointerEvent): void;
			};
			template: string;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const SubscribeToggle: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		/**
		 * The presentation, and the surface that mounts the control knows it: the expanded panel of a
		 * thread is as wide as the whole content area and takes the chip the mockup draws, the narrow one
		 * has room for the bare icon only. Nothing here watches the width - since the resizable dock went
		 * away, no surface can be one thing at one width and another at another.
		 */
		withLabel: {
			type: BooleanConstructor;
			default: boolean;
		};
		source: {
			type: StringConstructor;
			default: string;
		};
	}>, Object, {}, {
		dialog(): BX.Messenger.v2.Model.ImModelChat;
		postMessageId(): number | undefined;
		isSubscribed(): boolean;
		followIcon(): string;
		followLabel(): string;
		chipDesign(): string;
	}, {
		onToggleClick(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		/**
		 * The presentation, and the surface that mounts the control knows it: the expanded panel of a
		 * thread is as wide as the whole content area and takes the chip the mockup draws, the narrow one
		 * has room for the bare icon only. Nothing here watches the width - since the resizable dock went
		 * away, no surface can be one thing at one width and another at another.
		 */
		withLabel: {
			type: BooleanConstructor;
			default: boolean;
		};
		source: {
			type: StringConstructor;
			default: string;
		};
	}>> & Readonly<{}>, {
		source: string;
		withLabel: boolean;
	}, {}, {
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
		Chip: {
			name: string;
			components: {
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
			};
			props: {
				size: {
					type: StringConstructor;
					default: "l";
				};
				design: {
					type: StringConstructor;
					default: "outline";
				};
				icon: {
					type: StringConstructor;
					default: null;
				};
				iconColor: {
					type: StringConstructor;
					default: null;
				};
				iconBackground: {
					type: StringConstructor;
					default: null;
				};
				image: {
					type: ChipImage;
					default: null;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				rounded: {
					type: BooleanConstructor;
					default: boolean;
				};
				collapsed: {
					type: BooleanConstructor;
					default: boolean;
				};
				withClear: {
					type: BooleanConstructor;
					default: boolean;
				};
				dropdown: {
					type: BooleanConstructor;
					default: boolean;
				};
				lock: {
					type: BooleanConstructor;
					default: boolean;
				};
				compact: {
					type: BooleanConstructor;
					default: boolean;
				};
				trimmable: {
					type: BooleanConstructor;
					default: boolean;
				};
			};
			emits: string[];
			setup(): Object;
			methods: {
				handleKeydown(event: KeyboardEvent): void;
			};
			template: string;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
