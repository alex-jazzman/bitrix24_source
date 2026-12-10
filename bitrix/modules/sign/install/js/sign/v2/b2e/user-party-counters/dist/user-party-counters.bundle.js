/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_popup, sign_tour, ui_iconSet_api_core) {
	'use strict';

	class UserPartyCounters {
		#userCountersLimit = null;
		#container = null;
		#counterNode = null;
		#isShowLimitPopup = false;
		#incrementTariffLinkContainer = null;
		#guide = null;
		#compositionContainer = null;
		constructor(options) {
			this.#userCountersLimit = options.userCountersLimit;
			this.#counterNode = main_core.Tag.render`<span class="sign-b2e-settings__user-party-counter-select">0</span>`;
			this.#container = main_core.Tag.render`
			<div class="sign-b2e-settings__user-party-counter">
				${this.#getIcon().render()}
				<div class="sign-b2e-settings__user-party-counter_limit-block">
					${this.#counterNode}
					${this.#getLimitContainer()}
				</div>
			</div>
		`;
		}
		getLayout() {
			return this.#container;
		}
		#getIcon() {
			return new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Main.PERSONS_2,
				size: 18,
				color: getComputedStyle(document.body).getPropertyValue('--ui-color-palette-gray-60')
			});
		}
		#getLimitContainer() {
			if (!this.#userCountersLimit) {
				return null;
			}
			return main_core.Tag.render`<span class="sign-b2e-settings__user-party-counter-limit">/ ${Number(this.#userCountersLimit)}</span>`;
		}
		getCount() {
			return Number(this.#counterNode.textContent);
		}
		update(size) {
			if (this.#compositionContainer) {
				this.#removeComposition();
				main_core.Dom.show(this.#getLegacyContainer());
			}
			this.#counterNode.textContent = size;
			this.#updateLimit(size);
		}
		updateComposition(composition) {
			const {
				signerCount,
				handOutCount,
				enabled,
				pending,
				error
			} = composition;
			if (!enabled) {
				this.#removeComposition();
				main_core.Dom.show(this.#getLegacyContainer());
				this.update(signerCount);
				return;
			}
			this.#counterNode.textContent = signerCount;
			this.#removeComposition();
			main_core.Dom.hide(this.#getLegacyContainer());
			if (pending || error) {
				this.#clearLimitState();
				const messageKey = pending ? 'SIGN_V2_B2E_USER_PARTY_COUNTER_PENDING' : 'SIGN_V2_B2E_USER_PARTY_COUNTER_ERROR';
				this.#compositionContainer = main_core.Tag.render`
				<div
					class="sign-b2e-settings__user-party-counter-composition"
					data-testid="sign-user-party-counter-status"
				>
					${main_core.Loc.getMessage(messageKey)}
				</div>
			`;
			} else {
				this.#updateLimit(signerCount);
				const handOutText = handOutCount === 0 ? main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_HAND_OUT_EMPTY') : main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_HAND_OUT', {
					'#COUNT#': handOutCount
				});
				this.#compositionContainer = main_core.Tag.render`
				<div
					class="sign-b2e-settings__user-party-counter-composition"
					data-testid="sign-user-party-counter-composition"
				>
					<span data-testid="sign-user-party-counter-signing">
						${main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_SIGNING', {
				'#COUNT#': signerCount
			})}
					</span>
					<span data-testid="sign-user-party-counter-hand-out">${handOutText}</span>
				</div>
			`;
			}
			main_core.Dom.append(this.#compositionContainer, this.#container);
		}
		#removeComposition() {
			if (this.#compositionContainer) {
				main_core.Dom.remove(this.#compositionContainer);
				this.#compositionContainer = null;
			}
		}
		#getLegacyContainer() {
			return this.#container.querySelector('.sign-b2e-settings__user-party-counter_limit-block');
		}
		#updateLimit(size) {
			if (!main_core.Type.isNumber(this.#userCountersLimit)) {
				return;
			}
			if (size > this.#userCountersLimit) {
				if (!main_core.Dom.hasClass(this.#container, '--alert')) {
					if (!this.#incrementTariffLinkContainer) {
						main_core.Dom.append(this.#getContainerForIncrementTariff(), this.#container);
					}
					main_core.Dom.addClass(this.#container, '--alert');
				}
				if (!this.#isShowLimitPopup) {
					const guide = new sign_tour.Guide({
						id: 'sign-b2e-tariff-limit-user-party-counter-tour',
						onEvents: true,
						autoSave: false,
						adjustPopupPosition: this.#adjustPopupWithCenterAngle.bind(this),
						steps: [{
							target: this.#container,
							title: main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_LIMIT_TITLE'),
							text: main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_LIMIT_MESSAGE'),
							condition: {
								top: true,
								bottom: false,
								color: 'primary'
							},
							link: '#'
						}],
						popupOptions: {
							width: 450,
							autoHide: false
						}
					});
					guide.getLink().setAttribute('onclick', "BX.PreventDefault();top.BX.UI.InfoHelper.show('limit_office_e_signature');");
					guide.start();
					this.#guide = guide;
					this.#isShowLimitPopup = true;
				}
			} else {
				this.#clearLimitState();
			}
		}
		#clearLimitState() {
			main_core.Dom.removeClass(this.#container, '--alert');
			this.closeGuide();
			this.#guide = null;
			if (this.#incrementTariffLinkContainer) {
				main_core.Dom.remove(this.#incrementTariffLinkContainer);
				this.#incrementTariffLinkContainer = null;
			}
		}
		#adjustPopupWithCenterAngle(popup) {
			const popupWidth = popup.getWidth();
			const {
				left: startX
			} = this.#container.getBoundingClientRect();
			const bindElementCenter = startX + this.#container.offsetWidth / 2;
			const popupCenter = startX + popup.getPopupContainer().offsetWidth / 2;
			const offsetLeft = main_popup.Popup.getOption('angleLeftOffset') + bindElementCenter - popupCenter;
			popup.setOffset({
				offsetLeft
			});
			popup.adjustPosition();
			const {
				angleArrowElement
			} = popup;
			popup.setAngle({
				offset: (popupWidth - angleArrowElement.parentElement.offsetWidth) / 2
			});
		}
		#getContainerForIncrementTariff() {
			const rightChevron = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Actions.CHEVRON_RIGHT,
				size: 18,
				color: getComputedStyle(document.body).getPropertyValue('--ui-color-link-primary-base')
			});
			this.#incrementTariffLinkContainer = main_core.Tag.render`
			<a class="sign-b2e-settings__user-party-counter-increment-tariff" href="#" onclick="BX.PreventDefault();top.BX.UI.InfoHelper.show('limit_office_e_signature');">
				 -
				 <div class="sign-b2e-settings__user-party-counter-increment-tariff_text">
					${main_core.Loc.getMessage('SIGN_V2_B2E_USER_PARTY_COUNTER_LIMIT_INCREMENT_TARIFF')}
				 </div>
				 ${rightChevron.render()}
			</a>
		`;
			return this.#incrementTariffLinkContainer;
		}
		closeGuide() {
			this.#guide?.close();
		}
	}

	exports.UserPartyCounters = UserPartyCounters;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Main, BX.Sign.Tour, BX.UI.IconSet);
//# sourceMappingURL=user-party-counters.bundle.js.map
