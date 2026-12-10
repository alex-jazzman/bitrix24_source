/* eslint-disable */
type CallListFilterType = typeof BX.Call.Component.View.CallListFilter[keyof typeof BX.Call.Component.View.CallListFilter];

type CallListRow = {
	id: number;
	outcome: CallOutcomeType;
	title: string;
	statusTime: Date | null;
	duration: number | null;
	avatar: string | null;
	color: string | null;
	hasFollowUp: boolean;
};

type CallOutcomeType = typeof BX.Call.Component.View.CallOutcome[keyof typeof BX.Call.Component.View.CallOutcome];

type CallHistoryCursor = {
	lastId: number;
	lastStatusTime: string;
};

type CallHistoryGateway = {
	fetchPage: (query: CallHistoryQuery) => Promise<CallHistoryPage>;
};

type CallHistoryQuery = {
	filter: CallListFilterType;
	search: string;
	cursor: CallHistoryCursor | null;
	limit: number;
};

type CallHistoryPage = {
	rows: CallListRow[];
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
};

type CallTimeFormat = (date: Date) => string;

type CopilotName = string;

type ScreenReaderAnnouncer = {
	announce: (message: string) => void;
};

type CallHistoryQuerySnapshot = {
	filter: CallListFilterType;
	search: string;
};

type CallHistoryStoreState = {
	rows: CallListRow[];
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
	isLoading: boolean;
	hasAnswered: boolean;
	hasError: boolean;
	isLoadingNextPage: boolean;
	hasNextPageError: boolean;
	filter: CallListFilterType;
	search: string;
	appliedQuery: CallHistoryQuerySnapshot | null;
	loadedQuery: CallHistoryQuerySnapshot | null;
	isReloading: boolean;
	hasReloadError: boolean;
	gateway: CallHistoryGateway | null;
};

type CallListSetup = {
	callHistoryStore: ReturnType<typeof BX.Call.Component.View.useCallHistoryStore>;
	area: BX.Vue3.Ref<HTMLElement | null>;
	virtualWindow: BX.Vue3.ComputedRef<VirtualWindowRows<CallListRow>>;
	measureWindow: () => void;
	errorMessageId: string;
	nextPageErrorMessageId: string;
	reloadErrorMessageId: string;
	announceOutbox: AnnounceOutbox | null;
};

type VirtualWindowRows<Row> = {
	rows: Row[];
	start: number;
	offsetTop: number;
	offsetBottom: number;
};

type AnnounceOutbox = {
	write: (phrase: string) => void;
	dropHeldPhrases: () => void;
	destroy: () => void;
};

type CallListState = {
	rowsBeforeNextPage: number;
	queryOfNextPage: CallHistoryQuerySnapshot | null;
};

type ListLoadType = typeof BX.Call.Component.View.ListLoad[keyof typeof BX.Call.Component.View.ListLoad];

type FilterMenuCloseReason = 'escape' | 'select';

type BrandAccentParts = {
	before: string;
	accent: string;
	after: string;
};

declare namespace BX.Call.Component.View {
	const CallListFilter: {
		readonly All: 'all';
		readonly Incoming: 'incoming';
		readonly Outgoing: 'outgoing';
		readonly Missed: 'missed';
	};

	const CallOutcome: Readonly<{
		Answered: "answered";
		Missed: "missed";
		Declined: "declined";
		Completed: "completed";
		NoAnswer: "noAnswer";
	}>;

	const CallTimeFormatKey = "callTimeFormat";

	const CopilotNameKey = "copilotName";

	const ScreenReaderAnnouncerKey = "screenReaderAnnouncer";

