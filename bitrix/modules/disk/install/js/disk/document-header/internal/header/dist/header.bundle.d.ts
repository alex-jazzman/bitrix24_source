/* eslint-disable */
type ActionBarContext = {
	AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
	ButtonSize: typeof BX.Vue3.Components.ButtonSize;
	presentationAdapter: BX.Disk.PresentationAdapter | null;
	fileChatAdapter: BX.Disk.FileChatAdapter | null;
};

type ActionBarState = {
	/** The bar carries out one action at a time, so a single element names the button which waits. */
	waitingElement: BX.Disk.HeaderElementValue | null;
	spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
	isPresentationActive: boolean;
	unsubscribeFromPresentation: (() => void) | null;
	isChatExpanded: boolean;
	unsubscribeFromChat: (() => void) | null;
};

/**
 * What the shell of the page gave the header besides the composition. An action which needs it is
 * only shown while the shell answers for it.
 */
type ActionContext = {
	presentationAdapter: BX.Disk.PresentationAdapter | null;
	fileChatAdapter: BX.Disk.FileChatAdapter | null;
};

type HeaderAction = {
	element: BX.Disk.HeaderElementValue;
	icon: string;
	style: string;
	buttonClass?: string;
	caption: string;
	accessibleName: string;
	text: string;
	linkUrl: string;
	dataset: {
		headerAction: BX.Disk.HeaderElementValue;
		testid: string;
	};
	run: (() => void | Promise<void>) | null;
};

type ActionDescriptor = {
	element: BX.Disk.HeaderElementValue;
	icon: string;
	style?: string;
	buttonClass?: string;
	phraseCode: string;
	ariaPhraseCode?: string;
	testId: string;
	/** Whether the action carries a caption when the bar has room for captions. */
	hasCaption: boolean;
	/**
	 * The address of an action which is a link: the browser does the work, so such an action carries
	 * no `run` of its own.
	 */
	linkUrl?: (composition: BX.Disk.CompositionModel) => string;
	/** An action the shell of the page answers for is out of the bar while the shell does not. */
	isAvailable?: (context: ActionContext) => boolean;
	/** An action which gives its promise back keeps its own button waiting until the work is over. */
	run?: (composition: BX.Disk.CompositionModel, context: ActionContext) => void | Promise<void>;
};

type ButtonTagValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonTag)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonTag, 'prototype'>];

type ButtonSizeValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonSize)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonSize, 'prototype'>];

type ButtonStateValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonState)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonState, 'prototype'>];

type AirButtonStyleValue = (typeof BX.Disk.DocumentHeaderInternal.AirButtonStyle)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.AirButtonStyle, 'prototype'>];

type ButtonOptionsBase<TState, TButton, THandler = never> = BaseButtonOptions<TButton, THandler> & {
	color?: ButtonColorValue | null;
	icon?: ButtonIconValue | ButtonIconSetValue;
	collapsedIcon?: ButtonIconValue | '';
	state?: TState | null;
	id?: string | null;
	menu?: LegacyMenuOptions<THandler> | false;
	systemMenu?: SystemMenuOptions<THandler> | false;
	context?: unknown;
	noCaps?: boolean;
	round?: boolean;
	dropdown?: boolean;
	dependOnTheme?: boolean;
	/** Use only with the useAirDesign: true option. */
	style?: AirButtonStyleValue;
	wide?: boolean;
	/** Use only with the useAirDesign: true option. */
	iconPosition?: ButtonIconPositionValue;
	/** Use only with the useAirDesign: true option. */
	removeLeftCorners?: boolean;
	/** Use only with the useAirDesign: true option. */
	removeRightCorners?: boolean;
};

type BaseButtonOptions<TButton = BX.Disk.DocumentHeaderInternal.BaseButton<BaseButtonOptions<never>, never>, THandler = never> = {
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

type ButtonEventHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: Event): unknown;
}['bivarianceHack'];

type ButtonCounterOptions = {
	color?: string | null;
	style?: string | null;
	size?: string | null;
	value?: number | null;
	maxValue?: number | null;
	useSymbolPercent?: boolean;
};

type ChainResult<TSelf, TResult> = [TResult] extends [never] ? TSelf : TResult;

type ButtonProps = Record<string, string | number | boolean | null>;

type ButtonDataset = Record<string, string | number | null>;

type ButtonClickHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: MouseEvent): unknown;
}['bivarianceHack'];

type ButtonColorValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonColor)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonColor, 'prototype'>];

type ButtonIconValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonIcon)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonIcon, 'prototype'>];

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
	events?: Record<string, ((event: Event) => unknown) | THandler>;
	items?: LegacyMenuItemOptions<THandler>[];
};

type ButtonNativeMenuItemOptions = ConstructorParameters<typeof BX.Main.MenuItem>[0];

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

type ButtonNativePopupOptions = ButtonObjectConstructorOptions<typeof BX.Main.Popup>;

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
	uiButtonOptions?: Omit<ButtonOptionsBase<ButtonStateValue, BX.Disk.DocumentHeaderInternal.Button, THandler>, 'systemMenu' | 'menu'> & {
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
	onClick?: ((this: HTMLElement, event: Event) => unknown) | THandler | null;
	[option: string]: unknown;
};

type ButtonIconPositionValue = (typeof BX.Disk.DocumentHeaderInternal.ButtonIconPosition)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.ButtonIconPosition, 'prototype'>];

type SplitButtonStateValue = (typeof BX.Disk.DocumentHeaderInternal.SplitButtonState)[Exclude<keyof typeof BX.Disk.DocumentHeaderInternal.SplitButtonState, 'prototype'>];

type ButtonOptions = ButtonOptionsBase<ButtonStateValue, BX.Disk.DocumentHeaderInternal.Button>;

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

type ContentWarningContext = {
	HeaderTestId: typeof BX.Disk.DocumentHeaderInternal.HeaderTestId;
	IconSize: number;
	WarningIcon: string;
};

type HintBinding = {
	text: string;
	popupOptions: Object;
};

type EditActionContext = {
	AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
	ButtonSize: typeof BX.Vue3.Components.ButtonSize;
	EditControl: string;
	EditIcon: string;
	EditorsControl: string;
	HeaderTestId: typeof BX.Disk.DocumentHeaderInternal.HeaderTestId;
	ViewControl: string;
	ViewIcon: string;
	editUrl: string;
	editForm: Record<string, string> | undefined;
	editModeAdapter: BX.Disk.EditModeAdapter | null;
	shouldShowPromoImmediately: boolean;
};

type EditActionState = {
	isMenuOpen: boolean;
	anchor: HTMLElement | null;
	closedAt: number;
	/** The menu of the design system arrives on the first opening and stays for the next ones. */
	menuComponent: BX.Disk.DeferredComponent | null;
	isMenuLoading: boolean;
	spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
	/** What the page which edits in place reports; `null` for a page which leads away to an editor. */
	editModeState: BX.Disk.EditModeState | null;
	unsubscribeFromEditMode: (() => void) | null;
	modeSpinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
};

type MenuBinding = {
	bindElement: HTMLElement | null;
	items: MenuItem[];
};

/** What the menu of the design system is given, described here so it is not carried by the opening. */
type MenuItem = {
	id: string;
	title: string;
	onClick: () => void;
};

type EditRefusalContext = {
	HeaderTestId: typeof BX.Disk.DocumentHeaderInternal.HeaderTestId;
	IconSize: number;
	LockIcon: string;
	editModeAdapter: BX.Disk.EditModeAdapter | null;
};

type EditRefusalState = {
	/** What the page which edits in place reports; `null` for a page which leads away to an editor. */
	editModeState: BX.Disk.EditModeState | null;
	unsubscribeFromEditMode: (() => void) | null;
};

type HintBinding = {
	text: string;
	popupOptions: Object;
};

type HeaderState = {
	adaptation: BX.Disk.WidthAdaptation;
	unobserve: (() => void) | null;
};

type LogoAttributes = {
	href?: string;
	target?: string;
	rel?: string;
	role?: string;
};

type HintValue = string | HintParams | (() => string | HintParams) | false | null | undefined;

type HintParams = {
	text?: string;
	html?: string;
	popupOptions?: BX.Main.PopupOptions;
	position?: 'top' | 'bottom';
	timeout?: number;
	interactivity?: boolean;
};

type ObjectNameContext = {
	shouldRenderNameAsPageHeading: boolean;
	HeaderTestId: typeof BX.Disk.DocumentHeaderInternal.HeaderTestId;
	CheckIcon: string;
	CheckSize: number;
	PencilIcon: string;
	PencilSize: number;
};

type ObjectNameState = {
	draft: string;
	errorMessage: string;
	fieldWidth: number;
	/** What an input method shows while it composes: the model learns of it only when the composition ends. */
	composingDraft: string | null;
	isEditing: boolean;
	isSaving: boolean;
	isShortened: boolean;
	unobserve: (() => void) | null;
	/** The field of the design system arrives on the first rename and stays for the next ones. */
	field: BX.Disk.DeferredInput | null;
	isFieldLoading: boolean;
	spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
	/** The address the field points at its reason by; one header can share a page with another. */
	errorId: string;
};

