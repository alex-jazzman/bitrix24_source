import { Dom, Tag, Type, Loc } from 'main.core';
import type { SkeletonConfig } from './type/skeleton-config';
import { DashboardManager } from 'biconnector.apache-superset-dashboard-manager';
import { EventEmitter } from 'main.core.events';
import { LoadingHint, SkeletonRenderer } from 'biconnector.apache-superset-dashboard-skeleton';
import { FocusMonitor, LiveAnnouncer } from 'ui.a11y';

const RELOAD_INTERVAL = 10000;
const HEARD_BEFORE_RELOAD_KEY = 'biconnector.dashboard.detail.heardBeforeReload';
// The stub of a failed import has no title of its own: its text is its heading.
const HINT_TITLE_SELECTOR = '.biconnector-dashboard__hint_title, [data-hint-heading]';

/**
 * Plain text of hint phrases for a screen reader: the markers of the hints and their markup are not heard,
 * and every phrase but the last one ends as a sentence.
 */
export function toAnnouncementText(...phrases: Array<?string>): string
{
	return phrases
		.map((phrase) => {
			const html = (phrase ?? '')
				.replaceAll('[dots]', '')
				.replaceAll('[br]', ' ')
				.replaceAll(/<br\s*\/?>/gi, ' ')
			;
			// The parsed document is inert: nothing of the markup runs or loads, only its text is read.
			const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';

			return text.replaceAll(/\s+/g, ' ').trim();
		})
		.filter((text) => text !== '')
		.map((text, index, texts) => {
			return index < texts.length - 1 && !/[.!?\u2026:]$/u.test(text) ? `${text}.` : text;
		})
		.join(' ')
	;
}

export class Skeleton
{
	#dashboardManager: DashboardManager;
	#periodicReload: boolean;
	#reloadInterval: ?number = null;
	#focusNextTitle: boolean = false;
	#announceSupersetStatus: boolean;
	#announcement: string = '';
	#hintNode: ?HTMLElement = null;
	#onPullEvent: ?Function = null;
	#onBatchStatusUpdate: ?Function = null;