	const useCallHistoryStore: import("ui.vue3.pinia").StoreDefinition<"call-history", CallHistoryStoreState, {
		canLoadNextPage: (state: {
			rows: {
				id: number;
				outcome: CallOutcomeType;
				title: string;
				statusTime: Date | null;
				duration: number | null;
				avatar: string | null;
				color: string | null;
				hasFollowUp: boolean;
			}[];
			cursor: CallHistoryCursor | null;
			hasMore: boolean;
			isLoading: boolean;
			hasAnswered: boolean;
			hasError: boolean;
			isLoadingNextPage: boolean;
			hasNextPageError: boolean;
			filter: CallListFilterType;
			search: string;
			appliedQuery: CallHistoryQuerySnapshot | null;
			loadedQuery: CallHistoryQuerySnapshot | null;
			isReloading: boolean;
			hasReloadError: boolean;
			gateway: CallHistoryGateway | null;
		} & import("ui.vue3.pinia").PiniaCustomStateProperties<CallHistoryStoreState>) => boolean;
		isEmpty: (state: {
			rows: {
				id: number;
				outcome: CallOutcomeType;
				title: string;
				statusTime: Date | null;
				duration: number | null;
				avatar: string | null;
				color: string | null;
				hasFollowUp: boolean;
			}[];
			cursor: CallHistoryCursor | null;
			hasMore: boolean;
			isLoading: boolean;
			hasAnswered: boolean;
			hasError: boolean;
			isLoadingNextPage: boolean;
			hasNextPageError: boolean;
			filter: CallListFilterType;
			search: string;
			appliedQuery: CallHistoryQuerySnapshot | null;
			loadedQuery: CallHistoryQuerySnapshot | null;
			isReloading: boolean;
			hasReloadError: boolean;
			gateway: CallHistoryGateway | null;
		} & import("ui.vue3.pinia").PiniaCustomStateProperties<CallHistoryStoreState>) => boolean;
	}, {
		setGateway(gateway: CallHistoryGateway): void;
		setFilter(filter: CallListFilterType): void;
		setSearch(search: string): void;
		loadFirstPage(): Promise<void>;
		retryFirstPage(): Promise<void>;
		reloadList(): Promise<void>;
		loadNextPage(): Promise<void>;
		retryNextPage(): Promise<void>;
	}>;

