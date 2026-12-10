import { ajax as Ajax, Loc, Tag, Text, Type, Uri } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import 'sidepanel';
import { DashboardExportMaster } from 'biconnector.dashboard-export-master';
import { resolveErrorHtml } from 'biconnector.error-message';
import { Center as NotificationCenter } from 'ui.notification';
import { DashboardRelatedEntitiesList } from 'biconnector.dashboard-related-items-list';
import type { Entity as DashboardRelatedEntity } from 'biconnector.dashboard-related-items-list';
import { DashboardGroup } from 'biconnector.dashboard-group';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { FocusMonitor } from 'ui.a11y';
import { DialogA11y } from 'biconnector.dialog-a11y';

import './css/main.css';

const CONSTRUCTOR_WAITING_PAGE_URL = '/bi/dashboard/?wait=constructor';
const CONSTRUCTOR_NOT_READY_ERROR_CODE = 'SUPERSET_NOT_READY';
const CONSTRUCTOR_START_TIMEOUT = 60000;
const CONSTRUCTOR_RETRY_DELAY = 5000;

type DashboardInfo = {
	id: number,
	isEditable: boolean,
	type: 'SYSTEM' | 'MARKET' | 'CUSTOM',
	appId: string, // for analytic
	editLink: string,
	title: string,
	openInEditMode?: boolean,
	// Where the focus goes after a window of the flow when its opener is gone.
	restoreTarget?: () => ?HTMLElement,
};

type DeleteDashboardDialogOptions = {
	dashboardId: number | string,
	dashboardType: 'SYSTEM' | 'MARKET' | 'CUSTOM' | string,
	opener?: ?HTMLElement,
	restoreTarget?: () => ?HTMLElement,
};

type DeleteDashboardDialogResult = {
	status: 'deleted' | 'cancelled' | 'blocked',
};

const MENU_LINK_SELECTOR = '.main-buttons-item-link';
const MENU_MORE_LINK_SELECTOR = '.main-buttons-item-more > .main-buttons-item-link';
const GENERAL_SETTINGS_HANDLER = 'openSettingsSlider()';

const isShown = (node: ?HTMLElement): boolean => {
	return Type.isDomNode(node) && node.isConnected && node.getClientRects().length > 0;
};

/**
 * The item of the top menu whose submenu is open: «Settings» of the panel, or «More» when «Settings» sits in it.
 * «More» may close its popup before the item runs, so the item of the menu that holds the general settings
 * stands for the opener then.
 */
function findShownMenuOpener(): ?HTMLElement
{
	const expanded = [...document.querySelectorAll(`${MENU_LINK_SELECTOR}[aria-expanded="true"]`)]
		.find((node) => isShown(node))
	;
	if (expanded)
	{
		return expanded;
	}

	return document.querySelector(`.main-buttons-item[data-item*="${GENERAL_SETTINGS_HANDLER}"] > ${MENU_LINK_SELECTOR}`);
}

/**
 * A focus the page still holds stays; a lost one goes to the item, or to «More» of the same menu once the item
 * has moved into it. A focus left in the closed slider or in a menu counts as lost. The mouse keeps the page as is.
 */
function restoreFocusToMenuOpener(opener: HTMLElement, closedNode: ?HTMLElement = null): void
{
	// A screen reader in its browse mode leaves the input unknown: only the mouse keeps the page as is.
	if (FocusMonitor.Instance.getLastInputModality() === 'pointer')
	{
		return;
	}

	const active = document.activeElement;
	const isInClosed = Type.isDomNode(closedNode) && closedNode.contains(active);
	// The slider gives the focus back to the item of the submenu, and the menu closes right after.
	const isInMenu = Boolean(active?.closest?.('.popup-window'));
	if (active && active !== document.body && active.isConnected && !isInClosed && !isInMenu)
	{
		return;
	}

	const more = opener.closest('.main-buttons')?.querySelector(MENU_MORE_LINK_SELECTOR) ?? null;
	const target = [opener, more].find((node) => isShown(node));
	target?.focus();
}

