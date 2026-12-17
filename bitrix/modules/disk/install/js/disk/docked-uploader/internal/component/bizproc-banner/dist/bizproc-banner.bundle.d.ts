/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
		/**
		 * BizProc block (P3.T4 / P8.T2 / P9.T4): the parameter affordance of the widget in its two
		 * states, rendered as a card of the single stack of attention blocks.
		 *
		 * `fill` is the blocking prompt shown while a pair has no checked set - the files of that
		 * pair wait for it (AC-051/096). `change` is its counterpart once a set is in force: the
		 * upload is running, and the same drawer opens on the current values so a new version can be
		 * saved without stopping anything (AC-078); nothing is wrong there, so that card drops the
		 * alert accent. Both actions bubble up (`collect` / `change`); the parent runs the drawer.
		 * Server validation errors are listed under the prompt.
		 * (SC-012: the "waiting for process" state was dropped - there is no live server trigger,
		 * the workflow starts only after the commit is durable.)
		 */
		const BizProcBanner: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			errors: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[]>;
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
			AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
			ButtonSize: typeof BX.Vue3.Components.ButtonSize;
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
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[]>;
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
			errors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[];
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
	}
}

type ButtonTagValue = (typeof BX.UI.ButtonTag)[Exclude<keyof typeof BX.UI.ButtonTag, 'prototype'>];

type ButtonSizeValue = (typeof BX.UI.ButtonSize)[Exclude<keyof typeof BX.UI.ButtonSize, 'prototype'>];

type ButtonStateValue = (typeof BX.UI.ButtonState)[Exclude<keyof typeof BX.UI.ButtonState, 'prototype'>];

type AirButtonStyleValue = (typeof BX.UI.AirButtonStyle)[Exclude<keyof typeof BX.UI.AirButtonStyle, 'prototype'>];

export {};
