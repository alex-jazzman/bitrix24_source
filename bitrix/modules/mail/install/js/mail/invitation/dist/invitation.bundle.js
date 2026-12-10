/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_buttons, ui_system_input, mail_sidepanelwrapper, main_sidepanel, main_core_events, ui_system_typography) {
	'use strict';

	async function loadMetadata(mailboxId) {
		try {
			const response = await main_core.ajax.runAction('mailservice.Invitation.metadata', {
				method: 'GET',
				getParameters: {
					mailboxId
				}
			});
			const data = response.data;
			if (!main_core.Type.isPlainObject(data) || data.mailboxId !== mailboxId) {
				return null;
			}
			if (data.status === 'received') {
				return {
					status: 'received',
					mailboxId
				};
			}
			if (data.status !== undefined && data.status !== 'pending' || !main_core.Type.isStringFilled(data.email) || !main_core.Type.isNull(data.expiresAt) && !main_core.Type.isStringFilled(data.expiresAt) || !main_core.Type.isBoolean(data.manualDelivery)) {
				return null;
			}
			return {
				status: 'pending',
				mailboxId: data.mailboxId,
				email: data.email,
				expiresAt: data.expiresAt,
				manualDelivery: data.manualDelivery
			};
		} catch {
			return null;
		}
	}

	async function revealInvitation(mailboxId) {
		try {
			const response = await main_core.ajax.runAction('mailservice.Invitation.reveal', {
				method: 'POST',
				data: {
					mailboxId
				}
			});
			if (!main_core.Type.isPlainObject(response.data) || !main_core.Type.isStringFilled(response.data.url)) {
				return null;
			}
			const url = new URL(response.data.url);
			return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
		} catch {
			return null;
		}
	}

	class Invitation {
		static #active = null;
		#sliderId = null;
		#hostSlider = null;
		#onHostClose = () => {
			this.#clear();
		};
		#title = null;
		#footer = null;
		#container = null;
		#status = null;
		#email = null;
		#actions = null;
		#result = null;
		#link = null;
		#secretInput = null;
		#revealButton = null;
		#previousFocus = null;
		#generation = 0;
		#attempted = false;
		#onPageHide = () => {
			this.#clear();
		};
		static open(mailboxId) {
			Invitation.#active?.dispose();
			const invitation = new Invitation();
			Invitation.#active = invitation;
			invitation.open(mailboxId);
		}
		open(mailboxId) {
			this.dispose();
			const container = main_core.Tag.render`<div class="mail-invitation --ui-context-content-light"></div>`;
			this.mount(container, mailboxId);
			this.#sliderId = `mail-invitation-${this.#generation}-${Date.now()}`;
			const footer = main_core.Tag.render`<div class="mail-invitation__footer"></div>`;
			this.#footer = footer;
			main_core.Dom.append(this.#actions, footer);
			this.#title = ui_system_typography.Headline.render(this.#message('TITLE'), {
				tag: 'h1',
				size: 'md'
			});
			const generation = this.#generation;
			mail_sidepanelwrapper.SidePanelWrapper.open({
				id: this.#sliderId,
				titleText: this.#title,
				content: container,
				footer: this.#footer,
				width: Math.min(735, document.documentElement.clientWidth),
				events: {
					onCloseStart: () => {
						if (generation === this.#generation) {
							this.#clear();
						}
					},
					onDestroy: () => {
						if (generation === this.#generation) {
							this.#clear();
						}
					}
				}
			});
		}
		mount(container, mailboxId) {
			this.#clear();
			this.#previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			this.#container = container;
			this.#attempted = false;
			main_core.Dom.addClass(container, 'mail-invitation');
			this.#status = main_core.Tag.render`<div role="status" aria-live="polite" tabindex="-1"></div>`;
			main_core.Dom.attr(this.#status, 'aria-label', this.#message('STATUS_ARIA_LABEL'));
			this.#actions = main_core.Tag.render`<div class="mail-invitation__actions"></div>`;
			main_core.Dom.append(this.#status, container);
			main_core.Dom.append(this.#actions, container);
			main_core.Event.bind(window, 'pagehide', this.#onPageHide);
			this.#hostSlider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
			if (this.#hostSlider) {
				main_core_events.EventEmitter.subscribe(this.#hostSlider, 'SidePanel.Slider:onCloseStart', this.#onHostClose);
				main_core_events.EventEmitter.subscribe(this.#hostSlider, 'SidePanel.Slider:onDestroy', this.#onHostClose);
			}
			if (!mailboxId) {
				this.#showUnavailable();
				return;
			}
			main_core.Dom.attr(container, 'aria-busy', 'true');
			this.#setStatus('LOADING');
			void this.#load(mailboxId, this.#generation);
		}
		dispose() {
			const sliderId = this.#sliderId;
			this.#clear();
			if (sliderId) {
				main_sidepanel.SidePanel.Instance.getSlider(sliderId)?.close(true);
			}
		}
		#clear() {
			this.#generation++;
			main_core.Event.unbind(window, 'pagehide', this.#onPageHide);
			if (this.#hostSlider) {
				main_core_events.EventEmitter.unsubscribe(this.#hostSlider, 'SidePanel.Slider:onCloseStart', this.#onHostClose);
				main_core_events.EventEmitter.unsubscribe(this.#hostSlider, 'SidePanel.Slider:onDestroy', this.#onHostClose);
				this.#hostSlider = null;
			}
			this.#wipeSecret();
			if (this.#container) {
				main_core.Dom.clean(this.#container);
				main_core.Dom.attr(this.#container, 'aria-busy', 'false');
			}
			main_core.Dom.clean(this.#footer);
			main_core.Dom.clean(this.#title);
			this.#footer = null;
			this.#title = null;
			this.#sliderId = null;
			this.#attempted = false;
			this.#container = null;
			this.#status = null;
			this.#email = null;
			this.#actions = null;
			this.#revealButton = null;
			if (this.#previousFocus?.isConnected) {
				this.#previousFocus.focus();
			}
			this.#previousFocus = null;
		}
		async #load(mailboxId, generation) {
			const metadata = await loadMetadata(mailboxId);
			if (generation !== this.#generation || !this.#actions) {
				return;
			}
			if (!metadata) {
				this.#showUnavailable();
				return;
			}
			if (metadata.status === 'received') {
				this.#showReceived();
				return;
			}
			main_core.Dom.attr(this.#container, 'aria-busy', 'false');
			main_core.Dom.clean(this.#status);
			this.#email = main_core.Tag.render`
			<div class="mail-invitation__email">
				<img src="/bitrix/images/mail/mailservice-icon/post-mailhost-icon.svg" alt="">
			</div>
		`;
			main_core.Dom.append(ui_system_typography.Text.render(metadata.email, {
				size: 'md',
				tag: 'p',
				wrap: 'break-words'
			}), this.#email);
			main_core.Dom.insertBefore(this.#email, this.#status);
			this.#revealButton = this.#button('REVEAL', () => {
				void this.#reveal(metadata, generation);
			});
			this.#revealButton.renderTo(this.#actions);
		}
		async #reveal(metadata, generation) {
			if (this.#attempted || generation !== this.#generation) {
				return;
			}
			this.#attempted = true;
			this.#revealButton?.setDisabled(true);
			main_core.Dom.attr(this.#container, 'aria-busy', 'true');
			this.#setStatus('REVEALING');
			const url = await revealInvitation(metadata.mailboxId);
			if (generation !== this.#generation || !this.#actions) {
				return;
			}
			if (!url) {
				const refreshed = await loadMetadata(metadata.mailboxId);
				if (generation !== this.#generation || !this.#actions) {
					return;
				}
				if (refreshed?.status === 'received') {
					this.#showReceived();
				} else {
					this.#showUnavailable();
				}
				return;
			}
			main_core.Dom.attr(this.#container, 'aria-busy', 'false');
			main_core.Dom.clean(this.#actions);
			this.#setStatus(metadata.manualDelivery ? 'MANUAL_DELIVERY' : 'READY');
			this.#result = main_core.Tag.render`<div class="mail-invitation__result" tabindex="-1"></div>`;
			if (metadata.manualDelivery) {
				const input = new ui_system_input.Input({
					rowsQuantity: 3,
					readonly: true,
					resize: 'none',
					stretched: true,
					ariaLabel: this.#message('LINK_ARIA_LABEL')
				});
				const field = input.render();
				this.#secretInput = field.querySelector('textarea');
				if (this.#secretInput) {
					this.#secretInput.value = url;
				}
				main_core.Dom.append(field, this.#result);
				this.#button('COPY', () => {
					void this.#copy(generation);
				}).renderTo(this.#actions);
			} else {
				const link = main_core.Tag.render`
				<a class="mail-invitation__link" target="_blank" rel="noopener noreferrer"></a>
			`;
				this.#link = link;
				link.href = url;
				link.textContent = this.#message('OPEN');
				main_core.Dom.append(link, this.#result);
			}
			main_core.Dom.append(this.#result, this.#container);
			this.#result?.focus();
		}
		async #copy(generation) {
			try {
				await navigator.clipboard.writeText(this.#secretInput?.value ?? '');
				if (generation === this.#generation && this.#result) {
					this.#setStatus('COPIED');
				}
			} catch {
				if (generation === this.#generation && this.#result) {
					this.#setStatus('COPY_FAILED');
					this.#status?.focus();
				}
			}
		}
		#showReceived() {
			this.#wipeSecret();
			main_core.Dom.remove(this.#email);
			this.#email = null;
			main_core.Dom.attr(this.#container, 'aria-busy', 'false');
			main_core.Dom.clean(this.#actions);
			if (this.#title) {
				this.#title.textContent = this.#message('RECEIVED_TITLE');
			}
			this.#setStatus('RECEIVED_DESCRIPTION');
			this.#status?.focus();
		}
		#wipeSecret() {
			if (this.#link) {
				this.#link.removeAttribute('href');
				this.#link.textContent = '';
			}
			if (this.#secretInput) {
				this.#secretInput.value = '';
			}
			main_core.Dom.remove(this.#result);
			this.#link = null;
			this.#secretInput = null;
			this.#result = null;
		}
		#showUnavailable() {
			this.#wipeSecret();
			main_core.Dom.remove(this.#email);
			this.#email = null;
			main_core.Dom.attr(this.#container, 'aria-busy', 'false');
			main_core.Dom.clean(this.#actions);
			this.#setStatus('UNAVAILABLE');
			this.#status?.focus();
		}
		#setStatus(key) {
			main_core.Dom.clean(this.#status);
			main_core.Dom.append(ui_system_typography.Text.render(this.#message(key), {
				size: 'md',
				tag: 'p',
				wrap: 'break-words'
			}), this.#status);
		}
		#button(key, onclick, style = ui_buttons.AirButtonStyle.FILLED) {
			return new ui_buttons.Button({
				text: this.#message(key),
				onclick: () => {
					onclick();
					return {};
				},
				useAirDesign: true,
				style,
				collapsedIcon: ui_buttons.ButtonIcon.MAIL
			});
		}
		#message(key) {
			return main_core.Loc.getMessage(`MAIL_INVITATION_${key}`) ?? '';
		}
	}

	exports.Invitation = Invitation;

})(this.BX.Mail = this.BX.Mail || {}, BX, BX.UI, BX.UI.System.Input, BX.Mail, BX.SidePanel, BX.Event, BX.UI.System.Typography);
//# sourceMappingURL=invitation.bundle.js.map
