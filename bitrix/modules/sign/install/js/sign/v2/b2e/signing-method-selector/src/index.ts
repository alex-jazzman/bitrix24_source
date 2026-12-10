import { Dom, Loc, Tag, Text } from 'main.core';

import './style.css';

export type SigningMethodType = 'ukep' | 'goskey';
export type ProcessingMethodType = 'sign' | 'review' | 'auto';

export const SigningMethod: Readonly<Record<string, SigningMethodType>> = Object.freeze({
	ukep: 'ukep',
	goskey: 'goskey',
});

export const ProcessingMethod: Readonly<Record<string, ProcessingMethodType>> = Object.freeze({
	sign: 'sign',
	review: 'review',
	auto: 'auto',
});

type Option = { value: string, text: string };

export type SigningMethodSelectorOptions = {
	onChange?: (processingMethod: ProcessingMethodType) => void,
};

const defaultMethod: SigningMethodType = SigningMethod.ukep;
const nonSigningMethods: ReadonlyArray<ProcessingMethodType> = [ProcessingMethod.review, ProcessingMethod.auto];

const explanationCodes: Readonly<Record<string, string>> = Object.freeze({
	[ProcessingMethod.review]: 'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_REVIEW_EXPLANATION',
	[ProcessingMethod.auto]: 'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_AUTO_EXPLANATION',
});

/**
 * How the company representative processes the document: one of the signing methods or, for a template
 * of an employee, a review without a signature or automatic acceptance. The signing part of the list is
 * offered only when the server says the head signing is available for the selected company and provider,
 * the non-signing part only when the server offers it for the template. A saved non-signing method the
 * server no longer offers is shown read-only instead of being silently replaced by a signature.
 */
export class SigningMethodSelector
{
	#available: boolean = false;
	#selectedMethod: SigningMethodType = defaultMethod;
	#offeredNonSigningMethods: Array<ProcessingMethodType> = [];
	#savedProcessingMethod: ProcessingMethodType = ProcessingMethod.sign;
	#selectedProcessingMethod: ProcessingMethodType = ProcessingMethod.sign;
	#container: HTMLElement | null = null;
	#block: HTMLElement | null = null;
	#select: HTMLSelectElement | null = null;
	#explanation: HTMLElement | null = null;
	#onChange: (processingMethod: ProcessingMethodType) => void;

	constructor(options: SigningMethodSelectorOptions = {})
	{
		this.#onChange = options.onChange ?? (() => {});
	}

	getLayout(): HTMLElement
	{
		const container: HTMLElement = this.#container ?? Tag.render`<div></div>`;
		this.#container = container;

		return container;
	}

	setAvailable(available: boolean): void
	{
		if (available === this.#available)
		{
			return;
		}

		this.#available = available;
		this.#refresh();
	}

	isAvailable(): boolean
	{
		return this.#available;
	}

	setProcessingMethods(methods: Array<string>): void
	{
		this.#offeredNonSigningMethods = nonSigningMethods.filter(
			(method: ProcessingMethodType): boolean => methods.includes(method),
		);
		this.#refresh();
	}

	setSavedProcessingMethod(method: string | null): void
	{
		const savedMethod: ProcessingMethodType = this.#isProcessingMethod(method)
			? method as ProcessingMethodType
			: ProcessingMethod.sign
		;

		this.#savedProcessingMethod = savedMethod;
		this.#selectedProcessingMethod = savedMethod;
		this.#refresh();
	}

	getSelectedProcessingMethod(): ProcessingMethodType
	{
		return this.#isSelectable(this.#selectedProcessingMethod)
			? this.#selectedProcessingMethod
			: ProcessingMethod.sign
		;
	}

