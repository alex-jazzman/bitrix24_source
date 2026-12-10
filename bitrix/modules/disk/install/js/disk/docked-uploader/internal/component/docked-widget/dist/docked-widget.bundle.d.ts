/* eslint-disable */
/**
 * The rows of one (storage, scenario) pair the banner acts on: the ones the server failed
 * for missing parameters (they are requeued) and the ones a decline is holding back, whose
 * transfer never started and only has to be let go (AC-096).
 */
type PairRows = {
	storageId: number | null;
	scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario;
	target: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget;
	failedItemIds: string[];
	waitingItemIds: string[];
};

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
	iconPosition?: 'left' | 'right';
	/** Use only with the useAirDesign: true option. */
	removeLeftCorners?: boolean;
	/** Use only with the useAirDesign: true option. */
	removeRightCorners?: boolean;
};

type BaseButtonOptions<TButton = BX.Disk.DockedUploaderInternal.Component.BaseButton<BaseButtonOptions<never>, never>, THandler = never> = {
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

type ButtonTagValue = (typeof BX.Disk.DockedUploaderInternal.Component.ButtonTag)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.ButtonTag, 'prototype'>];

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

type ButtonSizeValue = (typeof BX.Disk.DockedUploaderInternal.Component.ButtonSize)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.ButtonSize, 'prototype'>];

type ButtonColorValue = (typeof BX.Disk.DockedUploaderInternal.Component.ButtonColor)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.ButtonColor, 'prototype'>];

type ButtonIconValue = (typeof BX.Disk.DockedUploaderInternal.Component.ButtonIcon)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.ButtonIcon, 'prototype'>];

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
	counter?: Partial<ButtonNativeCounterOptions>;
	extraIcon?: SystemMenuExtraIcon<THandler>;
	subMenu?: SystemMenuOptions<THandler>;
	uiButtonOptions?: Omit<ButtonOptionsBase<ButtonStateValue, BX.Disk.DockedUploaderInternal.Component.Button, THandler>, 'systemMenu' | 'menu'> & {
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

type ButtonNativeCounterOptions = {
	useAirDesign: boolean;
	style: Record<never, never>;
	value: number;
	maxValue: number;
	color: Record<never, never>;
	secondaryColor: Record<never, never>;
	border: boolean;
	size: string;
	isDouble: boolean;
	usePercentSymbol?: boolean;
	hideIfZero?: boolean;
	node?: HTMLElement;
	id?: string;
};

type SystemMenuExtraIcon<THandler = never> = {
	icon?: string;
	onClick?: ((this: SystemMenuExtraIcon) => unknown) | THandler | null;
	isSelected?: boolean;
	[option: string]: unknown;
};

type ButtonStateValue = (typeof BX.Disk.DockedUploaderInternal.Component.ButtonState)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.ButtonState, 'prototype'>];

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

type AirButtonStyleValue = (typeof BX.Disk.DockedUploaderInternal.Component.AirButtonStyle)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.AirButtonStyle, 'prototype'>];

type SplitButtonStateValue = (typeof BX.Disk.DockedUploaderInternal.Component.SplitButtonState)[Exclude<keyof typeof BX.Disk.DockedUploaderInternal.Component.SplitButtonState, 'prototype'>];

type ButtonOptions = ButtonOptionsBase<ButtonStateValue, BX.Disk.DockedUploaderInternal.Component.Button>;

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

/** Byte-based progress: uploaded bytes out of the total, the unit of all aggregates. */
type ByteProgress = {
	uploaded: number;
	total: number;
};

type IssueCardQueueChip = {
	caption: string;
	storagePart?: string;
	separator?: string;
	folderPart?: string;
	storageName?: string | null;
	storageKind?: string | null;
	storageImageSrc?: string | null;
};

type ChipOptions = {
	size?: string | undefined;
	design?: string | undefined;
	icon?: string | undefined;
	iconColor?: string | undefined;
	iconBackground?: string | undefined;
	image?: ChipImage | undefined;
	images?: ChipImage[] | undefined;
	text?: string | undefined;
	rounded?: boolean | undefined;
	collapsed?: boolean | undefined;
	withClear?: boolean | undefined;
	dropdown?: boolean | undefined;
	dropdownActive?: boolean | undefined;
	lock?: boolean | undefined;
	compact?: boolean | undefined;
	trimmable?: boolean | undefined;
	onClick?: Function | undefined;
	onClear?: Function | undefined;
};

type ChipImage = unknown;

type PopupOptions = {
	id?: string;
	bindElement?: PopupTarget;
	bindOptions?: PopupTargetOptions;
	offsetTop?: number;
	offsetLeft?: number;
	content?: string | Element | Node;
	closeByEsc?: boolean;
	blockBackgroundEsc?: boolean;
	buttons?: PopupButton[];
	className?: string;
	width?: number;
	height?: number;
	minWidth?: number;
	minHeight?: number;
	maxWidth?: number;
	maxHeight?: number;
	resizable?: boolean;
	padding?: number;
	contentPadding?: number;
	borderRadius?: string;
	contentBorderRadius?: string;
	background?: string;
	cacheable?: boolean;
	contentBackground?: string;
	animation?: PopupAnimationOptions;
	closeIcon?: boolean | Record<string, string | number>;
	closeIconSize?: (typeof BX.Disk.DockedUploaderInternal.Component.CloseIconSize)[keyof typeof BX.Disk.DockedUploaderInternal.Component.CloseIconSize];
	autoHide?: boolean;
	autoHideHandler?: (event: MouseEvent) => boolean;
	zIndexOptions?: BX.ZIndexComponentOptions;
	toFrontOnShow?: boolean;
	events?: {
		[eventName: string]: (event: BX.Event.BaseEvent) => void;
	};
	titleBar?: PopupTitleBar;
	angle?: boolean | {
		offset: number;
		position?: 'top' | 'bottom' | 'left' | 'right';
	};
	overlay?: boolean | PopupOverlay;
	contentColor?: string;
	draggable?: boolean | PopupDraggable;
	darkMode?: boolean;
	fixed?: boolean;
	designSystemContext?: string;
	compatibleMode?: boolean;
	bindOnResize?: boolean;
	targetContainer?: HTMLElement;
	disableScroll?: boolean;
	isScrollBlock?: boolean;
	focusTrap?: boolean | BX.UI.Accessibility.FocusTrapOptions;
	ariaLabel?: string;
	ariaLabelledBy?: string;
	ariaDescribedBy?: string;
	role?: string;
	noAllPaddings?: boolean;
	contentNoPaddings?: boolean;
};

type PopupTarget = Element | {
	left: number;
	top: number;
} | null | MouseEvent;

type PopupTargetOptions = {
	forceBindPosition?: boolean;
	forceLeft?: boolean;
	forceTop?: boolean;
	position?: 'top' | 'bottom';
};

type PopupButton = BX.Disk.DockedUploaderInternal.Component.Button | BX.UI.Button;

type ButtonOptions = {
	id?: string;
	text?: string;
	className?: string;
	events?: ButtonEvents;
};

type ButtonEvents = {
	[event: string]: (event: Event) => void;
};

type PopupAnimationOptions = string | boolean | {
	showClassName?: string;
	closeClassName?: string;
	closeAnimationType: string | null | undefined;
};

type PopupTitleBar = string | Node | {
	content: string | Node;
};

type PopupOverlay = {
	backgroundColor?: string;
	opacity?: number;
	blur?: string;
};

type PopupDraggable = {
	restrict?: boolean;
	element?: HTMLElement;
};

type PopupLegacyOptions = PopupOptions & Record<string, unknown>;

type PopupAngleOptions = {
	offset?: number;
	position?: 'top' | 'bottom' | 'left' | 'right' | 'hide';
};

type FileNameParts = {
	head: string;
	tail: string;
};

/** A screen-reader announcement: `assertive` routes an error to aria-live="assertive". */
type Announcement = {
	text: string;
	assertive: boolean;
};

