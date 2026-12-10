/* eslint-disable */
this.BX = this.BX || {};
this.BX.BIConnector = this.BX.BIConnector || {};
this.BX.BIConnector.ApacheSuperset = this.BX.BIConnector.ApacheSuperset || {};
(function (exports, main_core, main_core_events, main_popup, main_loader, main_date, biconnector_apacheSupersetDashboardManager, biconnector_apacheSupersetEmbeddedLoader, biconnector_apacheSupersetAnalytics, biconnector_apacheSupersetFeedbackForm, ui_entitySelector, biconnector_errorMessage, ui_a11y, biconnector_ahaMoment, biconnector_sharePopup, biconnector_aiDigestSetup, biconnector_apacheSupersetDashboardSkeleton) {
	'use strict';

	class ChatSelector {
		#props;
		#dialog;
		#sendInProgress = false;
		constructor(props) {
			this.#props = props;
			this.#initDialog();
		}
		show() {
			this.#dialog.show();
		}
		#initDialog() {
			this.#dialog = new ui_entitySelector.Dialog({
				id: 'biconnector-chat-selector',
				multiple: true,
				targetNode: this.#props.targetNode,
				offsetTop: 14,
				context: 'biconnector-chat-selector',
				popupOptions: {
					className: 'biconnector-chat-selector'
				},
				entities: this.#getSelectorEntities(),
				header: this.#getHeader(),
				footer: this.#getFooter(),
				footerOptions: {
					containerClass: 'ui-selector-footer-default biconnector-send-to-chat-footer-wrapper'
				},
				enableSearch: true,
				dropdownMode: true,
				showAvatars: true,
				compactView: true,
				dynamicLoad: true,
				events: {
					'Item:onBeforeSelect': event => {
						const dialog = event.getTarget();
						dialog.deselectAll();
					}
				}
			});
		}
		#handleOnFooterLinkClick() {
			const item = this.#dialog.selectedItems.values()?.next()?.value;
			if (!(item instanceof ui_entitySelector.Item)) {
				return;
			}
			if (!main_core.Type.isFunction(this.#props.onSend)) {
				return;
			}
			if (this.#sendInProgress) {
				return;
			}
			this.#dialog.showLoader();
			const notificationStack = new BX.UI.Notification.Stack({
				id: 'send-dashboard',
				offsetX: 20,
				offsetY: 80
			});
			this.#sendInProgress = true;
			this.#props.onSend().then(response => {
				return main_core.ajax.runComponentAction('bitrix:biconnector.apachesuperset.dashboard.detail', 'sendDashboardToChat', {
					mode: 'ajax',
					data: {
						dialogId: item.id,
						content: response,
						dashboardName: this.#props.dashboardName,
						fileExtension: this.#props.fileExtension
					}
				});
			}).then(() => {
				this.#dialog.hideLoader();
				this.#dialog.hide();
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SUCCESS'),
					stack: notificationStack,
					autoHideDelay: 3000,
					// Heard once, from the announcement below: it also works where the balloons are silent.
					announce: false
				});
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SUCCESS'));
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', 'dashboard_share', {
					status: 'success',
					type: this.#props.dashboardType,
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#props.appId),
					p2: this.#props.dashboardId,
					p3: `ext_${this.#props.fileExtension}`
				});
				this.#sendInProgress = false;
			}).catch(response => {
				this.#dialog.hideLoader();
				const errorHtml = biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_ERROR'));
				BX.UI.Notification.Center.notify({
					content: errorHtml,
					stack: notificationStack,
					announce: false
				});
				ui_a11y.LiveAnnouncer.announce(this.#getPlainText(errorHtml));
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', 'dashboard_share', {
					status: 'error',
					type: this.#props.dashboardType,
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#props.appId),
					p2: this.#props.dashboardId,
					p3: `ext_${this.#props.fileExtension}`
				});
				this.#sendInProgress = false;
			});
		}
		#getPlainText(html) {
			// The parsed document is inert: nothing of the markup runs or loads, only its text is read.
			const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
			return text.trim();
		}
		#getHeader() {
			return main_core.Tag.render`
			<span class="biconnector-send-to-chat-header">
				${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_RECEIVER')}
			</span>
		`;
		}
		#getFooter() {
			return [main_core.Tag.render`
				<button
					type="button"
					class="biconnector-send-to-chat-footer"
					onclick="${this.#handleOnFooterLinkClick.bind(this)}"
				>
					<span class="ui-icon-set --send" aria-hidden="true" style="--ui-icon-set__icon-size: 32px; --ui-icon-set__icon-color: #2FC6F6; margin-right: 10px;">
					</span>
					<span class="biconnector-send-to-chat-footer-text">
						${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_SEND')}
					</span>
				</button>
			`];
		}
		#getSelectorEntities() {
			return [{
				id: 'im-chat',
				options: {
					searchableChatTypes: ['C', 'L', 'O'],
					fillDialog: false
				}
			}, {
				id: 'user',
				options: {
					fillDialog: false
				},
				filters: [{
					id: 'im.userDataFilter'
				}]
			}, {
				id: 'im-recent',
				options: {
					limit: 100
				}
			}];
		}
	}

	const RELOAD_INTERVAL = 10000;
	const HEARD_BEFORE_RELOAD_KEY = 'biconnector.dashboard.detail.heardBeforeReload';
	// The stub of a failed import has no title of its own: its text is its heading.
	const HINT_TITLE_SELECTOR = '.biconnector-dashboard__hint_title, [data-hint-heading]';

	/**
	 * Plain text of hint phrases for a screen reader: the markers of the hints and their markup are not heard,
	 * and every phrase but the last one ends as a sentence.
	 */
	function toAnnouncementText(...phrases) {
		return phrases.map(phrase => {
			const html = (phrase ?? '').replaceAll('[dots]', '').replaceAll('[br]', ' ').replaceAll(/<br\s*\/?>/gi, ' ');
			// The parsed document is inert: nothing of the markup runs or loads, only its text is read.
			const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
			return text.replaceAll(/\s+/g, ' ').trim();
		}).filter(text => text !== '').map((text, index, texts) => {
			return index < texts.length - 1 && !/[.!?\u2026:]$/u.test(text) ? `${text}.` : text;
		}).join(' ');
	}
	class Skeleton {
		#dashboardManager;
		#periodicReload;
		#reloadInterval = null;
		#focusNextTitle = false;
		#announceSupersetStatus;
		#announcement = '';
		#hintNode = null;
		#onPullEvent = null;
		#onBatchStatusUpdate = null;
		constructor(options) {
			this.container = options.container ?? null;
			this.dashboardId = options.dashboardId;
			this.status = options.status;
			this.dashboardType = options.dashboardType;
			this.supersetStatus = options.supersetStatus;
			this.isFirstStartup = options.isFirstStartup;
			this.#dashboardManager = new biconnector_apacheSupersetDashboardManager.DashboardManager();
			this.#periodicReload = options.periodicReload ?? false;
			this.#announceSupersetStatus = options.announceSupersetStatus ?? false;
			this.subscribeOnEvents();
			if (main_core.Type.isDomNode(this.container)) {
				biconnector_apacheSupersetDashboardSkeleton.SkeletonRenderer.render(this.container);
				this.#hintNode = this.container.querySelector('.biconnector-dashboard__hint_container');
				// The page reloads itself while waiting: the status heard before the reload is not news.
				this.#announcement = this.#takeHeardBeforeReload();
				this.#changeContent(this.#getContent(this.status), this.#getAnnouncement());
				// The status is heard already, so the same one coming by pull is not told again.
				this.#announcement ||= this.#getSupersetAnnouncement(this.supersetStatus);
			}
			if (this.supersetStatus === 'READY' && this.status === 'N') {
				this.#installDashboard();
			}
			if (this.#periodicReload) {
				this.#keepHeardBeforeReload();
				this.#reloadInterval = setInterval(() => {
					window.location.reload();
				}, RELOAD_INTERVAL);
			}
		}
		subscribeOnEvents() {
			// eslint-disable-next-line no-unused-expressions
			BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
			this.#onPullEvent = event => {
				if (this.#isReplaced()) {
					this.#unsubscribe();
					return;
				}
				const [eventName, eventData] = event.data;
				if (eventName === 'onSupersetStatusUpdated') {
					const status = eventData?.status;
					if (!status) {
						return;
					}
					switch (status) {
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
					}
				}
			};
			main_core_events.EventEmitter.subscribe('onPullEvent-biconnector', this.#onPullEvent);
			this.#onBatchStatusUpdate = event => {
				if (this.#isReplaced()) {
					this.#unsubscribe();
					return;
				}
				const data = event.getData();
				if (!data.dashboardList) {
					return;
				}
				const dashboardList = data.dashboardList;
				if (BX.SidePanel?.Instance) {
					BX.SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardDetail:onDashboardBatchStatusUpdate', {
						dashboardList
					});
				}
				for (const dashboard of dashboardList) {
					if (Number(dashboard.id) === this.dashboardId) {
						this.#onDashboardStatusUpdated(dashboard.status);
					}
				}
			};
			main_core_events.EventEmitter.subscribe('BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', this.#onBatchStatusUpdate);
		}

		/**
		 * Another skeleton or the report has taken the place: this one neither shows nor tells anything any more.
		 */
		#isReplaced() {
			return this.#hintNode !== null && !this.#hintNode.isConnected;
		}
		#unsubscribe() {
			main_core_events.EventEmitter.unsubscribe('onPullEvent-biconnector', this.#onPullEvent);
			main_core_events.EventEmitter.unsubscribe('BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', this.#onBatchStatusUpdate);
			this.#clearReloadInterval();
		}
		#installDashboard() {
			const dashboardManagerInstance = new biconnector_apacheSupersetDashboardManager.DashboardManager();
			biconnector_apacheSupersetDashboardManager.DashboardManager.installDashboard(this.dashboardId).then(() => dashboardManagerInstance.getDashboardEmbeddedData(this.dashboardId)).then(response => {
				const dashboard = response.data.dashboard;
				if (dashboard.embeddedUrl && dashboard.embeddedUrl !== window.location.href) {
					window.location.href = dashboard.embeddedUrl;
				}
			}).catch(() => {
				this.#changeContent(this.#getFailedContent(), this.#getFailedAnnouncement());
				this.#clearReloadInterval();
			});
		}
		#onDashboardStatusUpdated(status) {
			switch (status) {
				case biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_DRAFT:
				case biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_READY:
					{
						window.location.reload();
						break;
					}
				case biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_LOAD:
					{
						this.#changeContent(this.#getLoadingContent(), this.#getLoadingAnnouncement());
						break;
					}
				case biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_FAILED:
					{
						this.#clearReloadInterval();
						this.#changeContent(this.#getFailedContent(), this.#getFailedAnnouncement());
						break;
					}
			}
		}
		#getHeardBeforeReloadKey() {
			return `${HEARD_BEFORE_RELOAD_KEY}:${this.dashboardId}`;
		}

		/**
		 * The mark outlives one reload interval with a margin for the load of the page.
		 */
		#keepHeardBeforeReload() {
			if (this.#announcement === '') {
				return;
			}
			try {
				sessionStorage.setItem(this.#getHeardBeforeReloadKey(), JSON.stringify({
					text: this.#announcement,
					expires: Date.now() + RELOAD_INTERVAL * 2
				}));
			} catch {
				// Without the storage every load of the page is heard.
			}
		}
		#takeHeardBeforeReload() {
			try {
				const key = this.#getHeardBeforeReloadKey();
				const mark = JSON.parse(sessionStorage.getItem(key) ?? 'null');
				sessionStorage.removeItem(key);
				// The report opened by the user anew is heard, whatever was heard on the page before.
				const [navigation] = performance.getEntriesByType('navigation');
				if (navigation?.type !== 'reload') {
					return '';
				}
				return main_core.Type.isStringFilled(mark?.text) && mark.expires > Date.now() ? mark.text : '';
			} catch {
				return '';
			}
		}
		#clearReloadInterval() {
			if (this.#reloadInterval) {
				clearInterval(this.#reloadInterval);
				this.#reloadInterval = null;
			}
		}

		/**
		 * A stub is heard once when it is shown. A stub that replaces the element in focus, or that the user has asked
		 * for, takes the focus to its title instead: the title is heard then, and an announcement would repeat it.
		 */
		#changeContent(innerContent, announcement = '') {
			if (!this.#hintNode || this.#isReplaced()) {
				return;
			}
			const active = document.activeElement;
			const isInHint = active !== null && this.#hintNode.contains(active);
			// A retry waits for its stub only while the focus is still lost: a user who moved on keeps the place.
			const isFocusLost = active === null || active === document.body;
			// The mouse keeps the page as is: the stub is announced then.
			const takesFocus = (isInHint || this.#focusNextTitle && isFocusLost) && ui_a11y.FocusMonitor.Instance.getLastInputModality() !== 'pointer';
			this.#focusNextTitle = false;
			main_core.Dom.clean(this.#hintNode);
			main_core.Dom.append(innerContent, this.#hintNode);

			// The server repeats the same status while waiting, the hint is redrawn, but heard once.
			const isRepeated = announcement === this.#announcement;
			this.#announcement = announcement;
			const title = takesFocus ? this.#hintNode.querySelector(HINT_TITLE_SELECTOR) : null;
			if (title) {
				title.focus({
					preventScroll: true
				});
			} else if (announcement !== '' && !isRepeated) {
				ui_a11y.LiveAnnouncer.announce(announcement);
			}
			if (announcement !== '' && this.#reloadInterval) {
				this.#keepHeardBeforeReload();
			}
		}
		#renderTitle(html) {
			return main_core.Tag.render`
			<h2 class="biconnector-dashboard__hint_title" tabindex="-1">${html}</h2>
		`;
		}

		/**
		 * The unavailable Superset is announced here only on a page without the detail one:
		 * the detail page tells it next to its embedding error.
		 */
		#getAnnouncement() {
			if (this.supersetStatus === 'LIMIT_EXCEEDED' || this.supersetStatus === 'ERROR') {
				return this.#announceSupersetStatus ? this.#getSupersetAnnouncement(this.supersetStatus) : '';
			}
			if (this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_LOAD || this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_NOT_INSTALLED) {
				return this.#getLoadingAnnouncement();
			}
			if (this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_FAILED) {
				return this.#getFailedAnnouncement();
			}
			return '';
		}
		#getSupersetAnnouncement(supersetStatus) {
			if (supersetStatus === 'ERROR') {
				return toAnnouncementText(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_UNAVAILABLE'), main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_UNAVAILABLE'));
			}
			if (supersetStatus === 'LIMIT_EXCEEDED') {
				return toAnnouncementText(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_LIMIT_EXCEEDED'), main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_LIMIT_EXCEEDED_MSGVER_1'));
			}
			return '';
		}
		#getLoadingTitle() {
			return this.dashboardType === 'CUSTOM' ? main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_CREATING') : main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_MSGVER_2');
		}
		#getLoadingAnnouncement() {
			return toAnnouncementText(this.#getLoadingTitle());
		}
		#getFailedAnnouncement() {
			return toAnnouncementText(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_DESC'));
		}
		#getContent() {
			if (this.supersetStatus === 'LIMIT_EXCEEDED') {
				return this.#getLimitExceededHint();
			}
			if (this.supersetStatus === 'ERROR') {
				return this.#getUnavailableSupersetHint();
			}
			if (this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_LOAD || this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_NOT_INSTALLED) {
				return this.#getLoadingContent();
			}
			if (this.status === biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_FAILED) {
				return this.#getFailedContent();
			}
			return '';
		}
		#getLoadingContent() {
			let description = '';
			if (this.isFirstStartup) {
				description = this.dashboardType === 'CUSTOM' ? main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_CREATING') : main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_MSGVER_2');
			}
			const title = this.#getLoadingTitle();
			return biconnector_apacheSupersetDashboardSkeleton.LoadingHint.create({
				title,
				description,
				renderTitle: html => this.#renderTitle(html)
			});
		}
		#getFailedContent() {
			const reloadBtn = main_core.Tag.render`
			<button class="ui-btn ui-btn-sm biconnector-dashboard__error_btn ui-btn-primary">
				${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_RELOAD_BTN')}
			</button>
		`;
			reloadBtn.onclick = () => {
				main_core.Dom.addClass(reloadBtn, 'ui-btn-wait');
				reloadBtn.setAttribute('disabled', 'true');
				// The disabled button drops the focus: the stub that comes after the retry takes it to its title.
				this.#focusNextTitle = true;
				this.#dashboardManager.restartDashboardImport(this.dashboardId).then(response => {
					const dashboardIds = response?.data?.restartedDashboardIds ?? [];
					const isRestarted = dashboardIds.some(id => Number(id) === this.dashboardId);
					if (!isRestarted) {
						// A retry that did not start leaves no stub of its own: a later status must not take the focus.
						this.#focusNextTitle = false;
						return;
					}
					this.#changeContent(this.#getLoadingContent(), this.#getLoadingAnnouncement());
				}).catch(() => {
					this.#focusNextTitle = false;
				});
			};
			return main_core.Tag.render`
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
					${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_ERROR_DESC')}
				</div>
				${reloadBtn}
			</div>
		`;
		}
		#getUnavailableSupersetHint() {
			return main_core.Tag.render`
			<div
				class="biconnector-dashboard__hint biconnector-dashboard__hint__unavailable"
				data-testid="biconnector-dashboard-detail-unavailable-hint"
			>
				<div class="biconnector-dashboard__error__logo-wrapper">
					${this.#getErrorLogo()}
				</div>
				${this.#renderTitle(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_UNAVAILABLE'))}
				<div class="biconnector-dashboard__hint_desc">
					${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_UNAVAILABLE')}
				</div>
			</div>
		`;
		}
		#getErrorLogo() {
			return main_core.Tag.render`
			<div class="biconnector-dashboard__error__logo"></div>
		`;
		}
		#getLimitExceededHint() {
			return main_core.Tag.render`
			<div class="biconnector-dashboard__hint biconnector-dashboard__limit__exceeded__warning">
				<div class="biconnector-dashboard__error__logo-wrapper">
					${this.#getWarningLogo()}
				</div>
				${this.#renderTitle(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_LIMIT_EXCEEDED'))}
				<div class="biconnector-dashboard__hint_desc biconnector-dashboard__limit__exceeded__warning_desc">
					${main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_LIMIT_EXCEEDED_MSGVER_1').replaceAll('[br]', '<br>')}
				</div>
			</div>
		`;
		}
		#getWarningLogo() {
			return main_core.Tag.render`
			<div class="biconnector-dashboard__limit__exceeded__warning__logo"></div>
		`;
		}
	}

	const COMPACT_HEADER_CLASS = 'dashboard-header--compact';
	const MEASURING_HEADER_CLASS = 'dashboard-header--measuring';
	const HEADER_FIT_SAFETY = 8;
	const ONBOARDING_EXTENSION = 'biconnector.dashboard-onboarding';
	// Mirrors OnboardingMode.None of the onboarding extension, which is not loaded to read it.
	const ONBOARDING_MODE_NONE = 'none';
	const EMBED_READY_EVENT = 'biconnector:dashboard-embed-ready';
	const EMBED_ERROR_EVENT = 'biconnector:dashboard-embed-error';
	const SHARE_SETTING_CHANGE_EVENT = 'BIConnector.ShareSetting:onChange';
	class DetailInstance {
		#dashboardManager;
		#dashboardNode;
		#frameNode;
		#embeddedParams;
		#embeddedLoader;
		#embeddedBridge = null;
		#embeddedDebugMode;
		#isEmbedReady = false;
		#embedAttempt = 0;
		#canExport;
		#canEdit;
		#lockWarningDismissed = false;
		#canShare;
		#shareData;
		#isShareBanned;
		#digestSetup;
		#chartAnalysisConfig;
		#chartAnalysisSession = null;
		#moreMenu = null;
		#shareMenu = null;
		#infoAhaMoment;
		#infoAhaMomentOptions;
		#dashboardSavedEventName;
		#onDashboardSavedHandler;
		#onShareSettingChangeHandler;
		#sharePopup;
		#dashboardOnboardingConfig;
		#dashboardOnboarding;
		#dashboardOnboardingPromise;
		#agentConnection;
		#agentConnectionLoadPromise = null;
		#compactHintAbort;
		#headerNode;
		#headerTitleText;
		#headerButtons;
		#headerChromeWidth = 0;
		#buttonsExpandedWidth = 0;
		#headerResizeObserver;
		#headerTitleObserver;
		constructor(config) {
			this.#dashboardNode = document.getElementById(config.appNodeId);
			if (!main_core.Type.isDomNode(this.#dashboardNode)) {
				const errorMsg = `Cannot init superset dashboard. Node with ID ${config.appNodeId} does not exists`;
				throw new Error(errorMsg);
			}
			this.#dashboardManager = new biconnector_apacheSupersetDashboardManager.DashboardManager();
			this.#canExport = config.canExport === 'Y';
			this.#canEdit = config.canEdit === 'Y';
			this.#canShare = config.canShare === 'Y';
			this.#shareData = config.shareData ?? null;
			this.#isShareBanned = config.isShareBanned === 'Y';
			this.#digestSetup = config.digestSetup ?? null;
			this.#chartAnalysisConfig = config.chartAnalysis ?? null;
			this.#embeddedParams = config.dashboardEmbeddedParams;
			this.#embeddedDebugMode = config.embeddedDebugMode;
			this.#infoAhaMomentOptions = config.infoAhaMoment ?? null;
			this.#dashboardSavedEventName = 'BIConnector.CreateForm:onDashboardSaved';
			this.#onDashboardSavedHandler = this.#onDashboardSaved.bind(this);
			this.#onShareSettingChangeHandler = this.#onShareSettingChange.bind(this);
			this.#frameNode = this.#dashboardNode.querySelector('.dashboard-iframe');
			this.#dashboardOnboardingConfig = main_core.Type.isPlainObject(config.dashboardOnboarding) ? config.dashboardOnboarding : null;
			this.#subscribeEvents();
			this.#initSkipLink();
			this.#initHeaderButtons();
			this.#initAgentConnection(config);
			if (!BX.BIConnector.LimitLockPopup) {
				this.#initFrame(this.#embeddedParams);
			}
			biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('view', 'report_view', {
				c_element: config.analyticSource,
				status: 'success',
				type: this.#embeddedParams.type.toLowerCase(),
				p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
				p2: this.#embeddedParams.id,
				...(config.analyticScope && {
					p3: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildScopeForAnalyticRequest(config.analyticScope)
				}),
				p4: this.#embeddedParams.isUseExternalDatasets ?? false
			});
		}
		#subscribeEvents() {
			const eventBus = this.#getEventBus();
			if (main_core.Type.isFunction(eventBus?.unsubscribe)) {
				eventBus.unsubscribe(this.#dashboardSavedEventName, this.#onDashboardSavedHandler);
				eventBus.unsubscribe(SHARE_SETTING_CHANGE_EVENT, this.#onShareSettingChangeHandler);
			}
			if (main_core.Type.isFunction(eventBus?.subscribe)) {
				eventBus.subscribe(this.#dashboardSavedEventName, this.#onDashboardSavedHandler);
				eventBus.subscribe(SHARE_SETTING_CHANGE_EVENT, this.#onShareSettingChangeHandler);
			}
			main_core_events.EventEmitter.subscribe('BiConnector:DashboardSelector.onSelect', event => {
				this.#embeddedBridge = null;
				main_core.Dom.clean(this.#frameNode);
				this.#syncSkipLink();
				BX.BIConnector.ApacheSuperset.Dashboard.Detail.createSkeleton({
					container: this.#frameNode,
					status: biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_LOAD
				});
			});
			main_core_events.EventEmitter.subscribe('BiConnector:DashboardSelector.onSelectDataLoaded', event => {
				main_core.Dom.clean(this.#frameNode);
				// The onboarding is decided per page load for one certain report: its steps and
				// rights come from the server config of that report. The selector replaces the
				// report without a reload, so the orchestrator is dropped instead of being reused -
				// otherwise the tour would keep pointing at the previous report and the menu would
				// offer to replay it. The next page load decides the onboarding anew.
				this.#dashboardOnboarding?.destroy();
				this.#dashboardOnboarding = null;
				this.#dashboardOnboardingConfig = null;
				this.#dashboardOnboardingPromise = null;
				this.#embeddedParams = event.data.credentials;
				this.#canEdit = this.#embeddedParams.canEdit;
				this.#canExport = this.#embeddedParams.canExport;
				this.#updateTitle(this.#embeddedParams.title);
				this.#canShare = this.#embeddedParams.canShare ?? false;
				this.#shareData = this.#embeddedParams.shareData ?? null;
				this.#isShareBanned = this.#embeddedParams.isShareBanned === true;
				this.#sharePopup = null;
				let historyUrl = this.#embeddedParams.embeddedUrl;
				this.#initFrame(this.#embeddedParams);
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('view', 'report_view', {
					c_element: 'selector',
					status: 'success',
					type: this.#embeddedParams.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
					p2: this.#embeddedParams.id,
					p4: this.#embeddedParams.isUseExternalDatasets ?? false
				});
				top.window.history.pushState(null, '', historyUrl);
				this.#initHeaderButtons();
			});
			main_core_events.EventEmitter.subscribe('BiConnector:LimitPopup.Warning.onClose', event => {
				this.#lockWarningDismissed = true;
				this.#initFrame(this.#embeddedParams);
				this.#initHeaderButtons();
			});
			main_core_events.EventEmitter.subscribe('BX.BIConnector.Settings:onAfterSave', () => {
				this.#reloadGridAfterSliderClose();
			});
			main_core_events.EventEmitter.subscribe('BIConnector.SharePopup:onShareActivated', event => {
				if (event.data.dashboardId === this.#embeddedParams.id) {
					this.#shareData = {
						...this.#shareData,
						isActive: true
					};
				}
			});
			main_core_events.EventEmitter.subscribe('BIConnector.SharePopup:onShareDeactivated', event => {
				if (event.data.dashboardId === this.#embeddedParams.id) {
					this.#shareData = {
						...this.#shareData,
						isActive: false
					};
				}
			});
			main_core.Event.bind(window, 'message', this.#postOptionsForFilter.bind(this));
			main_core.Event.bind(window, 'unload', this.#onWindowUnload.bind(this));
		}
		#getEventBus() {
			return window.top?.BX?.Event?.EventEmitter ?? main_core_events.EventEmitter;
		}
		#onWindowUnload() {
			const eventBus = this.#getEventBus();
			if (main_core.Type.isFunction(eventBus?.unsubscribe)) {
				eventBus.unsubscribe(this.#dashboardSavedEventName, this.#onDashboardSavedHandler);
				eventBus.unsubscribe(SHARE_SETTING_CHANGE_EVENT, this.#onShareSettingChangeHandler);
			}
		}
		#onDashboardSaved(event) {
			const rawData = event && main_core.Type.isFunction(event.getData) ? event.getData() : null;
			const data = Array.isArray(rawData) ? rawData[0] : rawData;
			const dashboardId = main_core.Text.toNumber(data?.dashboard?.id);
			const title = data?.dashboard?.title;
			const isEditMode = data?.isEditMode === true;
			if (!isEditMode || dashboardId <= 0 || dashboardId !== this.#embeddedParams.id || !main_core.Type.isStringFilled(title)) {
				return;
			}
			this.#updateTitle(title);
		}
		#updateTitle(title) {
			this.#embeddedParams = {
				...this.#embeddedParams,
				title
			};
			BX.ajax?.UpdatePageTitle?.(title);
			BX.ajax?.UpdateWindowTitle?.(title);
			const titleNode = this.#dashboardNode.querySelector('#dashboard-selector-text');
			if (main_core.Type.isDomNode(titleNode)) {
				titleNode.textContent = title;
				titleNode.setAttribute('title', title);
			}
			const headingNode = this.#dashboardNode.querySelector('h1.dashboard-visually-hidden');
			if (main_core.Type.isDomNode(headingNode)) {
				headingNode.textContent = title;
			}
			this.#frameNode.querySelector('iframe')?.setAttribute('title', title);
		}

		/**
		 * «Перейти к отчёту» stands between the header and the report: it gives the focus to the frame itself.
		 * A stub in place of the frame leaves the link nowhere to lead, so it is shown with a ready frame only.
		 */
		#initSkipLink() {
			const link = this.#getSkipLink();
			if (!link) {
				return;
			}
			this.#syncSkipLink();
			main_core.Event.bind(link, 'click', event => {
				event.preventDefault();
				// The ring is drawn on the container of the frame: the portal cannot see the focus inside the frame of
				// another domain, while the next Tab leaves the container for the frame and takes the ring away.
				this.#frameNode.focus();
			});
		}
		#getSkipLink() {
			return this.#dashboardNode.querySelector('.dashboard-skip-to-report');
		}
		#syncSkipLink() {
			const link = this.#getSkipLink();
			if (link) {
				link.hidden = !this.#isEmbedReady || this.#frameNode.querySelector('iframe') === null;
			}
		}

		/**
		 * Readable embedding state for subscribers appearing after the event: events are not buffered.
		 */
		isEmbedReady() {
			return this.#isEmbedReady;
		}

		/**
		 * The report card hint is older than any announcement and keeps the surface to itself.
		 */
		isInfoHintShown() {
			return this.#infoAhaMoment?.isShown === true;
		}
		#initFrame(embeddedParams) {
			// selecting another report re-runs the embedding, so the state starts over
			this.#isEmbedReady = false;
			this.#syncSkipLink();
			// A hung attempt keeps running after another report replaces it, so every attempt is
			// numbered: only the current one is allowed to touch the frame and the ready state.
			++this.#embedAttempt;
			this.#embeddedBridge = null;
			this.#destroyChartAnalysis();
			if (!embeddedParams.uuid || !embeddedParams.supersetDomain) {
				BX.BIConnector.ApacheSuperset.Dashboard.Detail.createSkeleton({
					container: this.#frameNode,
					supersetStatus: 'ERROR'
				});
				this.#emitEmbedError();
				return;
			}
			const dashboardParams = {
				id: embeddedParams.uuid,
				// given by the Superset embedding UI
				title: main_core.Text.decode(embeddedParams.title),
				// the template gives it escaped for HTML
				supersetDomain: embeddedParams.supersetDomain,
				mountPoint: this.#frameNode,
				// any html element that can contain an iframe
				fetchGuestToken: embeddedParams.guestToken,
				debug: this.#embeddedDebugMode,
				dashboardUiConfig: {
					// dashboard UI config: hideTitle, hideTab, ...etc.
					hideTitle: true,
					hideTab: true,
					hideChartControls: true,
					filters: {
						expanded: true,
						visible: true,
						nativeFilters: embeddedParams.nativeFilters
					},
					urlParams: embeddedParams.urlParams ?? {}
				}
			};
			const embeddedLoader = new biconnector_apacheSupersetEmbeddedLoader.ApacheSupersetEmbeddedLoader(dashboardParams);
			this.#embeddedLoader = embeddedLoader;
			embeddedLoader.embedDashboard().then(bridge => {
				// a frame of the report the user has already left must not answer for the current one
				if (this.#embeddedLoader === embeddedLoader) {
					this.#embeddedBridge = bridge;
					this.#attachChartAnalysis(embeddedLoader, embeddedParams);
				}
				this.#onEmbedReady();
			}).catch(() => this.#onEmbedError());
		}
		#onEmbedReady() {
			this.#isEmbedReady = true;
			this.#syncSkipLink();
			main_core_events.EventEmitter.emit(EMBED_READY_EVENT, {});
			this.#startDashboardOnboarding();
		}
		#onEmbedError() {
			const iframe = this.#frameNode.querySelector('iframe');
			const active = document.activeElement;
			const isFocusLost = !active || active === document.body || iframe !== null && active === iframe;
			this.#isEmbedReady = false;
			this.#embeddedBridge = null;
			this.#destroyChartAnalysis();
			main_core.Dom.clean(this.#frameNode);
			this.#syncSkipLink();
			BX.BIConnector.ApacheSuperset.Dashboard.Detail.createSkeleton({
				container: this.#frameNode,
				supersetStatus: 'ERROR'
			});

			// The title in focus is heard by itself: the failure is announced only when the focus stays where it is.
			// The mouse keeps the page as is: the failure is only announced then.
			const canMoveFocus = isFocusLost && ui_a11y.FocusMonitor.Instance.getLastInputModality() !== 'pointer';
			const titleNode = canMoveFocus ? this.#frameNode.querySelector('.biconnector-dashboard__hint_title') : null;
			if (titleNode) {
				titleNode.focus({
					preventScroll: true
				});
			}
			this.#emitEmbedError(!titleNode);

			// A silent Superset gets no tour - the onboarding itself decides that by the embed
			// state. The empty-draft card does not depend on the embed, so this path still starts it.
			this.#startDashboardOnboarding();
		}

		/**
		 * The skeleton of the error stays silent: the failure is heard once, from here or by the focus on its title.
		 */
		#emitEmbedError(announce = true) {
			main_core_events.EventEmitter.emit(EMBED_ERROR_EVENT, {});
			if (announce) {
				ui_a11y.LiveAnnouncer.announce(toAnnouncementText(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_TITLE_UNAVAILABLE'), main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HINT_DESC_UNAVAILABLE')));
			}
		}

		// The server checked the chart analysis gate for the report of the page only, so another report opened
		// without a reload stays without it.
		#attachChartAnalysis(embeddedLoader, embeddedParams) {
			const config = this.#chartAnalysisConfig;
			const launcher = BX.BIConnector?.BitrixGptLauncher?.getInstance?.() ?? null;
			if (!config || main_core.Text.toInteger(embeddedParams.id) !== main_core.Text.toInteger(config.dashboardId) || !launcher) {
				return;
			}
			main_core.Runtime.loadExtension('biconnector.chart-analysis').then(extension => {
				if (this.#embeddedLoader !== embeddedLoader || !main_core.Type.isFunction(extension.ChartAnalysis?.attach)) {
					return null;
				}
				return extension.ChartAnalysis.attach({
					loader: embeddedLoader,
					launcher,
					config
				});
			}).then(session => {
				if (!session) {
					return;
				}
				if (this.#embeddedLoader === embeddedLoader) {
					this.#chartAnalysisSession = session;
				} else {
					session.destroy();
				}
			}).catch(error => {
				console.error('BIConnector: chart analysis is not available', error);
			});
		}
		#destroyChartAnalysis() {
			this.#chartAnalysisSession?.destroy();
			this.#chartAnalysisSession = null;
		}
		#initHeaderButtons() {
			this.#initMoreMenu();
			this.#initShareButton();
			this.#initInfoButton();
			this.#initAdaptiveHeader();
			this.#initCompactHints();
		}

		// Raised once and outside #initHeaderButtons(): the connection is portal-wide, not report-wide, so
		// switching the report neither raises a second facade nor asks the server anything. The page of the
		// report reaches the server for this action not once: whoever may not connect learns it from the popup,
		// which tells the refusal of the server in its own screen.
		#initAgentConnection(config) {
			const button = this.#dashboardNode.querySelector('.dashboard-header-buttons-connect-agent');
			if (config.mcpBiConnection !== true || !button) {
				return;
			}
			main_core.Event.bind(button, 'click', () => {
				void this.#showAgentConnection(button);
			});
		}
		async #showAgentConnection(button) {
			let agentConnection = null;
			try {
				agentConnection = await this.#loadAgentConnection(button);
			} catch {
				return;
			}
			if (main_core.Type.isFunction(agentConnection?.show)) {
				agentConnection.show();
			}
		}

		// The extension of the popup is loaded at the press of the action and never at the drawing of the page.
		#loadAgentConnection(button) {
			if (this.#agentConnection) {
				return Promise.resolve(this.#agentConnection);
			}
			if (this.#agentConnectionLoadPromise) {
				return this.#agentConnectionLoadPromise;
			}
			this.#agentConnectionLoadPromise = main_core.Runtime.loadExtension('biconnector.ai-agent-connection').then(extension => {
				const AgentConnection = extension.AiAgentConnection;
				if (!main_core.Type.isFunction(AgentConnection)) {
					return null;
				}
				this.#agentConnection = new AgentConnection({
					anchor: button
				});
				return this.#agentConnection;
			}).finally(() => {
				this.#agentConnectionLoadPromise = null;
			});
			return this.#agentConnectionLoadPromise;
		}
		#initAdaptiveHeader() {
			const header = this.#dashboardNode.querySelector('.dashboard-header');
			const titleSection = this.#dashboardNode.querySelector('.dashboard-header-title-section');
			const titleText = this.#dashboardNode.querySelector('#dashboard-selector-text');
			const selector = this.#dashboardNode.querySelector('#dashboard-selector');
			const buttons = this.#dashboardNode.querySelector('.dashboard-header-buttons');
			if (!header || !titleSection || !titleText || !selector || !buttons) {
				return;
			}
			this.#headerResizeObserver?.disconnect();
			this.#headerTitleObserver?.disconnect();
			this.#headerNode = header;
			this.#headerTitleText = titleText;
			this.#headerButtons = buttons;
			this.#measureHeaderMetrics(titleSection, selector);
			this.#evaluateHeaderCompact();
			this.#headerResizeObserver = new ResizeObserver(() => this.#evaluateHeaderCompact());
			this.#headerResizeObserver.observe(header);
			this.#headerTitleObserver = new MutationObserver(() => this.#evaluateHeaderCompact());
			this.#headerTitleObserver.observe(titleText, {
				characterData: true,
				childList: true,
				subtree: true
			});
			if (document.fonts && document.fonts.ready) {
				document.fonts.ready.then(() => {
					if (!this.#headerNode) {
						return;
					}
					this.#measureHeaderMetrics(titleSection, selector);
					this.#evaluateHeaderCompact();
				});
			}
		}
		#measureHeaderMetrics(titleSection, selector) {
			const outer = (el, ...sides) => {
				if (!el) {
					return 0;
				}
				const cs = window.getComputedStyle(el);
				return el.getBoundingClientRect().width + sides.reduce((sum, side) => sum + (parseFloat(cs[side]) || 0), 0);
			};
			this.#headerNode.classList.add(MEASURING_HEADER_CLASS);
			const logoOuter = outer(titleSection.querySelector('.dashboard-header-logo'), 'marginRight');
			const chevronOuter = outer(selector.querySelector('.dashboard-header-selector-icon'), 'marginLeft', 'marginRight');
			this.#headerChromeWidth = logoOuter + chevronOuter + HEADER_FIT_SAFETY;
			this.#buttonsExpandedWidth = this.#headerButtons.getBoundingClientRect().width;
			this.#headerNode.classList.remove(MEASURING_HEADER_CLASS);
		}
		#evaluateHeaderCompact() {
			if (!this.#headerNode || !this.#headerTitleText) {
				return;
			}
			const needed = this.#headerChromeWidth + this.#headerTitleText.scrollWidth + this.#buttonsExpandedWidth;
			this.#headerNode.classList.toggle(COMPACT_HEADER_CLASS, needed > this.#headerNode.clientWidth);
		}
		#initCompactHints() {
			if (this.#compactHintAbort) {
				this.#compactHintAbort.abort();
			}
			this.#compactHintAbort = new AbortController();
			const {
				signal
			} = this.#compactHintAbort;
			let hintAnchor = null;
			const hide = () => {
				if (hintAnchor && BX?.UI?.Hint && main_core.Type.isFunction(BX.UI.Hint.hide)) {
					BX.UI.Hint.hide(hintAnchor);
					hintAnchor = null;
				}
			};
			const buttons = this.#dashboardNode.querySelectorAll('.dashboard-header-buttons [data-compact-hint]');
			buttons.forEach(button => {
				const label = button.querySelector('.dashboard-header-button-label');
				const hintText = button.getAttribute('data-compact-hint') || '';
				button.addEventListener('mouseenter', () => {
					if (!hintText || label && label.offsetWidth > 0) {
						return;
					}
					if (!BX?.UI?.Hint || !main_core.Type.isFunction(BX.UI.Hint.show)) {
						return;
					}
					hintAnchor = button;
					BX.UI.Hint.show(button, hintText, false, false);
				}, {
					signal
				});
				button.addEventListener('mouseleave', hide, {
					signal
				});
				button.addEventListener('click', hide, {
					signal
				});
			});
		}
		#getMenuA11yOptions(button, getMenu) {
			// main.popup hides a menu by a click on the document, and a click in a frame never reaches it: the
			// window only loses the focus to the frame.
			let unbindFrameFocus = null;
			const stopClosingOnFrameFocus = () => {
				unbindFrameFocus?.();
				unbindFrameFocus = null;
			};
			const getFocusTraps = menu => {
				if (!menu) {
					return [];
				}
				const traps = menu.getFocusTrap() ? [menu.getFocusTrap()] : [];
				menu.getMenuItems().forEach(item => {
					traps.push(...getFocusTraps(item.getSubMenu()));
				});
				return traps;
			};

			// A submenu closes first and returns the focus to its item in the menu, and the trap of the menu then
			// takes it back to the button: the focus leaves the report. Closing by Esc or by an item keeps the return.
			const closeKeepingFocus = popup => {
				const traps = getFocusTraps(getMenu());
				traps.forEach(trap => trap.setRestoreFocus(false));
				try {
					popup.close();
				} finally {
					traps.forEach(trap => trap.setRestoreFocus(null));
				}
			};
			const closeOnFrameFocus = popup => {
				stopClosingOnFrameFocus();
				const handleBlur = () => {
					// Some browsers move the focus to the frame only after the blur of the window.
					setTimeout(() => {
						if (document.activeElement?.tagName === 'IFRAME') {
							closeKeepingFocus(popup);
						}
					});
				};
				main_core.Event.bind(window, 'blur', handleBlur);
				unbindFrameFocus = () => main_core.Event.unbind(window, 'blur', handleBlur);
			};

			// Set explicitly: by default main.popup traps the focus only where ui.a11y enables it, and without
			// the trap the arrows and the return of the focus do not work.
			return {
				closeByEsc: true,
				focusTrap: {
					initialFocus: 'container'
				},
				// While a popup fades in, main.popup keeps its trap idle and the navigation sees no items, so a key
				// pressed in that moment is lost: Esc does not return the focus, an arrow does not move it. Submenus
				// take this option from the root menu; the root one fades in only for the mouse, see #showMenu().
				animation: false,
				onShow: event => {
					main_core.Dom.attr(button, 'aria-expanded', 'true');
					closeOnFrameFocus(event.getTarget());
				},
				onClose: () => {
					main_core.Dom.attr(button, 'aria-expanded', 'false');
					stopClosingOnFrameFocus();
				},
				onDestroy: stopClosingOnFrameFocus
			};
		}
		#showMenu(menu) {
			const animation = ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'pointer' ? 'fading' : false;
			menu.getPopupWindow().setAnimation(animation);
			menu.show();
		}
		#alignMenuPopupToArrow(button, popup) {
			if (!popup || !main_core.Type.isFunction(popup.adjustPosition)) {
				return;
			}
			const buttonStyle = window.getComputedStyle(button);
			const paddingRight = parseFloat(buttonStyle.paddingRight) || 0;
			const dropdownArrowStyle = window.getComputedStyle(button, '::after');
			const dropdownArrowWidth = parseFloat(dropdownArrowStyle.width) || 8;
			const dropdownArrowCenter = button.offsetWidth - paddingRight - dropdownArrowWidth / 2;
			popup.setOffset({
				offsetLeft: Math.round(dropdownArrowCenter),
				offsetTop: 0
			});
			popup.bindOptions.forceBindPosition = true;
			popup.adjustPosition();
		}
		#initInfoButton() {
			const infoButton = this.#dashboardNode.querySelector('.dashboard-header-buttons-info');
			main_core.Event.unbindAll(infoButton);
			if (main_core.Type.isPlainObject(this.#infoAhaMomentOptions)) {
				if (!this.#infoAhaMoment) {
					this.#infoAhaMoment = new biconnector_ahaMoment.AhaMoment({
						...this.#infoAhaMomentOptions,
						bindElement: infoButton
					});
				} else {
					this.#infoAhaMoment.setBindElement(infoButton);
				}
				this.#infoAhaMoment.show();
			}
			main_core.Event.bind(infoButton, 'click', () => {
				this.#infoAhaMoment?.close();
				BX.SidePanel.Instance.open(`/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.detail.info/slider.php?dashboard_id=${this.#embeddedParams.id}`, {
					width: 860,
					allowChangeHistory: false,
					cacheable: false
				});
			});
		}

		/**
		 * The onboarding bundle is fetched on demand: the tour starts after the embed is ready and
		 * the restart item plays it after a click, so nothing here belongs to the first render. The
		 * promise is kept so a click during the fetch reuses it instead of asking for a second copy.
		 */
		#getDashboardOnboarding() {
			if (!main_core.Type.isPlainObject(this.#dashboardOnboardingConfig)) {
				return Promise.resolve(null);
			}
			this.#dashboardOnboardingPromise ??= main_core.Runtime.loadExtension(ONBOARDING_EXTENSION).then(({
				DashboardOnboarding
			}) => {
				// The header selector can replace the report while the bundle is on its way, and
				// the config that arrived with the page is then no longer the one on the screen.
				if (!main_core.Type.isPlainObject(this.#dashboardOnboardingConfig)) {
					return null;
				}
				this.#dashboardOnboarding ??= new DashboardOnboarding({
					config: this.#dashboardOnboardingConfig,
					frameNode: this.#frameNode,
					isEmbedReady: () => this.isEmbedReady(),
					onEditRequested: () => {
						this.#onEditButtonClick();
					}
				});
				return this.#dashboardOnboarding;
			});
			return this.#dashboardOnboardingPromise;
		}
		#startDashboardOnboarding() {
			if (this.#dashboardOnboardingConfig?.mode === ONBOARDING_MODE_NONE) {
				return;
			}

			// A broken hint must not affect the report itself.
			this.#getDashboardOnboarding().then(onboarding => onboarding?.start()).catch(() => {});
		}
		#restartDashboardOnboarding() {
			this.#getDashboardOnboarding().then(onboarding => onboarding?.restart()).catch(() => {});
		}
		#onEditButtonClick() {
			const dashboardInfo = {
				id: this.#embeddedParams.id,
				editLink: this.#embeddedParams.editUrl,
				type: this.#embeddedParams.type
			};
			this.#dashboardManager.processEditDashboard(dashboardInfo, () => {}, popupType => {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_edit', {
					c_sub_section: popupType,
					c_element: 'detail_button',
					type: this.#embeddedParams.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
					p2: this.#embeddedParams.id,
					status: 'success'
				});
			}, popupType => {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_edit', {
					c_sub_section: popupType,
					c_element: 'detail_button',
					type: this.#embeddedParams.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
					p2: this.#embeddedParams.id,
					status: 'error'
				});
			});
			this.#reloadGridAfterSliderClose();
		}
		#reloadGridAfterSliderClose() {
			const slider = BX.SidePanel.Instance.getSliderByWindow(window);
			if (slider) {
				main_core_events.EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onClose', () => {
					if (!top.BX.Main || !top.BX.Main.gridManager) {
						return;
					}
					top.BX.Main.gridManager.data.forEach(grid => {
						if (grid.instance.getId() === 'biconnector_superset_dashboard_grid') {
							grid.instance.reload();
						}
					});
				});
			}
		}

		// eslint-disable-next-line max-lines-per-function

		#initShareButton() {
			const shareButton = this.#dashboardNode.querySelector('.dashboard-header-buttons-share');
			if (!shareButton) {
				return;
			}
			main_core.Event.unbindAll(shareButton);
			const menuItems = [];
			if (this.#canShare) {
				menuItems.push(this.#getShareLinkMenuItem());
			}
			menuItems.push({
				id: 'share-screenshot',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_IMAGE_MSGVER_1'),
				html: main_core.Tag.render`
					<span class="dashboard-detail-menu-item">
						<span class="dashboard-detail-menu-item-content">
							<span class="dashboard-detail-menu-item-title">
								${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_IMAGE_MSGVER_1'))}
							</span>
							<span class="dashboard-detail-menu-item-description">
								${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_IMAGE_DESCRIPTION'))}
							</span>
						</span>
			
						<span class="ui-icon-set --o-image dashboard-detail-menu-item-icon" aria-hidden="true"></span>
					</span>`,
				className: 'menu-popup-no-icon dashboard-detail-share-link-menu-item',
				onclick: (event, menuItem) => {
					menuItem.menuWindow.close();
					this.#focusHeaderButton('.dashboard-header-buttons-share');
					const moreButton = this.#dashboardNode.querySelector('.dashboard-header-buttons-more');
					const selector = new ChatSelector({
						targetNode: moreButton,
						dashboardName: main_core.Text.decode(this.#embeddedParams.title),
						fileExtension: 'jpeg',
						onSend: () => this.#embeddedLoader.getScreenshot(),
						dashboardId: this.#embeddedParams.id,
						dashboardType: this.#embeddedParams.type.toLowerCase(),
						appId: this.#embeddedParams.appId
					});
					selector.show();
					biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', 'open_selector', {
						p3: 'ext_jpeg'
					});
				}
			}, {
				id: 'share-pdf',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_PDF_MSGVER_1'),
				html: main_core.Tag.render`
					<span class="dashboard-detail-menu-item">
						<span class="dashboard-detail-menu-item-content">
							<span class="dashboard-detail-menu-item-title">
								${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_PDF_MSGVER_1'))}
							</span>
							<span class="dashboard-detail-menu-item-description">
								${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_TO_CHAT_PDF_DESCRIPTION'))}
							</span>
						</span>
			
						<span class="ui-icon-set --o-file dashboard-detail-menu-item-icon" aria-hidden="true"></span>
					</span>`,
				className: 'menu-popup-no-icon dashboard-detail-share-link-menu-item',
				onclick: (event, menuItem) => {
					menuItem.menuWindow.close();
					this.#focusHeaderButton('.dashboard-header-buttons-share');
					const moreButton = this.#dashboardNode.querySelector('.dashboard-header-buttons-more');
					const selector = new ChatSelector({
						targetNode: moreButton,
						dashboardName: main_core.Text.decode(this.#embeddedParams.title),
						fileExtension: 'pdf',
						onSend: () => this.#embeddedLoader.getPdf(),
						dashboardId: this.#embeddedParams.id,
						dashboardType: this.#embeddedParams.type.toLowerCase(),
						appId: this.#embeddedParams.appId
					});
					selector.show();
					biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', 'open_selector', {
						p3: 'ext_pdf'
					});
				}
			});
			if (this.#digestSetup && ['ready', 'subscription_required'].includes(this.#digestSetup.availability.state)) {
				menuItems.push({
					delimiter: true
				}, {
					id: 'configure_digest',
					title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_CONFIGURE_DIGEST'),
					html: main_core.Tag.render`
						<span class="dashboard-detail-menu-item" data-testid="dashboard-configure-digest">
							<span class="dashboard-detail-menu-item-content">
								<span class="dashboard-detail-menu-item-title">
									${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_CONFIGURE_DIGEST'))}
								</span>
								<span class="dashboard-detail-menu-item-description">
									${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_CONFIGURE_DIGEST_DESCRIPTION'))}
								</span>
							</span>

							<span class="ui-icon-set --o-ai-robot dashboard-detail-menu-item-icon dashboard-detail-menu-item-icon-bitrix-gpt" aria-hidden="true"></span>
						</span>`,
					className: 'menu-popup-no-icon dashboard-detail-share-link-menu-item',
					onclick: (event, menuItem) => {
						menuItem.menuWindow.close();
						this.#focusHeaderButton('.dashboard-header-buttons-share');
						void biconnector_aiDigestSetup.AiDigestSetup.open({
							dashboardId: this.#embeddedParams.id,
							availability: this.#digestSetup.availability,
							bridge: this.#embeddedBridge
						});
					}
				});
			}
			main_core.Dom.attr(shareButton, 'aria-expanded', 'false');
			const {
				closeByEsc,
				focusTrap,
				animation,
				onShow,
				onClose,
				onDestroy
			} = this.#getMenuA11yOptions(shareButton, () => this.#shareMenu);
			this.#shareMenu?.destroy();
			const shareMenu = new main_popup.Menu({
				closeByEsc,
				focusTrap,
				animation,
				closeIcon: false,
				cacheable: true,
				angle: {
					position: 'top'
				},
				bindElement: shareButton,
				events: {
					onShow: event => {
						onShow(event);
						this.#alignMenuPopupToArrow(shareButton, event.getTarget());
						BX.UI.Hint?.init(event.getTarget().getPopupContainer());
					},
					onClose,
					onDestroy
				},
				autoHide: true,
				items: menuItems
			});
			this.#shareMenu = shareMenu;
			main_core.Event.bind(shareButton, 'click', () => {
				this.#showMenu(shareMenu);
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', 'click_share', {
					type: this.#embeddedParams.type.toLowerCase()
				});
			});
		}
		#getShareLinkMenuItem() {
			const bannedHint = main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_LINK_BANNED_HINT');
			return {
				id: 'share-link',
				dataset: {
					testId: 'share-link'
				},
				disabled: this.#isShareBanned,
				attrs: this.#isShareBanned ? {
					'data-hint': bannedHint,
					'data-hint-no-icon': ''
				} : null,
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_LINK_MSGVER_1'),
				html: main_core.Tag.render`
				<span class="dashboard-detail-menu-item">
					<span class="dashboard-detail-menu-item-content">
						<span class="dashboard-detail-menu-item-title">
							${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_LINK_MSGVER_1'))}
						</span>
						<span class="dashboard-detail-menu-item-description">
							${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_SHARE_LINK_DESCRIPTION'))}
						</span>
					</span>

					<span class="ui-icon-set --o-link dashboard-detail-menu-item-icon" aria-hidden="true"></span>
				</span>`,
				className: 'menu-popup-no-icon dashboard-detail-share-link-menu-item',
				onclick: (event, menuItem) => {
					if (menuItem.isDisabled()) {
						return;
					}
					menuItem.menuWindow.close();
					this.#focusHeaderButton('.dashboard-header-buttons-share');
					this.#showSharePopup();
				}
			};
		}

		// The windows opened from the header menus return the focus to the element focused when they open.
		#focusHeaderButton(selector) {
			this.#dashboardNode.querySelector(selector)?.focus({
				preventScroll: true
			});
		}
		#showSharePopup() {
			if (!this.#sharePopup) {
				this.#sharePopup = new biconnector_sharePopup.SharePopup({
					dashboardId: this.#embeddedParams.id,
					dashboardTitle: this.#dashboardNode.querySelector('#dashboard-selector-text')?.textContent ?? '',
					embeddedLoader: this.#embeddedLoader,
					initialShareData: this.#shareData,
					urlParams: this.#embeddedParams.urlParams ?? null,
					type: (this.#embeddedParams.type ?? '').toLowerCase(),
					analyticsElement: 'detail_button'
				});
			}
			this.#sharePopup.show();
		}
		#initMoreMenu() {
			const moreButton = this.#dashboardNode.querySelector('.dashboard-header-buttons-more');
			if (this.#moreMenu) {
				main_core.Event.unbindAll(moreButton);
			}
			main_core.Dom.attr(moreButton, 'aria-expanded', 'false');
			const {
				closeByEsc,
				focusTrap,
				animation,
				onShow,
				onClose,
				onDestroy
			} = this.#getMenuA11yOptions(moreButton, () => this.#moreMenu);
			this.#moreMenu?.destroy();
			this.#moreMenu = new main_popup.Menu({
				closeByEsc,
				focusTrap,
				animation,
				closeIcon: false,
				cacheable: true,
				angle: {
					position: 'top',
					offset: 43
				},
				items: this.#getMoreMenuItems(),
				toFrontOnShow: true,
				autoHide: true,
				bindElement: moreButton,
				className: 'more-popup',
				events: {
					onShow,
					onClose,
					onDestroy,
					onBeforeClose: () => {
						this.#moreMenu.getMenuItems().forEach(menuItem => {
							menuItem.closeSubMenu();
						});
					},
					onAfterShow: () => {
						const popupContainer = this.#getMoreMenu().getPopupWindow().getPopupContainer();
						const overHeight = popupContainer.getBoundingClientRect().top + popupContainer.offsetHeight;
						if (overHeight > window.innerHeight) {
							window.scrollTo({
								top: window.scrollY + (-window.innerHeight + overHeight),
								behavior: 'smooth'
							});
						}
					}
				}
			});
			main_core.Event.bind(moreButton, 'click', () => this.#showMenu(this.#moreMenu));
		}
		#getDownloadMenuItems() {
			return [{
				id: 'download-screenshot',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_JPEG_MSGVER_1'),
				html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_JPEG_MSGVER_1'))}</span>
						<span class="ui-icon-set --o-image dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
				className: 'menu-popup-no-icon',
				onclick: (event, menuItem) => {
					menuItem.disable();
					const loader = new main_loader.Loader({
						target: menuItem.layout.item,
						size: 30
					});
					loader.show();
					this.#embeddedLoader.getScreenshot().then(imageData => {
						const dashboardTitle = main_core.Text.decode(this.#embeddedParams.title);
						const datetime = main_date.DateTimeFormat.format('Y-m-d H-i-s');
						this.#downloadFile(imageData.replace('data:image/jpeg;base64,', ''), `${dashboardTitle} ${datetime}.jpeg`, 'image/jpeg');
						menuItem.enable();
						loader.hide();
						biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('download', 'dashboard_download', {
							status: 'success',
							type: this.#embeddedParams.type.toLowerCase(),
							p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
							p2: this.#embeddedParams.id,
							p3: 'ext_jpeg'
						});
					}).catch(() => {
						menuItem.enable();
						loader.hide();
						BX.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_ERROR')
						});
						biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('download', 'dashboard_download', {
							status: 'error',
							type: this.#embeddedParams.type.toLowerCase(),
							p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
							p2: this.#embeddedParams.id,
							p3: 'ext_jpeg'
						});
					});
				}
			}, {
				id: 'download-pdf',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_PDF'),
				html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_PDF'))}</span>
						<span class="ui-icon-set --o-file dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
				className: 'menu-popup-no-icon',
				onclick: (event, menuItem) => {
					menuItem.disable();
					const loader = new main_loader.Loader({
						target: menuItem.layout.item,
						size: 30
					});
					loader.show();
					this.#embeddedLoader.getPdf().then(imageData => {
						const dashboardTitle = main_core.Text.decode(this.#embeddedParams.title);
						const datetime = main_date.DateTimeFormat.format('Y-m-d H-i-s');
						this.#downloadFile(imageData, `${dashboardTitle} ${datetime}.pdf`, 'application/pdf');
						menuItem.enable();
						loader.hide();
						biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('download', 'dashboard_download', {
							status: 'success',
							type: this.#embeddedParams.type.toLowerCase(),
							p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
							p2: this.#embeddedParams.id,
							p3: 'ext_pdf'
						});
					}).catch(() => {
						menuItem.enable();
						loader.hide();
						BX.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_ERROR')
						});
						biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('download', 'dashboard_download', {
							status: 'error',
							type: this.#embeddedParams.type.toLowerCase(),
							p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(this.#embeddedParams.appId),
							p2: this.#embeddedParams.id,
							p3: 'ext_pdf'
						});
					});
				}
			}];
		}

		// eslint-disable-next-line max-lines-per-function
		#getMoreMenuItems() {
			const result = [];
			if (this.#canEdit && (!BX.BIConnector.LimitLockPopup || this.#lockWarningDismissed)) {
				result.push({
					id: 'edit_dashboard',
					title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_EDIT_MSGVER_1'),
					html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_EDIT_MSGVER_1'))}</span>
						<span class="ui-icon-set --edit-l dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
					className: 'menu-popup-no-icon',
					onclick: () => {
						this.#onEditButtonClick();
					}
				});
			}
			result.push({
				id: 'download',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_IMAGE_MSGVER_1'),
				html: main_core.Tag.render`
					<span class="dashboard-detail-menu-item">
					<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_DOWNLOAD_IMAGE_MSGVER_1'))}</span>
					<span class="ui-icon-set --o-download dashboard-detail-menu-item-icon no-chevron" aria-hidden="true"></span>
					</span>`,
				className: 'menu-popup-no-icon dashboard-detail-download-menu-item',
				cacheable: true,
				items: this.#getDownloadMenuItems(),
				onclick: (event, menuItem) => {
					menuItem.showSubMenu();
				}
			}, {
				id: 'feedback',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_FEEDBACK'),
				html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_FEEDBACK'))}</span>
						<span class="ui-icon-set --o-message dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
				className: 'menu-popup-no-icon',
				onclick: () => {
					biconnector_apacheSupersetFeedbackForm.ApacheSupersetFeedbackForm.feedbackFormOpen();
				}
			}, {
				id: 'order_dashboard',
				title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_ORDER_DASHBOARD'),
				html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_ORDER_DASHBOARD'))}</span>
						<span class="ui-icon-set --o-market dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
				className: 'menu-popup-no-icon',
				onclick: () => {
					biconnector_apacheSupersetFeedbackForm.ApacheSupersetFeedbackForm.requestIntegrationFormOpen();
				}
			});
			if (this.#dashboardOnboardingConfig?.canRestart === true) {
				result.push({
					id: 'restart_onboarding',
					title: main_core.Loc.getMessage('BICONNECTOR_DASHBOARD_ONBOARDING_RESTART_MENU_ITEM'),
					html: main_core.Tag.render`
					<span
						class="dashboard-detail-menu-item"
						data-testid="biconnector-report-detail-restart-onboarding-item"
					>
						<span>${main_core.Text.encode(main_core.Loc.getMessage('BICONNECTOR_DASHBOARD_ONBOARDING_RESTART_MENU_ITEM'))}</span>
						<span class="ui-icon-set --o-question dashboard-detail-menu-item-icon" aria-hidden="true"></span>
					</span>
				`,
					className: 'menu-popup-no-icon',
					onclick: (event, menuItem) => {
						menuItem.menuWindow.close();
						this.#restartDashboardOnboarding();
					}
				});
			}
			if (this.#canExport) {
				result.push({
					id: 'export',
					title: main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_EXPORT'),
					html: main_core.Tag.render`<span class="dashboard-detail-menu-item">
						<span>${main_core.Text.encode(main_core.Loc.getMessage('SUPERSET_DASHBOARD_DETAIL_MORE_MENU_EXPORT'))}</span>
						<span class="ui-icon-set --o-share dashboard-detail-menu-item-icon" aria-hidden="true"></span>
						</span>`,
					className: 'menu-popup-no-icon',
					onclick: () => {
						this.#moreMenu.close();
						this.#focusHeaderButton('.dashboard-header-buttons-more');
						this.#moreMenu.getMenuItem('export').disable();
						this.#dashboardManager.exportDashboard(this.#embeddedParams.id, 'detail_button').finally(() => {
							this.#moreMenu.getMenuItem('export').enable();
						}).catch(() => {});
					}
				});
			}
			return result;
		}
		#onShareSettingChange(event) {
			const {
				dashboardId,
				isBanned
			} = event.getData();
			if (main_core.Text.toInteger(dashboardId) !== main_core.Text.toInteger(this.#embeddedParams.id)) {
				return;
			}
			this.#applyShareBanState(isBanned === true);
			this.#initShareButton();
		}

		// The ban switches off the own link too, so the next popup must start from the disabled state.
		#applyShareBanState(isBanned) {
			this.#isShareBanned = isBanned;
			this.#sharePopup?.hide();
			this.#sharePopup = null;
			if (!this.#shareData) {
				return;
			}
			this.#shareData = {
				...this.#shareData,
				isBanned,
				...(isBanned && {
					isActive: false,
					disabledByAdmin: null
				})
			};
		}
		#downloadFile(base64Data, fileName, fileType) {
			const byteCharacters = atob(base64Data);
			const byteNumbers = Array.from({
				length: byteCharacters.length
			});
			for (let i = 0; i < byteCharacters.length; i++) {
				byteNumbers[i] = byteCharacters.codePointAt(i);
			}
			const byteArray = new Uint8Array(byteNumbers);
			const blob = new Blob([byteArray], {
				type: fileType
			});
			const link = document.createElement('a');
			link.href = window.URL.createObjectURL(blob);
			link.download = fileName;
			main_core.Dom.append(link, document.body);
			link.click();
			main_core.Dom.remove(link);
		}
		#getMoreMenu() {
			return this.#moreMenu;
		}
		#postOptionsForFilter(event) {
			if (event.origin === this.#embeddedParams.supersetDomain) {
				const {
					type,
					filterId
				} = event.data;
				if (type === 'superset-filter-request-options' && filterId) {
					event.source.postMessage({
						type: 'superset-filter-options',
						filterId,
						options: this.#getOptionsForFilter(filterId)
					}, event.origin);
				}
			}
		}
		#getOptionsForFilter(filterId) {
			return this.#embeddedParams.filters[filterId] || [];
		}
	}

	class Detail {
		static create(config) {
			return new DetailInstance(config);
		}
		static createSkeleton(config) {
			new Skeleton(config);
		}
	}

	exports.Detail = Detail;

})(this.BX.BIConnector.ApacheSuperset.Dashboard = this.BX.BIConnector.ApacheSuperset.Dashboard || {}, BX, BX.Event, BX.Main, BX, BX.Main, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.UI.EntitySelector, BX.BIConnector, BX.UI.Accessibility, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.BIConnector);
