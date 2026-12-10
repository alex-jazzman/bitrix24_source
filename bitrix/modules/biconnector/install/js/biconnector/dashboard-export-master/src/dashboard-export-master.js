import { ajax, Loc, Dom, UI, Event, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { Popup } from 'main.popup';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { DashboardManager } from 'biconnector.apache-superset-dashboard-manager';
import { Button } from 'ui.buttons';
import { MessageBox } from 'ui.dialogs.messagebox';
import { Dialog } from 'ui.entity-selector';
import { FocusMonitor, FocusNavigator, FocusTrap, InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import 'ui.forms';
import './css/main.css';

const GROUP_SELECTOR_BUTTON_ID = 'bic-group-selector-button';

// Popups of their own outside the export window that must stay usable under its trap: the list of groups, the
// settings slider (the window is recreated while it is open) and the hint before the export.
const OUTSIDE_EXCEPTION_SELECTORS = ['.biconnector-group-selector', '.side-panel', '.ui-message-box'];

const DASHBOARD_SAVED_EVENT = 'BIConnector.CreateForm:onDashboardSaved';
const SETTINGS_SAVED_EVENT = 'BX.BIConnector.Settings:onAfterSave';
const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';
const SETTINGS_SLIDER_URLS = [
	'/biconnector.apachesuperset.dashboard.edit/slider.php',
	'/biconnector.apachesuperset.dashboard.setting/slider.php',
];

// Where the focus goes when the element that opened the window is gone or hidden by the time it closes.
const FALLBACK_FOCUS_CONTAINERS = ['#workarea-content', '#dashboard'];

type ExportState = 'ready' | 'unavailable' | 'waiting';

type DashboardMasterProps = {
	dashboardId: number,
	openedFrom: string,
	// The control the export was asked from. A menu item that opened the window is gone by the time the window
	// shows, so the caller names the control the focus returns to.
	opener?: ?HTMLElement,
	// Where the focus goes when the opener is gone by the closing.
	restoreTarget?: ?(() => ?HTMLElement),
}

type DashboardData = {
	title: string,
	type: string,
	appId: string,
	issetScopeNotToExport: boolean,
	group: ?DashboardSystemGroup,
}

type DashboardSystemGroup = {
	id: number,
	name: string,
}

/**
 * @namespace BX.BIConnector
 */
export class DashboardExportMaster
{
	#dashboardId: number;
	#openedFrom: string;
	#popup: Popup;
	#dashboardData: DashboardData;
	#exportButton: Button;
	#returnFocusTarget: ?HTMLElement = null;
	#opener: ?HTMLElement = null;
	#restoreTarget: ?(() => ?HTMLElement) = null;
	#isRecreatingPopup: boolean = false;
	#exportReasonIds: { [state: ExportState]: string } = {};
	#isPopupClosed: boolean = false;
	#isSliderOpen: boolean = false;
	#isGroupFocusPending: boolean = false;
	#onDashboardSavedHandler: Function;
	#onSettingsSavedHandler: Function;
	#onSliderCloseHandler: Function;

	constructor(props: DashboardMasterProps)
	{
		this.#dashboardId = props.dashboardId;
		this.#openedFrom = props.openedFrom;
		this.#opener = Type.isElementNode(props.opener) ? props.opener : null;
		this.#restoreTarget = Type.isFunction(props.restoreTarget) ? props.restoreTarget : null;
		this.#onDashboardSavedHandler = this.#onDashboardSaved.bind(this);
		this.#onSettingsSavedHandler = this.#reloadPopup.bind(this);
		this.#onSliderCloseHandler = this.#onSliderCloseComplete.bind(this);
	}

	#loadInfo(dashboardId: number): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction('biconnector.dashboard.getExportData', {
				data: { id: dashboardId },
			})
				.then((response) => {
					EventEmitter.emit('BIConnector.ExportMaster:onDashboardDataLoaded');
					resolve(response);
				})
				.catch((response) => {
					reject(response);
				})
			;
		});
	}

	#createPopup(dashboardData: DashboardData, { initialFocus = true }: { initialFocus?: boolean } = {})
	{
		this.#popup = this.#buildPopup(dashboardData, initialFocus);
		this.#popup.show();
		this.#hideCloseIconFromReader();

		this.#renderExportButton(dashboardData);

		const settingsLink = this.#popup.getContentContainer().querySelector('.bic-settings-link');
		settingsLink.onclick = this.#openSettingsSlider.bind(this, this.#dashboardId);

		const groupSelectorButton = this.#popup.getContentContainer().querySelector(`#${GROUP_SELECTOR_BUTTON_ID}`);
		const preselectedItems = [];
		if (dashboardData.group)
		{
			preselectedItems.push(['biconnector-superset-group', dashboardData.group.id]);
		}
		const groupSelector = new Dialog({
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
					Dom.attr(groupSelectorButton, 'aria-expanded', 'true');
				},
				onHide: () => {
					Dom.attr(groupSelectorButton, 'aria-expanded', 'false');
					this.#focusGroupButtonIfLost(groupSelectorButton, groupSelector);
				},
				'Item:onSelect': (event) => {
					const item = event.getData().item;
					groupSelectorButton.textContent = Text.encode(item.getTitle());
					groupSelectorButton.focus({ preventScroll: true });

					if (!this.#dashboardData.group)
					{
						const buttonNode = this.#exportButton.getContainer();
						buttonNode.removeAttribute('data-hint');
						buttonNode.removeAttribute('data-hint-no-icon');
						buttonNode.removeAttribute('data-hint-html');
						BX.UI.Hint.init(this.#popup.getContentContainer());

						this.#setExportState('ready');
					}

					this.#dashboardData.group = {
						id: item.getId(),
						name: item.getTitle(),
					};
				},
				'Item:onBeforeDeselect': (event) => {
					groupSelectorButton.innerHTML = this.#getPlaceholderForGroupSelector();

					const buttonNode = this.#exportButton.getContainer();
					buttonNode.setAttribute('data-hint', Loc.getMessage('BIC_EXPORT_NO_GROUP_ERROR'));
					buttonNode.setAttribute('data-hint-no-icon', 'Y');
					buttonNode.setAttribute('data-hint-html', 'Y');
					BX.UI.Hint.init(this.#popup.getContentContainer());

					this.#setExportState('unavailable');

					this.#dashboardData.group = null;
				},
			},
			entities: [{
				id: 'biconnector-superset-group',
				dynamicLoad: true,
				options: {
					onlySystemGroups: true,
					checkAccessRights: false,
				},
			}],
		});
		Dom.addClass(groupSelector.getContainer(), 'biconnector-group-selector');

		Event.bind(groupSelectorButton, 'click', () => {
			groupSelector.show();
		});
	}

	// The cross is named by its own label, the picture inside it is decoration.
	#hideCloseIconFromReader(): void
	{
		const icons = this.#popup.getPopupContainer().querySelectorAll('.popup-window-close-icon .ui-icon-set');
		icons.forEach((icon) => {
			Dom.attr(icon, 'aria-hidden', 'true');
		});
	}

	#renderExportButton(dashboardData: DashboardData): void
	{
		const footer = this.#popup.getContentContainer().querySelector('.bic-export-footer');
		this.#exportReasonIds = {};
		const reasons = {
			unavailable: Loc.getMessage('BIC_EXPORT_NO_GROUP_REASON_ARIA'),
			waiting: Loc.getMessage('BIC_EXPORT_IN_PROGRESS_ARIA'),
		};
		Object.entries(reasons).forEach(([state, text]) => {
			const reasonNode = document.createElement('visually-hidden');
			reasonNode.id = `bic-export-reason-${state}-${Text.getRandom()}`;
			// Read only as the description of the button, not on its own in the reading mode
			reasonNode.hidden = true;
			reasonNode.textContent = text;
			Dom.append(reasonNode, footer);
			this.#exportReasonIds[state] = reasonNode.id;
		});

		this.#exportButton = new Button({
			text: Loc.getMessage('BIC_EXPORT_BUTTON'),
			size: Button.Size.SMALL,
			round: true,
			color: Button.Color.PRIMARY,
			className: 'bic-export-button',
			onclick: () => this.#exportDashboard(this.#dashboardId),
		});
		this.#exportButton.renderTo(footer);
		this.#setExportState(dashboardData.group ? 'ready' : 'unavailable');

		if (!dashboardData.group)
		{
			const buttonNode = this.#exportButton.getContainer();
			buttonNode.setAttribute('data-hint', Loc.getMessage('BIC_EXPORT_NO_GROUP_ERROR'));
			buttonNode.setAttribute('data-hint-no-icon', 'Y');
			buttonNode.setAttribute('data-hint-html', 'Y');
			BX.UI.Hint.init(this.#popup.getContentContainer());
		}
	}

	// Unavailable and waiting keep the button in the Tab order, the reason is read from its description.
	#setExportState(state: ExportState): void
	{
		const states = {
			ready: Button.State.ACTIVE,
			unavailable: Button.State.DISABLED,
			waiting: Button.State.WAITING,
		};
		this.#exportButton.setState(states[state]);

		const buttonNode = this.#exportButton.getContainer();
		const reasonId = this.#exportReasonIds[state] ?? null;
		Dom.attr(buttonNode, {
			'aria-disabled': reasonId ? 'true' : null,
			'aria-describedby': reasonId,
		});
	}

	#isExportBlocked(): boolean
	{
		return this.#exportButton.getContainer().getAttribute('aria-disabled') === 'true';
	}

	#buildPopup(dashboardData: DashboardData, initialFocus: boolean): Popup
	{
		const subtitleId = `bic-export-subtitle-${Text.getRandom()}`;
		const groupTitleId = `bic-export-group-title-${Text.getRandom()}`;
		const popup = new Popup({
			content: this.#getPopupContent(dashboardData, { subtitleId, groupTitleId }),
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
				restoreFocus: false,
			},
			events: {
				onClose: () => {
					if (!this.#isRecreatingPopup)
					{
						this.#isPopupClosed = true;
						this.#isGroupFocusPending = false;
						this.#unsubscribeFromSettings();
					}
				},
				onAfterClose: () => {
					if (!this.#isRecreatingPopup)
					{
						this.#returnFocus(popup.getPopupContainer());
					}
				},
			},
		});

		return popup;
	}

	#focusGroupButtonIfLost(groupSelectorButton: HTMLElement, groupSelector: Dialog): void
	{
		const activeElement = this.#getFocusedElement();
		const isFocusInList = activeElement !== null
			&& groupSelector.getPopup().getPopupContainer().contains(activeElement)
		;
		if ((activeElement === null || isFocusInList) && groupSelectorButton.isConnected)
		{
			groupSelectorButton.focus({ preventScroll: true });
		}
	}

	#getFocusedElement(): ?HTMLElement
	{
		const activeElement = document.activeElement;
		if (!Type.isElementNode(activeElement) || activeElement === document.body)
		{
			return null;
		}

		return activeElement;
	}

	#returnFocus(container: ?HTMLElement): void
	{
		const target = this.#returnFocusTarget;
		const activeElement = this.#getFocusedElement();
		const isFocusOutside = activeElement !== null
			&& activeElement !== document.documentElement
			&& !container?.contains(activeElement)
			&& InteractivityChecker.isVisible(activeElement)
		;
		// The mouse keeps the page as is; a screen reader in its browse mode leaves the input unknown.
		if (isFocusOutside || FocusMonitor.Instance.getLastInputModality() === 'pointer')
		{
			return;
		}

		const focusTarget = target && InteractivityChecker.isFocusable(target)
			? target
			: this.#getRestoreTarget() ?? this.#getFallbackFocusTarget()
		;
		focusTarget?.focus({ preventScroll: true });
	}

	#getRestoreTarget(): ?HTMLElement
	{
		const target = this.#restoreTarget?.() ?? null;

		return target && InteractivityChecker.isFocusable(target) ? target : null;
	}

	#getFallbackFocusTarget(): ?HTMLElement
	{
		for (const selector of FALLBACK_FOCUS_CONTAINERS)
		{
			const node = document.querySelector(selector);
			const first = node ? FocusNavigator.getFirst(node, { tabbableOnly: true }) : null;
			if (first)
			{
				return first;
			}
		}

		return FocusNavigator.getFirst(document.body, { tabbableOnly: true });
	}

	#getPopupContent(dashboardData: DashboardData, ids: { subtitleId: string, groupTitleId: string }): string
	{
		return `
			<div class="bic-export-container">
				<div class="bic-export-header">
					<div class="bic-export-subtitle" id="${ids.subtitleId}">
						${Loc.getMessage('BIC_EXPORT_SUBTITLE')}
					</div>
					<div class="bic-export-dashboard-title" title="${dashboardData.title}">${dashboardData.title}</div>
				</div>
				<div class="bic-export-separator"></div>
				<div class="bic-export-body">
					<div class="bic-export-hint">${Loc.getMessage('BIC_EXPORT_HINT_MSGVER_2')}</div>

					<div class="bic-setting-item bic-setting-item-group">
						<div class="bic-setting-title">
							<span id="${ids.groupTitleId}">${Loc.getMessage('BIC_EXPORT_GROUP_TITLE')}</span>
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
						<button type="button" class="bic-settings-link">${
							Loc.getMessage('BIC_EXPORT_OPEN_SETTINGS')
						}</button>
					</div>

				</div>
				<div class="bic-export-separator"></div>
				<div class="bic-export-footer"></div>
			</div>
		`;
	}

	showPopup(): Promise
	{
		this.#returnFocusTarget = this.#opener ?? this.#getFocusedElement();
		this.#isPopupClosed = false;

		return new Promise((resolve, reject) => {
			this.#loadInfo(this.#dashboardId)
				.then((response) => {
					this.#dashboardData = response.data;
					this.#createPopup(response.data);
					resolve(response);
				})
				.catch((response) => {
					UI.Notification.Center.notify({
						content: Loc.getMessage('BIC_EXPORT_ERROR'),
					});
					reject(response);
				})
			;
		});
	}

	async #exportDashboard(dashboardId: number): Promise
	{
		if (!this.#dashboardData.group || this.#isExportBlocked())
		{
			return Promise.resolve();
		}

		this.#setExportState('waiting');

		if (this.#dashboardData.issetScopeNotToExport)
		{
			const isConfirmed = await this.#showScopeHint();
			if (!isConfirmed)
			{
				return Promise.resolve();
			}
		}

		return ajax.runAction('biconnector.dashboard.export', {
			data: {
				id: dashboardId,
				groupId: this.#dashboardData.group.id,
			},
		})
			.then((response) => {
				const filePath = response.data.filePath;
				if (filePath)
				{
					window.open(filePath, '_self');
				}
				this.#popup.close();

				ApacheSupersetAnalytics.sendAnalytics('edit', 'report_export', {
					type: this.#dashboardData.type.toLowerCase(),
					p1: ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#dashboardData.appId),
					p2: dashboardId,
					status: 'success',
					c_element: this.#openedFrom,
				});
			})
			.catch(() => {
				UI.Notification.Center.notify({
					content: Loc.getMessage('BIC_EXPORT_ERROR'),
				});
				this.#setExportState('ready');

				ApacheSupersetAnalytics.sendAnalytics('edit', 'report_export', {
					type: this.#dashboardData.type.toLowerCase(),
					p1: ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#dashboardData.appId),
					p2: dashboardId,
					status: 'error',
					c_element: this.#openedFrom,
				});
			})
		;
	}

	// The hint is shown above the export window: the trap of the window steps aside while it is open, and the focus
	// comes back onto the export button once it closes, by OK or by Escape.
	#showScopeHint(): Promise<boolean>
	{
		return new Promise((resolve) => {
			const exportTrap = this.#popup.getFocusTrap();
			exportTrap?.deactivate();

			let isConfirmed = false;
			const messageBox = MessageBox.alert(
				Loc.getMessage('BIC_EXPORT_SCOPE_HINT_MSGVER1'),
				() => {
					isConfirmed = true;

					return true;
				},
			);
			const hintPopup = messageBox.getPopupWindow();

			let hintTrap = null;
			if (!hintPopup.getFocusTrap())
			{
				hintTrap = new FocusTrap(hintPopup.getPopupContainer(), {
					initialFocus: () => messageBox.getOkButton().getContainer(),
					isolateOutside: true,
					restoreFocus: false,
				});
				hintTrap.activate();
			}

			hintPopup.subscribe('onAfterClose', () => {
				hintTrap?.destroy();
				if (!this.#popup.isDestroyed())
				{
					exportTrap?.activate({ initialFocus: false });
					this.#exportButton.getContainer().focus({ preventScroll: true });
				}

				this.#setExportState(isConfirmed ? 'waiting' : 'ready');
				resolve(isConfirmed);
			});
		});
	}

	// The settings are saved in a slider: the window listens on the bus of the top page, where the slider sends it.
	#getEventBus(): Object
	{
		return window.top?.BX?.Event?.EventEmitter ?? EventEmitter;
	}

	#openSettingsSlider(dashboardId: number): void
	{
		this.#unsubscribeFromSettings();
		const eventBus = this.#getEventBus();
		eventBus.subscribe(DASHBOARD_SAVED_EVENT, this.#onDashboardSavedHandler);
		eventBus.subscribe(SETTINGS_SAVED_EVENT, this.#onSettingsSavedHandler);
		eventBus.subscribe(SLIDER_CLOSE_EVENT, this.#onSliderCloseHandler);
		this.#isSliderOpen = true;

		DashboardManager.openSettingsSlider(dashboardId, this.#dashboardData?.type ?? null);
	}

	#unsubscribeFromSaves(): void
	{
		const eventBus = this.#getEventBus();
		eventBus.unsubscribe(DASHBOARD_SAVED_EVENT, this.#onDashboardSavedHandler);
		eventBus.unsubscribe(SETTINGS_SAVED_EVENT, this.#onSettingsSavedHandler);
	}

	#unsubscribeFromSettings(): void
	{
		this.#unsubscribeFromSaves();
		this.#getEventBus().unsubscribe(SLIDER_CLOSE_EVENT, this.#onSliderCloseHandler);
		this.#isSliderOpen = false;
	}

	#onDashboardSaved(event: Object): void
	{
		const rawData = Type.isFunction(event?.getData) ? event.getData() : null;
		const data = Array.isArray(rawData) ? rawData[0] : rawData;
		const dashboardId = Text.toNumber(data?.dashboard?.id);
		if (data?.isEditMode !== true || dashboardId <= 0 || dashboardId !== Text.toNumber(this.#dashboardId))
		{
			return;
		}

		this.#reloadPopup();
	}

	#onSliderCloseComplete(event: Object): void
	{
		const rawData = Type.isFunction(event?.getData) ? event.getData() : null;
		const sliderEvent = Array.isArray(rawData) ? rawData[0] : rawData;
		const url = String(sliderEvent?.getSlider?.()?.getUrl?.() ?? '');
		if (!SETTINGS_SLIDER_URLS.some((settingsUrl) => url.includes(settingsUrl)))
		{
			return;
		}

		this.#isSliderOpen = false;
		this.#focusGroupWhenReady();
	}

	// The window is read again after the settings are saved: the group and the scopes may have changed.
	#reloadPopup(): void
	{
		if (!this.#popup || this.#popup.isDestroyed() || this.#isPopupClosed)
		{
			return;
		}

		this.#unsubscribeFromSaves();
		LiveAnnouncer.announce(Loc.getMessage('BIC_EXPORT_LOADING_ARIA'), 'polite');

		const loader = new Loader({
			target: this.#popup.getContentContainer(),
		});
		loader.show();
		this.#loadInfo(this.#dashboardId)
			.then((response) => {
				if (this.#isPopupClosed || this.#popup.isDestroyed())
				{
					return;
				}

				this.#dashboardData = response.data;
				this.#isRecreatingPopup = true;
				this.#popup.close();
				this.#isRecreatingPopup = false;
				this.#createPopup(response.data, { initialFocus: false });
				this.#isGroupFocusPending = true;
				this.#focusGroupWhenReady();
			})
			.catch(() => {
				UI.Notification.Center.notify({
					content: Loc.getMessage('BIC_EXPORT_ERROR'),
				});
			})
		;
	}

	// The slider gives the focus back only after its close is complete, so the focus is put a task later.
	#focusGroupWhenReady(): void
	{
		if (!this.#isGroupFocusPending || this.#isSliderOpen)
		{
			return;
		}

		setTimeout(() => {
			if (!this.#isGroupFocusPending || this.#isSliderOpen || this.#isPopupClosed || this.#popup.isDestroyed())
			{
				return;
			}

			this.#isGroupFocusPending = false;
			const groupSelectorButton = this.#popup.getContentContainer().querySelector(`#${GROUP_SELECTOR_BUTTON_ID}`);
			groupSelectorButton?.focus({ preventScroll: true });
		}, 0);
	}

	#getPlaceholderForGroupSelector(): string
	{
		return `<span class="bic-group-placeholder">${Loc.getMessage('BIC_EXPORT_GROUP_EMPTY')}</span>`;
	}
}
