/* eslint-disable */
type SearchResultsSetup = {
	AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
	ButtonSize: typeof BX.Vue3.Components.ButtonSize;
	navigationCursor: BX.Messenger.v2.Component.SearchNavigationController | null;
	lastPublishedActiveDescendantId: string | null;
	isSubscribedToKeyChannel: boolean;
	messageAreaFrameId: number | null;
	scrollFrameId: number | null;
	lastScrollTop: number;
};

type SearchResultsData = {
	chatResultCount: number | null;
	messageResultCount: number | null;
	isChatsExpanded: boolean;
	messageSort: BX.Messenger.v2.Service.MessageSearchSort;
	messageError: string | null;
	chatsOrder: BX.Messenger.v2.Component.NavigationDescriptor[];
	messagesOrder: BX.Messenger.v2.Component.NavigationDescriptor[];
	activeNavIndex: number | null;
	isCursorVisible: boolean;
};

type MessageBlockProps = {
	query: string;
	searchAreaId: string | null;
	navIndexBase: number;
	activeNavIndex: number | null;
	isCursorVisible: boolean;
	openLayout: BX.Messenger.v2.Model.ImModelLayout | null;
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

type SearchResultItem = unknown;

type MenuOptions = unknown;

type MenuItemOptions = unknown;

declare namespace BX.Messenger.v2.Component {
	const SearchResults: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		query: {
			type: StringConstructor;
			default: string;
		};
		searchMode: {
			type: BooleanConstructor;
			required: true;
		};
		showUsersCarousel: {
			type: BooleanConstructor;
			default: boolean;
		};
		withKeyboardNavigation: {
			type: BooleanConstructor;
			default: boolean;
		};
		searchAreaId: {
			type: BX.Vue3.PropType<string | null>;
			default: null;
		};
		recentSectionType: {
			type: BX.Vue3.PropType<string | null>;
			default: string;
		};
		parentChatId: {
			type: BX.Vue3.PropType<number | null>;
			default: number;
		};
		additionalSearchParams: {
			type: BX.Vue3.PropType<BX.JsonObject>;
			default: () => {};
		};
		openLayout: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelLayout | null>;
			default: null;
		};
		folderId: {
			type: BX.Vue3.PropType<number | null>;
			default: null;
		};
	}>, SearchResultsSetup, SearchResultsData, {
		isMessageSearchAvailable(): boolean;
		preparedQuery(): string;
		isCompositeMode(): boolean;
		isChatsBlockVisible(): boolean;
		isChatsHeaderVisible(): boolean;
		isShowMoreVisible(): boolean;
		isMessagesBlockVisible(): boolean;
		isMessagesHeaderVisible(): boolean;
		isEmptyStateVisible(): boolean;
		visibleItemsLimit(): number | null;
		isTransparentMode(): boolean;
		chatsGroupTitleId(): string | null;
		chatsSectionHeadNavIndex(): number | null;
		messagesGroupTitleId(): string | null;
		messagesSectionHeadNavIndex(): number | null;
		withAriaNavigation(): boolean;
		withOwnNavigation(): boolean;
		withOwnListbox(): boolean;
		listboxId(): string | null;
		messagesNavIndexBase(): number;
		navigationOrder(): BX.Messenger.v2.Component.NavigationDescriptor[];
		highlightedNavIndex(): number | null;
		activeDescendantId(): string | null;
		resultsTestId(): string | null;
		messageBlockProps(): MessageBlockProps;
	}, {
		applyNavigationOwnership(): void;
		subscribeToKeyChannel(): void;
		unsubscribeFromKeyChannel(): void;
		onChatsNavigationOrder(order: BX.Messenger.v2.Component.NavigationDescriptor[]): void;
		onMessagesNavigationOrder(order: BX.Messenger.v2.Component.NavigationDescriptor[]): void;
		onSearchKeyDown(event: BX.Event.BaseEvent): void;
		onSearchInputBlur(event: BX.Event.BaseEvent): void;
		moveCursorByKey(keyboardEvent: KeyboardEvent): boolean;
		openActiveItemByKey(keyboardEvent: KeyboardEvent): boolean;
		updateNavigationOrder(): void;
		resetNavigationCursor(): void;
		changeCursorPosition(moveCursor: () => void): void;
		syncActiveNavIndex(): void;
		scrollToActiveNavIndex(): void;
		publishActiveDescendant(activeDescendantId: string | null): void;
		getEmitter(): BX.Event.EventEmitter;
		onChatResultCount(count: number | null): void;
		onMessageResultCount(count: number | null): Promise<void>;
		measureMessageArea(): void;
		loadNextMessagePageIfAreaNotFilled(): boolean;
		cancelMessageAreaFrame(): void;
		cancelScrollFrame(): void;
		onActiveNavIndexChanged(navIndex: number | null): void;
		onScroll(event: Event): void;
		restoreScrollTop(): void;
		loadNextMessagePage(): void;
		onExpandChats(): void;
		onMessageSortChange(sort: BX.Messenger.v2.Service.MessageSearchSort): void;
		onMessageErrorCode(errorCode: string | null): void;
		onMessageRetry(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("loading" | "openItem" | "closeSearch")[], "loading" | "openItem" | "closeSearch", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		query: {
			type: StringConstructor;
			default: string;
		};
		searchMode: {
			type: BooleanConstructor;
			required: true;
		};
		showUsersCarousel: {
			type: BooleanConstructor;
			default: boolean;
		};
		withKeyboardNavigation: {
			type: BooleanConstructor;
			default: boolean;
		};
		searchAreaId: {
			type: BX.Vue3.PropType<string | null>;
			default: null;
		};
		recentSectionType: {
			type: BX.Vue3.PropType<string | null>;
			default: string;
		};
		parentChatId: {
			type: BX.Vue3.PropType<number | null>;
			default: number;
		};
		additionalSearchParams: {
			type: BX.Vue3.PropType<BX.JsonObject>;
			default: () => {};
		};
		openLayout: {
			type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelLayout | null>;
			default: null;
		};
		folderId: {
			type: BX.Vue3.PropType<number | null>;
			default: null;
		};
	}>> & Readonly<{
		onOpenItem?: ((...args: any[]) => any) | undefined;
		onCloseSearch?: ((...args: any[]) => any) | undefined;
		onLoading?: ((...args: any[]) => any) | undefined;
	}>, {
		query: string;
		searchAreaId: string | null;
		openLayout: BX.Messenger.v2.Model.ImModelLayout | null;
		showUsersCarousel: boolean;
		withKeyboardNavigation: boolean;
		recentSectionType: string | null;
		parentChatId: number | null;
		additionalSearchParams: BX.JsonObject;
		folderId: number | null;
	}, {}, {
		BaseEmptyState: {
			name: string;
			props: {
				title: {
					type: StringConstructor;
					required: boolean;
				};
				subtitle: {
					type: StringConstructor;
					default: string;
				};
			};
			template: string;
		};
		MessageBlock: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			query: {
				type: StringConstructor;
				required: true;
			};
			sort: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Service.MessageSearchSort>;
				default: "relevance";
			};
			navIndexBase: {
				type: NumberConstructor;
				default: number;
			};
			activeNavIndex: {
				type: BX.Vue3.PropType<number | null>;
				default: null;
			};
			isCursorVisible: {
				type: BooleanConstructor;
				default: boolean;
			};
			searchAreaId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			groupTitleId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			openLayout: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelLayout | null>;
				default: null;
			};
		}>, {
			service: import("im.v2.provider.service.message-search").MessageSearchService;
			seenIds: Set<number>;
			requestToken: {
				query: string;
				sort: BX.Messenger.v2.Service.MessageSearchSort;
				seq: number;
			};
			runDebouncedSearch: ((token: {
				query: string;
				sort: BX.Messenger.v2.Service.MessageSearchSort;
				seq: number;
			}) => void) | null;
		}, {
			items: import("im.v2.provider.service.message-search").MessageSearchItem[];
			nextOffset: number;
			lastOffset: number;
			hasNextPage: boolean;
			isAnswered: boolean;
			isLoading: boolean;
			isLoadingMore: boolean;
			error: string | null;
		}, {
			isVisible(): boolean;
			skeletonRowCount(): number;
			withAriaNavigation(): boolean;
			groupId(): string | null;
			navigationOrder(): BX.Messenger.v2.Component.NavigationDescriptor[];
		}, {
			onOpenItem(item: import("im.v2.provider.service.message-search").MessageSearchItem): void;
			openItemByNavIndex(navIndex: number): void;
			isItemActive(itemIndex: number): boolean;
			getNavIndex(itemIndex: number): number;
			getOptionId(item: import("im.v2.provider.service.message-search").MessageSearchItem, itemIndex: number): string | null;
			loadNextPage(): void;
			retry(): void;
			startSearch(): void;
			loadFirstPortion(token: {
				query: string;
				sort: BX.Messenger.v2.Service.MessageSearchSort;
				seq: number;
			}): void;
			fetchPortion(token: {
				query: string;
				sort: BX.Messenger.v2.Service.MessageSearchSort;
				seq: number;
			}, offset: number): Promise<void>;
			stopLoaders(): void;
			isStale(token: {
				query: string;
				sort: BX.Messenger.v2.Service.MessageSearchSort;
				seq: number;
			}): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("resultCount" | "navigationOrder" | "errorCode")[], "resultCount" | "navigationOrder" | "errorCode", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			query: {
				type: StringConstructor;
				required: true;
			};
			sort: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Service.MessageSearchSort>;
				default: "relevance";
			};
			navIndexBase: {
				type: NumberConstructor;
				default: number;
			};
			activeNavIndex: {
				type: BX.Vue3.PropType<number | null>;
				default: null;
			};
			isCursorVisible: {
				type: BooleanConstructor;
				default: boolean;
			};
			searchAreaId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			groupTitleId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			openLayout: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelLayout | null>;
				default: null;
			};
		}>> & Readonly<{
			onResultCount?: ((...args: any[]) => any) | undefined;
			onNavigationOrder?: ((...args: any[]) => any) | undefined;
			onErrorCode?: ((...args: any[]) => any) | undefined;
		}>, {
			sort: BX.Messenger.v2.Service.MessageSearchSort;
			searchAreaId: string | null;
			navIndexBase: number;
			activeNavIndex: number | null;
			isCursorVisible: boolean;
			groupTitleId: string | null;
			openLayout: BX.Messenger.v2.Model.ImModelLayout | null;
		}, {}, {
			MessageItem: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<import("im.v2.provider.service.message-search").MessageSearchItem>;
					required: true;
				};
				navIndex: {
					type: BX.Vue3.PropType<number | null>;
					default: null;
				};
				active: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				AvatarSize: BX.Messenger.v2.Component.AvatarSize;
			}, {}, {
				chatType(): string;
				isChatVisible(): boolean;
				chatTypeSubtitle(): string | null;
				chatAvatarOptions(): {
					size: number;
					title: string;
				};
				formattedDate(): string;
			}, {
				onClick(): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "openItem"[], "openItem", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<import("im.v2.provider.service.message-search").MessageSearchItem>;
					required: true;
				};
				navIndex: {
					type: BX.Vue3.PropType<number | null>;
					default: null;
				};
				active: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onOpenItem?: ((...args: any[]) => any) | undefined;
			}>, {
				active: boolean;
				navIndex: number | null;
			}, {}, {
				MessageAvatar: {
					name: string;
					props: {
						messageId: {
							type: (NumberConstructor | StringConstructor)[];
							default: number;
						};
						contextDialogId: {
							type: (NumberConstructor | StringConstructor)[];
							default: number;
						};
						authorId: {
							type: (NumberConstructor | StringConstructor)[];
							default: number;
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
					};
					computed: {
						customAvatarUrl(): string;
						user(): import("im.v2.model").ImModelUser;
						isAirDesignEnabled(): boolean;
						defaultAvatarComponent(): import("ui.vue3").BitrixVueComponentProps;
						avatarComponent(): import("ui.vue3").BitrixVueComponentProps;
						isAiAssistantMarta(): boolean;
					};
					methods: {
						getBotAvatar(): import("ui.vue3").BitrixVueComponentProps;
					};
					template: string;
				};
				Text2Xs: {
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
				TextMd: {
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
				UiAvatar: import("ui.vue3").BitrixVueComponentProps;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			MessageSkeleton: BX.Vue3.DefineComponent<{}, {
				AVATAR_SIZE: number;
				LINE_HEIGHT: number;
			}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
				BCircle: {
					components: {
						BLine: {
							props: {
								width: {
									type: NumberConstructor;
									default: undefined;
								};
								height: {
									type: NumberConstructor;
									default: undefined;
								};
								radius: {
									type: NumberConstructor;
									default: undefined;
								};
							};
							data(): Object;
							mounted(): void;
							updated(): void;
							methods: {
								render(): HTMLElement;
							};
							template: string;
						};
					};
					props: {
						size: {
							type: NumberConstructor;
							default: number;
						};
					};
					template: string;
				};
				BLine: {
					props: {
						width: {
							type: NumberConstructor;
							default: undefined;
						};
						height: {
							type: NumberConstructor;
							default: undefined;
						};
						radius: {
							type: NumberConstructor;
							default: undefined;
						};
					};
					data(): Object;
					mounted(): void;
					updated(): void;
					methods: {
						render(): HTMLElement;
					};
					template: string;
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		MessageError: BX.Vue3.DefineComponent<{}, {
			AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
			ButtonSize: typeof BX.Vue3.Components.ButtonSize;
			ILLUSTRATION_SIZE: number;
		}, {
			illustration: BX.Vue3.Component | null;
			illustrationName: string;
		}, {}, {
			loadIllustration(): Promise<void>;
			loc(phraseCode: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "retry"[], "retry", BX.Vue3.PublicProps, Readonly<{}> & Readonly<{
			onRetry?: ((...args: any[]) => any) | undefined;
		}>, {}, {}, {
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
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		RecentSearch: {
			name: string;
			components: {
				RecentSearchView: {
					name: string;
					components: {
						ScrollWithGradient: {
							name: string;
							directives: {
								horizontalScroll: {
									mounted(el: HTMLElement, binding: {
										value: boolean;
									}): void;
									beforeUnmount(el: HTMLElement): void;
								};
							};
							expose: string[];
							props: {
								gradientSize: {
									type: NumberConstructor;
									default: number;
								};
								withShadow: {
									type: BooleanConstructor;
									default: boolean;
								};
								direction: {
									type: StringConstructor;
									default: string;
									validator: (value: any) => boolean;
								};
							};
							data(): BX.JsonObject;
							computed: {
								strategy(): {
									startGradientClass: string;
									endGradientClass: string;
									containerClass: string;
									scrollContainerClass: string;
									getScrollPosition: (el: HTMLElement) => number;
									getVisibleSize: (el: HTMLElement) => number;
									getFullSize: (el: HTMLElement) => number;
									getGradientSizeStyle: (size: number) => Record<string, string>;
								};
								isHorizontal(): boolean;
								startGradientClass(): string;
								endGradientClass(): string;
								containerClass(): string;
								scrollContainerClass(): string;
								gradientSizeStyle(): Record<string, string>;
							};
							mounted(): void;
							methods: {
								getContainer(): HTMLElement;
								onScroll(event: Event): void;
								updateGradientStatus(): void;
							};
							template: string;
						};
						NoScrollWrapper: {
							name: string;
							emits: string[];
							template: string;
						};
						SearchItem: {
							name: string;
							components: {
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
										user(): import("im.v2.model").ImModelUser;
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
								ChatTitleWithHighlighting: BX.Vue3.ComponentOptions;
								SearchItemLayout: {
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
										selected: {
											type: BooleanConstructor;
											default: boolean;
										};
										centered: {
											type: BooleanConstructor;
											default: boolean;
										};
										keyboardActive: {
											type: BooleanConstructor;
											default: boolean;
										};
									};
									emits: string[];
									computed: {
										OutlineIcons: () => Readonly<{
											readonly DOUBLE_GIS: "o-double-gis";
											readonly THREE_PERSONS: "o-three-persons";
											readonly A_LETTER: "o-a-letter";
											readonly ACHIEVEMENT: "o-achievement";
											readonly ACTIVITY: "o-activity";
											readonly ADD_CHAT: "o-add-chat";
											readonly ADD_EVENT: "o-add-event";
											readonly ADD_FUNNEL: "o-add-funnel";
											readonly ADD_PERSON: "o-add-person";
											readonly ADD_PRODUCT: "o-add-product";
											readonly ADD_TIMELINE: "o-add-timeline";
											readonly AI_STARS_QUESTION: "o-ai-stars-question";
											readonly AI_STARS: "o-ai-stars";
											readonly ALARM: "o-alarm";
											readonly ALERT_ACCENT: "o-alert-accent";
											readonly ALERT: "o-alert";
											readonly ALIGN_CENTER: "o-align-center";
											readonly ALIGN_JUSTIFY: "o-align-justify";
											readonly ALIGN_LEFT: "o-align-left";
											readonly ALIGN_RIGHT: "o-align-right";
											readonly APPS: "o-apps";
											readonly ATTACH_2: "o-attach-2";
											readonly ATTACH: "o-attach";
											readonly AUTOFILL: "o-autofill";
											readonly BACK_10: "o-back-10";
											readonly BACK_15: "o-back-15";
											readonly BARCODE: "o-barcode";
											readonly BATTERY_1_STICK: "o-battery-1-stick";
											readonly BATTERY_2_STICKS: "o-battery-2-sticks";
											readonly BATTERY_NO_CHARGE: "o-battery-no-charge";
											readonly BLUETOOTH: "o-bluetooth";
											readonly BOARD: "o-board";
											readonly BOLD: "o-bold";
											readonly BOOKMARK_2: "o-bookmark-2";
											readonly BOOKMARK: "o-bookmark";
											readonly BOTTLENECK: "o-bottleneck";
											readonly BOTTOM_MENU: "o-bottom-menu";
											readonly BOX_WITH_LID: "o-box-with-lid";
											readonly BOX: "o-box";
											readonly BUG: "o-bug";
											readonly BULLETED_LIST: "o-bulleted-list";
											readonly BUSINES_PROCESS_STAGES: "o-busines-process-stages";
											readonly BUSINESS_PROCESS_PROGRESS: "o-business-process-progress";
											readonly BUSINESS_PROCESS: "o-business-process";
											readonly CALENDAR_EMPTY: "o-calendar-empty";
											readonly CALENDAR_SHARE: "o-calendar-share";
											readonly CALENDAR_WITH_CHECKS: "o-calendar-with-checks";
											readonly CALENDAR_WITH_SLOTS: "o-calendar-with-slots";
											readonly CALENDAR: "o-calendar";
											readonly CAMERA_OFF: "o-camera-off";
											readonly CAMERA: "o-camera";
											readonly CARD: "o-card";
											readonly CASH_TERMINAL: "o-cash-terminal";
											readonly CHANGE_FUNNEL: "o-change-funnel";
											readonly CHANGE_ORDER_2: "o-change-order-2";
											readonly CHANGE_ORDER: "o-change-order";
											readonly CHAT_LIST: "o-chat-list";
											readonly CHATS: "o-chats";
											readonly CHECK_LIST: "o-check-list";
											readonly CIRCLE_CHECK: "o-circle-check";
											readonly CIRCLE_CROSS: "o-circle-cross";
											readonly CIRCLE_MINUS: "o-circle-minus";
											readonly CIRCLE_MORE: "o-circle-more";
											readonly CIRCLE_PLUS: "o-circle-plus";
											readonly CLOCK_BACK: "o-clock-back";
											readonly CLOCK: "o-clock";
											readonly CLOSE_CHAT: "o-close-chat";
											readonly CLOUD_DOWNLOAD: "o-cloud-download";
											readonly CLOUD_SYNC: "o-cloud-sync";
											readonly CLOUD_TIME: "o-cloud-time";
											readonly CLOUD_WITH_CHECK: "o-cloud-with-check";
											readonly CLOUD: "o-cloud";
											readonly COLLAB: "o-collab";
											readonly COLLABORATION: "o-collaboration";
											readonly COLUMNS_SIDEBAR_PENDING: "o-columns-sidebar-pending";
											readonly COLUMNS: "o-columns";
											readonly COMPANY: "o-company";
											readonly COMPLETE_TASK_LIST: "o-complete-task-list";
											readonly CONTACT: "o-contact";
											readonly COPILOT: "o-copilot";
											readonly COPY: "o-copy";
											readonly CREATE_CHAT: "o-create-chat";
											readonly CREATE_FILE: "o-create-file";
											readonly CRM_LETTERS: "o-crm-letters";
											readonly CRM: "o-crm";
											readonly CROSSED_EYE: "o-crossed-eye";
											readonly CROWN: "o-crown";
											readonly CURSOR_CLICK: "o-cursor-click";
											readonly CURSORS_STRIKE: "o-cursors-strike";
											readonly DAY_OFF: "o-day-off";
											readonly DELAY: "o-delay";
											readonly DELEGATE: "o-delegate";
											readonly DELIVERY: "o-delivery";
											readonly DEMONSTRATION_ON: "o-demonstration-on";
											readonly DEPARTMENT: "o-department";
											readonly DESIGN: "o-design";
											readonly DEVELOPER_RESOURCES: "o-developer-resources";
											readonly DEVICE_ROTATE: "o-device-rotate";
											readonly DISK_SHARED: "o-disk-shared";
											readonly DISLIKE: "o-dislike";
											readonly DISTRIBUTION: "o-distribution";
											readonly DOCUMENT_UPDATE: "o-document-update";
											readonly DOUBLE_CHECK: "o-double-check";
											readonly DOWNLOAD: "o-download";
											readonly DUPLICATE: "o-duplicate";
											readonly EARTH_WITH_CHECK: "o-earth-with-check";
											readonly EARTH_WITH_CLOCK: "o-earth-with-clock";
											readonly EARTH_WITH_CROSS: "o-earth-with-cross";
											readonly EARTH_WITH_STOP: "o-earth-with-stop";
											readonly EARTH_WITH_TREE: "o-earth-with-tree";
											readonly EARTH: "o-earth";
											readonly EMPTY_BATTERY: "o-empty-battery";
											readonly EMPTY_MESSAGE: "o-empty-message";
											readonly ENTERPRISE: "o-enterprise";
											readonly EXPERT_MODE: "o-expert-mode";
											readonly FAVORITE: "o-favorite";
											readonly FEEDBACK: "o-feedback";
											readonly FILE_WITH_CHECK_2: "o-file-with-check-2";
											readonly FILE_WITH_CHECK: "o-file-with-check";
											readonly FILE_WITH_CLOCK: "o-file-with-clock";
											readonly FILE_SETTINGS: "o-file-settings";
											readonly FILE: "o-file";
											readonly FILTER_2_LINES: "o-filter-2-lines";
											readonly FILTER_FUNNEL: "o-filter-funnel";
											readonly FILTER: "o-filter";
											readonly FIND_FILTERS: "o-find-filters";
											readonly FIRE: "o-fire";
											readonly FIRE_SOLID: "o-fire-solid";
											readonly FLAG_WITH_CROSS: "o-flag-with-cross";
											readonly FLAG: "o-flag";
											readonly FOLDER_24: "o-folder-24";
											readonly FOLDER_PLUS: "o-folder-plus";
											readonly FOLDER_SUCCESS: "o-folder-success";
											readonly FOLDER_WITH_CARD: "o-folder-with-card";
											readonly FOLDER: "o-folder";
											readonly FORM: "o-form";
											readonly FORWARD_10: "o-forward-10";
											readonly FORWARD_15: "o-forward-15";
											readonly FORWARD: "o-forward";
											readonly FREELANCE: "o-freelance";
											readonly FULL_BATTERY: "o-full-battery";
											readonly GIFT: "o-gift";
											readonly GLASSES: "o-glasses";
											readonly GLOBE_EXTRANET: "o-globe-extranet";
											readonly GO_TO_MESSAGE: "o-go-to-message";
											readonly GOOGLE_MAPS: "o-google-maps";
											readonly GRADUATION_CAP: "o-graduation-cap";
											readonly GRAPHS_DIAGRAM: "o-graphs-diagram";
											readonly GROUP: "o-group";
											readonly HAMBURGER_MENU: "o-hamburger-menu";
											readonly HANDSHAKE: "o-handshake";
											readonly HEADSET: "o-headset";
											readonly HEART: "o-heart";
											readonly HIGH_TEMPERATURE: "o-high-temperature";
											readonly HOME_STAR: "o-home-star";
											readonly HOME: "o-home";
											readonly HOURGLASS: "o-hourglass";
											readonly IDEA_LAMP: "o-idea-lamp";
											readonly IMAGE: "o-image";
											readonly IMAGE_PLUS: "o-image-plus";
											readonly INFO_CIRCLE: "o-info-circle";
											readonly INTERVAL: "o-interval";
											readonly INTRANET: "o-intranet";
											readonly INVENTORY_MANAGEMENT: "o-inventory-management";
											readonly INVOICE: "o-invoice";
											readonly ISSUE_INVOICE: "o-issue-invoice";
											readonly ITALIC: "o-italic";
											readonly KANBAN: "o-kanban";
											readonly KEY: "o-key";
											readonly KNOWLEDGE_BASE: "o-knowledge-base";
											readonly LAYERS: "o-layers";
											readonly LEAD: "o-lead";
											readonly LEFT_RIGHT: "o-left-right";
											readonly LIKE: "o-like";
											readonly LINK_SETTINGS: "o-link-settings";
											readonly LINK: "o-link";
											readonly LINKS_LIST: "o-links-list";
											readonly LOCATION_TIME: "o-location-time";
											readonly LOCATION: "o-location";
											readonly LOG_IN: "o-log-in";
											readonly LOG_OUT: "o-log-out";
											readonly LOWER_RIGHT_ARROW: "o-lower-right-arrow";
											readonly MAGIC_WAND: "o-magic-wand";
											readonly MAIL_COUNTER: "o-mail-counter";
											readonly MAIL_FORWARD: "o-mail-forward";
											readonly MAIL_IN_PROGRESS: "o-mail-in-progress";
											readonly MAIL_OPEN: "o-mail-open";
											readonly MAIL_RETURN: "o-mail-return";
											readonly MAIL_SEND: "o-mail-send";
											readonly MAIL: "o-mail";
											readonly MAIN_TOOL: "o-main-tool";
											readonly MAP: "o-map";
											readonly MARKET: "o-market";
											readonly MAXIMIZE: "o-maximize";
											readonly MAXIMIZE_2: "o-maximize-2";
											readonly MAX: "o-max";
											readonly MEETING_POINT: "o-meeting-point";
											readonly MENTION: "o-mention";
											readonly MESSAGE: "o-message";
											readonly MESSAGES: "o-messages";
											readonly MESSENGER_META: "o-messenger-meta";
											readonly MESSENGER: "o-messenger";
											readonly MICROPHONE_OFF: "o-microphone-off";
											readonly MICROPHONE_ON: "o-microphone-on";
											readonly MINIMIZE: "o-minimize";
											readonly MINIMIZE_2: "o-minimize-2";
											readonly MOBILE_CONSTRUCTOR: "o-mobile-constructor";
											readonly MOBILE_SERVICE: "o-mobile-service";
											readonly MOBILE_STARS: "o-mobile-stars";
											readonly MOBILE: "o-mobile";
											readonly MODERATOR: "o-moderator";
											readonly MONEY: "o-money";
											readonly MOON: "o-moon";
											readonly MOVE_TO_CHECKLIST: "o-move-to-checklist";
											readonly MOVE_TO: "o-move-to";
											readonly MULTICHOICE_OFF: "o-multichoice-off";
											readonly MULTICHOICE_ON: "o-multichoice-on";
											readonly MUSIC: "o-music";
											readonly MY_DEALS: "o-my-deals";
											readonly MY_PLAN: "o-my-plan";
											readonly NEUTRAL: "o-neutral";
											readonly NEW_MESSAGE: "o-new-message";
											readonly NEWSFEED: "o-newsfeed";
											readonly NEXT: "o-next";
											readonly NO_WIFI: "o-no-wifi";
											readonly NON_FAVORITE: "o-non-favorite";
											readonly NOTE: "o-note";
											readonly NOTIFICATION_OFF: "o-notification-off";
											readonly NOTIFICATION_SETTINGS: "o-notification-settings";
											readonly NOTIFICATION_WITH_CROSS: "o-notification-with-cross";
											readonly NOTIFICATION: "o-notification";
											readonly NUMBERED_LIST: "o-numbered-list";
											readonly OBSERVER: "o-observer";
											readonly ONLINE_BOOKING: "o-online-booking";
											readonly OPEN_CHANNELS: "o-open-channels";
											readonly OPEN_CHANNELS_CROSS: "o-open-channels-cross";
											readonly OPEN_CHAT: "o-open-chat";
											readonly CHATS_WITH_CHECK: "o-chats-with-check";
											readonly REPLY: "o-reply";
											readonly PACKAGE: "o-package";
											readonly PALETTE: "o-palette";
											readonly PARTNER_NFC: "o-partner-nfc";
											readonly PATH: "o-path";
											readonly PAYMENT_TERMINAL: "o-payment-terminal";
											readonly PAYMENT: "o-payment";
											readonly PERSON_CHECKS: "o-person-checks";
											readonly PERSON_DESCENDING: "o-person-descending";
											readonly PERSON_SEARCH: "o-person-search";
											readonly PERSON_SETTINGS: "o-person-settings";
											readonly PERSON_SPEAK: "o-person-speak";
											readonly PERSON: "o-person";
											readonly PHONE_ADD: "o-phone-add";
											readonly PHONE_BROKEN: "o-phone-broken";
											readonly PHONE_DOWN: "o-phone-down";
											readonly PHONE_IN: "o-phone-in";
											readonly PHONE_OUT: "o-phone-out";
											readonly PHONE_UP: "o-phone-up";
											readonly PIN_LIST: "o-pin-list";
											readonly PIN: "o-pin";
											readonly PING: "o-ping";
											readonly PITCH_ZOOM: "o-pitch-zoom";
											readonly PLANNING: "o-planning";
											readonly POINT_LEFT: "o-point-left";
											readonly POINT_RIGHT: "o-point-right";
											readonly POWER: "o-power";
											readonly PRINTER: "o-printer";
											readonly PROCESSES: "o-processes";
											readonly PRODUCT: "o-product";
											readonly PROMPT_LIBRARY: "o-prompt-library";
											readonly PROMPT_VAR: "o-prompt-var";
											readonly PULSE: "o-pulse";
											readonly QR_CODE: "o-qr-code";
											readonly QUANTITY: "o-quantity";
											readonly QUESTION_L: "o-question-l";
											readonly QUESTION: "o-question";
											readonly QUOTE: "o-quote";
											readonly RECORD_VIDEO: "o-record-video";
											readonly REDO: "o-redo";
											readonly REFRESH: "o-refresh";
											readonly RELATED_TASKS: "o-related-tasks";
											readonly REMOVE_PERSON: "o-remove-person";
											readonly REPEAT_CYCLE: "o-repeat-cycle";
											readonly REPEAT_SALES: "o-repeat-sales";
											readonly REPEAT: "o-repeat";
											readonly RESUME: "o-resume";
											readonly ROBOT: "o-robot";
											readonly ROCKET: "o-rocket";
											readonly RUNNING_MAN: "o-running-man";
											readonly SAD: "o-sad";
											readonly SALE_TAG: "o-sale-tag";
											readonly SCREEN: "o-screen";
											readonly SCRUM: "o-scrum";
											readonly SEARCH: "o-search";
											readonly SEND: "o-send";
											readonly SENDED: "o-sended";
											readonly SERVICES: "o-services";
											readonly SET_COLUMNS: "o-set-columns";
											readonly SETTINGS: "o-settings";
											readonly SHARE_TASK: "o-share-task";
											readonly SHARE: "o-share";
											readonly SHIELD_ATTENTION: "o-shield-attention";
											readonly SHIELD_CHECKED: "o-shield-checked";
											readonly SHIELD: "o-shield";
											readonly SHOPPING_CART: "o-shopping-cart";
											readonly SHUFFLE: "o-shuffle";
											readonly SICK: "o-sick";
											readonly SIGMA_SUMM: "o-sigma-summ";
											readonly SIGN: "o-sign";
											readonly SMART_ACTIVITY: "o-smart-activity";
											readonly SMART_PROCESS: "o-smart-process";
											readonly SMILE: "o-smile";
											readonly SMS: "o-sms";
											readonly SORT_ACTIVITY: "o-sort-activity";
											readonly SORT_CALENDAR: "o-sort-calendar";
											readonly SOUND_OFF: "o-sound-off";
											readonly SOUND_ON: "o-sound-on";
											readonly SPEAKER: "o-speaker";
											readonly SPEED_0_5: "o-speed-0_5";
											readonly SPEED_0_7: "o-speed-0_7";
											readonly SPEED_1: "o-speed-1";
											readonly SPEED_1_2: "o-speed-1_2";
											readonly SPEED_1_5: "o-speed-1_5";
											readonly SPEED_1_7: "o-speed-1_7";
											readonly SPEED_2: "o-speed-2";
											readonly SPEED_METER: "o-speed-meter";
											readonly SPORT_MARATHON: "o-sport-marathon";
											readonly STAGE_MINUS: "o-stage-minus";
											readonly STAGE_PLUS: "o-stage-plus";
											readonly STAGE: "o-stage";
											readonly STAGES: "o-stages";
											readonly STOCK: "o-stock";
											readonly STOP_HAND_CROSSED: "o-stop-hand-crossed";
											readonly STOP_HAND: "o-stop-hand";
											readonly STORAGE: "o-storage";
											readonly STRESS: "o-stress";
											readonly STRIKETHROUGH: "o-strikethrough";
											readonly STRUCTURE_HORIZONTAL: "o-structure-horizontal";
											readonly STRUCTURE_VERTICAL: "o-structure-vertical";
											readonly SUBTASK: "o-subtask";
											readonly SUITCASE: "o-suitcase";
											readonly SUN: "o-sun";
											readonly SWITCH_CAMERA: "o-switch-camera";
											readonly SWITCHER: "o-switcher";
											readonly TABLET: "o-tablet";
											readonly TAG: "o-tag";
											readonly TARIFF_SCANER: "o-tariff-scaner";
											readonly TASK_LIST: "o-task-list";
											readonly TASK: "o-task";
											readonly TELEGRAM: "o-telegram";
											readonly TELEPHONY: "o-telephony";
											readonly TEXT: "o-text";
											readonly THEME: "o-theme";
											readonly THREAD_SINGLE: "o-thread-single";
											readonly THREAD: "o-thread";
											readonly TIMELINE: "o-timeline";
											readonly TIMER_DOT: "o-timer-dot";
											readonly TIMER: "o-timer";
											readonly TOPIC: "o-topic";
											readonly TRANSLATION: "o-translation";
											readonly TRASHCAN: "o-trashcan";
											readonly TREND_DOWN: "o-trend-down";
											readonly TREND_UP: "o-trend-up";
											readonly UNDERLINE: "o-underline";
											readonly UNDO: "o-undo";
											readonly UNLINK: "o-unlink";
											readonly UNPIN: "o-unpin";
											readonly UPLOAD_DOCUMENT: "o-upload-document";
											readonly UPLOAD_FILE: "o-upload-file";
											readonly UPLOAD: "o-upload";
											readonly USER_MASK: "o-user-mask";
											readonly VACATION: "o-vacation";
											readonly WALLET: "o-wallet";
											readonly WHATSAPP: "o-whatsapp";
											readonly WIFI: "o-wifi";
											readonly WINDOW_FLAG: "o-window-flag";
											readonly WINDOW_RING: "o-window-ring";
											readonly YANDEX_MAPS: "o-yandex-maps";
											readonly ZOOM_IN: "o-zoom-in";
											readonly ZOOM_OUT: "o-zoom-out";
											readonly ARROW_DOWN_L: "arrow-down-l";
											readonly ARROW_DOWN_M: "arrow-down-m";
											readonly ARROW_DOWN_S: "arrow-down-s";
											readonly ARROW_DOWN_XS: "arrow-down-xs";
											readonly ARROW_LEFT_L: "arrow-left-l";
											readonly ARROW_LEFT_M: "arrow-left-m";
											readonly ARROW_LEFT_S: "arrow-left-s";
											readonly ARROW_LEFT_XS: "arrow-left-xs";
											readonly ARROW_RIGHT_L: "arrow-right-l";
											readonly ARROW_RIGHT_M: "arrow-right-m";
											readonly ARROW_RIGHT_S: "arrow-right-s";
											readonly ARROW_RIGHT_XS: "arrow-right-xs";
											readonly ARROW_TOP_L: "arrow-top-l";
											readonly ARROW_TOP_M: "arrow-top-m";
											readonly ARROW_TOP_S: "arrow-top-s";
											readonly ARROW_TOP_XS: "arrow-top-xs";
											readonly BAN_L: "ban-l";
											readonly BAN_M: "ban-m";
											readonly BAN_S: "ban-s";
											readonly BAN_XS: "ban-xs";
											readonly CHECK_L: "check-l";
											readonly CHECK_M: "check-m";
											readonly CHECK_S: "check-s";
											readonly CHECK_XS: "check-xs";
											readonly CHEVRON_DOWN_L: "chevron-down-l";
											readonly CHEVRON_DOWN_M: "chevron-down-m";
											readonly CHEVRON_DOWN_S: "chevron-down-s";
											readonly CHEVRON_DOWN_XS: "chevron-down-xs";
											readonly CHEVRON_LEFT_L: "chevron-left-l";
											readonly CHEVRON_LEFT_M: "chevron-left-m";
											readonly CHEVRON_LEFT_S: "chevron-left-s";
											readonly CHEVRON_LEFT_XS: "chevron-left-xs";
											readonly CHEVRON_RIGHT_L: "chevron-right-l";
											readonly CHEVRON_RIGHT_M: "chevron-right-m";
											readonly CHEVRON_RIGHT_S: "chevron-right-s";
											readonly CHEVRON_RIGHT_XS: "chevron-right-xs";
											readonly CHEVRON_TOP_L: "chevron-top-l";
											readonly CHEVRON_TOP_M: "chevron-top-m";
											readonly CHEVRON_TOP_S: "chevron-top-s";
											readonly CHEVRON_TOP_XS: "chevron-top-xs";
											readonly COLLAPSE_L: "collapse-l";
											readonly COLLAPSE_M: "collapse-m";
											readonly COLLAPSE_S: "collapse-s";
											readonly COLLAPSE_XS: "collapse-xs";
											readonly CROSS_L: "cross-l";
											readonly CROSS_M: "cross-m";
											readonly CROSS_S: "cross-s";
											readonly CROSS_XS: "cross-xs";
											readonly DRAG_L: "drag-l";
											readonly DRAG_M: "drag-m";
											readonly DRAG_S: "drag-s";
											readonly DRAG_XS: "drag-xs";
											readonly EDIT_L: "edit-l";
											readonly EDIT_M: "edit-m";
											readonly EDIT_S: "edit-s";
											readonly EDIT_XS: "edit-xs";
											readonly EXCLAMATION_L: "exclamation-l";
											readonly EXCLAMATION_M: "exclamation-m";
											readonly EXCLAMATION_S: "exclamation-s";
											readonly EXCLAMATION_XS: "exclamation-xs";
											readonly EXCLAMATION_CIRCLE: "o-exclamation-circle";
											readonly EXPAND_L: "expand-l";
											readonly EXPAND_M: "expand-m";
											readonly EXPAND_S: "expand-s";
											readonly EXPAND_XS: "expand-xs";
											readonly FILTER_2_L: "filter-2-l";
											readonly FILTER_2_M: "filter-2-m";
											readonly FILTER_2_S: "filter-2-s";
											readonly FILTER_2_XS: "filter-2-xs";
											readonly GO_TO_L: "go-to-l";
											readonly GO_TO_M: "go-to-m";
											readonly GO_TO_S: "go-to-s";
											readonly GO_TO_XS: "go-to-xs";
											readonly LOCK_L: "lock-l";
											readonly LOCK_M: "lock-m";
											readonly LOCK_S: "lock-s";
											readonly LOCK_XS: "lock-xs";
											readonly LOCK_2: "lock-2";
											readonly MINUS_L: "minus-l";
											readonly MINUS_M: "minus-m";
											readonly MINUS_S: "minus-s";
											readonly MINUS_XS: "minus-xs";
											readonly MORE_L: "more-l";
											readonly MORE_M: "more-m";
											readonly MORE_S: "more-s";
											readonly MORE_XS: "more-xs";
											readonly PAUSE_L: "pause-l";
											readonly PAUSE_M: "pause-m";
											readonly PAUSE_S: "pause-s";
											readonly PAUSE_XS: "pause-xs";
											readonly PLAY_L: "play-l";
											readonly PLAY_M: "play-m";
											readonly PLAY_S: "play-s";
											readonly PLAY_XS: "play-xs";
											readonly PLUS_L: "plus-l";
											readonly PLUS_M: "plus-m";
											readonly PLUS_S: "plus-s";
											readonly PLUS_XS: "plus-xs";
											readonly STOP_L: "stop-l";
											readonly STOP_M: "stop-m";
											readonly STOP_S: "stop-s";
											readonly STOP_XS: "stop-xs";
											readonly UNLOCK_L: "unlock-l";
											readonly UNLOCK_M: "unlock-m";
											readonly UNLOCK_S: "unlock-s";
											readonly UNLOCK_XS: "unlock-xs";
											readonly SETTINGS_L: "settings-l";
											readonly SETTINGS_M: "settings-m";
											readonly SETTINGS_S: "settings-s";
											readonly SETTINGS_XS: "settings-xs";
											readonly AI_PROCESS: "ai-process";
											readonly AUTO_SELECTION: "auto-selection";
											readonly BUSINESS_PROCESS_MONEY: "business-process-money";
											readonly CALL_BACK: "call-back";
											readonly COLLAB_ADD: "collab-add";
											readonly CONTACT_DETAILS: "contact-details";
											readonly CONTRAST: "contrast";
											readonly CRM_FIELD_EXCEPT: "crm-field-except";
											readonly CRM_FIELD_LINKED: "crm-field-linked";
											readonly CRM_FIELD_SIMPLE: "crm-field-simple";
											readonly CUSTOMIZATION: "customization";
											readonly DDOS_ATTACK: "ddos-attack";
											readonly DELETE_EVENT: "delete-event";
											readonly DELIVERY_WITH_ITEM: "delivery-with-item";
											readonly DIGITS_24: "digits-24";
											readonly DOTS: "dots";
											readonly FEEDBACK_FORM: "feedback-form";
											readonly IP_ADDRESS: "ip-address";
											readonly IP_ADDRESS_CROSSED: "ip-address-crossed";
											readonly LETTER_SORT_DOWN: "letter-sort-down";
											readonly LETTER_SORT_UP: "letter-sort-up";
											readonly LIST_AI: "list-ai";
											readonly LOGO_ANDROID: "logo-android";
											readonly LOGO_APPLE: "logo-apple";
											readonly MULTI_PAGE_FORM: "multi-page-form";
											readonly NO_SCREENSHOT: "no-screenshot";
											readonly ONLINE_EVENTS: "online-events";
											readonly PAYMENT_AND_DELIVERY: "o-payment-and-delivery";
											readonly PERSONAL_FORM: "personal-form";
											readonly PRIVATE_MESSAGE: "private-message";
											readonly PROCESS: "process";
											readonly PROCESS_STOP: "process-stop";
											readonly PRODUCTS_CUBE: "products-cube";
											readonly PRODUCTS_PAYMENT: "products-payment";
											readonly PRODUCTS_PHOTO: "products-photo";
											readonly PRODUCTS_SHIRT: "products-shirt";
											readonly PRODUCTS_QUICK_CRM_FILL: "products-quick-crm-fill";
											readonly RECEIPT: "receipt";
											readonly RECEIPT_NOTE: "receipt-note";
											readonly RECORD_ON: "record-on";
											readonly REGISTRATION_ON_SITE: "registration-on-site";
											readonly SCREEN_PHONE: "screen-phone";
											readonly SERVER_SETTINGS: "server-settings";
											readonly SPEAKER_ADD: "speaker-add";
											readonly TEMPLATE_TASK: "template-task";
											readonly TEXT_FORMAT_BOTTOM: "text-format-bottom";
											readonly TEXT_FORMAT_CANCEL: "text-format-cancel";
											readonly TEXT_FORMAT_TOP: "text-format-top";
											readonly TEXT_FORMAT_TOP_LEFT: "text-format-top-left";
											readonly TEXT_FORMAT_TOP_RIGHT: "text-format-top-right";
											readonly TRAINEE: "trainee";
											readonly USER_PROFILE: "user-profile";
											readonly VERIFICATION: "verification";
											readonly VIRTUAL_SERVER: "virtual-server";
											readonly VIRTUAL_STORAGE: "virtual-storage";
											readonly VK_LEAD_FORM: "vk-lead-form";
											readonly WATERMARK: "watermark";
											readonly WIKI: "wiki";
											readonly POLL: "poll";
											readonly ACTION_REQUIRED: "action-required";
											readonly AI_INTERNET_SEARCH: "ai-internet-search";
											readonly AI_REFLECTION: "ai-reflection";
											readonly CONTACT_CENTER: "contact-center";
											readonly DELETE_PERSON: "delete-person";
											readonly DIGITS_123: "digits123";
											readonly LOCATION_PLUS: "o-location-plus";
											readonly TRANSCRIPTION: "transcription";
											readonly AUTO_CHECK_IN: "auto-check-in";
											readonly BROOM: "broom";
											readonly CHECK_DEFERRED: "check-deferred";
											readonly CHECK_IN_CANCEL: "check-in-cancel";
											readonly CHECK_IN_NEGATIVE: "check-in-negative";
											readonly COMPASS: "compass";
											readonly FACE_IDENT: "face-ident";
											readonly FINGERPRINT: "fingerprint";
											readonly GRAPHS_SETTINGS: "graphs-settings";
											readonly KEYBOARD: "o-keyboard";
											readonly MEDIA_MESSAGE: "media-message";
											readonly MOBILE_SELECTED: "mobile-selected";
											readonly NO_COMPASS: "no-compass";
											readonly PERSON_DETECT: "person-detect";
											readonly REPLY_ALL: "reply-all";
											readonly SCREEN_SELECTED: "screen-selected";
											readonly SCREEN_SHARE_PAUSE: "screen-share-pause";
											readonly SIGN_DEFAULT: "sign-default";
											readonly SIZE_W_L: "size-w-l";
											readonly STATISTICS_ARROW: "statistics-arrow";
											readonly STICKER: "sticker";
											readonly BROWSER: "browser";
											readonly MORE_VERTICAL_XS: "more-vertical-xs";
											readonly MORE_VERTICAL_S: "more-vertical-s";
											readonly MORE_VERTICAL_M: "more-vertical-m";
											readonly MORE_VERTICAL_L: "more-vertical-l";
											readonly DATABASE: "o-database";
											readonly CLIENT_CHAT: "o-client-chat";
											readonly LEGAL_PROCESSES: "o-legal-processes";
											readonly MARKETING: "o-marketing";
											readonly ROLES_LIBRARY: "o-roles-library";
											readonly AI_ROBOT: "o-ai-robot";
											readonly CONDITION: "o-condition";
											readonly DATA_READING: "o-data-reading";
											readonly FRAME_CREATE: "o-frame-create";
											readonly MCP: "o-mcp";
											readonly MCP_LETTERS: "o-mcp-letters";
											readonly MERGE: "o-merge";
											readonly STICKER_SMILE: "o-sticker-smile";
											readonly CLIENT_LETTER: "o-client-letter";
											readonly CONNECTION: "o-connection";
											readonly COPIED: "o-copied";
											readonly CRM_ONLINE_STORE: "o-crm-online-store";
											readonly CRM_PAYMENT_AND_DELIVERY: "o-crm-payment-and-delivery";
											readonly LIGHTNING_PLUS: "o-lightning-plus";
											readonly UNC_1: "o-unc-1";
											readonly DOCUMENT_SIGN: "o-document-sign";
											readonly BLACK_LIST: "o-black-list";
											readonly IMPORTANT_TASK: "o-important-task";
											readonly ADD_DATABASE: "o-add-database";
											readonly BANK_CARD: "o-bank-card";
											readonly CIRCLECHECK_FORWARD: "o-circlecheck-forward";
											readonly CROWN_1: "o-crown-1";
											readonly DIAL_10: "o-dial-10";
											readonly DIAL_20: "o-dial-20";
											readonly DOCUMENT_LINK: "o-document-link";
											readonly DOCUMENT_PRINT: "o-document-print";
											readonly LIST_AI_2: "o-list-ai-2";
											readonly PARTS_RECORD: "o-parts-record";
											readonly PARTS_RECORD_PLAY: "o-parts-record-play";
											readonly PARTS_RECORD_STOP: "o-parts-record-stop";
											readonly PLANNING_2: "o-planning-2";
											readonly SEEN_ITEMS: "o-seen-items";
											readonly SHOP_ORDER: "o-shop-order";
											readonly SSO: "o-sso";
											readonly TABLE: "o-table";
											readonly TASK_FIRE: "o-task-fire";
											readonly UNIVERSAL_ACCESS: "o-universal-access";
											readonly VISITED_ITEMS: "o-visited-items";
											readonly WEBHOOK: "o-webhook";
											readonly TEXT_FORMAT_RESET: "o-text-format-reset";
											readonly SPOILER: "o-spoiler";
											readonly OPEN_NEW: "o-open-new";
											readonly LIST_VIEWER: "o-list-viewer";
											readonly VIDEO_RECORD_2: "o-video-record-2";
											readonly THREE_PERSONS_CHECK: "o-three-persons-check";
											readonly PACKAGE_RECEIVE: "o-package-receive";
											readonly PACKAGE_CANCEL: "o-package-cancel";
											readonly LOWER_LEFT_ARROW: "o-lower-left-arrow";
											readonly MAIL_PLUS: "o-mail-plus";
											readonly MESSAGES_MULTI: "o-messages-multi";
											readonly CRM_FORM: "o-crm-form";
											readonly BITRIX_GPT: "bitrix-gpt";
											readonly RECENT_ITEMS: "o-recent-items";
											readonly SET_KANBAN: "o-set-kanban";
											readonly TEMPLATE_PLUS: "o-template-plus";
											readonly O_TEMPLATE_TASK: "o-template-task";
											readonly COOKIES: "o-cookies";
											readonly PAGES: "o-pages";
											readonly VIBECODE_CATALOG: "o-vibecode-catalog";
											readonly VIBE_BLACKHOLE: "o-vibe-blackhole";
											readonly COMMANDS: "o-commands";
											readonly FILE_WITH_CALENDAR: "o-file-with-calendar";
											readonly FILE_WITH_CROWN: "o-file-with-crown";
											readonly FILE_WITH_PERSON: "o-file-with-person";
											readonly NO_CLOUD_SYNC: "o-no-cloud-sync";
											readonly A_LETTER_SORT_DOWN: "o-a-letter-sort-down";
											readonly A_LETTER_SORT_UP: "o-a-letter-sort-up";
											readonly ADD_TO_CHAT: "o-add-to-chat";
											readonly AI_PROJECTS: "o-ai-projects";
											readonly AI_PROJECTS_2: "o-ai-projects-2";
											readonly AI_STARS_QUESTION_2: "o-ai-stars-question-2";
											readonly AI_TWO_STARS: "o-ai-two-stars";
											readonly ALIGN_IMAGE_CENTER: "o-align-image-center";
											readonly ALIGN_IMAGE_LEFT: "o-align-image-left";
											readonly ALIGN_IMAGE_RIGHT: "o-align-image-right";
											readonly BACK: "o-back";
											readonly BALL_ONE: "o-ball-one";
											readonly BEER: "o-beer";
											readonly BITRIX_GPT_ROUND: "o-bitrix-gpt-round";
											readonly BLOCK_INSERTION: "o-block-insertion";
											readonly BOOK_OPEN: "o-book-open";
											readonly BOTTOM_TOP_COLLAPSE_L: "o-bottom-top-collapse-l";
											readonly BOTTOM_TOP_COLLAPSE_M: "o-bottom-top-collapse-m";
											readonly BOTTOM_TOP_COLLAPSE_S: "o-bottom-top-collapse-s";
											readonly BOTTOM_TOP_COLLAPSE_XS: "o-bottom-top-collapse-xs";
											readonly BRANCH_NETWORK: "o-branch-network";
											readonly CAKE_CELEBRATING: "o-cake-celebrating";
											readonly CHANGE_PLACES: "o-change-places";
											readonly CLAW: "o-claw";
											readonly CLOUD_SYNC_CROSS: "o-cloud-sync-cross";
											readonly COLLECTION: "o-collection";
											readonly COLUMNS_SIDEBAR_PENDING_LEFT: "o-columns-sidebar-pending-left";
											readonly COMPANY_PLUS: "o-company-plus";
											readonly COMPANY_SEND: "o-company-send";
											readonly CONTACT_SEND: "o-contact-send";
											readonly COPY_LINK: "o-copy-link";
											readonly CORE: "o-core";
											readonly CRM_OPTIONAL_ACCEPTED: "o-crm-optional-accepted";
											readonly CRM_OPTIONAL_NOT_ACCEPTED: "o-crm-optional-not-accepted";
											readonly CRM_REQUIRED_CONSENT: "o-crm-required-consent";
											readonly CROWN_FORWARD: "o-crown-forward";
											readonly CUP_WINNER: "o-cup-winner";
											readonly DEEP_SEARCH_AI: "o-deep-search-ai";
											readonly DESKTOP_MACOS: "o-desktop-macos";
											readonly DESKTOP_WINDOWS: "o-desktop-windows";
											readonly DISCOUNT: "o-discount";
											readonly DO_NOT_USE_CAPTCHA: "o-do-not-use-captcha";
											readonly EMPLOYEE: "o-employee";
											readonly EXCEL: "o-excel";
											readonly EXPORT: "o-export";
											readonly FILL_OUT_AGAIN: "o-fill-out-again";
											readonly FLOWER: "o-flower";
											readonly FOLDERS: "o-folders";
											readonly FUNCTION: "o-function";
											readonly GALAXY: "o-galaxy";
											readonly GALAXY_SERVER: "o-galaxy-server";
											readonly GRAPHS_LINK: "o-graphs-link";
											readonly HANDSHAKE_SEND: "o-handshake-send";
											readonly HEADLINES: "o-headlines";
											readonly HEADLINES_H1: "o-headlines-h1";
											readonly HEADLINES_H2: "o-headlines-h2";
											readonly HEADLINES_H3: "o-headlines-h3";
											readonly HEADLINES_H4: "o-headlines-h4";
											readonly HEADLINES_H5: "o-headlines-h5";
											readonly HIDE_1: "o-hide-1";
											readonly HIDE_2: "o-hide-2";
											readonly IMAGE_SMALL: "o-image-small";
											readonly IMPORT: "o-import";
											readonly LEAD_SEND: "o-lead-send";
											readonly LIBRARY_BASE: "o-library-base";
											readonly LINK_UPDATE: "o-link-update";
											readonly LIST_TASKS_ADD: "o-list-tasks-add";
											readonly LOGIN_HISTORY: "o-login-history";
											readonly MARTINI_GLASS: "o-martini-glass";
											readonly MESSAGE_TO: "o-message-to";
											readonly MESSENGER_SEND: "o-messenger-send";
											readonly MICROPHONE_AI: "o-microphone-ai";
											readonly MICROPHONE_SOUNDS_AI: "o-microphone-sounds-ai";
											readonly MOBILE_FILL: "o-mobile-fill";
											readonly MONEY_PRIZE: "o-money-prize";
											readonly MY_DEALS_SEND: "o-my-deals-send";
											readonly ONLINE_BANK: "o-online-bank";
											readonly OPEN_SEQUENCE: "o-open-sequence";
											readonly OUTLINE_ICON_BUSINESS_PROCESS_PROGRESS: "o-outline-icon-business-process-progress";
											readonly PERSON_MENTION: "o-person-mention";
											readonly PERSON_OFFICE: "o-person-office";
											readonly PLAY_WAVES: "o-play-waves";
											readonly PLUG_LEFT: "o-plug-left";
											readonly PLUG_RIGHT: "o-plug-right";
											readonly PREVIOUS: "o-previous";
											readonly RADIANT: "o-radiant";
											readonly RECENT_CARDS: "o-recent-cards";
											readonly RECENT_CHATS: "o-recent-chats";
											readonly RECORD_VIDEO_AI: "o-record-video-ai";
											readonly REDIRECT: "o-redirect";
											readonly REVEAL_1: "o-reveal-1";
											readonly REVEAL_2: "o-reveal-2";
											readonly SAVE_TEMPLATE: "o-save-template";
											readonly SAVE_TEMPLATE_PLUS: "o-save-template-plus";
											readonly SCREEN_NO_SHARE: "o-screen-no-share";
											readonly SCREEN_SHARE: "o-screen-share";
											readonly SEARCH_AND_RAG: "o-search-and-rag";
											readonly SEND_VIA_BITRIX: "o-send-via-bitrix";
											readonly SERVICE: "o-service";
											readonly SIGNAL: "o-signal";
											readonly SLASH: "o-slash";
											readonly START_EDUCATION: "o-start-education";
											readonly STRESS_NO: "o-stress-no";
											readonly SUBSCRIPT: "o-subscript";
											readonly SUBSCRIPTION: "o-subscription";
											readonly SUPERSCRIPT: "o-superscript";
											readonly SWITCH_DEVICE: "o-switch-device";
											readonly TARIFF: "o-tariff";
											readonly TEAMS: "o-teams";
											readonly THREADS: "o-threads";
											readonly THREE_SQUARES: "o-three-squares";
											readonly TOP_BOTTOM_EXPAND_L: "o-top-bottom-expand-l";
											readonly TOP_BOTTOM_EXPAND_M: "o-top-bottom-expand-m";
											readonly TOP_BOTTOM_EXPAND_S: "o-top-bottom-expand-s";
											readonly TOP_BOTTOM_EXPAND_XS: "o-top-bottom-expand-xs";
											readonly TRASHCAN_TIMER: "o-trashcan-timer";
											readonly VIBE_PLUS: "o-vibe-plus";
											readonly VIBECODE: "o-vibecode";
											readonly VIDEO_RECORD: "o-video-record";
											readonly VIDEO_RECORD_3: "o-video-record-3";
											readonly VIDEO_RECORD_4: "o-video-record-4";
											readonly VIDEO_RECORD_5: "o-video-record-5";
										}>;
									};
									template: string;
								};
							};
							props: {
								dialogId: {
									type: StringConstructor;
									required: boolean;
								};
								dateMessage: {
									type: StringConstructor;
									default: string;
								};
								withDate: {
									type: BooleanConstructor;
									default: boolean;
								};
								selected: {
									type: BooleanConstructor;
									required: boolean;
								};
								query: {
									type: StringConstructor;
									default: string;
								};
								selfChatReplace: {
									type: BooleanConstructor;
									default: boolean;
								};
								titleTwoLine: {
									type: BooleanConstructor;
									default: boolean;
								};
								active: {
									type: BooleanConstructor;
									default: boolean;
								};
								navIndex: {
									type: NumberConstructor;
									default: null;
								};
							};
							emits: string[];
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
								dialog(): import("im.v2.model").ImModelChat;
								isChat(): boolean;
								isUser(): boolean;
								needToReplaceSelfChat(): boolean;
								avatarType(): string;
								titleType(): string;
								position(): string;
								userItemText(): string;
								chatItemText(): string;
								itemText(): string;
								itemTextForTitle(): string;
								selfChatText(): string;
								formattedDate(): string | null;
							};
							methods: {
								onClick(event: PointerEvent): void;
								onRightClick(event: PointerEvent): void;
								formatDate(date: Date): string;
								loc(phraseCode: string): string;
							};
							template: string;
						};
						SearchEmptyState: {
							name: string;
							components: {
								BaseEmptyState: {
									name: string;
									props: {
										title: {
											type: StringConstructor;
											required: boolean;
										};
										subtitle: {
											type: StringConstructor;
											default: string;
										};
									};
									template: string;
								};
							};
							methods: {
								loc(phraseCode: string): string;
							};
							template: string;
						};
						RecentEmptyState: {
							name: string;
							components: {
								BaseEmptyState: {
									name: string;
									props: {
										title: {
											type: StringConstructor;
											required: boolean;
										};
										subtitle: {
											type: StringConstructor;
											default: string;
										};
									};
									template: string;
								};
							};
							methods: {
								loc(phraseCode: string): string;
							};
							template: string;
						};
						RecentUsersCarousel: {
							name: string;
							components: {
								CarouselUser: {
									name: string;
									components: {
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
												user(): import("im.v2.model").ImModelUser;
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
									};
									props: {
										userDialogId: {
											type: StringConstructor;
											required: boolean;
										};
										selected: {
											type: BooleanConstructor;
											default: boolean;
										};
										active: {
											type: BooleanConstructor;
											default: boolean;
										};
										navIndex: {
											type: NumberConstructor;
											default: null;
										};
									};
									emits: string[];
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
										user(): import("im.v2.model").ImModelUser;
										name(): string;
										fullName(): string;
										isExtranet(): boolean;
									};
									created(): void;
									beforeUnmount(): void;
									methods: {
										onClick(event: any): void;
										onRightClick(event: any): void;
										getEmitter(): BX.Event.EventEmitter;
									};
									template: string;
								};
								SelfChat: {
									name: string;
									props: {
										dialogId: {
											type: StringConstructor;
											required: boolean;
										};
										active: {
											type: BooleanConstructor;
											default: boolean;
										};
										navIndex: {
											type: NumberConstructor;
											default: null;
										};
									};
									emits: string[];
									computed: {
										name(): string;
									};
									created(): void;
									beforeUnmount(): void;
									methods: {
										onClick(event: any): void;
										getEmitter(): BX.Event.EventEmitter;
									};
									template: string;
								};
							};
							props: {
								itemsWithNotesFirst: string[];
								activeNavIndex: {
									type: NumberConstructor;
									default: null;
								};
								navIndexBase: {
									type: NumberConstructor;
									default: null;
								};
								searchAreaId: {
									type: StringConstructor;
									default: null;
								};
							};
							emits: string[];
							computed: {
								notesDialogId(): string | null;
								userDialogIds(): string[];
								withAriaNavigation(): boolean;
								groupId(): string | null;
								groupTitleId(): string | null;
							};
							methods: {
								getNavIndex(tileIndex: number): number | null;
								isActive(tileIndex: number): boolean;
								getOptionId(dialogId: string, tileIndex: number): string | null;
								isChat(dialogId: string): boolean;
								loc(key: string): string;
							};
							template: string;
						};
						Loader: {
							name: string;
							mounted(): void;
							beforeUnmount(): void;
							template: string;
						};
					};
					props: {
						searchResult: {
							type: ArrayConstructor;
							default: () => never[];
						};
						recentItems: {
							type: ArrayConstructor;
							default: () => never[];
						};
						isRecentLoading: {
							type: BooleanConstructor;
							default: boolean;
						};
						query: {
							type: StringConstructor;
							default: string;
						};
						searchMode: {
							type: BooleanConstructor;
							required: boolean;
						};
						showUsersCarousel: {
							type: BooleanConstructor;
							default: boolean;
						};
						withKeyboardNavigation: {
							type: BooleanConstructor;
							default: boolean;
						};
						searchAreaId: {
							type: StringConstructor;
							default: null;
						};
						parentChatId: {
							type: NumberConstructor;
							default: number;
						};
						visibleItemsLimit: {
							type: NumberConstructor;
							default: null;
						};
						withOwnScroll: {
							type: BooleanConstructor;
							default: boolean;
						};
						withOwnEmptyState: {
							type: BooleanConstructor;
							default: boolean;
						};
						withOwnListbox: {
							type: BooleanConstructor;
							default: boolean;
						};
						withOwnNavigation: {
							type: BooleanConstructor;
							default: boolean;
						};
						activeNavIndex: {
							type: NumberConstructor;
							default: null;
						};
						isCursorVisible: {
							type: BooleanConstructor;
							default: boolean;
						};
						navIndexBase: {
							type: NumberConstructor;
							default: number;
						};
						groupTitleId: {
							type: StringConstructor;
							default: null;
						};
					};
					emits: string[];
					data(): BX.JsonObject;
					computed: {
						layout(): BX.Messenger.v2.Model.ImModelLayout;
						layoutName(): import("im.v2.const").LayoutType;
						chatEntityId(): string;
						cleanQuery(): string;
						showLatestSearchResult(): boolean;
						carouselItems(): string[];
						isCarouselVisible(): boolean;
						visibleSearchResult(): import("../../../lib/search/src/registry").SearchResultItem[];
						isEmptyState(): boolean;
						isEmptyRecentState(): boolean;
						hasRecentSearchSection(): boolean;
						navigationOrder(): BX.Messenger.v2.Component.NavigationDescriptor[];
						carouselNavIndexBase(): number | null;
						listNavIndexBase(): number;
						carouselSectionHeadNavIndexes(): string | null;
						listSectionHeadNavIndex(): number | null;
						highlightedNavIndex(): number | null;
						withAriaNavigation(): boolean;
						resultsContainerRole(): string | null;
						resultsContainerId(): string | null;
						resultsContainerLabel(): string | null;
						resultsContainerLabelledBy(): string | null;
						resultsTestId(): string | null;
						scrollWrapper(): string;
						recentGroupId(): string | null;
						recentGroupTitleId(): string | null;
						activeDescendantId(): string | null;
					};
					watch: {
						cleanQuery(): void;
						searchMode(newValue: boolean): void;
						navigationOrder(): void;
						withOwnNavigation(): void;
						activeDescendantId(activeDescendantId: string | null): void;
						chatEntityId(newEntityId: string, oldEntityId: string): void;
					};
					created(): void;
					beforeUnmount(): void;
					methods: {
						applyNavigationOwnership(): void;
						subscribeToKeyChannel(): void;
						unsubscribeFromKeyChannel(): void;
						publishNavigationOrder(): void;
						onOpenContextMenu(event: any): void;
						onScroll(): void;
						onClickRecentChatItem(event: {
							dialogId: string;
							nativeEvent: KeyboardEvent;
						}): boolean;
						onClickRecentSearchItem(event: {
							dialogId: string;
							nativeEvent: KeyboardEvent;
						}): boolean;
						onClickSearchResultItem(event: {
							dialogId: string;
							nativeEvent: KeyboardEvent;
						}, itemIndex: number): boolean;
						onClickItem(event: {
							dialogId: string;
							nativeEvent: KeyboardEvent;
						}): boolean;
						onKeyPressed(event: BX.Event.BaseEvent): void;
						onPressEnterKey(keyboardEvent: KeyboardEvent): void;
						onSearchKeyDown(event: BX.Event.BaseEvent): void;
						onSearchInputBlur(event: BX.Event.BaseEvent): void;
						publishActiveDescendant(activeDescendantId: string | null): void;
						isCursorShownByKey(keyboardEvent: KeyboardEvent): boolean;
						moveCursorByKey(keyboardEvent: KeyboardEvent): boolean;
						openActiveItemByKey(keyboardEvent: KeyboardEvent): boolean;
						openItemByNavIndex(navIndex: number, keyboardEvent: KeyboardEvent): void;
						openItemAtNavIndex(navIndex: number | null, keyboardEvent: KeyboardEvent): boolean;
						openItemBySection(itemToOpen: BX.Messenger.v2.Component.NavigationDescriptor, keyboardEvent: KeyboardEvent, navIndex: number): boolean;
						isCursorInCarousel(): boolean;
						settleFocusHandoff(newEntityId: string, oldEntityId: string): void;
						updateNavigationOrder(): void;
						resetNavigationCursor(): void;
						changeCursorPosition(moveCursor: () => void): void;
						syncActiveNavIndex(): void;
						bringActiveItemIntoView(): void;
						toPublishedNavIndex(navIndex: number | null): number | null;
						getListNavIndex(itemIndex: number): number | null;
						isListItemActive(itemIndex: number): boolean;
						getListOptionId(dialogId: string, itemIndex: number): string | null;
						getEmitter(): BX.Event.EventEmitter;
						loc(key: string): string;
					};
					template: string;
				};
			};
			props: {
				query: {
					type: StringConstructor;
					default: string;
				};
				searchMode: {
					type: BooleanConstructor;
					required: boolean;
				};
				showUsersCarousel: {
					type: BooleanConstructor;
					default: boolean;
				};
				withKeyboardNavigation: {
					type: BooleanConstructor;
					default: boolean;
				};
				searchAreaId: {
					type: StringConstructor;
					default: null;
				};
				recentSectionType: {
					type: StringConstructor;
					default: string;
				};
				parentChatId: {
					type: NumberConstructor;
					default: number;
				};
				folderId: {
					type: NumberConstructor;
					default: null;
				};
				additionalSearchParams: {
					type: ObjectConstructor;
					default: () => {};
				};
				visibleItemsLimit: {
					type: NumberConstructor;
					default: null;
				};
				withOwnScroll: {
					type: BooleanConstructor;
					default: boolean;
				};
				withOwnEmptyState: {
					type: BooleanConstructor;
					default: boolean;
				};
				withOwnListbox: {
					type: BooleanConstructor;
					default: boolean;
				};
				withOwnNavigation: {
					type: BooleanConstructor;
					default: boolean;
				};
				activeNavIndex: {
					type: NumberConstructor;
					default: null;
				};
				isCursorVisible: {
					type: BooleanConstructor;
					default: boolean;
				};
				navIndexBase: {
					type: NumberConstructor;
					default: number;
				};
				groupTitleId: {
					type: StringConstructor;
					default: null;
				};
			};
			emits: string[];
			data(): BX.JsonObject;
			computed: {
				layoutName(): import("im.v2.const").LayoutType;
				preparedQuery(): string;
			};
			watch: {
				preparedQuery(newQuery: string): void;
				searchMode(newValue: boolean): void;
			};
			created(): void;
			beforeUnmount(): void;
			methods: {
				loadLatestSearchResults(): Promise<void>;
				startSearch(query: string): void;
				cleanSearchResult(): void;
				searchOnServer(query: string): Promise<void>;
				sendSearchResultAnalytics(): void;
				stopLoader(): void;
				initContextMenu(): void;
				onOpenContextMenu(event: {
					dialogId: string;
					target: HTMLElement;
				}): void;
				closeContextMenu(): void;
				openItemByNavIndex(navIndex: number, keyboardEvent: KeyboardEvent): void;
				onClickItem(event: {
					dialogId: string;
				}): void;
				onOpenItem(event: {
					dialogId: string;
				}): void;
				onCloseSearch(): void;
				onActiveNavIndexChanged(navIndex: number | null): void;
				getEmitter(): any;
			};
			template: string;
		};
		SortSwitcher: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			sort: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Service.MessageSearchSort>;
				required: true;
			};
			groupTitleId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
		}>, {
			AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
			ButtonSize: typeof BX.Vue3.Components.ButtonSize;
			menuOptions: {
				bindElement: HTMLElement | null;
				className: string;
				items: {
					title: string;
					isSelected: boolean;
					dataset: {
						testid: string;
					};
					onClick: () => void;
				}[];
			} | null;
		}, {
			isMenuShown: boolean;
			triggerId: string;
		}, {
			triggerText(): string;
		}, {
			getTriggerButton(): HTMLElement | null;
			markTriggerAsMenuButton(): void;
			onTriggerClick(): void;
			buildMenuOptions(): {
				bindElement: HTMLElement | null;
				className: string;
				items: {
					title: string;
					isSelected: boolean;
					dataset: {
						testid: string;
					};
					onClick: () => void;
				}[];
			};
			loc(phraseCode: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "update:sort"[], "update:sort", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			sort: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Service.MessageSearchSort>;
				required: true;
			};
			groupTitleId: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
		}>> & Readonly<{
			"onUpdate:sort"?: ((...args: any[]) => any) | undefined;
		}>, {
			groupTitleId: string | null;
		}, {}, {
			BMenu: {
				name: string;
				props: {
					id: {
						type: StringConstructor;
						default: () => string;
					};
					options: {
						type: import("../../../../../../../../ui/install/js/ui/system/menu/src").MenuOptions;
						required: boolean;
					};
				};
				emits: string[];
				computed: {
					menuOptions(): import("../../../../../../../../ui/install/js/ui/system/menu/src").MenuOptions;
					defaultOptions(): import("../../../../../../../../ui/install/js/ui/system/menu/src").MenuOptions;
				};
				watch: {
					'options.items': {
						deep: boolean;
						handler(items: import("../../../../../../../../ui/install/js/ui/system/menu/src").MenuItemOptions[]): void;
					};
				};
				mounted(): void;
				unmounted(): void;
				methods: {
					handleClose(): void;
				};
				template: string;
			};
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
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
			button: import("../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const AvatarSize: Readonly<{
		XXS: "XXS";
		XS: "XS";
		S: "S";
		M: "M";
		L: "L";
		XL: "XL";
		XXL: "XXL";
		XXXL: "XXXL";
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
