/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, main_core_events, main_core, ui_iconSet_api_core, ui_designTokens, ui_designTokens_air, ui_iconSet_outline, main_loader, main_popup) {
	'use strict';

	class ProvisioningPopup {
		#popup = null;
		#content = null;
		#qr = null;
		#loader = null;
		#onClose;
		constructor(onClose) {
			this.#onClose = onClose;
		}
		showLoading() {
			this.destroy();
			const content = main_core.Tag.render`<div class="intranet-otp-provisioning-popup__content"></div>`;
			this.#content = content;
			this.#appendCloseButton();
			this.#appendLayout();
			this.#popup = new main_popup.Popup({
				className: 'intranet-otp-provisioning-popup',
				width: Math.min(700, Math.max(1, window.innerWidth - 32)),
				padding: 0,
				content,
				contentBackground: 'transparent',
				ariaLabel: main_core.Loc.getMessage('INTRANET_OTP_EXPORT_DIALOG_ARIA') ?? undefined,
				role: 'dialog',
				overlay: true,
				closeIcon: false,
				closeByEsc: true,
				cacheable: false,
				focusTrap: {
					initialFocus: 'button',
					restoreFocus: false
				},
				events: {
					onPopupClose: () => this.#onClose()
				}
			});
			main_core.Dom.attr(this.#popup.getPopupContainer(), 'aria-busy', 'true');
			this.#popup.show();
			main_core.Dom.attr(this.#qr, 'role', 'status');
			main_core.Dom.attr(this.#qr, 'aria-label', main_core.Loc.getMessage('INTRANET_OTP_EXPORT_LOADING'));
			this.#loader = new main_loader.Loader({
				target: this.#qr,
				size: 120,
				mode: 'inline'
			});
			this.#loader.show();
		}
		showQr(uri) {
			if (this.#qr === null || this.#popup === null) {
				return;
			}
			this.#clearQr();
			const qr = this.#qr;
			main_core.Dom.attr(qr, 'role', 'img');
			main_core.Dom.attr(qr, 'aria-label', main_core.Loc.getMessage('INTRANET_OTP_EXPORT_QR_ARIA'));
			try {
				new window.QRCode(qr, {
					text: uri,
					width: 230,
					height: 230
				});
			} catch {
				this.#clearQr();
				throw new Error('Unable to render current OTP provisioning.');
			} finally {
				qr.removeAttribute('title');
			}
		}
		#appendLayout() {
			this.#qr = main_core.Tag.render`<div class="intranet-otp-provisioning-popup__qr"></div>`;
			const title = main_core.Tag.render`<div class="intranet-otp-provisioning-popup__title"></div>`;
			title.textContent = main_core.Loc.getMessage('INTRANET_OTP_EXPORT_DIALOG_TITLE') ?? null;
			const description = main_core.Tag.render`<div class="intranet-otp-provisioning-popup__description"></div>`;
			description.textContent = main_core.Loc.getMessage('INTRANET_OTP_EXPORT_DESCRIPTION') ?? null;
			const guide = main_core.Tag.render`
			<ol class="intranet-otp-provisioning-popup__guide">
				<li>${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_STEP_1')}</li>
				<li>${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_STEP_2')}</li>
				<li>${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_STEP_3')}</li>
				<li>${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_STEP_4')}</li>
			</ol>
		`;
			const panel = main_core.Tag.render`
			<div class="intranet-otp-provisioning-popup__panel">
				<div class="intranet-otp-provisioning-popup__qr-frame">${this.#qr}</div>
				${guide}
			</div>
		`;
			main_core.Dom.append(title, this.#content);
			main_core.Dom.append(main_core.Tag.render`<div class="intranet-otp-provisioning-popup__progress" aria-hidden="true"></div>`, this.#content);
			main_core.Dom.append(description, this.#content);
			main_core.Dom.append(panel, this.#content);
		}
		showError() {
			this.#clearQr();
			if (this.#qr !== null) {
				const error = main_core.Tag.render`<div role="alert"></div>`;
				error.textContent = main_core.Loc.getMessage('INTRANET_OTP_EXPORT_ERROR') ?? null;
				main_core.Dom.append(error, this.#qr);
			}
		}
		destroy() {
			this.#clearQr();
			if (this.#content !== null) {
				main_core.Dom.clean(this.#content);
			}
			const popup = this.#popup;
			this.#popup = null;
			this.#content = null;
			this.#qr = null;
			popup?.destroy();
		}
		#clearQr() {
			this.#loader?.destroy();
			this.#loader = null;
			if (this.#qr !== null) {
				main_core.Dom.clean(this.#qr);
				this.#qr.removeAttribute('title');
				this.#qr.removeAttribute('role');
				this.#qr.removeAttribute('aria-label');
			}
			if (this.#popup !== null) {
				this.#popup.getPopupContainer().removeAttribute('aria-busy');
			}
		}
		#appendCloseButton() {
			if (this.#content === null) {
				return;
			}
			const closeButton = main_core.Tag.render`
			<button
				type="button"
				class="intranet-otp-provisioning-popup__close"
				aria-label="${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_CLOSE')}"
				onclick="${() => this.#popup?.close()}"
			>
				<span aria-hidden="true">×</span>
			</button>
		`;
			main_core.Dom.append(closeButton, this.#content);
		}
	}

	class ShowProvisioning {
		#options;
		#generation = 0;
		#loading = false;
		#active = false;
		constructor(options) {
			this.#options = options;
		}
		async show() {
			if (this.#options === null || this.#loading) {
				return;
			}
			const generation = ++this.#generation;
			this.#loading = true;
			this.#active = true;
			try {
				this.#options.onLoading();
				if (!this.#isCurrent(generation)) {
					return;
				}
				let uri = await this.#options.service.load();
				try {
					if (this.#isCurrent(generation)) {
						this.#options.onUri(uri);
					}
				} finally {
					uri = null;
				}
			} catch {
				if (this.#isCurrent(generation)) {
					this.#options.onError();
				}
			} finally {
				if (this.#isCurrent(generation)) {
					this.#loading = false;
				}
			}
		}
		close() {
			++this.#generation;
			this.#loading = false;
			if (this.#active) {
				this.#active = false;
				this.#options?.onClose();
			}
		}
		destroy() {
			try {
				this.close();
			} finally {
				this.#options = null;
			}
		}
		#isCurrent(generation) {
			return this.#options !== null && this.#active && this.#generation === generation;
		}
	}

	let CurrentProvisioning$1 = class CurrentProvisioning {
		#feature;
		#popup;
		#element;
		#showButton;
		#destroyed = false;
		#handleShowButtonClick = () => {
			void this.#feature.show();
		};
		constructor({
			container,
			load
		}) {
			this.#popup = new ProvisioningPopup(() => this.#feature.close());
			this.#feature = new ShowProvisioning({
				service: {
					load
				},
				onLoading: () => this.#popup.showLoading(),
				onUri: uri => this.#popup.showQr(uri),
				onError: () => this.#popup.showError(),
				onClose: () => {
					this.#popup.destroy();
					const button = this.#showButton;
					if (!this.#destroyed && button.isConnected) {
						button.focus();
					}
				}
			});
			this.#element = container.querySelector('.intranet-otp-current-provisioning') ?? this.#renderElement();
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.QR_CODE,
				size: 24,
				color: 'var(--ui-color-base-2)'
			}).render();
			icon.setAttribute('aria-hidden', 'true');
			main_core.Dom.prepend(icon, this.#element.querySelector('.intranet-otp-current-provisioning__title'));
			this.#showButton = this.#element.querySelector('.intranet-otp-current-provisioning__action');
			main_core.Event.bind(this.#showButton, 'click', this.#handleShowButtonClick);
			this.#showButton.disabled = false;
			main_core.Dom.append(this.#element, container);
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#feature.destroy();
			this.#popup.destroy();
			main_core.Event.unbind(this.#showButton, 'click', this.#handleShowButtonClick);
			main_core.Dom.remove(this.#element);
		}
		#renderElement() {
			const title = main_core.Tag.render`<div class="intranet-otp-current-provisioning__title"></div>`;
			title.textContent = main_core.Loc.getMessage('INTRANET_OTP_EXPORT_TITLE') ?? null;
			const description = main_core.Tag.render`<div class="intranet-otp-current-provisioning__description"></div>`;
			description.textContent = main_core.Loc.getMessage('INTRANET_OTP_EXPORT_DESCRIPTION') ?? null;
			const button = main_core.Tag.render`
			<button
				type="button"
				class="ui-btn intranet-otp-current-provisioning__action"
				data-testid="intranet-otp-current-provisioning-show"
				aria-haspopup="dialog"
			>
				${main_core.Loc.getMessage('INTRANET_OTP_EXPORT_SHOW_QR')}
			</button>
		`;
			const header = main_core.Tag.render`<div class="intranet-otp-current-provisioning__header">${title}${button}</div>`;
			return main_core.Tag.render`
			<section class="intranet-otp-current-provisioning" data-testid="intranet-otp-current-provisioning">
				${header}
				${description}
			</section>
		`;
		}
	};

	class ProvisioningService {
		async load() {
			try {
				const response = await main_core.ajax.runAction('intranet.v2.Otp.getCurrentProvisioningUri', {
					method: 'POST',
					data: {}
				});
				const uri = response?.data?.provisioningUri;
				if (response?.status !== 'success' || !main_core.Type.isStringFilled(uri)) {
					throw new Error('Invalid OTP provisioning response.');
				}
				const parsed = new URL(uri);
				if (parsed.protocol !== 'otpauth:' || !['totp', 'hotp'].includes(parsed.host) || decodeURIComponent(parsed.pathname).length <= 1 || !parsed.searchParams.get('secret') || parsed.username !== '' || parsed.password !== '' || parsed.hash !== '') {
					throw new Error('Invalid OTP provisioning URI.');
				}
				return uri;
			} catch {
				throw new Error('Unable to load current OTP provisioning.');
			}
		}
	}

	class CurrentProvisioning {
		static #instances = new WeakMap();
		#container;
		#application = null;
		#observer;
		#destroyed = false;
		constructor({
			container
		}) {
			CurrentProvisioning.#instances.get(container)?.destroy();
			this.#container = container;
			this.#mount();
			CurrentProvisioning.#instances.set(container, this);
			this.#observer = new MutationObserver(() => {
				if (!container.isConnected) {
					this.destroy();
				}
			});
			this.#observer.observe(container.ownerDocument.documentElement, {
				childList: true,
				subtree: true
			});
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onCloseStart', this.#handleSliderClose);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
		}
		#mount() {
			const service = new ProvisioningService();
			this.#application = new CurrentProvisioning$1({
				container: this.#container,
				load: () => service.load()
			});
		}
		#ownsSlider(event) {
			const [sliderEvent] = event.getData();
			const slider = sliderEvent.getSlider();
			return slider?.getFrameWindow() === this.#container.ownerDocument.defaultView || slider?.getContainer().contains(this.#container) === true;
		}
		#handleSliderClose = event => {
			if (this.#ownsSlider(event)) {
				this.#application?.destroy();
				this.#application = null;
			}
		};
		#handleSliderOpen = event => {
			if (!this.#destroyed && this.#container.isConnected && this.#application === null && this.#ownsSlider(event)) {
				this.#mount();
			}
		};
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#observer.disconnect();
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onCloseStart', this.#handleSliderClose);
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
			CurrentProvisioning.#instances.delete(this.#container);
			this.#application?.destroy();
			this.#application = null;
		}
	}

	exports.CurrentProvisioning = CurrentProvisioning;

})(this.BX.Intranet.Otp = this.BX.Intranet.Otp || {}, BX.Event, BX, BX.UI.IconSet, window, window, window, BX, BX.Main);
//# sourceMappingURL=current-provisioning.bundle.js.map
