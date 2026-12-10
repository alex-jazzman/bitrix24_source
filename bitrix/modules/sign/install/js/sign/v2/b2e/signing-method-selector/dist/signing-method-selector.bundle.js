/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core) {
	'use strict';

	const SigningMethod = Object.freeze({
		ukep: 'ukep',
		goskey: 'goskey'
	});
	const ProcessingMethod = Object.freeze({
		sign: 'sign',
		review: 'review',
		auto: 'auto'
	});
	const defaultMethod = SigningMethod.ukep;
	const nonSigningMethods = [ProcessingMethod.review, ProcessingMethod.auto];
	const explanationCodes = Object.freeze({
		[ProcessingMethod.review]: 'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_REVIEW_EXPLANATION',
		[ProcessingMethod.auto]: 'SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_AUTO_EXPLANATION'
	});
	class SigningMethodSelector {
		#available = false;
		#selectedMethod = defaultMethod;
		#offeredNonSigningMethods = [];
		#savedProcessingMethod = ProcessingMethod.sign;
		#selectedProcessingMethod = ProcessingMethod.sign;
		#container = null;
		#block = null;
		#select = null;
		#explanation = null;
		#onChange;
		constructor(options = {}) {
			this.#onChange = options.onChange ?? (() => {});
		}
		getLayout() {
			const container = this.#container ?? main_core.Tag.render`<div></div>`;
			this.#container = container;
			return container;
		}
		setAvailable(available) {
			if (available === this.#available) {
				return;
			}
			this.#available = available;
			this.#refresh();
		}
		isAvailable() {
			return this.#available;
		}
		setProcessingMethods(methods) {
			this.#offeredNonSigningMethods = nonSigningMethods.filter(method => methods.includes(method));
			this.#refresh();
		}
		setSavedProcessingMethod(method) {
			const savedMethod = this.#isProcessingMethod(method) ? method : ProcessingMethod.sign;
			this.#savedProcessingMethod = savedMethod;
			this.#selectedProcessingMethod = savedMethod;
			this.#refresh();
		}
		getSelectedProcessingMethod() {
			return this.#isSelectable(this.#selectedProcessingMethod) ? this.#selectedProcessingMethod : ProcessingMethod.sign;
		}
		getSelectedSigningMethod() {
			if (!this.#available || this.getSelectedProcessingMethod() !== ProcessingMethod.sign) {
				return null;
			}
			return this.#selectedMethod;
		}
		getSelectedMethod() {
			return this.getSelectedSigningMethod();
		}
		setSelectedMethod(method) {
			if (!Object.values(SigningMethod).includes(method)) {
				return;
			}
			this.#selectedMethod = method;
			this.#syncSelectValue();
		}
		#isProcessingMethod(method) {
			return Object.values(ProcessingMethod).includes(method);
		}
		#isSelectable(method) {
			return method === ProcessingMethod.sign || this.#offeredNonSigningMethods.includes(method) || method === this.#getReadOnlyMethod();
		}
		#getReadOnlyMethod() {
			const saved = this.#savedProcessingMethod;
			const isWithdrawn = nonSigningMethods.includes(saved) && !this.#offeredNonSigningMethods.includes(saved);
			return isWithdrawn ? saved : null;
		}
		#isEmployeeTemplate() {
			return this.#offeredNonSigningMethods.length > 0 || this.#getReadOnlyMethod() !== null;
		}
		#refresh() {
			this.#removeBlock();
			if (this.#available || this.#isEmployeeTemplate()) {
				this.#renderBlock();
			}
		}
		#renderBlock() {
			const isEmployeeTemplate = this.#isEmployeeTemplate();
			const select = main_core.Tag.render`
			<select
				class="ui-ctl-element"
				data-test-id="sign-b2e-signing-method-selector-select"
				onchange="${({
			target
		}) => {
			this.#onChoose(target.value);
		}}"
			></select>
		`;
			this.#renderOptions(select);
			select.disabled = this.#getReadOnlyMethod() !== null;
			this.#select = select;
			this.#explanation = main_core.Tag.render`<div></div>`;
			this.#syncSelectValue();
			const block = main_core.Tag.render`
			<div
				class="sign-b2e-settings__item --representative-signing-method"
				data-test-id="sign-b2e-signing-method-selector"
			>
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_TITLE')}
				</p>
				${isEmployeeTemplate ? this.#renderText('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_DESCRIPTION', 'sign-b2e-signing-method-selector__description', 'sign-b2e-signing-method-selector-description') : ''}
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown sign-b2e-signing-method-selector__dropdown">
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					${select}
				</div>
				${this.#explanation}
				${isEmployeeTemplate ? this.#renderText('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_HINT', 'sign-b2e-signing-method-selector__hint', 'sign-b2e-signing-method-selector-hint') : ''}
			</div>
		`;
			this.#block = block;
			main_core.Dom.append(block, this.getLayout());
		}
		#renderText(code, className, testId) {
			return main_core.Tag.render`
			<p class="${className}" data-test-id="${testId}">${main_core.Text.encode(main_core.Loc.getMessage(code) ?? '')}</p>
		`;
		}
		#renderOptions(select) {
			const options = [...this.#getSigningOptions(), ...this.#getNonSigningOptions()];
			options.forEach(option => {
				main_core.Dom.append(main_core.Tag.render`<option value="${option.value}">${main_core.Text.encode(option.text)}</option>`, select);
			});
		}
		#getSigningOptions() {
			const ukep = {
				value: SigningMethod.ukep,
				text: main_core.Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_UKEP') ?? ''
			};
			if (!this.#available) {
				return [ukep];
			}
			return [ukep, {
				value: SigningMethod.goskey,
				text: main_core.Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_GOSKEY') ?? ''
			}];
		}
		#getNonSigningOptions() {
			const texts = {
				[ProcessingMethod.review]: main_core.Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_REVIEW') ?? '',
				[ProcessingMethod.auto]: main_core.Loc.getMessage('SIGN_V2_B2E_SIGNING_METHOD_SELECTOR_VALUE_AUTO') ?? ''
			};
			return nonSigningMethods.filter(method => this.#isSelectable(method)).map(method => ({
				value: method,
				text: texts[method]
			}));
		}
		#onChoose(value) {
			if (nonSigningMethods.includes(value)) {
				this.#selectedProcessingMethod = value;
			} else {
				this.#selectedProcessingMethod = ProcessingMethod.sign;
				this.setSelectedMethod(value);
			}
			this.#syncSelectValue();
			this.#onChange(this.getSelectedProcessingMethod());
		}
		#syncSelectValue() {
			if (!this.#select) {
				return;
			}
			const processingMethod = this.getSelectedProcessingMethod();
			const isSigning = processingMethod === ProcessingMethod.sign;
			const signingValue = this.#available ? this.#selectedMethod : SigningMethod.ukep;
			this.#select.value = isSigning ? signingValue : processingMethod;
			this.#renderExplanation(processingMethod);
		}
		#renderExplanation(processingMethod) {
			main_core.Dom.clean(this.#explanation);
			const code = explanationCodes[processingMethod];
			if (!code) {
				return;
			}
			main_core.Dom.append(this.#renderText(code, 'sign-b2e-signing-method-selector__explanation', 'sign-b2e-signing-method-selector-explanation'), this.#explanation);
		}
		#removeBlock() {
			main_core.Dom.remove(this.#block);
			this.#block = null;
			this.#select = null;
			this.#explanation = null;
		}
	}

	exports.ProcessingMethod = ProcessingMethod;
	exports.SigningMethod = SigningMethod;
	exports.SigningMethodSelector = SigningMethodSelector;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX);
//# sourceMappingURL=signing-method-selector.bundle.js.map
