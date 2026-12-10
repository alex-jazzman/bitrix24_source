import { ajax as Ajax, Loc, Tag, Type } from 'main.core';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { Dialog, Item } from 'ui.entity-selector';
import { resolveErrorHtml } from 'biconnector.error-message';
import { LiveAnnouncer } from 'ui.a11y';

type Props = {
	targetNode: HTMLElement,
	onSend: Function,
	fileExtension: 'jpeg' | 'pdf',
	dashboardName: string,
	dashboardId: number,
	dashboardType: string,
	appId: number,
};

export class ChatSelector
{
	#props: Props;
	#dialog: Dialog;
	#sendInProgress: boolean = false;

	constructor(props: Props)
	{
		this.#props = props;
		this.#initDialog();
	}

	show(): void
	{
		this.#dialog.show();
	}

	#initDialog()
	{
		this.#dialog = new Dialog({
			id: 'biconnector-chat-selector',
			multiple: true,
			targetNode: this.#props.targetNode,
			offsetTop: 14,
			context: 'biconnector-chat-selector',
			popupOptions: {
				className: 'biconnector-chat-selector',
			},
			entities: this.#getSelectorEntities(),
			header: this.#getHeader(),
			footer: this.#getFooter(),
			footerOptions: {
				containerClass: 'ui-selector-footer-default biconnector-send-to-chat-footer-wrapper',
			},
			enableSearch: true,
			dropdownMode: true,
			showAvatars: true,
			compactView: true,
			dynamicLoad: true,
			events: {
				'Item:onBeforeSelect': (event: BaseEvent) => {
					const dialog: Dialog = event.getTarget();
					dialog.deselectAll();
				},
			},
		});
	}

	#handleOnFooterLinkClick()
	{
		const item = this.#dialog.selectedItems.values()?.next()?.value;
		if (!(item instanceof Item))
		{
			return;
		}

		if (!Type.isFunction(this.#props.onSend))
		{
			return;
		}

		if (this.#sendInProgress)
		{
			return;
		}

		this.#dialog.showLoader();
		const notificationStack = new BX.UI.Notification.Stack({
			id: 'send-dashboard',
			offsetX: 20,
			offsetY: 80,
		});

		this.#sendInProgress = true;
		this.#props.onSend()
			.then((response) => {
				return Ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.detail', 'sendDashboardToChat', {
					mode: 'ajax',
					data: {
						dialogId: item.id,
						content: response,
						dashboardName: this.#props.dashboardName,
						fileExtension: this.#props.fileExtension,
					},
				});
			})
			.then(() => {
				this.#dialog.hideLoader();
				this.#dialog.hide();
				BX.UI.Notification.Center.notify({
					content: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SUCCESS'),
					stack: notificationStack,
					autoHideDelay: 3000,
					// Heard once, from the announcement below: it also works where the balloons are silent.
					announce: false,
				});
				LiveAnnouncer.announce(Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SUCCESS'));
				ApacheSupersetAnalytics.sendAnalytics('share', 'dashboard_share', {
					status: 'success',
					type: this.#props.dashboardType,
					p1: ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#props.appId),
					p2: this.#props.dashboardId,
					p3: `ext_${this.#props.fileExtension}`,
				});
				this.#sendInProgress = false;
			})
			.catch((response) => {
				this.#dialog.hideLoader();
				const errorHtml = resolveErrorHtml(response, Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_ERROR'));
				BX.UI.Notification.Center.notify({
					content: errorHtml,
					stack: notificationStack,
					announce: false,
				});
				LiveAnnouncer.announce(this.#getPlainText(errorHtml));
				ApacheSupersetAnalytics.sendAnalytics('share', 'dashboard_share', {
					status: 'error',
					type: this.#props.dashboardType,
					p1: ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#props.appId),
					p2: this.#props.dashboardId,
					p3: `ext_${this.#props.fileExtension}`,
				});
				this.#sendInProgress = false;
			})
		;
	}

	#getPlainText(html: string): string
	{
		// The parsed document is inert: nothing of the markup runs or loads, only its text is read.
		const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';

		return text.trim();
	}

	#getHeader(): HTMLElement
	{
		return Tag.render`
			<span class="biconnector-send-to-chat-header">
				${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_RECEIVER')}
			</span>
		`;
	}

	#getFooter(): HTMLElement[]
	{
		return [
			Tag.render`
				<button
					type="button"
					class="biconnector-send-to-chat-footer"
					onclick="${this.#handleOnFooterLinkClick.bind(this)}"
				>
					<span class="ui-icon-set --send" aria-hidden="true" style="--ui-icon-set__icon-size: 32px; --ui-icon-set__icon-color: #2FC6F6; margin-right: 10px;">
					</span>
					<span class="biconnector-send-to-chat-footer-text">
						${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SEND')}
					</span>
				</button>
			`,
		];
	}

	#getSelectorEntities(): Array
	{
		return [
			{
				id: 'im-chat',
				options: {
					searchableChatTypes: ['C', 'L', 'O'],
					fillDialog: false,
				},
			},
			{
				id: 'user',
				options: {
					fillDialog: false,
				},
				filters: [
					{
						id: 'im.userDataFilter',
					},
				],
			},
			{
				id: 'im-recent',
				options: {
					limit: 100,
				},
			},
		];
	}
}
