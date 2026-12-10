/* eslint-disable */
type RemindersSetup = {
	task: BX.Tasks.V2.Model.TaskModel;
	taskId: number;
	remindersMeta: RemindersMeta;
	Outline: typeof BX.UI.IconSet.Outline;
};

type RemindersMeta = Readonly<{
	id: string;
	title: string;
	recipientOrder: readonly BX.Tasks.V2.Model.ReminderRecipient[];
	to: Readonly<Record<BX.Tasks.V2.Model.ReminderRecipient, RecipientMeta>>;
	by: Readonly<Record<BX.Tasks.V2.Model.RemindBy, string>>;
	via: Readonly<Record<BX.Tasks.V2.Model.RemindVia, ViaMeta>>;
}>;

type RecipientMeta = {
	icon: string;
	title: string;
	listTitle: string;
};

type ViaMeta = {
	icon: string;
	title: string;
	shortTitle: string;
	design: string;
};

type HintFactory = () => BX.Vue3.Directives.HintParams;

type RemindersChipSetup = {
	task: BX.Tasks.V2.Model.TaskModel;
	taskId: number;
	remindersMeta: RemindersMeta;
	Outline: typeof BX.UI.IconSet.Outline;
};

type ReminderTooltipParams = {
	text: string;
	timeout?: number;
	popupOptions?: {
		offsetLeft: number;
	};
};

type ReminderEditorExtension = {
	ReminderSheet: BX.Vue3.Component;
	showScopeDialog: (options: ScopeDialogOptions) => Promise<BX.Tasks.V2.Provider.Service.ReminderMutationScope | null>;
};

type ScopeDialogOptions = {
	action: 'update' | 'delete';
	allowOccurrence?: boolean;
	allowSeries?: boolean;
};

type ReminderListExtension = {
	RemindersSheet: BX.Vue3.Component;
};

declare namespace BX.Tasks.V2.Component.Fields {
	const Reminders: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		isSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		isListSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		sheetBindProps: {
			type: BX.Vue3.PropType<BX.Tasks.V2.Component.Elements.SheetBindProps>;
			required: true;
		};
	}>, RemindersSetup, {}, {
		text(): string;
		readonly(): boolean;
		isCompleted(): boolean;
		tooltip(): HintFactory;
	}, {
		openSheet(): Promise<void>;
		setSheetShown(isShown: boolean): void;
		setListSheetShown(isShown: boolean): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("update:isSheetShown" | "update:isListSheetShown")[], "update:isSheetShown" | "update:isListSheetShown", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		isSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		isListSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		sheetBindProps: {
			type: BX.Vue3.PropType<BX.Tasks.V2.Component.Elements.SheetBindProps>;
			required: true;
		};
	}>> & Readonly<{
		"onUpdate:isSheetShown"?: ((...args: any[]) => any) | undefined;
		"onUpdate:isListSheetShown"?: ((...args: any[]) => any) | undefined;
	}>, {}, {}, {
		BIcon: typeof BX.UI.IconSet.BIcon;
		TextMd: typeof BX.UI.System.Typography.Vue.TextMd;
		RemindersSheet: typeof RemindersSheet;
		ReminderSheet: BX.Vue3.Component;
	}, {
		hint: {
			mounted(element: HTMLElement, { value }: {
				value: BX.Vue3.Directives.HintParams | Function;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: BX.Vue3.Directives.HintParams | Function;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const AsyncRemindersSheet: BX.Vue3.Component;

	const RemindersChip: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		isSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		sheetBindProps: {
			type: BX.Vue3.PropType<BX.Tasks.V2.Component.Elements.SheetBindProps>;
			required: true;
		};
	}>, RemindersChipSetup, {}, {
		design(): string;
		isSelected(): boolean;
		isCompleted(): boolean;
		opensSheet(): boolean;
	}, {
		syncAria(): void;
		handleKeydown(event: KeyboardEvent): void;
		handleClick(): Promise<void>;
		openSheet(): Promise<void>;
		highlightField(): void;
		setSheetShown(isShown: boolean): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "update:isSheetShown"[], "update:isSheetShown", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		isSheetShown: {
			type: BooleanConstructor;
			required: true;
		};
		sheetBindProps: {
			type: BX.Vue3.PropType<BX.Tasks.V2.Component.Elements.SheetBindProps>;
			required: true;
		};
	}>> & Readonly<{
		"onUpdate:isSheetShown"?: ((...args: any[]) => any) | undefined;
	}>, {}, {}, {
		Chip: typeof BX.UI.System.Chip.Vue.Chip;
		ReminderSheet: BX.Vue3.Component;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const remindersMeta: RemindersMeta;

	function createReminderTooltip(params: ReminderTooltipParams): BX.Vue3.Directives.HintParams;

	const AsyncReminderSheet: BX.Vue3.Component;

	function loadReminderEditorExtension(): Promise<ReminderEditorExtension>;

	function loadReminderListExtension(): Promise<ReminderListExtension>;

	function showLazyScopeDialog(options: ScopeDialogOptions): Promise<BX.Tasks.V2.Provider.Service.ReminderMutationScope | null>;

	function formatProfileDate(date: Date): string;

	function formatProfileTime(date: Date): string;

	function getProfileDate(dateTs: number, timeZone?: string): Date;

	function getProfileTimeZone(): string;

	function normalizeProfileTimeZone(timeZone?: unknown): string;
}
