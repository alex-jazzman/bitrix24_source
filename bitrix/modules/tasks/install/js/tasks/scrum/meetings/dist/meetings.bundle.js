/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, main_loader, main_popup, ui_a11y, ui_popupcomponentsmaker, ui_dialogs_messagebox) {
	'use strict';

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

	class CreatedEvent extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.CreatedEvent');
			this.node = null;
		}
		render(event) {
			if (event === null) {
				return '';
			}
			event.color = event.color === '' ? '#86b100' : event.color;
			const colorBorder = this.convertHexToRGBA(event.color, 0.5);
			const colorBackground = this.convertHexToRGBA(event.color, 0.15);
			const idPrefix = `tasks-scrum-meetings-event-${event.id}-${main_core.Text.getRandom()}`;
			const eventNameId = `${idPrefix}-name`;
			const eventTimeId = `${idPrefix}-time`;
			const eventRepetitionId = `${idPrefix}-repetition`;
			const formattedTime = this.getFormattedTime(event.from, event.to);
			this.node = main_core.Tag.render`
			<button
				type="button"
				class="tasks-scrum__widget-meetings--timetable-content"
				style="background: ${colorBackground}; --meetings-border-color: ${colorBorder};"
				data-testid="scrum-meetings-event-${event.id}"
			>
				<div class="tasks-scrum__widget-meetings--timetable-navigation">
					<div class="tasks-scrum__widget-meetings--timetable-time" id="${eventTimeId}">
						${formattedTime}
					</div>
					${this.renderVideoCallButton()}
				</div>
				<div class="tasks-scrum__widget-meetings--timetable-name" id="${eventNameId}">
					${main_core.Text.encode(event.name)}
				</div>
				${event.repeatable ? this.renderRepetition(eventRepetitionId) : ''}
			</button>
		`;
			main_core.Dom.attr(this.node, 'aria-label', main_core.Loc.getMessage('TSM_MEETINGS_EVENT_ACCESSIBLE_NAME', {
				'#EVENT_DATE#': BX.date.format(Culture.getInstance().getLongDateFormat(), event.from, null, true),
				'#EVENT_TIME#': formattedTime,
				'#EVENT_NAME#': event.name
			}));
			if (event.repeatable) {
				main_core.Dom.attr(this.node, 'aria-describedby', eventRepetitionId);
			}
			main_core.Event.bind(this.node, 'click', this.requestCalendarEventOpen.bind(this, event));
			return this.node;
		}
		requestCalendarEventOpen(event, clickEvent) {
			const actionNode = clickEvent.currentTarget;
			if (!main_core.Type.isElementNode(actionNode) || !actionNode.isConnected) {
				return;
			}
			this.emit('showView', {
				event,
				actionNode
			});
		}
		renderVideoCallButton() {
			return '';
		}
		renderRepetition(repetitionId) {
			return main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--timetable-repetition" id="${repetitionId}">
				<i
					class="tasks-scrum__widget-meetings--timetable-repetition-icon"
					aria-hidden="true"
				></i>
				<span>${main_core.Loc.getMessage('TSM_REPETITION_TITLE')}</span>
			</div>
		`;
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
		getFormattedTime(from, to) {
			/* eslint-disable */
			return `${BX.date.format(Culture.getInstance().getShortTimeFormat(), from, null, true)} - ${BX.date.format(Culture.getInstance().getShortTimeFormat(), to, null, true)}`;
			/* eslint-enable */
		}
	}

	const LIST_TRANSITION_DURATION_MS = 200;
	class ListEvents extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.ListEvents');
			this.listIsShown = false;
			this.todayEvent = null;
			this.node = null;
			this.listNode = null;
			this.buttonNode = null;
			this.listNodeId = `tasks-scrum-meetings-scheduled-${main_core.Text.getRandom()}`;
			this.transitionGeneration = 0;
			this.transitionTimer = null;
		}
		setTodayEvent(todayEvent) {
			this.todayEvent = todayEvent;
		}
		existsTodayEvent() {
			return this.todayEvent !== null;
		}
		render(listEvents) {
			this.cancelTransitionCompletion();
			this.listNode = null;
			this.buttonNode = null;
			const hasEvents = listEvents.length > 0;
			const visibility = hasEvents ? '--visible' : '';
			this.listIsShown = hasEvents && !this.existsTodayEvent();
			this.node = main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--plan-content  ${visibility}">
				${hasEvents ? this.renderList(listEvents) : ''}
				${hasEvents ? this.renderButton() : ''}
			</div>
		`;
			return this.node;
		}
		renderList(listEvents) {
			const list = new Map();
			const groupedList = new Map();
			const sort = new Map();
			listEvents.forEach(event => {
				const key = this.getFormattedDate(event.from);
				const group = groupedList.has(key) ? groupedList.get(key) : new Set();
				group.add(event);
				sort.set(key, event.from);
				groupedList.set(key, group);
			});
			const sortedMap = new Map([...sort.entries()].sort((first, second) => first[1] - second[1]));
			[...sortedMap.keys()].forEach(key => {
				list.set(key, groupedList.get(key));
			});
			this.listNode = main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--plan" id="${this.listNodeId}">
				${this.renderSeparator()}
				${this.renderEvents(list)}
			</div>
		`;
			this.applyListStateWithoutAnimation();
			return this.listNode;
		}
		renderSeparator() {
			if (!this.existsTodayEvent()) {
				return '';
			}
			return main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--header-separator">
				<span>${main_core.Loc.getMessage('TSM_PLANNING_EVENTS_TITLE')}</span>
			</div>
		`;
		}
		renderEvents(list) {
			if (list.size === 0) {
				return '';
			}
			return main_core.Tag.render`
			<ul class="tasks-scrum__widget-meetings--timetable-wrapper" role="list">
				${[...list.entries()].map(([date, group], index) => {
			const dateTitleId = `${this.listNodeId}-date-${index}`;
			return main_core.Tag.render`
							<li class="tasks-scrum__widget-meetings--timetable-day">
								<div class="tasks-scrum__widget-meetings--timetable-title" id="${dateTitleId}">
									${main_core.Text.encode(date)}
								</div>
								<ul
									class="tasks-scrum__widget-meetings--timetable-list"
									role="list"
									aria-labelledby="${dateTitleId}"
								>
									${[...group.values()].map(event => {
				const createdEvent = new CreatedEvent();
				createdEvent.subscribe('showView', baseEvent => {
					this.emit('showView', baseEvent.getData());
				});
				return main_core.Tag.render`
													<li class="tasks-scrum__widget-meetings--timetable-item">
														${createdEvent.render(event)}
													</li>
												`;
			})}
								</ul>
							</li>
						`;
		})}
			</ul>
		`;
		}
		renderButton() {
			const buttonBox = main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings-btn-box-center ">
				<button
					type="button"
					class="tasks-scrum__widget-meetings--plan-btn ui-qr-popupcomponentmaker__btn --border --visible"
					data-role="toggle-list-events"
					data-testid="scrum-meetings-scheduled-toggle"
					aria-controls="${this.listNodeId}"
					aria-expanded="${this.listIsShown ? 'true' : 'false'}"
				>
					${this.getButtonText()}
				</button>
			</div>
		`;
			this.buttonNode = buttonBox.querySelector('button');
			main_core.Event.bind(this.buttonNode, 'click', this.toggleList.bind(this));
			return buttonBox;
		}
		toggleList() {
			this.listIsShown = !this.listIsShown;
			this.syncButtonState();
			this.cancelTransitionCompletion();
			if (this.listIsShown) {
				this.showList();
			} else {
				this.hideList();
			}
		}
		syncButtonState() {
			this.buttonNode.textContent = this.getButtonText();
			this.buttonNode.setAttribute('aria-expanded', this.listIsShown ? 'true' : 'false');
		}
		applyListStateWithoutAnimation() {
			if (this.listIsShown) {
				this.listNode.hidden = false;
				this.listNode.removeAttribute('inert');
				this.listNode.setAttribute('aria-hidden', 'false');
				main_core.Dom.style(this.listNode, 'height', 'auto');
				main_core.Dom.addClass(this.listNode, '--visible');
				return;
			}
			this.listNode.setAttribute('inert', '');
			this.listNode.setAttribute('aria-hidden', 'true');
			main_core.Dom.style(this.listNode, 'height', '0');
			main_core.Dom.removeClass(this.listNode, '--visible');
			this.listNode.hidden = true;
		}
		showList() {
			this.listNode.hidden = false;
			this.listNode.removeAttribute('inert');
			this.listNode.setAttribute('aria-hidden', 'false');
			if (this.prefersReducedMotion()) {
				main_core.Dom.addClass(this.listNode, '--visible');
				main_core.Dom.style(this.listNode, 'height', 'auto');
				return;
			}
			const currentHeight = this.listNode.getBoundingClientRect().height;
			main_core.Dom.style(this.listNode, 'height', `${currentHeight}px`);
			this.listNode.getBoundingClientRect();
			main_core.Dom.addClass(this.listNode, '--visible');
			main_core.Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
			this.scheduleTransitionCompletion(() => {
				if (this.listIsShown) {
					main_core.Dom.style(this.listNode, 'height', 'auto');
				}
			});
		}
		hideList() {
			this.listNode.setAttribute('inert', '');
			this.listNode.setAttribute('aria-hidden', 'true');
			if (this.prefersReducedMotion()) {
				main_core.Dom.removeClass(this.listNode, '--visible');
				main_core.Dom.style(this.listNode, 'height', '0');
				this.listNode.hidden = true;
				return;
			}
			const currentHeight = this.listNode.getBoundingClientRect().height;
			main_core.Dom.style(this.listNode, 'height', `${currentHeight}px`);
			this.listNode.getBoundingClientRect();
			main_core.Dom.removeClass(this.listNode, '--visible');
			main_core.Dom.style(this.listNode, 'height', '0');
			this.scheduleTransitionCompletion(() => {
				if (!this.listIsShown) {
					this.listNode.hidden = true;
				}
			});
		}
		prefersReducedMotion() {
			return main_core.Type.isFunction(window.matchMedia) && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		}
		scheduleTransitionCompletion(completion) {
			const transitionGeneration = this.transitionGeneration;
			this.transitionTimer = window.setTimeout(() => this.completeTransition(transitionGeneration, completion), LIST_TRANSITION_DURATION_MS);
		}
		completeTransition(transitionGeneration, completion) {
			if (transitionGeneration !== this.transitionGeneration) {
				return;
			}
			this.transitionGeneration++;
			this.clearTransitionTimer();
			completion();
		}
		cancelTransitionCompletion() {
			this.transitionGeneration++;
			this.clearTransitionTimer();
		}
		clearTransitionTimer() {
			if (this.transitionTimer !== null) {
				window.clearTimeout(this.transitionTimer);
				this.transitionTimer = null;
			}
		}
		getButtonText() {
			if (this.listIsShown) {
				return main_core.Loc.getMessage('TSM_MEETINGS_SCHEDULED_BUTTON_HIDE');
			} else {
				return main_core.Loc.getMessage('TSM_MEETINGS_SCHEDULED_BUTTON');
			}
		}
		getFormattedDate(ts) {
			/* eslint-disable */
			return BX.date.format(Culture.getInstance().getDayMonthFormat(), ts, null, true);
			/* eslint-enable */
		}
	}

	const MESSAGE_BOX_MIN_WIDTH = 400;
	const MESSAGE_BOX_MAX_WIDTH = 420;
	const MESSAGE_BOX_VIEWPORT_MARGIN = 16;
	function getMessageBoxWidthOptions() {
		const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
		const availableWidth = main_core.Type.isNumber(viewportWidth) ? Math.max(0, viewportWidth - MESSAGE_BOX_VIEWPORT_MARGIN) : MESSAGE_BOX_MAX_WIDTH;
		return {
			minWidth: Math.min(MESSAGE_BOX_MIN_WIDTH, availableWidth),
			maxWidth: Math.min(MESSAGE_BOX_MAX_WIDTH, availableWidth)
		};
	}
	class RequestSender {
		sendRequest(controller, action, data = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction(`bitrix:tasks.scrum.${controller}.${action}`, {
					data
				}).then(resolve).catch(reject);
			});
		}
		getMeetings(data) {
			return this.sendRequest('calendar', 'getMeetings', data);
		}
		getChat(data) {
			return this.sendRequest('calendar', 'getChat', data);
		}
		saveEventInfo(data) {
			return this.sendRequest('calendar', 'saveEventInfo', data);
		}
		closeTemplates(data) {
			return this.sendRequest('calendar', 'closeTemplates', data);
		}
		showErrorAlert(response, alertTitle, context = {}) {
			if (!main_core.Type.isPlainObject(response) || !main_core.Type.isArray(response.errors)) {
				console.error(response);
				return;
			}
			if (response.errors.length > 0) {
				const firstError = response.errors[0];
				if (firstError) {
					const errorCode = firstError.code || '';
					const message = `${firstError.message} ${errorCode}`;
					const title = alertTitle || main_core.Loc.getMessage('TSM_MEETINGS_ERROR_POPUP_TITLE');
					this.showError(message, title, context);
				}
			}
		}
		showError(message, title, context = {}) {
			const trigger = main_core.Type.isElementNode(context.trigger) ? context.trigger : null;
			const targetContainer = main_core.Type.isElementNode(context.targetContainer) && context.targetContainer.isConnected ? context.targetContainer : undefined;
			const {
				minWidth,
				maxWidth
			} = getMessageBoxWidthOptions();
			let messageBox = null;
			const resizeTarget = window.visualViewport ?? window;
			let resizeHandlerIsBound = false;
			const resizeHandler = () => {
				if (!messageBox) {
					return;
				}
				const popup = messageBox.getPopupWindow();
				if (popup.isDestroyed()) {
					return;
				}
				const widthOptions = getMessageBoxWidthOptions();
				popup.setMinWidth(widthOptions.minWidth);
				popup.setMaxWidth(widthOptions.maxWidth);
				if (popup.isShown()) {
					popup.adjustPosition({
						forceBindPosition: true
					});
					if (popup.hasOverlay()) {
						popup.hideOverlay();
						popup.resizeOverlay();
						popup.showOverlay();
					}
				}
			};
			const cleanupResizeHandler = () => {
				if (!resizeHandlerIsBound) {
					return;
				}
				resizeHandlerIsBound = false;
				main_core.Event.unbind(resizeTarget, 'resize', resizeHandler);
			};
			const popupOptions = {
				ariaLabel: title,
				closeByEsc: true,
				cacheable: false,
				targetContainer,
				focusTrap: {
					initialFocus: 'first-tabbable',
					restoreFocus: () => {
						return ui_a11y.InteractivityChecker.isFocusable(trigger) ? trigger : null;
					}
				},
				events: {
					onClose: () => {
						cleanupResizeHandler();
						const popup = messageBox.getPopupWindow();
						const popupContainer = popup.getPopupContainer();
						const activeElement = popupContainer.ownerDocument.activeElement;
						const focusMoved = main_core.Type.isElementNode(activeElement) && activeElement !== popupContainer.ownerDocument.body && !popupContainer.contains(activeElement);
						if (focusMoved) {
							popup.getFocusTrap()?.setRestoreFocus(false);
						}
						if (main_core.Type.isFunction(context.onClose)) {
							context.onClose(messageBox);
						}
					},
					onDestroy: cleanupResizeHandler
				}
			};
			messageBox = ui_dialogs_messagebox.MessageBox.create({
				message,
				title,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				minWidth,
				maxWidth,
				popupOptions
			});
			main_core.Dom.attr(messageBox.getPopupWindow().getPopupContainer(), 'data-testid', 'scrum-meetings-error-dialog');
			main_core.Event.bind(resizeTarget, 'resize', resizeHandler);
			resizeHandlerIsBound = true;
			if (main_core.Type.isFunction(context.onShow)) {
				context.onShow(messageBox);
			}
			messageBox.show();
			return messageBox;
		}
	}

	const POPUP_VIEWPORT_MARGIN = 8;
	const POPUP_MIN_VIEWPORT_HEIGHT = 200;
	const POPUP_WIDTH = 350;
	const POPUP_ANGLE_ARROW_CENTER = 16;
	function createCalendarEventSubscription(eventEmitter, sliderId, onEntrySave) {
		let entrySaveHandler = null;
		let sliderLoadHandler = null;
		let sliderCloseHandler = null;
		let isSubscribed = false;
		let isSliderLoadSubscribed = false;
		let unsubscribeTimer = null;
		const isTargetSlider = event => {
			const [sliderEvent] = event.getCompatData();
			return sliderId === sliderEvent?.getSlider()?.getUrl()?.toString();
		};
		const unsubscribeSliderLoad = () => {
			if (!isSliderLoadSubscribed) {
				return;
			}
			isSliderLoadSubscribed = false;
			eventEmitter?.unsubscribe('SidePanel.Slider:onLoad', sliderLoadHandler);
		};
		const clearUnsubscribeTimer = () => {
			if (unsubscribeTimer !== null) {
				window.clearTimeout(unsubscribeTimer);
				unsubscribeTimer = null;
			}
		};
		const unsubscribe = () => {
			clearUnsubscribeTimer();
			if (!isSubscribed) {
				return;
			}
			isSubscribed = false;
			unsubscribeSliderLoad();
			eventEmitter?.unsubscribe('SidePanel.Slider:onCloseComplete', sliderCloseHandler);
			if (entrySaveHandler) {
				eventEmitter?.unsubscribe('BX.Calendar:onEntrySave', entrySaveHandler);
				entrySaveHandler = null;
			}
		};
		sliderLoadHandler = event => {
			if (!isTargetSlider(event)) {
				return;
			}
			unsubscribeSliderLoad();
			entrySaveHandler = baseEvent => {
				const data = baseEvent.getData();
				if (sliderId === data.sliderId) {
					unsubscribe();
					onEntrySave(data);
				}
			};
			eventEmitter.subscribe('BX.Calendar:onEntrySave', entrySaveHandler);
		};
		sliderCloseHandler = event => {
			if (isTargetSlider(event) && unsubscribeTimer === null) {
				unsubscribeTimer = window.setTimeout(() => {
					unsubscribeTimer = null;
					unsubscribe();
				}, 0);
			}
		};
		return {
			subscribe: () => {
				if (isSubscribed) {
					return;
				}
				isSubscribed = true;
				isSliderLoadSubscribed = true;
				eventEmitter.subscribe('SidePanel.Slider:onLoad', sliderLoadHandler);
				eventEmitter.subscribe('SidePanel.Slider:onCloseComplete', sliderCloseHandler);
			},
			unsubscribe
		};
	}
	function showCalendarSlider(SliderLoader, sliderId, formData, roles, groupId) {
		new SliderLoader(0, {
			sliderId,
			participantsSelectorEntityList: [{
				id: 'user'
			}, {
				id: 'project-roles',
				options: {
					projectId: groupId
				},
				dynamicLoad: true
			}],
			formDataValue: formData,
			participantsEntityList: roles,
			type: 'group',
			ownerId: groupId
		}).show();
	}
	function createProjectRoles(groupId, includeAssistant) {
		const roleIds = includeAssistant ? ['A', 'M', 'E'] : ['M', 'E'];
		return roleIds.map(roleId => ({
			id: `${groupId}_${roleId}`,
			entityId: 'project-roles'
		}));
	}
	function createDailyEventTemplate(groupId, calendarSettings) {
		return {
			id: 'daily',
			entityId: 'project-roles',
			name: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_DAILY'),
			desc: '',
			from: new Date(new Date().setHours(calendarSettings.workTimeStart, 0, 0)),
			to: new Date(new Date().setHours(calendarSettings.workTimeStart, 15, 0)),
			rrule: {
				FREQ: 'WEEKLY',
				INTERVAL: 1,
				BYDAY: calendarSettings.weekDays
			},
			roles: createProjectRoles(groupId, false),
			uiClass: 'widget-meetings__sprint-daily',
			color: '#2FC6F6',
			hint: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_DAILY')
		};
	}
	function createRecurringEventTemplate(params) {
		const {
			id,
			name,
			hint,
			uiClass,
			color,
			groupId,
			calendarSettings,
			weekStartDayNumber,
			includeAssistant,
			getNextWeekStartDate
		} = params;
		return {
			id,
			entityId: 'project-roles',
			name,
			desc: '',
			from: new Date(getNextWeekStartDate(weekStartDayNumber).setHours(calendarSettings.workTimeStart, 0, 0)),
			to: new Date(getNextWeekStartDate(weekStartDayNumber).setHours(calendarSettings.workTimeStart + 1, 0, 0)),
			rrule: {
				FREQ: 'WEEKLY',
				INTERVAL: calendarSettings.interval,
				BYDAY: calendarSettings.weekStart
			},
			roles: createProjectRoles(groupId, includeAssistant),
			uiClass,
			color,
			hint
		};
	}
	class Meetings {
		constructor(params) {
			this.groupId = parseInt(params.groupId, 10);
			this.requestSender = new RequestSender();
			this.todayEvent = new CreatedEvent();
			this.listEvents = new ListEvents();
			this.todayEvent.subscribe('showView', this.onShowView.bind(this));
			this.listEvents.subscribe('showView', this.onShowView.bind(this));
			this.menu = null;
			this.popup = null;
			this.popupContentNode = null;
			this.meetingsNode = null;
			this.chatsNode = null;
			this.meetingsSectionNode = null;
			this.chatsSectionNode = null;
			this.eventsStatusNode = null;
			this.chatsStatusNode = null;
			this.liveAnnouncer = null;
			this.eventTemplatesMenu = null;
			this.eventTemplatesMenuButton = null;
			this.errorMessageBox = null;
			this.popupRestoreFocusTarget = null;
			this.externalFocusRestoreGuard = null;
			this.popupNaturalWidth = null;
			this.popupResizeTarget = null;
			this.popupResizeHandler = null;
			this.popupOverlayResizeFrame = null;
			this.eventTemplatesMenuNaturalWidth = null;
			this.eventTemplatesMenuResizeTarget = null;
			this.eventTemplatesMenuResizeHandler = null;
			this.surfaceGeneration = 0;
			this.operationGenerations = new Map();
			this.operationTokens = new Map();
			this.busyOwners = new WeakMap();
			this.clearedOperations = new WeakSet();
			this.refreshTitleIds();
		}
		refreshTitleIds() {
			const titleIdSuffix = main_core.Text.getRandom();
			this.eventsSectionTitleId = `tasks-scrum-meetings-events-title-${titleIdSuffix}`;
			this.chatsSectionTitleId = `tasks-scrum-meetings-chats-title-${titleIdSuffix}`;
			this.todayEventTitleId = `tasks-scrum-meetings-today-title-${titleIdSuffix}`;
		}
		showMenu(targetNode) {
			this.clearExternalFocusRestoreGuard();
			if (this.menu && this.menu.isShown()) {
				this.menu.close();
				return;
			}
			this.sendOpenSectionAnalytics();
			const surfaceGeneration = this.openSurface();
			this.popupRestoreFocusTarget = targetNode;
			const response = this.requestSender.getMeetings({
				groupId: this.groupId
			}).then(meetingsResponse => {
				if (this.isSurfaceCurrent(surfaceGeneration)) {
					Culture.getInstance().setData(meetingsResponse.data.culture);
				}
				return meetingsResponse;
			});
			const meetingsContent = this.renderMeetings(response, surfaceGeneration);
			const chatsContent = this.renderChats(response, surfaceGeneration);
			this.eventsStatusNode = this.renderSectionStatus('scrum-meetings-status-events');
			this.chatsStatusNode = this.renderSectionStatus('scrum-meetings-status-chats');
			let popup = null;
			let liveAnnouncer = null;
			popup = new main_popup.Popup({
				id: 'tasks-scrum-meetings-widget-popup',
				bindElement: targetNode,
				ariaLabel: main_core.Loc.getMessage('TSM_MEETINGS_POPUP_ARIA_LABEL'),
				angle: {
					offset: POPUP_WIDTH / 2 - POPUP_ANGLE_ARROW_CENTER
				},
				closeByEsc: true,
				overlay: true,
				focusTrap: {
					isolateOutside: true,
					preventScroll: false,
					initialFocus: () => this.getInitialFocusTarget(popup, surfaceGeneration),
					restoreFocus: this.createRestoreFocusHandler(targetNode, () => popup.getPopupContainer())
				},
				events: {
					onClose: () => this.handlePopupClose(popup, surfaceGeneration),
					onDestroy: () => this.handlePopupDestroy(popup, liveAnnouncer)
				}
			});
			this.initializeMenu(targetNode, popup, this.withSectionFallback(meetingsContent, surfaceGeneration), this.withSectionFallback(chatsContent, surfaceGeneration));
			liveAnnouncer = new ui_a11y.LiveAnnouncer({
				container: popup.getPopupContainer()
			});
			this.liveAnnouncer = liveAnnouncer;
			const operation = this.beginOperation('getMeetings', [this.meetingsSectionNode, this.chatsSectionNode]);
			response.then(() => Promise.all([meetingsContent, chatsContent])).then(() => {
				if (!this.completeOperation(operation)) {
					return;
				}
				this.connectSectionsToHeadings();
				this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENTS_LOADED');
				this.setSectionStatus(this.chatsStatusNode, 'TSM_CHATS_LOADED');
				this.focusLoadedContent(popup, surfaceGeneration);
			}).catch(errorResponse => {
				this.handleRequestError(operation, errorResponse, 'TSM_MEETINGS_LOAD_ERROR', this.popupContentNode, [this.eventsStatusNode, this.chatsStatusNode]);
			});
			this.menu.show();
			this.bindPopupResize(popup);
			this.setLoadingStatusesAfterFrame(operation);
		}
		setLoadingStatusesAfterFrame(operation) {
			window.requestAnimationFrame(() => {
				if (!this.isOperationCurrent(operation)) {
					return;
				}
				this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENTS_LOADING');
				this.setSectionStatus(this.chatsStatusNode, 'TSM_CHATS_LOADING');
			});
		}
		initializeMenu(targetNode, popup, meetingsContent, chatsContent) {
			this.menu = new ui_popupcomponentsmaker.PopupComponentsMaker({
				id: 'tasks-scrum-meetings-widget',
				target: targetNode,
				width: POPUP_WIDTH,
				cacheable: false,
				popupLoader: popup,
				content: [{
					attrs: {
						'data-role': 'meetings-section',
						'data-testid': 'scrum-meetings-section-events',
						role: 'region',
						'aria-label': main_core.Loc.getMessage('TSM_MEETINGS_HEADER_TITLE')
					},
					html: [{
						html: meetingsContent
					}]
				}, {
					attrs: {
						'data-role': 'chats-section',
						'data-testid': 'scrum-meetings-section-chats',
						role: 'region',
						'aria-label': main_core.Loc.getMessage('TSM_CHATS_HEADER_TITLE')
					},
					html: [{
						html: chatsContent
					}]
				}]
			});
			this.popup = this.menu.getPopup();
			this.popupContentNode = this.menu.getContentWrapper();
			main_core.Dom.addClass(this.popup.getPopupContainer(), 'tasks-scrum__widget-meetings--popup');
			main_core.Dom.addClass(this.popupContentNode, 'tasks-scrum__widget-meetings--popup-content');
			main_core.Dom.attr(this.popupContentNode, {
				tabindex: '-1',
				'data-testid': 'scrum-meetings-dialog'
			});
			this.meetingsSectionNode = this.popupContentNode.querySelector('[data-role="meetings-section"]');
			this.chatsSectionNode = this.popupContentNode.querySelector('[data-role="chats-section"]');
			main_core.Dom.prepend(this.eventsStatusNode, this.meetingsSectionNode);
			main_core.Dom.prepend(this.chatsStatusNode, this.chatsSectionNode);
		}
		connectSectionsToHeadings() {
			const sections = [[this.meetingsSectionNode, this.eventsSectionTitleId], [this.chatsSectionNode, this.chatsSectionTitleId]];
			sections.forEach(([sectionNode, headingId]) => {
				if (!main_core.Type.isElementNode(sectionNode?.querySelector(`#${headingId}`))) {
					return;
				}
				main_core.Dom.attr(sectionNode, {
					'aria-label': null,
					'aria-labelledby': headingId
				});
			});
		}
		renderSectionStatus(testId) {
			return main_core.Tag.render`
			<span
				class="tasks-scrum__widget-meetings--visually-hidden"
				role="status"
				aria-live="polite"
				aria-atomic="true"
				data-testid="${testId}"
			></span>
		`;
		}
		renderMeetings(response, surfaceGeneration) {
			return response.then(meetingsResponse => {
				if (!this.isSurfaceCurrent(surfaceGeneration)) {
					return null;
				}
				this.meetingsNode = main_core.Tag.render`
					<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope">
						${this.renderMeetingsHeader(meetingsResponse)}
						${this.renderEventTemplates(meetingsResponse)}
						${this.renderScheduledMeetings(meetingsResponse)}
					</div>
				`;
				return this.meetingsNode;
			}, () => this.renderSectionFallback(surfaceGeneration));
		}
		renderChats(response, surfaceGeneration) {
			return response.then(chatsResponse => {
				if (!this.isSurfaceCurrent(surfaceGeneration)) {
					return null;
				}
				const chats = chatsResponse.data.chats;
				this.chatsNode = main_core.Tag.render`
					<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope">
						<div class="tasks-scrum__widget-meetings--header">
							<div
								class="ui-icon ui-icon-service-livechat tasks-scrum__widget-meetings--icon-chats"
								aria-hidden="true"
							><i></i></div>
							<div
								class="tasks-scrum__widget-meetings--header-title"
								id="${this.chatsSectionTitleId}"
							>
								${main_core.Loc.getMessage('TSM_CHATS_HEADER_TITLE')}
							</div>
						</div>
						${this.renderChatsList(chats)}
						${this.renderChatsEmpty(chats)}
	
					</div>
				`;
				return this.chatsNode;
			}, () => this.renderSectionFallback(surfaceGeneration));
		}
		renderSectionFallback(surfaceGeneration) {
			return this.isSurfaceCurrent(surfaceGeneration) ? main_core.Tag.render`<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope"></div>` : null;
		}
		withSectionFallback(content, surfaceGeneration) {
			return content.catch(() => this.renderSectionFallback(surfaceGeneration));
		}
		renderChatsList(chats) {
			const visibility = chats.length > 0 ? '--visible' : '';
			return main_core.Tag.render`
			<ul class="tasks-scrum__widget-meetings--chat-content ${visibility}" role="list">
				${chats.map(chat => {
			const chatIconClass = main_core.Type.isStringFilled(chat.icon) ? '' : 'default';
			const chatNameId = `tasks-scrum-meetings-chat-${chat.id}-name`;
			const chatParticipantsId = `tasks-scrum-meetings-chat-${chat.id}-participants`;
			const chatParticipants = chat.users.map(user => user.name).filter(name => main_core.Type.isStringFilled(name)).join(', ');
			const chatNode = main_core.Tag.render`
							<li class="tasks-scrum__widget-meetings--chat-item">
								<button
									type="button"
									class="tasks-scrum__widget-meetings--chat-container"
									aria-describedby="${chatParticipantsId}"
									data-testid="scrum-meetings-chat-${chat.id}"
								>
									<div
										class="ui-icon ui-icon-common-company tasks-scrum__widget-meetings--chat-icon"
										aria-hidden="true"
									>
										<i class="chat-icon ${chatIconClass}"></i>
									</div>
									<div class="tasks-scrum__widget-meetings--chat-info">
										<div class="tasks-scrum__widget-meetings--chat-name" id="${chatNameId}">
											${main_core.Text.encode(chat.name)}
										</div>
										<div class="users-icon tasks-scrum__widget-meetings--chat-users">
											${this.renderChatUser(chat.users)}
										</div>
									</div>
								</button>
								<span
									class="tasks-scrum__widget-meetings--visually-hidden"
									id="${chatParticipantsId}"
								>${main_core.Text.encode(chatParticipants)}</span>
							</li>
						`;
			const chatButton = chatNode.querySelector('button');
			main_core.Dom.attr(chatButton, 'aria-label', main_core.Loc.getMessage('TSM_MEETINGS_CHAT_ACCESSIBLE_NAME', {
				'#CHAT_NAME#': chat.name
			}));
			this.setIconBackground(chatNode.querySelector('.chat-icon'), chat.icon);
			main_core.Event.bind(chatButton, 'click', this.openChat.bind(this, chat, chatButton));
			return chatNode;
		})}
			</ul>
		`;
		}
		openChat(chat, chatNode) {
			const loader = new main_loader.Loader({
				target: chatNode,
				size: 34,
				mode: 'inline',
				color: 'rgba(82, 92, 105, 0.9)'
			});
			loader.show();
			const operation = this.beginOperation('getChat', [chatNode, this.chatsSectionNode], () => loader.hide());
			this.setSectionStatus(this.chatsStatusNode, 'TSM_CHAT_OPENING', {
				'#CHAT_NAME#': chat.name
			});
			this.requestSender.getChat({
				groupId: this.groupId,
				chatId: chat.id
			}).then(() => {
				if (!this.isOperationCurrent(operation)) {
					return;
				}
				try {
					const messenger = top.window.BXIM;
					if (!messenger || !main_core.Type.isFunction(messenger.openMessenger)) {
						throw new TypeError('Messenger entry point is unavailable');
					}
					messenger.openMessenger(`chat${parseInt(chat.id, 10)}`);
				} catch {
					this.handleClientError(operation, 'TSM_MEETINGS_CHAT_OPEN_ERROR', chatNode, [this.chatsStatusNode]);
					return;
				}
				this.completeOperation(operation);
				this.closeForExternalEntry();
			}).catch(errorResponse => {
				this.handleRequestError(operation, errorResponse, 'TSM_MEETINGS_CHAT_OPEN_ERROR', chatNode, [this.chatsStatusNode]);
			});
		}
		renderChatUser(users) {
			const uiIconClasses = 'tasks-scrum__widget-meetings--chat-icon-user ui-icon ui-icon-common-user';
			return main_core.Tag.render`
			${users.map(user => {
			const userNode = main_core.Tag.render`
						<div
							class="user-icon ${uiIconClasses}"
							title="${main_core.Text.encode(user.name)}"
							aria-hidden="true"
						>
							<i></i>
						</div>
					`;
			this.setIconBackground(userNode.querySelector('i'), user.photo?.src);
			return userNode;
		})}
		`;
		}
		setIconBackground(iconNode, iconUrl) {
			if (main_core.Type.isElementNode(iconNode) && main_core.Type.isStringFilled(iconUrl)) {
				const cssSafeIconUrl = encodeURI(iconUrl).replaceAll("'", '%27');
				main_core.Dom.style(iconNode, 'backgroundImage', `url('${cssSafeIconUrl}')`);
			}
		}
		renderChatsEmpty(chats) {
			const visibility = chats.length > 0 ? '' : '--visible';
			return main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--content">
				<div class="tasks-scrum__widget-meetings--empty-chats ${visibility}">
					<div class="tasks-scrum__widget-meetings--empty-name">
						${main_core.Loc.getMessage('TSM_CHATS_EMPTY_TITLE')}
					</div>
					<div class="tasks-scrum__widget-meetings--empty-text">
						${main_core.Loc.getMessage('TSM_CHATS_EMPTY_TEXT')}
					</div>
				</div>
			</div>
		`;
		}
		renderMeetingsHeader(response) {
			const calendarSettings = response.data.calendarSettings;
			const uiClasses = 'ui-btn-split ui-btn-light-border ui-btn-xs ui-btn-light ui-btn-no-caps ui-btn-round';
			const node = main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--header">

				<div
					class="ui-icon ui-icon-service-calendar tasks-scrum__widget-meetings--icon-calendar"
					aria-hidden="true"
				>
					<i></i>
				</div>

				<div
					class="tasks-scrum__widget-meetings--header-title"
					id="${this.eventsSectionTitleId}"
				>
					${main_core.Loc.getMessage('TSM_MEETINGS_HEADER_TITLE')}
				</div>

				<div class="tasks-scrum__widget-meetings--btn-create ${uiClasses}">
					<button
						type="button"
						class="ui-btn-main"
						data-role="create-default-event"
						data-testid="scrum-meetings-create-default"
					>
						${main_core.Loc.getMessage('TSM_MEETINGS_CREATE_BUTTON')}
					</button>
					<button
						type="button"
						class="ui-btn-menu"
						data-role="show-menu-event-templates"
						aria-label="${main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_MENU_BUTTON_LABEL')}"
						aria-haspopup="menu"
						aria-expanded="false"
						data-testid="scrum-meetings-create-menu"
					></button>
				</div>

			</div>
		`;
			const button = node.querySelector('[data-role="create-default-event"]');
			const menu = node.querySelector('.ui-btn-menu');
			main_core.Event.bind(button, 'click', this.showEventSidePanel.bind(this));
			main_core.Event.bind(menu, 'click', this.showMenuWithEventTemplates.bind(this, menu, calendarSettings));
			return node;
		}
		renderEventTemplates(response) {
			const mapCreatedEvents = response.data.mapCreatedEvents;
			const listEvents = response.data.listEvents;
			const isTemplatesClosed = response.data.isTemplatesClosed;
			const calendarSettings = response.data.calendarSettings;
			const availableEventTemplates = this.getAvailableEventTemplates(calendarSettings, mapCreatedEvents);
			const templateVisibility = isTemplatesClosed || availableEventTemplates.length === 0 ? '' : '--visible';
			const emptyVisibility = isTemplatesClosed && listEvents.length === 0 ? '--visible' : '';
			const contentVisibilityClass = emptyVisibility === '' && templateVisibility === '' ? '--content-hidden' : '';
			const node = main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--content ${contentVisibilityClass}">

				<div
					class="tasks-scrum__widget-meetings--creation-block ${templateVisibility}"
					data-testid="scrum-meetings-templates-block"
				>
					<button
						type="button"
						class="tasks-scrum__widget-meetings--creation-close-btn"
						data-role="close-event-templates"
						aria-label="${main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_CLOSE_BUTTON_LABEL')}"
						data-testid="scrum-meetings-close-templates"
					></button>
					<div class="tasks-scrum__widget-meetings--create-element-info">
						${main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_INFO')}
					</div>
					<ul class="tasks-scrum__widget-meetings--creation-list" role="list">
						${availableEventTemplates.map(eventTemplate => this.renderEventTemplate(eventTemplate))}
					</ul>
				</div>
	
				<div
					class="tasks-scrum__widget-meetings--empty-meetings ${emptyVisibility}"
					data-testid="scrum-meetings-meetings-empty"
				>
					<div class="tasks-scrum__widget-meetings--empty-name">
						${main_core.Loc.getMessage('TSM_MEETINGS_EMPTY_TITLE')}
					</div>
					<div class="tasks-scrum__widget-meetings--empty-text">
						${main_core.Loc.getMessage('TSM_MEETINGS_EMPTY_TEXT')}
					</div>
					${availableEventTemplates.length > 0 ? main_core.Tag.render`
								<button
									type="button"
									class="tasks-scrum__widget-meetings--one-click-btn ui-qr-popupcomponentmaker__btn"
									data-testid="scrum-meetings-show-templates"
								>
									${main_core.Loc.getMessage('TSM_MEETINGS_CREATE_ONE_CLICK')}
								</button>
							` : ''}
				</div>
			</div>
		`;
			const closeButton = node.querySelector('.tasks-scrum__widget-meetings--creation-close-btn');
			const oneClickButton = node.querySelector('.tasks-scrum__widget-meetings--one-click-btn');
			const templatesNode = node.querySelector('.tasks-scrum__widget-meetings--creation-block');
			const emptyNode = node.querySelector('.tasks-scrum__widget-meetings--empty-meetings');
			main_core.Event.bind(closeButton, 'click', this.closeEventTemplates.bind(this, closeButton, templatesNode, emptyNode, listEvents.length > 0));
			if (main_core.Type.isElementNode(oneClickButton)) {
				main_core.Event.bind(oneClickButton, 'click', () => {
					main_core.Dom.addClass(templatesNode, '--visible');
					main_core.Dom.removeClass(emptyNode, '--visible');
					const firstTemplateButton = templatesNode.querySelector('.tasks-scrum__widget-meetings--create-element-action');
					if (ui_a11y.InteractivityChecker.isFocusable(firstTemplateButton)) {
						ui_a11y.FocusNavigator.focusTarget(firstTemplateButton, {
							preventScroll: false
						});
					}
				});
			}
			return node;
		}
		renderScheduledMeetings(response) {
			const todayEvent = response.data.todayEvent;
			const listEvents = response.data.listEvents;
			const todayEventVisibility = main_core.Type.isNull(todayEvent) ? '' : '--visible';
			const todayEventItem = main_core.Type.isNull(todayEvent) ? '' : main_core.Tag.render`
				<li class="tasks-scrum__widget-meetings--timetable-item">
					${this.todayEvent.render(todayEvent)}
				</li>
			`;
			this.listEvents.setTodayEvent(todayEvent);
			return main_core.Tag.render`
			<div class="tasks-scrum__widget-meetings--timetable">
				<div class="tasks-scrum__widget-meetings--timetable-container ${todayEventVisibility}">
					<div
						class="tasks-scrum__widget-meetings--timetable-title"
						id="${this.todayEventTitleId}"
					>
						${main_core.Loc.getMessage('TSM_TODAY_EVENT_TITLE')}
					</div>
					<ul
						class="tasks-scrum__widget-meetings--timetable-list"
						role="list"
						aria-labelledby="${this.todayEventTitleId}"
					>
						${todayEventItem}
					</ul>
				</div>
				${this.listEvents.render(listEvents)}
			</div>
		`;
		}
		renderEventTemplate(eventTemplate) {
			const templateNameId = `tasks-scrum-meetings-template-${eventTemplate.id}-name`;
			const templateActionId = `tasks-scrum-meetings-template-${eventTemplate.id}-action`;
			const templateHintId = `tasks-scrum-meetings-template-${eventTemplate.id}-hint`;
			const templateHint = this.getEventTemplateHintText(eventTemplate);
			const node = main_core.Tag.render`
			<li class="tasks-scrum__widget-meetings--create-element ${main_core.Text.encode(eventTemplate.uiClass)}">
				<button
					type="button"
					class="tasks-scrum__widget-meetings--create-element-action"
					data-role="create-event-template-${eventTemplate.id}"
					data-testid="scrum-meetings-template-${eventTemplate.id}"
					aria-labelledby="${templateNameId} ${templateActionId}"
					aria-describedby="${templateHintId}"
				>
					<span class="tasks-scrum__widget-meetings--create-element-title">
						<span
							class="tasks-scrum__widget-meetings--create-element-name"
							id="${templateNameId}"
						>
							${main_core.Text.encode(eventTemplate.name)}
						</span>
						<span
							class="tasks-scrum__widget-meetings--create-element-hint"
							id="${templateHintId}"
						>
							${main_core.Text.encode(templateHint)}
						</span>
					</span>
					<span class="tasks-scrum__widget-meetings--create-btn">
						<span class="ui-qr-popupcomponentmaker__btn" id="${templateActionId}">
							${main_core.Loc.getMessage('TSM_MEETINGS_CREATE_BUTTON')}
						</span>
					</span>
				</button>
			</li>
		`;
			const createButton = node.querySelector('button');
			main_core.Event.bind(createButton, 'click', this.openCalendarSidePanel.bind(this, eventTemplate, createButton));
			return node;
		}
		onShowView(baseEvent) {
			const {
				event,
				actionNode
			} = baseEvent.getData();
			this.openCalendarEvent(event, actionNode);
		}
		openCalendarEvent(event, actionNode) {
			const operation = this.beginOperation('openCalendarEvent', [actionNode, this.meetingsSectionNode]);
			this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_OPENING');
			try {
				const SliderLoader = window.top.BX?.Calendar?.SliderLoader;
				if (!main_core.Type.isFunction(SliderLoader)) {
					throw new TypeError('Calendar entry point is unavailable');
				}
				new SliderLoader(event.id, {
					entryDateFrom: new Date(event.from * 1000)
				}).show();
			} catch {
				this.handleClientError(operation, 'TSM_MEETINGS_MEETING_OPEN_ERROR', actionNode, [this.eventsStatusNode]);
				return;
			}
			this.completeOperation(operation);
			this.closeForExternalEntry();
		}
		showEventSidePanel(event) {
			const actionNode = main_core.Type.isElementNode(event.currentTarget) ? event.currentTarget : undefined;
			this.openCalendarSidePanel(undefined, actionNode);
		}
		showMenuWithEventTemplates(targetNode, calendarSettings) {
			if (this.eventTemplatesMenu && this.eventTemplatesMenu.getPopupWindow().isShown()) {
				this.eventTemplatesMenu.close();
				return;
			}
			const targetContainer = this.getPopupTargetContainer();
			if (!targetContainer) {
				return;
			}
			const eventTemplatesMenu = new main_popup.Menu({
				id: 'tsm-event-templates-menu',
				bindElement: targetNode,
				targetContainer,
				className: 'tasks-scrum__widget-meetings--menu',
				ariaLabel: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_MENU_ARIA_LABEL'),
				closeByEsc: true,
				cacheable: false,
				focusTrap: {
					initialFocus: 'first-tabbable',
					restoreFocus: this.createRestoreFocusHandler(targetNode, () => eventTemplatesMenu.getPopupWindow().getPopupContainer())
				},
				events: {
					onShow: () => {
						if (this.eventTemplatesMenu === eventTemplatesMenu) {
							this.closeErrorMessageBox();
							this.setMainPopupClosingByEsc(false);
							main_core.Dom.attr(targetNode, 'aria-expanded', 'true');
						}
					},
					onAfterShow: () => {
						if (this.eventTemplatesMenu === eventTemplatesMenu) {
							eventTemplatesMenu.getNavigation().focusFirst();
						}
					},
					onClose: () => {
						if (this.eventTemplatesMenu === eventTemplatesMenu) {
							this.setMainPopupClosingByEsc(this.errorMessageBox === null);
							main_core.Dom.attr(targetNode, 'aria-expanded', 'false');
						}
					},
					onDestroy: () => this.handleEventTemplatesMenuDestroy(eventTemplatesMenu, targetNode)
				}
			});
			this.eventTemplatesMenu = eventTemplatesMenu;
			this.eventTemplatesMenuButton = targetNode;
			eventTemplatesMenu.addMenuItem({
				text: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_BLANK'),
				delimiter: true
			});
			this.getEventTemplates(calendarSettings).forEach(eventTemplate => {
				eventTemplatesMenu.addMenuItem({
					text: eventTemplate.name,
					attrs: {
						'data-testid': `scrum-meetings-template-menu-${eventTemplate.id}`
					},
					onclick: (event, menuItem) => {
						menuItem.getMenuWindow().close();
						this.openCalendarSidePanel(eventTemplate, targetNode);
					}
				});
			});
			eventTemplatesMenu.show();
			this.bindEventTemplatesMenuResize(eventTemplatesMenu);
		}
		handleEventTemplatesMenuDestroy(menu, targetNode) {
			if (this.eventTemplatesMenu !== menu) {
				return;
			}
			this.unbindEventTemplatesMenuResize();
			this.setMainPopupClosingByEsc(this.errorMessageBox === null);
			main_core.Dom.attr(targetNode, 'aria-expanded', 'false');
			this.eventTemplatesMenu = null;
			this.eventTemplatesMenuButton = null;
		}
		bindEventTemplatesMenuResize(menu) {
			this.unbindEventTemplatesMenuResize();
			const naturalWidth = menu.getPopupWindow().getPopupContainer().offsetWidth;
			if (!main_core.Type.isNumber(naturalWidth) || naturalWidth <= 0) {
				return;
			}
			this.eventTemplatesMenuNaturalWidth = naturalWidth;
			this.eventTemplatesMenuResizeTarget = window.visualViewport ?? window;
			this.eventTemplatesMenuResizeHandler = () => this.adjustEventTemplatesMenuToViewport(menu);
			main_core.Event.bind(this.eventTemplatesMenuResizeTarget, 'resize', this.eventTemplatesMenuResizeHandler);
			this.adjustEventTemplatesMenuToViewport(menu);
		}
		adjustEventTemplatesMenuToViewport(menu) {
			const popup = menu.getPopupWindow();
			const availableWidth = this.getAvailableViewportWidth();
			if (this.eventTemplatesMenu !== menu || popup.isDestroyed() || !popup.isShown() || availableWidth === null || !main_core.Type.isNumber(this.eventTemplatesMenuNaturalWidth)) {
				return;
			}
			const menuWidth = Math.min(this.eventTemplatesMenuNaturalWidth, availableWidth);
			main_core.Dom.toggleClass(popup.getPopupContainer(), '--narrow', menuWidth < this.eventTemplatesMenuNaturalWidth);
			popup.setWidth(menuWidth);
			popup.adjustPosition({
				forceBindPosition: true
			});
			this.keepPopupInsideViewport(popup);
			this.limitPopupHeightToViewport(popup);
		}
		unbindEventTemplatesMenuResize() {
			if (this.eventTemplatesMenuResizeTarget && this.eventTemplatesMenuResizeHandler) {
				main_core.Event.unbind(this.eventTemplatesMenuResizeTarget, 'resize', this.eventTemplatesMenuResizeHandler);
			}
			this.eventTemplatesMenuNaturalWidth = null;
			this.eventTemplatesMenuResizeTarget = null;
			this.eventTemplatesMenuResizeHandler = null;
		}
		setMainPopupClosingByEsc(enable) {
			if (this.popup && !this.popup.isDestroyed()) {
				this.popup.setClosingByEsc(enable);
			}
		}
		openCalendarSidePanel(eventTemplate, actionNode) {
			this.sendCreateEventAnalytics();
			const operation = this.beginOperation('openCalendarSidePanel', [actionNode, this.meetingsSectionNode]);
			this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_OPENING');
			const participantsEntityList = eventTemplate ? eventTemplate.roles : [];
			const formData = eventTemplate ? {
				name: eventTemplate.name,
				description: eventTemplate.desc,
				from: eventTemplate.from,
				to: eventTemplate.to,
				color: eventTemplate.color,
				rrule: eventTemplate.rrule
			} : {
				name: '',
				description: '',
				color: '#86b100'
			};
			const sliderId = main_core.Text.getRandom();
			let eventSubscription = null;
			try {
				const eventEmitter = top.BX?.Event?.EventEmitter;
				const SliderLoader = window.top.BX?.Calendar?.SliderLoader;
				if (!main_core.Type.isFunction(SliderLoader) || !eventEmitter) {
					throw new TypeError('Calendar entry point is unavailable');
				}
				eventSubscription = createCalendarEventSubscription(eventEmitter, sliderId, data => {
					if (eventTemplate) {
						this.requestSender.saveEventInfo({
							groupId: this.groupId,
							templateId: eventTemplate.id,
							eventId: data.responseData.entryId
						}).catch(response => {
							this.requestSender.showErrorAlert(response, undefined, this.getErrorContext());
						});
					}
				});
				eventSubscription.subscribe();
				showCalendarSlider(SliderLoader, sliderId, formData, participantsEntityList, this.groupId);
			} catch {
				eventSubscription?.unsubscribe();
				this.handleClientError(operation, 'TSM_MEETINGS_MEETING_OPEN_ERROR', actionNode, [this.eventsStatusNode]);
				return;
			}
			this.completeOperation(operation);
			this.closeForExternalEntry();
		}
		closeEventTemplates(closeButton, templatesNode, emptyNode, hasEvents) {
			if (this.operationTokens.has('closeTemplates')) {
				return;
			}
			const operation = this.beginOperation('closeTemplates', [closeButton, templatesNode]);
			this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_TEMPLATES_CLOSING');
			this.requestSender.closeTemplates({
				groupId: this.groupId
			}).then(() => {
				if (!this.completeOperation(operation)) {
					return;
				}
				const activeElement = templatesNode.ownerDocument.activeElement;
				const focusLeavesWithTemplates = main_core.Type.isElementNode(activeElement) && templatesNode.contains(activeElement);
				main_core.Dom.removeClass(templatesNode, '--visible');
				if (!hasEvents) {
					main_core.Dom.addClass(emptyNode, '--visible');
				}
				this.clearSectionStatuses([this.eventsStatusNode]);
				if (focusLeavesWithTemplates) {
					this.focusMainCreateAction();
				}
			}).catch(errorResponse => {
				this.handleRequestError(operation, errorResponse, 'TSM_MEETINGS_TEMPLATES_HIDE_ERROR', closeButton, [this.eventsStatusNode]);
			});
		}
		openSurface() {
			this.surfaceGeneration += 1;
			this.invalidateOperations();
			this.refreshTitleIds();
			return this.surfaceGeneration;
		}
		isSurfaceCurrent(surfaceGeneration) {
			return this.surfaceGeneration === surfaceGeneration && this.popup !== null && !this.popup.isDestroyed();
		}
		handlePopupClose(popup, surfaceGeneration) {
			if (this.popup !== popup || this.surfaceGeneration !== surfaceGeneration) {
				return;
			}
			this.unbindPopupResize();
			this.closeEventTemplatesMenu();
			this.closeErrorMessageBox();
			this.surfaceGeneration += 1;
			this.invalidateOperations();
		}
		handlePopupDestroy(popup, liveAnnouncer) {
			liveAnnouncer?.destroy();
			if (this.popup !== popup) {
				return;
			}
			this.unbindPopupResize();
			this.surfaceGeneration += 1;
			this.invalidateOperations();
			this.closeEventTemplatesMenu();
			this.closeErrorMessageBox();
			this.unbindContentEvents(this.popupContentNode);
			this.menu = null;
			this.popup = null;
			this.popupContentNode = null;
			this.meetingsNode = null;
			this.chatsNode = null;
			this.meetingsSectionNode = null;
			this.chatsSectionNode = null;
			this.eventsStatusNode = null;
			this.chatsStatusNode = null;
			this.popupRestoreFocusTarget = null;
			if (this.liveAnnouncer === liveAnnouncer) {
				this.liveAnnouncer = null;
			}
		}
		bindPopupResize(popup) {
			this.unbindPopupResize();
			const naturalWidth = popup.getPopupContainer().offsetWidth;
			if (!main_core.Type.isNumber(naturalWidth) || naturalWidth <= 0) {
				return;
			}
			this.popupNaturalWidth = naturalWidth;
			this.popupResizeTarget = window.visualViewport ?? window;
			this.popupResizeHandler = () => this.adjustPopupToViewport(popup);
			main_core.Event.bind(this.popupResizeTarget, 'resize', this.popupResizeHandler);
			this.adjustPopupToViewport(popup);
		}
		adjustPopupToViewport(popup) {
			if (this.popup !== popup || popup.isDestroyed() || !popup.isShown() || !main_core.Type.isNumber(this.popupNaturalWidth)) {
				return;
			}
			const availableWidth = this.getAvailableViewportWidth();
			if (availableWidth === null) {
				return;
			}
			const popupWidth = Math.min(this.popupNaturalWidth, availableWidth);
			main_core.Dom.toggleClass(popup.getPopupContainer(), '--narrow', popupWidth < this.popupNaturalWidth);
			popup.setWidth(popupWidth);
			popup.adjustPosition({
				forceBindPosition: true
			});
			this.keepPopupInsideViewport(popup);
			this.limitPopupHeightToViewport(popup);
			this.schedulePopupOverlayResize(popup);
		}
		getAvailableViewportWidth() {
			const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
			if (!main_core.Type.isNumber(viewportWidth)) {
				return null;
			}
			return Math.max(0, viewportWidth - POPUP_VIEWPORT_MARGIN * 2);
		}
		limitPopupHeightToViewport(popup) {
			const popupContainer = popup.getPopupContainer();
			const popupWindow = popupContainer.ownerDocument.defaultView;
			if (!popupWindow) {
				return;
			}
			const viewportTop = popupWindow.visualViewport?.offsetTop ?? 0;
			const viewportHeight = popupWindow.visualViewport?.height ?? popupWindow.innerHeight;
			if (!main_core.Type.isNumber(viewportHeight)) {
				return;
			}
			const viewportBottom = viewportTop + viewportHeight;
			const heightWithinViewport = Math.max(viewportHeight - POPUP_VIEWPORT_MARGIN * 2, 0);
			const wantedHeight = Math.min(POPUP_MIN_VIEWPORT_HEIGHT, heightWithinViewport);
			const heightBelowTop = viewportBottom - popupContainer.getBoundingClientRect().top - POPUP_VIEWPORT_MARGIN;
			if (heightBelowTop < wantedHeight) {
				this.movePopupUp(popupContainer, popupWindow, wantedHeight - heightBelowTop, viewportTop);
			}
			const availableHeight = viewportBottom - popupContainer.getBoundingClientRect().top - POPUP_VIEWPORT_MARGIN;
			main_core.Dom.style(popupContainer, 'maxHeight', `${Math.max(availableHeight, 0)}px`);
		}
		movePopupUp(popupContainer, popupWindow, distance, viewportTop) {
			const popupTop = popupContainer.getBoundingClientRect().top;
			const shift = Math.min(distance, popupTop - viewportTop - POPUP_VIEWPORT_MARGIN);
			if (shift <= 0) {
				return;
			}
			const currentTop = Number.parseFloat(popupWindow.getComputedStyle(popupContainer).getPropertyValue('top'));
			if (Number.isFinite(currentTop)) {
				main_core.Dom.style(popupContainer, 'top', `${currentTop - shift}px`);
			}
		}
		keepPopupInsideViewport(popup) {
			const popupContainer = popup.getPopupContainer();
			const popupWindow = popupContainer.ownerDocument.defaultView;
			if (!popupWindow) {
				return;
			}
			const viewportLeft = popupWindow.visualViewport?.offsetLeft ?? 0;
			const viewportWidth = popupWindow.visualViewport?.width ?? popupWindow.innerWidth;
			const viewportRight = viewportLeft + viewportWidth;
			const popupRect = popupContainer.getBoundingClientRect();
			let correction = 0;
			if (popupRect.left < viewportLeft + POPUP_VIEWPORT_MARGIN) {
				correction = viewportLeft + POPUP_VIEWPORT_MARGIN - popupRect.left;
			} else if (popupRect.right > viewportRight - POPUP_VIEWPORT_MARGIN) {
				correction = viewportRight - POPUP_VIEWPORT_MARGIN - popupRect.right;
			}
			const popupLeft = Number.parseFloat(popupWindow.getComputedStyle(popupContainer).getPropertyValue('left'));
			if (correction !== 0 && Number.isFinite(popupLeft)) {
				main_core.Dom.style(popupContainer, 'left', `${popupLeft + correction}px`);
			}
		}
		schedulePopupOverlayResize(popup) {
			if (this.popupOverlayResizeFrame !== null) {
				window.cancelAnimationFrame(this.popupOverlayResizeFrame);
			}
			this.popupOverlayResizeFrame = window.requestAnimationFrame(() => {
				this.popupOverlayResizeFrame = null;
				if (this.popup !== popup || popup.isDestroyed() || !popup.isShown() || !popup.hasOverlay()) {
					return;
				}
				popup.hideOverlay();
				popup.resizeOverlay();
				popup.showOverlay();
			});
		}
		unbindPopupResize() {
			if (this.popupResizeTarget && this.popupResizeHandler) {
				main_core.Event.unbind(this.popupResizeTarget, 'resize', this.popupResizeHandler);
			}
			if (this.popupOverlayResizeFrame !== null) {
				window.cancelAnimationFrame(this.popupOverlayResizeFrame);
			}
			this.popupNaturalWidth = null;
			this.popupResizeTarget = null;
			this.popupResizeHandler = null;
			this.popupOverlayResizeFrame = null;
		}
		closeEventTemplatesMenu() {
			if (!this.eventTemplatesMenu) {
				return;
			}
			const eventTemplatesMenu = this.eventTemplatesMenu;
			eventTemplatesMenu.getFocusTrap()?.setRestoreFocus(false);
			this.unbindEventTemplatesMenuResize();
			if (this.eventTemplatesMenuButton) {
				main_core.Dom.attr(this.eventTemplatesMenuButton, 'aria-expanded', 'false');
			}
			this.eventTemplatesMenu = null;
			this.eventTemplatesMenuButton = null;
			eventTemplatesMenu.destroy();
		}
		getInitialFocusTarget(popup, surfaceGeneration) {
			if (!this.isSurfaceCurrent(surfaceGeneration) || this.popup !== popup) {
				return null;
			}
			const createButton = this.popupContentNode?.querySelector('[data-role="create-default-event"]');
			if (ui_a11y.InteractivityChecker.isFocusable(createButton)) {
				return createButton;
			}
			return ui_a11y.InteractivityChecker.isFocusable(this.popupContentNode) ? this.popupContentNode : null;
		}
		getPopupOpener(targetNode) {
			return targetNode.closest('[data-id="spaces-scrum-video-call-menu"]') ?? targetNode;
		}
		getRestoreFocusTarget(targetNode) {
			const opener = this.getPopupOpener(targetNode);
			return ui_a11y.InteractivityChecker.isFocusable(opener) ? opener : null;
		}
		focusLoadedContent(popup, surfaceGeneration) {
			if (!this.isSurfaceCurrent(surfaceGeneration) || this.popup !== popup) {
				return;
			}
			const popupContainer = popup.getPopupContainer();
			const activeElement = popupContainer.ownerDocument.activeElement;
			const focusIsAtFallback = activeElement === popupContainer || activeElement === this.popupContentNode;
			if (!focusIsAtFallback) {
				return;
			}
			const target = this.getInitialFocusTarget(popup, surfaceGeneration);
			if (target) {
				ui_a11y.FocusNavigator.focusTarget(target, {
					preventScroll: false
				});
			}
		}
		createRestoreFocusHandler(targetNode, getPopupContainer) {
			const popupOpener = this.getPopupOpener(targetNode);
			const ownerDocument = popupOpener.ownerDocument;
			const openingContext = popupOpener.parentElement;
			return () => {
				const popupContainer = getPopupContainer();
				const activeElement = ownerDocument.activeElement;
				if (ui_a11y.InteractivityChecker.isFocusable(activeElement) && !popupContainer?.contains(activeElement)) {
					return activeElement;
				}
				const opener = this.getRestoreFocusTarget(popupOpener);
				if (opener) {
					return opener;
				}
				if (!openingContext?.isConnected || openingContext === ownerDocument.body || openingContext === ownerDocument.documentElement || openingContext.closest('[inert], [aria-hidden="true"]')) {
					return null;
				}
				if (ui_a11y.InteractivityChecker.isFocusable(openingContext)) {
					return openingContext;
				}
				return ui_a11y.FocusNavigator.getFirst(openingContext, {
					accept: node => !node.closest('[aria-hidden="true"]') && !popupContainer?.contains(node)
				});
			};
		}
		focusMainCreateAction() {
			const createButton = this.popupContentNode?.querySelector('[data-role="create-default-event"]');
			if (ui_a11y.InteractivityChecker.isFocusable(createButton)) {
				ui_a11y.FocusNavigator.focusTarget(createButton, {
					preventScroll: false
				});
			}
		}
		getPopupTargetContainer() {
			if (!this.popup || this.popup.isDestroyed()) {
				return null;
			}
			return this.popup.getPopupContainer();
		}
		beginOperation(action, busyTargets, cleanup) {
			const previousOperation = this.operationTokens.get(action);
			if (previousOperation) {
				this.clearOperation(previousOperation);
			}
			const operationGeneration = (this.operationGenerations.get(action) || 0) + 1;
			this.operationGenerations.set(action, operationGeneration);
			const operation = {
				action,
				surfaceGeneration: this.surfaceGeneration,
				operationGeneration,
				busyTargets: busyTargets.filter(target => main_core.Type.isElementNode(target) && target.isConnected),
				cleanup
			};
			this.operationTokens.set(action, operation);
			operation.busyTargets.forEach(target => {
				this.busyOwners.set(target, operation);
				main_core.Dom.attr(target, 'aria-busy', 'true');
			});
			return operation;
		}
		isOperationCurrent(operation) {
			return this.isSurfaceCurrent(operation.surfaceGeneration) && this.operationGenerations.get(operation.action) === operation.operationGeneration && this.operationTokens.get(operation.action) === operation;
		}
		completeOperation(operation) {
			if (!this.isOperationCurrent(operation)) {
				return false;
			}
			this.clearOperation(operation);
			this.operationTokens.delete(operation.action);
			return true;
		}
		clearOperation(operation) {
			if (this.clearedOperations.has(operation)) {
				return;
			}
			this.clearedOperations.add(operation);
			operation.busyTargets.forEach(target => {
				if (this.busyOwners.get(target) === operation) {
					this.busyOwners.delete(target);
					main_core.Dom.attr(target, 'aria-busy', null);
				}
			});
			if (main_core.Type.isFunction(operation.cleanup)) {
				operation.cleanup();
			}
		}
		invalidateOperations() {
			this.operationTokens.forEach(operation => {
				this.clearOperation(operation);
			});
			this.operationTokens.clear();
		}
		handleRequestError(operation, response, announcementKey, focusTarget, statusNodes = []) {
			if (!this.completeOperation(operation)) {
				return;
			}
			this.clearSectionStatuses(statusNodes);
			this.announce(announcementKey, {}, 'assertive');
			this.requestSender.showErrorAlert(response, undefined, this.getErrorContext(focusTarget));
		}
		handleClientError(operation, messageKey, focusTarget, statusNodes = []) {
			if (!this.completeOperation(operation)) {
				return;
			}
			const message = main_core.Loc.getMessage(messageKey);
			this.clearSectionStatuses(statusNodes);
			this.announce(messageKey, {}, 'assertive');
			this.requestSender.showError(message, main_core.Loc.getMessage('TSM_MEETINGS_ERROR_POPUP_TITLE'), this.getErrorContext(focusTarget));
		}
		getErrorContext(focusTarget) {
			const targetContainer = this.getPopupTargetContainer();
			const fallbackTarget = this.getInitialFocusTarget(this.popup, this.surfaceGeneration);
			return {
				targetContainer,
				trigger: ui_a11y.InteractivityChecker.isFocusable(focusTarget) ? focusTarget : fallbackTarget,
				onShow: messageBox => {
					this.closeEventTemplatesMenu();
					this.closeErrorMessageBox();
					this.errorMessageBox = messageBox;
					this.setMainPopupClosingByEsc(false);
				},
				onClose: messageBox => {
					if (this.errorMessageBox === messageBox) {
						this.errorMessageBox = null;
						this.setMainPopupClosingByEsc(this.eventTemplatesMenu === null);
					}
				}
			};
		}
		closeErrorMessageBox() {
			if (!this.errorMessageBox) {
				return;
			}
			const popup = this.errorMessageBox.getPopupWindow();
			this.errorMessageBox = null;
			popup.getFocusTrap()?.setRestoreFocus(false);
			popup.destroy();
		}
		announce(messageKey, replacements = {}, politeness = 'polite') {
			const message = main_core.Loc.getMessage(messageKey, replacements);
			if (this.liveAnnouncer && main_core.Type.isStringFilled(message)) {
				this.liveAnnouncer.announce(message, politeness);
			}
		}
		setSectionStatus(statusNode, messageKey, replacements = {}) {
			if (!main_core.Type.isElementNode(statusNode)) {
				return;
			}
			const message = main_core.Loc.getMessage(messageKey, replacements);
			const sectionStatusNode = statusNode;
			sectionStatusNode.textContent = main_core.Type.isString(message) ? message : '';
		}
		clearSectionStatuses(statusNodes) {
			statusNodes.forEach(statusNode => {
				if (main_core.Type.isElementNode(statusNode)) {
					const sectionStatusNode = statusNode;
					sectionStatusNode.textContent = '';
				}
			});
		}
		closeForExternalEntry() {
			if (!this.popup || this.popup.isDestroyed() || !this.popup.isShown()) {
				return;
			}
			this.blockExternalFocusRestore();
			this.popup.getFocusTrap()?.setRestoreFocus(false);
			this.closeEventTemplatesMenu();
			this.menu.close();
		}
		blockExternalFocusRestore() {
			this.clearExternalFocusRestoreGuard();
			const targetNode = this.popupRestoreFocusTarget;
			const popupContainer = this.popup?.getPopupContainer();
			if (!main_core.Type.isElementNode(targetNode) || !main_core.Type.isElementNode(popupContainer)) {
				return;
			}
			const ownerDocument = targetNode.ownerDocument;
			const restoreHandler = event => {
				event.preventDefault();
				this.clearExternalFocusRestoreGuard();
			};
			const focusHandler = event => {
				const focusTarget = event.target;
				if (main_core.Type.isElementNode(focusTarget) && focusTarget !== ownerDocument.body && !popupContainer.contains(focusTarget)) {
					this.clearExternalFocusRestoreGuard();
				}
			};
			this.externalFocusRestoreGuard = {
				targetNode,
				ownerDocument,
				restoreHandler,
				focusHandler
			};
			main_core.Event.bind(targetNode, ui_a11y.RESTORE_FOCUS_EVENT, restoreHandler);
			main_core.Event.bind(ownerDocument, 'focusin', focusHandler);
		}
		clearExternalFocusRestoreGuard() {
			if (!this.externalFocusRestoreGuard) {
				return;
			}
			const guard = this.externalFocusRestoreGuard;
			this.externalFocusRestoreGuard = null;
			main_core.Event.unbind(guard.targetNode, ui_a11y.RESTORE_FOCUS_EVENT, guard.restoreHandler);
			main_core.Event.unbind(guard.ownerDocument, 'focusin', guard.focusHandler);
		}
		unbindContentEvents(contentNode) {
			if (!main_core.Type.isElementNode(contentNode)) {
				return;
			}
			main_core.Event.unbindAll(contentNode);
			contentNode.querySelectorAll('*').forEach(node => main_core.Event.unbindAll(node));
		}
		sendOpenSectionAnalytics() {
			return this.sendAnalytics({
				event: 'open_section',
				cSection: 'project',
				cSubSection: 'meeting',
				cElement: 'meeting_button',
				projectId: this.groupId,
				status: 'success'
			});
		}
		sendCreateEventAnalytics() {
			return this.sendAnalytics({
				event: 'click_create_event',
				cSection: 'project',
				cSubSection: 'project_header',
				cElement: 'slider',
				projectId: this.groupId,
				status: 'success'
			});
		}
		sendAnalytics(eventData) {
			try {
				const analytics = globalThis.BX?.Calendar?.Analytics?.Analytics;
				if (!main_core.Type.isFunction(analytics?.sendEvent)) {
					return Promise.resolve();
				}
				return Promise.resolve(analytics.sendEvent({
					...eventData,
					userType: this.getAnalyticsUserType()
				})).catch(() => {});
			} catch {
				return Promise.resolve();
			}
		}
		getAnalyticsUserType() {
			try {
				const settings = main_core.Extension.getSettings('socialnetwork.v2.lib.event-sender') ?? {};
				return main_core.Type.isStringFilled(settings.userType) ? settings.userType : null;
			} catch {
				return null;
			}
		}
		getEventTemplates(calendarSettings) {
			const daysNumberMap = {
				MO: 1,
				TU: 2,
				WE: 3,
				TH: 4,
				FR: 5,
				SA: 6,
				SU: 7
			};
			const weekStartDay = calendarSettings.weekStart[Object.keys(calendarSettings.weekStart)[0]];
			const weekStartDayNumber = daysNumberMap[weekStartDay];
			return new Set([createDailyEventTemplate(this.groupId, calendarSettings), createRecurringEventTemplate({
				id: 'planning',
				name: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_PLANNING'),
				hint: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_PLANNING'),
				uiClass: 'widget-meetings__sprint-planning',
				color: '#DA51D4',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: true,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this)
			}), createRecurringEventTemplate({
				id: 'review',
				name: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_REVIEW'),
				hint: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_REVIEW'),
				uiClass: 'widget-meetings__sprint-review',
				color: '#FF5752',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: true,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this)
			}), createRecurringEventTemplate({
				id: 'retrospective',
				name: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_RETROSPECTIVE'),
				hint: main_core.Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_RETROSPECTIVE'),
				uiClass: 'widget-meetings__sprint-retrospective',
				color: '#FF5752',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: false,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this)
			})]);
		}
		getAvailableEventTemplates(calendarSettings, mapCreatedEvents) {
			const eventTemplates = [...this.getEventTemplates(calendarSettings).values()];
			if (main_core.Type.isArray(mapCreatedEvents) || !main_core.Type.isPlainObject(mapCreatedEvents)) {
				return eventTemplates;
			}
			return eventTemplates.filter(eventTemplate => {
				return main_core.Type.isUndefined(mapCreatedEvents[eventTemplate.id]);
			});
		}
		getNextWeekStartDate(weekStartDayNumber) {
			const date = new Date();
			const targetDate = new Date();
			const delta = weekStartDayNumber - date.getDay();
			if (delta >= 0) {
				targetDate.setDate(date.getDate() + delta);
			} else {
				targetDate.setDate(date.getDate() + 7 + delta);
			}
			return targetDate;
		}
		getEventTemplateHintText(eventTemplate) {
			if (!main_core.Type.isStringFilled(eventTemplate.hint)) {
				return '';
			}
			const hintText = main_core.Text.decode(eventTemplate.hint.replaceAll(/<[^>]*>/g, '')).trim();
			if (!hintText.startsWith(eventTemplate.name)) {
				return hintText;
			}
			return hintText.slice(eventTemplate.name.length).replace(/^\s*[–—-]\s*/, '').trim();
		}
	}

	exports.Meetings = Meetings;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX, BX.Main, BX.UI.Accessibility, BX.UI, BX.UI.Dialogs);
//# sourceMappingURL=meetings.bundle.js.map
