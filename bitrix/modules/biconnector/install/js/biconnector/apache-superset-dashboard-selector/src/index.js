import { DashboardManager } from 'biconnector.apache-superset-dashboard-manager';
import { resolveErrorHtml } from 'biconnector.error-message';
import { Event, Loc, Reflection, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Item, Dialog } from 'ui.entity-selector';
import { FeaturePromoter } from 'ui.info-helper';
import { Center as NotificationCenter } from 'ui.notification';

type Props = {
	containerId: string,
	textNodeId: string,
	dashboardId: number,
	marketCollectionUrl: string,
	isMarketInstalled: boolean,
	dashboardUrlParams: Object,
};

class SupersetDashboardSelector
{
	#dialog: Dialog;
	#selectorNode: HTMLElement;
	#textNode: HTMLElement;
	#dashboardId: number;
	#dashboardUrlParams: Object;

	constructor(props: Props)
	{
		this.#selectorNode = document.getElementById(props.containerId);
		this.#textNode = document.getElementById(props.textNodeId);
		this.#dashboardId = props.dashboardId;
		this.#dashboardUrlParams = props.dashboardUrlParams;
		this.#initDialog(this.#selectorNode);

		if (this.#selectorNode)
		{
			this.#selectorNode.setAttribute('aria-expanded', 'false');
			Event.bind(this.#selectorNode, 'click', this.#handleSearchClick.bind(this));
			EventEmitter.subscribe('BIConnector.DashboardManager:onCopyDashboard', this.#handleCopyDashboard.bind(this));
		}
	}

	#initDialog(node: HTMLElement): Dialog
	{
		if (this.#dialog)
		{
			return this.#dialog;
		}

		this.#dialog = new Dialog({
			id: 'biconnector-superset-dashboard',
			multiple: false,
			targetNode: node,
			offsetTop: 14,
			context: 'biconnector-superset-dashboard',
			entities: [
				{
					id: 'biconnector-superset-dashboard',
					dynamicLoad: true,
					dynamicSearch: true,
				},
			],
			enableSearch: true,
			dropdownMode: true,
			showAvatars: true,
			compactView: false,
			dynamicLoad: true,
			clearUnavailableItems: true,
			preselectedItems: [['biconnector-superset-dashboard', this.#dashboardId]],
			events: {
				onShow: () => this.#setExpanded(true),
				onHide: () => {
					this.#setExpanded(false);
					this.#returnFocus();
				},
				'Item:onSelect': this.#onSelectItem.bind(this),
				'Item:onBeforeSelect': (event) => {
					if (!event.data.item.getCustomData().get('isAvailable'))
					{
						event.preventDefault();
						this.#openTariffSlider();
					}
				},
			},
		});

		return this.#dialog;
	}

	#onSelectItem(event): Promise
	{
		EventEmitter.emit('BiConnector:DashboardSelector.onSelect');
		const item: Item = event.data.item;
		this.#setTitle(item.getTitle());

		return this.#installDashboard(item)
			.then(() => this.#getDashboardEmbeddedData(item.id))
			.then((response) => {
				if (response.data.dashboard)
				{
					if (!response.data.dashboard.isAvailable)
					{
						this.#openTariffSlider();

						return response;
					}

					if (response.data.dashboard.isExpirationSyncPending)
					{
						// No credentials yet: the detail page shows its waiting screen and opens the dashboard itself.
						window.location.href = response.data.dashboard.embeddedUrl;

						return response;
					}

					this.#setTitle(response.data.dashboard.title);
					EventEmitter.emit('BiConnector:DashboardSelector.onSelectDataLoaded', {
						item,
						dashboardId: item.id,
						credentials: response.data.dashboard,
					});
					this.#returnFocusAfterLoad();
				}

				return response;
			})
			.catch((response) => {
				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_DASHBOARD_SELECTOR_LOAD_ERROR')),
				});
				this.#returnFocusAfterLoad();
				throw response;
			});
	}

	#installDashboard(item: Item): Promise
	{
		return new Promise((resolve, reject) => {
			const status = item.getCustomData().get('status');
			if (status === 'N')
			{
				DashboardManager.installDashboard(item.id)
					.then((response) => resolve(response))
					.catch((error) => reject(error))
				;

				return;
			}
			resolve();
		});
	}

	#getDashboardEmbeddedData(dashboardId: number): Promise
	{
		return BX.ajax.runAction('biconnector.dashboard.getDashboardEmbeddedData', {
			data: {
				id: dashboardId,
				urlParams: this.#dashboardUrlParams,
			},
		});
	}

	#handleSearchClick()
	{
		this.#dialog.show();
	}

	#setExpanded(expanded: boolean): void
	{
		this.#selectorNode?.setAttribute('aria-expanded', expanded ? 'true' : 'false');
	}

	#returnFocus(): void
	{
		if (!this.#selectorNode?.isConnected || this.#isFocusElsewhere())
		{
			return;
		}

		this.#selectorNode.focus();
	}

	#returnFocusAfterLoad(): void
	{
		// The user has reopened the dialog while the report was loading: the focus stays in it.
		if (this.#dialog?.isOpen())
		{
			return;
		}

		this.#returnFocus();
	}

	#isFocusElsewhere(): boolean
	{
		const active = document.activeElement;
		if (!active || active === document.body || active === document.documentElement || !active.isConnected)
		{
			return false;
		}

		if (this.#dialog?.isRendered() && this.#dialog.getContainer().contains(active))
		{
			return false;
		}

		return active.getClientRects().length > 0;
	}

	#setTitle(text: string)
	{
		const title = Text.encode(text);
		this.#textNode.innerHTML = title;
		this.#textNode.title = title;
		document.title = title;
	}

	#handleCopyDashboard(event): Promise
	{
		const dashboard = event.data.dashboard;

		return new Promise((resolve) => {
			this.#setTitle(dashboard.title);
			this.#dialog = null;
			this.#dashboardId = dashboard.id;
			this.#initDialog(this.#selectorNode);
			EventEmitter.emit('BiConnector:DashboardSelector.onSelectDataLoaded', {
				item: dashboard,
				dashboardId: dashboard.id,
				credentials: dashboard,
			});
			resolve();
		});
	}

	#openTariffSlider(): void
	{
		(new FeaturePromoter({ code: 'limit_benefit_market_active' })).show();
	}
}

Reflection.namespace('BX.BIConnector').SupersetDashboardSelector = SupersetDashboardSelector;