declare namespace BX.Disk.DockedUploaderInternal.Component {
	/**
	 * Root widget component: collapsed bar vs expanded panel by the local store state.
	 * It aggregates the byte totals, the remaining count and the summary status across all
	 * restored queues and feeds them to the children. Three independent actions meet here and
	 * are routed to the queue-actions use-case: the cross of ONE queue cancels that queue
	 * (AC-088), the widget cross closes the whole widget after a confirmation of its own
	 * (SC-015) and a row action names its element.
	 * Collapse / expand are local store state handled by the header / bar.
	 */
	const DockedWidget: BX.Vue3.DefineComponent<{}, {}, {}, {
		hasStatusStrip(): boolean;
		rows(): BX.Disk.DockedUploaderInternal.ItemView[];
		overall(): BX.Disk.DockedUploaderInternal.Component.OverallView;
		isWaitingForNetwork(): boolean;
		isTransferring(): boolean;
		hasRunningWork(): boolean;
		overallStatus(): string;
		completedQueueIds(): string[];
		sessionSignature(): string;
		widgetLabel(): string;
		queueList: () => BX.Disk.DockedUploaderInternal.QueueView[];
		itemList: () => BX.Disk.DockedUploaderInternal.ItemView[];
		analyzingRows: () => BX.Disk.DockedUploaderInternal.ItemView[];
		getTopLevelItems: () => (queueId: string) => BX.Disk.DockedUploaderInternal.ItemView[];
		queuesNeedingBizProcParams: () => Set<string>;
		queuesWaitingForBizProcParams: () => Set<string>;
		queuesWithActiveBizProcParams: () => Set<string>;
		collapsed: () => boolean;
	}, {
		onRowAction({ action, itemId }: {
			action: string;
			itemId: string;
		}): void;
		/**
		 * Replace of a duplicate-name element (SC-011): the layout asks it in a modal of its
		 * own, so the row's button opens the question and nothing else. A declined question
		 * touches neither the element nor the queue - it keeps waiting in duplicate_conflict
		 * with both of its actions - and only the answer goes on down the ordinary replace
		 * path, where the queue-actions gate collects the edit-scenario BizProc parameters
		 * through the drawer before the request (SC-012).
		 */
		replaceConflicting(itemId: string): Promise<void>;
		onCancelQueue(queueId: string): void;
		onClose(): void;
		onCancelPending(): void;
		onCollectBizProc({ queueId, done }: {
			queueId: string;
			done?: () => void;
		}): Promise<void>;
		/**
		 * `Change parameters` (AC-078): the same drawer on the values in force, once per pair
		 * the queue actually holds. It does not stop the upload and requeues nothing - the new
		 * version simply becomes the one every following fixation of that pair applies.
		 */
		onChangeBizProc({ queueId, done }: {
			queueId: string;
			done?: () => void;
		}): Promise<void>;
		collectRowsByPair(queueId: string): PairRows[];
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
		CollapsedBar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
				required: true;
			};
		}>, {
			Outline: Readonly<{
				readonly DOUBLE_GIS: "o-double-gis";
				readonly THREE_PERSONS: "o-three-persons";
				readonly A_LETTER: "o-a-letter";
				readonly ACHIEVEMENT: "o-achievement";
				readonly ACTIVITY: "o-activity";
				readonly ADD_CHAT: "o-add-chat";
				readonly ADD_EVENT: "o-add-event";
				readonly ADD_FUNNEL: "o-add-funnel";
				readonly ADD_PERSON: "o-add-person";
				readonly ADD_PRODUCT: "o-add-product";
				readonly ADD_TIMELINE: "o-add-timeline";
				readonly AI_STARS_QUESTION: "o-ai-stars-question";
				readonly AI_STARS: "o-ai-stars";
				readonly ALARM: "o-alarm";
				readonly ALERT_ACCENT: "o-alert-accent";
				readonly ALERT: "o-alert";
				readonly ALIGN_CENTER: "o-align-center";
				readonly ALIGN_JUSTIFY: "o-align-justify";
				readonly ALIGN_LEFT: "o-align-left";
				readonly ALIGN_RIGHT: "o-align-right";
				readonly APPS: "o-apps";
				readonly ATTACH_2: "o-attach-2";
				readonly ATTACH: "o-attach";
				readonly AUTOFILL: "o-autofill";
				readonly BACK_10: "o-back-10";
				readonly BACK_15: "o-back-15";
				readonly BARCODE: "o-barcode";
				readonly BATTERY_1_STICK: "o-battery-1-stick";
				readonly BATTERY_2_STICKS: "o-battery-2-sticks";
				readonly BATTERY_NO_CHARGE: "o-battery-no-charge";
				readonly BLUETOOTH: "o-bluetooth";
				readonly BOARD: "o-board";
				readonly BOLD: "o-bold";
				readonly BOOKMARK_2: "o-bookmark-2";
				readonly BOOKMARK: "o-bookmark";
				readonly BOTTLENECK: "o-bottleneck";
				readonly BOTTOM_MENU: "o-bottom-menu";
				readonly BOX_WITH_LID: "o-box-with-lid";
				readonly BOX: "o-box";
				readonly BUG: "o-bug";
				readonly BULLETED_LIST: "o-bulleted-list";
				readonly BUSINES_PROCESS_STAGES: "o-busines-process-stages";
				readonly BUSINESS_PROCESS_PROGRESS: "o-business-process-progress";
				readonly BUSINESS_PROCESS: "o-business-process";
				readonly CALENDAR_EMPTY: "o-calendar-empty";
				readonly CALENDAR_SHARE: "o-calendar-share";
				readonly CALENDAR_WITH_CHECKS: "o-calendar-with-checks";
				readonly CALENDAR_WITH_SLOTS: "o-calendar-with-slots";
				readonly CALENDAR: "o-calendar";
				readonly CAMERA_OFF: "o-camera-off";
				readonly CAMERA: "o-camera";
				readonly CARD: "o-card";
				readonly CASH_TERMINAL: "o-cash-terminal";
				readonly CHANGE_FUNNEL: "o-change-funnel";
				readonly CHANGE_ORDER_2: "o-change-order-2";
				readonly CHANGE_ORDER: "o-change-order";
				readonly CHAT_LIST: "o-chat-list";
				readonly CHATS: "o-chats";
				readonly CHECK_LIST: "o-check-list";
				readonly CIRCLE_CHECK: "o-circle-check";
				readonly CIRCLE_CROSS: "o-circle-cross";
				readonly CIRCLE_MINUS: "o-circle-minus";
				readonly CIRCLE_MORE: "o-circle-more";
				readonly CIRCLE_PLUS: "o-circle-plus";
				readonly CLOCK_BACK: "o-clock-back";
				readonly CLOCK: "o-clock";
				readonly CLOSE_CHAT: "o-close-chat";
				readonly CLOUD_DOWNLOAD: "o-cloud-download";
				readonly CLOUD_SYNC: "o-cloud-sync";
				readonly CLOUD_TIME: "o-cloud-time";
				readonly CLOUD_WITH_CHECK: "o-cloud-with-check";
				readonly CLOUD: "o-cloud";
				readonly COLLAB: "o-collab";
				readonly COLLABORATION: "o-collaboration";
				readonly COLUMNS_SIDEBAR_PENDING: "o-columns-sidebar-pending";
				readonly COLUMNS: "o-columns";
				readonly COMPANY: "o-company";
				readonly COMPLETE_TASK_LIST: "o-complete-task-list";
				readonly CONTACT: "o-contact";
				readonly COPILOT: "o-copilot";
				readonly COPY: "o-copy";
				readonly CREATE_CHAT: "o-create-chat";
				readonly CREATE_FILE: "o-create-file";
				readonly CRM_LETTERS: "o-crm-letters";
				readonly CRM: "o-crm";
				readonly CROSSED_EYE: "o-crossed-eye";
				readonly CROWN: "o-crown";
				readonly CURSOR_CLICK: "o-cursor-click";
				readonly CURSORS_STRIKE: "o-cursors-strike";
				readonly DAY_OFF: "o-day-off";
				readonly DELAY: "o-delay";
				readonly DELEGATE: "o-delegate";
				readonly DELIVERY: "o-delivery";
				readonly DEMONSTRATION_ON: "o-demonstration-on";
				readonly DEPARTMENT: "o-department";
				readonly DESIGN: "o-design";
				readonly DEVELOPER_RESOURCES: "o-developer-resources";
				readonly DEVICE_ROTATE: "o-device-rotate";
				readonly DISK_SHARED: "o-disk-shared";
				readonly DISLIKE: "o-dislike";
				readonly DISTRIBUTION: "o-distribution";
				readonly DOCUMENT_UPDATE: "o-document-update";
				readonly DOUBLE_CHECK: "o-double-check";
				readonly DOWNLOAD: "o-download";
				readonly DUPLICATE: "o-duplicate";
				readonly EARTH_WITH_CHECK: "o-earth-with-check";
				readonly EARTH_WITH_CLOCK: "o-earth-with-clock";
				readonly EARTH_WITH_CROSS: "o-earth-with-cross";
				readonly EARTH_WITH_STOP: "o-earth-with-stop";
				readonly EARTH_WITH_TREE: "o-earth-with-tree";
				readonly EARTH: "o-earth";
				readonly EMPTY_BATTERY: "o-empty-battery";
				readonly EMPTY_MESSAGE: "o-empty-message";
				readonly ENTERPRISE: "o-enterprise";
				readonly EXPERT_MODE: "o-expert-mode";
				readonly FAVORITE: "o-favorite";
				readonly FEEDBACK: "o-feedback";
				readonly FILE_WITH_CHECK_2: "o-file-with-check-2";
				readonly FILE_WITH_CHECK: "o-file-with-check";
				readonly FILE_WITH_CLOCK: "o-file-with-clock";
				readonly FILE_SETTINGS: "o-file-settings";
				readonly FILE: "o-file";
				readonly FILTER_2_LINES: "o-filter-2-lines";
				readonly FILTER_FUNNEL: "o-filter-funnel";
				readonly FILTER: "o-filter";
				readonly FIND_FILTERS: "o-find-filters";
				readonly FIRE: "o-fire";
				readonly FIRE_SOLID: "o-fire-solid";
				readonly FLAG_WITH_CROSS: "o-flag-with-cross";
				readonly FLAG: "o-flag";
				readonly FOLDER_24: "o-folder-24";
				readonly FOLDER_PLUS: "o-folder-plus";
				readonly FOLDER_SUCCESS: "o-folder-success";
				readonly FOLDER_WITH_CARD: "o-folder-with-card";
				readonly FOLDER: "o-folder";
				readonly FORM: "o-form";
				readonly FORWARD_10: "o-forward-10";
				readonly FORWARD_15: "o-forward-15";
				readonly FORWARD: "o-forward";
				readonly FREELANCE: "o-freelance";
				readonly FULL_BATTERY: "o-full-battery";
				readonly GIFT: "o-gift";
				readonly GLASSES: "o-glasses";
				readonly GLOBE_EXTRANET: "o-globe-extranet";
				readonly GO_TO_MESSAGE: "o-go-to-message";
				readonly GOOGLE_MAPS: "o-google-maps";
				readonly GRADUATION_CAP: "o-graduation-cap";
				readonly GRAPHS_DIAGRAM: "o-graphs-diagram";
				readonly GROUP: "o-group";
				readonly HAMBURGER_MENU: "o-hamburger-menu";
				readonly HANDSHAKE: "o-handshake";
				readonly HEADSET: "o-headset";
				readonly HEART: "o-heart";
				readonly HIGH_TEMPERATURE: "o-high-temperature";
				readonly HOME_STAR: "o-home-star";
				readonly HOME: "o-home";
				readonly HOURGLASS: "o-hourglass";
				readonly IDEA_LAMP: "o-idea-lamp";
				readonly IMAGE: "o-image";
				readonly IMAGE_PLUS: "o-image-plus";
				readonly INFO_CIRCLE: "o-info-circle";
				readonly INTERVAL: "o-interval";
				readonly INTRANET: "o-intranet";
				readonly INVENTORY_MANAGEMENT: "o-inventory-management";
				readonly INVOICE: "o-invoice";
				readonly ISSUE_INVOICE: "o-issue-invoice";
				readonly ITALIC: "o-italic";
				readonly KANBAN: "o-kanban";
				readonly KEY: "o-key";
				readonly KNOWLEDGE_BASE: "o-knowledge-base";
				readonly LAYERS: "o-layers";
				readonly LEAD: "o-lead";
				readonly LEFT_RIGHT: "o-left-right";
				readonly LIKE: "o-like";
				readonly LINK_SETTINGS: "o-link-settings";
				readonly LINK: "o-link";
				readonly LINKS_LIST: "o-links-list";
				readonly LOCATION_TIME: "o-location-time";
				readonly LOCATION: "o-location";
				readonly LOG_IN: "o-log-in";
				readonly LOG_OUT: "o-log-out";
				readonly LOWER_RIGHT_ARROW: "o-lower-right-arrow";
				readonly MAGIC_WAND: "o-magic-wand";
				readonly MAIL_COUNTER: "o-mail-counter";
				readonly MAIL_FORWARD: "o-mail-forward";
				readonly MAIL_IN_PROGRESS: "o-mail-in-progress";
				readonly MAIL_OPEN: "o-mail-open";
				readonly MAIL_RETURN: "o-mail-return";
				readonly MAIL_SEND: "o-mail-send";
				readonly MAIL: "o-mail";
				readonly MAIN_TOOL: "o-main-tool";
				readonly MAP: "o-map";
				readonly MARKET: "o-market";
				readonly MAXIMIZE: "o-maximize";
				readonly MAXIMIZE_2: "o-maximize-2";
				readonly MAX: "o-max";
				readonly MEETING_POINT: "o-meeting-point";
				readonly MENTION: "o-mention";
				readonly MESSAGE: "o-message";
				readonly MESSAGES: "o-messages";
				readonly MESSENGER_META: "o-messenger-meta";
				readonly MESSENGER: "o-messenger";
				readonly MICROPHONE_OFF: "o-microphone-off";
				readonly MICROPHONE_ON: "o-microphone-on";
				readonly MINIMIZE: "o-minimize";
				readonly MINIMIZE_2: "o-minimize-2";
				readonly MOBILE_CONSTRUCTOR: "o-mobile-constructor";
				readonly MOBILE_SERVICE: "o-mobile-service";
				readonly MOBILE_STARS: "o-mobile-stars";
				readonly MOBILE: "o-mobile";
				readonly MODERATOR: "o-moderator";
				readonly MONEY: "o-money";
				readonly MOON: "o-moon";
				readonly MOVE_TO_CHECKLIST: "o-move-to-checklist";
				readonly MOVE_TO: "o-move-to";
				readonly MULTICHOICE_OFF: "o-multichoice-off";
				readonly MULTICHOICE_ON: "o-multichoice-on";
				readonly MUSIC: "o-music";
				readonly MY_DEALS: "o-my-deals";
				readonly MY_PLAN: "o-my-plan";
				readonly NEUTRAL: "o-neutral";
				readonly NEW_MESSAGE: "o-new-message";
				readonly NEWSFEED: "o-newsfeed";
				readonly NEXT: "o-next";
				readonly NO_WIFI: "o-no-wifi";
				readonly NON_FAVORITE: "o-non-favorite";
				readonly NOTE: "o-note";
				readonly NOTIFICATION_OFF: "o-notification-off";
				readonly NOTIFICATION_SETTINGS: "o-notification-settings";
				readonly NOTIFICATION_WITH_CROSS: "o-notification-with-cross";
				readonly NOTIFICATION: "o-notification";
				readonly NUMBERED_LIST: "o-numbered-list";
				readonly OBSERVER: "o-observer";
				readonly ONLINE_BOOKING: "o-online-booking";
				readonly OPEN_CHANNELS: "o-open-channels";
				readonly OPEN_CHANNELS_CROSS: "o-open-channels-cross";
				readonly OPEN_CHAT: "o-open-chat";
				readonly CHATS_WITH_CHECK: "o-chats-with-check";
				readonly REPLY: "o-reply";
				readonly PACKAGE: "o-package";
				readonly PALETTE: "o-palette";
				readonly PARTNER_NFC: "o-partner-nfc";
				readonly PATH: "o-path";
				readonly PAYMENT_TERMINAL: "o-payment-terminal";
				readonly PAYMENT: "o-payment";
				readonly PERSON_CHECKS: "o-person-checks";
				readonly PERSON_DESCENDING: "o-person-descending";
				readonly PERSON_SEARCH: "o-person-search";
				readonly PERSON_SETTINGS: "o-person-settings";
				readonly PERSON_SPEAK: "o-person-speak";
				readonly PERSON: "o-person";
				readonly PHONE_ADD: "o-phone-add";
				readonly PHONE_BROKEN: "o-phone-broken";
				readonly PHONE_DOWN: "o-phone-down";
				readonly PHONE_IN: "o-phone-in";
				readonly PHONE_OUT: "o-phone-out";
				readonly PHONE_UP: "o-phone-up";
				readonly PIN_LIST: "o-pin-list";
				readonly PIN: "o-pin";
				readonly PING: "o-ping";
				readonly PITCH_ZOOM: "o-pitch-zoom";
				readonly PLANNING: "o-planning";
				readonly POINT_LEFT: "o-point-left";
				readonly POINT_RIGHT: "o-point-right";
				readonly POWER: "o-power";
				readonly PRINTER: "o-printer";
				readonly PROCESSES: "o-processes";
				readonly PRODUCT: "o-product";
				readonly PROMPT_LIBRARY: "o-prompt-library";
				readonly PROMPT_VAR: "o-prompt-var";
				readonly PULSE: "o-pulse";
				readonly QR_CODE: "o-qr-code";
				readonly QUANTITY: "o-quantity";
				readonly QUESTION_L: "o-question-l";
				readonly QUESTION: "o-question";
				readonly QUOTE: "o-quote";
				readonly RECORD_VIDEO: "o-record-video";
				readonly REDO: "o-redo";
				readonly REFRESH: "o-refresh";
				readonly RELATED_TASKS: "o-related-tasks";
				readonly REMOVE_PERSON: "o-remove-person";
				readonly REPEAT_CYCLE: "o-repeat-cycle";
				readonly REPEAT_SALES: "o-repeat-sales";
				readonly REPEAT: "o-repeat";
				readonly RESUME: "o-resume";
				readonly ROBOT: "o-robot";
				readonly ROCKET: "o-rocket";
				readonly RUNNING_MAN: "o-running-man";
				readonly SAD: "o-sad";
				readonly SALE_TAG: "o-sale-tag";
				readonly SCREEN: "o-screen";
				readonly SCRUM: "o-scrum";
				readonly SEARCH: "o-search";
				readonly SEND: "o-send";
				readonly SENDED: "o-sended";
				readonly SERVICES: "o-services";
				readonly SET_COLUMNS: "o-set-columns";
				readonly SETTINGS: "o-settings";
				readonly SHARE_TASK: "o-share-task";
				readonly SHARE: "o-share";
				readonly SHIELD_ATTENTION: "o-shield-attention";
				readonly SHIELD_CHECKED: "o-shield-checked";
				readonly SHIELD: "o-shield";
				readonly SHOPPING_CART: "o-shopping-cart";
				readonly SHUFFLE: "o-shuffle";
				readonly SICK: "o-sick";
				readonly SIGMA_SUMM: "o-sigma-summ";
				readonly SIGN: "o-sign";
				readonly SMART_ACTIVITY: "o-smart-activity";
				readonly SMART_PROCESS: "o-smart-process";
				readonly SMILE: "o-smile";
				readonly SMS: "o-sms";
				readonly SORT_ACTIVITY: "o-sort-activity";
				readonly SORT_CALENDAR: "o-sort-calendar";
				readonly SOUND_OFF: "o-sound-off";
				readonly SOUND_ON: "o-sound-on";
				readonly SPEAKER: "o-speaker";
				readonly SPEED_0_5: "o-speed-0_5";
				readonly SPEED_0_7: "o-speed-0_7";
				readonly SPEED_1: "o-speed-1";
				readonly SPEED_1_2: "o-speed-1_2";
				readonly SPEED_1_5: "o-speed-1_5";
				readonly SPEED_1_7: "o-speed-1_7";
				readonly SPEED_2: "o-speed-2";
				readonly SPEED_METER: "o-speed-meter";
				readonly SPORT_MARATHON: "o-sport-marathon";
				readonly STAGE_MINUS: "o-stage-minus";
				readonly STAGE_PLUS: "o-stage-plus";
				readonly STAGE: "o-stage";
				readonly STAGES: "o-stages";
				readonly STOCK: "o-stock";
				readonly STOP_HAND_CROSSED: "o-stop-hand-crossed";
				readonly STOP_HAND: "o-stop-hand";
				readonly STORAGE: "o-storage";
				readonly STRESS: "o-stress";
				readonly STRIKETHROUGH: "o-strikethrough";
				readonly STRUCTURE_HORIZONTAL: "o-structure-horizontal";
				readonly STRUCTURE_VERTICAL: "o-structure-vertical";
				readonly SUBTASK: "o-subtask";
				readonly SUITCASE: "o-suitcase";
				readonly SUN: "o-sun";
				readonly SWITCH_CAMERA: "o-switch-camera";
				readonly SWITCHER: "o-switcher";
				readonly TABLET: "o-tablet";
				readonly TAG: "o-tag";
				readonly TARIFF_SCANER: "o-tariff-scaner";
				readonly TASK_LIST: "o-task-list";
				readonly TASK: "o-task";
				readonly TELEGRAM: "o-telegram";
				readonly TELEPHONY: "o-telephony";
				readonly TEXT: "o-text";
				readonly THEME: "o-theme";
				readonly THREAD_SINGLE: "o-thread-single";
				readonly THREAD: "o-thread";
				readonly TIMELINE: "o-timeline";
				readonly TIMER_DOT: "o-timer-dot";
				readonly TIMER: "o-timer";
				readonly TOPIC: "o-topic";
				readonly TRANSLATION: "o-translation";
				readonly TRASHCAN: "o-trashcan";
				readonly TREND_DOWN: "o-trend-down";
				readonly TREND_UP: "o-trend-up";
				readonly UNDERLINE: "o-underline";
				readonly UNDO: "o-undo";
				readonly UNLINK: "o-unlink";
				readonly UNPIN: "o-unpin";
				readonly UPLOAD_DOCUMENT: "o-upload-document";
				readonly UPLOAD_FILE: "o-upload-file";
				readonly UPLOAD: "o-upload";
				readonly USER_MASK: "o-user-mask";
				readonly VACATION: "o-vacation";
				readonly WALLET: "o-wallet";
				readonly WHATSAPP: "o-whatsapp";
				readonly WIFI: "o-wifi";
				readonly WINDOW_FLAG: "o-window-flag";
				readonly WINDOW_RING: "o-window-ring";
				readonly YANDEX_MAPS: "o-yandex-maps";
				readonly ZOOM_IN: "o-zoom-in";
				readonly ZOOM_OUT: "o-zoom-out";
				readonly ARROW_DOWN_L: "arrow-down-l";
				readonly ARROW_DOWN_M: "arrow-down-m";
				readonly ARROW_DOWN_S: "arrow-down-s";
				readonly ARROW_DOWN_XS: "arrow-down-xs";
				readonly ARROW_LEFT_L: "arrow-left-l";
				readonly ARROW_LEFT_M: "arrow-left-m";
				readonly ARROW_LEFT_S: "arrow-left-s";
				readonly ARROW_LEFT_XS: "arrow-left-xs";
				readonly ARROW_RIGHT_L: "arrow-right-l";
				readonly ARROW_RIGHT_M: "arrow-right-m";
				readonly ARROW_RIGHT_S: "arrow-right-s";
				readonly ARROW_RIGHT_XS: "arrow-right-xs";
				readonly ARROW_TOP_L: "arrow-top-l";
				readonly ARROW_TOP_M: "arrow-top-m";
				readonly ARROW_TOP_S: "arrow-top-s";
				readonly ARROW_TOP_XS: "arrow-top-xs";
				readonly BAN_L: "ban-l";
				readonly BAN_M: "ban-m";
				readonly BAN_S: "ban-s";
				readonly BAN_XS: "ban-xs";
				readonly CHECK_L: "check-l";
				readonly CHECK_M: "check-m";
				readonly CHECK_S: "check-s";
				readonly CHECK_XS: "check-xs";
				readonly CHEVRON_DOWN_L: "chevron-down-l";
				readonly CHEVRON_DOWN_M: "chevron-down-m";
				readonly CHEVRON_DOWN_S: "chevron-down-s";
				readonly CHEVRON_DOWN_XS: "chevron-down-xs";
				readonly CHEVRON_LEFT_L: "chevron-left-l";
				readonly CHEVRON_LEFT_M: "chevron-left-m";
				readonly CHEVRON_LEFT_S: "chevron-left-s";
				readonly CHEVRON_LEFT_XS: "chevron-left-xs";
				readonly CHEVRON_RIGHT_L: "chevron-right-l";
				readonly CHEVRON_RIGHT_M: "chevron-right-m";
				readonly CHEVRON_RIGHT_S: "chevron-right-s";
				readonly CHEVRON_RIGHT_XS: "chevron-right-xs";
				readonly CHEVRON_TOP_L: "chevron-top-l";
				readonly CHEVRON_TOP_M: "chevron-top-m";
				readonly CHEVRON_TOP_S: "chevron-top-s";
				readonly CHEVRON_TOP_XS: "chevron-top-xs";
				readonly COLLAPSE_L: "collapse-l";
				readonly COLLAPSE_M: "collapse-m";
				readonly COLLAPSE_S: "collapse-s";
				readonly COLLAPSE_XS: "collapse-xs";
				readonly CROSS_L: "cross-l";
				readonly CROSS_M: "cross-m";
				readonly CROSS_S: "cross-s";
				readonly CROSS_XS: "cross-xs";
				readonly DRAG_L: "drag-l";
				readonly DRAG_M: "drag-m";
				readonly DRAG_S: "drag-s";
				readonly DRAG_XS: "drag-xs";
				readonly EDIT_L: "edit-l";
				readonly EDIT_M: "edit-m";
				readonly EDIT_S: "edit-s";
				readonly EDIT_XS: "edit-xs";
				readonly EXCLAMATION_L: "exclamation-l";
				readonly EXCLAMATION_M: "exclamation-m";
				readonly EXCLAMATION_S: "exclamation-s";
				readonly EXCLAMATION_XS: "exclamation-xs";
				readonly EXCLAMATION_CIRCLE: "o-exclamation-circle";
				readonly EXPAND_L: "expand-l";
				readonly EXPAND_M: "expand-m";
				readonly EXPAND_S: "expand-s";
				readonly EXPAND_XS: "expand-xs";
				readonly FILTER_2_L: "filter-2-l";
				readonly FILTER_2_M: "filter-2-m";
				readonly FILTER_2_S: "filter-2-s";
				readonly FILTER_2_XS: "filter-2-xs";
				readonly GO_TO_L: "go-to-l";
				readonly GO_TO_M: "go-to-m";
				readonly GO_TO_S: "go-to-s";
				readonly GO_TO_XS: "go-to-xs";
				readonly LOCK_L: "lock-l";
				readonly LOCK_M: "lock-m";
				readonly LOCK_S: "lock-s";
				readonly LOCK_XS: "lock-xs";
				readonly LOCK_2: "lock-2";
				readonly MINUS_L: "minus-l";
				readonly MINUS_M: "minus-m";
				readonly MINUS_S: "minus-s";
				readonly MINUS_XS: "minus-xs";
				readonly MORE_L: "more-l";
				readonly MORE_M: "more-m";
				readonly MORE_S: "more-s";
				readonly MORE_XS: "more-xs";
				readonly PAUSE_L: "pause-l";
				readonly PAUSE_M: "pause-m";
				readonly PAUSE_S: "pause-s";
				readonly PAUSE_XS: "pause-xs";
				readonly PLAY_L: "play-l";
				readonly PLAY_M: "play-m";
				readonly PLAY_S: "play-s";
				readonly PLAY_XS: "play-xs";
				readonly PLUS_L: "plus-l";
				readonly PLUS_M: "plus-m";
				readonly PLUS_S: "plus-s";
				readonly PLUS_XS: "plus-xs";
				readonly STOP_L: "stop-l";
				readonly STOP_M: "stop-m";
				readonly STOP_S: "stop-s";
				readonly STOP_XS: "stop-xs";
				readonly UNLOCK_L: "unlock-l";
				readonly UNLOCK_M: "unlock-m";
				readonly UNLOCK_S: "unlock-s";
				readonly UNLOCK_XS: "unlock-xs";
				readonly SETTINGS_L: "settings-l";
				readonly SETTINGS_M: "settings-m";
				readonly SETTINGS_S: "settings-s";
				readonly SETTINGS_XS: "settings-xs";
				readonly AI_PROCESS: "ai-process";
				readonly AUTO_SELECTION: "auto-selection";
				readonly BUSINESS_PROCESS_MONEY: "business-process-money";
				readonly CALL_BACK: "call-back";
				readonly COLLAB_ADD: "collab-add";
				readonly CONTACT_DETAILS: "contact-details";
				readonly CONTRAST: "contrast";
				readonly CRM_FIELD_EXCEPT: "crm-field-except";
				readonly CRM_FIELD_LINKED: "crm-field-linked";
				readonly CRM_FIELD_SIMPLE: "crm-field-simple";
				readonly CUSTOMIZATION: "customization";
				readonly DDOS_ATTACK: "ddos-attack";
				readonly DELETE_EVENT: "delete-event";
				readonly DELIVERY_WITH_ITEM: "delivery-with-item";
				readonly DIGITS_24: "digits-24";
				readonly DOTS: "dots";
				readonly FEEDBACK_FORM: "feedback-form";
				readonly IP_ADDRESS: "ip-address";
				readonly IP_ADDRESS_CROSSED: "ip-address-crossed";
				readonly LETTER_SORT_DOWN: "letter-sort-down";
				readonly LETTER_SORT_UP: "letter-sort-up";
				readonly LIST_AI: "list-ai";
				readonly LOGO_ANDROID: "logo-android";
				readonly LOGO_APPLE: "logo-apple";
				readonly MULTI_PAGE_FORM: "multi-page-form";
				readonly NO_SCREENSHOT: "no-screenshot";
				readonly ONLINE_EVENTS: "online-events";
				readonly PAYMENT_AND_DELIVERY: "o-payment-and-delivery";
				readonly PERSONAL_FORM: "personal-form";
				readonly PRIVATE_MESSAGE: "private-message";
				readonly PROCESS: "process";
				readonly PROCESS_STOP: "process-stop";
				readonly PRODUCTS_CUBE: "products-cube";
				readonly PRODUCTS_PAYMENT: "products-payment";
				readonly PRODUCTS_PHOTO: "products-photo";
				readonly PRODUCTS_SHIRT: "products-shirt";
				readonly PRODUCTS_QUICK_CRM_FILL: "products-quick-crm-fill";
				readonly RECEIPT: "receipt";
				readonly RECEIPT_NOTE: "receipt-note";
				readonly RECORD_ON: "record-on";
				readonly REGISTRATION_ON_SITE: "registration-on-site";
				readonly SCREEN_PHONE: "screen-phone";
				readonly SERVER_SETTINGS: "server-settings";
				readonly SPEAKER_ADD: "speaker-add";
				readonly TEMPLATE_TASK: "template-task";
				readonly TEXT_FORMAT_BOTTOM: "text-format-bottom";
				readonly TEXT_FORMAT_CANCEL: "text-format-cancel";
				readonly TEXT_FORMAT_TOP: "text-format-top";
				readonly TEXT_FORMAT_TOP_LEFT: "text-format-top-left";
				readonly TEXT_FORMAT_TOP_RIGHT: "text-format-top-right";
				readonly TRAINEE: "trainee";
				readonly USER_PROFILE: "user-profile";
				readonly VERIFICATION: "verification";
				readonly VIRTUAL_SERVER: "virtual-server";
				readonly VIRTUAL_STORAGE: "virtual-storage";
				readonly VK_LEAD_FORM: "vk-lead-form";
				readonly WATERMARK: "watermark";
				readonly WIKI: "wiki";
				readonly POLL: "poll";
				readonly ACTION_REQUIRED: "action-required";
				readonly AI_INTERNET_SEARCH: "ai-internet-search";
				readonly AI_REFLECTION: "ai-reflection";
				readonly CONTACT_CENTER: "contact-center";
				readonly DELETE_PERSON: "delete-person";
				readonly DIGITS_123: "digits123";
				readonly LOCATION_PLUS: "o-location-plus";
				readonly TRANSCRIPTION: "transcription";
				readonly AUTO_CHECK_IN: "auto-check-in";
				readonly BROOM: "broom";
				readonly CHECK_DEFERRED: "check-deferred";
				readonly CHECK_IN_CANCEL: "check-in-cancel";
				readonly CHECK_IN_NEGATIVE: "check-in-negative";
				readonly COMPASS: "compass";
				readonly FACE_IDENT: "face-ident";
				readonly FINGERPRINT: "fingerprint";
				readonly GRAPHS_SETTINGS: "graphs-settings";
				readonly KEYBOARD: "o-keyboard";
				readonly MEDIA_MESSAGE: "media-message";
				readonly MOBILE_SELECTED: "mobile-selected";
				readonly NO_COMPASS: "no-compass";
				readonly PERSON_DETECT: "person-detect";
				readonly REPLY_ALL: "reply-all";
				readonly SCREEN_SELECTED: "screen-selected";
				readonly SCREEN_SHARE_PAUSE: "screen-share-pause";
				readonly SIGN_DEFAULT: "sign-default";
				readonly SIZE_W_L: "size-w-l";
				readonly STATISTICS_ARROW: "statistics-arrow";
				readonly STICKER: "sticker";
				readonly BROWSER: "browser";
				readonly MORE_VERTICAL_XS: "more-vertical-xs";
				readonly MORE_VERTICAL_S: "more-vertical-s";
				readonly MORE_VERTICAL_M: "more-vertical-m";
				readonly MORE_VERTICAL_L: "more-vertical-l";
				readonly DATABASE: "o-database";
				readonly CLIENT_CHAT: "o-client-chat";
				readonly LEGAL_PROCESSES: "o-legal-processes";
				readonly MARKETING: "o-marketing";
				readonly ROLES_LIBRARY: "o-roles-library";
				readonly AI_ROBOT: "o-ai-robot";
				readonly CONDITION: "o-condition";
				readonly DATA_READING: "o-data-reading";
				readonly FRAME_CREATE: "o-frame-create";
				readonly MCP: "o-mcp";
				readonly MCP_LETTERS: "o-mcp-letters";
				readonly MERGE: "o-merge";
				readonly STICKER_SMILE: "o-sticker-smile";
				readonly CLIENT_LETTER: "o-client-letter";
				readonly CONNECTION: "o-connection";
				readonly COPIED: "o-copied";
				readonly CRM_ONLINE_STORE: "o-crm-online-store";
				readonly CRM_PAYMENT_AND_DELIVERY: "o-crm-payment-and-delivery";
				readonly LIGHTNING_PLUS: "o-lightning-plus";
				readonly UNC_1: "o-unc-1";
				readonly DOCUMENT_SIGN: "o-document-sign";
				readonly BLACK_LIST: "o-black-list";
				readonly IMPORTANT_TASK: "o-important-task";
				readonly ADD_DATABASE: "o-add-database";
				readonly BANK_CARD: "o-bank-card";
				readonly CIRCLECHECK_FORWARD: "o-circlecheck-forward";
				readonly CROWN_1: "o-crown-1";
				readonly DIAL_10: "o-dial-10";
				readonly DIAL_20: "o-dial-20";
				readonly DOCUMENT_LINK: "o-document-link";
				readonly DOCUMENT_PRINT: "o-document-print";
				readonly LIST_AI_2: "o-list-ai-2";
				readonly PARTS_RECORD: "o-parts-record";
				readonly PARTS_RECORD_PLAY: "o-parts-record-play";
				readonly PARTS_RECORD_STOP: "o-parts-record-stop";
				readonly PLANNING_2: "o-planning-2";
				readonly SEEN_ITEMS: "o-seen-items";
				readonly SHOP_ORDER: "o-shop-order";
				readonly SSO: "o-sso";
				readonly TABLE: "o-table";
				readonly TASK_FIRE: "o-task-fire";
				readonly UNIVERSAL_ACCESS: "o-universal-access";
				readonly VISITED_ITEMS: "o-visited-items";
				readonly WEBHOOK: "o-webhook";
				readonly TEXT_FORMAT_RESET: "o-text-format-reset";
				readonly SPOILER: "o-spoiler";
				readonly OPEN_NEW: "o-open-new";
				readonly LIST_VIEWER: "o-list-viewer";
				readonly VIDEO_RECORD_2: "o-video-record-2";
				readonly THREE_PERSONS_CHECK: "o-three-persons-check";
				readonly PACKAGE_RECEIVE: "o-package-receive";
				readonly PACKAGE_CANCEL: "o-package-cancel";
				readonly LOWER_LEFT_ARROW: "o-lower-left-arrow";
				readonly MAIL_PLUS: "o-mail-plus";
				readonly MESSAGES_MULTI: "o-messages-multi";
				readonly CRM_FORM: "o-crm-form";
				readonly BITRIX_GPT: "bitrix-gpt";
				readonly RECENT_ITEMS: "o-recent-items";
				readonly SET_KANBAN: "o-set-kanban";
				readonly TEMPLATE_PLUS: "o-template-plus";
				readonly O_TEMPLATE_TASK: "o-template-task";
				readonly COOKIES: "o-cookies";
				readonly PAGES: "o-pages";
				readonly VIBECODE_CATALOG: "o-vibecode-catalog";
				readonly VIBE_BLACKHOLE: "o-vibe-blackhole";
				readonly COMMANDS: "o-commands";
				readonly FILE_WITH_CALENDAR: "o-file-with-calendar";
				readonly FILE_WITH_CROWN: "o-file-with-crown";
				readonly FILE_WITH_PERSON: "o-file-with-person";
				readonly NO_CLOUD_SYNC: "o-no-cloud-sync";
				readonly A_LETTER_SORT_DOWN: "o-a-letter-sort-down";
				readonly A_LETTER_SORT_UP: "o-a-letter-sort-up";
				readonly ADD_TO_CHAT: "o-add-to-chat";
				readonly AI_PROJECTS: "o-ai-projects";
				readonly AI_PROJECTS_2: "o-ai-projects-2";
				readonly AI_STARS_QUESTION_2: "o-ai-stars-question-2";
				readonly AI_TWO_STARS: "o-ai-two-stars";
				readonly ALIGN_IMAGE_CENTER: "o-align-image-center";
				readonly ALIGN_IMAGE_LEFT: "o-align-image-left";
				readonly ALIGN_IMAGE_RIGHT: "o-align-image-right";
				readonly BACK: "o-back";
				readonly BALL_ONE: "o-ball-one";
				readonly BEER: "o-beer";
				readonly BITRIX_GPT_ROUND: "o-bitrix-gpt-round";
				readonly BLOCK_INSERTION: "o-block-insertion";
				readonly BOOK_OPEN: "o-book-open";
				readonly BOTTOM_TOP_COLLAPSE_L: "o-bottom-top-collapse-l";
				readonly BOTTOM_TOP_COLLAPSE_M: "o-bottom-top-collapse-m";
				readonly BOTTOM_TOP_COLLAPSE_S: "o-bottom-top-collapse-s";
				readonly BOTTOM_TOP_COLLAPSE_XS: "o-bottom-top-collapse-xs";
				readonly BRANCH_NETWORK: "o-branch-network";
				readonly CAKE_CELEBRATING: "o-cake-celebrating";
				readonly CHANGE_PLACES: "o-change-places";
				readonly CLAW: "o-claw";
				readonly CLOUD_SYNC_CROSS: "o-cloud-sync-cross";
				readonly COLLECTION: "o-collection";
				readonly COLUMNS_SIDEBAR_PENDING_LEFT: "o-columns-sidebar-pending-left";
				readonly COMPANY_PLUS: "o-company-plus";
				readonly COMPANY_SEND: "o-company-send";
				readonly CONTACT_SEND: "o-contact-send";
				readonly COPY_LINK: "o-copy-link";
				readonly CORE: "o-core";
				readonly CRM_OPTIONAL_ACCEPTED: "o-crm-optional-accepted";
				readonly CRM_OPTIONAL_NOT_ACCEPTED: "o-crm-optional-not-accepted";
				readonly CRM_REQUIRED_CONSENT: "o-crm-required-consent";
				readonly CROWN_FORWARD: "o-crown-forward";
				readonly CUP_WINNER: "o-cup-winner";
				readonly DEEP_SEARCH_AI: "o-deep-search-ai";
				readonly DESKTOP_MACOS: "o-desktop-macos";
				readonly DESKTOP_WINDOWS: "o-desktop-windows";
				readonly DISCOUNT: "o-discount";
				readonly DO_NOT_USE_CAPTCHA: "o-do-not-use-captcha";
				readonly EMPLOYEE: "o-employee";
				readonly EXCEL: "o-excel";
				readonly EXPORT: "o-export";
				readonly FILL_OUT_AGAIN: "o-fill-out-again";
				readonly FLOWER: "o-flower";
				readonly FOLDERS: "o-folders";
				readonly FUNCTION: "o-function";
				readonly GALAXY: "o-galaxy";
				readonly GALAXY_SERVER: "o-galaxy-server";
				readonly GRAPHS_LINK: "o-graphs-link";
				readonly HANDSHAKE_SEND: "o-handshake-send";
				readonly HEADLINES: "o-headlines";
				readonly HEADLINES_H1: "o-headlines-h1";
				readonly HEADLINES_H2: "o-headlines-h2";
				readonly HEADLINES_H3: "o-headlines-h3";
				readonly HEADLINES_H4: "o-headlines-h4";
				readonly HEADLINES_H5: "o-headlines-h5";
				readonly HIDE_1: "o-hide-1";
				readonly HIDE_2: "o-hide-2";
				readonly IMAGE_SMALL: "o-image-small";
				readonly IMPORT: "o-import";
				readonly LEAD_SEND: "o-lead-send";
				readonly LIBRARY_BASE: "o-library-base";
				readonly LINK_UPDATE: "o-link-update";
				readonly LIST_TASKS_ADD: "o-list-tasks-add";
				readonly LOGIN_HISTORY: "o-login-history";
				readonly MARTINI_GLASS: "o-martini-glass";
				readonly MESSAGE_TO: "o-message-to";
				readonly MESSENGER_SEND: "o-messenger-send";
				readonly MICROPHONE_AI: "o-microphone-ai";
				readonly MICROPHONE_SOUNDS_AI: "o-microphone-sounds-ai";
				readonly MOBILE_FILL: "o-mobile-fill";
				readonly MONEY_PRIZE: "o-money-prize";
				readonly MY_DEALS_SEND: "o-my-deals-send";
				readonly ONLINE_BANK: "o-online-bank";
				readonly OPEN_SEQUENCE: "o-open-sequence";
				readonly OUTLINE_ICON_BUSINESS_PROCESS_PROGRESS: "o-outline-icon-business-process-progress";
				readonly PERSON_MENTION: "o-person-mention";
				readonly PERSON_OFFICE: "o-person-office";
				readonly PLAY_WAVES: "o-play-waves";
				readonly PLUG_LEFT: "o-plug-left";
				readonly PLUG_RIGHT: "o-plug-right";
				readonly PREVIOUS: "o-previous";
				readonly RADIANT: "o-radiant";
				readonly RECENT_CARDS: "o-recent-cards";
				readonly RECENT_CHATS: "o-recent-chats";
				readonly RECORD_VIDEO_AI: "o-record-video-ai";
				readonly REDIRECT: "o-redirect";
				readonly REVEAL_1: "o-reveal-1";
				readonly REVEAL_2: "o-reveal-2";
				readonly SAVE_TEMPLATE: "o-save-template";
				readonly SAVE_TEMPLATE_PLUS: "o-save-template-plus";
				readonly SCREEN_NO_SHARE: "o-screen-no-share";
				readonly SCREEN_SHARE: "o-screen-share";
				readonly SEARCH_AND_RAG: "o-search-and-rag";
				readonly SEND_VIA_BITRIX: "o-send-via-bitrix";
				readonly SERVICE: "o-service";
				readonly SIGNAL: "o-signal";
				readonly SLASH: "o-slash";
				readonly START_EDUCATION: "o-start-education";
				readonly STRESS_NO: "o-stress-no";
				readonly SUBSCRIPT: "o-subscript";
				readonly SUBSCRIPTION: "o-subscription";
				readonly SUPERSCRIPT: "o-superscript";
				readonly SWITCH_DEVICE: "o-switch-device";
				readonly TARIFF: "o-tariff";
				readonly TEAMS: "o-teams";
				readonly THREADS: "o-threads";
				readonly THREE_SQUARES: "o-three-squares";
				readonly TOP_BOTTOM_EXPAND_L: "o-top-bottom-expand-l";
				readonly TOP_BOTTOM_EXPAND_M: "o-top-bottom-expand-m";
				readonly TOP_BOTTOM_EXPAND_S: "o-top-bottom-expand-s";
				readonly TOP_BOTTOM_EXPAND_XS: "o-top-bottom-expand-xs";
				readonly TRASHCAN_TIMER: "o-trashcan-timer";
				readonly VIBE_PLUS: "o-vibe-plus";
				readonly VIBECODE: "o-vibecode";
				readonly VIDEO_RECORD: "o-video-record";
				readonly VIDEO_RECORD_3: "o-video-record-3";
				readonly VIDEO_RECORD_4: "o-video-record-4";
				readonly VIDEO_RECORD_5: "o-video-record-5";
				readonly VOICE_TO_MESSAGE: "o-voice-to-message";
				readonly BI_EDIT: "o-bi-edit";
				readonly BUSINESS_PROCESS_AI: "o-business-process-ai";
				readonly CAT: "o-cat";
				readonly CODE_DOTS: "o-code-dots";
				readonly COWORK_CODE: "o-cowork-code";
				readonly CRM_ANALYTICS: "o-crm-analytics";
				readonly IMAGE_AI: "o-image-ai";
				readonly MANEKI_NEKO: "o-maneki-neko";
				readonly MIC_SCRIPT: "o-mic-script";
				readonly NODE_POOL: "o-node-pool";
				readonly PERSONAL_DATA_CONSENT: "o-personal-data-consent";
				readonly PIN_YOURSELF: "o-pin-yourself";
				readonly SEGMENT_SALES: "o-segment-sales";
				readonly SEGMENT_SALES_AI: "o-segment-sales-ai";
				readonly TEXT_FORMATTING: "o-text-formatting";
				readonly UNPIN_YOURSELF: "o-unpin-yourself";
				readonly VOICE_TO_MESSAGE_AI: "o-voice-to-message-ai";
			}>;
			AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
		}, {}, {
			statusIcon(): string;
			statusIconColor(): string;
		}, {
			expand(): void;
			upsertQueue: (mapped: import("disk.docked-uploader.internal.model").MappedQueue) => void;
			reindexQueueItems: (queueId: string, previousItemIds: string[], itemIds: string[]) => void;
			noteSessionQueue: (queueId: string) => void;
			refreshSession: () => void;
			setBizProcQueueState: (waitingQueueIds: string[], activeQueueIds: string[]) => void;
			upsertItem: (item: BX.Disk.DockedUploaderInternal.ItemView) => void;
			applyItem: (item: BX.Disk.DockedUploaderInternal.ItemView) => void;
			syncAggregates: (previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView) => void;
			relinkParent: (previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView) => void;
			shiftAggregates: (itemId: string, uploadedDelta: number, totalDelta: number) => void;
			noteItemStatusChange: (itemId: string) => void;
			noteQueueStatusChange: (queueId: string) => void;
			bumpStatusRevision: () => void;
			takeStatusChanges: () => import("disk.docked-uploader.internal.model").StatusChanges;
			applyQueueStatus: (queueId: string, status: string, displayStatus?: string | null) => void;
			applyQueueActions: (queueId: string, actions: Array<string>) => void;
			applyQueueQuota: (queueId: string, quota: import("disk.docked-uploader.internal.model").QueueQuota) => void;
			applyQueueChange: (change: import("disk.docked-uploader.internal.model").QueueChange) => void;
			removeQueue: (queueId: string) => void;
			setItemProgress: (itemId: string, bytesSent: number) => void;
			setItemFile: (itemId: string, file: File | null) => void;
			setItemStorage: (itemId: string, storageId: number | null) => void;
			setItemTargetFolder: (itemId: string, targetFolderId: number) => void;
			setItemWaitingForNetwork: (itemId: string, waiting: boolean) => void;
			setItemWaitingForTransfer: (itemId: string, waiting: boolean) => void;
			setAnalyzingFolders: (names: string[]) => void;
			setCollapsed: (collapsed: boolean) => void;
			expandForPick: () => void;
			setContext: (context: import("disk.docked-uploader.internal.model").WidgetContext) => void;
			setSurface: (surface: import("disk.docked-uploader.internal.model").WidgetSurface) => void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
				required: true;
			};
		}>> & Readonly<{
			onClose?: ((...args: any[]) => any) | undefined;
		}>, {}, {}, {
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
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
			HeadlineSm: {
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
			OverallProgress: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				overall: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
					required: true;
				};
				wordingInStrip: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				percent(): number;
				hasAlertFill(): boolean;
				hasAlertText(): boolean;
				isMoving(): boolean;
				isIndeterminate(): boolean;
				trackClass(): string;
				fillClass(): string;
				statusClass(): string;
				percentText(): string;
				onFillClip(): Record<string, string>;
				volumeText(): string;
				isWordingInStrip(): boolean;
				remainingText(): string;
				statusText(): string;
				overallProgress: () => ByteProgress;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				overall: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
					required: true;
				};
				wordingInStrip: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				wordingInStrip: boolean;
			}, {}, {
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		DockedHeader: BX.Vue3.DefineComponent<{}, {
			Outline: Readonly<{
				readonly DOUBLE_GIS: "o-double-gis";
				readonly THREE_PERSONS: "o-three-persons";
				readonly A_LETTER: "o-a-letter";
				readonly ACHIEVEMENT: "o-achievement";
				readonly ACTIVITY: "o-activity";
				readonly ADD_CHAT: "o-add-chat";
				readonly ADD_EVENT: "o-add-event";
				readonly ADD_FUNNEL: "o-add-funnel";
				readonly ADD_PERSON: "o-add-person";
				readonly ADD_PRODUCT: "o-add-product";
				readonly ADD_TIMELINE: "o-add-timeline";
				readonly AI_STARS_QUESTION: "o-ai-stars-question";
				readonly AI_STARS: "o-ai-stars";
				readonly ALARM: "o-alarm";
				readonly ALERT_ACCENT: "o-alert-accent";
				readonly ALERT: "o-alert";
				readonly ALIGN_CENTER: "o-align-center";
				readonly ALIGN_JUSTIFY: "o-align-justify";
				readonly ALIGN_LEFT: "o-align-left";
				readonly ALIGN_RIGHT: "o-align-right";
				readonly APPS: "o-apps";
				readonly ATTACH_2: "o-attach-2";
				readonly ATTACH: "o-attach";
				readonly AUTOFILL: "o-autofill";
				readonly BACK_10: "o-back-10";
				readonly BACK_15: "o-back-15";
				readonly BARCODE: "o-barcode";
				readonly BATTERY_1_STICK: "o-battery-1-stick";
				readonly BATTERY_2_STICKS: "o-battery-2-sticks";
				readonly BATTERY_NO_CHARGE: "o-battery-no-charge";
				readonly BLUETOOTH: "o-bluetooth";
				readonly BOARD: "o-board";
				readonly BOLD: "o-bold";
				readonly BOOKMARK_2: "o-bookmark-2";
				readonly BOOKMARK: "o-bookmark";
				readonly BOTTLENECK: "o-bottleneck";
				readonly BOTTOM_MENU: "o-bottom-menu";
				readonly BOX_WITH_LID: "o-box-with-lid";
				readonly BOX: "o-box";
				readonly BUG: "o-bug";
				readonly BULLETED_LIST: "o-bulleted-list";
				readonly BUSINES_PROCESS_STAGES: "o-busines-process-stages";
				readonly BUSINESS_PROCESS_PROGRESS: "o-business-process-progress";
				readonly BUSINESS_PROCESS: "o-business-process";
				readonly CALENDAR_EMPTY: "o-calendar-empty";
				readonly CALENDAR_SHARE: "o-calendar-share";
				readonly CALENDAR_WITH_CHECKS: "o-calendar-with-checks";
				readonly CALENDAR_WITH_SLOTS: "o-calendar-with-slots";
				readonly CALENDAR: "o-calendar";
				readonly CAMERA_OFF: "o-camera-off";
				readonly CAMERA: "o-camera";
				readonly CARD: "o-card";
				readonly CASH_TERMINAL: "o-cash-terminal";
				readonly CHANGE_FUNNEL: "o-change-funnel";
				readonly CHANGE_ORDER_2: "o-change-order-2";
				readonly CHANGE_ORDER: "o-change-order";
				readonly CHAT_LIST: "o-chat-list";
				readonly CHATS: "o-chats";
				readonly CHECK_LIST: "o-check-list";
				readonly CIRCLE_CHECK: "o-circle-check";
				readonly CIRCLE_CROSS: "o-circle-cross";
				readonly CIRCLE_MINUS: "o-circle-minus";
				readonly CIRCLE_MORE: "o-circle-more";
				readonly CIRCLE_PLUS: "o-circle-plus";
				readonly CLOCK_BACK: "o-clock-back";
				readonly CLOCK: "o-clock";
				readonly CLOSE_CHAT: "o-close-chat";
				readonly CLOUD_DOWNLOAD: "o-cloud-download";
				readonly CLOUD_SYNC: "o-cloud-sync";
				readonly CLOUD_TIME: "o-cloud-time";
				readonly CLOUD_WITH_CHECK: "o-cloud-with-check";
				readonly CLOUD: "o-cloud";
				readonly COLLAB: "o-collab";
				readonly COLLABORATION: "o-collaboration";
				readonly COLUMNS_SIDEBAR_PENDING: "o-columns-sidebar-pending";
				readonly COLUMNS: "o-columns";
				readonly COMPANY: "o-company";
				readonly COMPLETE_TASK_LIST: "o-complete-task-list";
				readonly CONTACT: "o-contact";
				readonly COPILOT: "o-copilot";
				readonly COPY: "o-copy";
				readonly CREATE_CHAT: "o-create-chat";
				readonly CREATE_FILE: "o-create-file";
				readonly CRM_LETTERS: "o-crm-letters";
				readonly CRM: "o-crm";
				readonly CROSSED_EYE: "o-crossed-eye";
				readonly CROWN: "o-crown";
				readonly CURSOR_CLICK: "o-cursor-click";
				readonly CURSORS_STRIKE: "o-cursors-strike";
				readonly DAY_OFF: "o-day-off";
				readonly DELAY: "o-delay";
				readonly DELEGATE: "o-delegate";
				readonly DELIVERY: "o-delivery";
				readonly DEMONSTRATION_ON: "o-demonstration-on";
				readonly DEPARTMENT: "o-department";
				readonly DESIGN: "o-design";
				readonly DEVELOPER_RESOURCES: "o-developer-resources";
				readonly DEVICE_ROTATE: "o-device-rotate";
				readonly DISK_SHARED: "o-disk-shared";
				readonly DISLIKE: "o-dislike";
				readonly DISTRIBUTION: "o-distribution";
				readonly DOCUMENT_UPDATE: "o-document-update";
				readonly DOUBLE_CHECK: "o-double-check";
				readonly DOWNLOAD: "o-download";
				readonly DUPLICATE: "o-duplicate";
				readonly EARTH_WITH_CHECK: "o-earth-with-check";
				readonly EARTH_WITH_CLOCK: "o-earth-with-clock";
				readonly EARTH_WITH_CROSS: "o-earth-with-cross";
				readonly EARTH_WITH_STOP: "o-earth-with-stop";
				readonly EARTH_WITH_TREE: "o-earth-with-tree";
				readonly EARTH: "o-earth";
				readonly EMPTY_BATTERY: "o-empty-battery";
				readonly EMPTY_MESSAGE: "o-empty-message";
				readonly ENTERPRISE: "o-enterprise";
				readonly EXPERT_MODE: "o-expert-mode";
				readonly FAVORITE: "o-favorite";
				readonly FEEDBACK: "o-feedback";
				readonly FILE_WITH_CHECK_2: "o-file-with-check-2";
				readonly FILE_WITH_CHECK: "o-file-with-check";
				readonly FILE_WITH_CLOCK: "o-file-with-clock";
				readonly FILE_SETTINGS: "o-file-settings";
				readonly FILE: "o-file";
				readonly FILTER_2_LINES: "o-filter-2-lines";
				readonly FILTER_FUNNEL: "o-filter-funnel";
				readonly FILTER: "o-filter";
				readonly FIND_FILTERS: "o-find-filters";
				readonly FIRE: "o-fire";
				readonly FIRE_SOLID: "o-fire-solid";
				readonly FLAG_WITH_CROSS: "o-flag-with-cross";
				readonly FLAG: "o-flag";
				readonly FOLDER_24: "o-folder-24";
				readonly FOLDER_PLUS: "o-folder-plus";
				readonly FOLDER_SUCCESS: "o-folder-success";
				readonly FOLDER_WITH_CARD: "o-folder-with-card";
				readonly FOLDER: "o-folder";
				readonly FORM: "o-form";
				readonly FORWARD_10: "o-forward-10";
				readonly FORWARD_15: "o-forward-15";
				readonly FORWARD: "o-forward";
				readonly FREELANCE: "o-freelance";
				readonly FULL_BATTERY: "o-full-battery";
				readonly GIFT: "o-gift";
				readonly GLASSES: "o-glasses";
				readonly GLOBE_EXTRANET: "o-globe-extranet";
				readonly GO_TO_MESSAGE: "o-go-to-message";
				readonly GOOGLE_MAPS: "o-google-maps";
				readonly GRADUATION_CAP: "o-graduation-cap";
				readonly GRAPHS_DIAGRAM: "o-graphs-diagram";
				readonly GROUP: "o-group";
				readonly HAMBURGER_MENU: "o-hamburger-menu";
				readonly HANDSHAKE: "o-handshake";
				readonly HEADSET: "o-headset";
				readonly HEART: "o-heart";
				readonly HIGH_TEMPERATURE: "o-high-temperature";
				readonly HOME_STAR: "o-home-star";
				readonly HOME: "o-home";
				readonly HOURGLASS: "o-hourglass";
				readonly IDEA_LAMP: "o-idea-lamp";
				readonly IMAGE: "o-image";
				readonly IMAGE_PLUS: "o-image-plus";
				readonly INFO_CIRCLE: "o-info-circle";
				readonly INTERVAL: "o-interval";
				readonly INTRANET: "o-intranet";
				readonly INVENTORY_MANAGEMENT: "o-inventory-management";
				readonly INVOICE: "o-invoice";
				readonly ISSUE_INVOICE: "o-issue-invoice";
				readonly ITALIC: "o-italic";
				readonly KANBAN: "o-kanban";
				readonly KEY: "o-key";
				readonly KNOWLEDGE_BASE: "o-knowledge-base";
				readonly LAYERS: "o-layers";
				readonly LEAD: "o-lead";
				readonly LEFT_RIGHT: "o-left-right";
				readonly LIKE: "o-like";
				readonly LINK_SETTINGS: "o-link-settings";
				readonly LINK: "o-link";
				readonly LINKS_LIST: "o-links-list";
				readonly LOCATION_TIME: "o-location-time";
				readonly LOCATION: "o-location";
				readonly LOG_IN: "o-log-in";
				readonly LOG_OUT: "o-log-out";
				readonly LOWER_RIGHT_ARROW: "o-lower-right-arrow";
				readonly MAGIC_WAND: "o-magic-wand";
				readonly MAIL_COUNTER: "o-mail-counter";
				readonly MAIL_FORWARD: "o-mail-forward";
				readonly MAIL_IN_PROGRESS: "o-mail-in-progress";
				readonly MAIL_OPEN: "o-mail-open";
				readonly MAIL_RETURN: "o-mail-return";
				readonly MAIL_SEND: "o-mail-send";
				readonly MAIL: "o-mail";
				readonly MAIN_TOOL: "o-main-tool";
				readonly MAP: "o-map";
				readonly MARKET: "o-market";
				readonly MAXIMIZE: "o-maximize";
				readonly MAXIMIZE_2: "o-maximize-2";
				readonly MAX: "o-max";
				readonly MEETING_POINT: "o-meeting-point";
				readonly MENTION: "o-mention";
				readonly MESSAGE: "o-message";
				readonly MESSAGES: "o-messages";
				readonly MESSENGER_META: "o-messenger-meta";
				readonly MESSENGER: "o-messenger";
				readonly MICROPHONE_OFF: "o-microphone-off";
				readonly MICROPHONE_ON: "o-microphone-on";
				readonly MINIMIZE: "o-minimize";
				readonly MINIMIZE_2: "o-minimize-2";
				readonly MOBILE_CONSTRUCTOR: "o-mobile-constructor";
				readonly MOBILE_SERVICE: "o-mobile-service";
				readonly MOBILE_STARS: "o-mobile-stars";
				readonly MOBILE: "o-mobile";
				readonly MODERATOR: "o-moderator";
				readonly MONEY: "o-money";
				readonly MOON: "o-moon";
				readonly MOVE_TO_CHECKLIST: "o-move-to-checklist";
				readonly MOVE_TO: "o-move-to";
				readonly MULTICHOICE_OFF: "o-multichoice-off";
				readonly MULTICHOICE_ON: "o-multichoice-on";
				readonly MUSIC: "o-music";
				readonly MY_DEALS: "o-my-deals";
				readonly MY_PLAN: "o-my-plan";
				readonly NEUTRAL: "o-neutral";
				readonly NEW_MESSAGE: "o-new-message";
				readonly NEWSFEED: "o-newsfeed";
				readonly NEXT: "o-next";
				readonly NO_WIFI: "o-no-wifi";
				readonly NON_FAVORITE: "o-non-favorite";
				readonly NOTE: "o-note";
				readonly NOTIFICATION_OFF: "o-notification-off";
				readonly NOTIFICATION_SETTINGS: "o-notification-settings";
				readonly NOTIFICATION_WITH_CROSS: "o-notification-with-cross";
				readonly NOTIFICATION: "o-notification";
				readonly NUMBERED_LIST: "o-numbered-list";
				readonly OBSERVER: "o-observer";
				readonly ONLINE_BOOKING: "o-online-booking";
				readonly OPEN_CHANNELS: "o-open-channels";
				readonly OPEN_CHANNELS_CROSS: "o-open-channels-cross";
				readonly OPEN_CHAT: "o-open-chat";
				readonly CHATS_WITH_CHECK: "o-chats-with-check";
				readonly REPLY: "o-reply";
				readonly PACKAGE: "o-package";
				readonly PALETTE: "o-palette";
				readonly PARTNER_NFC: "o-partner-nfc";
				readonly PATH: "o-path";
				readonly PAYMENT_TERMINAL: "o-payment-terminal";
				readonly PAYMENT: "o-payment";
				readonly PERSON_CHECKS: "o-person-checks";
				readonly PERSON_DESCENDING: "o-person-descending";
				readonly PERSON_SEARCH: "o-person-search";
				readonly PERSON_SETTINGS: "o-person-settings";
				readonly PERSON_SPEAK: "o-person-speak";
				readonly PERSON: "o-person";
				readonly PHONE_ADD: "o-phone-add";
				readonly PHONE_BROKEN: "o-phone-broken";
				readonly PHONE_DOWN: "o-phone-down";
				readonly PHONE_IN: "o-phone-in";
				readonly PHONE_OUT: "o-phone-out";
				readonly PHONE_UP: "o-phone-up";
				readonly PIN_LIST: "o-pin-list";
				readonly PIN: "o-pin";
				readonly PING: "o-ping";
				readonly PITCH_ZOOM: "o-pitch-zoom";
				readonly PLANNING: "o-planning";
				readonly POINT_LEFT: "o-point-left";
				readonly POINT_RIGHT: "o-point-right";
				readonly POWER: "o-power";
				readonly PRINTER: "o-printer";
				readonly PROCESSES: "o-processes";
				readonly PRODUCT: "o-product";
				readonly PROMPT_LIBRARY: "o-prompt-library";
				readonly PROMPT_VAR: "o-prompt-var";
				readonly PULSE: "o-pulse";
				readonly QR_CODE: "o-qr-code";
				readonly QUANTITY: "o-quantity";
				readonly QUESTION_L: "o-question-l";
				readonly QUESTION: "o-question";
				readonly QUOTE: "o-quote";
				readonly RECORD_VIDEO: "o-record-video";
				readonly REDO: "o-redo";
				readonly REFRESH: "o-refresh";
				readonly RELATED_TASKS: "o-related-tasks";
				readonly REMOVE_PERSON: "o-remove-person";
				readonly REPEAT_CYCLE: "o-repeat-cycle";
				readonly REPEAT_SALES: "o-repeat-sales";
				readonly REPEAT: "o-repeat";
				readonly RESUME: "o-resume";
				readonly ROBOT: "o-robot";
				readonly ROCKET: "o-rocket";
				readonly RUNNING_MAN: "o-running-man";
				readonly SAD: "o-sad";
				readonly SALE_TAG: "o-sale-tag";
				readonly SCREEN: "o-screen";
				readonly SCRUM: "o-scrum";
				readonly SEARCH: "o-search";
				readonly SEND: "o-send";
				readonly SENDED: "o-sended";
				readonly SERVICES: "o-services";
				readonly SET_COLUMNS: "o-set-columns";
				readonly SETTINGS: "o-settings";
				readonly SHARE_TASK: "o-share-task";
				readonly SHARE: "o-share";
				readonly SHIELD_ATTENTION: "o-shield-attention";
				readonly SHIELD_CHECKED: "o-shield-checked";
				readonly SHIELD: "o-shield";
				readonly SHOPPING_CART: "o-shopping-cart";
				readonly SHUFFLE: "o-shuffle";
				readonly SICK: "o-sick";
				readonly SIGMA_SUMM: "o-sigma-summ";
				readonly SIGN: "o-sign";
				readonly SMART_ACTIVITY: "o-smart-activity";
				readonly SMART_PROCESS: "o-smart-process";
				readonly SMILE: "o-smile";
				readonly SMS: "o-sms";
				readonly SORT_ACTIVITY: "o-sort-activity";
				readonly SORT_CALENDAR: "o-sort-calendar";
				readonly SOUND_OFF: "o-sound-off";
				readonly SOUND_ON: "o-sound-on";
				readonly SPEAKER: "o-speaker";
				readonly SPEED_0_5: "o-speed-0_5";
				readonly SPEED_0_7: "o-speed-0_7";
				readonly SPEED_1: "o-speed-1";
				readonly SPEED_1_2: "o-speed-1_2";
				readonly SPEED_1_5: "o-speed-1_5";
				readonly SPEED_1_7: "o-speed-1_7";
				readonly SPEED_2: "o-speed-2";
				readonly SPEED_METER: "o-speed-meter";
				readonly SPORT_MARATHON: "o-sport-marathon";
				readonly STAGE_MINUS: "o-stage-minus";
				readonly STAGE_PLUS: "o-stage-plus";
				readonly STAGE: "o-stage";
				readonly STAGES: "o-stages";
				readonly STOCK: "o-stock";
				readonly STOP_HAND_CROSSED: "o-stop-hand-crossed";
				readonly STOP_HAND: "o-stop-hand";
				readonly STORAGE: "o-storage";
				readonly STRESS: "o-stress";
				readonly STRIKETHROUGH: "o-strikethrough";
				readonly STRUCTURE_HORIZONTAL: "o-structure-horizontal";
				readonly STRUCTURE_VERTICAL: "o-structure-vertical";
				readonly SUBTASK: "o-subtask";
				readonly SUITCASE: "o-suitcase";
				readonly SUN: "o-sun";
				readonly SWITCH_CAMERA: "o-switch-camera";
				readonly SWITCHER: "o-switcher";
				readonly TABLET: "o-tablet";
				readonly TAG: "o-tag";
				readonly TARIFF_SCANER: "o-tariff-scaner";
				readonly TASK_LIST: "o-task-list";
				readonly TASK: "o-task";
				readonly TELEGRAM: "o-telegram";
				readonly TELEPHONY: "o-telephony";
				readonly TEXT: "o-text";
				readonly THEME: "o-theme";
				readonly THREAD_SINGLE: "o-thread-single";
				readonly THREAD: "o-thread";
				readonly TIMELINE: "o-timeline";
				readonly TIMER_DOT: "o-timer-dot";
				readonly TIMER: "o-timer";
				readonly TOPIC: "o-topic";
				readonly TRANSLATION: "o-translation";
				readonly TRASHCAN: "o-trashcan";
				readonly TREND_DOWN: "o-trend-down";
				readonly TREND_UP: "o-trend-up";
				readonly UNDERLINE: "o-underline";
				readonly UNDO: "o-undo";
				readonly UNLINK: "o-unlink";
				readonly UNPIN: "o-unpin";
				readonly UPLOAD_DOCUMENT: "o-upload-document";
				readonly UPLOAD_FILE: "o-upload-file";
				readonly UPLOAD: "o-upload";
				readonly USER_MASK: "o-user-mask";
				readonly VACATION: "o-vacation";
				readonly WALLET: "o-wallet";
				readonly WHATSAPP: "o-whatsapp";
				readonly WIFI: "o-wifi";
				readonly WINDOW_FLAG: "o-window-flag";
				readonly WINDOW_RING: "o-window-ring";
				readonly YANDEX_MAPS: "o-yandex-maps";
				readonly ZOOM_IN: "o-zoom-in";
				readonly ZOOM_OUT: "o-zoom-out";
				readonly ARROW_DOWN_L: "arrow-down-l";
				readonly ARROW_DOWN_M: "arrow-down-m";
				readonly ARROW_DOWN_S: "arrow-down-s";
				readonly ARROW_DOWN_XS: "arrow-down-xs";
				readonly ARROW_LEFT_L: "arrow-left-l";
				readonly ARROW_LEFT_M: "arrow-left-m";
				readonly ARROW_LEFT_S: "arrow-left-s";
				readonly ARROW_LEFT_XS: "arrow-left-xs";
				readonly ARROW_RIGHT_L: "arrow-right-l";
				readonly ARROW_RIGHT_M: "arrow-right-m";
				readonly ARROW_RIGHT_S: "arrow-right-s";
				readonly ARROW_RIGHT_XS: "arrow-right-xs";
				readonly ARROW_TOP_L: "arrow-top-l";
				readonly ARROW_TOP_M: "arrow-top-m";
				readonly ARROW_TOP_S: "arrow-top-s";
				readonly ARROW_TOP_XS: "arrow-top-xs";
				readonly BAN_L: "ban-l";
				readonly BAN_M: "ban-m";
				readonly BAN_S: "ban-s";
				readonly BAN_XS: "ban-xs";
				readonly CHECK_L: "check-l";
				readonly CHECK_M: "check-m";
				readonly CHECK_S: "check-s";
				readonly CHECK_XS: "check-xs";
				readonly CHEVRON_DOWN_L: "chevron-down-l";
				readonly CHEVRON_DOWN_M: "chevron-down-m";
				readonly CHEVRON_DOWN_S: "chevron-down-s";
				readonly CHEVRON_DOWN_XS: "chevron-down-xs";
				readonly CHEVRON_LEFT_L: "chevron-left-l";
				readonly CHEVRON_LEFT_M: "chevron-left-m";
				readonly CHEVRON_LEFT_S: "chevron-left-s";
				readonly CHEVRON_LEFT_XS: "chevron-left-xs";
				readonly CHEVRON_RIGHT_L: "chevron-right-l";
				readonly CHEVRON_RIGHT_M: "chevron-right-m";
				readonly CHEVRON_RIGHT_S: "chevron-right-s";
				readonly CHEVRON_RIGHT_XS: "chevron-right-xs";
				readonly CHEVRON_TOP_L: "chevron-top-l";
				readonly CHEVRON_TOP_M: "chevron-top-m";
				readonly CHEVRON_TOP_S: "chevron-top-s";
				readonly CHEVRON_TOP_XS: "chevron-top-xs";
				readonly COLLAPSE_L: "collapse-l";
				readonly COLLAPSE_M: "collapse-m";
				readonly COLLAPSE_S: "collapse-s";
				readonly COLLAPSE_XS: "collapse-xs";
				readonly CROSS_L: "cross-l";
				readonly CROSS_M: "cross-m";
				readonly CROSS_S: "cross-s";
				readonly CROSS_XS: "cross-xs";
				readonly DRAG_L: "drag-l";
				readonly DRAG_M: "drag-m";
				readonly DRAG_S: "drag-s";
				readonly DRAG_XS: "drag-xs";
				readonly EDIT_L: "edit-l";
				readonly EDIT_M: "edit-m";
				readonly EDIT_S: "edit-s";
				readonly EDIT_XS: "edit-xs";
				readonly EXCLAMATION_L: "exclamation-l";
				readonly EXCLAMATION_M: "exclamation-m";
				readonly EXCLAMATION_S: "exclamation-s";
				readonly EXCLAMATION_XS: "exclamation-xs";
				readonly EXCLAMATION_CIRCLE: "o-exclamation-circle";
				readonly EXPAND_L: "expand-l";
				readonly EXPAND_M: "expand-m";
				readonly EXPAND_S: "expand-s";
				readonly EXPAND_XS: "expand-xs";
				readonly FILTER_2_L: "filter-2-l";
				readonly FILTER_2_M: "filter-2-m";
				readonly FILTER_2_S: "filter-2-s";
				readonly FILTER_2_XS: "filter-2-xs";
				readonly GO_TO_L: "go-to-l";
				readonly GO_TO_M: "go-to-m";
				readonly GO_TO_S: "go-to-s";
				readonly GO_TO_XS: "go-to-xs";
				readonly LOCK_L: "lock-l";
				readonly LOCK_M: "lock-m";
				readonly LOCK_S: "lock-s";
				readonly LOCK_XS: "lock-xs";
				readonly LOCK_2: "lock-2";
				readonly MINUS_L: "minus-l";
				readonly MINUS_M: "minus-m";
				readonly MINUS_S: "minus-s";
				readonly MINUS_XS: "minus-xs";
				readonly MORE_L: "more-l";
				readonly MORE_M: "more-m";
				readonly MORE_S: "more-s";
				readonly MORE_XS: "more-xs";
				readonly PAUSE_L: "pause-l";
				readonly PAUSE_M: "pause-m";
				readonly PAUSE_S: "pause-s";
				readonly PAUSE_XS: "pause-xs";
				readonly PLAY_L: "play-l";
				readonly PLAY_M: "play-m";
				readonly PLAY_S: "play-s";
				readonly PLAY_XS: "play-xs";
				readonly PLUS_L: "plus-l";
				readonly PLUS_M: "plus-m";
				readonly PLUS_S: "plus-s";
				readonly PLUS_XS: "plus-xs";
				readonly STOP_L: "stop-l";
				readonly STOP_M: "stop-m";
				readonly STOP_S: "stop-s";
				readonly STOP_XS: "stop-xs";
				readonly UNLOCK_L: "unlock-l";
				readonly UNLOCK_M: "unlock-m";
				readonly UNLOCK_S: "unlock-s";
				readonly UNLOCK_XS: "unlock-xs";
				readonly SETTINGS_L: "settings-l";
				readonly SETTINGS_M: "settings-m";
				readonly SETTINGS_S: "settings-s";
				readonly SETTINGS_XS: "settings-xs";
				readonly AI_PROCESS: "ai-process";
				readonly AUTO_SELECTION: "auto-selection";
				readonly BUSINESS_PROCESS_MONEY: "business-process-money";
				readonly CALL_BACK: "call-back";
				readonly COLLAB_ADD: "collab-add";
				readonly CONTACT_DETAILS: "contact-details";
				readonly CONTRAST: "contrast";
				readonly CRM_FIELD_EXCEPT: "crm-field-except";
				readonly CRM_FIELD_LINKED: "crm-field-linked";
				readonly CRM_FIELD_SIMPLE: "crm-field-simple";
				readonly CUSTOMIZATION: "customization";
				readonly DDOS_ATTACK: "ddos-attack";
				readonly DELETE_EVENT: "delete-event";
				readonly DELIVERY_WITH_ITEM: "delivery-with-item";
				readonly DIGITS_24: "digits-24";
				readonly DOTS: "dots";
				readonly FEEDBACK_FORM: "feedback-form";
				readonly IP_ADDRESS: "ip-address";
				readonly IP_ADDRESS_CROSSED: "ip-address-crossed";
				readonly LETTER_SORT_DOWN: "letter-sort-down";
				readonly LETTER_SORT_UP: "letter-sort-up";
				readonly LIST_AI: "list-ai";
				readonly LOGO_ANDROID: "logo-android";
				readonly LOGO_APPLE: "logo-apple";
				readonly MULTI_PAGE_FORM: "multi-page-form";
				readonly NO_SCREENSHOT: "no-screenshot";
				readonly ONLINE_EVENTS: "online-events";
				readonly PAYMENT_AND_DELIVERY: "o-payment-and-delivery";
				readonly PERSONAL_FORM: "personal-form";
				readonly PRIVATE_MESSAGE: "private-message";
				readonly PROCESS: "process";
				readonly PROCESS_STOP: "process-stop";
				readonly PRODUCTS_CUBE: "products-cube";
				readonly PRODUCTS_PAYMENT: "products-payment";
				readonly PRODUCTS_PHOTO: "products-photo";
				readonly PRODUCTS_SHIRT: "products-shirt";
				readonly PRODUCTS_QUICK_CRM_FILL: "products-quick-crm-fill";
				readonly RECEIPT: "receipt";
				readonly RECEIPT_NOTE: "receipt-note";
				readonly RECORD_ON: "record-on";
				readonly REGISTRATION_ON_SITE: "registration-on-site";
				readonly SCREEN_PHONE: "screen-phone";
				readonly SERVER_SETTINGS: "server-settings";
				readonly SPEAKER_ADD: "speaker-add";
				readonly TEMPLATE_TASK: "template-task";
				readonly TEXT_FORMAT_BOTTOM: "text-format-bottom";
				readonly TEXT_FORMAT_CANCEL: "text-format-cancel";
				readonly TEXT_FORMAT_TOP: "text-format-top";
				readonly TEXT_FORMAT_TOP_LEFT: "text-format-top-left";
				readonly TEXT_FORMAT_TOP_RIGHT: "text-format-top-right";
				readonly TRAINEE: "trainee";
				readonly USER_PROFILE: "user-profile";
				readonly VERIFICATION: "verification";
				readonly VIRTUAL_SERVER: "virtual-server";
				readonly VIRTUAL_STORAGE: "virtual-storage";
				readonly VK_LEAD_FORM: "vk-lead-form";
				readonly WATERMARK: "watermark";
				readonly WIKI: "wiki";
				readonly POLL: "poll";
				readonly ACTION_REQUIRED: "action-required";
				readonly AI_INTERNET_SEARCH: "ai-internet-search";
				readonly AI_REFLECTION: "ai-reflection";
				readonly CONTACT_CENTER: "contact-center";
				readonly DELETE_PERSON: "delete-person";
				readonly DIGITS_123: "digits123";
				readonly LOCATION_PLUS: "o-location-plus";
				readonly TRANSCRIPTION: "transcription";
				readonly AUTO_CHECK_IN: "auto-check-in";
				readonly BROOM: "broom";
				readonly CHECK_DEFERRED: "check-deferred";
				readonly CHECK_IN_CANCEL: "check-in-cancel";
				readonly CHECK_IN_NEGATIVE: "check-in-negative";
				readonly COMPASS: "compass";
				readonly FACE_IDENT: "face-ident";
				readonly FINGERPRINT: "fingerprint";
				readonly GRAPHS_SETTINGS: "graphs-settings";
				readonly KEYBOARD: "o-keyboard";
				readonly MEDIA_MESSAGE: "media-message";
				readonly MOBILE_SELECTED: "mobile-selected";
				readonly NO_COMPASS: "no-compass";
				readonly PERSON_DETECT: "person-detect";
				readonly REPLY_ALL: "reply-all";
				readonly SCREEN_SELECTED: "screen-selected";
				readonly SCREEN_SHARE_PAUSE: "screen-share-pause";
				readonly SIGN_DEFAULT: "sign-default";
				readonly SIZE_W_L: "size-w-l";
				readonly STATISTICS_ARROW: "statistics-arrow";
				readonly STICKER: "sticker";
				readonly BROWSER: "browser";
				readonly MORE_VERTICAL_XS: "more-vertical-xs";
				readonly MORE_VERTICAL_S: "more-vertical-s";
				readonly MORE_VERTICAL_M: "more-vertical-m";
				readonly MORE_VERTICAL_L: "more-vertical-l";
				readonly DATABASE: "o-database";
				readonly CLIENT_CHAT: "o-client-chat";
				readonly LEGAL_PROCESSES: "o-legal-processes";
				readonly MARKETING: "o-marketing";
				readonly ROLES_LIBRARY: "o-roles-library";
				readonly AI_ROBOT: "o-ai-robot";
				readonly CONDITION: "o-condition";
				readonly DATA_READING: "o-data-reading";
				readonly FRAME_CREATE: "o-frame-create";
				readonly MCP: "o-mcp";
				readonly MCP_LETTERS: "o-mcp-letters";
				readonly MERGE: "o-merge";
				readonly STICKER_SMILE: "o-sticker-smile";
				readonly CLIENT_LETTER: "o-client-letter";
				readonly CONNECTION: "o-connection";
				readonly COPIED: "o-copied";
				readonly CRM_ONLINE_STORE: "o-crm-online-store";
				readonly CRM_PAYMENT_AND_DELIVERY: "o-crm-payment-and-delivery";
				readonly LIGHTNING_PLUS: "o-lightning-plus";
				readonly UNC_1: "o-unc-1";
				readonly DOCUMENT_SIGN: "o-document-sign";
				readonly BLACK_LIST: "o-black-list";
				readonly IMPORTANT_TASK: "o-important-task";
				readonly ADD_DATABASE: "o-add-database";
				readonly BANK_CARD: "o-bank-card";
				readonly CIRCLECHECK_FORWARD: "o-circlecheck-forward";
				readonly CROWN_1: "o-crown-1";
				readonly DIAL_10: "o-dial-10";
				readonly DIAL_20: "o-dial-20";
				readonly DOCUMENT_LINK: "o-document-link";
				readonly DOCUMENT_PRINT: "o-document-print";
				readonly LIST_AI_2: "o-list-ai-2";
				readonly PARTS_RECORD: "o-parts-record";
				readonly PARTS_RECORD_PLAY: "o-parts-record-play";
				readonly PARTS_RECORD_STOP: "o-parts-record-stop";
				readonly PLANNING_2: "o-planning-2";
				readonly SEEN_ITEMS: "o-seen-items";
				readonly SHOP_ORDER: "o-shop-order";
				readonly SSO: "o-sso";
				readonly TABLE: "o-table";
				readonly TASK_FIRE: "o-task-fire";
				readonly UNIVERSAL_ACCESS: "o-universal-access";
				readonly VISITED_ITEMS: "o-visited-items";
				readonly WEBHOOK: "o-webhook";
				readonly TEXT_FORMAT_RESET: "o-text-format-reset";
				readonly SPOILER: "o-spoiler";
				readonly OPEN_NEW: "o-open-new";
				readonly LIST_VIEWER: "o-list-viewer";
				readonly VIDEO_RECORD_2: "o-video-record-2";
				readonly THREE_PERSONS_CHECK: "o-three-persons-check";
				readonly PACKAGE_RECEIVE: "o-package-receive";
				readonly PACKAGE_CANCEL: "o-package-cancel";
				readonly LOWER_LEFT_ARROW: "o-lower-left-arrow";
				readonly MAIL_PLUS: "o-mail-plus";
				readonly MESSAGES_MULTI: "o-messages-multi";
				readonly CRM_FORM: "o-crm-form";
				readonly BITRIX_GPT: "bitrix-gpt";
				readonly RECENT_ITEMS: "o-recent-items";
				readonly SET_KANBAN: "o-set-kanban";
				readonly TEMPLATE_PLUS: "o-template-plus";
				readonly O_TEMPLATE_TASK: "o-template-task";
				readonly COOKIES: "o-cookies";
				readonly PAGES: "o-pages";
				readonly VIBECODE_CATALOG: "o-vibecode-catalog";
				readonly VIBE_BLACKHOLE: "o-vibe-blackhole";
				readonly COMMANDS: "o-commands";
				readonly FILE_WITH_CALENDAR: "o-file-with-calendar";
				readonly FILE_WITH_CROWN: "o-file-with-crown";
				readonly FILE_WITH_PERSON: "o-file-with-person";
				readonly NO_CLOUD_SYNC: "o-no-cloud-sync";
				readonly A_LETTER_SORT_DOWN: "o-a-letter-sort-down";
				readonly A_LETTER_SORT_UP: "o-a-letter-sort-up";
				readonly ADD_TO_CHAT: "o-add-to-chat";
				readonly AI_PROJECTS: "o-ai-projects";
				readonly AI_PROJECTS_2: "o-ai-projects-2";
				readonly AI_STARS_QUESTION_2: "o-ai-stars-question-2";
				readonly AI_TWO_STARS: "o-ai-two-stars";
				readonly ALIGN_IMAGE_CENTER: "o-align-image-center";
				readonly ALIGN_IMAGE_LEFT: "o-align-image-left";
				readonly ALIGN_IMAGE_RIGHT: "o-align-image-right";
				readonly BACK: "o-back";
				readonly BALL_ONE: "o-ball-one";
				readonly BEER: "o-beer";
				readonly BITRIX_GPT_ROUND: "o-bitrix-gpt-round";
				readonly BLOCK_INSERTION: "o-block-insertion";
				readonly BOOK_OPEN: "o-book-open";
				readonly BOTTOM_TOP_COLLAPSE_L: "o-bottom-top-collapse-l";
				readonly BOTTOM_TOP_COLLAPSE_M: "o-bottom-top-collapse-m";
				readonly BOTTOM_TOP_COLLAPSE_S: "o-bottom-top-collapse-s";
				readonly BOTTOM_TOP_COLLAPSE_XS: "o-bottom-top-collapse-xs";
				readonly BRANCH_NETWORK: "o-branch-network";
				readonly CAKE_CELEBRATING: "o-cake-celebrating";
				readonly CHANGE_PLACES: "o-change-places";
				readonly CLAW: "o-claw";
				readonly CLOUD_SYNC_CROSS: "o-cloud-sync-cross";
				readonly COLLECTION: "o-collection";
				readonly COLUMNS_SIDEBAR_PENDING_LEFT: "o-columns-sidebar-pending-left";
				readonly COMPANY_PLUS: "o-company-plus";
				readonly COMPANY_SEND: "o-company-send";
				readonly CONTACT_SEND: "o-contact-send";
				readonly COPY_LINK: "o-copy-link";
				readonly CORE: "o-core";
				readonly CRM_OPTIONAL_ACCEPTED: "o-crm-optional-accepted";
				readonly CRM_OPTIONAL_NOT_ACCEPTED: "o-crm-optional-not-accepted";
				readonly CRM_REQUIRED_CONSENT: "o-crm-required-consent";
				readonly CROWN_FORWARD: "o-crown-forward";
				readonly CUP_WINNER: "o-cup-winner";
				readonly DEEP_SEARCH_AI: "o-deep-search-ai";
				readonly DESKTOP_MACOS: "o-desktop-macos";
				readonly DESKTOP_WINDOWS: "o-desktop-windows";
				readonly DISCOUNT: "o-discount";
				readonly DO_NOT_USE_CAPTCHA: "o-do-not-use-captcha";
				readonly EMPLOYEE: "o-employee";
				readonly EXCEL: "o-excel";
				readonly EXPORT: "o-export";
				readonly FILL_OUT_AGAIN: "o-fill-out-again";
				readonly FLOWER: "o-flower";
				readonly FOLDERS: "o-folders";
				readonly FUNCTION: "o-function";
				readonly GALAXY: "o-galaxy";
				readonly GALAXY_SERVER: "o-galaxy-server";
				readonly GRAPHS_LINK: "o-graphs-link";
				readonly HANDSHAKE_SEND: "o-handshake-send";
				readonly HEADLINES: "o-headlines";
				readonly HEADLINES_H1: "o-headlines-h1";
				readonly HEADLINES_H2: "o-headlines-h2";
				readonly HEADLINES_H3: "o-headlines-h3";
				readonly HEADLINES_H4: "o-headlines-h4";
				readonly HEADLINES_H5: "o-headlines-h5";
				readonly HIDE_1: "o-hide-1";
				readonly HIDE_2: "o-hide-2";
				readonly IMAGE_SMALL: "o-image-small";
				readonly IMPORT: "o-import";
				readonly LEAD_SEND: "o-lead-send";
				readonly LIBRARY_BASE: "o-library-base";
				readonly LINK_UPDATE: "o-link-update";
				readonly LIST_TASKS_ADD: "o-list-tasks-add";
				readonly LOGIN_HISTORY: "o-login-history";
				readonly MARTINI_GLASS: "o-martini-glass";
				readonly MESSAGE_TO: "o-message-to";
				readonly MESSENGER_SEND: "o-messenger-send";
				readonly MICROPHONE_AI: "o-microphone-ai";
				readonly MICROPHONE_SOUNDS_AI: "o-microphone-sounds-ai";
				readonly MOBILE_FILL: "o-mobile-fill";
				readonly MONEY_PRIZE: "o-money-prize";
				readonly MY_DEALS_SEND: "o-my-deals-send";
				readonly ONLINE_BANK: "o-online-bank";
				readonly OPEN_SEQUENCE: "o-open-sequence";
				readonly OUTLINE_ICON_BUSINESS_PROCESS_PROGRESS: "o-outline-icon-business-process-progress";
				readonly PERSON_MENTION: "o-person-mention";
				readonly PERSON_OFFICE: "o-person-office";
				readonly PLAY_WAVES: "o-play-waves";
				readonly PLUG_LEFT: "o-plug-left";
				readonly PLUG_RIGHT: "o-plug-right";
				readonly PREVIOUS: "o-previous";
				readonly RADIANT: "o-radiant";
				readonly RECENT_CARDS: "o-recent-cards";
				readonly RECENT_CHATS: "o-recent-chats";
				readonly RECORD_VIDEO_AI: "o-record-video-ai";
				readonly REDIRECT: "o-redirect";
				readonly REVEAL_1: "o-reveal-1";
				readonly REVEAL_2: "o-reveal-2";
				readonly SAVE_TEMPLATE: "o-save-template";
				readonly SAVE_TEMPLATE_PLUS: "o-save-template-plus";
				readonly SCREEN_NO_SHARE: "o-screen-no-share";
				readonly SCREEN_SHARE: "o-screen-share";
				readonly SEARCH_AND_RAG: "o-search-and-rag";
				readonly SEND_VIA_BITRIX: "o-send-via-bitrix";
				readonly SERVICE: "o-service";
				readonly SIGNAL: "o-signal";
				readonly SLASH: "o-slash";
				readonly START_EDUCATION: "o-start-education";
				readonly STRESS_NO: "o-stress-no";
				readonly SUBSCRIPT: "o-subscript";
				readonly SUBSCRIPTION: "o-subscription";
				readonly SUPERSCRIPT: "o-superscript";
				readonly SWITCH_DEVICE: "o-switch-device";
				readonly TARIFF: "o-tariff";
				readonly TEAMS: "o-teams";
				readonly THREADS: "o-threads";
				readonly THREE_SQUARES: "o-three-squares";
				readonly TOP_BOTTOM_EXPAND_L: "o-top-bottom-expand-l";
				readonly TOP_BOTTOM_EXPAND_M: "o-top-bottom-expand-m";
				readonly TOP_BOTTOM_EXPAND_S: "o-top-bottom-expand-s";
				readonly TOP_BOTTOM_EXPAND_XS: "o-top-bottom-expand-xs";
				readonly TRASHCAN_TIMER: "o-trashcan-timer";
				readonly VIBE_PLUS: "o-vibe-plus";
				readonly VIBECODE: "o-vibecode";
				readonly VIDEO_RECORD: "o-video-record";
				readonly VIDEO_RECORD_3: "o-video-record-3";
				readonly VIDEO_RECORD_4: "o-video-record-4";
				readonly VIDEO_RECORD_5: "o-video-record-5";
				readonly VOICE_TO_MESSAGE: "o-voice-to-message";
				readonly BI_EDIT: "o-bi-edit";
				readonly BUSINESS_PROCESS_AI: "o-business-process-ai";
				readonly CAT: "o-cat";
				readonly CODE_DOTS: "o-code-dots";
				readonly COWORK_CODE: "o-cowork-code";
				readonly CRM_ANALYTICS: "o-crm-analytics";
				readonly IMAGE_AI: "o-image-ai";
				readonly MANEKI_NEKO: "o-maneki-neko";
				readonly MIC_SCRIPT: "o-mic-script";
				readonly NODE_POOL: "o-node-pool";
				readonly PERSONAL_DATA_CONSENT: "o-personal-data-consent";
				readonly PIN_YOURSELF: "o-pin-yourself";
				readonly SEGMENT_SALES: "o-segment-sales";
				readonly SEGMENT_SALES_AI: "o-segment-sales-ai";
				readonly TEXT_FORMATTING: "o-text-formatting";
				readonly UNPIN_YOURSELF: "o-unpin-yourself";
				readonly VOICE_TO_MESSAGE_AI: "o-voice-to-message-ai";
			}>;
			AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
			ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
		}, {}, {}, {
			collapse(): void;
			upsertQueue: (mapped: import("disk.docked-uploader.internal.model").MappedQueue) => void;
			reindexQueueItems: (queueId: string, previousItemIds: string[], itemIds: string[]) => void;
			noteSessionQueue: (queueId: string) => void;
			refreshSession: () => void;
			setBizProcQueueState: (waitingQueueIds: string[], activeQueueIds: string[]) => void;
			upsertItem: (item: BX.Disk.DockedUploaderInternal.ItemView) => void;
			applyItem: (item: BX.Disk.DockedUploaderInternal.ItemView) => void;
			syncAggregates: (previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView) => void;
			relinkParent: (previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView) => void;
			shiftAggregates: (itemId: string, uploadedDelta: number, totalDelta: number) => void;
			noteItemStatusChange: (itemId: string) => void;
			noteQueueStatusChange: (queueId: string) => void;
			bumpStatusRevision: () => void;
			takeStatusChanges: () => import("disk.docked-uploader.internal.model").StatusChanges;
			applyQueueStatus: (queueId: string, status: string, displayStatus?: string | null) => void;
			applyQueueActions: (queueId: string, actions: Array<string>) => void;
			applyQueueQuota: (queueId: string, quota: import("disk.docked-uploader.internal.model").QueueQuota) => void;
			applyQueueChange: (change: import("disk.docked-uploader.internal.model").QueueChange) => void;
			removeQueue: (queueId: string) => void;
			setItemProgress: (itemId: string, bytesSent: number) => void;
			setItemFile: (itemId: string, file: File | null) => void;
			setItemStorage: (itemId: string, storageId: number | null) => void;
			setItemTargetFolder: (itemId: string, targetFolderId: number) => void;
			setItemWaitingForNetwork: (itemId: string, waiting: boolean) => void;
			setItemWaitingForTransfer: (itemId: string, waiting: boolean) => void;
			setAnalyzingFolders: (names: string[]) => void;
			setCollapsed: (collapsed: boolean) => void;
			expandForPick: () => void;
			setContext: (context: import("disk.docked-uploader.internal.model").WidgetContext) => void;
			setSurface: (surface: import("disk.docked-uploader.internal.model").WidgetSurface) => void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<{}> & Readonly<{
			onClose?: ((...args: any[]) => any) | undefined;
		}>, {}, {}, {
			UiButton: import("ui.vue3").BitrixVueComponentProps | {
				button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
			};
			HeadlineSm: {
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		OverallProgress: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
				required: true;
			};
			wordingInStrip: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {}, {
			percent(): number;
			hasAlertFill(): boolean;
			hasAlertText(): boolean;
			isMoving(): boolean;
			isIndeterminate(): boolean;
			trackClass(): string;
			fillClass(): string;
			statusClass(): string;
			percentText(): string;
			onFillClip(): Record<string, string>;
			volumeText(): string;
			isWordingInStrip(): boolean;
			remainingText(): string;
			statusText(): string;
			overallProgress: () => ByteProgress;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.Component.OverallView>;
				required: true;
			};
			wordingInStrip: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			wordingInStrip: boolean;
		}, {}, {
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
		IssueStack: BX.Vue3.DefineComponent<{}, {}, {}, {
			issues(): BX.Disk.DockedUploaderInternal.QueueIssue[];
			blocks(): {
				key: string;
				kind: string;
				issues: BX.Disk.DockedUploaderInternal.QueueIssue[];
			}[];
			activeBlock(): {
				key: string;
				kind: string;
				issues: BX.Disk.DockedUploaderInternal.QueueIssue[];
			} | null;
			active(): BX.Disk.DockedUploaderInternal.QueueIssue | null;
			activeQueues(): BX.Disk.DockedUploaderInternal.QueueView[];
			queueChips(): IssueCardQueueChip[];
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
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("collectBizProc" | "changeBizProc")[], "collectBizProc" | "changeBizProc", BX.Vue3.PublicProps, Readonly<{}> & Readonly<{
			onCollectBizProc?: ((...args: any[]) => any) | undefined;
			onChangeBizProc?: ((...args: any[]) => any) | undefined;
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
					type: BX.Vue3.PropType<IssueCardQueueChip[]>;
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
				AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
				ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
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
					type: BX.Vue3.PropType<IssueCardQueueChip[]>;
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
				meta: string;
				queues: BX.Disk.DockedUploaderInternal.QueueView[];
				queueChips: IssueCardQueueChip[];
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
					overflow: {
						observer: ResizeObserver | null;
						observedHost: HTMLElement | null;
						width: number;
						visibleCount: number;
						more: BX.Disk.DockedUploaderInternal.Component.Chip | null;
						popup: BX.Disk.DockedUploaderInternal.Component.Popup | null;
						closeTimer: ReturnType<typeof setTimeout> | null;
					};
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
				UiButton: import("ui.vue3").BitrixVueComponentProps | {
					button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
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
			BizProcBanner: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				errors: {
					type: BX.Vue3.PropType<import("disk.docked-uploader.internal.infrastructure.service.bizproc-service").BizProcValidationError[]>;
					default: () => never[];
				};
				mode: {
					type: BX.Vue3.PropType<"fill" | "change">;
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
			}>, {
				AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
				ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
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
					type: BX.Vue3.PropType<import("disk.docked-uploader.internal.infrastructure.service.bizproc-service").BizProcValidationError[]>;
					default: () => never[];
				};
				mode: {
					type: BX.Vue3.PropType<"fill" | "change">;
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
			}>> & Readonly<{
				onChange?: ((...args: any[]) => any) | undefined;
				onCollect?: ((...args: any[]) => any) | undefined;
			}>, {
				meta: string;
				errors: import("disk.docked-uploader.internal.infrastructure.service.bizproc-service").BizProcValidationError[];
				mode: "fill" | "change";
				queueChips: IssueCardQueueChip[];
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
					overflow: {
						observer: ResizeObserver | null;
						observedHost: HTMLElement | null;
						width: number;
						visibleCount: number;
						more: BX.Disk.DockedUploaderInternal.Component.Chip | null;
						popup: BX.Disk.DockedUploaderInternal.Component.Popup | null;
						closeTimer: ReturnType<typeof setTimeout> | null;
					};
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
				UiButton: import("ui.vue3").BitrixVueComponentProps | {
					button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		QueuePanel: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			queues: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView[]>;
				default: () => never[];
			};
		}>, {}, {
			visibleCount: number;
			released: {
				start: number;
				groupsHeight: number;
				rowsHeight: number;
				offset: number;
				itemId: string;
			}[];
			collapsedQueueIds: string[];
		}, {
			groups(): {
				key: string;
				queue: BX.Disk.DockedUploaderInternal.QueueView | null;
				caption: string;
				collapsed: boolean | null;
				rows: BX.Disk.DockedUploaderInternal.ItemView[];
				startIndex: number;
				firstRow: number;
				releasedHeight: number;
				size: number;
			}[];
			totalRows(): number;
			canLoadMore(): boolean;
			releasedCount(): number;
			releasedLevel(): {
				start: number;
				groupsHeight: number;
				rowsHeight: number;
				offset: number;
				itemId: string;
			} | null;
			firstKeptItemId(): string | null;
			visibleGroups(): {
				key: string;
				queue: BX.Disk.DockedUploaderInternal.QueueView | null;
				caption: string;
				collapsed: boolean | null;
				rows: BX.Disk.DockedUploaderInternal.ItemView[];
				startIndex: number;
				firstRow: number;
				releasedHeight: number;
				size: number;
			}[];
			analyzingRows: () => BX.Disk.DockedUploaderInternal.ItemView[];
			getTopLevelItems: () => (queueId: string) => BX.Disk.DockedUploaderInternal.ItemView[];
			queuesNeedingBizProcParams: () => Set<string>;
			queuesWaitingForBizProcParams: () => Set<string>;
		}, {
			groupTestId(group: {
				key: string;
				queue: BX.Disk.DockedUploaderInternal.QueueView | null;
				caption: string;
				collapsed: boolean | null;
				rows: BX.Disk.DockedUploaderInternal.ItemView[];
				startIndex: number;
				firstRow: number;
				releasedHeight: number;
				size: number;
			}): string;
			awaitsBizProcParams(queue: BX.Disk.DockedUploaderInternal.QueueView): boolean;
			listLabel(group: {
				key: string;
				queue: BX.Disk.DockedUploaderInternal.QueueView | null;
				caption: string;
				collapsed: boolean | null;
				rows: BX.Disk.DockedUploaderInternal.ItemView[];
				startIndex: number;
				firstRow: number;
				releasedHeight: number;
				size: number;
			}): string | null;
			toggleRows(queueId: string): void;
			rebaseReleased(): void;
			focusedSpan(): {
				first: number;
				last: number;
			} | null;
			focusBoundAbove(limit: number): number;
			focusBoundBelow(limit: number): number;
			letFocusGo(container: HTMLElement, first: number, last: number): void;
			itemIdAt(index: number): string;
			rowElement(index: number): HTMLElement | null;
			contentOffset(element: Element): number;
			changeReleased(released: {
				start: number;
				groupsHeight: number;
				rowsHeight: number;
				offset: number;
				itemId: string;
			}[], anchor: HTMLElement | null): void;
			releaseAbove(container: HTMLElement): void;
			keptLevels(container: HTMLElement): number;
			stepOffset(index: number): number | null;
			releaseBelow(container: HTMLElement, keptLevels: number): void;
			handleScroll(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("action" | "cancelQueue" | "cancelPending")[], "action" | "cancelQueue" | "cancelPending", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			queues: {
				type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView[]>;
				default: () => never[];
			};
		}>> & Readonly<{
			onAction?: ((...args: any[]) => any) | undefined;
			onCancelQueue?: ((...args: any[]) => any) | undefined;
			onCancelPending?: ((...args: any[]) => any) | undefined;
		}>, {
			queues: BX.Disk.DockedUploaderInternal.QueueView[];
		}, {}, {
			QueueRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.ItemView>;
					required: true;
				};
				index: {
					type: NumberConstructor;
					default: number;
				};
			}>, {
				Outline: Readonly<{
					readonly DOUBLE_GIS: "o-double-gis";
					readonly THREE_PERSONS: "o-three-persons";
					readonly A_LETTER: "o-a-letter";
					readonly ACHIEVEMENT: "o-achievement";
					readonly ACTIVITY: "o-activity";
					readonly ADD_CHAT: "o-add-chat";
					readonly ADD_EVENT: "o-add-event";
					readonly ADD_FUNNEL: "o-add-funnel";
					readonly ADD_PERSON: "o-add-person";
					readonly ADD_PRODUCT: "o-add-product";
					readonly ADD_TIMELINE: "o-add-timeline";
					readonly AI_STARS_QUESTION: "o-ai-stars-question";
					readonly AI_STARS: "o-ai-stars";
					readonly ALARM: "o-alarm";
					readonly ALERT_ACCENT: "o-alert-accent";
					readonly ALERT: "o-alert";
					readonly ALIGN_CENTER: "o-align-center";
					readonly ALIGN_JUSTIFY: "o-align-justify";
					readonly ALIGN_LEFT: "o-align-left";
					readonly ALIGN_RIGHT: "o-align-right";
					readonly APPS: "o-apps";
					readonly ATTACH_2: "o-attach-2";
					readonly ATTACH: "o-attach";
					readonly AUTOFILL: "o-autofill";
					readonly BACK_10: "o-back-10";
					readonly BACK_15: "o-back-15";
					readonly BARCODE: "o-barcode";
					readonly BATTERY_1_STICK: "o-battery-1-stick";
					readonly BATTERY_2_STICKS: "o-battery-2-sticks";
					readonly BATTERY_NO_CHARGE: "o-battery-no-charge";
					readonly BLUETOOTH: "o-bluetooth";
					readonly BOARD: "o-board";
					readonly BOLD: "o-bold";
					readonly BOOKMARK_2: "o-bookmark-2";
					readonly BOOKMARK: "o-bookmark";
					readonly BOTTLENECK: "o-bottleneck";
					readonly BOTTOM_MENU: "o-bottom-menu";
					readonly BOX_WITH_LID: "o-box-with-lid";
					readonly BOX: "o-box";
					readonly BUG: "o-bug";
					readonly BULLETED_LIST: "o-bulleted-list";
					readonly BUSINES_PROCESS_STAGES: "o-busines-process-stages";
					readonly BUSINESS_PROCESS_PROGRESS: "o-business-process-progress";
					readonly BUSINESS_PROCESS: "o-business-process";
					readonly CALENDAR_EMPTY: "o-calendar-empty";
					readonly CALENDAR_SHARE: "o-calendar-share";
					readonly CALENDAR_WITH_CHECKS: "o-calendar-with-checks";
					readonly CALENDAR_WITH_SLOTS: "o-calendar-with-slots";
					readonly CALENDAR: "o-calendar";
					readonly CAMERA_OFF: "o-camera-off";
					readonly CAMERA: "o-camera";
					readonly CARD: "o-card";
					readonly CASH_TERMINAL: "o-cash-terminal";
					readonly CHANGE_FUNNEL: "o-change-funnel";
					readonly CHANGE_ORDER_2: "o-change-order-2";
					readonly CHANGE_ORDER: "o-change-order";
					readonly CHAT_LIST: "o-chat-list";
					readonly CHATS: "o-chats";
					readonly CHECK_LIST: "o-check-list";
					readonly CIRCLE_CHECK: "o-circle-check";
					readonly CIRCLE_CROSS: "o-circle-cross";
					readonly CIRCLE_MINUS: "o-circle-minus";
					readonly CIRCLE_MORE: "o-circle-more";
					readonly CIRCLE_PLUS: "o-circle-plus";
					readonly CLOCK_BACK: "o-clock-back";
					readonly CLOCK: "o-clock";
					readonly CLOSE_CHAT: "o-close-chat";
					readonly CLOUD_DOWNLOAD: "o-cloud-download";
					readonly CLOUD_SYNC: "o-cloud-sync";
					readonly CLOUD_TIME: "o-cloud-time";
					readonly CLOUD_WITH_CHECK: "o-cloud-with-check";
					readonly CLOUD: "o-cloud";
					readonly COLLAB: "o-collab";
					readonly COLLABORATION: "o-collaboration";
					readonly COLUMNS_SIDEBAR_PENDING: "o-columns-sidebar-pending";
					readonly COLUMNS: "o-columns";
					readonly COMPANY: "o-company";
					readonly COMPLETE_TASK_LIST: "o-complete-task-list";
					readonly CONTACT: "o-contact";
					readonly COPILOT: "o-copilot";
					readonly COPY: "o-copy";
					readonly CREATE_CHAT: "o-create-chat";
					readonly CREATE_FILE: "o-create-file";
					readonly CRM_LETTERS: "o-crm-letters";
					readonly CRM: "o-crm";
					readonly CROSSED_EYE: "o-crossed-eye";
					readonly CROWN: "o-crown";
					readonly CURSOR_CLICK: "o-cursor-click";
					readonly CURSORS_STRIKE: "o-cursors-strike";
					readonly DAY_OFF: "o-day-off";
					readonly DELAY: "o-delay";
					readonly DELEGATE: "o-delegate";
					readonly DELIVERY: "o-delivery";
					readonly DEMONSTRATION_ON: "o-demonstration-on";
					readonly DEPARTMENT: "o-department";
					readonly DESIGN: "o-design";
					readonly DEVELOPER_RESOURCES: "o-developer-resources";
					readonly DEVICE_ROTATE: "o-device-rotate";
					readonly DISK_SHARED: "o-disk-shared";
					readonly DISLIKE: "o-dislike";
					readonly DISTRIBUTION: "o-distribution";
					readonly DOCUMENT_UPDATE: "o-document-update";
					readonly DOUBLE_CHECK: "o-double-check";
					readonly DOWNLOAD: "o-download";
					readonly DUPLICATE: "o-duplicate";
					readonly EARTH_WITH_CHECK: "o-earth-with-check";
					readonly EARTH_WITH_CLOCK: "o-earth-with-clock";
					readonly EARTH_WITH_CROSS: "o-earth-with-cross";
					readonly EARTH_WITH_STOP: "o-earth-with-stop";
					readonly EARTH_WITH_TREE: "o-earth-with-tree";
					readonly EARTH: "o-earth";
					readonly EMPTY_BATTERY: "o-empty-battery";
					readonly EMPTY_MESSAGE: "o-empty-message";
					readonly ENTERPRISE: "o-enterprise";
					readonly EXPERT_MODE: "o-expert-mode";
					readonly FAVORITE: "o-favorite";
					readonly FEEDBACK: "o-feedback";
					readonly FILE_WITH_CHECK_2: "o-file-with-check-2";
					readonly FILE_WITH_CHECK: "o-file-with-check";
					readonly FILE_WITH_CLOCK: "o-file-with-clock";
					readonly FILE_SETTINGS: "o-file-settings";
					readonly FILE: "o-file";
					readonly FILTER_2_LINES: "o-filter-2-lines";
					readonly FILTER_FUNNEL: "o-filter-funnel";
					readonly FILTER: "o-filter";
					readonly FIND_FILTERS: "o-find-filters";
					readonly FIRE: "o-fire";
					readonly FIRE_SOLID: "o-fire-solid";
					readonly FLAG_WITH_CROSS: "o-flag-with-cross";
					readonly FLAG: "o-flag";
					readonly FOLDER_24: "o-folder-24";
					readonly FOLDER_PLUS: "o-folder-plus";
					readonly FOLDER_SUCCESS: "o-folder-success";
					readonly FOLDER_WITH_CARD: "o-folder-with-card";
					readonly FOLDER: "o-folder";
					readonly FORM: "o-form";
					readonly FORWARD_10: "o-forward-10";
					readonly FORWARD_15: "o-forward-15";
					readonly FORWARD: "o-forward";
					readonly FREELANCE: "o-freelance";
					readonly FULL_BATTERY: "o-full-battery";
					readonly GIFT: "o-gift";
					readonly GLASSES: "o-glasses";
					readonly GLOBE_EXTRANET: "o-globe-extranet";
					readonly GO_TO_MESSAGE: "o-go-to-message";
					readonly GOOGLE_MAPS: "o-google-maps";
					readonly GRADUATION_CAP: "o-graduation-cap";
					readonly GRAPHS_DIAGRAM: "o-graphs-diagram";
					readonly GROUP: "o-group";
					readonly HAMBURGER_MENU: "o-hamburger-menu";
					readonly HANDSHAKE: "o-handshake";
					readonly HEADSET: "o-headset";
					readonly HEART: "o-heart";
					readonly HIGH_TEMPERATURE: "o-high-temperature";
					readonly HOME_STAR: "o-home-star";
					readonly HOME: "o-home";
					readonly HOURGLASS: "o-hourglass";
					readonly IDEA_LAMP: "o-idea-lamp";
					readonly IMAGE: "o-image";
					readonly IMAGE_PLUS: "o-image-plus";
					readonly INFO_CIRCLE: "o-info-circle";
					readonly INTERVAL: "o-interval";
					readonly INTRANET: "o-intranet";
					readonly INVENTORY_MANAGEMENT: "o-inventory-management";
					readonly INVOICE: "o-invoice";
					readonly ISSUE_INVOICE: "o-issue-invoice";
					readonly ITALIC: "o-italic";
					readonly KANBAN: "o-kanban";
					readonly KEY: "o-key";
					readonly KNOWLEDGE_BASE: "o-knowledge-base";
					readonly LAYERS: "o-layers";
					readonly LEAD: "o-lead";
					readonly LEFT_RIGHT: "o-left-right";
					readonly LIKE: "o-like";
					readonly LINK_SETTINGS: "o-link-settings";
					readonly LINK: "o-link";
					readonly LINKS_LIST: "o-links-list";
					readonly LOCATION_TIME: "o-location-time";
					readonly LOCATION: "o-location";
					readonly LOG_IN: "o-log-in";
					readonly LOG_OUT: "o-log-out";
					readonly LOWER_RIGHT_ARROW: "o-lower-right-arrow";
					readonly MAGIC_WAND: "o-magic-wand";
					readonly MAIL_COUNTER: "o-mail-counter";
					readonly MAIL_FORWARD: "o-mail-forward";
					readonly MAIL_IN_PROGRESS: "o-mail-in-progress";
					readonly MAIL_OPEN: "o-mail-open";
					readonly MAIL_RETURN: "o-mail-return";
					readonly MAIL_SEND: "o-mail-send";
					readonly MAIL: "o-mail";
					readonly MAIN_TOOL: "o-main-tool";
					readonly MAP: "o-map";
					readonly MARKET: "o-market";
					readonly MAXIMIZE: "o-maximize";
					readonly MAXIMIZE_2: "o-maximize-2";
					readonly MAX: "o-max";
					readonly MEETING_POINT: "o-meeting-point";
					readonly MENTION: "o-mention";
					readonly MESSAGE: "o-message";
					readonly MESSAGES: "o-messages";
					readonly MESSENGER_META: "o-messenger-meta";
					readonly MESSENGER: "o-messenger";
					readonly MICROPHONE_OFF: "o-microphone-off";
					readonly MICROPHONE_ON: "o-microphone-on";
					readonly MINIMIZE: "o-minimize";
					readonly MINIMIZE_2: "o-minimize-2";
					readonly MOBILE_CONSTRUCTOR: "o-mobile-constructor";
					readonly MOBILE_SERVICE: "o-mobile-service";
					readonly MOBILE_STARS: "o-mobile-stars";
					readonly MOBILE: "o-mobile";
					readonly MODERATOR: "o-moderator";
					readonly MONEY: "o-money";
					readonly MOON: "o-moon";
					readonly MOVE_TO_CHECKLIST: "o-move-to-checklist";
					readonly MOVE_TO: "o-move-to";
					readonly MULTICHOICE_OFF: "o-multichoice-off";
					readonly MULTICHOICE_ON: "o-multichoice-on";
					readonly MUSIC: "o-music";
					readonly MY_DEALS: "o-my-deals";
					readonly MY_PLAN: "o-my-plan";
					readonly NEUTRAL: "o-neutral";
					readonly NEW_MESSAGE: "o-new-message";
					readonly NEWSFEED: "o-newsfeed";
					readonly NEXT: "o-next";
					readonly NO_WIFI: "o-no-wifi";
					readonly NON_FAVORITE: "o-non-favorite";
					readonly NOTE: "o-note";
					readonly NOTIFICATION_OFF: "o-notification-off";
					readonly NOTIFICATION_SETTINGS: "o-notification-settings";
					readonly NOTIFICATION_WITH_CROSS: "o-notification-with-cross";
					readonly NOTIFICATION: "o-notification";
					readonly NUMBERED_LIST: "o-numbered-list";
					readonly OBSERVER: "o-observer";
					readonly ONLINE_BOOKING: "o-online-booking";
					readonly OPEN_CHANNELS: "o-open-channels";
					readonly OPEN_CHANNELS_CROSS: "o-open-channels-cross";
					readonly OPEN_CHAT: "o-open-chat";
					readonly CHATS_WITH_CHECK: "o-chats-with-check";
					readonly REPLY: "o-reply";
					readonly PACKAGE: "o-package";
					readonly PALETTE: "o-palette";
					readonly PARTNER_NFC: "o-partner-nfc";
					readonly PATH: "o-path";
					readonly PAYMENT_TERMINAL: "o-payment-terminal";
					readonly PAYMENT: "o-payment";
					readonly PERSON_CHECKS: "o-person-checks";
					readonly PERSON_DESCENDING: "o-person-descending";
					readonly PERSON_SEARCH: "o-person-search";
					readonly PERSON_SETTINGS: "o-person-settings";
					readonly PERSON_SPEAK: "o-person-speak";
					readonly PERSON: "o-person";
					readonly PHONE_ADD: "o-phone-add";
					readonly PHONE_BROKEN: "o-phone-broken";
					readonly PHONE_DOWN: "o-phone-down";
					readonly PHONE_IN: "o-phone-in";
					readonly PHONE_OUT: "o-phone-out";
					readonly PHONE_UP: "o-phone-up";
					readonly PIN_LIST: "o-pin-list";
					readonly PIN: "o-pin";
					readonly PING: "o-ping";
					readonly PITCH_ZOOM: "o-pitch-zoom";
					readonly PLANNING: "o-planning";
					readonly POINT_LEFT: "o-point-left";
					readonly POINT_RIGHT: "o-point-right";
					readonly POWER: "o-power";
					readonly PRINTER: "o-printer";
					readonly PROCESSES: "o-processes";
					readonly PRODUCT: "o-product";
					readonly PROMPT_LIBRARY: "o-prompt-library";
					readonly PROMPT_VAR: "o-prompt-var";
					readonly PULSE: "o-pulse";
					readonly QR_CODE: "o-qr-code";
					readonly QUANTITY: "o-quantity";
					readonly QUESTION_L: "o-question-l";
					readonly QUESTION: "o-question";
					readonly QUOTE: "o-quote";
					readonly RECORD_VIDEO: "o-record-video";
					readonly REDO: "o-redo";
					readonly REFRESH: "o-refresh";
					readonly RELATED_TASKS: "o-related-tasks";
					readonly REMOVE_PERSON: "o-remove-person";
					readonly REPEAT_CYCLE: "o-repeat-cycle";
					readonly REPEAT_SALES: "o-repeat-sales";
					readonly REPEAT: "o-repeat";
					readonly RESUME: "o-resume";
					readonly ROBOT: "o-robot";
					readonly ROCKET: "o-rocket";
					readonly RUNNING_MAN: "o-running-man";
					readonly SAD: "o-sad";
					readonly SALE_TAG: "o-sale-tag";
					readonly SCREEN: "o-screen";
					readonly SCRUM: "o-scrum";
					readonly SEARCH: "o-search";
					readonly SEND: "o-send";
					readonly SENDED: "o-sended";
					readonly SERVICES: "o-services";
					readonly SET_COLUMNS: "o-set-columns";
					readonly SETTINGS: "o-settings";
					readonly SHARE_TASK: "o-share-task";
					readonly SHARE: "o-share";
					readonly SHIELD_ATTENTION: "o-shield-attention";
					readonly SHIELD_CHECKED: "o-shield-checked";
					readonly SHIELD: "o-shield";
					readonly SHOPPING_CART: "o-shopping-cart";
					readonly SHUFFLE: "o-shuffle";
					readonly SICK: "o-sick";
					readonly SIGMA_SUMM: "o-sigma-summ";
					readonly SIGN: "o-sign";
					readonly SMART_ACTIVITY: "o-smart-activity";
					readonly SMART_PROCESS: "o-smart-process";
					readonly SMILE: "o-smile";
					readonly SMS: "o-sms";
					readonly SORT_ACTIVITY: "o-sort-activity";
					readonly SORT_CALENDAR: "o-sort-calendar";
					readonly SOUND_OFF: "o-sound-off";
					readonly SOUND_ON: "o-sound-on";
					readonly SPEAKER: "o-speaker";
					readonly SPEED_0_5: "o-speed-0_5";
					readonly SPEED_0_7: "o-speed-0_7";
					readonly SPEED_1: "o-speed-1";
					readonly SPEED_1_2: "o-speed-1_2";
					readonly SPEED_1_5: "o-speed-1_5";
					readonly SPEED_1_7: "o-speed-1_7";
					readonly SPEED_2: "o-speed-2";
					readonly SPEED_METER: "o-speed-meter";
					readonly SPORT_MARATHON: "o-sport-marathon";
					readonly STAGE_MINUS: "o-stage-minus";
					readonly STAGE_PLUS: "o-stage-plus";
					readonly STAGE: "o-stage";
					readonly STAGES: "o-stages";
					readonly STOCK: "o-stock";
					readonly STOP_HAND_CROSSED: "o-stop-hand-crossed";
					readonly STOP_HAND: "o-stop-hand";
					readonly STORAGE: "o-storage";
					readonly STRESS: "o-stress";
					readonly STRIKETHROUGH: "o-strikethrough";
					readonly STRUCTURE_HORIZONTAL: "o-structure-horizontal";
					readonly STRUCTURE_VERTICAL: "o-structure-vertical";
					readonly SUBTASK: "o-subtask";
					readonly SUITCASE: "o-suitcase";
					readonly SUN: "o-sun";
					readonly SWITCH_CAMERA: "o-switch-camera";
					readonly SWITCHER: "o-switcher";
					readonly TABLET: "o-tablet";
					readonly TAG: "o-tag";
					readonly TARIFF_SCANER: "o-tariff-scaner";
					readonly TASK_LIST: "o-task-list";
					readonly TASK: "o-task";
					readonly TELEGRAM: "o-telegram";
					readonly TELEPHONY: "o-telephony";
					readonly TEXT: "o-text";
					readonly THEME: "o-theme";
					readonly THREAD_SINGLE: "o-thread-single";
					readonly THREAD: "o-thread";
					readonly TIMELINE: "o-timeline";
					readonly TIMER_DOT: "o-timer-dot";
					readonly TIMER: "o-timer";
					readonly TOPIC: "o-topic";
					readonly TRANSLATION: "o-translation";
					readonly TRASHCAN: "o-trashcan";
					readonly TREND_DOWN: "o-trend-down";
					readonly TREND_UP: "o-trend-up";
					readonly UNDERLINE: "o-underline";
					readonly UNDO: "o-undo";
					readonly UNLINK: "o-unlink";
					readonly UNPIN: "o-unpin";
					readonly UPLOAD_DOCUMENT: "o-upload-document";
					readonly UPLOAD_FILE: "o-upload-file";
					readonly UPLOAD: "o-upload";
					readonly USER_MASK: "o-user-mask";
					readonly VACATION: "o-vacation";
					readonly WALLET: "o-wallet";
					readonly WHATSAPP: "o-whatsapp";
					readonly WIFI: "o-wifi";
					readonly WINDOW_FLAG: "o-window-flag";
					readonly WINDOW_RING: "o-window-ring";
					readonly YANDEX_MAPS: "o-yandex-maps";
					readonly ZOOM_IN: "o-zoom-in";
					readonly ZOOM_OUT: "o-zoom-out";
					readonly ARROW_DOWN_L: "arrow-down-l";
					readonly ARROW_DOWN_M: "arrow-down-m";
					readonly ARROW_DOWN_S: "arrow-down-s";
					readonly ARROW_DOWN_XS: "arrow-down-xs";
					readonly ARROW_LEFT_L: "arrow-left-l";
					readonly ARROW_LEFT_M: "arrow-left-m";
					readonly ARROW_LEFT_S: "arrow-left-s";
					readonly ARROW_LEFT_XS: "arrow-left-xs";
					readonly ARROW_RIGHT_L: "arrow-right-l";
					readonly ARROW_RIGHT_M: "arrow-right-m";
					readonly ARROW_RIGHT_S: "arrow-right-s";
					readonly ARROW_RIGHT_XS: "arrow-right-xs";
					readonly ARROW_TOP_L: "arrow-top-l";
					readonly ARROW_TOP_M: "arrow-top-m";
					readonly ARROW_TOP_S: "arrow-top-s";
					readonly ARROW_TOP_XS: "arrow-top-xs";
					readonly BAN_L: "ban-l";
					readonly BAN_M: "ban-m";
					readonly BAN_S: "ban-s";
					readonly BAN_XS: "ban-xs";
					readonly CHECK_L: "check-l";
					readonly CHECK_M: "check-m";
					readonly CHECK_S: "check-s";
					readonly CHECK_XS: "check-xs";
					readonly CHEVRON_DOWN_L: "chevron-down-l";
					readonly CHEVRON_DOWN_M: "chevron-down-m";
					readonly CHEVRON_DOWN_S: "chevron-down-s";
					readonly CHEVRON_DOWN_XS: "chevron-down-xs";
					readonly CHEVRON_LEFT_L: "chevron-left-l";
					readonly CHEVRON_LEFT_M: "chevron-left-m";
					readonly CHEVRON_LEFT_S: "chevron-left-s";
					readonly CHEVRON_LEFT_XS: "chevron-left-xs";
					readonly CHEVRON_RIGHT_L: "chevron-right-l";
					readonly CHEVRON_RIGHT_M: "chevron-right-m";
					readonly CHEVRON_RIGHT_S: "chevron-right-s";
					readonly CHEVRON_RIGHT_XS: "chevron-right-xs";
					readonly CHEVRON_TOP_L: "chevron-top-l";
					readonly CHEVRON_TOP_M: "chevron-top-m";
					readonly CHEVRON_TOP_S: "chevron-top-s";
					readonly CHEVRON_TOP_XS: "chevron-top-xs";
					readonly COLLAPSE_L: "collapse-l";
					readonly COLLAPSE_M: "collapse-m";
					readonly COLLAPSE_S: "collapse-s";
					readonly COLLAPSE_XS: "collapse-xs";
					readonly CROSS_L: "cross-l";
					readonly CROSS_M: "cross-m";
					readonly CROSS_S: "cross-s";
					readonly CROSS_XS: "cross-xs";
					readonly DRAG_L: "drag-l";
					readonly DRAG_M: "drag-m";
					readonly DRAG_S: "drag-s";
					readonly DRAG_XS: "drag-xs";
					readonly EDIT_L: "edit-l";
					readonly EDIT_M: "edit-m";
					readonly EDIT_S: "edit-s";
					readonly EDIT_XS: "edit-xs";
					readonly EXCLAMATION_L: "exclamation-l";
					readonly EXCLAMATION_M: "exclamation-m";
					readonly EXCLAMATION_S: "exclamation-s";
					readonly EXCLAMATION_XS: "exclamation-xs";
					readonly EXCLAMATION_CIRCLE: "o-exclamation-circle";
					readonly EXPAND_L: "expand-l";
					readonly EXPAND_M: "expand-m";
					readonly EXPAND_S: "expand-s";
					readonly EXPAND_XS: "expand-xs";
					readonly FILTER_2_L: "filter-2-l";
					readonly FILTER_2_M: "filter-2-m";
					readonly FILTER_2_S: "filter-2-s";
					readonly FILTER_2_XS: "filter-2-xs";
					readonly GO_TO_L: "go-to-l";
					readonly GO_TO_M: "go-to-m";
					readonly GO_TO_S: "go-to-s";
					readonly GO_TO_XS: "go-to-xs";
					readonly LOCK_L: "lock-l";
					readonly LOCK_M: "lock-m";
					readonly LOCK_S: "lock-s";
					readonly LOCK_XS: "lock-xs";
					readonly LOCK_2: "lock-2";
					readonly MINUS_L: "minus-l";
					readonly MINUS_M: "minus-m";
					readonly MINUS_S: "minus-s";
					readonly MINUS_XS: "minus-xs";
					readonly MORE_L: "more-l";
					readonly MORE_M: "more-m";
					readonly MORE_S: "more-s";
					readonly MORE_XS: "more-xs";
					readonly PAUSE_L: "pause-l";
					readonly PAUSE_M: "pause-m";
					readonly PAUSE_S: "pause-s";
					readonly PAUSE_XS: "pause-xs";
					readonly PLAY_L: "play-l";
					readonly PLAY_M: "play-m";
					readonly PLAY_S: "play-s";
					readonly PLAY_XS: "play-xs";
					readonly PLUS_L: "plus-l";
					readonly PLUS_M: "plus-m";
					readonly PLUS_S: "plus-s";
					readonly PLUS_XS: "plus-xs";
					readonly STOP_L: "stop-l";
					readonly STOP_M: "stop-m";
					readonly STOP_S: "stop-s";
					readonly STOP_XS: "stop-xs";
					readonly UNLOCK_L: "unlock-l";
					readonly UNLOCK_M: "unlock-m";
					readonly UNLOCK_S: "unlock-s";
					readonly UNLOCK_XS: "unlock-xs";
					readonly SETTINGS_L: "settings-l";
					readonly SETTINGS_M: "settings-m";
					readonly SETTINGS_S: "settings-s";
					readonly SETTINGS_XS: "settings-xs";
					readonly AI_PROCESS: "ai-process";
					readonly AUTO_SELECTION: "auto-selection";
					readonly BUSINESS_PROCESS_MONEY: "business-process-money";
					readonly CALL_BACK: "call-back";
					readonly COLLAB_ADD: "collab-add";
					readonly CONTACT_DETAILS: "contact-details";
					readonly CONTRAST: "contrast";
					readonly CRM_FIELD_EXCEPT: "crm-field-except";
					readonly CRM_FIELD_LINKED: "crm-field-linked";
					readonly CRM_FIELD_SIMPLE: "crm-field-simple";
					readonly CUSTOMIZATION: "customization";
					readonly DDOS_ATTACK: "ddos-attack";
					readonly DELETE_EVENT: "delete-event";
					readonly DELIVERY_WITH_ITEM: "delivery-with-item";
					readonly DIGITS_24: "digits-24";
					readonly DOTS: "dots";
					readonly FEEDBACK_FORM: "feedback-form";
					readonly IP_ADDRESS: "ip-address";
					readonly IP_ADDRESS_CROSSED: "ip-address-crossed";
					readonly LETTER_SORT_DOWN: "letter-sort-down";
					readonly LETTER_SORT_UP: "letter-sort-up";
					readonly LIST_AI: "list-ai";
					readonly LOGO_ANDROID: "logo-android";
					readonly LOGO_APPLE: "logo-apple";
					readonly MULTI_PAGE_FORM: "multi-page-form";
					readonly NO_SCREENSHOT: "no-screenshot";
					readonly ONLINE_EVENTS: "online-events";
					readonly PAYMENT_AND_DELIVERY: "o-payment-and-delivery";
					readonly PERSONAL_FORM: "personal-form";
					readonly PRIVATE_MESSAGE: "private-message";
					readonly PROCESS: "process";
					readonly PROCESS_STOP: "process-stop";
					readonly PRODUCTS_CUBE: "products-cube";
					readonly PRODUCTS_PAYMENT: "products-payment";
					readonly PRODUCTS_PHOTO: "products-photo";
					readonly PRODUCTS_SHIRT: "products-shirt";
					readonly PRODUCTS_QUICK_CRM_FILL: "products-quick-crm-fill";
					readonly RECEIPT: "receipt";
					readonly RECEIPT_NOTE: "receipt-note";
					readonly RECORD_ON: "record-on";
					readonly REGISTRATION_ON_SITE: "registration-on-site";
					readonly SCREEN_PHONE: "screen-phone";
					readonly SERVER_SETTINGS: "server-settings";
					readonly SPEAKER_ADD: "speaker-add";
					readonly TEMPLATE_TASK: "template-task";
					readonly TEXT_FORMAT_BOTTOM: "text-format-bottom";
					readonly TEXT_FORMAT_CANCEL: "text-format-cancel";
					readonly TEXT_FORMAT_TOP: "text-format-top";
					readonly TEXT_FORMAT_TOP_LEFT: "text-format-top-left";
					readonly TEXT_FORMAT_TOP_RIGHT: "text-format-top-right";
					readonly TRAINEE: "trainee";
					readonly USER_PROFILE: "user-profile";
					readonly VERIFICATION: "verification";
					readonly VIRTUAL_SERVER: "virtual-server";
					readonly VIRTUAL_STORAGE: "virtual-storage";
					readonly VK_LEAD_FORM: "vk-lead-form";
					readonly WATERMARK: "watermark";
					readonly WIKI: "wiki";
					readonly POLL: "poll";
					readonly ACTION_REQUIRED: "action-required";
					readonly AI_INTERNET_SEARCH: "ai-internet-search";
					readonly AI_REFLECTION: "ai-reflection";
					readonly CONTACT_CENTER: "contact-center";
					readonly DELETE_PERSON: "delete-person";
					readonly DIGITS_123: "digits123";
					readonly LOCATION_PLUS: "o-location-plus";
					readonly TRANSCRIPTION: "transcription";
					readonly AUTO_CHECK_IN: "auto-check-in";
					readonly BROOM: "broom";
					readonly CHECK_DEFERRED: "check-deferred";
					readonly CHECK_IN_CANCEL: "check-in-cancel";
					readonly CHECK_IN_NEGATIVE: "check-in-negative";
					readonly COMPASS: "compass";
					readonly FACE_IDENT: "face-ident";
					readonly FINGERPRINT: "fingerprint";
					readonly GRAPHS_SETTINGS: "graphs-settings";
					readonly KEYBOARD: "o-keyboard";
					readonly MEDIA_MESSAGE: "media-message";
					readonly MOBILE_SELECTED: "mobile-selected";
					readonly NO_COMPASS: "no-compass";
					readonly PERSON_DETECT: "person-detect";
					readonly REPLY_ALL: "reply-all";
					readonly SCREEN_SELECTED: "screen-selected";
					readonly SCREEN_SHARE_PAUSE: "screen-share-pause";
					readonly SIGN_DEFAULT: "sign-default";
					readonly SIZE_W_L: "size-w-l";
					readonly STATISTICS_ARROW: "statistics-arrow";
					readonly STICKER: "sticker";
					readonly BROWSER: "browser";
					readonly MORE_VERTICAL_XS: "more-vertical-xs";
					readonly MORE_VERTICAL_S: "more-vertical-s";
					readonly MORE_VERTICAL_M: "more-vertical-m";
					readonly MORE_VERTICAL_L: "more-vertical-l";
					readonly DATABASE: "o-database";
					readonly CLIENT_CHAT: "o-client-chat";
					readonly LEGAL_PROCESSES: "o-legal-processes";
					readonly MARKETING: "o-marketing";
					readonly ROLES_LIBRARY: "o-roles-library";
					readonly AI_ROBOT: "o-ai-robot";
					readonly CONDITION: "o-condition";
					readonly DATA_READING: "o-data-reading";
					readonly FRAME_CREATE: "o-frame-create";
					readonly MCP: "o-mcp";
					readonly MCP_LETTERS: "o-mcp-letters";
					readonly MERGE: "o-merge";
					readonly STICKER_SMILE: "o-sticker-smile";
					readonly CLIENT_LETTER: "o-client-letter";
					readonly CONNECTION: "o-connection";
					readonly COPIED: "o-copied";
					readonly CRM_ONLINE_STORE: "o-crm-online-store";
					readonly CRM_PAYMENT_AND_DELIVERY: "o-crm-payment-and-delivery";
					readonly LIGHTNING_PLUS: "o-lightning-plus";
					readonly UNC_1: "o-unc-1";
					readonly DOCUMENT_SIGN: "o-document-sign";
					readonly BLACK_LIST: "o-black-list";
					readonly IMPORTANT_TASK: "o-important-task";
					readonly ADD_DATABASE: "o-add-database";
					readonly BANK_CARD: "o-bank-card";
					readonly CIRCLECHECK_FORWARD: "o-circlecheck-forward";
					readonly CROWN_1: "o-crown-1";
					readonly DIAL_10: "o-dial-10";
					readonly DIAL_20: "o-dial-20";
					readonly DOCUMENT_LINK: "o-document-link";
					readonly DOCUMENT_PRINT: "o-document-print";
					readonly LIST_AI_2: "o-list-ai-2";
					readonly PARTS_RECORD: "o-parts-record";
					readonly PARTS_RECORD_PLAY: "o-parts-record-play";
					readonly PARTS_RECORD_STOP: "o-parts-record-stop";
					readonly PLANNING_2: "o-planning-2";
					readonly SEEN_ITEMS: "o-seen-items";
					readonly SHOP_ORDER: "o-shop-order";
					readonly SSO: "o-sso";
					readonly TABLE: "o-table";
					readonly TASK_FIRE: "o-task-fire";
					readonly UNIVERSAL_ACCESS: "o-universal-access";
					readonly VISITED_ITEMS: "o-visited-items";
					readonly WEBHOOK: "o-webhook";
					readonly TEXT_FORMAT_RESET: "o-text-format-reset";
					readonly SPOILER: "o-spoiler";
					readonly OPEN_NEW: "o-open-new";
					readonly LIST_VIEWER: "o-list-viewer";
					readonly VIDEO_RECORD_2: "o-video-record-2";
					readonly THREE_PERSONS_CHECK: "o-three-persons-check";
					readonly PACKAGE_RECEIVE: "o-package-receive";
					readonly PACKAGE_CANCEL: "o-package-cancel";
					readonly LOWER_LEFT_ARROW: "o-lower-left-arrow";
					readonly MAIL_PLUS: "o-mail-plus";
					readonly MESSAGES_MULTI: "o-messages-multi";
					readonly CRM_FORM: "o-crm-form";
					readonly BITRIX_GPT: "bitrix-gpt";
					readonly RECENT_ITEMS: "o-recent-items";
					readonly SET_KANBAN: "o-set-kanban";
					readonly TEMPLATE_PLUS: "o-template-plus";
					readonly O_TEMPLATE_TASK: "o-template-task";
					readonly COOKIES: "o-cookies";
					readonly PAGES: "o-pages";
					readonly VIBECODE_CATALOG: "o-vibecode-catalog";
					readonly VIBE_BLACKHOLE: "o-vibe-blackhole";
					readonly COMMANDS: "o-commands";
					readonly FILE_WITH_CALENDAR: "o-file-with-calendar";
					readonly FILE_WITH_CROWN: "o-file-with-crown";
					readonly FILE_WITH_PERSON: "o-file-with-person";
					readonly NO_CLOUD_SYNC: "o-no-cloud-sync";
					readonly A_LETTER_SORT_DOWN: "o-a-letter-sort-down";
					readonly A_LETTER_SORT_UP: "o-a-letter-sort-up";
					readonly ADD_TO_CHAT: "o-add-to-chat";
					readonly AI_PROJECTS: "o-ai-projects";
					readonly AI_PROJECTS_2: "o-ai-projects-2";
					readonly AI_STARS_QUESTION_2: "o-ai-stars-question-2";
					readonly AI_TWO_STARS: "o-ai-two-stars";
					readonly ALIGN_IMAGE_CENTER: "o-align-image-center";
					readonly ALIGN_IMAGE_LEFT: "o-align-image-left";
					readonly ALIGN_IMAGE_RIGHT: "o-align-image-right";
					readonly BACK: "o-back";
					readonly BALL_ONE: "o-ball-one";
					readonly BEER: "o-beer";
					readonly BITRIX_GPT_ROUND: "o-bitrix-gpt-round";
					readonly BLOCK_INSERTION: "o-block-insertion";
					readonly BOOK_OPEN: "o-book-open";
					readonly BOTTOM_TOP_COLLAPSE_L: "o-bottom-top-collapse-l";
					readonly BOTTOM_TOP_COLLAPSE_M: "o-bottom-top-collapse-m";
					readonly BOTTOM_TOP_COLLAPSE_S: "o-bottom-top-collapse-s";
					readonly BOTTOM_TOP_COLLAPSE_XS: "o-bottom-top-collapse-xs";
					readonly BRANCH_NETWORK: "o-branch-network";
					readonly CAKE_CELEBRATING: "o-cake-celebrating";
					readonly CHANGE_PLACES: "o-change-places";
					readonly CLAW: "o-claw";
					readonly CLOUD_SYNC_CROSS: "o-cloud-sync-cross";
					readonly COLLECTION: "o-collection";
					readonly COLUMNS_SIDEBAR_PENDING_LEFT: "o-columns-sidebar-pending-left";
					readonly COMPANY_PLUS: "o-company-plus";
					readonly COMPANY_SEND: "o-company-send";
					readonly CONTACT_SEND: "o-contact-send";
					readonly COPY_LINK: "o-copy-link";
					readonly CORE: "o-core";
					readonly CRM_OPTIONAL_ACCEPTED: "o-crm-optional-accepted";
					readonly CRM_OPTIONAL_NOT_ACCEPTED: "o-crm-optional-not-accepted";
					readonly CRM_REQUIRED_CONSENT: "o-crm-required-consent";
					readonly CROWN_FORWARD: "o-crown-forward";
					readonly CUP_WINNER: "o-cup-winner";
					readonly DEEP_SEARCH_AI: "o-deep-search-ai";
					readonly DESKTOP_MACOS: "o-desktop-macos";
					readonly DESKTOP_WINDOWS: "o-desktop-windows";
					readonly DISCOUNT: "o-discount";
					readonly DO_NOT_USE_CAPTCHA: "o-do-not-use-captcha";
					readonly EMPLOYEE: "o-employee";
					readonly EXCEL: "o-excel";
					readonly EXPORT: "o-export";
					readonly FILL_OUT_AGAIN: "o-fill-out-again";
					readonly FLOWER: "o-flower";
					readonly FOLDERS: "o-folders";
					readonly FUNCTION: "o-function";
					readonly GALAXY: "o-galaxy";
					readonly GALAXY_SERVER: "o-galaxy-server";
					readonly GRAPHS_LINK: "o-graphs-link";
					readonly HANDSHAKE_SEND: "o-handshake-send";
					readonly HEADLINES: "o-headlines";
					readonly HEADLINES_H1: "o-headlines-h1";
					readonly HEADLINES_H2: "o-headlines-h2";
					readonly HEADLINES_H3: "o-headlines-h3";
					readonly HEADLINES_H4: "o-headlines-h4";
					readonly HEADLINES_H5: "o-headlines-h5";
					readonly HIDE_1: "o-hide-1";
					readonly HIDE_2: "o-hide-2";
					readonly IMAGE_SMALL: "o-image-small";
					readonly IMPORT: "o-import";
					readonly LEAD_SEND: "o-lead-send";
					readonly LIBRARY_BASE: "o-library-base";
					readonly LINK_UPDATE: "o-link-update";
					readonly LIST_TASKS_ADD: "o-list-tasks-add";
					readonly LOGIN_HISTORY: "o-login-history";
					readonly MARTINI_GLASS: "o-martini-glass";
					readonly MESSAGE_TO: "o-message-to";
					readonly MESSENGER_SEND: "o-messenger-send";
					readonly MICROPHONE_AI: "o-microphone-ai";
					readonly MICROPHONE_SOUNDS_AI: "o-microphone-sounds-ai";
					readonly MOBILE_FILL: "o-mobile-fill";
					readonly MONEY_PRIZE: "o-money-prize";
					readonly MY_DEALS_SEND: "o-my-deals-send";
					readonly ONLINE_BANK: "o-online-bank";
					readonly OPEN_SEQUENCE: "o-open-sequence";
					readonly OUTLINE_ICON_BUSINESS_PROCESS_PROGRESS: "o-outline-icon-business-process-progress";
					readonly PERSON_MENTION: "o-person-mention";
					readonly PERSON_OFFICE: "o-person-office";
					readonly PLAY_WAVES: "o-play-waves";
					readonly PLUG_LEFT: "o-plug-left";
					readonly PLUG_RIGHT: "o-plug-right";
					readonly PREVIOUS: "o-previous";
					readonly RADIANT: "o-radiant";
					readonly RECENT_CARDS: "o-recent-cards";
					readonly RECENT_CHATS: "o-recent-chats";
					readonly RECORD_VIDEO_AI: "o-record-video-ai";
					readonly REDIRECT: "o-redirect";
					readonly REVEAL_1: "o-reveal-1";
					readonly REVEAL_2: "o-reveal-2";
					readonly SAVE_TEMPLATE: "o-save-template";
					readonly SAVE_TEMPLATE_PLUS: "o-save-template-plus";
					readonly SCREEN_NO_SHARE: "o-screen-no-share";
					readonly SCREEN_SHARE: "o-screen-share";
					readonly SEARCH_AND_RAG: "o-search-and-rag";
					readonly SEND_VIA_BITRIX: "o-send-via-bitrix";
					readonly SERVICE: "o-service";
					readonly SIGNAL: "o-signal";
					readonly SLASH: "o-slash";
					readonly START_EDUCATION: "o-start-education";
					readonly STRESS_NO: "o-stress-no";
					readonly SUBSCRIPT: "o-subscript";
					readonly SUBSCRIPTION: "o-subscription";
					readonly SUPERSCRIPT: "o-superscript";
					readonly SWITCH_DEVICE: "o-switch-device";
					readonly TARIFF: "o-tariff";
					readonly TEAMS: "o-teams";
					readonly THREADS: "o-threads";
					readonly THREE_SQUARES: "o-three-squares";
					readonly TOP_BOTTOM_EXPAND_L: "o-top-bottom-expand-l";
					readonly TOP_BOTTOM_EXPAND_M: "o-top-bottom-expand-m";
					readonly TOP_BOTTOM_EXPAND_S: "o-top-bottom-expand-s";
					readonly TOP_BOTTOM_EXPAND_XS: "o-top-bottom-expand-xs";
					readonly TRASHCAN_TIMER: "o-trashcan-timer";
					readonly VIBE_PLUS: "o-vibe-plus";
					readonly VIBECODE: "o-vibecode";
					readonly VIDEO_RECORD: "o-video-record";
					readonly VIDEO_RECORD_3: "o-video-record-3";
					readonly VIDEO_RECORD_4: "o-video-record-4";
					readonly VIDEO_RECORD_5: "o-video-record-5";
					readonly VOICE_TO_MESSAGE: "o-voice-to-message";
					readonly BI_EDIT: "o-bi-edit";
					readonly BUSINESS_PROCESS_AI: "o-business-process-ai";
					readonly CAT: "o-cat";
					readonly CODE_DOTS: "o-code-dots";
					readonly COWORK_CODE: "o-cowork-code";
					readonly CRM_ANALYTICS: "o-crm-analytics";
					readonly IMAGE_AI: "o-image-ai";
					readonly MANEKI_NEKO: "o-maneki-neko";
					readonly MIC_SCRIPT: "o-mic-script";
					readonly NODE_POOL: "o-node-pool";
					readonly PERSONAL_DATA_CONSENT: "o-personal-data-consent";
					readonly PIN_YOURSELF: "o-pin-yourself";
					readonly SEGMENT_SALES: "o-segment-sales";
					readonly SEGMENT_SALES_AI: "o-segment-sales-ai";
					readonly TEXT_FORMATTING: "o-text-formatting";
					readonly UNPIN_YOURSELF: "o-unpin-yourself";
					readonly VOICE_TO_MESSAGE_AI: "o-voice-to-message-ai";
				}>;
				AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
				ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
				ItemAction: Readonly<{
					Retry: "retry";
					Cancel: "cancel";
					Replace: "replace";
					SelectFile: "selectFile";
				}>;
			}, {
				paintedGlyph: string | null;
			}, {
				isFolder(): boolean;
				nameParts(): FileNameParts;
				nameTextClass(): Array<string | null>;
				glyphIcon(): string;
				sizeText(): string;
				skippedText(): string;
				folderAggregate(): ByteProgress;
				showProgress(): boolean;
				progressPercent(): number;
				isWaitingForNetwork(): boolean;
				isSaving(): boolean;
				progressLabelClass(): string;
				progressLabel(): string;
				presentation(): {
					labelKey: string;
					icon: string | null;
					tone: string;
				} | null;
				stateLabelClass(): string;
				nameClass(): string | null;
				isStateIconHidden(): boolean;
				stateIconColor(): string;
				rowToneClass(): string | null;
				hasCancel(): boolean;
				isBlockedStorage(): boolean;
				cancelAriaLabel(): string;
				detailsAriaLabel(): string;
				textActions(): {
					action: string;
					labelKey: string;
					a11yLabelKey: string;
					testid: string;
				}[];
				folderProgress: () => (folderItemId: string) => ByteProgress;
			}, {
				testId(suffix: string): string;
				drawGlyph(): void;
				actionRefName(action: string): string;
				itemAriaLabel(phraseKey: string): string;
				applyButtonAriaLabels(): void;
				emitAction(action: string): void;
				onDetails(): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "action"[], "action", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				item: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.ItemView>;
					required: true;
				};
				index: {
					type: NumberConstructor;
					default: number;
				};
			}>> & Readonly<{
				onAction?: ((...args: any[]) => any) | undefined;
			}>, {
				index: number;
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
				UiButton: import("ui.vue3").BitrixVueComponentProps | {
					button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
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
			QueueToolbar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				queue: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView | null>;
					default: null;
				};
				fallbackLabel: {
					type: StringConstructor;
					default: string;
				};
				awaitingParams: {
					type: BooleanConstructor;
					default: boolean;
				};
				caption: {
					type: StringConstructor;
					default: string;
				};
				rowsCollapsed: {
					type: BooleanConstructor;
					default: null;
				};
				rowsLabel: {
					type: StringConstructor;
					default: string;
				};
			}>, {
				Outline: Readonly<{
					readonly DOUBLE_GIS: "o-double-gis";
					readonly THREE_PERSONS: "o-three-persons";
					readonly A_LETTER: "o-a-letter";
					readonly ACHIEVEMENT: "o-achievement";
					readonly ACTIVITY: "o-activity";
					readonly ADD_CHAT: "o-add-chat";
					readonly ADD_EVENT: "o-add-event";
					readonly ADD_FUNNEL: "o-add-funnel";
					readonly ADD_PERSON: "o-add-person";
					readonly ADD_PRODUCT: "o-add-product";
					readonly ADD_TIMELINE: "o-add-timeline";
					readonly AI_STARS_QUESTION: "o-ai-stars-question";
					readonly AI_STARS: "o-ai-stars";
					readonly ALARM: "o-alarm";
					readonly ALERT_ACCENT: "o-alert-accent";
					readonly ALERT: "o-alert";
					readonly ALIGN_CENTER: "o-align-center";
					readonly ALIGN_JUSTIFY: "o-align-justify";
					readonly ALIGN_LEFT: "o-align-left";
					readonly ALIGN_RIGHT: "o-align-right";
					readonly APPS: "o-apps";
					readonly ATTACH_2: "o-attach-2";
					readonly ATTACH: "o-attach";
					readonly AUTOFILL: "o-autofill";
					readonly BACK_10: "o-back-10";
					readonly BACK_15: "o-back-15";
					readonly BARCODE: "o-barcode";
					readonly BATTERY_1_STICK: "o-battery-1-stick";
					readonly BATTERY_2_STICKS: "o-battery-2-sticks";
					readonly BATTERY_NO_CHARGE: "o-battery-no-charge";
					readonly BLUETOOTH: "o-bluetooth";
					readonly BOARD: "o-board";
					readonly BOLD: "o-bold";
					readonly BOOKMARK_2: "o-bookmark-2";
					readonly BOOKMARK: "o-bookmark";
					readonly BOTTLENECK: "o-bottleneck";
					readonly BOTTOM_MENU: "o-bottom-menu";
					readonly BOX_WITH_LID: "o-box-with-lid";
					readonly BOX: "o-box";
					readonly BUG: "o-bug";
					readonly BULLETED_LIST: "o-bulleted-list";
					readonly BUSINES_PROCESS_STAGES: "o-busines-process-stages";
					readonly BUSINESS_PROCESS_PROGRESS: "o-business-process-progress";
					readonly BUSINESS_PROCESS: "o-business-process";
					readonly CALENDAR_EMPTY: "o-calendar-empty";
					readonly CALENDAR_SHARE: "o-calendar-share";
					readonly CALENDAR_WITH_CHECKS: "o-calendar-with-checks";
					readonly CALENDAR_WITH_SLOTS: "o-calendar-with-slots";
					readonly CALENDAR: "o-calendar";
					readonly CAMERA_OFF: "o-camera-off";
					readonly CAMERA: "o-camera";
					readonly CARD: "o-card";
					readonly CASH_TERMINAL: "o-cash-terminal";
					readonly CHANGE_FUNNEL: "o-change-funnel";
					readonly CHANGE_ORDER_2: "o-change-order-2";
					readonly CHANGE_ORDER: "o-change-order";
					readonly CHAT_LIST: "o-chat-list";
					readonly CHATS: "o-chats";
					readonly CHECK_LIST: "o-check-list";
					readonly CIRCLE_CHECK: "o-circle-check";
					readonly CIRCLE_CROSS: "o-circle-cross";
					readonly CIRCLE_MINUS: "o-circle-minus";
					readonly CIRCLE_MORE: "o-circle-more";
					readonly CIRCLE_PLUS: "o-circle-plus";
					readonly CLOCK_BACK: "o-clock-back";
					readonly CLOCK: "o-clock";
					readonly CLOSE_CHAT: "o-close-chat";
					readonly CLOUD_DOWNLOAD: "o-cloud-download";
					readonly CLOUD_SYNC: "o-cloud-sync";
					readonly CLOUD_TIME: "o-cloud-time";
					readonly CLOUD_WITH_CHECK: "o-cloud-with-check";
					readonly CLOUD: "o-cloud";
					readonly COLLAB: "o-collab";
					readonly COLLABORATION: "o-collaboration";
					readonly COLUMNS_SIDEBAR_PENDING: "o-columns-sidebar-pending";
					readonly COLUMNS: "o-columns";
					readonly COMPANY: "o-company";
					readonly COMPLETE_TASK_LIST: "o-complete-task-list";
					readonly CONTACT: "o-contact";
					readonly COPILOT: "o-copilot";
					readonly COPY: "o-copy";
					readonly CREATE_CHAT: "o-create-chat";
					readonly CREATE_FILE: "o-create-file";
					readonly CRM_LETTERS: "o-crm-letters";
					readonly CRM: "o-crm";
					readonly CROSSED_EYE: "o-crossed-eye";
					readonly CROWN: "o-crown";
					readonly CURSOR_CLICK: "o-cursor-click";
					readonly CURSORS_STRIKE: "o-cursors-strike";
					readonly DAY_OFF: "o-day-off";
					readonly DELAY: "o-delay";
					readonly DELEGATE: "o-delegate";
					readonly DELIVERY: "o-delivery";
					readonly DEMONSTRATION_ON: "o-demonstration-on";
					readonly DEPARTMENT: "o-department";
					readonly DESIGN: "o-design";
					readonly DEVELOPER_RESOURCES: "o-developer-resources";
					readonly DEVICE_ROTATE: "o-device-rotate";
					readonly DISK_SHARED: "o-disk-shared";
					readonly DISLIKE: "o-dislike";
					readonly DISTRIBUTION: "o-distribution";
					readonly DOCUMENT_UPDATE: "o-document-update";
					readonly DOUBLE_CHECK: "o-double-check";
					readonly DOWNLOAD: "o-download";
					readonly DUPLICATE: "o-duplicate";
					readonly EARTH_WITH_CHECK: "o-earth-with-check";
					readonly EARTH_WITH_CLOCK: "o-earth-with-clock";
					readonly EARTH_WITH_CROSS: "o-earth-with-cross";
					readonly EARTH_WITH_STOP: "o-earth-with-stop";
					readonly EARTH_WITH_TREE: "o-earth-with-tree";
					readonly EARTH: "o-earth";
					readonly EMPTY_BATTERY: "o-empty-battery";
					readonly EMPTY_MESSAGE: "o-empty-message";
					readonly ENTERPRISE: "o-enterprise";
					readonly EXPERT_MODE: "o-expert-mode";
					readonly FAVORITE: "o-favorite";
					readonly FEEDBACK: "o-feedback";
					readonly FILE_WITH_CHECK_2: "o-file-with-check-2";
					readonly FILE_WITH_CHECK: "o-file-with-check";
					readonly FILE_WITH_CLOCK: "o-file-with-clock";
					readonly FILE_SETTINGS: "o-file-settings";
					readonly FILE: "o-file";
					readonly FILTER_2_LINES: "o-filter-2-lines";
					readonly FILTER_FUNNEL: "o-filter-funnel";
					readonly FILTER: "o-filter";
					readonly FIND_FILTERS: "o-find-filters";
					readonly FIRE: "o-fire";
					readonly FIRE_SOLID: "o-fire-solid";
					readonly FLAG_WITH_CROSS: "o-flag-with-cross";
					readonly FLAG: "o-flag";
					readonly FOLDER_24: "o-folder-24";
					readonly FOLDER_PLUS: "o-folder-plus";
					readonly FOLDER_SUCCESS: "o-folder-success";
					readonly FOLDER_WITH_CARD: "o-folder-with-card";
					readonly FOLDER: "o-folder";
					readonly FORM: "o-form";
					readonly FORWARD_10: "o-forward-10";
					readonly FORWARD_15: "o-forward-15";
					readonly FORWARD: "o-forward";
					readonly FREELANCE: "o-freelance";
					readonly FULL_BATTERY: "o-full-battery";
					readonly GIFT: "o-gift";
					readonly GLASSES: "o-glasses";
					readonly GLOBE_EXTRANET: "o-globe-extranet";
					readonly GO_TO_MESSAGE: "o-go-to-message";
					readonly GOOGLE_MAPS: "o-google-maps";
					readonly GRADUATION_CAP: "o-graduation-cap";
					readonly GRAPHS_DIAGRAM: "o-graphs-diagram";
					readonly GROUP: "o-group";
					readonly HAMBURGER_MENU: "o-hamburger-menu";
					readonly HANDSHAKE: "o-handshake";
					readonly HEADSET: "o-headset";
					readonly HEART: "o-heart";
					readonly HIGH_TEMPERATURE: "o-high-temperature";
					readonly HOME_STAR: "o-home-star";
					readonly HOME: "o-home";
					readonly HOURGLASS: "o-hourglass";
					readonly IDEA_LAMP: "o-idea-lamp";
					readonly IMAGE: "o-image";
					readonly IMAGE_PLUS: "o-image-plus";
					readonly INFO_CIRCLE: "o-info-circle";
					readonly INTERVAL: "o-interval";
					readonly INTRANET: "o-intranet";
					readonly INVENTORY_MANAGEMENT: "o-inventory-management";
					readonly INVOICE: "o-invoice";
					readonly ISSUE_INVOICE: "o-issue-invoice";
					readonly ITALIC: "o-italic";
					readonly KANBAN: "o-kanban";
					readonly KEY: "o-key";
					readonly KNOWLEDGE_BASE: "o-knowledge-base";
					readonly LAYERS: "o-layers";
					readonly LEAD: "o-lead";
					readonly LEFT_RIGHT: "o-left-right";
					readonly LIKE: "o-like";
					readonly LINK_SETTINGS: "o-link-settings";
					readonly LINK: "o-link";
					readonly LINKS_LIST: "o-links-list";
					readonly LOCATION_TIME: "o-location-time";
					readonly LOCATION: "o-location";
					readonly LOG_IN: "o-log-in";
					readonly LOG_OUT: "o-log-out";
					readonly LOWER_RIGHT_ARROW: "o-lower-right-arrow";
					readonly MAGIC_WAND: "o-magic-wand";
					readonly MAIL_COUNTER: "o-mail-counter";
					readonly MAIL_FORWARD: "o-mail-forward";
					readonly MAIL_IN_PROGRESS: "o-mail-in-progress";
					readonly MAIL_OPEN: "o-mail-open";
					readonly MAIL_RETURN: "o-mail-return";
					readonly MAIL_SEND: "o-mail-send";
					readonly MAIL: "o-mail";
					readonly MAIN_TOOL: "o-main-tool";
					readonly MAP: "o-map";
					readonly MARKET: "o-market";
					readonly MAXIMIZE: "o-maximize";
					readonly MAXIMIZE_2: "o-maximize-2";
					readonly MAX: "o-max";
					readonly MEETING_POINT: "o-meeting-point";
					readonly MENTION: "o-mention";
					readonly MESSAGE: "o-message";
					readonly MESSAGES: "o-messages";
					readonly MESSENGER_META: "o-messenger-meta";
					readonly MESSENGER: "o-messenger";
					readonly MICROPHONE_OFF: "o-microphone-off";
					readonly MICROPHONE_ON: "o-microphone-on";
					readonly MINIMIZE: "o-minimize";
					readonly MINIMIZE_2: "o-minimize-2";
					readonly MOBILE_CONSTRUCTOR: "o-mobile-constructor";
					readonly MOBILE_SERVICE: "o-mobile-service";
					readonly MOBILE_STARS: "o-mobile-stars";
					readonly MOBILE: "o-mobile";
					readonly MODERATOR: "o-moderator";
					readonly MONEY: "o-money";
					readonly MOON: "o-moon";
					readonly MOVE_TO_CHECKLIST: "o-move-to-checklist";
					readonly MOVE_TO: "o-move-to";
					readonly MULTICHOICE_OFF: "o-multichoice-off";
					readonly MULTICHOICE_ON: "o-multichoice-on";
					readonly MUSIC: "o-music";
					readonly MY_DEALS: "o-my-deals";
					readonly MY_PLAN: "o-my-plan";
					readonly NEUTRAL: "o-neutral";
					readonly NEW_MESSAGE: "o-new-message";
					readonly NEWSFEED: "o-newsfeed";
					readonly NEXT: "o-next";
					readonly NO_WIFI: "o-no-wifi";
					readonly NON_FAVORITE: "o-non-favorite";
					readonly NOTE: "o-note";
					readonly NOTIFICATION_OFF: "o-notification-off";
					readonly NOTIFICATION_SETTINGS: "o-notification-settings";
					readonly NOTIFICATION_WITH_CROSS: "o-notification-with-cross";
					readonly NOTIFICATION: "o-notification";
					readonly NUMBERED_LIST: "o-numbered-list";
					readonly OBSERVER: "o-observer";
					readonly ONLINE_BOOKING: "o-online-booking";
					readonly OPEN_CHANNELS: "o-open-channels";
					readonly OPEN_CHANNELS_CROSS: "o-open-channels-cross";
					readonly OPEN_CHAT: "o-open-chat";
					readonly CHATS_WITH_CHECK: "o-chats-with-check";
					readonly REPLY: "o-reply";
					readonly PACKAGE: "o-package";
					readonly PALETTE: "o-palette";
					readonly PARTNER_NFC: "o-partner-nfc";
					readonly PATH: "o-path";
					readonly PAYMENT_TERMINAL: "o-payment-terminal";
					readonly PAYMENT: "o-payment";
					readonly PERSON_CHECKS: "o-person-checks";
					readonly PERSON_DESCENDING: "o-person-descending";
					readonly PERSON_SEARCH: "o-person-search";
					readonly PERSON_SETTINGS: "o-person-settings";
					readonly PERSON_SPEAK: "o-person-speak";
					readonly PERSON: "o-person";
					readonly PHONE_ADD: "o-phone-add";
					readonly PHONE_BROKEN: "o-phone-broken";
					readonly PHONE_DOWN: "o-phone-down";
					readonly PHONE_IN: "o-phone-in";
					readonly PHONE_OUT: "o-phone-out";
					readonly PHONE_UP: "o-phone-up";
					readonly PIN_LIST: "o-pin-list";
					readonly PIN: "o-pin";
					readonly PING: "o-ping";
					readonly PITCH_ZOOM: "o-pitch-zoom";
					readonly PLANNING: "o-planning";
					readonly POINT_LEFT: "o-point-left";
					readonly POINT_RIGHT: "o-point-right";
					readonly POWER: "o-power";
					readonly PRINTER: "o-printer";
					readonly PROCESSES: "o-processes";
					readonly PRODUCT: "o-product";
					readonly PROMPT_LIBRARY: "o-prompt-library";
					readonly PROMPT_VAR: "o-prompt-var";
					readonly PULSE: "o-pulse";
					readonly QR_CODE: "o-qr-code";
					readonly QUANTITY: "o-quantity";
					readonly QUESTION_L: "o-question-l";
					readonly QUESTION: "o-question";
					readonly QUOTE: "o-quote";
					readonly RECORD_VIDEO: "o-record-video";
					readonly REDO: "o-redo";
					readonly REFRESH: "o-refresh";
					readonly RELATED_TASKS: "o-related-tasks";
					readonly REMOVE_PERSON: "o-remove-person";
					readonly REPEAT_CYCLE: "o-repeat-cycle";
					readonly REPEAT_SALES: "o-repeat-sales";
					readonly REPEAT: "o-repeat";
					readonly RESUME: "o-resume";
					readonly ROBOT: "o-robot";
					readonly ROCKET: "o-rocket";
					readonly RUNNING_MAN: "o-running-man";
					readonly SAD: "o-sad";
					readonly SALE_TAG: "o-sale-tag";
					readonly SCREEN: "o-screen";
					readonly SCRUM: "o-scrum";
					readonly SEARCH: "o-search";
					readonly SEND: "o-send";
					readonly SENDED: "o-sended";
					readonly SERVICES: "o-services";
					readonly SET_COLUMNS: "o-set-columns";
					readonly SETTINGS: "o-settings";
					readonly SHARE_TASK: "o-share-task";
					readonly SHARE: "o-share";
					readonly SHIELD_ATTENTION: "o-shield-attention";
					readonly SHIELD_CHECKED: "o-shield-checked";
					readonly SHIELD: "o-shield";
					readonly SHOPPING_CART: "o-shopping-cart";
					readonly SHUFFLE: "o-shuffle";
					readonly SICK: "o-sick";
					readonly SIGMA_SUMM: "o-sigma-summ";
					readonly SIGN: "o-sign";
					readonly SMART_ACTIVITY: "o-smart-activity";
					readonly SMART_PROCESS: "o-smart-process";
					readonly SMILE: "o-smile";
					readonly SMS: "o-sms";
					readonly SORT_ACTIVITY: "o-sort-activity";
					readonly SORT_CALENDAR: "o-sort-calendar";
					readonly SOUND_OFF: "o-sound-off";
					readonly SOUND_ON: "o-sound-on";
					readonly SPEAKER: "o-speaker";
					readonly SPEED_0_5: "o-speed-0_5";
					readonly SPEED_0_7: "o-speed-0_7";
					readonly SPEED_1: "o-speed-1";
					readonly SPEED_1_2: "o-speed-1_2";
					readonly SPEED_1_5: "o-speed-1_5";
					readonly SPEED_1_7: "o-speed-1_7";
					readonly SPEED_2: "o-speed-2";
					readonly SPEED_METER: "o-speed-meter";
					readonly SPORT_MARATHON: "o-sport-marathon";
					readonly STAGE_MINUS: "o-stage-minus";
					readonly STAGE_PLUS: "o-stage-plus";
					readonly STAGE: "o-stage";
					readonly STAGES: "o-stages";
					readonly STOCK: "o-stock";
					readonly STOP_HAND_CROSSED: "o-stop-hand-crossed";
					readonly STOP_HAND: "o-stop-hand";
					readonly STORAGE: "o-storage";
					readonly STRESS: "o-stress";
					readonly STRIKETHROUGH: "o-strikethrough";
					readonly STRUCTURE_HORIZONTAL: "o-structure-horizontal";
					readonly STRUCTURE_VERTICAL: "o-structure-vertical";
					readonly SUBTASK: "o-subtask";
					readonly SUITCASE: "o-suitcase";
					readonly SUN: "o-sun";
					readonly SWITCH_CAMERA: "o-switch-camera";
					readonly SWITCHER: "o-switcher";
					readonly TABLET: "o-tablet";
					readonly TAG: "o-tag";
					readonly TARIFF_SCANER: "o-tariff-scaner";
					readonly TASK_LIST: "o-task-list";
					readonly TASK: "o-task";
					readonly TELEGRAM: "o-telegram";
					readonly TELEPHONY: "o-telephony";
					readonly TEXT: "o-text";
					readonly THEME: "o-theme";
					readonly THREAD_SINGLE: "o-thread-single";
					readonly THREAD: "o-thread";
					readonly TIMELINE: "o-timeline";
					readonly TIMER_DOT: "o-timer-dot";
					readonly TIMER: "o-timer";
					readonly TOPIC: "o-topic";
					readonly TRANSLATION: "o-translation";
					readonly TRASHCAN: "o-trashcan";
					readonly TREND_DOWN: "o-trend-down";
					readonly TREND_UP: "o-trend-up";
					readonly UNDERLINE: "o-underline";
					readonly UNDO: "o-undo";
					readonly UNLINK: "o-unlink";
					readonly UNPIN: "o-unpin";
					readonly UPLOAD_DOCUMENT: "o-upload-document";
					readonly UPLOAD_FILE: "o-upload-file";
					readonly UPLOAD: "o-upload";
					readonly USER_MASK: "o-user-mask";
					readonly VACATION: "o-vacation";
					readonly WALLET: "o-wallet";
					readonly WHATSAPP: "o-whatsapp";
					readonly WIFI: "o-wifi";
					readonly WINDOW_FLAG: "o-window-flag";
					readonly WINDOW_RING: "o-window-ring";
					readonly YANDEX_MAPS: "o-yandex-maps";
					readonly ZOOM_IN: "o-zoom-in";
					readonly ZOOM_OUT: "o-zoom-out";
					readonly ARROW_DOWN_L: "arrow-down-l";
					readonly ARROW_DOWN_M: "arrow-down-m";
					readonly ARROW_DOWN_S: "arrow-down-s";
					readonly ARROW_DOWN_XS: "arrow-down-xs";
					readonly ARROW_LEFT_L: "arrow-left-l";
					readonly ARROW_LEFT_M: "arrow-left-m";
					readonly ARROW_LEFT_S: "arrow-left-s";
					readonly ARROW_LEFT_XS: "arrow-left-xs";
					readonly ARROW_RIGHT_L: "arrow-right-l";
					readonly ARROW_RIGHT_M: "arrow-right-m";
					readonly ARROW_RIGHT_S: "arrow-right-s";
					readonly ARROW_RIGHT_XS: "arrow-right-xs";
					readonly ARROW_TOP_L: "arrow-top-l";
					readonly ARROW_TOP_M: "arrow-top-m";
					readonly ARROW_TOP_S: "arrow-top-s";
					readonly ARROW_TOP_XS: "arrow-top-xs";
					readonly BAN_L: "ban-l";
					readonly BAN_M: "ban-m";
					readonly BAN_S: "ban-s";
					readonly BAN_XS: "ban-xs";
					readonly CHECK_L: "check-l";
					readonly CHECK_M: "check-m";
					readonly CHECK_S: "check-s";
					readonly CHECK_XS: "check-xs";
					readonly CHEVRON_DOWN_L: "chevron-down-l";
					readonly CHEVRON_DOWN_M: "chevron-down-m";
					readonly CHEVRON_DOWN_S: "chevron-down-s";
					readonly CHEVRON_DOWN_XS: "chevron-down-xs";
					readonly CHEVRON_LEFT_L: "chevron-left-l";
					readonly CHEVRON_LEFT_M: "chevron-left-m";
					readonly CHEVRON_LEFT_S: "chevron-left-s";
					readonly CHEVRON_LEFT_XS: "chevron-left-xs";
					readonly CHEVRON_RIGHT_L: "chevron-right-l";
					readonly CHEVRON_RIGHT_M: "chevron-right-m";
					readonly CHEVRON_RIGHT_S: "chevron-right-s";
					readonly CHEVRON_RIGHT_XS: "chevron-right-xs";
					readonly CHEVRON_TOP_L: "chevron-top-l";
					readonly CHEVRON_TOP_M: "chevron-top-m";
					readonly CHEVRON_TOP_S: "chevron-top-s";
					readonly CHEVRON_TOP_XS: "chevron-top-xs";
					readonly COLLAPSE_L: "collapse-l";
					readonly COLLAPSE_M: "collapse-m";
					readonly COLLAPSE_S: "collapse-s";
					readonly COLLAPSE_XS: "collapse-xs";
					readonly CROSS_L: "cross-l";
					readonly CROSS_M: "cross-m";
					readonly CROSS_S: "cross-s";
					readonly CROSS_XS: "cross-xs";
					readonly DRAG_L: "drag-l";
					readonly DRAG_M: "drag-m";
					readonly DRAG_S: "drag-s";
					readonly DRAG_XS: "drag-xs";
					readonly EDIT_L: "edit-l";
					readonly EDIT_M: "edit-m";
					readonly EDIT_S: "edit-s";
					readonly EDIT_XS: "edit-xs";
					readonly EXCLAMATION_L: "exclamation-l";
					readonly EXCLAMATION_M: "exclamation-m";
					readonly EXCLAMATION_S: "exclamation-s";
					readonly EXCLAMATION_XS: "exclamation-xs";
					readonly EXCLAMATION_CIRCLE: "o-exclamation-circle";
					readonly EXPAND_L: "expand-l";
					readonly EXPAND_M: "expand-m";
					readonly EXPAND_S: "expand-s";
					readonly EXPAND_XS: "expand-xs";
					readonly FILTER_2_L: "filter-2-l";
					readonly FILTER_2_M: "filter-2-m";
					readonly FILTER_2_S: "filter-2-s";
					readonly FILTER_2_XS: "filter-2-xs";
					readonly GO_TO_L: "go-to-l";
					readonly GO_TO_M: "go-to-m";
					readonly GO_TO_S: "go-to-s";
					readonly GO_TO_XS: "go-to-xs";
					readonly LOCK_L: "lock-l";
					readonly LOCK_M: "lock-m";
					readonly LOCK_S: "lock-s";
					readonly LOCK_XS: "lock-xs";
					readonly LOCK_2: "lock-2";
					readonly MINUS_L: "minus-l";
					readonly MINUS_M: "minus-m";
					readonly MINUS_S: "minus-s";
					readonly MINUS_XS: "minus-xs";
					readonly MORE_L: "more-l";
					readonly MORE_M: "more-m";
					readonly MORE_S: "more-s";
					readonly MORE_XS: "more-xs";
					readonly PAUSE_L: "pause-l";
					readonly PAUSE_M: "pause-m";
					readonly PAUSE_S: "pause-s";
					readonly PAUSE_XS: "pause-xs";
					readonly PLAY_L: "play-l";
					readonly PLAY_M: "play-m";
					readonly PLAY_S: "play-s";
					readonly PLAY_XS: "play-xs";
					readonly PLUS_L: "plus-l";
					readonly PLUS_M: "plus-m";
					readonly PLUS_S: "plus-s";
					readonly PLUS_XS: "plus-xs";
					readonly STOP_L: "stop-l";
					readonly STOP_M: "stop-m";
					readonly STOP_S: "stop-s";
					readonly STOP_XS: "stop-xs";
					readonly UNLOCK_L: "unlock-l";
					readonly UNLOCK_M: "unlock-m";
					readonly UNLOCK_S: "unlock-s";
					readonly UNLOCK_XS: "unlock-xs";
					readonly SETTINGS_L: "settings-l";
					readonly SETTINGS_M: "settings-m";
					readonly SETTINGS_S: "settings-s";
					readonly SETTINGS_XS: "settings-xs";
					readonly AI_PROCESS: "ai-process";
					readonly AUTO_SELECTION: "auto-selection";
					readonly BUSINESS_PROCESS_MONEY: "business-process-money";
					readonly CALL_BACK: "call-back";
					readonly COLLAB_ADD: "collab-add";
					readonly CONTACT_DETAILS: "contact-details";
					readonly CONTRAST: "contrast";
					readonly CRM_FIELD_EXCEPT: "crm-field-except";
					readonly CRM_FIELD_LINKED: "crm-field-linked";
					readonly CRM_FIELD_SIMPLE: "crm-field-simple";
					readonly CUSTOMIZATION: "customization";
					readonly DDOS_ATTACK: "ddos-attack";
					readonly DELETE_EVENT: "delete-event";
					readonly DELIVERY_WITH_ITEM: "delivery-with-item";
					readonly DIGITS_24: "digits-24";
					readonly DOTS: "dots";
					readonly FEEDBACK_FORM: "feedback-form";
					readonly IP_ADDRESS: "ip-address";
					readonly IP_ADDRESS_CROSSED: "ip-address-crossed";
					readonly LETTER_SORT_DOWN: "letter-sort-down";
					readonly LETTER_SORT_UP: "letter-sort-up";
					readonly LIST_AI: "list-ai";
					readonly LOGO_ANDROID: "logo-android";
					readonly LOGO_APPLE: "logo-apple";
					readonly MULTI_PAGE_FORM: "multi-page-form";
					readonly NO_SCREENSHOT: "no-screenshot";
					readonly ONLINE_EVENTS: "online-events";
					readonly PAYMENT_AND_DELIVERY: "o-payment-and-delivery";
					readonly PERSONAL_FORM: "personal-form";
					readonly PRIVATE_MESSAGE: "private-message";
					readonly PROCESS: "process";
					readonly PROCESS_STOP: "process-stop";
					readonly PRODUCTS_CUBE: "products-cube";
					readonly PRODUCTS_PAYMENT: "products-payment";
					readonly PRODUCTS_PHOTO: "products-photo";
					readonly PRODUCTS_SHIRT: "products-shirt";
					readonly PRODUCTS_QUICK_CRM_FILL: "products-quick-crm-fill";
					readonly RECEIPT: "receipt";
					readonly RECEIPT_NOTE: "receipt-note";
					readonly RECORD_ON: "record-on";
					readonly REGISTRATION_ON_SITE: "registration-on-site";
					readonly SCREEN_PHONE: "screen-phone";
					readonly SERVER_SETTINGS: "server-settings";
					readonly SPEAKER_ADD: "speaker-add";
					readonly TEMPLATE_TASK: "template-task";
					readonly TEXT_FORMAT_BOTTOM: "text-format-bottom";
					readonly TEXT_FORMAT_CANCEL: "text-format-cancel";
					readonly TEXT_FORMAT_TOP: "text-format-top";
					readonly TEXT_FORMAT_TOP_LEFT: "text-format-top-left";
					readonly TEXT_FORMAT_TOP_RIGHT: "text-format-top-right";
					readonly TRAINEE: "trainee";
					readonly USER_PROFILE: "user-profile";
					readonly VERIFICATION: "verification";
					readonly VIRTUAL_SERVER: "virtual-server";
					readonly VIRTUAL_STORAGE: "virtual-storage";
					readonly VK_LEAD_FORM: "vk-lead-form";
					readonly WATERMARK: "watermark";
					readonly WIKI: "wiki";
					readonly POLL: "poll";
					readonly ACTION_REQUIRED: "action-required";
					readonly AI_INTERNET_SEARCH: "ai-internet-search";
					readonly AI_REFLECTION: "ai-reflection";
					readonly CONTACT_CENTER: "contact-center";
					readonly DELETE_PERSON: "delete-person";
					readonly DIGITS_123: "digits123";
					readonly LOCATION_PLUS: "o-location-plus";
					readonly TRANSCRIPTION: "transcription";
					readonly AUTO_CHECK_IN: "auto-check-in";
					readonly BROOM: "broom";
					readonly CHECK_DEFERRED: "check-deferred";
					readonly CHECK_IN_CANCEL: "check-in-cancel";
					readonly CHECK_IN_NEGATIVE: "check-in-negative";
					readonly COMPASS: "compass";
					readonly FACE_IDENT: "face-ident";
					readonly FINGERPRINT: "fingerprint";
					readonly GRAPHS_SETTINGS: "graphs-settings";
					readonly KEYBOARD: "o-keyboard";
					readonly MEDIA_MESSAGE: "media-message";
					readonly MOBILE_SELECTED: "mobile-selected";
					readonly NO_COMPASS: "no-compass";
					readonly PERSON_DETECT: "person-detect";
					readonly REPLY_ALL: "reply-all";
					readonly SCREEN_SELECTED: "screen-selected";
					readonly SCREEN_SHARE_PAUSE: "screen-share-pause";
					readonly SIGN_DEFAULT: "sign-default";
					readonly SIZE_W_L: "size-w-l";
					readonly STATISTICS_ARROW: "statistics-arrow";
					readonly STICKER: "sticker";
					readonly BROWSER: "browser";
					readonly MORE_VERTICAL_XS: "more-vertical-xs";
					readonly MORE_VERTICAL_S: "more-vertical-s";
					readonly MORE_VERTICAL_M: "more-vertical-m";
					readonly MORE_VERTICAL_L: "more-vertical-l";
					readonly DATABASE: "o-database";
					readonly CLIENT_CHAT: "o-client-chat";
					readonly LEGAL_PROCESSES: "o-legal-processes";
					readonly MARKETING: "o-marketing";
					readonly ROLES_LIBRARY: "o-roles-library";
					readonly AI_ROBOT: "o-ai-robot";
					readonly CONDITION: "o-condition";
					readonly DATA_READING: "o-data-reading";
					readonly FRAME_CREATE: "o-frame-create";
					readonly MCP: "o-mcp";
					readonly MCP_LETTERS: "o-mcp-letters";
					readonly MERGE: "o-merge";
					readonly STICKER_SMILE: "o-sticker-smile";
					readonly CLIENT_LETTER: "o-client-letter";
					readonly CONNECTION: "o-connection";
					readonly COPIED: "o-copied";
					readonly CRM_ONLINE_STORE: "o-crm-online-store";
					readonly CRM_PAYMENT_AND_DELIVERY: "o-crm-payment-and-delivery";
					readonly LIGHTNING_PLUS: "o-lightning-plus";
					readonly UNC_1: "o-unc-1";
					readonly DOCUMENT_SIGN: "o-document-sign";
					readonly BLACK_LIST: "o-black-list";
					readonly IMPORTANT_TASK: "o-important-task";
					readonly ADD_DATABASE: "o-add-database";
					readonly BANK_CARD: "o-bank-card";
					readonly CIRCLECHECK_FORWARD: "o-circlecheck-forward";
					readonly CROWN_1: "o-crown-1";
					readonly DIAL_10: "o-dial-10";
					readonly DIAL_20: "o-dial-20";
					readonly DOCUMENT_LINK: "o-document-link";
					readonly DOCUMENT_PRINT: "o-document-print";
					readonly LIST_AI_2: "o-list-ai-2";
					readonly PARTS_RECORD: "o-parts-record";
					readonly PARTS_RECORD_PLAY: "o-parts-record-play";
					readonly PARTS_RECORD_STOP: "o-parts-record-stop";
					readonly PLANNING_2: "o-planning-2";
					readonly SEEN_ITEMS: "o-seen-items";
					readonly SHOP_ORDER: "o-shop-order";
					readonly SSO: "o-sso";
					readonly TABLE: "o-table";
					readonly TASK_FIRE: "o-task-fire";
					readonly UNIVERSAL_ACCESS: "o-universal-access";
					readonly VISITED_ITEMS: "o-visited-items";
					readonly WEBHOOK: "o-webhook";
					readonly TEXT_FORMAT_RESET: "o-text-format-reset";
					readonly SPOILER: "o-spoiler";
					readonly OPEN_NEW: "o-open-new";
					readonly LIST_VIEWER: "o-list-viewer";
					readonly VIDEO_RECORD_2: "o-video-record-2";
					readonly THREE_PERSONS_CHECK: "o-three-persons-check";
					readonly PACKAGE_RECEIVE: "o-package-receive";
					readonly PACKAGE_CANCEL: "o-package-cancel";
					readonly LOWER_LEFT_ARROW: "o-lower-left-arrow";
					readonly MAIL_PLUS: "o-mail-plus";
					readonly MESSAGES_MULTI: "o-messages-multi";
					readonly CRM_FORM: "o-crm-form";
					readonly BITRIX_GPT: "bitrix-gpt";
					readonly RECENT_ITEMS: "o-recent-items";
					readonly SET_KANBAN: "o-set-kanban";
					readonly TEMPLATE_PLUS: "o-template-plus";
					readonly O_TEMPLATE_TASK: "o-template-task";
					readonly COOKIES: "o-cookies";
					readonly PAGES: "o-pages";
					readonly VIBECODE_CATALOG: "o-vibecode-catalog";
					readonly VIBE_BLACKHOLE: "o-vibe-blackhole";
					readonly COMMANDS: "o-commands";
					readonly FILE_WITH_CALENDAR: "o-file-with-calendar";
					readonly FILE_WITH_CROWN: "o-file-with-crown";
					readonly FILE_WITH_PERSON: "o-file-with-person";
					readonly NO_CLOUD_SYNC: "o-no-cloud-sync";
					readonly A_LETTER_SORT_DOWN: "o-a-letter-sort-down";
					readonly A_LETTER_SORT_UP: "o-a-letter-sort-up";
					readonly ADD_TO_CHAT: "o-add-to-chat";
					readonly AI_PROJECTS: "o-ai-projects";
					readonly AI_PROJECTS_2: "o-ai-projects-2";
					readonly AI_STARS_QUESTION_2: "o-ai-stars-question-2";
					readonly AI_TWO_STARS: "o-ai-two-stars";
					readonly ALIGN_IMAGE_CENTER: "o-align-image-center";
					readonly ALIGN_IMAGE_LEFT: "o-align-image-left";
					readonly ALIGN_IMAGE_RIGHT: "o-align-image-right";
					readonly BACK: "o-back";
					readonly BALL_ONE: "o-ball-one";
					readonly BEER: "o-beer";
					readonly BITRIX_GPT_ROUND: "o-bitrix-gpt-round";
					readonly BLOCK_INSERTION: "o-block-insertion";
					readonly BOOK_OPEN: "o-book-open";
					readonly BOTTOM_TOP_COLLAPSE_L: "o-bottom-top-collapse-l";
					readonly BOTTOM_TOP_COLLAPSE_M: "o-bottom-top-collapse-m";
					readonly BOTTOM_TOP_COLLAPSE_S: "o-bottom-top-collapse-s";
					readonly BOTTOM_TOP_COLLAPSE_XS: "o-bottom-top-collapse-xs";
					readonly BRANCH_NETWORK: "o-branch-network";
					readonly CAKE_CELEBRATING: "o-cake-celebrating";
					readonly CHANGE_PLACES: "o-change-places";
					readonly CLAW: "o-claw";
					readonly CLOUD_SYNC_CROSS: "o-cloud-sync-cross";
					readonly COLLECTION: "o-collection";
					readonly COLUMNS_SIDEBAR_PENDING_LEFT: "o-columns-sidebar-pending-left";
					readonly COMPANY_PLUS: "o-company-plus";
					readonly COMPANY_SEND: "o-company-send";
					readonly CONTACT_SEND: "o-contact-send";
					readonly COPY_LINK: "o-copy-link";
					readonly CORE: "o-core";
					readonly CRM_OPTIONAL_ACCEPTED: "o-crm-optional-accepted";
					readonly CRM_OPTIONAL_NOT_ACCEPTED: "o-crm-optional-not-accepted";
					readonly CRM_REQUIRED_CONSENT: "o-crm-required-consent";
					readonly CROWN_FORWARD: "o-crown-forward";
					readonly CUP_WINNER: "o-cup-winner";
					readonly DEEP_SEARCH_AI: "o-deep-search-ai";
					readonly DESKTOP_MACOS: "o-desktop-macos";
					readonly DESKTOP_WINDOWS: "o-desktop-windows";
					readonly DISCOUNT: "o-discount";
					readonly DO_NOT_USE_CAPTCHA: "o-do-not-use-captcha";
					readonly EMPLOYEE: "o-employee";
					readonly EXCEL: "o-excel";
					readonly EXPORT: "o-export";
					readonly FILL_OUT_AGAIN: "o-fill-out-again";
					readonly FLOWER: "o-flower";
					readonly FOLDERS: "o-folders";
					readonly FUNCTION: "o-function";
					readonly GALAXY: "o-galaxy";
					readonly GALAXY_SERVER: "o-galaxy-server";
					readonly GRAPHS_LINK: "o-graphs-link";
					readonly HANDSHAKE_SEND: "o-handshake-send";
					readonly HEADLINES: "o-headlines";
					readonly HEADLINES_H1: "o-headlines-h1";
					readonly HEADLINES_H2: "o-headlines-h2";
					readonly HEADLINES_H3: "o-headlines-h3";
					readonly HEADLINES_H4: "o-headlines-h4";
					readonly HEADLINES_H5: "o-headlines-h5";
					readonly HIDE_1: "o-hide-1";
					readonly HIDE_2: "o-hide-2";
					readonly IMAGE_SMALL: "o-image-small";
					readonly IMPORT: "o-import";
					readonly LEAD_SEND: "o-lead-send";
					readonly LIBRARY_BASE: "o-library-base";
					readonly LINK_UPDATE: "o-link-update";
					readonly LIST_TASKS_ADD: "o-list-tasks-add";
					readonly LOGIN_HISTORY: "o-login-history";
					readonly MARTINI_GLASS: "o-martini-glass";
					readonly MESSAGE_TO: "o-message-to";
					readonly MESSENGER_SEND: "o-messenger-send";
					readonly MICROPHONE_AI: "o-microphone-ai";
					readonly MICROPHONE_SOUNDS_AI: "o-microphone-sounds-ai";
					readonly MOBILE_FILL: "o-mobile-fill";
					readonly MONEY_PRIZE: "o-money-prize";
					readonly MY_DEALS_SEND: "o-my-deals-send";
					readonly ONLINE_BANK: "o-online-bank";
					readonly OPEN_SEQUENCE: "o-open-sequence";
					readonly OUTLINE_ICON_BUSINESS_PROCESS_PROGRESS: "o-outline-icon-business-process-progress";
					readonly PERSON_MENTION: "o-person-mention";
					readonly PERSON_OFFICE: "o-person-office";
					readonly PLAY_WAVES: "o-play-waves";
					readonly PLUG_LEFT: "o-plug-left";
					readonly PLUG_RIGHT: "o-plug-right";
					readonly PREVIOUS: "o-previous";
					readonly RADIANT: "o-radiant";
					readonly RECENT_CARDS: "o-recent-cards";
					readonly RECENT_CHATS: "o-recent-chats";
					readonly RECORD_VIDEO_AI: "o-record-video-ai";
					readonly REDIRECT: "o-redirect";
					readonly REVEAL_1: "o-reveal-1";
					readonly REVEAL_2: "o-reveal-2";
					readonly SAVE_TEMPLATE: "o-save-template";
					readonly SAVE_TEMPLATE_PLUS: "o-save-template-plus";
					readonly SCREEN_NO_SHARE: "o-screen-no-share";
					readonly SCREEN_SHARE: "o-screen-share";
					readonly SEARCH_AND_RAG: "o-search-and-rag";
					readonly SEND_VIA_BITRIX: "o-send-via-bitrix";
					readonly SERVICE: "o-service";
					readonly SIGNAL: "o-signal";
					readonly SLASH: "o-slash";
					readonly START_EDUCATION: "o-start-education";
					readonly STRESS_NO: "o-stress-no";
					readonly SUBSCRIPT: "o-subscript";
					readonly SUBSCRIPTION: "o-subscription";
					readonly SUPERSCRIPT: "o-superscript";
					readonly SWITCH_DEVICE: "o-switch-device";
					readonly TARIFF: "o-tariff";
					readonly TEAMS: "o-teams";
					readonly THREADS: "o-threads";
					readonly THREE_SQUARES: "o-three-squares";
					readonly TOP_BOTTOM_EXPAND_L: "o-top-bottom-expand-l";
					readonly TOP_BOTTOM_EXPAND_M: "o-top-bottom-expand-m";
					readonly TOP_BOTTOM_EXPAND_S: "o-top-bottom-expand-s";
					readonly TOP_BOTTOM_EXPAND_XS: "o-top-bottom-expand-xs";
					readonly TRASHCAN_TIMER: "o-trashcan-timer";
					readonly VIBE_PLUS: "o-vibe-plus";
					readonly VIBECODE: "o-vibecode";
					readonly VIDEO_RECORD: "o-video-record";
					readonly VIDEO_RECORD_3: "o-video-record-3";
					readonly VIDEO_RECORD_4: "o-video-record-4";
					readonly VIDEO_RECORD_5: "o-video-record-5";
					readonly VOICE_TO_MESSAGE: "o-voice-to-message";
					readonly BI_EDIT: "o-bi-edit";
					readonly BUSINESS_PROCESS_AI: "o-business-process-ai";
					readonly CAT: "o-cat";
					readonly CODE_DOTS: "o-code-dots";
					readonly COWORK_CODE: "o-cowork-code";
					readonly CRM_ANALYTICS: "o-crm-analytics";
					readonly IMAGE_AI: "o-image-ai";
					readonly MANEKI_NEKO: "o-maneki-neko";
					readonly MIC_SCRIPT: "o-mic-script";
					readonly NODE_POOL: "o-node-pool";
					readonly PERSONAL_DATA_CONSENT: "o-personal-data-consent";
					readonly PIN_YOURSELF: "o-pin-yourself";
					readonly SEGMENT_SALES: "o-segment-sales";
					readonly SEGMENT_SALES_AI: "o-segment-sales-ai";
					readonly TEXT_FORMATTING: "o-text-formatting";
					readonly UNPIN_YOURSELF: "o-unpin-yourself";
					readonly VOICE_TO_MESSAGE_AI: "o-voice-to-message-ai";
				}>;
				AirButtonStyle: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").AirButtonStyle;
				ButtonSize: typeof import("../../../../../../../../../ui/install/js/ui/buttons/src").ButtonSize;
				CAPTION_CLASS: string;
			}, {}, {
				canCancel(): boolean;
				sectionCaption(): string;
				hasStorageAvatar(): boolean;
				storageAvatarType(): string;
				storageAvatarOptions(): Record<string, string | number>;
				storageAvatarKey(): string;
				hasFold(): boolean;
				foldAttrs(): Record<string, string | null>;
				hasRowsToggle(): boolean;
				percent(): number;
				isStoppedForSpace(): boolean;
				hasProblem(): boolean;
				statusText(): string;
				statusClass(): string;
				isPercentOnBar(): boolean;
				isStatusOnlyForReader(): boolean;
				onFillClip(): Record<string, string>;
				isMoving(): boolean;
				fillClass(): string;
				showProgress(): boolean;
				cancelAriaLabel(): string;
				getTopLevelItems: () => (queueId: string) => BX.Disk.DockedUploaderInternal.ItemView[];
				queueProgress: () => (queueId: string) => ByteProgress;
			}, {
				testId(suffix: string): string;
				applyCancelAriaLabel(): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("cancelQueue" | "cancelPending" | "toggleRows")[], "cancelQueue" | "cancelPending" | "toggleRows", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				queue: {
					type: BX.Vue3.PropType<BX.Disk.DockedUploaderInternal.QueueView | null>;
					default: null;
				};
				fallbackLabel: {
					type: StringConstructor;
					default: string;
				};
				awaitingParams: {
					type: BooleanConstructor;
					default: boolean;
				};
				caption: {
					type: StringConstructor;
					default: string;
				};
				rowsCollapsed: {
					type: BooleanConstructor;
					default: null;
				};
				rowsLabel: {
					type: StringConstructor;
					default: string;
				};
			}>> & Readonly<{
				onCancelQueue?: ((...args: any[]) => any) | undefined;
				onCancelPending?: ((...args: any[]) => any) | undefined;
				onToggleRows?: ((...args: any[]) => any) | undefined;
			}>, {
				caption: string;
				queue: BX.Disk.DockedUploaderInternal.QueueView | null;
				fallbackLabel: string;
				awaitingParams: boolean;
				rowsCollapsed: boolean;
				rowsLabel: string;
			}, {}, {
				Avatar: import("ui.vue3").BitrixVueComponentProps;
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
				UiButton: import("ui.vue3").BitrixVueComponentProps | {
					button: import("../../../../../../../../../ui/install/js/ui/buttons/src").Button | null;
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
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		LiveRegion: BX.Vue3.DefineComponent<{}, {}, {
			politeText: string;
			assertiveText: string;
			pendingPolite: string[];
			pendingAssertive: string[];
		}, {}, {
			onAnnounce(announcement: Announcement): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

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
		setIcon(icon: string | null | undefined, iconPosition?: 'right' | 'left'): this;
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
		getValue(): number;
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

	class Chip {
		static "__#private@#instances": WeakMap<HTMLElement, Chip>;
		static getByNode(node: HTMLElement): Chip | null;
		constructor(options?: ChipOptions);
		render(): HTMLElement;
		getWrapper(): HTMLElement | null;
		setSize(size: string): void;
		getSize(): string;
		setDesign(design: string): void;
		getDesign(): string;
		setIcon(icon: string | null): void;
		getIcon(): string | null;
		setIconColor(color: string | null): void;
		getIconColor(): string | null;
		setIconBackground(background: string | null): void;
		getIconBackground(): string | null;
		setImage(image: ChipImage | null): void;
		getImage(): ChipImage | null;
		setImages(images: ChipImage[]): void;
		getImages(): ChipImage[];
		setText(text: string): void;
		getText(): string;
		setRounded(rounded: boolean): void;
		isRounded(): boolean;
		setCollapsed(collapsed: boolean): void;
		isCollapsed(): boolean;
		setWithClear(withClear: boolean): void;
		isWithClear(): boolean;
		setDropdown(dropdown: boolean): void;
		isDropdown(): boolean;
		setDropdownActive(active: boolean): void;
		isDropdownActive(): boolean;
		setLock(lock: boolean): void;
		isLock(): boolean;
		setCompact(compact?: boolean): void;
		isCompact(): boolean;
		setTrimmable(trimmable: boolean): void;
		isTrimmable(): boolean;
		setOnClick(callback: Function | null): void;
		setOnClear(callback: Function | null): void;
		destroy(): void;
	}

	/**
	 * @memberof BX.Main
	 */
	class Popup extends BX.Event.EventEmitter {
		private static options;
		private static fullscreenStatus;
		private static defaultOptions;
		static setOptions(options: Record<string, string | number>): void;
		static getOption(option: string, defaultValue?: string | number | null): string | number | null | undefined;
		private readonly compatibleMode;
		private params;
		private uniquePopupId;
		private buttons;
		private offsetTop;
		private offsetLeft;
		private firstShow;
		private bordersWidth;
		private bindElementPos;
		private bindElement;
		private closeIcon;
		private resizeIcon;
		private angle;
		private angleArrowElement;
		private overlay;
		private overlayTimeout;
		private titleBar;
		private bindOptions;
		private autoHide;
		private disableScroll;
		private autoHideHandler;
		private isAutoHideBound;
		private closeByEsc;
		private blockBackgroundEsc;
		private isCloseByEscBound;
		private toFrontOnShow;
		private cacheable;
		private destroyed;
		private fixed;
		private width;
		private height;
		private minWidth;
		private minHeight;
		private maxWidth;
		private maxHeight;
		private padding;
		private contentPadding;
		private background;
		private contentBackground;
		private borderRadius;
		private contentBorderRadius;
		private targetContainer;
		private dragOptions;
		private dragged;
		private dragPageX;
		private dragPageY;
		private animationShowClassName;
		private animationCloseClassName;
		private designSystemContext;
		private contentContainer;
		private popupContainer;
		private zIndexComponent;
		private buttonsContainer;
		private resizeContentPos;
		private resizeContentOffset;
		/**
		 * Modern signature: a single options object.
		 */
		constructor(options?: PopupOptions);
		/**
		 * Legacy positional signature `(id, bindElement, params)`. Kept for backward
		 * compatibility: enables compatible mode unless `params.compatibleMode === false`.
		 * `params` is an extensible options bag and may carry legacy keys that are not
		 * part of {@link PopupOptions}.
		 */
		constructor(id: string | null, bindElement?: PopupTarget, params?: PopupLegacyOptions);
		private initializeState;
		subscribeFromOptions(events: {
			[eventName: string]: Function;
		}): void;
		getId(): string;
		isCompatibleMode(): boolean;
		setContent(content: string | Element | Node | undefined): void;
		setButtons(buttons: PopupButton[] | undefined): void;
		getButtons(): PopupButton[];
		getButton(id: string): PopupButton | null;
		setBindElement(bindElement: PopupTarget | undefined): void;
		private getBindElementPos;
		/**
		 * @internal
		 */
		getPositionRelativeToTarget(element: HTMLElement): DOMRect;
		getWindowSize(): {
			innerWidth: number;
			innerHeight: number;
		};
		getWindowScroll(): {
			scrollLeft: number;
			scrollTop: number;
		};
		setAngle(params: PopupAngleOptions | boolean): void;
		private removeAngle;
		private createAngle;
		private setAnglePosition;
		private setAngleOffset;
		private setVerticalAngleOffset;
		private setSideAngleOffset;
		private calculateAngleOffset;
		getWidth(): number | null;
		setWidth(width: number | null | false | undefined): void;
		getHeight(): number | null;
		setHeight(height: number | null | false | undefined): void;
		getMinWidth(): number | null;
		setMinWidth(width: number | null | false | undefined): void;
		getMinHeight(): number | null;
		setMinHeight(height: number | null | false | undefined): void;
		getMaxWidth(): number | null;
		setMaxWidth(width: number | null | false | undefined): void;
		getMaxHeight(): number | null;
		setMaxHeight(height: number | null | false | undefined): void;
		private setWidthProperty;
		private setHeightProperty;
		setPadding(padding: number | null | undefined): void;
		getPadding(): number | null;
		setContentPadding(padding: number | null | undefined): void;
		getContentPadding(): number | null;
		setBorderRadius(radius: string | null | undefined): void;
		getBorderRadius(): string | null;
		setContentBorderRadius(radius: string | null | undefined): void;
		getContentBorderRadius(): string | null;
		setContentColor(color: string | null): void;
		setBackground(background: string | null | undefined): void;
		getBackground(): string | null;
		setContentBackground(background: string | null | undefined): void;
		getContentBackground(): string | null;
		isDestroyed(): boolean;
		setCacheable(cacheable: boolean | undefined): void;
		isCacheable(): boolean;
		static shouldUseFocusTrapByDefault(): boolean;
		getFocusTrap(): BX.UI.Accessibility.FocusTrap | null;
		setToFrontOnShow(flag: boolean | undefined): void;
		shouldFrontOnShow(): boolean;
		setFixed(flag: boolean | undefined): void;
		isFixed(): boolean;
		setResizeMode(mode: boolean | {
			minWidth?: number;
			minHeight?: number;
		} | undefined): void;
		getDesignSystemContext(): string;
		setDesignSystemContext(context: string | undefined): void;
		setTargetContainer(targetContainer: HTMLElement | undefined): void;
		getTargetContainer(): HTMLElement;
		isTargetDocumentBody(): boolean;
		getPopupContainer(): HTMLElement;
		getContentContainer(): HTMLElement;
		getResizableContainer(): HTMLElement;
		getTitleContainer(): HTMLElement;
		private onTitleMouseDown;
		private handleResizeMouseDown;
		private handleResize;
		isTopAngle(): boolean;
		isBottomAngle(): boolean;
		isTopOrBottomAngle(): boolean;
		private getAngleHeight;
		setOffset(params: {
			offsetTop?: number;
			offsetLeft?: number;
		}): void;
		setTitleBar(params: PopupTitleBar | undefined): void;
		setDraggable(draggable: PopupDraggable | boolean | undefined): void;
		setClosingByEsc(enable: boolean): void;
		private bindClosingByEsc;
		private unbindClosingByEsc;
		setAutoHide(enable: boolean): void;
		private bindAutoHide;
		private unbindAutoHide;
		private handleAutoHide;
		/** CRM consumers replace it at runtime. */
		private _tryCloseByEvent;
		private tryCloseByEvent;
		private handleOverlayClick;
		setOverlay(params: PopupOverlay | boolean | undefined): void;
		isModal(): boolean;
		hasOverlay(): boolean;
		removeOverlay(): void;
		hideOverlay(): void;
		showOverlay(): void;
		resizeOverlay(): void;
		getZindex(): number;
		getZIndexComponent(): BX.ZIndexComponent;
		setDisableScroll(flag: boolean): void;
		show(): void;
		close(): void;
		bringToFront(): void;
		toggle(): void;
		private bindAnimationEnd;
		private animateOpening;
		private animateClosing;
		setAnimation(options: PopupAnimationOptions | undefined): void;
		isShown(): boolean;
		shouldBlockBackgroundEsc(): boolean;
		destroy(): void;
		adjustPosition(bindOptions?: PopupTargetOptions): void;
		private hasUnchangedBindPosition;
		private updateBindElementPosition;
		private calculatePopupLeft;
		private calculatePopupTop;
		private calculatePopupTopFromAbove;
		private calculatePopupTopFromBelow;
		enterFullScreen(): void;
		private handleFullScreen;
		private handleCloseIconClick;
		private handleContainerClick;
		private handleDocumentKeyUp;
		private handleResizeWindow;
		private handleMove;
		private handleDocumentMouseMove;
		private handleDocumentMouseUp;
	}

	/**
	 * @memberOf BX.Main.Popup
	 * @deprecated use BX.UI.Button
	 */
	class Button {
		popupWindow: Popup | null;
		params: ButtonOptions;
		text: string;
		id: string;
		className: string;
		events: ButtonEvents;
		contextEvents: ButtonEvents;
		buttonNode: HTMLElement;
		constructor(params: ButtonOptions);
		render(): Element;
		getId(): string;
		getContainer(): Element;
		getName(): string;
		setName(name: string): void;
		setClassName(className: string): void;
		addClassName(className: string): void;
		removeClassName(className: string): void;
	}

	/**
	 * @namespace {BX.Main.Popup}
	 */
	const CloseIconSize: Readonly<{
		LARGE: "large";
		SMALL: "small";
	}>;
}
