/* eslint-disable */
declare global {
	namespace BX.UI.FormElements {
		class Checker extends BaseField {
			switcher: BX.UI.Switcher;
			hintOn: string | undefined;
			hintOff: string | undefined;
			defaultValue: boolean | undefined;
			hideSeparator: boolean | undefined;
			alignCenter: boolean | undefined;
			noMarginBottom: boolean | undefined;
			size: BX.UI.SwitcherOptions['size'];
			constructor(params: CheckerParams);
			setHideSeparator(isHide: boolean): void;
			getValue(): string;
			getInputNode(): HTMLElement;
			prefixId(): string;
			isChecked(): boolean;
			renderMore(): HTMLElement | null;
			renderContentField(): HTMLElement;
			getHint(isChecked: boolean): string;
			changeHint(isChecked: boolean): void;
		}

		class BaseField extends BX.Event.EventEmitter {
			field: HTMLElement;
			constructor(params: BaseFieldParams);
			getHelpMessage(): BX.UI.HelpMessage | null;
			cleanError(): void;
			setErrors(errorMessages: string[]): void;
			getErrorBox(): HTMLElement | null;
			renderErrors(): HTMLElement;
			getId(): string;
			getLabel(): string;
			prefixId(): string;
			getValue(): string;
			getName(): string;
			getInputNode(): HTMLElement | null;
			setName(name: string): void;
			cancel(): void;
			render(): HTMLElement;
			renderContentField(): HTMLElement;
			isEnable(): boolean;
			getBannerCode(): string | null;
			showBanner(): void;
			getHelpdeskCode(): string | null;
			showHelpdesk(): void;
			renderLockElement(): HTMLElement | string;
			renderMoreElement(helpdeskCode: string): HTMLElement;
			getMoreElement(helpdeskCode: string): string;
			isFieldDisabled(): boolean;
			getBadge(): Badge | null;
		}

		class InlineChecker extends Checker {
			hintTitle: string;
			constructor(params: InlineCheckerParams);
			prefixId(): string;
			renderContentField(): HTMLElement;
			changeHint(isChecked: boolean): void;
		}

		class ItemPicker extends BaseField {
			constructor(params: ItemPickerParams);
			prefixId(): string;
			renderContentField(): HTMLElement;
			getInputNode(): HTMLSelectElement;
			onClickHandler(event: globalThis.Event): void;
			createItem(text: string, value: string, isSelected?: boolean): HTMLElement;
			select(node: HTMLElement, fireEvent?: boolean): void;
			unSelect(node: HTMLElement, fireEvent?: boolean): void;
			unSelectAll(fireEvent?: boolean): void;
			getNodesByValue(data: string | string[]): NodeListOf<Element>;
			fireEvent(): void;
		}

		class Selector extends BaseField {
			defaultValue: string | undefined;
			constructor(params: SelectorParams);
			getHint(key: string): string | null;
			prefixId(): string;
			setHint(key: string): void;
			renderContentField(): HTMLElement;
			render(): HTMLElement;
			getItems(): SelectorItem[];
			getValue(): string;
			getSelector(): HTMLElement;
			getInputNode(): HTMLSelectElement;
		}

		class SelectorMenu extends Selector {
			constructor(params: SelectorMenuParams);
			getItems(): SelectorMenuItem[];
			prefixId(): string;
		}

		class SingleChecker extends BaseField {
			switcher: BX.UI.Switcher;
			constructor(params: SingleCheckerParams);
		}

		class TextInput extends BaseField {
			defaultValue: string;
			hintTitle: string;
			placeholder: string;
			inputDefaultWidth: boolean | string;
			inputType: string;
			constructor(params: TextInputParams);
			prefixId(): string;
			getValue(): string;
			getInputNode(): HTMLInputElement;
			renderContentField(): HTMLElement;
		}

		class TextArea extends BaseField {
			constructor(params: TextareaParams);
			prefixId(): string;
			getValue(): string;
			renderContentField(): HTMLElement;
			getNode(): HTMLTextAreaElement;
		}

		class TextInputInline extends TextInput {
			valueColor: string;
			constructor(params: TextInputInlineParams);
			renderContentField(): HTMLElement;
			prefixId(): string;
			renderHint(): HTMLElement;
		}

		class UserSelector extends BaseField {
			constructor(params: UserSelectorParams);
			getSelector(): BX.UI.EntitySelector.TagSelector;
			getInputNode(): HTMLElement;
			getErrorBox(): HTMLElement;
			prefixId(): string;
			renderContentField(): HTMLElement;
			onChangeSelector(event: BX.Event.BaseEvent): void;
			setValues(values: unknown): void;
		}

		class FieldFactory {
			static createUserSelector(userSelectorParams: UserSelectorParams): UserSelector;
		}
	}
}