	constructor(options: SkeletonConfig)
	{
		this.container = options.container ?? null;
		this.dashboardId = options.dashboardId;
		this.status = options.status;
		this.dashboardType = options.dashboardType;
		this.supersetStatus = options.supersetStatus;
		this.isFirstStartup = options.isFirstStartup;
		this.#dashboardManager = new DashboardManager();
		this.#periodicReload = options.periodicReload ?? false;
		this.#announceSupersetStatus = options.announceSupersetStatus ?? false;

		this.subscribeOnEvents();

		if (Type.isDomNode(this.container))
		{
			SkeletonRenderer.render(this.container);
			this.#hintNode = this.container.querySelector('.biconnector-dashboard__hint_container');
			// The page reloads itself while waiting: the status heard before the reload is not news.
			this.#announcement = this.#takeHeardBeforeReload();
			this.#changeContent(this.#getContent(this.status), this.#getAnnouncement());
			// The status is heard already, so the same one coming by pull is not told again.
			this.#announcement ||= this.#getSupersetAnnouncement(this.supersetStatus);
		}

		if (this.supersetStatus === 'READY' && this.status === 'N')
		{
			this.#installDashboard();
		}

		if (this.#periodicReload)
		{
			this.#keepHeardBeforeReload();
			this.#reloadInterval = setInterval(() => {
				window.location.reload();
			}, RELOAD_INTERVAL);
		}
	}

	subscribeOnEvents(): void
	{
		// eslint-disable-next-line no-unused-expressions
		BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
		this.#onPullEvent = (event) => {
			if (this.#isReplaced())
			{
				this.#unsubscribe();

				return;
			}

			const [eventName, eventData] = event.data;
			if (eventName === 'onSupersetStatusUpdated')
			{
				const status = eventData?.status;
				if (!status)
				{
					return;
				}

				switch (status)
				{
					case 'READY':
						this.#clearReloadInterval();
						setTimeout(this.#installDashboard.bind(this), 5000);
						break;
					case 'LOAD':
						this.#changeContent(this.#getLoadingContent(), this.#getLoadingAnnouncement());
						break;
					case 'ERROR':
						this.#clearReloadInterval();
						this.#changeContent(this.#getUnavailableSupersetHint(), this.#getSupersetAnnouncement(status));
						break;
					case 'LIMIT_EXCEEDED':
						this.#changeContent(this.#getLimitExceededHint(), this.#getSupersetAnnouncement(status));
						break;
					default:
						break;
				}
			}
		};
		EventEmitter.subscribe('onPullEvent-biconnector', this.#onPullEvent);

		this.#onBatchStatusUpdate = (event) => {
			if (this.#isReplaced())
			{
				this.#unsubscribe();

				return;
			}

			const data = event.getData();
			if (!data.dashboardList)
			{
				return;
			}

			const dashboardList = data.dashboardList;

			if (BX.SidePanel?.Instance)
			{
				BX.SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardDetail:onDashboardBatchStatusUpdate', { dashboardList });
			}

			for (const dashboard of dashboardList)
			{
				if (Number(dashboard.id) === this.dashboardId)
				{
					this.#onDashboardStatusUpdated(dashboard.status);
				}
			}
		};
		EventEmitter.subscribe(
			'BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate',
			this.#onBatchStatusUpdate,
		);
	}

	/**
	 * Another skeleton or the report has taken the place: this one neither shows nor tells anything any more.
	 */
	#isReplaced(): boolean
	{
		return this.#hintNode !== null && !this.#hintNode.isConnected;
	}

	#unsubscribe(): void
	{
		EventEmitter.unsubscribe('onPullEvent-biconnector', this.#onPullEvent);
		EventEmitter.unsubscribe(
			'BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate',
			this.#onBatchStatusUpdate,
		);
		this.#clearReloadInterval();
	}

	#installDashboard()
	{
		const dashboardManagerInstance = new DashboardManager();
		DashboardManager.installDashboard(this.dashboardId)
			.then(() => dashboardManagerInstance.getDashboardEmbeddedData(this.dashboardId))
			.then((response) => {
				const dashboard = response.data.dashboard;
				if (
					dashboard.embeddedUrl
					&& dashboard.embeddedUrl !== window.location.href
				)
				{
					window.location.href = dashboard.embeddedUrl;
				}
			})
			.catch(() => {
				this.#changeContent(this.#getFailedContent(), this.#getFailedAnnouncement());
				this.#clearReloadInterval();
			});
	}

	#onDashboardStatusUpdated(status: string): void
	{
		switch (status)
		{
			case DashboardManager.DASHBOARD_STATUS_DRAFT:
			case DashboardManager.DASHBOARD_STATUS_READY: {
				window.location.reload();
				break;
			}

			case DashboardManager.DASHBOARD_STATUS_LOAD: {
				this.#changeContent(this.#getLoadingContent(), this.#getLoadingAnnouncement());
				break;
			}

			case DashboardManager.DASHBOARD_STATUS_FAILED: {
				this.#clearReloadInterval();
				this.#changeContent(this.#getFailedContent(), this.#getFailedAnnouncement());
				break;
			}

			default:
				break;
		}
	}

	#getHeardBeforeReloadKey(): string
	{
		return `${HEARD_BEFORE_RELOAD_KEY}:${this.dashboardId}`;
	}

	/**
	 * The mark outlives one reload interval with a margin for the load of the page.
	 */
	#keepHeardBeforeReload(): void
	{
		if (this.#announcement === '')
		{
			return;
		}

		try
		{
			sessionStorage.setItem(this.#getHeardBeforeReloadKey(), JSON.stringify({
				text: this.#announcement,
				expires: Date.now() + RELOAD_INTERVAL * 2,
			}));
		}
		catch
		{
			// Without the storage every load of the page is heard.
		}
	}

	#takeHeardBeforeReload(): string
	{
		try
		{
			const key = this.#getHeardBeforeReloadKey();
			const mark = JSON.parse(sessionStorage.getItem(key) ?? 'null');
			sessionStorage.removeItem(key);
			// The report opened by the user anew is heard, whatever was heard on the page before.
			const [navigation] = performance.getEntriesByType('navigation');
			if (navigation?.type !== 'reload')
			{
				return '';
			}

			return Type.isStringFilled(mark?.text) && mark.expires > Date.now() ? mark.text : '';
		}
		catch
		{
			return '';
		}
	}

	#clearReloadInterval(): void
	{
		if (this.#reloadInterval)
		{
			clearInterval(this.#reloadInterval);
			this.#reloadInterval = null;
		}
	}

	/**
	 * A stub is heard once when it is shown. A stub that replaces the element in focus, or that the user has asked
	 * for, takes the focus to its title instead: the title is heard then, and an announcement would repeat it.
	 */
	#changeContent(innerContent: HTMLElement, announcement: string = ''): void
	{
		if (!this.#hintNode || this.#isReplaced())
		{
			return;
		}

		const active = document.activeElement;
		const isInHint = active !== null && this.#hintNode.contains(active);
		// A retry waits for its stub only while the focus is still lost: a user who moved on keeps the place.
		const isFocusLost = active === null || active === document.body;
		// The mouse keeps the page as is: the stub is announced then.
		const takesFocus = (isInHint || (this.#focusNextTitle && isFocusLost))
			&& FocusMonitor.Instance.getLastInputModality() !== 'pointer'
		;
		this.#focusNextTitle = false;

		Dom.clean(this.#hintNode);
		Dom.append(innerContent, this.#hintNode);

		// The server repeats the same status while waiting, the hint is redrawn, but heard once.
		const isRepeated = announcement === this.#announcement;
		this.#announcement = announcement;
		const title = takesFocus ? this.#hintNode.querySelector(HINT_TITLE_SELECTOR) : null;
		if (title)
		{
			title.focus({ preventScroll: true });
		}
		else if (announcement !== '' && !isRepeated)
		{
			LiveAnnouncer.announce(announcement);
		}

		if (announcement !== '' && this.#reloadInterval)
		{
			this.#keepHeardBeforeReload();
		}
	}

	#renderTitle(html: string): HTMLElement
	{
		return Tag.render`
			<h2 class="biconnector-dashboard__hint_title" tabindex="-1">${html}</h2>
		`;
	}

	/**
	 * The unavailable Superset is announced here only on a page without the detail one:
	 * the detail page tells it next to its embedding error.
	 */
	#getAnnouncement(): string
	{
		if (this.supersetStatus === 'LIMIT_EXCEEDED' || this.supersetStatus === 'ERROR')
		{
			return this.#announceSupersetStatus ? this.#getSupersetAnnouncement(this.supersetStatus) : '';
		}

		if (
			this.status === DashboardManager.DASHBOARD_STATUS_LOAD
			|| this.status === DashboardManager.DASHBOARD_STATUS_NOT_INSTALLED
		)
		{
			return this.#getLoadingAnnouncement();
		}

		if (this.status === DashboardManager.DASHBOARD_STATUS_FAILED)
		{
			return this.#getFailedAnnouncement();
		}

		return '';
	}

	#getSupersetAnnouncement(supersetStatus: string): string
	{
		if (supersetStatus === 'ERROR')
		{
			return toAnnouncementText(
				Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_UNAVAILABLE'),
				Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_UNAVAILABLE'),
			);
		}

		if (supersetStatus === 'LIMIT_EXCEEDED')
		{
			return toAnnouncementText(
				Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_LIMIT_EXCEEDED'),
				Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_LIMIT_EXCEEDED_MSGVER_1'),
			);
		}

		return '';
	}

	#getLoadingTitle(): string
	{
		return this.dashboardType === 'CUSTOM'
			? Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_CREATING')
			: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_MSGVER_2')
		;
	}

	#getLoadingAnnouncement(): string
	{
		return toAnnouncementText(this.#getLoadingTitle());
	}

	#getFailedAnnouncement(): string
	{
		return toAnnouncementText(Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_DESC'));
	}

	#getContent(): HTMLElement
	{
		if (this.supersetStatus === 'LIMIT_EXCEEDED')
		{
			return this.#getLimitExceededHint();
		}

		if (this.supersetStatus === 'ERROR')
		{
			return this.#getUnavailableSupersetHint();
		}

		if (
			this.status === DashboardManager.DASHBOARD_STATUS_LOAD
			|| this.status === DashboardManager.DASHBOARD_STATUS_NOT_INSTALLED
		)
		{
			return this.#getLoadingContent();
		}

		if (this.status === DashboardManager.DASHBOARD_STATUS_FAILED)
		{
			return this.#getFailedContent();
		}

		return '';
	}

	#getLoadingContent(): HTMLElement
	{
		let description = '';
		if (this.isFirstStartup)
		{
			description = this.dashboardType === 'CUSTOM'
				? Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_CREATING')
				: Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_MSGVER_2')
			;
		}

		const title: string = this.#getLoadingTitle();

		return LoadingHint.create({
			title,
			description,
			renderTitle: (html: string) => this.#renderTitle(html),
		});
	}

	#getFailedContent(): HTMLElement
	{
		const reloadBtn = Tag.render`
			<button class="ui-btn ui-btn-sm biconnector-dashboard__error_btn ui-btn-primary">
				${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_RELOAD_BTN')}
			</button>
		`;

		reloadBtn.onclick = () => {
			Dom.addClass(reloadBtn, 'ui-btn-wait');
			reloadBtn.setAttribute('disabled', 'true');
			// The disabled button drops the focus: the stub that comes after the retry takes it to its title.
			this.#focusNextTitle = true;
			this.#dashboardManager.restartDashboardImport(this.dashboardId).then(
				(response) => {
					const dashboardIds = response?.data?.restartedDashboardIds ?? [];
					const isRestarted = dashboardIds.some((id) => Number(id) === this.dashboardId);
					if (!isRestarted)
					{
						// A retry that did not start leaves no stub of its own: a later status must not take the focus.
						this.#focusNextTitle = false;

						return;
					}

					this.#changeContent(this.#getLoadingContent(), this.#getLoadingAnnouncement());
				},
			).catch(() => {
				this.#focusNextTitle = false;
			});
		};

		return Tag.render`
			<div class="biconnector-dashboard__hint biconnector-dashboard__hint__error">
				<div class="biconnector-dashboard__error__logo-wrapper">
					${this.#getErrorLogo()}
				</div>
				<div
					class="biconnector-dashboard__hint_desc biconnector-dashboard__error_desc"
					role="heading"
					aria-level="2"
					tabindex="-1"
					data-hint-heading
				>
					${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_DESC')}
				</div>
				${reloadBtn}
			</div>
		`;
	}

	#getUnavailableSupersetHint(): HTMLElement
	{
		return Tag.render`
			<div
				class="biconnector-dashboard__hint biconnector-dashboard__hint__unavailable"
				data-testid="biconnector-dashboard-detail-unavailable-hint"
			>
				<div class="biconnector-dashboard__error__logo-wrapper">
					${this.#getErrorLogo()}
				</div>
				${this.#renderTitle(Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_UNAVAILABLE'))}
				<div class="biconnector-dashboard__hint_desc">
					${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_UNAVAILABLE')}
				</div>
			</div>
		`;
	}

	#getErrorLogo(): HTMLElement {
		return Tag.render`
			<div class="biconnector-dashboard__error__logo"></div>
		`;
	}

	#getLimitExceededHint(): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-dashboard__hint biconnector-dashboard__limit__exceeded__warning">
				<div class="biconnector-dashboard__error__logo-wrapper">
					${this.#getWarningLogo()}
				</div>
				${this.#renderTitle(Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_LIMIT_EXCEEDED'))}
				<div class="biconnector-dashboard__hint_desc biconnector-dashboard__limit__exceeded__warning_desc">
					${Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_LIMIT_EXCEEDED_MSGVER_1').replaceAll('[br]', '<br>')}
				</div>
			</div>
		`;
	}

	#getWarningLogo(): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-dashboard__limit__exceeded__warning__logo"></div>
		`;
	}
}
