/* eslint-disable */
this.BX = this.BX || {};
this.BX.HumanResources = this.BX.HumanResources || {};
(function (exports, main_core, ui_sidepanel_layout, humanresources_hcmlink_companyConnectPage, ui_buttons, ui_iconSet_api_core, ui_system_menu, ui_iconSet_outline, main_popup, ui_a11y, ui_system_dialog, ui_system_typography, humanresources_hcmlink_api, ui_notification) {
	'use strict';

	const TILE_MENU_ROLE = 'hr-hcmlink-company-tile-menu';
	const TILE_MENU_SELECTOR = `[data-role="${TILE_MENU_ROLE}"]`;

	// Menu popup id is per tile: a shared id would duplicate in the document and break PopupManager
	// lookups and aria links.
	const POPUP_ID_PREFIX = 'hr-hcmlink-company-tile-menu-';
	class CompanyTileMenu {
		#options;
		#button = null;
		#menu = null;
		constructor(options) {
			this.#options = options;
		}

		// The tile owns the menu: a popup left behind keeps the whole manager alive through its handlers.
		destroy() {
			this.#menu?.destroy();
			this.#menu = null;
		}
		render() {
			return main_core.Tag.render`
			<div
				class="hr-hcmlink-company-tile-menu"
				data-role="${TILE_MENU_ROLE}"
				data-testid="hcmlink-company-tile-menu"
			>
				${this.#getButton().render()}
			</div>
		`;
		}
		#getButton() {
			this.#button ??= new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				size: ui_buttons.ButtonSize.SMALL,
				icon: ui_iconSet_api_core.Outline.MORE_VERTICAL_M,
				props: {
					'data-testid': 'hcmlink-company-tile-menu-btn',
					'aria-label': main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TILE_MENU_ARIA_LABEL'),
					// ui.system.menu stamps the same pair on the trigger on the first open; the initial
					// values are here so the button is described before the menu has ever been shown.
					'aria-haspopup': 'menu',
					'aria-expanded': 'false'
				},
				onclick: this.#handleButtonClick
			});
			return this.#button;
		}
		#handleButtonClick = () => {
			this.#getMenu().show(this.#getButton().getContainer());
		};
		#getMenu() {
			this.#menu ??= new ui_system_menu.Menu({
				id: `${POPUP_ID_PREFIX}${this.#options.companyId}`,
				ariaLabel: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TILE_MENU_ARIA_LABEL'),
				// Focuses the first tabbable node. The 'first-tabbable' keyword does not work here:
				// FocusTrap matches any string as a CSS selector before it reaches the keyword branch.
				focusTrap: {
					initialFocus: true
				},
				items: [{
					title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_MENU_ITEM'),
					design: ui_system_menu.MenuItemDesign.Alert,
					icon: ui_iconSet_api_core.Outline.UNLINK,
					onClick: this.#handleDisconnectClick
				}]
			});
			return this.#menu;
		}
		#handleDisconnectClick = () => {
			this.#options.onSelect?.(this.#options.companyId, this.#options.companyTitle, this.#getButton().getContainer());
		};
	}

	const DIALOG_WIDTH = 470;
	class DisconnectDialog {
		#options;
		#dialog;
		#content;
		#confirmButton;
		#cancelButton;
		#popup = null;
		#closeButton = null;
		#focusTrap = null;
		#isConfirmed = false;
		static show(options) {
			const instance = new DisconnectDialog(options);
			instance.#dialog.show();
			return instance;
		}
		constructor(options) {
			this.#options = options;
			this.#content = this.#renderContent();
			this.#confirmButton = this.#createConfirmButton();
			this.#cancelButton = this.#createCancelButton();
			this.#dialog = this.#createDialog();
		}
		#renderContent() {
			// The id links the popup container to its description; a random suffix keeps two live dialogs apart.
			const content = main_core.Tag.render`
			<div
				class="hr-hcmlink-disconnect-dialog"
				id="hr-hcmlink-disconnect-dialog-text-${main_core.Text.getRandom().toLowerCase()}"
				data-testid="hcmlink-disconnect-dialog-content"
			></div>
		`;
			main_core.Dom.append(ui_system_typography.Text.render(main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TEXT', {
				'#COMPANY_NAME#': this.#options.companyTitle
			}), {
				size: 'md',
				tag: 'p'
			}), content);
			return content;
		}
		#createConfirmButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CONFIRM'),
				useAirDesign: true,
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED_ALERT,
				props: {
					'data-testid': 'hcmlink-disconnect-dialog-confirm-btn'
				},
				onclick: this.#handleConfirm
			});
		}
		#createCancelButton() {
			return new ui_buttons.CancelButton({
				// The preset substitutes its own text when the option is omitted.
				text: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CANCEL'),
				useAirDesign: true,
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				props: {
					'data-testid': 'hcmlink-disconnect-dialog-cancel-btn'
				},
				onclick: () => this.#dialog.hide()
			});
		}
		#createDialog() {
			return new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE'),
				content: this.#content,
				width: DIALOG_WIDTH,
				hasOverlay: true,
				// Every way out is listed here on purpose: all of them are shut once the request is sent.
				hasCloseButton: true,
				closeByEsc: true,
				closeByClickOutside: true,
				centerButtons: [this.#confirmButton, this.#cancelButton],
				events: {
					onAfterShow: this.#handleAfterShow,
					onHide: this.#handleHide,
					onAfterHide: this.#handleAfterHide
				}
			});
		}
		#handleConfirm = async () => {
			if (this.#isConfirmed) {
				return;
			}
			this.#isConfirmed = true;
			this.#confirmButton.setState(ui_buttons.ButtonState.WAITING);
			this.#lockExits();
			try {
				await this.#options.onConfirm();
			} catch {
				// The scenario reports its own failures: what reaches a click handler from here would only
				// become an unhandled rejection.
			} finally {
				this.#dialog.hide();
			}
		};

		// The request cannot be recalled, so from here on the dialog offers no way out: "do not
		// disconnect" pressed while the request is in flight would leave the user with a disconnected
		// integration they have just refused.
		#lockExits() {
			// Disabling the focused exit would drop the focus to the body, and both exits can hold it. The
			// confirmation button stays focusable while it waits and carries the state of the operation.
			this.#confirmButton.getContainer().focus();
			this.#cancelButton.setDisabled(true);
			if (this.#closeButton !== null) {
				this.#closeButton.disabled = true;
			}
			this.#popup?.setClosingByEsc(false);
			this.#popup?.setAutoHide(false);
		}
		#handleAfterShow = () => {
			const container = this.#content.closest('[role="dialog"]');
			if (container === null) {
				// ui.system.dialog changed its markup: keep the initial focus and compensate the missing
				// accessible name and description with a single announcement.
				this.#cancelButton.getContainer().focus();
				ui_a11y.LiveAnnouncer.announce(`${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE')} ${this.#content.textContent}`, 'assertive');
				return;
			}
			main_core.Dom.attr(container, {
				'data-testid': 'hcmlink-disconnect-dialog',
				'aria-label': main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE'),
				'aria-describedby': this.#content.id
			});

			// main.popup renders the popup id as the id of its container, so the instance is reachable
			// from here - and with it the closing by Esc and by a click outside.
			this.#popup = main_popup.PopupManager.getPopupById(container.id);

			// ui.system.dialog renders its close button without an accessible name; name it here until
			// the design system does it itself.
			this.#closeButton = container.querySelector('.ui-system-dialog__header-close-btn');
			if (this.#closeButton !== null) {
				main_core.Dom.attr(this.#closeButton, {
					'data-testid': 'hcmlink-disconnect-dialog-close-btn',
					'aria-label': main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CLOSE')
				});
			}
			this.#focusTrap = new ui_a11y.FocusTrap(container, {
				isolateOutside: true,
				looped: true,
				initialFocus: () => this.#cancelButton.getContainer(),
				restoreFocus: this.#resolveRestoreFocusTarget
			});
			this.#focusTrap.activate();
		};
		#handleHide = () => {
			if (!this.#isConfirmed) {
				this.#options.onDismiss();
			}
		};
		#handleAfterHide = () => {
			this.#focusTrap?.destroy();
			this.#focusTrap = null;
			this.#popup = null;
			this.#closeButton = null;
		};
		#resolveRestoreFocusTarget = () => {
			const {
				triggerElement,
				resolveFocusFallback
			} = this.#options;
			if (triggerElement !== null && ui_a11y.InteractivityChecker.isFocusable(triggerElement)) {
				return triggerElement;
			}
			const fallback = resolveFocusFallback?.() ?? null;
			if (fallback === null) {
				return null;
			}
			if (!fallback.hasAttribute('tabindex')) {
				main_core.Dom.attr(fallback, 'tabindex', '-1');
			}
			return fallback;
		};
	}

	// A success confirms what the user already sees and goes away on its own; a failure carries an
	// action and has to stay long enough to be used.
	const NOTIFY_SUCCESS_HIDE_DELAY_MS = 4000;
	const NOTIFY_ERROR_HIDE_DELAY_MS = 10000;

	// The integration is already gone: removed by a parallel action or by a call from 1C. This is
	// contract behavior, not an implementation detail - the tile goes away and no technical failure is shown.
	const COMPANY_NOT_FOUND_CODE = 'COMPANY_NOT_FOUND';

	// A refused access, an expired session and a user from outside the intranet answer the same way
	// however many times they are asked, so the failure notification offers no retry action for them.
	// Codes: HcmLinkController::makeAccessDeniedError(), ActionFilter\Authentication,
	// Intranet\ActionFilter\IntranetUser.
	const PERMANENT_ERROR_CODES = ['HCMLINK_ACCESS_DENIED', 'invalid_authentication', 'allowed_only_intranet_user'];

	// What a finished attempt says about the integration. Both Done and Gone mean the tile goes away;
	// they differ only in what the user is told.
	const DisconnectOutcome = Object.freeze({
		Done: 'done',
		Gone: 'gone',
		Failed: 'failed'
	});

	const RETRY_ACTION_ID = 'hcmlink-disconnect-retry';
	const SUCCESS_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_SUCCESS';
	const ALREADY_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_ALREADY';
	const ERROR_MESSAGE_ID = 'HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_ERROR';
	class DisconnectNotifier {
		static disconnected(companyTitle) {
			DisconnectNotifier.#show(SUCCESS_MESSAGE_ID, companyTitle, 'polite', {
				autoHideDelay: NOTIFY_SUCCESS_HIDE_DELAY_MS
			});
		}

		// The integration was gone before the request reached the server. Nothing failed for the user:
		// what they asked for is the state of things, and the tile has gone with it.
		static alreadyDisconnected(companyTitle) {
			DisconnectNotifier.#show(ALREADY_MESSAGE_ID, companyTitle, 'polite', {
				autoHideDelay: NOTIFY_SUCCESS_HIDE_DELAY_MS
			});
		}

		/**
		 * The retry action renders as a non-focusable span, so the failure is announced assertively:
		 * a screen reader user learns about it and can repeat the operation from the tile menu.
		 * A failure that would repeat with the same outcome comes without the action: `retry` is null.
		 */
		static failed(companyTitle, retry) {
			const options = {
				autoHideDelay: NOTIFY_ERROR_HIDE_DELAY_MS
			};
			if (retry !== null) {
				options.actions = [{
					id: RETRY_ACTION_ID,
					title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_NOTIFY_RETRY'),
					events: {
						// Closing the balloon first keeps a single retry per notification.
						mouseup: (event, target) => {
							target.close();
							retry();
						}
					}
				}];
			}
			const balloon = DisconnectNotifier.#show(ERROR_MESSAGE_ID, companyTitle, 'assertive', options);
			const retryAction = balloon?.getAction(RETRY_ACTION_ID);
			if (retryAction) {
				main_core.Dom.attr(retryAction.getContainer(), 'data-testid', 'hcmlink-disconnect-notification-retry');
			}
		}

		// The balloon treats its content as HTML while the live region writes plain text,
		// so the company title, which originates from 1C, is encoded for the balloon only.
		static #show(messageId, companyTitle, politeness, options) {
			// Nothing is returned when the manager reuses a balloon; these ones carry neither id nor category.
			const balloon = ui_notification.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage(messageId, {
					'#COMPANY_NAME#': main_core.Text.encode(companyTitle)
				}),
				...options
			}) ?? null;
			if (balloon !== null) {
				main_core.Dom.attr(balloon.getContainer(), 'data-testid', 'hcmlink-disconnect-notification');
			}
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(messageId, {
				'#COMPANY_NAME#': companyTitle
			}), politeness);
			return balloon;
		}
	}

	// What the scenario asks of the confirmation. The dialog component itself belongs to the layer
	// above: the scenario is handed a way to show one, so the confirmation can be replaced without
	// touching this file.

	class DisconnectIntegration {
		#options;
		#api = new humanresources_hcmlink_api.Api();
		#openDialogs = new Set();
		#activeRequests = new Set();
		constructor(options) {
			this.#options = options;
		}
		execute(options) {
			const {
				companyId,
				companyTitle,
				triggerElement
			} = options;
			if (this.#openDialogs.has(companyId) || this.#activeRequests.has(companyId)) {
				return;
			}

			// Set before the dialog is shown, so a double click on the menu item opens a single dialog.
			this.#openDialogs.add(companyId);
			this.#options.showDialog({
				companyTitle,
				triggerElement,
				onConfirm: () => {
					this.#openDialogs.delete(companyId);
					return this.#disconnect(options);
				},
				onDismiss: () => {
					this.#openDialogs.delete(companyId);
				}
			});
		}

		// The single disconnect step, shared by the dialog confirmation and the retry action of the
		// failure notification. The request flag guards both entries: one request per company at a time.
		async #disconnect(options) {
			const {
				companyId,
				companyTitle,
				onDisconnected
			} = options;
			if (this.#activeRequests.has(companyId)) {
				return;
			}
			const outcome = await this.#sendDisconnect(options);
			if (outcome === DisconnectOutcome.Failed) {
				return;
			}
			onDisconnected(companyId);
			if (outcome === DisconnectOutcome.Gone) {
				DisconnectNotifier.alreadyDisconnected(companyTitle);
				return;
			}
			DisconnectNotifier.disconnected(companyTitle);
		}

		// The request and nothing else: the work that follows a completed disconnect stays outside, so a
		// failure of it is never reported as a refusal offering to repeat an operation already done.
		async #sendDisconnect(options) {
			const {
				companyId,
				companyTitle
			} = options;
			this.#activeRequests.add(companyId);
			try {
				await this.#api.disconnectCompany({
					companyId
				});
				return DisconnectOutcome.Done;
			} catch (error) {
				// The integration is gone all the same - a parallel action or a call from 1C got there
				// first. The tile goes, and the user is told the disconnect is already done rather than
				// shown a failure of an operation that has in fact happened.
				if (humanresources_hcmlink_api.getErrorCode(error) === COMPANY_NOT_FOUND_CODE) {
					return DisconnectOutcome.Gone;
				}

				// Server messages are not shown: the user gets one phrase and, where it can help, a retry.
				DisconnectNotifier.failed(companyTitle, this.#resolveRetry(error, options));
				return DisconnectOutcome.Failed;
			} finally {
				this.#activeRequests.delete(companyId);
			}
		}
		#resolveRetry(error, options) {
			if (PERMANENT_ERROR_CODES.includes(humanresources_hcmlink_api.getErrorCode(error))) {
				return null;
			}
			return () => {
				void this.#disconnect(options);
			};
		}
	}

	const maxCounterValue = 99;
	class CompaniesManager {
		#companies;
		#canDisconnect;
		#root;
		#container;
		#connectedListContainer = null;
		#tiles = new Map();
		#tileMenus = new Map();
		#cache = new main_core.Cache.MemoryCache();

		// The confirmation is chosen here, not by the scenario: the list owns the interface it shows.
		// The tile menu button disappears together with its tile, so the dialog falls back to the block
		// the tile belonged to; the section root outlives every block and closes the last case.
		#disconnectIntegration = new DisconnectIntegration({
			showDialog: request => {
				DisconnectDialog.show({
					...request,
					resolveFocusFallback: () => this.#connectedListContainer?.isConnected === true ? this.#connectedListContainer : this.#container
				});
			}
		});
		constructor(options) {
			this.#companies = options.companies ?? [];
			// The server decides who may disconnect; the tile only shows or hides the action by its answer.
			this.#canDisconnect = options.canDisconnect === true;
		}
		renderTo(root) {
			this.#root = root;
			this.#container = main_core.Tag.render`
			<div class="hr-hcmlink-company-manager-container">
				<div class="hr-hcmlink-company-manager-header">
					<div class="hr-hcmlink-company-manager-header__title">
						${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TITLE')}
					</div>
					<div class="hr-hcmlink-company-manager-header__hint">
						${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_HINT')}
					</div>
				</div>
				${this.#getConnectCompanyList()}
				${this.#companies.length ? this.#getConnectedCompanyList() : ''}
			</div>
		`;
			if (BX.UI.Hint) {
				BX.UI.Hint.init(this.#container);
			}
			main_core.Dom.append(this.#container, this.#root);
		}
		#getConnectCompanyList() {
			return this.#cache.remember('connect-company-list', () => main_core.Tag.render`
				<div class="hr-hcmlink-company-manager-list-container --connect">
					<div class="hr-hcmlink-company-manager-list__title">
						${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_INTEGRATION_TITLE')}
					</div>
					<div class="hr-hcmlink-company-manager-list">
						${this.#getConnectCompanyItem()}
					</div>
				</div>
			`);
		}
		#getConnectCompanyItem() {
			return this.#cache.remember('connect-company-item', () => {
				const element = main_core.Tag.render`
				<div class="hr-hcmlink-company-manager-list__item --connect">
					<div class="hr-hcmlink-company-manager-list__item-content">
						<div class="hr-hcmlink-company-manager-list__item-title">
							${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_CONNECT')}
						</div>
					</div>
				</div>
			`;
				main_core.Event.bind(element, 'click', () => this.#connectCompany());
				return element;
			});
		}
		#getConnectedCompanyList() {
			const elements = this.#companies.map(item => this.#makeConnectedCompanyItem(item));
			this.#connectedListContainer = main_core.Tag.render`
			<div class="hr-hcmlink-company-manager-list-container" data-testid="hcmlink-companies-connected-list">
				<div class="hr-hcmlink-company-manager-list__title">
					${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_MY_COMPANIES')}
				</div>
				<div class="hr-hcmlink-company-manager-list">
					${elements}
				</div>
			</div>
		`;
			return this.#connectedListContainer;
		}
		#makeConnectedCompanyItem(company) {
			const item = main_core.Tag.render`
			<div class="hr-hcmlink-company-manager-list__item" data-testid="hcmlink-company-tile">
				<div class="hr-hcmlink-company-manager-list__item-content">
					<div class="hr-hcmlink-company-manager-list__item-title">
						<div class="hr-hcmlink-company-manager-list__item-title-text"
							title="${main_core.Text.encode(company.title)}"
						>
							${main_core.Text.encode(company.title)}
						</div>
					</div>
				</div>
			</div>
		`;
			if (this.#canDisconnect) {
				main_core.Dom.prepend(this.#makeTileMenu(company), item);
				main_core.Dom.addClass(item, '--with-tile-menu');
			}
			if (company.notMappedCount > 0) {
				let value = company.notMappedCount;
				if (company.notMappedCount > maxCounterValue) {
					value = maxCounterValue + '+';
				}
				main_core.Dom.prepend(this.#makeCounter(value), item);
			}
			this.#tiles.set(company.id, item);
			main_core.Event.bind(item, 'click', event => {
				if (event.target.closest(TILE_MENU_SELECTOR)) {
					return;
				}
				this.#openCompany(company.id);
			});
			return item;
		}
		#makeTileMenu(company) {
			const menu = new CompanyTileMenu({
				companyId: company.id,
				companyTitle: company.title,
				onSelect: this.#onDisconnectSelected
			});
			this.#tileMenus.set(company.id, menu);
			return menu.render();
		}

		// Passed by reference to every tile menu, so it has to be an arrow field.
		#onDisconnectSelected = (companyId, companyTitle, triggerElement) => {
			this.#disconnectIntegration.execute({
				companyId,
				companyTitle,
				triggerElement,
				onDisconnected: this.#removeCompany
			});
		};

		// The only place the list is mutated: the slider is not reloaded. Calling it twice for the same
		// company does nothing, so a retry after a failure is safe.
		#removeCompany = companyId => {
			const tile = this.#tiles.get(companyId);
			if (!tile) {
				return;
			}

			// The menu popup lives in the popup manager, not in the tile: removing the tile alone would
			// leave it there, holding this manager through its handlers.
			this.#tileMenus.get(companyId)?.destroy();
			this.#tileMenus.delete(companyId);
			main_core.Dom.remove(tile);
			this.#tiles.delete(companyId);
			this.#companies = this.#companies.filter(item => item.id !== companyId);
			if (this.#companies.length === 0) {
				// The block is not rendered at all for an empty list - leaving a titled block with nothing
				// under it would be a state the section never shows otherwise.
				main_core.Dom.remove(this.#connectedListContainer);
				this.#connectedListContainer = null;
			}
		};
		#makeCounter(value) {
			return main_core.Tag.render`
			<div class="hr-hcmlink-company-manager-list__item-counter ui-counter ui-counter-danger"
				data-hint="${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_NOT_SYNCED_HINT')}"
				data-hint-no-icon
			>
					<div class="ui-counter-inner">${value}</div>
			</div>
		`;
		}
		#reload() {
			top.BX.SidePanel.Instance.getSliderByWindow(window)?.reload();
		}
		#connectCompany() {
			BX.SidePanel.Instance.open('humanresources:hcmlink-connect-slider', {
				contentCallback: () => {
					return ui_sidepanel_layout.Layout.createContent({
						extensions: ['humanresources.hcmlink.company-connect-page'],
						design: {
							section: false,
							margin: true
						},
						content() {
							return new humanresources_hcmlink_companyConnectPage.CompanyConnectPage().getLayout();
						},
						buttons() {
							return [];
						}
					});
				},
				animationDuration: 200,
				width: 920,
				cacheable: false,
				events: {
					onClose: () => this.#reload()
				}
			});
		}
		#openCompany(companyId) {
			BX.SidePanel.Instance.open(`/bitrix/components/bitrix/humanresources.hcmlink.mapped.users/slider.php?entity_id=${companyId}`, {
				cacheable: false,
				width: 900,
				animationDuration: 200,
				events: {
					onClose: () => this.#reload()
				}
			});
		}
	}

	exports.CompaniesManager = CompaniesManager;

})(this.BX.HumanResources.HcmLink = this.BX.HumanResources.HcmLink || {}, BX, BX.UI.SidePanel, BX.Humanresources.Hcmlink, BX.UI, BX.UI.IconSet, BX.UI.System, window, BX.Main, BX.UI.Accessibility, BX.UI.System, BX.UI.System.Typography, BX.Humanresources.Hcmlink, BX.UI.Notification);
//# sourceMappingURL=companies-manager.bundle.js.map