	getSelectedSigningMethod(): SigningMethodType | null
	{
		if (!this.#available || this.getSelectedProcessingMethod() !== ProcessingMethod.sign)
		{
			return null;
		}

		return this.#selectedMethod;
	}

	/**
	 * @deprecated Use getSelectedSigningMethod()
	 */
	getSelectedMethod(): SigningMethodType | null
	{
		return this.getSelectedSigningMethod();
	}

	setSelectedMethod(method: string | null): void
	{
		if (!Object.values(SigningMethod).includes(method as SigningMethodType))
		{
			return;
		}

		this.#selectedMethod = method as SigningMethodType;
		this.#syncSelectValue();
	}

	#isProcessingMethod(method: string | null): boolean
	{
		return Object.values(ProcessingMethod).includes(method as ProcessingMethodType);
	}

	#isSelectable(method: ProcessingMethodType): boolean
	{
		return method === ProcessingMethod.sign
			|| this.#offeredNonSigningMethods.includes(method)
			|| method === this.#getReadOnlyMethod()
		;
	}

	#getReadOnlyMethod(): ProcessingMethodType | null
	{
		const saved = this.#savedProcessingMethod;
		const isWithdrawn = nonSigningMethods.includes(saved) && !this.#offeredNonSigningMethods.includes(saved);

		return isWithdrawn ? saved : null;
	}

	#isEmployeeTemplate(): boolean
	{
		return this.#offeredNonSigningMethods.length > 0 || this.#getReadOnlyMethod() !== null;
	}

	#refresh(): void
	{
		this.#removeBlock();
		if (this.#available || this.#isEmployeeTemplate())
		{
			this.#renderBlock();
		}
	}

	#renderBlock(): void
	{
		const isEmployeeTemplate = this.#isEmployeeTemplate();
		const select: HTMLSelectElement = Tag.render`
			<select
				class="ui-ctl-element"
				data-test-id="sign-b2e-signing-method-selector-select"
				onchange="${({ target }: { target: HTMLSelectElement }) => {
					this.#onChoose(target.value);
				}}"
			></select>
		`;
		this.#renderOptions(select);
		select.disabled = this.#getReadOnlyMethod() !== null;
		this.#select = select;
		this.#explanation = Tag.render`<div></div>`;
		this.#syncSelectValue();

		const block: HTMLElement = Tag.render`
			<div
				class="sign-b2e-settings__item --representative-signing-method"
				data-test-id="sign-b2e-signing-method-selector"
			>
				<p class="sign-b2e-settings__item_title">
					${Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_TITLE')}
				</p>
				${isEmployeeTemplate ? this.#renderText(
					'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_DESCRIPTION',
					'sign-b2e-signing-method-selector__description',
					'sign-b2e-signing-method-selector-description',
				) : ''}
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown sign-b2e-signing-method-selector__dropdown">
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					${select}
				</div>
				${this.#explanation}
				${isEmployeeTemplate ? this.#renderText(
					'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_HINT',
					'sign-b2e-signing-method-selector__hint',
					'sign-b2e-signing-method-selector-hint',
				) : ''}
			</div>
		`;
		this.#block = block;

		Dom.append(block, this.getLayout());
	}

	#renderText(code: string, className: string, testId: string): HTMLElement
	{
		return Tag.render`
			<p class="${className}" data-test-id="${testId}">${Text.encode(Loc.getMessage(code) ?? '')}</p>
		`;
	}

	#renderOptions(select: HTMLSelectElement): void
	{
		const options: Array<Option> = [
			...this.#getSigningOptions(),
			...this.#getNonSigningOptions(),
		];

		options.forEach((option: Option) => {
			Dom.append(
				Tag.render`<option value="${option.value}">${Text.encode(option.text)}</option>`,
				select,
			);
		});
	}

	#getSigningOptions(): Array<Option>
	{
		const ukep: Option = {
			value: SigningMethod.ukep,
			text: Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_UKEP') ?? '',
		};
		if (!this.#available)
		{
			return [ukep];
		}

		return [
			ukep,
			{
				value: SigningMethod.goskey,
				text: Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_GOSKEY') ?? '',
			},
		];
	}

	#getNonSigningOptions(): Array<Option>
	{
		const texts: Readonly<Record<string, string>> = {
			[ProcessingMethod.review]: Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_REVIEW') ?? '',
			[ProcessingMethod.auto]: Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_AUTO') ?? '',
		};

		return nonSigningMethods
			.filter((method: ProcessingMethodType): boolean => this.#isSelectable(method))
			.map((method: ProcessingMethodType): Option => ({ value: method, text: texts[method] }))
		;
	}

	#onChoose(value: string): void
	{
		if (nonSigningMethods.includes(value as ProcessingMethodType))
		{
			this.#selectedProcessingMethod = value as ProcessingMethodType;
		}
		else
		{
			this.#selectedProcessingMethod = ProcessingMethod.sign;
			this.setSelectedMethod(value);
		}

		this.#syncSelectValue();
		this.#onChange(this.getSelectedProcessingMethod());
	}

	#syncSelectValue(): void
	{
		if (!this.#select)
		{
			return;
		}

		const processingMethod = this.getSelectedProcessingMethod();
		const isSigning = processingMethod === ProcessingMethod.sign;
		const signingValue = this.#available ? this.#selectedMethod : SigningMethod.ukep;
		this.#select.value = isSigning ? signingValue : processingMethod;
		this.#renderExplanation(processingMethod);
	}

	#renderExplanation(processingMethod: ProcessingMethodType): void
	{
		Dom.clean(this.#explanation);
		const code: string | undefined = explanationCodes[processingMethod];
		if (!code)
		{
			return;
		}

		Dom.append(
			this.#renderText(
				code,
				'sign-b2e-signing-method-selector__explanation',
				'sign-b2e-signing-method-selector-explanation',
			),
			this.#explanation,
		);
	}

	#removeBlock(): void
	{
		Dom.remove(this.#block);
		this.#block = null;
		this.#select = null;
		this.#explanation = null;
	}
}