type HintBinding = {
	text: string;
	popupOptions: Object;
};

type PresenceStackState = {
	isOpen: boolean;
	anchor: HTMLElement | null;
	closedAt: number;
	/** The bubble of the design system arrives on the first opening and stays for the next ones. */
	popover: BX.Disk.DeferredPopover | null;
	isPopoverLoading: boolean;
	/** The faces arrive with the first roster to draw; until they do, the block holds their place. */
	avatar: BX.Disk.DeferredComponent | null;
	isAvatarLoading: boolean;
	/** Asks made for the faces, counted so a refusal which repeats stops being answered. */
	avatarAttempts: number;
	spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
};

/** What the bubble of the design system is given, described here so it is not carried by the opening. */
type PopoverBinding = {
	target: HTMLElement | null;
	positioning: {
		position: string;
		alignment: string;
		offset: number;
	};
};

type AvatarOptions = {
	size: number;
	userName: string;
	userpicPath: string;
};

type IndicatorContext = {
	AirButtonStyle: typeof BX.Vue3.Components.AirButtonStyle;
	ButtonSize: typeof BX.Vue3.Components.ButtonSize;
	HeaderTestId: typeof BX.Disk.DocumentHeaderInternal.HeaderTestId;
	IconSize: number;
	RetryControl: string;
	adapter: BX.Disk.EditorAdapter | null;
	editsInPlace: boolean;
	status: BX.Disk.SaveStatus;
};

type IndicatorState = {
	spinner: Spinner | null;
	isRetrying: boolean;
	retrySpinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
};

/** The loader is a class of its own: only the part of it the status uses is described here. */
type Spinner = {
	show: (target: HTMLElement) => void;
	hide: () => void;
	destroy: () => void;
};

type LoadCompositionResult = {
	success: true;
} | {
	success: false;
	error: BX.Disk.HeaderServiceError;
};

type PresenceLoadResult = {
	success: true;
} | {
	success: false;
	error: BX.Disk.HeaderServiceError;
};

declare namespace BX.Disk.DocumentHeaderInternal {
	/**
	 * The application of the header: the store, the components and the subscriptions to the editor. The
	 * facade `disk.document-header` checks the context of the opening and creates the application once this
	 * extension has arrived, so the context is taken here as already checked.
	 */
	class HeaderApplication {
		constructor(container: HTMLElement, context: BX.Disk.MountContext);
		unmount(): void;
		/**
		 * Renaming of the object from outside the header - the editor of the object may rename it on its
		 * own side, and the object follows. The header owns its own store, so the store is addressed here
		 * rather than through whichever one happens to be active on the page.
		 */
		rename(newName: string): Promise<BX.Disk.RenameResult>;
	}

	/**
	 * The live channel of the roster. The roster travels to the private channel of the user, so a page
	 * which already listens to it carries the events of the header as well - a second connection to the
	 * same channel would only double the cost of every opened document. A page without such a client - an
	 * opening by an external link among them - gets a client opened here instead.
	 *
	 * Listening alone would show nothing: the server sends a roster event to the openings registered in
	 * that roster, so the channel also holds the registration of this one - it enters the roster, confirms
	 * itself while the page lives and leaves when the page goes away. The shell of the page names the
	 * component serving those requests, because only it knows which one renders it.
	 *
	 * A channel that could not be opened is not an error of the header: the block keeps showing the last
	 * confirmed roster and adds nothing to it, while the beat keeps trying to open the channel again.
	 *
	 * Beside the roster the opening keeps a contour of its own: in a channel of its presence scope it tells
	 * the neighbours it is still there and hears the same from them. That channel is served with the presence
	 * configuration and nowhere else, so whoever hears a confirmation is an opening the same roster is served
	 * to. The contour costs the server nothing, so it beats often, while the roster is asked for rarely. It
	 * costs a connection of pull though, and one is held only while the roster holds a neighbour to tell.
	 */
	class PresenceChannel {
		constructor(componentName: string, pageClient?: BX.Disk.PullClientInstance | null);
		/**
		 * @returns whether the live channel is open; a refused one leaves the block on its last roster.
		 */
		start(config: BX.Disk.PresenceConfig): Promise<boolean>;
		stop(): void;
	}

