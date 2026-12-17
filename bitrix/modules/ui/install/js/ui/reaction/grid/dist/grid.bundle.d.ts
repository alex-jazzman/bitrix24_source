/* eslint-disable */
type HintValue = string | HintParams | (() => string | HintParams) | false | null | undefined;

type HintParams = {
	text?: string;
	html?: string;
	popupOptions?: BX.Main.PopupOptions;
	position?: 'top' | 'bottom';
	timeout?: number;
	interactivity?: boolean;
};

type ReactionGridData = {
	waveDirection: WaveDirection | null;
	waveTimer: ReturnType<typeof setTimeout> | null;
};

type WaveDirection = 'enable' | 'disable';

type ReactionGridInstance = ReactionGridData & {
	reactions: string[];
	selected: string[];
	locked: string[];
	disabled: boolean;
	lockedHint: string;
	allReactionsLabel: string;
	lockedSet: Set<string>;
	selectedSet: Set<string>;
	areAllSelected: boolean;
	waveDuration: number;
	toggleAllLabel: string;
	emitSelected(reactions: Set<string>): void;
	startWave(direction: WaveDirection): void;
	stopWave(): void;
	$emit: (event: 'update:selected', selected: string[]) => void;
};

declare namespace BX.UI.Reaction.Grid {
	const ReactionGrid: {
		name: string;
		components: {
			ReactionTile: {
				name: string;
				components: {
					Reaction: {
						emits: string[];
						props: {
							name: {
								required: boolean;
								type: StringConstructor;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								required: boolean;
								default: number;
							};
							useAlternativeImage: {
								type: BooleanConstructor;
								required: boolean;
								default: boolean;
							};
							animate: {
								type: BooleanConstructor;
								required: boolean;
								default: boolean;
							};
							infiniteAnimate: {
								type: BooleanConstructor;
								required: boolean;
								default: boolean;
							};
						};
						data(): {
							reaction: BX.UI.Reaction.Item.Reaction | null;
						};
						watch: {
							animate(newValue: any): void;
							infiniteAnimate(newValue: any): void;
							size(newSize: any): void;
						};
						mounted(): void;
						unmounted(): void;
						methods: {
							playAnimation(): void;
							pauseAnimation(): void;
						};
						template: string;
					};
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
				directives: {
					hint: {
						mounted(element: HTMLElement, { value }: {
							value: HintValue;
						}): void;
						updated(element: HTMLElement, { value }: {
							value: HintValue;
						}): void;
						beforeUnmount(element: HTMLElement): void;
					};
				};
				props: {
					reaction: {
						type: StringConstructor;
						required: boolean;
					};
					selected: {
						type: BooleanConstructor;
						required: boolean;
					};
					locked: {
						type: BooleanConstructor;
						default: boolean;
					};
					disabled: {
						type: BooleanConstructor;
						default: boolean;
					};
					hint: {
						type: StringConstructor;
						default: string;
					};
				};
				emits: string[];
				computed: {
					selectedIcon(): string;
					reactionTitle(this: {
						reaction: string;
						selected: boolean;
						locked: boolean;
						disabled: boolean;
						hint: string;
						$emit: (event: 'toggle', reaction: string) => void;
					}): string;
					hintOptions(this: {
						reaction: string;
						selected: boolean;
						locked: boolean;
						disabled: boolean;
						hint: string;
						$emit: (event: 'toggle', reaction: string) => void;
					}): {
						text: string;
						position: 'top' | 'bottom';
						popupOptions: {
							targetContainer: HTMLElement;
						};
					} | null;
				};
				methods: {
					onClick(this: {
						reaction: string;
						selected: boolean;
						locked: boolean;
						disabled: boolean;
						hint: string;
						$emit: (event: 'toggle', reaction: string) => void;
					}): void;
				};
				template: string;
			};
			Switcher: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				isChecked: {
					type: BooleanConstructor;
					required: true;
				};
				isDisabled: {
					type: BooleanConstructor;
					default: boolean;
				};
				options: {
					type: BX.Vue3.PropType<BX.UI.SwitcherOptions>;
					default: () => BX.UI.SwitcherOptions;
				};
			}>, {
				switcher: import("ui.switcher").Switcher | null;
			}, {}, {}, {
				renderSwitcher(): void;
				isOptionsEqual(newOptions: BX.UI.SwitcherOptions, oldOptions: BX.UI.SwitcherOptions): boolean;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("check" | "uncheck")[], "check" | "uncheck", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				isChecked: {
					type: BooleanConstructor;
					required: true;
				};
				isDisabled: {
					type: BooleanConstructor;
					default: boolean;
				};
				options: {
					type: BX.Vue3.PropType<BX.UI.SwitcherOptions>;
					default: () => BX.UI.SwitcherOptions;
				};
			}>> & Readonly<{
				onCheck?: ((...args: any[]) => any) | undefined;
				onUncheck?: ((...args: any[]) => any) | undefined;
			}>, {
				isDisabled: boolean;
				options: BX.UI.SwitcherOptions;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		};
		props: {
			reactions: {
				type: BX.Vue3.PropType<string[]>;
				required: boolean;
			};
			selected: {
				type: BX.Vue3.PropType<string[]>;
				required: boolean;
			};
			locked: {
				type: BX.Vue3.PropType<string[]>;
				default: () => string[];
			};
			disabled: {
				type: BooleanConstructor;
				default: boolean;
			};
			lockedHint: {
				type: StringConstructor;
				default: string;
			};
			allReactionsLabel: {
				type: StringConstructor;
				default: string;
			};
		};
		emits: string[];
		data(): ReactionGridData;
		computed: {
			lockedSet(this: ReactionGridInstance): Set<string>;
			selectedSet(this: ReactionGridInstance): Set<string>;
			areAllSelected(this: ReactionGridInstance): boolean;
			waveDuration(this: ReactionGridInstance): number;
			waveStyle(): Record<string, string>;
			toggleAllLabel(this: ReactionGridInstance): string;
			switcherOptions(this: ReactionGridInstance): BX.UI.SwitcherOptions;
		};
		watch: {
			disabled(this: ReactionGridInstance, isDisabled: boolean): void;
		};
		beforeUnmount(this: ReactionGridInstance): void;
		methods: {
			emitSelected(this: ReactionGridInstance, reactions: Set<string>): void;
			onReactionToggle(this: ReactionGridInstance, reaction: string): void;
			onToggleAllReactions(this: ReactionGridInstance): void;
			startWave(this: ReactionGridInstance, direction: WaveDirection): void;
			stopWave(this: ReactionGridInstance): void;
		};
		template: string;
	};
}
