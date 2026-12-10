/* eslint-disable */
type IssueCardQueueChip = {
	caption: string;
	storagePart?: string;
	separator?: string;
	folderPart?: string;
	storageName?: string | null;
	storageKind?: string | null;
	storageImageSrc?: string | null;
};

type ChipsOverflow = {
	observer: ResizeObserver | null;
	observedHost: HTMLElement | null;
	width: number;
	visibleCount: number;
	more: BX.UI.System.Chip.Chip | null;
	popup: BX.Main.Popup | null;
	closeTimer: ReturnType<typeof setTimeout> | null;
};

declare namespace BX.Disk.DockedUploaderInternal.Component {
	const IssueCard: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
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
			type: BX.Vue3.PropType<IssueCardQueueChip[]>;
			default: () => never[];
		};
		metaForReader: {
			type: BooleanConstructor;
			default: boolean;
		};
		tone: {
			type: BX.Vue3.PropType<"alert" | "neutral">;
			default: string;
		};
	}>, {
		ART_SIZE: number;
		overflow: ChipsOverflow;
	}, {}, {
		rootClass(): string;
	}, {
		destroyQueueChips(): void;
		renderQueueChips(): void;
		renderChip(item: IssueCardQueueChip): HTMLElement;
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
		drawCaptionArrow(text: HTMLElement, item: IssueCardQueueChip): void;
		renderChipAvatar(item: IssueCardQueueChip): HTMLElement;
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
			type: BX.Vue3.PropType<IssueCardQueueChip[]>;
			default: () => never[];
		};
		metaForReader: {
			type: BooleanConstructor;
			default: boolean;
		};
		tone: {
			type: BX.Vue3.PropType<"alert" | "neutral">;
			default: string;
		};
	}>> & Readonly<{}>, {
		text: string;
		meta: string;
		queueChips: IssueCardQueueChip[];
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
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
