/* eslint-disable */
declare global {
	namespace BX.UI.System.Input {
		type InputClickHandler = (event: MouseEvent | KeyboardEvent) => void;

		type InputFocusHandler = (event: FocusEvent) => void;

		type InputInputHandler = (event: InputEvent) => void;

		type InputMouseHandler = (event: MouseEvent) => void;

		type InputChipClickHandler = (chip: BX.UI.System.Chip.ChipOptions, event: MouseEvent | KeyboardEvent) => void;

		type InputChipClearHandler = (chip: BX.UI.System.Chip.ChipOptions, event: MouseEvent) => void;

		type InputOptions = {
			value?: string;
			rowsQuantity?: number;
			resize?: InputResize;
			label?: string;
			labelInline?: boolean;
			placeholder?: string;
			type?: string;
			error?: string;
			size?: string;
			design?: string;
			icon?: string | null;
			chips?: BX.UI.System.Chip.ChipOptions[];
			center?: boolean;
			withSearch?: boolean;
			withClear?: boolean;
			dropdown?: boolean;
			clickable?: boolean;
			stretched?: boolean;
			active?: boolean;
			readonly?: boolean;
			dataTestId?: string;
			inputId?: string;
			errorId?: string;
			ariaLabel?: string;
			ariaDescribedBy?: string;
			copyable?: boolean;
			required?: boolean;
			onClick?: InputClickHandler;
			onFocus?: InputFocusHandler;
			onBlur?: InputFocusHandler;
			onInput?: InputInputHandler;
			onClear?: InputMouseHandler;
			onCopy?: InputMouseHandler;
			onChipClick?: InputChipClickHandler;
			onChipClear?: InputChipClearHandler;
		};

		type InputResize = 'none' | 'both' | 'horizontal' | 'vertical';

		type PasswordInputOptions = Pick<InputOptions, 'value' | 'label' | 'ariaLabel' | 'placeholder' | 'error' | 'size' | 'design' | 'copyable' | 'stretched' | 'active' | 'readonly' | 'required' | 'dataTestId' | 'onFocus' | 'onBlur' | 'onInput' | 'onCopy'>;

		type InputSize = typeof InputSize[keyof typeof InputSize];

		type InputDesign = typeof InputDesign[keyof typeof InputDesign];

		class Input {
			constructor(options?: InputOptions);
			render(): HTMLElement;
			setValue(value: string): void;
			getValue(): string;
			setLabel(value: string): void;
			getLabel(): string;
			setAriaLabel(value: string): void;
			getAriaLabel(): string;
			setPlaceholder(value: string): void;
			getPlaceholder(): string;
			setType(value: string): void;
			getType(): string;
			setError(value: string): void;
			getError(): string;
			setSize(value: string): void;
			getSize(): string;
			setDesign(value: string): void;
			getDesign(): string;
			setIcon(value: string | null): void;
			getIcon(): string | null;
			setWithSearch(value: boolean): void;
			getWithSearch(): boolean;
			getWithClear(): boolean;
			setWithClear(value: boolean): void;
			isDropdown(): boolean;
			setDropdown(value: boolean): void;
			isCopyable(): boolean;
			setCopyable(value?: boolean): void;
			isFocused(): boolean;
			isReadonly(): boolean;
			setReadonly(value: boolean): void;
			setFocused(value: boolean): void;
			isLabelInline(): boolean;
			setLabelInline(value: boolean): void;
			isRequired(): boolean;
			setRequired(value: boolean): void;
			addChip(chipOptions: BX.UI.System.Chip.ChipOptions): void;
			removeChip(chipOptions: BX.UI.System.Chip.ChipOptions): void;
			removeChips(): void;
			getChips(): Array<BX.UI.System.Chip.Chip>;
			focus(): void;
			blur(): void;
			destroy(): void;
		}

		class PasswordInput {
			constructor(options?: PasswordInputOptions);
			render(): HTMLElement;
			setValue(value: string): void;
			getValue(): string;
			setLabel(value: string): void;
			getLabel(): string;
			setAriaLabel(value: string): void;
			getAriaLabel(): string;
			setPlaceholder(value: string): void;
			getPlaceholder(): string;
			setError(value: string): void;
			getError(): string;
			setSize(value: string): void;
			getSize(): string;
			setDesign(value: string): void;
			getDesign(): string;
			isCopyable(): boolean;
			setCopyable(value?: boolean): void;
			isRequired(): boolean;
			setRequired(value: boolean): void;
			isReadonly(): boolean;
			setReadonly(value: boolean): void;
			isFocused(): boolean;
			focus(): void;
			blur(): void;
			destroy(): void;
		}

		const InputSize: Readonly<{
			Lg: "l";
			Md: "m";
			Sm: "s";
		}>;

		const InputDesign: Readonly<{
			Primary: "primary";
			Grey: "grey";
			LightGrey: "light-grey";
			Disabled: "disabled";
			Naked: "naked";
		}>;
	}
}

export {};
