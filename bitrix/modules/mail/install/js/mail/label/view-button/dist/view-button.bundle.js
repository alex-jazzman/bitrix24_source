/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
this.BX.Mail.Label = this.BX.Mail.Label || {};
(function (exports, main_core, mail_label_core) {
	'use strict';

	const BUTTON_SELECTOR = '[data-role="mail-label-assign"]';
	const TITLE_LABELS_SELECTOR = '[data-testid="mail-label-view-title-labels"]';
	class ViewLabelButton {
		static #bound = false;
		static #isOpening = false;
		static #requestVersions = new WeakMap();
		static #eventTarget = null;
		static init() {
			if (this.#bound) {
				return;
			}
			this.#bound = true;
			main_core.Event.bind(document.body, 'click', this.#handleClick);
			this.#eventTarget = window.top?.BX ?? BX;
			this.#eventTarget.addCustomEvent('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
			this.#eventTarget.addCustomEvent('Mail.Label:assignmentChanged', this.#handleAssignmentChanged);
			main_core.Event.bind(window, 'pagehide', this.#handlePageHide);
		}
		static #handleSliderClose = event => {
			if ((event?.getSlider?.()?.getUrl?.() ?? '').includes('/mail/labels')) {
				this.definitionChanged();
			}
		};
		static #handleAssignmentChanged = change => {
			if (change?.source !== 'list') {
				return;
			}
			document.querySelectorAll(BUTTON_SELECTOR).forEach(button => {
				if (button instanceof HTMLElement && change.messageIds?.includes(button.dataset.uidKey)) {
					void this.refresh(button);
				}
			});
		};
		static #handlePageHide = () => {
			this.#eventTarget?.removeCustomEvent('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
			this.#eventTarget?.removeCustomEvent('Mail.Label:assignmentChanged', this.#handleAssignmentChanged);
			main_core.Event.unbind(document.body, 'click', this.#handleClick);
			this.#eventTarget = null;
			this.#bound = false;
			main_core.Event.unbind(window, 'pagehide', this.#handlePageHide);
		};
		static #handleClick = event => {
			const target = event.target;
			if (!(target instanceof Element)) {
				return;
			}
			const button = target.closest(BUTTON_SELECTOR);
			if (!(button instanceof HTMLElement)) {
				return;
			}
			const uidKey = button.dataset.uidKey;
			if (!uidKey) {
				return;
			}
			if (this.#isOpening) {
				return;
			}
			this.#isOpening = true;
			void main_core.Runtime.loadExtension('mail.label.assign-menu').then(exports => {
				return exports.AssignMenu.show({
					bindElement: button,
					messageIds: [uidKey],
					currentLabelIds: mail_label_core.apiClient.messageLabels(uidKey),
					mailboxId: this.#parseMailboxId(uidKey),
					onChange: change => {
						void this.refresh(button);
						const eventTarget = window.top?.BX ?? BX;
						eventTarget.onCustomEvent('Mail.Label:assignmentChanged', [{
							...change,
							source: 'view'
						}]);
					},
					onShow: () => main_core.Dom.attr(button, 'aria-expanded', 'true'),
					onClose: () => main_core.Dom.attr(button, 'aria-expanded', 'false')
				});
			}).catch(() => this.#notifyError()).finally(() => {
				this.#isOpening = false;
			});
		};
		static refresh(button) {
			const uidKey = button.dataset.uidKey;
			if (!uidKey) {
				return Promise.resolve();
			}
			const version = (this.#requestVersions.get(button) ?? 0) + 1;
			this.#requestVersions.set(button, version);
			return Promise.all([mail_label_core.apiClient.messageLabels(uidKey), mail_label_core.apiClient.list(this.#parseMailboxId(uidKey))]).then(([ids, labels]) => {
				if (button.isConnected && this.#requestVersions.get(button) === version) {
					main_core.Dom.attr(button, 'data-label-ids', JSON.stringify(ids));
					this.#renderTitleLabels(button, labels.filter(label => ids.includes(label.id)));
				}
			}).catch(() => this.#notifyError());
		}
		static #renderTitleLabels(button, labels) {
			const container = button.ownerDocument.querySelector(TITLE_LABELS_SELECTOR);
			if (!(container instanceof HTMLElement)) {
				return;
			}
			main_core.Dom.clean(container);
			labels.forEach(label => {
				const chip = main_core.Tag.render`
				<span class="mail-msg-view-title-label" title="${main_core.Text.encode(label.name)}">
					${mail_label_core.renderColorIndicator(label.color)}
					<span class="mail-msg-view-title-label-text">${main_core.Text.encode(label.name)}</span>
				</span>
			`;
				main_core.Dom.append(chip, container);
			});
		}
		static definitionChanged() {
			BX.Mail.Label.AssignMenu?.invalidateSharedLabels();
			document.querySelectorAll(BUTTON_SELECTOR).forEach(button => {
				if (button instanceof HTMLElement) {
					void this.refresh(button);
				}
			});
		}
		static #notifyError() {
			const message = main_core.Loc.getMessage('MAIL_LABEL_VIEW_BUTTON_ERROR') ?? '';
			void main_core.Runtime.loadExtension('ui.notification', 'ui.a11y').then(exports => {
				BX.UI.Notification.Center.notify({
					content: message,
					position: 'top-right',
					autoHideDelay: 3000
				});
				const announcer = exports.LiveAnnouncer;
				announcer?.announce(message, 'assertive');
			}).catch(() => {});
		}
		static #parseMailboxId(uidKey) {
			const mailboxId = Number(uidKey.split('-').pop());
			return Number.isInteger(mailboxId) && mailboxId > 0 ? mailboxId : null;
		}
	}

	exports.ViewLabelButton = ViewLabelButton;

})(this.BX.Mail.Label.ViewButton = this.BX.Mail.Label.ViewButton || {}, BX, BX.Mail.Label.Core);
//# sourceMappingURL=view-button.bundle.js.map