type BaseFieldParams = {
	label?: string;
	id?: string;
	inputName?: string;
	isEnable?: boolean;
	bannerCode?: string;
	helpDesk?: string;
	helpMessageProvider?: HelpMessageProvider;
	isFieldDisabled?: boolean;
	badge?: string;
};

type HelpMessageProvider = (id: string, inputNode: HTMLElement | null) => BX.UI.HelpMessage | null;

type BadgeOptions = {
	text: string;
};

type CheckerParams = BaseFieldParams & {
	title?: string;
	hintOn?: string;
	hintOff?: string;
	hideSeparator?: boolean;
	alignCenter?: boolean;
	noMarginBottom?: boolean;
	checked?: boolean;
	attributeName?: BX.UI.SwitcherOptions['attributeName'];
	handlers?: BX.UI.SwitcherOptions['handlers'];
	colors?: BX.UI.SwitcherOptions['color'];
	size?: BX.UI.SwitcherOptions['size'];
};

type InlineCheckerParams = CheckerParams & {
	hintTitle?: string;
};

type ItemPickerParams = BaseFieldParams & {
	items?: ItemPickerItem[];
	isMulti?: boolean;
	current?: unknown;
};

type ItemPickerItem = {
	value: string;
	name: string;
	selected?: boolean;
};

type SelectorParams = BaseFieldParams & {
	name?: string;
	items?: SelectorItem[];
	hintTitle?: string;
	hints?: Record<string, string>;
	current?: string;
};

type SelectorItem = {
	value: string | number;
	name: string;
	selected?: boolean;
	disabled?: boolean;
	hidden?: boolean;
};

type SelectorMenuParams = Omit<SelectorParams, 'items'> & {
	items?: SelectorMenuInputItem[];
};

type SelectorMenuInputItem = {
	id: string;
	text: string;
	className?: string;
	[key: string]: unknown;
};

type SelectorMenuItem = SelectorItem & {
	id?: string;
	text?: string;
	className?: string;
	onclick?: (event: MouseEvent, item: BX.Main.MenuItem) => void;
	[key: string]: unknown;
};

type SingleCheckerParams = BaseFieldParams & {
	switcher: BX.UI.Switcher;
};

type TextInputParams = BaseFieldParams & {
	value?: string;
	hintTitle?: string;
	placeholder?: string;
	maxlength?: number;
	inputDefaultWidth?: boolean;
	type?: string;
};

type TextareaParams = BaseFieldParams & {
	value?: string;
	hintTitle?: string;
	placeholder?: string;
	inputDefaultWidth?: boolean;
	resizeOnlyY?: boolean;
	resizeOnlyX?: boolean;
};

type TextInputInlineParams = TextInputParams & {
	valueColor?: boolean;
	hintDesc?: string;
};

type UserSelectorParams = BaseFieldParams & {
	className?: string;
	enableUsers?: boolean;
	enableAll?: boolean;
	enableDepartments?: boolean;
	allowFlatDepartments?: boolean;
	values?: Array<UserSelectorValue> | Record<string, UserSelectorValue>;
	entities?: BX.UI.EntitySelector.EntityOptions[];
	multiple?: boolean;
	encodeValue?: UserSelectorEncodeHandler;
	decodeValue?: UserSelectorDecodeHandler;
	dialogEvents?: UserSelectorDialogEvents;
};

type UserSelectorValue = string | BX.UI.EntitySelector.ItemId;

type UserSelectorEncodeHandler = (value: UserSelectorEncodedValue) => string | null;

type UserSelectorEncodedValue = {
	id: string | number;
	type: string;
};

type UserSelectorDecodeHandler = (value: string) => UserSelectorDecodedValue | null;

type UserSelectorDecodedValue = {
	type: string | null;
	id: string | null;
};

type UserSelectorDialogEvents = {
	[eventName: string]: (event: BX.Event.BaseEvent) => void;
};

declare class Badge {
	constructor(options: BadgeOptions);
	render(): HTMLElement;
}

export {};
