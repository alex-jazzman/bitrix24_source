import { Input, type InputOptions } from './input';

// The options of Input that a password field passes through; the type of the field is always 'password'.
export type PasswordInputOptions = Pick<
	InputOptions,
	| 'value'
	| 'label'
	| 'ariaLabel'
	| 'placeholder'
	| 'error'
	| 'size'
	| 'design'
	| 'copyable'
	| 'stretched'
	| 'active'
	| 'readonly'
	| 'required'
	| 'dataTestId'
	| 'onFocus'
	| 'onBlur'
	| 'onInput'
	| 'onCopy'
>;

export class PasswordInput
{
	#input: Input;

	constructor(options: PasswordInputOptions = {})
	{
		this.#input = new Input({
			...options,
			type: 'password',
		});
	}

	render(): HTMLElement
	{
		return this.#input.render();
	}

	setValue(value: string): void
	{
		this.#input.setValue(value);
	}

	getValue(): string
	{
		return this.#input.getValue();
	}

	setLabel(value: string): void
	{
		this.#input.setLabel(value);
	}

	getLabel(): string
	{
		return this.#input.getLabel();
	}

	setAriaLabel(value: string): void
	{
		this.#input.setAriaLabel(value);
	}

	getAriaLabel(): string
	{
		return this.#input.getAriaLabel();
	}

	setPlaceholder(value: string): void
	{
		this.#input.setPlaceholder(value);
	}

	getPlaceholder(): string
	{
		return this.#input.getPlaceholder();
	}

	setError(value: string): void
	{
		this.#input.setError(value);
	}

	getError(): string
	{
		return this.#input.getError();
	}

	setSize(value: string): void
	{
		this.#input.setSize(value);
	}

	getSize(): string
	{
		return this.#input.getSize();
	}

	setDesign(value: string): void
	{
		this.#input.setDesign(value);
	}

	getDesign(): string
	{
		return this.#input.getDesign();
	}

	isCopyable(): boolean
	{
		return this.#input.isCopyable();
	}

	setCopyable(value: boolean = true): void
	{
		this.#input.setCopyable(value);
	}

	isRequired(): boolean
	{
		return this.#input.isRequired();
	}

	setRequired(value: boolean): void
	{
		this.#input.setRequired(value);
	}

	isReadonly(): boolean
	{
		return this.#input.isReadonly();
	}

	setReadonly(value: boolean): void
	{
		this.#input.setReadonly(value);
	}

	isFocused(): boolean
	{
		return this.#input.isFocused();
	}

	focus(): void
	{
		this.#input.focus();
	}

	blur(): void
	{
		this.#input.blur();
	}

	destroy(): void
	{
		this.#input.destroy();
	}
}
