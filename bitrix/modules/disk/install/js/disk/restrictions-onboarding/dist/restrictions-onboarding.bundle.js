/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, main_sidepanel, ui_a11y, ui_bannerDispatcher, ui_buttons) {
	'use strict';

	const MARK_SHOWN_ACTION = 'disk.api.restrictions.quota.markOnboardingShown';
	async function markShown() {
		await main_core.ajax.runAction(MARK_SHOWN_ACTION, {
			data: {}
		});
	}

	async function markOnboardingShown() {
		try {
			await markShown();
		} catch {
		}
	}

	const POPUP_ID = 'disk-restrictions-onboarding';
	const TITLE_ID = `${POPUP_ID}-title`;
	const POPUP_WIDTH = 320;
	const SECTION_SLIDER_WIDTH = 1120;
	const SETTINGS_BUTTON_SELECTOR = '.js-disk-settings-button';
	function phrase(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	class RestrictionsOnboarding {
		#bindElement;
		#sectionUrl;
		#popup = null;
		static show(options = {}) {
			const bindElement = document.querySelector(SETTINGS_BUTTON_SELECTOR);
			if (!main_core.Type.isDomNode(bindElement)) {
				return;
			}
			new this(bindElement, options).show();
		}
		constructor(bindElement, options = {}) {
			this.#bindElement = bindElement;
			this.#sectionUrl = options.sectionUrl ?? null;
		}
		show() {
			ui_bannerDispatcher.BannerDispatcher.normal.toQueue(onDone => {
				this.#popup = this.#createPopup(onDone);
				this.#popup.show();
				this.#announce();
				markOnboardingShown();
				return {};
			});
		}
		#createPopup(onDone) {
			return main_popup.PopupManager.create({
				id: POPUP_ID,
				bindElement: this.#bindElement,
				content: this.#getContent(),
				width: POPUP_WIDTH,
				offsetLeft: this.#getPopupOffsetLeft(),
				angle: true,
				closeIcon: true,
				closeByEsc: true,
				autoHide: false,
				cacheable: false,
				focusTrap: false,
				ariaLabelledBy: TITLE_ID,
				events: {
					onClose: () => onDone()
				}
			});
		}
		#getPopupOffsetLeft() {
			return this.#bindElement.getBoundingClientRect().width / 2;
		}
		#getContent() {
			return main_core.Tag.render`
			<div class="disk-restrictions-onboarding" data-testid="disk-restrictions-onboarding">
				<div
					id="${TITLE_ID}"
					class="disk-restrictions-onboarding__title"
					data-testid="disk-restrictions-onboarding-title"
				>${phrase('DISK_RESTRICTIONS_ONBOARDING_TITLE')}</div>
				<div
					class="disk-restrictions-onboarding__text"
					data-testid="disk-restrictions-onboarding-text"
				>${phrase('DISK_RESTRICTIONS_ONBOARDING_TEXT')}</div>
				${this.#renderAction()}
			</div>
		`;
		}
		#renderAction() {
			const sectionUrl = this.#sectionUrl;
			if (sectionUrl === null) {
				return null;
			}
			return new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.SMALL,
				wide: true,
				collapsedIcon: '',
				text: phrase('DISK_RESTRICTIONS_ONBOARDING_ACTION'),
				className: 'disk-restrictions-onboarding__action',
				dataset: {
					testid: 'disk-restrictions-onboarding-action'
				},
				onclick: () => {
					this.#openSection(sectionUrl);
					return {};
				}
			}).render();
		}
		#openSection(sectionUrl) {
			this.#popup?.close();
			main_sidepanel.SidePanel.Instance.open(sectionUrl, {
				width: SECTION_SLIDER_WIDTH,
				cacheable: false
			});
		}
		#announce() {
			ui_a11y.LiveAnnouncer.announce([phrase('DISK_RESTRICTIONS_ONBOARDING_TITLE'), phrase('DISK_RESTRICTIONS_ONBOARDING_TEXT')].join('. '));
		}
	}

	exports.RestrictionsOnboarding = RestrictionsOnboarding;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX.Main, BX.SidePanel, BX.UI.Accessibility, BX.UI, BX.UI);
//# sourceMappingURL=restrictions-onboarding.bundle.js.map
