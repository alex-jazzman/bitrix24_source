/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, main_core, main_core_cache, main_core_events, main_popup, ui_buttons, ui_analytics, main_loader, ui_designTokens, intranet_designTokens, main_qrcode, pull_client, ui_iconSet_outline, ui_type, main_phonenumber, main_sidepanel, ui_a11y, intranet_phoneConfirmation, ui_confetti) {
	'use strict';

	class StepperController {
		#totalSteps = 4;
		#currentStep = 1;
		#enabled = true;
		constructor(options = {}) {
			if (main_core.Type.isNumber(options.totalSteps)) {
				this.#totalSteps = Math.max(1, options.totalSteps);
			}
			if (main_core.Type.isNumber(options.currentStep)) {
				this.#currentStep = this.#getBoundedStep(options.currentStep);
			}
			if (options.enabled === false) {
				this.#enabled = false;
			}
		}
		setEnabled(enabled) {
			this.#enabled = enabled !== false;
		}
		setStepInfo(currentStep, totalSteps) {
			if (main_core.Type.isNumber(totalSteps)) {
				this.#totalSteps = Math.max(1, totalSteps);
			}
			if (main_core.Type.isNumber(currentStep)) {
				this.#currentStep = this.#getBoundedStep(currentStep);
			}
		}
		getStepInfo() {
			return {
				current: this.#currentStep,
				total: this.#totalSteps
			};
		}
		render() {
			if (!this.#enabled) {
				return main_core.Tag.render`<div></div>`;
			}
			const indicators = [];
			for (let i = 1; i <= this.#totalSteps; i++) {
				const isActive = i <= this.#currentStep ? '--active' : '';
				indicators.push(main_core.Tag.render`<div class="intranet-push-otp-connect-popup__popup-step-item ${isActive}"></div>`);
			}
			return main_core.Tag.render`<div class="intranet-push-otp-connect-popup__popup-step">${indicators}</div>`;
		}
		#getBoundedStep(step) {
			const normalizedStep = Math.max(1, step);
			return Math.min(normalizedStep, this.#totalSteps);
		}
	}

	const MOBILE_POPUP_WIDTH = 340;
	class BaseView extends main_core_events.EventEmitter {
		#id;
		#excludeFromSteps = false;
		#stepper;
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.Intranet.PushOtp.ConnectPopup.View');
			this.#id = main_core.Type.isStringFilled(options.id) ? options.id : '';
			this.#excludeFromSteps = options.excludeFromSteps === true;
			this.#stepper = new StepperController({
				enabled: !this.#excludeFromSteps
			});
		}
		getId() {
			return this.#id;
		}
		isExcludedFromSteps() {
			return this.#excludeFromSteps;
		}
		setStepInfo(currentStep, totalSteps) {
			this.#stepper.setStepInfo(currentStep, totalSteps);
		}
		getStepInfo() {
			return this.#stepper.getStepInfo();
		}
		getPopupWidth() {
			return null;
		}
		renderStepIndicators() {
			return this.#stepper.render();
		}
		render() {
			return main_core.Tag.render``;
		}
		beforeDismiss(option) {}
		afterShow(option) {}
		afterDismiss(option) {}
		beforeShow(option) {}
	}

	const POPUP_MAX_WIDTH = 700;
	const POPUP_SIDE_MARGIN = 16;
	const getPopupWidth = (viewWidth, viewportWidth) => {
		const popupMaxWidth = viewWidth ?? POPUP_MAX_WIDTH;
		const availableViewportWidth = Math.max(1, viewportWidth - POPUP_SIDE_MARGIN * 2);
		return Math.min(popupMaxWidth, availableViewportWidth);
	};
	const isMobilePopup = viewWidth => main_core.Type.isNumber(viewWidth);
	class ConnectPopup extends main_core_events.EventEmitter {
		#cache = new main_core_cache.MemoryCache();
		#view;
		#viewCollection = [];
		#isClosed = false;
		constructor(options) {
			super();
			(main_core.Type.isArray(options.viewList) ? options.viewList : []).forEach(view => {
				if (view instanceof BaseView) {
					this.#viewCollection.push(view);
				}
			});
			this.#view = main_core.Type.isStringFilled(options.viewCode) ? this.getViewByCode(options.viewCode) : this.#getFirstView();
			this.#updateStepInfo();
			this.setEventNamespace('BX.Intranet.PushOtp.ConnectPopup');
			this.#viewCollection.forEach(view => {
				view.subscribe('onNextView', event => {
					if (this.#isClosed) {
						return;
					}
					const viewCode = event.getData()?.viewCode;
					const fallbackViewCode = event.getData()?.fallbackViewCode;
					const options = event.getData()?.options;
					const targetView = main_core.Type.isStringFilled(viewCode) ? this.getViewByCode(viewCode) : null;
					const fallbackView = main_core.Type.isStringFilled(fallbackViewCode) ? this.getViewByCode(fallbackViewCode) : null;
					if (targetView) {
						this.changeView(targetView, options);
					} else if (fallbackView) {
						this.changeView(fallbackView, options);
					} else {
						this.nextView(options);
					}
				});
				view.subscribe('onPreviousView', event => {
					const viewCode = event.getData()?.viewCode;
					const options = event.getData()?.options;
					const targetView = main_core.Type.isStringFilled(viewCode) ? this.getViewByCode(viewCode) : null;
					targetView ? this.changeView(targetView, options) : this.previousView(options);
				});
				view.subscribe('onParentClose', () => {
					this.close();
				});
			});
		}
		#updateStepInfo() {
			const viewsWithSteps = this.#viewCollection.filter(view => !view.isExcludedFromSteps());
			const totalSteps = viewsWithSteps.length;
			let stepIndex = 0;
			this.#viewCollection.forEach(view => {
				if (!view.isExcludedFromSteps()) {
					stepIndex++;
					view.setStepInfo(stepIndex, totalSteps);
				}
			});
		}
		show() {
			this.#getPopup().show();
		}
		close() {
			this.#getPopup().close();
		}
		getView() {
			return this.#view;
		}
		getViewByCode(viewCode) {
			for (const view of this.#viewCollection) {
				if (view.getId() === viewCode) {
					return view;
				}
			}
			return null;
		}
		#getPopup() {
			return this.#cache.remember('popup', () => {
				return this.#createPopup();
			});
		}
		#getNextView() {
			let result = null;
			this.#viewCollection.forEach((view, index) => {
				if (view.getId() === this.#view.getId()) {
					const nextView = this.#viewCollection[index + 1];
					if (nextView) {
						result = nextView;
					}
				}
			});
			return result;
		}
		#getPreviousView() {
			let result = null;
			this.#viewCollection.forEach((view, index) => {
				if (view.getId() === this.#view.getId()) {
					const previousView = this.#viewCollection[index - 1];
					if (previousView) {
						result = previousView;
					}
				}
			});
			return result;
		}
		#getFirstView() {
			return this.#viewCollection[0];
		}
		changeView(view, options = {}) {
			if (!(view instanceof BaseView)) {
				return;
			}
			const prevView = this.#view;
			this.#view.beforeDismiss(options);
			this.#view = view;
			this.#view.beforeShow(options);
			this.reload();
			this.#view.afterShow(options);
			prevView.afterDismiss(options);
		}
		nextView(options = {}) {
			const view = this.#getNextView();
			if (view) {
				this.changeView(view, options);
			} else if (options.closeIfLast) {
				this.close();
			}
		}
		previousView(options = {}) {
			const view = this.#getPreviousView();
			if (view) {
				this.changeView(view, options);
			}
		}
		reload() {
			this.#getPopup().setContent(this.#renderContent());
		}
		#createPopup() {
			const viewWidth = this.#view.getPopupWidth();
			return new main_popup.Popup({
				ariaLabel: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_TITLE_MSGVER_1'),
				content: this.#renderContent(),
				width: getPopupWidth(viewWidth, window.innerWidth),
				closeByEsc: true,
				contentColor: 'white',
				autoHide: true,
				closeIcon: true,
				fixed: true,
				overlay: true,
				disableScroll: true,
				className: isMobilePopup(viewWidth) ? 'intranet-push-otp-connect-popup--mobile' : '',
				events: {
					onPopupShow: () => {
						this.#isClosed = false;
						this.emit('onShow', {
							context: this,
							parent: this.#getPopup()
						});
						this.#view.afterShow();
					},
					onPopupClose: () => {
						this.#isClosed = true;
						this.#view.beforeDismiss();
						this.emit('onClose', {
							context: this,
							parent: this.#getPopup()
						});
					}
				}
			});
		}
		#renderContent() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__popup-content">${this.#view.render()}</div>
		`;
		}
	}

	class CodeInput {
		#className;
		#containerClassName;
		#name;
		#mask;
		#codeLength;
		#autoFocus;
		#allowPaste;
		#container;
		#complete;
		#input;
		constructor(options = {}) {
			this.#codeLength = main_core.Type.isNumber(options.codeLength) ? options.codeLength : 6;
			this.#name = main_core.Type.isString(options.name) ? options.name : 'confirm_code';
			this.#mask = options.mask instanceof RegExp ? options.mask : /\D/g;
			this.#className = main_core.Type.isString(options.className) ? options.className : '';
			this.#containerClassName = main_core.Type.isString(options.containerClassName) ? options.containerClassName : '';
			this.#autoFocus = main_core.Type.isBoolean(options.autoFocus) ? options.autoFocus : true;
			this.#allowPaste = main_core.Type.isBoolean(options.allowPaste) ? options.allowPaste : true;
			this.#complete = main_core.Type.isFunction(options.complete) ? options.complete : () => {};
			this.#input = main_core.Type.isFunction(options.input) ? options.input : () => {};
		}
		#createInput() {
			return main_core.Dom.create({
				tag: 'input',
				attrs: {
					className: this.#className,
					name: `${this.#name}[]`,
					type: 'text',
					inputmode: 'numeric',
					autocomplete: 'one-time-code',
					maxlength: '1'
				},
				events: {
					input: this.#inputHandler.bind(this),
					keydown: this.#keydownHandler.bind(this),
					focus: this.#focusHandler.bind(this)
				}
			});
		}
		#inputHandler(event) {
			const target = event.target;
			this.#input(target);
			target.value = target.value.replace(this.#mask, '').slice(0, 1);
			if (target.value.length > 0) {
				this.#moveToNext(target);
			}
		}
		#keydownHandler(event) {
			const input = event.target;
			this.#input(input);
			if (event.key === 'Backspace' && input.value === '' || event.key === 'ArrowLeft') {
				const prevInput = input.previousElementSibling;
				if (prevInput && prevInput.tagName === 'INPUT') {
					prevInput.focus();
					if (event.key === 'Backspace') {
						prevInput.value = '';
					}
				}
				event.preventDefault();
			} else if (event.key === 'ArrowRight') {
				this.#moveToNext(input);
				event.preventDefault();
			}
		}
		#focusHandler(event) {
			event.target.select();
		}
		#pasteHandler(event) {
			if (!this.#allowPaste) {
				return;
			}
			const paste = (event.clipboardData || window.clipboardData).getData('text');
			const digits = [...paste.replace(this.#mask, '')];
			const inputs = this.#container.querySelectorAll('input');
			digits.forEach((digit, idx) => {
				if (inputs[idx]) {
					inputs[idx].value = digit;
				}
			});
			if (digits.length > 0) {
				const lastFilledIndex = Math.min(digits.length - 1, inputs.length - 1);
				const nextInput = inputs[lastFilledIndex + 1];
				if (nextInput) {
					nextInput.focus();
				} else {
					inputs[lastFilledIndex].blur();
					this.#checkComplete();
				}
			}
			event.preventDefault();
		}
		#moveToNext(currentInput) {
			const nextInput = currentInput.nextElementSibling;
			if (nextInput && nextInput.tagName === 'INPUT') {
				nextInput.focus();
			} else {
				currentInput.blur();
				this.#checkComplete();
			}
		}
		#moveToPrevious(currentInput) {
			const prevInput = currentInput.previousElementSibling;
			if (prevInput && prevInput.tagName === 'INPUT') {
				prevInput.focus();
			}
		}
		#checkComplete() {
			if (this.getValue().length === this.#codeLength) {
				this.#complete();
			}
		}
		getValue() {
			const inputs = this.#container.querySelectorAll('input');
			return [...inputs].map(input => input.value).join('');
		}
		setInputClass(className) {
			const inputs = this.#container?.querySelectorAll('input') ?? [];
			return [...inputs].forEach(input => {
				input.className = className;
			});
		}
		setValue(value) {
			const inputs = this.#container.querySelectorAll('input');
			const digits = [...value.replace(this.#mask, '')];
			inputs.forEach((input, idx) => {
				// eslint-disable-next-line no-param-reassign
				input.value = digits[idx] || '';
			});
		}
		clear() {
			const inputs = this.#container.querySelectorAll('input');
			inputs.forEach(input => {
				// eslint-disable-next-line no-param-reassign
				input.value = '';
			});
			if (this.#autoFocus && inputs[0]) {
				inputs[0].focus();
			}
		}
		focus() {
			const firstEmpty = this.#container.querySelector('input:not([value]), input[value=""]');
			const target = firstEmpty || this.#container.querySelector('input');
			if (target) {
				target.focus();
			}
		}
		render() {
			this.#container = main_core.Dom.create('div', {
				attrs: {
					className: this.#containerClassName
				}
			});
			for (let i = 0; i < this.#codeLength; i++) {
				main_core.Dom.append(this.#createInput(), this.#container);
			}
			if (this.#allowPaste) {
				const firstInput = this.#container.querySelector('input');
				if (firstInput) {
					main_core.Event.bind(firstInput, 'paste', this.#pasteHandler.bind(this));
				}
			}
			if (this.#autoFocus) {
				setTimeout(() => this.focus(), 0);
			}
			return this.#container;
		}
	}

	class Analytics {
		static ADD_PHONE_SUCCESS = 'add_phone_success';
		static SHOW_INPUT_EMAIL = 'show_input_email';
		static SHOW_INPUT_EMAIL_CODE = 'show_input_email_code';
		static SHOW_INPUT_PHONE = 'show_input_phone';
		static SHOW_INPUT_PHONE_CODE = 'show_input_phone_code';
		static SHOW_INSTALL_APP = 'show_install_app';
		static SHOW_INSTALL_APP_SUCCESS = 'show_install_app_success';
		static SHOW_TYPE_SAVE_CODE = 'show_type_save_code';
		static SHOW_RECONNECT_DEVICE = 'show_reconnect_device';
		static RECONNECT_SHOW_QR = 'reconnect_show_qr';
		static RECONNECT_CLICK = 'reconnect_qr_click';
		static RECONNECT_DEVICE_SUCCESS = 'reconnect_device_success';
		static SHOW_CALL_CONFIRMATION = 'show_call_confirmation';
		static CALL_CONFIRMATION_SUCCESS = 'call_confirmation_success';
		static CALL_CONFIRMATION_EXPIRED = 'call_confirmation_expired';
		static CALL_CONFIRMATION_UNAVAILABLE = 'call_confirmation_unavailable';
		static SWITCH_CALL_TO_SMS = 'switch_call_to_sms';
		static sendEvent(eventName) {
			ui_analytics.sendData({
				tool: 'user_settings',
				category: 'security',
				event: eventName
			});
		}
		static sendEventWithCElement(eventName, cElement) {
			ui_analytics.sendData({
				tool: 'user_settings',
				category: 'security',
				event: eventName,
				cElement
			});
		}
		static sendEventWithCSection(eventName, cSection) {
			ui_analytics.sendData({
				tool: 'user_settings',
				category: 'security',
				event: eventName,
				cSection
			});
		}
	}

	function getOtpErrorMessage(response)
	{
		const result = main_core.Type.isObject(response) ? response : {};
		const errors = main_core.Type.isArray(result.errors) ? result.errors : [];
		const engineMessage = errors.find((error) => (
			main_core.Type.isStringFilled(error?.message) && error.message.trim().length > 0
		))?.message;
		if (main_core.Type.isStringFilled(engineMessage))
		{
			return engineMessage;
		}

		if (main_core.Type.isStringFilled(result.error) && result.error.trim().length > 0)
		{
			return result.error;
		}

		return main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SKIP_DEVICE_CONNECT_ERROR') ?? '';
	}

	function isOtpConnectionSuccessful(response)
	{
		const result = main_core.Type.isObject(response) ? response : {};

		return !main_core.Type.isArrayFilled(result.errors) && (result.status === 'ok' || result.status === 'success');
	}

	const createSwitchChannelButton = (view, channel) => {
		const isEmail = channel === 'email';
		return new ui_buttons.Button({
			text: main_core.Loc.getMessage(isEmail ? 'INTRANET_PUSH_OTP_CONNECT_POPUP_SWITCH_TO_EMAIL_BTN' : 'INTRANET_PUSH_OTP_CONNECT_POPUP_SWITCH_TO_PHONE_BTN'),
			noCaps: true,
			size: ui_buttons.Button.Size.MD,
			style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
			useAirDesign: true,
			props: {
				'data-testid': `bx-intranet-push-otp-connect-popup-switch-to-${channel}`
			},
			onclick: () => {
				view.emit('onNextView', {
					viewCode: isEmail ? 'email' : 'number'
				});
			}
		});
	};
	const createSwitchToCallButton = view => {
		return new ui_buttons.Button({
			text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CODE_CALL_BTN'),
			noCaps: true,
			size: ui_buttons.Button.Size.MD,
			style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-code-call'
			},
			onclick: () => {
				view.emit('onSwitchToCall');
				view.emit('onNextView', {
					viewCode: 'call'
				});
			}
		});
	};
	const createFinishButton = (view, onError, onFinish = null) => {
		return new ui_buttons.Button({
			text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_FINISH_SKIP_DEVICE_CONNECT_BTN'),
			noCaps: true,
			size: ui_buttons.Button.Size.MD,
			style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
			useAirDesign: true,
			props: {
				'data-testid': 'bx-intranet-push-otp-connect-popup-finish-skip-device-connect'
			},
			onclick: button => {
				if (button.isWaiting()) {
					return;
				}
				if (onFinish === null) {
					view.emit('onNextView', {
						viewCode: 'success'
					});
					return;
				}
				button.setWaiting(true);
				onFinish().then(response => {
					if (response?.skipDeviceConnectCompleted === true) {
						view.emit('onNextView', {
							viewCode: response.nextViewCode ?? 'success'
						});
					}
				}).catch(response => onError(response?.errors ?? [])).finally(() => button.setWaiting(false));
			}
		});
	};

	class EmailEnterCodeView extends BaseView {
		#signedUserId;
		#cooldown = 0;
		#input;
		#button;
		#errorContainer;
		#timerContainer;
		#cooldownInterval;
		#codeSent = false;
		#container = new main_core_cache.MemoryCache();
		#email = '';
		#signedData = '';
		#backButton;
		#isMobile;
		#onContactConfirmed;
		#flowIdProvider;
		#isContactConfirmed = false;
		#canSwitchChannelProvider;
		#switchChannelButton;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#email = options.email || '';
			this.#signedData = options.signedData || '';
			this.#isMobile = main_core.Browser.isMobile();
			this.#onContactConfirmed = main_core.Type.isFunction(options.onContactConfirmed) ? options.onContactConfirmed : () => Promise.resolve();
			this.#flowIdProvider = main_core.Type.isFunction(options.flowIdProvider) ? options.flowIdProvider : () => null;
			this.#canSwitchChannelProvider = main_core.Type.isFunction(options.canSwitchChannelProvider) ? options.canSwitchChannelProvider : () => false;
			this.#switchChannelButton = createSwitchChannelButton(this, 'phone');
			this.#backButton = this.#createBackBtn();
			this.#input = new CodeInput({
				codeLength: 6,
				name: 'confirm_email_code',
				className: 'confirm-code-input --primary',
				containerClassName: 'enter-confirm-code-container',
				complete: () => {
					this.#button.setDisabled(false);
					this.#confirmCode();
				},
				input: () => {
					this.#cleanError();
				}
			});
			this.#button = this.#createConfirmCodeBtn();
			this.#timerContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-enter-code-cooldown"></div>
		`;
			this.#errorContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-enter-code-errors" role="alert"></div>
		`;
		}
		render() {
			return this.#container.remember('view', () => {
				if (this.#isMobile) {
					return this.#renderMobileView();
				}
				return main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${this.#getDescription()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-enter-code-container --content-center">
						${this.#input.render()}
						${this.#errorContainer}
						${this.#timerContainer}
					</div>
					<div class="intranet-push-otp-connect-popup__view-button-container">
						${this.#renderSwitchChannelButton()}
						${this.#backButton.render()}
						${this.#button.render()}
					</div>
				</div>
			`;
			});
		}
		getPopupWidth() {
			return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
		}
		#renderMobileView() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${this.#getDescription()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-enter-code-container --content-center --mobile">
					${this.#input.render()}
					${this.#errorContainer}
					${this.#timerContainer}
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container --mobile">
					${this.#renderSwitchChannelButton()}
					${this.#backButton.render()}
					${this.#button.render()}
				</div>
			</div>
		`;
		}
		#renderSwitchChannelButton() {
			return this.#canSwitchChannelProvider() ? this.#switchChannelButton.render() : '';
		}
		beforeShow(option) {
			this.#codeSent = main_core.Type.isStringFilled(option.signedData);
			if (main_core.Type.isStringFilled(option.email)) {
				this.#email = option.email;
			}
			if (main_core.Type.isString(option.signedData)) {
				this.#signedData = option.signedData;
			}
			this.#cooldown = main_core.Type.isNumber(option.timeLeft) ? option.timeLeft : 0;
		}
		afterShow() {
			Analytics.sendEvent(Analytics.SHOW_INPUT_EMAIL_CODE);
			if (this.#codeSent) {
				this.#startCooldownTimer();
			} else {
				this.sendCode();
			}
		}
		beforeDismiss() {
			clearInterval(this.#cooldownInterval);
		}
		afterDismiss() {
			this.#container.delete('view');
			main_core.Dom.clean(this.#errorContainer);
			main_core.Dom.clean(this.#timerContainer);
			this.#cooldown = 0;
			this.#isContactConfirmed = false;
			clearInterval(this.#cooldownInterval);
			this.#input.clear();
		}
		sendCode() {
			if (!this.#canSendCode()) {
				return;
			}
			this.#cleanError();
			this.#button.setWaiting(true);
			this.#codeSent = true;
			BX.ajax.runAction('intranet.v2.Otp.sendEmailConfirmation', {
				method: 'POST',
				data: {
					email: this.#email,
					flowId: this.#flowIdProvider(),
					signedUserId: this.#signedUserId
				}
			}).then(response => {
				if (isOtpConnectionSuccessful(response)) {
					this.#signedData = response.data.signedData;
					this.#cooldown = main_core.Type.isNumber(response.data?.timeLeft) ? response.data.timeLeft : 0;
					this.#startCooldownTimer();
				} else {
					this.#setError(response?.errors ?? []);
				}
				this.#button.setWaiting(false);
			}, response => {
				this.#setError(response.errors);
				this.#cooldown = main_core.Type.isNumber(response.data?.timeLeft) ? response.data.timeLeft : 0;
				this.#startCooldownTimer();
				this.#button.setWaiting(false);
			}).catch(response => {
				this.#setError(response?.errors ?? []);
				this.#button.setWaiting(false);
			});
		}
		#renderTitle() {
			return main_core.Tag.render`
			<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_ENTER_CODE_TITLE')}</span>
		`;
		}
		#getDescription() {
			const emailMarkup = `<strong>${this.#email}</strong>`;
			return main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_ENTER_CODE_DESCRIPTION', {
				'#EMAIL#': emailMarkup
			});
		}
		#createConfirmCodeBtn() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_CONFIRM_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				onclick: () => {
					if (!this.#codeSent) {
						return;
					}
					this.#confirmCode();
				}
			});
			button.setDisabled(true);
			return button;
		}
		#canSendCode() {
			return this.#cooldown <= 0 && !this.#codeSent;
		}
		#startCooldownTimer() {
			clearInterval(this.#cooldownInterval);
			if (!this.#cooldown || !this.#timerContainer) {
				return;
			}
			const tickTimer = () => {
				if (this.#cooldown <= 0) {
					main_core.Dom.clean(this.#timerContainer);
					main_core.Dom.append(this.#renderResendBtn(), this.#timerContainer);
					return;
				}
				main_core.Dom.clean(this.#timerContainer);
				main_core.Dom.append(this.#renderTimer(), this.#timerContainer);
				this.#cooldown--;
			};
			tickTimer();
			this.#cooldownInterval = setInterval(() => {
				tickTimer();
				if (this.#cooldown < 0) {
					clearInterval(this.#cooldownInterval);
				}
			}, 1000);
		}
		#renderResendBtn() {
			return main_core.Dom.create('a', {
				attrs: {
					href: '#'
				},
				props: {
					className: 'intranet-push-otp-connect-popup__view-enter-code-new'
				},
				html: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RESEND_CODE'),
				events: {
					click: () => {
						this.#codeSent = false;
						this.#input.clear();
						this.sendCode();
					}
				}
			});
		}
		#renderTimer() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_COOLDOWN', {
			'#SEC#': this.#cooldown
		})}</span>`;
		}
		async #confirmCode() {
			if (this.#button.isWaiting()) {
				return;
			}
			this.#cleanError();
			this.#button.setWaiting(true);
			try {
				const flowId = this.#flowIdProvider();
				let response = {
					status: 'success'
				};
				if (!this.#isContactConfirmed) {
					response = await BX.ajax.runAction('intranet.v2.Otp.confirmationEmail', {
						method: 'POST',
						data: {
							code: this.#input.getValue(),
							signedData: this.#signedData,
							flowId,
							signedUserId: this.#signedUserId
						}
					});
					if (!isOtpConnectionSuccessful(response)) {
						this.#setError(response?.errors ?? []);
						return;
					}
					this.#isContactConfirmed = true;
				}
				response = (await this.#onContactConfirmed(flowId)) ?? response;
				if (isOtpConnectionSuccessful(response)) {
					this.emit('onNextView', {
						viewCode: response.skipDeviceConnectCompleted === true ? response.nextViewCode ?? 'success' : null,
						options: {
							closeIfLast: true
						}
					});
				} else {
					this.#setError(response?.errors ?? []);
				}
			} catch (response) {
				this.#setError(response?.errors ?? []);
			} finally {
				this.#button.setWaiting(false);
			}
		}
		#setError(errors) {
			this.#input.setInputClass('confirm-code-input --danger');
			main_core.Dom.clean(this.#errorContainer);
			const errorList = main_core.Type.isArrayFilled(errors) ? errors : [{}];
			errorList.forEach(error => {
				const node = main_core.Dom.create('span', {
					text: getOtpErrorMessage({
						errors: [error]
					})
				});
				if (main_core.Type.isStringFilled(error?.code)) {
					node.dataset.errorCode = error.code;
				}
				main_core.Dom.append(node, this.#errorContainer);
			});
		}
		#cleanError() {
			this.#input.setInputClass('confirm-code-input --primary');
			main_core.Dom.clean(this.#errorContainer);
		}
		#createBackBtn() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_BUTTON_BACK'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				disabled: false,
				onclick: () => {
					this.emit('onPreviousView');
				}
			});
		}
	}

	class EmailView extends BaseView {
		#signedUserId;
		#flowIdProvider;
		#timeLeft = 0;
		#email;
		#signedData;
		#changeClicked;
		#forceChangeMode = false;
		#showInput;
		#container = new main_core_cache.MemoryCache();
		#skipButton;
		#confirmButton;
		#errorContainer;
		#titleContainer;
		#isMobile;
		#isSkippingDeviceConnectProvider;
		#canSwitchChannelProvider;
		#switchChannelButton;
		#canFinishProvider;
		#finishButton;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#flowIdProvider = main_core.Type.isFunction(options.flowIdProvider) ? options.flowIdProvider : () => null;
			this.#email = main_core.Type.isStringFilled(options.email) ? options.email : '';
			this.#signedData = '';
			this.#changeClicked = false;
			this.#showInput = !main_core.Type.isStringFilled(this.#email);
			this.#isMobile = main_core.Browser.isMobile();
			this.#isSkippingDeviceConnectProvider = main_core.Type.isFunction(options.isSkippingDeviceConnectProvider) ? options.isSkippingDeviceConnectProvider : () => options.hideSkipButton === true;
			this.#canSwitchChannelProvider = main_core.Type.isFunction(options.canSwitchChannelProvider) ? options.canSwitchChannelProvider : () => false;
			this.#switchChannelButton = createSwitchChannelButton(this, 'phone');
			this.#canFinishProvider = main_core.Type.isFunction(options.canFinishProvider) ? options.canFinishProvider : () => false;
			this.#finishButton = createFinishButton(this);
			this.#skipButton = this.#createSkipButton();
			this.#confirmButton = this.#createConfirmButton();
			this.#titleContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-email-input-title">
				${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_INPUT_SUBTITLE')}
			</div>
		`;
			this.#errorContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-email-errors"></div>
		`;
		}
		render() {
			return this.#container.remember('view', () => {
				if (this.#isMobile) {
					return this.#renderMobileView();
				}
				const shouldShowInput = this.#forceChangeMode || this.#showInput;
				const skipButton = this.#renderSecondaryButton();
				return main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_DESC')}
					</div>
					<div class="intranet-push-otp-connect-popup__view-email-container">
						${shouldShowInput ? this.#renderInputEmail() : this.#renderCurrentEmail()}
						<div class="intranet-push-otp-connect-popup__view-email-graphic">
							<div class="intranet-push-otp-connect-popup__view-email-browser"></div>
							<div class="intranet-push-otp-connect-popup__view-email-browser-dots">
								<div class="intranet-push-otp-connect-popup__view-email-browser-dot --pink"></div>
								<div class="intranet-push-otp-connect-popup__view-email-browser-dot --yellow"></div>
								<div class="intranet-push-otp-connect-popup__view-email-browser-dot --green"></div>
							</div>
							<div class="intranet-push-otp-connect-popup__view-email-browser-line"></div>
							<div class="intranet-push-otp-connect-popup__view-email-envelope"></div>
							<div class="intranet-push-otp-connect-popup__view-email-envelope-flap"></div>
							<div class="intranet-push-otp-connect-popup__view-email-paper"></div>
							<div class="intranet-push-otp-connect-popup__view-email-at">@</div>
							<div class="intranet-push-otp-connect-popup__view-email-address-chip">mail@example</div>
							<div class="intranet-push-otp-connect-popup__view-email-pagination">
								<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
								<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
								<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
								<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
							</div>
						</div>
					</div>
					<div class="intranet-push-otp-connect-popup__view-button-container">
						${skipButton}
						${this.#confirmButton.render()}
					</div>
				</div>
			`;
			});
		}
		getPopupWidth() {
			return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
		}
		#renderMobileView() {
			const shouldShowInput = this.#forceChangeMode || this.#showInput;
			const skipButton = this.#renderSecondaryButton();
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-email-container --mobile">
					${shouldShowInput ? this.#renderInputEmail() : this.#renderCurrentEmail()}
					${this.#renderGraphic()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container --mobile">
					${skipButton}
					${this.#confirmButton.render()}
				</div>
			</div>
		`;
		}
		#renderSecondaryButton() {
			if (this.isForceChangeMode()) {
				return '';
			}
			if (this.#isSkippingDeviceConnectProvider()) {
				return this.#canSwitchChannelProvider() ? this.#switchChannelButton.render() : '';
			}
			if (this.#canFinishProvider()) {
				return this.#finishButton.render();
			}
			return this.#skipButton.render();
		}
		beforeShow(option) {
			if (main_core.Type.isStringFilled(option.email)) {
				this.#email = option.email;
				if (!this.#changeClicked) {
					this.#showInput = false;
				}
			}
		}
		afterShow() {
			Analytics.sendEvent(Analytics.SHOW_INPUT_EMAIL);
			this.render().querySelector('input')?.focus();
		}
		afterDismiss() {
			this.#container.delete('view');
			main_core.Dom.clean(this.#errorContainer);
		}
		#renderTitle() {
			return main_core.Tag.render`
			<span>
				${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_TITLE')}
			</span>
		`;
		}
		#renderCurrentEmail() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-email-info">
				<div class="intranet-push-otp-connect-popup__view-email-value">${main_core.Text.encode(this.#email)}</div>
				${this.#renderChangeEmailLink()}
				${this.#errorContainer}
			</div>
		`;
		}
		#renderInputEmail() {
			const input = main_core.Dom.create('input', {
				attrs: {
					className: 'intranet-push-otp-connect-popup__view-email-input',
					type: 'email',
					name: 'email'
				},
				props: {
					value: this.#email
				},
				events: {
					input: event => {
						if (main_core.Type.isElementNode(event?.target)) {
							this.#email = event.target.value.trim();
							this.#cleanError();
						}
					}
				}
			});
			input.placeholder = 'mail@example.com';
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-email-info">
				<div class="intranet-push-otp-connect-popup__view-email-input-box">
					${this.#titleContainer}
					${input}
					${this.#errorContainer}
				</div>
			</div>
		`;
		}
		#renderChangeEmailLink() {
			return main_core.Dom.create('a', {
				props: {
					className: 'intranet-push-otp-connect-popup__view-email-change'
				},
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_CHANGE_BTN'),
				events: {
					click: () => {
						this.#email = '';
						this.#changeClicked = true;
						this.#showInput = true;
						const container = this.render().querySelector('.intranet-push-otp-connect-popup__view-email-container');
						if (!container) {
							return;
						}
						main_core.Dom.clean(container);
						const inputBox = this.#renderInputEmail();
						main_core.Dom.append(inputBox, container);
						main_core.Dom.append(this.#renderGraphic(), container);
						inputBox.querySelector('input')?.focus();
					}
				}
			});
		}
		#renderGraphic() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-email-graphic">
				<div class="intranet-push-otp-connect-popup__view-email-browser"></div>
				<div class="intranet-push-otp-connect-popup__view-email-browser-dots">
					<div class="intranet-push-otp-connect-popup__view-email-browser-dot --pink"></div>
					<div class="intranet-push-otp-connect-popup__view-email-browser-dot --yellow"></div>
					<div class="intranet-push-otp-connect-popup__view-email-browser-dot --green"></div>
				</div>
				<div class="intranet-push-otp-connect-popup__view-email-browser-line"></div>
				<div class="intranet-push-otp-connect-popup__view-email-envelope"></div>
				<div class="intranet-push-otp-connect-popup__view-email-envelope-flap"></div>
				<div class="intranet-push-otp-connect-popup__view-email-paper"></div>
				<div class="intranet-push-otp-connect-popup__view-email-at">@</div>
				<div class="intranet-push-otp-connect-popup__view-email-address-chip">mail@example</div>
				<div class="intranet-push-otp-connect-popup__view-email-pagination">
					<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
					<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
					<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
					<div class="intranet-push-otp-connect-popup__view-email-pagination-dot"></div>
				</div>
			</div>
		`;
		}
		#createConfirmButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_CONFIRM_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				disabled: false,
				onclick: () => {
					if (!this.#validate()) {
						return;
					}
					if (!this.#changeClicked && !this.#showInput && main_core.Type.isStringFilled(this.#email) && !this.#forceChangeMode) {
						this.#nextView();
						return;
					}
					this.#sendEmail();
				}
			});
		}
		#sendEmail() {
			if (this.#confirmButton.isWaiting()) {
				return;
			}
			this.#confirmButton.setWaiting(true);
			BX.ajax.runAction('intranet.v2.Otp.changeAuthEmail', {
				method: 'POST',
				data: {
					email: this.#email,
					flowId: this.#flowIdProvider(),
					signedUserId: this.#signedUserId
				}
			}).then(response => {
				this.#confirmButton.setWaiting(false);
				if (response.status === 'success') {
					this.#showInput = false;
					this.#changeClicked = false;
					this.#signedData = response.data.signedData;
					this.#timeLeft = response.data.timeLeft;
					this.#nextView();
				}
			}, response => {
				this.#setErrors(response.errors);
				this.#confirmButton.setWaiting(false);
			}).catch(response => {
				this.#setErrors(response.errors);
				this.#confirmButton.setWaiting(false);
			});
		}
		#nextView() {
			this.emit('onNextView', {
				options: {
					email: this.#email,
					signedData: this.#signedData,
					timeLeft: this.#timeLeft
				}
			});
		}
		#validate() {
			this.#cleanError();
			if (!this.#showInput && main_core.Type.isStringFilled(this.#email) && !this.#forceChangeMode) {
				return true;
			}
			if (!main_core.Type.isStringFilled(this.#email)) {
				this.#setError(main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_EMPTY_ERROR'));
				return false;
			}
			if (!main_core.Validation.isEmail(this.#email) || !/^[^@]+@[^@]+\.[^@]+$/.test(this.#email)) {
				this.#setError(main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_EMAIL_INVALID_ERROR'));
				return false;
			}
			return true;
		}
		#setError(errorMessage) {
			main_core.Dom.clean(this.#errorContainer);
			main_core.Dom.append(main_core.Tag.render`<span>${errorMessage}</span>`, this.#errorContainer);
		}
		#setErrors(errors) {
			main_core.Dom.clean(this.#errorContainer);
			errors.forEach(error => {
				main_core.Dom.append(main_core.Tag.render`<span>${error.message}</span>`, this.#errorContainer);
			});
		}
		#cleanError() {
			main_core.Dom.clean(this.#errorContainer);
		}
		setForceChangeMode(force) {
			this.#forceChangeMode = force;
		}
		isForceChangeMode() {
			return this.#forceChangeMode;
		}
		#createSkipButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_SKIP_ADD_PHONE_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				disabled: false,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				onclick: () => {
					this.emit('onNextView', {
						viewCode: 'number'
					});
				}
			});
		}
	}

	class RepeatingRequest {
		constructor(interval) {
			this.interval = interval;
			this.timerId = null;
		}
		start(request) {
			if (this.timerId === null) {
				request();
				this.timerId = setInterval(() => {
					request();
				}, this.interval);
			}
		}
		stop() {
			if (this.timerId !== null) {
				clearInterval(this.timerId);
				this.timerId = null;
			}
		}
	}

	const makeQrCodeTo = (element, deeplink, size = 230) => {
		main_core.Dom.clean(element);

		// eslint-disable-next-line no-undef
		new QRCode(element, {
			text: deeplink,
			width: size,
			height: size,
			colorDark: '#000000',
			colorLight: '#ffffff',
			// eslint-disable-next-line no-undef
			correctLevel: QRCode.CorrectLevel.H
		});
	};

	const getQrViewPopupWidth = isMobile => isMobile ? MOBILE_POPUP_WIDTH : null;
	const canOpenDeepLink = deeplink => main_core.Type.isStringFilled(deeplink);
	class QrView extends BaseView {
		#signedUserId;
		#pullConfig;
		#callback;
		#linkProvider;
		#repeatingRequest;
		#qrContainer;
		#loader;
		#openAppButton;
		#deeplink = '';
		#isMobile;
		#isAppSuccessConnected = false;
		#onAppConnected;
		#finishOnAppConnected;
		#onSkipDeviceConnect;
		#skipDeviceConnectButton = null;
		#skipDeviceConnectErrorContainer;
		#pullClientProvider;
		#unsubscribePull = null;
		#activationErrorContainer;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#repeatingRequest = options.repeatingRequest;
			this.#pullConfig = main_core.Type.isObject(options.pullConfig) ? {
				...options.pullConfig
			} : {};
			this.#callback = main_core.Type.isFunction(options.callback) ? options.callback : () => {};
			this.#linkProvider = main_core.Type.isFunction(options.linkProvider) ? options.linkProvider : () => new Promise();
			this.#isMobile = main_core.Browser.isMobile();
			this.#qrContainer = main_core.Tag.render`<div class="intranet-push-otp-connect-popup__qr-container"></div>`;
			this.#loader = new main_loader.Loader({
				target: this.#qrContainer,
				mode: 'inline',
				size: 120
			});
			this.#openAppButton = this.#createOpenAppButton();
			this.#onAppConnected = main_core.Type.isFunction(options.onAppConnected) ? options.onAppConnected : () => {};
			this.#finishOnAppConnected = options.finishOnAppConnected === true;
			this.#onSkipDeviceConnect = main_core.Type.isFunction(options.onSkipDeviceConnect) ? options.onSkipDeviceConnect : null;
			this.#pullClientProvider = main_core.Type.isFunction(options.pullClientProvider) ? options.pullClientProvider : () => new pull_client.PullClient();
			this.#skipDeviceConnectButton = this.#onSkipDeviceConnect ? this.#createSkipDeviceConnectButton() : null;
			this.#skipDeviceConnectErrorContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__skip-device-connect-error"
				data-testid="bx-intranet-push-otp-connect-popup-skip-device-connect-error"
			></div>
		`;
			this.#activationErrorContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup-alert-text"
				data-testid="bx-intranet-push-otp-connect-popup-activation-error"
				role="alert"
			></div>
		`;
		}
		#renderTitle() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_TITLE_MSGVER_1')}</span>`;
		}
		getPopupWidth() {
			return getQrViewPopupWidth(this.#isMobile);
		}
		render() {
			this.#subscribeToScanQr();
			if (this.#isMobile) {
				return this.#renderMobileView();
			}
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_QR_DESCRIPTION_MSGVER_1')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container">
					<div>${this.#qrContainer}</div>
					<div class="intranet-push-otp-connect-popup__view-guide-connect">
						<ol class="intranet-push-otp-connect-popup-ol-list">
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-1">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_LIST_1_MSGVER_1', {
			'[LINK]': '<a href="https://appgallery.huawei.com/app/C105947779" target="_blank" class="ui-link ui-link-primary">',
			'[/LINK]': '</a>'
		})}
							</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-2">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_LIST_2')}</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-3">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_LIST_3_MSGVER_1')}</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-4">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_LIST_4_MSGVER_1')}</li>
						</ol>
						<div class="intranet-push-otp-connect-popup-alert">
							<div class="ui-icon-set --o-alert"></div>
							<div class="intranet-push-otp-connect-popup-alert-text">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_DANGER')}</div>
						</div>
					</div>
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container">
					${this.#skipDeviceConnectErrorContainer}
					${this.#renderSkipDeviceConnectButton()}
				</div>
			</div>
		`;
		}
		#renderMobileView() {
			return main_core.Tag.render`
			<div data-testid="bx-intranet-push-otp-connect-popup-qr-mobile" class="intranet-push-otp-connect-popup__view-container --mobile">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_MOBILE_DESCRIPTION')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile">
					<div class="intranet-push-otp-connect-popup__mobile-phone"></div>
					<ol class="intranet-push-otp-connect-popup__mobile-guide">
						<li>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_MOBILE_STEP_1')}</li>
						<li>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_MOBILE_STEP_2')}</li>
					</ol>
					${this.#renderOpenAppButton()}
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container">
					${this.#skipDeviceConnectErrorContainer}
					${this.#renderSkipDeviceConnectButton()}
				</div>
			</div>
		`;
		}
		#renderOpenAppButton() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__open-app-button-container">
				${this.#openAppButton.render()}
			</div>
		`;
		}
		#createOpenAppButton() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_OPEN_APP_BTN'),
				className: 'intranet-push-otp-connect-popup__open-app-button',
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-open-app-button'
				},
				onclick: () => {
					if (!canOpenDeepLink(this.#deeplink)) {
						return;
					}
					window.open(this.#deeplink, '_blank');
				}
			});
			button.setDisabled(true);
			return button;
		}
		#renderSkipDeviceConnectButton() {
			return this.#skipDeviceConnectButton ? this.#skipDeviceConnectButton.render() : '';
		}
		#createSkipDeviceConnectButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SKIP_DEVICE_CONNECT_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-skip-device-connect-button'
				},
				onclick: button => {
					if (button.isWaiting() || !this.#onSkipDeviceConnect) {
						return;
					}
					button.setWaiting(true);
					main_core.Dom.clean(this.#skipDeviceConnectErrorContainer);
					this.#onSkipDeviceConnect().then(response => {
						const channel = response.data?.channel;
						if (channel === 'phone') {
							this.emit('onNextView', {
								viewCode: 'number'
							});
						} else if (channel === 'email') {
							this.emit('onNextView', {
								viewCode: 'email'
							});
						}
					}).catch(() => {
						main_core.Dom.clean(this.#skipDeviceConnectErrorContainer);
						this.#skipDeviceConnectErrorContainer.append(main_core.Tag.render`
							<div class="intranet-push-otp-connect-popup-alert-text">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SKIP_DEVICE_CONNECT_ERROR')}
							</div>
						`);
					}).finally(() => button.setWaiting(false));
				}
			});
		}
		#showQrCode(deeplink) {
			makeQrCodeTo(this.#qrContainer, deeplink);
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_INSTALL_APP);
			this.#repeatingRequest.start(this.#fetchQrCode.bind(this));
		}
		beforeDismiss(option) {
			this.#repeatingRequest.stop();
			if (this.#unsubscribePull) {
				this.#unsubscribePull();
				this.#unsubscribePull = null;
			}
		}
		#fetchQrCode() {
			this.#showLoader();
			if (this.#isMobile) {
				this.#deeplink = '';
				this.#openAppButton.setDisabled(true);
			}
			return this.#linkProvider().then(response => {
				const link = response.data?.link;
				this.#deeplink = main_core.Type.isStringFilled(link) ? link : '';
				if (this.#isMobile) {
					this.#openAppButton.setDisabled(!canOpenDeepLink(this.#deeplink));
				} else if (canOpenDeepLink(this.#deeplink)) {
					this.#showQrCode(this.#deeplink);
				}
				this.#loader.hide();
			}).catch(() => {
				this.#deeplink = '';
				this.#openAppButton.setDisabled(true);
				this.#loader.hide();
			});
		}
		#subscribeToScanQr() {
			if (this.#unsubscribePull) {
				return;
			}
			const pull = this.#pullClientProvider();
			this.#unsubscribePull = pull.subscribe({
				moduleId: 'security',
				command: 'pushOtpCode',
				callback: async params => {
					const scanParams = {
						...params,
						signedUserId: this.#signedUserId
					};
					this.#activationErrorContainer.textContent = '';
					try {
						const response = await this.#callback(scanParams);
						if (!isOtpConnectionSuccessful(response)) {
							this.#activationErrorContainer.textContent = getOtpErrorMessage(response);
							return;
						}
						this.#isAppSuccessConnected = true;
						this.#onAppConnected(this);
						this.emit('onNextView', {
							viewCode: this.#finishOnAppConnected ? 'success' : '',
							options: {
								device: params.device
							}
						});
					} catch (error) {
						this.#activationErrorContainer.textContent = getOtpErrorMessage(error);
					} finally {
						this.#loader.hide();
					}
				}
			});
			pull.start(this.#pullConfig);
		}
		#showLoader() {
			if (this.#isMobile) {
				return;
			}
			main_core.Dom.clean(this.#qrContainer);
			this.#loader.show();
		}
		isAppSuccessConnected() {
			return this.#isAppSuccessConnected;
		}
	}

	const resumeOtpRequest = signedUserId => {
		return BX.ajax.runAction('intranet.v2.Otp.resumeOtp', {
			mode: 'ajax',
			method: 'POST',
			data: {
				signedUserId
			}
		});
	};
	const pauseOtpRequest = (days, signedUserId) => {
		return BX.ajax.runAction('intranet.v2.Otp.pauseOtp', {
			mode: 'ajax',
			method: 'POST',
			data: {
				signedUserId,
				days
			}
		});
	};
	const changeAuthPhoneRequest = (signedUserId, phoneNumber, flowId = null) => {
		return BX.ajax.runAction('intranet.v2.Otp.changeAuthPhone', {
			method: 'POST',
			data: {
				signedUserId,
				flowId,
				phoneNumber
			}
		});
	};
	const sendConfirmationCodeRequest = (signedUserId, flowId = null) => {
		return BX.ajax.runAction('intranet.v2.Otp.sendConfirmationCode', {
			method: 'POST',
			data: {
				signedUserId,
				flowId
			}
		});
	};
	const removeChannelRequest = (signedUserId, channel) => {
		return main_core.ajax.runAction('intranet.v2.Otp.removeChannel', {
			method: 'POST',
			data: {
				signedUserId,
				channel
			}
		});
	};
	const deeplinkRequest = (intent, ttl) => {
		return main_core.ajax.runAction('mobile.deeplink.get', {
			data: {
				intent,
				ttl
			}
		});
	};

	class SendNumberView extends BaseView {
		#signedUserId;
		#phoneNumber;
		#isPhoneNumberConfirmed;
		#changeClicked;
		#forceChangeMode = false;
		#container = new main_core_cache.MemoryCache();
		#sendButton;
		#skipButton;
		#titleContainer;
		#errorContainer;
		#isMobile;
		#changePhoneRequest;
		#onPhoneChange;
		#nextViewResolver;
		#onContactConfirmed;
		#isSkippingDeviceConnectProvider;
		#flowIdProvider;
		#canSwitchChannelProvider;
		#switchChannelButton;
		#canFinishProvider;
		#finishButton;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#changePhoneRequest = main_core.Type.isFunction(options.changePhoneRequest) ? options.changePhoneRequest : changeAuthPhoneRequest;
			this.#onPhoneChange = options.onPhoneChange;
			this.#nextViewResolver = main_core.Type.isFunction(options.nextViewResolver) ? options.nextViewResolver : null;
			this.#phoneNumber = main_core.Type.isString(options.phoneNumber) ? ui_type.PhoneFormatter.formatValue(options.phoneNumber) : '';
			this.#isPhoneNumberConfirmed = options.isPhoneNumberConfirmed === true;
			this.#changeClicked = false;
			this.#isMobile = main_core.Browser.isMobile();
			this.#onContactConfirmed = main_core.Type.isFunction(options.onContactConfirmed) ? options.onContactConfirmed : () => Promise.resolve();
			this.#isSkippingDeviceConnectProvider = main_core.Type.isFunction(options.isSkippingDeviceConnectProvider) ? options.isSkippingDeviceConnectProvider : () => options.hideSkipButton === true;
			this.#flowIdProvider = options.flowIdProvider || (() => null);
			this.#canSwitchChannelProvider = main_core.Type.isFunction(options.canSwitchChannelProvider) ? options.canSwitchChannelProvider : () => false;
			this.#switchChannelButton = createSwitchChannelButton(this, 'email');
			this.#canFinishProvider = main_core.Type.isFunction(options.canFinishProvider) ? options.canFinishProvider : () => false;
			this.#finishButton = createFinishButton(this, errors => this.#setError(errors), options.onFinish);
			this.#sendButton = this.#createSendBtn();
			this.#skipButton = SendNumberView.createSkipAddPhoneNumberButton(this);
			this.#titleContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-enter-code-subtitle">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_SUBTITLE')}</div>
		`;
			this.#errorContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-errors"
				data-testid="bx-intranet-push-otp-connect-popup-number-error"
			></div>
		`;
		}
		#renderTitle() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_TITLE')}</span>`;
		}
		#renderCurrentPhoneNumber() {
			return main_core.Tag.render`
			<div>
				<div
					class="intranet-push-otp-connect-popup__view-phone-number-value"
					data-testid="bx-intranet-push-otp-connect-popup-number-value"
				>${this.#phoneNumber}</div>
				${this.#renderChangeNumberBtn()}
				${this.#errorContainer}
			</div>
		`;
		}
		#renderInputPhoneNumber() {
			const input = main_core.Dom.create('input', {
				attrs: {
					className: 'intranet-push-otp-connect-popup__view-phone-number-input',
					type: 'text',
					name: 'phone_number',
					'data-testid': 'bx-intranet-push-otp-connect-popup-number-input'
				},
				props: {
					value: ui_type.PhoneFormatter.formatValue(this.#phoneNumber)
				},
				events: {
					input: event => {
						if (main_core.Type.isElementNode(event?.target)) {
							event.target.value = ui_type.PhoneFormatter.formatValue(event.target.value);
							this.#phoneNumber = event.target.value;
						}
					}
				}
			});
			if (main_core.Reflection.getClass(BX.PhoneNumber)) {
				const phoneInput = new BX.PhoneNumber.Input({
					node: input
				});

				// eslint-disable-next-line promise/catch-or-return
				phoneInput.waitForInitialization().then(() => {
					const countryCode = main_core.Text.encode(phoneInput.getCountryCode());
					if (countryCode) {
						input.placeholder = `+${countryCode}`;
					}
				});
			}
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-phone-number-input-box">
				${this.#titleContainer}
				${input}
				${this.#errorContainer}
			</div>
		`;
		}
		#renderChangeNumberBtn() {
			return main_core.Dom.create('a', {
				attrs: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-number-change'
				},
				props: {
					className: 'intranet-push-otp-connect-popup__view-phone-number-link'
				},
				html: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CHANGE_NUMBER_BTN'),
				events: {
					click: () => {
						this.#phoneNumber = '';
						this.#changeClicked = true;
						const container = this.render().querySelector('.intranet-push-otp-connect-popup__view-connect-container');
						main_core.Dom.clean(container);
						const inputBox = this.#renderInputPhoneNumber();
						main_core.Dom.append(inputBox, container);
						main_core.Dom.append(main_core.Tag.render`<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>`, container);
						inputBox.querySelector('input')?.focus();
					}
				}
			});
		}
		render() {
			return this.#container.remember('view', () => {
				if (this.#isMobile) {
					return this.#renderMobileView();
				}
				const shouldShowInput = this.#forceChangeMode || !main_core.Type.isStringFilled(this.#phoneNumber);
				return main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-number">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_DESC')}</div>
					<div class="intranet-push-otp-connect-popup__view-connect-container --space-between --code">
						${shouldShowInput ? this.#renderInputPhoneNumber() : this.#renderCurrentPhoneNumber()}
						<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>
					</div>
					<div class="intranet-push-otp-connect-popup__view-button-container">
						${this.#renderSecondaryButton()}
						${this.#sendButton.render()}
					</div>
				</div>
			`;
			});
		}
		getPopupWidth() {
			return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
		}
		#renderMobileView() {
			const shouldShowInput = this.#forceChangeMode || !main_core.Type.isStringFilled(this.#phoneNumber);
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile" data-testid="bx-intranet-push-otp-connect-popup-number">
				<div><div class="intranet-push-otp-connect-popup__popup-title">${this.#renderTitle()}</div>${this.renderStepIndicators()}</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_NUMBER_DESC')}</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile --phone">
					${shouldShowInput ? this.#renderInputPhoneNumber() : this.#renderCurrentPhoneNumber()}
					<div class="intranet-push-otp-connect-popup__view-phone-number-phone"></div>
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container --mobile">${this.#renderSecondaryButton()}${this.#sendButton.render()}</div>
			</div>
		`;
		}
		#renderSecondaryButton() {
			if (this.#isSkippingDeviceConnectProvider()) {
				if (this.#canFinishProvider()) {
					return this.#finishButton.render();
				}
				return this.#canSwitchChannelProvider() ? this.#switchChannelButton.render() : '';
			}
			return this.#skipButton.render();
		}
		#createSendBtn() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_NEXT_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				disabled: false,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-number-next'
				},
				onclick: button => {
					if (button.isWaiting() || button.isDisabled()) {
						return;
					}
					this.#cleanError();
					if (!this.#isSkippingDeviceConnectProvider() && !this.#changeClicked && this.#isPhoneNumberConfirmed && !this.#forceChangeMode) {
						button.setWaiting(true);
						this.#onContactConfirmed(this.#flowIdProvider()).then(() => {
							this.emit('onNextView', {
								viewCode: 'success',
								options: {
									phoneNumber: this.#phoneNumber
								}
							});
						}).catch(response => this.#setError(response?.errors ?? [])).finally(() => button.setWaiting(false));
						return;
					}
					this.#sendNumber();
				}
			});
		}
		#sendNumber() {
			if (this.#sendButton.isWaiting()) {
				return;
			}
			this.#sendButton.setWaiting(true);
			if (main_core.Type.isFunction(this.#onPhoneChange)) {
				this.#onPhoneChange(this.#phoneNumber);
			}
			this.#changePhoneRequest(this.#signedUserId, this.#phoneNumber, this.#flowIdProvider()).then(response => {
				if (response.data !== true) {
					this.#sendButton.setWaiting(false);
					return;
				}
				this.#isPhoneNumberConfirmed = false;
				this.#goToNextView();
			}, response => {
				this.#setError(response.errors);
				this.#sendButton.setWaiting(false);
			}).catch(response => {
				this.#setError(response.errors);
				this.#sendButton.setWaiting(false);
			});
		}

		/**
		 * An accepted number may open a channel of its own, and only its start says which view follows.
		 */
		#goToNextView() {
			if (this.#nextViewResolver === null) {
				this.#sendButton.setWaiting(false);
				this.#nextView();
				return;
			}
			this.#nextViewResolver(this.#phoneNumber).then(viewCode => {
				this.#sendButton.setWaiting(false);
				this.#nextView(viewCode);
			}).catch(() => {
				this.#sendButton.setWaiting(false);
				this.#nextView();
			});
		}

		/**
		 * A failed call start skips the call view, so the next view is told where to return.
		 */
		#nextView(code = null) {
			this.emit('onNextView', {
				viewCode: code,
				options: {
					phoneNumber: this.#phoneNumber,
					previousViewCode: this.getId()
				}
			});
		}
		#setError(errors) {
			main_core.Dom.clean(this.#errorContainer);
			errors.forEach(error => {
				main_core.Dom.append(main_core.Tag.render`<span>${error.message}</span>`, this.#errorContainer);
			});
		}
		#cleanError() {
			main_core.Dom.clean(this.#errorContainer);
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_INPUT_PHONE);
			this.render().querySelector('input')?.focus();
		}
		afterDismiss(option) {
			this.#container.delete('view');
			main_core.Dom.clean(this.#errorContainer);
		}
		setForceChangeMode(force) {
			this.#forceChangeMode = force;
		}
		isForceChangeMode() {
			return this.#forceChangeMode;
		}
		static createSkipAddPhoneNumberButton(view) {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_SKIP_ADD_PHONE_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				disabled: false,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-skip-add-phone'
				},
				onclick: () => {
					BX.userOptions.del('intranet', 'require_phone_confirmation');
					if (view.isForceChangeMode()) {
						view.emit('onParentClose');
					} else {
						view.emit('onNextView', {
							viewCode: 'success'
						});
					}
				}
			});
		}
	}

	/**
	 * Confirmation call of the phone setup scenario. The lifecycle of the attempt belongs to the shared
	 * runtime, the popup brings the api of its own scenario, the analytics of the settings and the
	 * restart every newly accepted number needs.
	 */
	class ConfirmationCallRuntime extends intranet_phoneConfirmation.CallRuntime {
		constructor(options = {}) {
			const {
				signedUserId,
				...runtimeOptions
			} = options;
			super({
				...runtimeOptions,
				api: runtimeOptions.api ?? new intranet_phoneConfirmation.PhoneConfirmationApi(intranet_phoneConfirmation.ConfirmationScenario.Setup, {
					signedUserId
				}),
				analytics: {
					switchToSms: () => Analytics.sendEvent(Analytics.SWITCH_CALL_TO_SMS),
					success: () => Analytics.sendEvent(Analytics.CALL_CONFIRMATION_SUCCESS),
					failure: status => Analytics.sendEvent(status === intranet_phoneConfirmation.CallStatus.Expired ? Analytics.CALL_CONFIRMATION_EXPIRED : Analytics.CALL_CONFIRMATION_UNAVAILABLE)
				}
			});
		}

		/**
		 * Invalidate the previous phone before the server can save its replacement.
		 */
		invalidateForPhoneNumber(phoneNumber) {
			this.release();
			this.state.dropCallAttempt();
			this.state.setPhoneNumber(phoneNumber);
			this.chooseCall();
		}
		restartForPhoneNumber(phoneNumber) {
			this.state.setPhoneNumber(phoneNumber);
			return this.start();
		}
	}

	const CallViewStatus = Object.freeze({
		Waiting: 'waiting',
		Expired: 'expired',
		Error: 'error',
		Renewing: 'renewing'
	});
	const QR_CODE_SIZE = 162;

	/**
	 * Shows a single call attempt: service number, its QR duplicate and the time the attempt is valid.
	 * The view owns no network call - the attempt comes from outside and user actions leave as events.
	 */
	class ConfirmationCallView extends BaseView {
		#callAttempt = null;
		#status = CallViewStatus.Waiting;
		#qrRenderer;
		#phoneNumberProvider;
		#container = new main_core_cache.MemoryCache();
		#numberNode;
		#attemptNode;
		#qrNode;
		#connectNode;
		#timerNode;
		#statusNode;
		#errorNode;
		#retryContainer;
		#retryButton;
		#smsButton;
		#backButton;
		#continueButton;
		#timerInterval = null;
		#isShown = false;
		constructor(options = {}) {
			super(options);
			this.#qrRenderer = main_core.Type.isFunction(options.qrRenderer) ? options.qrRenderer : makeQrCodeTo;
			this.#phoneNumberProvider = main_core.Type.isFunction(options.phoneNumberProvider) ? options.phoneNumberProvider : () => '';
			this.#numberNode = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-number" data-testid="bx-intranet-push-otp-connect-popup-call-number"></div>
		`;
			this.#attemptNode = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-attempt">
				<div class="intranet-push-otp-connect-popup__view-call-instruction">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_INSTRUCTION')}
				</div>
				${this.#numberNode}
			</div>
		`;
			this.#qrNode = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-qr" role="img" data-testid="bx-intranet-push-otp-connect-popup-call-qr"></div>
		`;
			this.#timerNode = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-timer"
				role="timer"
				data-testid="bx-intranet-push-otp-connect-popup-call-timer"
			></div>
		`;
			this.#statusNode = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-status"
				role="status"
				aria-live="polite"
				data-testid="bx-intranet-push-otp-connect-popup-call-status"
			></div>
		`;
			this.#errorNode = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-call-error"
				role="alert"
				data-testid="bx-intranet-push-otp-connect-popup-call-error"
			></div>
		`;
			this.#retryButton = this.#createRetryButton();
			this.#retryContainer = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-call-retry --hidden">${this.#retryButton}</div>
		`;
			this.#connectNode = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-connect-container --call">
				<div class="intranet-push-otp-connect-popup__view-call-info">
					${this.#attemptNode}
					${this.#timerNode}
					${this.#statusNode}
					${this.#errorNode}
					${this.#retryContainer}
				</div>
				${this.#qrNode}
			</div>
		`;
			this.#smsButton = options.canSwitchToSms === true ? this.#createSmsButton() : null;
			this.#backButton = this.#createBackButton();
			this.#continueButton = this.#createContinueButton();
			if (main_core.Type.isObjectLike(options.callAttempt)) {
				this.setCallAttempt(options.callAttempt);
			}
		}
		render() {
			return this.#container.remember('view', () => {
				return main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-call">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_TITLE')}</span>
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_DESCRIPTION')}
					</div>
					${this.#connectNode}
					${this.#renderButtonContainer()}
				</div>
			`;
			});
		}
		setCallAttempt(callAttempt) {
			this.#callAttempt = callAttempt;
			this.#status = CallViewStatus.Waiting;
			this.#setRetryWaiting(false);
			this.#showNumber(callAttempt.providerPhoneNumber);
			this.#showQrCode(callAttempt.providerPhoneNumber);
			this.#applyStatus();
			this.#startTimer();
		}
		setError(message = null) {
			this.#stopTimer();
			this.#status = CallViewStatus.Error;
			this.#setRetryWaiting(false);
			this.#errorNode.textContent = main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_ERROR');
			this.#applyStatus();
		}
		setExpired() {
			this.#stopTimer();
			this.#status = CallViewStatus.Expired;
			this.#setRetryWaiting(false);
			this.#applyStatus();
		}

		/**
		 * The expired attempt stays dimmed, while the new number the runtime asks for on its own is
		 * awaited on the busy retry instead of a verdict.
		 */
		setRenewing() {
			this.#stopTimer();
			this.#status = CallViewStatus.Renewing;
			this.#setRetryWaiting(true);
			this.#applyStatus();
		}
		setRetryWaiting(isWaiting) {
			this.#setRetryWaiting(isWaiting === true);
		}
		getStatus() {
			return this.#status;
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_CALL_CONFIRMATION);
			this.#isShown = true;
			if (this.#status === CallViewStatus.Waiting) {
				this.#startTimer();
			}
		}
		beforeDismiss(option) {
			this.#isShown = false;
			this.#stopTimer();
		}

		/**
		 * The switch to the sms belongs to the row only while the channel is reachable: without it the
		 * navigation is the single block of the row and keeps the alignment of every other view.
		 */
		#renderButtonContainer() {
			const hasSmsButton = this.#smsButton !== null;
			const container = main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-button-container">
				${hasSmsButton ? this.#smsButton.render() : ''}
				<div class="intranet-push-otp-connect-popup__view-call-navigation">
					${this.#backButton.render()}
					${this.#continueButton.render()}
				</div>
			</div>
		`;
			main_core.Dom.toggleClass(container, '--call', hasSmsButton);
			return container;
		}
		#showNumber(providerPhoneNumber) {
			this.#numberNode.textContent = this.#formatPhoneNumber(providerPhoneNumber);
		}
		#formatPhoneNumber(providerPhoneNumber) {
			try {
				const formattedPhoneNumber = ui_type.PhoneFormatter.formatValue(providerPhoneNumber);
				return main_core.Type.isStringFilled(formattedPhoneNumber) ? formattedPhoneNumber : providerPhoneNumber;
			} catch {
				return providerPhoneNumber;
			}
		}
		#showQrCode(providerPhoneNumber) {
			this.#qrNode.setAttribute('aria-label', main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_QR_LABEL', {
				'#PHONE_NUMBER#': providerPhoneNumber
			}));
			this.#qrRenderer(this.#qrNode, intranet_phoneConfirmation.buildCallLink(providerPhoneNumber), QR_CODE_SIZE);
			// The generator names its own image, so the labelled container stays the only accessible name.
			for (const node of this.#qrNode.children) {
				node.setAttribute('aria-hidden', 'true');
			}
		}
		#clearQrCode() {
			main_core.Dom.clean(this.#qrNode);
			this.#qrNode.removeAttribute('aria-label');
		}

		/**
		 * An ended attempt keeps its number and QR code in place, dimmed: the QR code dials a number that
		 * no longer works, so it leaves the accessibility tree while the status tells about the expiry.
		 */
		#applyStatus() {
			const isWaiting = this.#status === CallViewStatus.Waiting;
			const isError = this.#status === CallViewStatus.Error;
			const isAttemptInactive = !isWaiting && !isError;
			if (!isError) {
				this.#errorNode.textContent = '';
			}
			this.#statusNode.textContent = this.#status === CallViewStatus.Expired ? main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_STATUS_EXPIRED') : '';
			if (!isWaiting) {
				this.#timerNode.textContent = '';
			}
			if (isError) {
				this.#clearQrCode();
			}
			if (isAttemptInactive) {
				this.#qrNode.setAttribute('aria-hidden', 'true');
			} else {
				this.#qrNode.removeAttribute('aria-hidden');
			}
			main_core.Dom.toggleClass(this.#attemptNode, '--hidden', isError);
			main_core.Dom.toggleClass(this.#attemptNode, '--inactive', isAttemptInactive);
			main_core.Dom.toggleClass(this.#qrNode, '--hidden', isError);
			main_core.Dom.toggleClass(this.#qrNode, '--inactive', isAttemptInactive);
			main_core.Dom.toggleClass(this.#connectNode, '--without-qr', isError);
			main_core.Dom.toggleClass(this.#statusNode, '--alert', this.#status === CallViewStatus.Expired);
			main_core.Dom.toggleClass(this.#retryContainer, '--hidden', isWaiting);
		}

		/**
		 * Only a shown view may own an interval: the popup dismisses the current view alone,
		 * so a countdown started on a hidden one would outlive the popup itself.
		 */
		#startTimer() {
			this.#stopTimer();
			this.#tickTimer();
			if (this.#isShown && this.#status === CallViewStatus.Waiting) {
				this.#timerInterval = setInterval(() => this.#tickTimer(), 1000);
			}
		}
		#stopTimer() {
			if (this.#timerInterval !== null) {
				clearInterval(this.#timerInterval);
				this.#timerInterval = null;
			}
		}
		#tickTimer() {
			if (this.#callAttempt === null) {
				return;
			}
			const remainingSeconds = intranet_phoneConfirmation.getRemainingSecondsFromNow(this.#callAttempt.expiresAt);
			if (remainingSeconds <= 0) {
				this.#expire();
				return;
			}
			this.#timerNode.textContent = main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_TIMER', {
				'#TIME#': intranet_phoneConfirmation.formatRemainingTime(remainingSeconds)
			});
		}
		#expire() {
			this.setExpired();
			this.emit('onCallExpired');
		}
		#createRetryButton() {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="intranet-push-otp-connect-popup__view-enter-code-new intranet-push-otp-connect-popup__view-call-retry-link"
				data-testid="bx-intranet-push-otp-connect-popup-call-retry"
			>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_RETRY_BTN')}</button>
		`;
			main_core.Event.bind(button, 'click', () => {
				if (button.disabled) {
					return;
				}
				this.emit('onRetryCall');
			});
			return button;
		}
		#setRetryWaiting(isWaiting) {
			this.#retryButton.disabled = isWaiting;
			if (isWaiting) {
				this.#retryButton.setAttribute('aria-busy', 'true');
			} else {
				this.#retryButton.removeAttribute('aria-busy');
			}
		}
		#createSmsButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_SMS_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-call-sms'
				},
				onclick: () => {
					this.emit('onSwitchToSms');
					this.emit('onNextView', {
						viewCode: 'code',
						options: {
							phoneNumber: this.#phoneNumberProvider()
						}
					});
				}
			});
		}
		#createBackButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_BUTTON_BACK'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-call-back'
				},
				onclick: () => {
					this.emit('onPreviousView');
				}
			});
		}
		#createContinueButton() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_NEXT_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				props: {
					'aria-label': main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_CONTINUE_LABEL'),
					'data-testid': 'bx-intranet-push-otp-connect-popup-call-continue'
				}
			});
			button.setDisabled(true);
			return button;
		}
	}

	class DeviceConnectedView extends BaseView {
		#button;
		#phoneLabel;
		#phoneOs;
		#isProcessing = false;
		#isMobile;
		constructor(options) {
			super(options);
			this.#button = this.#createContinueBtn();
			this.#phoneLabel = main_core.Type.isStringFilled(options.phoneLabel) ? options.phoneLabel : '';
			this.#phoneOs = main_core.Type.isStringFilled(options.phoneOs) ? options.phoneOs : '';
			this.#isMobile = main_core.Browser.isMobile();
		}
		#renderTitle() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECTED_TITLE')}</span>`;
		}
		beforeShow(options) {
			this.#phoneLabel = options?.device?.displayModel ?? '';
			this.#phoneOs = options?.device?.manufacturer === 'Apple' ? 'ios' : 'android';
			this.#isProcessing = false;
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_INSTALL_APP_SUCCESS);
		}
		render() {
			if (this.#isMobile) {
				return this.#renderMobileView();
			}
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_DESC')}</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container">
					<div class="intranet-push-otp-connect-popup__view-connect-device">
						<div class="intranet-push-otp-connect-popup__view-connect-logo ${this.#phoneOs === 'ios' ? '' : '--android'}"></div>
						<div class="intranet-push-otp-connect-popup__view-connect-logo-text">${main_core.Text.encode(this.#phoneLabel)}</div>
					</div>
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container">
					${this.#button.render()}
				</div>
			</div>
		`;
		}
		getPopupWidth() {
			return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
		}
		#renderMobileView() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile">
				<div>
					<div class="intranet-push-otp-connect-popup__popup-title">
						${this.#renderTitle()}
					</div>
					${this.renderStepIndicators()}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile --device">
					<div class="intranet-push-otp-connect-popup__view-connect-device">
						<div class="intranet-push-otp-connect-popup__view-connect-logo ${this.#phoneOs === 'ios' ? '' : '--android'}"></div>
						<div class="intranet-push-otp-connect-popup__view-connect-logo-text">${main_core.Text.encode(this.#phoneLabel)}</div>
					</div>
				</div>
				<div class="intranet-push-otp-connect-popup__view-button-container --mobile">
					${this.#button.render()}
				</div>
			</div>
		`;
		}
		#createContinueBtn() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_NEXT_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				disabled: false,
				onclick: button => {
					if (this.#isProcessing || button.isWaiting()) {
						return;
					}
					this.#isProcessing = true;
					this.emit('onNextView', {
						viewCode: null,
						options: {
							closeIfLast: true
						}
					});
				}
			});
		}
	}

	const resolveCallback = (candidate, fallback) => {
		return main_core.Type.isFunction(candidate) ? candidate : fallback;
	};
	class EnterCodeView extends BaseView {
		#signedUserId;
		#cooldown = 0;
		#input;
		#button;
		#errorContainer;
		#timerContainer;
		#cooldownInterval;
		#isPhoneNumberConfirmed = false;
		#codeSent = false;
		#container = new main_core_cache.MemoryCache();
		#phoneNumber = '';
		#backButton;
		#isFirstView = false;
		#skipButton;
		#forceChangeMode = false;
		#isMobile;
		#confirmationState = null;
		#sendCodeRequest;
		#onContactConfirmed;
		#isSkippingDeviceConnectProvider;
		#flowIdProvider;
		#isContactConfirmed = false;
		#canSwitchChannelProvider;
		#switchChannelButton;
		#canFinishProvider;
		#finishButton;
		#previousViewCode = null;
		#canSwitchToCallProvider;
		#switchToCallButton;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#phoneNumber = options.phoneNumber || '';
			this.#confirmationState = main_core.Type.isObjectLike(options.confirmationState) ? options.confirmationState : null;
			this.#sendCodeRequest = resolveCallback(options.sendCodeRequest, sendConfirmationCodeRequest);
			this.#isMobile = main_core.Browser.isMobile();
			this.#onContactConfirmed = resolveCallback(options.onContactConfirmed, () => Promise.resolve());
			this.#isSkippingDeviceConnectProvider = resolveCallback(options.isSkippingDeviceConnectProvider, () => options.hideSkipButton === true);
			this.#flowIdProvider = resolveCallback(options.flowIdProvider, () => null);
			this.#canSwitchChannelProvider = resolveCallback(options.canSwitchChannelProvider, () => false);
			this.#switchChannelButton = createSwitchChannelButton(this, 'email');
			this.#canFinishProvider = resolveCallback(options.canFinishProvider, () => false);
			this.#finishButton = createFinishButton(this, errors => this.#setError(errors), options.onFinish);
			this.#canSwitchToCallProvider = resolveCallback(options.canSwitchToCallProvider, () => false);
			this.#switchToCallButton = createSwitchToCallButton(this);
			this.#backButton = this.#createBackBtn();
			this.#skipButton = SendNumberView.createSkipAddPhoneNumberButton(this);
			this.#input = new CodeInput({
				codeLength: 6,
				name: 'confirm_code',
				className: 'confirm-code-input --primary',
				containerClassName: 'enter-confirm-code-container',
				complete: () => {
					this.#button.setDisabled(false);
					this.#confirmCode();
				},
				input: () => {
					this.#cleanError();
				}
			});
			this.#button = this.#createConfirmCodeBtn();
			this.#timerContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-cooldown"
				id="enter-code-cooldown-timer"
				data-testid="bx-intranet-push-otp-connect-popup-code-cooldown"
			>
			</div>
		`;
			this.#errorContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup__view-enter-code-errors"
				role="alert"
				id="enter-code-error-container"
				data-testid="bx-intranet-push-otp-connect-popup-code-error"
			></div>
		`;
		}
		#renderTitle() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_TITLE')}</span>`;
		}
		render() {
			return this.#container.remember('view', () => {
				const stepInfo = this.getStepInfo();
				this.#isFirstView = stepInfo.current === 1;
				if (this.#isMobile) {
					return this.#renderMobileView();
				}
				return main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-container" data-testid="bx-intranet-push-otp-connect-popup-code">
					<div>
						<div class="intranet-push-otp-connect-popup__popup-title">
							${this.#renderTitle()}
						</div>
						${this.renderStepIndicators()}
					</div>
					<div class="intranet-push-otp-connect-popup__view-description-text">
						${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_DESCRIPTION', {
				'#PHONE_NUMBER#': `<strong>${this.#phoneNumber}</strong>`
			})}
					</div>
					<div
						class="intranet-push-otp-connect-popup__view-enter-code-container --content-center"
						data-testid="bx-intranet-push-otp-connect-popup-code-input"
					>
							${this.#input.render()}
							${this.#errorContainer}
							${this.#timerContainer}
					</div>
					${this.#renderButtonContainer()}
				</div>
			`;
			});
		}
		getPopupWidth() {
			return this.#isMobile ? MOBILE_POPUP_WIDTH : null;
		}
		#renderMobileView() {
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container --mobile" data-testid="bx-intranet-push-otp-connect-popup-code">
				<div><div class="intranet-push-otp-connect-popup__popup-title">${this.#renderTitle()}</div>${this.renderStepIndicators()}</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_ENTER_CODE_DESCRIPTION', {
			'#PHONE_NUMBER#': `<strong>${this.#phoneNumber}</strong>`
		})}
				</div>
				<div
					class="intranet-push-otp-connect-popup__view-enter-code-container --content-center --mobile"
					data-testid="bx-intranet-push-otp-connect-popup-code-input"
				>
					${this.#input.render()}${this.#errorContainer}${this.#timerContainer}
				</div>
				${this.#renderButtonContainer()}
			</div>
		`;
		}

		/**
		 * The switch to the call opens the row the way the switch to the sms does on the call view, while
		 * the rest of the row keeps its own block. Without the switch the row stays exactly as it was.
		 */
		#renderButtonContainer() {
			const backButton = this.#isFirstView ? '' : this.#backButton.render();
			const container = this.#canSwitchToCallProvider() ? main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-button-container --call">
					${this.#switchToCallButton.render()}
					<div class="intranet-push-otp-connect-popup__view-call-navigation">
						${this.#renderSecondaryButton()}
						${backButton}
						${this.#button.render()}
					</div>
				</div>
			` : main_core.Tag.render`
				<div class="intranet-push-otp-connect-popup__view-button-container">
					${this.#renderSecondaryButton()}
					${backButton}
					${this.#button.render()}
				</div>
			`;
			main_core.Dom.toggleClass(container, '--mobile', this.#isMobile);
			return container;
		}
		#renderSecondaryButton() {
			if (this.#isSkippingDeviceConnectProvider()) {
				if (this.#canFinishProvider()) {
					return this.#finishButton.render();
				}
				return this.#canSwitchChannelProvider() ? this.#switchChannelButton.render() : '';
			}
			return this.#skipButton.render();
		}
		#createConfirmCodeBtn() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CONNECT_CONFIRM_BTN'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-code-confirm'
				},
				onclick: () => {
					if (!this.#codeSent) {
						return;
					}
					this.#confirmCode();
				}
			});
			button.setDisabled(true);
			return button;
		}
		sendCode() {
			if (!this.#canSendCode()) {
				return Promise.resolve();
			}
			this.#cleanError();
			this.#button.setWaiting(true);
			this.#codeSent = true;
			const phoneRevision = this.#confirmationState?.getPhoneRevision();
			return this.#sendCodeRequest(this.#signedUserId, this.#flowIdProvider()).then(response => {
				if (phoneRevision !== this.#confirmationState?.getPhoneRevision()) {
					return;
				}
				if (isOtpConnectionSuccessful(response)) {
					this.#applyResendDeadline(response.data);
				} else {
					this.#setError(response?.errors ?? []);
				}
				this.#button.setWaiting(false);
			}, response => {
				if (phoneRevision !== this.#confirmationState?.getPhoneRevision()) {
					return;
				}
				this.#setError(response.errors);
				this.#applyResendDeadline(response.data);
				this.#button.setWaiting(false);
			}).catch(response => {
				this.#setError(response?.errors ?? []);
				this.#button.setWaiting(false);
			});
		}
		#applyResendDeadline(data) {
			if (this.#confirmationState === null) {
				this.#cooldown = main_core.Type.isNumber(data?.DATE_SEND) ? data.DATE_SEND : 0;
				this.#startCooldownTimer();
				return;
			}
			const resendAt = intranet_phoneConfirmation.resolveResendAt(data?.smsResendAt, data?.DATE_SEND);
			this.#confirmationState.markSmsSent(resendAt);
			this.#cooldown = resendAt === null ? 0 : intranet_phoneConfirmation.getRemainingSecondsFromNow(resendAt);
			this.#startCooldownTimer();
		}

		/**
		 * Restores the resend countdown of an SMS sent before this view was shown, so a return to the
		 * view neither sends a new code nor restarts the server side interval.
		 */
		#restoreResendDeadline() {
			if (this.#confirmationState === null) {
				return;
			}
			const resendAt = this.#confirmationState.getSmsResendAt();
			this.#cooldown = main_core.Type.isNumber(resendAt) ? intranet_phoneConfirmation.getRemainingSecondsFromNow(resendAt) : 0;
			if (this.#cooldown > 0) {
				this.#startCooldownTimer();
				return;
			}
			this.#showResendBtn();
		}
		#canSendCode() {
			return this.#cooldown <= 0 && !this.#codeSent;
		}
		#startCooldownTimer() {
			clearInterval(this.#cooldownInterval);
			if (!this.#cooldown || !this.#timerContainer) {
				return;
			}
			const tickTimer = () => {
				if (this.#cooldown <= 0) {
					this.#showResendBtn();
					return;
				}
				main_core.Dom.clean(this.#timerContainer);
				main_core.Dom.append(this.#renderTimer(), this.#timerContainer);
				this.#cooldown--;
			};
			tickTimer();
			this.#cooldownInterval = setInterval(() => {
				tickTimer();
				if (this.#cooldown < 0) {
					clearInterval(this.#cooldownInterval);
				}
			}, 1000);
		}
		beforeDismiss(options) {
			clearInterval(this.#cooldownInterval);
		}
		#showResendBtn() {
			main_core.Dom.clean(this.#timerContainer);
			main_core.Dom.append(this.#renderResendBtn(), this.#timerContainer);
		}
		#renderResendBtn() {
			return main_core.Dom.create('a', {
				attrs: {
					href: '#',
					'data-testid': 'bx-intranet-push-otp-connect-popup-code-resend'
				},
				props: {
					className: 'intranet-push-otp-connect-popup__view-enter-code-new'
				},
				html: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RESEND_CODE'),
				events: {
					click: () => {
						this.#codeSent = false;
						this.#input.clear();
						this.sendCode();
					}
				}
			});
		}
		#renderTimer() {
			return main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_COOLDOWN', {
			'#SEC#': this.#cooldown
		})}</span>`;
		}
		async #confirmCode() {
			if (this.#button.isWaiting()) {
				return;
			}
			this.#cleanError();
			this.#button.setWaiting(true);
			try {
				const flowId = this.#flowIdProvider();
				let response = {
					status: 'success'
				};
				if (!this.#isContactConfirmed) {
					response = await BX.ajax.runAction('intranet.v2.Otp.confirmationPhoneNumber', {
						method: 'POST',
						data: {
							signedUserId: this.#signedUserId,
							code: this.#input.getValue(),
							flowId
						}
					});
					if (!isOtpConnectionSuccessful(response)) {
						this.#setError(response?.errors ?? []);
						return;
					}
					this.#isContactConfirmed = true;
				}
				response = (await this.#onContactConfirmed(flowId)) ?? response;
				if (isOtpConnectionSuccessful(response)) {
					this.#isPhoneNumberConfirmed = true;
					this.emit('onNextView', {
						viewCode: response.skipDeviceConnectCompleted === true ? response.nextViewCode ?? 'success' : null,
						options: {
							closeIfLast: true
						}
					});
				} else {
					this.#setError(response?.errors ?? []);
				}
			} catch (response) {
				this.#setError(response?.errors ?? []);
			} finally {
				this.#button.setWaiting(false);
			}
		}
		#setError(errors) {
			this.#input.setInputClass('confirm-code-input --danger');
			main_core.Dom.clean(this.#errorContainer);
			const errorList = main_core.Type.isArrayFilled(errors) ? errors : [{}];
			errorList.forEach(error => {
				const node = main_core.Dom.create('span', {
					text: getOtpErrorMessage({
						errors: [error]
					})
				});
				if (main_core.Type.isStringFilled(error?.code)) {
					node.dataset.errorCode = error.code;
				}
				main_core.Dom.append(node, this.#errorContainer);
			});
		}
		#cleanError() {
			this.#input.setInputClass('confirm-code-input --primary');
			main_core.Dom.clean(this.#errorContainer);
		}
		isPhoneNumberConfirmed() {
			return this.#isPhoneNumberConfirmed;
		}
		#createBackBtn() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_BUTTON_BACK'),
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				disabled: false,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-code-back'
				},
				onclick: () => {
					this.emit('onPreviousView', {
						viewCode: this.#previousViewCode
					});
				}
			});
		}
		beforeShow(option) {
			this.#previousViewCode = main_core.Type.isStringFilled(option.previousViewCode) ? option.previousViewCode : null;
			this.#codeSent = this.#confirmationState !== null && this.#confirmationState.wasSmsSent();
			if (option.phoneNumber) {
				this.#phoneNumber = option.phoneNumber;
			}
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_INPUT_PHONE_CODE);
			if (!this.#codeSent) {
				this.sendCode();
				return;
			}
			this.#restoreResendDeadline();
		}
		afterDismiss(option) {
			this.#container.delete('view');
			main_core.Dom.clean(this.#errorContainer);
			main_core.Dom.clean(this.#timerContainer);
			this.#cooldown = 0;
			this.#isContactConfirmed = false;
			clearInterval(this.#cooldownInterval);
			this.#input.clear();
		}
		setForceChangeMode(force) {
			this.#forceChangeMode = force;
		}
		isForceChangeMode() {
			return this.#forceChangeMode;
		}
	}

	class SuccessView extends BaseView {
		render() {
			// eslint-disable-next-line no-undef
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup-success-box ${main_core.Browser.isMobile() ? '--mobile' : ''}">
				<div class="intranet-push-otp-connect-popup-success-graphic">
					<div class="intranet-push-otp-connect-popup-success-logo"></div>
				</div>
				<div class="intranet-push-otp-connect-popup-success-title">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SUCCESS_TITLE')}</div>
				<div class="intranet-push-otp-connect-popup-success-subtitle">${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_SUCCESS_SUBTITLE')}</div>
			</div>
		`;
		}
		getPopupWidth() {
			return main_core.Browser.isMobile() ? MOBILE_POPUP_WIDTH : null;
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.ADD_PHONE_SUCCESS);
			setTimeout(() => {
				this.#setConfetti().then(() => {
					setTimeout(() => {
						this.emit('onParentClose');
					}, 1000);
				});
			}, 500);
		}
		#setConfetti() {
			if (main_core.Browser.isFirefox()) {
				const canvas = main_core.Tag.render`
				<canvas></canvas>
			`;
				main_core.Dom.style(canvas, 'position', 'fixed');
				main_core.Dom.style(canvas, 'top', '0px');
				main_core.Dom.style(canvas, 'left', '0px');
				main_core.Dom.style(canvas, 'pointer-events', 'none');
				main_core.Dom.style(canvas, 'z-index', '11111');
				main_core.Dom.style(canvas, 'width', '100%');
				main_core.Dom.style(canvas, 'height', '100%');
				main_core.Dom.append(canvas, document.body);
				const confetti = ui_confetti.Confetti.create(canvas, {
					resize: true,
					useWorker: true
				});
				return confetti({
					particleCount: 250,
					origin: {
						y: 0.65
					},
					spread: 100
				});
			}
			return ui_confetti.Confetti.fire({
				particleCount: 250,
				spread: 100,
				origin: {
					y: 0.65
				},
				zIndex: 111_111
			});
		}
	}

	const getReconnectQrViewPopupWidth = isMobile => isMobile ? MOBILE_POPUP_WIDTH : null;
	class ReconnectQrView extends BaseView {
		#signedUserId;
		#pullConfig;
		#callback;
		#intent;
		#deviceName;
		#devicePlatform;
		#qrContainer;
		#loader;
		#openAppButton;
		#deeplink = '';
		#isMobile;
		#isQrRevealed = false;
		#pull = null;
		#unsubscribePull = null;
		#repeatingRequest;
		#defaultTtl = 600;
		#activationErrorContainer;
		constructor(options) {
			super(options);
			this.#signedUserId = options.signedUserId || null;
			this.#pullConfig = main_core.Type.isObject(options.pullConfig) ? options.pullConfig : {};
			this.#callback = main_core.Type.isFunction(options.callback) ? options.callback : () => {};
			this.#intent = options.intent || '';
			this.#deviceName = options.deviceName || '';
			this.#devicePlatform = options.devicePlatform || '';
			this.#isMobile = main_core.Browser.isMobile();
			this.#qrContainer = main_core.Tag.render`<div class="intranet-push-otp-connect-popup__qr-container"></div>`;
			this.#repeatingRequest = new RepeatingRequest(this.#defaultTtl * 1000);
			this.#loader = new main_loader.Loader({
				target: this.#qrContainer,
				mode: 'inline',
				size: 120
			});
			this.#openAppButton = this.#createOpenAppButton();
			this.#activationErrorContainer = main_core.Tag.render`
			<div
				class="intranet-push-otp-connect-popup-alert-text"
				data-testid="bx-intranet-push-otp-connect-popup-activation-error"
				role="alert"
			></div>
		`;
		}
		render() {
			if (this.#isMobile) {
				return this.#renderMobileView();
			}
			this.#renderQRPlaceholder();
			const deviceIconClass = this.#devicePlatform.toLowerCase() === 'ios' ? 'intranet-push-otp-connect-popup__reconnect-device-icon' : 'intranet-push-otp-connect-popup__reconnect-device-icon --android';
			return main_core.Tag.render`
			<div class="intranet-push-otp-connect-popup__view-container">
				<div class="intranet-push-otp-connect-popup__popup-title">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_TITLE')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container">
					<div>${this.#qrContainer}</div>
					<div class="intranet-push-otp-connect-popup__view-guide-connect">
						<ol class="intranet-push-otp-connect-popup-ol-list">
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-1">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_1')}
							</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-2">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_2')}
								<div class="intranet-push-otp-connect-popup__reconnect-device-name">
									<i class="${deviceIconClass}"></i>
									${main_core.Text.encode(this.#deviceName)}
								</div>
							</li>
							<li class="intranet-push-otp-connect-popup-ol-list-item --marker-3">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_STEP_3')}
							</li>
						</ol>
						<div class="intranet-push-otp-connect-popup-alert">
							<div class="ui-icon-set --o-alert"></div>
							<div class="intranet-push-otp-connect-popup-alert-text">
								${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_QR_WARNING')}
							</div>
						</div>
					</div>
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container --center">
					${this.#createRemindLaterButton().render()}
				</div>
			</div>
		`;
		}
		getPopupWidth() {
			return getReconnectQrViewPopupWidth(this.#isMobile);
		}
		#renderMobileView() {
			return main_core.Tag.render`
			<div data-testid="bx-intranet-push-otp-connect-popup-reconnect-mobile" class="intranet-push-otp-connect-popup__view-container --mobile">
				<div class="intranet-push-otp-connect-popup__popup-title">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_TITLE')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-description-text">
					${main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_MOBILE_DESC')}
				</div>
				<div class="intranet-push-otp-connect-popup__view-connect-container --mobile">
					<div class="intranet-push-otp-connect-popup__mobile-phone"></div>
					<div class="intranet-push-otp-connect-popup__open-app-button-container">
						${this.#openAppButton.render()}
					</div>
				</div>
				${this.#activationErrorContainer}
				<div class="intranet-push-otp-connect-popup__view-button-container --center">
					${this.#createRemindLaterButton().render()}
				</div>
			</div>
		`;
		}
		#createOpenAppButton() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_OPEN_APP_BTN'),
				className: 'intranet-push-otp-connect-popup__open-app-button',
				noCaps: true,
				size: ui_buttons.Button.Size.MD,
				useAirDesign: true,
				props: {
					'data-testid': 'bx-intranet-push-otp-connect-popup-reconnect-open-app-button'
				},
				onclick: () => {
					if (!main_core.Type.isStringFilled(this.#deeplink)) {
						return;
					}
					Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'app');
					window.open(this.#deeplink, '_blank');
				}
			});
			button.setDisabled(true);
			return button;
		}
		#renderQRPlaceholder() {
			if (this.#isQrRevealed || this.#qrContainer.children.length > 0) {
				return;
			}
			const placeholder = main_core.Tag.render`<i class="intranet-push-otp-connect-popup__reconnect-qr-placeholder-image">`;
			const showButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_SHOW_QR_BTN'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2,
				onclick: () => {
					Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'qr');
					this.#revealQr();
				}
			});
			const qrIcon = main_core.Tag.render`<div class="intranet-push-otp-connect-popup__qr-icon ui-icon-set --o-qr-code">`;
			main_core.Dom.append(qrIcon, placeholder);
			showButton.renderTo(placeholder);
			main_core.Dom.append(placeholder, this.#qrContainer);
		}
		#revealQr() {
			if (this.#isQrRevealed) {
				return;
			}
			this.#isQrRevealed = true;
			Analytics.sendEvent(Analytics.RECONNECT_SHOW_QR);
			main_core.Dom.clean(this.#qrContainer);
			this.#subscribeToScanQr();
			this.#repeatingRequest.start(this.#fetchQrCode.bind(this));
		}
		#fetchQrCode() {
			if (this.#isMobile) {
				this.#deeplink = '';
				this.#openAppButton.setDisabled(true);
			} else {
				main_core.Dom.clean(this.#qrContainer);
				this.#loader.show();
			}
			return deeplinkRequest(this.#intent, this.#defaultTtl).then(response => {
				const link = response.data?.link;
				if (this.#isMobile) {
					this.#deeplink = main_core.Type.isStringFilled(link) ? link : '';
					this.#openAppButton.setDisabled(!main_core.Type.isStringFilled(this.#deeplink));
				} else if (link) {
					makeQrCodeTo(this.#qrContainer, link);
				}
				this.#loader.hide();
			}).catch(() => {
				this.#deeplink = '';
				this.#openAppButton.setDisabled(true);
				this.#loader.hide();
			});
		}
		#subscribeToScanQr() {
			if (this.#unsubscribePull) {
				return;
			}
			this.#pull = new pull_client.PullClient();
			this.#unsubscribePull = this.#pull.subscribe({
				moduleId: 'security',
				command: 'pushOtpCode',
				callback: async params => {
					const scanParams = {
						...params,
						signedUserId: this.#signedUserId
					};
					this.#activationErrorContainer.textContent = '';
					try {
						const response = await this.#callback(scanParams);
						if (!isOtpConnectionSuccessful(response)) {
							this.#activationErrorContainer.textContent = getOtpErrorMessage(response);
							return;
						}
						Analytics.sendEvent(Analytics.RECONNECT_DEVICE_SUCCESS);
						this.emit('onNextView', {
							viewCode: ''
						});
					} catch (error) {
						this.#activationErrorContainer.textContent = getOtpErrorMessage(error);
					} finally {
						this.#loader.hide();
					}
				}
			});
			this.#pull.start(this.#pullConfig);
		}
		#createRemindLaterButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_RECONNECT_REMIND_LATER_BTN'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				onclick: () => {
					Analytics.sendEventWithCSection(Analytics.RECONNECT_CLICK, 'later');
					this.emit('onParentClose');
				}
			});
		}
		afterShow(option) {
			Analytics.sendEvent(Analytics.SHOW_RECONNECT_DEVICE);
			if (this.#isMobile) {
				this.#subscribeToScanQr();
				this.#repeatingRequest.start(this.#fetchQrCode.bind(this));
			}
		}
		beforeDismiss(option) {
			this.#repeatingRequest.stop();
			if (this.#unsubscribePull) {
				this.#unsubscribePull();
				this.#unsubscribePull = null;
			}
			this.#pull?.stop();
			this.#pull = null;
		}
	}

	const EMAIL_CHANNEL = 'email';
	const PHONE_CHANNEL = 'phone';
	const PHRASES = {
		[PHONE_CHANNEL]: {
			title: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_TITLE',
			description: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_DESCRIPTION',
			descriptionNoValue: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_DESCRIPTION_NO_VALUE'
		},
		[EMAIL_CHANNEL]: {
			title: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_TITLE',
			description: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_DESCRIPTION',
			descriptionNoValue: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_DESCRIPTION_NO_VALUE'
		}
	};
	const normalizeChannel = channel => {
		return channel === EMAIL_CHANNEL ? EMAIL_CHANNEL : PHONE_CHANNEL;
	};
	const renderMessage = (channel, channelValue) => {
		if (!main_core.Type.isStringFilled(channelValue)) {
			return main_core.Loc.getMessage(PHRASES[channel].descriptionNoValue);
		}
		return main_core.Loc.getMessage(PHRASES[channel].description, {
			'#CHANNEL#': main_core.Text.encode(channelValue)
		});
	};
	const showError = (UI, response) => {
		const messages = (response?.errors ?? []).map(error => error?.message).filter(message => main_core.Type.isStringFilled(message));
		UI.Notification.Center.notify({
			content: main_core.Text.encode(messages.length > 0 ? messages.join(' ') : main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_FAILED_ERROR')),
			autoHide: true,
			useAirDesign: true
		});
	};
	const showRemoveChannelDialog = async options => {
		const ui = await main_core.Runtime.loadExtension('ui.dialogs.messagebox', 'ui.notification');
		const channel = normalizeChannel(options.channel);
		const dialog = new ui.MessageBox({
			title: main_core.Loc.getMessage(PHRASES[channel].title),
			message: renderMessage(channel, options.channelValue),
			buttons: ui.MessageBoxButtons.OK_CANCEL,
			okCaption: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_SUBMIT_BTN'),
			cancelCaption: main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_CANCEL_BTN'),
			useAirDesign: true,
			popupOptions: {
				closeByEsc: true,
				events: {
					onClose: options.onClose
				}
			},
			onOk: () => {
				return Promise.resolve(removeChannelRequest(options.signedUserId, channel)).then(options.onRemoved, response => showError(ui.UI, response));
			}
		});
		dialog.getOkButton().setStyle(ui_buttons.AirButtonStyle.FILLED_ALERT);
		dialog.getOkButton().setDataSet({
			testid: 'bx-intranet-push-otp-connect-popup-remove-channel-submit'
		});
		dialog.getCancelButton().setDataSet({
			testid: 'bx-intranet-push-otp-connect-popup-remove-channel-cancel'
		});
		dialog.show();
		return dialog;
	};

	class EnablePushOtpProvider {
		#options;
		#defaultTtl = 600;
		#callRuntime = null;
		#isSkippingDeviceConnect = false;
		#skipDeviceConnectFlowId = null;
		#skipDeviceConnectAvailableChannels = [];
		#skipDeviceConnectStartPromise = null;
		#skipDeviceConnectConfirmedChannel = null;
		#skipDeviceConnectCompletionPromise = null;
		#isSkipDeviceConnectCompleted = false;
		#isConnectionCompleted = false;
		#popupOpener = null;
		#popup = null;
		constructor(options) {
			this.#options = options || {};
		}
		appConnectingHandler(params) {
			const initParams = {};
			if (params?.device) {
				initParams.deviceInfo = params.device;
			}
			if (params?.startTimestamp) {
				initParams.startTimestamp = params?.startTimestamp ?? 0;
			}
			const data = {
				secret: params.secret,
				type: 'push',
				sync1: params.code,
				sync2: '',
				signedUserId: params.signedUserId,
				initParams
			};
			return main_core.ajax.runAction('intranet.v2.Otp.setupPushOtp', {
				mode: 'ajax',
				method: 'POST',
				data
			});
		}
		#createQrView() {
			return new QrView({
				signedUserId: this.#options.signedUserId,
				pullConfig: this.#options.pullConfig,
				linkProvider: this.#options?.linkProvider ?? (() => deeplinkRequest(this.#options.intent, this.#defaultTtl)),
				repeatingRequest: this.#options?.repeatingRequest ?? new RepeatingRequest(this.#defaultTtl * 1000),
				pullClientProvider: this.#options?.pullClientProvider,
				callback: this.#options?.appConnectingProvider ?? this.appConnectingHandler,
				finishOnAppConnected: this.#options.mandatoryLoginMode === true,
				onAppConnected: view => {
					this.#isConnectionCompleted = true;
					this.#options?.events?.onAppConnected?.(view);
				},
				onSkipDeviceConnect: this.#options.canSkipDeviceConnect === true ? this.startSkipDeviceConnect.bind(this) : null,
				id: 'qr'
			});
		}
		#createConnectedView() {
			return new DeviceConnectedView({
				id: 'connected'
			});
		}
		#createSendEmailView() {
			return new EmailView({
				id: 'email',
				signedUserId: this.#options.signedUserId,
				email: this.#options.email,
				flowIdProvider: () => this.#skipDeviceConnectFlowId,
				isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
				canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('phone'),
				canFinishProvider: () => !this.#hasPhoneChannel()
			});
		}
		#createEmailEnterCodeView() {
			return new EmailEnterCodeView({
				id: 'emailCode',
				signedUserId: this.#options.signedUserId,
				email: this.#options.email,
				flowIdProvider: () => this.#skipDeviceConnectFlowId,
				onContactConfirmed: flowId => this.#onSkipContactConfirmed('email', flowId),
				canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('phone')
			});
		}
		#createSendNumberView() {
			const runtime = this.#callRuntime;
			// Without the sms the failed start keeps the user on the call view, with its error and its retry.
			const failedStartViewCode = this.#canSendSms() ? 'code' : 'call';
			return new SendNumberView({
				signedUserId: this.#options.signedUserId,
				phoneNumber: this.#options.phoneNumber,
				isPhoneNumberConfirmed: this.#options.isPhoneNumberConfirmed,
				changePhoneRequest: this.#options.changePhoneRequest,
				onPhoneChange: phoneNumber => runtime?.invalidateForPhoneNumber(phoneNumber),
				nextViewResolver: runtime === null ? null : phoneNumber => runtime.restartForPhoneNumber(phoneNumber).then(isCallStarted => isCallStarted ? 'call' : failedStartViewCode),
				flowIdProvider: () => this.#skipDeviceConnectFlowId,
				onContactConfirmed: flowId => this.#onSkipContactConfirmed('phone', flowId),
				isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
				canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('email'),
				canFinishProvider: () => this.#canFinishSkipDeviceConnect(),
				onFinish: () => this.completeSkipDeviceConnect(this.#skipDeviceConnectConfirmedChannel),
				id: 'number'
			});
		}
		#createConfirmationCallView() {
			const runtime = this.#callRuntime;
			const callView = new ConfirmationCallView({
				id: 'call',
				callAttempt: this.#options.callAttempt,
				canSwitchToSms: this.#canSendSms(),
				phoneNumberProvider: () => runtime.getState().getPhoneNumber()
			});
			callView.subscribe('onRetryCall', () => {
				callView.setRetryWaiting(true);
				const popup = this.#popup;
				const retry = runtime.getState().isCompleted() && popup !== null ? this.completeSkipDeviceConnect('phone').then(response => this.#finishPhoneConfirmation(popup, callView, response?.nextViewCode)) : runtime.start();
				retry.then(() => callView.setRetryWaiting(false)).catch(() => callView.setRetryWaiting(false));
			});
			callView.subscribe('onSwitchToSms', () => runtime.switchToSms());
			callView.subscribe('onCallExpired', () => {
				if (runtime.reachDeadline()) {
					callView.setRenewing();
				}
			});
			return callView;
		}
		#hasConfirmationCall() {
			return this.#options.canConfirmByCall === true;
		}
		#canSendSms() {
			return this.#options.canSendSms === true;
		}
		#hasPhoneChannel() {
			return this.#canSendSms() || this.#hasConfirmationCall();
		}

		/**
		 * The code screen belongs to the list only while the sms is reachable: it sends the code itself
		 * as soon as it is shown, and an administrator who turned the sms off must not receive one.
		 */
		#createPhoneViewList(forceChangeMode = false) {
			this.#callRuntime = this.#hasConfirmationCall() ? new ConfirmationCallRuntime({
				signedUserId: this.#options.signedUserId,
				api: this.#options.callApi,
				createCoordinator: this.#options.createCallCoordinator,
				resolveCompletion: () => ({
					flowId: this.#skipDeviceConnectFlowId
				})
			}) : null;
			const sendNumberView = this.#createSendNumberView();
			sendNumberView.setForceChangeMode(forceChangeMode);
			const phoneViewList = [sendNumberView];
			if (this.#callRuntime !== null) {
				phoneViewList.push(this.#createConfirmationCallView());
			}
			if (this.#canSendSms()) {
				const enterCodeView = this.#createEnterCodeView();
				enterCodeView.setForceChangeMode(forceChangeMode);
				phoneViewList.push(enterCodeView);
			}
			return phoneViewList;
		}
		#createEnterCodeView() {
			const runtime = this.#callRuntime;
			const enterCodeView = new EnterCodeView({
				id: 'code',
				signedUserId: this.#options.signedUserId,
				phoneNumber: this.#options.phoneNumber,
				confirmationState: runtime === null ? this.#options.confirmationState : runtime.getState(),
				flowIdProvider: () => this.#skipDeviceConnectFlowId,
				onContactConfirmed: flowId => this.#onSkipContactConfirmed('phone', flowId),
				isSkippingDeviceConnectProvider: () => this.#isSkippingDeviceConnect,
				canSwitchChannelProvider: () => this.#canSwitchSkipDeviceConnectChannel('email'),
				canFinishProvider: () => this.#canFinishSkipDeviceConnect(),
				onFinish: () => this.completeSkipDeviceConnect(this.#skipDeviceConnectConfirmedChannel),
				canSwitchToCallProvider: () => runtime !== null && !runtime.getState().isCompleted()
			});
			if (runtime !== null) {
				enterCodeView.subscribe('onSwitchToCall', () => runtime.switchToCall());
				// A confirmed factor closes the call attempt the user left behind.
				enterCodeView.subscribe('onNextView', () => {
					if (enterCodeView.isPhoneNumberConfirmed()) {
						runtime.confirmBySms();
					}
				});
			}
			return enterCodeView;
		}
		#createSuccessView() {
			return new SuccessView({
				id: 'success',
				excludeFromSteps: true
			});
		}
		#createReconnectQrView() {
			return new ReconnectQrView({
				id: 'reconnectQr',
				excludeFromSteps: true,
				deviceName: this.#options.deviceName,
				devicePlatform: this.#options.devicePlatform,
				signedUserId: this.#options.signedUserId,
				intent: this.#options.intent,
				pullConfig: this.#options.pullConfig,
				callback: this.appConnectingHandler
			});
		}
		reconnectDevice() {
			return this.#createConnectPopup([this.#createReconnectQrView(), this.#createSuccessView()]);
		}
		create(code) {
			const viewList = [this.#createQrView(), this.#createConnectedView(), this.#createSendEmailView(), this.#createEmailEnterCodeView(), ...this.#createPhoneViewList(), this.#createSuccessView()];
			return this.#createConnectPopup(viewList, code);
		}
		onlySmsOtpConfirm() {
			const viewList = [this.#createEnterCodeView()];
			return this.#createConnectPopup(viewList);
		}
		onlySmsOtpChange() {
			return this.#createConnectPopup(this.#createPhoneViewList(true));
		}
		onlyEmailOtpChange() {
			const sendEmailView = this.#createSendEmailView();
			const enterCode = this.#createEmailEnterCodeView();
			const viewList = [sendEmailView, enterCode];
			const popup = this.#createConnectPopup(viewList);
			sendEmailView.setForceChangeMode(true);
			return popup;
		}
		removeChannel(channel) {
			return showRemoveChannelDialog({
				channel,
				channelValue: this.#getChannelValue(channel),
				signedUserId: this.#options.signedUserId,
				onRemoved: () => this.#forgetChannelValue(channel),
				onClose: () => this.#options?.events?.onPopupClose?.()
			});
		}
		onlyPushOtp() {
			if (this.#options.canSkipDeviceConnect === true) {
				return this.full();
			}
			const viewList = this.#options.mandatoryLoginMode === true ? [this.#createQrView(), this.#createSuccessView()] : [this.#createQrView(), this.#createConnectedView()];
			return this.#createConnectPopup(viewList);
		}
		full() {
			this.#isConnectionCompleted = false;
			const viewList = [this.#createQrView(), this.#createConnectedView()];
			if (this.#options.canSendEmail === true) {
				viewList.push(this.#createSendEmailView(), this.#createEmailEnterCodeView());
			}
			if (this.#hasPhoneChannel()) {
				viewList.push(...this.#createPhoneViewList());
			}
			viewList.push(this.#createSuccessView());
			if (this.#options.enablePostConnectFlow !== false) {
				if (this.#isForeignProfileTarget()) {
					return this.#createConnectPopup(viewList);
				}
				const popup = this.#createConnectPopup(viewList, null, {
					skipDefaultOnClose: true
				});
				popup.subscribe('onClose', () => {
					const isConnectionCompleted = this.isConnectionCompleted();
					this.cancelSkipDeviceConnect();
					if (isConnectionCompleted) {
						this.openOtpSettingsWithTooltip();
					} else {
						this.#options?.events?.onPopupClose?.();
					}
				});
				return popup;
			}
			return this.#createConnectPopup(viewList);
		}
		openOtpSettingsWithTooltip() {
			const settingsUrl = this.#getCurrentUserSettingsUrl();
			if (!settingsUrl) {
				return;
			}
			sessionStorage.setItem('showRecoveryCodesTooltip', 'Y');
			const topSlider = main_sidepanel.SidePanel.Instance.getTopSlider();
			if (topSlider?.url.startsWith(settingsUrl)) {
				top.BX.Event.EventEmitter.emit('BX.Intranet.Security:shouldOpen2FaSlider');
				return;
			}
			main_sidepanel.SidePanel.Instance.open(settingsUrl, {
				events: {
					onOpen: () => {
						main_core_events.EventEmitter.subscribeOnce('BX.Intranet.Security:onChangePage', event => {
							if (event.data.page === 'otpConnected') {
								main_core_events.EventEmitter.emit('BX.Intranet.Security:shouldOpen2FaSlider');
							}
						});
					}
				}
			});
		}
		startSkipDeviceConnect() {
			const startPromise = Promise.resolve(main_core.ajax.runAction('intranet.v2.Otp.startSkipDeviceConnect', {
				method: 'POST',
				data: this.#options.signedUserId ? {
					signedUserId: this.#options.signedUserId
				} : {}
			})).then(async response => {
				const flowId = response?.data?.flowId;
				if (!main_core.Type.isStringFilled(flowId)) {
					throw new Error('Skip device connect flow was not started');
				}
				const availableChannels = Array.isArray(response?.data?.availableChannels) ? response.data.availableChannels : [response?.data?.channel];
				const supportedChannels = availableChannels.filter(channel => this.#isSkipDeviceConnectChannelSupported(channel));
				const responseChannel = response?.data?.channel;
				const channel = supportedChannels.includes(responseChannel) ? responseChannel : supportedChannels[0];
				if (!channel) {
					await this.#cancelSkipDeviceConnectFlow(flowId);
					throw new Error('No supported skip device connect channel is available');
				}
				this.#isSkippingDeviceConnect = true;
				this.#skipDeviceConnectFlowId = flowId;
				this.#skipDeviceConnectAvailableChannels = supportedChannels;
				this.#skipDeviceConnectConfirmedChannel = null;
				this.#skipDeviceConnectCompletionPromise = null;
				this.#isSkipDeviceConnectCompleted = false;
				return {
					...response,
					data: {
						...response.data,
						channel,
						availableChannels: supportedChannels
					}
				};
			});
			this.#skipDeviceConnectStartPromise = startPromise;
			const clearStartPromise = () => {
				if (this.#skipDeviceConnectStartPromise === startPromise) {
					this.#skipDeviceConnectStartPromise = null;
				}
			};
			startPromise.then(clearStartPromise, clearStartPromise);
			return startPromise;
		}
		completeSkipDeviceConnect(confirmedChannel = null) {
			if (!this.#isSkippingDeviceConnect || !this.#skipDeviceConnectFlowId) {
				return Promise.resolve();
			}
			if (this.#skipDeviceConnectCompletionPromise) {
				return this.#skipDeviceConnectCompletionPromise;
			}
			const flowId = this.#skipDeviceConnectFlowId;
			const completionPromise = Promise.resolve(main_core.ajax.runAction('intranet.v2.Otp.completeSkipDeviceConnect', {
				method: 'POST',
				data: {
					flowId,
					...(this.#options.signedUserId ? {
						signedUserId: this.#options.signedUserId
					} : {})
				}
			})).then(response => {
				if (!this.#isSkippingDeviceConnect || this.#skipDeviceConnectFlowId !== flowId) {
					return {
						...response,
						status: 'canceled'
					};
				}
				this.#isSkipDeviceConnectCompleted = true;
				this.#isConnectionCompleted = true;
				return {
					...response,
					skipDeviceConnectCompleted: true,
					nextViewCode: 'success'
				};
			}).catch(response => {
				if (!this.#isSkippingDeviceConnect || this.#skipDeviceConnectFlowId !== flowId) {
					return {
						status: 'canceled'
					};
				}
				throw response;
			}).finally(() => {
				if (this.#skipDeviceConnectCompletionPromise === completionPromise) {
					this.#skipDeviceConnectCompletionPromise = null;
				}
			});
			this.#skipDeviceConnectCompletionPromise = completionPromise;
			return completionPromise;
		}
		#onSkipContactConfirmed(confirmedChannel, flowId) {
			if (!this.#isSkippingDeviceConnect || !flowId || this.#skipDeviceConnectFlowId !== flowId) {
				return Promise.resolve();
			}
			this.#skipDeviceConnectConfirmedChannel = confirmedChannel;
			if (confirmedChannel === 'email' && this.#skipDeviceConnectAvailableChannels.includes('phone')) {
				return Promise.resolve({
					status: 'success'
				});
			}
			return this.completeSkipDeviceConnect(confirmedChannel);
		}
		#canFinishSkipDeviceConnect() {
			return this.#isSkippingDeviceConnect && !this.#isSkipDeviceConnectCompleted && this.#skipDeviceConnectConfirmedChannel !== null;
		}
		isConnectionCompleted() {
			return this.#isConnectionCompleted;
		}
		cancelSkipDeviceConnect() {
			if (this.#skipDeviceConnectStartPromise) {
				this.#skipDeviceConnectStartPromise.then(() => this.cancelSkipDeviceConnect(), () => {});
				return;
			}
			if (!this.#isSkippingDeviceConnect || !this.#skipDeviceConnectFlowId) {
				return;
			}
			const flowId = this.#skipDeviceConnectFlowId;
			const isCompleted = this.#isSkipDeviceConnectCompleted;
			this.#isSkippingDeviceConnect = false;
			this.#isSkipDeviceConnectCompleted = false;
			this.#skipDeviceConnectFlowId = null;
			this.#skipDeviceConnectAvailableChannels = [];
			this.#skipDeviceConnectConfirmedChannel = null;
			this.#skipDeviceConnectCompletionPromise = null;
			if (!isCompleted) {
				this.#cancelSkipDeviceConnectFlow(flowId);
			}
		}
		#cancelSkipDeviceConnectFlow(flowId) {
			return main_core.ajax.runAction('intranet.v2.Otp.cancelSkipDeviceConnect', {
				method: 'POST',
				data: {
					flowId,
					...(this.#options.signedUserId ? {
						signedUserId: this.#options.signedUserId
					} : {})
				}
			}).catch(() => {});
		}
		resumeOtpRequest() {
			return BX.ajax.runAction('intranet.v2.Otp.resumeOtp', {
				mode: 'ajax',
				method: 'POST',
				data: {
					signedUserId: this.#options.signedUserId
				}
			});
		}
		#createConnectPopup(viewList, viewCode = null, options = {}) {
			this.#popupOpener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
			const popup = new ConnectPopup({
				viewList,
				viewCode
			});
			this.#bindConfirmationCall(popup);
			if (options.skipDefaultOnClose !== true) {
				popup.subscribe('onClose', () => {
					this.cancelSkipDeviceConnect();
					this.#options?.events?.onPopupClose?.();
				});
			}
			return popup;
		}
		#bindConfirmationCall(popup) {
			this.#popup = popup;
			const runtime = this.#callRuntime;
			this.#callRuntime = null;
			if (runtime === null) {
				return;
			}
			const callView = popup.getViewByCode('call');
			runtime.setEvents({
				onAttempt: attempt => callView.setCallAttempt(attempt),
				onRenewal: () => callView.setRenewing(),
				onFailure: status => {
					if (status === intranet_phoneConfirmation.CallStatus.Expired) {
						callView.setExpired();
						return;
					}
					callView.setError();
				},
				onConfirmed: () => {
					this.completeSkipDeviceConnect('phone').then(response => this.#finishPhoneConfirmation(popup, callView, response?.nextViewCode)).catch(() => callView.setError());
				}
			});
			popup.subscribe('onClose', () => runtime.release());
		}

		/**
		 * A call confirms the same factor the SMS view does, so the popup skips the code step entirely.
		 * Nothing here comes from a user action, so the result is announced and the focus is handed over
		 * before the content that holds it is replaced.
		 */
		#finishPhoneConfirmation(popup, callView, viewCode = null) {
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_CALL_CONFIRMED_ANNOUNCE'));
			const nextView = popup.getViewByCode(viewCode ?? 'success');
			const popupContainer = callView.render().closest('.popup-window');
			if (nextView === null) {
				this.#focusPopupOpener();
				popup.close();
				return;
			}
			if (popupContainer === null) {
				popup.changeView(nextView);
				return;
			}
			ui_a11y.FocusNavigator.focusContainer(popupContainer);
			popup.changeView(nextView);
			const nextContent = nextView.render();
			ui_a11y.FocusNavigator.focusContainer(nextContent.isConnected ? nextContent : popupContainer);
		}
		#focusPopupOpener() {
			const opener = this.#popupOpener;
			this.#popupOpener = null;
			if (opener !== null && opener.isConnected) {
				ui_a11y.FocusNavigator.focusTarget(opener);
			}
		}
		#getCurrentUserSettingsUrl() {
			return main_core.Extension.getSettings('intranet.push-otp.connect-popup')?.get('settingsUrl') ?? '';
		}
		#canSwitchSkipDeviceConnectChannel(channel) {
			return this.#isSkippingDeviceConnect && !this.#isSkipDeviceConnectCompleted && this.#skipDeviceConnectAvailableChannels.includes(channel);
		}
		#isSkipDeviceConnectChannelSupported(channel) {
			return channel === 'phone' && this.#hasPhoneChannel() || channel === 'email' && this.#options.canSendEmail === true;
		}
		#getCurrentUserId() {
			return Number(main_core.Extension.getSettings('intranet.push-otp.connect-popup')?.get('userId') ?? 0);
		}
		#isForeignProfileTarget() {
			const targetUserId = Number(this.#options.userId);
			return targetUserId > 0 && this.#getCurrentUserId() !== targetUserId;
		}
		#getChannelValue(channel) {
			const value = channel === EMAIL_CHANNEL ? this.#options.email : this.#options.phoneNumber;
			return main_core.Type.isStringFilled(value) ? value : '';
		}
		#forgetChannelValue(channel) {
			if (channel === EMAIL_CHANNEL) {
				this.#options.email = '';
				return;
			}
			this.#options.phoneNumber = '';
		}
	}

	exports.ConnectPopup = ConnectPopup;
	exports.EmailEnterCodeView = EmailEnterCodeView;
	exports.EmailView = EmailView;
	exports.EnablePushOtpProvider = EnablePushOtpProvider;
	exports.QrView = QrView;
	exports.ReconnectQrView = ReconnectQrView;
	exports.RepeatingRequest = RepeatingRequest;
	exports.SendNumberView = SendNumberView;
	exports.pauseOtpRequest = pauseOtpRequest;
	exports.resumeOtpRequest = resumeOtpRequest;

})(this.BX.Intranet.PushOtp = this.BX.Intranet.PushOtp || {}, BX, BX.Cache, BX.Event, BX.Main, BX.UI, BX.UI.Analytics, BX, window, BX, BX, BX, window, BX.Ui, BX, BX.SidePanel, BX.UI.Accessibility, BX.Intranet.PhoneConfirmation, BX.UI);
//# sourceMappingURL=connect-popup.bundle.js.map
