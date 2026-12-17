/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, ui_buttons, ui_counterpanel, tasks_viewed, ui_analytics, ui_system_dialog, ui_a11y) {
	'use strict';

	class Filter {
		constructor(options) {
			this.filterId = options.filterId;
			this.filterManager = BX.Main.filterManager.getById(this.filterId);
			this.bindEvents();
			this.updateFields();
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.onFilterApply.bind(this));
		}
		onFilterApply() {
			this.updateFields();
		}
		updateFields() {
			this.fields = this.filterManager.getFilterFieldsValues();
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
			const name = field.filterField;
			const value = field.filterValue;
			if (!this.isFilteredByFieldValue(name, value)) {
				this.filterManager.getApi().extendFilter({
					[name]: value
				}, false, {
					COUNTER_TYPE: 'TASKS_COUNTER_TYPE_' + value
				});
				return;
			}
			this.filterManager.getFilterFields().forEach(field => {
				if (field.getAttribute('data-name') === name) {
					this.filterManager.getFields().deleteField(field);
				}
			});
			this.filterManager.getSearch().apply();
		}
		getFilter() {
			return this.filterManager;
		}
	}

	function resolveValue(source, payload) {
		const groupBlock = payload[source.GROUP];
		if (!main_core.Type.isObjectLike(groupBlock)) {
			return payload.countersComplete === true ? 0 : null;
		}
		const roleBlock = groupBlock[source.ROLE];
		const value = main_core.Type.isObjectLike(roleBlock) ? roleBlock[source.KEY] : undefined;
		return main_core.Type.isNumber(value) ? value : null;
	}
	function resolvePullValues(counters, payload) {
		return Object.entries(counters).reduce((values, [code, counter]) => {
			const source = counter.PULL_SOURCE;
			if (!source) {
				return values;
			}
			const value = resolveValue(source, payload);
			return value === null ? values : {
				...values,
				[code]: value
			};
		}, {});
	}
	function hasUnresolvedValues(counters, values) {
		return Object.entries(counters).some(([code, counter]) => {
			return Boolean(counter.PULL_SOURCE) && !Object.hasOwn(values, code);
		});
	}

	class Counters extends ui_counterpanel.CounterPanel {
		static READ_ALL_ID = 'read_all';
		static COLOR_GRAY = 'GRAY';
		static COLOR_THEME = 'THEME';
		static COLOR_SUCCESS = 'SUCCESS';
		#readAllDialog = null;
		#isReadingAll = false;
		static get counterTypes() {
			return {
				my: ['expired', 'my_expired', 'originator_expired', 'accomplices_expired', 'auditor_expired', 'new_comments', 'my_new_comments', 'originator_new_comments', 'accomplices_new_comments', 'auditor_new_comments', 'projects_total_expired', 'projects_total_comments', 'sonet_total_expired', 'sonet_total_comments', 'groups_total_expired', 'groups_total_comments', 'scrum_total_comments', 'flow_total_expired', 'flow_total_comments'],
				other: ['project_expired', 'project_comments', 'projects_foreign_expired', 'projects_foreign_comments', 'groups_foreign_expired', 'groups_foreign_comments', 'sonet_foreign_expired', 'sonet_foreign_comments', 'scrum_foreign_comments'],
				additional: ['muted_new_comments'],
				expired: ['expired', 'my_expired', 'originator_expired', 'accomplices_expired', 'auditor_expired', 'project_expired', 'projects_total_expired', 'projects_foreign_expired', 'groups_total_expired', 'groups_foreign_expired', 'sonet_total_expired', 'sonet_foreign_expired', 'flow_total_expired'],
				comment: ['new_comments', 'my_new_comments', 'originator_new_comments', 'accomplices_new_comments', 'auditor_new_comments', 'muted_new_comments', 'project_comments', 'projects_total_comments', 'projects_foreign_comments', 'groups_total_comments', 'groups_foreign_comments', 'sonet_total_comments', 'sonet_foreign_comments', 'scrum_total_comments', 'scrum_foreign_comments', 'flow_total_comments', 'new_comments_total'],
				project: ['project_expired', 'projects_total_expired', 'projects_foreign_expired', 'groups_total_expired', 'groups_foreign_expired', 'sonet_total_expired', 'sonet_foreign_expired', 'project_comments', 'projects_total_comments', 'projects_foreign_comments', 'groups_total_comments', 'groups_foreign_comments', 'sonet_total_comments', 'sonet_foreign_comments'],
				scrum: ['scrum_total_comments', 'scrum_foreign_comments']
			};
		}
		static timeoutTTL = 5000;
		#filterId;
		#isUpdateThrottled = false;
		#needUpdate = false;
		#lastRequestId = 0;
		#appliedRequestId = 0;
		#pendingCounterSync = false;
		#pendingCounterSyncTimeout = null;
		#pushRevision = 0;
		#awaitingRoleResponse = false;
		#deferredPayload = null;
		#isRoleRequestFailed = false;
		#isStale = false;
		constructor(options) {
			super({
				target: options.renderTo,
				items: [],
				multiselect: true,
				title: main_core.Loc.getMessage('TASKS_COUNTER_MY')
			});
			this.userId = options.userId;
			this.targetUserId = options.targetUserId;
			this.groupId = options.groupId;
			this.counters = options.counters;
			this.initialCounterTypes = options.counterTypes;
			this.role = options.role;
			this.signedParameters = options.signedParameters;
			this.#filterId = options.filterId;
			this.tasksChatUri = options.tasksChatUri;
			this.viewState = options.viewState || 'list';
			this.chatButton = null;
			this.setData(this.counters);
			this.initPull();
			this.elements = this.getCounterItems(this.counters);
			this.setItems(this.elements);
		}
		isMyTaskList() {
			return this.userId === this.targetUserId;
		}
		isUserTaskList() {
			return Object.keys(this.otherCounters).length === 0;
		}
		isProjectsTaskList() {
			return this.groupId > 0;
		}
		isProjectList() {
			return !this.isUserTaskList() && !this.isProjectsTaskList();
		}
		initPull() {
			BX.PULL.subscribe({
				moduleId: 'tasks',
				callback: data => this.processPullEvent(data)
			});
			BX.PULL.subscribe({
				moduleId: 'im',
				callback: data => this.processImPullEvent(data)
			});
			main_core.Event.bind(document, 'visibilitychange', () => this.#onVisibilityChange());
			this.extendWatch();
		}
		#onVisibilityChange() {
			if (document.hidden || !this.#isStale) {
				return;
			}
			this.#isStale = false;
			this.updateCountersData();
		}
		extendWatch() {
			if (this.isProjectsTaskList() || this.isProjectList()) {
				let tagId = 'TASKS_PROJECTS';
				if (this.isProjectsTaskList()) {
					tagId = `TASKS_PROJECTS_${this.groupId}`;
				}
				BX.PULL.extendWatch(tagId, true);
				setTimeout(() => this.extendWatch(), 29 * 60 * 1000);
			}
		}
		processPullEvent(data) {
			const eventHandlers = {
				user_counter: this.onUserCounter.bind(this),
				project_counter: this.onProjectCounter.bind(this),
				comment_read_all: this.onCommentReadAll.bind(this)
			};
			const has = Object.prototype.hasOwnProperty;
			const {
				command,
				params
			} = data;
			if (has.call(eventHandlers, command)) {
				const method = eventHandlers[command];
				if (method) {
					method.apply(this, [params]);
				}
			}
		}
		processImPullEvent(data) {
			const {
				command,
				params
			} = data;
			if (command !== 'readAllChatsByRecentSection' || params?.recentSection !== 'tasksTask') {
				return;
			}
			const isGlobalTaskChatScope = params?.parentChatId === 0 || params?.parentChatId === null;
			if (isGlobalTaskChatScope) {
				this.updateChatButtonCounter(0);
			}
			this.scheduleCounterSync();
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe('BX.UI.CounterPanel.Item:activate', this.#onActivateItem.bind(this));
			main_core_events.EventEmitter.subscribe('BX.UI.CounterPanel.Item:deactivate', this.#onDeactivateItem.bind(this));
			main_core_events.EventEmitter.subscribe('BX.UI.CounterPanel.Item:click', this.#readAll.bind(this));
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.onFilterApply.bind(this));
			main_core.Event.bind(window, 'resize', main_core.Runtime.throttle(() => {
				if (this.#isBigScreen()) {
					this.getItemById(Counters.READ_ALL_ID)?.expand();
				} else {
					this.getItemById(Counters.READ_ALL_ID)?.collapse();
				}
			}, 10, this));
		}
		#readAll(event) {
			const item = event.getData().item;
			if (item.getId() !== Counters.READ_ALL_ID || item.isLocked() || this.#readAllDialog || this.#isReadingAll) {
				return;
			}
			const confirmButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_COUNTER_READ_ALL'),
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				onclick: () => {
					if (this.#isReadingAll) {
						return;
					}
					this.#isReadingAll = true;
					dialog.hide();
					item.lock();
					let reading = null;
					try {
						if (this.isUserTaskList() || this.isProjectsTaskList() && this.role !== 'view_all') {
							reading = this.readAllByRole();
						} else if (this.myCounters.scrum_total_comments || this.otherCounters.scrum_foreign_comments) {
							reading = this.readAllForScrum();
						} else {
							reading = this.readAllForProjects();
						}
					} catch (error) {
						this.#isReadingAll = false;
						item.unLock();
						throw error;
					}
					const releaseReading = () => {
						this.#isReadingAll = false;
					};
					reading.then(releaseReading).catch(releaseReading);
				}
			});
			let focusTrap = null;
			const content = main_core.Tag.render`<div>${main_core.Loc.getMessage('TASKS_COUNTER_READ_ALL_CONFIRM_MESSAGE')}</div>`;
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('TASKS_COUNTER_READ_ALL_CONFIRM_TITLE'),
				content,
				centerButtons: [confirmButton, new ui_buttons.Button({
					text: main_core.Loc.getMessage('UI_BUTTONS_CANCEL_BTN_TEXT'),
					style: ui_buttons.AirButtonStyle.PLAIN,
					size: ui_buttons.ButtonSize.LARGE,
					useAirDesign: true,
					onclick: () => dialog.hide()
				})],
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				events: {
					onAfterShow: () => {
						const dialogNode = content.closest('.ui-system-dialog');
						main_core.Dom.attr(dialogNode, {
							role: 'dialog',
							'aria-modal': 'true',
							'aria-label': main_core.Loc.getMessage('TASKS_COUNTER_READ_ALL_CONFIRM_ARIA_TITLE')
						});
						main_core.Dom.attr(dialogNode.querySelector('.ui-system-dialog__header-close-btn'), 'aria-label', main_core.Loc.getMessage('UI_BUTTONS_CLOSE_BTN_TEXT'));
						focusTrap = new ui_a11y.FocusTrap(dialogNode, {
							initialFocus: () => confirmButton.getContainer(),
							restoreFocus: () => item.getContainer()
						});
						focusTrap.activate();
					},
					onHide: () => {
						if (this.#readAllDialog !== dialog) {
							focusTrap?.setRestoreFocus(false);
						}
						focusTrap?.destroy();
						if (this.#readAllDialog === dialog) {
							this.#readAllDialog = null;
							if (!focusTrap) {
								item.getContainer().focus();
							}
						}
					}
				}
			});
			this.#readAllDialog = dialog;
			dialog.show();
		}
		#isBigScreen() {
			return window.innerWidth > 1520;
		}
		#onActivateItem(event) {
			const item = event.getData();

			// Read all is an action and not a filter, so it has nothing to toggle and no state to show. The
			// collapsed panel serves its hidden items from a popup and activates whatever is picked there
			// (ui.counterpanel), so the activation is undone here: otherwise the chip stays highlighted once
			// the panel expands again, and the popup shows it as selected.
			if (item.id === Counters.READ_ALL_ID) {
				item.deactivate();
				return;
			}
			const itemId = item.id;
			let count = null;
			Object.values(this.elements).forEach(element => {
				if (element.id === itemId) {
					count = element;
				}
			});
			this.#activateLinkedMenuItem(item);
			this.filter.toggleByField(count);
			this.#sendAnalyticsEvent(item);
			main_core_events.EventEmitter.emit('Tasks.Toolbar:onItem', {
				counter: count
			});
			main_core_events.EventEmitter.emit('BX.Tasks.Counters:active', count);
		}
		#activateLinkedMenuItem(item) {
			const items = this.getItems();
			Object.values(items).forEach(element => {
				if (element.id !== item.id) {
					element.deactivate(false);
				}
			});
			if (item.hasParentId()) {
				this.getItemById(item.parentId).activate(false);
			}
		}
		#onDeactivateItem(event) {
			const item = event.getData();
			if (item.id === Counters.READ_ALL_ID) {
				return;
			}
			let itemId = item.id;
			let count = null;
			if (item.parent) {
				item.getItems().forEach(childItemId => {
					const childItem = this.getItemById(childItemId);
					if (childItem.isActive) {
						itemId = childItem.id;
					}
				});
			}
			Object.values(this.elements).forEach(element => {
				if (element.id === itemId) {
					count = element;
				}
			});
			this.#deactivateLinkedMenuItem(item);
			this.filter.toggleByField(count);
			main_core_events.EventEmitter.emit('Tasks.Toolbar:onItem', {
				counter: count
			});
			main_core_events.EventEmitter.emit('BX.Tasks.Counters:unActive', count);
		}
		#deactivateLinkedMenuItem(item) {
			if (item.hasParentId()) {
				const parentItem = this.getItemById(item.parentId);
				parentItem.deactivate(false);
				return;
			}
			if (item.parent) {
				item.getItems().forEach(childItemId => {
					const childItem = this.getItemById(childItemId);
					if (childItem.isActive) {
						childItem.deactivate(false);
					}
				});
			}
		}
		#getColorByValue(value, color) {
			return Number(value) === 0 ? Counters.COLOR_GRAY : color.toUpperCase();
		}
		onFilterApply() {
			if (this.isRoleChanged()) {
				this.getItems().forEach(item => item.deactivate(false));
				this.updateRole();
				this.#awaitingRoleResponse = true;
				this.#isRoleRequestFailed = false;
				this.updateCountersData();
			} else {
				Object.values(this.elements).forEach(element => {
					const item = this.getItemById(element.id);
					const isFiltered = this.filter.isFilteredByFieldValue(element.filterField, element.filterValue);
					if (!isFiltered) {
						item.deactivate(false);
					}
				});
				this.#markCounters();
			}
		}
		updateCountersData() {
			if (document.hidden) {
				this.#isStale = true;
				return;
			}
			if (this.#isUpdateThrottled) {
				this.#needUpdate = true;
				return;
			}
			this.#isUpdateThrottled = true;
			this.#needUpdate = false;
			this.#lastRequestId++;
			const request = {
				id: this.#lastRequestId,
				role: this.role,
				revision: this.#pushRevision,
				isRoleRequest: this.#awaitingRoleResponse
			};
			main_core.ajax.runComponentAction('bitrix:tasks.interface.counters', 'getCounters', {
				mode: 'class',
				data: {
					groupId: this.groupId,
					role: this.role,
					counters: this.initialCounterTypes
				},
				signedParameters: this.signedParameters
			}).then(response => {
				if (!this.#isResponseActual(request)) {
					return;
				}

				// Once a response of the role is applied, later ones of the same role are checked against pushes.
				if (request.isRoleRequest && this.#awaitingRoleResponse) {
					this.#applyRoleResponse(response.data, request.id);
				} else {
					this.#applyCountersResponse(response.data, request);
				}
			}).catch(error => {
				// The pull sources still belong to the previous role: ask for the role again on a push.
				if (request.isRoleRequest && this.#awaitingRoleResponse && this.#isResponseActual(request)) {
					if (this.#deferredPayload) {
						this.updateCountersData();
					} else {
						this.#isRoleRequestFailed = true;
					}
				}
				console.error(error);
			});
			setTimeout(() => {
				this.#isUpdateThrottled = false;
				if (this.#needUpdate) {
					this.updateCountersData();
				}
			}, Counters.timeoutTTL);
		}

		// A response is outdated once the role has changed or a later request has already been applied.
		#isResponseActual(request) {
			return request.role === this.role && request.id > this.#appliedRequestId;
		}
		#applyRoleResponse(counters, requestId) {
			this.#appliedRequestId = requestId;
			this.#awaitingRoleResponse = false;
			this.#isRoleRequestFailed = false;
			this.rerender(counters);
			const deferred = this.#deferredPayload;
			this.#deferredPayload = null;
			// A push that came after the request was sent may be newer than the values the response has read.
			if (deferred && deferred.lastRequestId >= requestId) {
				this.#applyUserCounterPayload(deferred.data);
			}
		}
		#applyCountersResponse(counters, request) {
			if (this.#awaitingRoleResponse) {
				return;
			}
			this.#appliedRequestId = request.id;
			if (request.revision === this.#pushRevision) {
				this.rerender(counters);
				return;
			}
			this.counters = Object.fromEntries(Object.entries(this.counters).map(([code, counter]) => {
				const hasPullSource = Object.hasOwn(counters[code] ?? {}, 'PULL_SOURCE');
				return [code, hasPullSource ? {
					...counter,
					PULL_SOURCE: counters[code].PULL_SOURCE
				} : counter];
			}));
		}
		isRoleChanged() {
			return this.role !== (this.filter.isFilteredByField('ROLEID') ? this.filter.fields.ROLEID : 'view_all');
		}
		updateRole() {
			this.role = this.filter.isFilteredByField('ROLEID') ? this.filter.fields.ROLEID : 'view_all';
		}
		onCommentReadAll(data) {
			if (this.userId !== Number(data.USER_ID)) {
				return;
			}
			const taskIds = Array.isArray(data.TASK_IDS) ? data.TASK_IDS : [];
			const readsTaskSubset = Number(data.TASK_ID) > 0 || taskIds.length > 0;
			const matchesGroup = this.groupId === Number(data.GROUP_ID ?? 0);
			const readsAllRoles = data.ROLE === null;
			if (matchesGroup && readsAllRoles && !readsTaskSubset) {
				this.updateChatButtonCounter(0);
			}
			this.scheduleCounterSync();
		}
		scheduleCounterSync() {
			if (this.#pendingCounterSync) {
				return;
			}
			this.#pendingCounterSync = true;
			this.#pendingCounterSyncTimeout = setTimeout(() => {
				this.#pendingCounterSync = false;
				this.#pendingCounterSyncTimeout = null;
				this.updateCountersData();
			}, Counters.timeoutTTL);
		}
		onUserCounter(data) {
			const matchesUser = this.userId === Number(data.userId);
			const matchesGroup = Object.hasOwn(data, this.groupId);
			if (this.#pendingCounterSync && matchesUser && matchesGroup) {
				this.#pendingCounterSync = false;
				clearTimeout(this.#pendingCounterSyncTimeout);
				this.#pendingCounterSyncTimeout = null;
				const isRequested = this.isMyTaskList() && this.#applyUserCounterPayload(data);
				if (!isRequested) {
					this.updateCountersData();
				}
				return;
			}
			if (!this.isMyTaskList()) {
				this.updateCountersData();
				return;
			}
			if (matchesUser) {
				this.#applyUserCounterPayload(data);
			}
		}

		/**
		 * @returns {boolean} whether a reconciling request was made
		 */
		#applyUserCounterPayload(data) {
			if (this.#awaitingRoleResponse) {
				// The pull sources of the new role are unknown until the response: keep the latest push for it.
				this.#deferredPayload = {
					data,
					lastRequestId: this.#lastRequestId
				};
				if (!this.#isRoleRequestFailed) {
					return false;
				}
				this.#isRoleRequestFailed = false;
				this.updateCountersData();
				return true;
			}
			const values = resolvePullValues(this.counters, data);
			// A truncated snapshot omits zeroed blocks, so a missing value may be stale rather than unchanged.
			// A pending read-all sync reconciles it anyway.
			const shouldReconcile = !this.#pendingCounterSync && data.countersComplete !== true && hasUnresolvedValues(this.counters, values);
			if (Object.keys(values).length > 0) {
				const merged = Object.fromEntries(Object.entries(this.counters).map(([code, counter]) => {
					return [code, Object.hasOwn(values, code) ? {
						...counter,
						VALUE: values[code]
					} : counter];
				}));
				this.rerender(merged);
				this.#pushRevision++;
			}
			if (shouldReconcile) {
				this.updateCountersData();
			}
			return shouldReconcile;
		}
		onProjectCounter(data) {
			if (this.isUserTaskList() || data.USER_COUNTER_SENT === true) {
				return;
			}
			if (this.isProjectsTaskList() && Number(data.GROUP_ID) !== Number(this.groupId)) {
				return;
			}
			this.updateCountersData();
		}
		getCounterItems(counters) {
			let items = [];
			let parentTotal = 0;
			const parentItemId = 'tasks_more';
			let hasOther = false;
			const availableTypes = new Set([...Counters.counterTypes.my, ...Counters.counterTypes.other]);
			items = [];
			Object.entries(counters).forEach(([type, data]) => {
				if (!availableTypes.has(type)) {
					return;
				}
				if (Counters.counterTypes.other.includes(type)) {
					hasOther = true;
					parentTotal += Number(data.VALUE);
					items.push({
						id: type,
						title: this.getCounterNameByType(type),
						value: {
							value: Number(data.VALUE),
							order: -1
						},
						parentId: parentItemId,
						color: this.#getColorByValue(Number(data.VALUE), data.STYLE),
						filterField: data.FILTER_FIELD,
						filterValue: data.FILTER_VALUE
					});
				} else {
					items.push({
						id: type,
						title: this.getCounterNameByType(type),
						value: Number(data.VALUE),
						isRestricted: false,
						color: this.#getColorByValue(Number(data.VALUE), data.STYLE),
						filterField: data.FILTER_FIELD,
						filterValue: data.FILTER_VALUE
					});
				}
			});
			if (!this.isUserTaskList() || this.isMyTaskList()) {
				items.push({
					id: Counters.READ_ALL_ID,
					title: main_core.Loc.getMessage('TASKS_COUNTER_READ_ALL'),
					collapsedIcon: 'chat-check',
					collapsed: !this.#isBigScreen(),
					locked: false,
					dataAttributes: {
						role: 'tasks-counters--item-head-read-all',
						testid: 'tasks-counters-read-all-button'
					},
					// An item without a value is interactive only when it carries consumer events, and just an
					// interactive one becomes a native button reachable from the keyboard. The click itself is
					// served by the panel-wide Item:click subscription, so this callback stays empty.
					eventsForActive: {
						click: () => {}
					}
				});
			}
			if (hasOther) {
				items.push({
					id: parentItemId,
					title: main_core.Loc.getMessage('TASKS_COUNTER_MORE'),
					value: {
						value: parentTotal,
						order: -1
					},
					isRestricted: false,
					color: Counters.COLOR_THEME
				});
			}
			return items;
		}
		getCounterNameByType(type) {
			if (Counters.counterTypes.expired.includes(type)) {
				return main_core.Loc.getMessage('TASKS_COUNTER_EXPIRED');
			}
			if (Counters.counterTypes.comment.includes(type)) {
				return main_core.Loc.getMessage('TASKS_COUNTER_NEW_COMMENTS');
			}
			if (type.endsWith('_expired')) {
				return main_core.Loc.getMessage('TASKS_COUNTER_EXPIRED');
			}
			if (type.endsWith('_comments')) {
				return main_core.Loc.getMessage('TASKS_COUNTER_NEW_COMMENTS');
			}
			return '';
		}
		setData(counters) {
			this.counters = counters;
			this.myCounters = {};
			this.otherCounters = {};
			const availableTypes = new Set([...Counters.counterTypes.my, ...Counters.counterTypes.other]);
			Object.entries(counters).forEach(([type, data]) => {
				if (!availableTypes.has(type)) {
					return;
				}
				const counterItem = {
					id: type,
					title: this.getCounterNameByType(type),
					value: Number(data.VALUE),
					color: this.#getColorByValue(Number(data.VALUE), data.STYLE),
					filterField: data.FILTER_FIELD,
					filterValue: data.FILTER_VALUE
				};
				if (Counters.counterTypes.my.includes(type)) {
					this.myCounters[type] = counterItem;
				} else if (Counters.counterTypes.other.includes(type)) {
					this.otherCounters[type] = counterItem;
				}
			});
		}
		readAllByRole() {
			const reading = new tasks_viewed.Controller().userComments({
				groupId: this.groupId,
				userId: this.userId,
				role: this.role
			});
			if (this.role === 'view_all') {
				this.updateChatButtonCounter(0);
			}
			reading.catch(() => this.updateCountersData());
			return reading;
		}
		readAllForProjects() {
			const allCounters = {
				...this.myCounters,
				...this.otherCounters
			};
			Object.entries(allCounters).forEach(([type, counter]) => {
				if (Counters.counterTypes.comment.includes(type)) {
					counter.updateCount(0);
				}
			});
			return new tasks_viewed.Controller().projectComments({
				groupId: this.groupId
			});
		}
		readAllForScrum() {
			const allCounters = {
				...this.myCounters,
				...this.otherCounters
			};
			Object.entries(allCounters).forEach(([type, counter]) => {
				if (Counters.counterTypes.comment.includes(type)) {
					counter.updateCount(0);
				}
			});
			return new tasks_viewed.Controller().scrumComments({
				groupId: this.groupId
			});
		}
		rerender(counters) {
			this.setData(counters);
			this.initChatButtonCounter();
			let parentTotal = 0;
			let parentId = null;
			let canResetReadAll = false;
			const availableTypes = new Set([...Counters.counterTypes.my, ...Counters.counterTypes.other]);
			Object.entries(counters).forEach(([code, counter]) => {
				if (!availableTypes.has(code)) {
					return;
				}
				const item = this.getItemById(code);
				if (!item) {
					return;
				}
				if (item.hasParentId()) {
					parentId = item.parentId;
					parentTotal += Number(counter.VALUE);
				}
				item.updateValue(Number(counter.VALUE));
				item.updateColor(this.#getColorByValue(Number(counter.VALUE), counter.STYLE));
				if (this.#getColorByValue(Number(counter.VALUE), counter.STYLE) === Counters.COLOR_SUCCESS) {
					canResetReadAll = true;
				}
			});
			if (canResetReadAll && (!this.isUserTaskList() || this.isMyTaskList())) {
				this.#updateReadAllItem(canResetReadAll);
			}
			if (parentId) {
				const item = this.getItemById(parentId);
				item.updateValue(parentTotal);
			}
		}
		render() {
			super.init();
			this.renderChatButton();
		}
		renderChatButton() {
			const container = document.getElementById('tasks-chat-button');
			if (!container || !this.tasksChatUri) {
				return;
			}
			this.chatButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_COUNTERS_CHAT_BUTTON'),
				onclick: () => this.handleChatButtonClick(),
				collapsedIcon: ui_buttons.ButtonIcon.CHATS,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.SMALL,
				useAirDesign: true,
				dataset: {
					testid: 'tasks-counters-chat-button'
				}
			});
			this.initChatButtonCounter();
			this.chatButton.renderTo(container);
		}
		async handleChatButtonClick() {
			const {
				Messenger
			} = await top.BX.Runtime.loadExtension('im.public');
			const isChatOpen = Boolean(Messenger?.isEmbeddedMode() || Messenger?.isMessengerSliderOpened());
			if (this.isProjectsTaskList()) {
				if (isChatOpen) {
					top.BX.Event.EventEmitter.emit('IM.Recent:closeNestedList');
					top.BX.Event.EventEmitter.emit('IM.Recent:openNestedList', {
						parentDialogId: `sg${this.groupId}`,
						options: {
							recentType: 'tasksTask',
							compactMode: true
						}
					});
					BX.SidePanel.Instance.getSliderByWindow(window)?.close();
				} else {
					await Messenger?.openCollab(`sg${this.groupId}`, {
						recentType: 'tasksTask',
						compactMode: true
					});
				}
			} else if (isChatOpen) {
				BX.SidePanel.Instance.emulateAnchorClick('/online/?IM_TASK');
			} else {
				BX.SidePanel.Instance.emulateAnchorClick(this.tasksChatUri);
			}
			ui_analytics.sendData({
				tool: 'tasks',
				category: 'chat_operations',
				type: 'task',
				event: 'click_chat_tasks',
				c_section: 'task',
				c_sub_section: this.viewState,
				c_element: 'chat_tasks_button'
			});
		}
		initChatButtonCounter() {
			if (!this.chatButton) {
				return;
			}
			const counterData = this.isProjectsTaskList() ? this.counters.new_comments : this.counters.new_comments_total;
			if (!counterData) {
				return;
			}
			const value = Number(counterData.VALUE);
			this.updateChatButtonCounter(value);
		}
		updateChatButtonCounter(value) {
			if (!this.chatButton) {
				return;
			}
			this.restoreVisibleChatButton();
			if (value <= 0) {
				this.chatButton.setRightCounter(null);
			} else if (this.chatButton.getRightCounter()) {
				this.chatButton.getRightCounter().setValue(value);
				this.chatButton.getRightCounter().setStyle(ui_buttons.ButtonCounterStyle.FILLED_ALERT);
			} else {
				this.chatButton.setRightCounter({
					value,
					style: ui_buttons.ButtonCounterStyle.FILLED_ALERT
				});
			}
			this.updateChatButtonAccessibleName(this.getChatButtonDrawnCount() ?? value);
		}
		restoreVisibleChatButton() {
			const container = document.getElementById('tasks-chat-button');
			const visibleButton = container?.querySelector('[data-testid="tasks-counters-chat-button"]');
			const button = this.chatButton.getContainer();
			const rightCounter = this.chatButton.getRightCounter();
			if (visibleButton && (visibleButton !== button || rightCounter && !button.contains(rightCounter.render()))) {
				this.chatButton = ui_buttons.ButtonManager.createFromNode(visibleButton);
				this.chatButton.bindEvent('click', () => this.handleChatButtonClick());
			}
		}

		// The name is built from the count the button actually shows because the counter clips values at its max.
		getChatButtonDrawnCount() {
			const counter = this.chatButton.getContainer().querySelector('.ui-counter');
			return counter ? counter.textContent.replaceAll(/\s+/g, '') : null;
		}
		updateChatButtonAccessibleName(drawnCount) {
			const count = Number.parseInt(drawnCount, 10);
			const accessibleName = count > 0 ? [main_core.Loc.getMessage('TASKS_COUNTERS_CHAT_BUTTON'), main_core.Loc.getMessagePlural('TASKS_COUNTERS_CHAT_BUTTON_UNREAD', count, {
				'#COUNT#': drawnCount
			})].filter(Boolean).join(', ') : null;
			main_core.Dom.attr(this.chatButton.getContainer(), 'aria-label', accessibleName);
		}
		getChatButtonCounterColor(value) {
			return value ? ui_buttons.ButtonCounterStyle.FILLED_SUCCESS : ui_buttons.ButtonCounterStyle.OUTLINE_NO_ACCENT;
		}
		connectWithFilter() {
			this.filter = new Filter({
				filterId: this.#filterId
			});
			this.bindEvents();
			this.#markCounters();
		}
		#markCounters() {
			let parentId = null;
			let canResetReadAll = false;
			Object.values(this.elements).forEach(element => {
				const item = this.getItemById(element.id);
				const isFiltered = this.filter.isFilteredByFieldValue(element.filterField, element.filterValue);
				if (item.color === Counters.COLOR_SUCCESS) {
					canResetReadAll = true;
				}
				if (isFiltered) {
					if (item.hasParentId()) {
						parentId = item.parentId;
					}
					item.activate(false);
				}
			});
			if (canResetReadAll && (!this.isUserTaskList() || this.isMyTaskList())) {
				this.#updateReadAllItem(canResetReadAll);
			}
			if (parentId) {
				this.getItemById(parentId).activate(false);
			}
		}
		#updateReadAllItem(canResetReadAll) {
			const readAllItem = this.getItemById(Counters.READ_ALL_ID);
			if (canResetReadAll && readAllItem.isLocked()) {
				readAllItem.unLock();
			}
			if (!canResetReadAll && !readAllItem.isLocked()) {
				readAllItem.lock();
			}
		}
		#sendAnalyticsEvent(item) {
			ui_analytics.sendData({
				tool: 'tasks',
				category: 'task_operations',
				type: 'task',
				event: this.#getAnalyticsEvent(item),
				c_section: this.#getAnalyticsSection(item),
				c_sub_section: this.viewState,
				c_element: this.#getAnalyticsElement(item)
			});
		}
		#getAnalyticsEvent(item) {
			if (Counters.counterTypes.expired.includes(item.id)) {
				return 'overdue_counters_on';
			}
			return 'comments_counters_on';
		}
		#getAnalyticsSection(item) {
			if (Counters.counterTypes.scrum.includes(item.id)) {
				return 'scrum';
			}
			if (Counters.counterTypes.project.includes(item.id)) {
				return 'project';
			}
			return 'tasks';
		}
		#getAnalyticsElement(item) {
			if (Counters.counterTypes.expired.includes(item.id)) {
				return 'overdue_counters_filter';
			}
			return 'comments_counters_filter';
		}
	}

	exports.Counters = Counters;

})(this.BX.Tasks.Counters = this.BX.Tasks.Counters || {}, BX, BX.Event, BX.UI, BX.UI, BX.Tasks.Viewed, BX.UI.Analytics, BX.UI.System, BX.UI.Accessibility);
//# sourceMappingURL=script.js.map
