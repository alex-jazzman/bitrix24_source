/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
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
	}
}

type BannerPresentation = {
	tone: string;
	illustration: string;
	titleKey: string;
	textKey: string;
};

type ButtonTagValue = (typeof BX.UI.ButtonTag)[Exclude<keyof typeof BX.UI.ButtonTag, 'prototype'>];

type ButtonSizeValue = (typeof BX.UI.ButtonSize)[Exclude<keyof typeof BX.UI.ButtonSize, 'prototype'>];

type ButtonStateValue = (typeof BX.UI.ButtonState)[Exclude<keyof typeof BX.UI.ButtonState, 'prototype'>];

type AirButtonStyleValue = (typeof BX.UI.AirButtonStyle)[Exclude<keyof typeof BX.UI.AirButtonStyle, 'prototype'>];

export {};
