/* eslint-disable */
declare global {
	namespace BX.Call.Widget {
		const CallButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			dialog: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelChat>;
				required: true;
			};
			compactMode: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {
			isMenuOpen: boolean;
			copilotMinUserLimit: number;
			isCopilotActive: boolean;
			isMarketSubscriptionActive: boolean;
			isTariffAvailable: boolean;
			showPromo: boolean;
			showPromoTimer: ReturnType<typeof setTimeout> | null;
			promoId: string;
			callMenu: CallMenu | null;
		}, {
			dialogId(): string;
			chatId(): number;
			userCount(): number;
			isConference(): boolean;
			isSyncPrimaryCall(): boolean;
			callButtonText(): string;
			hasActiveCurrentCall(): boolean;
			hasActiveAnotherCall(): boolean;
			isActive(): boolean;
			userLimit(): number;
			isChatUserLimitExceeded(): boolean;
			shouldShowMenu(): boolean;
			hasMenuButton(): boolean;
			limitHintText(): string;
			limitHintId(): string;
			hintContent(): LimitHintContent | null;
			isCopilotCall(): boolean;
			isAirDesignEnabled(): boolean;
			callButtonContainerClasses(): string[];
			canShowPromo(): boolean;
		}, {
			startVideoCall(): void;
			subscribeToMenuEvents(): void;
			onShowCallView(): void;
			onButtonClick(): void;
			onMenuClick(): void;
			onStartConferenceClick(): void;
			getCallMenu(): CallMenu;
			loc(phraseCode: string, replacements?: {
				[p: string]: string;
			}): string;
			onClosePromo(): void;
			clearShowPromoTimer(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			dialog: {
				type: BX.Vue3.PropType<BX.Messenger.v2.Model.ImModelChat>;
				required: true;
			};
			compactMode: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			compactMode: boolean;
		}, {}, {
			CallButtonTitle: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				text: {
					type: StringConstructor;
					required: true;
				};
				compactMode: {
					type: BooleanConstructor;
					default: boolean;
				};
				copilotMode: {
					type: BooleanConstructor;
					default: boolean;
				};
				showIcon: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				callButtonIconClasses(): string[];
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				text: {
					type: StringConstructor;
					required: true;
				};
				compactMode: {
					type: BooleanConstructor;
					default: boolean;
				};
				copilotMode: {
					type: BooleanConstructor;
					default: boolean;
				};
				showIcon: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				compactMode: boolean;
				copilotMode: boolean;
				showIcon: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			CallButtonPromo: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				bindElement: {
					type: BX.Vue3.PropType<HTMLElement>;
					required: true;
				};
			}>, {}, {
				isAIConsentAccepted: boolean;
			}, {
				getId(): "call-ai-user-list-popup";
				config(): {
					width: number;
					padding: number;
					overlay: boolean;
					autoHide: boolean;
					closeByEsc: boolean;
					angle: {
						offset: number;
						position: string;
					};
					closeIcon: boolean;
					bindElement: HTMLElement;
					offsetTop: number;
				};
				callButtonPromoText(): string;
			}, {
				loc(phraseCode: string, replacements?: {
					[p: string]: string;
				}): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				bindElement: {
					type: BX.Vue3.PropType<HTMLElement>;
					required: true;
				};
			}>> & Readonly<{
				onClose?: ((...args: any[]) => any) | undefined;
			}>, {}, {}, {
				CallPopupContainer: {
					name: string;
					props: {
						id: {
							type: StringConstructor;
							required: boolean;
						};
						config: {
							type: ObjectConstructor;
							required: boolean;
							default(): {};
						};
					};
					emits: string[];
					data(): import("main.core").JsonObject;
					computed: {
						popupContainer(): string;
					};
					created(): void;
					mounted(): void;
					beforeUnmount(): void;
					methods: {
						getPopupInstance(): BX.Main.Popup;
						getDefaultConfig(): {
							id: any;
							bindOptions: {
								position: string;
							};
							offsetTop: number;
							offsetLeft: number;
							className: string;
							cacheable: boolean;
							closeIcon: boolean;
							autoHide: boolean;
							closeByEsc: boolean;
							animation: string;
							events: {
								onPopupClose: () => void;
								onPopupDestroy: () => void;
							};
							contentBorderRadius: string;
						};
						getPopupConfig(): Object;
						closePopup(): void;
						enableAutoHide(): void;
						disableAutoHide(): void;
						adjustPosition(): void;
					};
					template: string;
				};
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			PulseAnimation: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				showPulse: {
					type: BooleanConstructor;
					default: boolean;
				};
				isConference: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				ringCount(): number;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				showPulse: {
					type: BooleanConstructor;
					default: boolean;
				};
				isConference: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				showPulse: boolean;
				isConference: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {
			hint: {
				mounted(element: HTMLElement, { value }: {
					value: import("ui.vue3.directives.hint").HintParams | Function;
				}): void;
				updated(element: HTMLElement, { value }: {
					value: import("ui.vue3.directives.hint").HintParams | Function;
				}): void;
				beforeUnmount(element: HTMLElement): void;
			};
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

type LimitHintContent = {
	text: string;
	popupOptions: {
		bindOptions: {
			position: string;
		};
		angle: {
			position: string;
		};
		targetContainer: HTMLElement;
		offsetLeft: number;
		offsetTop: number;
	};
};

declare class CallMenu extends BX.Messenger.v2.Lib.BaseMenu {
	context: BX.Messenger.v2.Model.ImModelChat;
	constructor();
	getMenuOptions(): BX.UI.System.MenuOptions;
	getMenuClassName(): string;
	getMenuItems(): BX.UI.System.MenuItemOptions[];
	/**
	 * Whether the menu has anything to offer in this chat; the menu itself keeps the context it was opened with.
	 */
	hasMenuItems(context: BX.Messenger.v2.Model.ImModelChat): boolean;
	getMenuGroups(): BX.UI.System.MenuSectionOptions[];
}

export {};
