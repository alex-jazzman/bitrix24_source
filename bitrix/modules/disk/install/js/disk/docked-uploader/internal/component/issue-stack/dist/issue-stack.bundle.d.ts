/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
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
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("changeBizProc" | "collectBizProc")[], "changeBizProc" | "collectBizProc", BX.Vue3.PublicProps, Readonly<{}> & Readonly<{
			onChangeBizProc?: ((...args: any[]) => any) | undefined;
			onCollectBizProc?: ((...args: any[]) => any) | undefined;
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
				AirButtonStyle: typeof BX.UI.AirButtonStyle;
				ButtonSize: typeof BX.UI.ButtonSize;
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
				queues: BX.Disk.DockedUploaderInternal.QueueView[];
				queueChips: BX.Disk.DockedUploaderInternal.Component.IssueCardQueueChip[];
				meta: string;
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
						type: BX.Vue3.PropType<'alert' | 'neutral'>;
						default: string;
					};
				}>, {
					ART_SIZE: number;
					overflow: {
						observer: ResizeObserver | null;
						observedHost: HTMLElement | null;
						width: number;
						visibleCount: number;
						more: BX.UI.System.Chip.Chip | null;
						popup: BX.Main.Popup | null;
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
						type: BX.Vue3.PropType<'alert' | 'neutral'>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
				UiButton: BX.Vue3.DefineComponent<{
					id: string;
					idKey: string;
					class?: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size?: ButtonSizeValue | null | undefined;
					state?: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}, {
					button: BX.UI.Button;
				}, {
					isMounted: boolean;
				}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<{
					id: string;
					idKey: string;
					class?: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size?: ButtonSizeValue | null | undefined;
					state?: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}> & Readonly<{
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}>, {
					id: string;
					idKey: string;
					class: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size: ButtonSizeValue | null | undefined;
					state: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				TextSm: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: string) => boolean;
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
								validator: (value: string | null) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: string | null) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: string | null) => boolean;
							};
							className: {
								type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(this: any): Array<string | Record<string, unknown>>;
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
					type: BX.Vue3.PropType<'fill' | 'change'>;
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
				AirButtonStyle: typeof BX.UI.AirButtonStyle;
				ButtonSize: typeof BX.UI.ButtonSize;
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
					type: BX.Vue3.PropType<'fill' | 'change'>;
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
				errors: BizProcValidationError[];
				mode: "change" | "fill";
				meta: string;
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
						type: BX.Vue3.PropType<'alert' | 'neutral'>;
						default: string;
					};
				}>, {
					ART_SIZE: number;
					overflow: {
						observer: ResizeObserver | null;
						observedHost: HTMLElement | null;
						width: number;
						visibleCount: number;
						more: BX.UI.System.Chip.Chip | null;
						popup: BX.Main.Popup | null;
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
						type: BX.Vue3.PropType<'alert' | 'neutral'>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
									validator: (value: string) => boolean;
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
									validator: (value: string | null) => boolean;
								};
								transform: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								wrap: {
									type: StringConstructor;
									default: null;
									validator: (value: string | null) => boolean;
								};
								className: {
									type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
									default: null;
								};
							};
							computed: {
								classes(this: any): Array<string | Record<string, unknown>>;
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
				UiButton: BX.Vue3.DefineComponent<{
					id: string;
					idKey: string;
					class?: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size?: ButtonSizeValue | null | undefined;
					state?: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}, {
					button: BX.UI.Button;
				}, {
					isMounted: boolean;
				}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<{
					id: string;
					idKey: string;
					class?: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size?: ButtonSizeValue | null | undefined;
					state?: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}> & Readonly<{
					onClick?: ((...args: any[]) => any) | undefined;
					onClickSecondary?: ((...args: any[]) => any) | undefined;
				}>, {
					id: string;
					idKey: string;
					class: string | undefined;
					text: string;
					link: string;
					tag: "" | ButtonTagValue;
					size: ButtonSizeValue | null | undefined;
					state: ButtonStateValue | null | undefined;
					style: AirButtonStyleValue | null;
					noCaps: boolean;
					disabled: boolean;
					loading: boolean;
					dropdown: boolean;
					wide: boolean;
					collapsed: boolean;
					type: string;
					dataset: Record<string, string | number | null>;
					leftIcon: string | null;
					rightIcon: string | null;
					collapsedIcon: string | null;
					leftCounterColor: string | null;
					rightCounterColor: string | null;
					leftCounterValue: number;
					rightCounterValue: number;
					removeLeftCorners: boolean;
					removeRightCorners: boolean;
					shimmer: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				TextXs: {
					extends: {
						name: string;
						inheritAttrs: boolean;
						props: {
							size: {
								type: StringConstructor;
								required: boolean;
								validator: (value: string) => boolean;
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
								validator: (value: string | null) => boolean;
							};
							transform: {
								type: StringConstructor;
								default: null;
								validator: (value: string | null) => boolean;
							};
							wrap: {
								type: StringConstructor;
								default: null;
								validator: (value: string | null) => boolean;
							};
							className: {
								type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
								default: null;
							};
						};
						computed: {
							classes(this: any): Array<string | Record<string, unknown>>;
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
	}
}

type IssueBlock = {
	key: string;
	kind: string;
	issues: BX.Disk.DockedUploaderInternal.QueueIssue[];
};

type ButtonTagValue = (typeof BX.UI.ButtonTag)[Exclude<keyof typeof BX.UI.ButtonTag, 'prototype'>];

type ButtonSizeValue = (typeof BX.UI.ButtonSize)[Exclude<keyof typeof BX.UI.ButtonSize, 'prototype'>];

type ButtonStateValue = (typeof BX.UI.ButtonState)[Exclude<keyof typeof BX.UI.ButtonState, 'prototype'>];

type AirButtonStyleValue = (typeof BX.UI.AirButtonStyle)[Exclude<keyof typeof BX.UI.AirButtonStyle, 'prototype'>];

type BizProcValidationError = {
	paramId: string;
	message: string;
};

export {};
