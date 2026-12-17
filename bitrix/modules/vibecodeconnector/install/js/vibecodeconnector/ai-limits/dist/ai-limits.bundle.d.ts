/* eslint-disable */
declare global {
	namespace BX.Vibecodeconnector {
		type LimitsView = {
			adminNotification?: {
				sent: boolean;
				requestId: string | null;
				availableAt: string | null;
			} | null;
			companyBilling?: CompanyBilling | null;
			scope: Scope;
			availability: Availability;
			actualAt: string | null;
			receivedAt: string | null;
			version: number | null;
			tier: string | null;
			personalContext: Record<string, unknown> | null;
			subscription: Record<string, unknown> | null;
			displayTier?: {
				code: string;
				actualAt: string;
			} | null;
			windows: {
				id: string;
				name: string;
				status: WindowStatus;
				usedPercent: number | null;
				resetAt: string | null;
				isBlocking: boolean;
			}[];
			state: string;
			recoveryAt: string | null;
			recoveryWindowId: string | null;
			reset: ResetAvailability | null;
			actions: {
				reset: boolean;
				purchase: boolean;
				request: boolean;
				manage: boolean;
			};
			links: {
				purchase: string | null;
				upgrade: string | null;
				manage: string | null;
				topup: string | null;
				settings: string | null;
			};
			presentation: {
				proMonthlyPrice: Money | null;
				proLimitMultiplier: number | null;
				nextChargeAt: string | null;
				nextChargeAmount: Money | null;
				previousTier: string | null;
				balance: Money | null;
				seatsCost30Days: Money | null;
				billingActualAt: string | null;
				balanceActualAt: string | null;
			};
			ui: {
				eligible: boolean;
				isAdmin: boolean;
				canPay: boolean;
				canViewBalance: boolean;
				canManage: boolean;
				canConfigure: boolean;
				onboarding: {
					eligible: boolean;
					seen: boolean | null;
				};
			};
		};

		type Scope = 'personal' | 'company';

		type ResetOffer = {
			resetWindows: ResetWindow[];
			revision: string;
			expiresAt: string | null;
			validUntil: string | null;
		};

		type ResetOutcome = ({
			kind: 'operation';
		} & ResetResult) | {
			kind: 'unresolved';
		} | {
			kind: 'unavailable';
			reason?: 'result-unavailable';
		};

		type ResetConfirmationOutcome = ResetOutcome | {
			kind: 'cancelled';
		};

		const CompanyRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			view: {
				type: BX.Vue3.PropType<LimitsView>;
				required: true;
			};
			openCompany: {
				type: BX.Vue3.PropType<() => void>;
				required: true;
			};
		}>, {
			productIcon: string;
			chevronIcon: string;
		}, {}, {
			visible(): boolean;
			attentionWindow(): LimitsView['windows'][number] | null;
			attentionLevel(): string;
			attentionText(): string;
			title(): string;
		}, {
			message(key: string, replacements?: Record<string, string>): string;
			handleClick(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			view: {
				type: BX.Vue3.PropType<LimitsView>;
				required: true;
			};
			openCompany: {
				type: BX.Vue3.PropType<() => void>;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

		class Onboarding {
			private client;
			constructor(client?: ApiClient);
			shouldShow(view: LimitsView): boolean;
			markOnboardingSeen(): Promise<{
				seen: true;
			}>;
		}

		const PersonalRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			view: {
				type: BX.Vue3.PropType<LimitsView>;
				required: true;
			};
			openPersonal: {
				type: BX.Vue3.PropType<() => void>;
				required: true;
			};
		}>, {
			statusSpace: BX.Vue3.Ref<HTMLElement | null, HTMLElement | null>;
			fullStatus: BX.Vue3.Ref<HTMLElement | null, HTMLElement | null>;
			compactStatus: BX.Vue3.Ref<boolean, boolean>;
			productIcon: string;
			chevronIcon: string;
		}, {}, {
			visible(): boolean;
			attentionWindow(): LimitsView['windows'][number] | null;
			attentionLevel(): string;
			remainingPercent(): string;
			attentionText(): string;
			title(): string;
		}, {
			message(key: string, replacements?: Record<string, string>): string;
			handleClick(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			view: {
				type: BX.Vue3.PropType<LimitsView>;
				required: true;
			};
			openPersonal: {
				type: BX.Vue3.PropType<() => void>;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

		const useLimitsStore: import("ui.vue3.pinia").StoreDefinition<"vibecodeconnectorAiLimits", {
			scope: Scope;
			view: LimitsView | null;
			loading: boolean;
			resetPending: boolean;
			error: boolean;
		}, {}, {
			updateCompanyBalance(result: {
				balance: string;
				lastFetchedAt: number;
				balanceAlert: string;
			}): void;
		}>;

		class LoadLimits {
			private store;
			private service;
			private options;
			constructor(store: Store, service?: LimitsSource, options?: {
				retryDelayMs?: number;
				silentRefresh?: boolean;
				autoRefresh?: boolean;
				onLoaded?: (view: LimitsView) => void;
			});
			load(scope: Scope, refresh?: boolean, onResult?: OnReadResult): Promise<void>;
			hydrate(dto: unknown): void;
			refresh(scope?: Scope): Promise<void>;
			pause(): void;
			resume(): void;
			dispose(): void;
		}

		class LimitsService implements LimitsSource {
			private client;
			constructor(client?: ApiClient);
			load(scope: Scope, refresh?: boolean): Promise<unknown>;
			refresh(scope: Scope): Promise<unknown>;
		}

		const Window: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			scope: {
				type: StringConstructor;
				default: string;
			};
			window: {
				type: BX.Vue3.PropType<LimitsView['windows'][number]>;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			compact: {
				type: BooleanConstructor;
				default: boolean;
			};
			historical: {
				type: BooleanConstructor;
				default: boolean;
			};
			tile: {
				type: BooleanConstructor;
				default: boolean;
			};
			tileSize: {
				type: NumberConstructor;
				default: number;
			};
		}>, {
			lifecycle: BX.Vue3.Raw<{
				ring: BX.UI.ProgressRound | null;
				timer: ReturnType<typeof setTimeout> | undefined;
			}>;
		}, {
			now: number;
		}, {
			linear(): boolean;
			displayName(): string;
			percent(): number | null;
			visualPercent(): number | null;
			level(): 'normal' | 'warning' | 'exhausted' | 'unavailable';
			ringColor(): string;
			status(): string;
			accessibleName(): string;
			accessibleValue(): string;
			formattedPercent(): string;
			percentText(): string;
			resetTime(): number | null;
			absoluteReset(): string | null;
			tileReset(): string | null;
			relativeReset(): string | null;
		}, {
			message(key: string, replacements?: Record<string, string>): string;
			renderRing(): void;
			scheduleClock(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			scope: {
				type: StringConstructor;
				default: string;
			};
			window: {
				type: BX.Vue3.PropType<LimitsView['windows'][number]>;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			compact: {
				type: BooleanConstructor;
				default: boolean;
			};
			historical: {
				type: BooleanConstructor;
				default: boolean;
			};
			tile: {
				type: BooleanConstructor;
				default: boolean;
			};
			tileSize: {
				type: NumberConstructor;
				default: number;
			};
		}>> & Readonly<{}>, {
			scope: string;
			loading: boolean;
			compact: boolean;
			historical: boolean;
			tile: boolean;
			tileSize: number;
		}, {}, {
			LimitsLoader: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				size: {
					type: NumberConstructor;
					default: number;
				};
			}>, {
				target: BX.Vue3.ShallowRef<HTMLElement | null, HTMLElement | null>;
				label: string | null | undefined;
			}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				size: {
					type: NumberConstructor;
					default: number;
				};
			}>> & Readonly<{}>, {
				size: number;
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
			Text2Xs: {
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
			HeadlineSm: {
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

		const PersonalWindows: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			scope: {
				type: StringConstructor;
				default: string;
			};
			windows: {
				type: BX.Vue3.PropType<LimitsView['windows']>;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			historical: {
				type: BooleanConstructor;
				default: boolean;
			};
			tileSize: {
				type: NumberConstructor;
				default: number;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			scope: {
				type: StringConstructor;
				default: string;
			};
			windows: {
				type: BX.Vue3.PropType<LimitsView['windows']>;
				required: true;
			};
			loading: {
				type: BooleanConstructor;
				default: boolean;
			};
			historical: {
				type: BooleanConstructor;
				default: boolean;
			};
			tileSize: {
				type: NumberConstructor;
				default: number;
			};
		}>> & Readonly<{}>, {
			scope: string;
			loading: boolean;
			historical: boolean;
			tileSize: number;
		}, {}, {
			Window: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				scope: {
					type: StringConstructor;
					default: string;
				};
				window: {
					type: BX.Vue3.PropType<LimitsView['windows'][number]>;
					required: true;
				};
				loading: {
					type: BooleanConstructor;
					default: boolean;
				};
				compact: {
					type: BooleanConstructor;
					default: boolean;
				};
				historical: {
					type: BooleanConstructor;
					default: boolean;
				};
				tile: {
					type: BooleanConstructor;
					default: boolean;
				};
				tileSize: {
					type: NumberConstructor;
					default: number;
				};
			}>, {
				lifecycle: BX.Vue3.Raw<{
					ring: BX.UI.ProgressRound | null;
					timer: ReturnType<typeof setTimeout> | undefined;
				}>;
			}, {
				now: number;
			}, {
				linear(): boolean;
				displayName(): string;
				percent(): number | null;
				visualPercent(): number | null;
				level(): 'normal' | 'warning' | 'exhausted' | 'unavailable';
				ringColor(): string;
				status(): string;
				accessibleName(): string;
				accessibleValue(): string;
				formattedPercent(): string;
				percentText(): string;
				resetTime(): number | null;
				absoluteReset(): string | null;
				tileReset(): string | null;
				relativeReset(): string | null;
			}, {
				message(key: string, replacements?: Record<string, string>): string;
				renderRing(): void;
				scheduleClock(): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				scope: {
					type: StringConstructor;
					default: string;
				};
				window: {
					type: BX.Vue3.PropType<LimitsView['windows'][number]>;
					required: true;
				};
				loading: {
					type: BooleanConstructor;
					default: boolean;
				};
				compact: {
					type: BooleanConstructor;
					default: boolean;
				};
				historical: {
					type: BooleanConstructor;
					default: boolean;
				};
				tile: {
					type: BooleanConstructor;
					default: boolean;
				};
				tileSize: {
					type: NumberConstructor;
					default: number;
				};
			}>> & Readonly<{}>, {
				scope: string;
				loading: boolean;
				compact: boolean;
				historical: boolean;
				tile: boolean;
				tileSize: number;
			}, {}, {
				LimitsLoader: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					size: {
						type: NumberConstructor;
						default: number;
					};
				}>, {
					target: BX.Vue3.ShallowRef<HTMLElement | null, HTMLElement | null>;
					label: string | null | undefined;
				}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					size: {
						type: NumberConstructor;
						default: number;
					};
				}>> & Readonly<{}>, {
					size: number;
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
				Text2Xs: {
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
				HeadlineSm: {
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

		class AiLimits {
			constructor(options: Options);
			openPersonal(onClose?: () => void): boolean;
			openPersonalPopup(bindElement?: HTMLElement, view?: LimitsView, navigation?: PersonalPopupNavigation, onClose?: () => void): boolean;
			openCompany(): void;
			private open;
			mount(scope: Scope, container: HTMLElement): void;
			activateAnalytics(shownBlocks?: ShownAnalyticsBlocks): void;
			private trackBlock;
			private trackAction;
			private refreshManual;
			private trackResult;
			private openPersonalAccess;
			private notifyAccessUnavailable;
			openBilling(link: BillingLink, view: LimitsView): Promise<boolean>;
			renderPersonal(view: LimitsView): void;
			renderCompany(view: LimitsView): void;
			private render;
			private refreshScope;
			confirm(scope: Scope, offer: ResetOffer): Promise<ResetConfirmationOutcome>;
			private setResetPending;
			recover(scope: Scope): Promise<ResetOutcome>;
			private confirmCurrent;
			private unavailable;
			destroy(): void;
			private unmount;
		}

		class AiLimitsWidget {
			private container;
			constructor(container: HTMLElement, dto: unknown, options?: Options$1);
			show(): Promise<void>;
			close(): void;
			destroy(): void;
			openPersonalPopup(anchor: HTMLElement, view: LimitsView, navigation: PersonalPopupNavigation): void;
			openPersonalFromWidget(popup: BX.Main.Popup, anchor: HTMLElement, view: LimitsView, showWidget: () => void): void;
			private withoutWidgetAnimation;
		}

		function mountCompanyUsagePage(container: HTMLElement, windowId: CompanyWindowId, initialUsage?: CompanyUsageInput | string | null): () => void;

		function mountCompanyPage(container: HTMLElement, view: LimitsView, personalUrl: string, companyUrl: string): () => void;
	}
}

type CompanyBilling = {
	delivery: 'cloud' | 'box';
	market: CompanySubscription;
	vibePlus: CompanySubscription;
	vibeBalance: CompanyBalance;
};

type CompanySubscription = {
	isAvailable?: boolean;
	title?: string;
	region?: string;
	isTrialActive?: boolean;
	isPaid?: boolean;
	isDemo?: boolean;
	isDemoUsed?: boolean;
	isExpired?: boolean;
	isAlmostExpired?: boolean;
	isAdmin?: boolean;
	isAutoPay?: boolean;
	isLicenseNeverPayed?: boolean;
	canBuy?: boolean;
	isSubscriptionBought?: boolean;
	autoPayTitle?: string;
	landingBuyCode?: string;
	buyPath?: string;
	tillMessage?: string;
	daysLeftMessage?: string;
	messages?: {
		remainder?: string;
	};
	description?: {
		landingCode?: string;
	};
	button?: {
		text: string;
		link: string;
	};
	cta?: string;
	ctaTarget?: string;
	subscriptionAction?: {
		type: string;
		openMode: string;
		url: string;
		params?: Record<string, unknown>;
	};
};

type CompanyBalance = {
	isAvailable?: boolean;
	balanceState?: string;
	balance?: string | null;
	balanceAlert?: string;
	lastFetchedAt?: number;
	purchaseUrl?: string;
	dashboardUrl?: string;
	action?: 'purchase' | 'request' | 'requested' | 'none';
};

type Availability = 'fresh' | 'unavailable' | 'stale';

type WindowStatus = 'normal' | 'warning' | 'exhausted' | 'unavailable';

type ResetAvailability = {
	available: boolean;
	reason: string | null;
	unlimited: boolean;
	left: number | null;
	offer: {
		resetWindows: string[];
		expiresAt: string | null;
		revision: string;
	} | null;
	activeOperationId: string | null;
	validUntil: string | null;
};

type Money = {
	amount: string;
	unit: 'VIBE';
};

type ResetBody = {
	requestId: string;
	expectedWindows: ResetWindow[];
	expectedRevision: string;
	requestPortalKey?: string;
};

type ResetWindow = '5h' | 'day' | 'week' | 'month';

type OperationSelector = {
	operationId: string;
	requestId?: never;
	requestPortalKey?: never;
} | {
	requestId: string;
	requestPortalKey?: string;
	operationId?: never;
};

type Store = {
	scope: BX.Vibecodeconnector.Scope;
	view: BX.Vibecodeconnector.LimitsView | null;
	loading: boolean;
	error: boolean;
};

interface LimitsSource {
	load(scope: BX.Vibecodeconnector.Scope, refresh?: boolean): Promise<unknown>;
}

type OnReadResult = (status: ReadStatus) => void;

type ReadStatus = 'success' | 'error';

type ResetResult = {
	operation: Operation;
	reset: ResetAvailability;
};

type Operation = {
	operationId: string;
	requestId: string | null;
	kind: 'COMPANY' | 'PERSONAL';
	state: 'PROCESSING' | 'APPLIED' | 'REJECTED';
	decisionReason: string | null;
	expectedWindows: ResetWindow[];
	acceptedAt: string | null;
	completedAt: string | null;
	activeOperationId: string | null;
	pollAfterMs: number | null;
	delivery: {
		state: 'NOT_REQUIRED' | 'QUEUED' | 'PUBLISHED' | 'UNKNOWN';
	};
};

type Options = {
	personalUrl: string;
	companyUrl?: string;
	source?: BX.Vibecodeconnector.AiQuotaSource;
	onViewLoaded?: (view: BX.Vibecodeconnector.LimitsView) => void;
};

type PersonalPopupNavigation = {
	position: {
		left: number;
		top: number;
	};
	onBack: () => void;
};

type ShownAnalyticsBlocks = Partial<Record<AnalyticsBlock, true>>;

type AnalyticsBlock = 'quota' | 'subscription' | 'balance';

type BillingLink = 'purchase' | 'upgrade' | 'manage' | 'topup' | 'settings';

type Options$1 = {
	onHintVisibility?: (shown: boolean, sliderOpening: boolean) => void;
	onPersonalOpen?: (view: BX.Vibecodeconnector.LimitsView) => void;
	onOpen?: (scope: BX.Vibecodeconnector.Scope) => void;
};

type CompanyWindowId = 'day' | 'week' | 'month';

type CompanyUsageInput = Omit<CompanyUsageDto, 'groups'> & {
	groups: {
		id: string;
		usedPercent: number;
		title?: string;
	}[];
};

type CompanyUsageDto<K, L> = CompanyUsage<K, L>;

type CompanyUsage = {
	windowId: CompanyWindowId;
	availability: Availability;
	actualAt: string | null;
	totalUsedPercent: number | null;
	groups: {
		id: string;
		usedPercent: number;
		title: string;
	}[];
	refreshStatus?: 'success' | 'error';
};

declare class ApiClient {
	read(action: BX.Vibecodeconnector.Scope, refresh?: boolean): Promise<unknown>;
	markOnboardingSeen(): Promise<{
		seen: true;
	}>;
	notifyAdmin(requestId: string): Promise<void>;
	reset(scope: BX.Vibecodeconnector.Scope, body: ResetBody): Promise<unknown>;
	operation(scope: BX.Vibecodeconnector.Scope, selector: OperationSelector): Promise<unknown>;
	private request;
}

export {};