export class DashboardManager
{
	static DASHBOARD_STATUS_LOAD = 'L';
	static DASHBOARD_STATUS_READY = 'R';
	static DASHBOARD_STATUS_FAILED = 'F';
	static DASHBOARD_STATUS_DRAFT = 'D';
	static DASHBOARD_STATUS_NOT_INSTALLED = 'N';

	static DASHBOARD_STATUS_COMPUTED_NOT_LOAD = 'NL';

	constructor()
	{
		this.subscribeOnEvents();
	}

	subscribeOnEvents()
	{
		BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
		EventEmitter.subscribe('onPullEvent-biconnector', (event: BaseEvent) => {
			const [eventName, eventData] = event.data;
			if (eventName !== 'onDashboardStatusUpdated' || !eventData)
			{
				return;
			}

			const dashboardList = eventData?.dashboardList;
			if (dashboardList)
			{
				EventEmitter.emit('BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', {
					dashboardList,
				});
			}
		});
	}

	processEditDashboard(
		dashboardInfo: DashboardInfo,
		onCloseProcessing: () => void = () => {},
		onCompleteProcessing: (popupType: string) => void = () => {},
		onFailProcessing: (popupType: string) => void = () => {},
	)
	{
		if (dashboardInfo.type === 'CUSTOM')
		{
			this.processLoginDashboard(dashboardInfo, onCloseProcessing, onCompleteProcessing, onFailProcessing);
		}
		else
		{
			this.processCopyDashboard(dashboardInfo, onCloseProcessing, onCompleteProcessing, onFailProcessing);
		}
	}

	processCopyDashboard(
		dashboardInfo: DashboardInfo,
		onCloseProcessing: (popupType: string) => void = () => {},
		onCompleteProcessing: (popupType: string) => void = () => {},
		onFailProcessing: (popupType: string) => void = () => {},
	): void
	{
		const attentionText = dashboardInfo.type === 'SYSTEM'
			? Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_COPY_SYSTEM_DASHBOARD_ATTENTION')
			: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_COPY_MARKET_DASHBOARD_ATTENTION_MSGVER_1')
		;
		const confirmContent = Tag.render`
			<div class="dashboard-login-popup-copy-attention">
				${attentionText}
			</div>
		`;

		const popupType = 'popup_copy';

		const continueBtn = new Button({
			text: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_CONTINUE_BTN'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			onclick: () => {
				continueBtn.setWaiting(true);
				this.duplicateDashboard(dashboardInfo.id)
					.then((duplicateResponse) => {
						const dashboard = duplicateResponse.data.dashboard;
						if (!dashboard)
						{
							onFailProcessing(popupType);
							NotificationCenter.notify({
								content: resolveErrorHtml(
									duplicateResponse,
									Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_COPY_ERROR'),
								),
							});

							return null;
						}

						onCompleteProcessing(popupType);

						return this.getDashboardEmbeddedData(dashboard.id);
					})
					.then((embeddedResponse) => {
						if (!embeddedResponse)
						{
							return;
						}

						EventEmitter.emit('BIConnector.DashboardManager:onCopyDashboard', {
							dashboard: embeddedResponse.data.dashboard,
						});
						const copiedEditLink = new Uri(embeddedResponse.data.dashboard.editUrl);
						if (dashboardInfo.openInEditMode === true)
						{
							copiedEditLink.setQueryParam('edit', 'true');
						}

						const copiedDashboardInfo = {
							id: embeddedResponse.data.dashboard.id,
							editLink: copiedEditLink.toString(),
							type: embeddedResponse.data.dashboard.type,
						};
						this.processLoginDashboard(
							copiedDashboardInfo,
							() => {
								onCloseProcessing();
								popup.hide();
								EventEmitter.emit('BIConnector.DashboardManager:onEmbeddedDataLoaded');
							},
							onCompleteProcessing,
							onFailProcessing,
						);
					})
					.catch((response) => {
						onFailProcessing(popupType);
						NotificationCenter.notify({
							content: resolveErrorHtml(response, Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_COPY_ERROR')),
						});
					});
			},
		});

		const cancelBtn = this.#createCopyCancelButton(() => popup.hide());

		const popup = new Dialog({
			content: confirmContent,
			overlay: true,
			width: 400,
			hasOverlay: true,
			title: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_TITLE'),
			centerButtons: [continueBtn, cancelBtn],
			events: {
				onHide: () => {
					onCloseProcessing('popup_copy');
				},
			},
		});

		// The copy is not undone in one step either, so the window opens on the way out.
		DialogA11y.bind(popup, confirmContent, {
			initialFocus: () => cancelBtn.getContainer(),
			restoreTarget: dashboardInfo.restoreTarget,
			narrow: true,
		});

		popup.show();
	}

