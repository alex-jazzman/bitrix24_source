/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_notification, main_date, vibecodeconnector_openPlatform, intranet_vibeBalanceFormat, ui_system_tooltip, ui_iconSet_actions, ui_iconSet_outline, main_core_events, ui_a11y, ui_infoHelper, ui_popupcomponentsmaker, main_sidepanel, vibecodeconnector_aiLimits, vibecodeconnector_coworkAdmin, intranet_licenseWidget_implementationSection, ui_feedback_partnerform, main_popup, ui_buttons, ui_iconSet_outlined, intranet_partnerDiscontinue) {
	'use strict';

	function isVibeBalanceVisible(options) {
		return options?.isAvailable === true && (options.balanceState === 'available' && options.balance !== null || options.balanceState === 'unavailable' && Boolean(options.dashboardUrl));
	}

	class Content extends main_core_events.EventEmitter {
		cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setOptions(options);
			this.setEventNamespace('BX.Intranet.LicenseWidget.Content');
		}
		setOptions(options) {
			this.cache.set('options', options);
			return this;
		}
		getOptions() {
			return this.cache.get('options', {});
		}
		getLayout() {
			throw new Error('Must be implemented in a child class');
		}
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '58px'
			};
		}
	}

	class VibeBalanceAction {
		#operationInProgress = false;
		#onWaiting;
		#onSettled;
		#onActionChange;
		#onError;
		#purchaseUrl;
		#refreshInProgress = false;
		#onRefresh;
		#onRefreshWaiting;
		#onRefreshSettled;
		constructor({
			purchaseUrl = null,
			onWaiting,
			onSettled,
			onActionChange,
			onError,
			onRefresh = () => {},
			onRefreshWaiting = () => {},
			onRefreshSettled = () => {}
		} = {}) {
			this.#purchaseUrl = purchaseUrl;
			this.#onRefresh = onRefresh;
			this.#onRefreshWaiting = onRefreshWaiting;
			this.#onRefreshSettled = onRefreshSettled;
			this.#onWaiting = main_core.Type.isFunction(onWaiting) ? onWaiting : () => {};
			this.#onSettled = main_core.Type.isFunction(onSettled) ? onSettled : () => {};
			this.#onActionChange = main_core.Type.isFunction(onActionChange) ? onActionChange : () => {};
			this.#onError = main_core.Type.isFunction(onError) ? onError : () => {};
		}
		async run(action) {
			if (action === 'purchase') {
				this.#purchase();
				return;
			}
			if (this.#operationInProgress || action !== 'request') {
				return;
			}
			this.#operationInProgress = true;
			this.#onWaiting();
			try {
				await this.#request();
			} catch {
				const message = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_ACTION_ERROR');
				this.#onError(message);
				ui_a11y.LiveAnnouncer.announce(message, 'assertive');
			} finally {
				this.#operationInProgress = false;
				this.#onSettled();
			}
		}
		async refresh() {
			if (this.#refreshInProgress) {
				return;
			}
			this.#refreshInProgress = true;
			this.#onRefreshWaiting();
			try {
				const {
					data
				} = await main_core.ajax.runAction('vibecodeconnector.VibeBalance.refresh');
				this.#onRefresh(data);
			} catch {
				const message = main_core.Loc.getMessage('INTRANET_VIBE_BALANCE_REFRESH_ERROR');
				this.#onError(message);
				ui_a11y.LiveAnnouncer.announce(message, 'assertive');
			} finally {
				this.#refreshInProgress = false;
				this.#onRefreshSettled();
			}
		}
		#purchase() {
			const url = this.#purchaseUrl;
			main_core.Page.redirect(url, {
				allowedOrigins: [new URL(url).origin],
				newTab: true
			});
		}
		async #request() {
			await main_core.ajax.runAction('vibecodeconnector.VibeBalance.requestTopUp', {
				data: {}
			});
			this.#onActionChange('requested');
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_REQUEST_SENT'), 'polite');
		}
	}

	class VibeBalanceContent extends Content {
		#action;
		#button = null;
		#currentAction;
		#balanceTooltip;
		#formattedBalance;
		#refreshButton = null;
		constructor(options) {
			super(options);
			this.#formattedBalance = this.#hasBalance() ? intranet_vibeBalanceFormat.formatVibeBalance(options.balance) : null;
			this.#currentAction = options.action;
			this.#balanceTooltip = this.#getBalanceTooltip(options.lastFetchedAt);
			this.#action = new VibeBalanceAction({
				purchaseUrl: options.purchaseUrl,
				onWaiting: () => this.#setWaiting(true),
				onSettled: () => this.#setWaiting(false),
				onActionChange: action => this.#setAction(action),
				onError: message => this.#showError(message),
				onRefresh: data => this.#updateBalance(data),
				onRefreshWaiting: () => this.#setRefreshWaiting(true),
				onRefreshSettled: () => this.#setRefreshWaiting(false)
			});
		}
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '55px'
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => main_core.Tag.render`
			<div
				class="license-widget-item license-widget-item--secondary license-widget-vibe-balance"
				data-balance-alert="${this.getOptions().balanceAlert ?? 'none'}"
				data-testid="intranet-vibe-balance-root"
			>
				<div class="license-widget-inner">
					<div class="license-widget-vibe-balance__main">
						${this.#getMain()}
					</div>
					${this.#getAction()}
				</div>
			</div>
		`);
		}
		#hasBalance() {
			return this.getOptions().balanceState === 'available' && this.getOptions().balance !== null && this.getOptions().balance !== undefined;
		}
		#getValue() {
			const value = main_core.Tag.render`
			<span>
				<span data-testid="intranet-vibe-balance-value">${this.#formattedBalance}</span>
				<span aria-hidden="true">\u00A0Ꝟ</span>
			</span>
		`;
			if (this.#balanceTooltip !== '') {
				main_core.Dom.attr(value, 'data-ui-tooltip', this.#balanceTooltip);
				main_core.Dom.attr(value, 'data-ui-tooltip-position', 'bottom');
			}
			return value;
		}
		#getBalanceTooltip(timestamp) {
			if (!Number.isInteger(timestamp) || timestamp <= 0) {
				return '';
			}
			const format = main_date.DateTimeFormat.getFormat('FORMAT_DATETIME');
			if (!format) {
				return '';
			}
			const date = main_date.DateTimeFormat.format(format, main_date.Timezone.UserTime.getDate(timestamp));
			return main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_UPDATED_AT', {
				'#DATE#': date
			}) ?? '';
		}
		#getMain() {
			const icon = main_core.Tag.render`
			<span class="license-widget-item-icon license-widget-vibe-balance__icon" aria-hidden="true">
				<span class="ui-icon-set --o-vibecode"></span>
			</span>
		`;
			const title = main_core.Tag.render`<span>${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? ''}</span>`;
			return main_core.Tag.render`
			<div class="license-widget-content">
				${this.#getPlatformButton(icon, 'platform-icon')}
				<div class="license-widget-item-content license-widget-vibe-balance__content">
					<div class="license-widget-item-name">
						${this.#getPlatformButton(title, 'platform')}
						${this.#hasBalance() ? this.#getHelp(true) : null}
					</div>
					${this.#hasBalance() ? main_core.Tag.render`
						<div class="license-widget-item-info license-widget-vibe-balance__value-row">
							<span class="license-widget-item-info-text">
								${this.#getPlatformButton(this.#getValue(), 'platform-balance')}
							</span>
							${this.#getRefreshButton()}
						</div>
					` : main_core.Tag.render`<div class="license-widget-item-link">${this.#getHelp(false)}</div>`}
				</div>
			</div>
		`;
		}
		#getRefreshButton() {
			this.#refreshButton = main_core.Tag.render`
			<button
				type="button"
				class="license-widget-vibe-balance__refresh"
				data-testid="intranet-vibe-balance-refresh"
				aria-label="${main_core.Loc.getMessage('INTRANET_VIBE_BALANCE_REFRESH_ARIA')}"
				onclick="${() => this.#action.refresh()}"
			>
				<span class="ui-icon-set --o-refresh" aria-hidden="true"></span>
			</button>
		`;
			return this.#refreshButton;
		}
		#setRefreshWaiting(waiting) {
			main_core.Dom.attr(this.#refreshButton, 'aria-disabled', waiting ? 'true' : 'false');
			main_core.Dom.attr(this.#refreshButton, 'aria-busy', waiting ? 'true' : 'false');
			main_core.Dom.toggleClass(this.#refreshButton, '--waiting', waiting);
		}
		#updateBalance({
			balance,
			lastFetchedAt,
			balanceAlert
		}) {
			const options = this.getOptions();
			this.setOptions({
				...options,
				balance,
				lastFetchedAt,
				balanceAlert
			});
			this.#formattedBalance = intranet_vibeBalanceFormat.formatVibeBalance(balance);
			this.#balanceTooltip = this.#getBalanceTooltip(lastFetchedAt);
			const layout = this.getLayout();
			main_core.Dom.attr(layout, 'data-balance-alert', balanceAlert ?? 'none');
			const value = layout.querySelector('[data-testid="intranet-vibe-balance-value"]');
			main_core.Dom.replace(value.parentElement, this.#getValue());
			const label = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
			const title = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? '';
			for (const target of ['platform-icon', 'platform', 'platform-balance']) {
				const button = layout.querySelector(`[data-testid="intranet-vibe-balance-${target}"]`);
				const name = [`${label}: ${title}`, target === 'platform-balance' ? this.#formattedBalance : null, this.#balanceTooltip].filter(Boolean).join('. ');
				main_core.Dom.attr(button, 'aria-label', name);
			}
		}
		#getHelp(asIcon) {
			const label = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_HELP_ARIA') ?? '';
			return main_core.Tag.render`
			<button
				type="button"
				class="${asIcon ? 'license-widget-item-help' : 'license-widget-item-link-text'}"
				data-testid="intranet-vibe-balance-help"
				aria-label="${label}"
				onclick="${() => BX.Helper.show('redirect=detail&code=28506820')}"
			>
				${asIcon ? '' : label}
			</button>
		`;
		}
		#getPlatformButton(content, target) {
			const label = main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
			const accessibleLabel = [`${label}: ${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? ''}`, target === 'platform-balance' ? this.#formattedBalance : null, this.#balanceTooltip].filter(Boolean).join('. ');
			const button = main_core.Tag.render`
			<button
				type="button"
				class="license-widget-vibe-balance__platform-button"
				data-testid="intranet-vibe-balance-${target}"
				aria-label="${accessibleLabel}"
				onclick="${() => this.#openDashboard()}"
			>
				${content}
			</button>
		`;
			button.disabled = !vibecodeconnector_openPlatform.getPlatformUrl();
			return button;
		}
		#getAction() {
			if (this.#hasBalance() && this.#currentAction === 'none') {
				return null;
			}
			if (!this.#hasBalance() && !vibecodeconnector_openPlatform.getPlatformUrl()) {
				return null;
			}
			if (this.#hasBalance() && this.#currentAction === 'requested') {
				return this.#getRequestedStatus();
			}
			const label = this.#hasBalance() ? this.#getActionLabel(this.#currentAction) : main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
			this.#button = main_core.Tag.render`
			<button
				type="button"
				class="license-widget-item-btn license-widget-vibe-balance__button"
				data-testid="intranet-vibe-balance-action"
				aria-label="${label}"
				onclick="${() => this.#runAction()}"
			>
				${label}
			</button>
		`;
			return this.#button;
		}
		#getRequestedStatus() {
			return main_core.Tag.render`
			<span class="license-widget-vibe-balance__status" data-testid="intranet-vibe-balance-action">
				${this.#getActionLabel('requested')}
			</span>
		`;
		}
		#runAction() {
			if (this.#hasBalance()) {
				this.#action.run(this.#currentAction);
				return;
			}
			this.#openDashboard();
		}
		#openDashboard() {
			vibecodeconnector_openPlatform.openPlatform();
		}
		#getActionLabel(action) {
			const suffix = {
				purchase: 'PURCHASE',
				request: 'REQUEST',
				requested: 'REQUESTED'
			}[action];
			return main_core.Loc.getMessage(`INTRANET_LICENSE_WIDGET_VIBE_BALANCE_${suffix}`) ?? '';
		}
		#setWaiting(waiting) {
			if (this.#button) {
				main_core.Dom.attr(this.#button, 'aria-disabled', waiting ? 'true' : 'false');
				main_core.Dom.toggleClass(this.#button, '--waiting', waiting);
			}
		}
		#setAction(action) {
			this.#currentAction = action;
			if (this.#button) {
				if (action === 'requested') {
					const restoreFocus = document.activeElement === this.#button;
					const status = this.#getRequestedStatus();
					if (restoreFocus) {
						main_core.Dom.attr(status, 'tabindex', '-1');
					}
					main_core.Dom.replace(this.#button, status);
					this.#button = null;
					if (restoreFocus) {
						status.focus();
					}
					return;
				}
				this.#button.textContent = this.#getActionLabel(action);
				this.#button.disabled = true;
				main_core.Dom.attr(this.#button, 'aria-label', this.#getActionLabel(action));
			}
		}
		#showError(message) {
			ui_notification.Center.notify({
				content: main_core.Text.encode(message),
				position: ui_notification.Position.TOP_RIGHT,
				useAirDesign: true,
				announce: false
			});
		}
	}

	class MarketContent extends Content {
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: this.getOptions().isSmall ? '86px' : '55px'
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div data-id="${this.getLayoutId()}" class="license-widget-item license-widget-item--secondary ${this.getMainClass()}">
					<div class="license-widget-inner ${this.getOptions().isSmall ? '--column' : ''}">
						<div class="license-widget-content">
							${this.getIcon()}
							<div class="license-widget-item-content">
								${this.getTitle()}
								${this.getDescription()}
							</div>
						</div>
						${this.getButton()}
					</div>
				</div>
			`;
			});
		}
		getLayoutId() {
			return 'license-widget-block-market';
		}
		getTitle() {
			return this.cache.remember('title', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-name">
					<span>
						${this.getOptions().title}
					</span>
					${this.#getHelpIcon()}
				</div>
			`;
			});
		}
		#getHelpIcon() {
			if (this.getOptions().isPaid || this.getOptions().isDemo) {
				return main_core.Tag.render`
				<button
					type="button"
					class="license-widget-item-help"
					aria-label="${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_MARKET_HELP_BUTTON')}"
					onclick="${() => this.#showHelper()}"
				></button>
			`;
			}
			return '';
		}
		#showHelper() {
			ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code: this.getOptions().description.landingCode
			}).show();
		}
		getIcon() {
			return this.cache.remember('icon', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-icon license-widget-item-icon--mp" aria-hidden="true"/>
			`;
			});
		}
		getDescription() {
			return this.cache.remember('description', () => {
				if (this.getOptions().isPaid || this.getOptions().isDemo) {
					return this.getReminderMessage();
				}
				return this.getDescriptionLink();
			});
		}
		getMainClass() {
			if (this.getOptions().isExpired || this.getOptions().isAlmostExpired) {
				return '--market-expired';
			}
			if (this.getOptions().isPaid || this.getOptions().isDemo) {
				return '--market-active';
			}
			return '--market-default';
		}
		getReminderMessage() {
			return this.cache.remember('reminder-message', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-info">
					<span class="license-widget-item-info-text">
						${this.getOptions().messages.remainder}
					</span>
				</div>
			`;
			});
		}
		getDescriptionLink() {
			return this.cache.remember('description-link', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-link">
					<button type="button" class="license-widget-item-link-text" onclick="${() => this.#showHelper()}">
						${this.getOptions().description.text}
					</button>
				</div>
			`;
			});
		}
		getButton() {
			return this.cache.remember('button', () => {
				const onclick = () => {
					main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
				};
				return main_core.Tag.render`
				<a
					onclick="${onclick}"
					href="${this.getOptions().button.link}"
					class="license-widget-item-btn"
					target="_blank"
					rel="noopener noreferrer"
				>
					${this.getOptions().button.text}
				</a>
			`;
			});
		}
	}

	class AiLimitsContent extends Content {
		#widget = null;
		getLayout() {
			return this.cache.remember('layout', () => {
				const scope = this.getOptions().view.scope;
				const container = main_core.Tag.render`<div data-testid="ai-limits-${scope}-widget-row"></div>`;
				this.#widget = new vibecodeconnector_aiLimits.AiLimitsWidget(container, this.getOptions().view, {
					onHintVisibility: this.getOptions().onHintVisibility,
					onPersonalOpen: view => {
						const host = this.getOptions().host;
						this.#widget.openPersonalFromWidget(host.getBasePopup().getPopup(), host.getOptions().target, view, () => host.show());
					}
				});
				return container;
			});
		}
		getConfig() {
			return {
				html: this.getLayout(),
				padding: 0,
				attrs: {
					'data-vibecodeconnector-ai-limits-widget': this.getOptions().view.scope
				}
			};
		}
		show() {
			void this.#widget?.show();
		}
		close() {
			this.#widget?.close();
		}
		destroy() {
			this.#widget?.destroy();
		}
	}

	const baasWidgetMarker = Symbol('baas widget');
	class BaasContent extends MarketContent {
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: this.getOptions().isSmall ? '86px' : '55px'
			};
		}
		getTitle() {
			return this.cache.remember('title', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-name">
					<span>
						${this.getOptions().title}
					</span>
					${this.#getHelpIcon()}
				</div>
			`;
			});
		}
		#getHelpIcon() {
			if (this.getOptions().isActive) {
				return main_core.Tag.render`
				<button
					type="button"
					class="license-widget-item-help"
					aria-label="${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_BAAS_HELP_BUTTON')}"
					onclick="${() => this.#showHelper()}"
				></button>
			`;
			}
			return '';
		}
		#showHelper() {
			ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code: this.getOptions().description.landingCode
			}).show();
		}
		getDescription() {
			if (this.getOptions().isActive) {
				return this.getReminderMessage();
			}
			return this.getDescriptionLink();
		}
		getDescriptionLink() {
			return this.cache.remember('description-link', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-link">
					<button type="button" class="license-widget-item-link-text" onclick="${() => this.#showHelper()}">
						${this.getOptions().description.text}
					</button>
				</div>
			`;
			});
		}
		getReminderMessage() {
			return this.cache.remember('reminder-message', () => {
				const node = main_core.Tag.render`
				<button type="button" class="license-widget-item-link" onclick="${this.#showBaasWidget.bind(this)}">
					<span class="license-widget-item-link-text --active">
						${this.getOptions().messages.remainder}
					</span>
				</button>
			`;
				if (BX.PULL && main_core.Extension.getSettings('baas.store').pull) {
					BX.PULL.extendWatch(main_core.Extension.getSettings('baas.store').pull.channelName);
					main_core_events.EventEmitter.subscribe('onPullEvent-baas', event => {
						const [command, params] = event.getData();
						if (command === 'updateService' && params.purchaseCount) {
							node.querySelector('[data-bx-role="purchaseCount"]').innerText = params.purchaseCount;
						}
					});
				}
				return node;
			});
		}
		getLayoutId() {
			return 'license-widget-block-baas';
		}
		getButton() {
			return main_core.Tag.render`
			<button type="button" class="license-widget-item-btn" onclick="${this.#showBaasWidget.bind(this)}">
				${this.getOptions().button.text}
			</button>
		`;
		}
		#showBaasWidget() {
			main_core.Runtime.loadExtension(['baas.store']).then(exports => {
				const widget = exports.Widget.getInstance();
				if (!widget[baasWidgetMarker]) {
					widget.subscribe('onClickBack', () => {
						this.getOptions().licensePopup.show();
					});
				}
				widget.bind(this.getOptions().licensePopupTarget, exports.Analytics.CONTEXT_LICENSE_WIDGET).show();
				main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
			}).catch(error => {
				console.error(error);
			});
		}
		getIcon() {
			return this.cache.remember('icon', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-icon license-widget-item-icon--baas" aria-hidden="true"/>
			`;
			});
		}
		getMainClass() {
			if (this.getOptions().isActive) {
				return '--baas-active';
			}
			return '--baas-default';
		}
	}

	class ImplementationSectionContent extends Content {
		#card = null;
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Intranet.LicenseWidget.Content.ImplementationSection');
		}
		getConfig() {
			return {
				html: this.getLayout(),
				className: 'license-widget-section-with-box'
			};
		}
		getLayout() {
			return this.#getCard().getLayout();
		}
		updateProgress(options) {
			this.setOptions({
				...this.getOptions(),
				...options
			});
			this.#card?.updateProgress(this.getOptions().progress);
		}
		destroy() {
			this.#card?.destroy();
		}
		#getCard() {
			if (!this.#card) {
				this.#card = new intranet_licenseWidget_implementationSection.ImplementationSectionCard(this.getOptions());
				this.#card.subscribe('openChild', () => {
					main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
				});
			}
			return this.#card;
		}
	}

	class ConsultationContent extends Content {
		getConfig() {
			if (this.getOptions().isConnected) {
				return null;
			}
			return {
				html: this.getLayout(),
				withoutBackground: true
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				const button = main_core.Tag.render`
				<button
					type="button"
					data-id="license-widget-consultation-button"
					class="license-widget-footer-link"
				>
					${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_CONSULTATION')}
				</button>
			`;
				button.onclick = () => this.#showConsultationForm();
				return main_core.Tag.render`
				<div class="license-widget-item--footer">
					${button}
				</div>
			`;
			});
		}
		#showConsultationForm() {
			main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
			BX.UI.Feedback.PartnerForm.show({
				id: 'intranet-license-widget-consultation-form',
				source: 'intranet.license-widget.consultation-form'
			});
		}
	}

	class IntegratorContent extends Content {
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div data-id="license-widget-block-partner" class="license-widget-item license-widget-item--secondary">
					<div class="license-widget-inner">
						<div class="license-widget-content">
							${this.getIcon()}
							<div class="license-widget-item-content">
								${this.getTitle()}
								${this.getDescription()}
							</div>
						</div>
						${this.getButtons()}
					</div>
				</div>
			`;
			});
		}
		getConfig() {
			return {
				html: this.getLayout(),
				className: 'license-widget-section-with-box'
			};
		}
		getIcon() {
			return this.cache.remember('icon', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-icon license-widget-item-icon--b24-partner">
					${this.isConnected() && this.getPartnerLogo() !== '' ? main_core.Tag.safe`<img class="license-widget-item-icon-img" src="${this.getPartnerLogo()}" alt="">` : ''}
				</div>
			`;
			});
		}
		getTitle() {
			return this.cache.remember('title', () => {
				const isPartnerConnect = this.isConnected();
				return isPartnerConnect ? this.#getTitleWithIntegrator() : this.#getTitleWithoutPartner();
			});
		}
		#getTitleWithIntegrator() {
			const partnerName = this.getPartnerName() || this.getOptions().title || '';
			const partnerCardUrl = this.getPartnerCardUrl();
			if (partnerCardUrl === '') {
				return main_core.Tag.render`
				<div class="license-widget-item-name">
					<span class="license-widget-item-name__inner" title="${main_core.Text.encode(partnerName)}">
						${main_core.Text.encode(partnerName)}
					</span>
					${this.#getHelpIcon()}
				</div>
			`;
			}
			return main_core.Tag.render`
			<div class="license-widget-item-name-controls">
				<a
					class="license-widget-item-name --link"
					href="${partnerCardUrl}"
					target="_blank"
					rel="noopener noreferrer"
				>
					<span class="license-widget-item-name__inner" title="${main_core.Text.encode(partnerName)}">
						${main_core.Text.encode(partnerName)}
					</span>
					<span class="license-widget-item-chevron-right" aria-hidden="true">
						<span class="ui-icon-set --chevron-right"></span>
					</span>
				</a>
				${this.#getHelpIcon()}
			</div>
		`;
		}
		#getTitleWithoutPartner() {
			return main_core.Tag.render`
			<div class="license-widget-item-name">
				<span>${this.getOptions().title}</span>
				${this.#getHelpIcon()}
			</div>
		`;
		}
		#getHelpIcon() {
			const showHelper = event => {
				event.stopPropagation();
				BX.Helper.show('redirect=detail&code=25822439');
			};
			return main_core.Tag.render`
			<button
				type="button"
				class="license-widget-item-help"
				data-testid="license-widget-integrator-help-btn"
				aria-label="${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_HELP_BUTTON')}"
				onclick="${showHelper}"
			></button>
		`;
		}
		getDescription() {
			return this.cache.remember('description', () => {
				return main_core.Tag.render`
				<div class="license-widget-option-text --flex">
					${this.getOptions().description}
				</div>
			`;
			});
		}
		getButtons() {
			return this.cache.remember('button', () => {
				return this.isConnected() ? this.#renderButtonsWithConnectedPartner() : this.#renderButtonsWithoutPartner();
			});
		}
		#renderButtonsWithConnectedPartner() {
			const buttonConnect = main_core.Tag.render`
			<button type="button" class="license-widget-item-btn">
				${this.getButtonTitle('connect')}
			</button>
		`;
			main_core.Event.bind(buttonConnect, 'click', async () => {
				this.#closeBasePopup();
				const params = this.getOptions().connectPartnerFormParams ?? {};
				if (BX?.Intranet?.Bitrix24?.PartnerForm?.showConnectForm) {
					await BX.Intranet.Bitrix24.PartnerForm.showConnectForm(params);
				} else {
					this.showInfoHelper('info_implementation_request');
				}
			});
			const buttonContainer = main_core.Tag.render`
			<div class="license-widget-item-btn-container">
				${buttonConnect}
			</div>
		`;
			if (this.isCurrentUserAdmin()) {
				const buttonMore = main_core.Tag.render`
				<button
					type="button"
					class="license-widget-item-btn --partner-more"
					aria-label="${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_MORE_BUTTON')}"
					aria-haspopup="menu"
					aria-expanded="false"
				>
					<span class="ui-icon-set --more-m" aria-hidden="true"></span>
				</button>
			`;
				const menu = this.getMoreMenu(buttonMore);
				menu.subscribe('onShow', () => {
					buttonMore.setAttribute('aria-expanded', 'true');
				});
				menu.subscribe('onClose', () => {
					buttonMore.setAttribute('aria-expanded', 'false');
				});
				main_core.Event.bind(buttonMore, 'click', () => {
					menu.show();
				});
				main_core.Dom.append(buttonMore, buttonContainer);
			}
			return buttonContainer;
		}
		#renderButtonsWithoutPartner() {
			const button = main_core.Tag.render`
			<button type="button" class="license-widget-item-btn">
				${this.getButtonTitle('choose')}
			</button>
		`;
			main_core.Event.bind(button, 'click', () => {
				this.showInfoHelper('info_implementation_request');
			});
			return main_core.Tag.render`
			<div class="license-widget-item-btn-container">
				${button}
			</div>
		`;
		}
		getMoreMenu(bindElement) {
			return this.cache.remember('partner_menu', () => {
				const menu = new main_popup.Menu({
					bindElement,
					cacheable: true,
					focusTrap: {
						initialFocus: 'container',
						restoreFocus: () => bindElement
					},
					items: [{
						text: this.getButtonTitle('feedback'),
						onclick: () => {
							menu.close();
							this.showFeedbackForm();
						}
					}, {
						text: this.getButtonTitle('discontinue'),
						onclick: () => {
							menu.close();
							new intranet_partnerDiscontinue.PartnerDiscontinue().getPopup({
								onConfirm: () => {
									this.#showDiscontinueFeedbackForm();
								}
							}).show();
						}
					}]
				});
				return menu;
			});
		}
		showFeedbackForm() {
			const presets = this.getOptions().feedbackFormPresets ?? {};
			if (!main_core.Type.isObject(presets) || main_core.Type.isArray(presets)) {
				return;
			}
			BX.UI.Feedback.PartnerForm.showFeedback({
				id: 'partner-feedback',
				presets,
				title: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_FEEDBACK_TITLE')
			});
		}
		showInfoHelper(articleCode) {
			if (BX?.UI?.InfoHelper) {
				BX.UI.InfoHelper.show(articleCode);
				return;
			}
			if (BX?.Helper) {
				BX.Helper.show(`redirect=detail&code=${articleCode}`);
			}
		}
		getButtonTitle(type) {
			const buttons = this.getOptions().buttons ?? {};
			switch (type) {
				case 'connect':
					return buttons?.connect?.title;
				case 'choose':
					return buttons?.choose?.title;
				case 'feedback':
					return buttons?.menu?.feedback?.title;
				case 'discontinue':
					return buttons?.menu?.discontinue?.title;
				default:
					return '';
			}
		}
		isConnected() {
			return Boolean(this.getOptions().isConnected ?? this.getOptions().isPartnerConnect);
		}
		getPartnerName() {
			return this.getOptions().integratorName ?? this.getOptions().partnerName ?? '';
		}
		getPartnerCardUrl() {
			return this.getOptions().integratorCardUrl ?? this.getOptions().partnerCardUrl ?? '';
		}
		getPartnerLogo() {
			return this.getOptions().integratorLogo ?? this.getOptions().partnerLogo ?? '';
		}
		isCurrentUserAdmin() {
			return this.getOptions().isCurrentUserAdmin === true;
		}
		#closeBasePopup() {
			main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
		}
		#showDiscontinueFeedbackForm() {
			const presets = this.getOptions().feedbackFormPresets ?? {};
			if (!main_core.Type.isObject(presets) || main_core.Type.isArray(presets)) {
				return;
			}
			BX.UI.Feedback.PartnerForm.showRefusal({
				id: 'partner-refusal',
				presets,
				title: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_FEEDBACK_TITLE')
			});
			main_core.Event.bind(top, 'b24:form:send:success', event => {
				const rawFormId = event?.detail?.object?.identification?.id;
				if (main_core.Type.isNil(rawFormId)) {
					return;
				}
				const formId = String(rawFormId);
				const refusalIds = this.#getRefusalFormIds();
				if (refusalIds.length === 0 || refusalIds.includes(formId)) {
					main_core.ajax.runAction('intranet.v2.Partner.Relation.delete', {}).then(() => {
						this.#showSuccessDiscontinuePopup();
					}).catch(error => {
						BX.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_SUCCESS_DISCONTINUE_POPUP_ERROR')
						});
						top.console.error(error);
					});
				}
			}, {
				once: true
			});
		}
		#getRefusalFormIds() {
			const forms = main_core.Extension.getSettings('ui.feedback.partnerform')?.get('partnerRefusalForms');
			if (!Array.isArray(forms)) {
				return [];
			}
			return forms.map(item => item?.id).filter(id => main_core.Type.isNumber(id) || main_core.Type.isStringFilled(id)).map(String);
		}
		#showSuccessDiscontinuePopup() {
			const isSliderOpen = top.BX.SidePanel?.Instance?.getOpenSliders && main_core.Type.isFunction(top.BX.SidePanel.Instance.getOpenSliders) ? top.BX.SidePanel.Instance.getOpenSliders().length > 0 : false;
			if (isSliderOpen) {
				top.BX.Event.EventEmitter.subscribeOnce('SidePanel.Slider:onCloseComplete', () => {
					this.#getSuccessDiscontinuePopup().show();
				});
			} else {
				this.#getSuccessDiscontinuePopup().show();
			}
		}
		#getSuccessDiscontinuePopup() {
			return this.cache.remember('success-discontinue-popup', () => {
				const popup = new main_popup.Popup({
					useAirDesign: true,
					content: this.#getSuccessDiscontinuePopupContent(),
					closeIcon: true,
					cacheable: true,
					className: 'license-widget-partner-success-discontinue-popup',
					width: 590,
					overlay: {
						opacity: 100,
						backgroundColor: 'rgba(0, 32, 78, 0.46)'
					},
					buttons: [new ui_buttons.Button({
						text: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_SUCCESS_DISCONTINUE_POPUP_CHOOSE_NEW_BTN'),
						useAirDesign: true,
						style: ui_buttons.AirButtonStyle.FILLED,
						className: 'license-widget-partner-success-discontinue-popup-choose-new-btn',
						onclick: () => {
							popup.close();
							this.showInfoHelper('info_implementation_request');
							top.BX.Event.EventEmitter.subscribeOnce('SidePanel.Slider:onCloseComplete', () => {
								location.reload();
							});
						}
					}), new ui_buttons.Button({
						text: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_SUCCESS_DISCONTINUE_POPUP_CLOSE_BTN'),
						useAirDesign: true,
						style: ui_buttons.AirButtonStyle.OUTLINE,
						onclick: () => {
							popup.close();
							location.reload();
						}
					})]
				});
				return popup;
			});
		}
		#getSuccessDiscontinuePopupContent() {
			return main_core.Tag.render`
			<div class="license-widget-partner-success-discontinue-popup-content">
				<div class="license-widget-partner-success-discontinue-popup-content-text-wrapper">
					<div class="license-widget-partner-success-discontinue-popup-content-title">
						${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_SUCCESS_DISCONTINUE_POPUP_TITLE')}
					</div>
					<div class="license-widget-partner-success-discontinue-popup-content-description">
						${main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_PARTNER_SUCCESS_DISCONTINUE_POPUP_DESC')}
					</div>
				</div>
				<div class="license-widget-partner-success-discontinue-popup-content-image">
				</div>
			</div>
		`;
		}
	}

	class AdminRestrictedPopup {
		static #popup = null;
		static show(bindElement) {
			if (this.#popup) {
				this.#popup.setBindElement(bindElement);
				this.#popup.show();
			} else {
				this.#popup = new main_popup.Popup({
					content: main_core.Loc.getMessage('INTRANET_LICENSE_WIDGET_ADMIN_RIGHTS_RESTRICTED'),
					bindElement,
					angle: true,
					offsetTop: 0,
					offsetLeft: 40,
					closeIcon: false,
					autoHide: true,
					darkMode: true,
					overlay: false,
					closeByEsc: true,
					width: 300
				});
				this.#popup.show();
			}
		}
	}

	class LicenseContent extends Content {
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Bitrix24.LicenseWidget.Content.License');
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<div data-id="license-widget-block-tariff"
					class="license-widget-item license-widget-item--main ${this.getOptions().isExpired || this.getOptions().isAlmostExpired ? 'license-widget-item--expired' : ''}"
				>
					<div class="license-widget-inner ${this.getOptions().isDemo ? '--demo' : ''}">
						<div class="license-widget-content">
							${this.getMainIcon()}
							<div class="license-widget-item-content">
								<div class="license-widget-item-name">
									<span>${this.getOptions().name}</span>
								</div>
								${this.getOptions().isExpired ? this.getExpiredMessage() : this.getRemainderMessage()}
								${this.getOptions().isExpired && this.getOptions().isAlmostBlocked ? this.getBlockMessage() : ''}
								${this.getOptions().isAlmostBlocked ? '' : this.getLink()}
							</div>
						</div>
						${this.getOptions().button.isAvailable ? this.getButton() : ''}
					</div>
				</div>
			`;
			});
		}
		getMainIcon() {
			const icon = main_core.Tag.render`
			<div class="license-widget-item-icon" aria-hidden="true"/>
		`;
			if (this.getOptions().isAlmostExpired) {
				main_core.Dom.addClass(icon, 'license-widget-item-icon--low');
			} else if (this.getOptions().isExpired) {
				main_core.Dom.addClass(icon, 'license-widget-item-icon--expired');
			} else if (this.getOptions().isDemo) {
				main_core.Dom.addClass(icon, 'license-widget-item-icon--demo');
			} else {
				main_core.Dom.addClass(icon, 'license-widget-item-icon--pro');
			}
			return icon;
		}
		getButton() {
			const className = `license-widget-item-btn ${this.getOptions().isDemo && !this.getOptions().isAlmostExpired && !this.getOptions().isExpired ? 'license-widget-item-btn--green' : ''}`;
			if (this.getOptions().button.isAdminRestricted) {
				const onclick = event => {
					AdminRestrictedPopup.show(event.currentTarget);
				};
				return main_core.Tag.render`
				<button type="button" onclick="${onclick}" class="${className}">
					${this.getOptions().button.text}
				</button>
			`;
			}
			if (this.getOptions().button.type === 'POST') {
				return main_core.Tag.render`
				<form
					id="renew-license-form"
					class="license-widget-item-form"
					action="${this.getOptions().button.link}"
					method="post"
					target="_blank"
				>
					<input type="hidden" name="license_key" value="${this.getOptions().button.hashKey}">
					<button type="submit" class="${className}">
						${this.getOptions().button.text}
					</button>
				</form>
			`;
			}
			return main_core.Tag.render`
			<a
				href="${this.getOptions().button.link}"
				target="_blank"
				rel="noopener noreferrer"
				class="${className}"
			>
				${this.getOptions().button.text}
			</a>
		`;
		}
		getExpiredMessage() {
			return this.cache.remember('expired-message', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-expired-message">
					<span class="license-widget-item-info-text">
						${this.getOptions().messages.expired}
					</span>
				</div>
			`;
			});
		}
		getBlockMessage() {
			return this.cache.remember('block-message', () => {
				return main_core.Tag.render`
				<div class="license-widget-item-expired-message --scanner-info">
					<span class="license-widget-item-info-text">
						${this.getOptions().messages.block}
					</span>
				</div>
			`;
			});
		}
		getRemainderMessage() {
			return this.cache.remember('block-message', () => {
				if (this.getOptions().isExpired || this.getOptions().isAlmostExpired) {
					return main_core.Tag.render`
					<div class="license-widget-item-expired-message --scanner-info">
						<span class="license-widget-item-info-text">
							${this.getOptions().messages.remainder}
						</span>
					</div>
				`;
				}
				return main_core.Tag.render`
				<div class="license-widget-item-info">
					<span class="license-widget-item-info-text">
						${this.getOptions().messages.remainder}
					</span>
				</div>
			`;
			});
		}
		getLink() {
			if (this.getOptions().more.isAdminRestricted) {
				const onclick = event => {
					AdminRestrictedPopup.show(event.currentTarget);
				};
				return main_core.Tag.render`
				<button type="button" onclick="${onclick}" class="license-widget-item-link-text">
					${this.getOptions().more.text}
				</button>
			`;
			}
			return main_core.Tag.render`
			<a
				href="${this.getOptions().more.link}"
				class="license-widget-item-link-text"
				target="_blank"
				rel="noopener noreferrer"
			>
				${this.getOptions().more.text}
			</a>
		`;
		}
	}

	class PartnerContent extends Content {
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Bitrix24.LicenseWidget.Content.Orders');
		}
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '50px'
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				if (this.getOptions().landingCode) {
					const onclick = () => {
						ui_infoHelper.FeaturePromotersRegistry.getPromoter({
							code: this.getOptions().landingCode
						}).show();
					};
					return main_core.Tag.render`
					<button
						type="button"
						data-id="license-widget-block-orders"
						onclick="${onclick}"
						class="license-widget-item license-widget-item--secondary --pointer"
					>
						${this.#getLayoutContent()}
					</button>
				`;
				}
				return main_core.Tag.render`
				<a
					href="${this.getOptions().link}"
					target="_blank"
					rel="noopener noreferrer"
					data-id="license-widget-block-orders"
					class="license-widget-item license-widget-item--secondary --pointer"
				>
					${this.#getLayoutContent()}
				</a>
			`;
			});
		}
		#getLayoutContent() {
			return main_core.Tag.render`
			<span class="license-widget-inner">
				<span class="license-widget-content">
					<span class="license-widget-item-icon license-widget-item-icon--partner" aria-hidden="true"></span>
					<span class="license-widget-item-content">
						${this.getTitle()}
					</span>
				</span>
				<span class="license-widget-item-icon__arrow-right ui-icon-set --arrow-right" aria-hidden="true"></span>
			</span>
		`;
		}
		getTitle() {
			return this.cache.remember('title', () => {
				return main_core.Tag.render`
				<span class="license-widget-item-name">
					<span>
						${this.getOptions().title}
					</span>
				</span>
			`;
			});
		}
	}

	class PurchaseHistoryContent extends Content {
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Bitrix24.LicenseWidget.Content.Orders');
		}
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '50px'
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<form
					id="form-purchase-history"
					class="license-widget-item-form --purchase-history"
					action="${this.getOptions().link}"
					method="post"
					target="_blank"
				>
					<input type="hidden" name="license_key" value="${this.getOptions().hashKey}">
					<button
						type="submit"
						data-id="license-widget-block-orders"
						class="license-widget-item license-widget-item--secondary --pointer"
					>
						<span class="license-widget-inner">
							<span class="license-widget-content">
								<span class="license-widget-item-icon license-widget-item-icon--order" aria-hidden="true"></span>
								<span class="license-widget-item-content">
									${this.getTitle()}
								</span>
							</span>
							<span class="license-widget-item-icon__arrow-right ui-icon-set --arrow-right" aria-hidden="true"></span>
						</span>
					</button>
				</form>
			`;
			});
		}
		getTitle() {
			return this.cache.remember('title', () => {
				return main_core.Tag.render`
				<span class="license-widget-item-name">
					<span>
						${this.getOptions().text}
					</span>
				</span>
			`;
			});
		}
	}

	class TelephonyContent extends Content {
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Bitrix24.LicenseWidget.Content.Telephony');
		}
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '43px',
				sizeLoader: 30
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				return main_core.Tag.render`
				<a
					href="${this.getOptions().link}"
					data-id="license-widget-block-telephony"
					class="license-widget-item license-widget-item--secondary --pointer"
				>
					<span class="license-widget-inner">
						<span class="license-widget-content">
							<span
								class="license-widget-item-icon ${this.getOptions().isActive ? 'license-widget-item-icon--tel-active' : 'license-widget-item-icon--tel'}"
								aria-hidden="true"
							></span>
							<span class="license-widget-item-content">
								<span class="license-widget-item-name">
									${this.getOptions().title}
								</span>
							</span>
						</span>
						<span class="license-widget-item-icon__arrow-right ui-icon-set --arrow-right" aria-hidden="true"></span>
					</span>
				</a>
			`;
			});
		}
	}

	class UpdatesContent extends Content {
		getConfig() {
			return {
				html: this.getLayout(),
				minHeight: '43px',
				sizeLoader: 30
			};
		}
		getLayout() {
			return this.cache.remember('layout', () => {
				if (this.getOptions().isAdminRestricted) {
					const onclick = event => {
						AdminRestrictedPopup.show(event.currentTarget);
					};
					return main_core.Tag.render`
					<button
						type="button"
						onclick="${onclick}"
						data-id="license-widget-block-whatsnew"
						class="license-widget-item license-widget-item--secondary --pointer"
					>
						${this.#getLayoutContent()}
					</button>
				`;
				}
				return main_core.Tag.render`
				<a
					href="${this.getOptions().link}"
					target="_blank"
					rel="noopener noreferrer"
					data-id="license-widget-block-whatsnew"
					class="license-widget-item license-widget-item--secondary --pointer"
				>
					${this.#getLayoutContent()}
				</a>
			`;
			});
		}
		#getLayoutContent() {
			return main_core.Tag.render`
			<span class="license-widget-inner">
				<span class="license-widget-content">
					${this.getMainIcon()}
					<span class="license-widget-item-content">
						${this.getTitle()}
					</span>
				</span>
				<span class="license-widget-item-icon__arrow-right ui-icon-set --arrow-right" aria-hidden="true"></span>
			</span>
		`;
		}
		getMainIcon() {
			return this.cache.remember('main-icon', () => {
				return main_core.Tag.render`
				<span class="license-widget-item-icon license-widget-item-icon--updates" aria-hidden="true"></span>
			`;
			});
		}
		getTitle() {
			return this.cache.remember('title', () => {
				return main_core.Tag.render`
				<span class="license-widget-item-name">
					<span>
						${this.getOptions().title}
					</span>
				</span>
			`;
			});
		}
	}

	class Popup extends main_core_events.EventEmitter {
		#cache = new main_core.Cache.MemoryCache();
		constructor(options) {
			super();
			this.setOptions(options);
			this.setEventNamespace('BX.Intranet.LicenseWidget.Popup');
			this.setEventHandlers();
		}
		setOptions(options) {
			this.#cache.set('options', options);
		}
		getOptions() {
			return this.#cache.get('options', {});
		}
		updateImplementationSection(implementationSection) {
			this.setOptions({
				...this.getOptions(),
				content: {
					...this.getOptions().content,
					implementationSection
				}
			});
			const implementationSectionContent = this.#cache.get('implementation-section-content', null);
			implementationSectionContent?.updateProgress(implementationSection);
		}
		show() {
			this.getBasePopup().show();
			this.#cache.get('ai-limits-content')?.show();
			this.#cache.get('personal-ai-limits')?.show();
			this.emit('show');
		}
		close() {
			this.getBasePopup().close();
		}
		getBasePopup() {
			return this.#cache.remember('popup', () => {
				this.emit('init');
				const popup = new ui_popupcomponentsmaker.PopupComponentsMaker({
					target: this.getOptions().target,
					width: 374,
					content: this.#getContent(),
					popupLoader: this.getOptions().loader
				});
				popup.getPopup().subscribe('onAfterClose', () => {
					this.#cache.get('ai-limits-content')?.close();
					this.#cache.get('personal-ai-limits')?.close();
					this.emit('close');
				});
				popup.getPopup().subscribe('onDestroy', () => {
					this.#cache.get('ai-limits-content')?.destroy();
					this.#cache.get('personal-ai-limits')?.destroy();
					this.emit('destroy');
				});
				return popup;
			});
		}
		#getContent() {
			return this.#cache.remember('content', () => {
				const content = [];
				if (this.getOptions().content.license.isAvailable) {
					content.push(this.#getLicenseContent().getConfig());
				}
				const rows = [];
				const company = this.#getAiLimitsContent();
				if (this.getOptions().content.market.isAvailable) {
					const market = this.#getMarketContent(false).getConfig();
					if (company) {
						rows.push({
							...market,
							minHeight: '48px'
						});
					} else {
						content.push(market);
					}
				}
				if (company) {
					rows.push(company.getConfig());
				}
				if (isVibeBalanceVisible(this.getOptions().content.vibeBalance)) {
					rows.push(this.#getVibeBalanceContent().getConfig());
				}
				const cowork = this.getOptions().content.cowork;
				const personal = cowork?.personalAiLimits;
				if (personal?.scope === 'personal' && personal.ui?.eligible === true) {
					const limits = new AiLimitsContent({
						view: personal,
						host: this
					});
					this.#cache.set('personal-ai-limits', limits);
					rows.push(vibecodeconnector_coworkAdmin.createCoworkSubscriptionRow(limits.getConfig(), cowork.isAdminAvailable));
				} else if (cowork?.isAdminAvailable) {
					rows.push({
						html: vibecodeconnector_coworkAdmin.createCoworkAdminLink(),
						padding: 0
					});
				}
				if (rows.length > 0) {
					content.push({
						html: rows.map(row => ({
							...row,
							withoutBackground: true
						})),
						className: 'intranet-license-widget-subscription-group',
						attrs: {
							'data-testid': 'license-widget-subscription-group'
						}
					});
				}
				if (this.getOptions().content.baas.isAvailable) {
					content.push(this.#getBaasContent(false).getConfig());
				}
				if (this.getOptions().content.implementationSection?.isAvailable) {
					content.push(this.#getImplementationSectionContent().getConfig());
				}
				if (this.getOptions().content.integrator?.isAvailable) {
					content.push(this.#getIntegratorContent(false).getConfig());
				}
				content.push(this.#getPurchaseHistoryContent().getConfig());
				if (this.getOptions().content.telephony.isAvailable) {
					content.push({
						html: [this.#getTelephonyContent().getConfig(), this.#getUpdatesContent().getConfig()]
					});
				} else {
					content.push(this.#getUpdatesContent().getConfig());
				}
				if (this.getOptions().content.partner.isAvailable && !this.getOptions().content.integrator?.isAvailable) {
					content.push(this.#getPartnerContent().getConfig());
				}
				const consultationContent = this.#getConsultationContent().getConfig();
				if (consultationContent) {
					content.push(consultationContent);
				}
				return content;
			});
		}
		#getAiLimitsContent() {
			return this.#cache.remember('ai-limits-content', () => {
				const view = this.getOptions().content.aiLimits;
				if (view?.scope !== 'company' || view.ui?.eligible !== true) {
					return null;
				}
				return new AiLimitsContent({
					view,
					onHintVisibility: (shown, sliderOpening) => {
						this.getBasePopup().getPopup().setAutoHide(!shown && !sliderOpening && !main_sidepanel.SidePanel.Instance.isOpen());
					}
				});
			});
		}
		#getLicenseContent() {
			return this.#cache.remember('license-content', () => {
				return new LicenseContent({
					...this.getOptions().content.license
				});
			});
		}
		#getMarketContent(small) {
			return this.#cache.remember('market-content', () => {
				return new MarketContent({
					...this.getOptions().content.market,
					isSmall: small
				});
			});
		}
		#getVibeBalanceContent() {
			return this.#cache.remember('vibe-balance-content', () => {
				return new VibeBalanceContent(this.getOptions().content.vibeBalance);
			});
		}
		#getBaasContent(small) {
			return this.#cache.remember('baas-content', () => {
				return new BaasContent({
					...this.getOptions().content.baas,
					licensePopupTarget: this.getOptions().target,
					licensePopup: this,
					isAdmin: this.getOptions().isAdmin,
					isSmall: small
				});
			});
		}
		#getIntegratorContent(small) {
			return this.#cache.remember('integrator-content', () => {
				return new IntegratorContent({
					...this.getOptions().content.integrator
				});
			});
		}
		#getImplementationSectionContent() {
			return this.#cache.remember('implementation-section-content', () => {
				return new ImplementationSectionContent({
					...this.getOptions().content.implementationSection
				});
			});
		}
		#getPurchaseHistoryContent() {
			return this.#cache.remember('purchase-history-content', () => {
				return new PurchaseHistoryContent({
					...this.getOptions().content['purchase-history']
				});
			});
		}
		#getTelephonyContent() {
			return this.#cache.remember('telephony-content', () => {
				return new TelephonyContent({
					...this.getOptions().content.telephony
				});
			});
		}
		#getUpdatesContent() {
			return this.#cache.remember('updates-content', () => {
				return new UpdatesContent({
					...this.getOptions().content.updates
				});
			});
		}
		#getPartnerContent() {
			return this.#cache.remember('partner-content', () => {
				return new PartnerContent({
					...this.getOptions().content.partner
				});
			});
		}
		#getConsultationContent() {
			return this.#cache.remember('consultation-content', () => {
				return new ConsultationContent({
					...this.getOptions().content.integrator
				});
			});
		}
		setEventHandlers() {
			let openSliders = 0;
			const close = () => {
				this.close();
			};
			const keepOpenForSlider = () => {
				const popup = this.getBasePopup().getPopup();
				if (popup.isShown()) {
					openSliders++;
					popup.setAutoHide(false);
					popup.setClosingByEsc(false);
				}
			};
			const restoreAutoHide = () => {
				if (openSliders === 0) {
					return;
				}
				openSliders--;
				if (openSliders === 0) {
					setTimeout(() => {
						if (openSliders === 0) {
							const popup = this.getBasePopup().getPopup();
							popup.setAutoHide(true);
							popup.setClosingByEsc(true);
						}
					}, 0);
				}
			};
			this.subscribe('init', () => {
				main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onOpenStart', keepOpenForSlider);
				main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onCloseComplete', restoreAutoHide);
				main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild', close);
			});
			this.subscribe('destroy', () => {
				main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onOpenStart', keepOpenForSlider);
				main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onCloseComplete', restoreAutoHide);
				main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild', close);
			});
		}
	}

	class LicenseWidget {
		#cache = new main_core.Cache.MemoryCache();
		static #instance;
		constructor() {
			main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.ImplementationSection:stateChanged', event => {
				const implementationSection = event.getData()?.implementationSection;
				if (main_core.Type.isPlainObject(implementationSection)) {
					this.#updateImplementationSection(implementationSection);
				}
			});
		}
		static getInstance() {
			if (!this.#instance) {
				this.#instance = new this();
			}
			return this.#instance;
		}
		show() {
			this.#getPopup().show();
		}
		setOptions(options) {
			this.#cache.set('options', options);
			return this;
		}
		getOptions() {
			return this.#cache.get('options', {});
		}
		#updateImplementationSection(implementationSection) {
			const options = this.getOptions();
			const implementationSectionOptions = {
				...options.data?.implementationSection,
				...implementationSection
			};
			this.#cache.set('options', {
				...options,
				data: {
					...options.data,
					implementationSection: implementationSectionOptions
				}
			});
			const popup = this.#cache.get('popup', null);
			popup?.updateImplementationSection(implementationSectionOptions);
		}
		#getPopup() {
			return this.#cache.remember('popup', () => {
				return new Popup({
					target: this.getOptions().buttonWrapper,
					loader: this.getOptions().loader,
					content: {
						...this.getOptions().data
					}
				});
			});
		}
	}
	function renderLicenseBilling(options) {
		const content = [];
		if (options.market?.isAvailable === true) {
			content.push(new MarketContent({
				...options.market,
				isSmall: false
			}).getLayout());
		}
		if (isVibeBalanceVisible(options.vibeBalance)) {
			content.push(new VibeBalanceContent(options.vibeBalance).getLayout());
		}
		return main_core.Tag.render`<div>${content}</div>`;
	}

	exports.LicenseWidget = LicenseWidget;
	exports.renderLicenseBilling = renderLicenseBilling;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.UI.Notification, BX.Main, BX.Vibecodeconnector, BX.Intranet, BX.UI.System.Tooltip, window, window, BX.Event, BX.UI.Accessibility, BX.UI, BX.UI, BX.SidePanel, BX.Vibecodeconnector, BX.Vibecodeconnector, BX.Intranet.LicenseWidgetImplementationSection, BX.UI.Feedback, BX.Main, BX.UI, BX, BX.Intranet);
//# sourceMappingURL=license-widget.bundle.js.map
