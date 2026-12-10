/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_loader, main_popup, biconnector_apacheSupersetAnalytics, biconnector_apacheSupersetDashboardManager, ui_buttons, ui_dialogs_messagebox, ui_entitySelector, ui_a11y) {
	'use strict';

	const GROUP_SELECTOR_BUTTON_ID = 'bic-group-selector-button';

	// Popups of their own outside the export window that must stay usable under its trap: the list of groups, the
	// settings slider (the window is recreated while it is open) and the hint before the export.
	const OUTSIDE_EXCEPTION_SELECTORS = ['.biconnector-group-selector', '.side-panel', '.ui-message-box'];
	const DASHBOARD_SAVED_EVENT = 'BIConnector.CreateForm:onDashboardSaved';
	const SETTINGS_SAVED_EVENT = 'BX.BIConnector.Settings:onAfterSave';
	const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';
	const SETTINGS_SLIDER_URLS = ['/biconnector.apachesuperset.dashboard.edit/slider.php', '/biconnector.apachesuperset.dashboard.setting/slider.php'];

	// Where the focus goes when the element that opened the window is gone or hidden by the time it closes.
	const FALLBACK_FOCUS_CONTAINERS = ['#workarea-content', '#dashboard'];
	/**
	 * @namespace BX.BIConnector
	 */
	class DashboardExportMaster {
		#dashboardId;
		#openedFrom;
		#popup;
		#dashboardData;
		#exportButton;
		#returnFocusTarget = null;
		#opener = null;
		#restoreTarget = null;
		#isRecreatingPopup = false;
		#exportReasonIds = {};
		#isPopupClosed = false;
		#isSliderOpen = false;
		#isGroupFocusPending = false;
		#onDashboardSavedHandler;
		#onSettingsSavedHandler;
		#onSliderCloseHandler;
		constructor(props) {
			this.#dashboardId = props.dashboardId;
			this.#openedFrom = props.openedFrom;
			this.#opener = main_core.Type.isElementNode(props.opener) ? props.opener : null;
			this.#restoreTarget = main_core.Type.isFunction(props.restoreTarget) ? props.restoreTarget : null;
			this.#onDashboardSavedHandler = this.#onDashboardSaved.bind(this);
			this.#onSettingsSavedHandler = this.#reloadPopup.bind(this);
			this.#onSliderCloseHandler = this.#onSliderCloseComplete.bind(this);
		}
		#loadInfo(dashboardId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('biconnector.dashboard.getExportData', {
					data: {
						id: dashboardId
					}
				}).then(response => {
					main_core_events.EventEmitter.emit('BIConnector.ExportMaster:onDashboardDataLoaded');
					resolve(response);
				}).catch(response => {
					reject(response);
				});
			});
		}
		#createPopup(dashboardData, {
			initialFocus = true
		} = {}) {
			this.#popup = this.#buildPopup(dashboardData, initialFocus);
			this.#popup.show();
			this.#hideCloseIconFromReader();
			this.#renderExportButton(dashboardData);
			const settingsLink = this.#popup.getContentContainer().querySelector('.bic-settings-link');
			settingsLink.onclick = this.#openSettingsSlider.bind(this, this.#dashboardId);
			const groupSelectorButton = this.#popup.getContentContainer().querySelector(`#${GROUP_SELECTOR_BUTTON_ID}`);
			const preselectedItems = [];
			if (dashboardData.group) {
				preselectedItems.push(['biconnector-superset-group', dashboardData.group.id]);
			}
			const groupSelector = new ui_entitySelector.Dialog({
				targetNode: groupSelectorButton,
				width: 325,
				height: 260,
				autoHide: true,
				multiple: false,
				showAvatars: true,
				dropdownMode: true,
				preselectedItems,
				events: {
					onShow: () => {
						main_core.Dom.attr(groupSelectorButton, 'aria-expanded', 'true');
					},
					onHide: () => {
						main_core.Dom.attr(groupSelectorButton, 'aria-expanded', 'false');
						this.#focusGroupButtonIfLost(groupSelectorButton, groupSelector);
					},
					'Item:onSelect': event => {
						const item = event.getData().item;
						groupSelectorButton.textContent = main_core.Text.encode(item.getTitle());
						groupSelectorButton.focus({
							preventScroll: true
						});
						if (!this.#dashboardData.group) {
							const buttonNode = this.#exportButton.getContainer();
							buttonNode.removeAttribute('data-hint');
							buttonNode.removeAttribute('data-hint-no-icon');
							buttonNode.removeAttribute('data-hint-html');
							BX.UI.Hint.init(this.#popup.getContentContainer());
							this.#setExportState('ready');
						}
						this.#dashboardData.group = {
							id: item.getId(),
							name: item.getTitle()
						};
					},
					'Item:onBeforeDeselect': event => {
						groupSelectorButton.innerHTML = this.#getPlaceholderForGroupSelector();
						const buttonNode = this.#exportButton.getContainer();
						buttonNode.setAttribute('data-hint', main_core.Loc.getMessage('BIC_EXPORT_NO_GROUP_ERROR'));
						buttonNode.setAttribute('data-hint-no-icon', 'Y');
						buttonNode.setAttribute('data-hint-html', 'Y');
						BX.UI.Hint.init(this.#popup.getContentContainer());
						this.#setExportState('unavailable');
						this.#dashboardData.group = null;
					}
				},
				entities: [{
					id: 'biconnector-superset-group',
					dynamicLoad: true,
					options: {
						onlySystemGroups: true,
						checkAccessRights: false
					}
				}]
			});
			main_core.Dom.addClass(groupSelector.getContainer(), 'biconnector-group-selector');
			main_core.Event.bind(groupSelectorButton, 'click', () => {
				groupSelector.show();
			});
		}

		// The cross is named by its own label, the picture inside it is decoration.
		#hideCloseIconFromReader() {
			const icons = this.#popup.getPopupContainer().querySelectorAll('.popup-window-close-icon .ui-icon-set');
			icons.forEach(icon => {
				main_core.Dom.attr(icon, 'aria-hidden', 'true');
			});
		}
		#renderExportButton(dashboardData) {
			const footer = this.#popup.getContentContainer().querySelector('.bic-export-footer');
			this.#exportReasonIds = {};
			const reasons = {
				unavailable: main_core.Loc.getMessage('BIC_EXPORT_NO_GROUP_REASON_ARIA'),
				waiting: main_core.Loc.getMessage('BIC_EXPORT_IN_PROGRESS_ARIA')
			};
			Object.entries(reasons).forEach(([state, text]) => {
				const reasonNode = document.createElement('visually-hidden');
				reasonNode.id = `bic-export-reason-${state}-${main_core.Text.getRandom()}`;
				// Read only as the description of the button, not on its own in the reading mode
				reasonNode.hidden = true;
				reasonNode.textContent = text;
				main_core.Dom.append(reasonNode, footer);
				this.#exportReasonIds[state] = reasonNode.id;
			});
			this.#exportButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BIC_EXPORT_BUTTON'),
				size: ui_buttons.Button.Size.SMALL,
				round: true,
				color: ui_buttons.Button.Color.PRIMARY,
				className: 'bic-export-button',
				onclick: () => this.#exportDashboard(this.#dashboardId)
			});
			this.#exportButton.renderTo(footer);
			this.#setExportState(dashboardData.group ? 'ready' : 'unavailable');
			if (!dashboardData.group) {
				const buttonNode = this.#exportButton.getContainer();
				buttonNode.setAttribute('data-hint', main_core.Loc.getMessage('BIC_EXPORT_NO_GROUP_ERROR'));
				buttonNode.setAttribute('data-hint-no-icon', 'Y');
				buttonNode.setAttribute('data-hint-html', 'Y');
				BX.UI.Hint.init(this.#popup.getContentContainer());
			}
		}

		// Unavailable and waiting keep the button in the Tab order, the reason is read from its description.
		#setExportState(state) {
			const states = {
				ready: ui_buttons.Button.State.ACTIVE,
				unavailable: ui_buttons.Button.State.DISABLED,
				waiting: ui_buttons.Button.State.WAITING
			};
			this.#exportButton.setState(states[state]);
			const buttonNode = this.#exportButton.getContainer();
			const reasonId = this.#exportReasonIds[state] ?? null;
			main_core.Dom.attr(buttonNode, {
				'aria-disabled': reasonId ? 'true' : null,
				'aria-describedby': reasonId
			});
		}
		#isExportBlocked() {
			return this.#exportButton.getContainer().getAttribute('aria-disabled') === 'true';
		}
		#buildPopup(dashboardData, initialFocus) {
			const subtitleId = `bic-export-subtitle-${main_core.Text.getRandom()}`;
			const groupTitleId = `bic-export-group-title-${main_core.Text.getRandom()}`;
			const popup = new main_popup.Popup({
				content: this.#getPopupContent(dashboardData, {
					subtitleId,
					groupTitleId
				}),
				className: 'bic-export-popup',
				ariaLabelledBy: subtitleId,
				closeIcon: true,
				closeByEsc: true,
				cacheable: false,
				overlay: true,
				width: 360,
				padding: 0,
				focusTrap: {
					initialFocus: initialFocus ? `#${GROUP_SELECTOR_BUTTON_ID}` : false,
					isolateOutside: true,
					outsideExceptionSelectors: OUTSIDE_EXCEPTION_SELECTORS,
					restoreFocus: false
				},
				events: {
					onClose: () => {
						if (!this.#isRecreatingPopup) {
							this.#isPopupClosed = true;
							this.#isGroupFocusPending = false;
							this.#unsubscribeFromSettings();
						}
					},
					onAfterClose: () => {
						if (!this.#isRecreatingPopup) {
							this.#returnFocus(popup.getPopupContainer());
						}
					}
				}
			});
			return popup;
		}
		#focusGroupButtonIfLost(groupSelectorButton, groupSelector) {
			const activeElement = this.#getFocusedElement();
			const isFocusInList = activeElement !== null && groupSelector.getPopup().getPopupContainer().contains(activeElement);
			if ((activeElement === null || isFocusInList) && groupSelectorButton.isConnected) {
				groupSelectorButton.focus({
					preventScroll: true
				});
			}
		}
		#getFocusedElement() {
			const activeElement = document.activeElement;
			if (!main_core.Type.isElementNode(activeElement) || activeElement === document.body) {
				return null;
			}
			return activeElement;
		}
		#returnFocus(container) {
			const target = this.#returnFocusTarget;
			const activeElement = this.#getFocusedElement();
			const isFocusOutside = activeElement !== null && activeElement !== document.documentElement && !container?.contains(activeElement) && ui_a11y.InteractivityChecker.isVisible(activeElement);
			// The mouse keeps the page as is; a screen reader in its browse mode leaves the input unknown.
			if (isFocusOutside || ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'pointer') {
				return;
			}
			const focusTarget = target && ui_a11y.InteractivityChecker.isFocusable(target) ? target : this.#getRestoreTarget() ?? this.#getFallbackFocusTarget();
			focusTarget?.focus({
				preventScroll: true
			});
		}
		#getRestoreTarget() {
			const target = this.#restoreTarget?.() ?? null;
			return target && ui_a11y.InteractivityChecker.isFocusable(target) ? target : null;
		}
		#getFallbackFocusTarget() {
			for (const selector of FALLBACK_FOCUS_CONTAINERS) {
				const node = document.querySelector(selector);
				const first = node ? ui_a11y.FocusNavigator.getFirst(node, {
					tabbableOnly: true
				}) : null;
				if (first) {
					return first;
				}
			}
			return ui_a11y.FocusNavigator.getFirst(document.body, {
				tabbableOnly: true
			});
		}
		#getPopupContent(dashboardData, ids) {
			return `
			<div class="bic-export-container">
				<div class="bic-export-header">
					<div class="bic-export-subtitle" id="${ids.subtitleId}">
						${main_core.Loc.getMessage('BIC_EXPORT_SUBTITLE')}
					</div>
					<div class="bic-export-dashboard-title" title="${dashboardData.title}">${dashboardData.title}</div>
				</div>
				<div class="bic-export-separator"></div>
				<div class="bic-export-body">
					<div class="bic-export-hint">${main_core.Loc.getMessage('BIC_EXPORT_HINT_MSGVER_2')}</div>

					<div class="bic-setting-item bic-setting-item-group">
						<div class="bic-setting-title">
							<span id="${ids.groupTitleId}">${main_core.Loc.getMessage('BIC_EXPORT_GROUP_TITLE')}</span>
						</div>
						<div class="bic-setting-value ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
							<div class="ui-ctl-after ui-ctl-icon-angle" aria-hidden="true"></div>
							<button
								type="button"
								class="ui-btn ui-btn-sm ui-btn-light-border bic-group-selector-button"
								id="${GROUP_SELECTOR_BUTTON_ID}"
								aria-haspopup="dialog"
								aria-expanded="false"
								aria-labelledby="${ids.groupTitleId} ${GROUP_SELECTOR_BUTTON_ID}"
							>
								${dashboardData.group?.name ?? this.#getPlaceholderForGroupSelector()}
							</button>
						</div>
					</div>

					<div class="bic-setting-item">
						<button type="button" class="bic-settings-link">${main_core.Loc.getMessage('BIC_EXPORT_OPEN_SETTINGS')}</button>
					</div>

				</div>
				<div class="bic-export-separator"></div>
				<div class="bic-export-footer"></div>
			</div>
		`;
		}
		showPopup() {
			this.#returnFocusTarget = this.#opener ?? this.#getFocusedElement();
			this.#isPopupClosed = false;
			return new Promise((resolve, reject) => {
				this.#loadInfo(this.#dashboardId).then(response => {
					this.#dashboardData = response.data;
					this.#createPopup(response.data);
					resolve(response);
				}).catch(response => {
					main_core.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('BIC_EXPORT_ERROR')
					});
					reject(response);
				});
			});
		}
		async #exportDashboard(dashboardId) {
			if (!this.#dashboardData.group || this.#isExportBlocked()) {
				return Promise.resolve();
			}
			this.#setExportState('waiting');
			if (this.#dashboardData.issetScopeNotToExport) {
				const isConfirmed = await this.#showScopeHint();
				if (!isConfirmed) {
					return Promise.resolve();
				}
			}
			return main_core.ajax.runAction('biconnector.dashboard.export', {
				data: {
					id: dashboardId,
					groupId: this.#dashboardData.group.id
				}
			}).then(response => {
				const filePath = response.data.filePath;
				if (filePath) {
					window.open(filePath, '_self');
				}
				this.#popup.close();
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_export', {
					type: this.#dashboardData.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#dashboardData.appId),
					p2: dashboardId,
					status: 'success',
					c_element: this.#openedFrom
				});
			}).catch(() => {
				main_core.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BIC_EXPORT_ERROR')
				});
				this.#setExportState('ready');
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_export', {
					type: this.#dashboardData.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#dashboardData.appId),
					p2: dashboardId,
					status: 'error',
					c_element: this.#openedFrom
				});
			});
		}

		// The hint is shown above the export window: the trap of the window steps aside while it is open, and the focus
		// comes back onto the export button once it closes, by OK or by Escape.
		#showScopeHint() {
			return new Promise(resolve => {
				const exportTrap = this.#popup.getFocusTrap();
				exportTrap?.deactivate();
				let isConfirmed = false;
				const messageBox = ui_dialogs_messagebox.MessageBox.alert(main_core.Loc.getMessage('BIC_EXPORT_SCOPE_HINT_MSGVER1'), () => {
					isConfirmed = true;
					return true;
				});
				const hintPopup = messageBox.getPopupWindow();
				let hintTrap = null;
				if (!hintPopup.getFocusTrap()) {
					hintTrap = new ui_a11y.FocusTrap(hintPopup.getPopupContainer(), {
						initialFocus: () => messageBox.getOkButton().getContainer(),
						isolateOutside: true,
						restoreFocus: false
					});
					hintTrap.activate();
				}
				hintPopup.subscribe('onAfterClose', () => {
					hintTrap?.destroy();
					if (!this.#popup.isDestroyed()) {
						exportTrap?.activate({
							initialFocus: false
						});
						this.#exportButton.getContainer().focus({
							preventScroll: true
						});
					}
					this.#setExportState(isConfirmed ? 'waiting' : 'ready');
					resolve(isConfirmed);
				});
			});
		}

		// The settings are saved in a slider: the window listens on the bus of the top page, where the slider sends it.
		#getEventBus() {
			return window.top?.BX?.Event?.EventEmitter ?? main_core_events.EventEmitter;
		}
		#openSettingsSlider(dashboardId) {
			this.#unsubscribeFromSettings();
			const eventBus = this.#getEventBus();
			eventBus.subscribe(DASHBOARD_SAVED_EVENT, this.#onDashboardSavedHandler);
			eventBus.subscribe(SETTINGS_SAVED_EVENT, this.#onSettingsSavedHandler);
			eventBus.subscribe(SLIDER_CLOSE_EVENT, this.#onSliderCloseHandler);
			this.#isSliderOpen = true;
			biconnector_apacheSupersetDashboardManager.DashboardManager.openSettingsSlider(dashboardId, this.#dashboardData?.type ?? null);
		}
		#unsubscribeFromSaves() {
			const eventBus = this.#getEventBus();
			eventBus.unsubscribe(DASHBOARD_SAVED_EVENT, this.#onDashboardSavedHandler);
			eventBus.unsubscribe(SETTINGS_SAVED_EVENT, this.#onSettingsSavedHandler);
		}
		#unsubscribeFromSettings() {
			this.#unsubscribeFromSaves();
			this.#getEventBus().unsubscribe(SLIDER_CLOSE_EVENT, this.#onSliderCloseHandler);
			this.#isSliderOpen = false;
		}
		#onDashboardSaved(event) {
			const rawData = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			const data = Array.isArray(rawData) ? rawData[0] : rawData;
			const dashboardId = main_core.Text.toNumber(data?.dashboard?.id);
			if (data?.isEditMode !== true || dashboardId <= 0 || dashboardId !== main_core.Text.toNumber(this.#dashboardId)) {
				return;
			}
			this.#reloadPopup();
		}
		#onSliderCloseComplete(event) {
			const rawData = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			const sliderEvent = Array.isArray(rawData) ? rawData[0] : rawData;
			const url = String(sliderEvent?.getSlider?.()?.getUrl?.() ?? '');
			if (!SETTINGS_SLIDER_URLS.some(settingsUrl => url.includes(settingsUrl))) {
				return;
			}
			this.#isSliderOpen = false;
			this.#focusGroupWhenReady();
		}

		// The window is read again after the settings are saved: the group and the scopes may have changed.
		#reloadPopup() {
			if (!this.#popup || this.#popup.isDestroyed() || this.#isPopupClosed) {
				return;
			}
			this.#unsubscribeFromSaves();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('BIC_EXPORT_LOADING_ARIA'), 'polite');
			const loader = new main_loader.Loader({
				target: this.#popup.getContentContainer()
			});
			loader.show();
			this.#loadInfo(this.#dashboardId).then(response => {
				if (this.#isPopupClosed || this.#popup.isDestroyed()) {
					return;
				}
				this.#dashboardData = response.data;
				this.#isRecreatingPopup = true;
				this.#popup.close();
				this.#isRecreatingPopup = false;
				this.#createPopup(response.data, {
					initialFocus: false
				});
				this.#isGroupFocusPending = true;
				this.#focusGroupWhenReady();
			}).catch(() => {
				main_core.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BIC_EXPORT_ERROR')
				});
			});
		}

		// The slider gives the focus back only after its close is complete, so the focus is put a task later.
		#focusGroupWhenReady() {
			if (!this.#isGroupFocusPending || this.#isSliderOpen) {
				return;
			}
			setTimeout(() => {
				if (!this.#isGroupFocusPending || this.#isSliderOpen || this.#isPopupClosed || this.#popup.isDestroyed()) {
					return;
				}
				this.#isGroupFocusPending = false;
				const groupSelectorButton = this.#popup.getContentContainer().querySelector(`#${GROUP_SELECTOR_BUTTON_ID}`);
				groupSelectorButton?.focus({
					preventScroll: true
				});
			}, 0);
		}
		#getPlaceholderForGroupSelector() {
			return `<span class="bic-group-placeholder">${main_core.Loc.getMessage('BIC_EXPORT_GROUP_EMPTY')}</span>`;
		}
	}

	exports.DashboardExportMaster = DashboardExportMaster;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX, BX.Main, BX.BIConnector, BX.BIConnector, BX.UI, BX.UI.Dialogs, BX.UI.EntitySelector, BX.UI.Accessibility);
