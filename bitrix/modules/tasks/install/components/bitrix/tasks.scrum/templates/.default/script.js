/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, ui_dialogs_messagebox, ui_navigationpanel, main_loader, main_popup, ui_analytics, ui_buttons, ui_shortView, disk_diskPicker, ui_a11y, main_polyfill_intersectionobserver, ui_entitySelector, ui_hint, ui_draganddrop_draggable, pull_client, ui_iconSet_api_core) {
	'use strict';

	class SidePanel extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.SidePanel');

			/* eslint-disable */
			this.sidePanelManager = BX.SidePanel.Instance;
			/* eslint-enable */

			this.bindEvents();
		}
		bindEvents() {
			top.BX.Event.EventEmitter.subscribe('SidePanel.Slider:onLoad', event => {
				const [sliderEvent] = event.getCompatData();
				const sidePanel = sliderEvent.getSlider();
				sidePanel.setCacheable(false);
				this.emit('onLoadSidePanel', sidePanel);
			});
			top.BX.Event.EventEmitter.subscribe('SidePanel.Slider:onCloseStart', event => {
				const [sliderEvent] = event.getCompatData();
				const sidePanel = sliderEvent.getSlider();
				this.emit('onCloseSidePanel', sidePanel);
			});
		}
		isPreviousSidePanelExist(currentSidePanel) {
			return Boolean(this.sidePanelManager.getPreviousSlider(currentSidePanel));
		}
		getTopSidePanel() {
			const topSidePanel = this.sidePanelManager.getTopSlider();
			return topSidePanel ? topSidePanel : null;
		}
		reloadTopSidePanel() {
			if (this.sidePanelManager.getTopSlider()) {
				this.sidePanelManager.getTopSlider().reload();
			}
		}
		closeTopSidePanel() {
			if (this.sidePanelManager.getTopSlider()) {
				this.sidePanelManager.getTopSlider().close();
			}
		}
		reloadPreviousSidePanel(currentSidePanel) {
			const previousSidePanel = this.sidePanelManager.getPreviousSlider(currentSidePanel);
			previousSidePanel.reload();
		}
		openSidePanelByUrl(url) {
			this.sidePanelManager.open(url);
		}
		openSidePanel(id, options) {
			this.sidePanelManager.open(id, options);
		}
		showByExtension(name, params) {
			const extensionName = 'tasks.scrum.' + name.toLowerCase();
			return top.BX.Runtime.loadExtension(extensionName).then(exports => {
				name = name.replaceAll('-', '');
				if (exports && exports[name]) {
					const extension = new exports[name](params);
					extension.show();
					return extension;
				} else {
					return null;
				}
			});
		}
	}

	class RequestSender {
		constructor(options = {}) {
			this.signedParameters = options.signedParameters ? options.signedParameters : '';
			this.debugMode = options.debugMode;
		}
		getSignedParameters() {
			return this.signedParameters;
		}
		sendRequest(action, data = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction(action, {
					signedParameters: this.signedParameters,
					data: data
				}).then(resolve, reject);
			});
		}
		sendRequestToComponent(data = {}, action, analytics = {}) {
			data.debugMode = this.debugMode;
			const config = {
				mode: 'class',
				signedParameters: this.signedParameters,
				data: data
			};
			if (analytics && analytics.event) {
				config.analytics = analytics;
			}
			return new Promise((resolve, reject) => {
				main_core.ajax.runComponentAction('bitrix:tasks.scrum', action, config).then(resolve, reject);
			});
		}
		removeItems(data) {
			return this.sendRequestToComponent(data, 'removeItems');
		}
		updateItemSort(data) {
			return this.sendRequestToComponent(data, 'updateItemSort');
		}
		moveItemsBeforeItem(data) {
			return this.sendRequestToComponent(data, 'moveItemsBeforeItem');
		}
		addTag(data) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runComponentAction('bitrix:tasks.tag.list', 'addTag', {
					mode: 'class',
					data: data
				}).then(resolve, reject);
			});
		}
		updateSprintSort(data) {
			return this.sendRequestToComponent(data, 'updateSprintSort');
		}
		createSprint(data) {
			return this.sendRequestToComponent(data, 'createSprint');
		}
		startSprint(data) {
			return this.sendRequestToComponent(data, 'startSprint');
		}
		completeSprint(data) {
			return this.sendRequestToComponent(data, 'completeSprint');
		}
		createTask(data) {
			return this.sendRequestToComponent(data, 'createTask', {
				tool: 'tasks',
				category: 'task_operations',
				event: 'task_create',
				type: 'quick_task',
				c_section: 'scrum',
				c_element: 'quick_button'
			});
		}
		updateItem(data) {
			return this.sendRequestToComponent(data, 'updateItem');
		}
		changeTaskResponsible(data) {
			return this.sendRequestToComponent(data, 'changeTaskResponsible');
		}
		getCurrentState(data) {
			return this.sendRequestToComponent(data, 'getCurrentState');
		}
		hasTaskInFilter(data) {
			return this.sendRequestToComponent(data, 'hasTaskInFilter');
		}
		removeSprint(data) {
			return this.sendRequestToComponent(data, 'removeSprint');
		}
		changeSprintName(data) {
			return this.sendRequestToComponent(data, 'changeSprintName');
		}
		changeSprintDeadline(data) {
			return this.sendRequestToComponent(data, 'changeSprintDeadline');
		}
		getSprintCompletedItems(data) {
			return this.sendRequestToComponent(data, 'getSprintCompletedItems');
		}
		getCompletedSprints(data) {
			return this.sendRequestToComponent(data, 'getCompletedSprints');
		}
		getCompletedSprintsStats(data) {
			return this.sendRequestToComponent(data, 'getCompletedSprintsStats');
		}
		getItems(data) {
			return this.sendRequestToComponent(data, 'getItems');
		}
		saveShortView(data) {
			return this.sendRequestToComponent(data, 'saveShortView');
		}
		saveDisplayPriority(data) {
			return this.sendRequestToComponent(data, 'saveDisplayPriority');
		}
		getEntityCounters(data) {
			return this.sendRequestToComponent(data, 'getEntityCounters');
		}
		attachFilesToTask(data) {
			return this.sendRequestToComponent(data, 'attachFilesToTask');
		}
		updateTaskTags(data) {
			return this.sendRequestToComponent(data, 'updateTaskTags');
		}
		removeTaskTags(data) {
			return this.sendRequestToComponent(data, 'removeTaskTags');
		}
		updateItemEpics(data) {
			return this.sendRequestToComponent(data, 'updateItemEpics');
		}
		updateBorderColorToLinkedItems(data) {
			return this.sendRequestToComponent(data, 'updateBorderColorToLinkedItems');
		}
		applyFilter(data) {
			return this.sendRequestToComponent(data, 'applyFilter');
		}
		showLinkedTasks(data) {
			return this.sendRequestToComponent(data, 'showLinkedTasks');
		}
		getAllUsedItemBorderColors(data) {
			return this.sendRequestToComponent(data, 'getAllUsedItemBorderColors');
		}
		getSubTaskItems(data) {
			return this.sendRequestToComponent(data, 'getSubTaskItems');
		}
		createEpic(data) {
			return this.sendRequest('bitrix:tasks.scrum.epic.createEpic', data);
		}
		getEpic(data) {
			return this.sendRequest('bitrix:tasks.scrum.epic.getEpic', data);
		}
		getItemData(data) {
			return this.sendRequestToComponent(data, 'getItemData');
		}
		getSprintData(data) {
			return this.sendRequestToComponent(data, 'getSprintData');
		}
		saveSprintVisibility(data) {
			return this.sendRequestToComponent(data, 'saveSprintVisibility');
		}
		showErrorAlert(response, alertTitle) {
			this.showErrorAlertBox(response, alertTitle);
		}

		/**
		 * The same alert, but the dialog itself is returned: a caller that has to wait for its closing
		 * needs an observable box, and the signature of showErrorAlert() stays untouched.
		 */
		showErrorAlertBox(response, alertTitle) {
			if (main_core.Type.isUndefined(response.errors) || response.errors.length === 0) {
				return null;
			}
			const firstError = response.errors.shift();
			if (!firstError) {
				return null;
			}
			const errorCode = firstError.code ? firstError.code : '';
			const message = firstError.message + ' ' + errorCode;
			const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP');
			return ui_dialogs_messagebox.MessageBox.alert(message, title);
		}
	}

	class Filter extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Filter');
			this.filterId = params.filterId;
			this.requestSender = params.requestSender;
			this.searchFieldApplied = false;
			this.pendingApplyFocus = null;
			this.applyIntentId = 0;
			this.applyCompletionOrder = 0;
			this.applyIntents = [];
			this.latestApplyIntent = null;
			this.internalApplyPending = false;
			this.internalBeforeObserved = false;
			this.staleApplyObserved = false;
			this.initUiFilterManager();
			this.bindHandlers();
		}
		initUiFilterManager() {
			/* eslint-disable */
			this.filterManager = BX.Main.filterManager.getById(this.filterId);
			/* eslint-enable */
		}
		bindHandlers() {
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:beforeApply', this.onBeforeApplyFilter.bind(this));
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.onApplyFilter.bind(this));
		}
		onBeforeApplyFilter(event) {
			const eventData = event.getCompatData();
			const filterId = eventData[0];
			const promise = eventData[3];
			if (this.filterId !== filterId) {
				return;
			}
			const isInternalApply = this.internalApplyPending && !this.internalBeforeObserved;
			if (isInternalApply) {
				this.internalBeforeObserved = true;
				this.latestApplyIntent.platformPromise = promise;
			} else {
				this.internalApplyPending = false;
				this.internalBeforeObserved = false;
				const intent = {
					id: ++this.applyIntentId,
					signature: this.#getCurrentFilterSignature(),
					platformPromise: promise,
					applyObserved: false,
					internal: false,
					settled: false,
					completionOrder: 0
				};
				this.applyIntents.push(intent);
				this.latestApplyIntent = intent;
			}
			if (main_core.Type.isNil(this.pendingApplyFocus)) {
				return;
			}
			if (this.pendingApplyFocus.applyStarted) {
				return;
			}
			this.pendingApplyFocus.applyStarted = true;
		}
		isSearchFieldApplied() {
			return this.searchFieldApplied;
		}
		getSearchContainer() {
			return this.filterManager.getSearch().getContainer();
		}
		getSearchInput() {
			return this.filterManager.getSearch().getInput();
		}
		getFilterManager() {
			return this.filterManager;
		}
		scrollToSearchContainer() {
			const filterSearchContainer = this.getSearchContainer();
			if (!this.isNodeInViewport(filterSearchContainer)) {
				filterSearchContainer.scrollIntoView(true);
			}
		}
		onApplyFilter(event) {
			const [filterId,, filterInstance, promise, params] = event.getCompatData();
			if (filterInstance.getSearch().getSearchString()) {
				this.searchFieldApplied = true;
			} else {
				this.searchFieldApplied = false;
			}
			if (this.filterId !== filterId) {
				return;
			}
			params.autoResolve = true;
			const internal = this.internalApplyPending && this.internalBeforeObserved;
			this.internalApplyPending = false;
			this.internalBeforeObserved = false;
			const intent = internal ? this.latestApplyIntent : this.applyIntents.find(candidate => candidate.platformPromise === promise);
			if (!intent) {
				Promise.resolve(promise).then(() => this.#requestInternalReapply()).catch(() => {});
				return;
			}
			intent.applyObserved = true;
			intent.internal = internal;
			this.applyIntents = this.applyIntents.filter(candidate => candidate.id >= intent.id || candidate.applyObserved);
			Promise.resolve(promise).then(() => this.#completeApplyIntent(intent)).catch(() => {});
		}
		#completeApplyIntent(intent) {
			if (intent !== this.latestApplyIntent && !this.applyIntents.includes(intent)) {
				return;
			}
			const completedIntent = intent;
			completedIntent.settled = true;
			completedIntent.completionOrder = ++this.applyCompletionOrder;
			if (this.applyIntents.some(candidate => !candidate.settled)) {
				return;
			}
			if (this.staleApplyObserved) {
				this.staleApplyObserved = false;
				this.#requestInternalReapply();
				return;
			}
			const latestIntent = this.latestApplyIntent;
			if (!latestIntent || latestIntent.signature !== this.#getCurrentFilterSignature()) {
				return;
			}
			const lastCompletedIntent = [...this.applyIntents].sort((first, second) => second.completionOrder - first.completionOrder)[0];
			if (!intent.internal && lastCompletedIntent !== latestIntent) {
				this.internalApplyPending = true;
				this.internalBeforeObserved = false;
				latestIntent.settled = false;
				latestIntent.platformPromise = null;
				this.filterManager.applyFilter();
				return;
			}
			this.applyIntents = [];
			this.emit('applyFilter', {
				intent: latestIntent
			});
		}
		#requestInternalReapply() {
			const latestIntent = this.latestApplyIntent;
			if (!latestIntent || latestIntent.signature !== this.#getCurrentFilterSignature()) {
				return;
			}
			if (!latestIntent.settled) {
				this.staleApplyObserved = true;
				return;
			}
			if (this.internalApplyPending) {
				return;
			}
			this.applyIntents = [];
			this.internalApplyPending = true;
			this.internalBeforeObserved = false;
			latestIntent.settled = false;
			this.filterManager.applyFilter();
		}
		#getCurrentFilterSignature() {
			return this.#getFilterSignature(this.filterManager.getFilterFieldsValues?.() ?? {});
		}
		#getFilterSignature(values) {
			const normalizedValues = Object.fromEntries(Object.keys(values ?? {}).sort().map(key => [key, values[key]]));
			return JSON.stringify({
				values: normalizedValues,
				search: this.filterManager.getSearch?.().getSearchString?.() ?? ''
			});
		}
		addItemToListTypeField(name, item) {
			//todo set item to list after epic crud actions

			const fieldInstances = this.filterManager.getField(name);
			const fieldOptions = this.filterManager.getFieldByName(name);
			if (!fieldInstances || !fieldOptions) {
				return;
			}
			const found = fieldInstances.options.ITEMS.find(listItem => listItem.NAME === item.NAME);
			if (!main_core.Type.isUndefined(found)) {
				return;
			}
			fieldInstances.options.ITEMS.push(item);
			fieldOptions.ITEMS.push(item);
			const itemsNode = fieldInstances.node.querySelector('[data-name=' + name + ']');
			const items = main_core.Dom.attr(itemsNode, 'data-items');
			items.push(item);
			main_core.Dom.attr(itemsNode, 'data-items', items);
		}
		setValueToField(value) {
			this.#extendFilterFromCurrentFocus({
				[value.name]: value.value
			});
		}
		setValuesToField(values) {
			this.#extendFilterFromCurrentFocus(values.reduce((res, value) => ({
				...res,
				[value.name]: value.value
			}), {}));
		}
		consumeApplyFocusOrigin() {
			const pendingApplyFocus = this.pendingApplyFocus;
			this.#clearPendingApplyFocus(pendingApplyFocus);
			if (main_core.Type.isNil(pendingApplyFocus) || !pendingApplyFocus.applyStarted || pendingApplyFocus.userMoved || document.activeElement !== pendingApplyFocus.technicalTarget) {
				return null;
			}
			return pendingApplyFocus.origin;
		}
		#extendFilterFromCurrentFocus(values) {
			this.#clearPendingApplyFocus();
			const activeElement = document.activeElement;
			const pendingApplyFocus = main_core.Type.isElementNode(activeElement) ? {
				origin: activeElement,
				technicalTarget: null,
				applyStarted: false,
				userMoved: false,
				stopTracking: null
			} : null;
			this.pendingApplyFocus = pendingApplyFocus;
			try {
				this.filterManager.getApi().extendFilter(values);
			} catch (error) {
				this.#clearPendingApplyFocus(pendingApplyFocus);
				throw error;
			}
			if (main_core.Type.isNil(pendingApplyFocus) || this.pendingApplyFocus !== pendingApplyFocus) {
				return;
			}
			if (!pendingApplyFocus.applyStarted || !main_core.Type.isElementNode(document.activeElement)) {
				this.#clearPendingApplyFocus(pendingApplyFocus);
				return;
			}
			pendingApplyFocus.technicalTarget = document.activeElement;
			const onFocusIn = event => {
				if (event.target !== pendingApplyFocus.technicalTarget) {
					pendingApplyFocus.userMoved = true;
				}
			};
			pendingApplyFocus.stopTracking = () => document.removeEventListener('focusin', onFocusIn);
			document.addEventListener('focusin', onFocusIn);
		}
		#clearPendingApplyFocus(pendingApplyFocus = this.pendingApplyFocus) {
			if (main_core.Type.isNil(pendingApplyFocus) || this.pendingApplyFocus !== pendingApplyFocus) {
				return;
			}
			this.pendingApplyFocus = null;
			pendingApplyFocus.stopTracking?.();
		}
		getValueFromField(value) {
			const filterFieldsValues = this.filterManager.getFilterFieldsValues();
			return filterFieldsValues[value.name];
		}
		resetFilter() {
			this.filterManager.resetFilter();
		}
		applyFilter() {
			this.filterManager.applyFilter();
		}
		isNodeInViewport(element) {
			const rect = element.getBoundingClientRect();
			return rect.top >= 0 && rect.left >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) && rect.right <= (window.innerWidth || document.documentElement.clientWidth);
		}
	}

	class Tabs extends ui_navigationpanel.NavigationPanel {
		constructor(params) {
			params.views.forEach(view => {
				if (main_core.Type.isStringFilled(view.url)) {
					view.events = {
						click: () => this.openUrl(view.url)
					};
				}
			});
			super({
				target: params.target,
				items: params.views,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_NAVIGATION_LABEL_ARIA')
			});
			this.sidePanel = params.sidePanel;
		}
		openUrl(url) {
			const topSidePanel = this.sidePanel.getTopSidePanel();
			if (topSidePanel !== null) {
				topSidePanel.showLoader();
			}
			if (this.isCollapsed()) {
				main_core.Page.redirect(url);
			}
		}
	}

	class View extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.View');
			this.isOwnerCurrentUser = params.isOwnerCurrentUser === 'Y';
			this.target = params.target;
			this.loadItemsRepeatCounter = new Map();
			this.sidePanel = new SidePanel();
			this.requestSender = new RequestSender({
				signedParameters: params.signedParameters,
				debugMode: params.debugMode
			});
			this.filter = new Filter({
				filterId: params.filterId,
				scrumManager: this,
				requestSender: this.requestSender
			});
			this.filter.subscribe('applyFilter', this.onApplyFilter.bind(this));
			this.userId = parseInt(params.userId, 10);
			this.groupId = parseInt(params.groupId, 10);
			this.pathToTask = main_core.Type.isString(params.pathToTask) ? params.pathToTask : '';
		}
		onApplyFilter(baseEvent) {
			this.loadItemsRepeatCounter.clear();
		}
		renderTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('Scrum: HTMLElement for scrum not found');
			}
		}
		renderTabsTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('Scrum: HTMLElement for tabs not found');
			}
			new Tabs({
				sidePanel: this.sidePanel,
				views: this.views,
				target: this.target
			}).init();
		}
		renderSprintStatsTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('Scrum: HTMLElement for Sprint stats not found');
			}
		}
		renderRightElementsTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('Scrum: HTMLElement for buttons not found');
			}
		}
		setDisplayPriority(value) {
			const availableValues = new Set(['backlog', 'sprint']);
			if (!availableValues.has(value)) {
				throw new Error('Invalid parameter to set display priority');
			}
		}
		changeShortView(isShortView) {
			const availableValues = new Set(['Y', 'N']);
			if (!availableValues.has(isShortView)) {
				throw new Error('Invalid parameter to set short view');
			}
		}
		getCurrentUserId() {
			return this.userId;
		}
		getCurrentGroupId() {
			return this.groupId;
		}
		getPathToTask() {
			return this.pathToTask;
		}
	}

	const ActionPanelDialogStateEvent = 'actionPanelDialogStateChange';
	/**
	 * The surface state is published unconditionally: the action panel trigger describes what the user
	 * currently sees, not whether the dialog changed anything. Every closing event of the surface is
	 * connected, because a destroyed popup never reports a plain close.
	 */
	function connectActionPanelDialogState(options) {
		const {
			publisher,
			dialog,
			surface,
			lifecycleId,
			closeEvents,
			releaseDialog
		} = options;
		const emitState = expanded => {
			publisher.emit(ActionPanelDialogStateEvent, {
				surface,
				expanded,
				lifecycleId
			});
		};
		dialog.subscribe('onShow', () => emitState(true));
		closeEvents.forEach(eventName => {
			dialog.subscribe(eventName, () => {
				if (releaseDialog) {
					releaseDialog();
				}
				emitState(false);
			});
		});
	}

	const ATTACHMENT_SOURCE_SELECTOR = '[data-scrum-attachment-source]';
	const ATTACHMENT_ACTION_SELECTOR = '[data-scrum-attachment-action]';
	class DiskManager extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.DiskManager');
			this.targetElement = params.targetElement;
			this.diskUrls = {
				urlSelect: '/bitrix/tools/disk/uf.php?action=selectFile&SITE_ID=' + main_core.Loc.getMessage('SITE_ID'),
				urlRenameFile: '/bitrix/tools/disk/uf.php?action=renameFile',
				urlDeleteFile: '/bitrix/tools/disk/uf.php?action=deleteFile',
				urlUpload: '/bitrix/tools/disk/uf.php?action=uploadFile&ncc=1'
			};
			this.onFinishDebounce = main_core.Runtime.debounce(attachedIds => {
				this.attachedIds = [];
				this.emit('onFinish', attachedIds);
			}, 500);
			this.announceUploadResultDebounce = main_core.Runtime.debounce(() => this.announceUploadResult(), 500);
			this.attachedIds = [];
			this.uploadSuccessCount = 0;
			this.uploadFailureCount = 0;
			this.diskPickerContainer = null;
			this.diskPicker = null;
			this.popup = null;
			this.focusZone = null;
			this.attachmentMenuKeydownHandler = null;
			this.shouldRestoreAttachmentMenuFocus = false;
			this.diskFileDialogLoadItemsDoneHandler = this.openDiskFileDialog.bind(this);
		}
		showAttachmentMenu(node, lifecycleId = null) {
			const controlId = main_core.Text.getRandom();
			this.shouldRestoreAttachmentMenuFocus = false;
			const popup = this.createAttachmentPopup(`disk-manager-attachment-menu-${main_core.Text.getRandom()}`, node, {
				content: this.getAttachmentsLoaderContent(controlId),
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_LABEL'),
				focusTrap: false,
				cacheable: false,
				autoHide: false,
				closeByEsc: true,
				angle: false,
				offsetTop: 12,
				offsetLeft: -32
			});
			this.popup = popup;
			popup.getPopupContainer().dataset.testid = 'tasks-scrum-attachment-popup';
			connectActionPanelDialogState({
				publisher: this,
				dialog: popup,
				surface: 'attachment',
				lifecycleId,
				closeEvents: ['onClose', 'onDestroy']
			});
			popup.subscribe('onShow', () => this.initAttachmentUploader(popup, controlId));
			popup.subscribe('onClose', () => this.handleAttachmentMenuClose());
			popup.subscribe('onAfterClose', () => this.restoreAttachmentMenuFocus());
			popup.subscribe('onDestroy', () => this.destroyAttachmentMenu());
			popup.show();
		}
		createAttachmentPopup(popupId, bindElement, options) {
			return new main_popup.Popup(popupId, bindElement, options);
		}
		initAttachmentUploader(popup, controlId) {
			const uploadMenu = BX.Disk.UF.add({
				UID: controlId,
				controlName: `[${controlId}][]`,
				hideSelectDialog: false,
				urlSelect: this.diskUrls.urlSelect,
				urlRenameFile: this.diskUrls.urlRenameFile,
				urlDeleteFile: this.diskUrls.urlDeleteFile,
				urlUpload: this.diskUrls.urlUpload
			});
			const filesChooser = popup.contentContainer.querySelector('#files_chooser');

			/* eslint-disable */
			BX.onCustomEvent(filesChooser, 'DiskLoadFormController', ['show']);
			/* eslint-enable */

			if (disk_diskPicker.DiskPicker.isEnabled()) {
				const diskSelector = filesChooser.querySelector('.diskuf-selector-link');
				if (diskSelector && uploadMenu) {
					this.bindDiskPicker(diskSelector, uploadMenu.getUploader());
				}
			} else if (BX.DiskFileDialog) {
				main_core_events.EventEmitter.subscribe(BX.DiskFileDialog, 'loadItemsDone', this.diskFileDialogLoadItemsDoneHandler);
			}
			this.initAttachmentMenuFocusZone(filesChooser);
		}
		handleAttachmentMenuClose() {
			const contentContainer = this.popup.contentContainer;
			const activeElement = ui_a11y.FocusNavigator.getActiveElement(contentContainer);
			this.shouldRestoreAttachmentMenuFocus = contentContainer.contains(activeElement) || ui_a11y.FocusNavigator.isFocusLost(contentContainer);
			this.deactivateAttachmentMenuFocusZone();
		}
		restoreAttachmentMenuFocus() {
			if (!this.shouldRestoreAttachmentMenuFocus) {
				return;
			}
			this.shouldRestoreAttachmentMenuFocus = false;
			const focusVisible = ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'keyboard';
			if (!this.targetElement.isConnected) {
				ui_a11y.FocusMonitor.Instance.restoreFocus();
				return;
			}
			if (ui_a11y.InteractivityChecker.isFocusable(this.targetElement)) {
				ui_a11y.FocusNavigator.focusTarget(this.targetElement, {
					preventScroll: true,
					focusVisible
				});
				return;
			}
			ui_a11y.FocusNavigator.focusContainer(this.targetElement, {
				preventScroll: true,
				focusVisible
			});
		}
		deactivateAttachmentMenuFocusZone() {
			if (this.focusZone) {
				this.focusZone.deactivate();
				this.focusZone = null;
			}
		}
		destroyAttachmentMenu() {
			const focusZoneContainer = this.popup.contentContainer.querySelector('.diskuf-extended');
			if (this.attachmentMenuKeydownHandler) {
				if (focusZoneContainer) {
					main_core.Event.unbind(focusZoneContainer, 'keydown', this.attachmentMenuKeydownHandler);
				}
				this.attachmentMenuKeydownHandler = null;
			}
			this.deactivateAttachmentMenuFocusZone();
			if (BX.DiskFileDialog) {
				main_core_events.EventEmitter.unsubscribe(BX.DiskFileDialog, 'loadItemsDone', this.diskFileDialogLoadItemsDoneHandler);
			}
			this.popup = null;
		}
		initAttachmentMenuFocusZone(filesChooser) {
			const focusZoneContainer = filesChooser.querySelector('.diskuf-extended');
			if (!focusZoneContainer) {
				return;
			}
			this.focusZone = new ui_a11y.FocusZone(focusZoneContainer, {
				bindKeys: ui_a11y.FocusKeys.ArrowVertical | ui_a11y.FocusKeys.HomeAndEnd,
				focusOutBehavior: 'wrap',
				focusableElementFilter: element => element.matches(ATTACHMENT_SOURCE_SELECTOR)
			});
			this.focusZone.activate();
			this.attachmentMenuKeydownHandler = this.handleAttachmentMenuKeydown.bind(this);
			main_core.Event.bind(focusZoneContainer, 'keydown', this.attachmentMenuKeydownHandler);
			const firstAttachmentSource = [...focusZoneContainer.querySelectorAll(ATTACHMENT_SOURCE_SELECTOR)].find(attachmentSource => ui_a11y.InteractivityChecker.isFocusable(attachmentSource));
			if (firstAttachmentSource) {
				ui_a11y.FocusNavigator.focusTarget(firstAttachmentSource, {
					preventScroll: true,
					focusVisible: true
				});
			}
		}
		handleAttachmentMenuKeydown(event) {
			if (event.key === 'Tab') {
				event.preventDefault();
				event.stopPropagation();
				this.closeAttachmentMenu();
				return;
			}
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			const eventTarget = event.target;
			const focusZoneContainer = event.currentTarget;
			if (!main_core.Type.isDomNode(eventTarget) || !main_core.Type.isDomNode(focusZoneContainer)) {
				return;
			}
			const attachmentSource = eventTarget.closest(ATTACHMENT_SOURCE_SELECTOR);
			if (!attachmentSource || !focusZoneContainer.contains(attachmentSource) || attachmentSource.getAttribute('role') !== 'button') {
				return;
			}
			event.preventDefault();
			const attachmentAction = attachmentSource.querySelector(ATTACHMENT_ACTION_SELECTOR);
			(attachmentAction || attachmentSource).click();
		}
		closeAttachmentMenu() {
			if (this.popup) {
				this.popup.close();
			}
		}
		isClickInside(event) {
			if (this.diskPicker && this.diskPicker.containsEvent(event)) {
				return true;
			}
			const node = event.target;
			if (!main_core.Type.isDomNode(node)) {
				return false;
			}
			let isClickInside = false;
			if (this.targetElement.contains(node)) {
				isClickInside = true;
			}
			if (this.popup && this.popup.getPopupContainer().contains(node)) {
				isClickInside = true;
			}
			if (this.diskPickerContainer && this.diskPickerContainer.contains(node)) {
				isClickInside = true;
			}
			if (BX.DiskFileDialog && BX.DiskFileDialog.popupWindow !== null && BX.DiskFileDialog.popupWindow.getPopupContainer().contains(node)) {
				isClickInside = true;
			}
			return isClickInside;
		}
		openDiskFileDialog() {
			if (BX.DiskFileDialog.popupWindow !== null) {
				BX.DiskFileDialog.popupWindow.subscribe('onClose', () => this.closeAttachmentMenu());
			}
		}
		bindDiskPicker(diskSelector, uploader) {
			main_core.Event.bind(diskSelector, 'click', event => {
				event.stopPropagation();
				this.openDiskPicker(uploader);
			});
		}
		openDiskPicker(uploader) {
			const picker = this.createDiskPicker();
			this.diskPicker = picker;
			picker.open({
				selectionMode: 'multiple',
				onOpen: ({
					container
				}) => {
					this.diskPickerContainer = container;
				},
				onSelect: ({
					items
				}) => {
					items.forEach(({
						objectId,
						name
					}) => {
						uploader.addFile(`n${objectId}`, {
							name,
							preload: true
						});
					});
				},
				onClose: () => {
					this.diskPicker = null;
					this.diskPickerContainer = null;
					this.closeAttachmentMenu();
				}
			});
		}
		createDiskPicker() {
			return new disk_diskPicker.DiskPicker();
		}
		getAttachmentsLoaderContent(controlId) {
			const filesChooser = main_core.Tag.render`
			<div id="files_chooser" data-testid="tasks-scrum-attachment-menu">
			<div id="diskuf-selectdialog-${controlId}" class="diskuf-files-entity diskuf-selectdialog bx-disk">
				<div class="diskuf-files-block" aria-hidden="true">
					<div class="diskuf-placeholder">
						<table class="files-list">
							<tbody class="diskuf-placeholder-tbody"></tbody>
						</table>
					</div>
				</div>
				<div class="diskuf-extended" style="display: block">
					<input type="hidden" name="[${controlId}][]" value=""/>
					<div
						class="diskuf-extended-item"
						role="button"
						tabindex="0"
						data-testid="tasks-scrum-attachment-computer-source"
						data-scrum-attachment-source
					>
						<label for="file_loader_${controlId}" data-scrum-attachment-action>
							${main_core.Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_COMPUTER')}
						</label>
						<input
							class="diskuf-fileUploader"
							id="file_loader_${controlId}"
							type="file"
							multiple="multiple"
							size="1"
							style="display: none"
						>
					</div>
					<div class="diskuf-extended-item">
						<button
							type="button"
							class="diskuf-selector-link"
							data-testid="tasks-scrum-disk-picker-open-btn"
							data-scrum-attachment-source
						>
							${main_core.Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_B24')}
						</button>
					</div>
					<div
						class="diskuf-extended-item"
						role="button"
						tabindex="0"
						data-testid="tasks-scrum-attachment-cloud-source"
						data-scrum-attachment-source
					>
						<span
							class="diskuf-selector-link-cloud"
							data-bx-doc-handler="gdrive"
							data-scrum-attachment-action
						>
							<span>${main_core.Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_CLOUD')}</span>
						</span>
					</div>
				</div>
			</div>
			</div>
		`;

			/* eslint-disable */
			BX.addCustomEvent(filesChooser, 'OnFileUploadSuccess', this.onFileUploadSuccess.bind(this));
			BX.addCustomEvent(filesChooser, 'OnFileUploadFailed', this.onFileUploadFailed.bind(this));
			/* eslint-enable */

			return filesChooser;
		}
		onFileUploadSuccess(fileResult, uf, file, uploaderFile) {
			if (main_core.Type.isUndefined(file) || main_core.Type.isUndefined(uploaderFile)) {
				return;
			}
			this.uploadSuccessCount++;
			this.announceUploadResultDebounce();
			this.attachedIds.push(fileResult.element_id.toString());
			this.onFinishDebounce(this.attachedIds);
		}
		onFileUploadFailed() {
			this.uploadFailureCount++;
			this.announceUploadResultDebounce();
		}
		announceUploadResult() {
			const successCount = this.uploadSuccessCount;
			const failureCount = this.uploadFailureCount;
			this.uploadSuccessCount = 0;
			this.uploadFailureCount = 0;
			if (failureCount > 0) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_UPLOAD_FAILED', {
					'#count#': failureCount.toString()
				}), 'assertive');
			}
			if (successCount > 0) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_UPLOAD_SUCCESS', {
					'#count#': successCount.toString()
				}), 'polite');
			}
		}
	}

	class Toggle extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Toggle');
			this.visible = params.visible;
			this.shown = false;
			this.disabled = false;
			this.showLabel = '';
			this.hideLabel = '';
			this.controlsId = null;
		}
		render() {
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--btn-toggle-tasks --visible"
				data-testid="tasks-scrum-item-subtasks-toggle-btn"
				aria-label="${main_core.Text.encode(this.getCurrentLabel())}"
				aria-expanded="${this.isShown() ? 'true' : 'false'}"
				aria-disabled="${this.isDisabled() ? 'true' : 'false'}"
				tabindex="-1"
			></button>
		`;
			this.updateControls();
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		isVisible() {
			return this.visible;
		}
		setLabel(label) {
			this.setLabels(label, label);
		}
		setLabels(showLabel, hideLabel) {
			this.showLabel = showLabel;
			this.hideLabel = hideLabel;
			if (this.node?.tagName === 'BUTTON') {
				this.node.setAttribute('aria-label', this.getCurrentLabel());
			}
		}
		getCurrentLabel() {
			return this.isShown() ? this.hideLabel : this.showLabel;
		}
		setControls(controlsId) {
			this.controlsId = controlsId;
			this.updateControls();
		}
		updateControls() {
			if (this.node?.tagName !== 'BUTTON') {
				return;
			}
			if (this.controlsId) {
				this.node.setAttribute('aria-controls', this.controlsId);
			} else {
				this.node.removeAttribute('aria-controls');
			}
		}
		onClick() {
			if (this.isDisabled()) {
				return;
			}
			if (this.isShown()) {
				this.emit('hide');
			} else {
				this.emit('show');
			}
		}
		show() {
			this.setShown(true);
			this.unDisable();
		}
		hide() {
			this.setShown(false);
			this.unDisable();
		}
		beginShow() {
			this.setShown(true);
			this.disable();
		}
		beginHide() {
			this.setShown(false);
			this.disable();
		}
		setShown(shown) {
			this.shown = shown;
			if (this.node?.tagName === 'BUTTON') {
				this.node.setAttribute('aria-expanded', this.isShown() ? 'true' : 'false');
				this.node.setAttribute('aria-label', this.getCurrentLabel());
			}
		}
		isShown() {
			return this.shown;
		}
		isDisabled() {
			return this.disabled;
		}
		disable() {
			this.disabled = true;
			this.node?.setAttribute('aria-disabled', 'true');
		}
		unDisable() {
			this.disabled = false;
			this.node?.setAttribute('aria-disabled', 'false');
		}
	}

	class Tool {
		static escapeRegex(string) {
			return string.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
		}
	}

	let Name$1 = class Name extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Name');
			this.value = main_core.Type.isString(params.name) && params.name ? params.name.trim() : '';
			this.important = params.isImportant;
			this.completed = params.isCompleted;
			this.sourceId = params.sourceId;
			this.pathToTask = this.sourceId ? params.pathToTask.replace('#task_id#', this.sourceId) : null;
			if (!this.value) {
				throw new Error(main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_NAME_ERROR'));
			}
			this.node = null;
		}
		render() {
			let visualClasses = this.completed ? '--completed' : '';
			visualClasses += this.important ? ' --important' : '';
			let value = main_core.Text.encode(this.value);
			if (this.important) {
				const words = this.value.split(' ');
				const lastWord = words[words.length - 1];
				value = value.replace(new RegExp(Tool.escapeRegex(lastWord) + '$'), `<span>${lastWord}</span>`);
			}
			if (this.pathToTask) {
				const uri = BX.Uri.addParam(this.pathToTask, {
					ta_sec: 'scrum',
					ta_sub: 'list',
					ta_el: 'title_click'
				});
				this.node = main_core.Tag.render`
				<a
					href="${main_core.Text.encode(uri)}"
					class="tasks-scrum__item--title ${visualClasses}"
					tabindex="-1"
					data-testid="tasks-scrum-item-title"
				>
					${value}
				</a>
			`;
				main_core.Event.bind(this.node, 'click', () => {
					this.emit('urlClick');
				});
				main_core.Event.bind(this.node, 'keydown', this.onLinkKeyDown.bind(this));
			} else {
				this.node = main_core.Tag.render`
				<div
					class="tasks-scrum__item--title ${visualClasses}"
					role="button"
					tabindex="-1"
					data-testid="tasks-scrum-item-title"
				>
					${value}
				</div>
			`;
				main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
				main_core.Event.bind(this.node, 'keydown', this.onKeyDown.bind(this));
			}
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.value;
		}
		setCompleted(value) {
			this.completed = value;
		}
		strikeOut() {
			main_core.Dom.addClass(this.node, '--completed');
		}
		unStrikeOut() {
			main_core.Dom.removeClass(this.node, '--completed');
		}
		onClick() {
			this.emit('click');
		}
		onKeyDown(event) {
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			event.preventDefault();
			this.onClick();
		}
		onLinkKeyDown(event) {
			if (event.key !== ' ') {
				return;
			}
			event.preventDefault();
			this.node.click();
		}
	};

	class Checklist extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Checklist');
			this.complete = main_core.Type.isInteger(params.complete) ? parseInt(params.complete, 10) : 0;
			this.all = main_core.Type.isInteger(params.all) ? parseInt(params.all, 10) : 0;
			this.value = `${this.complete}/${this.all}`;
			this.node = null;
		}
		render() {
			const uiClasses = 'ui-label ui-label-sm ui-label-light';
			const ariaLabel = main_core.Loc.getMessage('TASKS_SCRUM_A11Y_CHECKLIST_LABEL', {
				'#value#': this.value
			});
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--entity-tasks ${this.all ? '--visible' : ''} ${uiClasses}"
				tabindex="-1"
				aria-label="${main_core.Text.encode(ariaLabel)}"
			>
				${this.value}
			</button>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.value;
		}
		getComplete() {
			return this.complete;
		}
		getAll() {
			return this.all;
		}
		update(params) {
			const complete = main_core.Type.isInteger(params.complete) ? parseInt(params.complete, 10) : 0;
			const all = main_core.Type.isInteger(params.all) ? parseInt(params.all, 10) : 0;
			const value = `${complete}/${all}`;
			const node = this.getNode();
			if (!node) {
				this.complete = complete;
				this.all = all;
				this.value = value;
				return;
			}
			if (document.activeElement === node && !all) {
				node.closest('.tasks-scrum__item')?.focus();
			}
			this.complete = complete;
			this.all = all;
			this.value = value;
			main_core.Dom.attr(node, 'aria-label', main_core.Loc.getMessage('TASKS_SCRUM_A11Y_CHECKLIST_LABEL', {
				'#value#': this.value
			}));
			if (this.all) {
				main_core.Dom.addClass(node, '--visible');
			} else {
				main_core.Dom.removeClass(node, '--visible');
			}
			node.textContent = this.value;
		}
		onClick() {
			this.emit('click');
		}
	}

	class Files extends main_core_events.EventEmitter {
		constructor(count) {
			super(count);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Files');
			this.value = main_core.Type.isInteger(count) ? parseInt(count, 10) : 0;
			this.node = null;
		}
		render() {
			const uiClasses = 'ui-label ui-label-sm ui-label-light';
			const ariaLabel = main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ATTACHMENTS_LABEL', {
				'#value#': this.value
			});
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--attachment-counter ${this.value ? '--visible' : ''} ${uiClasses}"
				tabindex="-1"
				aria-label="${main_core.Text.encode(ariaLabel)}"
			>
				${this.value}
			</button>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.value;
		}
		update(count) {
			const value = main_core.Type.isInteger(count) ? parseInt(count, 10) : 0;
			const node = this.getNode();
			if (!node) {
				this.value = value;
				return;
			}
			if (document.activeElement === node && !value) {
				node.closest('.tasks-scrum__item')?.focus();
			}
			this.value = value;
			main_core.Dom.attr(node, 'aria-label', main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ATTACHMENTS_LABEL', {
				'#value#': this.value
			}));
			if (this.value) {
				main_core.Dom.addClass(node, '--visible');
			} else {
				main_core.Dom.removeClass(node, '--visible');
			}
			node.textContent = this.value;
		}
		onClick() {
			this.emit('click');
		}
	}

	class Comments extends main_core_events.EventEmitter {
		constructor(taskCounter) {
			super(taskCounter);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Comments');
			if (main_core.Type.isUndefined(taskCounter) || main_core.Type.isNull(taskCounter)) {
				taskCounter = {
					color: '',
					value: 0
				};
			}
			this.taskCounter = taskCounter;
			this.node = null;
		}
		render() {
			const counterValue = parseInt(this.taskCounter.value, 10);
			const ariaLabel = main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMMENTS_LABEL', {
				'#value#': counterValue
			});
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--comment-counter ${this.taskCounter.value ? '--visible' : ''}"
				tabindex="-1"
				aria-label="${main_core.Text.encode(ariaLabel)}"
			>
				<span class='ui-counter ${this.taskCounter.color}'>
					<span class='ui-counter-inner'>${counterValue}</span>
				</span>
			</button>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.taskCounter;
		}
		update(taskCounter) {
			if (main_core.Type.isUndefined(taskCounter) || main_core.Type.isNull(taskCounter)) {
				taskCounter = {
					color: '',
					value: 0
				};
			}
			const node = this.getNode();
			if (!node) {
				this.taskCounter = taskCounter;
				return;
			}
			const counterValue = parseInt(taskCounter.value, 10);
			if (document.activeElement === node && !counterValue) {
				node.closest('.tasks-scrum__item')?.focus();
			}
			const counterNode = node.querySelector('.ui-counter');
			if (this.taskCounter.color) {
				main_core.Dom.removeClass(counterNode, this.taskCounter.color);
			}
			if (taskCounter.color) {
				main_core.Dom.addClass(counterNode, taskCounter.color);
			}
			this.taskCounter = taskCounter;
			main_core.Dom.attr(node, 'aria-label', main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMMENTS_LABEL', {
				'#value#': counterValue
			}));
			if (counterValue) {
				main_core.Dom.addClass(node, '--visible');
			} else {
				main_core.Dom.removeClass(node, '--visible');
			}
			counterNode.querySelector('.ui-counter-inner').textContent = counterValue;
		}
		onClick() {
			this.emit('click');
		}
	}

	let Epic$1 = class Epic extends main_core_events.EventEmitter {
		constructor(epic) {
			super(epic);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Epic');
			if (main_core.Type.isUndefined(epic) || main_core.Type.isArray(epic) || main_core.Type.isNull(epic)) {
				epic = {
					id: 0,
					groupId: 0,
					name: '',
					description: '',
					createdBy: 0,
					modifiedBy: 0,
					color: ''
				};
			}
			this.epic = epic;
		}
		render() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__item--epic ${this.epic.id ? '--visible' : ''}">
				<i
					class="tasks-scrum__item--epic-point"
					style="${`background-color: ${this.epic.color}`}"
				></i>
				<span>${main_core.Text.encode(this.epic.name)}</span>
			</div>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		renderFullView() {
			const colorBorder = this.convertHexToRGBA(this.epic.color, 0.7);
			const colorBackground = this.convertHexToRGBA(this.epic.color, 0.3);
			const visibility = this.epic.id > 0 ? '--visible' : '';
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__item--epic-full-view ${visibility}"
				style="background: ${colorBackground}; border-color: ${colorBorder};"
			>${main_core.Text.encode(this.epic.name)}</div>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.epic;
		}
		getId() {
			return this.epic.id;
		}
		onClick() {
			this.emit('click');
		}
		convertHexToRGBA(hexCode, opacity) {
			let hex = hexCode.replace('#', '');
			if (hex.length === 3) {
				hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
			}
			const r = parseInt(hex.substring(0, 2), 16);
			const g = parseInt(hex.substring(2, 4), 16);
			const b = parseInt(hex.substring(4, 6), 16);
			return `rgba(${r},${g},${b},${opacity})`;
		}
	};

	class Tags extends main_core_events.EventEmitter {
		constructor(tags) {
			super(tags);
			this.setEventNamespace('BX.Tasks.Scrum.Item.Tags');
			this.tags = main_core.Type.isArray(tags) ? tags : [];
			this.node = [];
		}
		render() {
			this.node = this.tags.map(tag => {
				const ariaLabel = main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_FILTER', {
					'#tag#': tag
				});
				const node = main_core.Tag.render`
				<button
					type="button"
					class="tasks-scrum__item--hashtag --visible"
					tabindex="-1"
					aria-label="${main_core.Text.encode(ariaLabel)}"
				>#${main_core.Text.encode(tag)}</button>
			`;
				node.dataset.tagName = tag;
				main_core.Event.bind(node, 'click', event => {
					const button = event.currentTarget;
					if (!main_core.Type.isElementNode(button)) {
						return;
					}
					this.emit('click', button.dataset.tagName);
				});
				return node;
			});
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getNodeByValue(value) {
			return this.node[this.tags.indexOf(value)] ?? null;
		}
		getValue() {
			return this.tags;
		}
		isEqualTags(tags) {
			return JSON.stringify(this.getValue()) === JSON.stringify(tags.getValue());
		}
	}

	class Responsible extends main_core_events.EventEmitter {
		constructor(responsible) {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.Item.Responsible');
			this.responsible = main_core.Type.isPlainObject(responsible) ? responsible : null;
		}
		render() {
			if (this.responsible === null) {
				return '';
			}
			const uiClasses = 'ui-icon ui-icon-common-user';
			const name = main_core.Text.encode(this.responsible.name);
			const src = this.responsible.photo ? main_core.Text.encode(this.responsible.photo.src) : null;
			const photoStyle = src ? `background-image: url('${encodeURI(src)}');` : '';
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__item--responsible">
				<div class="tasks-scrum__item--responsible-photo ${uiClasses}" title="${name}">
					<i style="${photoStyle}"></i>
				</div>
				<span>${name}</span>
			</div>
		`;
			main_core.Event.bind(this.node.querySelector('div'), 'click', this.onClick.bind(this));
			main_core.Event.bind(this.node.querySelector('span'), 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.responsible;
		}
		onClick() {
			this.emit('click');
		}
	}

	class StoryPointsStorage {
		constructor() {
			this.storyPoints = '';
		}
		setPoints(storyPoints) {
			if (storyPoints === '') {
				this.storyPoints = '';
				return;
			}
			if (main_core.Type.isUndefined(storyPoints) || main_core.Type.isFloat(storyPoints) && isNaN(parseFloat(storyPoints))) {
				return;
			}
			if (main_core.Type.isFloat(storyPoints)) {
				storyPoints = parseFloat(storyPoints).toFixed(1);
			}
			this.storyPoints = String(storyPoints);
		}
		getPoints() {
			return this.storyPoints;
		}
		clearPoints() {
			this.storyPoints = '';
		}
		isEmpty() {
			return this.storyPoints === '';
		}
	}

	class StoryPoints extends main_core_events.EventEmitter {
		constructor(storyPoints) {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.Item.StoryPoints');
			this.storyPointsStorage = new StoryPointsStorage();
			this.storyPointsStorage.setPoints(storyPoints);
			this.disableStatus = false;
			this.returnFocusAfterBlur = false;
			this.skipBlurHandling = false;
		}
		render() {
			const value = main_core.Text.encode(this.storyPointsStorage.getPoints());
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__item--story-points ${this.storyPointsStorage.isEmpty() ? '--empty' : ''}"
				title="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS')}"
			>
				<div class="tasks-scrum__item--story-points-content">
					<div 
						class="tasks-scrum__item--story-points-element" 
						title="${this.storyPointsStorage.isEmpty() ? '' : value}"
					>
						<span class="tasks-scrum__item--story-points-element-text">
							${this.storyPointsStorage.isEmpty() ? '-' : value}
						</span>
					</div>
					<div class="tasks-scrum__item--story-points-input-container">
						<input
							type="text"
							class="tasks-scrum__item--story-points-input"
							value="${value}"
							aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS'))}"
							tabindex="-1"
						>
					</div>
				</div>
			</div>
		`;
			main_core.Event.bind(this.node.querySelector('.tasks-scrum__item--story-points-element'), 'click', this.onClick.bind(this));
			const input = this.node.querySelector('.tasks-scrum__item--story-points-input');
			main_core.Event.bind(input, 'focus', this.onFocus.bind(this));
			main_core.Event.bind(input, 'blur', this.onBlur.bind(this));
			main_core.Event.bind(input, 'keydown', this.onKeyDown.bind(this));
			this.updateInputDisabledState();
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getValue() {
			return this.storyPointsStorage;
		}
		getInput() {
			return this.node?.querySelector('.tasks-scrum__item--story-points-input');
		}
		getTabIndex() {
			return this.getInput()?.tabIndex ?? -1;
		}
		setTabIndex(tabIndex) {
			const input = this.getInput();
			if (input) {
				input.tabIndex = tabIndex;
			}
		}
		replaceNode(node) {
			const input = this.getInput();
			const shouldRestoreFocus = input === document.activeElement;
			const editorState = shouldRestoreFocus ? {
				value: input.value,
				selectionStart: input.selectionStart,
				selectionEnd: input.selectionEnd
			} : null;
			this.skipBlurHandling = shouldRestoreFocus;
			try {
				main_core.Dom.replace(this.getNode(), node);
			} finally {
				this.skipBlurHandling = false;
			}
			return editorState;
		}
		focus() {
			this.getInput()?.focus();
		}
		restoreEditorState(editorState) {
			const input = this.getInput();
			if (input) {
				input.value = editorState.value;
				if (editorState.selectionStart !== null && editorState.selectionEnd !== null) {
					input.setSelectionRange(editorState.selectionStart, editorState.selectionEnd);
				}
			}
		}
		isFocused() {
			return this.getInput() === document.activeElement;
		}
		isDisable() {
			return this.disableStatus;
		}
		disable() {
			this.disableStatus = true;
			const shouldReturnFocus = this.isFocused();
			this.updateInputDisabledState();
			if (shouldReturnFocus) {
				this.emit('returnFocus');
			}
		}
		unDisable() {
			this.disableStatus = false;
			this.updateInputDisabledState();
		}
		updateInputDisabledState() {
			const input = this.getInput();
			if (input) {
				input.disabled = this.isDisable();
			}
		}
		onClick() {
			if (this.isDisable()) {
				return;
			}
			this.getNode().closest('.tasks-scrum__item')?.focus();
			this.getInput()?.focus();
		}
		onFocus(event) {
			const input = event.currentTarget;
			const inputContainer = input.closest('.tasks-scrum__item--story-points-input-container');
			main_core.Dom.addClass(inputContainer, '--active');
			input.setSelectionRange(input.value.length, input.value.length);
		}
		onBlur(event) {
			if (this.skipBlurHandling) {
				return;
			}
			const inputContainer = this.node.querySelector('.tasks-scrum__item--story-points-input-container');
			const input = event.currentTarget;
			const value = input.value.trim();
			const currentValue = this.storyPointsStorage.getPoints();
			main_core.Dom.removeClass(inputContainer, '--active');
			if (currentValue !== value) {
				this.emit('setStoryPoints', value);
			}
			if (this.returnFocusAfterBlur) {
				this.returnFocusAfterBlur = false;
				this.emit('returnFocus');
			}
		}
		onKeyDown(event) {
			if (event.isComposing || event.key !== 'Escape' && event.key !== 'Enter') {
				return;
			}
			event.preventDefault();
			this.returnFocusAfterBlur = true;
			event.currentTarget.blur();
		}
	}

	const TRANSITION_FALLBACK_TIMEOUT = 250;
	class SubTasks extends main_core_events.EventEmitter {
		constructor(parentItem) {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.SubTasks');
			this.parentItem = parentItem;
			this.list = new Map();
			this.id = `tasks-scrum-subtasks-${main_core.Text.getRandom()}`;
			this.node = null;
			this.regionNode = null;
			this.listNode = null;
			this.loading = false;
			this.shown = false;
			this.destroyed = false;
			this.transitionResolvers = new Set();
			this.transitionFallbackTimeout = null;
			this.syncToggle();
		}
		render() {
			if (this.node) {
				return this.node;
			}
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__item-sub-tasks" role="listitem">
				<div
					id="${main_core.Text.encode(this.id)}"
					class="tasks-scrum__item-sub-tasks-region"
					role="region"
					aria-label="${main_core.Text.encode(this.getRegionLabel())}"
				></div>
			</div>
		`;
			this.regionNode = this.node.querySelector('.tasks-scrum__item-sub-tasks-region');
			this.syncToggle(this.id);
			main_core.Event.bind(this.node, 'transitionend', this.onTransitionEnd.bind(this, this.node));
			if (this.isEmpty()) {
				this.beginLoading();
			}
			return this.node;
		}
		getNode() {
			return this.node;
		}
		removeYourself() {
			this.destroyed = true;
			this.shown = false;
			this.hideLoader();
			this.completeTransition();
			this.list.clear();
			this.parentItem.getToggle()?.setControls(null);
			if (!main_core.Type.isNull(this.node)) {
				main_core.Dom.remove(this.node);
			}
			this.node = null;
			this.regionNode = null;
			this.listNode = null;
			this.loader = null;
		}
		getLabel() {
			return this.getRegionLabel();
		}
		getRegionLabel() {
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_REGION_LABEL', this.getLocPlaceholders());
		}
		getListLabel() {
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_LIST_LABEL', this.getLocPlaceholders());
		}
		getShowLabel() {
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SHOW_SUBTASKS', this.getLocPlaceholders());
		}
		getHideLabel() {
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_HIDE_SUBTASKS', this.getLocPlaceholders());
		}
		getLocPlaceholders() {
			return {
				'#name#': this.parentItem.getName()?.getValue() || '',
				'#id#': this.parentItem.getSourceId() || this.parentItem.getId()
			};
		}
		syncToggle(controlsId = this.node ? this.id : null) {
			const toggle = this.parentItem.getToggle();
			if (!toggle) {
				return;
			}
			toggle.setLabels(this.getShowLabel(), this.getHideLabel());
			toggle.setControls(controlsId);
			this.regionNode?.setAttribute('aria-label', this.getRegionLabel());
			this.listNode?.setAttribute('aria-label', this.getListLabel());
		}
		isEmpty() {
			return this.list.size === 0;
		}
		getParentItem() {
			return this.parentItem;
		}
		addTask(item) {
			if (this.destroyed) {
				return;
			}
			this.list.set(item.getId(), item);
		}
		getList() {
			return this.list;
		}
		cleanTasks() {
			this.list.forEach(item => {
				main_core.Dom.remove(item.getNode());
			});
			this.list.clear();
		}
		show() {
			return new Promise(resolve => {
				if (this.destroyed || main_core.Type.isNull(this.getNode())) {
					resolve();
					return;
				}
				this.shown = true;
				this.getNode().hidden = false;
				this.getNode().inert = false;
				if (this.list.size) {
					const shouldAnnounce = this.loading;
					this.hideLoader();
					this.renderSubTasks();
					if (shouldAnnounce) {
						this.announceLoaded();
					}
				} else {
					this.beginLoading();
				}
				main_core.Dom.style(this.getNode(), 'height', `${this.getNode().scrollHeight}px`);
				this.waitTransition(resolve);
			});
		}
		hide() {
			return new Promise(resolve => {
				if (this.destroyed || main_core.Type.isNull(this.getNode())) {
					resolve();
					return;
				}
				this.hideLoader();
				this.shown = false;
				this.getNode().inert = true;

				/* eslint-disable */
				this.getNode().style.height = `${this.getNode().scrollHeight}px`;
				if (this.listNode) {
					this.listNode.innerHTML = '';
				}
				this.getNode().clientHeight;
				this.getNode().style.height = '0';
				/* eslint-enable */

				this.waitTransition(resolve);
			});
		}
		showLoading() {
			if (this.destroyed || main_core.Type.isNull(this.getNode())) {
				return;
			}
			this.shown = true;
			this.getNode().hidden = false;
			this.getNode().inert = false;
			this.beginLoading();
			main_core.Dom.style(this.getNode(), 'height', `${this.getNode().scrollHeight}px`);
		}
		reset() {
			this.parentItem.getToggle()?.hide();
			main_core.Dom.removeClass(this.parentItem.getNode(), '--open');
			this.hideLoader();
			this.shown = false;
			if (!main_core.Type.isNull(this.getNode())) {
				this.getNode().inert = true;
				this.getNode().hidden = true;
				main_core.Dom.style(this.getNode(), 'height', '0');
			}
			if (this.listNode) {
				this.listNode.innerHTML = '';
			}
			this.completeTransition();
		}
		isShown() {
			return this.shown && !main_core.Type.isNull(this.node) && !this.node.hidden;
		}
		renderSubTasks() {
			this.regionNode.innerHTML = '';
			this.listNode = main_core.Tag.render`
			<div role="list" aria-label="${main_core.Text.encode(this.getListLabel())}"></div>
		`;
			main_core.Dom.append(this.listNode, this.regionNode);
			this.list.forEach(item => {
				main_core.Dom.append(item.render(), this.listNode);
			});
		}
		beginLoading() {
			if (!this.loading) {
				this.loading = true;
				this.regionNode.setAttribute('aria-busy', 'true');
				BX.UI.Accessibility.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_LOADING', this.getLocPlaceholders()), 'polite');
			}
			this.showLoader();
		}
		announceLoaded() {
			BX.UI.Accessibility.LiveAnnouncer.announce(main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_SUBTASKS_LOADED', this.list.size, {
				'#count#': this.list.size,
				...this.getLocPlaceholders()
			}), 'polite');
		}
		showLoader() {
			if (this.loader) {
				this.loader.show();
				return;
			}
			const listPosition = main_core.Dom.getPosition(this.regionNode);
			this.loader = new main_loader.Loader({
				target: this.regionNode,
				size: 60,
				mode: 'inline',
				color: 'rgba(82, 92, 105, 0.9)',
				offset: {
					top: `12px`,
					left: `${listPosition.width / 2 - 30}px`
				}
			});
			this.loader.show();
		}
		hideLoader() {
			this.loading = false;
			this.regionNode?.removeAttribute('aria-busy');
			if (this.loader) {
				this.loader.hide();
			}
		}
		waitTransition(resolve) {
			this.clearTransitionFallback();
			this.transitionResolvers.add(resolve);
			this.transitionFallbackTimeout = setTimeout(() => this.completeTransition(), TRANSITION_FALLBACK_TIMEOUT);
		}
		clearTransitionFallback() {
			if (this.transitionFallbackTimeout) {
				clearTimeout(this.transitionFallbackTimeout);
				this.transitionFallbackTimeout = null;
			}
		}
		completeTransition() {
			this.clearTransitionFallback();
			const node = this.getNode();
			const resolvers = [...this.transitionResolvers];
			this.transitionResolvers.clear();
			if (!node) {
				resolvers.forEach(resolve => resolve());
				return;
			}
			if (this.isShown()) {
				main_core.Dom.style(node, 'height', 'auto');
			} else {
				node.hidden = true;
				if (this.listNode) {
					this.listNode.innerHTML = '';
				}
			}
			resolvers.forEach(resolve => resolve());
		}
		onTransitionEnd(node, event) {
			if (event.target !== node) {
				return;
			}
			this.completeTransition();
		}
	}

	const FOCUSABLE_CONTROL_SELECTORS = ['.tasks-scrum__item--link', '.tasks-scrum__item--btn-toggle-tasks.--visible', '.tasks-scrum__item--title', '.tasks-scrum__item--comment-counter', '.tasks-scrum__item--attachment-counter', '.tasks-scrum__item--entity-tasks', '.tasks-scrum__item--hashtag'];
	class Item extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Item');
			this.groupMode = false;
			this.decompositionMode = false;
			this.actionPanelRequestedByKeyboard = false;
			this.allowSubTasksToggle = true;
			this.node = null;
			this.toggle = null;
			this.name = null;
			this.checklist = null;
			this.files = null;
			this.comments = null;
			this.epic = null;
			this.tags = null;
			this.responsible = null;
			this.storyPoints = null;
			this.subTasks = null;
			this.setItemParams(params);
			this.shortView = 'Y';
		}
		setItemParams(params) {
			this.setId(params.id);
			this.setGroupId(params.groupId);
			this.setTmpId(params.tmpId);
			this.setSort(params.sort);
			this.setEntityId(params.entityId);
			this.setEntityType(params.entityType);
			this.setSourceId(params.sourceId);
			this.setInfo(params.info);
			this.setSubTasksInfo(params.subTasksInfo);
			this.setParentTask(params.isParentTask);
			this.setLinkedTask(params.isLinkedTask);
			this.setParentTaskId(params.parentTaskId);
			this.setSubTask(params.isSubTask);
			this.setCompleted(params.completed);
			this.setDisableStatus(false);
			this.setAllowedActions(params.allowedActions);
			this.setImportant(params.isImportant);
			this.pathToTask = params.pathToTask;
		}
		static buildItem(params, options = {}) {
			const item = new Item(params);
			item.setSubTasksToggleAllowed(options.allowSubTasksToggle !== false);
			item.setToggle(item.shouldRenderSubTasksToggle());
			item.setName(params.name);
			item.setChecklist(params.checkListComplete, params.checkListAll);
			item.setFiles(params.attachedFilesCount);
			item.setComments(params.taskCounter);
			item.setEpic(params.epic);
			item.setTags(params.tags);
			item.setResponsible(params.responsible);
			if (!item.isSubTask()) {
				item.setStoryPoints(params.storyPoints);
			}
			item.setSubTasks();
			return item;
		}
		static getFocusableControls(cardNode) {
			return [...cardNode.querySelectorAll(FOCUSABLE_CONTROL_SELECTORS.join(','))];
		}
		setToggle(visible) {
			if (!visible) {
				this.removeSubTasks();
				this.removeToggle();
				return;
			}
			if (this.toggle) {
				return;
			}
			const toggle = new Toggle({
				visible: true
			});
			this.toggle = toggle;
			this.toggle.subscribe('show', this.onShowToggle.bind(this));
			this.toggle.subscribe('hide', this.onHideToggle.bind(this));
			if (this.getNode()) {
				this.insertToggleNode(this.toggle.render());
			}
			this.setSubTasks();
		}
		removeToggle() {
			if (!this.toggle) {
				return;
			}
			const toggleNode = this.toggle.getNode();
			const isToggleFocused = toggleNode && toggleNode === document.activeElement;
			this.toggle.unsubscribeAll();
			if (toggleNode) {
				main_core.Dom.remove(toggleNode);
			}
			this.toggle = null;
			if (isToggleFocused) {
				this.focusCard();
			}
		}
		insertToggleNode(toggleNode) {
			const mainInfoNode = this.getNode()?.querySelector('.tasks-scrum__item--main-info');
			if (mainInfoNode) {
				main_core.Dom.insertBefore(toggleNode, mainInfoNode);
			}
		}
		setSubTasksToggleAllowed(allowed) {
			this.allowSubTasksToggle = allowed === true;
			this.setToggle(this.shouldRenderSubTasksToggle());
		}
		isSubTasksToggleAllowed() {
			return this.allowSubTasksToggle;
		}
		shouldRenderSubTasksToggle(isParentTask = this.isParentTask()) {
			return this.isSubTasksToggleAllowed() && isParentTask;
		}
		getToggle() {
			return this.toggle;
		}
		setName(inputName) {
			const currentNameNode = this.name ? this.name.getNode() : null;
			const isNameFocused = currentNameNode === document.activeElement;
			const currentTabIndex = currentNameNode ? currentNameNode.tabIndex : -1;
			const name = new Name$1({
				name: inputName,
				isCompleted: this.isCompleted(),
				isImportant: this.isImportant(),
				pathToTask: this.pathToTask,
				sourceId: this.getSourceId()
			});
			if (this.name) {
				const nameNode = name.render();
				nameNode.tabIndex = currentTabIndex;
				main_core.Dom.replace(currentNameNode, nameNode);
			}
			this.name = name;
			this.updateAriaLabel();
			this.name.subscribe('click', () => {
				this.emit('showTask');
			});
			this.name.subscribe('urlClick', () => {
				this.emit('destroyActionPanel');
			});
			if (isNameFocused) {
				this.name.getNode().focus();
			}
			this.updateAriaLabel();
			this.getSubTasks()?.syncToggle();
		}
		getName() {
			return this.name;
		}
		setChecklist(complete, all) {
			if (this.checklist) {
				this.checklist.update({
					complete,
					all
				});
				return;
			}
			this.checklist = new Checklist({
				complete,
				all
			});
			this.checklist.subscribe('click', () => this.emit('showTask'));
		}
		getChecklist() {
			return this.checklist;
		}
		setFiles(count) {
			if (this.files) {
				this.files.update(count);
				return;
			}
			this.files = new Files(count);
			this.files.subscribe('click', () => this.emit('showTask'));
		}
		getFiles() {
			return this.files;
		}
		setComments(taskCounter) {
			if (this.comments) {
				this.comments.update(taskCounter);
				return;
			}
			this.comments = new Comments(taskCounter);
			this.comments.subscribe('click', () => this.emit('showTask'));
		}
		getComments() {
			return this.comments;
		}
		setEpic(inputEpic) {
			const epic = new Epic$1(inputEpic);
			if (this.epic) {
				main_core.Dom.replace(this.epic.getNode(), this.isShortView() ? epic.render() : epic.renderFullView());
			}
			this.epic = epic;
			this.updateTagsVisibility();
			this.epic.subscribe('click', () => this.emit('filterByEpic', this.epic.getId()));
		}
		getEpic() {
			return this.epic;
		}
		setTags(inputTags) {
			const tags = new Tags(inputTags);
			if (this.tags) {
				if (this.getNode())
					//todo
					{
						this.replaceTags(tags);
					}
			}
			this.tags = tags;
			this.updateTagsVisibility();
			this.tags.subscribe('click', baseEvent => this.emit('filterByTag', baseEvent.getData()));
		}
		getTags() {
			return this.tags;
		}
		setShortView(value) {
			this.shortView = value === 'Y' ? 'Y' : 'N';
			if (this.getNode()) {
				main_core.Dom.replace(this.getNode(), this.render());
			}
		}
		getShortView() {
			return this.shortView;
		}
		isShortView() {
			return this.shortView === 'Y';
		}
		setResponsible(inputResponsible) {
			const responsible = new Responsible(inputResponsible);
			if (this.responsible) {
				main_core.Dom.replace(this.responsible.getNode(), responsible.render());
			}
			this.responsible = responsible;
			this.responsible.subscribe('click', this.onResponsibleClick.bind(this));
		}
		getResponsible() {
			return this.responsible;
		}
		setStoryPoints(inputStoryPoints) {
			const storyPoints = new StoryPoints(inputStoryPoints);
			const storyPointsTabIndex = this.storyPoints?.getTabIndex() ?? -1;
			let storyPointsEditorState = null;
			if (this.storyPoints) {
				const storyPointsNode = storyPoints.render();
				storyPoints.setTabIndex(storyPointsTabIndex);
				storyPointsEditorState = this.storyPoints.replaceNode(storyPointsNode);
			}
			if (this.isStoryPointsDisabled()) {
				storyPoints.disable();
			}
			this.storyPoints = storyPoints;
			this.storyPoints.subscribe('setStoryPoints', this.onSetStoryPoints.bind(this));
			this.storyPoints.subscribe('returnFocus', this.onStoryPointsReturnFocus.bind(this));
			if (storyPointsEditorState !== null) {
				this.storyPoints.focus();
				this.storyPoints.restoreEditorState(storyPointsEditorState);
			}
		}
		getStoryPoints() {
			return this.storyPoints;
		}
		setSubTasks() {
			if (this.subTasks || !this.getToggle()) {
				return;
			}
			this.subTasks = new SubTasks(this);
			this.subTasks.subscribe('click', () => this.emit('showTask'));
		}
		getSubTasks() {
			return this.subTasks;
		}
		removeSubTasks() {
			if (!this.subTasks) {
				return;
			}
			const subTasksNode = this.subTasks.getNode();
			if (subTasksNode && subTasksNode.contains(document.activeElement)) {
				this.focusCard();
			}
			this.subTasks.removeYourself();
			this.subTasks.unsubscribeAll();
			this.subTasks = null;
		}
		setId(id) {
			this.id = main_core.Type.isInteger(id) ? parseInt(id, 10) : main_core.Type.isString(id) && id ? id : main_core.Text.getRandom();
			if (this.getNode()) {
				this.getNode().dataset.id = this.id;
			}
		}
		getId() {
			return this.id;
		}
		setGroupId(id) {
			this.groupId = main_core.Type.isInteger(id) ? parseInt(id, 10) : 0;
		}
		getGroupId() {
			return this.groupId;
		}
		setTmpId(tmpId) {
			this.tmpId = main_core.Type.isString(tmpId) ? tmpId : '';
		}
		getTmpId() {
			return this.tmpId;
		}
		setSort(sort) {
			this.sort = parseFloat(sort);
			if (this.getNode()) {
				main_core.Dom.attr(this.getNode(), 'data-sort', this.sort);
			}
		}
		getSort() {
			return this.sort;
		}
		setEntityId(entityId) {
			this.entityId = main_core.Type.isInteger(entityId) ? parseInt(entityId, 10) : 0;
		}
		getEntityId() {
			return this.entityId;
		}
		setEntityType(entityType) {
			this.entityType = new Set(['backlog', 'sprint']).has(entityType) ? entityType : 'backlog';
			this.updateBorderColor();
		}
		getEntityType() {
			return this.entityType;
		}
		setSourceId(sourceId) {
			this.sourceId = main_core.Type.isInteger(sourceId) ? parseInt(sourceId, 10) : 0;
			this.getSubTasks()?.syncToggle();
		}
		getSourceId() {
			return this.sourceId;
		}
		setCompleted(value) {
			const completed = value === 'Y';
			if (this.name) {
				this.name.setCompleted(completed);
				if (completed) {
					this.name.strikeOut();
				} else {
					this.name.unStrikeOut();
				}
			}
			this.completed = completed;
		}
		setAllowedActions(allowedActions) {
			this.allowedActions = main_core.Type.isPlainObject(allowedActions) ? allowedActions : {};
			this.setDisableStatus(this.disableStatus);
		}
		setImportant(isImportant) {
			this.important = isImportant === 'Y';
		}
		isImportant() {
			return this.important;
		}
		setSubTasksInfo(subTasksInfo) {
			this.subTasksInfo = subTasksInfo;
		}
		getSubTasksInfo() {
			return this.subTasksInfo;
		}
		getSubTasksCount() {
			if (!this.getSubTasksInfo()) {
				return 0;
			}
			return Object.keys(this.getSubTasksInfo()).length;
		}
		setParentTask(value) {
			this.parentTask = value === 'Y';
			if (this.getNode()) {
				this.setToggle(this.shouldRenderSubTasksToggle());
				if (this.isParentTask()) {
					main_core.Dom.addClass(this.getNode(), '--parent-tasks');
					if (this.getSubTasksCount() > 1) {
						main_core.Dom.addClass(this.getNode(), '--many');
					} else {
						main_core.Dom.removeClass(this.getNode(), '--many');
					}
				} else {
					main_core.Dom.removeClass(this.getNode(), '--parent-tasks');
				}
			}
		}
		isParentTask() {
			return this.parentTask;
		}
		setLinkedTask(value) {
			this.linkedTask = value === 'Y';
			if (this.getNode()) {
				if (this.isLinkedTask() && !this.isSubTask()) {
					main_core.Dom.addClass(this.getNode(), '--linked');
				} else {
					main_core.Dom.removeClass(this.getNode(), '--linked');
				}
				this.updateBorderColor();
			}
		}
		isLinkedTask() {
			return this.linkedTask;
		}
		setParentTaskId(id) {
			this.parentTaskId = main_core.Type.isInteger(id) ? parseInt(id, 10) : 0;
		}
		getParentTaskId() {
			return this.parentTaskId;
		}
		setSubTask(value) {
			this.subTask = value === 'Y';
			if (this.getNode()) {
				if (this.isSubTask()) {
					main_core.Dom.addClass(this.getNode(), '--subtasks');
				} else {
					main_core.Dom.removeClass(this.getNode(), '--subtasks');
				}
				this.updateAriaLabel();
			}
		}
		isSubTask() {
			return this.subTask;
		}
		setInfo(info) {
			if (main_core.Type.isUndefined(info)) {
				this.info = {
					color: '',
					borderColor: ''
				};
				return;
			}
			this.info = info;
		}
		getInfo() {
			return this.info;
		}
		setBorderColor(color) {
			this.info.borderColor = main_core.Type.isString(color) ? color : '';
			this.updateBorderColor();
		}
		getBorderColor() {
			return main_core.Type.isString(this.info.borderColor) ? this.info.borderColor : '';
		}
		updateBorderColor() {
			if (!this.getNode()) {
				return;
			}
			const isLinkedView = this.isLinkedTask() && !this.isSubTask() && this.getBorderColor() !== '';
			const borderColor = isLinkedView ? this.getBorderColor() : null;
			main_core.Dom.style(this.getNode().querySelector('.tasks-scrum__item--link'), 'backgroundColor', borderColor);
			switch (this.getEntityType()) {
				case 'backlog':
					main_core.Dom.style(this.getNode().querySelector('.tasks-scrum__item--bg'), 'backgroundColor', borderColor);
					break;
				case 'sprint':
					main_core.Dom.style(this.getNode(), 'borderLeft', null);
					break;
			}
		}
		isCompleted() {
			return this.completed;
		}
		isDisabled() {
			return this.disableStatus;
		}
		setMoveActivity(value) {
			this.moveActivity = Boolean(value);
		}
		isMovable() {
			return this.moveActivity;
		}
		setDisableStatus(status) {
			this.disableStatus = Boolean(status);
			if (this.storyPoints) {
				if (this.isStoryPointsDisabled()) {
					this.storyPoints.disable();
				} else {
					this.storyPoints.unDisable();
				}
			}
		}
		activateGroupMode() {
			if (this.storyPoints?.isFocused()) {
				this.getNode()?.focus();
			}
			main_core.Dom.addClass(this.getNode(), '--checked');
		}
		deactivateGroupMode() {
			main_core.Dom.removeClass(this.getNode(), '--checked');
		}
		activateLinkedMode() {
			main_core.Dom.addClass(this.getNode(), '--linked-mode');
		}
		deactivateLinkedMode() {
			main_core.Dom.removeClass(this.getNode(), '--linked-mode');
			main_core.Dom.removeClass(this.getNode(), '--linked-mode-current');
		}
		activateCurrentLinkedMode() {
			main_core.Dom.addClass(this.getNode(), '--linked-mode-current');
		}
		deactivateCurrentLinkedMode() {
			main_core.Dom.removeClass(this.getNode(), '--linked-mode-current');
		}
		addItemToGroupMode() {
			this.groupMode = true;
			main_core.Dom.addClass(this.getNode(), ['--group-mode']);
			this.getNode().querySelector('.tasks-scrum__item--group-mode-input').checked = true;
			this.updateAriaLabel();
		}
		removeItemFromGroupMode() {
			this.groupMode = false;
			main_core.Dom.removeClass(this.getNode(), ['--group-mode']);
			this.getNode().querySelector('.tasks-scrum__item--group-mode-input').checked = false;
			this.updateAriaLabel();
		}
		isGroupMode() {
			return this.groupMode;
		}
		getNode() {
			return this.node;
		}
		showSubTasks() {
			if (!this.getToggle() || !this.getSubTasks()) {
				return Promise.resolve();
			}
			main_core.Dom.addClass(this.getNode(), '--open');
			this.toggle.setShown(true);
			const subTasks = this.getSubTasks();
			const toggle = this.getToggle();
			return subTasks.show().then(() => {
				if (this.getSubTasks() === subTasks && this.getToggle() === toggle) {
					toggle.show();
				}
			});
		}
		hideSubTasks() {
			if (!this.getToggle() || !this.getSubTasks()) {
				return Promise.resolve();
			}
			main_core.Dom.removeClass(this.getNode(), '--open');
			this.toggle.beginHide();
			const subTasks = this.getSubTasks();
			const toggle = this.getToggle();
			return subTasks.hide().then(() => {
				if (this.getSubTasks() === subTasks && this.getToggle() === toggle) {
					toggle.hide();
				}
			});
		}
		beginSubTasksLoading() {
			if (!this.getToggle()) {
				return;
			}
			main_core.Dom.addClass(this.getNode(), '--open');
			this.toggle.beginShow();
		}
		resetSubTasks() {
			if (!this.getToggle() || !this.getSubTasks()) {
				return;
			}
			main_core.Dom.removeClass(this.getNode(), '--open');
			this.getSubTasks().reset();
			this.toggle.hide();
		}
		cleanSubTasks() {
			this.getSubTasks()?.cleanTasks();
		}
		isShownSubTasks() {
			return Boolean(this.getSubTasks()?.isShown());
		}
		activateDecompositionMode() {
			this.decompositionMode = true;
		}
		deactivateDecompositionMode() {
			this.decompositionMode = false;
		}
		isDecompositionMode() {
			return this.decompositionMode;
		}
		setParentEntity(entityId, entityType) {
			this.setEntityId(entityId);
			this.setEntityType(entityType);
		}
		isEditAllowed() {
			return Boolean(this.allowedActions['task_edit']);
		}
		isStoryPointsDisabled() {
			return this.isDisabled() || !this.isEditAllowed();
		}
		isRemoveAllowed() {
			return Boolean(this.allowedActions['task_remove']);
		}
		updateYourself(tmpItem) {
			this.setAllowedActions(tmpItem.allowedActions);
			this.setToggle(this.shouldRenderSubTasksToggle(tmpItem.isParentTask()));
			if (this.getName().getValue() !== tmpItem.getName().getValue()) {
				this.setName(tmpItem.getName().getValue());
			}
			if (this.getChecklist().getValue() !== tmpItem.getChecklist().getValue()) {
				this.setChecklist(tmpItem.getChecklist().getComplete(), tmpItem.getChecklist().getAll());
			}
			if (this.getFiles().getValue() !== tmpItem.getFiles().getValue()) {
				this.setFiles(tmpItem.getFiles().getValue());
			}
			if (this.getComments().getValue() !== tmpItem.getComments().getValue()) {
				this.setComments(tmpItem.getComments().getValue());
			}
			if (this.getEpic().getValue() !== tmpItem.getEpic().getValue()) {
				this.setEpic(tmpItem.getEpic().getValue());
			}
			if (!this.getTags().isEqualTags(tmpItem.getTags())) {
				const focusedTag = this.getTags().getNode().find(tagNode => tagNode === document.activeElement);
				const focusedTagName = focusedTag?.dataset.tagName;
				this.setTags(tmpItem.getTags().getValue());
				if (focusedTag && (!document.activeElement || document.activeElement === document.body)) {
					const focusTarget = this.getTags().getNodeByValue(focusedTagName) ?? this.getNode();
					focusTarget?.focus({
						preventScroll: true
					});
				}
			}
			if (this.getResponsible().getValue() !== tmpItem.getResponsible().getValue()) {
				this.setResponsible(tmpItem.getResponsible().getValue());
			}
			if (!this.isSubTask() && this.getStoryPoints().getValue().getPoints() !== tmpItem.getStoryPoints().getValue().getPoints()) {
				this.setStoryPoints(tmpItem.getStoryPoints().getValue().getPoints());
			}
			if (Number.isFinite(tmpItem.getSort())) {
				this.setSort(tmpItem.getSort());
			}
			this.setEntityId(tmpItem.getEntityId());
			if (this.isCompleted() !== tmpItem.isCompleted()) {
				this.setCompleted(tmpItem.isCompleted() ? 'Y' : 'N');
			}
			if (this.isImportant() !== tmpItem.isImportant()) {
				this.setImportant(tmpItem.isImportant() ? 'Y' : 'N');
				this.setName(tmpItem.getName().getValue());
			}
			this.setParentTask(tmpItem.isParentTask() ? 'Y' : 'N');
			this.setLinkedTask(tmpItem.isLinkedTask() ? 'Y' : 'N');
			this.setParentTaskId(tmpItem.getParentTaskId());
			this.setSubTask(tmpItem.isSubTask() ? 'Y' : 'N');
		}
		removeYourself() {
			if (this.subTasks) {
				this.subTasks.removeYourself();
				this.subTasks.unsubscribeAll();
			}
			main_core.Dom.remove(this.node);
			this.node = null;
		}
		render() {
			if (this.isShortView()) {
				return this.renderShortView();
			} else {
				return this.renderFullView();
			}
		}
		getAriaLabel() {
			let messageId;
			if (this.isSubTask() && this.isGroupMode()) {
				messageId = 'TASKS_SCRUM_A11Y_SUBTASK_LABEL_SELECTED';
			} else if (this.isSubTask()) {
				messageId = 'TASKS_SCRUM_A11Y_SUBTASK_LABEL';
			} else if (this.isGroupMode()) {
				messageId = 'TASKS_SCRUM_A11Y_ITEM_LABEL_SELECTED';
			} else {
				messageId = 'TASKS_SCRUM_A11Y_ITEM_LABEL';
			}
			return main_core.Loc.getMessage(messageId, {
				'#name#': this.name ? this.name.getValue() : ''
			});
		}
		updateAriaLabel() {
			if (!this.getNode()) {
				return;
			}
			if (this.hasNestedFocus()) {
				this.removeAriaLabel();
				return;
			}
			this.setAriaLabel();
		}
		setAriaLabel() {
			main_core.Dom.attr(this.getNode(), 'aria-label', this.getAriaLabel());
		}
		removeAriaLabel() {
			this.getNode().removeAttribute('aria-label');
		}
		hasNestedFocus(target) {
			const node = this.getNode();
			const focusedNode = target === undefined ? document.activeElement : target;
			if (!node || !main_core.Type.isDomNode(focusedNode)) {
				return false;
			}
			return focusedNode !== node && node.contains(focusedNode);
		}
		bindFocusHandlers() {
			main_core.Event.bind(this.node, 'focusin', this.onItemFocusIn.bind(this));
			main_core.Event.bind(this.node, 'focusout', this.onItemFocusOut.bind(this));
		}
		onItemFocusIn(event) {
			if (this.hasNestedFocus(event.target)) {
				this.removeAriaLabel();
				return;
			}
			this.setAriaLabel();
		}
		onItemFocusOut(event) {
			if (this.hasNestedFocus(event.relatedTarget)) {
				this.removeAriaLabel();
				return;
			}
			this.setAriaLabel();
		}
		renderShortView() {
			const typeClass = (this.isParentTask() ? ' --parent-tasks ' : ' ') + (this.isSubTask() ? ' --subtasks ' : '');
			const subClass = this.getSubTasksCount() > 1 ? ' --many ' : '';
			const linkedClass = this.isLinkedTask() && !this.isSubTask() ? ' --linked ' : '';
			const entityClass = '--item-' + this.getEntityType();
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__item${typeClass}${subClass}${linkedClass}tasks-scrum__item--drag --short-view ${entityClass}"
				data-id="${main_core.Text.encode(this.getId())}"
				data-sort="${main_core.Text.encode(this.getSort())}"
				role="listitem"
				aria-label="${main_core.Text.encode(this.getAriaLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-item"
			>
			<div class="tasks-scrum__item--bg"></div>
				<button
					type="button"
					class="tasks-scrum__item--link"
					tabindex="-1"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_LABEL'))}"
				></button>
				<div class="tasks-scrum__item--info">
					${this.toggle ? this.toggle.render() : ''}
					<div class="tasks-scrum__item--main-info">
						${this.name ? this.name.render() : ''}
						<div class="tasks-scrum__item--tags">
							${this.epic ? this.epic.render() : ''}
							${this.tags ? this.tags.render() : ''}
						</div>
					</div>
					<div class="tasks-scrum__item--entity-content">
						${this.comments ? this.comments.render() : ''}
						<div class="tasks-scrum__item--counter-container">
							${this.files ? this.files.render() : ''}
							${this.checklist ? this.checklist.render() : ''}
						</div>
					</div>
				</div>
				${this.responsible ? this.responsible.render() : ''}
				${!this.isSubTask() && this.storyPoints ? this.storyPoints.render() : ''}
				<div class="tasks-scrum__item--group-mode">
					<input type="checkbox" class="tasks-scrum__item--group-mode-input" tabindex="-1" aria-hidden="true" data-testid="tasks-scrum-item-group-mode-checkbox">

				</div>
				<div class="tasks-scrum__item--substrate"></div>
				<div class="tasks-scrum__item--dragstrate"></div>
			</div>
		`;
			main_core.Event.bind(this.node, 'click', this.onItemClick.bind(this));
			main_core.Event.bind(this.node, 'keydown', this.onItemKeyDown.bind(this));
			this.bindFocusHandlers();
			this.updateBorderColor();
			return this.node;
		}
		renderFullView() {
			const typeClass = (this.isParentTask() ? ' --parent-tasks ' : ' ') + (this.isSubTask() ? ' --subtasks ' : '');
			const subClass = this.getSubTasksCount() > 1 ? ' --many ' : '';
			const linkedClass = this.isLinkedTask() && !this.isSubTask() ? ' --linked ' : '';
			const entityClass = '--item-' + this.getEntityType();
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__item${typeClass}${subClass}${linkedClass}tasks-scrum__item--drag --full-view ${entityClass}"
				data-id="${main_core.Text.encode(this.getId())}"
				data-sort="${main_core.Text.encode(this.getSort())}"
				role="listitem"
				aria-label="${main_core.Text.encode(this.getAriaLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-item"
			>
			<div class="tasks-scrum__item--bg"></div>
			<div class="tasks-scrum__item--info-task--basic">
				<button
					type="button"
					class="tasks-scrum__item--link"
					tabindex="-1"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_LABEL'))}"
				></button>
				<div class="tasks-scrum__item--info">
					${this.toggle ? this.toggle.render() : ''}
					<div class="tasks-scrum__item--main-info">
						${this.name ? this.name.render() : ''}
						<div class="tasks-scrum__item--tags">
							${this.epic ? this.epic.renderFullView() : ''}
							${this.tags ? this.tags.render() : ''}
						</div>
					</div>
					${this.comments ? this.comments.render() : ''}
				</div>
			</div>
			<div class="tasks-scrum__item--info-task--details">
				${this.responsible ? this.responsible.render() : ''}

					<div class="tasks-scrum__item--counter-container">
						${this.files ? this.files.render() : ''}
						${this.checklist ? this.checklist.render() : ''}
					</div>

				${!this.isSubTask() && this.storyPoints ? this.storyPoints.render() : ''}
			</div>

				<div class="tasks-scrum__item--group-mode">
					<input type="checkbox" class="tasks-scrum__item--group-mode-input" tabindex="-1" aria-hidden="true" data-testid="tasks-scrum-item-group-mode-checkbox">

				</div>
				<div class="tasks-scrum__item--substrate"></div>
				<div class="tasks-scrum__item--dragstrate"></div>
			</div>
		`;
			this.updateTagsVisibility();
			main_core.Event.bind(this.node, 'click', this.onItemClick.bind(this));
			main_core.Event.bind(this.node, 'keydown', this.onItemKeyDown.bind(this));
			this.bindFocusHandlers();
			this.updateBorderColor();
			return this.node;
		}
		updateTagsVisibility() {
			if (!this.getNode()) {
				return;
			}
			if (this.epic.getValue().id > 0 || this.tags.getValue().length > 0) {
				main_core.Dom.addClass(this.getNode().querySelector('.tasks-scrum__item--tags'), '--visible');
			} else {
				main_core.Dom.removeClass(this.getNode().querySelector('.tasks-scrum__item--tags'), '--visible');
			}
		}
		replaceTags(tags) {
			const tagsContainer = this.getNode().querySelector('.tasks-scrum__item--tags');
			const tagsNode = tagsContainer.querySelectorAll('.tasks-scrum__item--hashtag');
			tagsNode.forEach(tagNode => main_core.Dom.remove(tagNode));
			const tagList = tags.render();
			tagList.forEach(tagNode => main_core.Dom.append(tagNode, tagsContainer));
		}
		onItemClick(event) {
			const target = event.target;
			if (main_core.Dom.hasClass(target, 'tasks-scrum__item--link')) {
				this.emit('showLinked');
				return;
			}
			if (this.isDisabled()) {
				return;
			}
			if (this.toggle && this.hasNode(this.toggle.getNode(), target)) {
				return;
			}
			if (this.name && this.hasNode(this.name.getNode(), target)) {
				return;
			}
			if (this.checklist && this.hasNode(this.checklist.getNode(), target)) {
				return;
			}
			if (this.files && this.hasNode(this.files.getNode(), target)) {
				return;
			}
			if (this.comments && this.hasNode(this.comments.getNode(), target)) {
				return;
			}
			if (this.epic && this.hasNode(this.epic.getNode(), target)) {
				return;
			}
			if (this.tags && this.hasNode(this.tags.getNode(), target)) {
				return;
			}
			if (this.responsible && this.hasNode(this.responsible.getNode(), target, true)) {
				return;
			}
			if (this.isSubTask()) {
				return;
			}
			if (this.storyPoints && this.hasNode(this.storyPoints.getNode(), target)) {
				return;
			}
			this.emit('toggleActionPanel');
		}
		onItemKeyDown(event) {
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			if (event.target !== this.getNode()) {
				return;
			}
			if (this.isDisabled() || this.isSubTask()) {
				return;
			}
			event.preventDefault();
			this.actionPanelRequestedByKeyboard = true;
			this.emit('toggleActionPanel');
			this.actionPanelRequestedByKeyboard = false;
		}
		isActionPanelRequestedByKeyboard() {
			return this.actionPanelRequestedByKeyboard;
		}
		onResponsibleClick() {
			if (this.isGroupMode()) {
				return;
			}
			if (this.isDisabled()) {
				return;
			}
			if (this.responsibleDialog && this.responsibleDialog.isOpen()) {
				this.responsibleDialog.hide();
				this.responsibleDialog = null;
				return;
			}
			const responsible = this.getResponsible().getValue();
			const preselectedItems = responsible ? [['user', responsible.id]] : [];
			this.responsibleDialog = new ui_entitySelector.Dialog({
				targetNode: this.responsible.getNode(),
				enableSearch: true,
				context: 'TASKS',
				dropdownMode: true,
				preselectedItems: preselectedItems,
				events: {
					'Item:onSelect': event => {
						this.responsibleDialog.hide();
						const selectedItem = event.getData().item;
						this.setResponsible({
							id: selectedItem.getId(),
							name: selectedItem.getTitle(),
							photo: {
								src: selectedItem.getAvatar()
							}
						});
						this.emit('changeTaskResponsible');
					}
				},
				entities: [{
					id: 'scrum-user',
					options: {
						groupId: this.getGroupId()
					},
					dynamicLoad: true
				}, {
					id: 'department'
				}]
			});
			this.emit('onShowResponsibleDialog', this.responsibleDialog);
			this.responsibleDialog.show();
		}
		onSetStoryPoints(baseEvent) {
			if (this.isDisabled()) {
				return;
			}
			this.emit('updateItem', {
				itemId: this.getId(),
				entityId: this.getEntityId(),
				storyPoints: baseEvent.getData()
			});
			this.setStoryPoints(baseEvent.getData());
		}
		onStoryPointsReturnFocus() {
			this.getNode()?.focus();
		}
		onShowToggle() {
			const subTasks = this.getSubTasks();
			if (subTasks) {
				this.emit('showSubTasks', subTasks);
			}
		}
		onHideToggle() {
			this.hideSubTasks();
		}
		focusCard() {
			if (!this.getNode()) {
				return;
			}
			this.getNode().focus({
				preventScroll: true
			});
		}
		hasNode(parentNode, searchNode, skipParent = false) {
			if (main_core.Type.isArray(parentNode)) {
				const result = parentNode.map(node => this.hasNode(node, searchNode, skipParent)).find(result => result === true);
				return !main_core.Type.isUndefined(result);
			}
			if (searchNode === parentNode) {
				return !skipParent;
			}
			return parentNode.contains(searchNode);
		}
		activateBlinking() {
			if (!this.getNode()) {
				return;
			}
			if (main_core.Type.isUndefined(IntersectionObserver)) {
				return;
			}
			const observer = new IntersectionObserver(entries => {
				if (entries[0].isIntersecting === true) {
					this.blink();
					observer.disconnect();
				}
			}, {
				threshold: [0]
			});
			observer.observe(this.getNode());
		}
		blink() {
			if (!this.getNode()) {
				return;
			}
			main_core.Dom.addClass(this.getNode(), '--blink');
			setTimeout(() => {
				main_core.Dom.removeClass(this.getNode(), '--blink');
			}, 300);
		}
	}

	const CARD_SELECTOR$1 = '.tasks-scrum__item';
	const TITLE_SELECTOR = '.tasks-scrum__item--title';
	const STORY_POINTS_INPUT_SELECTOR = '.tasks-scrum__item--story-points-input';
	class ListItems extends main_core_events.EventEmitter {
		static #firstEntryHintAnnounced = false;
		constructor(entity) {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.ListItems');
			this.entity = entity;
			this.node = null;
			this.focusZone = null;
			this.focusInHandler = null;
			this.focusOutHandler = null;
			this.focusLeaveCheckId = null;
			this.currentFocusedCard = null;
			this.cards = [];
			this.cardIndexes = new WeakMap();
			this.focusZoneElements = new WeakSet();
			this.cardsObserver = null;
		}
		render() {
			this.deactivateFocusZone();
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__content-items"
				data-entity-id="${this.entity.getId()}"
				role="list"
				aria-label="${main_core.Text.encode(this.getListLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-items-list"
			>
				${[...this.entity.getItems().values()].map(item => {
			item.setEntityType(this.entity.getEntityType());
			return item.render();
		})}
				${this.renderLoader()}
			</div>
		`;
			this.refreshCards();
			this.focusZone = new BX.UI.Accessibility.FocusZone(this.node, {
				bindKeys: BX.UI.Accessibility.FocusKeys.ArrowVertical | BX.UI.Accessibility.FocusKeys.HomeAndEnd,
				focusOutBehavior: 'stop',
				focusInStrategy: 'previous',
				getNextFocusable: (direction, from) => this.getNextCard(direction, from),
				focusableElementFilter: element => this.isFocusZoneElement(element)
			});
			return this.node;
		}
		getListLabel() {
			if (this.entity.isBacklog()) {
				return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_BACKLOG_LIST_LABEL');
			}
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SPRINT_LIST_LABEL', {
				'#name#': this.entity.getName()
			});
		}
		updateListLabel() {
			const listNode = this.getListNode();
			if (!listNode) {
				return;
			}
			main_core.Dom.attr(listNode, 'aria-label', this.getListLabel());
		}
		activateFocusZone() {
			if (!this.focusZone) {
				return;
			}
			this.refreshCards();
			this.observeCards();
			this.focusZone.activate();
			this.unbindFocusHandlers();
			this.focusInHandler = this.onFocusIn.bind(this);
			this.focusOutHandler = this.onFocusOut.bind(this);
			main_core.Event.bind(this.node, 'focusin', this.focusInHandler);
			main_core.Event.bind(this.node, 'focusout', this.focusOutHandler);
		}
		deactivateFocusZone() {
			if (this.cardsObserver) {
				this.cardsObserver.disconnect();
				this.cardsObserver = null;
			}
			this.cancelFocusLeaveCheck();
			this.unbindFocusHandlers();
			if (this.focusZone) {
				this.focusZone.deactivate();
				this.focusZone = null;
			}
			this.currentFocusedCard = null;
			this.cards = [];
			this.cardIndexes = new WeakMap();
			this.focusZoneElements = new WeakSet();
			this.node = null;
		}
		unbindFocusHandlers() {
			if (this.focusInHandler) {
				main_core.Event.unbind(this.node, 'focusin', this.focusInHandler);
				this.focusInHandler = null;
			}
			if (this.focusOutHandler) {
				main_core.Event.unbind(this.node, 'focusout', this.focusOutHandler);
				this.focusOutHandler = null;
			}
		}
		refreshFocusZone() {
			if (this.focusZone) {
				this.refreshCards();
				this.focusZone.refreshElements();
			}
			const focusedCard = document.activeElement?.closest?.(CARD_SELECTOR$1);
			if (focusedCard && this.node?.contains(focusedCard)) {
				this.currentFocusedCard = focusedCard;
			}
			if (!this.node?.contains(this.currentFocusedCard)) {
				this.currentFocusedCard = null;
			}
			const focusZoneCard = this.focusZone?.getCurrentFocusedElement()?.closest(CARD_SELECTOR$1);
			const currentTabStopCard = this.currentFocusedCard ?? (focusZoneCard && this.node?.contains(focusZoneCard) ? focusZoneCard : null);
			const cards = this.focusZone ? this.cards : this.node?.querySelectorAll(CARD_SELECTOR$1);
			cards?.forEach(card => {
				this.setCardTabIndex(card, card === currentTabStopCard ? 0 : -1);
			});
			if (this.currentFocusedCard && !this.hasFocusInside()) {
				this.scheduleFocusLeaveCheck();
			}
		}
		observeCards() {
			if (this.cardsObserver) {
				return;
			}
			this.cardsObserver = new MutationObserver(mutationRecords => this.handleCardsMutation(mutationRecords));
			this.cardsObserver.observe(this.node, {
				childList: true,
				subtree: true
			});
		}
		handleCardsMutation(mutationRecords) {
			const batchContext = {};
			if (!mutationRecords.some(record => this.isFocusZoneMutation(record, batchContext))) {
				return;
			}
			this.refreshFocusZone();
		}
		isFocusZoneMutation(record, batchContext) {
			const addedElements = [...record.addedNodes].filter(node => node.nodeType === Node.ELEMENT_NODE);
			const removedElements = [...record.removedNodes].filter(node => node.nodeType === Node.ELEMENT_NODE);
			const structureSelector = `${CARD_SELECTOR$1},${STORY_POINTS_INPUT_SELECTOR}`;
			if ([...addedElements, ...removedElements].some(node => {
				return node.matches(structureSelector) || node.querySelector(structureSelector);
			})) {
				return true;
			}
			if (removedElements.some(node => {
				return this.focusZoneElements.has(node) || [...node.querySelectorAll('*')].some(element => this.focusZoneElements.has(element));
			})) {
				return true;
			}
			if (addedElements.length === 0) {
				return false;
			}
			const card = record.target.closest?.(CARD_SELECTOR$1);
			if (!card) {
				return false;
			}
			let focusableControls = batchContext?.focusableControls?.get(card);
			if (!focusableControls) {
				focusableControls = Item.getFocusableControls(card);
				if (batchContext) {
					batchContext.focusableControls ??= new WeakMap();
					batchContext.focusableControls.set(card, focusableControls);
				}
			}
			return focusableControls.some(control => addedElements.some(node => node.contains(control)));
		}
		refreshCards() {
			this.cards = [...this.node.querySelectorAll(CARD_SELECTOR$1)];
			this.cardIndexes = new WeakMap(this.cards.map((card, index) => [card, index]));
			this.focusZoneElements = new WeakSet(this.cards);
			this.cards.forEach(card => {
				Item.getFocusableControls(card).forEach(control => {
					this.focusZoneElements.add(control);
				});
			});
		}
		getNextCard(direction, from) {
			if (this.cards.length === 0) {
				return null;
			}
			if (direction === 'start') {
				return this.cards[0];
			}
			if (direction === 'end') {
				return this.cards[this.cards.length - 1];
			}
			const card = from?.closest(CARD_SELECTOR$1);
			let cardIndex = card ? this.cardIndexes.get(card) : undefined;
			if (cardIndex === undefined) {
				this.refreshCards();
				cardIndex = card ? this.cardIndexes.get(card) : undefined;
			}
			if (cardIndex === undefined) {
				return direction === 'previous' ? this.cards[this.cards.length - 1] : this.cards[0];
			}
			const nextCardIndex = direction === 'previous' ? cardIndex - 1 : cardIndex + 1;
			return this.cards[nextCardIndex] ?? from;
		}
		isFocusZoneElement(element) {
			return this.focusZoneElements.has(element);
		}
		onFocusIn(event) {
			const card = event.target.closest(CARD_SELECTOR$1);
			if (!card) {
				return;
			}
			if (card === this.currentFocusedCard) {
				this.setCardTabIndex(card, 0);
				return;
			}
			const previousCard = this.currentFocusedCard;
			this.currentFocusedCard = card;
			if (previousCard && this.node?.contains(previousCard)) {
				this.setCardTabIndex(previousCard, -1);
			}
			this.setCardTabIndex(card, 0);
			this.announceFirstEntryHintOnce();
		}
		onFocusOut() {
			if (!this.currentFocusedCard) {
				return;
			}
			this.scheduleFocusLeaveCheck();
		}
		scheduleFocusLeaveCheck() {
			if (this.focusLeaveCheckId) {
				return;
			}
			this.focusLeaveCheckId = setTimeout(() => {
				this.focusLeaveCheckId = null;
				if (this.hasFocusInside()) {
					return;
				}
				this.releaseCurrentCardControls();
			}, 0);
		}
		cancelFocusLeaveCheck() {
			if (this.focusLeaveCheckId) {
				clearTimeout(this.focusLeaveCheckId);
				this.focusLeaveCheckId = null;
			}
		}
		hasFocusInside() {
			return Boolean(this.node && this.node.contains(document.activeElement));
		}
		releaseCurrentCardControls() {
			const card = this.currentFocusedCard;
			if (card && card.isConnected) {
				this.setCardControlsTabIndex(card, -1);
			}
		}
		setCardTabIndex(card, tabIndex) {
			if (card.tabIndex !== tabIndex) {
				card.tabIndex = tabIndex;
			}
			this.setCardControlsTabIndex(card, tabIndex);
		}
		setCardControlsTabIndex(card, tabIndex) {
			Item.getFocusableControls(card).forEach(control => {
				if (control.tabIndex !== tabIndex) {
					control.tabIndex = tabIndex;
				}
			});
			const storyPointsInput = card.querySelector(STORY_POINTS_INPUT_SELECTOR);
			if (storyPointsInput) {
				const isEditable = !storyPointsInput.disabled && !main_core.Dom.hasClass(card, '--checked');
				storyPointsInput.tabIndex = isEditable ? tabIndex : -1;
			}
		}
		takeItemUpdateFocusSnapshot(item) {
			const card = item.getNode();
			if (!card || card !== this.currentFocusedCard) {
				return null;
			}
			const activeElement = document.activeElement;
			let focusedControlSelector = null;
			if (activeElement === card.querySelector(TITLE_SELECTOR)) {
				focusedControlSelector = TITLE_SELECTOR;
			} else if (activeElement === card.querySelector(STORY_POINTS_INPUT_SELECTOR)) {
				focusedControlSelector = STORY_POINTS_INPUT_SELECTOR;
			}
			return {
				focusedControlSelector
			};
		}
		restoreItemUpdateFocus(item, snapshot) {
			if (!snapshot) {
				return;
			}
			const card = item.getNode();
			if (!card) {
				return;
			}
			this.currentFocusedCard = card;
			this.setCardTabIndex(card, 0);
			if (!this.hasFocusInside()) {
				this.setCardControlsTabIndex(card, -1);
			}
			if (!snapshot.focusedControlSelector) {
				return;
			}
			const activeElement = document.activeElement;
			if (activeElement && activeElement !== document.body && activeElement.isConnected) {
				return;
			}
			const focusTarget = card.querySelector(snapshot.focusedControlSelector);
			if (focusTarget) {
				focusTarget.focus();
			}
		}
		announceFirstEntryHintOnce() {
			if (ListItems.#firstEntryHintAnnounced || this.isPointerModality()) {
				return;
			}
			ListItems.#firstEntryHintAnnounced = true;
			this.emit('a11yAnnounce', {
				message: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_HINT_FIRST_ENTRY'),
				politeness: 'polite'
			});
		}
		isPointerModality() {
			return BX.UI.Accessibility.FocusMonitor.Instance.getLastInputModality() === 'pointer';
		}
		renderLoader() {
			return main_core.Tag.render`<div class="tasks-scrum-entity-items-loader" aria-hidden="true"></div>`;
		}
		getNode() {
			return this.node;
		}
		getListNode() {
			return this.node;
		}
		setEntityId(entityId) {
			this.node.dataset.entityId = parseInt(entityId, 10);
		}
		addScrollbar() {
			main_core.Dom.addClass(this.getNode(), '--scrollbar');
		}
		removeScrollbar() {
			main_core.Dom.removeClass(this.getNode(), '--scrollbar');
		}
	}

	const TAG_PATTERN = '#([^\\s,\\[\\]<>]+)';
	const EPIC_PATTERN = '@[^#@](?:[^#@]*[^\\s#@])?';
	function getNamesFromText(inputText, pattern) {
		const regex = new RegExp(pattern, 'g');
		const matches = [];
		let match;
		while (match = regex.exec(inputText)) {
			matches.push(match[0].substring(1));
		}
		return matches;
	}
	class Input extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.Input');
			this.entity = null;
			this.bindNode = null;
			this.node = null;
			this.focusOrigin = null;
			this.value = '';
			this.epic = null;
			this.taskCreated = false;
			this.selectedEpicLength = 0;
		}
		setEntity(entity) {
			this.entity = entity;
		}
		getEntity() {
			return this.entity;
		}
		hasEntity(entity) {
			return this.entity && this.entity.getId() === entity.getId();
		}
		setBindNode(node) {
			this.bindNode = node;
		}
		getBindNode() {
			return this.bindNode;
		}
		cleanBindNode() {
			this.bindNode = null;
		}
		render() {
			this.nodeId = main_core.Text.getRandom();
			const inputId = `${this.nodeId}-input`;
			const helpId = `${this.nodeId}-help`;
			const focusOrigin = this.focusOrigin;
			this.node = main_core.Tag.render`
			<div id="${main_core.Text.encode(this.nodeId)}" class="tasks-scrum__input --add-block" role="listitem" data-testid="tasks-scrum-add-item-input">
				<input
					id="${main_core.Text.encode(inputId)}"
					type="text"
					placeholder="${main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER')}"
					class="tasks-scrum__input--textarea"
					value="${main_core.Text.encode(this.value)}"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER'))}"
					aria-describedby="${main_core.Text.encode(helpId)}"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded="false"
					data-focus-origin="${main_core.Text.encode(focusOrigin)}"
				>
				<div id="${main_core.Text.encode(helpId)}" class="tasks-scrum__input--textarea-help">
					${main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER_HELPER')}
				</div>
			</div>
		`;
			main_core.Event.bind(this.getInputNode(), 'input', event => {
				this.onTagSearch(event);
				this.onEpicSearch(event);
			});
			main_core.Event.bind(this.getInputNode(), 'keydown', this.onKeydown.bind(this));
			main_core.Event.bind(this.getInputNode(), 'blur', this.onBlur.bind(this));
			this.emit('render');
			this.taskCreated = false;
			return this.node;
		}
		onKeydown(event) {
			const input = this.getInputNode();
			const autocompleteIsOpen = input.getAttribute('aria-expanded') === 'true';
			const autocompleteHasActiveOption = autocompleteIsOpen && input.hasAttribute('aria-activedescendant');
			if (autocompleteIsOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
				event.preventDefault();
				return;
			}
			if (event.key === 'Escape') {
				return;
			}
			const enterPressed = event.key === 'Enter';
			const spacePressed = event.key === ' ' || event.key === 'Spacebar';
			if (!enterPressed && !spacePressed) {
				return;
			}
			if (spacePressed && !autocompleteHasActiveOption) {
				return;
			}
			if (enterPressed && !autocompleteIsOpen) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.submit();
				return;
			}
			if (enterPressed && (event.ctrlKey || event.metaKey)) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.emit('onMetaEnter', {
					event
				});
				return;
			}
			if (autocompleteHasActiveOption) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.emit('onAutocompleteSelect', {
					event
				});
				return;
			}
			if (enterPressed) {
				this.emit('onEnter', {
					event
				});
			}
		}
		onBlur() {
			const input = this.getInputNode();
			input.removeAttribute('data-focus-origin');
			if (!input.disabled && input.value === '') {
				this.removeYourself();
			}
		}
		onTagSearch(event) {
			const currentPieceOfName = event.target.value.split(' ').pop();
			const enteredHashTags = getNamesFromText(currentPieceOfName, TAG_PATTERN);
			const query = enteredHashTags.length ? enteredHashTags.pop() : '';
			if (query || event.data === '#') {
				this.emit('tagsSearchOpen', query);
			} else {
				this.emit('tagsSearchClose');
			}
		}
		submit() {
			if (!this.isExists() || this.getInputNode().disabled) {
				return;
			}
			this.disable();
			if (this.isEmpty()) {
				this.removeYourself();
			} else {
				this.createTaskItem();
			}
		}
		onEpicSearch(event) {
			const inputNode = event.target;
			const enteredHashEpics = getNamesFromText(inputNode.value, EPIC_PATTERN);
			const query = enteredHashEpics.length ? enteredHashEpics.pop() : '';
			const selectedEpicIsDetached = this.epic !== null && !inputNode.value.trim().endsWith(`@${this.epic.name.trim()}`);
			const epicQueryIsAtEnd = query !== '' && inputNode.value.trim().endsWith(`@${query}`);
			if (selectedEpicIsDetached) {
				this.setEpic(null);
				this.selectedEpicLength = 0;
				if (epicQueryIsAtEnd) {
					this.emit('epicSearchOpen', query);
				} else {
					this.emit('epicSearchClose');
				}
				return;
			}
			if (this.selectedEpicLength > 0 && this.selectedEpicLength <= [...query].length) {
				return;
			}
			this.selectedEpicLength = 0;
			if (query || event.data === '@') {
				this.emit('epicSearchOpen', query);
			} else {
				this.emit('epicSearchClose');
			}
		}
		focus() {
			const input = this.getInputNode();
			const length = input.value.length;
			input.focus();
			input.setSelectionRange(length, length);
		}
		disable() {
			main_core.Dom.addClass(this.node, '--disabled');
			this.getInputNode().disabled = true;
		}
		unDisable() {
			main_core.Dom.removeClass(this.node, '--disabled');
			this.getInputNode().disabled = false;
			this.emit('unDisable');
		}
		restoreAfterCreationError(value, epic) {
			this.getInputNode().value = value;
			this.setEpic(epic);
			this.taskCreated = false;
			this.unDisable();
			this.focus();
		}
		isExists() {
			return !main_core.Type.isNull(this.node);
		}
		isEmpty() {
			if (!this.isExists()) {
				return true;
			}
			const input = this.getInputNode();
			return input.value === '';
		}
		isTaskCreated() {
			return this.taskCreated;
		}
		setEpic(epic) {
			this.epic = epic;
		}
		setFocusOrigin(focusOrigin) {
			this.focusOrigin = focusOrigin;
		}
		getNode() {
			return this.node;
		}
		getNodeId() {
			return this.nodeId;
		}
		getInputNode() {
			return this.node.querySelector('input');
		}
		getEpic() {
			return this.epic;
		}
		removeYourself() {
			main_core.Dom.remove(this.node);
			this.node = null;
			this.emit('remove');
		}
		openAutocomplete(listboxId) {
			this.getInputNode().setAttribute('aria-expanded', 'true');
			this.setAutocompleteListbox(listboxId);
		}
		setAutocompleteListbox(listboxId) {
			const input = this.getInputNode();
			if (input.getAttribute('aria-expanded') !== 'true' || input.getAttribute('aria-controls') === listboxId) {
				return;
			}
			input.setAttribute('aria-controls', listboxId);
			input.removeAttribute('aria-activedescendant');
		}
		setAutocompleteActiveOption(optionId) {
			const input = this.getInputNode();
			if (input.getAttribute('aria-expanded') !== 'true' || !input.hasAttribute('aria-controls') || !optionId) {
				input.removeAttribute('aria-activedescendant');
				return;
			}
			input.setAttribute('aria-activedescendant', optionId);
		}
		closeAutocomplete() {
			const input = this.getInputNode();
			input.setAttribute('aria-expanded', 'false');
			input.removeAttribute('aria-controls');
			input.removeAttribute('aria-activedescendant');
		}
		setSelectedEpicLength(length) {
			this.selectedEpicLength = parseInt(length, 10);
		}
		createTaskItem() {
			const input = this.getInputNode();
			if (input.value) {
				this.emit('createTaskItem', input.value);
				this.taskCreated = true;
				input.value = '';
			}
		}
	}

	const CARD_SELECTOR = '.tasks-scrum__item';
	const SUB_TASKS_SELECTOR = '.tasks-scrum__item-sub-tasks';
	const LINKED_MODE_SELECTOR = '.--linked-mode';
	const CURRENT_LINKED_MODE_SELECTOR = '.--linked-mode-current';
	const INERT_SELECTOR = '[inert]';
	const LOADER_SELECTOR = '.tasks-scrum-entity-items-loader';
	class DroppedFocusWatcher {
		static #nodeFocusWasDroppedFrom = null;
		static #watching = false;
		static startWatching() {
			if (this.#watching) {
				return;
			}
			this.#watching = true;
			main_core.Event.bind(document, 'focusout', event => {
				const leavingNode = event.target;
				this.#nodeFocusWasDroppedFrom = main_core.Type.isElementNode(leavingNode) && this.#isDrop(leavingNode, event.relatedTarget) ? leavingNode : null;
			});
		}
		static #isDrop(leavingNode, receivingNode) {
			const focusWentNowhere = !main_core.Type.isElementNode(receivingNode);
			const focusFellToAncestor = !focusWentNowhere && receivingNode.contains(leavingNode);
			return focusWentNowhere || focusFellToAncestor;
		}
		static getNodeFocusWasDroppedFrom() {
			return this.#nodeFocusWasDroppedFrom;
		}
		static forgetDroppedFocus() {
			this.#nodeFocusWasDroppedFrom = null;
		}
	}
	class Entity extends main_core_events.EventEmitter {
		#itemsLoadingTokens = new Set();
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Entity');
			this.storyPoints = new StoryPointsStorage();
			this.items = new Map();
			this.groupMode = false;
			this.groupModeItems = new Map();
			this.setEntityParams(params);
			this.observerLoadItems = null;
			this.insertLoadedItemsBySort = false;
			this.node = null;
			this.listItems = null;
			this.listLoader = null;
			this.itemLoader = null;
			this.itemsLoaderNode = null;
			this.blank = null;
			this.dropzone = null;
			this.emptySearchStub = null;
			this.hadItems = false;
			this.focusMovedByFade = null;
			this.hideCont = false;
			DroppedFocusWatcher.startWatching();
		}
		setEntityParams(params) {
			this.setId(params.id);
			this.setViews(params.views);
			this.setNumberTasks(params.numberTasks);
			this.setStoryPoints(params.storyPoints);
			this.setShortView(params.isShortView);
			this.setMandatory(params.mandatoryExists);
			this.setExactSearchApplied(params.isExactSearchApplied);
			this.pageSize = parseInt(params.pageSize, 10);
			this.setPageNumberItems(params.pageNumberItems);
		}
		setListItems(entity) {
			this.listItems = new ListItems(entity);
			this.listItems.subscribe('a11yAnnounce', baseEvent => {
				this.emit('a11yAnnounce', baseEvent.getData());
			});
		}
		getListItems() {
			return this.listItems;
		}
		setShortView(value) {
			this.shortView = value === 'Y' ? 'Y' : 'N';
			this.getItems().forEach(item => {
				if (item.isParentTask() && item.isShownSubTasks()) {
					item.hideSubTasks();
				}
				item.setShortView(this.shortView);
			});
		}
		getShortView() {
			return this.shortView;
		}
		isShortView() {
			return this.shortView === 'Y';
		}
		setMandatory(value) {
			this.mandatoryExists = value === 'Y';
		}
		getNode() {
			return this.node;
		}
		setId(id) {
			this.id = main_core.Type.isInteger(id) ? parseInt(id, 10) : 0;
			if (this.listItems) {
				this.listItems.setEntityId(this.id);
			}
		}
		getId() {
			return this.id;
		}
		setViews(views) {
			this.views = main_core.Type.isPlainObject(views) ? views : {};
		}
		getViews() {
			return this.views;
		}
		getEntityType() {
			return 'entity';
		}
		isBacklog() {
			return this.getEntityType() === 'backlog';
		}
		isHideContent() {
			return this.hideCont;
		}
		isActive() {
			return false;
		}
		isCompleted() {
			return false;
		}
		getListItemsNode() {
			return this.listItems ? this.listItems.getListNode() : null;
		}
		isEmpty() {
			return this.items.size === 0;
		}
		getNumberItems() {
			return this.items.size;
		}
		getNumberRootItems() {
			return [...this.items.values()].filter(item => !item.isSubTask()).length;
		}
		getItems() {
			return this.items;
		}
		hasItem(item) {
			return this.items.has(item.getId());
		}
		getPageSize() {
			return this.pageSize;
		}
		getPageNumberItems() {
			return this.pageNumberItems;
		}
		setPageNumberItems(pageNumberItems) {
			if (main_core.Type.isInteger(pageNumberItems)) {
				pageNumberItems = parseInt(pageNumberItems, 10);
			}
			this.pageNumberItems = pageNumberItems ? pageNumberItems : 1;
		}
		incrementPageNumberItems() {
			this.pageNumberItems++;
		}
		decrementPageNumberItems() {
			this.pageNumberItems--;
		}
		rewindPageNumberItems(numberPages) {
			this.pageNumberItems = Math.max(0, this.pageNumberItems - numberPages);
		}
		setInsertLoadedItemsBySort(value) {
			this.insertLoadedItemsBySort = value;
		}
		shouldInsertLoadedItemsBySort() {
			return this.insertLoadedItemsBySort;
		}
		setItem(newItem) {
			newItem.setSubTasksToggleAllowed(!this.isCompleted());
			this.items.set(newItem.getId(), newItem);
			this.subscribeToItem(newItem);
			this.updateItemsMoveActivity();
			newItem.setEntityType(this.getEntityType());
			newItem.setShortView(this.getShortView());
			this.hideBlank();
			this.hideDropzone();
			this.hideEmptySearchStub();
			this.adjustListItemsWidth();
			this.hadItems = true;
		}
		setItemMoveActivity(item) {
			item.setMoveActivity(this.getNumberTasks() > 1);
		}
		updateItemsMoveActivity() {
			this.items.forEach(item => {
				this.setItemMoveActivity(item);
			});
		}
		removeItem(item) {
			this.removeItems([item]);
		}
		beforeRemoveItems(items) {
			// Subclasses can cancel work associated with the removed models.
		}
		removeItems(items, removeNodes = false) {
			const itemsToRemove = new Map();
			const rootsToRemove = [];
			const collect = item => {
				if (!this.items.has(item.getId()) || itemsToRemove.has(item.getId())) {
					return;
				}
				itemsToRemove.set(item.getId(), item);
				if (item.isParentTask()) {
					item.getSubTasks()?.getList().forEach(collect);
				}
			};
			items.forEach(item => {
				if (this.items.has(item.getId()) && !itemsToRemove.has(item.getId())) {
					rootsToRemove.push(item);
					collect(item);
				}
			});
			if (itemsToRemove.size === 0) {
				return 0;
			}
			this.beforeRemoveItems([...itemsToRemove.values()]);
			const removedRootCount = [...itemsToRemove.values()].filter(item => !item.isSubTask()).length;
			itemsToRemove.forEach(item => {
				this.items.delete(item.getId());
				item.unsubscribeAll();
			});
			if (removeNodes) {
				rootsToRemove.forEach(item => item.removeYourself());
				this.setNumberTasks(Math.max(0, this.numberTasks - removedRootCount));
			}
			this.items.forEach(item => this.setItemMoveActivity(item));
			this.pageNumberItems = 1;
			this.adjustListItemsWidth();
			return itemsToRemove.size;
		}
		appendItemToList(item) {
			main_core.Dom.insertBefore(item.render(), this.getListItemsNode().lastElementChild);
			this.adjustListItemsWidth();
		}
		appendItems(items) {
			if (items.length === 0) {
				return;
			}
			const fragment = document.createDocumentFragment();
			items.forEach(item => {
				item.setEntityType(this.getEntityType());
				item.setShortView(this.getShortView());
				fragment.append(item.render());
			});
			this.getListItemsNode().insertBefore(fragment, this.getListItemsNode().lastElementChild);
			items.forEach(item => {
				this.items.set(item.getId(), item);
				this.subscribeToItem(item);
			});
			this.updateItemsMoveActivity();
			this.hideBlank();
			this.hideDropzone();
			this.hideEmptySearchStub();
			this.adjustListItemsWidth();
		}
		insertItemToListBySort(item) {
			const itemId = parseInt(item.getId(), 10);
			const itemSort = item.getSort();
			const itemNodes = [...this.getListItemsNode().children].filter(node => node.matches('.tasks-scrum__item[data-sort]'));
			const bindNode = itemNodes.find(node => {
				const bindId = parseInt(node.dataset.id, 10);
				const bindSort = parseFloat(node.dataset.sort) || 0;
				return bindSort > itemSort || bindSort === itemSort && bindId < itemId;
			});
			if (bindNode) {
				main_core.Dom.insertBefore(item.render(), bindNode);
			} else if (this.getLoaderNode()) {
				main_core.Dom.insertBefore(item.render(), this.getLoaderNode());
			} else {
				main_core.Dom.append(item.render(), this.getListItemsNode());
			}
			this.adjustListItemsWidth();
		}
		isNodeCreated() {
			return !main_core.Type.isNull(this.node);
		}
		setNumberTasks(numberTasks) {
			this.numberTasks = main_core.Type.isInteger(numberTasks) ? parseInt(numberTasks, 10) : null;
			this.updateItemsMoveActivity();
		}
		getNumberTasks() {
			return main_core.Type.isInteger(this.numberTasks) ? this.numberTasks : this.getItems().size;
		}
		adjustNumberTasks(delta) {
			if (!main_core.Type.isInteger(delta)) {
				return;
			}
			this.setNumberTasks(Math.max(0, this.getNumberTasks() + delta));
		}
		setExactSearchApplied(value) {
			this.exactSearchApplied = value === 'Y';
		}
		isExactSearchApplied() {
			return this.exactSearchApplied;
		}
		onAfterAppend() {
			[...this.items.values()].map(item => {
				this.subscribeToItem(item);
				this.setItemMoveActivity(item);
			});
			this.setStats();
			if (!this.isCompleted()) {
				this.itemsLoaderNode = this.getNode().querySelector(LOADER_SELECTOR);
				if (this.getNumberRootItems() >= this.pageSize) {
					this.bindItemsLoader();
				}
			}
			this.adjustListItemsWidth();
			if (this.getListItems()) {
				this.getListItems().activateFocusZone();
			}
		}
		subscribeToItem(item) {
			if (!this.getListItemsNode()) {
				return;
			}
			item.setEntityType(this.getEntityType());
			item.subscribe('updateItem', baseEvent => {
				this.emit('updateItem', baseEvent.getData());
			});
			item.subscribe('showTask', baseEvent => {
				this.emit('showTask', baseEvent.getTarget());
			});
			item.subscribe('destroyActionPanel', baseEvent => {
				this.emit('destroyActionPanel', baseEvent.getTarget());
			});
			item.subscribe('changeTaskResponsible', baseEvent => {
				this.emit('changeTaskResponsible', baseEvent.getTarget());
			});
			item.subscribe('onShowResponsibleDialog', baseEvent => {
				this.emit('onShowResponsibleDialog', baseEvent.getData());
			});
			item.subscribe('filterByEpic', baseEvent => {
				this.emit('filterByEpic', baseEvent.getData());
			});
			item.subscribe('filterByTag', baseEvent => {
				this.emit('filterByTag', baseEvent.getData());
			});
			item.subscribe('toggleActionPanel', baseEvent => {
				this.emit('toggleActionPanel', baseEvent.getTarget());
			});
			item.subscribe('showLinked', baseEvent => {
				this.emit('showLinked', baseEvent.getTarget());
			});
		}
		getItemByItemId(itemId) {
			return this.items.get(main_core.Type.isInteger(itemId) ? parseInt(itemId, 10) : itemId);
		}
		getItemBySourceId(sourceId) {
			return [...this.items.values()].find(item => item.getSourceId() === sourceId);
		}
		getItemsByParentTaskId(parentTaskId) {
			const items = new Map();
			[...this.items.values()].map(item => {
				if (item.getParentTaskId() === parentTaskId) {
					items.set(item.getId(), item);
				}
			});
			return items;
		}
		setStoryPoints(storyPoints) {
			this.storyPoints.setPoints(storyPoints);
			this.setStats();
		}
		getStoryPoints() {
			return this.storyPoints;
		}
		isFirstItem(item) {
			const listItemsNode = this.getListItemsNode();
			const itemNode = item.getNode();
			const firstElementChild = listItemsNode.firstElementChild;
			return firstElementChild.isEqualNode(itemNode);
		}
		isLastItem(item) {
			const listItemsNode = this.getListItemsNode();
			const itemNode = item.getNode();
			const loaderNode = this.getLoaderNode();
			let lastItemNode = listItemsNode.lastElementChild;
			while (lastItemNode && (lastItemNode === loaderNode || main_core.Dom.hasClass(lastItemNode, 'tasks-scrum__item-sub-tasks'))) {
				lastItemNode = lastItemNode.previousElementSibling;
			}
			return lastItemNode === itemNode;
		}
		getFirstItemNode(input) {
			const listItemsNode = this.getListItemsNode();
			const fistNode = listItemsNode.firstElementChild;
			if (input && fistNode.isEqualNode(input.getNode())) {
				return fistNode.nextElementSibling;
			} else {
				return fistNode;
			}
		}
		getLoaderNode() {
			return this.itemsLoaderNode ? this.itemsLoaderNode : null;
		}
		getFocusFallbackNode() {
			return this.getNode();
		}
		focusProgrammatically(node) {
			DroppedFocusWatcher.forgetDroppedFocus();
			main_core.Dom.attr(node, 'tabindex', '-1');
			main_core.Event.bindOnce(node, 'blur', () => main_core.Dom.attr(node, 'tabindex', null));
			node.focus();
		}
		hasFocusInside(node) {
			return Boolean(this.#getFocusedNodeInside(node));
		}
		#getFocusedNodeInside(node) {
			if (!node) {
				return null;
			}
			const activeElement = document.activeElement;
			if (main_core.Type.isElementNode(activeElement) && node.contains(activeElement)) {
				return activeElement;
			}
			if (!this.#isFocusLostOutOf(node)) {
				return null;
			}
			const droppedNode = DroppedFocusWatcher.getNodeFocusWasDroppedFrom();
			return droppedNode?.isConnected && node.contains(droppedNode) ? droppedNode : null;
		}
		#isFocusLostOutOf(node) {
			const activeElement = document.activeElement;
			if (!main_core.Type.isElementNode(activeElement) || activeElement === document.body) {
				return true;
			}
			return activeElement.contains(node);
		}
		moveFocusOutOf(node, excludedCards = []) {
			const focusedNode = this.#getFocusedNodeInside(node);
			if (!focusedNode) {
				return;
			}
			const focusedCard = focusedNode.closest(CARD_SELECTOR);
			if (focusedCard && node.contains(focusedCard)) {
				const siblingCard = this.#findReachableSiblingCard(focusedCard, node, excludedCards);
				if (siblingCard) {
					DroppedFocusWatcher.forgetDroppedFocus();
					siblingCard.focus();
					return;
				}
			}
			const fallbackNode = this.getFocusFallbackNode();
			if (fallbackNode) {
				this.focusProgrammatically(fallbackNode);
			}
		}
		#findReachableSiblingCard(card, leavingNode, excludedCards) {
			const cards = this.#getListCards();
			const cardIndex = cards.indexOf(card);
			if (cardIndex === -1) {
				return null;
			}
			const isReachable = candidate => {
				return !leavingNode.contains(candidate) && !excludedCards.includes(candidate) && !candidate.closest(INERT_SELECTOR) && candidate.getClientRects().length > 0;
			};
			const nextCard = cards.slice(cardIndex + 1).find(isReachable);
			return nextCard || cards.slice(0, cardIndex).reverse().find(isReachable) || null;
		}
		#getListCards() {
			const listItemsNode = this.getListItemsNode();
			return listItemsNode ? [...listItemsNode.querySelectorAll(CARD_SELECTOR)] : [];
		}
		#getFadedCards() {
			return this.#getListCards().filter(card => {
				return !card.matches(LINKED_MODE_SELECTOR) && !card.matches(CURRENT_LINKED_MODE_SELECTOR) && !card.closest(`${LINKED_MODE_SELECTOR} + ${SUB_TASKS_SELECTOR}`);
			});
		}
		#findLoaderNode() {
			const listItemsNode = this.getListItemsNode();
			return listItemsNode ? listItemsNode.querySelector(LOADER_SELECTOR) : null;
		}
		fadeOut() {
			main_core.Dom.addClass(this.getListItemsNode(), 'tasks-scrum__entity-items-faded');
			const fadedCards = this.#getFadedCards();
			const focusedCard = fadedCards.find(card => this.hasFocusInside(card));
			if (focusedCard) {
				const nodeBeforeMove = this.#getFocusedNodeInside(focusedCard);
				this.moveFocusOutOf(focusedCard, fadedCards);
				this.#rememberFocusMovedByFade(nodeBeforeMove);
			}
			this.#getListCards().forEach(card => {
				main_core.Dom.attr(card, 'inert', fadedCards.includes(card) ? '' : null);
			});
			this.getListItems()?.refreshFocusZone();
		}
		fadeIn() {
			main_core.Dom.removeClass(this.getListItemsNode(), 'tasks-scrum__entity-items-faded');
			this.#getListCards().forEach(card => main_core.Dom.attr(card, 'inert', null));
			this.getListItems()?.refreshFocusZone();
			this.#restoreFocusMovedByFade();
		}
		#rememberFocusMovedByFade(nodeBeforeMove) {
			if (document.activeElement === nodeBeforeMove) {
				return;
			}
			this.focusMovedByFade = {
				from: nodeBeforeMove,
				to: document.activeElement
			};
		}
		#restoreFocusMovedByFade() {
			const movedFocus = this.focusMovedByFade;
			this.focusMovedByFade = null;
			if (!movedFocus || document.activeElement !== movedFocus.to) {
				return;
			}
			if (!movedFocus.from.closest(INERT_SELECTOR) && movedFocus.from.getClientRects().length > 0) {
				movedFocus.from.focus();
			}
		}
		activateGroupMode() {
			this.groupMode = true;
			this.getItems().forEach(item => {
				item.activateGroupMode();
			});
			this.getListItems()?.refreshFocusZone();
		}
		deactivateGroupMode() {
			this.groupMode = false;
			this.getItems().forEach(item => {
				item.deactivateGroupMode();
			});
			this.groupModeItems.forEach(item => {
				item.removeItemFromGroupMode();
			});
			this.groupModeItems.clear();
			this.getListItems()?.refreshFocusZone();
			this.emit('deactivateGroupMode');
		}
		isGroupMode() {
			return this.groupMode;
		}
		addItemToGroupMode(item) {
			this.groupModeItems.set(item.getId(), item);
			item.addItemToGroupMode();
		}
		removeItemFromGroupMode(item) {
			this.groupModeItems.delete(item.getId());
			item.removeItemFromGroupMode();
		}
		hasItemInGroupMode(item) {
			return this.groupModeItems.has(item.getId());
		}
		getGroupModeItems() {
			return this.groupModeItems;
		}
		bindItemsLoader() {
			if (!this.itemsLoaderNode) {
				return;
			}
			this.waitingLoadItems = true;
			main_core.Dom.addClass(this.itemsLoaderNode, '--waiting');
			this.showItemsLoader();
			if (main_core.Type.isUndefined(IntersectionObserver)) {
				return;
			}
			if (this.observerLoadItems) {
				this.observerLoadItems.disconnect();
			}
			this.observerLoadItems = new IntersectionObserver(entries => {
				if (entries[0].isIntersecting === true) {
					if (!this.isActiveLoadItems()) {
						this.emit('loadItems');
					}
				}
			}, {
				threshold: [0]
			});
			this.observerLoadItems.observe(this.itemsLoaderNode);
		}
		unbindItemsLoader() {
			this.waitingLoadItems = false;
			if (this.observerLoadItems) {
				this.observerLoadItems.disconnect();
			}
			if (this.itemsLoaderNode) {
				this.hideItemsLoader();
				main_core.Dom.removeClass(this.itemsLoaderNode, '--waiting');
			}
		}
		isWaitingLoadItems() {
			return this.waitingLoadItems;
		}
		setActiveLoadItems(value) {
			this.activeLoadItems = Boolean(value);
		}
		isActiveLoadItems() {
			return this.activeLoadItems === true;
		}
		showListLoader() {
			if (this.listLoader) {
				this.listLoader.destroy();
			}
			const targetNode = this.getNode();
			const position = main_core.Dom.getPosition(targetNode);
			const offset = this.isBacklog() ? {
				top: `${position.top + (position.height / 2 - 55)}px`,
				left: `${position.left + (position.width / 2 - 55)}px`
			} : {
				top: `${position.top}px`,
				left: `${position.width / 2 - 55}px`
			};
			this.listLoader = new main_loader.Loader({
				target: targetNode,
				mode: 'custom',
				offset: offset
			});
			this.listLoader.show();
			return this.listLoader;
		}
		hideListLoader() {
			if (this.listLoader) {
				this.listLoader.hide();
			}
		}
		showItemsLoader() {
			if (this.#itemsLoadingTokens.size === 0 || !this.itemsLoaderNode?.isConnected || !this.getNode()?.contains(this.itemsLoaderNode) || this.isHideContent() || this.isCompleted()) {
				return null;
			}
			const listPosition = main_core.Dom.getPosition(this.itemsLoaderNode);
			if (this.itemLoader) {
				this.itemLoader.destroy();
			}
			this.itemLoader = new main_loader.Loader({
				target: this.itemsLoaderNode,
				size: 60,
				mode: 'inline',
				offset: {
					top: '7px',
					left: `${listPosition.width / 2 - 45}px`
				}
			});
			if (this.getNumberRootItems() >= this.pageSize) {
				this.itemLoader.show();
			}
			return this.itemLoader;
		}
		beginItemsLoading() {
			const token = {};
			this.#itemsLoadingTokens.add(token);
			this.showItemsLoader();
			return token;
		}
		finishItemsLoading(token) {
			if (this.#itemsLoadingTokens.delete(token) && this.#itemsLoadingTokens.size === 0) {
				this.hideItemsLoader();
			}
		}
		resetItemsLoading() {
			this.#itemsLoadingTokens.clear();
			this.hideItemsLoader();
		}
		hideItemsLoader() {
			if (this.itemLoader) {
				this.itemLoader.hide();
			}
		}
		setStats() {}
		showBlank() {
			if (this.blank) {
				main_core.Dom.addClass(this.blank.getNode(), '--open');
			}
			this.#announceEmptyBacklog();
		}
		#announceEmptyBacklog() {
			if (!this.isBacklog() || !this.hadItems) {
				return;
			}
			this.hadItems = false;
			this.emit('a11yAnnounce', {
				message: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_BACKLOG_EMPTY_ANNOUNCE'),
				politeness: 'polite'
			});
		}
		hideBlank() {
			if (this.blank) {
				main_core.Dom.removeClass(this.blank.getNode(), '--open');
			}
		}
		showDropzone() {
			if (this.dropzone) {
				main_core.Dom.addClass(this.dropzone.getNode(), '--open');
			}
			this.#announceEmptyBacklog();
		}
		hideDropzone() {
			if (this.dropzone) {
				main_core.Dom.removeClass(this.dropzone.getNode(), '--open');
			}
		}
		showEmptySearchStub() {
			const emptySearchStubNode = this.emptySearchStub?.getNode();
			if (!emptySearchStubNode) {
				return;
			}
			main_core.Dom.addClass(emptySearchStubNode, '--open');
			this.#addEmptySearchStubDescription();
		}
		hideEmptySearchStub() {
			if (!this.emptySearchStub) {
				return;
			}
			const emptySearchStubNode = this.emptySearchStub.getNode();
			if (emptySearchStubNode) {
				main_core.Dom.removeClass(emptySearchStubNode, '--open');
			}
			this.#removeEmptySearchStubDescription();
		}
		#addEmptySearchStubDescription() {
			const listNode = this.getListItemsNode();
			if (!listNode) {
				return;
			}
			const descriptionId = this.emptySearchStub.getId();
			const descriptionIds = this.#getDescriptionIds(listNode);
			if (!descriptionIds.includes(descriptionId)) {
				descriptionIds.push(descriptionId);
			}
			main_core.Dom.attr(listNode, 'aria-describedby', descriptionIds.join(' '));
		}
		#removeEmptySearchStubDescription() {
			const listNode = this.getListItemsNode();
			if (!listNode) {
				return;
			}
			const descriptionId = this.emptySearchStub.getId();
			const descriptionIds = this.#getDescriptionIds(listNode).filter(id => id !== descriptionId);
			if (descriptionIds.length === 0) {
				listNode.removeAttribute('aria-describedby');
				return;
			}
			main_core.Dom.attr(listNode, 'aria-describedby', descriptionIds.join(' '));
		}
		#getDescriptionIds(node) {
			return (node.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id.length > 0);
		}
		getDropzone() {
			return this.dropzone ? this.dropzone.getNode() : null;
		}
		appendNodeAfterItem(newItemNode, bindItemNode) {
			if (bindItemNode.nextElementSibling) {
				main_core.Dom.insertBefore(newItemNode, bindItemNode.nextElementSibling);
			} else {
				const loaderNode = this.#findLoaderNode();
				if (loaderNode) {
					main_core.Dom.insertBefore(newItemNode, loaderNode);
				} else {
					main_core.Dom.append(newItemNode, this.getListItemsNode());
				}
			}
		}
		adjustListItemsWidth() {
			if (main_core.Type.isNull(this.getListItemsNode())) {
				return;
			}
			const hasListItemsScroll = this.getListItemsNode().scrollHeight > this.getListItemsNode().clientHeight;
			if (hasListItemsScroll) {
				this.getListItems().addScrollbar();
			} else {
				this.getListItems().removeScrollbar();
			}
		}
	}

	let Header$1 = class Header extends main_core_events.EventEmitter {
		constructor(backlog) {
			super(backlog);
			this.setEventNamespace('BX.Tasks.Scrum.BacklogHeader');
			this.backlog = backlog;
			this.epicButtonLocked = false;
			this.taskButtonLocked = false;
			this.node = null;
			this.epicButton = null;
			this.taskButton = null;
		}
		render() {
			const uiEpicClasses = 'ui-btn ui-btn-sm ui-btn-light-border ui-btn-themes ui-btn-round ui-btn-no-caps';
			const uiTaskClasses = 'ui-btn ui-btn-sm ui-btn-success ui-btn-round ui-btn-no-caps ';
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content-header">

				<div class="tasks-scrum__name-container">
					<div class="tasks-scrum__title" role="heading" aria-level="2">
						${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_TITLE')}
					</div>
					${this.renderTaskCounterLabel(this.backlog.getNumberTasks())}
				</div>

				<button class="tasks-scrum__backlog-btn ${uiEpicClasses} ui-btn-icon-add">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_HEADER_EPIC')}
				</button>
				<button class="tasks-scrum__backlog-btn ${uiTaskClasses} ui-btn-icon-add">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_HEADER_TASK')}
				</button>

			</div>
		`;
			const buttons = this.node.querySelectorAll('button');
			this.epicButton = buttons.item(0);
			this.taskButton = buttons.item(1);
			main_core.Event.bind(buttons.item(0), 'click', this.onEpicClick.bind(this));
			main_core.Event.bind(buttons.item(1), 'click', this.onTaskClick.bind(this));
			return this.node;
		}
		updateTaskCounter(value) {
			main_core.Dom.replace(this.node.querySelector('.tasks-scrum__backlog-tasks'), this.renderTaskCounterLabel(value));
		}
		renderTaskCounterLabel(value) {
			return main_core.Tag.render`
			<div class="tasks-scrum__backlog-tasks">
				${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_HEADER_TASK_COUNTER').replace('#value#', value)}
			</div>
		`;
		}
		unLockEpicButton() {
			this.epicButtonLocked = false;
			main_core.Dom.removeClass(this.epicButton, 'ui-btn-wait');
			main_core.Dom.attr(this.epicButton, 'aria-disabled', null);
		}
		lockEpicButton() {
			this.epicButtonLocked = true;
			main_core.Dom.addClass(this.epicButton, 'ui-btn-wait');
			main_core.Dom.attr(this.epicButton, 'aria-disabled', 'true');
		}
		unLockTaskButton() {
			this.taskButtonLocked = false;
			main_core.Dom.removeClass(this.taskButton, 'ui-btn-wait');
			main_core.Dom.attr(this.taskButton, 'aria-disabled', null);
		}
		lockTaskButton() {
			this.taskButtonLocked = true;
			main_core.Dom.addClass(this.taskButton, 'ui-btn-wait');
			main_core.Dom.attr(this.taskButton, 'aria-disabled', 'true');
		}
		onEpicClick() {
			if (this.epicButtonLocked) {
				return;
			}
			this.lockEpicButton();
			this.emit('epicClick');
		}
		onTaskClick() {
			if (this.taskButtonLocked) {
				return;
			}
			this.lockTaskButton();
			this.emit('taskClick');
		}
	};

	class Blank {
		constructor(entity) {
			this.entity = entity;
			this.node = null;
		}
		render() {
			if (this.entity.isBacklog()) {
				return this.renderBacklog();
			} else if (this.entity.isCompleted()) {
				return this.renderCompletedSprint();
			}
		}
		renderBacklog() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__backlog-empty" role="note">
				<div class="tasks-scrum__visually-hidden" role="heading" aria-level="3">
					${main_core.Loc.getMessage('TASKS_SCRUM_A11Y_BACKLOG_BLANK_HEADING')}
				</div>
				<div class="tasks-scrum__backlog-empty--icon"></div>
				<div class="tasks-scrum__backlog-empty--title">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_BLANK_1')}
				</div>
				<div class="tasks-scrum__backlog-empty--subtitle">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_BLANK_2')}
				</div>
				<div class="tasks-scrum__backlog-empty--text">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_BLANK_3')}
				</div>
				<div class="tasks-scrum__backlog-empty--text">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_BLANK_4')}
				</div>
			</div>
		`;
			return this.node;
		}
		renderCompletedSprint() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__sprints--completed-empty" role="note">
				${main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINT_EMPTY')}
			</div>
		`;
			return this.node;
		}
		getNode() {
			return this.node;
		}
		removeNode() {
			main_core.Dom.remove(this.node);
			this.node = null;
		}
	}

	class Dropzone extends main_core_events.EventEmitter {
		constructor(entity) {
			super(entity);
			this.setEventNamespace('BX.Tasks.Scrum.Dropzone');
			this.entity = entity;
			this.mandatoryExists = false;
			this.node = null;
		}
		render() {
			if (this.entity.isBacklog()) {
				return this.renderBacklog();
			} else {
				return this.renderSprint();
			}
		}
		getNode() {
			return this.node;
		}
		removeNode() {
			main_core.Dom.remove(this.node);
			this.node = null;
		}
		renderBacklog() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content-empty --empty-backlog" data-entity-id="${this.entity.getId()}">
				<button type="button" class="tasks-scrum__content-empty--btn-backlog" data-testid="tasks-scrum-backlog-dropzone-btn">
					${main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_DROPZONE_1')}
				</button>
			</div>
		`;
			main_core.Event.bind(this.node, 'click', () => this.emit('createTask'));
			return this.node;
		}
		renderSprint() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content-empty" data-entity-id="${this.entity.getId()}">
				<div class="tasks-scrum__content-empty--title">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_BLANK_1')}
				</div>
				${this.renderSprintEmptyText()}
			</div>
		`;
			if (!this.mandatoryExists) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__content-empty--btn-create'), 'click', () => this.emit('createTask'));
			}
			return this.node;
		}
		renderSprintEmptyText() {
			if (this.mandatoryExists) {
				return main_core.Tag.render`
				<div class="tasks-scrum__content-empty--text">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_BLANK_4')}
				</div>
			`;
			} else {
				return main_core.Tag.render`
				<div class="tasks-scrum__content-empty--text">
					<button type="button" class="tasks-scrum__content-empty--btn-create" data-testid="tasks-scrum-sprint-create-task-btn">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_BLANK_2')}
					</button> ${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_BLANK_3')}
				</div>
			`;
			}
		}
		setMandatory() {
			this.mandatoryExists = true;
		}
	}

	class EmptySearchStub {
		constructor(entity) {
			this.entity = entity;
			this.id = `tasks-scrum-empty-search-stub-${entity.getEntityType()}-${entity.getId()}`;
			this.node = null;
		}
		render() {
			this.node = main_core.Tag.render`
			<div id="${this.getId()}" class="tasks-scrum__content-empty --no-results">
				${this.getStubText()}
			</div>
		`;
			return this.node;
		}
		getNode() {
			return this.node;
		}
		getId() {
			return this.id;
		}
		getStubText() {
			if (this.entity.isBacklog()) {
				return main_core.Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_BACKLOG');
			} else {
				return main_core.Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_SPRINT');
			}
		}
	}

	class Backlog extends Entity {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Backlog');
			this.setBacklogParams(params);
			this.header = null;
		}
		setBacklogParams(params) {
			params.items.forEach(itemData => {
				const item = Item.buildItem(itemData);
				item.setShortView(this.getShortView());
				this.items.set(item.getId(), item);
			});
			if (this.items.size > 0) {
				this.hadItems = true;
			}
		}
		static buildBacklog(backlogData) {
			const backlog = new Backlog(backlogData);
			backlog.setHeader(backlog);
			backlog.setBlank(backlog);
			backlog.setDropzone(backlog);
			backlog.setEmptySearchStub(backlog);
			backlog.setListItems(backlog);
			return backlog;
		}
		setHeader(backlog) {
			this.header = new Header$1(backlog);
			this.header.subscribe('epicClick', baseEvent => {
				this.emit('openAddEpicForm', baseEvent.getTarget());
			});
			this.header.subscribe('taskClick', baseEvent => {
				if (this.mandatoryExists) {
					this.emit('openAddTaskForm', baseEvent.getTarget());
				} else {
					this.emit('showInput', baseEvent.getTarget());
				}
			});
		}
		setBlank(backlog) {
			this.blank = new Blank(backlog);
		}
		setDropzone(backlog) {
			this.dropzone = new Dropzone(backlog);
			this.dropzone.subscribe('createTask', () => {
				if (this.mandatoryExists) {
					this.emit('openAddTaskForm');
				} else {
					this.emit('showInput');
				}
			});
		}
		setEmptySearchStub(backlog) {
			this.emptySearchStub = new EmptySearchStub(backlog);
		}
		setNumberTasks(numberTasks) {
			super.setNumberTasks(numberTasks);
			if (this.header) {
				this.header.updateTaskCounter(this.getNumberTasks());
			}
		}
		getEntityType() {
			return 'backlog';
		}
		isDisabled() {
			return false;
		}
		render() {
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__backlog"
				role="region"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_TITLE'))}"
			>
				<div class="tasks-scrum__content --with-header --open">
					${this.header ? this.header.render() : ''}
					${this.blank ? this.blank.render() : ''}
					${this.dropzone ? this.dropzone.render() : ''}
					${this.emptySearchStub ? this.emptySearchStub.render() : ''}
					${this.listItems ? this.listItems.render() : ''}
				</div>
			</div>
		`;
			main_core.Event.bind(this.node.querySelector('.tasks-scrum__content-items'), 'scroll', this.onItemsScroll.bind(this));
			return this.node;
		}
		setItem(newItem) {
			super.setItem(newItem);
			if (newItem.getNode()) {
				main_core.Dom.addClass(newItem.getNode(), '--item-backlog');
			}
		}
		removeItems(items, removeNodes = false) {
			const removedCount = super.removeItems(items, removeNodes);
			if (this.isEmpty()) {
				this.emit('showBlank');
			}
			return removedCount;
		}
		onAfterAppend() {
			super.onAfterAppend();
			if (this.isEmpty()) {
				this.emit('showBlank');
			}
		}
		onItemsScroll() {
			this.emit('itemsScroll');
		}
	}

	class AnnouncementQueue {
		constructor(announce) {
			this.announce = announce;
			this.pendingTexts = new Map();
			this.isFlushScheduled = false;
		}
		enqueue(text, entity, category) {
			if (!this.pendingTexts.has(entity)) {
				this.pendingTexts.set(entity, new Map());
			}
			this.pendingTexts.get(entity).set(category, text);
			if (this.isFlushScheduled) {
				return;
			}
			this.isFlushScheduled = true;
			void Promise.resolve().then(() => this.#flush());
		}
		#flush() {
			this.isFlushScheduled = false;
			const entities = [...this.pendingTexts.entries()];
			this.pendingTexts.clear();
			entities.forEach(([entity, textsByCategory]) => {
				this.announce([...textsByCategory.values()], entity);
			});
		}
	}

	const AnnouncementCategory = {
		stats: 'stats',
		counters: 'counters'
	};
	const announcementQueue = new AnnouncementQueue((texts, sprint) => {
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STATS_UPDATED', {
			'#name#': sprint.getName(),
			'#stats#': texts.join(', ')
		}), 'polite');
	});

	/**
	 * Every caller reports a success so far: the assertive branch waits for the sprint save result,
	 * which only the sprint list can emit (the header never sees the response).
	 */
	function announceResult(phraseCode, isSuccess) {
		const phrase = main_core.Loc.getMessage(phraseCode);
		if (phrase) {
			ui_a11y.LiveAnnouncer.announce(phrase, 'polite' );
		}
	}

	/**
	 * Sprint data arrives in bursts: a push update, a counter recalculation and a local edit can land
	 * within the same frame, while the live region plays queued messages one by one for seconds each.
	 * Only the last state of every category is kept, so the region is never held busy with intermediate
	 * values the user can no longer act on. Categories of the same sprint are independent sources and
	 * never evict each other: they are merged into a single message that names the sprint once.
	 */
	function announceUpdate(text, sprint, category) {
		announcementQueue.enqueue(text, sprint, category);
	}

	class Culture {
		static #instance;
		static getInstance() {
			if (!Culture.#instance) {
				Culture.#instance = new Culture();
			}
			return Culture.#instance;
		}
		setData(data) {
			this.data = data;
		}
		getDayMonthFormat() {
			return this.data.dayMonthFormat;
		}
		getLongDateFormat() {
			return this.data.longDateFormat;
		}
		getShortTimeFormat() {
			return this.data.shortTimeFormat;
		}
	}

	const START_LABEL_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_START_BUTTON';
	const END_LABEL_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_END_BUTTON';
	const START_CHANGED_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_START_CHANGED';
	const END_CHANGED_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_END_CHANGED';
	const START_TEST_ID = 'scrum-sprint-header-date-start';
	const END_TEST_ID = 'scrum-sprint-header-date-end';

	// The calendar is a page-wide singleton reusing a single popup, so the expanded anchor and the
	// subscription to its closing are shared by every sprint header rendered on the screen.
	let expandedAnchor = null;
	let isCalendarCloseBound = false;
	function setAnchorExpanded(anchor, isExpanded) {
		if (anchor) {
			main_core.Dom.attr(anchor, 'aria-expanded', isExpanded ? 'true' : 'false');
		}
	}
	function collapseAnchor() {
		setAnchorExpanded(expandedAnchor, false);
		expandedAnchor = null;
	}
	function expandAnchor(anchor) {
		collapseAnchor();
		expandedAnchor = anchor;
		setAnchorExpanded(anchor, true);
	}
	function bindCalendarClose(calendar) {
		if (isCalendarCloseBound || !calendar || !calendar.popup) {
			return;
		}
		isCalendarCloseBound = true;
		calendar.popup.subscribe('onClose', collapseAnchor);
	}
	function getAnchorLabel(labelPhrase, formattedDate) {
		return main_core.Loc.getMessage(labelPhrase, {
			'#date#': formattedDate
		});
	}
	function renderAnchor(modifierClass, testId, labelPhrase, formattedDate, isEditable) {
		if (!isEditable) {
			return main_core.Tag.render`
			<span class="tasks-scrum__sprint--date-value ${modifierClass}" data-testid="${testId}">
				${main_core.Text.encode(formattedDate)}
			</span>
		`;
		}
		return main_core.Tag.render`
		<button
			type="button"
			class="tasks-scrum__sprint--date ${modifierClass}"
			aria-haspopup="dialog"
			aria-expanded="false"
			aria-label="${main_core.Text.encode(getAnchorLabel(labelPhrase, formattedDate))}"
			data-testid="${testId}"
		>${main_core.Text.encode(formattedDate)}</button>
	`;
	}
	let Date$1 = class Date extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Date');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			if (this.sprint.isActive() || this.sprint.isCompleted()) {
				return '';
			}
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__sprint--date-container" data-testid="scrum-sprint-header-date">
				${renderAnchor('--start', START_TEST_ID, START_LABEL_PHRASE, Date.getFormattedDateStart(this.sprint), this.sprint.canManage())}
				<div class="tasks-scrum__sprint--date-separator"> - </div>
				${renderAnchor('--end', END_TEST_ID, END_LABEL_PHRASE, Date.getFormattedDateEnd(this.sprint), this.sprint.canManage())}
				<input
					type="hidden"
					name="dateStart"
					value="${main_core.Text.encode(this.sprint.getDateStartFormatted())}"
					data-testid="${START_TEST_ID}-input"
				>
				<input
					type="hidden"
					name="dateEnd"
					value="${main_core.Text.encode(this.sprint.getDateEndFormatted())}"
					data-testid="${END_TEST_ID}-input"
				>
			</div>
		`;
			this.bindEvents();
			return this.node;
		}
		getNode() {
			return this.node;
		}
		bindEvents() {
			if (!this.sprint.canManage() || this.sprint.isActive() || this.sprint.isCompleted()) {
				return;
			}
			const parentPopup = this.node.closest('.popup-window');
			const customBlur = () => {
				BX.calendar.get().popup.close();
			};
			const showCalendar = (node, field) => {
				expandAnchor(node);

				// The calendar blurs its anchor synchronously, so the focus is taken back right after.
				const wasAnchorFocused = document.activeElement === node;

				/* eslint-disable */
				const calendar = BX.calendar({
					node: node,
					field: field,
					bTime: false,
					bHideTime: false
				});
				/* eslint-enable */

				if (wasAnchorFocused) {
					node.focus();
				}
				bindCalendarClose(calendar);
				if (parentPopup) {
					main_core.Event.bindOnce(parentPopup, 'click', customBlur);
				}
			};
			const updateDateNode = (node, labelPhrase, value) => {
				/* eslint-disable */
				const formattedDate = BX.date.format(Culture.getInstance().getDayMonthFormat(), Math.floor(BX.parseDate(value).getTime() / 1000));
				/* eslint-enable */

				node.textContent = formattedDate;
				main_core.Dom.attr(node, 'aria-label', getAnchorLabel(labelPhrase, formattedDate));
			};
			const sendRequest = data => {
				this.emit('changeSprintDeadline', data);
			};
			const dateStartNode = this.node.querySelector('.--start');
			const dateEndNode = this.node.querySelector('.--end');
			const dateStartInput = this.node.querySelector('input[name="dateStart"]');
			const dateEndInput = this.node.querySelector('input[name="dateEnd"]');
			main_core.Event.bind(this.node, 'click', event => {
				const target = event.target;
				if (target.classList.contains('--start')) {
					showCalendar(target, dateStartInput);
				} else if (target.classList.contains('--end')) {
					showCalendar(target, dateEndInput);
				}
				event.stopPropagation();
			});
			main_core.Event.bind(dateStartInput, 'change', event => {
				const value = event.target.value;
				updateDateNode(dateStartNode, START_LABEL_PHRASE, value);
				sendRequest({
					sprintId: this.sprint.getId(),
					dateStart: Math.floor(BX.parseDate(value).getTime() / 1000)
				});
				announceResult(START_CHANGED_PHRASE);
				if (parentPopup) {
					main_core.Event.unbind(parentPopup, 'click', customBlur);
				}
			});
			main_core.Event.bind(dateEndInput, 'change', event => {
				const value = event.target.value;
				updateDateNode(dateEndNode, END_LABEL_PHRASE, value);
				sendRequest({
					sprintId: this.sprint.getId(),
					dateEnd: Math.floor(BX.parseDate(value).getTime() / 1000)
				});
				announceResult(END_CHANGED_PHRASE);
				if (parentPopup) {
					main_core.Event.unbind(parentPopup, 'click', customBlur);
				}
			});
		}
		getWeeks() {
			const weekCount = parseInt(this.sprint.getDefaultSprintDuration(), 10) / 604800;
			if (weekCount > 5) {
				return weekCount + ' ' + main_core.Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_3');
			} else if (weekCount === 1) {
				return weekCount + ' ' + main_core.Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_1');
			} else {
				return weekCount + ' ' + main_core.Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_2');
			}
		}
		static getFormattedDateStart(sprint) {
			/* eslint-disable */
			return BX.date.format(Culture.getInstance().getDayMonthFormat(), sprint.getDateStart(), null, true);
			/* eslint-enable */
		}
		static getFormattedTitleDatePeriod(sprint) {
			return Date.getFormattedDateStart(sprint) + ' - ' + Date.getFormattedDateEnd(sprint);
		}
		static getFormattedDateEnd(sprint) {
			/* eslint-disable */
			return BX.date.format(Culture.getInstance().getDayMonthFormat(), sprint.getDateEnd(), null, true);
			/* eslint-enable */
		}
	};

	class StatsCalculator {
		calculatePercentage(first, second) {
			if (first === 0) {
				return 0;
			}
			if (first === '') {
				return 100;
			}
			const result = Math.round(second * 100 / first);
			return isNaN(result) ? 0 : result;
		}
	}

	let Stats$1 = class Stats extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Stats');
			this.setSprintData(sprint);
			this.statsCalculator = new StatsCalculator();
			this.node = null;
			this.kanbanMode = false;
		}
		setKanbanStyle() {
			this.kanbanMode = true;
		}
		isKanbanMode() {
			return this.kanbanMode;
		}
		render() {
			this.node = main_core.Tag.render`<div></div>`;
			return this.node;
		}
		setSprintData(sprint) {
			this.sprint = sprint;
			this.setStoryPoints(sprint.getStoryPoints().getPoints());
			this.setCompletedStoryPoints(sprint.getCompletedStoryPoints().getPoints());
			this.setUncompletedStoryPoints(sprint.getUncompletedStoryPoints().getPoints());
			this.setEndDate(sprint.getDateEnd());
			this.weekendDaysTime = sprint.getWeekendDaysTime();
			if (this.node) {
				main_core.Dom.replace(this.node, this.render());
			}
		}
		setStoryPoints(storyPoints) {
			if (main_core.Type.isUndefined(storyPoints) || isNaN(parseFloat(storyPoints))) {
				this.storyPoints = 0;
			} else {
				this.storyPoints = parseFloat(storyPoints);
			}
		}
		getStoryPoints() {
			return this.storyPoints;
		}
		setCompletedStoryPoints(storyPoints) {
			if (main_core.Type.isUndefined(storyPoints) || isNaN(parseFloat(storyPoints))) {
				this.completedStoryPoints = 0;
			} else {
				this.completedStoryPoints = parseFloat(storyPoints);
			}
		}
		getCompletedStoryPoints() {
			return this.completedStoryPoints;
		}
		setUncompletedStoryPoints(storyPoints) {
			if (main_core.Type.isUndefined(storyPoints) || isNaN(parseFloat(storyPoints))) {
				this.uncompletedStoryPoints = 0;
			} else {
				this.uncompletedStoryPoints = parseFloat(storyPoints);
			}
		}
		getUncompletedStoryPoints() {
			return this.completedStoryPoints;
		}
		setEndDate(endDate) {
			if (main_core.Type.isUndefined(endDate) || isNaN(parseInt(endDate, 10))) {
				this.endDate = Date.now() / 1000;
			} else {
				this.endDate = parseInt(endDate, 10);
			}
		}
		getEndDate() {
			return this.endDate;
		}
	};

	const hint = ui_hint.Hint.createInstance({
		popupParameters: {
			closeByEsc: true,
			role: 'tooltip'
		}
	});
	function initMouseHint(node) {
		hint.initOwnerDocument(node);
		hint.initNode(node);
	}

	class CompletedStats extends Stats$1 {
		render() {
			const percentage = this.statsCalculator.calculatePercentage(this.getStoryPoints(), this.getCompletedStoryPoints());
			const completedDate = this.getCompletedDate(this.getEndDate());
			const label = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_COMPLETED_LABEL').replace('#percent#', percentage).replace('#date#', completedDate);
			const period = Date$1.getFormattedTitleDatePeriod(this.sprint);
			this.node = main_core.Tag.render`
			<div data-hint="${period}" data-hint-no-icon data-hint-interactivity>
				${label}
			</div>
		`;
			initMouseHint(this.node);
			return this.node;
		}
		getCompletedDate(endDate) {
			return BX.date.format(Culture.getInstance().getLongDateFormat(), endDate);
		}
	}

	class ExpiredStats extends Stats$1 {
		render() {
			const percentage = this.statsCalculator.calculatePercentage(this.getStoryPoints(), this.getCompletedStoryPoints());
			const expiredDay = this.getExpiredDay(this.getEndDate());
			const label = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_EXPIRED_LABEL').replace('#percent#', percentage).replace('#date#', expiredDay);
			const period = Date$1.getFormattedTitleDatePeriod(this.sprint);
			this.node = main_core.Tag.render`
			<div data-hint="${period}" data-hint-no-icon data-hint-interactivity>
				${label}
			</div>
		`;
			initMouseHint(this.node);
			return this.node;
		}
		getExpiredDay(endDate) {
			return BX.date.format(Culture.getInstance().getLongDateFormat(), endDate);
		}
	}

	class ActiveStats extends Stats$1 {
		render() {
			const remainingDays = this.getRemainingDays(this.getEndDate());
			const percentage = this.statsCalculator.calculatePercentage(this.getStoryPoints(), this.getCompletedStoryPoints());
			let label = '';
			if (main_core.Type.isInteger(remainingDays) && remainingDays <= 1) {
				label = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_ACTIVE_LAST_LABEL').replace('#percent#', percentage);
			} else {
				label = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_ACTIVE_LABEL').replace('#days#', remainingDays).replace('#percent#', percentage);
			}
			const period = Date$1.getFormattedTitleDatePeriod(this.sprint);
			this.node = main_core.Tag.render`
			<div data-hint="${period}" data-hint-no-icon data-hint-interactivity>
				${label}
			</div>
		`;
			initMouseHint(this.node);
			return this.node;
		}
		getRemainingDays(endDate) {
			const dateWithWeekendOffset = new Date();
			dateWithWeekendOffset.setSeconds(dateWithWeekendOffset.getSeconds() + this.weekendDaysTime);
			dateWithWeekendOffset.setHours(0, 0, 0, 0);
			const dateEnd = new Date(endDate * 1000);
			const msPerMinute = 60 * 1000;
			const msPerHour = msPerMinute * 60;
			const msPerDay = msPerHour * 24;
			const daysRemaining = Math.round((dateEnd - dateWithWeekendOffset) / msPerDay);
			if (daysRemaining <= 1) {
				return daysRemaining;
			} else {
				return BX.date.format('ddiff', dateWithWeekendOffset, dateEnd);
			}
		}
	}

	class StatsBuilder {
		static build(sprint) {
			if (sprint.isCompleted()) {
				return new CompletedStats(sprint);
			} else if (sprint.isExpired()) {
				return new ExpiredStats(sprint);
			} else if (sprint.isActive()) {
				return new ActiveStats(sprint);
			} else {
				return new Stats$1(sprint);
			}
		}
	}

	// A counter update rebuilds the whole header, so every change is rendered by a brand new instance:
	// the text announced last belongs to the sprint and outlives the instance that rendered it.
	const announcedStats = new WeakMap();
	class Stats extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Stats');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			const stats = StatsBuilder.build(this.sprint);
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content--event-params" data-testid="scrum-sprint-header-stats">
				${stats.render()}
			</div>
		`;
			this.#announceChange();
			return this.node;
		}
		#announceChange() {
			const statsText = this.node.textContent.replace(/\s+/g, ' ').trim();
			const previousText = announcedStats.get(this.sprint);
			announcedStats.set(this.sprint, statsText);
			const isFirstRender = previousText === undefined;
			if (isFirstRender || statsText === '' || statsText === previousText) {
				return;
			}
			announceUpdate(statsText, this.sprint, AnnouncementCategory.stats);
		}
		getNode() {
			return this.node;
		}
	}

	class Name extends main_core_events.EventEmitter {
		#isEditing = false;
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Name');
			this.sprint = sprint;
			this.date = null;
			this.stats = null;
			this.node = null;
			this.editExitKey = null;
			this.editKeydownHandler = this.handleEditKeydown.bind(this);
		}
		setDate(sprint) {
			const date = new Date$1(sprint);
			if (this.date) {
				main_core.Dom.replace(this.date.getNode(), date.render());
			}
			this.date = date;
			this.date.subscribe('changeSprintDeadline', baseEvent => {
				this.emit('changeSprintDeadline', baseEvent.getData());
			});
		}
		getDate() {
			return this.date;
		}
		setStats(sprint) {
			const stats = new Stats(sprint);
			if (this.stats) {
				main_core.Dom.replace(this.stats.getNode(), stats.render());
			}
			this.stats = stats;
		}
		render() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__name-container" data-testid="scrum-sprint-header-name">
				${this.renderEditInput()}
				<div class="tasks-scrum__title" data-testid="scrum-sprint-header-name-title">
					${main_core.Text.encode(this.sprint.getName())}
				</div>
				${this.renderEdit()}
				${this.renderRemove()}
				${this.date ? this.date.render() : ''}
				${this.stats ? this.stats.render() : ''}
			</div>
		`;
			const titleNode = this.node.querySelector('.tasks-scrum__title');
			const editNode = this.node.querySelector('.tasks-scrum__sprint--edit');
			main_core.Event.bind(titleNode, 'click', () => this.startEditing());
			main_core.Event.bind(editNode, 'click', () => this.startEditing());
			if (this.sprint.isPlanned() && this.sprint.canManage()) {
				const removeNode = this.node.querySelector('.tasks-scrum__sprint--remove');
				main_core.Event.bind(removeNode, 'click', () => {
					if (this.sprint.isEmpty()) {
						this.focusNeighbourSprint(this.getNeighbourFocusTarget());
						this.emit('removeSprint');
					} else {
						this.confirmRemoving(removeNode);
					}
				});
			}
			return this.node;
		}
		confirmRemoving(removeButton) {
			let isRemoveConfirmed = false;

			// The neighbour is looked up while the list is intact: by the time the popup closes
			// the removed sprint may already be detached
			const neighbourFocusTarget = this.getNeighbourFocusTarget();

			// The MessageBox.confirm() shortcut drops popupOptions on its way to create(), and without them
			// the dialog has no accessible name, ignores Esc and traps the focus only where the environment
			// setting happens to be on
			const messageBox = ui_dialogs_messagebox.MessageBox.create({
				message: main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_SPRINT'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_REMOVE'),
				onOk: () => {
					isRemoveConfirmed = true;
					this.emit('removeSprint');
					messageBox.close();
				},
				popupOptions: {
					ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REMOVE_CONFIRM'),
					closeByEsc: true,
					focusTrap: true
				}
			});
			messageBox.show();
			messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => {
				if (isRemoveConfirmed) {
					this.focusNeighbourSprint(neighbourFocusTarget);
				} else {
					removeButton.focus();
				}
			});
		}
		getNeighbourFocusTarget() {
			const sprintNode = this.sprint.getNode();
			if (!sprintNode) {
				return null;
			}
			const neighbourSprint = sprintNode.nextElementSibling || sprintNode.previousElementSibling;
			if (!neighbourSprint) {
				return sprintNode.parentElement;
			}
			return neighbourSprint.querySelector('.tasks-scrum__content-header') || neighbourSprint;
		}
		focusNeighbourSprint(neighbourFocusTarget) {
			if (neighbourFocusTarget) {
				ui_a11y.FocusNavigator.focusContainer(neighbourFocusTarget);
			}
		}
		getNode() {
			return this.node;
		}
		getEditInput() {
			return this.node ? this.node.querySelector('.tasks-scrum__title-editing-input') : null;
		}
		isEditing() {
			return this.#isEditing;
		}
		startEditing() {
			const input = this.getEditInput();
			if (this.#isEditing || !input) {
				return;
			}
			this.#isEditing = true;
			this.emit('startEdit');

			// WebKit can reject focus until it recalculates the input revealed by the editing class.
			input.getBoundingClientRect();
			input.focus();
			if (document.activeElement !== input) {
				this.#isEditing = false;
				this.emit('endEdit');
				return;
			}
			input.setSelectionRange(input.value.length, input.value.length);
			main_core.Event.bind(input, 'keydown', this.editKeydownHandler);
			main_core.Event.bindOnce(input, 'blur', () => this.finishEditing());
		}
		finishEditing() {
			if (!this.#isEditing) {
				return;
			}
			this.#isEditing = false;
			const exitKey = this.editExitKey;
			this.editExitKey = null;
			const input = this.getEditInput();
			const headerNode = this.node.parentNode;
			main_core.Event.unbind(input, 'keydown', this.editKeydownHandler);
			const isRenamed = this.sprint.getName() !== input.value;
			if (isRenamed && input.value.trim() === '') {
				input.value = this.sprint.getName();
				this.emit('endEdit');
				if (exitKey !== null) {
					this.focusEditButton(headerNode);
				}
				ui_dialogs_messagebox.MessageBox.alert(main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REQUIRED'));
				return;
			}
			if (isRenamed) {
				this.emit('changeName', input.value);
			}
			this.emit('endEdit');
			if (exitKey !== null) {
				this.focusEditButton(headerNode);
			}
			this.announceEditResult(isRenamed, exitKey === 'Escape');
		}
		focusEditButton(headerNode) {
			const editButton = headerNode ? headerNode.querySelector('.tasks-scrum__sprint--edit') : null;
			if (editButton) {
				// WebKit can reject focus until it recalculates the button revealed after editing.
				editButton.getBoundingClientRect();
				ui_a11y.FocusNavigator.restoreFocus(editButton);
			}
		}
		announceEditResult(isRenamed, isCanceled) {
			if (isRenamed) {
				announceResult('TASKS_SCRUM_SPRINT_HEADER_NAME_RENAMED');
			} else if (isCanceled) {
				announceResult('TASKS_SCRUM_SPRINT_HEADER_NAME_EDIT_CANCELED');
			}
		}
		handleEditKeydown(event) {
			if (event.isComposing || event.key !== 'Escape' && event.key !== 'Enter') {
				return;
			}
			if (event.key === 'Escape') {
				event.currentTarget.value = this.sprint.getName();
			}
			this.editExitKey = event.key;

			// Without this the same key press reaches the edit button as a keypress once the focus is
			// back on it, and the browser turns that into a click reopening the editor
			event.preventDefault();
			event.stopImmediatePropagation();
			event.currentTarget.blur();
		}
		renderEditInput() {
			const uiClasses = 'ui-ctl ui-ctl-sm ui-ctl-textbox ui-ctl-underline ui-ctl-no-padding';
			return main_core.Tag.render`
			<div class="tasks-scrum__title-editing ${uiClasses}">
				<input
					type="text"
					class="tasks-scrum__title-editing-input ui-ctl-element"
					value="${main_core.Text.encode(this.sprint.getName())}"
					aria-label="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_INPUT')}"
					data-testid="scrum-sprint-header-name-input"
				>
			</div>
		`;
		}
		renderEdit() {
			return main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--edit"
				aria-label="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_EDIT_BUTTON')}"
				data-testid="scrum-sprint-header-name-edit-btn"
			></button>
		`;
		}
		renderRemove() {
			if (this.sprint.isPlanned() && this.sprint.canManage()) {
				return main_core.Tag.render`
				<button
					type="button"
					class="tasks-scrum__sprint--remove"
					aria-label="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REMOVE_BUTTON')}"
					data-testid="scrum-sprint-header-name-remove-btn"
				></button>
			`;
			} else {
				return '';
			}
		}
	}

	class ChartIcon extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.ChartIcon');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			const uiChartStyles = 'ui-btn ui-btn-xs ui-btn-light ui-btn-round';
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-burn-down-chart"
				aria-label="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_CHART_BUTTON')}"
				data-testid="scrum-sprint-header-chart-btn"
			>
				<span class="tasks-scrum__sprint--icon-burn-down-chart ${uiChartStyles}"></span>
			</button>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		onClick() {
			this.emit('click');
		}
	}

	const announcedCounters = new WeakMap();
	class Counters extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.Counters');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			const tasksLabel = main_core.Loc.getMessage('TASKS_SCRUM_TASK_LABEL');
			const storyPointsLabel = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS');
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__sprint--event-content" data-testid="scrum-sprint-header-counters">
				<div class="tasks-scrum__sprint--event-container">
					<div class="tasks-scrum__sprint--subtitle" aria-hidden="true">
						${tasksLabel}
					</div>
					<div
						class="tasks-scrum__sprint--point"
						data-hint="${tasksLabel}" data-hint-no-icon
						data-testid="scrum-sprint-header-counters-tasks"
					>
						<visually-hidden>${tasksLabel}</visually-hidden>
						${parseInt(this.sprint.getNumberTasks(), 10)}
					</div>
				</div>
				<div class="tasks-scrum__sprint--event-container">
					<div class="tasks-scrum__sprint--subtitle" aria-hidden="true">
						${storyPointsLabel}
					</div>
					<div
						class="tasks-scrum__sprint--point"
						data-hint="${storyPointsLabel}" data-hint-no-icon
						data-testid="scrum-sprint-header-counters-story-points"
					>
						<visually-hidden>${storyPointsLabel}</visually-hidden>
						${this.sprint.getStoryPoints().isEmpty() ? '-' : this.sprint.getStoryPoints().getPoints()}
					</div>
					${this.renderAverageNumberStoryPoints()}
				</div>
			</div>
		`;
			BX.UI.Hint.createInstance({
				popupParameters: {
					closeByEsc: true,
					autoHide: true,
					animation: null
				}
			}).init(this.node);
			this.#announceChange();
			return this.node;
		}
		#announceChange() {
			if (!this.sprint.isPlanned() && !this.sprint.isActive()) {
				return;
			}
			const countersText = this.#getAnnouncementText();
			const previousText = announcedCounters.get(this.sprint);
			announcedCounters.set(this.sprint, countersText);
			if (previousText === undefined || countersText === previousText) {
				return;
			}
			announceUpdate(countersText, this.sprint, AnnouncementCategory.counters);
		}
		#getAnnouncementText() {
			const storyPoints = this.sprint.getStoryPoints();
			const parts = [`${main_core.Loc.getMessage('TASKS_SCRUM_TASK_LABEL')}: ${parseInt(this.sprint.getNumberTasks(), 10)}`, `${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS')}: ` + `${storyPoints.isEmpty() ? '-' : storyPoints.getPoints()}`];
			if (this.sprint.isPlanned() && this.sprint.getAverageNumberStoryPoints()) {
				parts.push(`${main_core.Loc.getMessage('TASKS_SCRUM_AVERAGE_NUMBER_STORY_POINTS')}: ` + `${this.sprint.getAverageNumberStoryPoints()}`);
			}
			return parts.join(', ');
		}
		renderAverageNumberStoryPoints() {
			if (!this.sprint.isPlanned() || !this.sprint.getAverageNumberStoryPoints()) {
				return '';
			}
			const averageLabel = main_core.Loc.getMessage('TASKS_SCRUM_AVERAGE_NUMBER_STORY_POINTS');
			return main_core.Tag.render`
			<div
				class="tasks-scrum__sprint--point --completed"
				data-hint="${averageLabel}" data-hint-no-icon
				data-testid="scrum-sprint-header-counters-story-points-average"
			>
				<visually-hidden>${averageLabel}</visually-hidden>
				${this.sprint.getAverageNumberStoryPoints()}
			</div>
		`;
		}
	}

	// The menu is built by the planning view, so the trigger learns its state from the global popup
	// events. One subscription is taken for the whole screen: the headers are rebuilt on every counter
	// update, and a subscription per render would pile up unbound handlers
	const MENU_ID = 'tasks-scrum-sprint-add-menu';
	let menuTrigger = null;
	function isMenuPopup(baseEvent) {
		const [popup] = baseEvent.getCompatData() ?? [];
		if (!popup) {
			return false;
		}
		const popupId = popup.getId();

		// main.popup keeps the menu id as is and prefixes it in the compatible mode of Menu
		return popupId === MENU_ID || popupId === `menu-popup-${MENU_ID}`;
	}
	function setMenuExpanded(isExpanded) {
		if (menuTrigger === null) {
			return;
		}
		main_core.Dom.attr(menuTrigger, 'aria-expanded', isExpanded ? 'true' : 'false');
		if (!isExpanded) {
			menuTrigger = null;
		}
	}
	function expandMenu(baseEvent) {
		if (isMenuPopup(baseEvent)) {
			setMenuExpanded(true);
		}
	}
	function collapseMenu(baseEvent) {
		if (isMenuPopup(baseEvent)) {
			setMenuExpanded(false);
		}
	}
	main_core_events.EventEmitter.subscribe('BX.Main.Popup:onShow', expandMenu);
	main_core_events.EventEmitter.subscribe('BX.Main.Popup:onClose', collapseMenu);
	// A repeated click destroys the menu without closing it first
	main_core_events.EventEmitter.subscribe('BX.Main.Popup:onDestroy', collapseMenu);
	let Button$1 = class Button extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.Button');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			const uiBtnStyles = 'ui-btn ui-btn-xs ui-btn-light ui-btn-round ui-btn-icon-add';
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-add ${uiBtnStyles}"
				aria-label="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_ADD_BUTTON')}"
				data-testid="scrum-sprint-header-add-btn"
			></button>
		`;
			if (this.opensMenu()) {
				main_core.Dom.attr(this.node, 'aria-haspopup', 'true');
				main_core.Dom.attr(this.node, 'aria-expanded', 'false');
			}
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		onClick() {
			if (this.opensMenu()) {
				menuTrigger = this.node;
			}
			this.emit('click');
		}
		opensMenu() {
			return !this.sprint.mandatoryExists;
		}
	};

	class Info extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info');
			this.sprint = sprint;
			this.node = null;
			this.chartIcon = new ChartIcon(sprint);
			this.counters = new Counters(sprint);
			this.button = new Button$1(sprint);
		}
		render() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__sprint--info">
				${this.chartIcon.render()}
				${this.counters.render()}
				${this.button.render()}
			</div>
		`;
			this.chartIcon.subscribe('click', () => this.emit('showBurnDownChart'));
			this.button.subscribe('click', baseEvent => this.emit('showCreateMenu', baseEvent.getTarget()));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		onClick() {
			this.emit('click');
		}
	}

	class Button extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Button');
			this.sprint = sprint;
			this.disabled = false;
			this.node = null;
		}
		render() {
			if (this.sprint.isCompleted()) {
				return this.node;
			}
			const buttonText = this.getButtonText();
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-run ${this.getUiClasses()}"
				aria-label="${buttonText}"
				data-hint="${buttonText}"
				data-hint-no-icon
				data-hint-interactivity
				data-role="${this.getDataRole()}"
				data-testid="tasks-scrum-sprint-header-${this.getDataRole()}-btn"
			>
				<span class="tasks-scrum__sprint--btn-run-text">${buttonText}</span>
			</button>
		`;
			initMouseHint(this.node);
			this.updateDisabledState();
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			return this.node;
		}
		getNode() {
			return this.node;
		}
		onClick() {
			if (this.isDisabled()) {
				return;
			}
			this.emit('click');
		}
		getUiClasses() {
			return 'ui-btn ui-btn-sm ui-btn-primary ui-btn-round ui-btn-no-caps';
		}
		getButtonText() {
			return main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_BUTTON_' + this.sprint.getStatus().toUpperCase());
		}
		getDataRole() {
			return this.sprint.isActive() ? 'complete-sprint' : 'start-sprint';
		}
		disable() {
			this.disabled = true;
			this.updateDisabledState();
		}
		unDisable() {
			this.disabled = false;
			this.updateDisabledState();
		}
		updateDisabledState() {
			if (!this.node) {
				return;
			}
			const isDisabled = this.isDisabled();
			main_core.Dom.toggleClass(this.node, 'ui-btn-disabled', isDisabled);
			this.node.disabled = isDisabled;
			main_core.Dom.attr(this.node, 'aria-disabled', isDisabled ? 'true' : null);
		}
		isDisabled() {
			return this.disabled || this.isAccessDenied();
		}
		isAccessDenied() {
			return this.sprint.isActive() && !this.sprint.canComplete() || this.sprint.isPlanned() && !this.sprint.canStart();
		}
	}

	class Tick extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Tick');
			this.sprint = sprint;
			this.node = null;
		}
		render() {
			const uiClasses = 'ui-btn ui-btn-sm ui-btn-icon-angle-down';
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-dropdown ${uiClasses}"
				data-testid="scrum-sprint-header-tick-btn"
			></button>
		`;
			main_core.Event.bind(this.node, 'click', this.onClick.bind(this));
			this.setExpanded(!this.sprint.isHideContent());
			return this.node;
		}
		onClick() {
			this.emit('click');
		}
		upTick() {
			this.setExpanded(true);
		}
		downTick() {
			this.setExpanded(false);
		}
		setExpanded(isExpanded) {
			if (!this.node) {
				return;
			}
			main_core.Dom.toggleClass(this.node, '--up', isExpanded);
			main_core.Dom.attr(this.node, 'aria-expanded', isExpanded ? 'true' : 'false');
			main_core.Dom.attr(this.node, 'aria-label', this.getLabel(isExpanded));
		}
		getLabel(isExpanded) {
			return main_core.Loc.getMessage(isExpanded ? 'TASKS_SCRUM_SPRINT_HEADER_TICK_BUTTON_COLLAPSE' : 'TASKS_SCRUM_SPRINT_HEADER_TICK_BUTTON_EXPAND');
		}
	}

	class Header extends main_core_events.EventEmitter {
		constructor(sprint) {
			super(sprint);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header');
			this.sprint = sprint;
			this.node = null;
			this.name = null;
			this.stats = null;
			this.info = null;
			this.button = null;
			this.tick = null;
			this.isNameUpdateDeferred = false;
		}
		static buildHeader(sprint) {
			const header = new Header(sprint);
			header.setName(sprint);
			if (sprint.isCompleted()) {
				header.setStats(sprint);
			} else {
				header.setInfo(sprint);
				header.setButton(sprint);
			}
			header.setTick(sprint);
			return header;
		}

		// A rebuild throws away the editor together with its instance: the text the user has typed, the
		// keydown and blur bindings and the editing flag all belong to the Name being replaced. While the
		// editor is open the update waits instead; the sprint keeps the new data and the rebuild replays it
		// the moment editing ends.
		setName(sprint) {
			if (this.name && this.name.isEditing()) {
				this.isNameUpdateDeferred = true;
				return;
			}
			this.isNameUpdateDeferred = false;
			const name = new Name(sprint);
			if (sprint.isPlanned()) {
				name.setDate(sprint);
			}
			if (sprint.isActive()) {
				name.setStats(sprint);
			}
			if (this.name) {
				this.replaceKeepingFocus(this.name.getNode(), name.render());
			}
			this.name = name;
			this.name.subscribe('startEdit', () => this.activateEditMode());
			this.name.subscribe('endEdit', () => {
				this.deactivateEditMode();
				this.applyDeferredNameUpdate();
			});
			this.name.subscribe('changeName', baseEvent => {
				this.emit('changeName', baseEvent.getData());
			});
			this.name.subscribe('removeSprint', () => this.emit('removeSprint'));
			this.name.subscribe('changeSprintDeadline', baseEvent => {
				this.emit('changeSprintDeadline', baseEvent.getData());
			});
		}
		getName() {
			return this.name;
		}
		applyDeferredNameUpdate() {
			if (!this.isNameUpdateDeferred) {
				return;
			}
			this.setName(this.sprint);
		}
		setStats(sprint) {
			if (!sprint.isCompleted()) {
				return;
			}
			const stats = new Stats(sprint);
			if (this.stats) {
				this.replaceKeepingFocus(this.stats.getNode(), stats.render());
			}
			this.stats = stats;
		}
		setInfo(sprint) {
			const info = new Info(sprint);
			if (this.info) {
				this.replaceKeepingFocus(this.info.getNode(), info.render());
			}
			this.info = info;
			this.info.subscribe('showBurnDownChart', () => this.emit('showBurnDownChart'));
			this.info.subscribe('showCreateMenu', baseEvent => this.emit('showCreateMenu', baseEvent.getData()));
		}
		setButton(sprint) {
			const button = new Button(sprint);
			if (this.button) {
				this.replaceKeepingFocus(this.button.getNode(), button.render());
			}
			this.button = button;
			this.button.subscribe('click', () => {
				const opener = this.button.getNode();
				if (this.sprint.isActive()) {
					this.emit('completeSprint', opener);
				} else if (this.sprint.isPlanned()) {
					this.emit('startSprint', opener);
				}
			});
		}
		setTick(sprint) {
			this.tick = new Tick(sprint);
			this.tick.subscribe('click', () => {
				this.emit('toggleVisibilityContent');
			});
		}
		render() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content-header ${this.getHeaderClass()}" data-testid="scrum-sprint-header">
				${this.name ? this.name.render() : ''}
				${this.stats ? this.stats.render() : ''}
				${this.info ? this.info.render() : ''}
				${this.button ? this.button.render() : ''}
				${this.tick ? this.tick.render() : ''}
			</div>
		`;
			return this.node;
		}
		getNode() {
			return this.node;
		}

		// A push or a counter update rebuilds whole containers, and the control the user is standing
		// on dies with them. The rebuilt subtree repeats the structure, so the same position gets the focus back.
		// A container built but not rendered yet has nothing to replace, just as Dom.replace has nothing to do.
		replaceKeepingFocus(currentNode, newNode) {
			if (!main_core.Type.isDomNode(currentNode)) {
				return;
			}
			const currentControls = this.getFocusableControls(currentNode);
			const focusedIndex = currentControls.indexOf(document.activeElement);
			main_core.Dom.replace(currentNode, newNode);
			if (focusedIndex === -1) {
				return;
			}
			const newControl = this.getFocusableControls(newNode)[focusedIndex];
			if (newControl && newControl.className === currentControls[focusedIndex].className) {
				newControl.focus({
					preventScroll: true
				});
			}
		}
		getFocusableControls(node) {
			const selector = ui_a11y.FocusNavigator.FOCUSABLE_SELECTOR;
			const controls = [...node.querySelectorAll(selector)];
			return node.matches(selector) ? [node, ...controls] : controls;
		}
		getHeaderClass() {
			return 'tasks-scrum__content-header --' + this.sprint.getStatus();
		}
		activateEditMode() {
			main_core.Dom.addClass(this.getNode(), '--editing');
		}
		deactivateEditMode() {
			main_core.Dom.removeClass(this.getNode(), '--editing');
		}
		upTick() {
			if (!this.tick) {
				return;
			}
			this.tick.upTick();
		}
		downTick() {
			if (!this.tick) {
				return;
			}
			this.tick.downTick();
		}
		disableButton() {
			if (this.button) {
				this.button.disable();
			}
		}
		unDisableButton() {
			if (this.button) {
				this.button.unDisable();
			}
		}
	}

	class Sprint extends Entity {
		subTaskLoadingRequest = null;
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Sprint');
			this.completedStoryPoints = new StoryPointsStorage();
			this.uncompletedStoryPoints = new StoryPointsStorage();
			this.setSprintParams(params);
			this.toggling = false;
		}
		setSprintParams(params) {
			this.setAllowedActions(params.allowedActions);
			this.setTmpId(params.tmpId);
			this.setName(params.name);
			this.setSort(params.sort);
			this.setDateStart(params.dateStart);
			this.setDateEnd(params.dateEnd);
			this.setDateStartFormatted(params.dateStartFormatted);
			this.setDateEndFormatted(params.dateEndFormatted);
			this.setWeekendDaysTime(params.weekendDaysTime);
			this.setDefaultSprintDuration(params.defaultSprintDuration);
			this.setAverageNumberStoryPoints(params.averageNumberStoryPoints);
			this.setStatus(params.status);
			this.setCompletedStoryPoints(params.completedStoryPoints);
			this.setUncompletedStoryPoints(params.uncompletedStoryPoints);
			this.setCompletedTasks(params.completedTasks);
			this.setUncompletedTasks(params.uncompletedTasks);
			this.setItems(params.items);
			this.setInfo(params.info);
			this.setContentVisibility(params.isShownContent);
		}
		static buildSprint(params) {
			const sprint = new Sprint(params);
			sprint.setHeader(sprint);
			if (sprint.isCompleted()) {
				sprint.setBlank(sprint);
			}
			sprint.setDropzone(sprint);
			sprint.setEmptySearchStub(sprint);
			sprint.setListItems(sprint);
			return sprint;
		}
		setHeader(sprint) {
			const header = Header.buildHeader(sprint);
			if (this.header) {
				main_core.Dom.replace(this.header.getNode(), header.render());
			}
			this.header = header;
			this.header.subscribe('changeName', this.onChangeName.bind(this));
			this.header.subscribe('removeSprint', () => this.emit('removeSprint'));
			this.header.subscribe('completeSprint', baseEvent => {
				this.emit('completeSprint', baseEvent.getData());
			});
			this.header.subscribe('startSprint', baseEvent => {
				this.emit('startSprint', baseEvent.getData());
			});
			this.header.subscribe('changeSprintDeadline', this.onChangeSprintDeadline.bind(this));
			this.header.subscribe('toggleVisibilityContent', () => {
				this.toggleVisibilityContent(this.getContentContainer());
			});
			this.header.subscribe('showBurnDownChart', () => this.emit('showSprintBurnDownChart'));
			this.header.subscribe('showCreateMenu', baseEvent => {
				if (this.mandatoryExists) {
					this.emit('createSprint');
				} else {
					this.emit('showSprintCreateMenu', baseEvent.getData());
				}
			});
		}
		setBlank(sprint) {
			this.blank = new Blank(sprint);
		}
		setDropzone(sprint) {
			this.dropzone = new Dropzone(sprint);
			if (this.mandatoryExists) {
				this.dropzone.setMandatory();
			}
			this.dropzone.subscribe('createTask', () => this.emit('showInput'));
		}
		setEmptySearchStub(sprint) {
			if (!this.isCompleted()) {
				this.emptySearchStub = new EmptySearchStub(sprint);
			}
		}
		isActive() {
			return this.getStatus() === 'active';
		}
		isPlanned() {
			return this.getStatus() === 'planned';
		}
		isCompleted() {
			return this.getStatus() === 'completed';
		}
		isDisabled() {
			return this.isCompleted();
		}
		isExpired() {
			const sprintEnd = new Date(this.dateEnd * 1000);
			return this.isActive() && sprintEnd.getTime() < new Date().getTime();
		}
		getEntityType() {
			return 'sprint';
		}
		setItem(newItem) {
			super.setItem(newItem);
			newItem.setDisableStatus(this.isDisabled());
			if (newItem.getNode()) {
				main_core.Dom.addClass(newItem.getNode(), '--item-sprint');
			}
		}
		beforeRemoveItems(items) {
			const request = this.subTaskLoadingRequest;
			if (request && items.includes(request.parentItem)) {
				this.deactivateSubTaskLoading(request);
			}
		}
		removeItems(items, removeNodes = false) {
			const removedCount = super.removeItems(items, removeNodes);
			if (this.isEmpty()) {
				this.emit('showDropzone');
			}
			return removedCount;
		}
		replacePlannedItems(items) {
			if (!this.isPlanned()) {
				throw new Error('Only planned sprint items can be replaced');
			}
			if (this.subTaskLoadingRequest) {
				this.deactivateSubTaskLoading(this.subTaskLoadingRequest);
			}
			this.items.forEach(item => {
				item.unsubscribeAll();
				item.removeYourself();
			});
			this.items.clear();
			this.hideDropzone();
			this.hideEmptySearchStub();
			items.forEach(item => {
				this.setItem(item);
				this.appendItemToList(item);
				main_core.Dom.addClass(item.getNode(), '--item-sprint');
			});
			if (this.isEmpty()) {
				if (this.getNumberTasks() > 0 && this.isExactSearchApplied()) {
					this.showEmptySearchStub();
				} else {
					this.showDropzone();
				}
			}
			this.adjustListItemsWidth();
		}
		setName(name) {
			this.name = main_core.Type.isString(name) ? name : '';
			if (this.isNodeCreated()) {
				this.header.setName(this);
				main_core.Dom.attr(this.getNode(), 'aria-label', this.getName());
				this.getListItems().updateListLabel();
			}
		}
		getName() {
			return this.name;
		}
		setTmpId(tmpId) {
			this.tmpId = main_core.Type.isString(tmpId) ? tmpId : '';
		}
		getTmpId() {
			return this.tmpId;
		}
		setSort(sort) {
			this.sort = main_core.Type.isInteger(sort) ? parseInt(sort, 10) : 1;
			if (this.getNode()) {
				this.getNode().dataset.sprintSort = this.sort;
			}
		}
		getSort() {
			return this.sort;
		}
		setDateStart(dateStart) {
			this.dateStart = main_core.Type.isInteger(dateStart) ? parseInt(dateStart, 10) : 0;
			if (this.isNodeCreated()) {
				this.header.setName(this);
			}
		}
		getDateStart() {
			return parseInt(this.dateStart, 10);
		}
		setDateEnd(dateEnd) {
			this.dateEnd = main_core.Type.isInteger(dateEnd) ? parseInt(dateEnd, 10) : 0;
			if (this.isNodeCreated()) {
				this.header.setName(this);
			}
		}
		getDateEnd() {
			return parseInt(this.dateEnd, 10);
		}
		setDateStartFormatted(dateStart) {
			this.dateStartFormatted = main_core.Type.isString(dateStart) ? dateStart : '';
		}
		getDateStartFormatted() {
			return this.dateStartFormatted;
		}
		setDateEndFormatted(dateEnd) {
			this.dateEndFormatted = main_core.Type.isString(dateEnd) ? dateEnd : '';
		}
		getDateEndFormatted() {
			return this.dateEndFormatted;
		}
		setWeekendDaysTime(weekendDaysTime) {
			this.weekendDaysTime = main_core.Type.isInteger(weekendDaysTime) ? parseInt(weekendDaysTime, 10) : 0;
		}
		getWeekendDaysTime() {
			return this.weekendDaysTime;
		}
		setCompletedStoryPoints(completedStoryPoints) {
			this.completedStoryPoints.setPoints(completedStoryPoints);
			this.setStats();
		}
		getCompletedStoryPoints() {
			return this.completedStoryPoints;
		}
		setUncompletedStoryPoints(uncompletedStoryPoints) {
			this.uncompletedStoryPoints.setPoints(uncompletedStoryPoints);
			this.setStats();
		}
		getUncompletedStoryPoints() {
			return this.uncompletedStoryPoints;
		}
		setStats() {
			if (this.header) {
				this.header.setStats(this);
				this.header.setName(this);
				this.header.setInfo(this);
			}
		}
		setItems(items) {
			if (!main_core.Type.isArray(items)) {
				return;
			}
			items.forEach(itemParams => {
				const item = Item.buildItem(itemParams, {
					allowSubTasksToggle: !this.isCompleted()
				});
				item.setDisableStatus(this.isDisabled());
				item.setShortView(this.getShortView());
				this.items.set(item.getId(), item);
			});
		}
		setInfo(info) {
			this.info = main_core.Type.isPlainObject(info) ? info : {
				sprintGoal: ''
			};
		}
		setAllowedActions(allowedActions) {
			this.allowedActions = {
				start: false,
				complete: false
			};
			if (main_core.Type.isPlainObject(allowedActions)) {
				this.allowedActions.start = allowedActions.start === true;
				this.allowedActions.complete = allowedActions.complete === true;
			}
		}
		setContentVisibility(isShown) {
			this.hideCont = isShown !== 'Y';
		}
		canStart() {
			return this.allowedActions.start === true;
		}
		canComplete() {
			return this.allowedActions.complete === true;
		}
		canManage() {
			return this.canStart() || this.canComplete();
		}
		setNumberTasks(numberTasks) {
			super.setNumberTasks(numberTasks);
			if (this.header) {
				this.header.setInfo(this);
			}
		}
		setCompletedTasks(completedTasks) {
			this.completedTasks = main_core.Type.isInteger(completedTasks) ? parseInt(completedTasks, 10) : 0;
		}
		getCompletedTasks() {
			return this.completedTasks;
		}
		setUncompletedTasks(uncompletedTasks) {
			this.uncompletedTasks = main_core.Type.isInteger(uncompletedTasks) ? parseInt(uncompletedTasks, 10) : 0;
		}
		getUncompletedTasks() {
			return this.uncompletedTasks;
		}
		setDefaultSprintDuration(defaultSprintDuration) {
			this.defaultSprintDuration = main_core.Type.isInteger(defaultSprintDuration) ? parseInt(defaultSprintDuration, 10) : 0;
		}
		getDefaultSprintDuration() {
			return this.defaultSprintDuration;
		}
		setAverageNumberStoryPoints(averageNumberStoryPoints) {
			this.averageNumberStoryPoints = main_core.Type.isNumber(averageNumberStoryPoints) ? parseFloat(averageNumberStoryPoints) : 0;
		}
		getAverageNumberStoryPoints() {
			return this.averageNumberStoryPoints;
		}
		getInfo() {
			return this.info;
		}
		getUncompletedItems() {
			const items = new Map();
			this.items.forEach(item => {
				if (!item.isCompleted()) {
					items.set(item.getId(), item);
				}
			});
			return items;
		}
		setStatus(status) {
			const availableStatus = new Set(['planned', 'active', 'completed']);
			this.status = availableStatus.has(status) ? status : 'planned';
			this.setHeader(this);
			this.items.forEach(item => {
				item.setDisableStatus(this.isDisabled());
			});
			if (this.isDisabled()) {
				if (this.input) {
					this.input.removeYourself();
				}
			}
		}
		getStatus() {
			return this.status;
		}
		disableHeaderButton() {
			if (this.header) {
				this.header.disableButton();
			}
		}
		unDisableHeaderButton() {
			if (this.header) {
				this.header.unDisableButton();
			}
		}
		updateYourself(tmpSprint) {
			this.setAllowedActions({
				start: tmpSprint.canStart(),
				complete: tmpSprint.canComplete()
			});
			if (tmpSprint.getName() !== this.getName()) {
				this.setName(tmpSprint.getName());
			}
			if (tmpSprint.getDateStart() !== this.getDateStart()) {
				this.setDateStart(tmpSprint.getDateStart());
			}
			if (tmpSprint.getDateEnd() !== this.getDateEnd()) {
				this.setDateEnd(tmpSprint.getDateEnd());
			}
			this.setStoryPoints(tmpSprint.getStoryPoints().getPoints());
			this.setCompletedStoryPoints(tmpSprint.getCompletedStoryPoints().getPoints());
			this.setUncompletedStoryPoints(tmpSprint.getUncompletedStoryPoints().getPoints());
			if (tmpSprint.getStatus() !== this.getStatus()) {
				this.setStatus(tmpSprint.getStatus());
			}
			if (this.node && this.header) {
				this.setHeader(this);
			}
		}
		getFocusFallbackNode() {
			return this.getNode()?.closest('.tasks-scrum__sprints');
		}
		removeYourself() {
			this.moveFocusOutOf(this.node);
			main_core.Event.bind(this.node, 'transitionend', this.removeNode.bind(this));

			/* eslint-disable */
			this.node.style.height = `${this.node.scrollHeight}px`;
			this.node.clientHeight;
			this.node.style.height = '0';
			/* eslint-enable */
		}
		removeNode() {
			this.moveFocusOutOf(this.node);
			if (this.getListItems()) {
				this.getListItems().deactivateFocusZone();
			}
			main_core.Dom.remove(this.node);
			this.node = null;
		}
		render() {
			const openClass = this.isHideContent() ? '' : '--open';
			const defaultContentStyle = this.isHideContent() ? 'height: 0;' : '';
			const defaultContentInert = this.isHideContent() ? 'inert' : '';
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__content --with-header ${openClass}"
				data-sprint-sort="${this.sort}"
				data-sprint-id="${this.getId()}"
				role="group"
				aria-label="${main_core.Text.encode(this.getName())}"
			>
				${this.header ? this.header.render() : ''}
				<div class="tasks-scrum__content-container" style="${defaultContentStyle}" ${defaultContentInert}>
					${this.blank ? this.blank.render() : ''}
					${this.dropzone ? this.dropzone.render() : ''}
					${this.emptySearchStub ? this.emptySearchStub.render() : ''}
					${this.listItems ? this.listItems.render() : ''}
				</div>
			</div>
		`;
			main_core.Event.bind(this.getContentContainer(), 'transitionend', this.onTransitionEnd.bind(this, this.getContentContainer(), true));
			return this.node;
		}
		onAfterAppend() {
			super.onAfterAppend();
			if (this.isEmpty() && !this.isCompleted()) {
				if (this.getNumberTasks() > 0 && this.isExactSearchApplied()) {
					this.showEmptySearchStub();
				} else {
					this.showDropzone();
				}
			}
		}
		subscribeToItem(item) {
			super.subscribeToItem(item);
			item.subscribe('showSubTasks', baseEvent => {
				const parentItem = baseEvent.getTarget();
				const subTasks = baseEvent.getData();
				if (this.isSubTaskLoadingActive() && !this.isSubTaskLoadingRequestCurrent(this.subTaskLoadingRequest)) {
					this.deactivateSubTaskLoading(this.subTaskLoadingRequest);
				}
				if (this.isSubTaskLoadingActive()) {
					if (this.subTaskLoadingRequest.parentItem !== parentItem) {
						parentItem.getToggle()?.unDisable();
					}
					return;
				}
				if (subTasks.isEmpty()) {
					this.emit('getSubTasks', subTasks);
				} else {
					this.appendNodeAfterItem(subTasks.render(), parentItem.getNode());
					parentItem.showSubTasks();
				}
			});
			item.subscribe('updateCompletedStatus', baseEvent => {
				[...this.getItems().values()].map(item => {
					if (item.isCompleted()) {
						this.setCompletedTasks(this.getCompletedTasks() + 1);
					} else {
						this.setUncompletedTasks(this.getUncompletedTasks() - 1);
					}
				});
			});
			item.subscribe('toggleSubTasks', baseEvent => {
				this.emit('toggleSubTasks', baseEvent.getTarget());
			});
		}
		onChangeName(baseEvent) {
			const previousName = this.getName();
			this.setName(baseEvent.getData());
			this.emit('changeSprintName', {
				sprintId: this.getId(),
				name: this.getName(),
				previousName
			});
		}
		onChangeSprintDeadline(baseEvent) {
			const requestData = baseEvent.getData();
			this.emit('changeSprintDeadline', requestData);
			if (requestData.hasOwnProperty('dateStart')) {
				this.dateStart = parseInt(requestData.dateStart, 10);
			} else if (requestData.hasOwnProperty('dateEnd')) {
				this.dateEnd = parseInt(requestData.dateEnd, 10);
			}
		}
		onTransitionEnd(node, normalizeHeight = true) {
			if (normalizeHeight && main_core.Dom.style(node, 'height') !== '0px') {
				main_core.Dom.style(node, 'height', 'auto');
			}
			if (this.toggling) {
				this.bindItemsLoader();
				this.toggling = false;
				this.emit('toggleVisibilityContent');
			}
			this.emit('transitionEnd');
		}
		toggleVisibilityContent(node, withAnimation = true) {
			this.toggling = true;
			this.unbindItemsLoader();
			if (this.isHideContent()) {
				this.showContent(node, withAnimation);
				if (this.isCompleted()) {
					if (this.getItems().size === 0) {
						this.emit('getSprintCompletedItems');
					}
				}
				if (!withAnimation) {
					this.onTransitionEnd(node, false);
				}
			} else {
				this.hideContent(node);
			}
		}
		showContent(node, withAnimation = true) {
			this.hideCont = false;
			this.updateContentInteractivity();
			if (node) {
				main_core.Dom.style(node, 'height', withAnimation ? `${node.scrollHeight}px` : 'auto');
			}
			if (this.header) {
				this.header.upTick();
			}
			main_core.Dom.addClass(this.node, '--open');
			return withAnimation ? new Promise(resolve => {
				main_core.Event.bindOnce(this.getContentContainer(), 'transitionend', () => resolve());
			}) : Promise.resolve();
		}
		hideContent(node) {
			this.hideCont = true;
			this.#moveFocusOutOfContent();
			this.updateContentInteractivity();
			if (node) {
				/* eslint-disable */
				node.style.height = `${node.scrollHeight}px`;
				node.clientHeight;
				node.style.height = '0';
				/* eslint-enable */
			}
			if (this.header) {
				this.header.downTick();
			}
			main_core.Dom.removeClass(this.node, '--open');
			return new Promise(resolve => {
				main_core.Event.bindOnce(this.getContentContainer(), 'transitionend', () => resolve());
			});
		}
		#moveFocusOutOfContent() {
			if (!this.getNode()) {
				return;
			}
			const headerNode = this.header?.getNode();
			if (!headerNode) {
				this.moveFocusOutOf(this.getContentContainer());
				return;
			}
			if (!this.hasFocusInside(this.getContentContainer())) {
				return;
			}
			this.focusProgrammatically(headerNode);
		}
		showSprint() {
			if (this.node) {
				main_core.Dom.style(this.node, 'display', 'block');
			}
		}
		hideSprint() {
			if (this.node) {
				main_core.Dom.style(this.node, 'display', 'none');
			}
		}
		getContentContainer() {
			return this.node.querySelector('.tasks-scrum__content-container');
		}
		updateContentInteractivity() {
			if (!this.getNode()) {
				return;
			}
			main_core.Dom.attr(this.getContentContainer(), 'inert', this.isHideContent() ? '' : null);
			if (this.getListItems()) {
				this.getListItems().refreshFocusZone();
			}
		}
		announceSprintEvent(messageId) {
			this.emit('a11yAnnounce', {
				message: main_core.Loc.getMessage(messageId, {
					'#name#': this.getName()
				}),
				politeness: 'polite'
			});
		}
		fadeOut() {
			if (!this.isCompleted()) {
				super.fadeOut();
			}
		}
		fadeIn() {
			if (!this.isCompleted()) {
				super.fadeIn();
			}
		}
		activateSubTaskLoading(subTasks) {
			const parentItem = subTasks.getParentItem();
			parentItem.beginSubTasksLoading?.();
			parentItem.getToggle()?.beginShow();
			subTasks.showLoading();
			this.subTaskLoadingRequest = {
				parentItem,
				subTasks,
				parentNode: parentItem.getNode(),
				node: subTasks.getNode(),
				toggle: parentItem.getToggle()
			};
			return this.subTaskLoadingRequest;
		}
		isSubTaskLoadingRequestCurrent(request) {
			return this.subTaskLoadingRequest === request && this.getItemByItemId(request.parentItem.getId()) === request.parentItem && request.parentItem.getSubTasks() === request.subTasks && request.parentItem.getNode() === request.parentNode && request.subTasks.getNode() === request.node && request.parentNode.isConnected && request.node.isConnected && request.parentNode.parentNode === request.node.parentNode;
		}
		deactivateSubTaskLoading(request, options = {}) {
			if (this.subTaskLoadingRequest !== request) {
				return;
			}
			this.subTaskLoadingRequest = null;
			request.toggle.unDisable();
			if (!options.preserveContainer && request.subTasks.isEmpty() && request.subTasks.getNode() === request.node) {
				request.subTasks.reset();
				if (request.parentItem.getSubTasks() === request.subTasks) {
					request.parentItem.resetSubTasks?.();
				}
			}
		}
		isSubTaskLoadingActive() {
			return Boolean(this.subTaskLoadingRequest);
		}
	}

	class EntityStorage {
		constructor() {
			this.backlog = null;
			this.sprints = new Map();
			this.filteredCompletedSprints = new Map();
		}
		addBacklog(backlog) {
			if (!(backlog instanceof Backlog)) {
				throw new Error('EntityStorage: Backlog is in wrong format');
			}
			this.backlog = backlog;
		}
		addSprint(sprint) {
			this.sprints.set(sprint.getId(), sprint);
		}
		addFilteredCompletedSprint(sprint) {
			this.filteredCompletedSprints.set(sprint.getId(), sprint);
		}
		clearFilteredCompletedSprints() {
			this.filteredCompletedSprints.clear();
		}
		removeSprint(sprintId) {
			this.sprints.delete(sprintId);
		}
		getBacklog() {
			if (this.backlog === null) {
				throw new Error('EntityStorage: Backlog not found');
			}
			return this.backlog;
		}
		getSprints() {
			return this.sprints;
		}
		getActiveSprint() {
			return [...this.sprints.values()].find(sprint => sprint.isActive());
		}
		getPlannedSprints() {
			const sprints = new Set();
			this.sprints.forEach(sprint => {
				if (sprint.isPlanned()) {
					sprints.add(sprint);
				}
			});
			return sprints;
		}
		getFilteredCompletedSprints() {
			const sprints = new Set();
			this.sprints.forEach(sprint => {
				if (sprint.isCompleted() && !sprint.isEmpty()) {
					sprints.add(sprint);
				}
			});
			return sprints;
		}
		getSprintsAvailableForFilling(entityFrom) {
			const sprints = new Set();
			this.sprints.forEach(sprint => {
				if (!sprint.isCompleted() && entityFrom.getId() !== sprint.getId()) {
					sprints.add(sprint);
				}
			});
			return sprints;
		}
		existCompletedSprint() {
			return !main_core.Type.isUndefined([...this.sprints.values()].find(sprint => sprint.isCompleted()));
		}
		getAllEntities() {
			const entities = new Map();
			entities.set(this.backlog.getId(), this.backlog);
			[...this.sprints.values()].map(sprint => entities.set(sprint.getId(), sprint));
			return entities;
		}
		getAllItems() {
			let items = new Map(this.backlog.getItems());
			const activeSprint = this.getActiveSprint();
			if (activeSprint) {
				items = new Map([...items, ...activeSprint.getItems()]);
			}
			[...this.getPlannedSprints().values()].map(sprint => items = new Map([...items, ...sprint.getItems()]));
			return items;
		}
		existsAtLeastOneItem() {
			if (this.backlog.getNumberTasks() > 0) {
				return true;
			}
			const filledSprint = [...this.sprints.values()].find(sprint => sprint.getNumberTasks() > 0);
			return !main_core.Type.isUndefined(filledSprint);
		}
		findEntityByEntityId(entityId) {
			entityId = parseInt(entityId, 10);
			if (this.backlog.getId() === entityId) {
				return this.backlog;
			}
			return [...this.sprints.values()].find(sprint => sprint.getId() === entityId);
		}
		findItemByItemId(itemId) {
			itemId = parseInt(itemId, 10);
			const backlogItems = this.backlog.getItems();
			if (backlogItems.has(itemId)) {
				return backlogItems.get(itemId);
			}
			const sprint = [...this.sprints.values()].find(sprint => sprint.getItems().has(itemId));
			if (sprint) {
				return sprint.getItems().get(itemId);
			}
			return null;
		}
		findRootItemIdsBySourceIds(sourceIds) {
			if (sourceIds.size === 0) {
				return [];
			}
			const itemIds = new Set();
			const collect = entity => {
				entity.getItems().forEach(item => {
					if (!item.isSubTask() && sourceIds.has(String(item.getSourceId()))) {
						itemIds.add(item.getId());
					}
				});
			};
			collect(this.backlog);
			this.sprints.forEach(sprint => {
				if (!sprint.isCompleted()) {
					collect(sprint);
				}
			});
			return [...itemIds];
		}
		findItemBySourceId(sourceId) {
			sourceId = parseInt(sourceId, 10);
			let items = new Map(this.backlog.getItems());
			[...this.sprints.values()].map(sprint => items = new Map([...items, ...sprint.getItems()]));
			return [...items.values()].find(item => item.getSourceId() === sourceId);
		}
		findItemBySourceInFilteredCompletedSprints(sourceId) {
			let items = new Map();
			[...this.filteredCompletedSprints.values()].map(sprint => items = new Map([...items, ...sprint.getItems()]));
			return [...items.values()].find(item => item.getSourceId() === sourceId);
		}
		findEntityByItemId(itemId) {
			itemId = parseInt(itemId, 10);
			const backlogItems = this.backlog.getItems();
			if (backlogItems.has(itemId)) {
				return this.backlog;
			}
			return [...this.sprints.values()].find(sprint => sprint.getItems().has(itemId));
		}
	}

	class Scroller {
		constructor(params) {
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
		}
		scrollToItem(item) {
			if (this.isItemInViewport(item)) {
				return;
			}
			const offset = 112;
			if (this.isBacklogItem(item)) {
				const scrollContainer = this.entityStorage.getBacklog().getListItemsNode();
				const itemTopPosition = main_core.Dom.getRelativePosition(item.getNode(), scrollContainer).top;
				scrollContainer.scrollTo({
					top: scrollContainer.scrollTop + itemTopPosition - offset,
					behavior: 'smooth'
				});
			} else {
				const sprintsContainer = this.planBuilder.getSprintsContainer();
				const itemTopPosition = main_core.Dom.getRelativePosition(item.getNode(), sprintsContainer).top;
				sprintsContainer.scrollTo({
					top: sprintsContainer.scrollTop + itemTopPosition - offset,
					behavior: 'smooth'
				});
			}
		}
		scrollToSprint(sprint) {
			window.scrollTo({
				top: 240,
				behavior: 'smooth'
			});
			const offset = 80;
			const sprintsContainer = this.planBuilder.getSprintsContainer();
			const position = main_core.Dom.getRelativePosition(sprint.getNode(), sprintsContainer).top;
			sprintsContainer.scrollTo({
				top: sprintsContainer.scrollTop + position - offset,
				behavior: 'smooth'
			});
			const titleNode = sprint.getNode().querySelector('.tasks-scrum__title');
			if (main_core.Type.isDomNode(titleNode)) {
				main_core.Dom.attr(titleNode, 'tabindex', '-1');
				titleNode.focus({
					preventScroll: true
				});
			}
		}
		isItemInViewport(item) {
			const rect = item.getNode().getBoundingClientRect();
			return rect.top >= 0 && rect.left >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) && rect.right <= (window.innerWidth || document.documentElement.clientWidth);
		}
		isBacklogItem(item) {
			return this.entityStorage.getBacklog().hasItem(item);
		}
	}

	const A11Y_OPERATION_STARTED_EVENT$1 = 'BX.Tasks.Scrum.Filter:a11yOperationStarted';

	// The announcement side-channel must never break rendering or filtering: its failure costs an
	// announcement, while an escaping rejection would be reported as an unhandled one.
	const ignoreAnnouncementFailure = () => {};
	class CompletedSprints extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.CompletedSprints');
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.pageNumber = parseInt(params.pageNumber, 10);
			this.isShortView = params.isShortView;
			this.idPrefix = `tasks-scrum-completed-sprints-${main_core.Text.getRandom()}`;
			this.headingId = `${this.idPrefix}-heading`;
			this.listId = `${this.idPrefix}-list`;
			this.emptyStubId = `${this.idPrefix}-empty`;
			this.statsUploaded = false;
			this.sprintsUploaded = false;
			this.isExpanded = false;
			this.isExhausted = false;
			this.loader = null;
			this.isActiveLoad = false;
			this.node = null;
			this.rootNode = null;
			this.headingNode = null;
			this.header = null;
			this.completedNameNode = null;
			this.toggleNode = null;
			this.filteredSprintsNode = null;
			this.mountedFilteredSprints = new Set();
			this.listNode = null;
			this.emptySearchStub = null;
			this.filterAnnouncementGeneration = 0;
			this.filterOutcome = 'none';
			this.planContainer = null;
			this.planBindingAvailable = false;
			this.planBindingGeneration = 0;
			this.hasPlanSubscription = false;
			this.pendingOperations = new Map();
			this.activeOperationId = null;
			this.overlapSuppression = false;
			this.a11yOperationStartedHandler = this.onA11yOperationStarted.bind(this);
		}
		render() {
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__content">
				<div
					class="tasks-scrum__sprints--completed"
					data-testid="tasks-scrum-completed-sprints"
					role="group"
					aria-labelledby="${main_core.Text.encode(this.headingId)}"
					tabindex="-1"
				>
					<div
						class="tasks-scrum__visually-hidden"
						data-testid="tasks-scrum-completed-sprints-heading"
						id="${main_core.Text.encode(this.headingId)}"
						role="heading"
						aria-level="3"
					>
						${main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME')}
					</div>
					<div class="tasks-scrum__sprints--completed-title" aria-hidden="true">
						<span class="tasks-scrum__sprints--completed-title-text">
							${main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_TITLE')}
						</span>
					</div>
					<div
						class="tasks-scrum__content-empty --no-results"
						data-testid="tasks-scrum-completed-sprints-empty-stub"
						id="${main_core.Text.encode(this.emptyStubId)}"
						role="note"
					>
						${main_core.Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_COMPLETED')}
					</div>
					<div
						class="tasks-scrum__sprints--filtered-sprints"
						data-testid="tasks-scrum-completed-sprints-filtered"
						role="group"
						aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_FILTER_RESULTS_LABEL'))}"
						hidden
					></div>
					${this.renderHeader()}
					${this.renderList()}
				</div>
			</div>
		`;
			this.rootNode = this.node.querySelector('.tasks-scrum__sprints--completed');
			this.headingNode = this.node.querySelector(`#${this.headingId}`);
			this.filteredSprintsNode = this.node.querySelector('.tasks-scrum__sprints--filtered-sprints');
			this.listNode = this.node.querySelector('.tasks-scrum__sprints--completed-list');
			this.completedNameNode = this.node.querySelector('.tasks-scrum__sprints--completed-name');
			this.toggleNode = this.node.querySelector('.tasks-scrum__sprints--completed-btn');
			this.emptySearchStub = this.node.querySelector('.tasks-scrum__content-empty');
			this.setExpanded(false, 'initial');
			main_core.Event.bind(this.listNode, 'transitionend', this.onTransitionEnd.bind(this));
			const observerTargetNode = this.listNode.querySelector('.tasks-scrum-completed-sprints-observer-target');
			this.bindLoad(observerTargetNode);
			Promise.resolve().then(() => this.bindPlanContainerAfterMount()).catch(ignoreAnnouncementFailure);
			return this.node;
		}
		showEmptySearchStub() {
			const binding = this.beginFilterMutation();
			this.moveFocusBeforeFilterMutation([this.header, this.listNode, this.filteredSprintsNode]);
			this.hideAndClearFilteredSprints();
			main_core.Dom.addClass(this.emptySearchStub, '--open');
			this.rootNode.setAttribute('aria-describedby', this.emptyStubId);
			this.hideNormalForFilter();
			this.completeFilterMutation('empty', binding);
		}
		hideEmptySearchStub() {
			this.beginFilterMutation();
			main_core.Dom.removeClass(this.emptySearchStub, '--open');
			this.rootNode.removeAttribute('aria-describedby');
			this.showHeader();
		}
		renderHeader() {
			const btnStyles = 'tasks-scrum__sprint--btn-dropdown ui-btn ui-btn-sm ui-btn-icon-angle-down';
			this.header = main_core.Tag.render`
			<div class="tasks-scrum__sprints--completed-header" data-testid="tasks-scrum-completed-sprints-header">
				<div
					class="tasks-scrum__sprints--completed-name"
					data-testid="tasks-scrum-completed-sprints-name"
					aria-hidden="true"
				>
					${main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME')}
				</div>
				<div
					class="tasks-scrum__sprints--completed-stats"
					data-testid="tasks-scrum-completed-sprints-stats"
				></div>
				<button
					type="button"
					class="tasks-scrum__sprints--completed-btn ${btnStyles}"
					data-testid="tasks-scrum-completed-sprints-toggle"
					aria-controls="${main_core.Text.encode(this.listId)}"
				></button>
			</div>
		`;
			const btnNode = this.header.querySelector('.tasks-scrum__sprints--completed-btn');
			main_core.Event.bind(btnNode, 'click', this.onBtnClick.bind(this));
			return this.header;
		}
		onBtnClick() {
			const nextState = !this.isExpanded;
			this.setExpanded(nextState, 'user');
			if (nextState && !this.isSprintsUploaded() && main_core.Type.isNull(this.loader)) {
				this.loader = this.showLoader();
			}
			this.onLoadStats();
		}
		setExpanded(nextState, origin) {
			const activeElement = ui_a11y.FocusNavigator.getActiveElement();
			if (!nextState && origin === 'user' && activeElement && this.listNode.contains(activeElement) && ui_a11y.InteractivityChecker.isFocusable(this.toggleNode)) {
				ui_a11y.FocusNavigator.focusTarget(this.toggleNode);
			}
			this.isExpanded = nextState;
			this.toggleNode.setAttribute('aria-label', main_core.Loc.getMessage(this.isExpanded ? 'TASKS_SCRUM_COMPLETED_SPRINTS_TOGGLE_COLLAPSE' : 'TASKS_SCRUM_COMPLETED_SPRINTS_TOGGLE_EXPAND'));
			this.toggleNode.setAttribute('aria-expanded', String(this.isExpanded));
			main_core.Dom.toggleClass(this.toggleNode, '--up', this.isExpanded);
			main_core.Dom.toggleClass(this.rootNode, '--open', this.isExpanded);
			if (this.isExpanded) {
				this.listNode.removeAttribute('inert');
				main_core.Dom.addClass(this.listNode, '--visible');
				main_core.Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
			} else {
				this.listNode.setAttribute('inert', '');
				main_core.Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
				this.listNode.getBoundingClientRect();
				main_core.Dom.style(this.listNode, 'height', '0');
			}
		}
		moveFocusBeforeFilterMutation(affectedNodes) {
			const activeElement = ui_a11y.FocusNavigator.getActiveElement();
			const isAffected = activeElement && affectedNodes.some(node => node && node.contains(activeElement));
			if (isAffected && ui_a11y.InteractivityChecker.isFocusable(this.rootNode)) {
				ui_a11y.FocusNavigator.focusTarget(this.rootNode);
			}
		}
		renderList() {
			return main_core.Tag.render`
			<div
				class="tasks-scrum__sprints--completed-list"
				data-testid="tasks-scrum-completed-sprints-list"
				id="${main_core.Text.encode(this.listId)}"
			>
				${this.renderObserverTarget()}
			</div>
		`;
		}
		renderObserverTarget() {
			return main_core.Tag.render`
			<div
				class="tasks-scrum-completed-sprints-observer-target"
				data-testid="tasks-scrum-completed-sprints-observer-target"
				aria-hidden="true"
			></div>
		`;
		}
		renderStats(stats) {
			return main_core.Tag.render`
			<div>
				${main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_STATS').replace('#tasks#', parseInt(stats.averageNumberTasks, 10)).replace('#storypoints#', parseInt(stats.averageNumberStoryPoints, 10)).replace('#percent#', parseInt(stats.averagePercentageCompletion, 10))}
			</div>
		`;
		}
		isSprintsUploaded() {
			return this.sprintsUploaded;
		}
		bindLoad(loader) {
			if (main_core.Type.isUndefined(IntersectionObserver)) {
				return;
			}
			const observer = new IntersectionObserver(entries => {
				if (entries[0].isIntersecting === true) {
					if (!this.isActiveLoad && !this.isExhausted) {
						this.onLoadCompletedSprints();
					}
				}
			}, {
				threshold: [0]
			});
			observer.observe(loader);
		}
		async onLoadStats() {
			if (this.statsUploaded) {
				return;
			}
			this.statsUploaded = true;
			this.rootNode.setAttribute('aria-busy', 'true');
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_STATS_LOADING'), 'polite');
			let stats = null;
			let error = null;
			let hadDialog = false;
			try {
				const response = await this.requestSender.getCompletedSprintsStats();
				stats = response.data;
				this.updateStats(stats);
			} catch (response) {
				stats = null;
				error = response;
				this.statsUploaded = false;
				hadDialog = this.hasDisplayableError(response);
				this.requestSender.showErrorAlert(response);
			} finally {
				this.rootNode.removeAttribute('aria-busy');
			}
			if (stats && this.isExpanded) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_STATS_LOADED'), 'polite');
			}
			if (error && !hadDialog) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOAD_FAILED'), 'assertive');
			}
		}
		async onLoadCompletedSprints() {
			if (this.isActiveLoad || this.isExhausted) {
				return;
			}
			this.isActiveLoad = true;
			if (this.isSprintsUploaded() && main_core.Type.isNull(this.loader)) {
				this.loader = this.showLoader();
			}
			this.listNode.setAttribute('aria-busy', 'true');
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOADING'), 'polite');
			let data = null;
			let error = null;
			let hadDialog = false;
			try {
				const response = await this.requestSender.getCompletedSprints({
					pageNumber: this.pageNumber
				});
				data = response.data;
				if (main_core.Type.isArray(data) && data.length > 0) {
					this.pageNumber += 1;
					this.createSprints(data);
					if (this.isExpanded) {
						// A page arrives outside the disclosure animation, and a transition from auto to a length
						// never starts, so a pixel height would stay pinned and clip the sprints below it.
						main_core.Dom.style(this.listNode, 'height', 'auto');
						this.emit('adjustWidth');
					}
				} else {
					this.isExhausted = true;
				}
				this.sprintsUploaded = true;
			} catch (response) {
				data = null;
				error = response;
				hadDialog = this.hasDisplayableError(response);
				this.requestSender.showErrorAlert(response);
			} finally {
				this.listNode.removeAttribute('aria-busy');
				this.isActiveLoad = false;
				if (this.loader) {
					this.loader.hide();
				}
			}
			if (main_core.Type.isArray(data) && data.length > 0 && this.isExpanded) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOADED', data.length, {
					'#COUNT#': data.length
				}), 'polite');
			}
			if (error && !hadDialog) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOAD_FAILED'), 'assertive');
			}
		}
		hasDisplayableError(response) {
			return Boolean(response) && !main_core.Type.isUndefined(response.errors) && response.errors.length > 0 && Boolean(response.errors[0]);
		}
		showLoader() {
			const listPosition = main_core.Dom.getPosition(this.listNode);
			const loader = new main_loader.Loader({
				target: this.listNode,
				size: 60,
				mode: 'inline',
				offset: {
					left: `${listPosition.width / 2 - 30}px`
				}
			});
			loader.show();
			return loader;
		}
		updateStats(stats) {
			const statsHeaderNode = this.node.querySelector('.tasks-scrum__sprints--completed-stats');
			const count = parseInt(stats.numberSprints, 10);
			const nameWithCount = main_core.Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME_WITH_COUNT', {
				'#COUNT#': count
			});
			this.headingNode.textContent = nameWithCount;
			this.completedNameNode.textContent = nameWithCount;
			main_core.Dom.clean(statsHeaderNode);
			main_core.Dom.append(this.renderStats(stats), statsHeaderNode);
		}
		createSprints(sprints) {
			sprints.forEach(sprintData => {
				sprintData.isShortView = 'Y';
				const sprint = Sprint.buildSprint(sprintData);
				this.entityStorage.addSprint(sprint);
				main_core.Dom.insertBefore(sprint.render(), this.listNode.querySelector('.tasks-scrum-completed-sprints-observer-target'));
				sprint.onAfterAppend();
				this.emit('createSprint', sprint);
			});
		}
		addSprint(sprint) {
			this.entityStorage.addSprint(sprint);
			main_core.Dom.insertBefore(sprint.render(), this.listNode.firstElementChild);
			sprint.onAfterAppend();
			this.emit('createSprint', sprint);
		}
		showFilteredSprints(completedSprints) {
			if (main_core.Type.isNull(this.filteredSprintsNode) || completedSprints.size === 0) {
				return;
			}
			const binding = this.beginFilterMutation();
			this.moveFocusBeforeFilterMutation([this.header, this.listNode, this.filteredSprintsNode]);
			this.hideAndClearFilteredSprints();
			const mountedSprints = [];
			completedSprints.forEach(sprint => {
				main_core.Dom.append(sprint.render(), this.filteredSprintsNode);
				this.mountedFilteredSprints.add(sprint);
				mountedSprints.push(sprint);
				sprint.onAfterAppend();
				this.emit('createSprint', sprint);
				this.entityStorage.addFilteredCompletedSprint(sprint);
			});
			mountedSprints.forEach(sprint => this.#revealMountedSprint(sprint));
			this.hideNormalForFilter();
			this.filteredSprintsNode.hidden = false;
			completedSprints.forEach(sprint => sprint.adjustListItemsWidth());
			this.emit('adjustWidth');
			this.completeFilterMutation('results', binding);
		}

		// A detached primary build still needs a delayed animated measurement after it is attached.
		#revealMountedSprint(sprint) {
			const reveal = (withAnimation = true) => {
				if (sprint.isHideContent()) {
					sprint.toggleVisibilityContent(sprint.getContentContainer(), withAnimation);
				}
			};
			if (this.filteredSprintsNode.isConnected) {
				reveal(false);
				return;
			}
			setTimeout(reveal, 100);
		}
		hideFilteredSprints() {
			this.beginFilterMutation();
			this.moveFocusBeforeFilterMutation([this.filteredSprintsNode]);
			this.hideAndClearFilteredSprints();
			this.showHeader();
		}
		hideAndClearFilteredSprints() {
			this.filteredSprintsNode.hidden = true;
			this.clearFilteredSprints();
		}
		clearFilteredSprints() {
			this.mountedFilteredSprints.forEach(sprint => {
				const listItems = sprint.getListItems();
				if (listItems) {
					listItems.deactivateFocusZone();
				}
			});
			this.mountedFilteredSprints.clear();
			this.entityStorage.clearFilteredCompletedSprints();
			main_core.Dom.clean(this.filteredSprintsNode);
		}
		hideNormalForFilter() {
			this.setExpanded(false, 'filter');
			this.hideHeader();
		}
		beginFilterMutation() {
			this.filterAnnouncementGeneration += 1;
			this.filterOutcome = 'none';
			return this.bindFilterMutation(this.filterAnnouncementGeneration);
		}
		bindFilterMutation(generation) {
			if (!this.planBindingAvailable || this.overlapSuppression) {
				return {
					generation,
					operationId: null,
					suppressed: true,
					planBindingGeneration: this.planBindingGeneration
				};
			}
			return {
				generation,
				operationId: this.activeOperationId,
				suppressed: false,
				planBindingGeneration: this.planBindingGeneration
			};
		}
		completeFilterMutation(nextOutcome, binding) {
			if (binding.suppressed) {
				return;
			}
			this.filterOutcome = nextOutcome;
			this.completeBoundFilterOutcome(nextOutcome, binding);
		}
		completeBoundFilterOutcome(outcome, binding) {
			if (binding.suppressed) {
				return;
			}
			if (!main_core.Type.isNull(binding.operationId)) {
				const record = this.pendingOperations.get(binding.operationId);
				if (!record || record.overlapping) {
					return;
				}
				record.outcome = outcome;
				record.generation = binding.generation;
				return;
			}
			if (this.planContainer.getAttribute('aria-busy') === 'true') {
				return;
			}
			Promise.resolve().then(() => {
				if (binding.generation === this.filterAnnouncementGeneration && binding.planBindingGeneration === this.planBindingGeneration && outcome === this.filterOutcome && this.planBindingAvailable && this.planContainer.getAttribute('aria-busy') !== 'true') {
					this.announceFilterOutcome(outcome);
				}
			}).catch(ignoreAnnouncementFailure);
		}
		announceFilterOutcome(outcome) {
			const messageKey = outcome === 'results' ? 'TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_FILTER_RESULTS_SHOWN' : 'TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_FILTER_RESULTS_EMPTY';
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(messageKey), 'polite');
		}
		bindPlanContainerAfterMount() {
			const nextContainer = this.node.closest('.tasks-scrum__container');
			if (nextContainer === this.planContainer && this.hasPlanSubscription) {
				this.planBindingAvailable = true;
				return;
			}
			if (this.planContainer && this.hasPlanSubscription) {
				main_core_events.EventEmitter.unsubscribe(this.planContainer, A11Y_OPERATION_STARTED_EVENT$1, this.a11yOperationStartedHandler);
			}
			this.planBindingGeneration += 1;
			this.filterAnnouncementGeneration += 1;
			this.filterOutcome = 'none';
			this.pendingOperations.clear();
			this.activeOperationId = null;
			this.overlapSuppression = false;
			this.planBindingAvailable = false;
			this.hasPlanSubscription = false;
			this.planContainer = nextContainer;
			if (!this.planContainer) {
				return;
			}
			main_core_events.EventEmitter.subscribe(this.planContainer, A11Y_OPERATION_STARTED_EVENT$1, this.a11yOperationStartedHandler);
			this.hasPlanSubscription = true;
			this.planBindingAvailable = true;
		}
		getPlanContainer() {
			return this.planContainer;
		}
		onA11yOperationStarted(event) {
			const {
				operationId,
				generalOutcomeReady
			} = event.getData();
			if (this.pendingOperations.size > 0) {
				this.overlapSuppression = true;
				this.pendingOperations.forEach(record => {
					record.overlapping = true;
				});
				this.activeOperationId = null;
			}
			const record = {
				operationId,
				outcome: 'none',
				generation: null,
				overlapping: this.overlapSuppression,
				planBindingGeneration: this.planBindingGeneration
			};
			this.pendingOperations.set(operationId, record);
			if (!this.overlapSuppression) {
				this.activeOperationId = operationId;
			}
			generalOutcomeReady.then(value => this.settleOperation(record, Boolean(value)), () => this.settleOperation(record, false)).catch(ignoreAnnouncementFailure);
		}
		settleOperation(record, value) {
			if (this.pendingOperations.get(record.operationId) !== record) {
				return;
			}
			if (value && !record.overlapping && record.outcome !== 'none' && record.generation === this.filterAnnouncementGeneration && record.planBindingGeneration === this.planBindingGeneration && record.outcome === this.filterOutcome) {
				this.announceFilterOutcome(record.outcome);
			}
			this.pendingOperations.delete(record.operationId);
			if (this.pendingOperations.size === 0) {
				this.activeOperationId = null;
				this.overlapSuppression = false;
			}
		}
		showHeader() {
			if (main_core.Type.isNull(this.header)) {
				return;
			}
			main_core.Dom.removeClass(this.header, '--hide');
		}
		hideHeader() {
			if (main_core.Type.isNull(this.header)) {
				return;
			}
			main_core.Dom.addClass(this.header, '--hide');
		}
		onTransitionEnd(event) {
			if (event.target !== this.listNode || event.propertyName !== 'height') {
				return;
			}
			if (this.isExpanded) {
				main_core.Dom.style(this.listNode, 'height', 'auto');
				this.listNode.removeAttribute('inert');
			} else {
				main_core.Dom.removeClass(this.listNode, '--visible');
				this.listNode.setAttribute('inert', '');
			}
			this.emit('adjustWidth');
		}
	}

	class PlannedSprintPaginationState {
		constructor(params) {
			this.pageSize = Math.max(1, parseInt(params.pageSize, 10) || 1);
			this.currentPage = Math.max(1, parseInt(params.currentPage, 10) || 1);
			this.desiredWindowDepth = Math.max(this.currentPage, parseInt(params.desiredWindowDepth, 10) || 1);
			this.hasMore = true;
			this.allItemsLoaded = false;
			this.emptyPageRepeatCount = 0;
			this.loadAllRequest = null;
			this.revision = 0;
			this.mutationRevision = 0;
			this.status = 'ready';
			this.activeLoaderTokens = new Set();
			this.currentRefreshToken = null;
			this.pendingRefreshOperationId = null;
			this.automaticRetryOperationId = null;
		}
		beginRefresh(operationId) {
			this.revision++;
			if (this.automaticRetryOperationId !== operationId) {
				this.automaticRetryOperationId = null;
			}
			const token = {
				operationId,
				revision: this.revision,
				mutationRevision: this.mutationRevision,
				pages: []
			};
			this.currentRefreshToken = token;
			this.pendingRefreshOperationId = null;
			this.status = 'refreshing';
			this.activeLoaderTokens.add(token);
			return token;
		}
		acceptPage(token, result) {
			if (this.currentRefreshToken !== token) {
				return;
			}
			token.pages.push(result);
		}
		completeRefresh(token) {
			this.activeLoaderTokens.delete(token);
			if (this.currentRefreshToken !== token) {
				return null;
			}
			this.currentRefreshToken = null;
			if (token.mutationRevision !== this.mutationRevision) {
				if (this.automaticRetryOperationId !== token.operationId) {
					this.automaticRetryOperationId = token.operationId;
					this.status = 'retry';
					return this.#createRefreshCommit(token, {
						retry: true
					});
				}
				this.status = 'error';
				return this.#createRefreshCommit(token, {
					error: true
				});
			}
			const lastPage = token.pages.at(-1);
			this.pendingRefreshOperationId = token.operationId;
			return this.#createRefreshCommit(token, {
				currentPage: lastPage?.pageNumber ?? 1,
				hasMore: Boolean(lastPage) && lastPage.rawItemCount >= this.pageSize
			});
		}
		commitRefresh(commit) {
			if (commit.retry || commit.error) {
				return;
			}
			this.currentPage = commit.currentPage;
			this.hasMore = commit.hasMore;
			this.allItemsLoaded = !commit.hasMore;
			this.emptyPageRepeatCount = 0;
			this.automaticRetryOperationId = null;
			this.pendingRefreshOperationId = null;
			this.status = 'ready';
		}
		validateRefreshCommit(commit) {
			if (commit.retry || commit.error) {
				return commit;
			}
			const isCurrent = this.pendingRefreshOperationId === commit.operationId && this.status === 'refreshing';
			const hasCurrentRevision = commit.revision === this.revision && commit.mutationRevision === this.mutationRevision;
			if (isCurrent && hasCurrentRevision) {
				return commit;
			}
			if (!isCurrent) {
				return {
					...commit,
					error: true
				};
			}
			this.pendingRefreshOperationId = null;
			if (this.automaticRetryOperationId !== commit.operationId) {
				this.automaticRetryOperationId = commit.operationId;
				this.status = 'retry';
				return {
					...commit,
					retry: true
				};
			}
			this.status = 'error';
			return {
				...commit,
				error: true
			};
		}
		failRefresh(token) {
			this.activeLoaderTokens.delete(token);
			if (this.currentRefreshToken !== token) {
				return;
			}
			this.currentRefreshToken = null;
			this.status = 'error';
		}
		failRefreshOperation(operationId) {
			const token = this.currentRefreshToken;
			if (token?.operationId === operationId) {
				this.failRefresh(token);
				return true;
			}
			if (this.pendingRefreshOperationId !== operationId) {
				return false;
			}
			this.pendingRefreshOperationId = null;
			this.status = 'error';
			return true;
		}
		markMutation() {
			this.mutationRevision++;
			this.revision++;
		}
		isRefreshing() {
			return this.status === 'refreshing' || this.status === 'retry';
		}
		invalidate() {
			this.revision++;
			this.currentRefreshToken = null;
			this.loadAllRequest = null;
		}
		beginNextPage() {
			if (this.status !== 'ready' || !this.hasMore) {
				return null;
			}
			const token = {
				revision: this.revision,
				pageNumber: this.currentPage + 1
			};
			this.activeLoaderTokens.add(token);
			return token;
		}
		completeNextPage(token, result) {
			this.activeLoaderTokens.delete(token);
			if (token.revision !== this.revision) {
				return false;
			}
			this.currentPage = result.pageNumber;
			this.desiredWindowDepth = Math.max(this.desiredWindowDepth, result.pageNumber);
			this.hasMore = result.rawItemCount >= this.pageSize;
			this.allItemsLoaded = !this.hasMore;
			this.emptyPageRepeatCount = result.rawItemCount === 0 ? this.emptyPageRepeatCount + 1 : 0;
			return true;
		}
		failNextPage(token) {
			this.activeLoaderTokens.delete(token);
			return token.revision === this.revision;
		}
		beginLoadAll(request) {
			const token = {
				revision: this.revision
			};
			this.loadAllRequest = request;
			this.activeLoaderTokens.add(token);
			return token;
		}
		completeLoadAll(token) {
			this.activeLoaderTokens.delete(token);
			if (token.revision !== this.revision) {
				return false;
			}
			this.loadAllRequest = null;
			this.hasMore = false;
			this.allItemsLoaded = true;
			return true;
		}
		#createRefreshCommit(token, options = {}) {
			const uniqueItems = new Map();
			token.pages.forEach(({
				items
			}) => {
				items.forEach(item => {
					const id = item?.id ?? item?.ID ?? item?.getId?.();
					uniqueItems.set(id ?? item, item);
				});
			});
			return {
				operationId: token.operationId,
				revision: token.revision,
				mutationRevision: token.mutationRevision,
				items: [...uniqueItems.values()],
				currentPage: options.currentPage ?? this.currentPage,
				desiredWindowDepth: this.desiredWindowDepth,
				hasMore: options.hasMore ?? this.hasMore,
				retry: options.retry === true,
				error: options.error === true
			};
		}
	}

	const LOAD_ITEMS_REPEAT_LIMIT = 2;
	class PlanBuilder extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.DomBuilder');
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.defaultSprintDuration = params.defaultSprintDuration;
			this.pageNumberToCompletedSprints = params.pageNumberToCompletedSprints;
			this.displayPriority = params.displayPriority;
			this.isShortView = params.isShortView;
			this.mandatoryExists = params.mandatoryExists;
			this.isExactSearchApplied = params.isExactSearchApplied === 'Y';
			this.pageSize = parseInt(params.pageSize, 10);
			this.scroller = new Scroller({
				planBuilder: this,
				entityStorage: this.entityStorage
			});
			this.loadItemsRepeatCounter = new Map();
			this.allItemsLoadedEntityIds = new Set();
			this.loadAllItemsRequests = new Map();
			this.loadItemsGenerations = new Map();
			this.entityLoadGenerations = new Map();
			this.plannedSprintPagination = new Map();
		}
		getPlannedSprintPagination(sprint) {
			if (!sprint.isPlanned()) {
				throw new Error('Pagination state is available only for planned sprints');
			}
			if (!this.plannedSprintPagination.has(sprint.getId())) {
				this.plannedSprintPagination.set(sprint.getId(), new PlannedSprintPaginationState({
					pageSize: this.pageSize,
					currentPage: sprint.getPageNumberItems()
				}));
			}
			return this.plannedSprintPagination.get(sprint.getId());
		}
		renderTo(container) {
			this.scrumContainer = container;
			this.setWidthPriority(this.displayPriority);
			main_core.Dom.append(this.entityStorage.getBacklog().render(), this.scrumContainer);
			this.entityStorage.getBacklog().onAfterAppend();
			main_core.Dom.append(this.renderSprintsContainer(), this.scrumContainer);
			this.entityStorage.getSprints().forEach(sprint => {
				if (!sprint.isCompleted()) {
					sprint.onAfterAppend();
				}
			});
			this.emit('setDraggable');
			this.adjustSprintListWidth();
		}
		renderSprintsContainer() {
			this.completedSprints = new CompletedSprints({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				pageNumber: this.pageNumberToCompletedSprints,
				isShortView: this.isShortView
			});
			this.completedSprints.subscribe('createSprint', baseEvent => {
				this.emit('createSprint', baseEvent.getData());
			});
			this.completedSprints.subscribe('adjustWidth', () => this.adjustSprintListWidth());
			const activeSprint = this.entityStorage.getActiveSprint();
			const plannedSprints = this.entityStorage.getPlannedSprints();
			this.sprintsNode = main_core.Tag.render`
			<div
				class="tasks-scrum__sprints --scrollbar"
				role="region"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SPRINTS_ZONE_LABEL'))}"
			>
				<div class="tasks-scrum__visually-hidden" role="heading" aria-level="2">
					${main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SPRINTS_ZONE_LABEL')}
				</div>
				<div
					class="tasks-scrum__sprints--active"
					role="group"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_LABEL'))}"
				>
					${activeSprint ? activeSprint.render() : ''}
				</div>
				<div
					class="tasks-scrum__sprints--planned"
					role="group"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_LABEL'))}"
				>
					${[...plannedSprints.values()].map(sprint => sprint.render())}
				</div>
				${this.renderSprintDropzone()}
				${this.entityStorage.existCompletedSprint() ? this.completedSprints.render() : ''}
			</div>
		`;
			this.#updateSprintGroupEmptiness(this.sprintsNode.querySelector('.tasks-scrum__sprints--active'), !activeSprint, 'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY');
			this.#updateSprintGroupEmptiness(this.sprintsNode.querySelector('.tasks-scrum__sprints--planned'), plannedSprints.size === 0, 'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY');
			this.updatePlannedSprints(plannedSprints, !main_core.Type.isUndefined(activeSprint));
			if (this.isExactSearchApplied) {
				const filteredCompletedSprints = this.entityStorage.getFilteredCompletedSprints();
				if (filteredCompletedSprints.size) {
					this.showFilteredCompletedSprints(filteredCompletedSprints);
				} else {
					this.showEmptySearchStub();
				}
			}
			main_core.Event.bind(this.sprintsNode, 'scroll', this.onSprintsScroll.bind(this));
			return this.sprintsNode;
		}
		renderSprintDropzone() {
			this.sprintDropzone = main_core.Tag.render`
			<div class="tasks-scrum__content">
				<button type="button" class="tasks-scrum__sprints--new-sprint" data-testid="tasks-scrum-new-sprint-btn">
					${main_core.Loc.getMessage('TASKS_SCRUM_PLAN_SPRINT_DROPZONE')}
				</button>
			</div>
		`;
			main_core.Event.bind(this.sprintDropzone, 'click', () => {
				this.createSprint().catch(() => {});
			});
			return this.sprintDropzone;
		}
		setWidthPriority(value) {
			if (value === 'backlog') {
				main_core.Dom.addClass(this.scrumContainer, '--width-priority-backlog');
			} else {
				main_core.Dom.removeClass(this.scrumContainer, '--width-priority-backlog');
			}
		}
		setShortView(value) {
			this.isShortView = value;
		}
		getSprintsContainer() {
			return this.sprintsNode;
		}
		getSprintDropzone() {
			return this.sprintDropzone;
		}
		isSprintDropzone(container) {
			if (container.firstElementChild) {
				return main_core.Dom.hasClass(container.firstElementChild, 'tasks-scrum__sprints--new-sprint');
			} else {
				return false;
			}
		}
		createSprint() {
			const dateStart = Math.floor(Date.now() / 1000);
			const dateEnd = Math.floor(Date.now() / 1000) + parseInt(this.defaultSprintDuration, 10);
			const sort = this.entityStorage.getPlannedSprints().size + 1;
			const requestData = {
				tmpId: main_core.Text.getRandom(),
				sort: sort + 1,
				dateStart: dateStart,
				dateEnd: dateEnd
			};
			this.emit('beforeCreateSprint', requestData);
			return this.requestSender.createSprint(requestData).then(response => {
				const sprintParams = response.data;
				sprintParams.isShortView = this.isShortView;
				sprintParams.mandatoryExists = this.mandatoryExists;
				sprintParams.isExactSearchApplied = this.isExactSearchApplied ? 'Y' : 'N';
				const sprint = Sprint.buildSprint(sprintParams);
				this.entityStorage.addSprint(sprint);
				this.appendToPlannedContainer(sprint);
				this.updateVisibilitySprints(sprint).then(() => {
					this.scroller.scrollToSprint(sprint);
					this.emit('createSprint', sprint);
				});
				return sprint;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
				throw response;
			});
		}
		createSprintNode(sprint) {
			sprint.setShortView(this.isShortView);
			sprint.setMandatory(this.mandatoryExists);
			this.entityStorage.addSprint(sprint);
			this.appendToPlannedContainer(sprint);
			this.emit('createSprintNode', sprint);
		}
		appendToPlannedContainer(sprint) {
			const container = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--planned');
			main_core.Dom.append(sprint.render(), container);
			this.#updateSprintGroupEmptiness(container, false, 'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY');
			sprint.onAfterAppend();
			this.adjustSprintListWidth();
			this.updatePlannedSprints(this.entityStorage.getPlannedSprints(), !main_core.Type.isUndefined(this.entityStorage.getActiveSprint()));
		}
		moveSprintToActiveListNode(sprint) {
			const container = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--active');
			main_core.Dom.append(sprint.getNode(), container);
			this.#updateSprintGroupEmptiness(container, false, 'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY');
		}
		moveSprintToCompletedListNode(sprint) {
			sprint.removeNode();
			this.entityStorage.removeSprint(sprint.getId());
			if (this.completedSprints.isSprintsUploaded()) {
				this.completedSprints.addSprint(sprint);
			}
			this.adjustSprintListWidth();
		}
		appendItemAfterItem(newItemNode, bindItemNode) {
			if (bindItemNode.nextElementSibling) {
				main_core.Dom.insertBefore(newItemNode, bindItemNode.nextElementSibling);
			} else {
				main_core.Dom.append(newItemNode, bindItemNode.parentElement);
			}
		}
		onSprintsScroll() {
			this.emit('sprintsScroll');
		}
		adjustSprintListWidth() {
			this.updateSprintContainers();
			const hasScroll = this.getSprintsContainer().scrollHeight > this.getSprintsContainer().clientHeight;
			if (hasScroll) {
				main_core.Dom.addClass(this.getSprintsContainer(), '--scrollbar');
			} else {
				main_core.Dom.removeClass(this.getSprintsContainer(), '--scrollbar');
			}
		}
		updateSprintContainers() {
			const activeSprint = this.entityStorage.getActiveSprint();
			const activeContainer = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--active');
			this.#updateSprintGroupEmptiness(activeContainer, !activeSprint, 'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY');
			const plannedSprints = this.entityStorage.getPlannedSprints();
			const plannedContainer = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--planned');
			this.#updateSprintGroupEmptiness(plannedContainer, plannedSprints.size === 0, 'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY');
		}
		#updateSprintGroupEmptiness(container, isEmpty, emptyMessageId) {
			main_core.Dom.toggleClass(container, '--empty', isEmpty);
			const emptyTextNode = container.querySelector(':scope > .tasks-scrum__sprints--empty-text');
			if (isEmpty && !emptyTextNode) {
				main_core.Dom.prepend(main_core.Tag.render`
					<div class="tasks-scrum__sprints--empty-text tasks-scrum__visually-hidden">
						${main_core.Loc.getMessage(emptyMessageId)}
					</div>
				`, container);
			} else if (!isEmpty && emptyTextNode) {
				main_core.Dom.remove(emptyTextNode);
			}
		}
		#announceLoadedItems(entity, count) {
			if (count <= 0) {
				return;
			}
			entity.emit('a11yAnnounce', {
				message: main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_ITEMS_LOADED', count, {
					'#count#': count
				}),
				politeness: 'polite'
			});
		}
		updatePlannedSprints(plannedSprints, existActiveSprint) {
			if (existActiveSprint) {
				plannedSprints.forEach(plannedSprint => {
					plannedSprint.disableHeaderButton();
				});
			} else {
				plannedSprints.forEach(plannedSprint => {
					plannedSprint.unDisableHeaderButton();
				});
			}
		}
		getScrumContainer() {
			return this.scrumContainer;
		}
		blockScrumContainerSelect() {
			main_core.Dom.addClass(this.scrumContainer, '--select-none');
		}
		unblockScrumContainerSelect() {
			setTimeout(() => {
				main_core.Dom.removeClass(this.scrumContainer, '--select-none');
			}, 500);
		}
		showEmptySearchStub() {
			if (this.entityStorage.existCompletedSprint()) {
				this.completedSprints.showEmptySearchStub();
			}
		}
		hideEmptySearchStub() {
			if (this.entityStorage.existCompletedSprint()) {
				this.completedSprints.hideEmptySearchStub();
			}
		}
		showFilteredCompletedSprints(completedSprints) {
			if (this.entityStorage.existCompletedSprint()) {
				this.completedSprints.showFilteredSprints(completedSprints);
			}
		}
		hideFilteredCompletedSprints() {
			if (this.entityStorage.existCompletedSprint()) {
				this.completedSprints.hideFilteredSprints();
			}
		}
		loadItems(entity, rejectOnError = false) {
			if (entity instanceof Sprint && entity.isPlanned()) {
				return this.#loadPlannedSprintNextPage(entity, rejectOnError);
			}
			if (this.isAllItemsLoaded(entity)) {
				entity.unbindItemsLoader();
				return Promise.resolve(true);
			}
			if (!this.loadItemsRepeatCounter.has(entity.getId())) {
				this.loadItemsRepeatCounter.set(entity.getId(), 0);
			}
			if (this.isLoadItemsRepeatLimitReached(entity)) {
				entity.unbindItemsLoader();
				return;
			}
			entity.setActiveLoadItems(true);
			const loadGeneration = this.getEntityLoadGeneration(entity);
			if (entity.getNumberRootItems() >= this.pageSize) {
				entity.getListItems().addScrollbar();
			}
			const requestData = {
				entityId: entity.getId(),
				pageNumber: entity.getPageNumberItems() + 1,
				pageSize: this.pageSize
			};
			const loadingToken = entity.beginItemsLoading();
			let request = null;
			try {
				request = this.requestSender.getItems(requestData);
			} catch (error) {
				entity.finishItemsLoading(loadingToken);
				throw error;
			}
			return request.then(response => {
				entity.finishItemsLoading(loadingToken);
				const items = response.data;
				if (this.getEntityLoadGeneration(entity) !== loadGeneration) {
					return;
				}
				entity.setActiveLoadItems(false);
				if (entity.isHideContent()) {
					return;
				}
				if (main_core.Type.isArray(items) && items.length) {
					entity.incrementPageNumberItems();
					const numberItemsBefore = entity.getNumberItems();
					this.createItemsInEntity(entity, items);
					this.#announceLoadedItems(entity, entity.getNumberItems() - numberItemsBefore);
					if (entity.isGroupMode()) {
						entity.activateGroupMode();
					}
					if (this.canLoadMoreItems(entity, loadGeneration)) {
						entity.bindItemsLoader();
					} else {
						entity.setInsertLoadedItemsBySort(false);
						entity.unbindItemsLoader();
					}
				} else {
					if (this.canLoadMoreItems(entity, loadGeneration)) {
						this.loadItemsRepeatCounter.set(entity.getId(), this.loadItemsRepeatCounter.get(entity.getId()) + 1);
						entity.decrementPageNumberItems();
						return this.loadItems(entity, rejectOnError);
					} else {
						this.allItemsLoadedEntityIds.add(entity.getId());
						entity.setInsertLoadedItemsBySort(false);
						entity.unbindItemsLoader();
					}
				}
				return true;
			}).catch(response => {
				entity.finishItemsLoading(loadingToken);
				if (this.getEntityLoadGeneration(entity) !== loadGeneration) {
					return;
				}
				entity.setActiveLoadItems(false);
				this.requestSender.showErrorAlert(response);
				if (rejectOnError) {
					throw response;
				}
			});
		}
		#loadPlannedSprintNextPage(sprint, rejectOnError) {
			const pagination = this.getPlannedSprintPagination(sprint);
			const pageToken = pagination.beginNextPage();
			if (!pageToken) {
				sprint.unbindItemsLoader();
				return Promise.resolve(true);
			}
			sprint.setActiveLoadItems(true);
			const loadingToken = sprint.beginItemsLoading();
			let request = null;
			try {
				request = this.requestSender.getItems({
					entityId: sprint.getId(),
					pageNumber: pageToken.pageNumber,
					pageSize: this.pageSize
				});
			} catch (error) {
				sprint.finishItemsLoading(loadingToken);
				pagination.failNextPage(pageToken);
				throw error;
			}
			return request.then(response => {
				sprint.finishItemsLoading(loadingToken);
				const items = main_core.Type.isArray(response.data) ? response.data : [];
				if (!pagination.completeNextPage(pageToken, {
					pageNumber: pageToken.pageNumber,
					rawItemCount: items.length
				})) {
					return false;
				}
				sprint.setActiveLoadItems(false);
				sprint.setPageNumberItems(pagination.currentPage);
				this.createItemsInEntity(sprint, items);
				if (pagination.hasMore) {
					sprint.bindItemsLoader();
				} else {
					sprint.unbindItemsLoader();
				}
				return true;
			}).catch(error => {
				sprint.finishItemsLoading(loadingToken);
				if (!pagination.failNextPage(pageToken)) {
					return;
				}
				sprint.setActiveLoadItems(false);
				this.requestSender.showErrorAlert(error);
				if (rejectOnError) {
					throw error;
				}
			});
		}
		isLoadItemsRepeatLimitReached(entity) {
			return (this.loadItemsRepeatCounter.get(entity.getId()) ?? 0) >= LOAD_ITEMS_REPEAT_LIMIT;
		}
		isAllItemsLoaded(entity) {
			return this.allItemsLoadedEntityIds.has(entity.getId());
		}
		clearLoadItemsRepeatCounter() {
			this.entityStorage.getAllEntities().forEach(entity => entity.resetItemsLoading());
			this.plannedSprintPagination.forEach(pagination => pagination.invalidate());
			this.loadItemsRepeatCounter.clear();
			this.allItemsLoadedEntityIds.clear();
			this.invalidateAllItemsLoadRequests();
		}
		invalidateItemsLoadRequests(entity) {
			if (entity instanceof Sprint && entity.isPlanned()) {
				const pagination = this.getPlannedSprintPagination(entity);
				if (pagination.isRefreshing()) {
					pagination.markMutation();
				} else {
					pagination.invalidate();
				}
				return;
			}
			this.invalidateItemsLoadRequestsByEntityId(entity.getId());
		}
		invalidateAllItemsLoadRequests() {
			this.plannedSprintPagination.forEach(pagination => {
				if (pagination.isRefreshing()) {
					pagination.markMutation();
				} else {
					pagination.invalidate();
				}
			});
			const entityIds = new Set([...this.loadAllItemsRequests.keys(), ...this.loadItemsGenerations.keys()]);
			entityIds.forEach(entityId => this.invalidateItemsLoadRequestsByEntityId(entityId));
		}
		invalidateItemsLoadRequestsByEntityId(entityId) {
			this.loadAllItemsRequests.delete(entityId);
			this.loadItemsGenerations.set(entityId, this.getItemsLoadGeneration(entityId) + 1);
		}
		getItemsLoadGeneration(entityId) {
			return this.loadItemsGenerations.get(entityId) ?? 0;
		}
		getEntityLoadGeneration(entity) {
			return this.entityLoadGenerations.get(entity.getId()) || 0;
		}
		canLoadMoreItems(entity, loadGeneration) {
			return this.getEntityLoadGeneration(entity) === loadGeneration && entity.getNumberRootItems() < entity.getNumberTasks();
		}
		markAllItemsLoaded(entity) {
			entity.resetItemsLoading();
			this.entityLoadGenerations.set(entity.getId(), this.getEntityLoadGeneration(entity) + 1);
			entity.setInsertLoadedItemsBySort(false);
			entity.unbindItemsLoader();
		}
		rewindItemsAfterSort(entity, movedItemsCount) {
			if (!entity.isWaitingLoadItems()) {
				return;
			}
			entity.resetItemsLoading();
			this.entityLoadGenerations.set(entity.getId(), this.getEntityLoadGeneration(entity) + 1);
			this.loadItemsRepeatCounter.set(entity.getId(), 0);
			const pagesToReload = Math.ceil(movedItemsCount / entity.getPageSize());
			entity.rewindPageNumberItems(pagesToReload);
			entity.setInsertLoadedItemsBySort(true);
			entity.setActiveLoadItems(false);
			entity.unbindItemsLoader();
			entity.bindItemsLoader();
		}
		loadAllItems(entity) {
			if (entity instanceof Sprint && entity.isPlanned()) {
				return this.#loadAllPlannedSprintItems(entity);
			}
			const entityId = entity.getId();
			const generation = this.getItemsLoadGeneration(entityId);
			const isFullyLoaded = this.isAllItemsLoaded(entity) || !entity.isWaitingLoadItems() && !this.isLoadItemsRepeatLimitReached(entity);
			if (isFullyLoaded) {
				return Promise.resolve(true);
			}
			if (this.loadAllItemsRequests.has(entityId)) {
				return this.loadAllItemsRequests.get(entityId);
			}
			const requestData = {
				entityId,
				withoutNav: 'Y'
			};
			const request = this.requestSender.getItems(requestData).then(response => {
				if (generation !== this.getItemsLoadGeneration(entityId)) {
					return this.loadAllItems(entity);
				}
				const items = response.data;
				if (main_core.Type.isArray(items) && items.length) {
					this.createItemsInEntity(entity, items);
				}
				this.allItemsLoadedEntityIds.add(entityId);
				this.markAllItemsLoaded(entity);
				return true;
			}, response => {
				if (generation !== this.getItemsLoadGeneration(entityId)) {
					return this.loadAllItems(entity);
				}
				entity.setActiveLoadItems(false);
				this.requestSender.showErrorAlert(response);
				throw response;
			});
			const clearRequest = () => {
				if (this.loadAllItemsRequests.get(entityId) === request) {
					this.loadAllItemsRequests.delete(entityId);
				}
			};
			this.loadAllItemsRequests.set(entityId, request);
			request.then(clearRequest, clearRequest);
			return request;
		}
		#loadAllPlannedSprintItems(sprint) {
			const pagination = this.getPlannedSprintPagination(sprint);
			if (pagination.allItemsLoaded) {
				return Promise.resolve(true);
			}
			if (pagination.loadAllRequest) {
				return pagination.loadAllRequest;
			}
			const request = this.requestSender.getItems({
				entityId: sprint.getId(),
				withoutNav: 'Y'
			});
			const token = pagination.beginLoadAll(request);
			const handledRequest = request.then(response => {
				if (!pagination.completeLoadAll(token)) {
					return false;
				}
				const items = main_core.Type.isArray(response.data) ? response.data : [];
				this.createItemsInEntity(sprint, items);
				sprint.setActiveLoadItems(false);
				sprint.unbindItemsLoader();
				return true;
			}, error => {
				if (pagination.completeLoadAll(token)) {
					pagination.allItemsLoaded = false;
					pagination.hasMore = true;
					this.requestSender.showErrorAlert(error);
					throw error;
				}
			});
			pagination.loadAllRequest = handledRequest;
			return handledRequest;
		}
		async refreshPlannedSprintWindow(sprint, operationId) {
			const pagination = this.getPlannedSprintPagination(sprint);
			const token = pagination.beginRefresh(operationId);
			sprint.resetItemsLoading();
			sprint.setActiveLoadItems(true);
			sprint.unbindItemsLoader();
			try {
				for (let pageNumber = 1; pageNumber <= pagination.desiredWindowDepth; pageNumber++) {
					// eslint-disable-next-line no-await-in-loop
					const response = await this.requestSender.getItems({
						entityId: sprint.getId(),
						pageNumber,
						pageSize: this.pageSize
					});
					const items = main_core.Type.isArray(response.data) ? response.data : [];
					pagination.acceptPage(token, {
						pageNumber,
						rawItemCount: items.length,
						items
					});
					if (items.length < this.pageSize) {
						break;
					}
				}
				const commit = pagination.completeRefresh(token);
				if (!commit) {
					return null;
				}
				if (commit.retry) {
					return this.refreshPlannedSprintWindow(sprint, operationId);
				}
				if (commit.error) {
					throw new Error('Planned sprint changed during refresh');
				}
				return commit;
			} catch (error) {
				pagination.failRefresh(token);
				sprint.setActiveLoadItems(false);
				sprint.unbindItemsLoader();
				throw error;
			}
		}
		async commitPlannedSprintRefresh(sprint, commit) {
			const pagination = this.getPlannedSprintPagination(sprint);
			const items = commit.items.map(itemParams => Item.buildItem(itemParams));
			const validatedCommit = pagination.validateRefreshCommit(commit);
			if (validatedCommit.retry) {
				const retryCommit = await this.refreshPlannedSprintWindow(sprint, commit.operationId);
				await this.commitPlannedSprintRefresh(sprint, retryCommit);
				return;
			}
			if (validatedCommit.error) {
				throw new Error('Planned sprint changed before refresh commit');
			}
			sprint.replacePlannedItems(items);
			pagination.commitRefresh(commit);
			sprint.setPageNumberItems(commit.currentPage);
			sprint.setActiveLoadItems(false);
			if (commit.hasMore) {
				sprint.bindItemsLoader();
			} else {
				sprint.unbindItemsLoader();
			}
		}
		failPlannedSprintRefresh(sprint, operationId) {
			const pagination = this.getPlannedSprintPagination(sprint);
			if (!pagination.failRefreshOperation(operationId)) {
				return;
			}
			sprint.setActiveLoadItems(false);
			sprint.unbindItemsLoader();
		}
		createItemsInEntity(entity, items) {
			const newItems = [];
			const newItemIds = new Set();
			items.forEach(itemData => {
				const item = Item.buildItem(itemData);
				const itemId = String(item.getId());
				if (!this.entityStorage.findItemByItemId(item.getId()) && !newItemIds.has(itemId)) {
					newItemIds.add(itemId);
					if (entity.shouldInsertLoadedItemsBySort()) {
						item.setShortView(entity.getShortView());
						entity.insertItemToListBySort(item);
						entity.setItem(item);
					} else {
						newItems.push(item);
					}
				}
			});
			entity.appendItems(newItems);
		}
		updateVisibilitySprints(sprint) {
			const results = [];
			this.entityStorage.getSprintsAvailableForFilling(sprint).forEach(anotherSprint => {
				if (!anotherSprint.isHideContent() && anotherSprint.isWaitingLoadItems()) {
					results.push(anotherSprint.hideContent(anotherSprint.getContentContainer()));
				}
			});
			if (sprint.isHideContent()) {
				results.push(sprint.showContent(sprint.getContentContainer()));
			}
			return Promise.all(results);
		}
	}

	function updateItemEpics(params)
	{
		const {
			epic,
			targetItems: selectedItems,
			groupId,
			requestSender,
			pullItem,
			itemEpicUpdateRequestIds,
			onSuccess,
			onError,
		} = params;
		const targetItems = Array.from(selectedItems);
		const itemIds = targetItems.map((targetItem) => targetItem.getId());
		const itemUpdateRevisions = new Map(
			targetItems.map((targetItem) => [
				String(targetItem.getId()),
				pullItem.getItemUpdateRevision(targetItem.getId()),
			]),
		);
		const epicId = epic ? epic.id : 0;
		const requestId = main_core.Text.getRandom();

		targetItems.forEach((targetItem) => {
			const itemId = targetItem.getId();

			itemEpicUpdateRequestIds.set(String(itemId), requestId);
			pullItem.addRequestIdToSkipUpdating(itemId, requestId);
		});

		return requestSender.updateItemEpics({
			itemIds,
			epicId,
			requestId,
		})
			.then(() => {
				const itemsToApply = [];
				let hasCurrentRequest = false;
				targetItems.forEach((targetItem) => {
					const itemId = targetItem.getId();
					const itemKey = String(itemId);
					if (itemEpicUpdateRequestIds.get(itemKey) !== requestId)
					{
						pullItem.cleanRequestIdToSkipUpdating(itemId, requestId);

						return;
					}

					hasCurrentRequest = true;
					itemEpicUpdateRequestIds.delete(itemKey);
					if (pullItem.getItemUpdateRevision(itemId) === itemUpdateRevisions.get(itemKey))
					{
						itemsToApply.push(targetItem);
					}
				});

				pullItem.onItemsUpdated(itemIds.map((id) => ({ id, groupId })));
				itemsToApply.forEach((item) => item.setEpic(epic));

				if (hasCurrentRequest)
				{
					onSuccess?.();
				}
			})
			.catch((response) => {
				let hasCurrentRequest = false;

				targetItems.forEach((targetItem) => {
					const itemId = targetItem.getId();
					const itemKey = String(itemId);
					if (itemEpicUpdateRequestIds.get(itemKey) === requestId)
					{
						hasCurrentRequest = true;
						itemEpicUpdateRequestIds.delete(itemKey);
					}

					pullItem.cleanRequestIdToSkipUpdating(itemId, requestId);
				});

				pullItem.onItemsUpdated(itemIds.map((id) => ({ id, groupId })));

				if (hasCurrentRequest)
				{
					requestSender.showErrorAlert(response);
					onError?.();
				}
			})
		;
	}

	const PANEL_SELECTOR = '.tasks-scrum__action-panel';
	const MOVE_BUTTON_SELECTORS = ['.tasks-scrum__action-panel--btn-move', '.tasks-scrum__action-panel--btn-sprint', '.tasks-scrum__action-panel--btn-backlog'];
	const AVAILABLE_MOVE_BUTTON_SELECTOR = MOVE_BUTTON_SELECTORS.map(selector => `${selector}:not(:disabled)`).join(',');
	const DIALOG_TRIGGER_SELECTORS = {
		attachment: '.tasks-scrum__action-panel--btn-attachment',
		tags: '.tasks-scrum__action-panel--btn-tags',
		epic: '.tasks-scrum__action-panel--btn-epics'
	};
	class ActionPanel extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.ActionPanel');
			this.entity = params.entity;
			this.item = params.item;
			this.bindElement = this.item.getNode();
			this.itemList = {
				...{
					task: {
						activity: false
					},
					attachment: {
						activity: false
					},
					dod: {
						activity: false
					},
					move: {
						activity: false
					},
					sprint: {
						activity: false
					},
					backlog: {
						activity: false
					},
					tags: {
						activity: false
					},
					epic: {
						activity: false
					},
					decomposition: {
						activity: false
					},
					remove: {
						activity: false
					}
				},
				...params.itemList
			};
			this.node = null;
			this.isBlockBlur = false;
			this.hintManager = null;
			this.focusZone = null;
			this.dialogTriggers = new Map();
			this.observeBindElement();
		}
		show() {
			this.node = this.calculatePanelPosition(this.createActionPanel());
			this.bindItems();
			this.collectDialogTriggers();
			this.hintManager = BX.UI.Hint.createInstance({
				popupParameters: {
					closeByEsc: true,
					autoHide: true,
					animation: null
				}
			});
			this.hintManager.init(this.node);
			main_core.Dom.append(this.node, document.body);
			this.activateFocusZone();
		}
		destroy() {
			this.deactivateFocusZone();
			main_core.Dom.remove(this.node);
			this.node = null;
			this.dialogTriggers.clear();
			if (this.observer) {
				this.observer.disconnect();
			}
			this.hideHint();
			this.emit('onDestroy');
		}
		hideHint() {
			if (this.hintManager) {
				this.hintManager.hide();
			}
		}
		collectDialogTriggers() {
			Object.entries(DIALOG_TRIGGER_SELECTORS).forEach(([surface, selector]) => {
				const trigger = this.node.querySelector(selector);
				if (trigger) {
					this.dialogTriggers.set(surface, trigger);
				}
			});
		}
		setDialogTriggerState(surface, expanded) {
			const trigger = this.dialogTriggers.get(surface);
			if (!trigger) {
				return;
			}
			main_core.Dom.attr(trigger, 'aria-expanded', expanded ? 'true' : 'false');
		}
		activateFocusZone() {
			const {
				FocusKeys,
				FocusZone
			} = BX.UI.Accessibility;
			this.focusZone = new FocusZone(this.node.querySelector(PANEL_SELECTOR), {
				bindKeys: FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd
			});
			this.focusZone.activate();
		}
		deactivateFocusZone() {
			if (this.focusZone) {
				this.focusZone.deactivate();
				this.focusZone = null;
			}
		}
		setInitialFocus() {
			const target = this.node.querySelector(AVAILABLE_MOVE_BUTTON_SELECTOR) || this.node.querySelector(PANEL_SELECTOR);
			target.focus();
		}
		hasFocusInside() {
			return Boolean(this.node && this.node.contains(document.activeElement));
		}
		getNode() {
			return this.node;
		}
		getItem() {
			return this.item;
		}
		getDecompositionHint() {
			if (this.entity.isBacklog() && !this.item.isEditAllowed()) {
				return main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_ACCESS_DENIED_HINT');
			}
			return this.entity.isBacklog() ? main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_BACKLOG_HINT') : main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_SPRINT_HINT');
		}
		createActionPanel() {
			let task = '';
			let attachment = '';
			let dod = '';
			let move = '';
			let sprint = '';
			let backlog = '';
			let tags = '';
			let epic = '';
			let decomposition = '';
			let remove = '';
			const baseBtnClass = 'tasks-scrum__action-panel--btn';
			const arrowClass = 'tasks-scrum__action-panel--btn-with-arrow';
			const selected = main_core.Tag.render`
			<div class="tasks-scrum__action-panel--selected-btn tasks-scrum__action-panel--btn-selected">
				<span class="tasks-scrum__action-panel--text" aria-hidden="true">
					${this.getSelectedText(this.entity.getGroupModeItems().size)}
				</span>
				<button
					type="button"
					class="tasks-scrum__action-panel--icon tasks-scrum__action-panel--unselect-btn"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ACTION_PANEL_UNSELECT_ALL'))}"
					data-testid="tasks-scrum-action-panel-unselect-btn"
				></button>
			</div>
			<div class="tasks-scrum__action-panel--separator"></div>
		`;
			if (this.itemList.task.activity) {
				const disableClass = this.itemList.task.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.task.disable === true ? 'disabled' : '';
				task = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-task ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TASK_HINT')}" data-hint-no-icon
					data-testid="tasks-scrum-action-panel-task-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--icon"></span>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TASK')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.attachment.activity) {
				const disableClass = this.itemList.attachment.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.attachment.disable === true ? 'disabled' : '';
				attachment = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-attachment ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_FILE_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_FILE_HINT'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-attachment-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--icon"></span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.dod.activity) {
				const disableClass = this.itemList.dod.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.dod.disable === true ? 'disabled' : '';
				dod = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-dod ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DOD_HINT_NEW')}" data-hint-no-icon
					data-testid="tasks-scrum-action-panel-dod-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DOD')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.move.activity) {
				const disableClass = this.itemList.move.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.move.disable === true ? 'disabled' : '';
				move = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-move ${arrowClass} ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_BUTTON_LABEL'))}"
					aria-haspopup="menu"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-move-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.sprint.activity) {
				const disableClass = this.itemList.sprint.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.sprint.disable === true ? 'disabled' : '';
				const sprintArrowClass = this.itemList.sprint.multiple === true ? arrowClass : '';
				const sprintPopupAttr = this.itemList.sprint.multiple === true ? 'aria-haspopup="menu"' : '';
				const sprintExpandedAttr = this.itemList.sprint.multiple === true ? 'aria-expanded="false"' : '';
				sprint = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-sprint ${sprintArrowClass} ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT_HINT'))}"
					${sprintPopupAttr}
					${sprintExpandedAttr}
					data-testid="tasks-scrum-action-panel-sprint-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.backlog.activity) {
				const disableClass = this.itemList.backlog.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.backlog.disable === true ? 'disabled' : '';
				backlog = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-backlog ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG_HINT'))}"
					data-testid="tasks-scrum-action-panel-backlog-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.tags.activity) {
				const disableClass = this.itemList.tags.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.tags.disable === true ? 'disabled' : '';
				tags = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-tags ${arrowClass} ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAG_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAG_HINT'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-tags-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAGS')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.epic.activity) {
				const disableClass = this.itemList.epic.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.epic.disable === true ? 'disabled' : '';
				epic = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-epics ${arrowClass} ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC_HINT'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-epic-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.decomposition.activity) {
				const disableClass = this.itemList.decomposition.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.decomposition.disable === true ? 'disabled' : '';
				const decClass = this.entity.isBacklog() ? 'tasks-scrum__action-panel--btn-decomposition-backlog' : 'tasks-scrum__action-panel--btn-decomposition-sprint';
				const hintText = this.getDecompositionHint();

				// a disabled button gets no pointer events, so the hint lives on the holder around it
				decomposition = main_core.Tag.render`
				<span class="tasks-scrum__action-panel--btn-hint" data-hint="${hintText}" data-hint-no-icon>
					<button
						type="button"
						class="${baseBtnClass} ${decClass} ${disableClass}"
						aria-label="${main_core.Text.encode(hintText)}"
						data-testid="tasks-scrum-action-panel-decomposition-btn"
						${disabledAttr}
					>
						<span class="tasks-scrum__action-panel--icon"></span>
					</button>
				</span>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
			}
			if (this.itemList.remove.activity) {
				const disableClass = this.itemList.remove.disable === true ? '--disabled' : '';
				const disabledAttr = this.itemList.remove.disable === true ? 'disabled' : '';
				remove = main_core.Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-remove ${disableClass}"
					data-hint="${main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_REMOVE_HINT')}" data-hint-no-icon
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_REMOVE_HINT'))}"
					data-testid="tasks-scrum-action-panel-remove-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--icon"></span>
				</button>
			`;
			}
			return main_core.Tag.render`
			<div class="tasks-scrum__action-panel--container tasks-scrum__action-panel--scope">
				<div
					class="tasks-scrum__action-panel"
					role="toolbar"
					tabindex="-1"
					aria-label="${main_core.Text.encode(ActionPanel.getPanelLabel(this.entity.getGroupModeItems().size))}"
					data-testid="tasks-scrum-action-panel"
				>
					${selected}
					${task}
					${attachment}
					${dod}
					${move}
					${sprint}
					${backlog}
					${tags}
					${epic}
					${decomposition}
					${remove}
				</div>
			</div>
		`;
		}
		bindItems() {
			main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--unselect-btn'), 'click', () => this.emit('unSelect'));
			if (this.itemList.task.activity && this.itemList.task.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-task'), 'click', this.itemList.task.callback);
			}
			if (this.itemList.attachment.activity && this.itemList.attachment.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-attachment'), 'click', this.itemList.attachment.callback);
			}
			if (this.itemList.dod.activity && this.itemList.dod.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-dod'), 'click', this.itemList.dod.callback);
			}
			if (this.itemList.move.activity && this.itemList.move.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-move'), 'click', this.itemList.move.callback);
			}
			if (this.itemList.sprint.activity && this.itemList.sprint.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-sprint'), 'click', this.itemList.sprint.callback);
			}
			if (this.itemList.backlog.activity && this.itemList.backlog.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-backlog'), 'click', this.itemList.backlog.callback);
			}
			if (this.itemList.tags.activity && this.itemList.tags.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-tags'), 'click', this.itemList.tags.callback);
			}
			if (this.itemList.epic.activity && this.itemList.epic.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-epics'), 'click', this.itemList.epic.callback);
			}
			if (this.itemList.decomposition.activity && this.itemList.decomposition.disable !== true) {
				const decClass = this.entity.isBacklog() ? 'tasks-scrum__action-panel--btn-decomposition-backlog' : 'tasks-scrum__action-panel--btn-decomposition-sprint';
				main_core.Event.bind(this.node.querySelector('.' + decClass), 'click', this.itemList.decomposition.callback);
			}
			if (this.itemList.remove.activity && this.itemList.remove.disable !== true) {
				main_core.Event.bind(this.node.querySelector('.tasks-scrum__action-panel--btn-remove'), 'click', this.itemList.remove.callback);
			}
		}
		getSelectedText(number) {
			return main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SELECTED') + parseInt(number, 10);
		}
		static getPanelLabel(number) {
			return main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ACTION_PANEL_LABEL', {
				'#count#': parseInt(number, 10)
			});
		}
		observeBindElement() {
			if (main_core.Type.isUndefined(IntersectionObserver)) {
				return;
			}
			this.observer = new IntersectionObserver(entries => {
				if (entries[0].isIntersecting === true) {
					this.displayPanel();
				} else {
					this.hidePanel();
				}
			}, {
				threshold: [0]
			});
			this.observer.observe(this.bindElement);
		}
		displayPanel() {
			if (!main_core.Dom.isShown(this.getNode())) {
				main_core.Dom.style(this.getNode(), 'display', 'block');
			}
		}
		hidePanel() {
			if (this.hasFocusInside()) {
				this.returnFocusFromPanel();
			}
			if (main_core.Dom.isShown(this.getNode())) {
				main_core.Dom.style(this.getNode(), 'display', 'none');
			}
		}
		returnFocusFromPanel() {
			const {
				InteractivityChecker
			} = BX.UI.Accessibility;
			const preferredTargets = [this.item.getNode(), this.entity.getListItemsNode()];
			const focusTarget = preferredTargets.find(target => {
				return Boolean(target && target.isConnected && InteractivityChecker.isFocusable(target));
			});
			if (focusTarget) {
				focusTarget.focus({
					preventScroll: true
				});
				return;
			}
			const entityNode = this.entity.getNode();
			if (!entityNode || !entityNode.isConnected) {
				return;
			}
			const entityFocusTarget = [...entityNode.querySelectorAll('button, a[href], input, [tabindex]')].find(target => InteractivityChecker.isFocusable(target));
			if (entityFocusTarget) {
				entityFocusTarget.focus({
					preventScroll: true
				});
			}
		}
		calculatePanelPosition(panel) {
			const position = main_core.Dom.getPosition(this.bindElement);
			const top = `${position.top}px`;
			let left = `${position.left}px`;
			const fakePanel = panel.cloneNode(true);
			main_core.Dom.style(fakePanel, 'visibility', 'hidden');
			main_core.Dom.style(fakePanel, 'top', `${position.top}px`);
			main_core.Dom.style(fakePanel, 'left', `${position.left}px`);
			main_core.Dom.append(fakePanel, document.body);
			if (this.isPanelWiderThanViewport(fakePanel)) {
				const fakePanelRect = fakePanel.getBoundingClientRect();
				const windowWidth = window.innerWidth || document.documentElement.clientWidth;
				left = `${fakePanelRect.left - (fakePanelRect.right - windowWidth + 40)}px`;
			}
			main_core.Dom.remove(fakePanel);
			main_core.Dom.style(panel, 'top', top);
			main_core.Dom.style(panel, 'left', left);
			main_core.Dom.style(panel, 'zIndex', 1100);
			this.removeLastSeparator(panel);
			return panel;
		}
		isPanelWiderThanViewport(element) {
			const rect = element.getBoundingClientRect();
			const windowWidth = window.innerWidth || document.documentElement.clientWidth;
			return rect.right > windowWidth;
		}
		calculatePanelTopPosition() {
			if (!this.getNode()) {
				return;
			}
			const position = main_core.Dom.getPosition(this.bindElement);
			main_core.Dom.style(this.getNode(), 'top', `${position.top}px`);
		}
		removeLastSeparator(panel) {
			const actionPanel = panel.querySelector('.tasks-scrum__action-panel');
			if (main_core.Dom.hasClass(actionPanel.lastElementChild, 'tasks-scrum__action-panel--separator')) {
				main_core.Dom.remove(actionPanel.lastElementChild);
			}
		}
	}

	class SearchArrows extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.SearchArrows');
			this.list = params.list;
			this.currentPosition = parseInt(params.currentPosition, 10);
			this.node = null;
			this.closeButton = null;
			this.previousButton = null;
			this.nextButton = null;
			this.positionNode = null;
			this.announcer = null;
			this.activated = false;
			this.handlers = {
				close: this.onClose.bind(this),
				prev: this.onPrev.bind(this),
				next: this.onNext.bind(this),
				keyDown: this.onKeyDown.bind(this)
			};
		}
		render() {
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__item--nav-linked tasks-scrum__scope"
				role="group"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASKS_NAVIGATION_LABEL'))}"
			>
				<button
					type="button"
					class="tasks-scrum__item--nav-linked-close"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_CLOSE'))}"
				></button>
				<div class="tasks-scrum__item--nav-linked-block">
					<button
						type="button"
						class="tasks-scrum__item--nav-linked-prev"
						aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_PREVIOUS'))}"
					></button>
					<div class="tasks-scrum__item--nav-linked-num-container --visible" aria-hidden="true">
						<div class="tasks-scrum__item--nav-linked-num">${this.currentPosition}/${this.list.size}</div>
					</div>
					<button
						type="button"
						class="tasks-scrum__item--nav-linked-next"
						aria-label="${main_core.Text.encode(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_NEXT'))}"
					></button>
				</div>
			</div>
		`;
			this.closeButton = this.node.querySelector('.tasks-scrum__item--nav-linked-close');
			this.previousButton = this.node.querySelector('.tasks-scrum__item--nav-linked-prev');
			this.nextButton = this.node.querySelector('.tasks-scrum__item--nav-linked-next');
			this.positionNode = this.node.querySelector('.tasks-scrum__item--nav-linked-num');
			main_core.Event.bind(this.closeButton, 'click', this.handlers.close);
			main_core.Event.bind(this.previousButton, 'click', this.handlers.prev);
			main_core.Event.bind(this.nextButton, 'click', this.handlers.next);
			main_core.Event.bind(this.node, 'keydown', this.handlers.keyDown);
			return this.node;
		}

		/**
		 * Entry into the mode: the close button takes focus even when the mode was opened by pointer,
		 * because the widget is the last node of the body and a keyboard user would otherwise reach it
		 * only by walking the whole page.
		 */
		activate() {
			if (this.activated || !this.node || !this.node.isConnected) {
				return;
			}
			this.activated = true;
			this.closeButton.focus({
				preventScroll: true
			});
			this.announcePosition();
		}
		getNode() {
			return this.node;
		}
		updateCurrentPosition(value) {
			const position = parseInt(value, 10);
			if (!this.node || position === this.currentPosition) {
				return;
			}
			this.currentPosition = position;
			this.positionNode.textContent = `${this.currentPosition}/${this.list.size}`;
			this.announcePosition();
		}
		remove() {
			if (!this.node) {
				return;
			}
			main_core.Event.unbind(this.closeButton, 'click', this.handlers.close);
			main_core.Event.unbind(this.previousButton, 'click', this.handlers.prev);
			main_core.Event.unbind(this.nextButton, 'click', this.handlers.next);
			main_core.Event.unbind(this.node, 'keydown', this.handlers.keyDown);
			main_core.Dom.remove(this.node);
			this.node = null;
			this.closeButton = null;
			this.previousButton = null;
			this.nextButton = null;
			this.positionNode = null;
			if (this.announcer) {
				this.announcer.destroy();
				this.announcer = null;
			}
		}
		onClose() {
			this.emit('close');
		}
		onPrev() {
			this.emit('prev');
		}
		onNext() {
			this.emit('next');
		}
		onKeyDown(event) {
			if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat) {
				return;
			}
			if (event.key === 'ArrowLeft') {
				event.preventDefault();
				this.onPrev();
			}
			if (event.key === 'ArrowRight') {
				event.preventDefault();
				this.onNext();
			}
		}
		announcePosition() {
			if (!this.announcer) {
				this.announcer = this.createAnnouncer();
			}
			this.announcer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_POSITION', {
				'#CURRENT#': this.currentPosition,
				'#TOTAL#': this.list.size
			}));
		}
		createAnnouncer() {
			return new ui_a11y.LiveAnnouncer();
		}
	}

	const LINKED_TASK_TRIGGER_SELECTOR = '.tasks-scrum__item--link';
	const SearchStopReason = {
		closeButton: 'closeButton',
		escape: 'escape',
		triggerToggle: 'triggerToggle',
		outsidePointer: 'outsidePointer',
		dragStart: 'dragStart',
		empty: 'empty',
		error: 'error',
		superseded: 'superseded',
		contextMutation: 'contextMutation'
	};
	const State = {
		idle: 'idle',
		pending: 'pending',
		active: 'active'
	};
	const FocusPolicy = {
		initiator: 'initiator',
		eventTarget: 'eventTarget',
		baseCard: 'baseCard',
		container: 'container',
		none: 'none'
	};

	// TPL-02: the reason decides the preferred target, the chain is walked only when the focus is lost
	const REASON_FOCUS_POLICY = {
		[SearchStopReason.closeButton]: FocusPolicy.initiator,
		[SearchStopReason.escape]: FocusPolicy.initiator,
		[SearchStopReason.empty]: FocusPolicy.initiator,
		[SearchStopReason.error]: FocusPolicy.initiator,
		[SearchStopReason.triggerToggle]: FocusPolicy.eventTarget,
		[SearchStopReason.outsidePointer]: FocusPolicy.eventTarget,
		[SearchStopReason.dragStart]: FocusPolicy.baseCard,
		[SearchStopReason.contextMutation]: FocusPolicy.container,
		[SearchStopReason.superseded]: FocusPolicy.none
	};
	const VIEWPORT_GAP = 8;
	const NO_OPERATION = 0;
	class SearchItems extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.SearchItems');
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
			this.scroller = new Scroller({
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage
			});
			this.state = State.idle;
			this.operationCounter = NO_OPERATION;
			this.operationId = NO_OPERATION;
			this.baseItemId = null;
			this.trigger = null;
			this.list = new Set();
			this.currentIndex = 0;
			this.arrows = null;
			this.lastPosition = null;
			this.pendingPositionFrame = null;
			this.adjustPositionHandler = this.schedulePositionUpdate.bind(this);
		}

		/**
		 * Opens a new attempt: the previous one is invalidated, so its answer becomes stale
		 * and its focus is never restored over the new entry (TPL-02, superseded).
		 */
		begin(baseItem, trigger) {
			this.stop(SearchStopReason.superseded);
			this.operationCounter++;
			this.operationId = this.operationCounter;
			this.state = State.pending;
			this.baseItemId = baseItem.getId();
			this.trigger = trigger;
			return this.operationId;
		}
		isCurrentOperation(operationId) {
			return this.operationId !== NO_OPERATION && this.operationId === operationId;
		}
		getOperationId() {
			return this.operationId;
		}
		start(operationId, startItem, linkedItemIds) {
			if (!this.isCurrentOperation(operationId)) {
				return false;
			}

			// the operation is already started: a second mount would orphan the widget of the first one
			if (this.isActive()) {
				return true;
			}
			this.setList(linkedItemIds);
			if (this.list.size === 0) {
				return false;
			}
			this.state = State.active;

			// the layout settles before the fade, so the scroll goes first and the fade comes last
			if (!this.isBacklogItem(startItem)) {
				this.scroller.scrollToItem(this.getCurrent());
			}
			if (!startItem.isDisabled()) {
				this.updateCurrentIndexByItem(startItem);
			}
			this.list.forEach(item => {
				item.activateLinkedMode();
			});
			this.fadeOutAll();
			this.showArrows();
			return true;
		}

		/**
		 * Idempotent: invalidates the operation, undoes the mode and applies the focus policy of
		 * the reason (TPL-02). With deferFocus the returned one-shot restores the focus later.
		 */
		stop(reason, options = {}) {
			if (!this.isRunning()) {
				return () => {};
			}
			const session = {
				trigger: this.trigger,
				baseItemId: this.baseItemId
			};
			this.state = State.idle;
			this.operationId = NO_OPERATION;
			this.baseItemId = null;
			this.trigger = null;
			this.currentIndex = 0;
			this.fadeInAll();
			this.cleanList();
			this.removeArrows();
			let restored = false;
			const restoreFocus = () => {
				if (restored) {
					return;
				}
				restored = true;
				this.applyFocusPolicy(reason, session, options.focusTarget);
			};
			if (options.deferFocus === true) {
				return restoreFocus;
			}
			restoreFocus();
			return restoreFocus;
		}
		setList(linkedItemIds) {
			this.list = new Set();
			const items = this.entityStorage.getAllItems();
			linkedItemIds.forEach(itemId => {
				if (items.has(itemId)) {
					this.list.add(items.get(itemId));
				}
			});
		}
		isActive() {
			return this.state === State.active;
		}
		isRunning() {
			return this.state === State.pending || this.state === State.active;
		}
		isBacklogItem(item) {
			return this.entityStorage.getBacklog().hasItem(item);
		}
		getCurrent() {
			return [...this.list.values()][this.currentIndex];
		}
		updateCurrentIndexByItem(inputItem) {
			this.deactivateCurrent();
			[...this.list.values()].forEach((item, index) => {
				if (inputItem.getId() === item.getId()) {
					this.currentIndex = index;
				}
			});
			this.updateArrows();
			this.activateCurrent(this.getCurrent());
		}
		moveToPrev() {
			this.deactivateCurrent();
			this.currentIndex--;
			if (this.currentIndex < 0) {
				this.currentIndex = this.list.size - 1;
			}
			this.updateArrows();
			const currentItem = this.getCurrent();
			this.scroller.scrollToItem(currentItem);
			this.activateCurrent(currentItem);
		}
		moveToNext() {
			this.deactivateCurrent();
			this.currentIndex++;
			if (this.currentIndex === this.list.size) {
				this.currentIndex = 0;
			}
			this.updateArrows();
			const currentItem = this.getCurrent();
			this.scroller.scrollToItem(currentItem);
			this.activateCurrent(currentItem);
		}
		activateCurrent(item) {
			item?.activateCurrentLinkedMode();
		}
		deactivateCurrent() {
			this.list.forEach(item => {
				item.deactivateCurrentLinkedMode();
			});
		}
		fadeOutAll() {
			this.entityStorage.getBacklog().fadeOut();
			const activeSprint = this.entityStorage.getActiveSprint();
			if (activeSprint) {
				activeSprint.fadeOut();
				if (activeSprint.isHideContent()) {
					activeSprint.toggleVisibilityContent(activeSprint.getContentContainer());
				}
			}
			this.entityStorage.getPlannedSprints().forEach(sprint => {
				sprint.fadeOut();
				if (sprint.isHideContent()) {
					sprint.toggleVisibilityContent(sprint.getContentContainer());
				}
			});
		}
		fadeInAll() {
			this.entityStorage.getBacklog().fadeIn();
			const activeSprint = this.entityStorage.getActiveSprint();
			if (activeSprint) {
				activeSprint.fadeIn();
			}
			this.entityStorage.getPlannedSprints().forEach(sprint => {
				sprint.fadeIn();
			});
		}
		deactivateGroupMode() {
			this.entityStorage.getBacklog().deactivateGroupMode();
			const activeSprint = this.entityStorage.getActiveSprint();
			if (activeSprint) {
				activeSprint.deactivateGroupMode();
			}
			this.entityStorage.getPlannedSprints().forEach(sprint => {
				sprint.deactivateGroupMode();
			});
		}
		showArrows() {
			this.arrows = new SearchArrows({
				currentPosition: this.currentIndex + 1,
				list: this.list
			});
			this.lastPosition = null;
			this.arrows.subscribe('close', this.onCloseRequested.bind(this));
			this.arrows.subscribe('prev', this.moveToPrev.bind(this));
			this.arrows.subscribe('next', this.moveToNext.bind(this));
			main_core.Dom.append(this.arrows.render(), document.body);
			this.adjustArrowsPosition();
			this.arrows.activate();
			this.startPositionTracking();
		}
		updateArrows() {
			if (this.arrows) {
				this.arrows.updateCurrentPosition(this.currentIndex + 1);
			}
		}
		adjustArrowsPosition() {
			if (!this.arrows) {
				return;
			}
			const arrowsNode = this.arrows.getNode();
			const arrowsRect = main_core.Dom.getPosition(arrowsNode);
			const backlogRect = main_core.Dom.getPosition(this.entityStorage.getBacklog().getNode());
			const top = backlogRect.height / 2 + (backlogRect.top - arrowsRect.height);
			const left = backlogRect.left - (arrowsRect.width / 2 + 16);
			const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
			const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
			const nextTop = this.keepInViewport(top, arrowsRect.height, window.scrollY, viewportHeight);
			const nextLeft = this.keepInViewport(left, arrowsRect.width, window.scrollX, viewportWidth);
			if (this.lastPosition && this.lastPosition.top === nextTop && this.lastPosition.left === nextLeft) {
				return;
			}
			this.lastPosition = {
				top: nextTop,
				left: nextLeft
			};
			main_core.Dom.style(arrowsNode, {
				top: `${nextTop}px`,
				left: `${nextLeft}px`
			});
		}
		schedulePositionUpdate() {
			if (this.pendingPositionFrame !== null) {
				return;
			}
			this.pendingPositionFrame = requestAnimationFrame(() => {
				this.pendingPositionFrame = null;
				this.adjustArrowsPosition();
			});
		}

		/**
		 * The widget keeps the document coordinates it always had, but the value is pulled back into
		 * the visible part of the page: the entry happens on a page still smoothly scrolling.
		 */
		keepInViewport(position, size, scroll, viewportSize) {
			const min = scroll + VIEWPORT_GAP;
			const max = scroll + viewportSize - size - VIEWPORT_GAP;
			return Math.max(min, Math.min(position, max));
		}
		startPositionTracking() {
			main_core.Event.bind(window, 'resize', this.adjustPositionHandler);
			main_core.Event.bind(window, 'scroll', this.adjustPositionHandler);
			this.planBuilder.subscribe('sprintsScroll', this.adjustPositionHandler);
		}
		stopPositionTracking() {
			main_core.Event.unbind(window, 'resize', this.adjustPositionHandler);
			main_core.Event.unbind(window, 'scroll', this.adjustPositionHandler);
			this.planBuilder.unsubscribe('sprintsScroll', this.adjustPositionHandler);
			if (this.pendingPositionFrame !== null) {
				cancelAnimationFrame(this.pendingPositionFrame);
				this.pendingPositionFrame = null;
			}
		}
		cleanList() {
			this.list.forEach(item => item.deactivateLinkedMode());
			this.list = new Set();
		}
		removeArrows() {
			if (!this.arrows) {
				return;
			}
			this.stopPositionTracking();
			this.arrows.remove();
			this.arrows = null;
			this.lastPosition = null;
		}
		onCloseRequested() {
			this.emit('stopRequested', {
				operationId: this.operationId,
				reason: SearchStopReason.closeButton,
				focusTarget: null
			});
		}
		applyFocusPolicy(reason, session, focusTarget) {
			const policy = REASON_FOCUS_POLICY[reason];
			if (policy === FocusPolicy.none || !this.isFocusLost()) {
				return;
			}
			const target = this.resolveFocusTarget(policy, session, focusTarget);
			if (target) {
				ui_a11y.FocusNavigator.focusTarget(target);
				return;
			}
			const scrumContainer = this.planBuilder.getScrumContainer();
			if (scrumContainer) {
				ui_a11y.FocusNavigator.focusContainer(scrumContainer);
			}
		}

		/**
		 * The focus counts as lost on body, on nothing and on a node the mode has already unmounted.
		 * A focus standing on a live node is an achieved result and is never overridden.
		 */
		isFocusLost() {
			if (ui_a11y.FocusNavigator.isFocusLost()) {
				return true;
			}
			return !ui_a11y.FocusNavigator.getActiveElement().isConnected;
		}
		resolveFocusTarget(policy, session, focusTarget) {
			if (policy === FocusPolicy.container) {
				return null;
			}
			if (policy === FocusPolicy.eventTarget && ui_a11y.InteractivityChecker.isFocusable(focusTarget)) {
				return focusTarget;
			}
			const baseItem = this.findBaseItem(session.baseItemId);
			const baseItemNode = baseItem ? baseItem.getNode() : null;
			if (policy !== FocusPolicy.baseCard) {
				if (ui_a11y.InteractivityChecker.isFocusable(session.trigger)) {
					return session.trigger;
				}
				const trigger = baseItemNode ? baseItemNode.querySelector(LINKED_TASK_TRIGGER_SELECTOR) : null;
				if (ui_a11y.InteractivityChecker.isFocusable(trigger)) {
					return trigger;
				}
			}
			return ui_a11y.InteractivityChecker.isFocusable(baseItemNode) ? baseItemNode : null;
		}
		findBaseItem(baseItemId) {
			return baseItemId ? this.entityStorage.findItemByItemId(baseItemId) : null;
		}
		isClickInside(node) {
			let isClickInside = false;
			const backlog = this.entityStorage.getBacklog();
			if (backlog.getNode().contains(node)) {
				isClickInside = true;
			}
			const activeSprint = this.entityStorage.getActiveSprint();
			if (activeSprint && activeSprint.getNode().contains(node)) {
				isClickInside = true;
			}
			if (this.arrows && this.arrows.getNode().contains(node)) {
				isClickInside = true;
			}
			this.entityStorage.getPlannedSprints().forEach(sprint => {
				if (sprint.getNode().contains(node)) {
					isClickInside = true;
				}
			});
			return isClickInside;
		}
	}

	class SprintMover {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
			this.bindHandlers();
		}
		bindHandlers() {
			this.planBuilder.subscribe('setDraggable', this.onSetDraggable.bind(this));

			//this.planBuilder.subscribe('sprintMove', this.onSprintMove.bind(this))
		}
		onSetDraggable(baseEvent) {
			// this.draggableSprints = new Draggable({
			// 	container: this.sprintsNode.querySelector('.tasks-scrum__sprints--planned'),
			// 	draggable: '.tasks-scrum-sprint',
			// 	dragElement: '.tasks-scrum-sprint-dragndrop',
			// 	type: Draggable.DROP_PREVIEW,
			// });
			// this.draggableSprints.subscribe('end', (baseEvent) => {
			// 	const dragEndEvent = baseEvent.getData();
			// 	this.emit('sprintMove', dragEndEvent);
			// });
		}
		onSprintMove(baseEvent) {
			const dragEndEvent = baseEvent.getData();
			if (!dragEndEvent.endContainer) {
				return;
			}
			this.requestSender.updateSprintSort({
				sortInfo: this.calculateSprintSort()
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		calculateSprintSort(increment = 0) {
			const listSortInfo = {};
			const sprints = this.entityStorage.getPlannedSprints();
			let sort = 1 + increment;
			sprints.forEach(sprint => {
				sprint.setSort(sort);
				listSortInfo[sprint.getId()] = {
					sort: sort
				};
				sort++;
			});
			return listSortInfo;
		}
	}

	const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';
	function getFocusedNode() {
		return ui_a11y.FocusNavigator.isFocusLost() ? null : ui_a11y.FocusNavigator.getActiveElement();
	}
	class SprintSidePanel extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.SprintSidePanel');
			this.sidePanel = params.sidePanel;
			this.groupId = parseInt(params.groupId, 10);
			this.views = params.views;
			this.pathToBurnDown = params.pathToBurnDown ?? '';
		}
		showStartForm(sprint, opener = null) {
			const triggerNode = getFocusedNode();
			this.sidePanel.showByExtension('Sprint-Start-Form', {
				groupId: this.groupId,
				sprintId: sprint.getId(),
				opener
			}).then(extension => {
				if (extension) {
					const stopFocusReturn = this.returnFocusOnClose(triggerNode);
					extension.subscribe('afterStart', baseEvent => {
						stopFocusReturn();
						location.href = this.views.find(view => view.id === 'activeSprint')?.url;
					});
				}
			});
		}
		showCompletionForm(opener = null) {
			const triggerNode = getFocusedNode();
			this.sidePanel.showByExtension('Sprint-Completion-Form', {
				groupId: this.groupId,
				opener
			}).then(extension => {
				if (extension) {
					const stopFocusReturn = this.returnFocusOnClose(triggerNode);
					extension.subscribe('afterComplete', baseEvent => {
						stopFocusReturn();
						location.href = this.views.find(view => view.id === 'plan')?.url;
					});
					extension.subscribe('taskClick', baseEvent => {
						this.emit('showTask', baseEvent.getData());
					});
				}
			});
		}
		showBurnDownChart(sprint) {
			if (this.pathToBurnDown) {
				const triggerNode = getFocusedNode();
				this.sidePanel.openSidePanel(this.pathToBurnDown.replace('#sprint_id#', sprint.getId()));
				this.returnFocusOnClose(triggerNode);
			} else {
				throw new Error('Could not find a page to display the chart.');
			}
		}

		/**
		 * The slider gives the focus back to its own captured trigger, so this only covers what its trap
		 * leaves open: the focus was lost or stayed inside the closing slider. A trigger detached from the
		 * document is out of reach here as well: the guard below refuses it.
		 * Returns a canceller for the paths that leave the page after the action.
		 */
		returnFocusOnClose(triggerNode) {
			const sidePanel = this.sidePanel.getTopSidePanel();
			if (triggerNode === null || sidePanel === null) {
				return () => {};
			}
			const returnFocus = () => {
				const activeNode = ui_a11y.FocusNavigator.getActiveElement();
				const isFocusInsideSidePanel = activeNode !== null && sidePanel.getContainer().contains(activeNode);
				if ((ui_a11y.FocusNavigator.isFocusLost() || isFocusInsideSidePanel) && ui_a11y.InteractivityChecker.isFocusable(triggerNode)) {
					triggerNode.focus();
				}
			};
			main_core_events.EventEmitter.subscribeOnce(sidePanel, SLIDER_CLOSE_EVENT, returnFocus);
			return () => main_core_events.EventEmitter.unsubscribe(sidePanel, SLIDER_CLOSE_EVENT, returnFocus);
		}
	}

	class EntityCounters {
		#entitiesToUpdate = new Map();
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
		}
		updateCounters(entities) {
			if (entities.size === 0) {
				return;
			}
			const updateScheduled = this.#entitiesToUpdate.size > 0;
			entities.forEach((entity, entityId) => this.#entitiesToUpdate.set(entityId, entity));
			if (!updateScheduled) {
				Promise.resolve().then(() => {
					const entitiesToUpdate = this.#entitiesToUpdate;
					this.#entitiesToUpdate = new Map();
					this.#loadCounters(entitiesToUpdate);
				});
			}
		}
		#loadCounters(entities) {
			const requestData = {
				entityIds: [...entities.keys()]
			};
			this.requestSender.getEntityCounters(requestData).then(response => {
				Object.keys(response.data).forEach(entityId => {
					entityId = parseInt(entityId, 10);
					const entity = entities.get(entityId);
					const counters = response.data[entityId];
					entity.setStoryPoints(counters.storyPoints);
					entity.setNumberTasks(counters.numberTasks);
					if (entity.isActive()) {
						entity.setCompletedStoryPoints(counters.completedStoryPoints);
						entity.setUncompletedStoryPoints(counters.uncompletedStoryPoints);
					}
				});
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
	}

	function setTriggerExpanded(trigger, expanded) {
		if (!trigger || !trigger.isConnected) {
			return;
		}
		main_core.Dom.attr(trigger, 'aria-expanded', expanded ? 'true' : 'false');
	}
	function hasFocusInsidePopups(popups, doc) {
		const activeElement = doc.activeElement;
		if (!main_core.Type.isElementNode(activeElement)) {
			return false;
		}
		return popups.some(popup => popup.getPopupContainer().contains(activeElement));
	}
	function restoreFocusToTrigger(trigger, doc, closingContainer = null) {
		if (!trigger || !trigger.isConnected) {
			return;
		}
		const activeElement = doc.activeElement;
		const isFocusLost = !main_core.Type.isElementNode(activeElement) || activeElement === doc.body || !activeElement.isConnected;
		const isFocusInClosingWindow = Boolean(closingContainer) && main_core.Type.isElementNode(activeElement) && closingContainer.contains(activeElement);
		if (isFocusLost || isFocusInClosingWindow) {
			trigger.focus({
				preventScroll: true
			});
		}
	}

	const ITEM_NODE_SELECTOR = '.tasks-scrum__item[data-sort]';
	const MOVE_TO_ITEM_ENTITY_ID = 'scrum-item';
	const ITEM_SORT_STEP = 1024;
	const MOVE_TO_ITEM_TAB_ID = 'recents';
	const SORT_SYNC_RETRY_DELAY = 1000;
	class ItemMover extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.ItemMover');
			this.requestSender = params.requestSender;
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
			this.entityCounters = params.entityCounters;
			this.groupId = parseInt(params.groupId, 10);
			this.scroller = new Scroller({
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage
			});
			this.dragItems = new Set();
			this.lastOutContainer = null;
			this.moveToItemDialog = null;
			this.operationSnapshot = null;
			this.sortRequests = new Map();
			this.creatingSprint = false;
			this.bindHandlers();
		}
		bindHandlers() {
			this.planBuilder.subscribe('setDraggable', this.onSetDraggable.bind(this));
			this.planBuilder.subscribe('createSprintNode', baseEvent => {
				const sprint = baseEvent.getData();
				this.draggableItems.addContainer(sprint.getListItemsNode());
				this.draggableItems.addDropzone(sprint.getDropzone());
			});
		}
		onSetDraggable(baseEvent) {
			const backlog = this.entityStorage.getBacklog();
			const containers = [backlog.getListItemsNode()];
			const dropZones = [backlog.getDropzone(), this.planBuilder.getSprintDropzone()];
			this.entityStorage.getSprints().forEach(sprint => {
				if (!sprint.isDisabled()) {
					containers.push(sprint.getListItemsNode());
					if (sprint.getDropzone()) {
						dropZones.push(sprint.getDropzone());
					}
				}
			});
			this.draggableItems = new ui_draganddrop_draggable.Draggable({
				container: containers,
				dropzone: dropZones,
				draggable: '.tasks-scrum__item--drag',
				dragElement: '.tasks-scrum__item',
				type: ui_draganddrop_draggable.Draggable.CLONE,
				delay: 200
			});
			this.draggableItems.subscribe('beforeStart', this.onBeforeDragStart.bind(this));
			this.draggableItems.subscribe('start', this.onDragStart.bind(this));
			this.draggableItems.subscribe('end', this.onDragEnd.bind(this));
			this.draggableItems.subscribe('drop', this.onDropEnd.bind(this));
			this.draggableItems.subscribe('dropzone:enter', this.onDropZoneEnter.bind(this));
			this.draggableItems.subscribe('dropzone:out', this.onDropZoneOut.bind(this));
		}
		onBeforeDragStart(baseEvent) {
			const dragBeforeStartEvent = baseEvent.getData();
			if (!dragBeforeStartEvent.source) {
				return;
			}
			const sourceContainer = dragBeforeStartEvent.sourceContainer;
			if (main_core.Type.isUndefined(sourceContainer)) {
				baseEvent.preventDefault();
				return;
			}
			const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
			const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
			const itemId = this.getSavedItemId(sourceEntity, dragBeforeStartEvent.source.dataset.id);
			const item = sourceEntity && main_core.Type.isInteger(itemId) ? sourceEntity.getItems().get(itemId) : null;
			if (!item || item.isSubTask() || item.isDisabled()) {
				baseEvent.preventDefault();
				return;
			}
			const itemIdsToMove = this.getItemIdsToMove(sourceEntity, item);
			if (!this.areItemIdsSaved(sourceEntity, itemIdsToMove)) {
				baseEvent.preventDefault();
				this.announceMoveDeniedNotSaved();
				return;
			}
			if (item.isShownSubTasks()) {
				item.hideSubTasks();
			}
			this.dragItems.clear();
			sourceEntity.getGroupModeItems().forEach(selectedItem => {
				if (selectedItem.getId() !== item.getId()) {
					this.dragItems.add(selectedItem);
				}
			});
			const isMultipleDrag = this.dragItems.size > 0;
			if (isMultipleDrag) {
				this.addMultipleMode(item, this.dragItems);
			}
			this.entityStorage.getAllEntities().forEach(entity => {
				entity.deactivateGroupMode();
				entity.getItems().forEach(entityItem => {
					if (entityItem.isShownSubTasks()) {
						entityItem.hideSubTasks();
					}
				});
			});
			this.emit('dragStart');
		}
		onDragStart(baseEvent) {
			this.planBuilder.blockScrumContainerSelect();
			const dragStartEvent = baseEvent.getData();
			const sourceContainer = dragStartEvent.sourceContainer;
			const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
			const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
			this.entityStorage.getAllEntities().forEach(entity => {
				if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId()) {
					if (entity.isEmpty()) {
						entity.showDropzone();
						entity.hideEmptySearchStub();
						entity.hideBlank();
					}
				}
			});
		}
		onDragEnd(baseEvent) {
			const dragEndEvent = baseEvent.getData();
			const itemNode = dragEndEvent.source;
			const itemId = parseInt(itemNode.dataset.id, 10);
			const item = this.entityStorage.findItemByItemId(itemId);
			if (!item) {
				return;
			}
			const isMultipleDrag = this.dragItems.size > 0;
			if (isMultipleDrag) {
				this.removeMultipleMode(item, this.dragItems);
			}
			this.planBuilder.unblockScrumContainerSelect();
			const sourceContainer = dragEndEvent.sourceContainer;
			let endContainer = dragEndEvent.endContainer;
			if (!endContainer) {
				if (this.isDropToZone) {
					this.isDropToZone = false;
				} else {
					endContainer = this.lastOutContainer;
				}
			}
			this.lastOutContainer = null;
			if (!endContainer) {
				baseEvent.preventDefault();
				return;
			}
			const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
			const endEntityId = parseInt(endContainer.dataset.entityId, 10);
			const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
			const endEntity = this.entityStorage.findEntityByEntityId(endEntityId);
			if (sourceEntity && endEntity) {
				this.onItemMove(item, sourceEntity, endEntity).then(() => {
					const isMultipleDrag = this.dragItems.size > 0;
					if (isMultipleDrag) {
						this.dragGroupItems(item, this.dragItems, sourceEntity, endEntity);
					}
				});
				sourceEntity.adjustListItemsWidth();
				endEntity.adjustListItemsWidth();
			}
			if (sourceEntity) {
				this.entityStorage.getAllEntities().forEach(entity => {
					if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId()) {
						if (entity.isEmpty()) {
							if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied()) {
								entity.showEmptySearchStub();
								entity.hideDropzone();
							} else {
								entity.showDropzone();
								entity.hideEmptySearchStub();
							}
						}
					}
				});
			}
			this.planBuilder.adjustSprintListWidth();
		}
		onDropEnd(baseEvent) {
			const dragDropEvent = baseEvent.getData();
			const dropzone = dragDropEvent.dropzone;
			const sourceContainer = dragDropEvent.sourceContainer;
			const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
			const endEntityId = parseInt(dropzone.dataset.entityId, 10);
			const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
			const endEntity = this.entityStorage.findEntityByEntityId(endEntityId);
			const itemNode = dragDropEvent.source;
			const itemId = parseInt(itemNode.dataset.id, 10);
			const item = this.entityStorage.findItemByItemId(itemId);
			if (this.planBuilder.isSprintDropzone(dropzone)) {
				this.planBuilder.createSprint().then(sprint => {
					this.addSprintContainers(sprint);
					this.moveTo(sourceEntity, sprint, item);
					const isMultipleDrag = this.dragItems.size > 0;
					if (isMultipleDrag) {
						this.dragGroupItems(item, this.dragItems, sourceEntity, sprint);
					}
				}).catch(() => {});
			} else {
				if (sourceEntity && endEntity) {
					const itemNode = dragDropEvent.source;
					const itemId = parseInt(itemNode.dataset.id, 10);
					const item = this.entityStorage.findItemByItemId(itemId);
					if (item) {
						this.onItemMove(item, sourceEntity, endEntity, true).then(() => {
							const isMultipleDrag = this.dragItems.size > 0;
							if (isMultipleDrag) {
								this.dragGroupItems(item, this.dragItems, sourceEntity, endEntity);
							}
							sourceEntity.adjustListItemsWidth();
							endEntity.adjustListItemsWidth();
							this.planBuilder.adjustSprintListWidth();
						});
					}
				}
			}
			this.entityStorage.getAllEntities().forEach(entity => {
				if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId()) {
					if (entity.isEmpty()) {
						if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied()) {
							entity.showEmptySearchStub();
							entity.hideDropzone();
						} else {
							entity.showDropzone();
							entity.hideEmptySearchStub();
						}
					}
				}
			});
		}
		onDropZoneEnter() {
			this.isDropToZone = true;
		}
		onDropZoneOut() {
			this.isDropToZone = false;
		}
		onItemMove(item, sourceEntity, endEntity, insertDom) {
			if (sourceEntity.getId() === endEntity.getId()) {
				return this.moveInCurrentContainer(new Set([item.getId()]), sourceEntity);
			} else {
				const message = main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASK_FROM_ACTIVE');
				return this.onMoveConfirm(sourceEntity, message).then(() => {
					if (insertDom) {
						main_core.Dom.insertBefore(item.getNode(), endEntity.getLoaderNode());
					}
					this.moveItemFromEntityToEntity(item, sourceEntity, endEntity);
					this.moveInAnotherContainer(new Set([item.getId()]), sourceEntity, endEntity);
				}).catch(() => {
					main_core.Dom.insertBefore(item.getNode(), sourceEntity.getListItemsNode().children[item.getSort() - 1]);
				});
			}
		}
		onMoveItemUpdate(entityFrom, entityTo, item) {
			this.enqueueSortRequest([entityFrom, entityTo], {
				entityId: entityTo.getId(),
				itemIds: [item.getId()],
				sortInfo: this.calculateSort(entityTo.getListItemsNode(), new Set([item.getId()]), true)
			}).then(() => {
				this.updateEntityCounters(entityFrom, entityTo);
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		onMoveConfirm(entity, message) {
			return new Promise((resolve, reject) => {
				if (!entity.isActive()) {
					resolve();
					return;
				}
				let buttonPressed = false;
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					message,
					okCaption: main_core.Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_MOVE'),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					popupOptions: {
						closeByEsc: true,
						focusTrap: true
					},
					onOk: box => {
						buttonPressed = true;
						box.close();
						resolve();
					},
					onCancel: box => {
						buttonPressed = true;
						box.close();
						reject();
					}
				});
				messageBox.getPopupWindow().subscribe('onClose', () => {
					if (!buttonPressed) {
						setTimeout(reject, 0);
					}
				});
				messageBox.show();
			});
		}
		dragGroupItems(dragItem, dragItems, entityFrom, entityTo) {
			const isMoveInCurrentContainer = entityFrom.getId() === entityTo.getId();
			const sortedDragItems = [...dragItems.values()].sort((first, second) => {
				if (first.getSort() < second.getSort()) return 1;
				if (first.getSort() > second.getSort()) return -1;
			});
			const dragItemIds = new Set();
			sortedDragItems.forEach(groupedItem => {
				dragItemIds.add(groupedItem.getId());
				entityTo.appendNodeAfterItem(groupedItem.getNode(), dragItem.getNode());
				if (!isMoveInCurrentContainer) {
					this.moveItemFromEntityToEntity(groupedItem, entityFrom, entityTo);
				}
			});
			if (isMoveInCurrentContainer) {
				this.moveInCurrentContainer(dragItemIds, entityFrom);
			} else {
				this.moveInAnotherContainer(dragItemIds, entityFrom, entityTo);
			}
		}
		addMultipleMode(item, dragItems) {
			main_core.Dom.addClass(item.getNode(), dragItems.size > 1 ? '--multiple-drag-many' : '--multiple-drag');
			dragItems.forEach(dragItem => {
				main_core.Dom.addClass(dragItem.getNode(), '--multiple-drag-shadow');
			});
		}
		removeMultipleMode(item, dragItems) {
			main_core.Dom.removeClass(item.getNode(), '--multiple-drag');
			main_core.Dom.removeClass(item.getNode(), '--multiple-drag-many');
			dragItems.forEach(dragItem => {
				main_core.Dom.removeClass(dragItem.getNode(), '--multiple-drag-shadow');
			});
		}
		addSprintContainers(sprint) {
			if (!sprint.isDisabled()) {
				this.draggableItems.addContainer(sprint.getListItemsNode());
				this.draggableItems.addDropzone(sprint.getDropzone());
			}
		}
		moveItem(item, button) {
			if (!main_core.Type.isInteger(item.getId())) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item))) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const listToMove = [];
			if (!entity.isFirstItem(item)) {
				listToMove.push({
					text: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_ONE_UP'),
					attrs: {
						'data-testid': 'tasks-scrum-move-menu-one-up'
					},
					onclick: (event, menuItem) => {
						menuItem.getMenuWindow().close();
						this.moveItemOnePositionUp(item);
					}
				});
			}
			if (this.canMoveItemDown(entity, item)) {
				listToMove.push({
					text: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_ONE_DOWN'),
					attrs: {
						'data-testid': 'tasks-scrum-move-menu-one-down'
					},
					onclick: (event, menuItem) => {
						menuItem.getMenuWindow().close();
						this.moveItemOnePositionDown(item);
					}
				});
			}
			if (!entity.isFirstItem(item)) {
				listToMove.push({
					text: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_UP'),
					attrs: {
						'data-testid': 'tasks-scrum-move-menu-to-top'
					},
					onclick: (event, menuItem) => {
						const groupModeItems = entity.getGroupModeItems();
						const sortedItems = [...groupModeItems.values()].sort((first, second) => {
							if (first.getSort() < second.getSort()) return 1;
							if (first.getSort() > second.getSort()) return -1;
						});
						const sortedItemsIds = new Set();
						sortedItems.forEach(groupModeItem => {
							sortedItemsIds.add(groupModeItem.getId());
							if (groupModeItem.isParentTask() && groupModeItem.isShownSubTasks()) {
								groupModeItem.hideSubTasks();
							}
							this.moveItemToUp(groupModeItem, entity.getListItemsNode(), false, false);
							groupModeItem.activateBlinking();
						});
						this.emit('itemPositionChanged');
						this.scroller.scrollToItem(sortedItems.values().next().value);
						this.enqueueSortRequest([entity], {
							sortInfo: this.calculateSort(entity.getListItemsNode(), sortedItemsIds)
						}).then(() => {
							this.announceItemPosition(entity, item);
						}).catch(response => {
							this.handleMoveRequestFailed(response);
						});
						menuItem.getMenuWindow().close();
						entity.deactivateGroupMode();
					}
				});
			}
			if (this.canMoveItemDown(entity, item)) {
				listToMove.push({
					text: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_DOWN'),
					attrs: {
						'data-testid': 'tasks-scrum-move-menu-to-bottom'
					},
					onclick: (event, menuItem) => {
						const groupModeItems = entity.getGroupModeItems();
						const sortedItems = [...groupModeItems.values()].sort((first, second) => {
							if (first.getSort() > second.getSort()) return 1;
							if (first.getSort() < second.getSort()) return -1;
						});
						this.fadeOutEntity(entity);
						menuItem.getMenuWindow().close();
						this.loadEntityList(entity, !this.hasUnloadedItems(entity)).then(() => {
							this.fadeInEntity(entity);
							const sortedItemsIds = new Set();
							sortedItems.forEach(groupModeItem => {
								sortedItemsIds.add(groupModeItem.getId());
								if (groupModeItem.isParentTask() && groupModeItem.isShownSubTasks()) {
									groupModeItem.hideSubTasks();
								}
								this.moveItemToDown(groupModeItem, entity.getListItemsNode(), false, false);
								groupModeItem.activateBlinking();
							});
							this.emit('itemPositionChanged');
							this.scroller.scrollToItem(sortedItems.values().next().value);
							const containerPosition = main_core.Dom.getPosition(this.planBuilder.getScrumContainer());
							window.scrollTo({
								top: containerPosition.top,
								behavior: 'smooth'
							});
							this.enqueueSortRequest([entity], {
								sortInfo: this.calculateSort(entity.getListItemsNode(), sortedItemsIds)
							}).then(() => {
								this.announceItemPosition(entity, item);
							}).catch(response => {
								this.handleMoveRequestFailed(response);
							});
							entity.deactivateGroupMode();
						}).catch(() => {
							this.fadeInEntity(entity);
							this.restoreFocusToTrigger(button);
							this.handleMoveFailed();
						});
					}
				});
			}
			listToMove.push({
				text: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_TO_ITEM'),
				attrs: {
					'aria-haspopup': 'dialog',
					'data-testid': 'tasks-scrum-move-menu-to-item'
				},
				onclick: (event, menuItem) => {
					menuItem.getMenuWindow().close();
					this.moveToItem(item, button);
				}
			});
			this.showMoveItemMenu(item, button, listToMove);
		}
		moveItemOnePositionUp(item) {
			if (!main_core.Type.isInteger(item.getId())) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item))) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const movedItemIds = this.getItemIdsToMove(entity, item);
			this.hideSubTasksInEntity(entity);
			const itemNodes = this.getItemNodes(entity);
			const movedNodes = this.filterMovedNodes(itemNodes, movedItemIds);
			if (movedNodes.length === 0 || itemNodes.indexOf(movedNodes[0]) === 0) {
				this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_START'));
				return;
			}
			movedNodes.forEach(movedNode => {
				main_core.Dom.insertBefore(movedNode, this.getPreviousItemNode(movedNode));
			});
			this.emit('itemPositionChanged');
			this.scrollItemIntoView(item);
			return this.updateItemsOrder(entity, movedItemIds, () => this.announceItemPosition(entity, item));
		}
		moveItemOnePositionDown(item) {
			if (!main_core.Type.isInteger(item.getId())) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item))) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const movedItemIds = this.getItemIdsToMove(entity, item);
			this.hideSubTasksInEntity(entity);
			const itemNodes = this.getItemNodes(entity);
			const movedNodes = this.filterMovedNodes(itemNodes, movedItemIds);
			const lastMovedNode = movedNodes[movedNodes.length - 1];
			if (movedNodes.length === 0) {
				this.announce(main_core.Loc.getMessage(this.#isEntityListFullyLoaded(entity) ? 'TASKS_SCRUM_A11Y_AT_LIST_END' : 'TASKS_SCRUM_A11Y_AT_LOADED_END'));
				return;
			}
			if (itemNodes.indexOf(lastMovedNode) === itemNodes.length - 1) {
				if (!this.hasUnloadedItems(entity)) {
					this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_END'));
					return;
				}
				const loadedItemsCount = entity.getNumberRootItems();
				this.fadeOutEntity(entity);
				return this.loadNextEntityItems(entity).then(() => {
					this.fadeInEntity(entity);
					if (entity.getNumberRootItems() <= loadedItemsCount) {
						this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_END'));
						return;
					}
					return this.moveItemOnePositionDown(item);
				}, () => {
					this.fadeInEntity(entity);
					this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
				});
			}
			[...movedNodes].reverse().forEach(movedNode => {
				entity.appendNodeAfterItem(movedNode, this.getNextItemNode(movedNode));
			});
			this.emit('itemPositionChanged');
			this.scrollItemIntoView(item);
			return this.updateItemsOrder(entity, movedItemIds, () => this.announceItemPosition(entity, item));
		}
		scrollItemIntoView(item) {
			const itemNode = this.findItemNode(item.getId());
			if (!itemNode) {
				return;
			}
			itemNode.scrollIntoView({
				block: 'nearest',
				inline: 'nearest',
				behavior: 'instant'
			});
		}
		updateItemsOrder(entity, movedItemIds, announceSuccess, snapshot = null) {
			const sortInfo = this.calculateSort(entity.getListItemsNode(), movedItemIds);
			return this.enqueueSortRequest([entity], {
				sortInfo
			}).then(() => {
				this.restoreFocus(snapshot, 'success');
				announceSuccess();
			}, response => this.handleMoveRequestFailed(response, snapshot));
		}
		canMoveItemDown(entity, item) {
			return !entity.isLastItem(item) || this.hasUnloadedItems(entity);
		}
		hasUnloadedItems(entity) {
			return entity.getNumberRootItems() < entity.getNumberTasks();
		}
		enqueueSortRequest(entities, data) {
			const entityIds = [...new Set(entities.map(entity => entity.getId()))];
			const previousRequests = entityIds.map(entityId => this.sortRequests.get(entityId) ?? Promise.resolve());
			const request = Promise.all(previousRequests).then(() => this.updateItemSort(data));
			const queuedRequest = request.catch(() => {});
			entityIds.forEach(entityId => this.sortRequests.set(entityId, queuedRequest));
			queuedRequest.then(() => {
				entityIds.forEach(entityId => {
					if (this.sortRequests.get(entityId) === queuedRequest) {
						this.sortRequests.delete(entityId);
					}
				});
			});
			return request;
		}
		getItemIdsToMove(entity, item) {
			const itemIds = new Set();
			entity.getGroupModeItems().forEach(groupModeItem => {
				itemIds.add(groupModeItem.getId());
			});
			itemIds.add(item.getId());
			return itemIds;
		}
		hideSubTasksInEntity(entity) {
			entity.getItems().forEach(entityItem => {
				if (entityItem.isParentTask() && entityItem.isShownSubTasks()) {
					entityItem.hideSubTasks();
				}
			});
		}
		getItemNodes(entity) {
			return this.getItemNodesInContainer(entity.getListItemsNode());
		}
		getItemNodesInContainer(container) {
			if (!container) {
				return [];
			}
			return [...container.children].filter(node => node.matches(ITEM_NODE_SELECTOR));
		}
		getSavedItemId(entity, itemId) {
			if (!entity) {
				return null;
			}
			const normalizedId = main_core.Type.isInteger(itemId) ? itemId : Number(itemId);
			if (!main_core.Type.isInteger(normalizedId) || String(normalizedId) !== String(itemId)) {
				return null;
			}
			const item = entity.getItems().get(normalizedId);
			return item && main_core.Type.isInteger(item.getId()) ? normalizedId : null;
		}
		areItemIdsSaved(entity, itemIds) {
			return [...itemIds].every(itemId => main_core.Type.isInteger(itemId) && entity.getItems().has(itemId));
		}
		filterMovedNodes(itemNodes, movedItemIds) {
			const movedIds = new Set([...movedItemIds].map(itemId => String(itemId)));
			return itemNodes.filter(node => movedIds.has(node.dataset.id));
		}
		getPreviousItemNode(itemNode) {
			let node = itemNode.previousElementSibling;
			while (node && !node.matches(ITEM_NODE_SELECTOR)) {
				node = node.previousElementSibling;
			}
			return node;
		}
		getNextItemNode(itemNode) {
			let node = itemNode.nextElementSibling;
			while (node && !node.matches(ITEM_NODE_SELECTOR)) {
				node = node.nextElementSibling;
			}
			return node;
		}
		announceItemPosition(entity, item) {
			const itemNodes = this.getItemNodes(entity);
			const position = itemNodes.findIndex(node => node.dataset.id === String(item.getId()));
			if (position < 0) {
				return;
			}
			const positionPhraseCode = this.#isEntityListFullyLoaded(entity) ? 'TASKS_SCRUM_A11Y_POSITION' : 'TASKS_SCRUM_A11Y_POSITION_LOADED';
			this.announce(main_core.Loc.getMessage(positionPhraseCode, {
				'#num#': position + 1,
				'#total#': itemNodes.length
			}));
		}
		announce(message, politeness = 'polite') {
			this.emit('a11yAnnounce', {
				message,
				politeness
			});
		}
		announceMoveSuccess(snapshot, entityTo) {
			const entityName = this.getEntityName(entityTo);
			if (snapshot && snapshot.selectedCount > 1) {
				this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_GROUP', {
					'#count#': snapshot.selectedCount,
					'#name#': entityName
				}));
				return;
			}
			if (entityTo.isBacklog()) {
				this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_TO_BACKLOG'));
				return;
			}
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_TO_SPRINT', {
				'#name#': entityName
			}));
		}
		handleMoveCanceled(snapshot) {
			this.restoreFocus(snapshot, 'confirmCanceled');
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_CANCELED'), 'assertive');
		}
		handleMoveFailed(snapshot = null) {
			this.restoreFocus(snapshot, 'serverFailure');
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
		}
		handleMoveRequestFailed(response, snapshot = null) {
			this.handleMoveFailed(snapshot);
			this.requestSender.showErrorAlert(response);
		}
		announceMoveDenied() {
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_DENIED'), 'assertive');
		}
		announceMoveDeniedNotSaved() {
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_DENIED_NOT_SAVED'), 'assertive');
		}
		getEntityName(entity) {
			return entity.isBacklog() ? main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_TITLE') : entity.getName();
		}
		takeOperationSnapshot(entityFrom, item, triggerButton) {
			const focusedItemId = this.getFocusedItemId();
			const movedItemIds = [...this.getItemIdsToMove(entityFrom, item)];
			this.operationSnapshot = {
				focusedItemId,
				neighbourItemIds: this.getNeighbourItemIds(entityFrom, focusedItemId),
				entityFromId: entityFrom.getId(),
				entityToId: null,
				movedItemIds,
				selectedCount: movedItemIds.length,
				invokedFrom: triggerButton ? 'panelButton' : 'card',
				triggerButton,
				focusOrigin: main_core.Type.isElementNode(document.activeElement) ? document.activeElement : null
			};
			return this.operationSnapshot;
		}
		updateOperationSnapshotTarget(snapshot, entityTo, itemsInTargetOrder) {
			if (!snapshot) {
				return;
			}
			snapshot.entityToId = entityTo.getId();
			snapshot.movedItemIds = itemsInTargetOrder.map(movedItem => movedItem.getId());
			snapshot.selectedCount = itemsInTargetOrder.length;
		}
		dropOperationSnapshot(snapshot) {
			if (!snapshot || this.operationSnapshot === snapshot) {
				this.operationSnapshot = null;
			}
		}
		isItemInOperation(itemId) {
			if (!this.operationSnapshot) {
				return false;
			}
			return this.operationSnapshot.movedItemIds.some(movedItemId => String(movedItemId) === String(itemId));
		}
		takeFocusedItemSnapshot(item, entity) {
			if (!entity || this.isItemInOperation(item.getId())) {
				return null;
			}
			const itemNode = item.getNode();
			if (!itemNode || !itemNode.contains(document.activeElement)) {
				return null;
			}
			return {
				focusedItemId: item.getId(),
				neighbourItemIds: this.getNeighbourItemIds(entity, item.getId()),
				entityFromId: entity.getId(),
				entityToId: null,
				movedItemIds: [item.getId()],
				selectedCount: 0,
				invokedFrom: 'card',
				triggerButton: null,
				focusOrigin: document.activeElement
			};
		}
		restoreFocusAfterExternalChange(snapshot) {
			if (!snapshot) {
				return;
			}
			const listNode = this.getEntityListNode(snapshot.entityFromId);
			const itemNode = this.findItemNode(snapshot.focusedItemId, listNode);
			if (itemNode) {
				const focusOrigin = snapshot.focusOrigin;
				const focusTarget = main_core.Type.isElementNode(focusOrigin) && focusOrigin.isConnected && itemNode.contains(focusOrigin) ? focusOrigin : itemNode;
				if (this.canMoveFocus(snapshot)) {
					focusTarget.focus({
						preventScroll: true
					});
				}
				return;
			}
			const focusTarget = this.restoreFocus(snapshot, 'itemLeftList');
			if (!focusTarget) {
				return;
			}
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_ITEM_LEFT_LIST', {
				'#name#': focusTarget.getAttribute('aria-label') ?? ''
			}));
		}
		restoreFocus(snapshot, outcome) {
			if (!snapshot) {
				return null;
			}
			const focusTarget = this.getFocusTarget(snapshot, outcome);
			if (focusTarget && this.canMoveFocus(snapshot)) {
				focusTarget.focus({
					preventScroll: true
				});
			}
			this.dropOperationSnapshot(snapshot);
			return focusTarget;
		}
		getFocusTarget(snapshot, outcome) {
			if (outcome === 'success') {
				return this.findItemNode(snapshot.movedItemIds[0]) ?? this.findNeighbourNode(snapshot);
			}
			if (outcome === 'itemLeftList') {
				return this.findNeighbourNode(snapshot);
			}
			const button = snapshot.triggerButton;
			if (snapshot.invokedFrom === 'panelButton' && button && button.isConnected) {
				return button;
			}
			return this.findItemNode(snapshot.focusedItemId);
		}
		canMoveFocus(snapshot) {
			const activeElement = document.activeElement;
			if (!main_core.Type.isElementNode(activeElement) || activeElement === document.body) {
				return true;
			}
			const isCaretInTextField = activeElement.matches('input, textarea') || activeElement.isContentEditable;
			if (isCaretInTextField || activeElement.closest('.popup-window')) {
				return false;
			}
			return activeElement === snapshot.focusOrigin || activeElement === snapshot.triggerButton;
		}
		keepFocusOnMovedItem(item) {
			if (!this.operationSnapshot || document.activeElement !== document.body) {
				return;
			}
			const itemNode = this.findItemNode(item.getId());
			if (itemNode) {
				itemNode.focus({
					preventScroll: true
				});
			}
		}
		getFocusedItemId() {
			const activeElement = document.activeElement;
			if (!main_core.Type.isElementNode(activeElement)) {
				return null;
			}
			const itemNode = activeElement.closest(ITEM_NODE_SELECTOR);
			return itemNode ? itemNode.dataset.id : null;
		}
		getNeighbourItemIds(entity, itemId) {
			if (!itemId) {
				return [];
			}
			const itemNodes = this.getItemNodes(entity);
			const position = itemNodes.findIndex(node => node.dataset.id === String(itemId));
			if (position < 0) {
				return [];
			}
			return [itemNodes[position + 1], itemNodes[position - 1]].filter(node => Boolean(node)).map(node => node.dataset.id);
		}
		findNeighbourNode(snapshot) {
			const listNode = this.getEntityListNode(snapshot.entityFromId);
			if (!listNode) {
				return null;
			}
			const neighbourNode = snapshot.neighbourItemIds.map(itemId => this.findItemNode(itemId, listNode)).find(node => Boolean(node));
			return neighbourNode ?? listNode;
		}
		findItemNode(itemId, container) {
			const searchNode = container ?? this.planBuilder.getScrumContainer();
			if (!itemId || !searchNode) {
				return null;
			}
			return searchNode.querySelector(`.tasks-scrum__item[data-id="${CSS.escape(String(itemId))}"]`);
		}
		getEntityListNode(entityId) {
			const entity = this.entityStorage.findEntityByEntityId(entityId);
			return entity ? entity.getListItemsNode() : null;
		}
		moveItemToUp(item, listItemsNode, updateSort = true, notifyPositionChanged = true) {
			main_core.Dom.insertBefore(item.getNode(), listItemsNode.firstElementChild);
			if (notifyPositionChanged) {
				this.emit('itemPositionChanged');
			}
			if (updateSort) {
				this.updateItemsSort(item, listItemsNode);
			}
		}
		moveItemToDown(item, listItemsNode, updateSort = true, notifyPositionChanged = true) {
			main_core.Dom.insertBefore(item.getNode(), listItemsNode.lastElementChild);
			if (notifyPositionChanged) {
				this.emit('itemPositionChanged');
			}
			if (updateSort) {
				this.updateItemsSort(item, listItemsNode);
			}
		}
		updateItemsSort(item, listItemsNode) {
			if (!main_core.Type.isInteger(item.getId())) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			if (!entity || !this.areItemIdsSaved(entity, new Set([item.getId()]))) {
				this.announceMoveDeniedNotSaved();
				return;
			}
			this.enqueueSortRequest([entity], {
				itemIds: [item.getId()],
				sortInfo: this.calculateSort(listItemsNode, new Set([item.getId()]))
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		moveInCurrentContainer(itemIds, entity) {
			if (!this.areItemIdsSaved(entity, itemIds)) {
				this.announceMoveDeniedNotSaved();
				return Promise.resolve(false);
			}
			return this.enqueueSortRequest([entity], {
				sortInfo: this.calculateSort(entity.getListItemsNode(), itemIds)
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		moveInAnotherContainer(itemIds, sourceEntity, endEntity) {
			if (!this.areItemIdsSaved(endEntity, itemIds)) {
				this.announceMoveDeniedNotSaved();
				return Promise.resolve(false);
			}
			return this.enqueueSortRequest([sourceEntity, endEntity], {
				entityId: endEntity.getId(),
				itemIds: [...itemIds],
				sortInfo: this.calculateSort(endEntity.getListItemsNode(), itemIds, true)
			}).then(() => this.updateEntityCounters(sourceEntity, endEntity)).catch(response => this.requestSender.showErrorAlert(response));
		}
		updateEntityCounters(sourceEntity, endEntity) {
			const entities = new Map();
			entities.set(sourceEntity.getId(), sourceEntity);
			if (endEntity) {
				entities.set(endEntity.getId(), endEntity);
			}
			this.entityCounters.updateCounters(entities);
		}
		calculateSort(container, updatedItemsIds, moveToAnotherEntity = false) {
			const listSortInfo = {};
			const entity = this.entityStorage.findEntityByEntityId(container.dataset.entityId);
			const itemIdsByNode = new Map();
			const items = this.getItemNodesInContainer(container).filter(itemNode => {
				const itemId = this.getSavedItemId(entity, itemNode.dataset.id);
				if (!main_core.Type.isInteger(itemId)) {
					return false;
				}
				itemIdsByNode.set(itemNode, itemId);
				return true;
			});
			const currentValues = new Map();
			items.forEach(itemNode => {
				const itemId = itemIdsByNode.get(itemNode);
				const sortValue = parseFloat(itemNode.dataset.sort) || 0;
				currentValues.set(itemId, sortValue);
			});
			if (updatedItemsIds && updatedItemsIds.size > 0) {
				const updatedItemIds = new Set([...updatedItemsIds].filter(itemId => main_core.Type.isInteger(itemId) && entity && entity.getItems().has(itemId)));
				const newSortValues = new Map();
				let currentIndex = 0;
				while (currentIndex < items.length) {
					if (!updatedItemIds.has(itemIdsByNode.get(items[currentIndex]))) {
						currentIndex++;
						continue;
					}
					const groupStartIndex = currentIndex;
					while (currentIndex < items.length && updatedItemIds.has(itemIdsByNode.get(items[currentIndex]))) {
						currentIndex++;
					}
					const groupEndIndex = currentIndex - 1;
					const groupSize = groupEndIndex - groupStartIndex + 1;
					const previousItemId = groupStartIndex > 0 ? itemIdsByNode.get(items[groupStartIndex - 1]) : null;
					const nextItemId = currentIndex < items.length ? itemIdsByNode.get(items[currentIndex]) : null;
					const previousSort = previousItemId === null ? null : currentValues.get(previousItemId) || null;
					const nextSort = nextItemId === null ? null : currentValues.get(nextItemId) || null;
					let sortStep = ITEM_SORT_STEP;
					let firstSort = ITEM_SORT_STEP;
					if (previousSort !== null && nextSort !== null && nextSort > previousSort) {
						sortStep = (nextSort - previousSort) / (groupSize + 1);
						firstSort = previousSort + sortStep;
					} else if (previousSort !== null) {
						firstSort = previousSort + ITEM_SORT_STEP;
					} else if (nextSort !== null) {
						sortStep = nextSort / (groupSize + 1);
						firstSort = sortStep;
					}
					for (let index = groupStartIndex; index <= groupEndIndex; index++) {
						const itemId = itemIdsByNode.get(items[index]);
						const itemPreviousId = index > 0 ? itemIdsByNode.get(items[index - 1]) : null;
						const itemNextId = index < items.length - 1 ? itemIdsByNode.get(items[index + 1]) : null;
						newSortValues.set(itemId, firstSort + sortStep * (index - groupStartIndex));
						listSortInfo[itemId] = {
							previousItemId: itemPreviousId,
							nextItemId: itemNextId,
							tmpId: main_core.Text.getRandom(),
							updatedItemId: itemId
						};
						if (moveToAnotherEntity) {
							listSortInfo[itemId].entityId = parseInt(container.dataset.entityId, 10);
						}
					}
				}
				newSortValues.forEach((newSort, itemId) => {
					const item = entity ? entity.getItems().get(itemId) : null;
					if (item) {
						item.setSort(newSort);
					}
				});
			}
			this.emit('calculateSort', listSortInfo);
			return listSortInfo;
		}
		updateItemSort(data) {
			return this.requestSender.updateItemSort(data).then(response => {
				const itemsSortInfo = main_core.Type.isPlainObject(response.data) ? response.data.items : null;
				if (main_core.Type.isPlainObject(itemsSortInfo)) {
					Object.entries(itemsSortInfo).forEach(([itemId, sortInfo]) => {
						const item = this.entityStorage.findItemByItemId(parseInt(itemId, 10));
						const sort = parseFloat(sortInfo.sort);
						if (item && Number.isFinite(sort)) {
							item.setSort(sort);
						}
					});
				}
				return response;
			});
		}
		moveToAnotherEntity(entityFrom, item, targetEntity, bindButton) {
			if (!this.areItemIdsSaved(entityFrom, this.getItemIdsToMove(entityFrom, item))) {
				this.announceMoveDeniedNotSaved();
				return Promise.resolve(false);
			}
			const isMoveToSprint = main_core.Type.isNull(targetEntity);
			const sprints = isMoveToSprint ? this.entityStorage.getSprintsAvailableForFilling(entityFrom) : null;
			const needsNewSprint = isMoveToSprint && sprints.size === 0;
			if (needsNewSprint && this.creatingSprint) {
				return Promise.resolve(false);
			}
			const snapshot = this.takeOperationSnapshot(entityFrom, item, bindButton);
			if (isMoveToSprint) {
				if (sprints.size > 1) {
					this.showListSprintsToMove(entityFrom, item, bindButton, snapshot);
					return Promise.resolve(false);
				}
				if (needsNewSprint) {
					this.creatingSprint = true;
					return this.planBuilder.createSprint().then(sprint => {
						if (!sprint) {
							this.handleMoveFailed(snapshot);
							return false;
						}
						this.moveToWithGroupMode(entityFrom, sprint, item, true, false, snapshot);
						return true;
					}).finally(() => {
						this.creatingSprint = false;
					});
				}
				this.moveToWithGroupMode(entityFrom, sprints.values().next().value, item, true, false, snapshot);
				return Promise.resolve(true);
			}
			const message = main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASKS_FROM_ACTIVE');
			return this.onMoveConfirm(entityFrom, message).then(() => {
				this.moveToWithGroupMode(entityFrom, targetEntity, item, false, false, snapshot);
				return true;
			}, () => {
				this.handleMoveCanceled(snapshot);
				return false;
			});
		}
		moveToWithGroupMode(entityFrom, entityTo, item, moveToEnd = true, update = true, snapshot = null) {
			const groupModeItems = entityFrom.getGroupModeItems();
			if (item && !groupModeItems.has(item.getId())) {
				groupModeItems.set(item.getId(), item);
			}
			const sortedItems = [...groupModeItems.values()].sort((first, second) => {
				if (moveToEnd) {
					if (first.getSort() > second.getSort()) return 1;
					if (first.getSort() < second.getSort()) return -1;
				} else {
					if (first.getSort() < second.getSort()) return 1;
					if (first.getSort() > second.getSort()) return -1;
				}
			});
			const itemsInTargetOrder = moveToEnd ? sortedItems : [...sortedItems].reverse();
			this.updateOperationSnapshotTarget(snapshot, entityTo, itemsInTargetOrder);
			const updateVisibilitySprints = entityTo.isBacklog() ? Promise.resolve() : this.planBuilder.updateVisibilitySprints(entityTo);
			updateVisibilitySprints.then(() => {
				this.fadeOutEntity(entityTo);
				const immediately = !moveToEnd || !entityTo.isWaitingLoadItems();
				return this.loadEntityList(entityTo, immediately).then(() => {
					this.fadeInEntity(entityTo);
					const sortedItemsIds = new Set();
					sortedItems.forEach(groupModeItem => {
						this.moveTo(entityFrom, entityTo, groupModeItem, moveToEnd, update);
						sortedItemsIds.add(groupModeItem.getId());
						groupModeItem.activateBlinking();
					});
					this.scroller.scrollToItem(sortedItems.values().next().value);
					this.enqueueSortRequest([entityFrom, entityTo], {
						entityId: entityTo.getId(),
						itemIds: [...sortedItemsIds],
						sortInfo: this.calculateSort(entityTo.getListItemsNode(), sortedItemsIds, true)
					}).then(() => {
						this.updateEntityCounters(entityFrom, entityTo);
						if (snapshot) {
							this.restoreFocus(snapshot, 'success');
							this.announceMoveSuccess(snapshot, entityTo);
						}
					}).catch(response => this.handleMoveRequestFailed(response, snapshot));
					entityFrom.deactivateGroupMode();
					entityTo.deactivateGroupMode();
				});
			}).catch(() => {
				this.fadeInEntity(entityTo);
				this.handleMoveFailed(snapshot);
			});
		}
		moveTo(entityFrom, entityTo, item, moveToEnd = true, update = true, notifyPositionChanged = true) {
			const itemNode = item.getNode();
			const entityListNode = entityTo.getListItemsNode();
			if (item.isParentTask() && item.isShownSubTasks()) {
				item.hideSubTasks();
			}
			if (moveToEnd) {
				main_core.Dom.insertBefore(itemNode, entityListNode.lastElementChild);
			} else {
				main_core.Dom.insertBefore(itemNode, entityListNode.firstElementChild);
			}
			this.moveItemFromEntityToEntity(item, entityFrom, entityTo);
			if (notifyPositionChanged) {
				this.emit('itemPositionChanged');
			}
			this.keepFocusOnMovedItem(item);
			if (update) {
				this.onMoveItemUpdate(entityFrom, entityTo, item);
			}
		}
		moveToPosition(entityFrom, entityTo, item) {
			const itemNode = item.getNode() ?? item.render();
			const itemSort = item.getSort();
			const entityListNode = entityTo.getListItemsNode();
			if (entityFrom.getId() === entityTo.getId() && itemNode.parentNode === entityListNode) {
				main_core.Dom.remove(itemNode);
			}
			const bindItemNode = this.#findInsertionPosition(entityListNode, itemSort);
			const loaderNode = entityTo.getLoaderNode();
			if (main_core.Dom.hasClass(bindItemNode, 'tasks-scrum__item')) {
				const bindItem = this.entityStorage.findItemByItemId(parseInt(bindItemNode.dataset.id, 10));
				if (bindItem.isParentTask() && bindItem.isShownSubTasks()) {
					bindItem.hideSubTasks();
				}
				main_core.Dom.insertBefore(itemNode, bindItemNode);
			} else if (loaderNode) {
				main_core.Dom.insertBefore(itemNode, loaderNode);
			} else {
				main_core.Dom.append(itemNode, entityListNode);
			}
			this.moveItemFromEntityToEntity(item, entityFrom, entityTo);
			this.emit('itemPositionChanged');
			this.updateEntityCounters(entityFrom, entityTo);
		}
		#findInsertionPosition(container, targetSort) {
			const items = [...container.children].filter(itemNode => main_core.Dom.hasClass(itemNode, 'tasks-scrum__item') && !main_core.Type.isUndefined(itemNode.dataset.sort));
			if (items.length === 0) {
				return null;
			}
			let left = 0;
			let right = items.length - 1;
			let result = null;
			while (left <= right) {
				const mid = Math.floor((left + right) / 2);
				const midSort = parseFloat(items[mid].dataset.sort) || 0;
				if (midSort >= targetSort) {
					result = items[mid];
					right = mid - 1;
				} else {
					left = mid + 1;
				}
			}
			return result;
		}
		moveItemFromEntityToEntity(item, entityFrom, entityTo) {
			if (entityFrom.getId() !== entityTo.getId() && !item.isSubTask()) {
				entityFrom.adjustNumberTasks(-1);
				entityTo.adjustNumberTasks(1);
			}
			entityFrom.removeItem(item);
			item.setParentEntity(entityTo.getId(), entityTo.getEntityType());
			entityTo.setItem(item);
			entityFrom.getListItems()?.refreshFocusZone();
			entityTo.getListItems()?.refreshFocusZone();
		}
		showListSprintsToMove(entityFrom, item, button, snapshot) {
			const id = `item-sprint-action-${entityFrom.getEntityType() + entityFrom.getId() + item.getId()}`;
			if (this.moveToSprintMenu) {
				this.moveToSprintMenu.getPopupWindow().close();
				return;
			}
			this.moveToSprintMenu = new main_popup.Menu({
				id: id,
				bindElement: button,
				offsetTop: 12,
				offsetLeft: -32,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_SPRINT_MENU_LABEL'),
				focusTrap: true
			});
			this.setMenuTriggerState(button, true);
			let sprintSelected = false;
			this.entityStorage.getSprints().forEach(sprint => {
				if (!sprint.isCompleted() && !this.isSameSprint(entityFrom, sprint)) {
					this.moveToSprintMenu.addMenuItem({
						text: sprint.getName(),
						onclick: (event, menuItem) => {
							let message = main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASK_FROM_ACTIVE');
							if (entityFrom.isGroupMode()) {
								message = main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASKS_FROM_ACTIVE');
							}
							sprintSelected = true;
							this.onMoveConfirm(entityFrom, message).then(() => {
								this.moveToWithGroupMode(entityFrom, sprint, item, true, false, snapshot);
							}, () => {
								this.handleMoveCanceled(snapshot);
							});
							menuItem.getMenuWindow().close();
						}
					});
				}
			});
			this.moveToSprintMenu.getPopupWindow().subscribe('onClose', () => {
				const menuContainer = this.moveToSprintMenu.getPopupWindow().getPopupContainer();
				this.moveToSprintMenu.destroy();
				this.moveToSprintMenu = null;
				this.setMenuTriggerState(button, false);
				if (!sprintSelected) {
					this.restoreFocusToTrigger(button, menuContainer);
					this.dropOperationSnapshot(snapshot);
				}
				this.emit('moveToSprintMenuClose');
			});
			this.moveToSprintMenu.show();
		}
		isSameSprint(first, second) {
			return first.getEntityType() === 'sprint' && first.getId() === second.getId();
		}
		showMoveItemMenu(item, button, listToMove) {
			const id = `item-move-${item.getId()}`;
			if (this.moveItemMenu) {
				this.moveItemMenu.getPopupWindow().close();
				return;
			}
			this.moveItemMenu = new main_popup.Menu({
				id: id,
				bindElement: button,
				offsetTop: 12,
				offsetLeft: -28,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_MENU_LABEL'),
				focusTrap: true
			});
			this.setMenuTriggerState(button, true);
			listToMove.forEach(item => {
				this.moveItemMenu.addMenuItem(item);
			});
			this.moveItemMenu.getPopupWindow().subscribe('onClose', () => {
				const menuContainer = this.moveItemMenu.getPopupWindow().getPopupContainer();
				this.moveItemMenu.destroy();
				this.moveItemMenu = null;
				this.setMenuTriggerState(button, false);
				this.restoreFocusToTrigger(button, menuContainer);
				this.emit('moveMenuClose');
			});
			this.moveItemMenu.show();
		}
		setMenuTriggerState(button, expanded) {
			if (!button) {
				return;
			}
			main_core.Dom.attr(button, 'aria-haspopup', 'menu');
			setTriggerExpanded(button, expanded);
		}
		restoreFocusToTrigger(button, closingContainer = null) {
			restoreFocusToTrigger(button, document, closingContainer);
		}
		moveToItem(item, button) {
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			if (!entity) {
				return;
			}
			const snapshot = this.takeOperationSnapshot(entity, item, button);
			if (this.#isEntityListFullyLoaded(entity)) {
				this.showMoveToItemDialog(entity, item, button, snapshot);
				return;
			}
			this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_LIST_LOADING'));
			this.fadeOutEntity(entity);
			this.loadEntityList(entity, false).then(() => {
				this.fadeInEntity(entity);
				if (!this.isMoveToItemRequestActual(item, button, snapshot)) {
					this.dropOperationSnapshot(snapshot);
					return;
				}
				this.showMoveToItemDialog(entity, item, button, snapshot);
			}).catch(() => {
				this.fadeInEntity(entity);
				if (!this.isMoveToItemRequestActual(item, button, snapshot)) {
					this.dropOperationSnapshot(snapshot);
					return;
				}
				this.handleMoveFailed(snapshot);
			});
		}
		isMoveToItemRequestActual(item, button, snapshot) {
			const itemNode = item.getNode();
			return Boolean(this.operationSnapshot === snapshot && snapshot.movedItemIds.every(movedItemId => {
				const movedItemEntity = this.entityStorage.findEntityByItemId(movedItemId);
				return Boolean(movedItemEntity && movedItemEntity.getId() === snapshot.entityFromId);
			}) && button.isConnected && main_core.Dom.isShown(button) && itemNode && itemNode.isConnected);
		}
		#isEntityListFullyLoaded(entity) {
			return this.planBuilder.isAllItemsLoaded(entity) || !entity.isWaitingLoadItems() && !this.planBuilder.isLoadItemsRepeatLimitReached(entity);
		}
		showMoveToItemDialog(entity, item, button, snapshot) {
			if (this.moveToItemDialog) {
				this.dropOperationSnapshot(snapshot);
				return;
			}
			if (!this.isMoveToItemRequestActual(item, button, snapshot)) {
				this.dropOperationSnapshot(snapshot);
				return;
			}
			const targets = this.getMoveToItemTargets(entity, snapshot);
			if (targets.length === 0) {
				this.announceMoveDenied();
				this.dropOperationSnapshot(snapshot);
				return;
			}
			let neighbourSelected = false;
			this.moveToItemDialog = new ui_entitySelector.Dialog({
				targetNode: button,
				enableSearch: true,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_TO_ITEM_DIALOG_LABEL'),
				items: targets,
				events: {
					'Item:onSelect': baseEvent => {
						const selectedItem = baseEvent.getData().item;
						neighbourSelected = true;
						this.moveToItemDialog.hide();
						this.moveItemBeforeItem(entity, item, selectedItem.getId(), selectedItem.getTitle(), snapshot);
					},
					onHide: () => {
						const dialogContainer = this.moveToItemDialog.getPopup().getPopupContainer();
						this.moveToItemDialog.destroy();
						this.moveToItemDialog = null;
						this.restoreFocusToTrigger(button, dialogContainer);
						if (!neighbourSelected) {
							this.dropOperationSnapshot(snapshot);
						}
					}
				}
			});
			this.moveToItemDialog.show();
		}
		getMoveToItemTargets(entity, snapshot) {
			const excludedItemIds = new Set(snapshot.movedItemIds);
			const itemNodes = this.getItemNodes(entity);
			const itemsByNodeId = new Map();
			entity.getItems().forEach(entityItem => {
				itemsByNodeId.set(String(entityItem.getId()), entityItem);
			});
			const targets = [];
			itemNodes.forEach((node, index) => {
				const targetItem = itemsByNodeId.get(node.dataset.id);
				if (!targetItem || !main_core.Type.isInteger(targetItem.getId()) || excludedItemIds.has(targetItem.getId())) {
					return;
				}
				targets.push({
					id: targetItem.getId(),
					entityId: MOVE_TO_ITEM_ENTITY_ID,
					tabs: MOVE_TO_ITEM_TAB_ID,
					title: targetItem.getName().getValue(),
					subtitle: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_POSITION', {
						'#num#': index + 1,
						'#total#': itemNodes.length
					})
				});
			});
			return targets;
		}
		moveItemBeforeItem(entity, item, neighbourId, neighbourName, snapshot) {
			const movedItemIds = snapshot ? new Set(snapshot.movedItemIds) : this.getItemIdsToMove(entity, item);
			this.hideSubTasksInEntity(entity);
			const itemNodes = this.getItemNodes(entity);
			const neighbourNode = itemNodes.find(node => node.dataset.id === String(neighbourId));
			if (!neighbourNode) {
				this.restoreFocus(snapshot, 'clientDenied');
				this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
				return;
			}
			this.filterMovedNodes(itemNodes, movedItemIds).forEach(movedNode => {
				main_core.Dom.insertBefore(movedNode, neighbourNode);
			});
			this.emit('itemPositionChanged');
			this.updateItemsOrder(entity, movedItemIds, () => {
				this.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_BEFORE_ITEM', {
					'#name#': neighbourName
				}));
			}, snapshot);
		}
		retryLoadedItemsSortSync(entity) {
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					this.syncLoadedItemsSort(entity).then(resolve, reject);
				}, SORT_SYNC_RETRY_DELAY);
			});
		}
		syncLoadedItemsSort(entity) {
			const itemIds = this.getItemNodes(entity).map(node => parseInt(node.dataset.id, 10)).filter(itemId => itemId > 0);
			if (itemIds.length === 0) {
				return Promise.resolve();
			}
			return this.requestSender.getItemData({
				itemIds
			}).then(response => {
				response.data.forEach(itemData => {
					const loadedItem = this.entityStorage.findItemByItemId(itemData.id);
					if (loadedItem && !main_core.Type.isUndefined(itemData.sort)) {
						loadedItem.setSort(itemData.sort);
					}
				});
			});
		}
		hasActionPanelDialog() {
			return Boolean(this.moveItemMenu || this.moveToSprintMenu || this.moveToItemDialog);
		}
		hasFocusInsideActionPanelDialog() {
			return hasFocusInsidePopups(this.getActionPanelDialogPopups(), document);
		}
		getActionPanelDialogPopups() {
			return [this.moveItemMenu ? this.moveItemMenu.getPopupWindow() : null, this.moveToSprintMenu ? this.moveToSprintMenu.getPopupWindow() : null, this.moveToItemDialog ? this.moveToItemDialog.getPopup() : null].filter(popup => Boolean(popup));
		}
		closeActionPanelDialogs() {
			if (this.moveItemMenu) {
				this.moveItemMenu.getPopupWindow().close();
			}
			if (this.moveToSprintMenu) {
				this.moveToSprintMenu.getPopupWindow().close();
			}
			if (this.moveToItemDialog) {
				this.moveToItemDialog.hide();
			}
		}
		cancelPendingOperation() {
			this.closeActionPanelDialogs();
			this.dropOperationSnapshot();
		}
		loadEntityList(entity, immediately = false) {
			if (immediately) {
				return Promise.resolve();
			}
			return this.planBuilder.loadAllItems(entity);
		}
		loadNextEntityItems(entity) {
			return Promise.resolve(this.planBuilder.loadItems(entity, true));
		}
		fadeOutEntity(entity) {
			entity.fadeOut();
			entity.showListLoader();
		}
		fadeInEntity(entity) {
			entity.hideListLoader();
			entity.fadeIn();
		}
	}

	class ItemDesigner {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.listAllUsedColors = new Set();
			this.randomColorCount = 0;
			this.defaultColor = '#2ECEFF';
		}
		getRandomColorForItemBorder() {
			this.randomColorCount = 0;
			return this.getAllUsedColors().then(() => {
				return this.getRandomColor(this.getAllColors());
			});
		}
		getAllColors() {
			return ['#2ECEFF', '#10E5FC', '#A5DE00', '#EEC202', '#AD8F47', '#FF5B55', '#EF3001', '#F968B6', '#6B52CC', '#07BAB1', '#5CD1DF', '#A1A6AC', '#949DA9', '#01A64C', '#B02FB0', '#EF008B', '#0202FF', '#555555', '#C4C4C4', '#AAAAAA', '#F89675', '#C5E099', '#7ECB9C', '#78CDCA', '#887FC0', '#BD8AC0', '#F6989C', '#F26A47', '#ABD46B', '#00BBB4', '#3FB2CD', '#5471B9', '#3E8BCD', '#A861AB', '#F26A7B', '#9E0402', '#A46200', '#578520', '#01736A', '#0175A6', '#033172', '#460763', '#630260', '#9F0137', '#B7EB81', '#FFA900', '#F7A700', '#333333', '#EDEEF0', '#E1F3F9'];
		}
		getRandomColor(allColors) {
			this.randomColorCount++;
			if (this.randomColorCount >= allColors.length) {
				return this.defaultColor;
			}
			const randomColor = allColors[Math.floor(Math.random() * allColors.length)];
			if (this.isThisBorderColorAlreadyUse(randomColor)) {
				return this.getRandomColor(allColors);
			} else {
				return randomColor;
			}
		}
		isThisBorderColorAlreadyUse(color) {
			let isAlreadyUse = false;
			this.listAllUsedColors.forEach(usedColor => {
				if (usedColor === color) {
					isAlreadyUse = true;
				}
			});
			return isAlreadyUse;
		}
		getAllUsedColors() {
			const entityIds = new Set();
			this.entityStorage.getAllEntities().forEach(entity => {
				if (!entity.isCompleted()) {
					entityIds.add(entity.getId());
				}
			});
			return this.requestSender.getAllUsedItemBorderColors({
				entityIds: [...entityIds.values()]
			}).then(response => {
				this.listAllUsedColors = new Set(response.data);
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		updateBorderColor(items) {
			const itemIdsToUpdateColor = new Set();
			items.forEach(item => {
				if (item.isLinkedTask() && !item.getBorderColor()) {
					itemIdsToUpdateColor.add(item.getId());
				}
			});
			if (itemIdsToUpdateColor.size) {
				this.getAllUsedColors().then(() => {
					const items = new Map();
					itemIdsToUpdateColor.forEach(itemId => {
						items.set(itemId, this.getRandomColor(this.getAllColors()));
					});
					this.requestSender.updateBorderColorToLinkedItems({
						items: Object.fromEntries(items)
					}).then(response => {
						const updatedItems = response.data;
						Object.keys(updatedItems).forEach(itemId => {
							const borderColor = updatedItems[itemId];
							const item = this.entityStorage.findItemByItemId(itemId);
							item.setBorderColor(borderColor);
						});
					}).catch(response => {
						this.requestSender.showErrorAlert(response);
					});
				});
			}
		}
	}

	function getTagAddedAnnouncement(tag, count) {
		return main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_TAG_ADDED', count, {
			'#tag#': tag,
			'#count#': count
		});
	}
	function getTagRemovedAnnouncement(tag, count) {
		return main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_TAG_REMOVED', count, {
			'#tag#': tag,
			'#count#': count
		});
	}
	function getEpicSetAnnouncement(name, count) {
		return main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_EPIC_SET', count, {
			'#name#': name,
			'#count#': count
		});
	}
	function getEpicClearedAnnouncement(count) {
		return main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_EPIC_CLEARED', count, {
			'#count#': count
		});
	}
	function renderErrorAlert(className, messageType, error) {
		const message = main_core.Tag.render`<span class="ui-alert-message"></span>`;

		// the server text carries a tag name typed by a person: it stays a text node
		message.textContent = error;
		const box = main_core.Tag.render`<div class="${messageType}">${message}</div>`;

		// role="alert" makes the live region speak the failure, so no separate announcement is issued
		return main_core.Tag.render`<div class="${className}" role="alert" data-testid="tasks-scrum-tag-error-alert">${box}</div>`;
	}

	const TAG_ALERT_CLASS = 'tasks-scrum-tag-already-exists-alert';
	const TAG_ALERT_TYPE = 'ui-alert ui-alert-xs ui-alert-danger';
	const TAG_DIALOG_TEST_ID = 'tasks-scrum-tag-dialog';
	const EPIC_DIALOG_TEST_ID = 'tasks-scrum-epic-dialog';
	const CONVERTING_MESSAGE_TEST_ID = 'tasks-scrum-tags-converting-message';
	class TagSearcher extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.TagSearcher');
			this.requestSender = params.requestSender;
			this.filterService = params.filter;
			this.groupId = parseInt(params.groupId, 10);
			this.tagsAreConverting = params.tagsAreConverting;
			this.messageViewed = false;
			this.searchDialogGeneration = 0;
			this.currentSearchDialogGeneration = 0;
			this.currentSearchSession = null;
			this.tagSearchSession = null;
			this.epicSearchSession = null;
		}
		addEpicToSearcher(epic, selected = false) {
			const epicDialogItem = this.getEpicDialogItem(epic);
			if (selected) {
				epicDialogItem.selected = true;
				epicDialogItem.sort = 1;
			}
			if (this.epicDialog) {
				this.epicDialog.addItem(epicDialogItem);
			}
			if (this.epicSearchDialog) {
				this.epicSearchDialog.addItem(epicDialogItem);
			}
		}
		removeEpicFromSearcher(epic) {
			if (this.epicDialog) {
				this.epicDialog.removeItem(this.getEpicDialogItem(epic));
			}
			if (this.epicSearchDialog) {
				this.epicSearchDialog.removeItem(this.getEpicDialogItem(epic));
			}
		}
		getEpicDialogItem(epic) {
			return {
				id: epic.id,
				entityId: 'epic-selector',
				title: epic.name,
				tabs: 'recents',
				avatarOptions: {
					bgColor: epic.color,
					bgImage: 'none'
				}
			};
		}
		canShowTagsDialog() {
			return !this.tagsAreConverting;
		}

		// widget on scrum (ex task)
		showTagsDialog(item, targetNode, lifecycleId = null) {
			if (!this.canShowTagsDialog()) {
				this.showConvertingMessage();
				return;
			}
			let choiceWasMade = false;
			let focusWasInsideDialog = false;
			const groupId = this.groupId;
			const statusSuccess = {
				status: false
			};
			const tagDialog = new BX.UI.EntitySelector.Dialog({
				id: item.getId().toString(),
				targetNode: targetNode,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_DIALOG_LABEL'),
				width: 400,
				height: 300,
				multiple: true,
				dropdownMode: true,
				enableSearch: true,
				compactView: true,
				searchOptions: {
					allowCreateItem: false
				},
				footer: BX.Tasks.EntitySelector.Footer,
				footerOptions: {
					userId: this.userId,
					groupId: groupId,
					onCreateTag: () => this.createTaskTag(tagDialog, statusSuccess, item, lifecycleId)
				},
				offsetTop: 12,
				entities: [{
					id: 'task-tag',
					options: {
						groupId: this.groupId,
						taskId: item.getSourceId()
					}
				}],
				clearUnavailableItems: true,
				events: {
					'onLoad': baseEvent => {
						main_core.Dom.style(baseEvent.getTarget().getFooterContainer(), 'zIndex', 1);
						this.hideDialogLabel(baseEvent.getTarget());
					},
					'Item:onSelect': event => {
						choiceWasMade = true;
						const selectedItem = event.getData().item;
						const dialog = event.getTarget();
						selectedItem.setSort(1);
						dialog.getTab('all').getRootNode().addItem(selectedItem);
						const tag = selectedItem.getTitle();
						this.emit('attachTagToTask', {
							tag,
							lifecycleId
						});
					},
					'Item:onDeselect': event => {
						choiceWasMade = true;
						const deselectedItem = event.getData().item;
						const tag = deselectedItem.getTitle();
						this.emit('deAttachTagToTask', {
							tag,
							lifecycleId
						});
					},
					'onSearch': event => {
						this.onSearchCallback(event);
					}
				}
			});
			this.tagDialog = tagDialog;
			const releaseTagDialog = () => {
				if (this.tagDialog === tagDialog) {
					this.tagDialog = null;
				}
			};
			tagDialog.subscribe('onHide', () => {
				if (choiceWasMade) {
					this.emit('hideTagDialog', {
						focusWasInsideDialog,
						lifecycleId
					});
				}
				this.restoreFocusToTrigger(targetNode, tagDialog.getPopup().getPopupContainer());
				tagDialog.destroy();
			});
			connectActionPanelDialogState({
				publisher: this,
				dialog: tagDialog,
				surface: 'tags',
				lifecycleId,
				closeEvents: ['onHide', 'onDestroy'],
				releaseDialog: releaseTagDialog
			});
			tagDialog.show();
			const tagPopup = tagDialog.getPopup();
			main_core.Dom.attr(tagPopup.getPopupContainer(), 'data-testid', TAG_DIALOG_TEST_ID);

			// onHide arrives from the popup onAfterClose, when the container is already hidden
			tagPopup.subscribe('onClose', () => {
				// the flag is read from the still-current dialog, so it is taken before the reference is released
				focusWasInsideDialog = this.hasFocusInsideActionPanelDialog();

				// the popup keeps animating for another 200ms, but the window is already leaving: the next
				// Escape and the next click on the button must not count it as open
				releaseTagDialog();
			});
		}
		showEpicDialog(item, targetNode, lifecycleId = null) {
			const currentEpic = item.getEpic().getValue();
			const preselectedItems = [];
			if (currentEpic) {
				preselectedItems.push(['epic-selector', currentEpic.id]);
			}
			let choiceWasMade = false;
			let focusWasInsideDialog = false;
			const epicDialog = new BX.UI.EntitySelector.Dialog({
				id: item.getId(),
				targetNode: targetNode,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_EPIC_DIALOG_LABEL'),
				width: 400,
				height: 300,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				offsetTop: 12,
				context: 'epic-selector-' + this.groupId,
				preselectedItems: preselectedItems,
				entities: [{
					id: 'epic-selector',
					options: {
						groupId: this.groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}],
				searchOptions: {
					allowCreateItem: true,
					footerOptions: {
						label: main_core.Loc.getMessage('TASKS_SCRUM_SEARCHER_ACTIONS_EPIC_ADD')
					}
				},
				hideOnSelect: false,
				hideOnDeselect: false,
				events: {
					'Search:onItemCreateAsync': event => {
						return new Promise(resolve => {
							const {
								searchQuery
							} = event.getData();
							const epicName = searchQuery.getQuery();
							this.createEpic(epicName).then(epic => {
								this.addEpicToSearcher(epic, true);
								this.filterService.addItemToListTypeField('EPIC', {
									NAME: epic.name.trim(),
									VALUE: String(epic.id)
								});
								this.emit('updateItemEpic', {
									epic,
									lifecycleId
								});
								choiceWasMade = true;
								if (isCurrentEpicDialog()) {
									epicDialog.hide();
								}
								resolve();
							});
						});
					},
					'Item:onSelect': event => {
						choiceWasMade = true;
						const selectedItem = event.getData().item;
						this.getEpic(selectedItem.getId()).then(epic => {
							this.emit('updateItemEpic', {
								epic,
								lifecycleId
							});
							if (isCurrentEpicDialog()) {
								epicDialog.hide();
							}
						});
					},
					'Item:onDeselect': () => {
						setTimeout(() => {
							choiceWasMade = true;
							if (isCurrentEpicDialog() && epicDialog.getSelectedItems().length === 0) {
								this.emit('updateItemEpic', {
									epic: null,
									lifecycleId
								});
								epicDialog.hide();
							}
						}, 50);
					}
				},
				tagSelectorOptions: {
					textBoxWidth: 340,
					placeholder: main_core.Loc.getMessage('TASKS_SCRUM_ITEM_EPIC_SEARCHER_PLACEHOLDER')
				}
			});
			this.epicDialog = epicDialog;

			// an answer of an already replaced window must leave the current one alone
			const isCurrentEpicDialog = () => this.epicDialog === epicDialog;
			const releaseEpicDialog = () => {
				if (isCurrentEpicDialog()) {
					this.epicDialog = null;
				}
			};
			epicDialog.subscribe('onHide', () => {
				if (choiceWasMade) {
					this.emit('hideEpicDialog', {
						focusWasInsideDialog,
						lifecycleId
					});
				}
				this.restoreFocusToTrigger(targetNode, epicDialog.getPopup().getPopupContainer());
				epicDialog.destroy();
			});
			connectActionPanelDialogState({
				publisher: this,
				dialog: epicDialog,
				surface: 'epic',
				lifecycleId,
				closeEvents: ['onHide', 'onDestroy'],
				releaseDialog: releaseEpicDialog
			});
			epicDialog.show();
			const epicPopup = epicDialog.getPopup();
			main_core.Dom.attr(epicPopup.getPopupContainer(), 'data-testid', EPIC_DIALOG_TEST_ID);

			// onHide arrives from the popup onAfterClose, when the container is already hidden
			epicPopup.subscribe('onClose', () => {
				// the flag is read from the still-current dialog, so it is taken before the reference is released
				focusWasInsideDialog = this.hasFocusInsideActionPanelDialog();

				// the popup keeps animating for another 200ms, but the window is already leaving: the next
				// Escape and the next click on the button must not count it as open
				releaseEpicDialog();
			});
		}
		isEpicDialogShown() {
			return this.epicDialog && this.epicDialog.isOpen();
		}
		hasActionPanelDialog() {
			return Boolean(this.epicDialog && this.epicDialog.isOpen() || this.tagDialog && this.tagDialog.isOpen());
		}
		closeActionPanelDialogs() {
			if (this.epicDialog) {
				this.epicDialog.hide();
			}
			if (this.tagDialog) {
				this.tagDialog.hide();
			}
		}
		hasFocusInsideActionPanelDialog() {
			return hasFocusInsidePopups(this.getActionPanelDialogPopups(), document);
		}
		getActionPanelDialogPopups() {
			return [this.tagDialog ? this.tagDialog.getPopup() : null, this.epicDialog ? this.epicDialog.getPopup() : null].filter(popup => Boolean(popup));
		}
		restoreFocusToTrigger(trigger, closingContainer) {
			restoreFocusToTrigger(trigger, document, closingContainer);
		}
		announce(message, politeness = 'polite') {
			this.emit('a11yAnnounce', {
				message,
				politeness
			});
		}
		createSearchDialog(options) {
			return new BX.UI.EntitySelector.Dialog(options);
		}
		getSuggestionListTabOptions(phraseCode) {
			const title = main_core.Loc.getMessage(phraseCode);
			return main_core.Type.isStringFilled(title) ? {
				recentTabOptions: {
					title
				},
				searchTabOptions: {
					title
				}
			} : {};
		}
		createSearchSession(searchType, inputObject, enteredQuery) {
			const session = {
				generation: ++this.searchDialogGeneration,
				searchType,
				inputObject,
				inputContainer: inputObject.getNode(),
				inputNode: inputObject.getInputNode(),
				dialog: null,
				dialogHandlers: {},
				popupHandlers: {},
				inputHandlers: {},
				inputKeyupHandler: null,
				alert: null,
				fragment: enteredQuery,
				revision: 0,
				pendingTokens: new Set(),
				pendingTagRequests: new Map(),
				visible: false,
				closing: false,
				hidden: false,
				released: false
			};
			session.inputKeyupHandler = event => {
				if (event.key === 'Escape') {
					this.handleSearchPopupClose(session);
				}
			};
			session.popupHandlers = {
				onClose: () => this.handleSearchPopupClose(session)
			};
			session.dialogHandlers = {
				onShow: () => this.handleSearchDialogShow(session),
				onHide: () => this.handleSearchDialogHide(session),
				onDestroy: () => this.handleSearchDialogDestroy(session),
				'Tab:onSelect': event => this.handleSearchTabSelect(session, event),
				'ItemNode:onFocus': event => this.handleSearchItemNodeFocus(session, event),
				'ItemNode:onUnfocus': () => this.handleSearchItemNodeUnfocus(session)
			};
			return session;
		}
		registerSearchSession(session, dialog) {
			session.dialog = dialog;
			this.currentSearchSession = session;
			this.currentSearchDialogGeneration = session.generation;
			if (session.searchType === 'tag') {
				this.tagSearchSession = session;
				this.tagSearchDialog = dialog;
			} else {
				this.epicSearchSession = session;
				this.epicSearchDialog = dialog;
			}
			Object.entries(session.inputHandlers).forEach(([eventName, handler]) => {
				session.inputObject.subscribe(eventName, handler);
			});
			session.inputNode.addEventListener('keyup', session.inputKeyupHandler);
		}
		getSearchDialogId(inputObject, searchType, generation) {
			return `${inputObject.getNodeId()}-${searchType}-search-${generation}`;
		}
		isCurrentSearchSession(session) {
			if (session.released || this.currentSearchSession !== session || this.currentSearchDialogGeneration !== session.generation || session.inputObject.getNode() !== session.inputContainer) {
				return false;
			}
			return session.searchType === 'tag' ? this.tagSearchDialog === session.dialog : this.epicSearchDialog === session.dialog;
		}
		isInteractiveSearchSession(session) {
			return this.isCurrentSearchSession(session) && session.visible && !session.closing;
		}
		setSearchFragment(session, fragment) {
			if (session.fragment === fragment) {
				return;
			}
			this.removeSearchSessionAlert(session);
			session.fragment = fragment;
			session.revision++;
		}
		removeSearchSessionAlert(session) {
			if (session.alert) {
				main_core.Dom.remove(session.alert);
				session.alert = null;
			}
		}
		createSearchPendingToken(session, fragment) {
			const token = {
				generation: session.generation,
				revision: ++session.revision,
				fragment
			};
			session.pendingTokens.add(token);
			return token;
		}
		isCurrentSearchPendingToken(session, token) {
			return this.isCurrentSearchSession(session) && session.pendingTokens.has(token) && token.generation === session.generation && token.revision === session.revision;
		}
		finishSearchPendingToken(session, token) {
			session.pendingTokens.delete(token);
			if (session.pendingTokens.size === 0 && session.hidden) {
				this.releaseSearchSession(session);
			}
		}
		closeSearchSession(session, fragmentChanged = false) {
			if (session.released) {
				return;
			}
			if (fragmentChanged) {
				this.setSearchFragment(session, null);
			}
			if (session.hidden) {
				if (session.pendingTokens.size === 0) {
					this.releaseSearchSession(session);
				}
				return;
			}
			if (session.closing) {
				return;
			}
			this.handleSearchPopupClose(session);
			session.dialog.hide();
		}
		releaseSearchSession(session, destroyDialog = true) {
			if (session.released) {
				return;
			}
			session.released = true;
			this.removeSearchSessionAlert(session);
			session.visible = false;
			Object.entries(session.inputHandlers).forEach(([eventName, handler]) => {
				session.inputObject.unsubscribe(eventName, handler);
			});
			session.inputNode.removeEventListener('keyup', session.inputKeyupHandler);
			Object.entries(session.dialogHandlers).forEach(([eventName, handler]) => {
				session.dialog.unsubscribe(eventName, handler);
			});
			Object.entries(session.popupHandlers).forEach(([eventName, handler]) => {
				session.dialog.getPopup().unsubscribe(eventName, handler);
			});
			if (destroyDialog) {
				session.dialog.destroy();
			}
			if (this.currentSearchSession === session) {
				this.currentSearchSession = null;
			}
			if (this.tagSearchSession === session) {
				this.tagSearchSession = null;
				if (this.tagSearchDialog === session.dialog) {
					this.tagSearchDialog = null;
				}
			}
			if (this.epicSearchSession === session) {
				this.epicSearchSession = null;
				if (this.epicSearchDialog === session.dialog) {
					this.epicSearchDialog = null;
				}
			}
		}
		handleSearchDialogShow(session) {
			if (!this.isCurrentSearchSession(session) || session.closing || session.hidden) {
				this.closeSearchSession(session);
				return;
			}
			session.visible = true;
			session.hidden = false;
			const activeTab = session.dialog.getActiveTab();
			if (main_core.Type.isNil(activeTab)) {
				session.inputObject.closeAutocomplete();
				return;
			}
			session.inputObject.openAutocomplete(activeTab.getListBoxId());
			session.inputObject.setAutocompleteActiveOption(session.dialog.getFocusedNode()?.getId());
		}
		handleSearchPopupClose(session) {
			if (session.released || session.closing) {
				return;
			}
			session.visible = false;
			session.closing = true;
			if (this.isCurrentSearchSession(session)) {
				this.removeSearchSessionAlert(session);
				session.inputObject.closeAutocomplete();
			}
		}
		handleSearchDialogHide(session) {
			if (session.released) {
				return;
			}
			this.removeSearchSessionAlert(session);
			session.visible = false;
			session.closing = true;
			session.hidden = true;
			if (session.pendingTokens.size === 0) {
				this.releaseSearchSession(session);
			}
		}
		handleSearchDialogDestroy(session) {
			if (session.released) {
				return;
			}
			this.handleSearchPopupClose(session);
			this.removeSearchSessionAlert(session);
			this.releaseSearchSession(session, false);
		}
		handleSearchTabSelect(session, event) {
			if (!this.isInteractiveSearchSession(session)) {
				return;
			}
			session.inputObject.setAutocompleteActiveOption(null);
			session.inputObject.setAutocompleteListbox(event.getData().tab.getListBoxId());
		}
		handleSearchItemNodeFocus(session, event) {
			if (this.isInteractiveSearchSession(session)) {
				session.inputObject.setAutocompleteActiveOption(event.getData().node.getId());
			}
		}
		handleSearchItemNodeUnfocus(session) {
			if (this.isInteractiveSearchSession(session)) {
				session.inputObject.setAutocompleteActiveOption(null);
			}
		}
		showSearchSession(session, enteredQuery) {
			this.setSearchFragment(session, enteredQuery);
			session.dialog.show();
			this.handleSearchDialogShow(session);
			session.dialog.search(enteredQuery);
		}
		prepareTagSearchSession(inputObject, enteredQuery) {
			const currentSession = this.currentSearchSession;
			if (currentSession && this.isCurrentSearchSession(currentSession) && currentSession.searchType === 'tag' && currentSession.inputObject === inputObject && !currentSession.hidden && !currentSession.closing) {
				return currentSession;
			}
			if (currentSession && !currentSession.released && !currentSession.hidden) {
				this.closeSearchSession(currentSession, true);
			}
			const session = this.createSearchSession('tag', inputObject, enteredQuery);
			session.dialogHandlers.onLoad = event => this.handleTagSearchDialogLoad(session, event);
			session.dialogHandlers.onSearch = event => {
				if (this.isCurrentSearchSession(session)) {
					this.onSearchCallback(event);
				}
			};
			session.dialogHandlers['Item:onSelect'] = event => {
				this.handleTagSearchItemSelect(session, event);
			};
			session.inputHandlers.onEnter = () => this.handleTagSearchEnter(session);
			session.inputHandlers.onMetaEnter = () => this.handleTagSearchMetaEnter(session);
			session.inputHandlers.onAutocompleteSelect = () => this.handleSearchAutocompleteSelect(session);
			const dialog = this.createSearchDialog({
				id: this.getSearchDialogId(inputObject, 'tag', session.generation),
				targetNode: inputObject.getNode(),
				width: inputObject.getNode().offsetWidth,
				height: 210,
				multiple: false,
				dropdownMode: true,
				compactView: true,
				enableSearch: false,
				popupOptions: {
					focusTrap: false,
					events: session.popupHandlers
				},
				entities: [{
					id: 'task-tag',
					options: {
						groupId: this.groupId
					}
				}],
				tabOptions: {
					visible: false
				},
				...this.getSuggestionListTabOptions('TASKS_SCRUM_TASK_ADD_INPUT_TAG_LIST_TITLE'),
				searchOptions: {
					allowCreateItem: false
				},
				footer: BX.Tasks.EntitySelector.Footer,
				footerOptions: {
					userId: this.userId,
					groupId: this.groupId,
					onCreateTag: () => this.createTagFromSearchSession(session)
				},
				clearUnavailableItems: true,
				events: session.dialogHandlers
			});
			this.registerSearchSession(session, dialog);
			return session;
		}
		handleTagSearchDialogLoad(session, event) {
			if (!this.isCurrentSearchSession(session)) {
				return;
			}
			const dialog = event.getTarget();
			main_core.Dom.style(dialog.getFooterContainer(), 'zIndex', 1);
			this.hideDialogLabel(dialog);
		}
		handleTagSearchEnter(session) {
			if (!this.isInteractiveSearchSession(session)) {
				return;
			}
			const searchTab = session.dialog.getSearchTab();
			if (!main_core.Type.isNil(searchTab) && searchTab.isEmptyResult()) {
				session.dialog.hide();
				session.inputNode.focus();
			}
		}
		handleSearchAutocompleteSelect(session) {
			if (this.isInteractiveSearchSession(session)) {
				session.dialog.getFocusedNode()?.click();
			}
		}
		handleTagSearchMetaEnter(session) {
			if (this.isInteractiveSearchSession(session)) {
				this.createTagFromSearchSession(session);
			}
		}
		getTagNameFromSearchSession(session) {
			const regex = new RegExp('\\s|#$', 'm');
			const currentPiece = session.inputNode.value.split(regex).pop();
			return currentPiece.replace('#', '').trim();
		}
		normalizeTagCreationName(tagName) {
			return tagName.trim().toLowerCase();
		}
		createTagFromSearchSession(session) {
			if (!this.isInteractiveSearchSession(session)) {
				return Promise.resolve();
			}
			const tagName = this.getTagNameFromSearchSession(session);
			if (tagName === '') {
				return Promise.resolve();
			}
			const normalizedTagName = this.normalizeTagCreationName(tagName);
			const pendingEntry = session.pendingTagRequests.get(normalizedTagName);
			if (pendingEntry) {
				if (!this.isCurrentSearchPendingToken(session, pendingEntry.activeToken)) {
					this.finishSearchPendingToken(session, pendingEntry.activeToken);
					pendingEntry.activeToken = this.createSearchPendingToken(session, tagName);
				}
				return pendingEntry.promise;
			}
			this.setSearchFragment(session, tagName);
			const token = this.createSearchPendingToken(session, tagName);
			const data = {
				newTag: tagName,
				groupId: this.groupId,
				taskId: 0,
				action: 'add'
			};
			let entry;
			const operation = Promise.resolve().then(() => this.requestSender.addTag(data)).then(response => {
				const activeToken = entry.activeToken;
				if (!this.isCurrentSearchPendingToken(session, activeToken)) {
					return;
				}
				if (!response.data.success) {
					if (session.visible) {
						session.alert = this.showAlert(session.dialog, TAG_ALERT_CLASS, `${response.data.error}: ${activeToken.fragment}`);
					}
					return;
				}
				this.removeSearchSessionAlert(session);
				session.dialog.search(activeToken.fragment);
			}).catch(() => {}).finally(() => {
				if (session.pendingTagRequests.get(normalizedTagName) === entry) {
					session.pendingTagRequests.delete(normalizedTagName);
				}
				this.finishSearchPendingToken(session, entry.activeToken);
			});
			entry = {
				promise: operation,
				activeToken: token
			};
			session.pendingTagRequests.set(normalizedTagName, entry);
			return operation;
		}
		handleTagSearchItemSelect(session, event) {
			if (!this.isInteractiveSearchSession(session)) {
				return;
			}
			let newValue = '';
			const regex = new RegExp('\\s|#$', 'm');
			const currentPiece = session.inputNode.value.split(regex).pop();
			session.inputNode.value.split(regex).forEach(pieceOfValue => {
				if (currentPiece !== pieceOfValue) {
					newValue = newValue + ' ' + pieceOfValue;
				}
			});
			const selectedItem = event.getData().item;
			const tagName = selectedItem.getTitle();
			selectedItem.setSort(1);
			event.getTarget().getTab('all').getRootNode().addItem(selectedItem);
			newValue = newValue + ' #' + tagName;
			session.inputNode.value = newValue.trim();
			this.removeSearchSessionAlert(session);
			if (session.fragment === tagName) {
				session.revision++;
			} else {
				this.setSearchFragment(session, tagName);
			}
			session.inputNode.focus();
			BX.UI.Accessibility.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TAG_SELECTED', {
				'#NAME#': tagName
			}), 'polite');
			selectedItem.deselect();
		}

		//widget on scrum (new task)
		showTagsSearchDialog(inputObject, enteredQuery) {
			if (this.tagsAreConverting) {
				if (this.currentSearchSession && !this.currentSearchSession.released) {
					this.closeSearchSession(this.currentSearchSession, true);
				}
				inputObject.closeAutocomplete();
				return;
			}
			const session = this.prepareTagSearchSession(inputObject, enteredQuery);
			this.showSearchSession(session, enteredQuery);
			return session.dialog;
		}
		closeTagsSearchDialog() {
			const session = this.currentSearchSession;
			if (session && session.searchType === 'tag') {
				this.closeSearchSession(session, true);
			}
		}
		prepareEpicSearchSession(inputObject, enteredQuery) {
			const currentSession = this.currentSearchSession;
			if (currentSession && this.isCurrentSearchSession(currentSession) && currentSession.searchType === 'epic' && currentSession.inputObject === inputObject && !currentSession.hidden && !currentSession.closing) {
				return currentSession;
			}
			if (currentSession && !currentSession.released && !currentSession.hidden) {
				this.closeSearchSession(currentSession, true);
			}
			const session = this.createSearchSession('epic', inputObject, enteredQuery);
			session.dialogHandlers['Search:onItemCreateAsync'] = event => {
				const {
					searchQuery
				} = event.getData();
				return this.createEpicFromSearchSession(session, searchQuery.getQuery());
			};
			session.dialogHandlers['Item:onSelect'] = event => {
				this.handleEpicSearchItemSelect(session, event);
			};
			session.inputHandlers.onMetaEnter = () => this.handleEpicSearchMetaEnter(session);
			session.inputHandlers.onAutocompleteSelect = () => this.handleSearchAutocompleteSelect(session);
			const dialog = this.createSearchDialog({
				id: this.getSearchDialogId(inputObject, 'epic', session.generation),
				targetNode: inputObject.getNode(),
				width: inputObject.getNode().offsetWidth,
				height: 210,
				multiple: false,
				dropdownMode: true,
				enableSearch: false,
				popupOptions: {
					focusTrap: false,
					events: session.popupHandlers
				},
				...this.getSuggestionListTabOptions('TASKS_SCRUM_TASK_ADD_INPUT_EPIC_LIST_TITLE'),
				searchOptions: {
					allowCreateItem: true,
					footerOptions: {
						label: main_core.Loc.getMessage('TASKS_SCRUM_SEARCHER_ACTIONS_EPIC_ADD')
					}
				},
				context: 'epic-selector-' + this.groupId,
				entities: [{
					id: 'epic-selector',
					options: {
						groupId: this.groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}],
				events: session.dialogHandlers
			});
			this.registerSearchSession(session, dialog);
			return session;
		}
		handleEpicSearchMetaEnter(session) {
			if (!this.isInteractiveSearchSession(session)) {
				return;
			}
			const searchTab = session.dialog.getSearchTab();
			if (main_core.Type.isNil(searchTab)) {
				return;
			}
			const lastSearchQuery = searchTab.getLastSearchQuery();
			if (!main_core.Type.isNil(lastSearchQuery)) {
				this.createEpicFromSearchSession(session, lastSearchQuery.getQuery());
			}
		}
		createEpicFromSearchSession(session, epicName) {
			if (!this.isInteractiveSearchSession(session) || epicName === '') {
				return Promise.resolve();
			}
			this.setSearchFragment(session, epicName);
			const token = this.createSearchPendingToken(session, epicName);
			session.inputObject.disable();
			session.inputObject.setSelectedEpicLength([...epicName].length);
			session.inputNode.focus();
			const promise = this.createEpic(epicName).then(epic => {
				if (!this.isCurrentSearchPendingToken(session, token)) {
					return;
				}
				this.addEpicToSearcher(epic);
				this.filterService.addItemToListTypeField('EPIC', {
					NAME: epic.name.trim(),
					VALUE: String(epic.id)
				});
				session.inputObject.unDisable();
				session.inputNode.focus();
				session.inputObject.setEpic(epic);
			}).catch(() => {}).finally(() => this.finishSearchPendingToken(session, token));
			session.dialog.hide();
			return promise;
		}
		handleEpicSearchItemSelect(session, event) {
			if (!this.isInteractiveSearchSession(session)) {
				return;
			}
			const selectedItem = event.getData().item;
			const enteredQuery = String(session.fragment);
			const epicId = Number(selectedItem.getId());
			const epicName = selectedItem.getTitle();
			session.inputNode.value = session.inputNode.value.replace('@' + enteredQuery, '').replace('@', '');
			session.inputNode.value = session.inputNode.value + '@' + epicName;
			session.inputObject.setSelectedEpicLength([...epicName].length);
			this.setSearchFragment(session, epicName);
			session.inputObject.setEpic({
				id: epicId,
				groupId: this.groupId,
				name: epicName,
				description: '',
				createdBy: 0,
				modifiedBy: 0,
				color: ''
			});
			session.inputNode.focus();
			BX.UI.Accessibility.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_EPIC_SELECTED', {
				'#NAME#': epicName
			}), 'polite');
			selectedItem.deselect();
			const token = this.createSearchPendingToken(session, String(epicId));
			this.getEpic(epicId).then(epic => {
				if (this.isCurrentSearchPendingToken(session, token)) {
					session.inputObject.setEpic(epic);
				}
			}).catch(() => {}).finally(() => this.finishSearchPendingToken(session, token));
		}
		showEpicSearchDialog(inputObject, enteredQuery) {
			const session = this.prepareEpicSearchSession(inputObject, enteredQuery);
			this.showSearchSession(session, enteredQuery);
			return session.dialog;
		}
		closeEpicSearchDialog() {
			const session = this.currentSearchSession;
			if (session && session.searchType === 'epic') {
				this.closeSearchSession(session, true);
			}
		}
		createEpic(epicName) {
			return this.requestSender.createEpic({
				groupId: this.groupId,
				name: epicName
			}).then(response => {
				return response.data;
			});
		}
		getEpic(epicId) {
			return this.requestSender.getEpic({
				groupId: this.groupId,
				epicId: epicId
			}).then(response => {
				return response.data;
			});
		}
		hideDialogLabel(dialog) {
			//todo tmp, remove after update selector
			dialog.getContainer().querySelectorAll('.ui-selector-tab-label').forEach(label => {
				main_core.Dom.addClass(label, 'ui-selector-tab-label-hidden');
			});
		}
		onSearchCallback(event) {
			const dialog = event.getTarget();
			this.removeAlert(dialog, TAG_ALERT_CLASS);
			dialog.getFooter().setSearchQuery(event.getData().query);
		}
		createTaskTag(dialog, statusSuccess, item, lifecycleId = null) {
			const tag = dialog.getTagSelectorQuery();
			if (tag.trim() === '') {
				return;
			}
			const data = {
				tag,
				itemIds: [item.getId()],
				groupId: this.groupId,
				action: 'add'
			};
			this.requestSender.updateTaskTags(data).then(response => {
				// the window is destroyed on hide, so only the interface part depends on it being alive
				const dialogIsAlive = this.tagDialog === dialog;
				if (!response.data.success) {
					if (dialogIsAlive) {
						this.showAlert(dialog, TAG_ALERT_CLASS, response.data.error);
					}
					return;
				}
				statusSuccess.status = true;
				if (!dialogIsAlive) {
					// a destroyed window has no item to select, so the group action is emitted directly; the
					// lifecycle id keeps it bound to the selection this dialog was opened on
					this.emit('attachTagToTask', {
						tag,
						lifecycleId
					});
					return;
				}
				const createdItem = dialog.addItem({
					id: tag,
					entityId: 'task-tag',
					title: tag,
					sort: 1,
					badges: [{
						title: response.data.group
					}]
				});
				dialog.getTab('all').getRootNode().addItem(createdItem);
				createdItem.select();
				dialog.getTagSelector().clearTextBox();
				dialog.getFooter().setSearchQuery(dialog.getTagSelectorQuery());
				dialog.focusSearch();
				dialog.selectFirstTab();
			}).catch(() => {
				const failure = main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED');
				if (this.tagDialog === dialog) {
					this.showAlert(dialog, TAG_ALERT_CLASS, failure);
					return;
				}
				this.announce(failure, 'assertive');
			});
		}
		showAlert(dialog, className, error, messageType = TAG_ALERT_TYPE) {
			// the alert lives until the next search, so a repeated failure replaces it and is announced again
			this.removeAlert(dialog, className);
			const alert = renderErrorAlert(className, messageType, error);
			dialog.getFooterContainer().before(alert);
			return alert;
		}
		removeAlert(dialog, className) {
			const notification = dialog.getContainer().querySelector(`div.${className}`);
			if (notification) {
				notification.remove();
			}
		}
		showConvertingMessage() {
			const message = new BX.UI.Dialogs.MessageBox({
				title: main_core.Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_TITLE'),
				message: main_core.Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_TEXT'),
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
				okCaption: main_core.Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_COME_BACK_LATER'),
				popupOptions: {
					closeByEsc: true,
					focusTrap: true
				},
				onOk: function () {
					message.close();
				}
			});
			message.show();
			main_core.Dom.attr(message.getPopupWindow().getPopupContainer(), 'data-testid', CONVERTING_MESSAGE_TEST_ID);
		}
	}

	class Epic extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Epic.Helper');
			this.groupId = parseInt(params.groupId, 10);
			this.entityStorage = params.entityStorage;
			this.sidePanel = params.sidePanel;
			this.filter = params.filter;
			this.tagSearcher = params.tagSearcher;
			this.subscribeToExtension();
		}
		subscribeToExtension() {
			main_core_events.EventEmitter.subscribe('BX.Tasks.Scrum.Epic:afterAdd', baseEvent => {
				this.onAfterAdd(baseEvent);
			});
			main_core_events.EventEmitter.subscribe('BX.Tasks.Scrum.Epic:afterEdit', baseEvent => {
				this.onAfterEdit(baseEvent);
			});
			main_core_events.EventEmitter.subscribe('BX.Tasks.Scrum.Epic:filterByTag', baseEvent => {
				this.emit('filterByTag', baseEvent.getData());
			});
			main_core_events.EventEmitter.subscribe('BX.Tasks.Scrum.Epic:afterRemove', baseEvent => {
				this.onAfterRemove(baseEvent);
			});
		}
		openAddForm() {
			return this.sidePanel.showByExtension('Epic', {
				view: 'add',
				groupId: this.groupId
			});
		}
		onAfterAdd(baseEvent) {
			const epic = baseEvent.getData();
			this.tagSearcher.addEpicToSearcher(epic);
			this.filter.addItemToListTypeField('EPIC', {
				NAME: epic.name.trim(),
				VALUE: String(epic.id)
			});
		}
		onAfterEdit(baseEvent) {
			const epic = baseEvent.getData();
			this.entityStorage.getAllItems().forEach(item => {
				const itemEpic = item.getEpic().getValue();
				if (itemEpic && itemEpic.id === epic.id) {
					item.setEpic(epic);
				}
			});
			this.tagSearcher.removeEpicFromSearcher(epic);
			this.tagSearcher.addEpicToSearcher(epic);
		}
		onAfterRemove(baseEvent) {
			const epic = baseEvent.getData();
			this.entityStorage.getAllItems().forEach(item => {
				const itemEpic = item.getEpic().getValue();
				if (itemEpic && itemEpic.id === epic.id) {
					item.setEpic();
				}
			});
			this.tagSearcher.removeEpicFromSearcher(epic);
		}
	}

	class PullSprint {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
			this.groupId = params.groupId;
			this.listIdsToSkipAdding = new Set();
			this.listIdsToSkipUpdating = new Set();
			this.listIdsToSkipRemoving = new Set();
			this.announcedSprintEvents = new Set();
		}
		getModuleId() {
			return 'tasks';
		}
		getMap() {
			return {
				sprintAdded: this.onSprintAdded.bind(this),
				sprintUpdated: this.onSprintUpdated.bind(this),
				sprintRemoved: this.onSprintRemoved.bind(this)
			};
		}
		onSprintAdded(params) {
			if (this.groupId !== params.groupId) {
				return;
			}
			if (this.needSkipAdd(params.tmpId)) {
				this.cleanSkipAdd(params.tmpId);
				return;
			}
			this.requestSender.getSprintData({
				sprintId: params.id
			}).then(response => {
				response.data.items = [];
				const sprint = Sprint.buildSprint(response.data);
				this.planBuilder.createSprintNode(sprint);
				if (this.shouldAnnounce('added', sprint.getId())) {
					sprint.announceSprintEvent('TASKS_SCRUM_A11Y_SPRINT_ADDED');
				}
			}).catch(response => {});
		}
		onSprintUpdated(params) {
			if (this.groupId !== params.groupId) {
				return;
			}
			if (this.needSkipUpdate(params.id)) {
				this.cleanSkipUpdate(params.id);
				return;
			}
			this.requestSender.getSprintData({
				sprintId: params.id
			}).then(response => {
				response.data.items = [];
				const tmpSprint = Sprint.buildSprint(response.data);
				const sprint = this.entityStorage.findEntityByEntityId(tmpSprint.getId());
				if (sprint) {
					const currentStatus = sprint.getStatus();
					sprint.updateYourself(tmpSprint);
					if (tmpSprint.getStatus() !== currentStatus) {
						if (tmpSprint.getStatus() === 'active') {
							this.planBuilder.moveSprintToActiveListNode(sprint);
							if (this.shouldAnnounce('started', sprint.getId())) {
								sprint.announceSprintEvent('TASKS_SCRUM_A11Y_SPRINT_STARTED');
							}
						}
						if (tmpSprint.getStatus() === 'completed') {
							if (this.shouldAnnounce('completed', sprint.getId())) {
								sprint.announceSprintEvent('TASKS_SCRUM_A11Y_SPRINT_COMPLETED');
							}
							sprint.hideContent();
							sprint.getItems().forEach(item => {
								if (item.isShownSubTasks()) {
									item.hideSubTasks();
								}
								sprint.removeItem(item);
								item.removeYourself();
							});
							sprint.setBlank(sprint);
							this.planBuilder.moveSprintToCompletedListNode(sprint);
						}
					}
					this.planBuilder.updatePlannedSprints(this.entityStorage.getPlannedSprints(), !main_core.Type.isUndefined(this.entityStorage.getActiveSprint()));
					this.planBuilder.updateSprintContainers();
				}
			}).catch(response => {});
		}
		onSprintRemoved(params) {
			if (this.groupId !== params.groupId) {
				return;
			}
			if (this.needSkipRemove(params.id)) {
				this.cleanSkipRemove(params.id);
				return;
			}
			const sprint = this.entityStorage.findEntityByEntityId(params.id);
			if (sprint) {
				if (this.shouldAnnounce('removed', sprint.getId())) {
					sprint.announceSprintEvent('TASKS_SCRUM_A11Y_SPRINT_REMOVED');
				}
				sprint.removeYourself();
				this.entityStorage.removeSprint(sprint.getId());
				this.planBuilder.updateSprintContainers();
			}
		}
		addTmpIdToSkipAdding(tmpId) {
			this.listIdsToSkipAdding.add(tmpId);
		}
		addIdToSkipUpdating(sprintId) {
			this.listIdsToSkipUpdating.add(sprintId);
		}
		addIdToSkipRemoving(sprintId) {
			this.listIdsToSkipRemoving.add(sprintId);
		}
		needSkipAdd(tmpId) {
			return this.listIdsToSkipAdding.has(tmpId);
		}
		cleanSkipAdd(tmpId) {
			this.listIdsToSkipAdding.delete(tmpId);
		}
		needSkipUpdate(sprintId) {
			return this.listIdsToSkipUpdating.has(sprintId);
		}
		cleanSkipUpdate(sprintId) {
			this.listIdsToSkipUpdating.delete(sprintId);
		}
		needSkipRemove(sprintId) {
			return this.listIdsToSkipRemoving.has(sprintId);
		}
		cleanSkipRemove(sprintId) {
			this.listIdsToSkipRemoving.delete(sprintId);
		}
		shouldAnnounce(kind, sprintId) {
			const key = `${kind}:${sprintId}`;
			if (this.announcedSprintEvents.has(key)) {
				return false;
			}
			this.announcedSprintEvents.add(key);
			return true;
		}
	}

	const REQUEST_ID_TO_SKIP_UPDATE_TTL = 10000;
	class PullItem {
		#pendingItemUpdates = new Map();
		constructor(params) {
			this.requestSender = params.requestSender;
			this.planBuilder = params.planBuilder;
			this.entityStorage = params.entityStorage;
			this.entityCounters = params.entityCounters;
			this.tagSearcher = params.tagSearcher;
			this.itemMover = params.itemMover;
			this.currentUserId = params.currentUserId;
			this.groupId = params.groupId;
			this.listToAddAfterUpdate = new Set();
			this.listIdsToSkipAdding = new Set();
			this.listIdsToSkipUpdating = new Set();
			this.itemRequestIdsToSkipUpdating = new Map();
			this.itemUpdateRevisions = new Map();
			this.listIdsToSkipRemoving = new Set();
			this.listIdsToSkipSorting = new Set();
			this.itemDataRequestIds = new Map();
			this.itemSortRequestIds = new Map();
			this.itemDataRequestCounter = 0;
			this.pendingHierarchyRequests = new Map();
			this.pendingParentDataRequests = new Map();
			this.pendingFamilyRecoveries = new Map();
			this.itemMover.subscribe('calculateSort', this.onCalculateSort.bind(this));
		}
		getModuleId() {
			return 'tasks';
		}
		getMap() {
			return {
				itemAdded: this.onItemAdded.bind(this),
				itemUpdated: this.onItemUpdated.bind(this),
				itemRemoved: this.onItemRemoved.bind(this),
				itemSortUpdated: this.onItemSortUpdated.bind(this),
				comment_add: this.onCommentAdd.bind(this)
			};
		}
		onItemAdded(params) {
			if (this.groupId !== params.groupId) {
				return;
			}
			this.invalidateItemsLoad([this.entityStorage.findEntityByItemId(params.id)]);
			const requestId = this.registerItemDataRequest([params.id]);
			this.invalidatePendingHierarchyRequest(params.id);
			const parentRequest = this.beginParentDataRequest(params.id);
			this.setDelayedAdd(params.id);
			return this.externalAdd(params.id).finally(() => this.cleanDelayedAdd(params.id)).then(() => {
				if (!this.isCurrentParentDataRequest(params.id, parentRequest)) {
					return;
				}
				return this.requestSender.getItemData({
					itemIds: [params.id]
				}).then(response => {
					if (!this.isLatestItemDataRequest(params.id, requestId) || !this.isCurrentParentDataRequest(params.id, parentRequest)) {
						return;
					}
					const itemData = response.data.find(itemData => itemData.id === params.id);
					const item = Item.buildItem(itemData);
					return this.addItemToEntity(item, parentRequest);
				}).catch(response => {});
			}).catch(() => {}).finally(() => this.finishParentDataRequest(params.id, parentRequest));
		}
		onItemUpdated(params) {
			return this.onItemsUpdated([params]);
		}
		onItemsUpdated(items) {
			const groupItems = items.filter(params => this.groupId === params.groupId);
			if (groupItems.length === 0) {
				return Promise.resolve();
			}
			this.invalidateItemsLoad(groupItems.map(params => this.entityStorage.findEntityByItemId(params.id)));
			const updates = new Map();
			groupItems.forEach(params => {
				if (this.needSkipRequestUpdate(params)) {
					return;
				}
				this.invalidatePendingHierarchyRequest(params.id);
				const parentRequest = this.beginParentDataRequest(params.id);
				const skipUpdate = this.listIdsToSkipUpdating.delete(params.id) && !this.#pendingItemUpdates.has(params.id);
				const revision = this.increaseItemUpdateRevision(params.id);
				if (!skipUpdate) {
					this.#pendingItemUpdates.set(params.id, revision);
				}
				updates.set(params.id, {
					params,
					parentRequest,
					revision,
					skipUpdate
				});
			});
			if (updates.size === 0) {
				return Promise.resolve();
			}
			const itemIds = [...updates.keys()];
			const requestId = this.registerItemDataRequest(itemIds);
			const batch = updates.size > 1 ? {
				invalidatedItemIds: new Set()
			} : null;
			if (batch) {
				this.pendingSortHierarchyBatches = this.pendingSortHierarchyBatches || new Set();
				this.pendingSortHierarchyBatches.add(batch);
			}
			return this.requestSender.getItemData({
				itemIds
			}).then(response => {
				const pendingItemOperations = [];
				const parentsToReconcile = [];
				response.data.forEach(itemData => {
					if (!this.isLatestItemDataRequest(itemData.id, requestId)) {
						return;
					}
					const update = updates.get(itemData.id);
					if (!update || this.getItemUpdateRevision(itemData.id) !== update.revision || !this.isCurrentParentDataRequest(itemData.id, update.parentRequest)) {
						return;
					}
					const item = Item.buildItem(itemData);
					if (this.isDelayedAdd(item.getId())) {
						this.cleanDelayedAdd(item.getId());
						if (this.needSkipAdd(update.params.tmpId)) {
							this.cleanSkipAdd(update.params.tmpId);
							return;
						}
						pendingItemOperations.push(this.addItemToEntity(item, update.parentRequest));
						return;
					}
					const visibleItem = this.entityStorage.findItemByItemId(item.getId());
					const visibleParent = Boolean(visibleItem && !visibleItem.isSubTask() && !item.isSubTask());
					const batchHierarchy = Boolean(batch && visibleParent);
					if (!update.skipUpdate) {
						pendingItemOperations.push(this.updateItem(item, visibleItem, !batchHierarchy, update.parentRequest));
					}
					if (batchHierarchy) {
						parentsToReconcile.push(item);
					} else if (update.skipUpdate && visibleParent) {
						pendingItemOperations.push(this.reconcileVisibleSubTasks(item));
					}
				});
				return Promise.all(pendingItemOperations).then(() => batch ? this.reconcileVisibleSubTasksBatch(parentsToReconcile, batch) : undefined);
			}).catch(response => {}).finally(() => {
				if (batch) {
					this.pendingSortHierarchyBatches.delete(batch);
				}
				updates.forEach((update, itemId) => {
					this.finishParentDataRequest(itemId, update.parentRequest);
					if (this.#pendingItemUpdates.get(itemId) === update.revision) {
						this.#pendingItemUpdates.delete(itemId);
					}
				});
			});
		}
		onItemRemoved(params) {
			if (this.groupId !== params.groupId) {
				return;
			}
			this.registerItemDataRequest([params.id]);
			this.registerItemSortRequest([params.id]);
			this.invalidateItemsLoad([this.entityStorage.findEntityByItemId(params.id)]);
			this.invalidatePendingHierarchyRequest(params.id);
			if (this.needSkipRemove(params.id)) {
				this.cleanSkipRemove(params.id);
				return;
			}
			const item = this.entityStorage.findItemByItemId(params.id);
			if (item) {
				const entity = this.entityStorage.findEntityByItemId(item.getId());
				const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, entity);
				if (!item.isSubTask()) {
					entity.adjustNumberTasks(-1);
				}
				entity.removeItem(item);
				item.removeYourself();
				this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
				this.updateEntityCounters(entity);
			}
		}
		onItemSortUpdated(itemsSortInfo) {
			const itemIdsToSort = Object.entries(itemsSortInfo).filter(([, info]) => !this.needSkipSort(info.tmpId) && !info.normalized).map(([itemId]) => parseInt(itemId, 10));
			const requestId = this.registerItemSortRequest(itemIdsToSort);
			const parentRequests = new Map();
			itemIdsToSort.forEach(itemId => {
				this.invalidatePendingHierarchyRequest(itemId);
				parentRequests.set(itemId, this.beginParentDataRequest(itemId));
			});
			const normalizationEntityIds = new Set();
			Object.values(itemsSortInfo).forEach(info => {
				if (!this.needSkipSort(info.tmpId) && info.normalizationRequired && !main_core.Type.isUndefined(info.entityId)) {
					normalizationEntityIds.add(info.entityId);
				}
			});
			const normalizationEntities = [...normalizationEntityIds].map(entityId => this.entityStorage.findEntityByEntityId(entityId)).filter(entity => Boolean(entity));
			const syncLoadedItemsSort = () => Promise.all(normalizationEntities.map(entity => this.itemMover.syncLoadedItemsSort(entity)));
			const retryLoadedItemsSortSync = () => Promise.all(normalizationEntities.map(entity => this.itemMover.retryLoadedItemsSortSync(entity)));
			return syncLoadedItemsSort().then(() => this.applyItemSortUpdated(itemsSortInfo, requestId, parentRequests), () => {
				return retryLoadedItemsSortSync().then(() => this.applyItemSortUpdated(itemsSortInfo, requestId, parentRequests)).catch(() => {
					this.clearItemSortRequest(itemIdsToSort, requestId);
					parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));
				});
			});
		}
		applyItemSortUpdated(itemsSortInfo, requestId = null, parentRequests = null) {
			if (!parentRequests) {
				parentRequests = new Map();
				Object.entries(itemsSortInfo).forEach(([itemId, info]) => {
					if (this.needSkipSort(info.tmpId) || info.normalized) {
						return;
					}
					const parsedItemId = parseInt(itemId, 10);
					this.invalidatePendingHierarchyRequest(parsedItemId);
					parentRequests.set(parsedItemId, this.beginParentDataRequest(parsedItemId));
				});
			}
			const itemsInfoToSort = new Map();
			Object.entries(itemsSortInfo).forEach(([itemId, info]) => {
				if (!this.needSkipSort(info.tmpId)) {
					const parsedItemId = parseInt(itemId, 10);
					if (info.normalized) {
						const loadedItem = this.entityStorage.findItemByItemId(parsedItemId);
						if (loadedItem && !main_core.Type.isUndefined(info.sort)) {
							loadedItem.setSort(info.sort);
						}
					} else if (parentRequests.has(parsedItemId) && this.isCurrentParentDataRequest(parsedItemId, parentRequests.get(parsedItemId))) {
						itemsInfoToSort.set(parsedItemId, info);
					}
				}
				this.cleanSkipSort(info.tmpId);
			});
			if (itemsInfoToSort.size === 0) {
				parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));
				return;
			}
			this.invalidateItemsLoad(this.getEntitiesAffectedBySort(itemsInfoToSort));
			const itemSortRequestId = requestId ?? this.registerItemSortRequest([...itemsInfoToSort.keys()]);
			this.pendingSortHierarchyBatches = this.pendingSortHierarchyBatches || new Set();
			const batch = {
				invalidatedItemIds: new Set()
			};
			this.pendingSortHierarchyBatches.add(batch);
			return this.requestSender.getItemData({
				itemIds: [...itemsInfoToSort.keys()]
			}).then(response => {
				const pendingItemOperations = [];
				const itemsToSort = new Map();
				const freshItems = new Map();
				response.data.forEach(itemData => {
					if (!this.isLatestItemSortRequest(itemData.id, itemSortRequestId) || batch.invalidatedItemIds.has(String(itemData.id)) || !parentRequests.has(itemData.id) || !this.isCurrentParentDataRequest(itemData.id, parentRequests.get(itemData.id))) {
						return;
					}
					const freshItem = Item.buildItem(itemData);
					let item = this.entityStorage.findItemByItemId(itemData.id);
					if (!item) {
						pendingItemOperations.push(this.addItemToEntity(freshItem, parentRequests.get(itemData.id), null, false));
						freshItems.set(freshItem.getId(), freshItem);
						return;
					} else if (item.isSubTask() !== freshItem.isSubTask()) {
						pendingItemOperations.push(this.updateItem(freshItem, item, false, parentRequests.get(item.getId())));
						freshItems.set(freshItem.getId(), freshItem);
						return;
					} else {
						item.updateYourself(freshItem);
					}
					itemsToSort.set(item.getId(), item);
					freshItems.set(item.getId(), freshItem);
				});
				itemsToSort.forEach(item => {
					if (item.isParentTask() && item.isShownSubTasks()) {
						item.hideSubTasks();
					}
					const sourceEntity = this.entityStorage.findEntityByItemId(item.getId()) ?? this.entityStorage.findEntityByEntityId(item.getEntityId());
					if (sourceEntity) {
						let targetEntity = this.entityStorage.findEntityByEntityId(item.getEntityId());
						if (!targetEntity || sourceEntity.getId() === targetEntity.getId()) {
							targetEntity = sourceEntity;
						}
						const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
						this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					}
					const freshItem = freshItems.get(item.getId());
					if (item !== freshItem && freshItem.getSubTasksInfo()) {
						item.setSubTasksInfo(freshItem.getSubTasksInfo());
					}
				});
				return Promise.all(pendingItemOperations).then(() => this.reconcileVisibleSubTasksBatch([...freshItems.values()], batch));
			}).catch(response => {}).finally(() => {
				this.pendingSortHierarchyBatches.delete(batch);
				parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));
			});
		}
		registerItemDataRequest(itemIds) {
			const requestId = ++this.itemDataRequestCounter;
			itemIds.forEach(itemId => this.itemDataRequestIds.set(Number(itemId), requestId));
			return requestId;
		}
		registerItemSortRequest(itemIds) {
			const requestId = ++this.itemDataRequestCounter;
			itemIds.forEach(itemId => this.itemSortRequestIds.set(Number(itemId), requestId));
			return requestId;
		}
		clearItemSortRequest(itemIds, requestId) {
			itemIds.forEach(itemId => {
				const normalizedItemId = Number(itemId);
				if (this.itemSortRequestIds.get(normalizedItemId) === requestId) {
					this.itemSortRequestIds.delete(normalizedItemId);
				}
			});
		}
		isLatestItemDataRequest(itemId, requestId) {
			return this.itemDataRequestIds.get(Number(itemId)) === requestId;
		}
		isLatestItemSortRequest(itemId, requestId) {
			return this.itemSortRequestIds.get(Number(itemId)) === requestId;
		}
		onCommentAdd(params) {
			const participants = main_core.Type.isArray(params.participants) ? params.participants : [];
			if (participants.includes(this.currentUserId.toString())) {
				const xmlId = params.entityXmlId.split('_');
				if (xmlId) {
					const entityType = xmlId[0];
					const taskId = xmlId[1];
					const item = this.entityStorage.findItemBySourceId(taskId);
					if (entityType === 'TASK' && item) {
						this.requestSender.getCurrentState({
							taskId: item.getSourceId()
						}).then(response => {
							const tmpItem = Item.buildItem(response.data.itemData);
							this.updateItem(tmpItem, item);
						}).catch(response => {
							this.requestSender.showErrorAlert(response);
						});
					}
				}
			}
		}
		invalidateItemsLoad(entities) {
			if (entities.length === 0 || entities.some(entity => !entity)) {
				this.planBuilder.invalidateAllItemsLoadRequests();
				return;
			}
			new Map(entities.map(entity => [entity.getId(), entity])).forEach(entity => this.planBuilder.invalidateItemsLoadRequests(entity));
		}
		getEntitiesAffectedBySort(itemsInfoToSort) {
			const entities = [];
			itemsInfoToSort.forEach((info, itemId) => {
				entities.push(this.entityStorage.findEntityByItemId(itemId));
				if (!main_core.Type.isUndefined(info.entityId)) {
					entities.push(this.entityStorage.findEntityByEntityId(info.entityId));
				}
			});
			return entities;
		}
		addItemToEntity(item, parentRequest = null, isOriginRequestCurrent = null, reconcileHierarchy = true) {
			if (item.isSubTask()) {
				const parentItem = this.entityStorage.findItemBySourceId(item.getParentTaskId());
				if (parentItem && !parentItem.isDecompositionMode()) {
					parentItem.hideSubTasks();
					parentItem.cleanSubTasks();
				} else if (!parentItem) {
					return this.loadMissingParent(item, parentRequest, isOriginRequestCurrent);
				}
				return;
			}
			return this.requestSender.hasTaskInFilter({
				taskId: item.getSourceId()
			}).then(response => {
				if (parentRequest && !this.isCurrentParentDataRequest(item.getId(), parentRequest)) {
					return;
				}
				if (isOriginRequestCurrent && !isOriginRequestCurrent()) {
					return;
				}
				if (!response.data.has) {
					return;
				}
				const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
				if (!entity) {
					return;
				}
				const existingItem = this.entityStorage.findItemBySourceId(item.getSourceId());
				if (existingItem) {
					this.updateEntityCounters(entity);
					return this.updateItem(item, existingItem, true, parentRequest);
				}
				entity.adjustNumberTasks(1);
				this.itemMover.moveToPosition(entity, entity, item);
				if (reconcileHierarchy) {
					return this.reconcileVisibleSubTasks(item);
				}
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		loadMissingParent(item, itemRequest = null, isOriginRequestCurrent = null) {
			const parentTaskId = item.getParentTaskId();
			const isCurrentOrigin = () => (!itemRequest || this.isCurrentParentDataRequest(item.getId(), itemRequest)) && (!isOriginRequestCurrent || isOriginRequestCurrent());
			if (!isCurrentOrigin() || this.entityStorage.findItemBySourceId(parentTaskId)) {
				return Promise.resolve();
			}
			const pendingRecovery = this.pendingFamilyRecoveries.get(parentTaskId);
			if (pendingRecovery) {
				pendingRecovery.origins.add(isCurrentOrigin);
				return pendingRecovery.promise;
			}
			const recovery = {
				origins: new Set([isCurrentOrigin]),
				promise: null
			};
			const hasCurrentOrigin = () => [...recovery.origins].some(isCurrent => isCurrent());
			const requestId = this.itemDataRequestCounter;
			this.pendingFamilyRecoveries.set(parentTaskId, recovery);
			recovery.promise = Promise.resolve().then(() => this.requestSender.getCurrentState({
				taskId: parentTaskId
			})).then(response => {
				if (!hasCurrentOrigin()) {
					return;
				}
				const parentData = response.data.itemData;
				if (!parentData || parentData.sourceId !== parentTaskId || parentData.groupId !== this.groupId || this.entityStorage.findItemBySourceId(parentTaskId) || (this.itemDataRequestIds.get(Number(parentData.id)) ?? 0) > requestId || (this.itemSortRequestIds.get(Number(parentData.id)) ?? 0) > requestId) {
					return;
				}
				const parentEntity = this.entityStorage.findEntityByEntityId(parentData.entityId);
				if (!parentEntity || parentEntity.isCompleted()) {
					return;
				}
				const parentItem = Item.buildItem(parentData);
				const parentRequest = this.beginParentDataRequest(parentData.id);
				const isCurrentRecovery = () => this.isCurrentParentDataRequest(parentData.id, parentRequest) && hasCurrentOrigin();
				return Promise.resolve(parentItem.isSubTask() ? this.loadMissingParent(parentItem, parentRequest, isCurrentRecovery) : this.addItemToEntity(parentItem, parentRequest, isCurrentRecovery)).finally(() => this.finishParentDataRequest(parentData.id, parentRequest));
			}).catch(response => {}).finally(() => {
				if (this.pendingFamilyRecoveries.get(parentTaskId) === recovery) {
					this.pendingFamilyRecoveries.delete(parentTaskId);
				}
			});
			return recovery.promise;
		}
		updateItem(tmpItem, item, reconcileHierarchy = true, parentRequest = null) {
			if (parentRequest && !this.isCurrentParentDataRequest(tmpItem.getId(), parentRequest)) {
				return;
			}
			if (!item) {
				item = this.entityStorage.findItemByItemId(tmpItem.getId());
			}
			if (item) {
				const isParentChangeAction = tmpItem.isSubTask() !== item.isSubTask();
				if (isParentChangeAction) {
					const entity = this.entityStorage.findEntityByItemId(item.getId());
					if (!entity) {
						return;
					}
					const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, entity);
					if (tmpItem.isSubTask()) {
						entity.removeItems([item], true);
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
						this.updateEntityCounters(entity);
						return this.addItemToEntity(tmpItem, parentRequest);
					}
					const parentItem = this.entityStorage.findItemBySourceId(item.getParentTaskId());
					if (parentItem && parentItem !== item && parentItem.isParentTask()) {
						parentItem.getSubTasks()?.getList().delete(item.getId());
					}
					entity.removeItem(item);
					item.removeYourself();
					return Promise.resolve(this.addItemToEntity(tmpItem, parentRequest)).finally(() => {
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
						this.updateEntityCounters(entity);
					});
				}
				const targetEntityId = tmpItem.getEntityId();
				const sourceEntityId = item.getEntityId();
				const targetEntity = this.entityStorage.findEntityByEntityId(targetEntityId);
				const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
				const tmpItemSort = tmpItem.getSort();
				const sortChanged = Number.isFinite(tmpItemSort) && item.getSort() !== tmpItemSort;
				if (sortChanged) {
					item.setSort(tmpItemSort);
					if (item.isParentTask() && item.isShownSubTasks()) {
						item.hideSubTasks();
					}
				}
				if (tmpItem.getEntityId() !== item.getEntityId()) {
					if (targetEntity && sourceEntity) {
						const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
						this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					}
				} else {
					if (sortChanged && !item.isSubTask() && sourceEntity && targetEntity) {
						const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
						this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					} else {
						this.updateEntityCounters(targetEntity);
					}
				}
				const itemEntity = this.entityStorage.findEntityByItemId(item.getId());
				const listItems = itemEntity ? itemEntity.getListItems() : null;
				const focusSnapshot = listItems ? listItems.takeItemUpdateFocusSnapshot(item) : null;
				item.updateYourself(tmpItem);
				if (listItems) {
					listItems.restoreItemUpdateFocus(item, focusSnapshot);
				}
				if (tmpItem.getSubTasksInfo()) {
					item.setSubTasksInfo(tmpItem.getSubTasksInfo());
				}
				if (reconcileHierarchy) {
					return this.reconcileVisibleSubTasks(tmpItem);
				}
			} else {
				if (tmpItem.isSubTask()) {
					// Loaded subtasks belong to their parent, not to the root item index.
					const targetEntity = this.entityStorage.findEntityByEntityId(tmpItem.getEntityId());
					if (targetEntity) {
						this.updateEntityCounters(targetEntity);
					}
					if (!this.entityStorage.findItemBySourceId(tmpItem.getParentTaskId())) {
						return this.loadMissingParent(tmpItem, parentRequest);
					}
				} else {
					return this.addItemToEntity(tmpItem, parentRequest);
				}
			}
		}
		beginParentDataRequest(itemId) {
			const request = {};
			this.pendingParentDataRequests.set(String(itemId), request);
			return request;
		}
		isCurrentParentDataRequest(itemId, request) {
			return this.pendingParentDataRequests.get(String(itemId)) === request;
		}
		finishParentDataRequest(itemId, request) {
			if (this.isCurrentParentDataRequest(itemId, request)) {
				this.pendingParentDataRequests.delete(String(itemId));
			}
		}
		invalidatePendingHierarchyRequest(itemId) {
			this.pendingParentDataRequests.delete(String(itemId));
			if (this.pendingSortHierarchyBatches) {
				this.pendingSortHierarchyBatches.forEach(batch => {
					batch.invalidatedItemIds.add(String(itemId));
				});
			}
			this.pendingHierarchyRequests.forEach((request, parentItemId) => {
				if (String(parentItemId) === String(itemId)) {
					request.invalidated = true;
					request.nextParentItem = null;
				} else if (request.itemIds.some(id => String(id) === String(itemId))) {
					request.invalidated = true;
				}
			});
		}
		reconcileVisibleSubTasks(parentItem) {
			const parentItemId = parentItem.getId();
			const pendingRequest = this.pendingHierarchyRequests.get(parentItemId);
			if (pendingRequest) {
				pendingRequest.invalidated = true;
				pendingRequest.nextParentItem = parentItem;
				return;
			}
			const visibleParent = this.entityStorage.findItemByItemId(parentItemId);
			if (!visibleParent || visibleParent.getSourceId() !== parentItem.getSourceId()) {
				return;
			}
			const parentEntity = this.entityStorage.findEntityByItemId(parentItemId);
			if (!parentEntity || parentEntity.isCompleted()) {
				return;
			}
			const subTasksInfo = parentItem.getSubTasksInfo();
			if (!subTasksInfo) {
				return;
			}
			const childSourceIds = Object.keys(subTasksInfo);
			if (childSourceIds.length === 0) {
				return;
			}
			const itemIds = this.entityStorage.findRootItemIdsBySourceIds(new Set(childSourceIds));
			if (itemIds.length === 0) {
				return;
			}
			const requestedItems = new Map(itemIds.map(itemId => [String(itemId), this.entityStorage.findItemByItemId(itemId)]));
			const request = {
				itemIds,
				invalidated: false,
				nextParentItem: parentItem
			};
			this.pendingHierarchyRequests.set(parentItemId, request);
			return this.requestSender.getItemData({
				itemIds
			}).then(response => {
				if (request.invalidated) {
					return;
				}
				const currentParent = this.entityStorage.findItemByItemId(parentItemId);
				if (currentParent !== visibleParent || currentParent.getSourceId() !== parentItem.getSourceId()) {
					return;
				}
				const currentParentEntity = this.entityStorage.findEntityByItemId(parentItemId);
				if (currentParentEntity !== parentEntity || currentParentEntity.isCompleted()) {
					return;
				}
				const currentSubTasksInfo = currentParent.getSubTasksInfo() || {};
				const removals = new Map();
				response.data.forEach(itemData => {
					const requestedItem = requestedItems.get(String(itemData.id));
					if (!requestedItem || this.entityStorage.findItemByItemId(itemData.id) !== requestedItem) {
						return;
					}
					this.collectReconciledChild(removals, parentItem, currentSubTasksInfo, itemData);
				});
				this.removeReconciledChildren(removals);
			}).catch(response => {}).finally(() => {
				if (this.pendingHierarchyRequests.get(parentItemId) !== request) {
					return;
				}
				this.pendingHierarchyRequests.delete(parentItemId);
				if (request.invalidated && request.nextParentItem) {
					return this.reconcileVisibleSubTasks(request.nextParentItem);
				}
			});
		}
		reconcileVisibleSubTasksBatch(parentItems, batch) {
			const parentsById = new Map();
			const parentIdsByChildSourceId = new Map();
			parentItems.forEach(parentItem => {
				if (batch.invalidatedItemIds.has(String(parentItem.getId()))) {
					return;
				}
				const subTasksInfo = parentItem.getSubTasksInfo();
				if (!subTasksInfo) {
					return;
				}
				Object.keys(subTasksInfo).forEach(childSourceId => {
					if (!parentIdsByChildSourceId.has(childSourceId)) {
						parentIdsByChildSourceId.set(childSourceId, new Set());
					}
					parentIdsByChildSourceId.get(childSourceId).add(parentItem.getId());
				});
				parentsById.set(parentItem.getId(), parentItem);
			});
			if (parentIdsByChildSourceId.size === 0) {
				return Promise.resolve();
			}
			const visibleParents = new Map();
			const visibleRoots = new Map();
			const visit = (item, entity) => {
				const parentItem = parentsById.get(item.getId());
				if (parentItem && item.getSourceId() === parentItem.getSourceId()) {
					visibleParents.set(parentItem.getId(), {
						parentItem,
						item,
						entity
					});
				}
				const parentIds = parentIdsByChildSourceId.get(String(item.getSourceId()));
				if (parentIds && !item.isSubTask()) {
					visibleRoots.set(String(item.getId()), {
						item,
						entity,
						parentIds
					});
				}
			};
			const backlog = this.entityStorage.backlog;
			backlog.getItems().forEach(item => visit(item, backlog));
			this.entityStorage.sprints.forEach(sprint => {
				if (!sprint.isCompleted()) {
					sprint.getItems().forEach(item => visit(item, sprint));
				}
			});
			const rootsToRefresh = new Map();
			visibleRoots.forEach((root, id) => {
				if ([...root.parentIds].some(parentId => visibleParents.has(parentId))) {
					rootsToRefresh.set(id, root);
				}
			});
			if (rootsToRefresh.size === 0) {
				return Promise.resolve();
			}
			const itemIds = [...rootsToRefresh.values()].map(({
				item
			}) => item.getId());
			return this.requestSender.getItemData({
				itemIds
			}).then(response => {
				const currentParentsByTaskId = new Map();
				visibleParents.forEach((parent, parentId) => {
					if (batch.invalidatedItemIds.has(String(parentId)) || parent.entity.isCompleted() || !this.isEntityRegistered(parent.entity) || parent.entity.getItems().get(parentId) !== parent.item) {
						return;
					}
					currentParentsByTaskId.set(String(parent.parentItem.getSourceId()), {
						...parent,
						subTasksInfo: parent.item.getSubTasksInfo() || {}
					});
				});
				const removals = new Map();
				response.data.forEach(itemData => {
					const root = rootsToRefresh.get(String(itemData.id));
					if (!root || batch.invalidatedItemIds.has(String(itemData.id)) || root.entity.isCompleted() || !this.isEntityRegistered(root.entity) || root.entity.getItems().get(root.item.getId()) !== root.item) {
						return;
					}
					const parent = currentParentsByTaskId.get(String(itemData.parentTaskId));
					if (parent && root.parentIds.has(parent.parentItem.getId())) {
						this.collectReconciledChild(removals, parent.parentItem, parent.subTasksInfo, itemData, root.item, root.entity);
					}
				});
				this.removeReconciledChildren(removals);
			});
		}
		isEntityRegistered(entity) {
			return entity === this.entityStorage.backlog || this.entityStorage.sprints.get(entity.getId()) === entity;
		}
		collectReconciledChild(removals, parentItem, subTasksInfo, itemData, rootItem, rootEntity) {
			if (itemData.isSubTask !== 'Y' || itemData.parentTaskId !== parentItem.getSourceId()) {
				return;
			}
			const item = rootItem || this.entityStorage.findItemByItemId(itemData.id);
			if (!item || item.isSubTask() || !Object.prototype.hasOwnProperty.call(subTasksInfo, item.getSourceId())) {
				return;
			}
			const entity = rootEntity || this.entityStorage.findEntityByItemId(item.getId());
			if (!entity || entity.isCompleted()) {
				return;
			}
			if (!removals.has(entity)) {
				removals.set(entity, new Set());
			}
			removals.get(entity).add(item);
		}
		removeReconciledChildren(removals) {
			removals.forEach((items, entity) => {
				const itemsToRemove = [...items];
				const focusedItem = itemsToRemove.find(item => {
					const node = item.getNode ? item.getNode() : null;
					return node && node.contains(document.activeElement);
				});
				const focusSnapshot = focusedItem ? this.itemMover.takeFocusedItemSnapshot(focusedItem, entity) : null;
				if (entity.removeItems(itemsToRemove, true) > 0) {
					this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					this.updateEntityCounters(entity);
				}
			});
		}
		updateEntityCounters(sourceEntity, endEntity) {
			const entities = new Map();
			entities.set(sourceEntity.getId(), sourceEntity);
			if (endEntity) {
				entities.set(endEntity.getId(), endEntity);
			}
			this.entityCounters.updateCounters(entities);
		}
		onCalculateSort(baseEvent) {
			const listSortInfo = baseEvent.getData();
			Object.entries(listSortInfo).forEach(([itemId, info]) => {
				if (Object.prototype.hasOwnProperty.call(info, 'tmpId')) {
					this.addTmpIdToSkipSorting(info.tmpId);
				}
			});
		}
		addTmpIdToSkipAdding(tmpId) {
			this.listIdsToSkipAdding.add(tmpId);
		}
		addIdToSkipUpdating(itemId) {
			this.listIdsToSkipUpdating.add(itemId);
			this.invalidatePendingHierarchyRequest(itemId);
			if (this.#pendingItemUpdates.has(itemId)) {
				this.#pendingItemUpdates.set(itemId, this.increaseItemUpdateRevision(itemId));
			}
		}
		addRequestIdToSkipUpdating(itemId, requestId) {
			const itemKey = String(itemId);
			if (!this.itemRequestIdsToSkipUpdating.has(itemKey)) {
				this.itemRequestIdsToSkipUpdating.set(itemKey, new Set());
			}
			this.itemRequestIdsToSkipUpdating.get(itemKey).add(requestId);
			setTimeout(() => this.cleanRequestIdToSkipUpdating(itemId, requestId), REQUEST_ID_TO_SKIP_UPDATE_TTL);
		}
		cleanRequestIdToSkipUpdating(itemId, requestId) {
			const itemKey = String(itemId);
			const requestIds = this.itemRequestIdsToSkipUpdating.get(itemKey);
			if (!requestIds) {
				return;
			}
			requestIds.delete(requestId);
			if (requestIds.size === 0) {
				this.itemRequestIdsToSkipUpdating.delete(itemKey);
			}
		}
		getItemUpdateRevision(itemId) {
			return this.itemUpdateRevisions.get(String(itemId)) ?? 0;
		}
		addIdToSkipRemoving(itemId) {
			this.listIdsToSkipRemoving.add(itemId);
		}
		addTmpIdToSkipSorting(tmpId) {
			this.listIdsToSkipSorting.add(tmpId);
		}
		externalAdd(itemId) {
			return new Promise((resolve, reject) => {
				setTimeout(() => this.isDelayedAdd(itemId) ? resolve() : reject(), 3000);
			});
		}
		isDelayedAdd(itemId) {
			return this.listToAddAfterUpdate.has(itemId);
		}
		setDelayedAdd(itemId) {
			this.listToAddAfterUpdate.add(itemId);
		}
		cleanDelayedAdd(itemId) {
			this.listToAddAfterUpdate.delete(itemId);
		}
		needSkipAdd(tmpId) {
			return this.listIdsToSkipAdding.has(tmpId);
		}
		cleanSkipAdd(tmpId) {
			this.listIdsToSkipAdding.delete(tmpId);
		}
		needSkipUpdate(item) {
			return this.listIdsToSkipUpdating.has(item.getId());
		}
		needSkipRequestUpdate(params) {
			if (!main_core.Type.isString(params.requestId)) {
				return false;
			}
			const itemKey = String(params.id);
			const requestIds = this.itemRequestIdsToSkipUpdating.get(itemKey);
			if (!requestIds || !requestIds.has(params.requestId)) {
				return false;
			}
			this.cleanRequestIdToSkipUpdating(params.id, params.requestId);
			return true;
		}
		increaseItemUpdateRevision(itemId) {
			const revision = this.getItemUpdateRevision(itemId) + 1;
			this.itemUpdateRevisions.set(String(itemId), revision);
			return revision;
		}
		cleanSkipUpdate(item) {
			this.listIdsToSkipUpdating.delete(item.getId());
		}
		needSkipRemove(itemId) {
			return this.listIdsToSkipRemoving.has(itemId);
		}
		cleanSkipRemove(itemId) {
			this.listIdsToSkipRemoving.delete(itemId);
		}
		needSkipSort(tmpId) {
			return this.listIdsToSkipSorting.has(tmpId);
		}
		cleanSkipSort(tmpId) {
			this.listIdsToSkipSorting.delete(tmpId);
		}
	}

	class PullEpic {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.epic = params.epic;
			this.listIdsToSkipAdding = new Set();
			this.listIdsToSkipUpdating = new Set();
			this.listIdsToSkipRemoving = new Set();
		}
		getModuleId() {
			return 'tasks';
		}
		getMap() {
			return {
				epicAdded: this.onEpicAdded.bind(this),
				epicUpdated: this.onEpicUpdated.bind(this),
				epicRemoved: this.onEpicRemoved.bind(this)
			};
		}
		onEpicAdded(epicData) {
			this.epic.onAfterAdd(new main_core_events.BaseEvent().setData(epicData));
		}
		onEpicUpdated(epicData) {
			this.epic.onAfterEdit(new main_core_events.BaseEvent().setData(epicData));
		}
		onEpicRemoved(epicData) {
			this.epic.onAfterRemove(new main_core_events.BaseEvent().setData(epicData));
		}
	}

	class PullCounters {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.filterService = params.filterService;
			this.userId = params.userId;
			this.groupId = params.groupId;
		}
		getModuleId() {
			return 'tasks';
		}
		getMap() {
			return {
				comment_add: this.onCommentAdd.bind(this),
				task_view: this.onTaskView.bind(this),
				scrum_read_all: this.onCommentsReadAll.bind(this)
			};
		}
		onCommentAdd(data) {
			const inputTaskId = parseInt(data.taskId, 10);
			const ownerUserId = parseInt(data.ownerId, 10);
			if (ownerUserId === this.userId) {
				return;
			}
			this.#updateCurrentState(this.#getItem(inputTaskId));
		}
		onTaskView(data) {
			const inputTaskId = parseInt(data.TASK_ID, 10);
			const inputUserId = parseInt(data.USER_ID, 10);
			if (inputUserId !== this.userId) {
				return;
			}
			this.#updateCurrentState(this.#getItem(inputTaskId));
		}
		onCommentsReadAll(data) {
			const groupId = data.GROUP_ID;
			if (groupId && groupId === this.groupId) {
				this.filterService.applyFilter();
			}
		}
		#getItem(inputTaskId) {
			let item = this.entityStorage.findItemBySourceId(inputTaskId);
			if (!item) {
				item = this.entityStorage.findItemBySourceInFilteredCompletedSprints(inputTaskId);
			}
			return item;
		}
		#updateCurrentState(item) {
			if (!item) {
				return;
			}
			this.requestSender.getCurrentState({
				taskId: item.getSourceId()
			}).then(response => {
				item.updateYourself(Item.buildItem(response.data.itemData));
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
	}

	class TaskCounters {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.filterService = params.filter;
			this.isOwnerCurrentUser = params.isOwnerCurrentUser;
			this.userId = parseInt(params.userId, 10);
			this.groupId = parseInt(params.groupId, 10);
			this.filter = this.filterService.getFilterManager();
			this.updateFields();
			this.bindEvents();
			this.subscribeToPull();
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.onFilterApply.bind(this));
			main_core_events.EventEmitter.subscribe('Tasks.Toolbar:onItem', this.onCounterClick.bind(this));
		}
		subscribeToPull() {
			pull_client.PULL.subscribe(new PullCounters({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				filterService: this.filterService,
				userId: this.userId,
				groupId: this.groupId
			}));
		}
		onFilterApply() {
			this.updateFields();
		}
		updateFields() {
			this.fields = this.filter.getFilterFieldsValues();
		}
		onCounterClick(baseEvent) {
			const data = baseEvent.getData();
			if (data.counter && data.counter.filter) {
				this.toggleByField({
					[data.counter.filterField]: data.counter.filterValue
				});
			}
		}
		isFilteredByField(field) {
			if (!Object.keys(this.fields).includes(field)) {
				return false;
			}
			if (main_core.Type.isArray(this.fields[field])) {
				return this.fields[field].length > 0;
			}
			return this.fields[field] !== '';
		}
		isFilteredByFieldValue(field, value) {
			return this.isFilteredByField(field) && this.fields[field] === value;
		}
		toggleByField(field) {
			const name = Object.keys(field)[0];
			const value = field[name];
			if (!this.isFilteredByFieldValue(name, value)) {
				this.filter.getApi().extendFilter({
					[name]: value
				});
				return;
			}
			this.filter.getFilterFields().forEach(field => {
				if (field.getAttribute('data-name') === name) {
					this.filter.getFields().deleteField(field);
				}
			});
			this.filter.getSearch().apply();
		}
	}

	const A11Y_OPERATION_STARTED_EVENT = 'BX.Tasks.Scrum.Filter:a11yOperationStarted';
	class FilterHandler {
		// Only the latest apply owns the plan: a superseded one leaves every shared resource to it.
		#applyGeneration = 0;
		#focusContext = null;
		#loader = null;

		// Accessibility bookkeeping runs for every apply, superseded ones included, so an overlap taints the
		// whole group and nothing is announced. Only the latest apply holds the plan busy, though: a
		// superseded one is released as soon as it loses ownership, whatever its request does afterwards.
		#a11yOperationId = 0;
		#a11yBusyOperations = new Set();
		#a11yGroupOverlapped = false;
		#a11yGroupOperations = [];
		constructor(params) {
			this.filter = params.filter;
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.planBuilder = params.planBuilder;
			this.pageSize = params.pageSize;
			this.cancelGroupActions = params.cancelGroupActions;
			this.filter.subscribe('applyFilter', this.onApplyFilter.bind(this));
			main_core.Event.bind(this.filter.getSearchInput(), 'input', this.#onSearchInput.bind(this));
		}
		#onSearchInput() {
			this.#focusContext?.observation.markMovedByUser();
		}
		async onApplyFilter(event) {
			const pendingApplyFocusOrigin = this.filter.consumeApplyFocusOrigin();
			this.cancelGroupActions();
			const applyGeneration = ++this.#applyGeneration;
			const refreshOperationId = event?.getData?.().intent?.id ?? applyGeneration;
			const focusOrigin = pendingApplyFocusOrigin ?? ui_a11y.FocusNavigator.getActiveElement();
			let focusContext = this.#focusContext;
			const focusSnapshot = main_core.Type.isNil(focusContext) ? this.#captureCardFocus(focusOrigin) : focusContext.snapshot;
			let resultCount = 0;
			let rebuildCompleted = false;
			let operationError = null;
			const plannedSprints = [...(this.entityStorage.getPlannedSprints?.() ?? [])];
			const a11yOperation = this.#startA11yOperation();
			try {
				if (main_core.Type.isNil(focusContext)) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_FILTER_LOADING'));
				}
				this.fadeOutAll();
				if (main_core.Type.isNil(focusContext)) {
					focusContext = {
						snapshot: focusSnapshot,
						observation: this.#observeFocusAfterFade()
					};
					this.#focusContext = focusContext;
				}
				if (main_core.Type.isNil(this.#loader)) {
					this.#loader = this.#createLoader();
					this.#loader.show();
				}
				this.planBuilder.clearLoadItemsRepeatCounter();
				const [response, ...plannedCommits] = await Promise.all([this.requestSender.applyFilter({
					pageSize: this.pageSize
				}), ...plannedSprints.map(sprint => this.planBuilder.refreshPlannedSprintWindow(sprint, refreshOperationId))]);
				if (!this.#isLatestApply(applyGeneration)) {
					return;
				}
				this.#rebuildPlan(response);
				await Promise.all(plannedSprints.map((sprint, index) => {
					return this.planBuilder.commitPlannedSprintRefresh(sprint, plannedCommits[index]);
				}));
				resultCount = response.data.totalCount;
				rebuildCompleted = true;
			} catch (error) {
				operationError = error;
				plannedSprints.forEach(sprint => {
					this.planBuilder.failPlannedSprintRefresh(sprint, refreshOperationId);
				});
			} finally {
				let announceableResultCount = 0;
				let generalOutcomeSucceeded = false;
				if (this.#isLatestApply(applyGeneration)) {
					let firstCleanupError = null;
					const performedSteps = [];
					const rememberCleanupError = error => {
						if (main_core.Type.isNull(firstCleanupError)) {
							firstCleanupError = error;
						}
					};
					const runCleanupStep = step => {
						let completed;
						try {
							completed = step() !== false;
						} catch (error) {
							rememberCleanupError(error);
							completed = false;
						}
						performedSteps.push(completed);
						return completed;
					};
					runCleanupStep(() => focusContext?.observation.stop());
					const fadeInCompleted = runCleanupStep(() => this.fadeInAll());
					runCleanupStep(() => this.#hideLoaderAndCheckState());
					runCleanupStep(() => this.#restoreFocus(focusContext?.snapshot, resultCount, rebuildCompleted, fadeInCompleted, focusContext?.observation.movedByUser));
					runCleanupStep(() => {
						focusContext?.observation.clear();
						if (this.#focusContext === focusContext) {
							this.#focusContext = null;
						}
						focusContext = null;
					});
					const cleanupCompleted = performedSteps.every(completed => completed);
					if (!main_core.Type.isNull(operationError) || !cleanupCompleted) {
						// Protected like the cleanup steps: an error escaping the dialog would skip the closing
						// of the operation and leave the plan busy for the rest of the page session.
						runCleanupStep(() => this.#showCompatibleErrorAlert(operationError ?? firstCleanupError));
					} else if (rebuildCompleted) {
						generalOutcomeSucceeded = true;
						announceableResultCount = resultCount;
					}
				}
				this.#finishA11yOperation(a11yOperation, generalOutcomeSucceeded, announceableResultCount);
			}
		}
		#isLatestApply(applyGeneration) {
			return this.#applyGeneration === applyGeneration;
		}

		/**
		 * Announces the start of an accessible operation and marks the plan busy. The identifier joins the
		 * busy set before the event, so a consumer that reacts synchronously already sees the group.
		 */
		#startA11yOperation() {
			const id = ++this.#a11yOperationId;
			let settleOutcome = () => {};
			const generalOutcomeReady = new Promise(resolve => {
				settleOutcome = resolve;
			});

			// An overlap taints the whole group for good: neither the general nor the local outcome of any
			// operation in it may be announced, even if a later one succeeds on its own.
			if (this.#a11yBusyOperations.size > 0) {
				this.#a11yGroupOverlapped = true;
			}
			this.#a11yBusyOperations.add(id);
			this.#a11yGroupOperations.push({
				id,
				resolve: settleOutcome,
				settled: false,
				success: false,
				resultCount: 0
			});

			// The announcement side-channel must never break filtering: EventEmitter runs the consumers without
			// isolation, so an exception thrown by one of them would otherwise reject the apply.
			try {
				main_core_events.EventEmitter.emit(this.planBuilder.getScrumContainer(), A11Y_OPERATION_STARTED_EVENT, {
					operationId: id,
					generalOutcomeReady
				});
			} catch {
				// The operation stays in the group and settles through the finishing block as usual.
			}

			// Outside the guard above: a throwing consumer must not leave the plan rebuilding without aria-busy.
			this.#setPlanBusy(true);

			// Released only now: the consumer must still see the superseded ones while it handles the event
			// above, otherwise it would not recognise the overlap.
			this.#releaseSupersededA11yOperations(id);
			return id;
		}

		/**
		 * Releases every operation the newest one supersedes. Their outcome is void anyway, so the group must
		 * not wait for their requests: one that never settles would keep the plan busy for the rest of the
		 * page session and grow the group with every later apply.
		 */
		#releaseSupersededA11yOperations(currentId) {
			for (const item of this.#a11yGroupOperations) {
				if (item.id === currentId || item.settled) {
					continue;
				}
				this.#a11yBusyOperations.delete(item.id);
				item.settled = true;
				item.success = false;
				item.resultCount = 0;
				item.resolve(false);
			}
		}

		/**
		 * Closes one operation. While the busy set is not empty the plan stays busy and nothing settles;
		 * the last operation clears busy first, then announces and settles the whole group.
		 */
		#finishA11yOperation(operationId, success, resultCount) {
			// A superseded operation is already released, so its late request must not reopen the group.
			if (!this.#a11yBusyOperations.has(operationId)) {
				return;
			}
			const own = this.#a11yGroupOperations.find(item => item.id === operationId);
			if (own) {
				own.success = success;
				own.resultCount = resultCount;
			}
			this.#a11yBusyOperations.delete(operationId);
			if (this.#a11yBusyOperations.size > 0) {
				return;
			}
			const operations = this.#a11yGroupOperations;
			const overlapped = this.#a11yGroupOverlapped;
			this.#a11yGroupOperations = [];
			this.#a11yGroupOverlapped = false;
			try {
				this.#setPlanBusy(false);
				if (!overlapped && operations[0]?.success === true) {
					this.#announceResult(operations[0].resultCount);
				}
			} catch {
				// The announcement side-channel must never break filtering: an escaping exception would reject
				// the apply and hide the error dialog already shown by its finishing block.
			} finally {
				for (const item of operations) {
					if (item.settled) {
						continue;
					}
					item.settled = true;
					item.resolve(!overlapped && item.success);
				}
			}
		}
		#createLoader() {
			const scrumContainer = this.planBuilder.getScrumContainer();
			const containerPosition = main_core.Dom.getPosition(scrumContainer);
			return new main_loader.Loader({
				target: scrumContainer,
				offset: {
					top: `${containerPosition.top / 2}px`
				}
			});
		}
		#rebuildPlan(response) {
			const filteredItemsData = response.data.items;
			const completedSprintIds = new Set(response.data.completedSprints.map(sprintParams => sprintParams.id));
			this.entityStorage.getAllItems().forEach(item => {
				const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
				if (entity?.isPlanned?.()) {
					return;
				}
				entity.removeItem(item);
				if (item.isShownSubTasks()) {
					item.hideSubTasks();
				}
				item.removeYourself();
			});
			const completedSprints = new Map();
			filteredItemsData.forEach(itemParams => {
				const item = Item.buildItem(itemParams, {
					allowSubTasksToggle: !completedSprintIds.has(itemParams.entityId ?? 0)
				});
				const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
				if (response.data.completedSprints.length) {
					response.data.completedSprints.forEach(sprintParams => {
						if (item.getEntityId() === sprintParams.id) {
							if (completedSprints.has(item.getEntityId())) {
								completedSprints.get(item.getEntityId()).setItem(item);
							} else {
								const completedSprint = Sprint.buildSprint(sprintParams);
								completedSprint.setItem(item);
								completedSprint.setShortView('Y');
								completedSprints.set(completedSprint.getId(), completedSprint);
							}
						}
					});
				}
				if (entity && !entity.isCompleted() && !entity.isPlanned?.()) {
					item.setShortView(entity.getShortView());
					entity.appendItemToList(item);
					entity.setItem(item);
					entity.setActiveLoadItems(false);
				}
			});
			const isExactSearchApplied = response.data.isExactSearchApplied === 'Y';
			const entities = [...this.entityStorage.getAllEntities().values()];
			entities.forEach(entity => entity.setExactSearchApplied(response.data.isExactSearchApplied));
			entities.filter(entity => !entity.isPlanned?.()).forEach(entity => {
				if (!entity.isCompleted() && entity.isEmpty()) {
					if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied()) {
						entity.showEmptySearchStub();
						entity.hideDropzone();
					} else {
						if (this.entityStorage.existsAtLeastOneItem()) {
							entity.showDropzone();
						}
						entity.hideEmptySearchStub();
					}
				}
				if (!entity.isBacklog() && !entity.isCompleted()) {
					entity.setPageNumberItems(Math.ceil(entity.getNumberRootItems() / entity.getPageSize()));
				}
				if (!entity.isCompleted()) {
					if (entity.getNumberItems() >= entity.getPageSize()) {
						entity.bindItemsLoader();
					} else {
						entity.unbindItemsLoader();
					}
				}
			});
			this.planBuilder.hideEmptySearchStub();
			if (completedSprints.size) {
				this.planBuilder.showFilteredCompletedSprints(completedSprints);
			} else {
				this.planBuilder.hideFilteredCompletedSprints();
				if (isExactSearchApplied) {
					this.planBuilder.showEmptySearchStub();
				}
			}
		}
		#captureCardFocus(activeElement) {
			if (!main_core.Type.isElementNode(activeElement)) {
				return null;
			}
			const cardNode = activeElement.closest('.tasks-scrum__item[role="listitem"]');
			if (!cardNode || !this.planBuilder.getScrumContainer().contains(cardNode)) {
				return null;
			}
			const item = this.#findItemByItemId(parseInt(cardNode.dataset.id, 10));
			if (!item) {
				return null;
			}
			const snapshot = {
				sourceId: item.getSourceId(),
				kind: 'card'
			};
			const epic = item.getEpic();
			if (this.#nodeContains(epic.getNode(), activeElement)) {
				return {
					...snapshot,
					kind: 'epic',
					value: epic.getValue().id
				};
			}
			const tagNodes = this.#normalizeTagNodes(item.getTags().getNode());
			const tagValues = this.#normalizeTagValues(item.getTags().getValue());
			const tagIndex = tagNodes.findIndex(node => this.#nodeContains(node, activeElement));
			if (tagIndex >= 0 && !main_core.Type.isUndefined(tagValues[tagIndex])) {
				return {
					...snapshot,
					kind: 'tag',
					value: tagValues[tagIndex]
				};
			}
			return snapshot;
		}
		#findItemByItemId(itemId) {
			const item = this.entityStorage.findItemByItemId(itemId);
			if (item) {
				return item;
			}
			for (const sprint of this.entityStorage.filteredCompletedSprints.values()) {
				const filteredItem = sprint.getItems().get(itemId);
				if (filteredItem) {
					return filteredItem;
				}
			}
			return null;
		}
		#observeFocusAfterFade() {
			let movedByUser = false;
			let pendingRestoreTarget = null;
			let pendingRestoreToken = 0;
			let stopped = false;
			const markMovedByUser = () => {
				pendingRestoreTarget = null;
				pendingRestoreToken++;
				movedByUser = true;
			};
			const onRestoreFocus = event => {
				pendingRestoreTarget = event.target;
				const restoreToken = ++pendingRestoreToken;
				Promise.resolve().then(() => {
					if (restoreToken === pendingRestoreToken) {
						pendingRestoreTarget = null;
					}
				});
			};
			const onFocusIn = event => {
				if (pendingRestoreTarget === event.target) {
					pendingRestoreTarget = null;
					pendingRestoreToken++;
					return;
				}
				if (event.target?.isConnected === true) {
					markMovedByUser();
					return;
				}
				pendingRestoreTarget = null;
				pendingRestoreToken++;
			};
			document.addEventListener('focusin', onFocusIn);
			document.addEventListener(ui_a11y.RESTORE_FOCUS_EVENT, onRestoreFocus);
			return {
				get movedByUser() {
					return movedByUser;
				},
				markMovedByUser,
				stop: () => {
					if (stopped) {
						return;
					}
					let stopError = null;
					try {
						document.removeEventListener('focusin', onFocusIn);
					} catch (error) {
						stopError = error;
					}
					try {
						document.removeEventListener(ui_a11y.RESTORE_FOCUS_EVENT, onRestoreFocus);
					} catch (error) {
						stopError = stopError ?? error;
					}
					stopped = true;
					if (!main_core.Type.isNull(stopError)) {
						throw stopError;
					}
				},
				clear: () => {
					pendingRestoreTarget = null;
					pendingRestoreToken++;
				}
			};
		}
		#restoreFocus(snapshot, resultCount, rebuildCompleted, fadeInCompleted, movedByUser) {
			if (!snapshot || !rebuildCompleted || !fadeInCompleted || movedByUser) {
				return;
			}
			const item = this.#findItemBySourceId(snapshot.sourceId);
			let candidate = null;
			if (item && snapshot.kind === 'tag') {
				candidate = this.#findTagByValue(item, snapshot.value);
			}
			if (item && snapshot.kind === 'epic') {
				candidate = this.#findEpicByValue(item, snapshot.value);
			}
			if (!this.#isEligible(candidate) && item) {
				candidate = item.getNode();
			}
			if (!this.#isEligible(candidate) && resultCount === 0) {
				candidate = this.filter.getSearchInput();
			}
			if (!this.#isEligible(candidate)) {
				candidate = this.#findFirstEligibleCard();
			}
			if (this.#isEligible(candidate)) {
				return ui_a11y.FocusNavigator.focusTarget(candidate);
			}
		}
		#findItemBySourceId(sourceId) {
			let item = this.#findItemInEntity(this.entityStorage.getBacklog(), sourceId);
			if (item) {
				return item;
			}
			for (const sprint of this.entityStorage.getSprints().values()) {
				if (sprint.isCompleted()) {
					continue;
				}
				item = this.#findItemInEntity(sprint, sourceId);
				if (item) {
					return item;
				}
			}
			for (const sprint of this.entityStorage.filteredCompletedSprints.values()) {
				item = this.#findItemInEntity(sprint, sourceId);
				if (item) {
					return item;
				}
			}
			return null;
		}
		#findItemInEntity(entity, sourceId) {
			for (const item of entity.getItems().values()) {
				if (item.getSourceId() === sourceId) {
					return item;
				}
			}
			return null;
		}
		#findTagByValue(item, value) {
			const tagNodes = this.#normalizeTagNodes(item.getTags().getNode());
			const tagValues = this.#normalizeTagValues(item.getTags().getValue());
			const tagIndex = tagValues.findIndex(tagValue => tagValue === value);
			return tagNodes[tagIndex] ?? null;
		}
		#findEpicByValue(item, value) {
			const epic = item.getEpic();
			return epic.getValue().id === value ? epic.getNode() : null;
		}
		#findFirstEligibleCard() {
			const cards = this.planBuilder.getScrumContainer().querySelectorAll('.tasks-scrum__item[role="listitem"]');
			return [...cards].find(card => this.#isEligible(card)) ?? null;
		}
		#isEligible(node) {
			return ui_a11y.InteractivityChecker.isFocusable(node);
		}
		#normalizeTagNodes(value) {
			if (main_core.Type.isArray(value)) {
				return value;
			}
			return main_core.Type.isNil(value) ? [] : [value];
		}
		#normalizeTagValues(value) {
			if (main_core.Type.isArray(value)) {
				return value;
			}
			return main_core.Type.isNil(value) ? [] : [value];
		}
		#nodeContains(container, node) {
			return container === node || container?.contains(node) === true;
		}
		#hideLoaderAndCheckState() {
			const loader = this.#loader;
			this.#loader = null;
			if (main_core.Type.isNil(loader)) {
				return true;
			}
			loader.hide();
			return !loader.isShown();
		}
		#setPlanBusy(isBusy) {
			main_core.Dom.attr(this.planBuilder.getScrumContainer(), 'aria-busy', isBusy ? 'true' : 'false');
		}
		#announceResult(resultCount) {
			const message = resultCount === 0 ? main_core.Loc.getMessage('TASKS_SCRUM_A11Y_FILTER_EMPTY') : main_core.Loc.getMessagePlural('TASKS_SCRUM_A11Y_FILTER_RESULT', resultCount, {
				'#COUNT#': resultCount
			});
			ui_a11y.LiveAnnouncer.announce(message);
		}
		#showCompatibleErrorAlert(error) {
			if (main_core.Type.isObjectLike(error) && !main_core.Type.isUndefined(error.errors)) {
				this.requestSender.showErrorAlert(error);
				return;
			}
			const title = main_core.Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP');
			ui_dialogs_messagebox.MessageBox.alert(title, title);
		}
		fadeOutAll() {
			this.entityStorage.getBacklog().fadeOut();
			this.entityStorage.getSprints().forEach(sprint => {
				if (!sprint.isCompleted()) {
					sprint.fadeOut();
				}
			});
		}
		fadeInAll() {
			this.entityStorage.getBacklog().fadeIn();
			this.entityStorage.getSprints().forEach(sprint => {
				if (!sprint.isCompleted()) {
					sprint.fadeIn();
				}
			});
		}
	}

	class Decomposition {
		constructor(params) {
			this.parentItem = params.parentItem;
			this.count = 1;
		}
		getParentItem() {
			return this.parentItem;
		}
		addNumberDecompositionsPerformed() {
			this.count++;
		}
		getNumberDecompositionsPerformed() {
			return this.count;
		}
	}

	/**
	 * A surface outlives neither the panel that opened it nor its own lifecycle: the panel is replaced
	 * on every selection change and the same TagSearcher builds a new dialog on every open. Only the
	 * whole tuple of publisher, surface and lifecycle id tells the current surface from a late event
	 * of a previous one.
	 */
	class ActionPanelDialogLifecycle {
		constructor() {
			this.lastLifecycleId = 0;
			this.bindings = new Map();
		}
		beginLifecycle(publisher, surface, panel) {
			this.lastLifecycleId += 1;
			this.bindings.set(surface, {
				publisher,
				lifecycleId: this.lastLifecycleId,
				panel
			});
			return this.lastLifecycleId;
		}
		releasePanel(panel) {
			this.bindings.forEach((binding, surface) => {
				if (binding.panel === panel) {
					this.bindings.delete(surface);
				}
			});
		}
		applyState(baseEvent) {
			const {
				surface,
				expanded,
				lifecycleId
			} = baseEvent.getData();
			const binding = this.bindings.get(surface);
			if (!binding || !binding.panel || binding.publisher !== baseEvent.getTarget() || binding.lifecycleId !== lifecycleId) {
				return null;
			}
			binding.panel.setDialogTriggerState(surface, expanded);
			if (!expanded) {
				this.bindings.delete(surface);
			}
			return {
				publisher: binding.publisher,
				surface,
				expanded
			};
		}
	}

	/**
	 * The owner of a surface releases its own publisher only on the terminal event of that very
	 * publisher: a late event of an already replaced one must leave the current publisher alone.
	 */
	function isSurfaceReleasedBy(transition, surface, publisher) {
		if (!transition || transition.expanded) {
			return false;
		}
		return transition.surface === surface && transition.publisher === publisher;
	}

	// a late answer arrives within seconds of its request, while every operation costs a snapshot of
	// task references: a handful of the most recent operations routes any answer a user can outrun
	const DEFAULT_DEPTH = 10;

	/**
	 * A group action belongs to the selection its dialog was opened on, and neither of them survives
	 * the operation: the dialog is rebuilt on every open, the panel is destroyed on every selection
	 * change. The registry keeps that selection under the lifecycle id the dialog stamps its events
	 * with, so an answer outliving its dialog still reaches the tasks it was started on.
	 */
	class ActionPanelGroupActionRegistry {
		#depth;
		#actions = new Map();
		#currentLifecycleId = null;
		constructor(depth = DEFAULT_DEPTH) {
			this.#depth = depth;
		}
		register(lifecycleId, action) {
			if (lifecycleId === null || lifecycleId === undefined) {
				return;
			}
			this.#actions.set(lifecycleId, action);
			this.#currentLifecycleId = lifecycleId;
			while (this.#actions.size > this.#depth) {
				this.#actions.delete(this.#actions.keys().next().value);
			}
		}

		/**
		 * The tasks the operation is applied to. An empty list means there is no one to apply it to:
		 * the operation is unknown to this registry, already forgotten or was opened on nothing.
		 */
		getTargetItems(lifecycleId) {
			return this.#findAction(lifecycleId)?.items ?? [];
		}

		/**
		 * The operation only while it is the last one opened: closing a dialog concerns the current
		 * operation, a late close of an already replaced dialog concerns none.
		 */
		findCurrent(lifecycleId) {
			if (lifecycleId !== this.#currentLifecycleId) {
				return null;
			}
			return this.#findAction(lifecycleId);
		}
		#findAction(lifecycleId) {
			if (lifecycleId === null || lifecycleId === undefined) {
				return null;
			}
			return this.#actions.get(lifecycleId) ?? null;
		}
	}

	/**
	 * Every selection change destroys the panel and builds a new one, so the queue of the screen reader
	 * cannot belong to the panel: an announcer per panel would lose the pending message of the previous
	 * count and would read a technical replacement as a new selection. One announcer serves the whole
	 * continuous selection and is destroyed with it.
	 */
	class ActionPanelAnnouncementSession {
		constructor(createAnnouncer) {
			this.createAnnouncer = createAnnouncer;
			this.session = null;
			this.isFinishDeferred = false;
			this.releasedPanels = new WeakSet();
		}
		show(entity, panel, count) {
			// a destroyed panel never becomes the current one again, so it cannot queue anything
			if (this.releasedPanels.has(panel)) {
				return;
			}
			if (!this.session || this.session.entity !== entity) {
				this.finishSession();
				const session = {
					entity,
					panel,
					announcer: this.createAnnouncer(),
					lastQueuedCount: 0
				};
				this.session = session;
			} else {
				this.cancelDeferredFinish();
				this.session.panel = panel;
			}
			if (count > 0 && count !== this.session.lastQueuedCount) {
				this.session.announcer.announce(ActionPanel.getPanelLabel(count));
				this.session.lastQueuedCount = count;
			}
		}
		panelDestroyed(panel) {
			this.releasedPanels.add(panel);
			if (!this.session || this.session.panel !== panel) {
				return;
			}

			// the panel of a changed selection is destroyed and replaced within one synchronous turn;
			// only a destruction left alone until the end of that turn ends the selection itself
			this.isFinishDeferred = true;
			Promise.resolve().then(() => {
				if (this.isFinishDeferred) {
					this.finishSession();
				}
			});
		}
		finishSession() {
			this.cancelDeferredFinish();
			if (!this.session) {
				return;
			}
			this.session.announcer.destroy();
			this.session = null;
		}
		cancelDeferredFinish() {
			this.isFinishDeferred = false;
		}
	}

	class PullTag {
		constructor(params) {
			this.requestSender = params.requestSender;
			this.entityStorage = params.entityStorage;
			this.groupId = params.groupId;
			this.focusOperationId = 0;
			this.pendingFocusReference = null;
		}
		getModuleId() {
			return 'tasks';
		}
		getMap() {
			return {
				tag_changed: this.onTagChanged.bind(this)
			};
		}
		onTagChanged(params) {
			const ownGroupId = this.normalizeGroupId(this.groupId);
			const eventGroupId = this.normalizeGroupId(params?.groupId);
			if (ownGroupId === null || eventGroupId === null || ownGroupId !== eventGroupId) {
				return;
			}
			const change = this.getSupportedChange(params);
			if (change === null) {
				if (params.oldTagName === '' && params.newTagName === '' && !('oldTagsNames' in params)) {
					this.hideDialogs(this.getTagDialogs(ownGroupId)).catch(error => {
						console.error('tasks.scrum: failed to close tag selectors after tag deletion', error);
					});
				}
				return;
			}
			const operationId = ++this.focusOperationId;
			const dialogs = this.getTagDialogs(ownGroupId);
			const focusSnapshot = this.getFocusSnapshot(dialogs);
			this.pendingFocusReference = this.getNextFocusReference(focusSnapshot, change);
			const hideBarrier = this.hideDialogs(dialogs);
			this.updateItems(change);
			BX.UI.Accessibility.LiveAnnouncer.announce(change.message, 'polite');
			hideBarrier.then(() => {
				if (operationId !== this.focusOperationId) {
					return;
				}
				const focusReference = this.pendingFocusReference;
				this.pendingFocusReference = null;
				this.restoreFocus(focusSnapshot, focusReference);
			}).catch(error => {
				if (operationId === this.focusOperationId) {
					this.pendingFocusReference = null;
				}
				console.error('tasks.scrum: failed to restore focus after tag update', error);
			});
		}
		normalizeGroupId(groupId) {
			if (main_core.Type.isNumber(groupId)) {
				return Number.isSafeInteger(groupId) && groupId > 0 ? groupId : null;
			}
			if (!main_core.Type.isString(groupId) || !/^\d+$/.test(groupId)) {
				return null;
			}
			const normalizedGroupId = Number(groupId);
			return Number.isSafeInteger(normalizedGroupId) && normalizedGroupId > 0 ? normalizedGroupId : null;
		}
		getSupportedChange(params) {
			const oldTagName = params?.oldTagName;
			const newTagName = params?.newTagName;
			if (main_core.Type.isStringFilled(oldTagName) && main_core.Type.isStringFilled(newTagName)) {
				return {
					type: 'rename',
					oldTagName,
					newTagName,
					message: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_RENAMED', {
						'#oldName#': oldTagName,
						'#newName#': newTagName
					})
				};
			}
			if (!this.isEmptyTagName(oldTagName) || !this.isEmptyTagName(newTagName)) {
				return null;
			}
			const oldTagsNames = params?.oldTagsNames;
			if (main_core.Type.isArrayFilled(oldTagsNames) && oldTagsNames.every(tagName => main_core.Type.isStringFilled(tagName))) {
				return {
					type: 'massDelete',
					oldTagsNames,
					message: main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAGS_REMOVED')
				};
			}
			return null;
		}
		isEmptyTagName(tagName) {
			return main_core.Type.isNil(tagName) || main_core.Type.isString(tagName) && tagName === '';
		}
		getTagDialogs(groupId) {
			const dialogs = BX.UI.EntitySelector.Dialog.getInstances().filter(dialog => {
				const tagEntity = dialog.getEntity('task-tag');
				const dialogGroupId = this.normalizeGroupId(tagEntity?.getOptions?.().groupId);
				return dialog.isOpen() && dialogGroupId === groupId;
			});
			return [...new Set(dialogs)];
		}
		getFocusSnapshot(dialogs) {
			const activeElement = BX.UI.Accessibility.FocusNavigator.getActiveElement();
			const containers = dialogs.map(dialog => this.getDialogPopupContainer(dialog)).filter(container => main_core.Type.isElementNode(container));
			const activeDialog = dialogs.find(dialog => {
				const container = this.getDialogPopupContainer(dialog);
				return main_core.Type.isElementNode(container) && main_core.Type.isElementNode(activeElement) && container.contains(activeElement);
			});
			const dialogTarget = activeDialog?.getTargetNode?.();
			const dialogTargetNode = main_core.Type.isElementNode(dialogTarget) ? dialogTarget : null;
			return {
				containers,
				dialogTarget: dialogTargetNode,
				focusReference: this.getFocusReference(dialogTargetNode) ?? this.getFocusReference(activeElement)
			};
		}
		getNextFocusReference(focusSnapshot, change) {
			const focusReference = focusSnapshot.focusReference ?? (this.hasValidExternalFocus(focusSnapshot.containers) ? null : this.pendingFocusReference);
			if (focusReference === null) {
				return null;
			}
			return {
				cardId: focusReference.cardId,
				tagName: this.getMappedTagName(focusReference.tagName, change)
			};
		}
		getDialogPopupContainer(dialog) {
			const popup = dialog.getPopup?.();
			const container = popup?.getPopupContainer?.();
			return main_core.Type.isElementNode(container) ? container : null;
		}
		getFocusReference(node) {
			if (!main_core.Type.isElementNode(node)) {
				return null;
			}
			const cardNode = node.closest('.tasks-scrum__item[data-id]');
			if (!main_core.Type.isElementNode(cardNode)) {
				return null;
			}
			const tagNode = node.closest('.tasks-scrum__item--hashtag');
			const tagName = main_core.Type.isElementNode(tagNode) && cardNode.contains(tagNode) ? tagNode.dataset.tagName : null;
			return {
				cardId: cardNode.dataset.id,
				tagName: main_core.Type.isStringFilled(tagName) ? tagName : null
			};
		}
		hideDialogs(dialogs) {
			if (dialogs.length === 0) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				let pending = dialogs.length;
				const finish = () => {
					pending--;
					if (pending === 0) {
						resolve();
					}
				};
				dialogs.forEach(dialog => {
					let settled = false;
					const settle = () => {
						if (settled) {
							return;
						}
						settled = true;
						finish();
					};
					dialog.subscribeOnce('onHide', settle);
				});
				dialogs.forEach(dialog => dialog.hide());
			});
		}
		updateItems(change) {
			this.entityStorage.getAllItems().forEach(item => {
				const currentTags = item.getTags().getValue();
				const updatedTags = this.getUpdatedTags(currentTags, change);
				if (!this.areTagsEqual(currentTags, updatedTags)) {
					item.setTags(updatedTags);
				}
			});
		}
		getUpdatedTags(tags, change) {
			if (change.type === 'rename') {
				return tags.map(tag => {
					return tag === change.oldTagName ? change.newTagName : tag;
				});
			}
			const oldTagsNames = new Set(change.oldTagsNames);
			return tags.filter(tag => !oldTagsNames.has(tag));
		}
		areTagsEqual(left, right) {
			return left.length === right.length && left.every((tag, index) => tag === right[index]);
		}
		restoreFocus(focusSnapshot, focusReference) {
			if (this.hasValidExternalFocus(focusSnapshot.containers)) {
				return;
			}
			const item = this.getItemByFocusReference(focusReference);
			const candidates = [focusSnapshot.dialogTarget, this.getTagNode(item, focusReference?.tagName), item?.getNode?.()];
			candidates.some(candidate => this.tryRestoreFocus(candidate, focusSnapshot.containers));
		}
		hasValidExternalFocus(containers) {
			const focusNavigator = BX.UI.Accessibility.FocusNavigator;
			const activeElement = focusNavigator.getActiveElement();
			return !focusNavigator.isFocusLost() && this.isValidFocusTarget(activeElement, containers);
		}
		getItemByFocusReference(focusReference) {
			if (!main_core.Type.isStringFilled(focusReference?.cardId)) {
				return null;
			}
			return [...this.entityStorage.getAllItems().values()].find(item => {
				return String(item.getNode()?.dataset?.id) === focusReference.cardId;
			}) ?? null;
		}
		getMappedTagName(tagName, change) {
			if (!main_core.Type.isStringFilled(tagName)) {
				return null;
			}
			if (change.type === 'rename') {
				return tagName === change.oldTagName ? change.newTagName : tagName;
			}
			return change.oldTagsNames.includes(tagName) ? null : tagName;
		}
		getTagNode(item, tagName) {
			if (!item || !main_core.Type.isStringFilled(tagName)) {
				return null;
			}
			return item.getTags().getNodeByValue(tagName);
		}
		tryRestoreFocus(target, containers) {
			if (!this.isValidFocusTarget(target, containers)) {
				return false;
			}
			BX.UI.Accessibility.FocusNavigator.restoreFocus(target, {
				preventScroll: true
			});
			return BX.UI.Accessibility.FocusNavigator.getActiveElement() === target;
		}
		isValidFocusTarget(target, containers) {
			return main_core.Type.isElementNode(target) && target.isConnected && BX.UI.Accessibility.InteractivityChecker.isFocusable(target) && !containers.some(container => container === target || container.contains(target));
		}
	}

	class Plan extends View {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Plan');
			this.pathToTask = params.pathToTask;
			this.pathToTaskCreate = params.pathToTaskCreate;
			this.pathToBurnDown = params.pathToBurnDown;
			this.mandatoryExists = params.mandatoryExists === 'Y';
			this.defaultResponsible = params.defaultResponsible;
			this.pageSize = parseInt(params.pageSize, 10);
			this.activeSprintId = parseInt(params.activeSprintId, 10);
			this.views = params.views;
			this.isShortView = params.isShortView;
			this.displayPriority = params.displayPriority;
			this.isExactSearchApplied = params.isExactSearchApplied;
			this.entityStorage = new EntityStorage();
			this.sprintNameRequests = new Map();
			this.entityStorage.addBacklog(Backlog.buildBacklog(params.backlog));
			params.sprints.forEach(sprintData => {
				sprintData.defaultSprintDuration = params.defaultSprintDuration;
				sprintData.isShortView = params.isShortView;
				const sprint = Sprint.buildSprint(sprintData);
				this.entityStorage.addSprint(sprint);
			});
			this.entityCounters = new EntityCounters({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage
			});
			this.taskCounters = new TaskCounters({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				filter: this.filter,
				userId: params.userId,
				groupId: params.groupId,
				isOwnerCurrentUser: params.isOwnerCurrentUser
			});
			this.tagSearcher = new TagSearcher({
				requestSender: this.requestSender,
				filter: this.filter,
				groupId: params.groupId,
				tagsAreConverting: params.tagsAreConverting
			});
			this.planBuilder = new PlanBuilder({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				defaultSprintDuration: params.defaultSprintDuration,
				pageNumberToCompletedSprints: params.pageNumberToCompletedSprints,
				displayPriority: params.displayPriority,
				isShortView: params.isShortView,
				mandatoryExists: params.mandatoryExists,
				isExactSearchApplied: params.isExactSearchApplied,
				pageSize: this.pageSize
			});
			this.planBuilder.subscribe('beforeCreateSprint', baseEvent => {
				const requestData = baseEvent.getData();
				this.pullSprint.addTmpIdToSkipAdding(requestData.tmpId);
			});
			this.planBuilder.subscribe('createSprint', baseEvent => {
				const sprint = baseEvent.getData();
				this.subscribeToSprint(sprint);
				this.itemMover.addSprintContainers(sprint);
			});
			this.planBuilder.subscribe('createSprintNode', baseEvent => {
				const sprint = baseEvent.getData();
				this.subscribeToSprint(sprint);
				this.itemMover.addSprintContainers(sprint);
			});
			this.planBuilder.subscribe('sprintsScroll', this.onActionPanelScroll.bind(this));
			this.searchItems = new SearchItems({
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage
			});
			this.linkedOperation = null;
			this.sprintMover = new SprintMover({
				requestSender: this.requestSender,
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage
			});
			this.itemMover = new ItemMover({
				requestSender: this.requestSender,
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage,
				entityCounters: this.entityCounters,
				groupId: this.groupId
			});
			this.isItemOrderSaving = false;
			this.itemOrderSavePromise = null;
			this.itemDesigner = new ItemDesigner({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage
			});
			this.filterHandler = new FilterHandler({
				filter: this.filter,
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				planBuilder: this.planBuilder,
				pageSize: this.pageSize,
				cancelGroupActions: this.cancelGroupActions.bind(this)
			});
			this.epic = new Epic({
				groupId: this.groupId,
				sidePanel: this.sidePanel,
				entityStorage: this.entityStorage,
				filter: this.filter,
				tagSearcher: this.tagSearcher
			});
			this.pullTag = new PullTag({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				groupId: this.groupId
			});
			this.pullSprint = new PullSprint({
				requestSender: this.requestSender,
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage,
				groupId: this.getCurrentGroupId()
			});
			this.pullItem = new PullItem({
				requestSender: this.requestSender,
				planBuilder: this.planBuilder,
				entityStorage: this.entityStorage,
				entityCounters: this.entityCounters,
				tagSearcher: this.tagSearcher,
				itemMover: this.itemMover,
				currentUserId: this.getCurrentUserId(),
				groupId: this.getCurrentGroupId()
			});
			this.itemEpicUpdateRequestIds = new Map();
			this.pullEpic = new PullEpic({
				requestSender: this.requestSender,
				entityStorage: this.entityStorage,
				epic: this.epic
			});
			this.input = new Input();
			this.input.subscribe('createTaskItem', this.onCreateTaskItem.bind(this));
			this.input.subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
			this.input.subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
			this.input.subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
			this.input.subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
			this.input.subscribe('render', this.onRenderInput.bind(this));
			this.input.subscribe('remove', this.onRemoveInput.bind(this));
			this.actionPanel = null;
			this.actionPanelDialogLifecycle = new ActionPanelDialogLifecycle();
			this.tagGroupActions = new ActionPanelGroupActionRegistry();
			this.epicGroupActions = new ActionPanelGroupActionRegistry();
			this.actionPanelAnnouncements = new ActionPanelAnnouncementSession(() => new BX.UI.Accessibility.LiveAnnouncer());
			this.tagSearcher.subscribe(ActionPanelDialogStateEvent, this.onActionPanelDialogStateChange.bind(this));
			this.responsibleDialog = null;
			this.bindHandlers();
			this.subscribeToPull();
		}
		renderTo(container) {
			super.renderTo(container);
			this.planBuilder.renderTo(container);
		}
		renderRightElementsTo(container) {
			super.renderRightElementsTo(container);
			const shortView = new ui_shortView.ShortView({
				isShortView: this.isShortView
			});
			shortView.renderTo(container);
			shortView.node.setCollapsedIcon(ui_buttons.ButtonIcon.LIST);
			shortView.subscribe('change', this.onChangeShortView.bind(this));
		}
		setDisplayPriority(value) {
			super.setDisplayPriority(value);
			this.planBuilder.setWidthPriority(value);
			this.requestSender.saveDisplayPriority({
				value: value
			}).then(response => {}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		changeShortView(isShortView) {
			super.changeShortView(isShortView);
			this.planBuilder.setShortView(isShortView);
			this.destroyActionPanel();
			const entities = this.entityStorage.getAllEntities();
			entities.forEach(entity => {
				if (!entity.isCompleted()) {
					entity.deactivateGroupMode();
					entity.fadeOut();
				}
			});
			this.requestSender.saveShortView({
				isShortView: isShortView
			}).then(response => {
				entities.forEach(entity => {
					if (!entity.isCompleted()) {
						entity.setShortView(isShortView);
						entity.adjustListItemsWidth();
						entity.fadeIn();
					}
				});
			}).catch(response => {
				entities.forEach(entity => {
					if (!entity.isCompleted()) {
						entity.fadeIn();
					}
				});
				this.requestSender.showErrorAlert(response);
			});
		}
		subscribeToPull() {
			pull_client.PULL.subscribe(this.pullSprint);
			pull_client.PULL.subscribe(this.pullItem);
			pull_client.PULL.subscribe(this.pullEpic);
			pull_client.PULL.subscribe(this.pullTag);
		}
		bindHandlers() {
			this.entityStorage.getBacklog().subscribe('showInput', this.onShowBacklogInput.bind(this));
			this.entityStorage.getBacklog().subscribe('openAddTaskForm', this.onOpenAddTaskForm.bind(this));
			this.entityStorage.getBacklog().subscribe('updateItem', this.onUpdateItem.bind(this));
			this.entityStorage.getBacklog().subscribe('showTask', this.onShowTask.bind(this));
			this.entityStorage.getBacklog().subscribe('destroyActionPanel', this.onDestroyActionPanel.bind(this));
			this.entityStorage.getBacklog().subscribe('changeTaskResponsible', this.onChangeTaskResponsible.bind(this));
			this.entityStorage.getBacklog().subscribe('onShowResponsibleDialog', this.onShowResponsibleDialog.bind(this));
			this.entityStorage.getBacklog().subscribe('openAddEpicForm', this.onOpenEpicForm.bind(this));
			this.entityStorage.getBacklog().subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
			this.entityStorage.getBacklog().subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
			this.entityStorage.getBacklog().subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
			this.entityStorage.getBacklog().subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
			this.entityStorage.getBacklog().subscribe('filterByEpic', this.onFilterByEpic.bind(this));
			this.entityStorage.getBacklog().subscribe('filterByTag', this.onFilterByTag.bind(this));
			this.entityStorage.getBacklog().subscribe('loadItems', baseEvent => {
				const entity = baseEvent.getTarget();
				this.planBuilder.loadItems(entity);
			});
			this.entityStorage.getBacklog().subscribe('toggleActionPanel', this.onToggleActionPanel.bind(this));
			this.entityStorage.getBacklog().subscribe('showLinked', this.onShowLinked.bind(this));
			this.entityStorage.getBacklog().subscribe('itemsScroll', this.onActionPanelScroll.bind(this));
			this.entityStorage.getBacklog().subscribe('showBlank', this.onShowBlank.bind(this));
			this.entityStorage.getBacklog().subscribe('deactivateGroupMode', this.onDeactivateGroupMode.bind(this));
			this.entityStorage.getBacklog().subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));
			this.entityStorage.getSprints().forEach(sprint => this.subscribeToSprint(sprint));
			this.epic.subscribe('filterByTag', this.onFilterByTag.bind(this));
			this.itemMover.subscribe('dragStart', () => {
				this.destroyActionPanel();
				if (this.searchItems.isRunning()) {
					this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.dragStart);
				}
			});
			this.itemMover.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));
			this.itemMover.subscribe('itemPositionChanged', this.onItemPositionChanged.bind(this));
			this.tagSearcher.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));

			// the handlers outlive every dialog: an answer is routed to its own group action by the
			// lifecycle id it carries, whichever dialog is open by the time it arrives
			this.tagSearcher.subscribe('attachTagToTask', this.onAttachTagToTask.bind(this));
			this.tagSearcher.subscribe('deAttachTagToTask', this.onDeAttachTagToTask.bind(this));
			this.tagSearcher.subscribe('hideTagDialog', this.onHideTagDialog.bind(this));
			this.tagSearcher.subscribe('updateItemEpic', this.onUpdateItemEpic.bind(this));
			this.tagSearcher.subscribe('hideEpicDialog', this.onHideEpicDialog.bind(this));
			this.searchItems.subscribe('stopRequested', baseEvent => {
				const {
					operationId,
					reason,
					focusTarget
				} = baseEvent.getData();
				this.#stopLinkedMode(operationId, reason, focusTarget);
			});
			main_core.Event.bind(document, 'keydown', this.onDocumentKeyDown.bind(this));
			main_core.Event.bind(document, 'click', this.onDocumentClick.bind(this));
		}
		subscribeToSprint(sprint) {
			sprint.subscribe('showInput', this.onShowSprintInput.bind(this));
			sprint.subscribe('createSprint', this.onCreateSprint.bind(this));
			sprint.subscribe('updateItem', this.onUpdateItem.bind(this));
			sprint.subscribe('getSubTasks', this.onGetSubTasks.bind(this));
			sprint.subscribe('showTask', this.onShowTask.bind(this));
			sprint.subscribe('destroyActionPanel', this.onDestroyActionPanel.bind(this));
			sprint.subscribe('startSprint', this.onStartSprint.bind(this));
			sprint.subscribe('completeSprint', this.onCompleteSprint.bind(this));
			sprint.subscribe('changeTaskResponsible', this.onChangeTaskResponsible.bind(this));
			sprint.subscribe('onShowResponsibleDialog', this.onShowResponsibleDialog.bind(this));
			sprint.subscribe('removeSprint', this.onRemoveSprint.bind(this));
			sprint.subscribe('changeSprintName', this.onChangeSprintName.bind(this));
			sprint.subscribe('changeSprintDeadline', this.onChangeSprintDeadline.bind(this));
			sprint.subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
			sprint.subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
			sprint.subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
			sprint.subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
			sprint.subscribe('filterByEpic', this.onFilterByEpic.bind(this));
			sprint.subscribe('filterByTag', this.onFilterByTag.bind(this));
			sprint.subscribe('getSprintCompletedItems', this.onGetSprintCompletedItems.bind(this));
			sprint.subscribe('showSprintBurnDownChart', this.onShowSprintBurnDownChart.bind(this));
			sprint.subscribe('showSprintCreateMenu', this.onOpenSprintAddMenu.bind(this));
			sprint.subscribe('loadItems', baseEvent => {
				const entity = baseEvent.getTarget();
				this.planBuilder.loadItems(entity);
			});
			sprint.subscribe('toggleActionPanel', this.onToggleActionPanel.bind(this));
			sprint.subscribe('showLinked', this.onShowLinked.bind(this));
			sprint.subscribe('showDropzone', this.onShowDropZone.bind(this));
			sprint.subscribe('toggleVisibilityContent', this.onToggleVisibilityContent.bind(this));
			sprint.subscribe('deactivateGroupMode', this.onDeactivateGroupMode.bind(this));
			sprint.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));
		}
		onA11yAnnounce(baseEvent) {
			const announcement = baseEvent.getData();
			if (!main_core.Type.isPlainObject(announcement) || !main_core.Type.isStringFilled(announcement.message)) {
				return;
			}
			BX.UI.Accessibility.LiveAnnouncer.announce(announcement.message, announcement.politeness);
		}
		showErrorAlert(message) {
			return ui_dialogs_messagebox.MessageBox.alert(message, main_core.Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP'));
		}
		onDocumentKeyDown(event) {
			event = event || window.event;
			if (this.moveItemByArrow(event)) {
				return;
			}
			if (event.key === 'Escape') {
				this.onEscape(event);
			}
		}
		moveItemByArrow(event) {
			if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
				return false;
			}
			if (event.defaultPrevented) {
				return false;
			}
			if (!this.actionPanel || !this.actionPanel.hasFocusInside()) {
				return false;
			}
			const item = this.actionPanel.getItem();
			event.preventDefault();
			if (event.repeat || this.isItemOrderSaving) {
				return true;
			}
			if (!item.isMovable()) {
				return true;
			}
			this.isItemOrderSaving = true;
			let savePromise;
			if (event.key === 'ArrowUp') {
				savePromise = this.itemMover.moveItemOnePositionUp(item);
			} else {
				savePromise = this.itemMover.moveItemOnePositionDown(item);
			}
			if (!savePromise) {
				this.isItemOrderSaving = false;
				return true;
			}
			this.itemOrderSavePromise = savePromise;
			savePromise.finally(() => {
				if (this.itemOrderSavePromise === savePromise) {
					this.itemOrderSavePromise = null;
					this.isItemOrderSaving = false;
				}
			}).catch(() => {});
			return true;
		}
		onEscape(event) {
			// the tag and epic selectors are closed by main.popup itself, on keyup by closeByEsc,
			// so this step of the ladder only keeps the key press away from the action panel
			if (this.tagSearcher.hasActionPanelDialog()) {
				event.stopImmediatePropagation();
				return;
			}
			if (this.isFocusInsidePopup()) {
				return;
			}
			if (this.itemMover.hasActionPanelDialog()) {
				this.itemMover.closeActionPanelDialogs();
				event.stopImmediatePropagation();
				return;
			}
			if (this.actionPanel) {
				this.destroyActionPanel();
				this.entityStorage.getAllEntities().forEach(entity => {
					entity.deactivateGroupMode();
				});
				event.stopImmediatePropagation();
				return;
			}
			if (this.searchItems.isRunning()) {
				this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.escape);
				event.stopImmediatePropagation();
			}
		}
		isCaretInTextField(target) {
			if (!main_core.Type.isElementNode(target)) {
				return false;
			}
			return target.matches('input, textarea') || target.isContentEditable;
		}
		isFocusInsidePopup() {
			const activeElement = document.activeElement;
			return Boolean(main_core.Type.isElementNode(activeElement) && activeElement.closest('.popup-window'));
		}
		onDocumentClick(event) {
			event = event || window.event;
			if (this.searchItems.isRunning() && !this.#isClickInsideLinkedMode(event.target)) {
				this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.outsidePointer, event.target);
			}
			if (this.diskManager && !this.diskManager.isClickInside(event)) {
				this.diskManager.closeAttachmentMenu();
				this.diskManager = null;
			}
		}
		onShowBacklogInput(baseEvent) {
			const backlog = baseEvent.getTarget();
			const header = baseEvent.getData();
			this.showInput(backlog).then(() => {
				if (!main_core.Type.isPlainObject(header)) {
					header.unLockTaskButton();
				}
			});
		}
		onShowSprintInput(baseEvent) {
			const sprint = baseEvent.getTarget();
			const focusOrigin = document.documentElement.dataset.inputModality;
			if (sprint.isHideContent()) {
				sprint.subscribeOnce('toggleVisibilityContent', () => this.showInput(sprint, null, focusOrigin));
				sprint.toggleVisibilityContent(sprint.getContentContainer());
			} else {
				this.showInput(sprint, null, focusOrigin);
			}
		}
		onOpenAddTaskForm(baseEvent) {
			const header = baseEvent.getData();
			const path = BX.Uri.addParam(this.pathToTaskCreate.replace('#task_id#', 0), {
				ta_sec: 'scrum',
				ta_sub: 'list',
				ta_el: 'create_button'
			});
			let taskCreationSidePanel = null;
			const resetTaskButton = sidePanelEvent => {
				const sidePanel = sidePanelEvent.getData();
				if (!sidePanel || sidePanel !== taskCreationSidePanel) {
					return;
				}
				this.sidePanel.unsubscribe('onLoadSidePanel', resetTaskButton);
				this.sidePanel.unsubscribe('onCloseSidePanel', resetTaskButton);
				if (header && !main_core.Type.isPlainObject(header)) {
					header.unLockTaskButton();
				}
			};
			this.sidePanel.subscribe('onLoadSidePanel', resetTaskButton);
			this.sidePanel.subscribe('onCloseSidePanel', resetTaskButton);
			this.sidePanel.openSidePanelByUrl(path);
			taskCreationSidePanel = this.sidePanel.getTopSidePanel();
		}
		onCreateSprint() {
			this.planBuilder.createSprint().catch(() => {});
		}
		onRenderInput(baseEvent) {
			this.deactivateDraggable();
			const input = baseEvent.getTarget();
			const entity = input.getEntity();
			entity.hideBlank();
			entity.hideDropzone();
			entity.hideEmptySearchStub();
		}
		onRemoveInput(baseEvent) {
			this.activateDraggable();
			const input = baseEvent.getTarget();
			const entity = input.getEntity();
			if (!input.isTaskCreated() && entity.isEmpty()) {
				if (entity.isBacklog()) {
					if (this.entityStorage.existsAtLeastOneItem()) {
						if (entity.isExactSearchApplied()) {
							entity.showEmptySearchStub();
						} else {
							entity.showDropzone();
						}
					} else {
						entity.showBlank();
					}
				} else {
					if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied()) {
						entity.showEmptySearchStub();
					} else {
						entity.showDropzone();
					}
				}
			}
			if (this.decomposition) {
				this.decomposition.getParentItem().deactivateDecompositionMode();
				this.decomposition = null;
			}
			entity.adjustListItemsWidth();
			this.#restoreFocusLostWithInput(entity);
		}
		#restoreFocusLostWithInput(entity) {
			setTimeout(() => this.#restoreFocusIfLost(entity), 0);
		}
		#restoreFocusAfterDialog(entity, messageBox) {
			messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => {
				setTimeout(() => this.#restoreFocusIfLost(entity), 0);
			});
		}
		#restoreFocusIfLost(entity) {
			if (document.activeElement !== document.body) {
				return;
			}
			const fallbackNode = entity.getFocusFallbackNode();
			if (fallbackNode) {
				entity.focusProgrammatically(fallbackNode);
			}
		}
		onCreateTaskItem(baseEvent) {
			const input = baseEvent.getTarget();
			const value = baseEvent.getData();
			const epic = input.getEpic();
			const inputNode = input.getNode();
			const entity = input.getEntity();
			const parentItem = this.decomposition ? this.decomposition.getParentItem() : null;
			const wasParentItemLinked = Boolean(parentItem?.isLinkedTask());
			let newItem = null;
			try {
				newItem = this.createItem(input);
			} catch (error) {
				entity.moveFocusOutOf(input.getNode());
				this.#restoreFocusAfterDialog(entity, this.showErrorAlert(error.message));
				input.removeYourself();
				return;
			}
			if (this.decomposition) {
				this.pullItem.addIdToSkipUpdating(parentItem.getId());
				newItem.setParentEntity(entity.getId(), entity.getEntityType());
				newItem.setParentTaskId(parentItem.getSourceId());
				newItem.setEpic(parentItem.getEpic().getValue());
				newItem.setTags(parentItem.getTags().getValue());
				newItem.setResponsible(parentItem.getResponsible().getValue());
				if (entity.isBacklog()) {
					parentItem.setLinkedTask('Y');
					newItem.setLinkedTask('Y');
					newItem.setBorderColor(parentItem.getBorderColor());
					const increment = this.decomposition.getNumberDecompositionsPerformed() * 10;
					newItem.setSort(parentItem.getSort() + increment);
					main_core.Dom.insertBefore(newItem.render(), input.getNode());
				} else {
					newItem.setSubTask('Y');
					const subtaskIncrement = (parentItem.getSubTasksCount() + 1) * 10;
					newItem.setSort(parentItem.getSort() + subtaskIncrement);
					newItem.setParentTaskId(parentItem.getSourceId());
					newItem.setParentTask('N');
				}
				this.decomposition.addNumberDecompositionsPerformed();
			} else {
				newItem.setEpic(input.getEpic());
				input.setEpic(null);
				newItem.setParentEntity(entity.getId(), entity.getEntityType());
				const firstItemNode = entity.getFirstItemNode(this.input);
				const sortForNewItem = parseFloat(firstItemNode.dataset.sort) / 2;
				newItem.setSort(sortForNewItem);
				newItem.setResponsible(this.defaultResponsible);
				if (entity.isEmpty()) {
					main_core.Dom.insertBefore(newItem.render(), entity.getLoaderNode());
				} else {
					main_core.Dom.insertBefore(newItem.render(), firstItemNode);
				}
			}
			this.pullItem.addTmpIdToSkipAdding(newItem.getId());
			this.pullItem.addTmpIdToSkipSorting(newItem.getId());
			return this.sendRequestToCreateTask(entity, newItem).then(response => {
				this.fillItemAfterCreation(newItem, response.data);
				if (!newItem.isSubTask()) {
					entity.adjustNumberTasks(1);
				}
				entity.setItem(newItem);
				this.updateEntityCounters(entity);
				if (this.decomposition && !entity.isBacklog()) {
					const subTaskInfo = {};
					subTaskInfo[newItem.getSourceId()] = {
						sourceId: newItem.getSourceId(),
						completed: 'N',
						storyPoints: ''
					};
					parentItem.setSubTasksInfo({
						...parentItem.getSubTasksInfo(),
						...subTaskInfo
					});
					parentItem.setParentTask('Y');
					const subTasks = parentItem.getSubTasks();
					subTasks.addTask(newItem);
					if (!subTasks.isShown()) {
						entity.appendNodeAfterItem(subTasks.render(), parentItem.getNode());
					}
					parentItem.showSubTasks();
				}
				input.unDisable();
				input.focus();
				entity.adjustListItemsWidth();
				this.planBuilder.adjustSprintListWidth();
			}).catch(response => {
				newItem.removeYourself();
				this.pullItem.cleanSkipAdd(newItem.getId());
				this.pullItem.cleanSkipSort(newItem.getId());
				parentItem?.setLinkedTask(wasParentItemLinked ? 'Y' : 'N');
				if (input.getNode() === inputNode) {
					input.restoreAfterCreationError(value, epic);
				}
				const messageBox = this.requestSender.showErrorAlertBox(response);
				messageBox?.getPopupWindow().subscribeOnce('onAfterClose', () => {
					if (input.getNode() === inputNode && input.hasEntity(entity)) {
						input.focus();
					}
				});
				entity.adjustListItemsWidth();
				this.planBuilder.adjustSprintListWidth();
			});
		}
		onUpdateItem(baseEvent) {
			const entity = baseEvent.getTarget();
			const updateData = baseEvent.getData();
			this.pullItem.addIdToSkipUpdating(updateData.itemId);
			this.requestSender.updateItem(baseEvent.getData()).then(() => {
				const isStoryPointsUpdated = !main_core.Type.isUndefined(updateData.storyPoints);
				if (isStoryPointsUpdated) {
					this.updateEntityCounters(entity);
				}
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		async onGetSubTasks(baseEvent) {
			const sprint = baseEvent.getTarget();
			const subTasks = baseEvent.getData();
			sprint.appendNodeAfterItem(subTasks.render(), subTasks.getParentItem().getNode());
			const request = sprint.activateSubTaskLoading(subTasks);
			let responseApplied = false;
			const isCurrent = () => this.entityStorage.findEntityByEntityId(sprint.getId()) === sprint && sprint.isSubTaskLoadingRequestCurrent(request);
			try {
				const response = await this.requestSender.getSubTaskItems({
					entityId: sprint.getId(),
					taskId: subTasks.getParentItem().getSourceId()
				});
				if (!isCurrent()) {
					return;
				}
				response.data.forEach(itemParams => {
					const subTaskItem = Item.buildItem(itemParams);
					sprint.setItem(subTaskItem);
					subTasks.addTask(subTaskItem);
				});
				if (subTasks.isEmpty()) {
					subTasks.reset();
					subTasks.getParentItem().resetSubTasks?.();
				} else {
					await subTasks.getParentItem().showSubTasks();
					responseApplied = true;
				}
				this.planBuilder.adjustSprintListWidth();
			} catch (response) {
				if (isCurrent()) {
					this.requestSender.showErrorAlert(response);
				}
			} finally {
				sprint.deactivateSubTaskLoading(request, {
					preserveContainer: responseApplied
				});
			}
		}
		onChangeTaskResponsible(baseEvent) {
			const item = baseEvent.getData();
			this.pullItem.addIdToSkipUpdating(item.getId());
			this.requestSender.changeTaskResponsible({
				itemId: item.getId(),
				sourceId: item.getSourceId(),
				responsible: item.getResponsible().getValue()
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		onShowResponsibleDialog(baseEvent) {
			this.responsibleDialog = baseEvent.getData();
		}
		onOpenEpicForm(baseEvent) {
			const header = baseEvent.getData();
			this.epic.openAddForm().then(() => {
				header.unLockEpicButton();
			});
		}
		onStartSprint(baseEvent) {
			const sprint = baseEvent.getTarget();
			const sprintSidePanel = new SprintSidePanel({
				sidePanel: this.sidePanel,
				groupId: this.groupId,
				views: this.views
			});
			sprintSidePanel.showStartForm(sprint, baseEvent.getData());
		}
		onCompleteSprint(baseEvent) {
			const sprintSidePanel = new SprintSidePanel({
				sidePanel: this.sidePanel,
				groupId: this.groupId,
				views: this.views
			});
			sprintSidePanel.showCompletionForm(baseEvent.getData());
			sprintSidePanel.subscribe('showTask', innerBaseEvent => {
				const path = BX.Uri.addParam(this.getPathToTask().replace('#task_id#', innerBaseEvent.getData()), {
					ta_sec: 'scrum',
					ta_sub: 'list',
					ta_el: 'title_click'
				});
				this.sidePanel.openSidePanelByUrl(path);
			});
		}
		onRemoveSprint(baseEvent) {
			const sprint = baseEvent.getTarget();
			this.pullSprint.addIdToSkipRemoving(sprint.getId());
			this.requestSender.removeSprint({
				sprintId: sprint.getId(),
				sortInfo: this.sprintMover.calculateSprintSort()
			}).then(() => {
				if (!sprint.isEmpty()) {
					[...sprint.getItems().values()].map(item => {
						sprint.addItemToGroupMode(item);
					});
					this.itemMover.moveToWithGroupMode(sprint, this.entityStorage.getBacklog(), null, false, false);
				}
				this.destroyActionPanel();
				sprint.removeYourself();
				this.entityStorage.removeSprint(sprint.getId());
				this.planBuilder.adjustSprintListWidth();
			}).catch(response => {
				this.pullSprint.cleanSkipRemove(sprint.getId());
				this.requestSender.showErrorAlert(response);
			});
		}
		onChangeSprintName(baseEvent) {
			const sprint = baseEvent.getTarget();
			const {
				sprintId,
				name,
				previousName
			} = baseEvent.getData();
			let state = this.sprintNameRequests.get(sprintId);
			if (!state) {
				state = {
					confirmedName: previousName,
					promise: null
				};
				this.sprintNameRequests.set(sprintId, state);
			}
			const sendRequest = () => {
				this.pullSprint.addIdToSkipUpdating(sprintId);
				return this.requestSender.changeSprintName({
					sprintId,
					name
				});
			};
			const request = (state.promise ? state.promise.then(sendRequest) : sendRequest()).then(() => {
				state.confirmedName = name;
			}).catch(response => {
				this.pullSprint.cleanSkipUpdate(sprintId);
				if (state.promise === request && sprint.getName() === name) {
					sprint.setName(state.confirmedName);
				}
				this.requestSender.showErrorAlert(response);
			}).then(() => {
				if (state.promise === request) {
					this.sprintNameRequests.delete(sprintId);
				}
			});
			state.promise = request;
			return request;
		}
		onChangeSprintDeadline(baseEvent) {
			const sprint = baseEvent.getTarget();
			const requestData = baseEvent.getData();
			this.pullSprint.addIdToSkipUpdating(requestData.sprintId);
			this.requestSender.changeSprintDeadline(requestData).then(response => {
				const sprintData = response.data;
				sprint.setDateStartFormatted(sprintData.dateStartFormatted);
				sprint.setDateEndFormatted(sprintData.dateEndFormatted);
				sprint.setDateStart(sprintData.dateStart);
				sprint.setDateEnd(sprintData.dateEnd);
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		onGetSprintCompletedItems(baseEvent) {
			const sprint = baseEvent.getTarget();
			const listItemsNode = sprint.getListItemsNode();
			const listPosition = main_core.Dom.getPosition(listItemsNode);
			main_core.Dom.style(sprint.getContentContainer(), 'height', 'auto');
			const loader = new main_loader.Loader({
				size: 60,
				mode: 'inline',
				color: '#eaeaea',
				offset: {
					left: `${listPosition.width / 2 - 30}px`
				}
			});
			loader.show(); // todo promise wtf

			this.requestSender.getSprintCompletedItems({
				sprintId: sprint.getId()
			}).then(response => {
				loader.hide();
				if (response.data.length > 0) {
					response.data.forEach(itemParams => {
						const item = Item.buildItem(itemParams);
						if (!sprint.getItems().has(item.getId())) {
							item.setDisableStatus(sprint.isDisabled());
							if (item.isParentTask()) {
								item.setToggle(false);
								item.setParentTask(false);
							}
							sprint.appendItemToList(item);
							sprint.setItem(item);
						}
					});
				} else {
					sprint.showBlank();
				}
				sprint.showContent(sprint.getContentContainer());
			}).catch(response => {
				loader.hide();
				this.requestSender.showErrorAlert(response);
			});
		}
		onShowSprintBurnDownChart(baseEvent) {
			const sprint = baseEvent.getTarget();
			const sprintSidePanel = new SprintSidePanel({
				sidePanel: this.sidePanel,
				groupId: this.groupId,
				views: this.views,
				pathToBurnDown: this.pathToBurnDown
			});
			sprintSidePanel.showBurnDownChart(sprint);
		}
		onOpenSprintAddMenu(baseEvent) {
			const entity = baseEvent.getTarget();
			const button = baseEvent.getData().getNode();
			if (this.sprintAddMenu) {
				this.sprintAddMenu.getPopupWindow().destroy();
				this.sprintAddMenu = null;
				return;
			}
			const buttonRect = button.getBoundingClientRect();
			this.sprintAddMenu = new main_popup.Menu({
				id: 'tasks-scrum-sprint-add-menu',
				bindElement: button,
				ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_ADD_BUTTON'),
				closeByEsc: true,
				focusTrap: true,
				angle: {
					position: 'top',
					offset: 78
				},
				offsetLeft: buttonRect.width - 67
			});
			this.sprintAddMenu.addMenuItem({
				text: main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_SPRINT_FIRST_ADD'),
				onclick: (event, menuItem) => {
					menuItem.getMenuWindow().close();
					this.onShowSprintInput(new main_core_events.BaseEvent().setTarget(entity));
				}
			});
			this.sprintAddMenu.addMenuItem({
				text: main_core.Loc.getMessage('TASKS_SCRUM_BACKLOG_SPRINT_SECOND_ADD'),
				onclick: (event, menuItem) => {
					this.planBuilder.createSprint().catch(() => {});
					menuItem.getMenuWindow().close();
				}
			});
			this.sprintAddMenu.getPopupWindow().subscribe('onClose', () => {
				this.sprintAddMenu.getPopupWindow().destroy();
				this.sprintAddMenu = null;
			});
			this.sprintAddMenu.getPopupWindow().subscribe('onShow', () => {
				const angle = this.sprintAddMenu.getMenuContainer().querySelector('.popup-window-angly');
				main_core.Dom.style(angle, 'pointerEvents', 'none');
			});
			this.sprintAddMenu.show();
		}
		onShowTask(baseEvent, element = 'title_click') {
			const item = baseEvent.getData();
			const path = BX.Uri.addParam(this.getPathToTask().replace('#task_id#', item.getSourceId()), {
				ta_sec: 'scrum',
				ta_sub: 'list',
				ta_el: element
			});
			this.sidePanel.openSidePanelByUrl(path);
		}
		onDestroyActionPanel(baseEvent) {
			const item = baseEvent.getData();
			this.destroyActionPanel();
			this.entityStorage.findEntityByItemId(item.getId()).deactivateGroupMode();
		}
		onTagsSearchOpen(baseEvent) {
			this.tagSearcher.showTagsSearchDialog(this.input, baseEvent.getData());
		}
		onTagsSearchClose() {
			this.tagSearcher.closeTagsSearchDialog();
		}
		onFilterByTag(baseEvent) {
			const tag = baseEvent.getData();
			const currentValue = this.filter.getValueFromField({
				name: 'TAG',
				value: ''
			});
			const newValue = String(tag) === String(currentValue) ? [] : [String(tag)];
			this.filter.setValuesToField([{
				name: 'TAG',
				value: newValue
			}, {
				name: 'TAG_label',
				value: newValue
			}]);
			this.filter.scrollToSearchContainer();
		}
		onEpicSearchOpen(baseEvent) {
			this.tagSearcher.showEpicSearchDialog(this.input, baseEvent.getData());
		}
		onEpicSearchClose() {
			this.tagSearcher.closeEpicSearchDialog();
		}
		onFilterByEpic(baseEvent) {
			const epicId = baseEvent.getData();
			const currentValue = this.filter.getValueFromField({
				name: 'EPIC',
				value: ''
			});
			if (String(epicId) === String(currentValue)) {
				this.filter.setValueToField({
					name: 'EPIC',
					value: ''
				});
			} else {
				this.filter.setValueToField({
					name: 'EPIC',
					value: String(epicId)
				});
			}
			this.filter.scrollToSearchContainer();
		}
		onChangeShortView(baseEvent) {
			const isShortView = baseEvent.getData();
			this.changeShortView(isShortView);
		}
		onToggleActionPanel(baseEvent) {
			const item = baseEvent.getData();
			const entity = baseEvent.getTarget();
			if (this.actionPanel) {
				const repeatedClick = this.actionPanel.getItem().getId() === item.getId();
				this.destroyActionPanel();
				if (repeatedClick || entity.hasItemInGroupMode(item)) {
					this.deactivateGroupMode(entity, item);
					return;
				}
			}
			this.activateGroupMode(entity, item);
			this.showActionPanel(entity, item);
			if (this.searchItems.isActive()) {
				this.searchItems.updateCurrentIndexByItem(item);
			}
		}
		onShowLinked(baseEvent) {
			const baseItem = baseEvent.getData();
			const trigger = this.#resolveLinkedTrigger(baseItem);
			if (this.searchItems.isRunning()) {
				this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.triggerToggle, trigger);
				return;
			}
			this.destroyActionPanel();
			const containerPosition = main_core.Dom.getPosition(this.planBuilder.getScrumContainer());
			window.scrollTo({
				top: containerPosition.top,
				behavior: 'smooth'
			});
			this.#releaseCurrentLinkedOperation()?.hide();
			const operationId = this.searchItems.begin(baseItem, trigger);
			const loader = new main_loader.Loader({
				target: this.planBuilder.getScrumContainer(),
				offset: {
					top: `${containerPosition.top / 2}px`
				}
			});
			loader.show();
			this.linkedOperation = {
				id: operationId,
				loader
			};
			this.searchItems.deactivateGroupMode();
			this.searchItems.fadeOutAll();
			this.requestSender.showLinkedTasks({
				taskId: baseItem.getSourceId()
			}).then(response => {
				this.#onLinkedTasksLoaded(operationId, loader, baseItem, response);
			}).catch(response => {
				this.#onLinkedTasksFailed(operationId, loader, response);
			});
		}
		#onLinkedTasksLoaded(operationId, loader, baseItem, response) {
			if (!this.searchItems.isCurrentOperation(operationId)) {
				loader.hide();
				return;
			}
			this.#releaseLinkedOperation(operationId);
			const itemsData = response.data;
			const items = new Set();
			const itemIds = [];
			itemsData.forEach(itemParams => {
				const item = Item.buildItem(itemParams);
				const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
				if (entity) {
					if (!entity.isCompleted() && !entity.hasItem(item)) {
						item.setShortView(entity.getShortView());
						entity.appendItemToList(item);
						entity.setItem(item);
					}
					items.add(item);
					itemIds.push(item.getId());
				}
			});
			this.itemDesigner.updateBorderColor(items);

			// the owner of the list resolves it against the plan and decides whether it is empty
			if (!this.searchItems.start(operationId, baseItem, itemIds)) {
				this.searchItems.stop(SearchStopReason.empty);
			}
			loader.hide();
		}
		#onLinkedTasksFailed(operationId, loader, response) {
			if (!this.searchItems.isCurrentOperation(operationId)) {
				loader.hide();
				return;
			}
			this.#releaseLinkedOperation(operationId);
			loader.hide();
			const messageBox = this.requestSender.showErrorAlertBox(response);
			const restoreFocus = this.searchItems.stop(SearchStopReason.error, {
				deferFocus: true
			});
			if (messageBox) {
				messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => setTimeout(restoreFocus, 0));
			} else {
				restoreFocus();
			}
		}

		// The loader of the running operation stands inside the Scrum container while the answer is on its
		// way, so a click on it belongs to the mode and must not invalidate the operation it serves.
		#isClickInsideLinkedMode(target) {
			if (this.searchItems.isClickInside(target)) {
				return true;
			}
			const loaderNode = this.linkedOperation?.loader.layout;
			return Boolean(loaderNode && main_core.Type.isElementNode(target) && loaderNode.contains(target));
		}
		#stopLinkedMode(operationId, reason, focusTarget = null) {
			if (!this.searchItems.isCurrentOperation(operationId)) {
				return;
			}
			this.#releaseLinkedOperation(operationId)?.hide();
			this.searchItems.stop(reason, {
				focusTarget
			});
		}
		#releaseLinkedOperation(operationId) {
			const isMatchingPair = this.linkedOperation && this.linkedOperation.id === operationId;
			return isMatchingPair ? this.#releaseCurrentLinkedOperation() : null;
		}
		#releaseCurrentLinkedOperation() {
			const loader = this.linkedOperation ? this.linkedOperation.loader : null;
			this.linkedOperation = null;
			return loader;
		}
		#resolveLinkedTrigger(baseItem) {
			return baseItem.getNode()?.querySelector(LINKED_TASK_TRIGGER_SELECTOR);
		}
		onActionPanelScroll() {
			this.onItemPositionChanged();
			if (this.diskManager) {
				this.diskManager.closeAttachmentMenu();
				this.diskManager = null;
			}
			if (this.itemMover.hasActionPanelDialog() && !this.isFocusInsidePopup()) {
				this.itemMover.closeActionPanelDialogs();
			}
			if (this.tagSearcher.hasActionPanelDialog() && !this.isFocusInsidePopup()) {
				this.tagSearcher.closeActionPanelDialogs();
			}
			if (this.responsibleDialog && this.responsibleDialog.isOpen()) {
				this.responsibleDialog.hide();
			}
		}
		onItemPositionChanged() {
			if (this.actionPanel) {
				this.actionPanel.calculatePanelTopPosition();
			}
		}
		onShowBlank(baseEvent) {
			const backlog = baseEvent.getTarget();
			setTimeout(() => {
				if (!backlog.isEmpty()) {
					return;
				}
				if (this.entityStorage.existsAtLeastOneItem()) {
					if (backlog.isExactSearchApplied()) {
						backlog.showEmptySearchStub();
					} else {
						backlog.showDropzone();
					}
				} else {
					backlog.showBlank();
				}
			}, 200);
		}
		onDeactivateGroupMode(baseEvent) {
			this.destroyActionPanel();
		}
		onShowDropZone(baseEvent) {
			const sprint = baseEvent.getTarget();
			setTimeout(() => {
				if (!sprint.isEmpty()) {
					return;
				}
				if (sprint.getNumberTasks() > 0 && sprint.isExactSearchApplied()) {
					sprint.showEmptySearchStub();
				} else {
					sprint.showDropzone();
				}
			}, 200);
		}
		onToggleVisibilityContent(baseEvent) {
			const sprint = baseEvent.getTarget();
			this.planBuilder.adjustSprintListWidth();
			if (!sprint.isCompleted()) {
				this.requestSender.saveSprintVisibility({
					sprintId: sprint.getId(),
					isHidden: sprint.isHideContent() ? 'Y' : 'N'
				});
			}
		}
		showInput(entity, bindNode = null, focusOrigin = document.documentElement.dataset.inputModality) {
			return new Promise(resolve => {
				if (this.input.isExists()) {
					if (this.input.getInputNode().disabled) {
						resolve();
						return;
					}
					this.input.submit();
					if (this.input.hasEntity(entity)) {
						resolve();
					} else if (!this.input.isExists()) {
						this.renderInput(entity, bindNode, focusOrigin);
						resolve();
					} else {
						this.input.subscribeOnce('unDisable', () => {
							if (this.input.isTaskCreated()) {
								this.input.getEntity()?.moveFocusOutOf(this.input.getNode());
								this.input.removeYourself();
								this.renderInput(entity, bindNode, focusOrigin);
							}
							resolve();
						});
					}
				} else {
					this.renderInput(entity, bindNode, focusOrigin);
					resolve();
				}
			});
		}
		renderInput(entity, bindNode, focusOrigin) {
			this.input.setEntity(entity);
			this.input.setFocusOrigin(focusOrigin);
			if (main_core.Type.isElementNode(bindNode)) {
				this.input.setBindNode(bindNode);
				main_core.Dom.insertAfter(this.input.render(), bindNode);
			} else {
				this.input.cleanBindNode();
				if (entity.isEmpty()) {
					main_core.Dom.insertBefore(this.input.render(), entity.getLoaderNode());
				} else {
					main_core.Dom.insertBefore(this.input.render(), entity.getFirstItemNode(this.input));
				}
			}
			entity.adjustListItemsWidth();
			const inputNode = this.input.getInputNode();
			requestAnimationFrame(() => {
				if (this.input.isExists() && inputNode.isConnected && this.input.getInputNode() === inputNode) {
					this.input.focus();
				}
			});
			this.scrollToInput();
			ui_analytics.sendData({
				tool: 'tasks',
				category: 'task_operations',
				type: 'quick_task',
				event: 'click_create',
				c_section: 'scrum',
				c_element: 'quick_button'
			});
		}
		scrollToInput() {
			const entity = this.input.getEntity();
			if (entity.isBacklog()) {
				const scrollContainer = entity.getListItemsNode();
				const topPosition = main_core.Dom.getRelativePosition(this.input.getInputNode(), scrollContainer).top;
				scrollContainer.scrollTo({
					top: scrollContainer.scrollTop + topPosition - 100,
					behavior: 'smooth'
				});
			} else {
				const sprintsContainer = this.planBuilder.getSprintsContainer();
				const topPosition = main_core.Dom.getRelativePosition(this.input.getInputNode(), sprintsContainer).top;
				sprintsContainer.scrollTo({
					top: sprintsContainer.scrollTop + topPosition - 100,
					behavior: 'smooth'
				});
			}
		}
		showActionPanel(entity, item) {
			const stopSearch = () => {
				if (this.searchItems.isRunning()) {
					this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.contextMutation);
				}
			};
			const isMultipleAction = entity.getGroupModeItems().size > 1;

			//todo maybe will cool move list actions to item scope
			this.actionPanel = new ActionPanel({
				entity,
				item,
				itemList: {
					task: {
						activity: true,
						disable: isMultipleAction,
						callback: () => {
							this.onShowTask(new main_core_events.BaseEvent({
								data: item
							}), 'context_menu');
							this.destroyActionPanel();
							entity.deactivateGroupMode();
						}
					},
					attachment: {
						activity: true,
						disable: !item.isEditAllowed(),
						callback: event => {
							if (this.diskManager) {
								this.diskManager.closeAttachmentMenu();
								this.diskManager = null;
								return;
							}
							const groupItems = entity.getGroupModeItems();
							this.diskManager = new DiskManager({
								targetElement: event.currentTarget
							});
							this.diskManager.subscribe('onFinish', baseEvent => {
								this.attachFilesToTask(entity, groupItems, baseEvent.getData());
							});
							this.diskManager.subscribe(ActionPanelDialogStateEvent, this.onActionPanelDialogStateChange.bind(this));
							this.diskManager.showAttachmentMenu(event.currentTarget, this.actionPanelDialogLifecycle.beginLifecycle(this.diskManager, 'attachment', this.actionPanel));
							this.actionPanel.subscribe('onDestroy', () => {
								if (this.diskManager) {
									this.diskManager.closeAttachmentMenu();
									this.diskManager = null;
								}
							});
						}
					},
					dod: {
						activity: true,
						disable: isMultipleAction,
						callback: () => {
							this.showDod(item);
							this.destroyActionPanel();
							entity.deactivateGroupMode();
						}
					},
					move: {
						activity: true,
						disable: !item.isMovable(),
						callback: event => {
							this.moveItem(item, event.currentTarget);
							stopSearch();
						}
					},
					sprint: {
						activity: true,
						disable: false,
						multiple: this.entityStorage.getSprintsAvailableForFilling(entity).size > 1,
						callback: event => {
							this.moveToSprint(entity, item, event.currentTarget).then(moveStarted => this.onMoveCommandFinished(moveStarted)).catch(() => this.onMoveCommandFailed());
							stopSearch();
						}
					},
					backlog: {
						activity: true,
						disable: item.getEntityType() !== 'sprint',
						callback: event => {
							this.moveToBacklog(entity, item, event.currentTarget).then(moveStarted => this.onMoveCommandFinished(moveStarted)).catch(() => this.onMoveCommandFailed());
							stopSearch();
						}
					},
					tags: {
						activity: true,
						disable: !item.isEditAllowed(),
						callback: event => {
							if (this.tagSearcher.hasActionPanelDialog()) {
								this.tagSearcher.closeActionPanelDialogs();
								return;
							}
							this.showTagSearcher(entity, item, event.currentTarget);
						}
					},
					epic: {
						activity: true,
						disable: !item.isEditAllowed(),
						callback: event => {
							if (this.tagSearcher.hasActionPanelDialog()) {
								this.tagSearcher.closeActionPanelDialogs();
								return;
							}
							this.showEpicSearcher(entity, item, event.currentTarget);
						}
					},
					decomposition: {
						activity: true,
						// only the backlog decomposition writes into the parent task, a subtask of a sprint needs read access
						disable: isMultipleAction || entity.isBacklog() && !item.isEditAllowed(),
						callback: () => {
							if (entity.isBacklog()) {
								this.startBacklogDecomposition(entity, item);
							} else {
								this.startSprintDecomposition(entity, item);
							}
							this.destroyActionPanel();
							entity.deactivateGroupMode();
							stopSearch();
						}
					},
					remove: {
						activity: true,
						disable: !item.isRemoveAllowed(),
						callback: () => {
							const confirmBox = ui_dialogs_messagebox.MessageBox.create({
								message: main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TASKS'),
								okCaption: main_core.Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_REMOVE'),
								buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
								popupOptions: {
									closeByEsc: true,
									// confirm() of ui.dialogs.messagebox leaves the window nameless and takes no popup
									// options of its own, so the name of the window and its focus are set here: the
									// question is what the window is about, and the cancel button is where a removal
									// dialog is safe to open on
									ariaLabel: main_core.Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TASKS'),
									focusTrap: {
										initialFocus: [() => confirmBox?.getPopupWindow().getButton(ui_dialogs_messagebox.MessageBoxButtons.CANCEL)?.getContainer(), 'container']
									}
								},
								onOk: messageBox => {
									messageBox.close();
									this.removeGroupItems(entity).then(() => {
										entity.getGroupModeItems().forEach(groupModeItem => {
											if (!groupModeItem.isSubTask()) {
												entity.adjustNumberTasks(-1);
											}
											entity.removeItem(groupModeItem);
											this.deactivateGroupMode(entity, groupModeItem);
											groupModeItem.removeYourself();
											ui_analytics.sendData({
												tool: 'tasks',
												category: 'task_operations',
												type: 'task',
												event: 'task_delete',
												c_section: 'scrum',
												c_element: 'context_menu',
												p1: `taskId_${groupModeItem.getSourceId()}`
											});
										});
										this.updateEntityCounters(entity);
									});
								}
							});
							confirmBox.show();
							this.#restoreFocusAfterDialog(entity, confirmBox);
							this.destroyActionPanel();
							stopSearch();
						}
					}
				}
			});
			this.actionPanel.subscribe('unSelect', () => {
				this.destroyActionPanel();
				entity.deactivateGroupMode();
			});
			this.actionPanel.show();
			this.actionPanelAnnouncements.show(entity, this.actionPanel, entity.getGroupModeItems().size);
			if (item.isActionPanelRequestedByKeyboard()) {
				this.actionPanel.setInitialFocus();
			}
		}
		activateDraggable() {
			this.entityStorage.getAllItems().forEach(item => item.setDisableStatus(false));
		}
		deactivateDraggable() {
			this.entityStorage.getAllItems().forEach(item => item.setDisableStatus(true));
		}
		activateGroupMode(entity, item) {
			if (item) {
				entity.addItemToGroupMode(item);
			}
			if (entity.isGroupMode()) {
				return;
			}
			entity.activateGroupMode();
			if (entity.getId() !== this.entityStorage.getBacklog().getId()) {
				this.entityStorage.getBacklog().deactivateGroupMode();
			}
			this.entityStorage.getSprints().forEach(sprint => {
				if (entity.getId() !== sprint.getId()) {
					sprint.deactivateGroupMode();
				}
			});
		}
		deactivateGroupMode(entity, item) {
			if (item) {
				entity.removeItemFromGroupMode(item);
			}
			if (!entity.isGroupMode()) {
				return;
			}
			const groupModeItems = entity.getGroupModeItems();
			if (groupModeItems.size === 0) {
				entity.deactivateGroupMode();
			} else {
				this.showActionPanel(entity, Array.from(groupModeItems.values()).pop());
			}
		}
		createItem(input) {
			const epic = input.getEpic();
			const value = input.getInputNode().value.trim();
			const valueWithoutEpic = epic ? value.replace(new RegExp('@' + Tool.escapeRegex(epic.name) + '$', 'g'), '') : value;
			const item = Item.buildItem({
				id: '',
				name: valueWithoutEpic,
				groupId: this.getCurrentGroupId(),
				pathToTask: this.pathToTask
			});
			item.setShortView(this.isShortView);
			return item;
		}
		sendRequestToCreateTask(entity, item) {
			const requestData = {
				'tmpId': item.getId(),
				'name': item.getName().getValue(),
				'entityId': item.getEntityId(),
				'entityType': entity.getEntityType(),
				'epicId': item.getEpic().getValue().id,
				'sort': item.getSort(),
				'storyPoints': item.getStoryPoints().getValue().getPoints(),
				'parentTaskId': item.getParentTaskId(),
				'responsible': item.getResponsible().getValue(),
				'info': item.getInfo()
			};
			return this.requestSender.createTask(requestData);
		}
		fillItemAfterCreation(item, responseData) {
			item.setId(responseData.id);
			item.setEpic(responseData.epic);
			item.setTags(responseData.tags);
			item.setResponsible(responseData.responsible);
			item.setSourceId(responseData.sourceId);
			item.setAllowedActions(responseData.allowedActions);
			item.setName(item.getName().getValue());
		}
		updateEntityCounters(sourceEntity, endEntity) {
			const entities = new Map();
			entities.set(sourceEntity.getId(), sourceEntity);
			if (endEntity) {
				entities.set(endEntity.getId(), endEntity);
			}
			this.entityCounters.updateCounters(entities);
		}
		cancelGroupActions() {
			const focusInsideDialog = this.itemMover.hasFocusInsideActionPanelDialog();
			this.itemMover.cancelPendingOperation();
			this.destroyActionPanel(focusInsideDialog);
			this.entityStorage.getAllEntities().forEach(entity => {
				entity.deactivateGroupMode();
			});
		}
		destroyActionPanel(returnFocus = false) {
			if (this.actionPanel) {
				const focusTarget = returnFocus || this.actionPanel.hasFocusInside() ? this.getActionPanelFocusTarget(this.actionPanel.getItem()) : null;
				this.actionPanelDialogLifecycle.releasePanel(this.actionPanel);
				this.actionPanelAnnouncements.panelDestroyed(this.actionPanel);
				this.actionPanel.destroy();
				if (focusTarget) {
					focusTarget.focus({
						preventScroll: true
					});
				}
			}
			this.actionPanel = null;
		}
		onActionPanelDialogStateChange(baseEvent) {
			const transition = this.actionPanelDialogLifecycle.applyState(baseEvent);
			if (isSurfaceReleasedBy(transition, 'attachment', this.diskManager)) {
				this.diskManager = null;
			}
		}
		getItemNode(item) {
			const itemId = CSS.escape(String(item.getId()));
			return this.planBuilder.getScrumContainer().querySelector(`.tasks-scrum__item[data-id="${itemId}"]`);
		}
		getActionPanelFocusTarget(item) {
			const itemNode = this.getItemNode(item);
			if (itemNode) {
				return itemNode;
			}
			const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
			return entity ? entity.getListItemsNode() : null;
		}
		getActionPanel() {
			return this.actionPanel;
		}
		attachFilesToTask(entity, groupItems, attachedIds) {
			if (attachedIds.length === 0) {
				return;
			}
			const itemIds = [];
			groupItems.forEach(item => {
				this.pullItem.addIdToSkipUpdating(item.getId());
				itemIds.push(item.getId());
			});
			this.requestSender.attachFilesToTask({
				itemIds: itemIds,
				attachedIds: attachedIds
			}).then(response => {
				groupItems.forEach(item => {
					item.setFiles(response.data.attachedFilesCount[item.getId()]);
				});
				this.destroyActionPanel();
				entity.deactivateGroupMode();
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		showDod(item) {
			this.sidePanel.showByExtension('Dod', {
				view: 'list',
				groupId: this.groupId,
				taskId: item.getSourceId(),
				skipNotifications: true
			});
		}
		moveItem(item, bindButton) {
			this.itemMover.moveItem(item, bindButton);
		}
		moveToSprint(entityFrom, item, bindButton) {
			return this.itemMover.moveToAnotherEntity(entityFrom, item, null, bindButton);
		}
		moveToBacklog(sprint, item, bindButton) {
			return this.itemMover.moveToAnotherEntity(sprint, item, this.entityStorage.getBacklog(), bindButton);
		}
		onMoveCommandFinished(moveStarted) {
			if (moveStarted) {
				this.destroyActionPanel();
			}
		}
		onMoveCommandFailed() {
			this.destroyActionPanel();
			this.itemMover.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
		}
		showTagSearcher(entity, item, bindButton) {
			const lifecycleId = this.tagSearcher.canShowTagsDialog() ? this.actionPanelDialogLifecycle.beginLifecycle(this.tagSearcher, 'tags', this.actionPanel) : null;

			// the group action belongs to the selection its dialog was opened on: a response outliving that
			// dialog still reaches those tasks, a response of an already replaced dialog reaches none
			this.tagGroupActions.register(lifecycleId, {
				entity,
				items: Array.from(entity.getGroupModeItems().values())
			});
			this.tagSearcher.showTagsDialog(item, bindButton, lifecycleId);
		}
		onAttachTagToTask(baseEvent) {
			const {
				tag,
				lifecycleId
			} = baseEvent.getData();
			const targetItems = this.tagGroupActions.getTargetItems(lifecycleId);
			if (targetItems.length === 0) {
				return;
			}
			const itemIds = [];
			targetItems.forEach(targetItem => {
				this.pullItem.addIdToSkipUpdating(targetItem.getId());
				itemIds.push(targetItem.getId());
			});
			this.requestSender.updateTaskTags({
				itemIds: itemIds,
				tag: tag
			}).then(() => {
				targetItems.forEach(targetItem => {
					const currentTags = targetItem.getTags().getValue();
					if (!currentTags.includes(tag)) {
						currentTags.push(tag);
					}
					targetItem.setTags(currentTags);
				});
				this.tagSearcher.announce(getTagAddedAnnouncement(tag, itemIds.length));
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
				this.tagSearcher.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED'), 'assertive');
			});
		}
		onDeAttachTagToTask(baseEvent) {
			const {
				tag,
				lifecycleId
			} = baseEvent.getData();
			const targetItems = this.tagGroupActions.getTargetItems(lifecycleId);
			if (targetItems.length === 0) {
				return;
			}
			const itemIds = [];
			targetItems.forEach(targetItem => {
				this.pullItem.addIdToSkipUpdating(targetItem.getId());
				itemIds.push(targetItem.getId());
			});
			this.requestSender.removeTaskTags({
				itemIds: itemIds,
				tag: tag
			}).then(() => {
				targetItems.forEach(targetItem => {
					const currentTags = targetItem.getTags().getValue();
					const tagIndex = currentTags.indexOf(tag);
					if (tagIndex !== -1) {
						currentTags.splice(tagIndex, 1);
					}
					targetItem.setTags(currentTags);
				});
				this.tagSearcher.announce(getTagRemovedAnnouncement(tag, itemIds.length));
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
				this.tagSearcher.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED'), 'assertive');
			});
		}
		onHideTagDialog(baseEvent) {
			const {
				focusWasInsideDialog,
				lifecycleId
			} = baseEvent.getData();

			// only the operation the panel currently belongs to closes it: a late close of an already
			// replaced dialog leaves the current one alone
			const groupAction = this.tagGroupActions.findCurrent(lifecycleId);
			if (!groupAction || this.tagSearcher.isEpicDialogShown()) {
				return;
			}
			this.destroyActionPanel(focusWasInsideDialog);
			groupAction.entity.deactivateGroupMode();
		}
		showEpicSearcher(entity, item, bindButton) {
			const lifecycleId = this.actionPanelDialogLifecycle.beginLifecycle(this.tagSearcher, 'epic', this.actionPanel);

			// the group action belongs to the selection its dialog was opened on: a response outliving that
			// dialog still reaches those tasks, a response of an already replaced dialog reaches none
			this.epicGroupActions.register(lifecycleId, {
				entity,
				items: Array.from(entity.getGroupModeItems().values())
			});
			this.tagSearcher.showEpicDialog(item, bindButton, lifecycleId);
		}
		onUpdateItemEpic(baseEvent) {
			const eventData = baseEvent.getData();
			const epic = eventData.epic;
			const targetItems = this.epicGroupActions.getTargetItems(eventData.lifecycleId);
			if (targetItems.length === 0) {
				return;
			}
			return updateItemEpics({
				epic,
				targetItems,
				groupId: this.groupId,
				requestSender: this.requestSender,
				pullItem: this.pullItem,
				itemEpicUpdateRequestIds: this.itemEpicUpdateRequestIds,
				onSuccess: () => {
					this.tagSearcher.announce(epic ? getEpicSetAnnouncement(epic.name, targetItems.length) : getEpicClearedAnnouncement(targetItems.length));
				},
				onError: () => {
					this.tagSearcher.announce(main_core.Loc.getMessage('TASKS_SCRUM_A11Y_EPIC_UPDATE_FAILED'), 'assertive');
				}
			});
		}
		onHideEpicDialog(baseEvent) {
			const {
				focusWasInsideDialog,
				lifecycleId
			} = baseEvent.getData();

			// only the operation the panel currently belongs to closes it: a late close of an already
			// replaced dialog leaves the current one alone
			const groupAction = this.epicGroupActions.findCurrent(lifecycleId);
			if (!groupAction) {
				return;
			}
			this.destroyActionPanel(focusWasInsideDialog);
			groupAction.entity.deactivateGroupMode();
		}
		removeGroupItems(entity) {
			const itemIds = [];
			entity.getGroupModeItems().forEach(groupModeItem => {
				itemIds.push(groupModeItem.getId());
				this.pullItem.addIdToSkipRemoving(groupModeItem.getId());
			});
			return this.requestSender.removeItems({
				itemIds
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		startBacklogDecomposition(entity, parentItem) {
			this.decomposition = new Decomposition({
				parentItem: parentItem
			});
			if (!parentItem.isLinkedTask()) {
				this.itemDesigner.getRandomColorForItemBorder().then(randomColor => {
					parentItem.setBorderColor(randomColor);
				});
			}
			this.showInput(entity, parentItem.getNode());
		}
		startSprintDecomposition(entity, parentItem) {
			this.decomposition = new Decomposition({
				parentItem: parentItem
			});
			parentItem.activateDecompositionMode();
			const renderInputAfterSubTasks = subTasks => {
				if (!subTasks.isShown()) {
					entity.appendNodeAfterItem(subTasks.render(), parentItem.getNode());
				}
				parentItem.showSubTasks();
				this.showInput(entity, subTasks.getNode());
			};
			if (parentItem.isParentTask()) {
				const subTasks = parentItem.getSubTasks();
				if (subTasks.isEmpty()) {
					this.requestSender.getSubTaskItems({
						entityId: entity.getId(),
						taskId: parentItem.getSourceId()
					}).then(response => {
						response.data.forEach(itemParams => {
							const subTaskItem = Item.buildItem(itemParams);
							entity.setItem(subTaskItem);
							subTasks.addTask(subTaskItem);
						});
						renderInputAfterSubTasks(subTasks);
					}).catch(response => {
						this.requestSender.showErrorAlert(response);
					});
				} else {
					renderInputAfterSubTasks(subTasks);
				}
			} else {
				this.showInput(entity, parentItem.getNode());
			}
		}
	}

	class CompleteSprintButton extends main_core_events.EventEmitter {
		constructor(params) {
			super();
			this.canCompleteSprint = params.canCompleteSprint;
			this.node = null;
			this.setEventNamespace('BX.Tasks.Scrum.ActiveSprintButton');
		}
		render() {
			if (this.node) {
				return this.node;
			}
			const completeBtn = this.createButton();
			if (!this.canCompleteSprint) {
				completeBtn.setDisabled();
			}
			this.node = completeBtn.render();
			this.node.dataset.role = 'complete-sprint';
			this.node.dataset.testid = 'tasks-scrum-active-sprint-complete-btn';
			return this.node;
		}
		createButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_SCRUM_ACTIONS_COMPLETE_SPRINT'),
				collapsedIcon: ui_buttons.ButtonIcon.CHECK,
				color: ui_buttons.ButtonColor.PRIMARY,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				round: true,
				noCaps: true,
				onclick: () => {
					this.onCompleteSprintClick();
				}
			});
		}
		onCompleteSprintClick() {
			if (this.canCompleteSprint) {
				this.emit('completeSprint', this.node);
			}
		}
	}

	class RobotButton extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.sidePanel = params.sidePanel;
			this.isTaskLimitsExceeded = params.isTaskLimitsExceeded;
			this.canUseAutomation = params.canUseAutomation;
			this.isAutomationEnabled = params.isAutomationEnabled;
			this.groupId = params.groupId;
			this.setEventNamespace('BX.Tasks.Scrum.RobotButton');
		}
		render() {
			this.node = this.createButton().render();
			return this.node;
		}
		createButton() {
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_SCRUM_ROBOTS_BUTTON'),
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				noCaps: true,
				round: true,
				dependOnTheme: true,
				onclick: () => {
					this.onClick();
				}
			});
			if (this.isShowLimitSidePanel()) {
				button.setIcon(ui_buttons.ButtonIcon.LOCK);
			} else {
				button.setIcon(ui_buttons.ButtonIcon.ROBOTS);
			}
			return button;
		}
		onClick() {
			if (this.isShowLimitSidePanel()) {
				const sliderCode = this.isAutomationEnabled ? 'limit_tasks_robots' : 'limit_crm_rules_off';
				BX.Runtime.loadExtension('ui.info-helper').then(({
					FeaturePromotersRegistry
				}) => {
					if (FeaturePromotersRegistry) {
						FeaturePromotersRegistry.getPromoter({
							code: sliderCode,
							bindElement: this.node
						}).show();
					} else {
						BX.UI.InfoHelper.show(sliderCode, {
							isLimit: true,
							limitAnalyticsLabels: {
								module: 'tasks',
								source: 'scrumActiveSprint'
							}
						});
					}
				});
			} else {
				const url = '/bitrix/components/bitrix/tasks.automation/slider.php?site_id=' + main_core.Loc.getMessage('SITE_ID') + '&project_id=' + this.groupId;
				this.sidePanel.openSidePanel(url, {
					customLeftBoundary: 0,
					cacheable: false,
					loader: 'bizproc:automation-loader'
				});
			}
		}
		isShowLimitSidePanel() {
			return !this.isAutomationEnabled || this.isTaskLimitsExceeded || !this.canUseAutomation;
		}
	}

	class ActiveSprint extends View {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.ActiveSprint');
			this.setParams(params);
			if (this.existActiveSprint()) {
				this.bindHandlers();
			}
			this.sidePanel = new SidePanel();
		}
		renderSprintStatsTo(container) {
			super.renderSprintStatsTo(container);

			// todo ger data for sprint from server
			if (this.sprint) {
				this.stats = StatsBuilder.build(this.sprint);
				this.stats.setKanbanStyle();
				main_core.Dom.append(this.stats.render(), container);
			}
		}
		renderRightElementsTo(container) {
			super.renderRightElementsTo(container);
			if (!this.existActiveSprint()) {
				return;
			}
			if (this.canCompleteSprint)
				// todo change to can robot access
				{
					const robotButton = new RobotButton({
						sidePanel: this.sidePanel,
						groupId: this.getCurrentGroupId(),
						isTaskLimitsExceeded: this.isTaskLimitsExceeded(),
						canUseAutomation: this.isCanUseAutomation(),
						isAutomationEnabled: this.checkIsAutomationEnabled()
					});
					main_core.Dom.append(robotButton.render(), container);
				}
			const completeSprintButton = new CompleteSprintButton({
				canCompleteSprint: this.canCompleteSprint
			});
			completeSprintButton.subscribe('completeSprint', this.onCompleteSprint.bind(this));
			main_core.Dom.append(completeSprintButton.render(), container);
		}
		setParams(params) {
			this.activeSprintId = parseInt(params.activeSprintId, 10);
			this.setTaskLimitsExceeded(params.taskLimitExceeded);
			this.setCanUseAutomation(params.canUseAutomation);
			this.setIsAutomationEnabled(params.isAutomationEnabled);
			this.views = params.views;
			this.canCompleteSprint = params.canCompleteSprint === 'Y';
		}
		setTaskLimitsExceeded(limitExceeded) {
			this.limitExceeded = limitExceeded === 'Y';
		}
		isTaskLimitsExceeded() {
			return this.limitExceeded;
		}
		setCanUseAutomation(canUseAutomation) {
			this.canUseAutomation = canUseAutomation === 'Y';
		}
		isCanUseAutomation() {
			return this.canUseAutomation;
		}
		setIsAutomationEnabled(isAutomationEnabled) {
			this.isAutomationEnabled = isAutomationEnabled === 'Y';
		}
		checkIsAutomationEnabled() {
			return this.isAutomationEnabled;
		}
		existActiveSprint() {
			return this.activeSprintId > 0;
		}
		bindHandlers() {
			// eslint-disable-next-line
			const kanbanManager = BX.Tasks.Scrum.Kanban;
			if (kanbanManager) {
				this.bindKanbanHandlers(kanbanManager.getKanban());
				kanbanManager.getKanbansGroupedByParentTasks().forEach(kanban => {
					this.bindKanbanHandlers(kanban);
				});
			}
		}
		bindKanbanHandlers(kanban) {
			main_core_events.EventEmitter.subscribe(kanban, 'Kanban.Grid:onItemMoved', event => {
				const [kanbanItem, targetColumn, beforeItem] = event.getCompatData();
				this.onItemMoved(kanbanItem, targetColumn, beforeItem);
			});
		}
		onCompleteSprint(baseEvent) {
			const sprintSidePanel = new SprintSidePanel({
				groupId: this.groupId,
				sidePanel: this.sidePanel,
				views: this.views
			});
			sprintSidePanel.showCompletionForm(baseEvent.getData());
			sprintSidePanel.subscribe('showTask', innerBaseEvent => {
				const path = BX.Uri.addParam(this.getPathToTask().replace('#task_id#', innerBaseEvent.getData()), {
					ta_sec: 'scrum',
					ta_sub: 'kanban',
					ta_el: 'title_click'
				});
				this.sidePanel.openSidePanelByUrl(path);
			});
		}

		/**
		 * Hook on item moved.
		 * @param {BX.Tasks.Kanban.Item} kanbanItem
		 * @param {BX.Tasks.Kanban.Column} targetColumn
		 * @param {BX.Tasks.Kanban.Item} [beforeItem]
		 * @returns {void}
		 */
		onItemMoved(kanbanItem, targetColumn, beforeItem) {
			// todo update stats
			//this.stats.setSprintData(this.sprint);
		}
	}

	class BurnDownButton extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.BurnDownButton');
		}
		render() {
			const burnDownButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_SCRUM_ACTIVE_SPRINT_BUTTON'),
				color: ui_buttons.ButtonColor.PRIMARY,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				round: true,
				noCaps: true,
				dataset: {
					testid: 'tasks-scrum-completed-sprint-burn-down-btn'
				},
				onclick: () => {
					this.onClick();
				}
			});
			const container = burnDownButton.render();
			let iconNode = null;
			const observer = new MutationObserver(() => {
				const isCollapsed = main_core.Dom.hasClass(container, ui_buttons.ButtonStyle.COLLAPSED);
				if (isCollapsed === Boolean(iconNode)) {
					return;
				}
				observer.disconnect();
				if (isCollapsed) {
					burnDownButton.setIcon(ui_iconSet_api_core.Main.GRAPHS_DIAGRAM);
					iconNode = container.firstElementChild;
				} else {
					main_core.Dom.remove(iconNode);
					iconNode = null;
					burnDownButton.setIcon(null);
				}
				observer.observe(container, {
					attributes: true,
					attributeFilter: ['class']
				});
			});
			observer.observe(container, {
				attributes: true,
				attributeFilter: ['class']
			});
			return container;
		}
		onClick() {
			this.emit('click');
		}
	}

	class CompletedSprint extends View {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.CompletedSprint');
			this.setParams(params);
			this.bindHandlers();
		}
		renderRightElementsTo(container) {
			super.renderRightElementsTo(container);
			if (this.completedSprint === null) {
				return;
			}
			const burnDownButton = new BurnDownButton();
			burnDownButton.subscribe('click', this.onShowSprintBurnDownChart.bind(this));
			main_core.Dom.append(burnDownButton.render(), container);
		}
		setParams(params) {
			if (main_core.Type.isArray(params.completedSprint)) {
				this.completedSprint = null;
			} else {
				this.completedSprint = new Sprint(params.completedSprint);
			}
			this.sidePanel = new SidePanel();
			this.sprints = new Map();
			params.sprints.forEach(sprintData => {
				const sprint = Sprint.buildSprint(sprintData);
				this.sprints.set(sprint.getId(), sprint);
			});
			this.views = params.views;
			this.pathToBurnDown = params.pathToBurnDown;
		}
		bindHandlers() {
			main_core_events.EventEmitter.subscribe('onTasksGroupSelectorChange', this.onSprintSelectorChange.bind(this));
		}
		onSprintSelectorChange(event) {
			const [currentSprint] = event.getCompatData();
			this.completedSprint = this.findSprintBySprintId(currentSprint.sprintId);
		}
		onShowSprintBurnDownChart(baseEvent) {
			const sprintSidePanel = new SprintSidePanel({
				groupId: this.groupId,
				sidePanel: this.sidePanel,
				views: this.views,
				pathToBurnDown: this.pathToBurnDown
			});
			sprintSidePanel.showBurnDownChart(this.completedSprint);
		}
		findSprintBySprintId(sprintId) {
			return [...this.sprints.values()].find(sprint => sprint.getId() === parseInt(sprintId, 10));
		}
	}

	class Entry {
		constructor(params) {
			this.setParams(params);
			this.buildView(params);
			main_core_events.EventEmitter.emit('Tasks.Scrum.Entry:onInit', {
				id: params.groupId
			});
		}
		setParams(params) {
			this.setViewName(params.viewName);
			Culture.getInstance().setData(params.culture);
		}
		setViewName(viewName) {
			const availableViews = new Set(['plan', 'activeSprint', 'completedSprint']);
			if (!availableViews.has(viewName)) {
				throw Error('Invalid value to activeView parameter');
			}
			this.viewName = viewName;
		}
		getViewName() {
			return this.viewName;
		}
		setView(view) {
			if (view instanceof View) {
				this.view = view;
			} else {
				this.view = null;
			}
		}
		getView() {
			return this.view;
		}
		buildView(params) {
			const viewName = this.getViewName();
			if (viewName === 'plan') {
				this.setView(new Plan(params));
			} else if (viewName === 'activeSprint') {
				this.setView(new ActiveSprint(params));
			} else if (viewName === 'completedSprint') {
				this.setView(new CompletedSprint(params));
			}
		}
		renderTo(container) {
			const view = this.getView();
			if (view instanceof View) {
				this.getView().renderTo(container);
			}
		}
		renderTabsTo(container) {
			const view = this.getView();
			if (view instanceof View) {
				this.getView().renderTabsTo(container);
			}
		}
		renderSprintStatsTo(container) {
			const view = this.getView();
			if (view instanceof View) {
				this.getView().renderSprintStatsTo(container);
			}
		}
		renderRightElementsTo(container) {
			const view = this.getView();
			if (view instanceof View) {
				this.getView().renderRightElementsTo(container);
			}
		}
		setDisplayPriority(menuItem, value) {
			if (!main_core.Dom.hasClass(menuItem, 'menu-popup-item-accept')) {
				this.refreshIcons(menuItem);
				const view = this.getView();
				if (view instanceof View) {
					this.getView().setDisplayPriority(value);
				}
			}
		}
		refreshIcons(item) {
			item.parentElement.childNodes.forEach(element => {
				main_core.Dom.removeClass(element, 'menu-popup-item-accept');
			});
			main_core.Dom.addClass(item, 'menu-popup-item-accept');
		}
		changeShortView(isShortView) {
			const view = this.getView();
			if (view instanceof View) {
				this.getView().changeShortView(isShortView);
			}
		}
	}

	exports.Entry = Entry;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX.UI.Dialogs, BX.UI, BX, BX.Main, BX.UI.Analytics, BX.UI, BX.UI.ShortView, BX.Disk, BX.UI.Accessibility, BX, BX.UI.EntitySelector, BX.UI, BX.UI.DragAndDrop, BX, BX.UI.IconSet);
//# sourceMappingURL=script.js.map
