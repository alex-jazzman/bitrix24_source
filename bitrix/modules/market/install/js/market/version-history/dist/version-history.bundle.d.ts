/* eslint-disable */
type VersionRecord = {
	VERSION: number;
	DATE: string | null;
	TEXT: string;
};

type VersionHistoryView = 'accordion' | 'slider';

declare namespace BX.Market {
	const VersionHistory: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		versions: {
			type: BX.Vue3.PropType<VersionRecord[]>;
			default: () => never[];
		};
		installedVersion: {
			type: BX.Vue3.PropType<string | number | null>;
			default: null;
		};
		active: {
			type: BX.Vue3.PropType<string | null>;
			default: null;
		};
		view: {
			type: BX.Vue3.PropType<VersionHistoryView>;
			required: true;
		};
	}>, {}, {}, {
		normalizedInstalledVersion(): number | null;
		sliderVersions(): VersionRecord[];
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		versions: {
			type: BX.Vue3.PropType<VersionRecord[]>;
			default: () => never[];
		};
		installedVersion: {
			type: BX.Vue3.PropType<string | number | null>;
			default: null;
		};
		active: {
			type: BX.Vue3.PropType<string | null>;
			default: null;
		};
		view: {
			type: BX.Vue3.PropType<VersionHistoryView>;
			required: true;
		};
	}>> & Readonly<{}>, {
		versions: VersionRecord[];
		installedVersion: string | number | null;
		active: string | null;
	}, {}, {
		VersionHistoryAccordion: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			versions: {
				type: BX.Vue3.PropType<VersionRecord[]>;
				default: () => never[];
			};
			installedVersion: {
				type: BX.Vue3.PropType<number | null>;
				default: null;
			};
		}>, {}, {
			isExpanded: boolean;
			listId: string;
		}, {
			title(): string;
			chevronIcon(): string;
			installedLabel(): string;
			updateLabel(): string;
			installedStyle(): string;
			updateStyle(): string;
			labelSize(): string;
		}, {
			toggle(): void;
			getVersionTitle(version: number): string;
			isInstalled(version: number): boolean;
			isInUpdate(version: number): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			versions: {
				type: BX.Vue3.PropType<VersionRecord[]>;
				default: () => never[];
			};
			installedVersion: {
				type: BX.Vue3.PropType<number | null>;
				default: null;
			};
		}>> & Readonly<{}>, {
			versions: VersionRecord[];
			installedVersion: number | null;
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
			HeadlineMd: {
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
			Label: {
				name: string;
				props: {
					size: {
						type: StringConstructor;
						required: boolean;
						default: "md";
						validator: (value: any) => boolean;
					};
					style: {
						type: StringConstructor;
						required: boolean;
						default: "filled";
						validator: (value: any) => boolean;
					};
					bordered: {
						type: BooleanConstructor;
						required: boolean;
						default: boolean;
					};
					value: {
						type: StringConstructor;
						default: string;
					};
					icon: {
						type: StringConstructor;
						required: boolean;
						default: string;
						validator: (value: any) => boolean;
					};
				};
				watch: {
					value(newValue: string): void;
					size(newSize: string): void;
					style(newStyle: string): void;
					bordered(flag: boolean): void;
					icon(iconName: string): void;
				};
				beforeMount(): void;
				unmount(): void;
				mounted(): void;
				template: string;
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		VersionHistorySlider: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			versions: {
				type: BX.Vue3.PropType<VersionRecord[]>;
				default: () => never[];
			};
		}>, {}, {
			currentIndex: number;
		}, {
			currentVersion(): VersionRecord | null;
			previousIcon(): string;
			nextIcon(): string;
			hasMultipleVersions(): boolean;
			versionTitle(): string;
			previousLabel(): string;
			nextLabel(): string;
		}, {
			announceCurrentVersion(): void;
			handlePreviousVersion(): void;
			handleNextVersion(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			versions: {
				type: BX.Vue3.PropType<VersionRecord[]>;
				default: () => never[];
			};
		}>> & Readonly<{}>, {
			versions: VersionRecord[];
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
