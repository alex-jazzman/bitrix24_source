import { Dom, Tag, Text, Type } from 'main.core';
import { Input, InputDesign, InputSize } from 'ui.system.input';

export { InputDesign };

export class PopupInput
{
	#value = '';
	#ariaLabel = '';
	#placeholder = '';
	#readonly = false;
	#dataTestId = '';
	#onInput: (() => void) | null = null;
	#root: HTMLElement | null = null;
	#inputControl: Input | null = null;
	#inputId = `intranet-invitation-popup-input-${Text.getRandom(8)}`;
	#errorId = `intranet-invitation-popup-input-error-${Text.getRandom(8)}`;

	constructor(options: {
		value?: string,
		ariaLabel?: string,
		placeholder?: string,
		readonly?: boolean,
		dataTestId?: string,
		onInput?: () => void,
	} = {})
	{
		this.#value = options.value ?? '';
		this.#ariaLabel = options.ariaLabel ?? '';
		this.#placeholder = options.placeholder ?? '';
		this.#readonly = options.readonly === true;
		this.#dataTestId = options.dataTestId ?? '';
		this.#onInput = options.onInput ?? null;
	}

	render(): HTMLElement
	{
		this.#inputControl = new Input({
			value: this.#value,
			ariaLabel: this.#ariaLabel,
			placeholder: this.#placeholder,
			readonly: this.#readonly,
			size: InputSize.Lg,
			design: InputDesign.Grey,
			stretched: true,
			dataTestId: this.#dataTestId,
			inputId: this.#inputId,
			errorId: this.#errorId,
			ariaDescribedBy: this.#errorId,
			onInput: () => {
				this.#value = this.#inputControl?.getValue() ?? '';
				this.#onInput?.();
			},
		});

		const input = this.#inputControl.render();

		const root = Tag.render`
			<div class="intranet-invitation-popup-content__input-wrapper">
				${input}
			</div>
		`;
		this.#root = root;

		return root;
	}

	getValue(): string
	{
		return this.#inputControl?.getValue() ?? this.#value;
	}

	setValue(value: string): void
	{
		this.#value = value;
		this.#inputControl?.setValue(value);
	}

	focus(): void
	{
		this.#inputControl?.focus();
	}

	setError(value: string): void
	{
		const hasError = Type.isStringFilled(value);
		this.#inputControl?.setError(value);

		if (this.#root)
		{
			Dom.toggleClass(this.#root, '--error', hasError);
		}
	}

	setDesign(value: string): void
	{
		this.#inputControl?.setDesign(value);
	}
}
