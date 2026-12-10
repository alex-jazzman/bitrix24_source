/* eslint-disable */
(function (main_core, main_popup, biconnector_apacheSupersetDashboardManager, main_core_events, biconnector_apacheSupersetAnalytics, ui_entitySelector, ui_tour, biconnector_apacheSupersetMarketManager, biconnector_entitySelector, ui_buttons, ui_alerts, ui_forms, ui_system_dialog, ui_dialogs_messagebox, biconnector_dialogA11y, biconnector_ahaMoment, biconnector_sharePopup, biconnector_errorMessage, ui_a11y, biconnector_focusKeeper, biconnector_focusHint) {
	'use strict';

	const REPORT_ROW_SELECTOR = 'tr[data-bic-title]';

	/**
	 * main.ui.grid names every «+» of the tags alike; the name of the report tells the rows apart.
	 * Only the button is named: a span the grid draws for a row added on the client has no role to carry a name.
	 * The selector of the button comes from biconnector.focus-keeper through the caller: the test page of a template
	 * loads no extensions.
	 */
	const labelTagAddButtons = (container, tagAddSelector) => {
		for (const button of container.querySelectorAll(`${REPORT_ROW_SELECTOR} ${tagAddSelector}`)) {
			const title = button.closest(REPORT_ROW_SELECTOR).dataset.bicTitle;
			button.setAttribute('aria-label', main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_TAG_ADD_ARIA', {
				'#TITLE#': title
			}) ?? '');
		}
	};

	const MESSAGE_PREFIX$1 = 'BICONNECTOR_SUPERSET_DASHBOARD_GRID_SHARE_LINK_';
	const ACTIVE_CLASS = 'dashboard-share-link--active';
	const INACTIVE_CLASS = 'dashboard-share-link--inactive';

	/**
	 * Shows the new state of the public link in its cell. The button of the cell is named by a whole phrase in a hidden
	 * part and shows the state alone in a visible part: both change, the text of the button is not replaced.
	 */
	function paintShareLinkState(link, isActive) {
		main_core.Dom.removeClass(link, isActive ? INACTIVE_CLASS : ACTIVE_CLASS);
		main_core.Dom.addClass(link, isActive ? ACTIVE_CLASS : INACTIVE_CLASS);
		const state = isActive ? 'ACTIVE' : 'INACTIVE';
		const text = main_core.Loc.getMessage(`${MESSAGE_PREFIX$1}${state}`);
		const visiblePart = link.querySelector('[aria-hidden="true"]');
		const hiddenPart = link.querySelector('.biconnector-grid-sr-only');
		if (!visiblePart || !hiddenPart) {
			main_core.Dom.adjust(link, {
				text
			});
			return;
		}
		visiblePart.textContent = text;
		hiddenPart.textContent = main_core.Loc.getMessage(`${MESSAGE_PREFIX$1}CELL_${state}_ARIA`);
	}

	/**
	 * Brings the focus to the opener of a menu that took it away when it closed.
	 * The check of the focus comes from biconnector.focus-keeper through the caller: the test page of a template
	 * loads no extensions.
	 */
	function bindMenuFocusReturn(popup, getOpener, isFocusLost) {
		popup.subscribe('onAfterClose', () => {
			if (!isFocusLost(popup.getPopupContainer())) {
				return;
			}
			const opener = getOpener();
			if (main_core.Type.isDomNode(opener) && opener.isConnected) {
				opener.focus({
					preventScroll: true
				});
			}
		});
	}

	const MESSAGE_PREFIX = 'BICONNECTOR_SUPERSET_DASHBOARD_GRID_';
	const TITLE_MESSAGES = {
		loading: `${MESSAGE_PREFIX}ANNOUNCE_LOADING_ARIA`,
		ready: `${MESSAGE_PREFIX}ANNOUNCE_READY_ARIA`,
		failed: `${MESSAGE_PREFIX}ANNOUNCE_FAILED_ARIA`
	};
	const COUNT_MESSAGES = {
		ready: `${MESSAGE_PREFIX}ANNOUNCE_READY_COUNT_ARIA`,
		failed: `${MESSAGE_PREFIX}ANNOUNCE_FAILED_COUNT_ARIA`
	};

	/**
	 * Gathers the changes of report statuses for a short window and says them as one polite record:
	 * a mass push must not flood the screen reader. The caller passes only the rows of the current page.
	 */
	class StatusAnnouncer {
		#windowMs;
		#listLimit;
		#announce;
		#pending = new Map();
		#kindOrder = [];
		#timerId = null;
		#restartedIds = new Set();
		#supersetFailed = new Map();
		constructor({
			windowMs = 1000,
			listLimit = 3,
			announce
		}) {
			this.#windowMs = windowMs;
			this.#listLimit = listLimit;
			this.#announce = main_core.Type.isFunction(announce) ? announce : () => {};
		}
		noteRestart(id, title) {
			const key = String(id);
			if (this.#restartedIds.has(key)) {
				return;
			}
			this.#restartedIds.add(key);
			this.#add(key, title, 'loading');
		}
		noteStatus(id, title, kind) {
			const key = String(id);
			this.#restartedIds.delete(key);
			this.#add(key, title, kind);
		}
		rememberSupersetFailed(id, title) {
			this.#supersetFailed.set(String(id), title);
		}
		noteSupersetRecovered() {
			const recovered = [...this.#supersetFailed.entries()];
			this.#supersetFailed.clear();
			for (const [key, title] of recovered) {
				this.noteStatus(key, title, 'ready');
			}
		}
		#add(key, title, kind) {
			// A row is said once per record with its latest status. The start of the load is kept apart from it:
			// a retry that fails at once is heard as started and failed, a new start keeps the status said before it.
			if (kind === 'loading') {
				this.#pending.set(`loading:${key}`, {
					title,
					kind
				});
			} else {
				this.#pending.delete(key);
				this.#pending.set(key, {
					title,
					kind
				});
			}
			if (!this.#kindOrder.includes(kind)) {
				this.#kindOrder.push(kind);
			}
			if (this.#timerId === null) {
				this.#timerId = setTimeout(() => this.#flush(), this.#windowMs);
			}
		}
		#flush() {
			this.#timerId = null;
			const entries = [...this.#pending.values()];
			const kinds = this.#kindOrder;
			this.#pending = new Map();
			this.#kindOrder = [];
			const parts = kinds.map(kind => this.#formatPart(kind, entries.filter(entry => entry.kind === kind))).filter(part => main_core.Type.isStringFilled(part));
			if (parts.length > 0) {
				this.#announce(parts.join('. '));
			}
		}
		#formatPart(kind, entries) {
			if (entries.length === 0) {
				return '';
			}
			if (entries.length > this.#listLimit && COUNT_MESSAGES[kind]) {
				return main_core.Loc.getMessagePlural(COUNT_MESSAGES[kind], entries.length, {
					'#COUNT#': String(entries.length)
				}) ?? '';
			}
			return main_core.Loc.getMessage(TITLE_MESSAGES[kind], {
				'#TITLES#': entries.map(entry => entry.title).join(', ')
			}) ?? '';
		}
	}
	// The statuses of DashboardManager: the test page of the template has no extensions to read them from.
	const STATUS_LOAD = 'L';
	const STATUS_READY = 'R';
	const STATUS_FAILED = 'F';
	const STATUS_DRAFT = 'D';
	const STATUS_COMPUTED_NOT_LOAD = 'NL';
	const DASHBOARD_ROW_TYPE$1 = 'D';
	const READY_REDRAW_DELAY_MS = 500;
	const STATUS_WRAPPER_SELECTOR = '.dashboard-status-label-wrapper';
	const RETRY_BUTTON_CLASS = 'dashboard-status-label-error-btn';
	const RETRY_LOADING_CLASS = 'dashboard-status-label-error-btn__loading';
	const READY_LABEL_CLASS = 'dashboard-status-label--ready';
	const FAILED_LABEL_CLASS = 'ui-label-danger';
	const ROLE_SELECTOR_TITLE = '[data-bic-focus-role="title"]';
	const ACTIONS_BUTTON_SELECTOR = '.main-grid-row-action-button';
	const LABEL_CLASSES = ['ui-label-lightgreen', 'ui-label-default', 'ui-label-primary', 'ui-label-danger'];
	const STATUS_LABELS = {
		[STATUS_DRAFT]: {
			labelClass: 'ui-label-default',
			messageId: 'STATUS_DRAFT'
		},
		[STATUS_LOAD]: {
			labelClass: 'ui-label-primary',
			messageId: 'STATUS_LOAD'
		},
		[STATUS_FAILED]: {
			labelClass: FAILED_LABEL_CLASS,
			messageId: 'STATUS_FAILED'
		},
		[STATUS_COMPUTED_NOT_LOAD]: {
			labelClass: FAILED_LABEL_CLASS,
			messageId: 'STATUS_NOT_LOAD'
		}
	};
	const SUPERSET_STATUSES = {
		LOAD: STATUS_LOAD,
		ERROR: STATUS_COMPUTED_NOT_LOAD,
		LIMIT_EXCEEDED: STATUS_COMPUTED_NOT_LOAD
	};
	const getTitle = row => row?.node?.dataset.bicTitle ?? '';

	/**
	 * A row added on the page, a copy of a report, lacks the attributes the server puts on report rows:
	 * the group tells it from a group row with the same id, the title names it in the status announcements.
	 */
	const markDashboardRow = (node, title) => {
		node.setAttribute('data-group-id', DASHBOARD_ROW_TYPE$1);
		node.setAttribute('data-bic-title', title ?? '');
	};
	const focusTitle = row => {
		const target = row.node.querySelector(ROLE_SELECTOR_TITLE) ?? row.node.querySelector(ACTIONS_BUTTON_SELECTOR);
		target?.focus({
			preventScroll: true
		});
	};
	const getRetryButton = row => {
		return row?.node?.querySelector(`${STATUS_WRAPPER_SELECTOR} .${RETRY_BUTTON_CLASS}`) ?? null;
	};
	const paintLabel = (label, labelClass, labelTitle) => {
		main_core.Dom.addClass(label, labelClass);
		main_core.Dom.removeClass(label, READY_LABEL_CLASS);
		LABEL_CLASSES.forEach(uiStatus => {
			if (uiStatus !== labelClass) {
				main_core.Dom.removeClass(label, uiStatus);
			}
		});
		const labelText = label.querySelector('span');
		if (labelText) {
			labelText.textContent = labelTitle;
		}
	};
	const createReloadBtn = (dashboardId, title = '') => {
		const id = Number.parseInt(dashboardId, 10);
		const button = document.createElement('button');
		button.setAttribute('type', 'button');
		button.setAttribute('id', `restart-dashboard-load-btn-${id}`);
		button.setAttribute('class', RETRY_BUTTON_CLASS);
		button.setAttribute('data-bic-focus-role', 'retry');
		button.setAttribute('aria-label', main_core.Loc.getMessage(`${MESSAGE_PREFIX}RETRY_ARIA`, {
			'#TITLE#': title
		}) ?? '');
		button.setAttribute('onclick', `BX.BIConnector.SupersetDashboardGridManager.Instance.restartDashboardLoad(${id})`);
		const icon = document.createElement('span');
		icon.setAttribute('class', 'ui-icon-set --refresh-5 dashboard-status-label-error-icon');
		icon.setAttribute('aria-hidden', 'true');
		button.append(icon);
		return button;
	};
	const findDashboardRow = (context, dashboardId) => {
		const id = String(dashboardId);
		return context.grid.getRows().getRowsByGroupId(DASHBOARD_ROW_TYPE$1).find(row => String(row.getId()) === id) ?? null;
	};
	const redrawReadyRow = (context, dashboardId) => {
		const {
			grid,
			focusKeeper
		} = context;
		const id = String(dashboardId);
		const hasGroupWithSameId = grid.getRows().getBodyChild().some(row => String(row.getId()) === id && row.node?.dataset.groupId !== DASHBOARD_ROW_TYPE$1);
		focusKeeper.snapshot();
		if (hasGroupWithSameId) {
			// updateRow() finds the row by its id alone and could redraw the group instead of the report.
			grid.reload();
			return;
		}
		grid.updateRow(dashboardId, null, null, () => {
			focusKeeper.restore('redraw');
		});
	};

	// A retry button with the focus is replaced in place: the focus goes to the new one, else along the chain.
	const replaceRetryButton = (context, labelWrapper, newButton) => {
		const oldButton = labelWrapper.querySelector(`.${RETRY_BUTTON_CLASS}`);
		const hadFocus = Boolean(oldButton?.contains(document.activeElement));
		if (hadFocus) {
			context.focusKeeper.snapshot();
		}
		if (oldButton) {
			main_core.Dom.remove(oldButton);
		}
		if (newButton) {
			main_core.Dom.append(newButton, labelWrapper);
		}
		if (hadFocus) {
			context.focusKeeper.restore('redraw');
		}
	};
	const updateDashboardStatus = (context, dashboardId, status, row = null) => {
		const {
			announcer
		} = context;
		const dashboardRow = row ?? findDashboardRow(context, dashboardId);
		const labelWrapper = dashboardRow?.node?.querySelector(STATUS_WRAPPER_SELECTOR);
		const label = labelWrapper?.querySelector('.dashboard-status-label');
		if (!label) {
			return;
		}
		const title = getTitle(dashboardRow);
		if (status === STATUS_READY) {
			if (!main_core.Dom.hasClass(label, READY_LABEL_CLASS)) {
				announcer.noteStatus(dashboardId, title, 'ready');
			}
			setTimeout(() => redrawReadyRow(context, dashboardId), READY_REDRAW_DELAY_MS);
			return;
		}
		const statusLabel = context.getSupersetStatus?.() === 'LIMIT_EXCEEDED' ? STATUS_LABELS[STATUS_COMPUTED_NOT_LOAD] : STATUS_LABELS[status];
		if (!statusLabel) {
			return;
		}
		if (statusLabel.labelClass === FAILED_LABEL_CLASS && !main_core.Dom.hasClass(label, FAILED_LABEL_CLASS)) {
			announcer.noteStatus(dashboardId, title, 'failed');
		}
		replaceRetryButton(context, labelWrapper, status === STATUS_FAILED ? createReloadBtn(dashboardId, title) : null);
		paintLabel(label, statusLabel.labelClass, main_core.Loc.getMessage(`${MESSAGE_PREFIX}${statusLabel.messageId}`));
	};
	const failRestart = (context, dashboardId, fallbackTitle) => {
		const row = findDashboardRow(context, dashboardId);
		const button = getRetryButton(row);
		if (button) {
			button.removeAttribute('aria-disabled');
			main_core.Dom.removeClass(button, RETRY_LOADING_CLASS);
		}
		if (row && context.isFocusLost()) {
			focusTitle(row);
		}
		context.announcer.noteStatus(dashboardId, row ? getTitle(row) : fallbackTitle, 'failed');
	};
	const restartDashboardLoad = (context, dashboardId) => {
		const row = findDashboardRow(context, dashboardId);
		const button = getRetryButton(row);
		if (button?.getAttribute('aria-disabled') === 'true') {
			return Promise.resolve();
		}
		if (button) {
			button.setAttribute('aria-disabled', 'true');
			main_core.Dom.addClass(button, RETRY_LOADING_CLASS);
		}
		const title = getTitle(row);
		context.announcer.noteRestart(dashboardId, title);
		if (row && (!button || button.contains(document.activeElement) || context.isFocusLost())) {
			focusTitle(row);
		}
		const id = String(dashboardId);
		const onFailure = () => failRestart(context, dashboardId, title);
		return context.dashboardManager.restartDashboardImport(Number(dashboardId)).then(response => {
			// The load status comes with the batch event of the manager; here only a refusal matters.
			const restartedIds = response?.data?.restartedDashboardIds;
			if (!main_core.Type.isArray(restartedIds) || !restartedIds.some(restartedId => String(restartedId) === id)) {
				onFailure();
			}
		}).catch(onFailure);
	};
	const onSupersetStatusChange = (context, status) => {
		const {
			grid,
			focusKeeper,
			announcer,
			state
		} = context;
		if (status === 'READY') {
			state.isSupersetRecoveryPending = true;
			focusKeeper.snapshot();
			grid.reload();
			return;
		}
		const dashboardStatus = SUPERSET_STATUSES[status];
		if (!dashboardStatus) {
			return;
		}
		for (const row of grid.getRows().getBodyChild()) {
			const label = row.node?.querySelector(`${STATUS_WRAPPER_SELECTOR} .dashboard-status-label`);
			if (!label) {
				continue;
			}
			if (dashboardStatus === STATUS_COMPUTED_NOT_LOAD && !main_core.Dom.hasClass(label, FAILED_LABEL_CLASS)) {
				announcer.rememberSupersetFailed(row.getId(), getTitle(row));
			}
			updateDashboardStatus(context, row.getId(), dashboardStatus, row);
		}
	};

	// Every redraw of the own grid: the reports failed by Superset are ready once the grid is drawn again.
	const onGridUpdated = context => {
		if (!context.state.isSupersetRecoveryPending) {
			return;
		}
		context.state.isSupersetRecoveryPending = false;
		context.announcer.noteSupersetRecovered();
	};

	/**
	 * Status cells of the report list: the label, the retry button and what the screen reader hears about them.
	 * A report row is the pair of its id and the report group: a group may have the same id.
	 */
	function createDashboardStatusController(options) {
		const context = {
			...options,
			state: {
				isSupersetRecoveryPending: false
			}
		};
		return {
			findDashboardRow: dashboardId => findDashboardRow(context, dashboardId),
			updateDashboardStatus: (dashboardId, status, row = null) => {
				updateDashboardStatus(context, dashboardId, status, row);
			},
			restartDashboardLoad: dashboardId => restartDashboardLoad(context, dashboardId),
			createReloadBtn,
			onSupersetStatusChange: status => onSupersetStatusChange(context, status),
			onGridUpdated: () => onGridUpdated(context)
		};
	}

	// The grid stays visibility:hidden for the first 10ms of its load animation.
	const CONSTRUCTOR_HINT_VISIBILITY_FRAMES = 5;
	const HINT_CARRIER_SELECTOR = '[data-hint][tabindex="0"]';
	const GROUP_ROW_TYPE = 'G';
	const DASHBOARD_ROW_TYPE = 'D';
	const GROUP_POPUP_ID = 'biconnector-dashboard-group';

	/**
	 * @namespace BX.BIConnector
	 */
	class SupersetDashboardGridManager {
		#dashboardManager = null;
		#grid;
		#filter;
		#tagSelectorDialog;
		#lastPinnedRowId;
		#publishAhaMoment;
		#constructorButtonHint;
		#constructorHintRowNode = null;
		#constructorHintFrameId = null;
		#properties;
		#sharePopups = new Map();
		#focusKeeper;
		#statusController;
		#supersetStatus;
		#isConstructorOpening = false;
		constructor(props) {
			this.#dashboardManager = new biconnector_apacheSupersetDashboardManager.DashboardManager();
			this.#properties = props;
			this.#supersetStatus = props.supersetStatus;
			this.#syncConstructorButton();
			this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
			this.#filter = BX.Main.filterManager.getById(props.gridId);
			this.#focusKeeper = new biconnector_focusKeeper.FocusKeeper({
				grid: this.#grid,
				getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
				restoreFocusEvent: ui_a11y.RESTORE_FOCUS_EVENT
			});
			this.#statusController = createDashboardStatusController({
				grid: this.#grid,
				dashboardManager: this.#dashboardManager,
				focusKeeper: this.#focusKeeper,
				isFocusLost: () => biconnector_focusKeeper.isFocusLost(),
				announcer: new StatusAnnouncer({
					announce: message => ui_a11y.LiveAnnouncer.announce(message, 'polite')
				}),
				getSupersetStatus: () => this.#properties.supersetStatus
			});
			this.#subscribeToEvents();
			this.#focusKeeper.attach();
			// The settings of a report open from the menu of its row by a handler of the server, past this list.
			this.#focusKeeper.watchRowMenuSliders();
			this.#labelTagAddButtons();
			this.#colorPinnedRows();
			this.#initHints();
			this.#showConstructorButtonHint();
			this.#showSelfHostedLicensePopup();
			this.#replaceHistoryState();
		}
		#subscribeToEvents() {
			main_core.Event.bind(window, 'popstate', event => {
				const filterState = event.state?.filter;
				if (!filterState || !main_core.Type.isPlainObject(filterState)) {
					return;
				}
				const filterApi = this.getFilter().getApi();
				this.#focusKeeper.snapshot('filter');
				filterApi.extendFilter(filterState);
			});
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', event => {
				const [sliderEvent] = event.getCompatData();
				if (sliderEvent.getEventId() === 'BIConnector.Superset.DashboardDetail:onDashboardBatchStatusUpdate') {
					const eventArgs = sliderEvent.getData();
					if (eventArgs.dashboardList) {
						this.onUpdatedDashboardBatchStatus(eventArgs.dashboardList);
					}
				} else if (sliderEvent.getEventId() === 'BIConnector.Superset.DashboardTagGrid:onTagChange' || sliderEvent.getEventId() === 'BIConnector.Superset.DashboardTagGrid:onTagDelete') {
					if (this.#tagSelectorDialog) {
						this.#tagSelectorDialog.destroy();
						this.#tagSelectorDialog = null;
					}
					const filterTagValues = this.getFilter().getFilterFieldsValues();
					if (main_core.Type.isUndefined(filterTagValues['TAGS.ID']) || filterTagValues['TAGS.ID'].length === 0) {
						this.#focusKeeper.snapshot();
						this.getGrid().reload();
						return;
					}
					const {
						tagId,
						title
					} = sliderEvent.getData();
					const currentFilteredTags = filterTagValues['TAGS.ID'] ?? [];
					const currentFilteredTagLabels = filterTagValues['TAGS.ID_label'] ?? [];
					const index = currentFilteredTags.findIndex(id => main_core.Text.toInteger(id) === main_core.Text.toInteger(tagId));
					if (sliderEvent.getEventId() === 'BIConnector.Superset.DashboardTagGrid:onTagDelete') {
						currentFilteredTags.splice(index, 1);
						currentFilteredTagLabels.splice(index, 1);
					} else {
						currentFilteredTagLabels[index] = title;
					}
					const filterApi = this.getFilter().getApi();
					this.#focusKeeper.snapshot('filter');
					filterApi.extendFilter({
						'TAGS.ID': currentFilteredTags,
						'TAGS.ID_label': currentFilteredTagLabels
					});
				}
			});
			main_core_events.EventEmitter.subscribe('BIConnector.Superset.DashboardManager:onDashboardBatchStatusUpdate', event => {
				const data = event.getData();
				if (!data.dashboardList) {
					return;
				}
				const dashboardList = data.dashboardList;
				this.onUpdatedDashboardBatchStatus(dashboardList);
			});
			BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
			main_core_events.EventEmitter.subscribe('onPullEvent-biconnector', event => {
				const [eventName, eventData] = event.data;
				if (eventName === 'onDashboardListChanged') {
					this.#onDashboardListChanged();
				} else if (eventName === 'onSupersetStatusUpdated') {
					const status = eventData?.status;
					if (status) {
						this.#onSupersetStatusChange(status);
					}
				}
			});
			main_core_events.EventEmitter.subscribe('BX.Rest.Configuration.Install:onFinish', () => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			});
			main_core_events.EventEmitter.subscribe('Grid::updated', event => {
				this.#labelTagAddButtons();
				this.#initHints();
				this.#colorPinnedRows();
				this.#replaceHistoryState();
				if (event.getData()?.[0]?.getId() === this.#grid?.getId()) {
					this.#statusController.onGridUpdated();
					this.#clearConstructorHintRow();
					this.#showConstructorButtonHint();
				}
			});
			main_core_events.EventEmitter.subscribe('BIConnector.ExportMaster:onDashboardDataLoaded', () => {
				this.#grid.tableUnfade();
			});

			// The slider of the settings or of the form closes after its save: the focus waits for it.
			main_core_events.EventEmitter.subscribe('BX.BIConnector.Settings:onAfterSave', () => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
				this.#focusKeeper.restoreAfterSlider();
			});
			main_core_events.EventEmitter.subscribe('BIConnector.CreateForm:onDashboardCreated', () => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
				this.#focusKeeper.restoreAfterSlider();
			});
			main_core_events.EventEmitter.subscribe('BIConnector.AccessRights:onRightsSaved', () => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			});
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup:onGroupSaved', event => {
				const eventData = event.getData();
				const groupId = eventData?.group?.id;
				const isTitleEdited = eventData?.isTitleEdited;
				const isDashboardListEdited = eventData?.isDashboardListEdited;
				const isScopeListEdited = eventData?.isScopeListEdited;
				if (groupId && (isTitleEdited || isDashboardListEdited || isScopeListEdited)) {
					biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid, main_core.Type.isString(groupId) ? groupId.startsWith('new_') : false, isDashboardListEdited, isScopeListEdited);
				}
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			});
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', event => {
				if (!event.getData()?.isScopeListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDashboardScopeEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid);
			});
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.ScopeSelector:onDialogHide', event => {
				if (!event.getData()?.isScopeListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupScopeEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid);
			});
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardSelector:onDialogHide', event => {
				if (!event.getData()?.isDashboardListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDashboardEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid);
			});
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardList:onDashboardRemove', () => {
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDashboardEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid);
			});
			main_core_events.EventEmitter.subscribe('BIConnector.SharePopup:onShareActivated', event => {
				this.#updateShareLinkCell(event.getData().dashboardId, true);
			});
			main_core_events.EventEmitter.subscribe('BIConnector.SharePopup:onShareDeactivated', event => {
				this.#updateShareLinkCell(event.getData().dashboardId, false);
			});

			// The settings slider emits into the top window.
			const topEventBus = window.top?.BX?.Event?.EventEmitter ?? main_core_events.EventEmitter;
			topEventBus.subscribe('BIConnector.ShareSetting:onChange', event => {
				const dashboardId = main_core.Text.toInteger(event.getData().dashboardId);

				// A cached popup keeps the link state from before the change.
				this.#sharePopups.get(dashboardId)?.hide();
				this.#sharePopups.delete(dashboardId);
				this.#focusKeeper.snapshot();
				this.getGrid().reload();
			});

			// The group window says it closes while its content is still in place; the global close is the fallback.
			main_core_events.EventEmitter.subscribe('BIConnector.Internal.GroupPopup:onPopupClose', () => {
				this.#restoreFocusAfterGroupPopup();
			});
			main_core_events.EventEmitter.subscribe('BX.Main.Popup:onAfterClose', event => {
				const [popup] = event.getCompatData();
				if (popup?.getId?.() === GROUP_POPUP_ID) {
					this.#restoreFocusAfterGroupPopup(popup);
				}
			});
		}
		#restoreFocusAfterGroupPopup(popup = null) {
			const groupPopup = popup ?? main_popup.PopupManager.getPopupById(GROUP_POPUP_ID);
			this.#focusKeeper.restore('dialog', groupPopup?.getPopupContainer() ?? null);
		}
		#setRowActionsTarget(rowId, groupId = DASHBOARD_ROW_TYPE) {
			this.#focusKeeper.setTarget({
				rowId: String(rowId),
				groupId,
				role: biconnector_focusKeeper.ROLE_ACTIONS
			});
		}

		/**
		 * Where the focus goes after a window whose opener is gone: the «...» of the row, else the search of the filter.
		 */
		#getRowRestoreTarget(rowId, groupId = DASHBOARD_ROW_TYPE) {
			return () => {
				const row = this.#grid.getContainer()?.querySelector(`tr.main-grid-row-body[data-id="${rowId}"][data-group-id="${groupId}"]`);
				return row?.querySelector('.main-grid-row-action-button') ?? this.#filter?.getSearch?.()?.getInput?.() ?? null;
			};
		}
		#initHints() {
			// The grid keeps its container on a redraw: the hints of the new rows come from the same manager.
			biconnector_focusHint.FocusHint.bind(this.#grid.getContainer(), {
				selector: HINT_CARRIER_SELECTOR,
				popupParameters: {
					autoHide: true
				}
			});
		}
		#onSupersetStatusChange(status) {
			this.#supersetStatus = status;
			this.#syncConstructorButton();
			this.#statusController.onSupersetStatusChange(status);
		}
		#onDashboardListChanged() {
			this.#focusKeeper.snapshot();
			this.getGrid().reload();
		}

		/**
		 * Warning about the term of the license running out, shown to an administrator of a boxed portal. The texts and
		 * the decision to show it come resolved from the server; the only thing decided here is that a popup seen once
		 * does not come back.
		 */
		#showSelfHostedLicensePopup() {
			const popup = this.#properties.selfHostedLicensePopup;
			if (!main_core.Type.isPlainObject(popup)) {
				return;
			}
			this.#properties.selfHostedLicensePopup = null;
			const rememberTerm = () => {
				BX.userOptions.save('biconnector', 'selfhost_license_expiry_popup', popup.termKey, true);
			};
			ui_dialogs_messagebox.MessageBox.create({
				title: popup.title,
				message: popup.text,
				// Without an address there is nothing to offer, and the window keeps its plain confirmation button.
				buttons: popup.actionUrl ? [this.#getLicenseRenewalButton(popup, rememberTerm)] : ui_dialogs_messagebox.MessageBoxButtons.OK,
				onOk: messageBox => messageBox.close(),
				popupOptions: {
					// Named so that a test can find the window: the texts of the popup come from the server and change
					// with the license.
					id: 'biconnector-selfhost-license-popup',
					events: {
						// Written on any way out of the popup, the cross included: the term has been seen, and the next
						// opening of the grid must not warn about it again.
						onPopupClose: rememberTerm
					}
				}
			}).show();
		}

		/**
		 * The call to action is an anchor and not a handler: the address is resolved by the server, and a click on it
		 * leaves for another tab without closing the window. `onPopupClose` therefore does not fire on that click, so
		 * the term is written down right here; a later close writes the same value again, which costs one request and
		 * changes nothing.
		 */
		#getLicenseRenewalButton(popup, rememberTerm) {
			return new ui_buttons.Button({
				text: popup.actionText,
				// The size and the colour of the buttons the message box builds for itself once it has a title.
				size: ui_buttons.ButtonSize.MEDIUM,
				color: ui_buttons.Button.Color.PRIMARY,
				link: popup.actionUrl,
				props: {
					target: '_blank',
					rel: 'noopener'
				},
				onclick: rememberTerm
			});
		}
		#showDraftGuide(node) {
			if (!this.#properties.isNeedShowDraftGuide) {
				return;
			}
			const labelNode = node.querySelector('.dashboard-status-label.ui-label-default');
			const cellNode = labelNode ? labelNode.closest('.main-grid-cell') : null;
			const guide = new ui_tour.Guide({
				steps: [{
					target: cellNode ?? node,
					title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DRAFT_GUIDE_TITLE'),
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DRAFT_GUIDE_TEXT'),
					events: {
						onClose: () => {
							BX.userOptions.save('biconnector', 'draft_guide', 'is_over', true);
						}
					},
					rounded: false,
					position: 'bottom',
					areaPadding: 0
				}],
				onEvents: true
			});
			guide.start();
			this.#properties.isNeedShowDraftGuide = false;
		}
		#showPublishAhaMoment(dashboardId, dashboardType) {
			const ahaMomentOptions = this.#properties.publishAhaMoment;
			if (!main_core.Type.isPlainObject(ahaMomentOptions) || ahaMomentOptions.canShow !== true) {
				return;
			}
			const row = this.#grid.getRows().getById(dashboardId);
			const bindElement = row?.node?.querySelector('.main-grid-cell.main-grid-cell-action .main-grid-row-action-button') ?? row?.node?.querySelector('.main-grid-cell.main-grid-cell-action');
			if (!main_core.Type.isDomNode(bindElement)) {
				return;
			}
			const actions = [{
				text: ahaMomentOptions.laterButtonText ?? '',
				style: 'secondary'
			}, {
				text: ahaMomentOptions.addButtonText ?? '',
				style: 'primary',
				onclick: () => {
					biconnector_apacheSupersetDashboardManager.DashboardManager.openSettingsSlider(dashboardId, dashboardType);
				}
			}];
			if (!this.#publishAhaMoment) {
				this.#publishAhaMoment = new biconnector_ahaMoment.AhaMoment({
					...ahaMomentOptions,
					bindElement,
					popupAlignment: 'start',
					popupOffsetLeftAdjustment: -33,
					actions
				});
			} else {
				this.#publishAhaMoment.setBindElement(bindElement);
				this.#publishAhaMoment.setActions(actions);
			}
			this.#publishAhaMoment.show();
		}
		#showConstructorButtonHint() {
			if (this.#constructorHintFrameId !== null) {
				cancelAnimationFrame(this.#constructorHintFrameId);
				this.#constructorHintFrameId = null;
			}

			// BX.SpotLight caches the target rect before its own visibility check and never retries,
			// so the target must already be visible when the hint is shown.
			let framesLeft = CONSTRUCTOR_HINT_VISIBILITY_FRAMES;
			const showWhenTargetIsVisible = () => {
				this.#constructorHintFrameId = null;
				const icon = this.#findConstructorButtonIcon();
				if (icon && framesLeft > 0 && main_core.Dom.style(icon, 'visibility') === 'hidden') {
					framesLeft--;
					this.#constructorHintFrameId = requestAnimationFrame(showWhenTargetIsVisible);
					return;
				}
				this.#showConstructorButtonHintNow();
			};
			showWhenTargetIsVisible();
		}
		#showConstructorButtonHintNow() {
			const hintOptions = this.#properties.constructorButtonHint;
			if (!main_core.Type.isPlainObject(hintOptions) || hintOptions.canShow !== true) {
				return;
			}

			// The hint is a one-shot: AhaMoment drops its own canShow as soon as the user has closed it.
			if (this.#constructorButtonHint && !this.#constructorButtonHint.canShow) {
				return;
			}

			// Our own popup counts as shown, so the guard must not fire while the hint is still up.
			if (!this.#constructorButtonHint?.isShown && main_popup.PopupManager.isAnyPopupShown()) {
				return;
			}
			const bindElement = this.#findConstructorButtonIcon();
			const rowNode = bindElement?.closest('.main-grid-row');
			if (!rowNode) {
				return;
			}
			if (this.#constructorButtonHint) {
				this.#constructorButtonHint.setBindElement(bindElement);
			} else {
				this.#constructorButtonHint = new biconnector_ahaMoment.AhaMoment({
					...hintOptions,
					bindElement
				});
			}
			const wasShown = this.#constructorButtonHint.isShown;
			this.#clearConstructorHintRow();
			main_core.Dom.addClass(rowNode, 'biconnector-constructor-hint-row');
			this.#constructorHintRowNode = rowNode;
			this.#constructorButtonHint.show();
			if (!this.#constructorButtonHint.isShown) {
				this.#clearConstructorHintRow();
				return;
			}
			if (!wasShown) {
				// AhaMoment exposes no lifecycle callbacks; its popup is the only place that reports a close.
				this.#constructorButtonHint.popup?.subscribeOnce('onClose', () => {
					this.#clearConstructorHintRow();
				});
			}
		}
		#findConstructorButtonIcon() {
			for (const row of this.#grid.getRows().getBodyChild()) {
				const icon = row.getNode().querySelector('.dashboard-title-constructor-button i');
				if (icon) {
					return icon;
				}
			}
			return null;
		}
		#clearConstructorHintRow() {
			if (this.#constructorHintRowNode) {
				main_core.Dom.removeClass(this.#constructorHintRowNode, 'biconnector-constructor-hint-row');
				this.#constructorHintRowNode = null;
			}
		}
		#labelTagAddButtons() {
			const container = this.#grid?.getContainer?.();
			if (main_core.Type.isDomNode(container)) {
				labelTagAddButtons(container, biconnector_focusKeeper.TAG_ADD_SELECTOR);
			}
		}
		#colorPinnedRows() {
			this.#lastPinnedRowId = 0;
			const rows = this.#grid.getRows().getBodyChild();
			for (const row of rows) {
				if (row.node.querySelector('.dashboard-unpin-icon')) {
					main_core.Dom.addClass(row.node, 'biconnector-dashboard-pinned');
					this.#lastPinnedRowId = row.getId();
				}
			}
		}
		onUpdatedDashboardBatchStatus(dashboardList) {
			for (const dashboard of dashboardList) {
				this.updateDashboardStatus(dashboard.id, dashboard.status);
			}
		}
		getGrid() {
			return this.#grid;
		}
		getFilter() {
			return this.#filter;
		}

		/**
		 * @param params LoginPopupParams
		 * @param openedFrom
		 */
		showLoginPopup(params, openedFrom = 'unknown') {
			if (!main_core.Type.isNumber(params.dashboardId) || !['CUSTOM', 'MARKET', 'SYSTEM'].includes(params.type) || !main_core.Type.isStringFilled(params.editUrl)) {
				// noinspection JSIgnoredPromiseFromCall
				console.error('SupersetDashboardGridManager: showLoginPopup called with invalid params', params);
				return;
			}
			const grid = this.getGrid();
			if (params.type === 'CUSTOM') {
				grid.tableFade();
			}
			this.#dashboardManager.processEditDashboard({
				id: params.dashboardId,
				type: params.type,
				editLink: params.editUrl,
				// The button leads to the constructor, so the copy opens ready for editing,
				// the same way a custom report does.
				openInEditMode: true,
				restoreTarget: this.#getRowRestoreTarget(params.dashboardId)
			}, () => {
				grid.tableUnfade();
			}, popupType => {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_edit', {
					c_sub_section: popupType,
					c_element: openedFrom,
					type: params.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(params.appId),
					p2: params.dashboardId,
					status: 'success'
				});
			}, popupType => {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_edit', {
					c_sub_section: popupType,
					c_element: openedFrom,
					type: params.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(params.appId),
					p2: params.dashboardId,
					status: 'error'
				});
			});
		}
		showSharePopup(element) {
			if (element.dataset.banned === 'Y') {
				return;
			}
			const dashboardId = parseInt(element.dataset.dashboardId, 10);
			const shareDataRaw = element.dataset.share;
			let initialShareData = null;
			if (shareDataRaw && shareDataRaw !== '' && shareDataRaw !== '""') {
				try {
					initialShareData = JSON.parse(shareDataRaw);
				} catch {}
			}
			if (!this.#sharePopups.has(dashboardId)) {
				this.#sharePopups.set(dashboardId, new biconnector_sharePopup.SharePopup({
					dashboardId,
					dashboardTitle: element.dataset.title ?? '',
					initialShareData,
					type: (element.dataset.type ?? '').toLowerCase(),
					analyticsElement: 'grid_menu'
				}));
			}
			this.#sharePopups.get(dashboardId).show();
		}
		#updateShareLinkCell(dashboardId, isActive) {
			const row = this.#grid.getRows().getById(dashboardId);
			if (!row) {
				return;
			}
			const cell = row.getCellById('SHARE_LINK');
			if (!cell) {
				return;
			}
			const link = cell.querySelector('.dashboard-share-link');
			if (!link || link.dataset.banned === 'Y') {
				return;
			}
			paintShareLinkState(link, isActive);
		}
		#isActiveGroupIdFilter() {
			const filterFieldsValues = this.getFilter().getFilterFieldsValues();
			const selectedGroups = filterFieldsValues['GROUPS.ID'] ?? [];
			return selectedGroups.length > 0;
		}

		/**
		 * @param event PointerEvent
		 */
		showCreationMenu(event) {
			const openedMenu = main_popup.MenuManager.getMenuById('biconnector-creation-menu');
			if (openedMenu) {
				openedMenu.close();
				return;
			}
			const items = [];
			// The menu part renders no id of its own: it is the button whose onclick runs this handler.
			const menuPartNode = main_core.Type.isDomNode(event?.currentTarget) ? event.currentTarget : event?.target?.closest?.('.ui-btn-menu') ?? null;
			const getMenuPart = () => menuPartNode;
			let isItemChosen = false;
			// The window opened from the menu takes the focus, and brings it back to the menu part when it closes.
			const setMenuPartTarget = () => {
				isItemChosen = true;
				const menuPart = getMenuPart();
				if (menuPart) {
					this.#focusKeeper.setTarget({
						element: menuPart
					});
				}
			};
			if (this.#properties.isAvailableDashboardCreation) {
				items.push({
					text: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_LIST_MENU_ITEM_NEW_DASHBOARD'),
					onclick: () => {
						setMenuPartTarget();
						this.openCreationSlider();
						creationMenu.close();
					}
				});
			}
			if (this.#properties.isAvailableGroupCreation) {
				items.push({
					text: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_LIST_MENU_ITEM_NEW_GROUP'),
					onclick: () => {
						setMenuPartTarget();
						this.showCreationGroupPopup();
						creationMenu.close();
					},
					disabled: this.#isActiveGroupIdFilter()
				});
			}
			items.push({
				text: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_LIST_MENU_ITEM_CREATE_DASHBOARD'),
				onclick: () => {
					setMenuPartTarget();
					this.showMarketSlider(this.#properties.isMarketExists, this.#properties.marketUrl);
					creationMenu.close();
				}
			}, {
				text: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_LIST_MENU_ITEM_ORDER_DASHBOARD'),
				onclick: () => {
					setMenuPartTarget();
					BX.BIConnector.ApacheSupersetFeedbackForm.requestIntegrationFormOpen();
					creationMenu.close();
				}
			});
			const creationMenu = main_popup.MenuManager.create({
				id: 'biconnector-creation-menu',
				closeByEsc: true,
				// Set explicitly: by default main.popup traps the focus only where ui.a11y enables it, and without
				// the trap the keyboard does not enter the menu and the arrows do not move in it.
				focusTrap: {
					initialFocus: 'container'
				},
				// While a popup fades in, main.popup keeps its trap idle, so a key pressed in that moment is lost.
				// The fading is set back before the show for the mouse only.
				animation: false,
				closeIcon: false,
				cacheable: false,
				angle: true,
				offsetLeft: 20,
				items,
				autoHide: true,
				bindElement: event.target
			});
			const creationPopup = creationMenu.getPopupWindow();
			creationPopup.subscribe('onShow', () => {
				main_core.Dom.attr(menuPartNode, 'aria-expanded', 'true');
			});
			creationPopup.subscribe('onClose', () => {
				main_core.Dom.attr(menuPartNode, 'aria-expanded', 'false');
			});
			bindMenuFocusReturn(creationMenu.getPopupWindow(), () => isItemChosen ? null : getMenuPart(), biconnector_focusKeeper.isFocusLost);
			const isKeyboard = ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'keyboard';
			creationPopup.setAnimation(isKeyboard ? false : 'fading');
			creationMenu.show();
		}
		restartDashboardLoad(dashboardId) {
			// noinspection JSIgnoredPromiseFromCall
			this.#statusController.restartDashboardLoad(dashboardId);
		}
		updateDashboardStatus(dashboardId, status, row = null) {
			this.#statusController.updateDashboardStatus(dashboardId, status, row);
		}
		createReloadBtn(dashboardId, title = '') {
			return this.#statusController.createReloadBtn(dashboardId, title);
		}
		duplicateDashboard(dashboardId, analyticInfo = null) {
			this.#setRowActionsTarget(dashboardId);
			const grid = this.getGrid();
			grid.tableFade();
			let copyFinished = false;
			const finishCopy = () => {
				if (copyFinished) {
					return;
				}
				copyFinished = true;
				try {
					grid.tableUnfade();
				} catch (cleanupError) {
					console.error(cleanupError);
				}
			};
			const runResultBranch = branch => {
				try {
					branch();
				} catch (handlerError) {
					setTimeout(() => {
						throw handlerError;
					}, 0);
				} finally {
					finishCopy();
				}
			};
			return this.#dashboardManager.duplicateDashboard(dashboardId).then(response => runResultBranch(() => {
				const gridRealtime = grid.getRealtime();
				const newDashboard = response.data.dashboard;
				const newRow = {
					id: newDashboard.id,
					columns: newDashboard.columns,
					actions: newDashboard.actions
				};
				const firstDashboardRow = this.#grid.getRows().getRowsByGroupId('D').find(row => !main_core.Dom.hasClass(row.node, 'biconnector-dashboard-pinned'));
				if (firstDashboardRow) {
					newRow.insertBefore = firstDashboardRow?.getId();
				} else {
					newRow.insertAfter = 0;
				}
				gridRealtime.addRow(newRow);
				const newRowNode = this.#grid.getRows().getById(newDashboard.id).node;
				markDashboardRow(newRowNode, newDashboard.title);
				this.#labelTagAddButtons();
				this.#focusKeeper.restore('redraw');
				const editableData = grid.getParam('EDITABLE_DATA');
				if (BX.type.isPlainObject(editableData)) {
					editableData[newDashboard.id] = {
						TITLE: newDashboard.title
					};
				}
				const counterTotalTextContainer = grid.getCounterTotal().querySelector('.main-grid-panel-content-text');
				counterTotalTextContainer.textContent++;
				this.#initHints();
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_COPY_NOTIFICATION_ADDED')
				});
				if (analyticInfo !== null) {
					biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_copy', {
						type: analyticInfo.type,
						p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(analyticInfo.appId),
						p2: dashboardId,
						status: 'success',
						c_element: analyticInfo.from
					});
				}
			}), response => runResultBranch(() => {
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_COPY_NOTIFICATION_ERROR'));
				if (analyticInfo !== null) {
					biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_copy', {
						type: analyticInfo.type,
						p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(analyticInfo.appId),
						p2: dashboardId,
						status: 'error',
						c_element: analyticInfo.from
					});
				}
			}));
		}
		#notifyError(response, fallbackMessage) {
			BX.UI.Notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, fallbackMessage)
			});
		}
		exportDashboard(dashboardId) {
			const grid = this.getGrid();
			grid.tableFade();
			this.#setRowActionsTarget(dashboardId);

			// The item of the row menu is gone by the time the window shows: the window returns to «...» of the row.
			return this.#dashboardManager.exportDashboard(dashboardId, 'grid_menu', {
				opener: this.#statusController.findDashboardRow(dashboardId)?.getActionsButton() ?? null,
				restoreTarget: this.#getRowRestoreTarget(dashboardId)
			});
		}
		publish(dashboardId, options = null) {
			const publishOptions = main_core.Type.isPlainObject(options) ? options : {};
			const dashboardType = publishOptions.type ?? 'CUSTOM';
			this.#setRowActionsTarget(dashboardId);
			this.#dashboardManager.toggleDraft(dashboardId, true).then(() => {
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId, null, null, () => {
					this.#focusKeeper.restore('redraw');
					this.#showPublishAhaMoment(dashboardId, dashboardType);
				});
			}).catch(() => {
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_PUBLISH_NOTIFICATION_ERROR')
				});
			});
		}
		setDraft(dashboardId) {
			this.#setRowActionsTarget(dashboardId);
			this.#dashboardManager.toggleDraft(dashboardId, false).then(() => {
				this.#sharePopups.delete(dashboardId);
				this.updateDashboardStatus(dashboardId, biconnector_apacheSupersetDashboardManager.DashboardManager.DASHBOARD_STATUS_DRAFT);
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId, null, null, result => {
					this.#focusKeeper.restore('redraw');
					this.#showDraftGuide(this.#grid.getRows().getById(dashboardId).node);
				});
			}).catch(() => {
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_SET_DRAFT_NOTIFICATION_ERROR')
				});
			});
		}
		deleteDashboard(dashboardId, dashboardType) {
			this.#setRowActionsTarget(dashboardId);
			this.#dashboardManager.showDeleteDashboardDialog({
				dashboardId,
				dashboardType,
				opener: this.#statusController.findDashboardRow(dashboardId)?.getActionsButton() ?? null,
				restoreTarget: this.#getRowRestoreTarget(dashboardId)
			}).then(result => {
				if (result.status === 'deleted') {
					this.#focusKeeper.snapshot();
					this.getGrid().reload();
				}
			}).catch(() => {});
		}
		deleteGroup(groupId) {
			this.#setRowActionsTarget(groupId, GROUP_ROW_TYPE);

			// The deletion cannot be undone, so the dialog opens with the focus on the safe answer.
			const cancelButton = new ui_buttons.CancelButton({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_GROUP_POPUP_CAPTION_NO'),
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				onclick: () => deletePopup.hide()
			});
			const deletePopup = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_GROUP_POPUP_TITLE_MSGVER_1'),
				subtitle: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_GROUP_POPUP_DESC'),
				hasCloseButton: true,
				closeByEsc: true,
				hasOverlay: true,
				disableScrolling: true,
				centerButtons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_GROUP_POPUP_CAPTION_YES'),
					useAirDesign: true,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED_ALERT,
					onclick: button => {
						biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDeleteAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid);
						button.setWaiting();
						this.#dashboardManager.deleteGroup(groupId).then(() => {
							this.#focusKeeper.snapshot();
							this.getGrid().reload();
							deletePopup.hide();
						}).catch(response => {
							deletePopup.hide();
							this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_GROUP_ERROR'));
						});
					}
				}), cancelButton],
				events: {
					onAfterHide: () => {
						this.#focusKeeper.restore('dialog', cancelButton.getContainer());
					}
				}
			});

			// The window has a subtitle and no content: any node inside the window binds it. The keeper returns
			// the focus first, so the window only names itself, traps Tab and starts on the safe answer.
			biconnector_dialogA11y.DialogA11y.bind(deletePopup, cancelButton.getContainer(), {
				initialFocus: () => cancelButton.getContainer(),
				restoreTarget: this.#getRowRestoreTarget(groupId, GROUP_ROW_TYPE),
				narrow: true
			});
			deletePopup.show();
		}
		#getConstructorUnavailableReason() {
			return this.#properties.constructorButton?.unavailableReasons?.[this.#supersetStatus] ?? null;
		}
		#syncConstructorButton() {
			const buttonId = this.#properties.constructorButton?.id;
			const button = buttonId ? document.querySelector(`[data-btn-uniqid="${buttonId}"]`) : null;
			if (!button) {
				return;
			}
			const isUnavailable = this.#getConstructorUnavailableReason() !== null;
			main_core.Dom.toggleClass(button, 'ui-btn-disabled', isUnavailable);
			// ButtonManager turns the disabled class into the native attribute, which swallows the explaining click.
			main_core.Dom.attr(button, {
				disabled: null,
				tabindex: '0',
				'aria-disabled': isUnavailable ? 'true' : null
			});
		}
		async openConstructorWorkspace() {
			const unavailableReason = this.#getConstructorUnavailableReason();
			if (unavailableReason) {
				BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(unavailableReason)
				});
				return;
			}
			if (this.#isConstructorOpening) {
				return;
			}
			this.#isConstructorOpening = true;
			try {
				await this.#dashboardManager.openConstructorWorkspace();
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'constructor_open', {
					c_element: 'grid_toolbar',
					status: 'success'
				});
			} catch {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'constructor_open', {
					c_element: 'grid_toolbar',
					status: 'error'
				});
			} finally {
				this.#isConstructorOpening = false;
			}
		}
		openCreationSlider() {
			const filterFieldsValues = this.getFilter().getFilterFieldsValues();
			const selectedGroups = filterFieldsValues['GROUPS.ID'] ?? [];
			this.#dashboardManager.openCreationSlider(selectedGroups);
		}
		notifyPermissionErrorOpenCreationSlider() {
			BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_LIST_ERROR_OPEN_CREATE_DASHBOARD')
			});
		}
		showMarketSlider(isMarketExists, marketUrl) {
			biconnector_apacheSupersetMarketManager.ApacheSupersetMarketManager.openMarket(isMarketExists, marketUrl, 'menu');
		}
		showCreationGroupPopup() {
			if (this.#isActiveGroupIdFilter()) {
				return;
			}
			this.#dashboardManager.showCreationGroupPopup();
			biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendClickGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid, true);
		}
		#getTitleNameLink(dashboardId) {
			const titleCell = this.getGrid().getRows().getById(dashboardId)?.getCellById('TITLE');
			return titleCell?.querySelector('.biconnector-grid-title a');
		}
		showGroupSettingsPopup(groupId) {
			biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendClickGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.grid, false);
			this.#setRowActionsTarget(String(groupId).replace(/^G/, ''), GROUP_ROW_TYPE);
			this.#grid.tableFade();
			this.#dashboardManager.showGroupSettingsPopup(groupId).then(() => {
				this.#grid.tableUnfade();
			}).catch(() => {
				this.#grid.tableUnfade();
			});
		}
		handleGroupTitleClick(groupJson) {
			this.#pushHistoryState();

			// A group replaces the groups already in the filter instead of joining them, and a click on the group
			// the list is filtered by takes the condition off. One extendFilter() applies the filter once.
			const isFiltered = Boolean(groupJson.IS_FILTERED);
			this.#focusKeeper.snapshot('filter');
			this.getFilter().getApi().extendFilter({
				'GROUPS.ID': isFiltered ? [] : [String(groupJson.ID)],
				'GROUPS.ID_label': isFiltered ? [] : [groupJson.TITLE]
			});
		}
		handleTagClick(tagJson) {
			const tag = JSON.parse(tagJson);
			this.handleFilterChange({
				fieldId: 'TAGS.ID',
				...tag
			});
		}
		handleTagAddClick(dashboardId, preselectedIds, event) {
			const onTagsChange = () => {
				const tags = this.#tagSelectorDialog.getSelectedItems().map(item => item.getId());
				this.#dashboardManager.setDashboardTags(dashboardId, tags).then(() => {
					this.#focusKeeper.snapshot();
					this.getGrid().updateRow(dashboardId, null, null, () => {
						const anchor = this.getGrid().getRows().getById(dashboardId)?.getCellById('TAGS');
						if (anchor && this.#tagSelectorDialog) {
							this.#tagSelectorDialog.setTargetNode(anchor);
						}
					});
					const filterTagValues = this.getFilter().getFilterFieldsValues();
					const currentFilteredTags = filterTagValues['TAGS.ID'] ?? [];
					if (currentFilteredTags.length > 0) {
						const filtered = tags.filter(tagId => currentFilteredTags.includes(String(tagId)));
						if (filtered.length === 0) {
							this.#tagSelectorDialog.destroy();
							this.#tagSelectorDialog = null;
						}
					}
				}).catch(response => {
					this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_SET_TAGS_ERROR'));
				});
			};
			const entityId = 'biconnector-superset-dashboard-tag';
			const preselectedItems = [];
			JSON.parse(preselectedIds).forEach(id => preselectedItems.push([entityId, id]));
			this.#focusKeeper.setTarget({
				rowId: String(dashboardId),
				groupId: DASHBOARD_ROW_TYPE,
				role: biconnector_focusKeeper.ROLE_TAG_ADD
			});
			this.#tagSelectorDialog = new ui_entitySelector.Dialog({
				id: 'biconnector-superset-tag-widget',
				targetNode: event.getData().button,
				enableSearch: true,
				width: 350,
				height: 400,
				multiple: true,
				dropdownMode: true,
				compactView: true,
				context: entityId,
				clearUnavailableItems: true,
				entities: [{
					id: entityId,
					options: {
						dashboardId
					}
				}],
				preselectedItems,
				searchOptions: {
					allowCreateItem: false
				},
				footer: biconnector_entitySelector.TagFooter,
				events: {
					// destroy() sends no close event: then the redraw of the grid brings the focus back.
					onHide: event => {
						const container = event.getTarget().getPopup?.()?.getPopupContainer?.() ?? null;
						this.#focusKeeper.restore('dialog', container);
					},
					onSearch: event => {
						const query = event.getData().query;
						const footer = this.#tagSelectorDialog.getFooter();
						const footerWrapper = this.#tagSelectorDialog.getFooterContainer();
						if (main_core.Type.isStringFilled(query.trim()) && footer.canCreateTag()) {
							main_core.Dom.show(footerWrapper.querySelector('#tags-widget-custom-footer-add-new'));
							main_core.Dom.show(footerWrapper.querySelector('#tags-widget-custom-footer-conjunction'));
							return;
						}
						main_core.Dom.hide(footerWrapper.querySelector('#tags-widget-custom-footer-add-new'));
						main_core.Dom.hide(footerWrapper.querySelector('#tags-widget-custom-footer-conjunction'));
					},
					'Search:onItemCreateAsync': searchEvent => {
						return new Promise((resolve, reject) => {
							const {
								searchQuery
							} = searchEvent.getData();
							const name = searchQuery.getQuery();
							this.#dashboardManager.addTag(name).then(result => {
								const newTag = result.data;
								const item = this.#tagSelectorDialog.addItem({
									id: newTag.ID,
									entityId,
									title: name,
									tabs: 'all'
								});
								if (item) {
									item.select();
								}
								resolve();
							}).catch(result => {
								const errors = main_core.Type.isArray(result?.errors) ? result.errors : [];
								const messages = errors.map(error => biconnector_errorMessage.getUserFacingErrorHtml(error)).filter(message => message !== null);
								if (messages.length === 0) {
									messages.push(main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_CREATE_TAG_ERROR'));
								}
								const alert = main_core.Tag.render`
									<div class="dashboard-tag-already-exists-alert" role="alert">
										<div class='ui-alert ui-alert-xs ui-alert-danger'>
											<span class='ui-alert-message'>
												${messages.join('<br>')}
											</span>
										</div>
									</div>
								`;
								const footerContainer = this.#tagSelectorDialog.getFooterContainer();
								const previousAlert = footerContainer.querySelector('.dashboard-tag-already-exists-alert');
								if (previousAlert) {
									main_core.Dom.remove(previousAlert);
								}
								main_core.Dom.prepend(alert, footerContainer);
								setTimeout(() => {
									main_core.Dom.remove(alert);
								}, 8000);
								reject();
							});
						});
					},
					'Item:onSelect': main_core.Runtime.debounce(onTagsChange, 100, this),
					'Item:onDeselect': main_core.Runtime.debounce(onTagsChange, 100, this)
				}
			});
			this.#tagSelectorDialog.show();
		}
		handleCreatedByClick(ownerData) {
			this.handleFilterChange({
				fieldId: 'CREATED_BY_ID',
				...ownerData
			});
		}
		handleFilterChange(fieldData) {
			const filterFieldsValues = this.getFilter().getFilterFieldsValues();
			let currentFilteredField = filterFieldsValues[fieldData.fieldId] ?? [];
			let currentFilteredFieldLabel = filterFieldsValues[`${fieldData.fieldId}_label`] ?? [];
			if (fieldData.IS_FILTERED) {
				const isKept = value => parseInt(value, 10) !== fieldData.ID;
				// Values and labels are parallel arrays, so the label goes by the value position:
				// a label saved before an update may differ from the current title.
				if (currentFilteredFieldLabel.length === currentFilteredField.length) {
					currentFilteredFieldLabel = currentFilteredFieldLabel.filter((label, index) => isKept(currentFilteredField[index]));
				}
				currentFilteredField = currentFilteredField.filter(value => isKept(value));
			} else if (!currentFilteredField.includes(fieldData.ID)) {
				currentFilteredField.push(fieldData.ID.toString());
				currentFilteredFieldLabel.push(fieldData.TITLE);
			}
			const filterApi = this.getFilter().getApi();
			const filterToExtend = {};
			filterToExtend[fieldData.fieldId] = currentFilteredField;
			filterToExtend[`${fieldData.fieldId}_label`] = currentFilteredFieldLabel;
			this.#focusKeeper.snapshot('filter');
			filterApi.extendFilter(filterToExtend);
		}
		addToTopMenu(dashboardId, url, restrictionCode = null) {
			BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_ADD_TO_TOP_MENU_SUCCESS')
			});
			this.#setRowActionsTarget(dashboardId);
			this.#switchTopMenuAction(dashboardId, true, url, restrictionCode);
			return this.#dashboardManager.addToTopMenu(dashboardId).then(response => {
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId);
			}).catch(response => {
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId);
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_ADD_TO_TOP_MENU_ERROR')
				});
			});
		}
		deleteFromTopMenu(dashboardId, url, restrictionCode = null) {
			BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_FROM_TOP_MENU_SUCCESS')
			});
			this.#setRowActionsTarget(dashboardId);
			this.#switchTopMenuAction(dashboardId, false, url, restrictionCode);
			return this.#dashboardManager.deleteFromTopMenu(dashboardId).then(response => {
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId);
			}).catch(response => {
				this.#focusKeeper.snapshot();
				this.#grid.updateRow(dashboardId);
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_DELETE_FROM_TOP_MENU_ERROR')
				});
			});
		}
		#switchTopMenuAction(dashboardId, isInTopMenu, url = '/', restrictionCode = null) {
			const row = this.#grid.getRows().getById(dashboardId);
			const rowActions = row?.getActions();
			for (const [index, action] of rowActions.entries()) {
				if (isInTopMenu && action.ACTION_ID === 'addToTopMenu') {
					rowActions[index].ACTION_ID = 'deleteFromTopMenu';
					rowActions[index].onclick = `BX.BIConnector.SupersetDashboardGridManager.Instance.deleteFromTopMenu(${dashboardId}, \`${url}\`, \`${restrictionCode}\`)`;
					rowActions[index].text = main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_ACTION_ITEM_DELETE_FROM_TOP_MENU');
				} else if (!isInTopMenu && action.ACTION_ID === 'deleteFromTopMenu') {
					rowActions[index].ACTION_ID = 'addToTopMenu';
					rowActions[index].onclick = `BX.BIConnector.SupersetDashboardGridManager.Instance.addToTopMenu(${dashboardId}, \`${url}\`, \`${restrictionCode}\`)`;
					rowActions[index].text = main_core.Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_ACTION_ITEM_ADD_TO_TOP_MENU');
				}
			}
			row.setActions(rowActions);
			const dashboardTitle = this.#getTitleNameLink(dashboardId)?.innerText ?? row.getEditData().TITLE ?? '';
			const onClick = restrictionCode ? `top.BX.UI.InfoHelper.show('${restrictionCode}');` : `window.open(\`${url}\`, '_blank');`;
			const isLocked = restrictionCode ? true : false;
			const menu = BX.Main.interfaceButtonsManager.getById('biconnector_superset_menu');
			if (isInTopMenu && dashboardTitle) {
				menu.addMenuItem({
					ID: `biconnector_superset_menu_dashboard_${dashboardId}`,
					TEXT: dashboardTitle,
					ON_CLICK: onClick,
					IS_LOCKED: isLocked,
					// TODO: Temporary workaround for compatibility with main 25.300.0, remove after that version is released
					id: `biconnector_superset_menu_dashboard_${dashboardId}`,
					text: dashboardTitle,
					onClick,
					isLocked
				});
				const menuItem = menu.getItemById(`biconnector_superset_menu_dashboard_${dashboardId}`);
				const firstMenuItem = menu.getVisibleItems();
				main_core.Dom.insertBefore(menuItem, firstMenuItem[0]);
			} else {
				const menuItem = menu.getItemById(`biconnector_superset_menu_dashboard_${dashboardId}`);
				menu.deleteMenuItem(menuItem);
			}
		}
		pin(dashboardId) {
			return this.#dashboardManager.pin(dashboardId).then(() => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			}).catch(() => {});
		}
		unpin(dashboardId) {
			return this.#dashboardManager.unpin(dashboardId).then(() => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			}).catch(() => {});
		}
		#isWindowHistoryReady() {
			return window && window.history && main_core.Type.isFunction(window.history.pushState) && main_core.Type.isFunction(window.history.replaceState);
		}
		#replaceHistoryState() {
			if (!this.#isWindowHistoryReady()) {
				return;
			}
			const state = history.state ?? {};
			const filter = this.getFilter();
			const filterState = main_core.clone(filter.getFilterFieldsValues());
			history.replaceState({
				...state,
				filter: filterState
			}, '', window.location.href);
		}
		#pushHistoryState() {
			if (!this.#isWindowHistoryReady()) {
				return;
			}
			const state = history.state ?? {};
			const filter = this.getFilter();
			const filterState = main_core.clone(filter.getFilterFieldsValues());
			history.pushState({
				...state,
				filter: filterState
			}, '', window.location.href);
		}
		openDashboardInConstructor(params) {
			// System and market reports cannot be edited in place: the shared flow offers a copy
			// and opens the copy instead.
			if (params.type !== 'CUSTOM') {
				this.showLoginPopup(params, 'grid_row');
				return;
			}
			if (!main_core.Type.isNumber(params.dashboardId) || !main_core.Type.isStringFilled(params.editUrl)) {
				return;
			}
			const grid = this.getGrid();
			grid.tableFade();
			const sendAnalytics = status => {
				biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('edit', 'report_edit', {
					c_sub_section: 'popup_login',
					c_element: 'grid_row',
					type: params.type.toLowerCase(),
					p1: biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.buildAppIdForAnalyticRequest(params.appId),
					p2: params.dashboardId,
					status
				});
			};
			this.#dashboardManager.openDashboardInConstructor({
				id: params.dashboardId,
				type: params.type,
				editLink: params.editUrl
			}).then(() => {
				sendAnalytics('success');
			}).catch(() => {
				sendAnalytics('error');
			}).finally(() => {
				grid.tableUnfade();
			});
		}
	}
	main_core.Reflection.namespace('BX.BIConnector').SupersetDashboardGridManager = SupersetDashboardGridManager;

})(BX, BX.Main, BX.BIConnector, BX.Event, BX.BIConnector, BX.UI.EntitySelector, BX.UI.Tour, BX.BIConnector, BX.BIConnector.EntitySelector, BX.UI, BX.UI, BX, BX.UI.System, BX.UI.Dialogs, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.UI.Accessibility, BX.BIConnector, BX.BIConnector);
//# sourceMappingURL=script.js.map