	const CallList: BX.Vue3.DefineComponent<{}, CallListSetup, CallListState, {
		rows(): CallListRow[];
		appliedQuery(): CallHistoryQuerySnapshot | null;
		listLoad(): ListLoadType | null;
		showsSkeleton(): boolean;
		showsError(): boolean;
		showsEmptyState(): boolean;
		showsNothingFound(): boolean;
		emptyStateProps(): Record<string, string>;
		emptyStateTitleId(): string;
		showsReloadError(): boolean;
		isLoadingNextPage(): boolean;
		showsNextPageSkeleton(): boolean;
		showsNextPageError(): boolean;
		canLoadNextPage(): boolean;
		isWorking(): boolean;
	}, {
		getMessage(messageId: string, replacements?: Record<string, string>): string;
		say(messageId: string, replacements?: Record<string, string>): void;
		sayFirstPageEnd(): void;
		sayReloadEnd(): void;
		scrollAreaToTop(): void;
		loadNextPageIfThresholdReached(): void;
		handleRetry(): Promise<void>;
		handleReloadRetry(): Promise<void>;
		handleNextPageRetry(): Promise<void>;
		focusAnswer(): void;
		focusArea(): void;
		isFocusLeftToList(): boolean;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
		CallRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			row: {
				type: BX.Vue3.PropType<CallListRow>;
				required: true;
			};
		}>, {}, {}, {
			testId(): string;
			avatarTestId(): string;
			titleTestId(): string;
			followUpTestId(): string;
			captionTestId(): string;
			timeTestId(): string;
			isMissed(): boolean;
			outcomeLabel(): string;
			durationLabel(): string;
			followUpLabel(): string;
			timeLabel(): string;
		}, {
			getMessage(messageId: string, replacements?: Record<string, string>): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			row: {
				type: BX.Vue3.PropType<CallListRow>;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {
			CallRowAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				avatar: {
					type: StringConstructor;
					default: null;
				};
				color: {
					type: StringConstructor;
					default: null;
				};
				hasFollowUp: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, Object, {}, {
				hasOwnLook(): boolean;
				followUpTestId(): string;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				avatar: {
					type: StringConstructor;
					default: null;
				};
				color: {
					type: StringConstructor;
					default: null;
				};
				hasFollowUp: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				avatar: string;
				color: string;
				hasFollowUp: boolean;
			}, {}, {
				CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
				}>, {}, {
					imageError: boolean;
				}, {
					hashColor(): string;
					abbreviation(): string;
					pulseElements(): number;
					encodedImage(): string | null;
					additionalClasses(): string[];
					cssVariables(): Record<string, string>;
					computedTestState(): string | null;
				}, {
					handleImageError(): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
				}>> & Readonly<{}>, {
					testId: string;
					testState: string;
					testMeta: string;
					label: string;
					image: string;
					size: number | null;
					corner: boolean;
					caller: boolean;
					speaker: boolean;
					color: string;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>, {}, {}, {
					additionalClasses(): string[];
					additionalStyles(): Record<string, string>;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>> & Readonly<{}>, {
					color: string;
					size: number;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				FollowUpMark: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
				}>, Object, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
				}>> & Readonly<{}>, {}, {}, {
					CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>, {}, {}, {
						additionalClasses(): string[];
						additionalStyles(): Record<string, string>;
					}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>> & Readonly<{}>, {
						color: string;
						size: number;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		EmptyState: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			title: {
				type: StringConstructor;
				default: undefined;
			};
			description: {
				type: StringConstructor;
				default: undefined;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
		}>, {
			titleId: string;
		}, {}, {
			shownTitle(): string;
			shownDescription(): string;
		}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			title: {
				type: StringConstructor;
				default: undefined;
			};
			description: {
				type: StringConstructor;
				default: undefined;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
		}>> & Readonly<{}>, {
			title: string;
			description: string;
			testId: string;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		ListSkeleton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			testId: {
				type: StringConstructor;
				required: true;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			testId: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const ListLoad: {
		readonly FirstPage: 'first-page';
		readonly Reload: 'reload';
	};

	const SyncCallsPage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		pageTitle: {
			type: StringConstructor;
			required: true;
		};
	}>, {}, {}, {}, {
		getMessage(messageId: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		pageTitle: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		CallList: BX.Vue3.DefineComponent<{}, {
			callHistoryStore: ReturnType<BX.Call.Component.View.useCallHistoryStore>;
			area: BX.Vue3.Ref<HTMLElement | null>;
			virtualWindow: BX.Vue3.ComputedRef<VirtualWindowRows<CallListRow>>;
			measureWindow: () => void;
			errorMessageId: string;
			nextPageErrorMessageId: string;
			reloadErrorMessageId: string;
			announceOutbox: AnnounceOutbox | null;
		}, {
			rowsBeforeNextPage: number;
			queryOfNextPage: CallHistoryQuerySnapshot | null;
		}, {
			rows(): CallListRow[];
			appliedQuery(): CallHistoryQuerySnapshot | null;
			listLoad(): ("first-page" | "reload") | null;
			showsSkeleton(): boolean;
			showsError(): boolean;
			showsEmptyState(): boolean;
			showsNothingFound(): boolean;
			emptyStateProps(): Record<string, string>;
			emptyStateTitleId(): string;
			showsReloadError(): boolean;
			isLoadingNextPage(): boolean;
			showsNextPageSkeleton(): boolean;
			showsNextPageError(): boolean;
			canLoadNextPage(): boolean;
			isWorking(): boolean;
		}, {
			getMessage(messageId: string, replacements?: Record<string, string>): string;
			say(messageId: string, replacements?: Record<string, string>): void;
			sayFirstPageEnd(): void;
			sayReloadEnd(): void;
			scrollAreaToTop(): void;
			loadNextPageIfThresholdReached(): void;
			handleRetry(): Promise<void>;
			handleReloadRetry(): Promise<void>;
			handleNextPageRetry(): Promise<void>;
			focusAnswer(): void;
			focusArea(): void;
			isFocusLeftToList(): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
			CallRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				row: {
					type: BX.Vue3.PropType<CallListRow>;
					required: true;
				};
			}>, {}, {}, {
				testId(): string;
				avatarTestId(): string;
				titleTestId(): string;
				followUpTestId(): string;
				captionTestId(): string;
				timeTestId(): string;
				isMissed(): boolean;
				outcomeLabel(): string;
				durationLabel(): string;
				followUpLabel(): string;
				timeLabel(): string;
			}, {
				getMessage(messageId: string, replacements?: Record<string, string>): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				row: {
					type: BX.Vue3.PropType<CallListRow>;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {
				CallRowAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					title: {
						type: StringConstructor;
						required: true;
					};
					avatar: {
						type: StringConstructor;
						default: null;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					hasFollowUp: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, Object, {}, {
					hasOwnLook(): boolean;
					followUpTestId(): string;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					title: {
						type: StringConstructor;
						required: true;
					};
					avatar: {
						type: StringConstructor;
						default: null;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					hasFollowUp: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					avatar: string;
					color: string;
					hasFollowUp: boolean;
				}, {}, {
					CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
					}>, {}, {
						imageError: boolean;
					}, {
						hashColor(): string;
						abbreviation(): string;
						pulseElements(): number;
						encodedImage(): string | null;
						additionalClasses(): string[];
						cssVariables(): Record<string, string>;
						computedTestState(): string | null;
					}, {
						handleImageError(): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
					}>> & Readonly<{}>, {
						testId: string;
						testState: string;
						testMeta: string;
						label: string;
						image: string;
						size: number | null;
						corner: boolean;
						caller: boolean;
						speaker: boolean;
						color: string;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>, {}, {}, {
						additionalClasses(): string[];
						additionalStyles(): Record<string, string>;
					}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>> & Readonly<{}>, {
						color: string;
						size: number;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					FollowUpMark: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							required: true;
						};
					}>, Object, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							required: true;
						};
					}>> & Readonly<{}>, {}, {}, {
						CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
							icon: {
								type: StringConstructor;
								required: true;
								validator: (value: string) => boolean;
							};
							color: {
								type: StringConstructor;
								default: string;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								default: number;
								validator: (value: number) => boolean;
							};
						}>, {}, {}, {
							additionalClasses(): string[];
							additionalStyles(): Record<string, string>;
						}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
							icon: {
								type: StringConstructor;
								required: true;
								validator: (value: string) => boolean;
							};
							color: {
								type: StringConstructor;
								default: string;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								default: number;
								validator: (value: number) => boolean;
							};
						}>> & Readonly<{}>, {
							color: string;
							size: number;
						}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			EmptyState: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				title: {
					type: StringConstructor;
					default: undefined;
				};
				description: {
					type: StringConstructor;
					default: undefined;
				};
				testId: {
					type: StringConstructor;
					default: string;
				};
			}>, {
				titleId: string;
			}, {}, {
				shownTitle(): string;
				shownDescription(): string;
			}, {
				getMessage(messageId: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				title: {
					type: StringConstructor;
					default: undefined;
				};
				description: {
					type: StringConstructor;
					default: undefined;
				};
				testId: {
					type: StringConstructor;
					default: string;
				};
			}>> & Readonly<{}>, {
				title: string;
				description: string;
				testId: string;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			ListSkeleton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		CallListHeader: BX.Vue3.DefineComponent<{}, {
			callHistoryStore: ReturnType<BX.Call.Component.View.useCallHistoryStore>;
			menuId: string;
			CLEAR_ICON_SIZE: number;
			SEARCH_MAX_LENGTH: number;
		}, {
			isMenuOpen: boolean;
			reloadTimerId: ReturnType<typeof setTimeout> | null;
		}, {
			getMessage(): BX.Call.Plugin.LocFunction;
			filter(): CallListFilterType;
			isFiltered(): boolean;
			search(): string;
			isReloading(): boolean;
			filterButtonLabel(): string;
		}, {
			toggleMenu(event: MouseEvent): void;
			handleButtonEscape(event: KeyboardEvent): void;
			openMenuOnSelected(): Promise<void>;
			openMenuOnLast(): Promise<void>;
			handleSelect(value: CallListFilterType): void;
			handleClose(reason: "outside" | "tab" | FilterMenuCloseReason): void;
			handleSearchInput(event: Event): void;
			clearSearch(): void;
			handleSearchEscape(event: KeyboardEvent): void;
			scheduleReload(): void;
			reloadListNow(): void;
			stopReloadTimer(): void;
			handleDocumentPointerDown(event: PointerEvent): void;
			handleFocusOut(event: FocusEvent): void;
			staysWithMenu(node: Node): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
			CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				icon: {
					type: StringConstructor;
					required: true;
					validator: (value: string) => boolean;
				};
				color: {
					type: StringConstructor;
					default: string;
					validator: (value: string) => boolean;
				};
				size: {
					type: NumberConstructor;
					default: number;
					validator: (value: number) => boolean;
				};
			}>, {}, {}, {
				additionalClasses(): string[];
				additionalStyles(): Record<string, string>;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				icon: {
					type: StringConstructor;
					required: true;
					validator: (value: string) => boolean;
				};
				color: {
					type: StringConstructor;
					default: string;
					validator: (value: string) => boolean;
				};
				size: {
					type: NumberConstructor;
					default: number;
					validator: (value: number) => boolean;
				};
			}>> & Readonly<{}>, {
				color: string;
				size: number;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			FilterMenu: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				value: {
					type: StringConstructor;
					required: true;
				};
				menuId: {
					type: StringConstructor;
					required: true;
				};
			}>, {
				CHECK_ICON_SIZE: number;
			}, {}, {
				getMessage(): BX.Call.Plugin.LocFunction;
				items(): {
					value: CallListFilterType;
					label: string;
					testId: string;
				}[];
			}, {
				itemButtons(): HTMLButtonElement[];
				focusItemAt(index: number): void;
				focusSelected(): void;
				focusFirst(): void;
				focusLast(): void;
				moveFocus(event: KeyboardEvent, step: number): void;
				emitClose(reason: FilterMenuCloseReason): void;
				handleSelect(value: CallListFilterType): void;
				handleEscape(event: KeyboardEvent): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("close" | "select")[], "close" | "select", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				value: {
					type: StringConstructor;
					required: true;
				};
				menuId: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{
				onClose?: ((...args: any[]) => any) | undefined;
				onSelect?: ((...args: any[]) => any) | undefined;
			}>, {}, {}, {
				CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>, {}, {}, {
					additionalClasses(): string[];
					additionalStyles(): Record<string, string>;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>> & Readonly<{}>, {
					color: string;
					size: number;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		Promo: BX.Vue3.DefineComponent<{}, {
			titleId: string;
		}, {}, {
			titlePhrase(): string;
			titleParts(): BrandAccentParts | null;
			plainTitle(): string;
			features(): {
				id: string;
				text: string;
			}[];
		}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
