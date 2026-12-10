/* eslint-disable */
declare global {
	namespace BX.UI {
		type BaseButtonOptions<TButton = BaseButton<BaseButtonOptions<never>, never>, THandler = never> = {
			useAirDesign?: boolean;
			tag?: ButtonTagValue | null;
			baseClass?: string;
			text?: string | null;
			props?: ButtonProps;
			counter?: number | string | null;
			/** Use only with the useAirDesign: true option. */
			leftCounter?: ButtonCounterOptions | null;
			/** Use only with the useAirDesign: true option. */
			rightCounter?: ButtonCounterOptions | null;
			link?: string;
			maxWidth?: number;
			className?: string;
			disabled?: boolean;
			onclick?: ButtonClickHandler<TButton> | THandler | null;
			events?: Record<string, ButtonEventHandler<TButton> | THandler | null>;
			dataset?: ButtonDataset;
			buttonNode?: HTMLElement | null;
			textNode?: HTMLElement | null;
			counterNode?: HTMLElement | null;
			size?: ButtonSizeValue | null;
		};

		type ButtonTagValue = (typeof ButtonTag)[Exclude<keyof typeof ButtonTag, 'prototype'>];

		type ButtonCounterOptions = {
			color?: string | null;
			style?: string | null;
			size?: string | null;
			value?: number | null;
			maxValue?: number | null;
			useSymbolPercent?: boolean;
		};

		type ButtonSizeValue = (typeof ButtonSize)[Exclude<keyof typeof ButtonSize, 'prototype'>];

		type ButtonOptions = ButtonOptionsBase<ButtonStateValue, Button>;

		type ButtonColorValue = (typeof ButtonColor)[Exclude<keyof typeof ButtonColor, 'prototype'>];

		type ButtonIconValue = (typeof ButtonIcon)[Exclude<keyof typeof ButtonIcon, 'prototype'>];

		/**
		 * Native ui.system.menu options, described structurally: ui.system.menu depends on ui.buttons, so its types
		 * cannot be imported. ui.system.menu is the source of truth for the listed fields, the rest are passed to it as is.
		 * The bindElement option is not supported: the menu is always bound to the button element.
		 */
		type SystemMenuOptions<THandler = never> = Omit<ButtonNativePopupOptions, 'events' | 'bindElement'> & {
			items: SystemMenuItem<THandler>[];
			sections?: SystemMenuSection[];
			richHeader?: SystemMenuRichHeader<THandler>;
			closeOnItemClick?: boolean;
			events?: {
				onClose?: (() => unknown) | THandler | null;
				onDestroy?: (() => unknown) | THandler | null;
				[event: string]: unknown;
			};
			[option: string]: unknown;
		};

		type SystemMenuItem<THandler = never> = {
			id?: string;
			title?: string;
			subtitle?: string;
			design?: 'default' | 'accent-1' | 'accent-2' | 'alert' | 'copilot' | 'disabled' | 'bitrix-gpt';
			sectionCode?: string;
			dataset?: Record<string, string | number | null>;
			icon?: string;
			badgeText?: {
				title?: string;
				color?: string;
			};
			counter?: SystemMenuCounterOptions;
			extraIcon?: SystemMenuExtraIcon<THandler>;
			subMenu?: SystemMenuOptions<THandler>;
			uiButtonOptions?: Omit<ButtonOptionsBase<ButtonStateValue, Button, THandler>, 'systemMenu' | 'menu'> & {
				systemMenu?: SystemMenuOptions<THandler> | false;
				menu?: LegacyMenuOptions<THandler> | false;
			};
			isSelected?: boolean;
			isLocked?: boolean;
			disabled?: boolean;
			closeOnSubItemClick?: boolean;
			svg?: SVGElement;
			onClick?: ((this: SystemMenuItem) => unknown) | THandler | null;
			[option: string]: unknown;
		};

		type ButtonStateValue = (typeof ButtonState)[Exclude<keyof typeof ButtonState, 'prototype'>];

		type SplitButtonStateValue = (typeof SplitButtonState)[Exclude<keyof typeof SplitButtonState, 'prototype'>];

		type ButtonIconPositionValue = (typeof ButtonIconPosition)[Exclude<keyof typeof ButtonIconPosition, 'prototype'>];

		type SystemMenuInstance = {
			getOptions(): SystemMenuOptions;
			getPopup(): BX.Main.Popup | null;
			getPopupContainer(): HTMLElement | null;
			show(bindElement: HTMLElement, options?: {
				viaKeyboard?: boolean;
			}): void;
			updateItems(items: SystemMenuItem[]): void;
			adjustPositionTree(): void;
			close(): void;
			destroy(): void;
		};

		type SystemMenuSection = {
			code?: string;
			title?: string;
			design?: 'default' | 'accent';
			[option: string]: unknown;
		};

		type SystemMenuRichHeader<THandler = never> = {
			design?: 'default' | 'copilot';
			title?: string;
			subtitle?: string;
			icon?: string;
			onClick?: ((this: HTMLElement, event: globalThis.Event) => unknown) | THandler | null;
			[option: string]: unknown;
		};

		type AirButtonStyleValue = (typeof AirButtonStyle)[Exclude<keyof typeof AirButtonStyle, 'prototype'>];

		type SplitButtonOptions<THandler = never> = Omit<ButtonOptionsBase<SplitButtonStateValue, SplitButton, THandler>, 'tag' | 'round' | 'baseClass'> & {
			mainButton?: Omit<SplitButtonSlotOptions<THandler>, 'style' | 'useAirDesign'>;
			menuButton?: Omit<SplitButtonSlotOptions<THandler>, 'text'>;
			switcher?: SplitButtonSwitcherButtonOptions | true | null;
			menuTarget?: SplitSubButtonTypeValue;
		};

		type SplitSubButtonOptions<THandler = never> = BaseButtonOptions<SplitSubButton, THandler> & {
			buttonType?: SplitSubButtonTypeValue;
			splitButton?: SplitButton;
			switcherOptions?: ButtonNativeSwitcherOptions | true;
			style?: AirButtonStyleValue;
		};

		type SplitSubButtonTypeValue = ((typeof SplitSubButtonType)[Exclude<keyof typeof SplitSubButtonType, 'prototype'>]);

		type ButtonStyleValue = (typeof ButtonStyle)[Exclude<keyof typeof ButtonStyle, 'prototype'>];

		type SystemMenuConstructor = new (options: SystemMenuOptions) => SystemMenuInstance;

		type SerializedHandler = {
			code?: string;
			event?: string;
			handler?: string;
			context?: string;
		};

		type SerializedButtonOptions = ButtonOptionsBase<ButtonStateValue | SplitButtonStateValue, never, SerializedHandler> & Pick<SplitButtonOptions, 'menuTarget' | 'switcher'> & {
			mainButton?: SerializedSplitSlotOptions;
			menuButton?: SerializedSplitSlotOptions;
		};

		type SerializedMenuOptions = SystemMenuOptions<SerializedHandler>;

		class BaseButton<TOptions extends BaseButtonOptions<never> = BaseButtonOptions, TResult = never> implements IButton {
			options: TOptions;
			button: HTMLElement | null;
			textNode: HTMLElement | null;
			counterNode: HTMLElement | null;
			text: string;
			counter: number | string | null;
			events: Record<string, ButtonEventHandler<this>>;
			link: string;
			maxWidth: number | null;
			tag: ButtonTagValue;
			baseClass: string;
			disabled: boolean;
			constructor(options?: TOptions);
			/**
			 * @protected
			 */
			init(): void;
			setAirDesign(use: boolean): void;
			hasAirDesign(): boolean;
			/**
			 * @protected
			 */
			getDefaultOptions(): Partial<TOptions>;
			render(): HTMLElement;
			renderTo(node: HTMLElement): HTMLElement;
			getContainer(): HTMLElement;
			/**
			 * @protected
			 */
			getBaseClass(): string;
			setText(text?: string | null): this;
			getTextContainer(): HTMLElement | null;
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
			getLeftCounter(): ButtonCounter | null | undefined;
			getRightCounter(): ButtonCounter | null | undefined;
			/**
			 * use for old buttons (without useAirTheme option)
			 */
			setCounter(counter?: number | string | null): ChainResult<this, TResult>;
			getCounter(): number | string | null;
			setLink(link?: string): ChainResult<this, TResult>;
			getLink(): string;
			setMaxWidth(maxWidth?: number | null): this;
			getMaxWidth(): number | null;
			getTag(): ButtonTagValue;
			setProps(props?: ButtonProps): this;
			getProps(): {
				[property: string]: string;
			};
			setDataSet(props?: ButtonDataset): this;
			getDataSet(): DOMStringMap;
			addClass(className?: string): this;
			removeClass(className: string): this;
			setDisabled(disabled?: boolean): this;
			isDisabled(): boolean;
			isInputType(): boolean;
			bindEvents(events?: Record<string, ButtonEventHandler<this> | null>): this;
			unbindEvents(events: string[]): this;
			bindEvent(eventName: string, fn?: ButtonEventHandler<this> | null): this;
			unbindEvent(eventName: string): this;
			/**
			 * @protected
			 */
			isEnumValue(value: unknown, enumeration: object): boolean;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class IButton {
			render(): HTMLElement;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonTag {
			static BUTTON: 0;
			static LINK: 1;
			static SUBMIT: 2;
			static INPUT: 3;
			static DIV: 4;
			/** Renders a <button> element. */
			static SPAN: 5;
		}

		class ButtonCounter {
			constructor(options: ButtonCounterOptions);
			render(): HTMLElement;
			getValue(): number | string;
			setValue(value: number): void;
			setColor(color: string): void;
			setStyle(style: string): void;
			validateOptions(options: ButtonCounterOptions): void;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonSize {
			static EXTRA_LARGE: 'ui-btn-xl';
			static LARGE: 'ui-btn-lg';
			static MEDIUM: 'ui-btn-md';
			static SMALL: 'ui-btn-sm';
			static EXTRA_SMALL: 'ui-btn-xs';
			static EXTRA_EXTRA_SMALL: 'ui-btn-xss';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonColor {
			static DANGER: 'ui-btn-danger';
			static DANGER_DARK: 'ui-btn-danger-dark';
			static DANGER_LIGHT: 'ui-btn-danger-light';
			static SUCCESS: 'ui-btn-success';
			static SUCCESS_DARK: 'ui-btn-success-dark';
			static SUCCESS_LIGHT: 'ui-btn-success-light';
			static PRIMARY_DARK: 'ui-btn-primary-dark';
			static PRIMARY: 'ui-btn-primary';
			static SECONDARY: 'ui-btn-secondary';
			static SECONDARY_LIGHT: 'ui-btn-secondary-light';
			static WARNING_LIGHT: 'ui-btn-warning-light';
			static LINK: 'ui-btn-link';
			static LIGHT: 'ui-btn-light';
			static LIGHT_BORDER: 'ui-btn-light-border';
			static AI: 'ui-btn-color-ai';
			static BASE_LIGHT: 'ui-btn-base-light';
			static COLLAB: 'ui-btn-collab';
			static PRIMARY_BORDER: 'ui-btn-primary-border';
			static CURTAIN_PRIMARY: 'ui-btn-primary-curtain';
			static CURTAIN_WARNING: 'ui-btn-primary-warning';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonIcon {
			static UNFOLLOW: 'ui-btn-icon-unfollow';
			static FOLLOW: 'ui-btn-icon-follow';
			static ADD: 'ui-btn-icon-add';
			static ADD_M: 'ui-btn-icon-add-m';
			static STOP: 'ui-btn-icon-stop';
			static START: 'ui-btn-icon-start';
			static PAUSE: 'ui-btn-icon-pause';
			static ADD_FOLDER: 'ui-btn-icon-add-folder';
			static SETTING: 'ui-btn-icon-setting';
			static TASK: 'ui-btn-icon-task';
			static INFO: 'ui-btn-icon-info';
			static SEARCH: 'ui-btn-icon-search';
			static PRINT: 'ui-btn-icon-print';
			static LIST: 'ui-btn-icon-list';
			static BUSINESS: 'ui-btn-icon-business';
			static BUSINESS_CONFIRM: 'ui-btn-icon-business-confirm';
			static BUSINESS_WARNING: 'ui-btn-icon-business-warning';
			static CAMERA: 'ui-btn-icon-camera';
			static PHONE_UP: 'ui-btn-icon-phone-up';
			static PHONE_DOWN: 'ui-btn-icon-phone-down';
			static PHONE_CALL: 'ui-btn-icon-phone-call';
			static BACK: 'ui-btn-icon-back';
			static REMOVE: 'ui-btn-icon-remove';
			static DOWNLOAD: 'ui-btn-icon-download';
			static DOTS: 'ui-btn-icon-dots';
			static DONE: 'ui-btn-icon-done';
			static CANCEL: 'ui-btn-icon-cancel';
			static DISK: 'ui-btn-icon-disk';
			static LOCK: 'ui-btn-icon-lock';
			static MAIL: 'ui-btn-icon-mail';
			static CHAT: 'ui-btn-icon-chat';
			static PAGE: 'ui-btn-icon-page';
			static CLOUD: 'ui-btn-icon-cloud';
			static EDIT: 'ui-btn-icon-edit';
			static SHARE: 'ui-btn-icon-share';
			static ANGLE_UP: 'ui-btn-icon-angle-up';
			static ANGLE_DOWN: 'ui-btn-icon-angle-down';
			static EYE_OPENED: 'ui-btn-icon-eye-opened';
			static EYE_CLOSED: 'ui-btn-icon-eye-closed';
			static ALERT: 'ui-btn-icon-alert';
			static FAIL: 'ui-btn-icon-fail';
			static SUCCESS: 'ui-btn-icon-success';
			static PLAN: 'ui-btn-icon-plan';
			static TARIFF: 'ui-btn-icon-tariff';
			static BATTERY: 'ui-btn-icon-battery';
			static NO_BATTERY: 'ui-btn-icon-no-battery';
			static HALF_BATTERY: 'ui-btn-icon-half-battery';
			static LOW_BATTERY: 'ui-btn-icon-low-battery';
			static CRIT_BATTERY: 'ui-btn-icon-crit-battery';
			static DEMO: 'ui-btn-icon-demo';
			static ROBOTS: 'ui-btn-icon-robots';
			static NOTE: 'ui-btn-icon-note';
			static SCRIPT: 'ui-btn-icon-script';
			static PRINT2: 'ui-btn-icon-print-2';
			static FUNNEL: 'ui-btn-icon-funnel';
			static FORWARD: 'ui-btn-icon-forward';
			static COPY: 'ui-btn-icon-copy';
			static AI: 'ui-btn-icon-ai ui-icon-set__scope';
			static BUSINESS_NEW: 'ui-btn-icon-business-new';
			static OUTLINE_ADD: 'ui-btn-icon-outline-add';
			static HELP: 'ui-btn-icon-help';
			static CHECK: 'ui-btn-icon-check';
			static CHEVRON_LEFT_S: 'ui-btn-icon-chevron-left-s';
			static CHEVRON_RIGHT_S: 'ui-btn-icon-chevron-right-s';
			static REFRESH: 'ui-btn-icon-refresh';
			static APPS: 'ui-btn-icon-apps';
			static IMAGE: 'ui-btn-icon-image';
			static CITY: 'ui-btn-icon-city';
			static TWO_PERSONS: 'ui-btn-icon-two-persons';
			static COPILOT: 'ui-btn-icon-copilot';
			static RELOAD: 'ui-btn-icon-reload';
			static WORKFLOW: 'ui-btn-icon-workflow';
			static PERSON: 'ui-btn-icon-person';
			static WORKFLOW_STOP: 'ui-btn-icon-workflow-stop';
			static MARKET: 'ui-btn-icon-market';
			static KEY: 'ui-btn-icon-key';
			static MAIL_PLUS: 'ui-btn-icon-mail-plus';
			static FUNNEL_FILTER: 'ui-btn-icon-funnel-filter';
			static CALENDAR_WITH_SLOTS: 'ui-btn-icon-calendar-with-slots';
			static CHATS: 'ui-btn-icon-chats';
			static CALENDAR_WITH_CHECKS: 'ui-btn-icon-calendar-with-checks';
			static EXCLAMATION: 'ui-btn-icon-exclamation';
			static VIBECODE: 'ui-btn-icon-vibecode';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonState {
			static HOVER: 'ui-btn-hover';
			static ACTIVE: 'ui-btn-active';
			static DISABLED: 'ui-btn-disabled';
			static CLOCKING: 'ui-btn-clock';
			static WAITING: 'ui-btn-wait';
			static AI_WAITING: 'ui-btn-ai-waiting';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class Button<TOptions extends ButtonOptionsBase<ButtonStateValue | SplitButtonStateValue, never> = ButtonOptions, TState extends ButtonStateValue | SplitButtonStateValue = ButtonStateValue, TResult = never> extends BaseButton<TOptions, TResult> {
			static BASE_CLASS: string;
			isDependOnTheme: boolean | null;
			size: ButtonSizeValue | null;
			color: ButtonColorValue | null;
			icon: ButtonIconValue | null;
			state: TState | null;
			id: string | null;
			context: unknown;
			menuWindow: BX.Main.Menu | null;
			constructor(options?: ButtonOptions);
			static Size: typeof ButtonSize;
			static Color: typeof ButtonColor;
			static State: typeof ButtonState;
			static Icon: typeof ButtonIcon;
			static IconPosition: typeof ButtonIconPosition;
			static Tag: typeof ButtonTag;
			static Style: typeof ButtonStyle;
			static AirStyle: typeof AirButtonStyle;
			setText(text?: string | null): this;
			setProps(props?: ButtonProps): this;
			setDataSet(props?: ButtonDataset): this;
			setSize(size: ButtonSizeValue | null | undefined): this;
			getSize(): ButtonSizeValue | null;
			setColor(color: ButtonColorValue | null | undefined): this;
			getColor(): ButtonColorValue | null;
			setIcon(icon: string | null | undefined, iconPosition?: ButtonIconPositionValue): this;
			setCollapsedIcon(icon: ButtonIconValue | null): void;
			getIcon(): ButtonIconValue | null;
			setState(state?: TState | null): this;
			getState(): TState | null;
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
			setMenu(options?: LegacyMenuOptions | false): this;
			/**
			 * Sets a menu rendered by the ui.system.menu extension instead of the main.popup one.
			 * Passing false removes it, while the PHP setter takes null for that. The arrow is a caller's
			 * concern here, unlike the PHP setter, which keeps it in sync itself.
			 */
			setSystemMenu(options?: SystemMenuOptions | false): this;
			/**
			 * Returns the menu instance, which is created on the first opening: the ui.system.menu class
			 * is available at runtime only. A menu that has never been opened gives null, unlike
			 * getMenuWindow(), which has its instance right after setMenu().
			 */
			getSystemMenu(): SystemMenuInstance | null;
			/**
			 * Unlike getSystemMenu(), tells a kind of the set menu apart even before its first opening.
			 */
			hasSystemMenu(): boolean;
			getMenuBindElement(): HTMLElement;
			getMenuClickElement(): HTMLElement;
			/**
			 * @protected
			 */
			handleMenuClick(event: globalThis.Event): void;
			/**
			 * @protected
			 */
			handleMenuShow(): void;
			setAirDesign(use: boolean): void;
			/**
			 * @protected
			 */
			handleMenuClose(): void;
			getMenuWindow(): BX.Main.Menu | null;
			setId(id?: string | null): this;
			getId(): string | null | undefined;
			setActive(active?: boolean): this;
			isActive(): boolean;
			setHovered(hovered?: boolean): this;
			isHover(): boolean;
			setDisabled(disabled?: boolean): this;
			isDisabled(): boolean;
			setWaiting(waiting?: boolean): this;
			isWaiting(): boolean;
			setClocking(clocking?: boolean): this;
			isClocking(): boolean;
			/**
			 * @protected
			 */
			setProperty(property: 'size' | 'color' | 'icon' | 'state', value: unknown, enumeration: object): this;
			setContext(context: unknown): this;
			getContext(): any;
			setWide(isWide: boolean): this;
			isWide(): boolean;
			setStyle(style: string): void;
			getStyle(): string | null | undefined;
			setLeftCounter(options: ButtonCounterOptions | null): this;
			setRightCounter(options: ButtonCounterOptions | null): this;
			/**
			 * @protected
			 */
			prepareCounterOptions(options: ButtonCounterOptions | null): ButtonCounterOptions | null;
			startShimmer(): void;
			stopShimmer(): void;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SplitButtonState {
			static HOVER: 'ui-btn-hover';
			static MAIN_HOVER: 'ui-btn-main-hover';
			static MENU_HOVER: 'ui-btn-menu-hover';
			static ACTIVE: 'ui-btn-active';
			static MAIN_ACTIVE: 'ui-btn-main-active';
			static MENU_ACTIVE: 'ui-btn-menu-active';
			static DISABLED: 'ui-btn-disabled';
			static MAIN_DISABLED: 'ui-btn-main-disabled';
			static MENU_DISABLED: 'ui-btn-menu-disabled';
			static CLOCKING: 'ui-btn-clock';
			static WAITING: 'ui-btn-wait';
			static AI_WAITING: 'ui-btn-ai-waiting';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonIconPosition {
			static LEFT: 'left';
			static RIGHT: 'right';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ButtonStyle {
			static NO_CAPS: 'ui-btn-no-caps';
			static ROUND: 'ui-btn-round';
			static DROPDOWN: 'ui-btn-dropdown';
			static COLLAPSED: 'ui-btn-collapsed';
			static DEPEND_ON_THEME: 'ui-btn-themes';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AirButtonStyle {
			static FILLED: '--style-filled';
			static FILLED_WHITE: '--style-filled-white';
			static FILLED_BITRIX_GPT: '--style-filled-bitrix-gpt';
			static TINTED: '--style-tinted';
			static TINTED_ALERT: '--style-tinted-alert';
			static TINTED_BITRIX_GPT: '--style-tinted-bitrix-gpt';
			static OUTLINE_ACCENT_1: '--style-outline-accent-1';
			static OUTLINE_ACCENT_2: '--style-outline-accent-2';
			static OUTLINE: '--style-outline';
			static OUTLINE_NO_ACCENT: '--style-outline-no-accent';
			static OUTLINE_BITRIX_GPT: '--style-outline-bitrix-gpt';
			static PLAIN_ACCENT: '--style-plain-accent';
			static PLAIN: '--style-plain';
			static PLAIN_NO_ACCENT: '--style-plain-no-accent';
			static SELECTION: '--style-selection';
			static FILLED_COPILOT: '--style-filled-copilot';
			static FILLED_SUCCESS: '--style-filled-success';
			static FILLED_ALERT: '--style-filled-alert';
			static FILLED_BOOST: '--style-filled-boost';
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SplitButton extends Button<NormalizedSplitButtonOptions, SplitButtonStateValue, SplitSubButton> {
			static BASE_CLASS: string;
			mainButton: SplitSubButton;
			menuButton: SplitSubButton;
			switcherButton: SplitSubButton | undefined;
			menuTarget: SplitSubButtonTypeValue;
			constructor(options?: SplitButtonOptions);
			init(): void;
			static State: typeof SplitButtonState;
			getContainer(): HTMLElement;
			getMainButton(): SplitSubButton;
			getMenuButton(): SplitSubButton;
			getSwitcherButton(): SplitSubButton | undefined;
			getSwitcher(): BX.UI.Switcher | undefined;
			setAirDesign(use: boolean): void;
			setText(text?: string | null): this;
			getText(): string;
			setCounter(counter?: number | string | null): SplitSubButton;
			setLeftCounter(options: ButtonCounterOptions | null): this;
			setRightCounter(options: ButtonCounterOptions | null): this;
			getCounter(): number | string | null;
			setLink(link?: string): SplitSubButton;
			getLink(): string;
			setState(state?: SplitButtonStateValue | null): this;
			setDisabled(disabled?: boolean): this;
			/**
			 * @protected
			 */
			getMenuBindElement(): HTMLElement;
			/**
			 * @protected
			 */
			handleMenuShow(): void;
			/**
			 * @protected
			 */
			handleMenuClose(): void;
			/**
			 * @protected
			 */
			getMenuClickElement(): HTMLElement;
			getMenuTarget(): SplitSubButtonTypeValue;
			setDropdown(dropdown?: boolean): this;
			isDropdown(): boolean;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SplitSubButton extends BaseButton<SplitSubButtonOptions> {
			buttonType: SplitSubButtonTypeValue | undefined;
			splitButton: SplitButton | undefined;
			switcher: BX.UI.Switcher | undefined;
			constructor(options?: SplitSubButtonOptions);
			static Type: typeof SplitSubButtonType;
			init(): void;
			/**
			 * @public
			 * @return {SplitButton}
			 */
			getSplitButton(): SplitButton;
			/**
			 * @public
			 * @return {boolean}
			 */
			isMainButton(): boolean;
			/**
			 * @public
			 * @return {boolean}
			 */
			isMenuButton(): boolean;
			isSwitcherButton(): boolean;
			setText(text?: string | null): this;
			setProps(props?: ButtonProps): this;
			setDataSet(props?: ButtonDataset): this;
			getContainer(): HTMLElement;
			getSwitcher(): BX.UI.Switcher | undefined;
			/**
			 * @public
			 * @param {boolean} [flag=true]
			 * @return {this}
			 */
			setActive(flag?: boolean): this;
			/**
			 * @public
			 * @return {boolean}
			 */
			isActive(): boolean;
			/**
			 * @public
			 * @param {boolean} [flag=true]
			 * @return {this}
			 */
			setDisabled(flag?: boolean): this;
			/**
			 * @public
			 * @param {boolean} flag
			 * @return {this}
			 */
			setHovered(flag?: boolean): this;
			/**
			 * @public
			 * @return {boolean}
			 */
			isHovered(): boolean;
			/**
			 * @private
			 * @param flag
			 * @param globalState
			 * @param mainState
			 * @param menuState
			 */
			toggleState(flag: boolean | undefined, globalState: SplitButtonStateValue, mainState: SplitButtonStateValue, menuState: SplitButtonStateValue): void;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SplitSubButtonType {
			static MAIN: 'ui-btn-main';
			static MENU: 'ui-btn-menu';
			static SWITCHER: 'ui-btn-switcher';
		}

		class ButtonManager {
			/**
			 * @public
			 * @param {HTMLButtonElement | HTMLAnchorElement | HTMLInputElement} node
			 * @return {Button | SplitButton}
			 */
			static createFromNode(node: HTMLElement): Button | SplitButton;
			static createByUniqId(id: string): Button | SplitButton | null;
			/**
			 * @deprecated
			 * @param uniqId
			 * @return {null|*}
			 */
			static getByUniqid(uniqId: string): Button | SplitButton | null;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AddButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ApplyButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CancelButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CloseButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CreateButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SaveButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SendButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SettingsButton extends Button {
			getDefaultOptions(): ButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class AddSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ApplySplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CancelSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CloseSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CreateSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SaveSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class SendSplitButton extends SplitButton {
			getDefaultOptions(): SplitButtonOptions;
		}
	}
}

type ButtonEventHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: globalThis.Event): unknown;
}['bivarianceHack'];

type ChainResult<TSelf, TResult> = [TResult] extends [never] ? TSelf : TResult;

type ButtonProps = Record<string, string | number | boolean | null>;

type ButtonDataset = Record<string, string | number | null>;

type ButtonClickHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: MouseEvent): unknown;
}['bivarianceHack'];

type ButtonOptionsBase<TState, TButton, THandler = never> = BX.UI.BaseButtonOptions<TButton, THandler> & {
	color?: BX.UI.ButtonColorValue | null;
	icon?: BX.UI.ButtonIconValue | ButtonIconSetValue;
	collapsedIcon?: BX.UI.ButtonIconValue | '';
	state?: TState | null;
	id?: string | null;
	menu?: LegacyMenuOptions<THandler> | false;
	systemMenu?: BX.UI.SystemMenuOptions<THandler> | false;
	context?: unknown;
	noCaps?: boolean;
	round?: boolean;
	dropdown?: boolean;
	dependOnTheme?: boolean;
	/** Use only with the useAirDesign: true option. */
	style?: BX.UI.AirButtonStyleValue;
	wide?: boolean;
	/** Use only with the useAirDesign: true option. */
	iconPosition?: BX.UI.ButtonIconPositionValue;
	/** Use only with the useAirDesign: true option. */
	removeLeftCorners?: boolean;
	/** Use only with the useAirDesign: true option. */
	removeRightCorners?: boolean;
};

type ButtonIconSetValue = IconSetValue<typeof BX.UI.IconSet.Actions> | IconSetValue<typeof BX.UI.IconSet.Animated> | IconSetValue<typeof BX.UI.IconSet.ContactCenter> | IconSetValue<typeof BX.UI.IconSet.CRM> | IconSetValue<typeof BX.UI.IconSet.Disk> | IconSetValue<typeof BX.UI.IconSet.DiskCompact> | IconSetValue<typeof BX.UI.IconSet.Editor> | IconSetValue<typeof BX.UI.IconSet.Main> | IconSetValue<typeof BX.UI.IconSet.Outline> | IconSetValue<typeof BX.UI.IconSet.SmallOutline> | IconSetValue<typeof BX.UI.IconSet.Social> | IconSetValue<typeof BX.UI.IconSet.Solid> | IconSetValue<typeof BX.UI.IconSet.Special>;

type IconSetValue<T> = T[keyof T];

type LegacyMenuOptions<THandler = never> = Omit<ButtonNativeMenuOptions, 'items' | 'animation'> & {
	items?: LegacyMenuItemOptions<THandler>[];
	animation?: ButtonNativeMenuOptions['animation'] | null;
};

type ButtonNativeMenuOptions = ButtonObjectConstructorOptions<typeof BX.Main.Menu>;

type ButtonObjectConstructorOptions<T> = T extends {
	new (...args: infer A): object;
	new (...args: infer B): object;
} ? Extract<NonNullable<A[0] | B[0]>, object> : never;

type LegacyMenuItemOptions<THandler = never> = Omit<ButtonNativeMenuItemOptions, 'onclick' | 'events' | 'items'> & {
	onclick?: ButtonNativeMenuItemOptions['onclick'] | THandler | null;
	events?: Record<string, ((event: globalThis.Event) => unknown) | THandler>;
	items?: LegacyMenuItemOptions<THandler>[];
};

type ButtonNativeMenuItemOptions = ConstructorParameters<typeof BX.Main.MenuItem>[0];

type ButtonNativePopupOptions = ButtonObjectConstructorOptions<typeof BX.Main.Popup>;

type SystemMenuCounterOptions = Omit<BX.UI.CounterOptions, 'style' | 'color' | 'secondaryColor' | 'size'> & {
	style?: string;
	color?: string;
	secondaryColor?: string;
	size?: string;
};

type SystemMenuExtraIcon<THandler = never> = {
	icon?: string;
	onClick?: ((this: SystemMenuExtraIcon) => unknown) | THandler | null;
	isSelected?: boolean;
	[option: string]: unknown;
};

type NormalizedSplitButtonOptions = BX.UI.SplitButtonOptions & {
	mainButton?: SplitButtonOwnedSlotOptions;
	menuButton?: SplitButtonOwnedSlotOptions;
	tag?: BX.UI.ButtonTagValue;
	baseClass?: string;
};

type SplitButtonOwnedSlotOptions = Pick<BX.UI.SplitSubButtonOptions, 'buttonType' | 'splitButton'>;

type ButtonNativeSwitcherOptions = NonNullable<ConstructorParameters<typeof BX.UI.Switcher>[0]>;

type SplitButtonSlotOptions<THandler> = Omit<BX.UI.SplitSubButtonOptions<THandler>, 'baseClass' | 'buttonType' | 'splitButton' | 'tag'> & {
	tag?: Exclude<BX.UI.ButtonTagValue, typeof BX.UI.ButtonTag.INPUT | typeof BX.UI.ButtonTag.SUBMIT>;
};

type SplitButtonSwitcherButtonOptions = Omit<ButtonNativeSwitcherOptions, 'useAirDesign' | 'size'>;

type SerializedSplitSlotOptions = Omit<BX.UI.SplitSubButtonOptions<BX.UI.SerializedHandler>, 'baseClass'>;

export {};