	#createCopyCancelButton(onClick: () => void): Button
	{
		return new Button({
			text: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_LOGIN_POPUP_CANCEL_BTN'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			useAirDesign: true,
			onclick: onClick,
		});
	}

	processLoginDashboard(
		dashboardInfo: DashboardInfo,
		onCloseProcessing: (popupType: string) => void = () => {},
		onCompleteProcessing: (popupType: string) => void = () => {},
		onFailProcessing: (popupType: string) => void = () => {},
	): void
	{
		const popupType = 'popup_login';

		this.openDashboardInConstructor(dashboardInfo)
			.then(
				() => onCompleteProcessing(popupType),
				() => onFailProcessing(popupType),
			)
			.finally(() => {
				onCloseProcessing();
			});
	}

	openDashboardInConstructor(dashboardInfo: DashboardInfo): Promise<void>
	{
		return this.#openUrlInNewTab(
			() => this.getEditUrl(dashboardInfo),
			Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR'),
		);
	}

	async #openUrlInNewTab(
		getUrl: (tab: Window) => Promise<string>,
		fallbackErrorMessage: string,
		initialUrl: string = 'about:blank',
	): Promise<void>
	{
		const tab = window.open(initialUrl, '_blank');

		if (!tab)
		{
			const message = Loc.getMessage(
				'SUPERSET_DASHBOARD_POPUP_BLOCKED',
			);

			BX.UI.Notification.Center.notify({
				content: Text.encode(message),
			});

			throw new Error(message);
		}

		try
		{
			const url = await getUrl(tab);

			if (!Type.isStringFilled(url))
			{
				throw new Error();
			}

			tab.location.href = url;
			tab.focus();
		}
		catch (response)
		{
			tab.close();

			const message = Type.isStringFilled(response?.errors?.[0]?.message)
				? response.errors[0].message
				: fallbackErrorMessage
			;

			BX.UI.Notification.Center.notify({
				content: Text.encode(message),
			});

			throw response;
		}
	}

	getConstructorUrl(): Promise
	{
		return Ajax.runAction(
			'biconnector.dashboard.getConstructorUrl',
		);
	}

	async openConstructorWorkspace(): Promise<void>
	{
		const giveUpAt = Date.now() + CONSTRUCTOR_START_TIMEOUT;

		return this.#openUrlInNewTab(
			(tab) => this.#requestConstructorUrl(tab, giveUpAt),
			Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR'),
			CONSTRUCTOR_WAITING_PAGE_URL,
		);
	}

	// A frozen instance refuses the url until the background startup wakes it up.
	async #requestConstructorUrl(tab: Window, giveUpAt: number): Promise<string>
	{
		try
		{
			const response = await this.getConstructorUrl();

			return response?.data;
		}
		catch (response)
		{
			const isStarting = response?.errors?.[0]?.code === CONSTRUCTOR_NOT_READY_ERROR_CODE;
			if (!isStarting || tab.closed || Date.now() + CONSTRUCTOR_RETRY_DELAY > giveUpAt)
			{
				throw response;
			}

			await new Promise((resolve) => {
				setTimeout(resolve, CONSTRUCTOR_RETRY_DELAY);
			});

			if (tab.closed)
			{
				throw response;
			}
		}

		return this.#requestConstructorUrl(tab, giveUpAt);
	}

	duplicateDashboard(dashboardId: number | string): Promise
	{
		return Ajax.runAction('biconnector.dashboard.copy', {
			data: {
				id: dashboardId,
			},
		});
	}

	getDashboardUrlParameters(dashboardId: number | string): Promise
	{
		return Ajax.runAction('biconnector.dashboard.getDashboardUrlParameters', {
			data: {
				id: dashboardId,
			},
		});
	}

	getDashboardRelatedItems(dashboardId: number | string): Promise
	{
		return Ajax.runAction('biconnector.dashboard.getMarketDashboardRelatedItems', {
			data: {
				id: dashboardId,
			},
		});
	}

	getSupersetEntityLoginUrl(entityUrl: string): Promise
	{
		return Ajax.runAction('biconnector.dashboard.getSupersetEntityLoginUrl', {
			data: {
				entityUrl,
			},
		});
	}

	exportDashboard(
		dashboardId: number,
		openedFrom: string,
		options: { opener?: ?HTMLElement, restoreTarget?: ?(() => ?HTMLElement) } = {},
	): Promise
	{
		const exportMaster: DashboardExportMaster = new DashboardExportMaster({
			dashboardId,
			openedFrom,
			opener: options?.opener ?? null,
			restoreTarget: options?.restoreTarget ?? null,
		});

		/** @see BX.BIConnector.DashboardExportMaster.showPopup() */
		return exportMaster.showPopup();
	}

	deleteDashboard(dashboardId): Promise
	{
		return Ajax.runAction('biconnector.dashboard.delete', {
			data: {
				id: dashboardId,
			},
		});
	}

	showDeleteDashboardDialog(
		options: DeleteDashboardDialogOptions,
	): Promise<DeleteDashboardDialogResult>
	{
		const dashboardId = options?.dashboardId;
		const dashboardType = options?.dashboardType ?? '';
		const opener = options?.opener ?? null;
		const restoreTarget = options?.restoreTarget ?? null;

		if (dashboardType !== 'MARKET')
		{
			return this.showDeleteConfirmationPopup(dashboardId, dashboardType, opener, restoreTarget);
		}

		let isPopupClosedByUser = false;
		let isPopupClosingBySystem = false;

		const waitingText = Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_LOAD');
		const loadingContent = Tag.render`
			<div class="dashboard-delete-loading-popup">
				<div class="dashboard-delete-loading-popup-spinner-wrapper">
					<div class="dashboard-delete-loading-popup-spinner"></div>
				</div>
				<div class="dashboard-delete-loading-popup-text">
					${Text.encode(waitingText)}
				</div>
			</div>
		`;

		const loadingPopup = new Dialog({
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
					if (!isPopupClosingBySystem)
					{
						isPopupClosedByUser = true;
					}

					isPopupClosingBySystem = false;
				},
			},
		});

		const loadingA11yOptions = { label: waitingText, announce: waitingText, narrow: true, restoreTarget };
		if (opener)
		{
			loadingA11yOptions.opener = opener;
		}

		const loadingA11y = DialogA11y.bind(loadingPopup, loadingContent, loadingA11yOptions);

		const hideLoadingPopup = (): void => {
			isPopupClosingBySystem = true;
			loadingPopup.hide();
		};

		loadingPopup.show();

		return this.getDashboardRelatedItems(dashboardId)
			.then((result) => {
				if (isPopupClosedByUser)
				{
					return { status: 'cancelled' };
				}

				// The waiting is closed for the next window: the focus goes there, the opener is passed along.
				const nextOpener = loadingA11y.getOpener();
				loadingA11y.skipRestore();
				hideLoadingPopup();

				if (result.data && result.data.length > 0)
				{
					return this.showRelatedEntitiesToDelete(result.data, nextOpener, restoreTarget);
				}

				return this.showDeleteConfirmationPopup(dashboardId, dashboardType, nextOpener, restoreTarget);
			})
			.catch((response) => {
				if (isPopupClosedByUser)
				{
					return { status: 'cancelled' };
				}

				hideLoadingPopup();
				this.notifyDeleteError(response);

				return Promise.reject(response);
			})
		;
	}

	showDeleteConfirmationPopup(
		dashboardId: number | string,
		dashboardType: string,
		opener: ?HTMLElement = null,
		restoreTarget: ?() => ?HTMLElement = null,
	): Promise<DeleteDashboardDialogResult>
	{
		const message = dashboardType === 'CUSTOM'
			? Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_MESSAGE_CUSTOM')
			: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_MESSAGE_MARKET')
		;

		return new Promise((resolve, reject) => {
			let isResolved = false;
			let isDeleteInProgress = false;

			const resolveOnce = (result: DeleteDashboardDialogResult): void => {
				if (isResolved)
				{
					return;
				}

				isResolved = true;
				resolve(result);
			};

			const rejectOnce = (response: Object): void => {
				if (isResolved)
				{
					return;
				}

				isResolved = true;
				reject(response);
			};

			const focusSource = opener ?? (document.activeElement === document.body ? null : document.activeElement);

			// The deletion cannot be undone, so the dialog opens with the focus on the safe answer.
			const cancelButton = new Button({
				text: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_CAPTION_NO'),
				size: ButtonSize.LARGE,
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				dataset: { autofocus: '' },
				onclick: () => deletePopup.hide(),
			});

			const deletePopup = new Dialog({
				title: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_TITLE'),
				content: message,
				width: 400,
				hasCloseButton: true,
				hasOverlay: true,
				closeByEsc: true,
				disableScrolling: true,
				centerButtons: [
					cancelButton,
					new Button({
						text: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_POPUP_CAPTION_YES'),
						useAirDesign: true,
						size: ButtonSize.LARGE,
						style: AirButtonStyle.PLAIN,
						onclick: (button) => {
							isDeleteInProgress = true;
							button.setWaiting();
							this.deleteDashboard(dashboardId)
								.then(() => {
									resolveOnce({ status: 'deleted' });
									deletePopup.hide();
								})
								.catch((response) => {
									isDeleteInProgress = false;
									this.notifyDeleteError(response);
									rejectOnce(response);
									deletePopup.hide();
								})
							;
						},
					}),
				],
				events: {
					onHide: () => {
						if (!isDeleteInProgress)
						{
							resolveOnce({ status: 'cancelled' });
						}
					},
				},
			});

			// The message is a text, not a node: any node inside the window binds it.
			DialogA11y.bind(deletePopup, cancelButton.getContainer(), {
				opener: focusSource,
				initialFocus: () => cancelButton.getContainer(),
				restoreTarget,
				narrow: true,
			});

			deletePopup.show();
		});
	}

	showRelatedEntitiesToDelete(
		entities: DashboardRelatedEntity[],
		opener: ?HTMLElement = null,
		restoreTarget: ?() => ?HTMLElement = null,
	): Promise<DeleteDashboardDialogResult>
	{
		const list = new DashboardRelatedEntitiesList(entities, {
			onOpen: (url: string, onDone: ?Function) => {
				this.openRelatedEntity(url, onDone);
			},
		});

		return new Promise((resolve) => {
			let isResolved = false;

			const content = Tag.render`
				<div class="market-dashboard-delete-popup">
					<div class="market-dashboard-delete-popup-text">
						${Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_TEXT', {
							'[link]': '<a class="biconnector-grid-scope-hint-more"'
								+ ' onclick="top.BX.Helper.show(`redirect=detail&code=26703788`)">',
							'[/link]': '</a>',
						})}
					</div>
					${list.render()}
				</div>
			`;

			const okButton = new Button({
				text: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_OK_BTN'),
				onclick: () => {
					popup.hide();
				},
				useAirDesign: true,
				size: ButtonSize.LARGE,
				style: AirButtonStyle.FILLED,
			});

			const popup = new Dialog({
				content,
				width: 540,
				closeByEsc: true,
				hasOverlay: true,
				disableScrolling: true,
				title: Loc.getMessage('SUPERSET_DASHBOARD_DELETE_RELATED_OBJECTS_TITLE'),
				centerButtons: [okButton],
				events: {
					onHide: () => {
						if (!isResolved)
						{
							isResolved = true;
							resolve({ status: 'blocked' });
						}
					},
				},
			});

			const a11yOptions = { initialFocus: () => okButton.getContainer(), restoreTarget, narrow: true };
			if (opener)
			{
				a11yOptions.opener = opener;
			}

			DialogA11y.bind(popup, content, a11yOptions);

			popup.show();
		});
	}

	openRelatedEntity(url: string, onDone: ?Function = null): void
	{
		this.#openUrlInNewTab(
			() => this.getSupersetEntityLoginUrl(url).then((result) => result.data),
			Loc.getMessage('SUPERSET_DASHBOARD_CONSTRUCTOR_OPEN_ERROR'),
		)
			.catch(() => {})
			.finally(() => {
				if (onDone)
				{
					onDone();
				}
			})
		;
	}

	notifyDeleteError(response: Object): void
	{
		NotificationCenter.notify({
			content: resolveErrorHtml(response, Loc.getMessage('SUPERSET_DASHBOARD_DELETE_ERROR')),
		});
	}

	openDiscussionChat(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.openDiscussionChat', {
			data: {
				id: dashboardId,
			},
		});
	}

	deleteGroup(dashboardId): Promise
	{
		return Ajax.runAction('biconnector.group.delete', {
			data: {
				id: dashboardId,
			},
		});
	}

	showGroupSettingsPopup(groupId): Promise
	{
		return new Promise((resolve, reject) => {
			Ajax
				.runAction('biconnector.group.loadSettingsData', { data: { groupIdCode: groupId } })
				.then((response: {}) => {
					const dashboards = new Map(
						Object
							.entries(response.data.dashboards ?? [])
							.map(([key, value]) => [Number(key), value]),
					);

					DashboardGroup.open({
						groupId,
						groups: response.data.groups,
						dashboards,
						saveEnabled: true,
						user: response.data.user,
					});
					resolve(response);
				})
				.catch((response) => {
					NotificationCenter.notify({
						content: resolveErrorHtml(
							response,
							Loc.getMessage('SUPERSET_DASHBOARD_GROUP_SETTINGS_LOAD_ERROR'),
						),
					});
					reject(response);
				})
			;
		});
	}

	restartDashboardImport(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.restartImport', {
			data: {
				id: dashboardId,
			},
		}).then(
			(response) => {
				const dashboardIds = response?.data?.restartedDashboardIds;
				if (!dashboardIds)
				{
					return response;
				}

				const dashboardList = [];
				for (const restartedDashboardId of dashboardIds)
				{
					dashboardList.push({
						id: Number(restartedDashboardId),
						status: 'L',
					});
				}

				EventEmitter.emit(window, 'BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', {
					dashboardList,
				});

				return response;
			},
		);
	}

	setDashboardTags(dashboardId: number, tags: {}): Promise
	{
		return Ajax.runAction('biconnector.dashboard.setDashboardTags', {
			data: {
				id: dashboardId,
				tags,
			},
		});
	}

	addTag(title: string): Promise
	{
		return Ajax.runAction('biconnector.dashboardTag.add', {
			data: {
				title,
			},
		});
	}

	static openSettingsSlider(dashboardId: number = null, dashboardType: ?string = null)
	{
		const isCustomDashboard = Type.isStringFilled(dashboardType) && dashboardType === 'CUSTOM';
		let componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.setting/slider.php';

		const isDashboardSettings = dashboardId !== null;
		if (isDashboardSettings)
		{
			componentLink = isCustomDashboard
				? '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.edit/slider.php'
				: '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.setting/slider.php'
			;
		}

		const sliderLink = new Uri(componentLink);
		if (isDashboardSettings)
		{
			if (isCustomDashboard)
			{
				sliderLink.setQueryParam('dashboardId', Text.toNumber(dashboardId));
			}
			else
			{
				sliderLink.setQueryParam('DASHBOARD_ID', Text.toNumber(dashboardId));
			}
		}

		// The general settings open from the submenu of «Settings» of the panel, which is gone once the slider closes.
		const returnTarget = isDashboardSettings ? null : findShownMenuOpener();
		BX.SidePanel.Instance.open(
			sliderLink.toString(),
			{
				width: dashboardId === null ? 600 : 790,
				allowChangeHistory: false,
				cacheable: false,
				...(returnTarget
					? {
						events: {
							onCloseComplete: (event: BaseEvent) => {
								// The closed slider still holds the focus until it is destroyed right after this event.
								const closedNode = event?.getSlider?.()?.getOverlay?.() ?? null;
								setTimeout(() => restoreFocusToMenuOpener(returnTarget, closedNode));
							},
						},
					}
					: {}
				),
			},
		);
	}

	static openDatasetListSlider()
	{
		BX.SidePanel.Instance.open(
			'/bi/table/',
			{
				cacheable: false,
				allowChangeHistory: true,
				allowChangeTitle: true,
			},
		);
	}

	static installDashboard(dashboardId: number): Promise
	{
		return BX.ajax.runAction('biconnector.dashboard.installDashboard', {
			data: {
				id: dashboardId,
			},
		});
	}

	openCreationSlider(groupIds: number[] = [], dashboardId: number = 0): void
	{
		const componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.edit/slider.php';
		const sliderLink = new Uri(componentLink);
		if (groupIds.length > 0)
		{
			sliderLink.setQueryParam('groupIds', groupIds);
		}

		if (dashboardId > 0)
		{
			sliderLink.setQueryParam('dashboardId', Text.toNumber(dashboardId));
		}

		BX.SidePanel.Instance.open(
			sliderLink.toString(),
			{
				width: 790,
				allowChangeHistory: false,
				cacheable: false,
			},
		);
	}

	showCreationGroupPopup(): void
	{
		this.showGroupSettingsPopup('new_G0');
	}

	getEditUrl(dashboardInfo: DashboardInfo): Promise
	{
		return new Promise((resolve, reject) => {
			Ajax.runAction(
				'biconnector.dashboard.getEditUrl',
				{
					data: {
						id: dashboardInfo.id,
						editUrl: dashboardInfo.editLink,
					},
				},
			)
				.then((response) => {
					const data = response.data;
					if (data)
					{
						resolve(data);
					}
					else
					{
						reject(response);
					}
				})
				.catch((e) => {
					reject(e);
				});
		});
	}

	addToTopMenu(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.addToTopMenu', {
			data: {
				dashboardId,
			},
		});
	}

	deleteFromTopMenu(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.deleteFromTopMenu', {
			data: {
				dashboardId,
			},
		});
	}

	pin(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.pin', {
			data: {
				dashboardId,
			},
		});
	}

	unpin(dashboardId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboard.unpin', {
			data: {
				dashboardId,
			},
		});
	}

	getDashboardEmbeddedData(dashboardId: number): Promise
	{
		return BX.ajax.runAction('biconnector.dashboard.getDashboardEmbeddedData', {
			data: {
				id: dashboardId,
			},
		});
	}

	toggleDraft(dashboardId: number, publish: boolean): Promise
	{
		return BX.ajax.runAction('biconnector.dashboard.toggleDraft', {
			data: {
				id: dashboardId,
				publish: publish ? 1 : 0,
			},
		});
	}

	createEventOpenNotInstalledDashboard(dashboardId: number, fallbackUrl: string): void
	{
		this.getDashboardEmbeddedData(dashboardId)
			.then((response) => {
				const dashboard = response.data.dashboard;
				if (dashboard?.embeddedUrl)
				{
					window.open(dashboard.embeddedUrl, '_blank');
				}
				else
				{
					window.open(fallbackUrl, '_blank');
				}
			})
			.catch(() => {
				window.open(fallbackUrl, '_blank');
			});
	}
}