	/**
	 * Actions of the header. An action belongs to the bar only while its element belongs to the
	 * composition; the bar keeps no rules of its own and asks the features to do the work.
	 */
	const ActionBar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		chatOnly: BooleanConstructor;
		excludeChat: BooleanConstructor;
		showCaptions: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>, ActionBarContext, ActionBarState, {
		actionContext(): ActionContext;
		actions(): HeaderAction[];
		composition: () => {
			elements: BX.Disk.HeaderElementValue[];
			objectType: import("disk.document-header").ObjectType;
			mode: import("disk.document-header").CompositionMode;
			object: {
				id: number;
				name: string;
				uniqueCode: string;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: {
				code: string;
				name: string;
				isDefault: boolean;
			}[];
			editRefusal?: {
				code: string;
				message: string;
			} | null | undefined;
			fileChat?: {
				fileId: number;
			} | null | undefined;
		} | null;
		hasElement: () => (element: BX.Disk.HeaderElementValue) => boolean;
	}, {
		subscribeToChat(): void;
		/** The mode is turned on and off from outside the header as well, so the state is asked for. */
		subscribeToPresentation(): void;
		createAction(descriptor: ActionDescriptor, composition: BX.Disk.CompositionModel, linkUrl: string): HeaderAction;
		focusAction(element: BX.Disk.HeaderElementValue): void;
		findActionNode(element: BX.Disk.HeaderElementValue): HTMLElement | null;
		handleAction(action: HeaderAction): Promise<void>;
		/**
		 * The button of the design system carries neither the accessible name of an icon-only button, nor
		 * the mark of a downloading link, nor the wait through its props, so they are put onto the
		 * rendered node. A waiting button is never `disabled`: that would take it out of the tab order and
		 * drop the focus of the person who has just pressed it.
		 */
		syncButtonAttributes(): void;
		syncSpinner(): void;
		destroySpinner(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		chatOnly: BooleanConstructor;
		excludeChat: BooleanConstructor;
		showCaptions: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>> & Readonly<{}>, {
		chatOnly: boolean;
		excludeChat: boolean;
		showCaptions: boolean;
	}, {}, {
		UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
		}, {
			isMounted: boolean;
		}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}>, {
			size: ButtonSizeValue | null | undefined;
			type: string;
			style: AirButtonStyleValue | null;
			tag: "" | ButtonTagValue;
			class: string | undefined;
			text: string;
			link: string;
			loading: boolean;
			id: string;
			dataset: Record<string, string | number | null>;
			disabled: boolean;
			collapsedIcon: string | null;
			state: ButtonStateValue | null | undefined;
			noCaps: boolean;
			dropdown: boolean;
			wide: boolean;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsed: boolean;
			idKey: string;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			shimmer: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * The wait of a control which cannot answer at once - an action which asks the server, or one whose
	 * part of the design system is still on its way. The spinner is laid over the control itself: nothing
	 * is replaced in the page, so the control keeps its place in the tab order and the focus on it.
	 *
	 * One instance serves one control at a time, the way the header carries out one action at a time.
	 */
	class ButtonSpinner {
		showOver(target: HTMLElement): void;
		destroy(): void;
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

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonSize {
		static EXTRA_LARGE: "ui-btn-xl";
		static LARGE: "ui-btn-lg";
		static MEDIUM: "ui-btn-md";
		static SMALL: "ui-btn-sm";
		static EXTRA_SMALL: "ui-btn-xs";
		static EXTRA_EXTRA_SMALL: "ui-btn-xss";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonState {
		static HOVER: "ui-btn-hover";
		static ACTIVE: "ui-btn-active";
		static DISABLED: "ui-btn-disabled";
		static CLOCKING: "ui-btn-clock";
		static WAITING: "ui-btn-wait";
		static AI_WAITING: "ui-btn-ai-waiting";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class AirButtonStyle {
		static FILLED: "--style-filled";
		static FILLED_WHITE: "--style-filled-white";
		static FILLED_BITRIX_GPT: "--style-filled-bitrix-gpt";
		static TINTED: "--style-tinted";
		static TINTED_ALERT: "--style-tinted-alert";
		static TINTED_BITRIX_GPT: "--style-tinted-bitrix-gpt";
		static OUTLINE_ACCENT_1: "--style-outline-accent-1";
		static OUTLINE_ACCENT_2: "--style-outline-accent-2";
		static OUTLINE: "--style-outline";
		static OUTLINE_NO_ACCENT: "--style-outline-no-accent";
		static OUTLINE_BITRIX_GPT: "--style-outline-bitrix-gpt";
		static PLAIN_ACCENT: "--style-plain-accent";
		static PLAIN: "--style-plain";
		static PLAIN_NO_ACCENT: "--style-plain-no-accent";
		static SELECTION: "--style-selection";
		static FILLED_COPILOT: "--style-filled-copilot";
		static FILLED_SUCCESS: "--style-filled-success";
		static FILLED_ALERT: "--style-filled-alert";
		static FILLED_BOOST: "--style-filled-boost";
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
	class ButtonColor {
		static DANGER: "ui-btn-danger";
		static DANGER_DARK: "ui-btn-danger-dark";
		static DANGER_LIGHT: "ui-btn-danger-light";
		static SUCCESS: "ui-btn-success";
		static SUCCESS_DARK: "ui-btn-success-dark";
		static SUCCESS_LIGHT: "ui-btn-success-light";
		static PRIMARY_DARK: "ui-btn-primary-dark";
		static PRIMARY: "ui-btn-primary";
		static SECONDARY: "ui-btn-secondary";
		static SECONDARY_LIGHT: "ui-btn-secondary-light";
		static WARNING_LIGHT: "ui-btn-warning-light";
		static LINK: "ui-btn-link";
		static LIGHT: "ui-btn-light";
		static LIGHT_BORDER: "ui-btn-light-border";
		static AI: "ui-btn-color-ai";
		static BASE_LIGHT: "ui-btn-base-light";
		static COLLAB: "ui-btn-collab";
		static PRIMARY_BORDER: "ui-btn-primary-border";
		static CURTAIN_PRIMARY: "ui-btn-primary-curtain";
		static CURTAIN_WARNING: "ui-btn-primary-warning";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonIcon {
		static UNFOLLOW: "ui-btn-icon-unfollow";
		static FOLLOW: "ui-btn-icon-follow";
		static ADD: "ui-btn-icon-add";
		static ADD_M: "ui-btn-icon-add-m";
		static STOP: "ui-btn-icon-stop";
		static START: "ui-btn-icon-start";
		static PAUSE: "ui-btn-icon-pause";
		static ADD_FOLDER: "ui-btn-icon-add-folder";
		static SETTING: "ui-btn-icon-setting";
		static TASK: "ui-btn-icon-task";
		static INFO: "ui-btn-icon-info";
		static SEARCH: "ui-btn-icon-search";
		static PRINT: "ui-btn-icon-print";
		static LIST: "ui-btn-icon-list";
		static BUSINESS: "ui-btn-icon-business";
		static BUSINESS_CONFIRM: "ui-btn-icon-business-confirm";
		static BUSINESS_WARNING: "ui-btn-icon-business-warning";
		static CAMERA: "ui-btn-icon-camera";
		static PHONE_UP: "ui-btn-icon-phone-up";
		static PHONE_DOWN: "ui-btn-icon-phone-down";
		static PHONE_CALL: "ui-btn-icon-phone-call";
		static BACK: "ui-btn-icon-back";
		static REMOVE: "ui-btn-icon-remove";
		static DOWNLOAD: "ui-btn-icon-download";
		static DOTS: "ui-btn-icon-dots";
		static DONE: "ui-btn-icon-done";
		static CANCEL: "ui-btn-icon-cancel";
		static DISK: "ui-btn-icon-disk";
		static LOCK: "ui-btn-icon-lock";
		static MAIL: "ui-btn-icon-mail";
		static CHAT: "ui-btn-icon-chat";
		static PAGE: "ui-btn-icon-page";
		static CLOUD: "ui-btn-icon-cloud";
		static EDIT: "ui-btn-icon-edit";
		static SHARE: "ui-btn-icon-share";
		static ANGLE_UP: "ui-btn-icon-angle-up";
		static ANGLE_DOWN: "ui-btn-icon-angle-down";
		static EYE_OPENED: "ui-btn-icon-eye-opened";
		static EYE_CLOSED: "ui-btn-icon-eye-closed";
		static ALERT: "ui-btn-icon-alert";
		static FAIL: "ui-btn-icon-fail";
		static SUCCESS: "ui-btn-icon-success";
		static PLAN: "ui-btn-icon-plan";
		static TARIFF: "ui-btn-icon-tariff";
		static BATTERY: "ui-btn-icon-battery";
		static NO_BATTERY: "ui-btn-icon-no-battery";
		static HALF_BATTERY: "ui-btn-icon-half-battery";
		static LOW_BATTERY: "ui-btn-icon-low-battery";
		static CRIT_BATTERY: "ui-btn-icon-crit-battery";
		static DEMO: "ui-btn-icon-demo";
		static ROBOTS: "ui-btn-icon-robots";
		static NOTE: "ui-btn-icon-note";
		static SCRIPT: "ui-btn-icon-script";
		static PRINT2: "ui-btn-icon-print-2";
		static FUNNEL: "ui-btn-icon-funnel";
		static FORWARD: "ui-btn-icon-forward";
		static COPY: "ui-btn-icon-copy";
		static AI: "ui-btn-icon-ai ui-icon-set__scope";
		static BUSINESS_NEW: "ui-btn-icon-business-new";
		static OUTLINE_ADD: "ui-btn-icon-outline-add";
		static HELP: "ui-btn-icon-help";
		static CHECK: "ui-btn-icon-check";
		static CHEVRON_LEFT_S: "ui-btn-icon-chevron-left-s";
		static CHEVRON_RIGHT_S: "ui-btn-icon-chevron-right-s";
		static REFRESH: "ui-btn-icon-refresh";
		static APPS: "ui-btn-icon-apps";
		static IMAGE: "ui-btn-icon-image";
		static CITY: "ui-btn-icon-city";
		static TWO_PERSONS: "ui-btn-icon-two-persons";
		static COPILOT: "ui-btn-icon-copilot";
		static RELOAD: "ui-btn-icon-reload";
		static WORKFLOW: "ui-btn-icon-workflow";
		static PERSON: "ui-btn-icon-person";
		static WORKFLOW_STOP: "ui-btn-icon-workflow-stop";
		static MARKET: "ui-btn-icon-market";
		static KEY: "ui-btn-icon-key";
		static MAIL_PLUS: "ui-btn-icon-mail-plus";
		static FUNNEL_FILTER: "ui-btn-icon-funnel-filter";
		static CALENDAR_WITH_SLOTS: "ui-btn-icon-calendar-with-slots";
		static CHATS: "ui-btn-icon-chats";
		static CALENDAR_WITH_CHECKS: "ui-btn-icon-calendar-with-checks";
		static EXCLAMATION: "ui-btn-icon-exclamation";
		static VIBECODE: "ui-btn-icon-vibecode";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonIconPosition {
		static LEFT: "left";
		static RIGHT: "right";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class SplitButtonState {
		static HOVER: "ui-btn-hover";
		static MAIN_HOVER: "ui-btn-main-hover";
		static MENU_HOVER: "ui-btn-menu-hover";
		static ACTIVE: "ui-btn-active";
		static MAIN_ACTIVE: "ui-btn-main-active";
		static MENU_ACTIVE: "ui-btn-menu-active";
		static DISABLED: "ui-btn-disabled";
		static MAIN_DISABLED: "ui-btn-main-disabled";
		static MENU_DISABLED: "ui-btn-menu-disabled";
		static CLOCKING: "ui-btn-clock";
		static WAITING: "ui-btn-wait";
		static AI_WAITING: "ui-btn-ai-waiting";
	}

	/**
	 * @namespace {BX.UI}
	 */
	class ButtonStyle {
		static NO_CAPS: "ui-btn-no-caps";
		static ROUND: "ui-btn-round";
		static DROPDOWN: "ui-btn-dropdown";
		static COLLAPSED: "ui-btn-collapsed";
		static DEPEND_ON_THEME: "ui-btn-themes";
	}

	/**
	 * Mount point of the boost button. The button is drawn by `disk.promo-boost` into the container with
	 * the given id - the header neither reproduces it nor re-checks the conditions of the package.
	 */
	const BoostSlot: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		containerId: {
			type: StringConstructor;
			required: true;
		};
	}>, Object, {}, {
		isPresent(): boolean;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		containerId: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * The warning about content the portal does not vet. The text is the same for every opening which
	 * carries the element, so it lives in the phrases of the extension rather than in the composition.
	 * The hint is the only place the text is written, hence the icon carries it as its accessible name.
	 */
	const ContentWarning: BX.Vue3.DefineComponent<{}, ContentWarningContext, {}, {
		isPresent(): boolean;
		warningText(): string;
		/** The bubble is raised above the frame of the document, which lies right under the header. */
		hintParams(): HintBinding;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {
		showHint: typeof showHint;
		hideHint: typeof hideHint;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
	}, {
		hint: {
			mounted(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * Anchors of the header for the autotests. One header serves every viewer, so a name tells the
	 * element it marks and never the engine of the page behind it.
	 */
	const HeaderTestId: Readonly<{
		readonly Root: "disk-document-header";
		readonly Logo: "disk-document-header-logo";
		readonly Name: "disk-document-header-name";
		readonly NameField: "disk-document-header-name-field";
		readonly NameSubmit: "disk-document-header-name-submit";
		readonly ContentWarning: "disk-document-header-content-warning";
		readonly SaveStatus: "disk-document-header-save-status";
		readonly SaveStatusRetry: "disk-document-header-save-status-retry";
		readonly Boost: "disk-document-header-boost";
		readonly Edit: "disk-document-header-edit";
		readonly EditMenu: "disk-document-header-edit-menu";
		readonly EditRefusal: "disk-document-header-edit-refusal";
		readonly View: "disk-document-header-view";
		readonly Presence: "disk-document-header-presence";
		readonly PresenceTrigger: "disk-document-header-presence-trigger";
		readonly PresenceAvatar: "disk-document-header-presence-avatar";
		readonly PresenceList: "disk-document-header-presence-list";
		readonly PresenceItem: "disk-document-header-presence-item";
		readonly BitrixGpt: "disk-document-header-bitrix-gpt";
		readonly Access: "disk-document-header-access";
		readonly CopyLink: "disk-document-header-copy-link";
		readonly Download: "disk-document-header-download";
		readonly Presentation: "disk-document-header-presentation";
	}>;

	/**
	 * The hint directive of the design system listens to the mouse alone. A hint which is the only
	 * place a text is written has to be reachable without a pointer too.
	 */
	function showHint(event: FocusEvent | KeyboardEvent): void;

	function hideHint(event: FocusEvent | KeyboardEvent): void;

	/**
	 * The transition to editing: the button itself and the menu of the editors next to it. The list of
	 * the editors comes with the composition and is neither completed nor filtered here; an object which
	 * cannot be edited carries no such element at all, so there is no inactive button to press.
	 *
	 * A page which edits the object in place gives an adapter of the mode instead: the button then asks
	 * the page to enter the mode, the viewing button takes its place while the mode is on, and what is
	 * offered follows the state the page reports rather than the composition.
	 */
	const EditAction: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		/**
		 * The narrowest header keeps the button and gives up its caption; the name the control is
		 * addressed by does not depend on the width.
		 */
		showCaption: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>, EditActionContext, EditActionState, {
		isPresent(): boolean;
		isViewOffered(): boolean;
		isBusy(): boolean;
		editors(): BX.Disk.EditorItem[];
		hasMenu(): boolean;
		caption(): string;
		viewCaption(): string;
		menuLabel(): string;
		menuOptions(): MenuBinding;
		composition: () => {
			elements: import("disk.document-header").HeaderElementValue[];
			objectType: import("disk.document-header").ObjectType;
			mode: import("disk.document-header").CompositionMode;
			object: {
				id: number;
				name: string;
				uniqueCode: string;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: {
				code: string;
				name: string;
				isDefault: boolean;
			}[];
			editRefusal?: {
				code: string;
				message: string;
			} | null | undefined;
			fileChat?: {
				fileId: number;
			} | null | undefined;
		} | null;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {
		/**
		 * The button pressed to switch the mode gives way to the other one. When the focus was still on
		 * it, the focus moves to the button which appeared, so the keyboard is not thrown to the start of
		 * the page; a focus the page has already put elsewhere - into the editor - is left where it is.
		 * Leaving the mode also picks up a focus which was lost, as the editor which held it is gone.
		 */
		applyEditModeState(state: BX.Disk.EditModeState): Promise<void>;
		isFocusLost(): boolean;
		handleView(): void;
		createMenuItem(editor: BX.Disk.EditorItem): MenuItem;
		handleEdit(): void;
		/**
		 * The scenario of the restriction due right after the object was opened. It is anchored to the
		 * button of the transition, so it appears only where there is a button to press.
		 */
		showPromoOverButton(): Promise<void>;
		/**
		 * The menu of the editors is not a part of the opening: it arrives with the extension of its own
		 * on the first press. The control it hangs on keeps its place while the extension is on the way,
		 * so the press does not throw the focus anywhere, and the wait is shown over that same control.
		 */
		toggleMenu(): Promise<void>;
		closeMenu(): void;
		syncSpinner(): void;
		destroySpinner(): void;
		/** The switch of the mode is waited for over the very button which started it. */
		syncModeBusy(): void;
		destroyModeSpinner(): void;
		startEditing(editorCode: string): Promise<void>;
		control(name: string): HTMLElement | null;
		/**
		 * The button of the design system takes no accessible name through its props, and the button
		 * which opens the menu shows an arrow alone - both names are put onto the rendered nodes.
		 *
		 * The menu the second button opens is told about there as well. The menu of the design system
		 * marks its own control while it is open, and it is not on the page until the first press: what
		 * the button carries by itself is what a person hears before pressing anything.
		 */
		syncButtonAttributes(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		/**
		 * The narrowest header keeps the button and gives up its caption; the name the control is
		 * addressed by does not depend on the width.
		 */
		showCaption: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>> & Readonly<{}>, {
		showCaption: boolean;
	}, {}, {
		UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
		}, {
			isMounted: boolean;
		}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}>, {
			size: ButtonSizeValue | null | undefined;
			type: string;
			style: AirButtonStyleValue | null;
			tag: "" | ButtonTagValue;
			class: string | undefined;
			text: string;
			link: string;
			loading: boolean;
			id: string;
			dataset: Record<string, string | number | null>;
			disabled: boolean;
			collapsedIcon: string | null;
			state: ButtonStateValue | null | undefined;
			noCaps: boolean;
			dropdown: boolean;
			wide: boolean;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsed: boolean;
			idKey: string;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			shimmer: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * Why there is no button of editing: the portal itself keeps this viewing from turning into editing
	 * - the format of the document is restricted, or the disk it would be written into is full. The
	 * reason comes with the composition, worded by the server for this very reader; the mark carries it
	 * as its accessible name and shows it as a hint, so the header draws no inactive button to press.
	 * An opening already editing is told nothing.
	 *
	 * A page which edits the object in place reports its own refusal - the object is being edited by
	 * someone else, say - and that one is shown instead of the refusal of the composition.
	 */
	const EditRefusal: BX.Vue3.DefineComponent<{}, EditRefusalContext, EditRefusalState, {
		refusal(): BX.Disk.EditRefusalModel | null;
		isPresent(): boolean;
		message(): string;
		/** The bubble is raised above the frame of the document, which lies right under the header. */
		hintParams(): HintBinding;
		composition: () => {
			elements: import("disk.document-header").HeaderElementValue[];
			objectType: import("disk.document-header").ObjectType;
			mode: import("disk.document-header").CompositionMode;
			object: {
				id: number;
				name: string;
				uniqueCode: string;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: {
				code: string;
				name: string;
				isDefault: boolean;
			}[];
			editRefusal?: {
				code: string;
				message: string;
			} | null | undefined;
			fileChat?: {
				fileId: number;
			} | null | undefined;
		} | null;
	}, {
		showHint: typeof showHint;
		hideHint: typeof hideHint;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
	}, {
		hint: {
			mounted(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * The header of the viewer: the logo, the name of the object, the actions and the mount point of the
	 * boosts. It measures the width it actually got - the header lives on a full page and inside a slider
	 * alike - and gives up the captions of the buttons before anything else.
	 */
	const Header: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		documentSessionHash: {
			type: StringConstructor;
			default: string;
		};
		boostContainerId: {
			type: StringConstructor;
			required: true;
		};
		/**
		 * The address of the logo depends on the surface and on the way the object was opened, so it is
		 * given by the shell which mounts the header. Without it the logo stays a plain mark.
		 */
		logoUrl: {
			type: StringConstructor;
			default: string;
		};
	}>, Object, HeaderState, {
		isView(): boolean;
		hasLogo(): boolean;
		logoTag(): string;
		logoAttributes(): LogoAttributes;
		logoLabel(): string;
		/** The tightest container gives up the spacing of the mockups along with the words. */
		isCompact(): boolean;
		composition: () => {
			elements: import("disk.document-header").HeaderElementValue[];
			objectType: import("disk.document-header").ObjectType;
			mode: import("disk.document-header").CompositionMode;
			object: {
				id: number;
				name: string;
				uniqueCode: string;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: {
				code: string;
				name: string;
				isDefault: boolean;
			}[];
			editRefusal?: {
				code: string;
				message: string;
			} | null | undefined;
			fileChat?: {
				fileId: number;
			} | null | undefined;
		} | null;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		documentSessionHash: {
			type: StringConstructor;
			default: string;
		};
		boostContainerId: {
			type: StringConstructor;
			required: true;
		};
		/**
		 * The address of the logo depends on the surface and on the way the object was opened, so it is
		 * given by the shell which mounts the header. Without it the logo stays a plain mark.
		 */
		logoUrl: {
			type: StringConstructor;
			default: string;
		};
	}>> & Readonly<{}>, {
		documentSessionHash: string;
		logoUrl: string;
	}, {}, {
		ActionBar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			chatOnly: BooleanConstructor;
			excludeChat: BooleanConstructor;
			showCaptions: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			AirButtonStyle: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
			presentationAdapter: import("disk.document-header").PresentationAdapter | null;
			fileChatAdapter: import("disk.document-header").FileChatAdapter | null;
		}, {
			waitingElement: import("disk.document-header").HeaderElementValue | null;
			spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
			isPresentationActive: boolean;
			unsubscribeFromPresentation: (() => void) | null;
			isChatExpanded: boolean;
			unsubscribeFromChat: (() => void) | null;
		}, {
			actionContext(): {
				presentationAdapter: import("disk.document-header").PresentationAdapter | null;
				fileChatAdapter: import("disk.document-header").FileChatAdapter | null;
			};
			actions(): {
				element: import("disk.document-header").HeaderElementValue;
				icon: string;
				style: string;
				buttonClass?: string;
				caption: string;
				accessibleName: string;
				text: string;
				linkUrl: string;
				dataset: {
					headerAction: import("disk.document-header").HeaderElementValue;
					testid: string;
				};
				run: (() => void | Promise<void>) | null;
			}[];
			composition: () => {
				elements: import("disk.document-header").HeaderElementValue[];
				objectType: import("disk.document-header").ObjectType;
				mode: import("disk.document-header").CompositionMode;
				object: {
					id: number;
					name: string;
					uniqueCode: string;
					extension: string;
				};
				urls: {
					unifiedLink: string;
					download: string;
				};
				access: {
					controlType: string;
				};
				editors: {
					code: string;
					name: string;
					isDefault: boolean;
				}[];
				editRefusal?: {
					code: string;
					message: string;
				} | null | undefined;
				fileChat?: {
					fileId: number;
				} | null | undefined;
			} | null;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			subscribeToChat(): void;
			subscribeToPresentation(): void;
			createAction(descriptor: {
				element: import("disk.document-header").HeaderElementValue;
				icon: string;
				style?: string;
				buttonClass?: string;
				phraseCode: string;
				ariaPhraseCode?: string;
				testId: string;
				hasCaption: boolean;
				linkUrl?: (composition: import("disk.document-header").CompositionModel) => string;
				isAvailable?: (context: {
					presentationAdapter: import("disk.document-header").PresentationAdapter | null;
					fileChatAdapter: import("disk.document-header").FileChatAdapter | null;
				}) => boolean;
				run?: (composition: import("disk.document-header").CompositionModel, context: {
					presentationAdapter: import("disk.document-header").PresentationAdapter | null;
					fileChatAdapter: import("disk.document-header").FileChatAdapter | null;
				}) => void | Promise<void>;
			}, composition: import("disk.document-header").CompositionModel, linkUrl: string): {
				element: import("disk.document-header").HeaderElementValue;
				icon: string;
				style: string;
				buttonClass?: string;
				caption: string;
				accessibleName: string;
				text: string;
				linkUrl: string;
				dataset: {
					headerAction: import("disk.document-header").HeaderElementValue;
					testid: string;
				};
				run: (() => void | Promise<void>) | null;
			};
			focusAction(element: import("disk.document-header").HeaderElementValue): void;
			findActionNode(element: import("disk.document-header").HeaderElementValue): HTMLElement | null;
			handleAction(action: {
				element: import("disk.document-header").HeaderElementValue;
				icon: string;
				style: string;
				buttonClass?: string;
				caption: string;
				accessibleName: string;
				text: string;
				linkUrl: string;
				dataset: {
					headerAction: import("disk.document-header").HeaderElementValue;
					testid: string;
				};
				run: (() => void | Promise<void>) | null;
			}): Promise<void>;
			syncButtonAttributes(): void;
			syncSpinner(): void;
			destroySpinner(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			chatOnly: BooleanConstructor;
			excludeChat: BooleanConstructor;
			showCaptions: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			chatOnly: boolean;
			excludeChat: boolean;
			showCaptions: boolean;
		}, {}, {
			UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
			}, {
				isMounted: boolean;
			}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onClick?: ((...args: any[]) => any) | undefined;
				onClickSecondary?: ((...args: any[]) => any) | undefined;
			}>, {
				size: ButtonSizeValue | null | undefined;
				type: string;
				style: AirButtonStyleValue | null;
				tag: "" | ButtonTagValue;
				class: string | undefined;
				text: string;
				link: string;
				loading: boolean;
				id: string;
				dataset: Record<string, string | number | null>;
				disabled: boolean;
				collapsedIcon: string | null;
				state: ButtonStateValue | null | undefined;
				noCaps: boolean;
				dropdown: boolean;
				wide: boolean;
				removeLeftCorners: boolean;
				removeRightCorners: boolean;
				leftIcon: string | null;
				rightIcon: string | null;
				collapsed: boolean;
				idKey: string;
				leftCounterColor: string | null;
				rightCounterColor: string | null;
				leftCounterValue: number;
				rightCounterValue: number;
				shimmer: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		BoostSlot: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			containerId: {
				type: StringConstructor;
				required: true;
			};
		}>, Object, {}, {
			isPresent(): boolean;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			containerId: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		ContentWarning: BX.Vue3.DefineComponent<{}, {
			HeaderTestId: typeof HeaderTestId;
			IconSize: number;
			WarningIcon: string;
		}, {}, {
			isPresent(): boolean;
			warningText(): string;
			hintParams(): {
				text: string;
				popupOptions: Object;
			};
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			showHint: BX.Disk.DocumentHeaderInternal.showHint;
			hideHint: BX.Disk.DocumentHeaderInternal.hideHint;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
		}, {
			hint: {
				mounted(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				updated(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				beforeUnmount(element: HTMLElement): void;
			};
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		EditAction: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			showCaption: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			AirButtonStyle: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
			EditControl: string;
			EditIcon: string;
			EditorsControl: string;
			HeaderTestId: typeof HeaderTestId;
			ViewControl: string;
			ViewIcon: string;
			editUrl: string;
			editForm: Record<string, string> | undefined;
			editModeAdapter: import("disk.document-header").EditModeAdapter | null;
			shouldShowPromoImmediately: boolean;
		}, {
			isMenuOpen: boolean;
			anchor: HTMLElement | null;
			closedAt: number;
			menuComponent: import("disk.document-header").DeferredComponent | null;
			isMenuLoading: boolean;
			spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
			editModeState: import("disk.document-header").EditModeState | null;
			unsubscribeFromEditMode: (() => void) | null;
			modeSpinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
		}, {
			isPresent(): boolean;
			isViewOffered(): boolean;
			isBusy(): boolean;
			editors(): import("disk.document-header").EditorItem[];
			hasMenu(): boolean;
			caption(): string;
			viewCaption(): string;
			menuLabel(): string;
			menuOptions(): {
				bindElement: HTMLElement | null;
				items: {
					id: string;
					title: string;
					onClick: () => void;
				}[];
			};
			composition: () => {
				elements: import("disk.document-header").HeaderElementValue[];
				objectType: import("disk.document-header").ObjectType;
				mode: import("disk.document-header").CompositionMode;
				object: {
					id: number;
					name: string;
					uniqueCode: string;
					extension: string;
				};
				urls: {
					unifiedLink: string;
					download: string;
				};
				access: {
					controlType: string;
				};
				editors: {
					code: string;
					name: string;
					isDefault: boolean;
				}[];
				editRefusal?: {
					code: string;
					message: string;
				} | null | undefined;
				fileChat?: {
					fileId: number;
				} | null | undefined;
			} | null;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			applyEditModeState(state: import("disk.document-header").EditModeState): Promise<void>;
			isFocusLost(): boolean;
			handleView(): void;
			createMenuItem(editor: import("disk.document-header").EditorItem): {
				id: string;
				title: string;
				onClick: () => void;
			};
			handleEdit(): void;
			showPromoOverButton(): Promise<void>;
			toggleMenu(): Promise<void>;
			closeMenu(): void;
			syncSpinner(): void;
			destroySpinner(): void;
			syncModeBusy(): void;
			destroyModeSpinner(): void;
			startEditing(editorCode: string): Promise<void>;
			control(name: string): HTMLElement | null;
			syncButtonAttributes(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			showCaption: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			showCaption: boolean;
		}, {}, {
			UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
			}, {
				isMounted: boolean;
			}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onClick?: ((...args: any[]) => any) | undefined;
				onClickSecondary?: ((...args: any[]) => any) | undefined;
			}>, {
				size: ButtonSizeValue | null | undefined;
				type: string;
				style: AirButtonStyleValue | null;
				tag: "" | ButtonTagValue;
				class: string | undefined;
				text: string;
				link: string;
				loading: boolean;
				id: string;
				dataset: Record<string, string | number | null>;
				disabled: boolean;
				collapsedIcon: string | null;
				state: ButtonStateValue | null | undefined;
				noCaps: boolean;
				dropdown: boolean;
				wide: boolean;
				removeLeftCorners: boolean;
				removeRightCorners: boolean;
				leftIcon: string | null;
				rightIcon: string | null;
				collapsed: boolean;
				idKey: string;
				leftCounterColor: string | null;
				rightCounterColor: string | null;
				leftCounterValue: number;
				rightCounterValue: number;
				shimmer: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		EditRefusal: BX.Vue3.DefineComponent<{}, {
			HeaderTestId: typeof HeaderTestId;
			IconSize: number;
			LockIcon: string;
			editModeAdapter: import("disk.document-header").EditModeAdapter | null;
		}, {
			editModeState: import("disk.document-header").EditModeState | null;
			unsubscribeFromEditMode: (() => void) | null;
		}, {
			refusal(): import("disk.document-header").EditRefusalModel | null;
			isPresent(): boolean;
			message(): string;
			hintParams(): {
				text: string;
				popupOptions: Object;
			};
			composition: () => {
				elements: import("disk.document-header").HeaderElementValue[];
				objectType: import("disk.document-header").ObjectType;
				mode: import("disk.document-header").CompositionMode;
				object: {
					id: number;
					name: string;
					uniqueCode: string;
					extension: string;
				};
				urls: {
					unifiedLink: string;
					download: string;
				};
				access: {
					controlType: string;
				};
				editors: {
					code: string;
					name: string;
					isDefault: boolean;
				}[];
				editRefusal?: {
					code: string;
					message: string;
				} | null | undefined;
				fileChat?: {
					fileId: number;
				} | null | undefined;
			} | null;
		}, {
			showHint: BX.Disk.DocumentHeaderInternal.showHint;
			hideHint: BX.Disk.DocumentHeaderInternal.hideHint;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
		}, {
			hint: {
				mounted(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				updated(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				beforeUnmount(element: HTMLElement): void;
			};
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		HeadlineMd: {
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
						type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
		ObjectName: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			documentSessionHash: {
				type: StringConstructor;
				default: string;
			};
		}>, {
			shouldRenderNameAsPageHeading: boolean;
			HeaderTestId: typeof HeaderTestId;
			CheckIcon: string;
			CheckSize: number;
			PencilIcon: string;
			PencilSize: number;
		}, {
			draft: string;
			errorMessage: string;
			fieldWidth: number;
			composingDraft: string | null;
			isEditing: boolean;
			isSaving: boolean;
			isShortened: boolean;
			unobserve: (() => void) | null;
			field: import("disk.document-header").DeferredInput | null;
			isFieldLoading: boolean;
			spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
			errorId: string;
		}, {
			isPresent(): boolean;
			canRename(): boolean;
			nameTag(): string;
			triggerTag(): string;
			extension(): string;
			displayName(): string;
			triggerLabel(): string | null;
			fieldLabel(): string;
			submitLabel(): string;
			measurementText(): string;
			hintParams(): {
				text: string;
				popupOptions: Object;
			} | null;
			composition: () => {
				elements: import("disk.document-header").HeaderElementValue[];
				objectType: import("disk.document-header").ObjectType;
				mode: import("disk.document-header").CompositionMode;
				object: {
					id: number;
					name: string;
					uniqueCode: string;
					extension: string;
				};
				urls: {
					unifiedLink: string;
					download: string;
				};
				access: {
					controlType: string;
				};
				editors: {
					code: string;
					name: string;
					isDefault: boolean;
				}[];
				editRefusal?: {
					code: string;
					message: string;
				} | null | undefined;
				fileChat?: {
					fileId: number;
				} | null | undefined;
			} | null;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			observeWidth(): void;
			measureName(): void;
			syncFieldWidth(): void;
			startRename(): Promise<void>;
			closeField(): void;
			holdsFocus(): boolean;
			handleFieldBlur(event: FocusEvent): void;
			handleFieldInput(event: InputEvent): void;
			handleCompositionEnd(): void;
			handleFieldEnter(event: KeyboardEvent): void;
			submitRename(): Promise<void>;
			syncFieldError(): void;
			fieldNode(): HTMLElement | null;
			syncSpinner(): void;
			destroySpinner(): void;
			showHint: BX.Disk.DocumentHeaderInternal.showHint;
			hideHint: BX.Disk.DocumentHeaderInternal.hideHint;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			documentSessionHash: {
				type: StringConstructor;
				default: string;
			};
		}>> & Readonly<{}>, {
			documentSessionHash: string;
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
			TextLg: {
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
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
		}, {
			hint: {
				mounted(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				updated(element: HTMLElement, { value }: {
					value: HintValue;
				}): void;
				beforeUnmount(element: HTMLElement): void;
			};
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		PresenceStack: BX.Vue3.DefineComponent<{}, Object, {
			isOpen: boolean;
			anchor: HTMLElement | null;
			closedAt: number;
			popover: import("disk.document-header").DeferredPopover | null;
			isPopoverLoading: boolean;
			avatar: import("disk.document-header").DeferredComponent | null;
			isAvatarLoading: boolean;
			avatarAttempts: number;
			spinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
		}, {
			hasRoster(): boolean;
			isPresent(): boolean;
			isAwaited(): boolean;
			stackParticipants(): import("disk.document-header").PresenceParticipant[];
			hiddenCount(): number;
			triggerLabel(): string;
			listLabel(): string;
			stackSizeStyle(): Record<string, string>;
			popoverOptions(): {
				target: HTMLElement | null;
				positioning: {
					position: string;
					alignment: string;
					offset: number;
				};
			} | null;
			participants: () => import("disk.document-header").PresenceParticipant[];
			isAvailable: () => boolean;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			loadFaces(): Promise<void>;
			avatarOptions(participant: import("disk.document-header").PresenceParticipant, size: number): {
				size: number;
				userName: string;
				userpicPath: string;
			};
			toggleList(event: Event): Promise<void>;
			closeList(): void;
			hideList(): void;
			focusList(): Promise<void>;
			focusWaitsOnStack(): boolean;
			listHoldsFocus(): boolean;
			listNode(): HTMLElement | null;
			syncSpinner(trigger: HTMLElement): void;
			destroySpinner(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
		SaveStatusIndicator: BX.Vue3.DefineComponent<{}, {
			AirButtonStyle: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
			HeaderTestId: typeof HeaderTestId;
			IconSize: number;
			RetryControl: string;
			adapter: import("disk.document-header").EditorAdapter | null;
			editsInPlace: boolean;
			status: import("disk.document-header").SaveStatus;
		}, {
			spinner: {
				show: (target: HTMLElement) => void;
				hide: () => void;
				destroy: () => void;
			} | null;
			isRetrying: boolean;
			retrySpinner: BX.Disk.DocumentHeaderInternal.ButtonSpinner | null;
		}, {
			state(): import("disk.document-header").SaveState;
			isPresent(): boolean;
			isSaving(): boolean;
			isFailed(): boolean;
			isAutosave(): boolean;
			icon(): string;
			iconColor(): string;
			hasIcon(): boolean;
			message(): string;
			failedLabel(): string;
			reason(): string;
			announcement(): string;
			canRetry(): boolean;
			retryCaption(): string;
			hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
		}, {
			handleRetry(): void;
			retry(): Promise<void>;
			syncRetrySpinner(): void;
			destroyRetrySpinner(): void;
			announceOutcome(): void;
			syncSpinner(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
							type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
			UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
			}, {
				isMounted: boolean;
			}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				id: {
					type: StringConstructor;
					default: string;
				};
				idKey: {
					type: StringConstructor;
					default: string;
				};
				class: {
					type: BX.Vue3.PropType<string | undefined>;
					default: undefined;
				};
				text: {
					type: StringConstructor;
					default: string;
				};
				link: {
					type: StringConstructor;
					default: string;
				};
				tag: {
					type: BX.Vue3.PropType<ButtonTagValue | "">;
					default: string;
					validator(val: unknown): boolean;
				};
				size: {
					type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				state: {
					type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
					default: undefined;
					validator(val: unknown): boolean;
				};
				style: {
					type: BX.Vue3.PropType<AirButtonStyleValue | null>;
					required: false;
					default: null;
					validator(val: unknown): boolean;
				};
				noCaps: {
					type: BooleanConstructor;
					default: boolean;
				};
				disabled: BooleanConstructor;
				loading: BooleanConstructor;
				dropdown: BooleanConstructor;
				wide: BooleanConstructor;
				collapsed: BooleanConstructor;
				type: {
					type: StringConstructor;
					required: false;
					default: string;
					validator: (type: string) => boolean;
				};
				dataset: {
					type: BX.Vue3.PropType<Record<string, string | number | null>>;
					default: () => {};
				};
				leftIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				rightIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				collapsedIcon: {
					type: BX.Vue3.PropType<string | null>;
					default: null;
					validator: (val: unknown) => boolean;
				};
				leftCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				rightCounterColor: {
					type: BX.Vue3.PropType<string | null>;
					required: false;
					default: null;
				};
				leftCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				rightCounterValue: {
					type: NumberConstructor;
					default: number;
				};
				removeLeftCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				removeRightCorners: {
					type: BooleanConstructor;
					default: boolean;
				};
				shimmer: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onClick?: ((...args: any[]) => any) | undefined;
				onClickSecondary?: ((...args: any[]) => any) | undefined;
			}>, {
				size: ButtonSizeValue | null | undefined;
				type: string;
				style: AirButtonStyleValue | null;
				tag: "" | ButtonTagValue;
				class: string | undefined;
				text: string;
				link: string;
				loading: boolean;
				id: string;
				dataset: Record<string, string | number | null>;
				disabled: boolean;
				collapsedIcon: string | null;
				state: ButtonStateValue | null | undefined;
				noCaps: boolean;
				dropdown: boolean;
				wide: boolean;
				removeLeftCorners: boolean;
				removeRightCorners: boolean;
				leftIcon: string | null;
				rightIcon: string | null;
				collapsed: boolean;
				idKey: string;
				leftCounterColor: string | null;
				rightCounterColor: string | null;
				leftCounterValue: number;
				rightCounterValue: number;
				shimmer: boolean;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * Name of the opened object: shown without its extension, shortened when it does not fit and
	 * restored in full by the hint. Renaming is offered only when the composition carries that element.
	 */
	const ObjectName: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		documentSessionHash: {
			type: StringConstructor;
			default: string;
		};
	}>, ObjectNameContext, ObjectNameState, {
		isPresent(): boolean;
		canRename(): boolean;
		/**
		 * A header standing on a page of its own gives that page the only heading it has - the name of
		 * what is open. In a shell of an editor the page is not the header's to name, and the name is
		 * text like the rest of the strip.
		 */
		nameTag(): string;
		/** A heading is flow content, so what holds it cannot stay a span. */
		triggerTag(): string;
		extension(): string;
		/** The stored name carries the extension, the header shows the name without it. */
		displayName(): string;
		triggerLabel(): string | null;
		fieldLabel(): string;
		/** The checkmark carries out an action and is named by it, not by the field standing next to it. */
		submitLabel(): string;
		measurementText(): string;
		/**
		 * Only a name the header had to shorten has something to tell, so a name shown in full opens
		 * nothing at all. The bubble is raised above the frame of the editor, which lies right under
		 * the header and would otherwise leave nothing of it but the angle.
		 */
		hintParams(): HintBinding | null;
		composition: () => {
			elements: import("disk.document-header").HeaderElementValue[];
			objectType: import("disk.document-header").ObjectType;
			mode: import("disk.document-header").CompositionMode;
			object: {
				id: number;
				name: string;
				uniqueCode: string;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: {
				code: string;
				name: string;
				isDefault: boolean;
			}[];
			editRefusal?: {
				code: string;
				message: string;
			} | null | undefined;
			fileChat?: {
				fileId: number;
			} | null | undefined;
		} | null;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {
		observeWidth(): void;
		measureName(): void;
		syncFieldWidth(): void;
		/**
		 * The field is not a part of the opening and arrives with the extension of its own on the first
		 * rename. Until it is here the name stays a name: the same node keeps the focus it was activated
		 * by, and only when the field is ready does it take the place - and the focus - of that node.
		 */
		startRename(): Promise<void>;
		/**
		 * Closing takes the field off the page, and the field is what the keyboard was on: the name it
		 * grew out of gets the focus back. A closing which followed the focus leaving the block on its
		 * own - a press somewhere else - takes nothing back.
		 */
		closeField(): void;
		holdsFocus(): boolean;
		/**
		 * Leaving the field for something else stores the entered name. Escape is the other thing entirely:
		 * it closes the field, and the field is taken off the page with the focus on it, so the blur which
		 * follows belongs to a closing that has already happened and has nothing left to store.
		 */
		handleFieldBlur(event: FocusEvent): void;
		/**
		 * The field grows with the text, and the text of a composition (Japanese and other input methods)
		 * reaches the model only at its end: the field follows the composed text on its own.
		 */
		handleFieldInput(event: InputEvent): void;
		handleCompositionEnd(): void;
		/** Enter that confirms a composition belongs to the input method and stores nothing yet. */
		handleFieldEnter(event: KeyboardEvent): void;
		submitRename(): Promise<void>;
		/**
		 * The field of the design system draws the reason next to itself and ties it to nothing: a person on
		 * the field is told the name of the field and no word of why the entered one was refused. The state
		 * and the address of the reason are put onto the rendered nodes, as the names of the buttons are.
		 */
		syncFieldError(): void;
		fieldNode(): HTMLElement | null;
		syncSpinner(): void;
		destroySpinner(): void;
		showHint: typeof showHint;
		hideHint: typeof hideHint;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		documentSessionHash: {
			type: StringConstructor;
			default: string;
		};
	}>> & Readonly<{}>, {
		documentSessionHash: string;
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
		TextLg: {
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
						type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
	}, {
		hint: {
			mounted(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: import("ui.vue3.directives.hint").HintValue;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	/**
	 * Everyone who has the document open: three avatars, a counter of the rest and a list of the whole
	 * roster. The block draws itself only on a confirmed roster - an empty stack and a knowingly incomplete
	 * one are both worse than no stack at all - and shows nothing about a participant beyond the name and
	 * the avatar the server gave: seeing the list grants no rights on the object nor on the profiles.
	 */
	const PresenceStack: BX.Vue3.DefineComponent<{}, Object, PresenceStackState, {
		/** A roster worth drawing; the faces of it are asked for only once there is one. */
		hasRoster(): boolean;
		isPresent(): boolean;
		/** The row holds the place of the faces while an ask for them is still left to make. */
		isAwaited(): boolean;
		/** The faces the row itself holds; the rest of the block is counted next to them. */
		stackParticipants(): BX.Disk.PresenceParticipant[];
		hiddenCount(): number;
		triggerLabel(): string;
		listLabel(): string;
		/** The faces take their size as an option, and the row is drawn to the very same size. */
		stackSizeStyle(): Record<string, string>;
		popoverOptions(): PopoverBinding | null;
		participants: () => BX.Disk.PresenceParticipant[];
		isAvailable: () => boolean;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {
		/**
		 * A refusal leaves the block undrawn, and the next roster asks for the faces again - up to the
		 * ceiling of the asks, after which the page draws no roster until it is opened anew.
		 */
		loadFaces(): Promise<void>;
		avatarOptions(participant: BX.Disk.PresenceParticipant, size: number): AvatarOptions;
		/**
		 * The list closes itself on a click outside, and the stack is outside it: such a click reaches the
		 * stack once the list is already closed and would open it right back. It is told from a new one by
		 * its own moment - an event born before the closing is the very activation that closed the list.
		 *
		 * The bubble the list is drawn in is not a part of the opening and arrives on the first press; the
		 * stack itself stays where it is meanwhile, so the press does not throw the focus anywhere.
		 */
		toggleList(event: Event): Promise<void>;
		closeList(): void;
		/**
		 * Taking the dialog off the page takes away what the keyboard was on: while the focus was inside
		 * the list, the stack it grew out of gets it back. A closing which followed the focus leaving on
		 * its own - a press somewhere else - takes nothing back.
		 */
		hideList(): void;
		/**
		 * A dialog the keyboard cannot enter gives the press no answer at all. There is nothing to press
		 * inside the list, so the dialog itself takes the focus and lets it go on with the next Tab.
		 *
		 * The dialog is not on the page in the tick it is rendered, and a node which is not there takes no
		 * focus - so the attempt is repeated frame by frame until the focus is really inside the list. A
		 * list which never took it - a bubble which never came - leaves the focus on the stack.
		 */
		focusList(): Promise<void>;
		/** A focus which went somewhere on its own while the bubble was on its way is not taken away. */
		focusWaitsOnStack(): boolean;
		listHoldsFocus(): boolean;
		listNode(): HTMLElement | null;
		syncSpinner(trigger: HTMLElement): void;
		destroySpinner(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
						type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
						type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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

	/**
	 * State of saving of the opened object. The value comes from the editor through the adapter; a
	 * neutral value is not drawn at all, so an object nothing is claimed about carries no status. Which
	 * objects are claimed nothing about at rest is decided before the value reaches the indicator.
	 *
	 * An editor which saves by itself claims the mode instead of an outcome: the label of the autosaving
	 * is drawn the way a confirmed saving is, and it stays for as long as the object is open.
	 */
	const SaveStatusIndicator: BX.Vue3.DefineComponent<{}, IndicatorContext, IndicatorState, {
		state(): BX.Disk.SaveState;
		isPresent(): boolean;
		isSaving(): boolean;
		isFailed(): boolean;
		isAutosave(): boolean;
		icon(): string;
		iconColor(): string;
		hasIcon(): boolean;
		/** The reason of a refusal comes from the editor; the text of the phrase is the fallback. */
		message(): string;
		failedLabel(): string;
		/** Told next to the outcome, only on a page which edits in place; elsewhere it is the message itself. */
		reason(): string;
		announcement(): string;
		canRetry(): boolean;
		retryCaption(): string;
		hasElement: () => (element: import("disk.document-header").HeaderElementValue) => boolean;
	}, {
		handleRetry(): void;
		/**
		 * One press starts one attempt: while an attempt is being started the button keeps its place
		 * and answers nothing, so a row of presses does not turn into a row of attempts. The editor
		 * reports the outcome as the next status, and by then the button is gone unless the refusal
		 * repeated itself.
		 */
		retry(): Promise<void>;
		/** The wait is laid over the button itself, so it keeps its place in the tab order and the focus. */
		syncRetrySpinner(): void;
		destroyRetrySpinner(): void;
		/**
		 * The indicator appears together with the very message it would have to announce, and a live
		 * region born with its content is not read at all: the outcome goes through the announcer. The
		 * saving under way is not an outcome and is left to be seen rather than heard, and neither is
		 * the label of the autosaving: it states the mode of the opening and never changes afterwards.
		 */
		announceOutcome(): void;
		syncSpinner(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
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
						type: (ObjectConstructor | ArrayConstructor | StringConstructor)[];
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
		UiButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			button: import("../../../../../../../../../../ui/install/js/ui/buttons/src").Button;
		}, {
			isMounted: boolean;
		}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: string;
			};
			idKey: {
				type: StringConstructor;
				default: string;
			};
			class: {
				type: BX.Vue3.PropType<string | undefined>;
				default: undefined;
			};
			text: {
				type: StringConstructor;
				default: string;
			};
			link: {
				type: StringConstructor;
				default: string;
			};
			tag: {
				type: BX.Vue3.PropType<ButtonTagValue | "">;
				default: string;
				validator(val: unknown): boolean;
			};
			size: {
				type: BX.Vue3.PropType<ButtonSizeValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			state: {
				type: BX.Vue3.PropType<ButtonStateValue | null | undefined>;
				default: undefined;
				validator(val: unknown): boolean;
			};
			style: {
				type: BX.Vue3.PropType<AirButtonStyleValue | null>;
				required: false;
				default: null;
				validator(val: unknown): boolean;
			};
			noCaps: {
				type: BooleanConstructor;
				default: boolean;
			};
			disabled: BooleanConstructor;
			loading: BooleanConstructor;
			dropdown: BooleanConstructor;
			wide: BooleanConstructor;
			collapsed: BooleanConstructor;
			type: {
				type: StringConstructor;
				required: false;
				default: string;
				validator: (type: string) => boolean;
			};
			dataset: {
				type: BX.Vue3.PropType<Record<string, string | number | null>>;
				default: () => {};
			};
			leftIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			rightIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			collapsedIcon: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
				validator: (val: unknown) => boolean;
			};
			leftCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			rightCounterColor: {
				type: BX.Vue3.PropType<string | null>;
				required: false;
				default: null;
			};
			leftCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			rightCounterValue: {
				type: NumberConstructor;
				default: number;
			};
			removeLeftCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			removeRightCorners: {
				type: BooleanConstructor;
				default: boolean;
			};
			shimmer: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}>, {
			size: ButtonSizeValue | null | undefined;
			type: string;
			style: AirButtonStyleValue | null;
			tag: "" | ButtonTagValue;
			class: string | undefined;
			text: string;
			link: string;
			loading: boolean;
			id: string;
			dataset: Record<string, string | number | null>;
			disabled: boolean;
			collapsedIcon: string | null;
			state: ButtonStateValue | null | undefined;
			noCaps: boolean;
			dropdown: boolean;
			wide: boolean;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsed: boolean;
			idKey: string;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			shimmer: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const useCompositionStore: import("ui.vue3.pinia").StoreDefinition<"diskDocumentHeaderComposition", BX.Disk.CompositionState, {
		hasElement: (state: BX.Disk.CompositionState) => (element: BX.Disk.HeaderElementValue) => boolean;
	}, {
		setComposition(composition: BX.Disk.CompositionModel): void;
		setObjectName(name: string): void;
		/** A page which writes the object itself hands out what it has written last. */
		setDownloadUrl(url: string): void;
	}>;

	const usePresenceStore: import("ui.vue3.pinia").StoreDefinition<"diskDocumentHeaderPresence", BX.Disk.PresenceState, {
		guest: (state: BX.Disk.PresenceState) => BX.Disk.PresenceParticipant | null;
		/**
		 * Whether a confirmation of this opening would reach anyone it matters to. Alone in the roster it
		 * confirms itself to nobody: there is no neighbour to be hidden from, and the anonymous record keeps
		 * no contour of its own. A neighbour joining arrives with the roster, so the silence ends with it.
		 */
		hasNeighbours: (state: BX.Disk.PresenceState) => boolean;
		/**
		 * Whether moving the moment the stack is judged by can change what the stack shows at all: without a
		 * span of silence nobody is ever hidden, and an empty roster holds nobody to hide.
		 */
		judgesBySilence: (state: BX.Disk.PresenceState) => boolean;
		/**
		 * Whether a confirmation carrying this token is the message of this opening come back to it. The
		 * token is trusted for the same span a confirmation is, so what it proves is what the hiding rests
		 * on: a message this opening sent a moment ago travelled the channel and arrived back. A neighbour
		 * repeating a token it overheard proves the very same thing, and a token older than the span proves
		 * nothing and is refused.
		 */
		isOwnEcho: (state: BX.Disk.PresenceState) => (echo: string, heardAt: number) => boolean;
		/**
		 * Whom the stack shows. A participant is hidden by silence alone: the confirmations of that one
		 * were heard and stopped coming for longer than they are trusted for. Whoever was never heard is
		 * shown - an absent mark means no live channel rather than a departure - and so is whoever the
		 * server does not call confirming, because the silence of such a participant is their normal state.
		 * The single record of the anonymous visitors is not governed by this contour at all.
		 */
		visibleParticipants: (state: BX.Disk.PresenceState) => BX.Disk.PresenceParticipant[];
	}, {
		setParticipants(participants: BX.Disk.PresenceParticipant[]): void;
		/** A participant outside the roster is not marked: a confirmation works on hiding and nothing else. */
		markHeard(participantId: number, heardAt: number): void;
		/** The evidence that the channel of this opening still delivers; the roster has no say in it. */
		markSelfHeard(heardAt: number): void;
		/**
		 * Remembers a confirmation this opening has just sent. A token kept past the span a confirmation is
		 * trusted for would let an echo of it stand for a channel which has since gone quiet, so the ledger
		 * holds exactly the tokens still worth recognizing.
		 */
		noteConfirmationSent(echo: string, sentAt: number): void;
		setSelfId(selfId: number): void;
		setConfirmationTtl(confirmationTtl: number): void;
		setCheckedAt(checkedAt: number): void;
		setRevision(revision: number): void;
		setAvailable(isAvailable: boolean): void;
		setScope(scope: string): void;
	}>;

	/**
	 * The composition the page handed over together with itself. It is described by the very same service
	 * the action of the controller answers with, so nothing is decided here beyond «is this a description
	 * at all»: an answer which describes no opening is refused exactly the way a fetched one is.
	 *
	 * @returns `false` when the page carried no usable description - the caller then asks for it.
	 */
	function applyComposition(response: unknown): boolean;

	/**
	 * The composition of the header for the opened object. The store knows nothing about the network and
	 * the service knows nothing about the store, so the two are put together here; a refusal is handed
	 * over to the caller, which decides that the header simply does not appear.
	 */
	function loadComposition(documentSessionHash: string | undefined, unifiedLinkSignature?: string, shortLinkCode?: string): Promise<LoadCompositionResult>;

	/**
	 * Renaming of the opened object: the new name is shown at once and rolled back if the server refuses
	 * it. The refusal is handed over to the caller with its reason - the header never swallows it.
	 *
	 * @param newName the name without the extension: the extension is appended by the server
	 */
	function renameObject(documentSessionHash: string | undefined, newName: string): Promise<BX.Disk.RenameResult>;

	/**
	 * The presence configuration the server gave to this opening. The name of the pull command comes from
	 * it and is compared with the one the header expects, so a configuration built for anything else than
	 * the `documentPresence` command of `disk` leaves the live channel unused: the block then keeps the
	 * last confirmed roster.
	 *
	 * @param participantId whom this opening confirms itself as; hearing that very one is how the opening
	 *                      learns its own channel still delivers.
	 * @returns whether the live channel described by the configuration may be listened to.
	 */
	function applyPresenceConfig(config: BX.Disk.PresenceConfig, participantId?: number): boolean;

	/**
	 * The starting roster of the opening. A roster that could not be received leaves the block
	 * unavailable: an empty stack and a knowingly incomplete one are both worse than no stack at all.
	 *
	 * The answer travels next to the live channel and may arrive after it: a roster older than the one
	 * already applied describes a state which is no longer true, so it confirms the block and changes
	 * nothing else.
	 */
	function loadInitialPresence(documentSessionHash: string | undefined, unifiedLinkSignature?: string): Promise<PresenceLoadResult>;

	/**
	 * A change of the roster reported by the live channel. The event carries named participants only, so the
	 * guest of the starting roster is kept as it is: the live channel neither adds nor removes it.
	 */
	function syncPresenceFromPull(payload: unknown): void;
}
