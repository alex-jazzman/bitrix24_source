/* eslint-disable */
this.BX = this.BX || {};
this.BX.BIConnector = this.BX.BIConnector || {};
this.BX.BIConnector.ApacheSuperset = this.BX.BIConnector.ApacheSuperset || {};
(function (exports, main_core, main_popup, ui_a11y, ui_system_dialog, ui_system_input, ui_buttons, biconnector_apacheSupersetDashboardSkeleton, biconnector_apacheSupersetEmbeddedLoader, biconnector_apacheSupersetAnalytics) {
	'use strict';

	const GuestAccessState = {
		LinkInvalid: 'LINK_INVALID',
		ReportUnavailable: 'REPORT_UNAVAILABLE'
	};
	// The limits come from the answer; these apply only to an answer that carries no poll limits at all.
	const InstallingPollFallback = {
		intervalSeconds: 10,
		maxAttempts: 12
	};
	class Share {
		#config;
		#loaderNode;
		#dialog;
		#lockErrorNode = null;
		#focusTrap = null;
		#passwordInput = null;
		#passwordField = null;
		#errorNode = null;
		#submitButton = null;
		#waitingNode = null;
		#submitState = 'empty';
		#installingPollTimer = null;
		#installingAttemptsLeft = 0;
		#storageKeyPrefix = 'biconnector_share_password_';
		#storageTtlMs = 60 * 60 * 1000; // 1 hour

		constructor(config) {
			this.#config = config;
			this.#loaderNode = document.querySelector('.biconnector-dashboard__loader');
			biconnector_apacheSupersetDashboardSkeleton.SkeletonRenderer.render(this.#loaderNode);
			this.#hideSkeletonAnimation();
			if (config.dashboardTitle) {
				this.#setTitle(config.dashboardTitle);
			}
			this.#handleStatus(config.status);
			this.#initPull(config.pullConfig);
		}
		#setTitle(title) {
			const titleNode = document.querySelector('.dashboard-header-selector-text');
			if (titleNode) {
				titleNode.textContent = title;
				titleNode.title = title;
			}
		}
		#hideSkeletonAnimation() {
			const animationNodes = this.#loaderNode?.querySelectorAll('.biconnector-dashboard__skeleton, .biconnector-dashboard__filter_box') ?? [];
			animationNodes.forEach(node => main_core.Dom.attr(node, 'aria-hidden', 'true'));
		}

		// The title of the report is the only h1; without it the stub title takes the first level.
		#getHintHeadingLevel() {
			return document.querySelector('#dashboard h1') ? 2 : 1;
		}
		#getStorageKey() {
			return this.#storageKeyPrefix + this.#config.token;
		}
		#getSavedCredentials() {
			try {
				const raw = localStorage.getItem(this.#getStorageKey());
				if (!raw) {
					return null;
				}
				const parsed = JSON.parse(raw);
				if (parsed.expiresAt < Date.now()) {
					localStorage.removeItem(this.#getStorageKey());
					return null;
				}
				if (parsed.hash) {
					return {
						hash: parsed.hash
					};
				}
				if (parsed.password) {
					return {
						password: parsed.password
					};
				}
				return null;
			} catch (e) {
				return null;
			}
		}
		#getSavedPasswordHash() {
			return this.#getSavedCredentials()?.hash ?? null;
		}
		async #savePasswordHash(password) {
			try {
				const canUseSubtle = !!(crypto && crypto.subtle);
				const hash = canUseSubtle ? await this.#hashPassword(password) : null;
				const data = JSON.stringify({
					hash,
					password: canUseSubtle ? null : password,
					expiresAt: Date.now() + this.#storageTtlMs
				});
				localStorage.setItem(this.#getStorageKey(), data);
			} catch (e) {
				// Ignore localStorage/crypto errors
			}
		}
		#removeSavedPasswordHash() {
			try {
				localStorage.removeItem(this.#getStorageKey());
			} catch (e) {
				// Ignore localStorage errors
			}
		}
		async #hashPassword(password) {
			if (crypto.subtle) {
				const data = new TextEncoder().encode(password);
				const hashBuffer = await crypto.subtle.digest('SHA-256', data);
				return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
			}

			// Fallback for non-secure contexts (HTTP dev environments).
			// Simple hash -- not for security, just for session persistence.
			let hash = 0;
			for (let i = 0; i < password.length; i++) {
				hash = (hash << 5) - hash + password.charCodeAt(i) | 0;
			}
			return 'fb_' + Math.abs(hash).toString(16);
		}
		#sendAnalytics(event, status = 'success') {
			const params = {
				c_element: 'get_access_pop_up',
				status
			};
			if (this.#config.dashboardType) {
				params.type = this.#config.dashboardType;
			}
			biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', event, params);
		}
		#handleStatus(status) {
			switch (status) {
				case 'READY':
					this.#sendAnalytics('login_successful');
					this.#embedDashboard(this.#config.embeddedParams, this.#config.lockedExternalFilters, this.#config.urlParams);
					break;
				case 'PASSWORD_REQUIRED':
					this.#handlePasswordRequired();
					break;
				case 'NOT_FOUND':
					this.#sendAnalytics('report_not_found');
					this.#showStateHint(this.#config.state);
					break;
				case 'ERROR':
				default:
					this.#sendAnalytics('access_blocked');
					this.#showStateHint(this.#config.state);
					break;
			}
		}
		#handleInstalling(poll) {
			// Show loading overlay on top of skeleton
			this.#showInstallingOverlay();
			const intervalSeconds = poll?.intervalSeconds ?? InstallingPollFallback.intervalSeconds;

			// Poll checkPassword -- when dashboard becomes ready, response will contain embeddedParams
			// instead of INSTALLING status.
			this.#stopInstallingPoll();
			this.#installingAttemptsLeft = poll?.maxAttempts ?? InstallingPollFallback.maxAttempts;
			this.#installingPollTimer = setInterval(() => {
				this.#pollDashboardStatus();
			}, intervalSeconds * 1000);
		}
		#stopInstallingPoll() {
			clearInterval(this.#installingPollTimer);
			this.#installingPollTimer = null;
			this.#installingAttemptsLeft = 0;
		}
		#pollDashboardStatus() {
			const saved = this.#getSavedCredentials();

			// A guest waits no longer than the answer allows: an endless loader tells them nothing, while
			// the report unavailable stub at least says the link itself is alive. Credentials lost from
			// the storage end the wait the same way -- the poll has nothing left to ask with.
			if (this.#installingAttemptsLeft <= 0 || !saved) {
				this.#stopInstallingPoll();
				this.#showStateHint(GuestAccessState.ReportUnavailable);
				return;
			}
			this.#installingAttemptsLeft--;
			const data = {
				token: this.#config.token
			};
			if (saved.hash) {
				data.passwordHash = saved.hash;
			} else {
				data.password = saved.password;
			}
			main_core.ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.share', 'checkPassword', {
				mode: 'ajax',
				data
			}).then(response => {
				if (response.data.status === 'INSTALLING') {
					return;
				}
				this.#stopInstallingPoll();
				this.#sendAnalytics('login_successful');
				this.#embedDashboard(response.data.embeddedParams, response.data.lockedExternalFilters, response.data.urlParams);
			}).catch(response => {
				// Only a dead link ends the wait early: the guest is past the password, and nothing they
				// can do brings the link back. Every other refusal is temporary by contract -- a lock set
				// by another visitor of the same public link, a service that is not warm yet -- so it costs
				// the attempt already spent on this request and the next tick asks again.
				if (this.#readState(response) === GuestAccessState.LinkInvalid) {
					this.#stopInstallingPoll();
					this.#showStateHint(GuestAccessState.LinkInvalid);
				}
			});
		}
		#initPull(pullConfig) {
			if (!pullConfig || !BX.PULL) {
				return;
			}
			BX.PULL.start(pullConfig);
			BX.PULL.subscribe({
				moduleId: 'biconnector',
				command: 'shareRevoked',
				callback: () => {
					location.reload();
				}
			});
		}
		#handlePasswordRequired() {
			const saved = this.#getSavedCredentials();
			if (saved?.hash) {
				this.#checkPasswordByHash(saved.hash);
			} else if (saved?.password) {
				this.#checkPassword(saved.password);
			} else {
				this.#showPasswordPopup();
			}
		}
		#showDialog(content, width, titleNode, descriptionNode = null) {
			const hasPlatformTrap = main_popup.Popup.shouldUseFocusTrapByDefault();
			let container = null;
			this.#dialog = new ui_system_dialog.Dialog({
				content,
				width,
				borderRadius: 20,
				hasOverlay: true,
				hasCloseButton: false,
				closeByClickOutside: false,
				closeByEsc: false,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				events: {
					onShow: () => {
						container = content.closest('[role="dialog"]');
						main_core.Dom.attr(container, {
							'aria-labelledby': titleNode.id,
							'aria-describedby': descriptionNode?.id ?? null
						});
					},
					onAfterShow: () => {
						if (!hasPlatformTrap && container) {
							this.#activateFocusTrap(container);
						}
					},
					onHide: () => {
						this.#focusTrap?.destroy();
						this.#focusTrap = null;
					},
					onAfterHide: () => {
						const heading = document.querySelector('#dashboard h1');
						if (heading) {
							heading.focus({
								preventScroll: true
							});
							return;
						}

						// A link without a title of the report has no h1: the focus would stay on the body.
						this.#focusLostTo(this.#loaderNode?.querySelector('.biconnector-dashboard__hint_title[tabindex]'));
					}
				}
			});
			this.#dialog.show();
		}
		#activateFocusTrap(container) {
			this.#focusTrap = new ui_a11y.FocusTrap(container, {
				initialFocus: ['[data-autofocus]', 'container'],
				isolateOutside: true,
				restoreFocus: false
			});

			// The overlay belongs to the dialog: it is not isolated
			const overlay = document.getElementById(`popup-window-overlay-${container.id}`);
			if (overlay) {
				main_core.Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
			}
			this.#focusTrap.activate();
		}
		#showInstallingOverlay() {
			if (this.#dialog) {
				this.#dialog.hide();
			}
			const title = main_core.Loc.getMessage('BICONNECTOR_SHARE_INSTALLING_TITLE');
			const headingLevel = this.#getHintHeadingLevel();
			const container = biconnector_apacheSupersetDashboardSkeleton.LoadingHint.create({
				title: `${title}[dots]`,
				renderTitle: html => main_core.Tag.render`
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">${html}</div>
			`
			});
			const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
			if (hintContainer) {
				main_core.Dom.clean(hintContainer);
				main_core.Dom.append(container, hintContainer);
				ui_a11y.LiveAnnouncer.announce(title, 'polite');
			}
		}
		#readState(response) {
			const state = response?.errors?.[0]?.customData?.state;
			return Object.values(GuestAccessState).includes(state) ? state : null;
		}
		#resolveState(response) {
			return this.#readState(response) ?? GuestAccessState.ReportUnavailable;
		}
		#showStateHint(state) {
			if (state === GuestAccessState.LinkInvalid) {
				this.#showLinkInvalidHint();
				return;
			}
			this.#showReportUnavailableHint();
		}
		#showReportUnavailableHint() {
			const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
			if (!hintContainer) {
				return;
			}
			const title = main_core.Loc.getMessage('BICONNECTOR_SHARE_UNAVAILABLE_TITLE');
			const headingLevel = this.#getHintHeadingLevel();
			const hint = main_core.Tag.render`
			<div class="biconnector-dashboard__hint biconnector-share__hint--error">
				<div class="biconnector-share__error-icon" aria-hidden="true"></div>
				<div
					class="biconnector-dashboard__hint_title"
					role="heading"
					aria-level="${headingLevel}"
					tabindex="-1"
				>
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${main_core.Loc.getMessage('BICONNECTOR_SHARE_UNAVAILABLE_DESC')}
				</div>
			</div>
		`;
			main_core.Dom.clean(hintContainer);
			main_core.Dom.append(hint, hintContainer);
			ui_a11y.LiveAnnouncer.announce(title, 'polite');
		}
		#showLinkInvalidHint() {
			const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
			if (!hintContainer) {
				return;
			}
			const title = main_core.Loc.getMessage('BICONNECTOR_SHARE_LINK_INVALID_TITLE');
			const headingLevel = this.#getHintHeadingLevel();
			const hint = main_core.Tag.render`
			<div class="biconnector-dashboard__hint biconnector-share__hint--not-found">
				<div class="biconnector-share__not-found-icon" aria-hidden="true"></div>
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${main_core.Loc.getMessage('BICONNECTOR_SHARE_LINK_INVALID_DESC')}
				</div>
			</div>
		`;
			main_core.Dom.clean(hintContainer);
			main_core.Dom.append(hint, hintContainer);
			ui_a11y.LiveAnnouncer.announce(title, 'polite');
		}

		// The loader removes only the failed frame: the skeleton is drawn anew to hold the stub of the failure.
		#showEmbedErrorHint() {
			main_core.Dom.clean(this.#loaderNode);
			main_core.Dom.removeClass(this.#loaderNode, 'biconnector-dashboard__loader--ready');
			biconnector_apacheSupersetDashboardSkeleton.SkeletonRenderer.render(this.#loaderNode);
			this.#hideSkeletonAnimation();
			const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
			if (!hintContainer) {
				return;
			}
			const title = main_core.Loc.getMessage('BICONNECTOR_SHARE_EMBED_ERROR_TITLE');
			const headingLevel = this.#getHintHeadingLevel();
			const hint = main_core.Tag.render`
			<div class="biconnector-dashboard__hint">
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${main_core.Loc.getMessage('BICONNECTOR_SHARE_EMBED_ERROR_DESC')}
				</div>
			</div>
		`;
			main_core.Dom.append(hint, hintContainer);
			ui_a11y.LiveAnnouncer.announce(title, 'polite');
		}
		#showPasswordPopup() {
			this.#submitButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SHARE_CONTINUE_BTN'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				disabled: true,
				onclick: () => {
					this.#submitPassword();
				}
			});
			this.#submitState = 'empty';
			this.#passwordInput = new ui_system_input.PasswordInput({
				label: main_core.Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_LABEL'),
				placeholder: main_core.Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_LABEL'),
				size: ui_system_input.InputSize.Md,
				design: ui_system_input.InputDesign.Outline,
				onInput: () => {
					this.#setPasswordError('');
					if (this.#submitState === 'waiting') {
						return;
					}
					this.#hideLockError();
					this.#setSubmitState(this.#hasPassword() ? 'ready' : 'empty');
				}
			});
			const inputWrapper = this.#passwordInput.render();
			const idPrefix = `biconnector-share-password-${main_core.Text.getRandom(8).toLowerCase()}`;
			const labelNode = inputWrapper.querySelector('.ui-system-input-label:not(.--error)');
			if (labelNode) {
				// The mark is only seen: aria-required tells a reader the field is required, the name stays the label
				main_core.Dom.append(main_core.Tag.render`<span class="biconnector-share__field-required-mark" aria-hidden="true">${' *'}</span>`, labelNode);
				labelNode.id = `${idPrefix}-label`;
			}
			this.#errorNode = inputWrapper.querySelector('.ui-system-input-label.--error');
			if (this.#errorNode) {
				this.#errorNode.id = `${idPrefix}-error`;
			}
			this.#passwordField = inputWrapper.querySelector('input');
			if (this.#passwordField) {
				main_core.Dom.attr(this.#passwordField, {
					'data-autofocus': '',
					'aria-labelledby': labelNode?.id ?? null,
					'aria-required': 'true'
				});
				main_core.Event.bind(this.#passwordField, 'keydown', event => {
					if (event.key === 'Enter') {
						this.#submitPassword();
					}
				});
			}
			const titleNode = main_core.Tag.render`
			<div class="biconnector-share__popup-title biconnector-share__popup-title--centered" id="${idPrefix}-title">
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_TITLE')}
			</div>
		`;
			const descriptionNode = main_core.Tag.render`
			<div class="biconnector-share__popup-desc biconnector-share__popup-desc--centered" id="${idPrefix}-desc">
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_DESC', {
			'#BR#': '<br>'
		})}
			</div>
		`;
			this.#lockErrorNode = main_core.Tag.render`
			<div class="biconnector-share__lock-error" id="${idPrefix}-lock" hidden></div>
		`;
			this.#waitingNode = main_core.Tag.render`
			<visually-hidden id="${idPrefix}-waiting" hidden>
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_CONTINUE_WAITING_ARIA')}
			</visually-hidden>
		`;
			this.#updateFieldDescription();
			const content = main_core.Tag.render`
			<div class="biconnector-share__popup biconnector-share__popup--centered">
				<div class="biconnector-share__popup-logo">
					<img class="biconnector-share__popup-logo-img biconnector-share__popup-logo-img--portal" src="${this.#config.portalLogo}" alt="">
					<img class="biconnector-share__popup-logo-img biconnector-share__popup-logo-img--builder" src="${this.#config.biBuilderLogo}" alt="">
				</div>
				<div class="biconnector-share__popup-character"></div>
				${titleNode}
				${descriptionNode}
				${this.#lockErrorNode}
				<div class="biconnector-share__input-wrapper">
					${inputWrapper}
				</div>
				<div class="biconnector-share__popup-footer biconnector-share__popup-footer--centered">
					${this.#submitButton.render()}
				</div>
				${this.#waitingNode}
			</div>
		`;
			this.#showDialog(content, 400, titleNode, descriptionNode);
			this.#passwordField?.focus();
		}

		/**
		 * A focus nobody holds goes to the given node.
		 */
		#focusLostTo(node) {
			const active = document.activeElement;
			if (!active || active === document.body || !active.isConnected) {
				this.#moveFocusTo(node);
			}
		}

		/**
		 * The mouse keeps the page as is.
		 */
		#moveFocusTo(node) {
			if (node?.isConnected && ui_a11y.FocusMonitor.Instance.getLastInputModality() !== 'pointer') {
				node.focus({
					preventScroll: true
				});
			}
		}
		#hasPassword() {
			return this.#passwordInput.getValue().length > 0;
		}

		// The button stays focusable while it waits or is locked: a native disabled would drop the focus on body.
		#setSubmitState(state) {
			this.#submitState = state;
			const button = this.#submitButton;
			if (state === 'empty') {
				button.setDisabled(true);
				main_core.Dom.attr(button.getContainer(), {
					'aria-disabled': null,
					'aria-describedby': null
				});
				return;
			}
			button.setDisabled(false);
			main_core.Dom.removeClass(button.getContainer(), ui_buttons.ButtonState.DISABLED);
			let description = null;
			if (state === 'waiting') {
				button.setState(ui_buttons.ButtonState.WAITING);
				description = this.#waitingNode.id;
			} else if (state === 'locked') {
				button.setState(ui_buttons.ButtonState.DISABLED);
				description = this.#lockErrorNode.id;
			}
			main_core.Dom.attr(button.getContainer(), {
				'aria-disabled': state === 'ready' ? null : 'true',
				'aria-describedby': description
			});
		}
		#updateFieldDescription() {
			if (!this.#passwordField) {
				return;
			}
			const ids = [this.#errorNode?.id];
			if (this.#lockErrorNode && !this.#lockErrorNode.hidden) {
				ids.push(this.#lockErrorNode.id);
			}
			const description = ids.filter(Boolean).join(' ');
			main_core.Dom.attr(this.#passwordField, 'aria-describedby', description === '' ? null : description);
		}
		#setPasswordError(message) {
			this.#passwordInput.setError(message);
			main_core.Dom.attr(this.#passwordField, 'aria-invalid', message === '' ? null : 'true');
		}
		#showLockError(message) {
			if (this.#lockErrorNode) {
				this.#lockErrorNode.textContent = message;
				this.#lockErrorNode.hidden = false;
				this.#updateFieldDescription();
			}
		}
		#hideLockError() {
			if (this.#lockErrorNode) {
				this.#lockErrorNode.hidden = true;
				this.#updateFieldDescription();
			}
		}
		#submitPassword() {
			if (this.#submitState !== 'ready' || !this.#hasPassword()) {
				return;
			}
			this.#setSubmitState('waiting');
			const password = this.#passwordInput.getValue();
			this.#checkPassword(password).then(() => {
				if (this.#dialog) {
					this.#dialog.hide();
				}
			}).catch(response => {
				const errorCode = response?.errors?.[0]?.code;
				// The field may have been cleared while the password was checked
				const stateAfterAnswer = this.#hasPassword() ? 'ready' : 'empty';
				if (errorCode === 'WRONG_PASSWORD') {
					const isFocusOnButton = this.#submitButton.getContainer().contains(document.activeElement);
					this.#setSubmitState(stateAfterAnswer);
					// A field cleared while waiting leaves the button natively disabled, and the focus on it is lost.
					if (stateAfterAnswer === 'empty' && isFocusOnButton) {
						this.#moveFocusTo(this.#passwordField);
					}
					this.#sendAnalytics('wrong_password');
					const message = main_core.Loc.getMessage('BICONNECTOR_SHARE_WRONG_PASSWORD');
					this.#setPasswordError(message);
					ui_a11y.LiveAnnouncer.announce(message, 'polite');
				} else if (errorCode === 'LOGIN_LOCKED') {
					const minutes = response?.errors?.[0]?.customData?.minutes ?? 5;
					const message = main_core.Loc.getMessage('BICONNECTOR_SHARE_LOGIN_LOCKED').replace('#MINUTES#', minutes);
					this.#showLockError(message);
					this.#setSubmitState('locked');
					ui_a11y.LiveAnnouncer.announce(message, 'polite');
				} else {
					this.#setSubmitState(stateAfterAnswer);
					this.#sendAnalytics('access_blocked');
					if (this.#dialog) {
						this.#dialog.hide();
					}
					this.#showStateHint(this.#resolveState(response));
				}
			});
		}
		#checkPassword(password) {
			return main_core.ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.share', 'checkPassword', {
				mode: 'ajax',
				data: {
					token: this.#config.token,
					password
				}
			}).then(async response => {
				await this.#savePasswordHash(password);
				if (response.data.status === 'INSTALLING') {
					this.#config.dashboardId = response.data.dashboardId;
					this.#handleInstalling(response.data.poll);
					return response;
				}
				this.#sendAnalytics('login_successful');
				this.#embedDashboard(response.data.embeddedParams, response.data.lockedExternalFilters, response.data.urlParams);
				return response;
			});
		}
		#checkPasswordByHash(passwordHash) {
			main_core.ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.share', 'checkPassword', {
				mode: 'ajax',
				data: {
					token: this.#config.token,
					passwordHash
				}
			}).then(response => {
				if (response.data.status === 'INSTALLING') {
					this.#config.dashboardId = response.data.dashboardId;
					this.#handleInstalling(response.data.poll);
					return;
				}
				this.#sendAnalytics('login_successful');
				this.#embedDashboard(response.data.embeddedParams, response.data.lockedExternalFilters, response.data.urlParams);
			}).catch(response => {
				this.#removeSavedPasswordHash();
				const errorCode = response?.errors?.[0]?.code;
				if (errorCode === 'WRONG_PASSWORD' || errorCode === 'LOGIN_LOCKED') {
					this.#showPasswordPopup();
				} else {
					this.#showStateHint(this.#resolveState(response));
				}
			});
		}
		#embedDashboard(embeddedParams, lockedExternalFilters, urlParams) {
			main_core.Dom.clean(this.#loaderNode);
			const iframeContainer = main_core.Tag.render`
			<div class="dashboard-iframe"></div>
		`;
			main_core.Dom.append(iframeContainer, this.#loaderNode);
			main_core.Dom.addClass(this.#loaderNode, 'biconnector-dashboard__loader--ready');
			const loader = new biconnector_apacheSupersetEmbeddedLoader.ApacheSupersetEmbeddedLoader({
				id: embeddedParams.uuid,
				supersetDomain: embeddedParams.supersetDomain,
				mountPoint: iframeContainer,
				fetchGuestToken: embeddedParams.guestToken,
				title: this.#config.dashboardTitle,
				debug: false,
				dashboardUiConfig: {
					hideTitle: true,
					hideTab: true,
					hideChartControls: true,
					filters: {
						expanded: true,
						visible: true,
						nativeFilters: embeddedParams.nativeFilters || undefined
					},
					urlParams: urlParams ?? {}
				},
				onTokenExpired: () => {
					return main_core.ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.share', 'refreshShareToken', {
						mode: 'ajax',
						data: {
							token: this.#config.token,
							passwordHash: this.#getSavedCredentials()?.hash ?? '',
							password: this.#getSavedCredentials()?.password ?? ''
						}
					}).then(response => response.data.guestToken);
				}
			});
			loader.embedDashboard().then(() => {
				// Always signal shared mode to lock all external filters.
				// Even with empty object, this sets isLocked=true in Superset,
				// ensuring external filters are never interactive for shared links.
				loader.setLockedExternalFilters(lockedExternalFilters ?? {});
			}).catch(() => {
				this.#showEmbedErrorHint();
			});
		}
	}

	exports.Share = Share;

})(this.BX.BIConnector.ApacheSuperset.Dashboard = this.BX.BIConnector.ApacheSuperset.Dashboard || {}, BX, BX.Main, BX.UI.Accessibility, BX.UI.System, BX.UI.System.Input, BX.UI, BX.BIConnector, BX.BIConnector, BX.BIConnector);
