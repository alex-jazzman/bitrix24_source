/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, sidepanel, biconnector_dashboardExportMaster, biconnector_errorMessage, ui_notification, biconnector_dashboardRelatedItemsList, biconnector_dashboardGroup, ui_buttons, ui_system_dialog, ui_a11y, biconnector_dialogA11y) {
	'use strict';

	const MENU_LINK_SELECTOR = '.main-buttons-item-link';
	const MENU_MORE_LINK_SELECTOR = '.main-buttons-item-more > .main-buttons-item-link';
	const GENERAL_SETTINGS_HANDLER = 'openSettingsSlider()';
	const isShown = node => {
		return main_core.Type.isDomNode(node) && node.isConnected && node.getClientRects().length > 0;
	};

	/**
	 * The item of the top menu whose submenu is open: «Settings» of the panel, or «More» when «Settings» sits in it.
	 * «More» may close its popup before the item runs, so the item of the menu that holds the general settings
	 * stands for the opener then.
	 */
	function findShownMenuOpener() {
		const expanded = [...document.querySelectorAll(`${MENU_LINK_SELECTOR}[aria-expanded="true"]`)].find(node => isShown(node));
		if (expanded) {
			return expanded;
		}
		return document.querySelector(`.main-buttons-item[data-item*="${GENERAL_SETTINGS_HANDLER}"] > ${MENU_LINK_SELECTOR}`);
	}

	/**
	 * A focus the page still holds stays; a lost one goes to the item, or to «More» of the same menu once the item
	 * has moved into it. A focus left in the closed slider or in a menu counts as lost. The mouse keeps the page as is.
	 */
	function restoreFocusToMenuOpener(opener, closedNode = null) {
		// A screen reader in its browse mode leaves the input unknown: only the mouse keeps the page as is.
		if (ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'pointer') {
			return;
		}
		const active = document.activeElement;
		const isInClosed = main_core.Type.isDomNode(closedNode) && closedNode.contains(active);
		// The slider gives the focus back to the item of the submenu, and the menu closes right after.
		const isInMenu = Boolean(active?.closest?.('.popup-window'));
		if (active && active !== document.body && active.isConnected && !isInClosed && !isInMenu) {
			return;
		}
		const more = opener.closest('.main-buttons')?.querySelector(MENU_MORE_LINK_SELECTOR) ?? null;
		const target = [opener, more].find(node => isShown(node));
		target?.focus();
	}
	class DashboardManager {
		static DASHBOARD_STATUS_LOAD = 'L';
		static DASHBOARD_STATUS_READY = 'R';
		static DASHBOARD_STATUS_FAILED = 'F';
		static DASHBOARD_STATUS_DRAFT = 'D';
		static DASHBOARD_STATUS_NOT_INSTALLED = 'N';
		static DASHBOARD_STATUS_COMPUTED_NOT_LOAD = 'NL';
		constructor() {
			this.subscribeOnEvents();
		}
		subscribeOnEvents() {
			BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
			main_core_events.EventEmitter.subscribe('onPullEvent-biconnector', event => {
				const [eventName, eventData] = event.data;
				if (eventName !== 'onDashboardStatusUpdated' || !eventData) {
					return;
				}
				const dashboardList = eventData?.dashboardList;
				if (dashboardList) {
					main_core_events.EventEmitter.emit('BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', {
						dashboardList
					});
				}
			});
		}
		processEditDashboard(dashboardInfo, onCloseProcessing = () => {}, onCompleteProcessing = () => {}, onFailProcessing = () => {}) {
			if (dashboardInfo.type === 'CUSTOM') {
				this.processLoginDashboard(dashboardInfo, onCloseProcessing, onCompleteProcessing, onFailProcessing);
			} else {
				this.processCopyDashboard(dashboardInfo, onCloseProcessing, onCompleteProcessing, onFailProcessing);
			}
		}
		processCopyDashboard(dashboardInfo, onCloseProcessing = () => {}, onCompleteProcessing = () => {}, onFailProcessing = () => {}) {
			const attentionText = dashboardInfo.type === 'SYSTEM' ? main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_COPY_SYSTEM_DASHBOARD_ATTENTION') : main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_COPY_MARKET_DASHBOARD_ATTENTION_MSGVER_1');
			const confirmContent = main_core.Tag.render`
			<div class="dashboard-login-popup-copy-attention">
				${attentionText}
			</div>
		`;
			const popupType = 'popup_copy';
			const continueBtn = new ui_buttons.Button({
				text: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_CONTINUE_BTN'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				onclick: () => {
					continueBtn.setWaiting(true);
					this.duplicateDashboard(dashboardInfo.id).then(duplicateResponse => {
						const dashboard = duplicateResponse.data.dashboard;
						if (!dashboard) {
							onFailProcessing(popupType);
							ui_notification.Center.notify({
								content: biconnector_errorMessage.resolveErrorHtml(duplicateResponse, main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_COPY_ERROR'))
							});
							return null;
						}
						onCompleteProcessing(popupType);
						return this.getDashboardEmbeddedData(dashboard.id);
					}).then(embeddedResponse => {
						if (!embeddedResponse) {
							return;
						}
						main_core_events.EventEmitter.emit('BIConnector.DashboardManager:onCopyDashboard', {
							dashboard: embeddedResponse.data.dashboard
						});
						const copiedEditLink = new main_core.Uri(embeddedResponse.data.dashboard.editUrl);
						if (dashboardInfo.openInEditMode === true) {
							copiedEditLink.setQueryParam('edit', 'true');
						}
						const copiedDashboardInfo = {
							id: embeddedResponse.data.dashboard.id,
							editLink: copiedEditLink.toString(),
							type: embeddedResponse.data.dashboard.type
						};
						this.processLoginDashboard(copiedDashboardInfo, () => {
							onCloseProcessing();
							popup.hide();
							main_core_events.EventEmitter.emit('BIConnector.DashboardManager:onEmbeddedDataLoaded');
						}, onCompleteProcessing, onFailProcessing);
					}).catch(response => {
						onFailProcessing(popupType);
						ui_notification.Center.notify({
							content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_COPY_ERROR'))
						});
					});
				}
			});
			const cancelBtn = this.#createCopyCancelButton(() => popup.hide());
			const popup = new ui_system_dialog.Dialog({
				content: confirmContent,
				overlay: true,
				width: 400,
				hasOverlay: true,
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_TITLE'),
				centerButtons: [continueBtn, cancelBtn],
				events: {
					onHide: () => {
						onCloseProcessing('popup_copy');
					}
				}
			});

			// The copy is not undone in one step either, so the window opens on the way out.
			biconnector_dialogA11y.DialogA11y.bind(popup, confirmContent, {
				initialFocus: () => cancelBtn.getContainer(),
				restoreTarget: dashboardInfo.restoreTarget,
				narrow: true
			});
			popup.show();
		}
		#createCopyCancelButton(onClick) {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_CANCEL_BTN'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				onclick: onClick
			});
		}
		processLoginDashboard(dashboardInfo, onCloseProcessing = () => {}, onCompleteProcessing = () => {}, onFailProcessing = () => {}) {
			const popupType = 'popup_login';
			this.openDashboardInConstructor(dashboardInfo).then(() => onCompleteProcessing(popupType), () => onFailProcessing(popupType)).finally(() => {
				onCloseProcessing();
			});
		}
		openDashboardInConstructor(dashboardInfo) {
			return this.#openUrlInNewTab(() => this.getEditUrl(dashboardInfo), main_core.Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR'));
		}
		async #openUrlInNewTab(getUrl, fallbackErrorMessage) {
			const tab = window.open('about:blank', '_blank');
			if (!tab) {
				const message = main_core.Loc.getMessage('SUPERSET_DASHBOARD_POPUP_BLOCKED');
				BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(message)
				});
				throw new Error(message);
			}
			try {
				const url = await getUrl();
				if (!main_core.Type.isStringFilled(url)) {
					throw new Error();
				}
				tab.location.href = url;
				tab.focus();
			} catch (response) {
				tab.close();
				const message = main_core.Type.isStringFilled(response?.errors?.[0]?.message) ? response.errors[0].message : fallbackErrorMessage;
				BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(message)
				});
				throw response;
			}
		}
		getConstructorUrl() {
			return main_core.ajax.runAction('biconnector.dashboard.getConstructorUrl');
		}
		async openConstructorWorkspace() {
			return this.#openUrlInNewTab(() => this.getConstructorUrl().then(response => response?.data), main_core.Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR'));
		}
		duplicateDashboard(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.copy', {
				data: {
					id: dashboardId
				}
			});
		}
		getDashboardUrlParameters(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.getDashboardUrlParameters', {
				data: {
					id: dashboardId
				}
			});
		}
		getDashboardRelatedItems(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.getMarketDashboardRelatedItems', {
				data: {
					id: dashboardId
				}
			});
		}
		getSupersetEntityLoginUrl(entityUrl) {
			return main_core.ajax.runAction('biconnector.dashboard.getSupersetEntityLoginUrl', {
				data: {
					entityUrl
				}
			});
		}
		exportDashboard(dashboardId, openedFrom, options = {}) {
			const exportMaster = new biconnector_dashboardExportMaster.DashboardExportMaster({
				dashboardId,
				openedFrom,
				opener: options?.opener ?? null,
				restoreTarget: options?.restoreTarget ?? null
			});

			/** @see BX.BIConnector.DashboardExportMaster.showPopup() */
			return exportMaster.showPopup();
		}
		deleteDashboard(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.delete', {
				data: {
					id: dashboardId
				}
			});
		}
		showDeleteDashboardDialog(options) {
			const dashboardId = options?.dashboardId;
			const dashboardType = options?.dashboardType ?? '';
			const opener = options?.opener ?? null;
			const restoreTarget = options?.restoreTarget ?? null;
			if (dashboardType !== 'MARKET') {
				return this.showDeleteConfirmationPopup(dashboardId, dashboardType, opener, restoreTarget);
			}
			let isPopupClosedByUser = false;
			let isPopupClosingBySystem = false;
			const waitingText = main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_LOAD');
			const loadingContent = main_core.Tag.render`
			<div class="dashboard-delete-loading-popup">
				<div class="dashboard-delete-loading-popup-spinner-wrapper">
					<div class="dashboard-delete-loading-popup-spinner"></div>
				</div>
				<div class="dashboard-delete-loading-popup-text">
					${main_core.Text.encode(waitingText)}
				</div>
			</div>
		`;
			const loadingPopup = new ui_system_dialog.Dialog({
				content: loadingContent,
				width: 400,
				height: 176,
				title: ' ',
				hasCloseButton: true,
				hasOverlay: true,
				disableScrolling: true,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				events: {
					onHide: () => {
						if (!isPopupClosingBySystem) {
							isPopupClosedByUser = true;
						}
						isPopupClosingBySystem = false;
					}
				}
			});
			const loadingA11yOptions = {
				label: waitingText,
				announce: waitingText,
				narrow: true,
				restoreTarget
			};
			if (opener) {
				loadingA11yOptions.opener = opener;
			}
			const loadingA11y = biconnector_dialogA11y.DialogA11y.bind(loadingPopup, loadingContent, loadingA11yOptions);
			const hideLoadingPopup = () => {
				isPopupClosingBySystem = true;
				loadingPopup.hide();
			};
			loadingPopup.show();
			return this.getDashboardRelatedItems(dashboardId).then(result => {
				if (isPopupClosedByUser) {
					return {
						status: 'cancelled'
					};
				}

				// The waiting is closed for the next window: the focus goes there, the opener is passed along.
				const nextOpener = loadingA11y.getOpener();
				loadingA11y.skipRestore();
				hideLoadingPopup();
				if (result.data && result.data.length > 0) {
					return this.showRelatedEntitiesToDelete(result.data, nextOpener, restoreTarget);
				}
				return this.showDeleteConfirmationPopup(dashboardId, dashboardType, nextOpener, restoreTarget);
			}).catch(response => {
				if (isPopupClosedByUser) {
					return {
						status: 'cancelled'
					};
				}
				hideLoadingPopup();
				this.notifyDeleteError(response);
				return Promise.reject(response);
			});
		}
		showDeleteConfirmationPopup(dashboardId, dashboardType, opener = null, restoreTarget = null) {
			const message = dashboardType === 'CUSTOM' ? main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_MESSAGE_CUSTOM') : main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_MESSAGE_MARKET');
			return new Promise((resolve, reject) => {
				let isResolved = false;
				let isDeleteInProgress = false;
				const resolveOnce = result => {
					if (isResolved) {
						return;
					}
					isResolved = true;
					resolve(result);
				};
				const rejectOnce = response => {
					if (isResolved) {
						return;
					}
					isResolved = true;
					reject(response);
				};
				const focusSource = opener ?? (document.activeElement === document.body ? null : document.activeElement);

				// The deletion cannot be undone, so the dialog opens with the focus on the safe answer.
				const cancelButton = new ui_buttons.Button({
					text: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_CAPTION_NO'),
					size: ui_buttons.ButtonSize.LARGE,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					dataset: {
						autofocus: ''
					},
					onclick: () => deletePopup.hide()
				});
				const deletePopup = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_TITLE'),
					content: message,
					width: 400,
					hasCloseButton: true,
					hasOverlay: true,
					closeByEsc: true,
					disableScrolling: true,
					centerButtons: [cancelButton, new ui_buttons.Button({
						text: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_CAPTION_YES'),
						useAirDesign: true,
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.PLAIN,
						onclick: button => {
							isDeleteInProgress = true;
							button.setWaiting();
							this.deleteDashboard(dashboardId).then(() => {
								resolveOnce({
									status: 'deleted'
								});
								deletePopup.hide();
							}).catch(response => {
								isDeleteInProgress = false;
								this.notifyDeleteError(response);
								rejectOnce(response);
								deletePopup.hide();
							});
						}
					})],
					events: {
						onHide: () => {
							if (!isDeleteInProgress) {
								resolveOnce({
									status: 'cancelled'
								});
							}
						}
					}
				});

				// The message is a text, not a node: any node inside the window binds it.
				biconnector_dialogA11y.DialogA11y.bind(deletePopup, cancelButton.getContainer(), {
					opener: focusSource,
					initialFocus: () => cancelButton.getContainer(),
					restoreTarget,
					narrow: true
				});
				deletePopup.show();
			});
		}
		showRelatedEntitiesToDelete(entities, opener = null, restoreTarget = null) {
			const list = new biconnector_dashboardRelatedItemsList.DashboardRelatedEntitiesList(entities, {
				onOpen: (url, onDone) => {
					this.openRelatedEntity(url, onDone);
				}
			});
			return new Promise(resolve => {
				let isResolved = false;
				const content = main_core.Tag.render`
				<div class="market-dashboard-delete-popup">
					<div class="market-dashboard-delete-popup-text">
						${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_TEXT', {
				'[link]': '<a class="biconnector-grid-scope-hint-more"' + ' onclick="top.BX.Helper.show(`redirect=detail&code=26703788`)">',
				'[/link]': '</a>'
			})}
					</div>
					${list.render()}
				</div>
			`;
				const okButton = new ui_buttons.Button({
					text: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_OK_BTN'),
					onclick: () => {
						popup.hide();
					},
					useAirDesign: true,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED
				});
				const popup = new ui_system_dialog.Dialog({
					content,
					width: 540,
					closeByEsc: true,
					hasOverlay: true,
					disableScrolling: true,
					title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_TITLE'),
					centerButtons: [okButton],
					events: {
						onHide: () => {
							if (!isResolved) {
								isResolved = true;
								resolve({
									status: 'blocked'
								});
							}
						}
					}
				});
				const a11yOptions = {
					initialFocus: () => okButton.getContainer(),
					restoreTarget,
					narrow: true
				};
				if (opener) {
					a11yOptions.opener = opener;
				}
				biconnector_dialogA11y.DialogA11y.bind(popup, content, a11yOptions);
				popup.show();
			});
		}
		openRelatedEntity(url, onDone = null) {
			this.#openUrlInNewTab(() => this.getSupersetEntityLoginUrl(url).then(result => result.data), main_core.Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR')).catch(() => {}).finally(() => {
				if (onDone) {
					onDone();
				}
			});
		}
		notifyDeleteError(response) {
			ui_notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('SUPERSET_DASHBOARD_DELETE_ERROR'))
			});
		}
		openDiscussionChat(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.openDiscussionChat', {
				data: {
					id: dashboardId
				}
			});
		}
		deleteGroup(dashboardId) {
			return main_core.ajax.runAction('biconnector.group.delete', {
				data: {
					id: dashboardId
				}
			});
		}
		showGroupSettingsPopup(groupId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('biconnector.group.loadSettingsData', {
					data: {
						groupIdCode: groupId
					}
				}).then(response => {
					const dashboards = new Map(Object.entries(response.data.dashboards ?? []).map(([key, value]) => [Number(key), value]));
					biconnector_dashboardGroup.DashboardGroup.open({
						groupId,
						groups: response.data.groups,
						dashboards,
						saveEnabled: true,
						user: response.data.user
					});
					resolve(response);
				}).catch(response => {
					ui_notification.Center.notify({
						content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('SUPERSET_DASHBOARD_GROUP_SETTINGS_LOAD_ERROR'))
					});
					reject(response);
				});
			});
		}
		restartDashboardImport(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.restartImport', {
				data: {
					id: dashboardId
				}
			}).then(response => {
				const dashboardIds = response?.data?.restartedDashboardIds;
				if (!dashboardIds) {
					return response;
				}
				const dashboardList = [];
				for (const restartedDashboardId of dashboardIds) {
					dashboardList.push({
						id: Number(restartedDashboardId),
						status: 'L'
					});
				}
				main_core_events.EventEmitter.emit(window, 'BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', {
					dashboardList
				});
				return response;
			});
		}
		setDashboardTags(dashboardId, tags) {
			return main_core.ajax.runAction('biconnector.dashboard.setDashboardTags', {
				data: {
					id: dashboardId,
					tags
				}
			});
		}
		addTag(title) {
			return main_core.ajax.runAction('biconnector.dashboardTag.add', {
				data: {
					title
				}
			});
		}
		static openSettingsSlider(dashboardId = null, dashboardType = null) {
			const isCustomDashboard = main_core.Type.isStringFilled(dashboardType) && dashboardType === 'CUSTOM';
			let componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.setting/slider.php';
			const isDashboardSettings = dashboardId !== null;
			if (isDashboardSettings) {
				componentLink = isCustomDashboard ? '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.edit/slider.php' : '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.setting/slider.php';
			}
			const sliderLink = new main_core.Uri(componentLink);
			if (isDashboardSettings) {
				if (isCustomDashboard) {
					sliderLink.setQueryParam('dashboardId', main_core.Text.toNumber(dashboardId));
				} else {
					sliderLink.setQueryParam('DASHBOARD_ID', main_core.Text.toNumber(dashboardId));
				}
			}

			// The general settings open from the submenu of «Settings» of the panel, which is gone once the slider closes.
			const returnTarget = isDashboardSettings ? null : findShownMenuOpener();
			BX.SidePanel.Instance.open(sliderLink.toString(), {
				width: dashboardId === null ? 600 : 790,
				allowChangeHistory: false,
				cacheable: false,
				...(returnTarget ? {
					events: {
						onCloseComplete: event => {
							// The closed slider still holds the focus until it is destroyed right after this event.
							const closedNode = event?.getSlider?.()?.getOverlay?.() ?? null;
							setTimeout(() => restoreFocusToMenuOpener(returnTarget, closedNode));
						}
					}
				} : {})
			});
		}
		static openDatasetListSlider() {
			BX.SidePanel.Instance.open('/bi/table/', {
				cacheable: false,
				allowChangeHistory: true,
				allowChangeTitle: true
			});
		}
		static installDashboard(dashboardId) {
			return BX.ajax.runAction('biconnector.dashboard.installDashboard', {
				data: {
					id: dashboardId
				}
			});
		}
		openCreationSlider(groupIds = [], dashboardId = 0) {
			const componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.edit/slider.php';
			const sliderLink = new main_core.Uri(componentLink);
			if (groupIds.length > 0) {
				sliderLink.setQueryParam('groupIds', groupIds);
			}
			if (dashboardId > 0) {
				sliderLink.setQueryParam('dashboardId', main_core.Text.toNumber(dashboardId));
			}
			BX.SidePanel.Instance.open(sliderLink.toString(), {
				width: 790,
				allowChangeHistory: false,
				cacheable: false
			});
		}
		showCreationGroupPopup() {
			this.showGroupSettingsPopup('new_G0');
		}
		getEditUrl(dashboardInfo) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('biconnector.dashboard.getEditUrl', {
					data: {
						id: dashboardInfo.id,
						editUrl: dashboardInfo.editLink
					}
				}).then(response => {
					const data = response.data;
					if (data) {
						resolve(data);
					} else {
						reject(response);
					}
				}).catch(e => {
					reject(e);
				});
			});
		}
		addToTopMenu(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.addToTopMenu', {
				data: {
					dashboardId
				}
			});
		}
		deleteFromTopMenu(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.deleteFromTopMenu', {
				data: {
					dashboardId
				}
			});
		}
		pin(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.pin', {
				data: {
					dashboardId
				}
			});
		}
		unpin(dashboardId) {
			return main_core.ajax.runAction('biconnector.dashboard.unpin', {
				data: {
					dashboardId
				}
			});
		}
		getDashboardEmbeddedData(dashboardId) {
			return BX.ajax.runAction('biconnector.dashboard.getDashboardEmbeddedData', {
				data: {
					id: dashboardId
				}
			});
		}
		toggleDraft(dashboardId, publish) {
			return BX.ajax.runAction('biconnector.dashboard.toggleDraft', {
				data: {
					id: dashboardId,
					publish: publish ? 1 : 0
				}
			});
		}
		createEventOpenNotInstalledDashboard(dashboardId, fallbackUrl) {
			this.getDashboardEmbeddedData(dashboardId).then(response => {
				const dashboard = response.data.dashboard;
				if (dashboard?.embeddedUrl) {
					window.open(dashboard.embeddedUrl, '_blank');
				} else {
					window.open(fallbackUrl, '_blank');
				}
			}).catch(() => {
				window.open(fallbackUrl, '_blank');
			});
		}
	}

	exports.DashboardManager = DashboardManager;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX, BX.BIConnector, BX.BIConnector, BX.UI.Notification, BX.BIConnector, BX.BIConnector, BX.UI, BX.UI.System, BX.UI.Accessibility, BX.BIConnector);
