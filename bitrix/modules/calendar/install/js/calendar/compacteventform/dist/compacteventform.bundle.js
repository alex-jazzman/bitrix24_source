/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_buttons, main_core, main_core_events, calendar_util, main_popup, calendar_controls, calendar_entry, calendar_sectionmanager, ui_analytics, ui_dialogs_messagebox, calendar_entityrelation) {
	'use strict';

	class CompactEventForm extends main_core_events.EventEmitter {
		static VIEW_MODE = 'view';
		static EDIT_MODE = 'edit';
		static USER_URL = '/company/personal/user/#USER_ID#/';
		STATE = {
			READY: 1,
			REQUEST: 2,
			ERROR: 3
		};
		zIndex = 1200;
		Z_INDEX_OFFSET = -1e3;
		userSettings = '';
		DOM = {};
		displayed = false;
		sections = [];
		sectionIndex = {};
		trackingUsersList = [];
		checkDataBeforeCloseMode = true;
		CHECK_CHANGES_DELAY = 500;
		RELOAD_DATA_DELAY = 500;
		excludedUsers = [];
		meetingStatusRequestInProgress = false;
		meetingStatusRequestSeq = 0;
		plannerLimitHint = null;
		checkForChangesTimer = null;
		openingGeneration = 0;
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.Calendar.CompactEventForm');
			this.BX = calendar_util.Util.getBX();
			this.userId = parseInt(options.userId, 10) || calendar_util.Util.getCurrentUserId();
			this.type = options.type || 'user';
			this.isLocationCalendar = options.isLocationCalendar || false;
			this.calendarContext = options.calendarContext || null;
			this.ownerId = options.ownerId || this.userId;
			this.isCollabUser = calendar_util.Util.getCalendarContext().isCollabUser || false;
			this.checkForChangesDebounce = this.scheduleCheckForChanges.bind(this);
			this.reloadEntryDataDebounce = main_core.Runtime.debounce(this.reloadEntryData, this.RELOAD_DATA_DELAY, this);
			this.checkOutsideClickClose = this.checkOutsideClickClose.bind(this);
			this.outsideMouseDownClose = this.outsideMouseDownClose.bind(this);
			this.keyHandler = this.handleKeyPress.bind(this);
			this.handlePlannerLimitStateChangeBind = this.handlePlannerLimitStateChange.bind(this);
			this.lastUsedSaveOptions = {};
		}
		show(mode = CompactEventForm.EDIT_MODE, params = {}) {
			this.openingGeneration++;
			this.clearCheckForChangesTimer();
			this.destroyPlannerLimitControls();
			this.setParams(params);
			this.setMode(mode);
			this.state = this.STATE.READY;
			this.meetingStatusRequestInProgress = false;
			this.meetingStatusRequestSeq++;
			this.popupId = `compact-event-form-${Math.round(Math.random() * 100_000)}`;
			if (this.popup) {
				this.popup.destroy();
			}
			this.popup = this.getPopup(params);
			main_core.Dom.attr(this.popup.popupContainer, 'data-testid', 'calendar-compact-form-popup');

			// Small hack to use transparent titlebar to drag&drop popup
			main_core.Dom.addClass(this.popup.titleBar, 'calendar-add-popup-titlebar');
			main_core.Dom.removeClass(this.popup.popupContainer, 'popup-window-with-titlebar');
			main_core.Dom.removeClass(this.popup.closeIcon, 'popup-window-titlebar-close-icon');
			main_core.Event.bind(document, 'mousedown', this.outsideMouseDownClose);
			main_core.Event.bind(document, 'mouseup', this.checkOutsideClickClose);
			main_core.Event.bind(document, 'keydown', this.keyHandler);
			main_core.Event.bind(this.popup.popupContainer, 'transitionend', () => {
				main_core.Dom.removeClass(this.popup.popupContainer, 'calendar-simple-view-popup-show');
			});

			// Fulfill previous deletions to avoid data inconsistency
			if (this.isEditMode()) {
				calendar_entry.EntryManager.doDelayedActions();
			}
			if (this.isViewMode() && !this.isLocationMode()) {
				this.sendOpenViewCardAnalytics();
			}
			return this.prepareData().then(() => {
				if (this.isLocationMode()) {
					this.setFormValuesLocation();
				} else {
					this.setFormValues();
				}
				this.popup.show();
				if (this.hasToOpenPlannerInDefault()) {
					this.userPlannerSelector.showPlanner();
				}
				if (this.isTitleOverflowing()) {
					this.DOM.titleInput.title = this.entry.name;
				}
				this.checkDataBeforeCloseMode = true;
				if (this.canDo('edit') && this.DOM.titleInput && mode === CompactEventForm.EDIT_MODE) {
					this.DOM.titleInput.focus();
					this.DOM.titleInput.select();
				}
				this.displayed = true;
				if (this.getMode() === CompactEventForm.VIEW_MODE) {
					calendar_util.Util.sendAnalyticLabel({
						calendarAction: 'view_event',
						formType: 'compact'
					});
					this.popup.getButtons()[0].button.focus();
				}
				if (this.getMode() === CompactEventForm.EDIT_MODE && !this.userPlannerSelector.isPlannerDisplayed()) {
					this.userPlannerSelector.checkBusyTime();
				}
			}).catch(error => {
				console.error('Calendar. CompactEventForm: the form could not be opened', error);
				this.abortWithoutConfirm();
				throw error;
			});
		}
		getPopup(params) {
			return new main_popup.Popup(this.popupId, params.bindNode, {
				zIndex: this.zIndex + this.Z_INDEX_OFFSET,
				closeByEsc: true,
				offsetTop: 0,
				offsetLeft: 0,
				closeIcon: true,
				titleBar: true,
				draggable: {
					restrict: true
				},
				resizable: false,
				lightShadow: true,
				className: 'calendar-simple-view-popup calendar-simple-view-popup-show',
				cacheable: false,
				content: this.isLocationMode() ? this.getPopupContentLocation() : this.getPopupContentCalendar(),
				buttons: this.getButtons(),
				events: {
					onPopupClose: this.close.bind(this)
				}
			});
		}
		isShown() {
			return this.displayed;
		}
		close(fromButton = true, fromPopup = false) {
			if (!fromButton && !this.checkTopSlider()) {
				if (this.popup) {
					this.popup.destroyed = true;
					setTimeout(() => {
						this.popup.destroyed = false;
					}, 0);
				}
				return;
			}
			if (this.getMode() === CompactEventForm.EDIT_MODE && !fromPopup && this.checkDataBeforeCloseMode && this.formDataChanged()) {
				if (this.checkTopSlider()) {
					this.showConfirmClosePopup();
				}

				// Workaround to prevent form closing even if user don't want to and presses "cancel" in confirm
				if (this.popup) {
					this.popup.destroyed = true;
					setTimeout(() => {
						this.popup.destroyed = false;
					}, 0);
				}
				return;
			}
			const wasShown = this.isShown();
			this.openingGeneration++;
			this.clearCheckForChangesTimer();
			this.displayed = false;
			this.emit('onClose');
			main_core.Event.unbind(document, 'mousedown', this.outsideMouseDownClose);
			main_core.Event.unbind(document, 'mouseup', this.checkOutsideClickClose);
			main_core.Event.unbind(document, 'keydown', this.keyHandler);
			this.destroyPlannerLimitControls();
			if (this.popup) {
				this.popup.destroy();
			}
			if (calendar_controls.Location) {
				calendar_controls.Location.setCurrentCapacity(0);
			}
			calendar_util.Util.clearPlannerWatches();
			if (wasShown) {
				calendar_util.Util.closeAllPopups();
			}
		}

		// `fromPopup` skips the unsaved changes confirmation: a form that never opened has nothing to confirm
		abortWithoutConfirm() {
			this.close(true, true);
		}
		destroyPlannerLimitControls() {
			if (this.userPlannerSelector) {
				this.userPlannerSelector.unsubscribe('onPlannerLimitStateChange', this.handlePlannerLimitStateChangeBind);
				this.userPlannerSelector.destroy();
				this.userPlannerSelector = null;
			}
			this.plannerLimitHint?.destroy();
			this.plannerLimitHint = null;
		}
		getPopupContentCalendar() {
			this.DOM.wrap = main_core.Tag.render`<div class="calendar-add-popup-wrap" data-testid="calendar-compact-form">
			${this.DOM.titleOuterWrap = main_core.Tag.render`
			<div class="calendar-field-container calendar-field-container-string-select">
				<div class="calendar-field-block">
					${this.getEntryCounter()}
					${this.getTitleControl()}
					${this.getTitleFade()}
					${this.getColorControl()}
				</div>
			</div>`}
			<div class="calendar-field-container calendar-field-container-choice">
				${this.getSectionControl('textselect')}
			</div>

			${this.getDateTimeControl()}
			${this.getUserPlannerSelector()}

			<div class="calendar-field-container calendar-field-container-info">
				${this.getTypeInfoControl()}
				${this.getLocationControl()}
				${this.DOM.remindersOuterWrap = main_core.Tag.render`
				<div class="calendar-field-block">
					<div class="calendar-field-title">${main_core.Loc.getMessage('EC_REMIND_LABEL')}:</div>
					${this.createRemindersControl()}
				</div>`}
				${this.getRRuleInfoControl()}
			</div>

			${this.getGuestLinkControl()}
			${this.getRelationControl()}
		</div>`;
			return this.DOM.wrap;
		}
		getPopupContentLocation() {
			this.DOM.wrap = main_core.Tag.render`<div class="calendar-add-popup-wrap" data-testid="calendar-compact-form">
			${this.DOM.titleOuterWrap = main_core.Tag.render`
			<div class="calendar-field-container calendar-field-container-string-select">
				<div class="calendar-field-block">
					${this.getTitleControlLocation()}
					${this.getTitleFade()}
					${this.getColorControlsLocationView()}
				</div>
			</div>`}
			<div class="calendar-field-container calendar-field-container-choice">
				${this.getSectionControl('location')}
			</div>
			${this.getDateTimeControl()}
			
		</div>`;
			if (this.entry.id !== this.entry.parentId) {
				this.DOM.wrap.appendChild(main_core.Tag.render`
				${this.getHostControl()}
			`);
			}
			return this.DOM.wrap;
		}
		getButtons() {
			let buttons = [];
			if (this.isLocationMode()) {
				buttons = this.getLocationModeButtons();
			} else if (this.isInvitedMode()) {
				buttons = this.getInvitedButtons();
			} else if (this.isEditMode()) {
				buttons = this.getEditModeButtons();
			} else if (this.isViewMode()) {
				buttons = this.getViewModeButtons();
			}
			if (buttons.length > 3) {
				const firstTwoButtons = buttons.slice(0, 2);
				const menuButtons = buttons.slice(2);
				buttons = [...firstTwoButtons, this.getMoreButton(menuButtons)];
			}
			if (buttons.length > 2) {
				buttons[1].button.className = 'ui-btn ui-btn-light-border';
			}
			return buttons;
		}
		getLocationModeButtons() {
			// if (this.entry.id === this.entry.parentId)
			// {
			// 	return [
			// 		new BX.UI.Button({
			// 			className: 'ui-btn ui-btn-disabled',
			// 			text: Loc.getMessage('CALENDAR_UPDATE_PROGRESS'),
			// 		})
			// 	];
			// }

			const buttons = [this.getOpenParentButton()];
			if (this.canDo('release')) {
				buttons.push(this.getReleaseLocationButton());
			}
			return buttons;
		}
		getInvitedButtons() {
			return [this.getAcceptButton(), this.getDeclineButton(), this.getOpenButton(), ...this.getEditEventButtons()];
		}
		getEditModeButtons() {
			const buttons = [this.getSaveButton(), this.getCloseButton()];
			if (this.canDo('edit')) {
				buttons.push(this.getFullFormButton());
			}
			return buttons;
		}
		getViewModeButtons() {
			const buttons = [this.getOpenButton()];
			if (this.entry.isMeeting() && this.entry.getMeetingHost() !== this.userId) {
				if (this.entry.getCurrentStatus() === 'N') {
					buttons.push(this.getAcceptButtonWithoutBorder());
				} else if (this.entry.getCurrentStatus() === 'Y') {
					buttons.push(this.getDeclineButton());
				}
			}
			buttons.push(...this.getEditEventButtons());
			return buttons;
		}
		getEditEventButtons() {
			const buttons = [];
			if (!this.isNewEntry() && (this.entry.permissions?.edit || this.canDo('edit') || this.canDo('editLocation') || this.canDo('editAttendees'))) {
				buttons.push(this.getEditButton());
			}
			if (this.isCollabUser && !this.isNewEntry() && (this.entry.permissions?.view_full || this.canDo('viewFull'))) {
				buttons.push(this.getDownloadIcsButton());
			}
			if (!this.isNewEntry() && (this.entry.permissions?.edit || this.canDo('edit'))) {
				buttons.push(this.getDeleteButton());
			}
			return buttons;
		}
		getOpenButton() {
			const className = this.entry.isInvited() ? 'ui-btn-link' : 'ui-btn-primary';
			const openButton = new BX.UI.Button({
				className: `ui-btn ${className}`,
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_OPEN'),
				dataset: {
					testid: 'calendar-compact-form-open-btn'
				},
				events: {
					click: () => {
						this.checkDataBeforeCloseMode = false;
						BX.Calendar.EntryManager.openViewSlider(this.entry.id, {
							entry: this.entry,
							calendarContext: this.calendarContext,
							type: this.type,
							ownerId: this.ownerId,
							userId: this.userId,
							from: this.entry.from,
							timezoneOffset: this.entry && this.entry.data ? this.entry.data.TZ_OFFSET_FROM : null
						});
						this.close();
					}
				}
			});
			openButton.button.setAttribute('data-role', 'openButton');
			return openButton;
		}
		getEditButton() {
			return new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_EDIT'),
				dataset: {
					testid: 'calendar-compact-form-edit-btn'
				},
				className: 'ui-btn ui-btn-link',
				events: {
					click: this.editEntryInSlider.bind(this)
				}
			});
		}
		getSaveButton() {
			const messageCode = this.isNewEntry() ? 'CALENDAR_EVENT_DO_ADD' : 'CALENDAR_EVENT_DO_SAVE';
			const saveButton = new BX.UI.Button({
				name: 'save',
				text: main_core.Loc.getMessage(messageCode),
				dataset: {
					testid: 'calendar-compact-form-save-btn'
				},
				className: 'ui-btn ui-btn-primary',
				events: {
					click: () => {
						this.checkDataBeforeCloseMode = false;
						this.save();
					}
				}
			});
			saveButton.button.setAttribute('data-role', 'saveButton');
			return saveButton;
		}
		getDeleteButton() {
			return new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_DELETE'),
				dataset: {
					testid: 'calendar-compact-form-delete-btn'
				},
				className: 'ui-btn ui-btn-link',
				events: {
					click: () => {
						main_core_events.EventEmitter.subscribeOnce('BX.Calendar.Entry:beforeDelete', () => {
							this.checkDataBeforeCloseMode = false;
							this.close();
						});
						calendar_entry.EntryManager.deleteEntry(this.entry);
						if (!this.entry.wasEverRecursive()) {
							this.close();
						}
					}
				}
			});
		}
		getCloseButton() {
			const closeButton = new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_CANCEL'),
				dataset: {
					testid: 'calendar-compact-form-cancel-btn'
				},
				className: 'ui-btn ui-btn-link',
				events: {
					click: () => this.handleCloseButtonClick()
				}
			});
			closeButton.button.setAttribute('data-role', 'closeButton');
			return closeButton;
		}
		handleCloseButtonClick() {
			if (this.isNewEntry()) {
				this.checkDataBeforeCloseMode = false;
				this.close();
				return;
			}
			this.setFormValues();
			this.userPlannerSelector?.reset();
			this.plannerLimitHint?.close();
			this.setMode(CompactEventForm.VIEW_MODE);
			this.popup.setButtons(this.getButtons());
			this.updateGuestLinkControl();
			this.loadGuestLinkState();
		}
		getFullFormButton() {
			const fullFormButton = new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_FULL_FORM'),
				dataset: {
					testid: 'calendar-compact-form-full-form-btn'
				},
				className: 'ui-btn calendar-full-form-btn',
				events: {
					click: this.editEntryInSlider.bind(this)
				}
			});
			fullFormButton.button.setAttribute('data-role', 'fullForm');
			return fullFormButton;
		}
		getDownloadIcsButton() {
			return new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_DOWNLOAD_ICS'),
				dataset: {
					testid: 'calendar-compact-form-download-ics-btn'
				},
				className: 'ui-btn ui-btn-link',
				events: {
					click: () => calendar_entry.EntryManager.downloadIcs(this.getCurrentEntry().id)
				}
			});
		}
		getAcceptButtonWithoutBorder() {
			return this.getAcceptButton(true);
		}
		getAcceptButton(withoutBorder = false) {
			const className = withoutBorder ? 'ui-btn-link' : 'ui-btn-primary';
			const acceptButton = new BX.UI.Button({
				className: `ui-btn ${className}`,
				text: main_core.Loc.getMessage('EC_DESIDE_BUT_Y'),
				dataset: {
					testid: 'calendar-compact-form-accept-btn'
				},
				events: {
					click: () => {
						this.changeMeetingStatus('Y', {
							beforeRequest: () => {
								if (!this.entry.isRecursive()) {
									this.entry.setCurrentStatus('Y');
									this.setFormValues();
								}
							},
							onSuccess: () => this.refreshMeetingStatus()
						});
					}
				}
			});
			acceptButton.button.setAttribute('data-role', 'accept');
			return acceptButton;
		}
		getDeclineButton() {
			const declineButton = new BX.UI.Button({
				className: 'ui-btn ui-btn-link',
				text: main_core.Loc.getMessage('EC_DESIDE_BUT_N'),
				dataset: {
					testid: 'calendar-compact-form-decline-btn'
				},
				events: {
					click: () => {
						this.changeMeetingStatus('N', {
							onSuccess: () => {
								if (this.isShown()) {
									this.close();
								}
							}
						});
					}
				}
			});
			declineButton.button.setAttribute('data-role', 'decline');
			return declineButton;
		}
		changeMeetingStatus(status, {
			beforeRequest,
			onSuccess
		} = {}) {
			if (this.meetingStatusRequestInProgress) {
				return;
			}
			this.meetingStatusRequestInProgress = true;
			const requestId = this.meetingStatusRequestSeq;
			if (main_core.Type.isFunction(beforeRequest)) {
				beforeRequest();
			}
			calendar_entry.EntryManager.setMeetingStatus(this.entry, status).then(() => {
				if (requestId === this.meetingStatusRequestSeq && main_core.Type.isFunction(onSuccess)) {
					onSuccess();
				}
			}).catch(() => {}).finally(() => {
				if (requestId === this.meetingStatusRequestSeq) {
					this.meetingStatusRequestInProgress = false;
				}
			});
		}
		getOpenParentButton() {
			const className = this.entry.isInvited() ? 'ui-btn-link' : 'ui-btn-primary';
			return new BX.UI.Button({
				className: `ui-btn ${className}`,
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_OPEN_PARENT'),
				dataset: {
					testid: 'calendar-compact-form-open-parent-btn'
				},
				events: {
					click: () => {
						this.checkDataBeforeCloseMode = false;
						BX.Calendar.EntryManager.openViewSlider(this.entry.parentId, {
							userId: this.userId,
							from: this.entry.from,
							timezoneOffset: this.entry && this.entry.data ? this.entry.data.TZ_OFFSET_FROM : null
						});
						this.close();
					}
				}
			});
		}
		getReleaseLocationButton() {
			return new BX.UI.Button({
				name: 'release',
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_RELEASE'),
				dataset: {
					testid: 'calendar-compact-form-release-location-btn'
				},
				className: 'ui-btn ui-btn-light-border',
				events: {
					click: () => {
						this.checkDataBeforeCloseMode = false;
						this.releaseLocation();
					}
				}
			});
		}
		getMoreButton(buttons) {
			let buttonsMenu;
			const moreButton = new BX.UI.Button({
				text: main_core.Loc.getMessage('CALENDAR_EVENT_DO_MORE'),
				dataset: {
					testid: 'calendar-compact-form-more-btn'
				},
				className: 'ui-btn ui-btn-light-border ui-btn-dropdown',
				events: {
					click: () => {
						buttonsMenu.show();
					}
				}
			});
			const buttonsItems = buttons.map(button => {
				return {
					text: button.button.innerText,
					onclick: () => {
						button.button.click();
					}
				};
			});
			buttonsMenu = main_popup.MenuManager.create({
				id: `calendar-compact-event-form-more${Date.now()}`,
				bindElement: moreButton.button,
				items: buttonsItems
			});
			return moreButton;
		}
		freezePopup() {
			if (this.popup) {
				this.popup.buttons.forEach(button => {
					if (button?.options?.name === 'save') {
						button.setClocking(true);
					} else {
						button.setDisabled(true);
					}
				});
			}
		}
		unfreezePopup() {
			if (this.popup) {
				this.popup.buttons.forEach(button => {
					button.setClocking(false);
					button.setDisabled(false);
				});
			}
		}
		refreshMeetingStatus() {
			this.emit('doRefresh');
			this.popup.setButtons(this.getButtons());
			if (this.entry.isInvited()) {
				main_core.Dom.removeClass(this.DOM.entryCounter, 'calendar-event-invite-counter-none');
			} else {
				main_core.Dom.addClass(this.DOM.entryCounter, 'calendar-event-invite-counter-none');
			}
			if (this.userPlannerSelector) {
				const isInvited = this.entry.isInvited();
				this.userPlannerSelector.setViewMode(isInvited);
				this.userPlannerSelector.displayAttendees(this.entry.getAttendees());
				this.locationSelector.setViewMode(isInvited);
				if (!isInvited) {
					if (this.isLocationCalendar) {
						this.locationSelector.setValue(this.locationSelector.default);
					} else {
						this.DOM.locationOuterWrap.style.display = '';
						this.locationSelector.setValue(this.entry.getLocation());
					}
				}
			}
		}
		hideLoader() {
			if (main_core.Type.isDomNode(this.DOM.loader)) {
				main_core.Dom.remove(this.DOM.loader);
				this.DOM.loader = null;
			}
		}

		// EntryManager opens the form and never reads the result, so the failure stops here after being logged
		showInEditMode(params = {}) {
			return this.show(CompactEventForm.EDIT_MODE, params).catch(() => {});
		}
		showInViewMode(params = {}) {
			return this.show(CompactEventForm.VIEW_MODE, params).catch(() => {});
		}
		isLocationMode() {
			return this.isViewMode() && this.type === 'location';
		}
		isInvitedMode() {
			return this.entry.isInvited();
		}
		isEditMode() {
			return this.getMode() === CompactEventForm.EDIT_MODE;
		}
		isViewMode() {
			return this.getMode() === CompactEventForm.VIEW_MODE;
		}
		setMode(mode) {
			if (mode === 'edit' || mode === 'view') {
				this.mode = mode;
			}
		}
		getMode() {
			return this.mode;
		}
		checkForChanges() {
			if (!this.isNewEntry() && this.getMode() === CompactEventForm.VIEW_MODE && this.formDataChanged()) {
				this.setMode(CompactEventForm.EDIT_MODE);
				this.popup.setButtons(this.getButtons());
				this.updateGuestLinkControl();
				if (this.userPlannerSelector) {
					this.userPlannerSelector.resetPlannerLimitState();
					if (this.userPlannerSelector.isPlannerDisplayed()) {
						this.userPlannerSelector.refreshPlannerStateDebounce();
					} else {
						this.userPlannerSelector.checkBusyTime();
					}
				}
			} else if (!this.isNewEntry() && this.getMode() === CompactEventForm.EDIT_MODE && !this.formDataChanged()) {
				this.setMode(CompactEventForm.VIEW_MODE);
				this.popup.setButtons(this.getButtons());
				this.updateGuestLinkControl();
				this.loadGuestLinkState();
				this.plannerLimitHint?.close();
				this.userPlannerSelector?.resetPlannerLimitState();
			}
			this.emitOnChange();
		}
		scheduleCheckForChanges() {
			this.clearCheckForChangesTimer();
			const generation = this.openingGeneration;
			const timerId = setTimeout(() => {
				if (this.openingGeneration !== generation || this.checkForChangesTimer !== timerId) {
					return;
				}
				this.checkForChangesTimer = null;
				this.checkForChanges();
			}, this.CHECK_CHANGES_DELAY);
			this.checkForChangesTimer = timerId;
		}
		clearCheckForChangesTimer() {
			if (this.checkForChangesTimer !== null) {
				clearTimeout(this.checkForChangesTimer);
				this.checkForChangesTimer = null;
			}
		}
		updateEventNameInputTitle() {
			if (this.isTitleOverflowing()) {
				this.DOM.titleInput.title = this.DOM.titleInput.value;
			} else {
				this.DOM.titleInput.title = '';
			}
		}
		isTitleOverflowing() {
			const el = this.DOM.titleInput;
			return el.clientWidth < el.scrollWidth || el.clientHeight < el.scrollHeight;
		}
		hasToOpenPlannerInDefault() {
			return this.userPlannerSelector && (this.isLocationCalendar || this.userPlannerSelector.attendeesEntityList.length > 1 && this.getMode() !== CompactEventForm.VIEW_MODE);
		}
		checkLocationForm(event) {
			if (!this.isCollabUser && event && event instanceof main_core_events.BaseEvent) {
				const data = event.getData();
				// the truncated planner renders the organizer only, so capacity
				// must be checked against the full people count from the response
				const limitState = this.userPlannerSelector?.getPlannerLimitState();
				const usersCount = limitState?.exceeded ? Math.max(data.usersCount, limitState.peopleCount) : data.usersCount;
				let locationCapacity = calendar_controls.Location.getCurrentCapacity() || 0;
				if (this.locationSelector.value.type === undefined && locationCapacity) {
					locationCapacity = 0;
					calendar_controls.Location.setCurrentCapacity(0);
				}
				if (locationCapacity < usersCount && locationCapacity !== 0) {
					this.locationSelector.addCapacityAlert();
				} else {
					this.locationSelector.removeCapacityAlert();
				}
			}
		}
		getFormDataChanges(excludes = []) {
			const entry = this.entry;
			const fields = [];

			// Name
			if (!excludes.includes('name') && entry.name !== this.DOM.titleInput.value) {
				fields.push('name');
			}

			// Location
			if (!excludes.includes('location') && !calendar_controls.Location.isSameLocation(entry.getLocation(), this.locationSelector.getTextValue())) {
				fields.push('location');
			}

			// Date + time
			const dateTime = this.dateTimeControl.getValue();
			if (!excludes.includes('date&time') && (entry.isFullDay() !== dateTime.fullDay || dateTime.from.toString() !== entry.from.toString() || dateTime.to.toString() !== entry.to.toString())) {
				fields.push('date&time');
			}

			// Notify
			if (!excludes.includes('notify') && (!entry.isMeeting() || entry.getMeetingNotify()) !== this.userPlannerSelector.getInformValue()) {
				fields.push('notify');
			}

			// Section
			if (!excludes.includes('section') && parseInt(entry.sectionId) !== parseInt(this.sectionValue)) {
				fields.push('section');
			}

			// Access codes
			if (!excludes.includes('codes') && this.userPlannerSelector.getEntityList().map(item => {
				return `${item.entityId}:${item.id}`;
			}).join('|') !== entry.getAttendeesEntityList().map(item => {
				return `${item.entityId}:${item.id}`;
			}).join('|')) {
				fields.push('codes');
			}
			return fields;
		}
		formDataChanged() {
			return this.getFormDataChanges().length > 0;
		}
		setParams(params = {}) {
			this.userId = parseInt(params.userId, 10) || calendar_util.Util.getCurrentUserId();
			this.type = params.type || 'user';
			this.isLocationCalendar = params.isLocationCalendar || false;
			this.locationAccess = params.locationAccess || false;
			this.calendarContext = params.calendarContext || null;
			this.ownerId = params.ownerId ?? 0;
			if (this.type === 'user' && !this.ownerId) {
				this.ownerId = this.userId;
			}
			this.entry = calendar_entry.EntryManager.getEntryInstance(params.entry, params.userIndex, {
				type: this.type,
				ownerId: this.ownerId
			});
			this.sectionValue = null;
			this.analyticsSubSection = this.getFormAnalyticsContext();
			if (!this.entry.id && main_core.Type.isPlainObject(params.entryTime) && main_core.Type.isDate(params.entryTime.from) && main_core.Type.isDate(params.entryTime.to)) {
				this.entry.setDateTimeValue(params.entryTime);
			}
			if (main_core.Type.isPlainObject(params.userSettings)) {
				this.userSettings = params.userSettings;
			}
			this.locationFeatureEnabled = Boolean(params.locationFeatureEnabled);
			this.locationList = main_core.Type.isArray(params.locationList) ? params.locationList.filter(locationItem => {
				return locationItem.PERM.view_full;
			}) : [];
			this.roomsManager = params.roomsManager || null;
			this.iblockMeetingRoomList = params.iblockMeetingRoomList || [];
			this.plannerFeatureEnabled = Boolean(params.plannerFeatureEnabled);
			this.eventType = params.eventType || null;

			// Global per-user pre-gate ("feature enabled for me"), not a per-event
			// signal: it drives the create-form hint and prevents a needless state
			// request in view mode. Per-event availability/url are resolved lazily
			// against the saved event (see loadGuestLinkState).
			this.guestLinkFeatureEnabled = Boolean(params.guestLinkAvailable);
			this.guestLinkAvailable = false;
			this.guestLinkUrl = null;
			this.guestLinkStateLoading = false;
			this.guestLinkStateResolved = false;
			this.guestLinkLoading = false;
			if (this.DOM?.guestLinkGetButton) {
				main_core.Dom.removeClass(this.DOM.guestLinkGetButton, 'ui-btn-wait');
				this.DOM.guestLinkGetButton.disabled = false;
				this.DOM.guestLinkGetButton.removeAttribute('aria-busy');
			}
			// The form instance is reused between entries, so a response of the previously opened
			// entry may still arrive after this one is set up. Every request is stamped with the
			// token of its opening, and only a response carrying the current token is allowed to
			// touch the state and the DOM.
			this.guestLinkRequestToken = (this.guestLinkRequestToken || 0) + 1;
			this.setSections(params.sections, params.trackingUserList);
		}
		setSections(sections, trackingUsersList = []) {
			this.sections = sections;
			this.trackingUsersList = trackingUsersList || [];
			this.updateSectionIndex();
			if (this.entry.id) {
				const section = this.getCurrentSection();
				this.getSectionsForEditEvent(this.sections, section);
			}
		}
		prepareData(params = {}) {
			return new Promise((resolve, reject) => {
				const section = this.getCurrentSection();
				if (section && section.canDo) {
					resolve();
					return;
				}
				this.BX.ajax.runAction('calendar.api.calendarajax.getCompactFormData', {
					data: {
						entryId: this.entry.id,
						loadSectionId: this.entry.sectionId
					}
				}).then(response => {
					if (response && response.data && response.data.section) {
						// todo: refactor this part to new Section entities
						this.sections.push(new window.BXEventCalendar.Section(calendar_util.Util.getCalendarContext(), response.data.section));
						this.setSections(this.sections);
						resolve();
						return;
					}
					reject(new Error('CompactEventForm: no calendar section is available'));
				}).catch(reject);
			});
		}
		getEntryCounter() {
			if (!this.DOM.entryCounter) {
				this.DOM.entryCounter = main_core.Tag.render`
				<span class="calendar-event-invite-counter calendar-event-invite-counter-big">1</span>
			`;
			}
			if (this.entry.isInvited()) {
				main_core.Dom.removeClass(this.DOM.entryCounter, 'calendar-event-invite-counter-none');
			} else {
				main_core.Dom.addClass(this.DOM.entryCounter, 'calendar-event-invite-counter-none');
			}
			return this.DOM.entryCounter;
		}
		getTitleControl() {
			this.DOM.titleInput = main_core.Tag.render`
			<input class="calendar-field calendar-field-string --text-overflow-none"
				value=""
				placeholder="${main_core.Loc.getMessage('EC_ENTRY_NAME')}"
				type="text"
				data-testid="calendar-compact-form-title-input"
			/>
		`;
			this.bindFade();
			main_core.Event.bind(this.DOM.titleInput, 'keyup', this.checkForChangesDebounce);
			main_core.Event.bind(this.DOM.titleInput, 'change', this.checkForChangesDebounce);
			main_core.Event.bind(this.DOM.titleInput, 'keyup', this.updateEventNameInputTitle.bind(this));
			main_core.Event.bind(this.DOM.titleInput, 'change', this.updateEventNameInputTitle.bind(this));
			return this.DOM.titleInput;
		}
		bindFade() {
			let isInputFocus = false;
			main_core.Event.bind(this.DOM.titleInput, 'focusout', () => {
				if (this.DOM.titleInput.scrollWidth > this.DOM.titleInput.offsetWidth) {
					this.getTitleFade().classList.add('--show');
				} else {
					this.getTitleFade().classList.remove('--show');
				}
				isInputFocus = false;
			});
			main_core.Event.bind(this.DOM.titleInput, 'focus', () => {
				this.getTitleFade().classList.remove('--show');
				isInputFocus = true;
			});
			main_core.Event.bind(this.DOM.titleInput, 'scroll', () => {
				if (this.DOM.titleInput.scrollWidth > this.DOM.titleInput.offsetWidth && Math.ceil(this.DOM.titleInput.offsetWidth + this.DOM.titleInput.scrollLeft) < this.DOM.titleInput.scrollWidth && !isInputFocus) {
					this.getTitleFade().classList.add('--show');
				} else {
					this.getTitleFade().classList.remove('--show');
				}
			});
		}
		getTitleFade() {
			if (!this.DOM.titleFade) {
				this.DOM.titleFade = main_core.Tag.render`
				<div class="calendar-field-title-fade"></div>	
			`;
			}
			return this.DOM.titleFade;
		}
		getTitleControlLocation() {
			this.DOM.titleInput = main_core.Tag.render`
			<input class="calendar-field calendar-field-string --text-overflow-none"
				value=""
				placeholder="${main_core.Loc.getMessage('EC_ENTRY_NAME')}"
				type="text"
				readonly
				data-testid="calendar-compact-form-title-input"
			/>
		`;
			this.bindFade();
			return this.DOM.titleInput;
		}
		getHostControl() {
			const userId = this.entry.data.CREATED_BY;
			const userUrl = CompactEventForm.USER_URL.replace('#USER_ID#', userId);
			const userAvatar = this.BX.Calendar.EntryManager.userIndex[userId] ? this.BX.Calendar.EntryManager.userIndex[userId].AVATAR : '';
			this.DOM.hostBar = main_core.Tag.render`
			<div class="calendar-slider-detail-option-without-border">
				<div class="calendar-slider-detail-option-block">
					<div class="calendar-field-value">
						${`${main_core.Loc.getMessage('EC_HOST')}: `}
					</div>
					<span class="calendar-field-location-host-img">
						<a href="${userUrl}">
							${this.renderAvatar(userAvatar)}
						</a>
					</span>
					<div class="calendar-slider-detail-option-value">
						<a href="${userUrl}" class="calendar-slider-sidebar-user-info-name calendar-slider-sidebar-user-info-name-padding">${BX.util.htmlspecialchars(this.entry.name)}</a>
					</div>
				</div>
			</div>
		`;
			return this.DOM.hostBar;
		}
		renderAvatar(src) {
			const avatarClassName = 'calendar-field-location-host-img-value';
			if (this.isAvatar(src)) {
				return main_core.Tag.render`
				<img class="${avatarClassName}" src="${src}" alt="">
			`;
			}
			return main_core.Tag.render`
			<div class="ui-icon ui-icon-common-user ${avatarClassName}"><i></i></div>
		`;
		}
		isAvatar(src) {
			return main_core.Type.isStringFilled(src) && src !== '/bitrix/images/1.gif';
		}
		getColorControl() {
			this.DOM.colorSelect = main_core.Tag.render`
			<div
				class="calendar-field calendar-field-select calendar-field-tiny"
				data-testid="calendar-compact-form-color-selector"
			></div>
		`;
			this.colorSelector = new calendar_controls.ColorSelector({
				wrap: this.DOM.colorSelect,
				mode: 'selector'
			});
			this.colorSelector.subscribe('onChange', event => {
				if (event instanceof main_core_events.BaseEvent) {
					const color = event.getData().value;
					if (!this.isNewEntry() && (this.canDo('edit') || this.entry.getCurrentStatus() !== false)) {
						this.BX.ajax.runAction('calendar.api.calendarajax.updateColor', {
							data: {
								entryId: this.entry.id,
								userId: this.userId,
								color
							}
						});
						this.entry.data.COLOR = color;
						this.emit('doRefresh');
						this.emitOnChange();
					}
				}
			});
			return this.DOM.colorSelect;
		}
		getColorControlsLocationView() {
			this.DOM.colorSelect = main_core.Tag.render`
			<div
				class="calendar-field calendar-field-select calendar-colorpicker-readonly calendar-field-tiny"
				data-testid="calendar-compact-form-color-selector"
			></div>
		`;
			this.colorSelector = new calendar_controls.ColorSelector({
				wrap: this.DOM.colorSelect,
				mode: 'view'
			});
			return this.DOM.colorSelect;
		}
		getSectionControl(mode) {
			const currentSection = this.getCurrentSection();
			this.DOM.sectionSelectWrap = main_core.Tag.render`
			<div class="calendar-field-choice-calendar" data-testid="calendar-compact-form-section-selector"></div>
		`;
			this.sectionSelector = new calendar_controls.SectionSelector({
				outerWrap: this.DOM.sectionSelectWrap,
				defaultCalendarType: this.type,
				defaultOwnerId: this.ownerId,
				sectionList: calendar_util.Util.filterSectionsByContext(this.sections, {
					isCollabUser: this.isCollabUser,
					calendarType: this.type,
					calendarOwnerId: this.ownerId
				}),
				sectionGroupList: calendar_sectionmanager.SectionManager.getSectionGroupList({
					type: this.type,
					ownerId: this.ownerId,
					userId: this.userId,
					trackingUsersList: this.trackingUsersList,
					isCollabUser: this.isCollabUser,
					isCollabContext: currentSection ? currentSection.isCollab() : false,
					isNewProjectsOn: calendar_util.Util.getCalendarContext()?.util?.config?.isNewProjectsOn
				}),
				mode,
				zIndex: this.zIndex,
				getCurrentSection: () => {
					const section = this.getCurrentSection();
					if (section) {
						return {
							id: section.id,
							name: section.name,
							color: section.color
						};
					}
					return false;
				},
				selectCallback: sectionValue => {
					if (sectionValue) {
						if (this.colorSelector) {
							this.colorSelector.setValue(sectionValue.color);
						}
						this.sectionValue = sectionValue.id;
						this.checkForChangesDebounce();
						calendar_sectionmanager.SectionManager.saveDefaultSectionId(this.sectionValue);
					}
				}
			});
			return this.DOM.sectionSelectWrap;
		}
		getDateTimeControl() {
			this.DOM.dateTimeWrap = main_core.Tag.render`
			<div
				class="calendar-field-container calendar-field-container-datetime"
				data-testid="calendar-compact-form-datetime"
			></div>
		`;
			this.dateTimeControl = new calendar_controls.DateTimeControl(null, {
				showTimezone: false,
				outerWrap: this.DOM.dateTimeWrap,
				inlineEditMode: true
			});
			main_core.Event.bind(this.DOM.dateTimeWrap, 'click', this.handleDateTimeControlClick.bind(this));
			this.dateTimeControl.subscribe('onSetValue', () => {
				this.excludedUsers = [];
			});
			this.dateTimeControl.subscribe('onChange', event => {
				if (event instanceof main_core_events.BaseEvent) {
					const value = event.getData().value;
					if (this.remindersControl) {
						this.remindersControl.setFullDayMode(value.fullDay);
						if (this.isNewEntry() && !this.remindersControl.wasChangedByUser()) {
							const defaultReminders = calendar_entry.EntryManager.getNewEntryReminders(value.fullDay ? 'fullDay' : 'withTime');
							this.remindersControl.setValue(defaultReminders, false);
						}
					}
					if (this.userPlannerSelector) {
						if (!this.userPlannerSelector.isPlannerDisplayed()) {
							this.userPlannerSelector.showPlanner();
							this.userPlannerSelector.refreshPlannerStateDebounce();
						}
						this.userPlannerSelector.setLocationValue(this.locationSelector.getTextValue());
						this.userPlannerSelector.setDateTime(value, true);
					}
					if (this.locationSelector) {
						this.locationSelector.checkLocationAccessibility({
							from: event.getData().value.from,
							to: event.getData().value.to,
							fullDay: event.getData().value.fullDay,
							currentEventId: this.entry.parentId
						});
					}
					this.checkForChangesDebounce();
				}
			});
			return this.DOM.dateTimeWrap;
		}
		handleDateTimeControlClick() {
			if (this.canDo('edit') && this.userPlannerSelector && !this.userPlannerSelector.isPlannerDisplayed()) {
				this.userPlannerSelector.showPlanner();
				this.userPlannerSelector.refreshPlannerStateDebounce();
			}
		}
		getUserPlannerSelector() {
			this.DOM.userPlannerSelectorOuterWrap = main_core.Tag.render`<div>
			<div class="calendar-field-container calendar-field-container-members">
				${this.DOM.userSelectorWrap = main_core.Tag.render`
				<div class="calendar-field-block">
					<div class="calendar-members-selected">
						<span class="calendar-attendees-label"></span>
						${this.DOM.attendeesList = main_core.Tag.render`
							<span class="calendar-attendees-list" data-testid="calendar-compact-form-attendees"></span>
						`}
						<span class="calendar-members-more">${main_core.Loc.getMessage('EC_ATTENDEES_MORE')}</span>
						${this.DOM.attendeesChangeLink = main_core.Tag.render`
							<span
								class="calendar-members-change-link"
								data-testid="calendar-compact-form-attendees-change-link"
							>${main_core.Loc.getMessage('EC_SEC_SLIDER_CHANGE')}</span>
						`}
					</div>
				</div>`}
				<span class="calendar-videocall-wrap calendar-videocall-hidden"></span>
				${this.DOM.informWrap = main_core.Tag.render`
				<div class="calendar-field-container-inform" data-testid="calendar-compact-form-notify-toggle">
					<span class="calendar-field-container-inform-text">${main_core.Loc.getMessage('EC_NOTIFY_OPTION')}</span>
				</div>`}
			</div>
			<div class="calendar-user-selector-wrap"></div>
			<div class="calendar-add-popup-planner-wrap calendar-add-popup-show-planner">
				${this.DOM.plannerOuterWrap = main_core.Tag.render`
				<div class="calendar-planner-wrapper" style="height: 0">
				</div>`}
			</div>
			${this.DOM.hideGuestsWrap = main_core.Tag.render`
			<div class="calendar-hide-members-container" style="display: none;">
				<div class="calendar-hide-members-container-inner">
					<div class="calendar-hide-members-icon-hidden"></div>
					<div class="calendar-hide-members-text">${main_core.Loc.getMessage('EC_HIDE_GUEST_NAMES')}</div>
					<span class="calendar-hide-members-helper" data-hint="${main_core.Loc.getMessage('EC_HIDE_GUEST_NAMES_HINT')}"></span>
				</div>
			</div>`}
		<div>`;
			this.userPlannerSelector = new calendar_controls.UserPlannerSelector({
				plannerReadOnly: !this.canDo('editUserPlannerSelector'),
				outerWrap: this.DOM.userPlannerSelectorOuterWrap,
				wrap: this.DOM.userSelectorWrap,
				informWrap: this.DOM.informWrap,
				plannerOuterWrap: this.DOM.plannerOuterWrap,
				hideGuestsWrap: this.DOM.hideGuestsWrap,
				readOnlyMode: false,
				userId: this.userId,
				type: this.type,
				ownerId: this.ownerId,
				zIndex: this.zIndex + 10,
				plannerFeatureEnabled: this.plannerFeatureEnabled,
				isEditableSharingEvent: this.shouldShowFakeUserControl(),
				openEditFormCallback: () => {
					this.editEntryInSlider('userSelector');
				}
			});
			this.userPlannerSelector.subscribe('onDateChange', this.handlePlannerSelectorChanges.bind(this));
			this.userPlannerSelector.subscribe('onNotifyChange', this.checkForChangesDebounce);
			this.userPlannerSelector.subscribe('onUserCodesChange', this.checkForChangesDebounce);
			this.userPlannerSelector.subscribe('onPlannerLimitStateChange', this.handlePlannerLimitStateChangeBind);
			return this.DOM.userPlannerSelectorOuterWrap;
		}
		handlePlannerLimitStateChange(event) {
			if (!this.isEditMode() || !this.plannerFeatureEnabled) {
				return;
			}
			const {
				exceeded,
				maxPlannerUsers
			} = event.getData();
			if (exceeded) {
				this.getPlannerLimitHint(maxPlannerUsers)?.show();
			} else {
				this.plannerLimitHint?.close();
			}
		}
		getPlannerLimitHint(maxPlannerUsers) {
			if (!this.plannerLimitHint && this.DOM.attendeesList) {
				this.plannerLimitHint = new calendar_controls.PlannerLimitHint({
					bindElement: this.DOM.attendeesList,
					angleTarget: () => this.DOM.attendeesList.firstElementChild ?? this.DOM.attendeesChangeLink,
					zIndex: this.zIndex + 20,
					maxPlannerUsers
				});
			}
			this.plannerLimitHint?.setMaxPlannerUsers(maxPlannerUsers);
			return this.plannerLimitHint;
		}
		getRelationControl() {
			this.DOM.relationWrap = null;
			if (this.canDo('viewFull') && ['#shared_crm#', '#booking#'].includes(this.entry?.data?.EVENT_TYPE)) {
				this.DOM.relationWrap = main_core.Tag.render`<div class="calendar-field-container-relations"></div>`;
				this.relationControl = new calendar_entityrelation.RelationInterface({
					parentNode: this.DOM.relationWrap,
					eventId: this.entry.parentId
				});
				main_core.Dom.append(this.relationControl.render(), this.DOM.relationWrap);
			}
			return this.DOM.relationWrap;
		}
		getLocationControl() {
			this.DOM.locationWrap = main_core.Tag.render`
			<div class="calendar-field-place" data-testid="calendar-compact-form-location"></div>
		`;
			this.locationSelector = new calendar_controls.Location({
				wrap: this.DOM.locationWrap,
				readOnly: !this.canDo('edit'),
				richLocationEnabled: this.locationFeatureEnabled,
				hideLocationLock: this.isCollabUser,
				locationList: this.locationList || [],
				roomsManager: this.roomsManager || null,
				locationAccess: this.locationAccess || false,
				iblockMeetingRoomList: this.iblockMeetingRoomList || [],
				inlineEditModeEnabled: !this.isLocationCalendar,
				onChangeCallback: () => {
					if (this.userPlannerSelector) {
						this.userPlannerSelector.setLocationValue(this.locationSelector.getTextValue());
						if (this.locationSelector.getValue().type !== undefined && !this.userPlannerSelector.isPlannerDisplayed()) {
							this.userPlannerSelector.showPlanner();
						}
						this.userPlannerSelector.refreshPlannerStateDebounce();
					}
					this.checkForChangesDebounce();
				}
			});
			const locationName = this.locationSelector.getTextLocation(calendar_controls.Location.parseStringValue(this.entry.getLocation()));
			this.DOM.editLocationInFullForm = main_core.Tag.render`
			<div class="calendar-field-place-link" data-testid="calendar-compact-form-location-link">
				<span class="calendar-text-link">
					${BX.util.htmlspecialchars(locationName) || main_core.Loc.getMessage('EC_REMIND1_ADD')}
				</span>
			</div>
		`;
			main_core.Event.bind(this.DOM.editLocationInFullForm, 'click', () => this.editEntryInSlider('location'));
			main_core.Dom.style(this.DOM.editLocationInFullForm, 'display', this.shouldShowFakeLocationControl() ? '' : 'none');
			this.DOM.locationOuterWrap = main_core.Tag.render`
			<div class="calendar-field-block">
				<div class="calendar-field-title calendar-field-title-align-top">${main_core.Loc.getMessage('EC_LOCATION_LABEL')}:</div>
				${this.DOM.locationWrap}
				${this.DOM.editLocationInFullForm}
			</div>
		`;
			if (this.userPlannerSelector) {
				this.userPlannerSelector.subscribe('onDisplayAttendees', this.checkLocationForm.bind(this));
				this.userPlannerSelector.planner?.subscribe('onDisplayAttendees', this.checkLocationForm.bind(this));
			}
			return this.DOM.locationOuterWrap;
		}
		createRemindersControl() {
			this.reminderValues = [];
			this.DOM.remindersWrap = main_core.Tag.render`
			<div class="calendar-text" data-testid="calendar-compact-form-reminders"></div>
		`;
			this.remindersControl = new calendar_controls.Reminder({
				wrap: this.DOM.remindersWrap,
				zIndex: this.zIndex
			});
			this.remindersControl.subscribe('onChange', event => {
				if (event instanceof main_core_events.BaseEvent) {
					this.reminderValues = event.getData().values;
					if (!this.isNewEntry() && (this.canDo('edit') || this.entry.getCurrentStatus() !== false)) {
						this.BX.ajax.runAction('calendar.api.calendarajax.updateReminders', {
							data: {
								entryId: this.entry.id,
								userId: this.userId,
								reminders: this.reminderValues
							}
						}).then(response => {
							this.entry.data.REMIND = response.data.REMIND;
						});
					}
				}
			});
			return this.DOM.remindersWrap;
		}
		getTypeInfoControl() {
			this.DOM.typeInfoTitle = main_core.Tag.render`<div class="calendar-field-title"></div>`;
			this.DOM.typeInfoLink = main_core.Tag.render`<div class="calendar-field-link"></div>`;
			this.DOM.typeInfoWrap = main_core.Tag.render`
			<div class="calendar-field-block" style="display: none">
				${this.DOM.typeInfoTitle}
				${this.DOM.typeInfoLink}
			</div>
		`;
			return this.DOM.typeInfoWrap;
		}
		getRRuleInfoControl() {
			this.DOM.rruleInfo = main_core.Tag.render`<div class="calendar-text"></div>`;
			this.DOM.rruleInfoWrap = main_core.Tag.render`
			<div class="calendar-field-block" style="display: none">
				<div class="calendar-field-title">${main_core.Loc.getMessage('EC_REPEAT')}:</div>
				${this.DOM.rruleInfo}
			</div>
		`;
			return this.DOM.rruleInfoWrap;
		}
		getTimezoneInfoControl() {
			this.DOM.timezoneInfo = main_core.Tag.render`<div class="calendar-text"></div>`;
			this.DOM.timezoneInfoWrap = main_core.Tag.render`
			<div class="calendar-field-block" style="display: none">
				<div class="calendar-field-title">${main_core.Loc.getMessage('EC_TIMEZONE')}:</div>
				${this.DOM.timezoneInfo}
			</div>
		`;
			return this.DOM.timezoneInfoWrap;
		}
		isNewEntry() {
			return !this.entry.id;
		}
		canDo(action) {
			const section = this.getCurrentSection();
			const sectionCanDo = operation => Boolean(section) && section.canDo(operation);
			if (action === 'edit' || action === 'delete') {
				if (this.entry.isMeeting() && this.entry.id !== this.entry.parentId) {
					return false;
				}
				if (this.entry.isResourcebooking()) {
					return false;
				}
				if (!this.isNewEntry() && this.isCollabUser && !this.entry?.permissions.edit) {
					return false;
				}
				return sectionCanDo('edit');
			}
			if (action === 'view') {
				if (this.entry.permissions && main_core.Type.isBoolean(this.entry.permissions.view_time)) {
					return this.entry.permissions.view_time === true;
				}
				return sectionCanDo('view_time');
			}
			if (action === 'viewFull') {
				if (this.entry.permissions && main_core.Type.isBoolean(this.entry.permissions.view_full)) {
					return this.entry.permissions.view_full === true;
				}
				return sectionCanDo('view_full');
			}
			if (action === 'release') {
				return sectionCanDo('access');
			}
			const isInvitedOrRejected = ['Q', 'N'].includes(this.entry.getCurrentStatus());
			if (action === 'editLocation') {
				const canEdit = this.entry.permissions?.edit === true;
				const canEditLocation = this.entry.permissions?.edit_location === true;
				return this.isNewEntry() || !isInvitedOrRejected && (canEdit || canEditLocation);
			}
			if (action === 'editAttendees') {
				const canEdit = this.entry.permissions?.edit === true;
				const canEditAttendees = this.entry.permissions?.edit_attendees === true;
				return this.isNewEntry() || !isInvitedOrRejected && (canEdit || canEditAttendees);
			}
			if (action === 'editUserPlannerSelector') {
				return this.isNewEntry() || this.entry.permissions?.edit === true;
			}
			return true;
		}
		setFormValues() {
			const entry = this.entry;
			const section = this.getCurrentSection();
			const readOnly = !this.canDo('edit');

			// Date time
			this.dateTimeControl.setValue({
				from: calendar_util.Util.adjustDateForTimezoneOffset(entry.from, entry.userTimezoneOffsetFrom, entry.fullDay),
				to: calendar_util.Util.adjustDateForTimezoneOffset(entry.to, entry.userTimezoneOffsetTo, entry.fullDay),
				fullDay: entry.fullDay,
				timezoneFrom: entry.getTimezoneFrom() || '',
				timezoneTo: entry.getTimezoneTo() || '',
				timezoneName: this.userSettings.timezoneName
			});
			this.dateTimeControl.setInlineEditMode(this.isNewEntry() ? 'edit' : 'view');
			this.dateTimeControl.setViewMode(readOnly);

			// Title
			this.setEventNameInputValue(entry.getName());
			if (readOnly) {
				main_core.Dom.attr(this.DOM.titleInput, 'readonly', 'readonly');
			}

			// Color
			this.colorSelector.setValue(entry.getColor() || (section ? section.color : null), false);
			this.colorSelector.setViewMode(readOnly && this.entry.getCurrentStatus() === false);

			// Section
			this.sectionValue = this.getCurrentSectionId();
			this.sectionSelector.updateValue();
			if ((section && this.isSyncSection(section) || entry.isSharingEvent()) && entry.id) {
				this.sectionSelector.setViewMode(true);
			} else {
				this.sectionSelector.setViewMode(readOnly);
			}

			// Reminders
			this.remindersControl.setValue(entry.getReminders(), false);
			this.remindersControl.setViewMode(readOnly && this.entry.getCurrentStatus() === false);
			if (readOnly && this.entry.getCurrentStatus() === false) {
				this.DOM.remindersOuterWrap.style.display = 'none';
			}

			// Recurcion
			if (entry.isRecursive()) {
				this.DOM.rruleInfoWrap.style = '';
				main_core.Dom.adjust(this.DOM.rruleInfo, {
					text: entry.getRRuleDescription()
				});
			}

			// Location
			const readOnlyLocation = !this.canDo('editLocation');
			let location = entry.getLocation();
			main_core.Dom.style(this.DOM.editLocationInFullForm, 'display', 'none');
			main_core.Dom.style(this.DOM.locationWrap, 'display', '');
			main_core.Dom.style(this.DOM.locationOuterWrap, 'display', '');
			if (this.shouldShowFakeLocationControl()) {
				main_core.Dom.style(this.DOM.editLocationInFullForm, 'display', '');
				main_core.Dom.style(this.DOM.locationWrap, 'display', 'none');
			} else if (readOnlyLocation && !location) {
				main_core.Dom.style(this.DOM.locationOuterWrap, 'display', 'none');
			} else {
				this.locationSelector.setViewMode(readOnlyLocation);
				if (this.isLocationCalendar) {
					this.locationSelector.setValue(this.locationSelector.default);
					location = this.locationSelector.default;
				} else {
					this.DOM.locationOuterWrap.style.display = '';
					this.locationSelector.setValue(entry.getLocation());
				}
			}
			if (this.locationSelector) {
				this.locationSelector.checkLocationAccessibility({
					from: this.dateTimeControl.getValue().from,
					to: this.dateTimeControl.getValue().to,
					fullDay: this.dateTimeControl.getValue().fullDay,
					currentEventId: this.entry.parentId
				});
			}

			// User Planner Selector
			if (this.userPlannerSelector && (this.canDo('viewFull') || entry.getCurrentStatus() !== false)) {
				this.userPlannerSelector.setValue({
					attendeesEntityList: entry.getAttendeesEntityList(),
					location,
					attendees: entry.getAttendees(),
					notify: !entry.isMeeting() || entry.getMeetingNotify(),
					viewMode: this.getMode() === CompactEventForm.VIEW_MODE,
					entry,
					hideGuests: entry.getHideGuests(),
					attendeesUndeselectedItems: this.getUndeselectedItems()
				});
				this.userPlannerSelector.setDateTime(this.dateTimeControl.getValue());
				const readOnlyUserPlanner = !this.canDo('editAttendees');
				if (readOnlyUserPlanner) {
					this.userPlannerSelector.setViewMode(readOnlyUserPlanner);
				}
				if (this.shouldShowFakeUserControl()) {
					this.userPlannerSelector.setEditableSharingEventMode();
				}
			} else {
				main_core.Dom.remove(this.DOM.userPlannerSelectorOuterWrap);
			}
			if (!this.canDo('edit') && this.canDo('editAttendees')) {
				this.userPlannerSelector.setCanEditAttendeesMode();
			}
			let hideInfoContainer = true;
			this.DOM.infoContainer = this.DOM.wrap.querySelector('.calendar-field-container-info');
			for (let i = 0; i <= this.DOM.infoContainer.childNodes.length; i++) {
				if (main_core.Type.isElementNode(this.DOM.infoContainer.childNodes[i]) && this.DOM.infoContainer.childNodes[i].style.display !== 'none') {
					hideInfoContainer = false;
				}
			}
			if (hideInfoContainer) {
				this.DOM.infoContainer.style.display = 'none';
			}
			this.updateGuestLinkControl();
			this.loadGuestLinkState();
		}
		shouldShowFakeLocationControl() {
			if (this.entry.isSharingEvent()) {
				return this.canDo('editLocation') && (this.entry.permissions?.edit || this.entry.permissions?.edit_location || this.canDo('edit'));
			}
			return this.canDo('editLocation') && !this.canDo('edit');
		}
		shouldShowFakeUserControl() {
			if (this.entry.isSharingEvent()) {
				return this.canDo('editAttendees') && (this.entry.permissions?.edit || this.entry.permissions?.edit_attendees || this.canDo('edit'));
			}
			return this.canDo('editAttendees') && !this.canDo('edit');
		}
		setEventNameInputValue(name) {
			this.DOM.titleInput.value = name;
		}
		setFormValuesLocation() {
			const entry = this.entry;
			const section = this.getCurrentSection();
			const readOnly = true;

			// Date time
			this.dateTimeControl.setValue({
				from: calendar_util.Util.adjustDateForTimezoneOffset(entry.from, entry.userTimezoneOffsetFrom, entry.fullDay),
				to: calendar_util.Util.adjustDateForTimezoneOffset(entry.to, entry.userTimezoneOffsetTo, entry.fullDay),
				fullDay: entry.fullDay,
				timezoneFrom: entry.getTimezoneFrom() || '',
				timezoneTo: entry.getTimezoneTo() || '',
				timezoneName: this.userSettings.timezoneName
			});
			this.dateTimeControl.setInlineEditMode(this.isNewEntry() ? 'edit' : 'view');
			this.dateTimeControl.setViewMode(readOnly);

			// Title
			let name = '';
			if (this.entry.id === this.entry.parentId) {
				name = main_core.Loc.getMessage('CALENDAR_UPDATE');
			} else {
				const sectionPrefix = section ? `${section.name}: ` : '';
				name = `${sectionPrefix}${BX.util.htmlspecialchars(entry.getName())}`;
			}
			this.setEventNameInputValue(name);

			// Color
			this.colorSelector.setValue(entry.getColor() || (section ? section.color : null), false);
			this.colorSelector.setViewMode(!readOnly);

			// Section
			this.sectionValue = this.getCurrentSectionId();
			this.sectionSelector.updateValue();
			this.sectionSelector.setViewMode(readOnly);
		}
		save(options = {}) {
			if (this.state === this.STATE.REQUEST) {
				return false;
			}
			const entry = this.getCurrentEntry();
			options = main_core.Type.isPlainObject(options) ? options : {};
			if (!this.userSettings.sendFromEmail && this.userPlannerSelector.hasExternalEmailUsers() && !options.emailConfirmDialogShown) {
				calendar_entry.EntryManager.showConfirmedEmailDialog({
					callback: params => {
						options.emailConfirmDialogShown = true;
						this.save(options);
					}
				});
				return false;
			}
			if (!this.isNewEntry() && entry.isRecursive() && !options.confirmed && this.getFormDataChanges(['section', 'notify']).length > 0) {
				calendar_entry.EntryManager.showConfirmEditDialog({
					callback: params => {
						options.recursionMode = entry.isFirstInstance() && params.recursionMode === 'next' ? 'all' : params.recursionMode;
						options.confirmed = true;
						this.lastUsedSaveOptions = options;
						this.save(options);
					}
				});
				return false;
			}
			if (!this.isNewEntry() && entry.isMeeting() && options.sendInvitesAgain === undefined && this.getFormDataChanges().includes('date&time') && entry.getAttendees().find(item => {
				return item.STATUS === 'N';
			})) {
				calendar_entry.EntryManager.showReInviteUsersDialog({
					callback: params => {
						options.sendInvitesAgain = params.sendInvitesAgain;
						this.lastUsedSaveOptions = options;
						this.save(options);
					}
				});
				return false;
			}
			if (!this.isNewEntry() && entry.isRecursive() && !options.confirmed && this.getFormDataChanges().includes('section')) {
				options.recursionMode = entry.isFirstInstance() ? 'all' : 'next';
			}
			const dateTime = this.dateTimeControl.getValue();
			const data = {
				id: entry.id,
				section: this.sectionValue,
				name: this.DOM.titleInput.value,
				desc: entry.getDescription(),
				reminder: this.remindersControl.getSelectedValues(),
				date_from: dateTime.fromDate,
				date_to: dateTime.toDate,
				skip_time: dateTime.fullDay ? 'Y' : 'N',
				time_from: calendar_util.Util.formatTime(calendar_util.Util.adjustDateForTimezoneOffset(dateTime.from, -entry.userTimezoneOffsetFrom, dateTime.fullDay)),
				time_to: calendar_util.Util.formatTime(calendar_util.Util.adjustDateForTimezoneOffset(dateTime.to, -entry.userTimezoneOffsetTo, dateTime.fullDay)),
				location: this.locationSelector.getTextValue(),
				tz_from: entry.getTimezoneFrom(),
				tz_to: entry.getTimezoneTo(),
				meeting_notify: this.userPlannerSelector.getInformValue() ? 'Y' : 'N',
				meeting_host: entry.data.MEETING_HOST || '0',
				chat_id: entry.data.MEETING ? entry.data.MEETING.CHAT_ID : 0,
				exclude_users: (this.excludedUsers || []).map(user => user.ID).join(','),
				attendeesEntityList: this.userPlannerSelector.getEntityList(),
				sendInvitesAgain: options.sendInvitesAgain ? 'Y' : 'N',
				hide_guests: this.userPlannerSelector.hideGuests ? 'Y' : 'N',
				requestUid: BX.Calendar.Util.registerRequestId(),
				private_event: entry.isPrivate() ? 'Y' : 'N',
				event_type: this.eventType || ''
			};
			let checkCurrentUsersAccessibility = !entry.id || this.checkCurrentUsersAccessibility();
			if (!checkCurrentUsersAccessibility && this.getFormDataChanges().includes('codes')) {
				const previousAttendeesList = entry.getAttendeesEntityList();
				const newAttendeesList = [];
				data.attendeesEntityList.forEach(entity => {
					if (!previousAttendeesList.find(item => {
						return entity.entityId === item.entityId && parseInt(entity.id) === parseInt(item.id);
					})) {
						if (entity.entityId === 'user') {
							newAttendeesList.push(entity.id);
						} else {
							checkCurrentUsersAccessibility = true;
						}
					}
				});
				data.newAttendeesList = newAttendeesList;
			}
			data.checkCurrentUsersAccessibility = checkCurrentUsersAccessibility ? 'Y' : 'N';
			data.doCheckOccupancy = options.doCheckOccupancy === false ? 'N' : 'Y';
			if (entry.id && entry.isRecursive()) {
				data.EVENT_RRULE = entry.data.RRULE;
			}
			if (options.recursionMode) {
				data.rec_edit_mode = options.recursionMode;
				data.current_date_from = calendar_util.Util.formatDate(entry.from);
			}
			const sectionColor = this.getCurrentSection()?.color;
			const selectedColor = this.colorSelector.getValue();
			if (selectedColor && selectedColor.toLowerCase() !== sectionColor?.toLowerCase()) {
				data.color = selectedColor;
			}
			if (this.analyticsSubSection) {
				data.analyticsSubSection = this.analyticsSubSection;
			}
			this.state = this.STATE.REQUEST;
			this.freezePopup();
			this.BX.ajax.runAction('calendar.api.calendarentryajax.editEntry', {
				data
			}).then(response => {
				if (this.isLocationCalendar && this.roomsManager) {
					this.roomsManager.unsetHiddenRoom(calendar_controls.Location.parseStringValue(data.location).room_id);
				}
				if (this.excludedUsers) {
					this.excludedUsers = [];
				}

				// unset section from hidden
				const section = this.getCurrentSection();
				if (section && !section.isShown()) {
					section.show();
				}
				this.unfreezePopup();
				this.state = this.STATE.READY;
				if (response.data.entryId) {
					if (entry.id) {
						calendar_entry.EntryManager.showEditEntryNotification(response.data.entryId);
					} else {
						calendar_entry.EntryManager.showNewEntryNotification(response.data.entryId);
					}
				}
				this.emit('onSave', new main_core_events.BaseEvent({
					data: {
						responseData: response.data,
						options
					}
				}));
				this.close();
				if (main_core.Type.isArray(response.data.eventList) && response.data.eventList.length > 0 && response.data.eventList[0].REMIND) {
					calendar_entry.EntryManager.setNewEntryReminders(dateTime.fullDay ? 'fullDay' : 'withTime', response.data.eventList[0].REMIND);
				}
			}, response => {
				this.unfreezePopup();
				const errors = [];
				response.errors.forEach(error => {
					if (error.code !== 'edit_entry_user_busy' && error.code !== 'edit_entry_location_repeat_busy' && error.code !== 'edit_entry_location_busy_recurrence') {
						errors.push(error);
					} else if (error.code === 'edit_entry_location_repeat_busy') {
						this.showLocationRepeatBusyErrorPopup(error.message);
					}
				});
				response.errors = errors;
				if (response.data && main_core.Type.isPlainObject(response.data.busyUsersList)) {
					this.handleBusyUsersError(response.data.busyUsersList);
				}
				if (response.errors && response.errors.length > 0) {
					this.showError(response.errors);
				}
				this.state = this.STATE.ERROR;
			});
			return true;
		}
		showLocationRepeatBusyErrorPopup(message) {
			if (!this.DOM.locationRepeatBusyErrorPopup) {
				this.DOM.locationRepeatBusyErrorPopup = calendar_entry.EntryManager.getLocationRepeatBusyErrorPopup({
					message,
					onYesCallback: () => {
						this.lastUsedSaveOptions.doCheckOccupancy = false;
						this.save(this.lastUsedSaveOptions);
						this.lastUsedSaveOptions = {};
						this.DOM.locationRepeatBusyErrorPopup.close();
					},
					onCancelCallback: () => {
						this.DOM.locationRepeatBusyErrorPopup.close();
					},
					onPopupCloseCallback: () => {
						delete this.DOM.locationRepeatBusyErrorPopup;
					}
				});
				this.DOM.locationRepeatBusyErrorPopup.show();
			}
		}
		handleBusyUsersError(busyUsers) {
			const users = [];
			for (const id in busyUsers) {
				if (busyUsers.hasOwnProperty(id)) {
					users.push(busyUsers[id]);
				}
			}
			this.busyUsersDialog = new calendar_controls.BusyUsersDialog();
			this.busyUsersDialog.subscribe('onContinueEditing', () => {
				this.excludedUsers = [];
			});
			this.busyUsersDialog.subscribe('onSaveWithout', () => {
				this.excludedUsers.push(...users);
				this.save();
			});
			this.busyUsersDialog.show({
				users
			});
		}
		handleKeyPress(e) {
			if (this.getMode() === CompactEventForm.EDIT_MODE && e.keyCode === calendar_util.Util.getKeyCode('enter') && (e.ctrlKey || e.metaKey) && !e.altKey && !this.isAdditionalPopupShown() && !this.isCoveredByTopSlider()) {
				if (this.busyUsersDialog && this.busyUsersDialog.isShown()) {
					return;
				}
				this.checkDataBeforeCloseMode = false;
				this.locationSelector.selectContol.onChangeCallback();
				this.save();
			} else if (this.checkTopSlider() && e.keyCode === calendar_util.Util.getKeyCode('escape') && e.type === 'keyup' && this.couldBeClosedByEsc()) {
				this.close();
			} else if (e.keyCode === calendar_util.Util.getKeyCode('delete') && !this.isNewEntry() && !this.isCoveredByTopSlider() && this.canDo('delete')) {
				const target = event.target || event.srcElement;
				const tagName = main_core.Type.isElementNode(target) ? target.tagName.toLowerCase() : null;
				if (tagName && !['input', 'textarea'].includes(tagName)) {
					main_core_events.EventEmitter.subscribeOnce('BX.Calendar.Entry:beforeDelete', () => {
						this.checkDataBeforeCloseMode = false;
						this.close();
					});
					calendar_entry.EntryManager.deleteEntry(this.entry);
				}
			} else if (e.keyCode === calendar_util.Util.getKeyCode('enter') && this.DOM.confirmPopup) {
				this.close(true, true);
			}
		}
		isAdditionalPopupShown() {
			return this.DOM.locationRepeatBusyErrorPopup;
		}
		getCurrentEntry() {
			return this.entry;
		}
		getCurrentSection() {
			let section = false;
			const sectionId = this.getCurrentSectionId();
			if (sectionId && this.sectionIndex[sectionId] !== undefined && this.sections[this.sectionIndex[sectionId]] !== undefined) {
				section = this.sections[this.sectionIndex[sectionId]];
			}
			return section;
		}
		getCurrentSectionId() {
			let sectionId = 0;
			if (this.sectionValue) {
				sectionId = this.sectionValue;
			} else {
				const entry = this.getCurrentEntry();
				if (entry instanceof calendar_entry.Entry) {
					sectionId = parseInt(entry.sectionId, 10);
				}
				if (!sectionId) {
					// `edit` is the section right the server checks to add an event: EventAddRule delegates
					// `event_add` to `section_edit`, while `add` is the right to create a section of that type
					const sectionToCreateIn = this.sections.find(section => {
						return main_core.Type.isFunction(section.canDo) && section.canDo('edit');
					});
					// TODO: refactor - don't fall back to the first section
					const defaultSection = sectionToCreateIn ?? this.sections[0];
					if (defaultSection) {
						sectionId = parseInt(defaultSection.id, 10);
					}
				}
			}
			return sectionId;
		}
		handlePlannerSelectorChanges(event) {
			if (event instanceof main_core_events.BaseEvent) {
				const dateTimeValue = this.dateTimeControl.getValue();
				dateTimeValue.from = event.getData().dateFrom;
				dateTimeValue.to = event.getData().dateTo;
				// Date time
				this.dateTimeControl.setValue(dateTimeValue);
				this.userPlannerSelector.setDateTime(this.dateTimeControl.getValue());
				if (this.locationSelector) {
					this.locationSelector.checkLocationAccessibility({
						from: event.getData().dateFrom,
						to: event.getData().dateTo,
						fullDay: event.getData().fullDay,
						currentEventId: this.entry.parentId
					});
				}
				this.checkForChangesDebounce();
			}
		}
		editEntryInSlider(jumpToControl = false) {
			this.checkDataBeforeCloseMode = false;
			const dateTime = this.dateTimeControl.getValue();
			const calendarContext = calendar_util.Util.getCalendarContext();
			BX.Calendar.EntryManager.openEditSlider({
				calendarContext,
				entry: this.entry,
				type: this.type,
				isLocationCalendar: this.isLocationCalendar,
				locationAccess: this.locationAccess,
				roomsManager: this.roomsManager,
				locationCapacity: calendar_controls.Location.getCurrentCapacity(),
				// for location component
				ownerId: this.ownerId,
				userId: this.userId,
				formDataValue: {
					section: this.sectionValue,
					name: this.DOM.titleInput.value,
					reminder: this.remindersControl.getSelectedRawValues(),
					color: this.colorSelector.getValue(),
					from: calendar_util.Util.adjustDateForTimezoneOffset(dateTime.from, -this.entry.userTimezoneOffsetFrom, dateTime.fullDay),
					to: calendar_util.Util.adjustDateForTimezoneOffset(dateTime.to, -this.entry.userTimezoneOffsetTo, dateTime.fullDay),
					fullDay: dateTime.fullDay,
					location: this.locationSelector.getTextValue(),
					meetingNotify: this.userPlannerSelector.getInformValue() ? 'Y' : 'N',
					hideGuests: this.userPlannerSelector.hideGuests ? 'Y' : 'N',
					attendeesEntityList: this.userPlannerSelector.getEntityList(),
					eventType: this.eventType
				},
				jumpToControl
			});
			this.close();
		}
		outsideMouseDownClose(event) {
			const target = event.target || event.srcElement;
			this.outsideMouseDown = this.checkOutsideMouseClickTarget(target);
		}
		isCoveredByTopSlider() {
			const topSlider = BX.SidePanel.Instance.getTopSlider();
			return topSlider && !topSlider.url.includes('/calendar/');
		}
		checkTopSlider() {
			return !calendar_util.Util.getBX().SidePanel.Instance.getTopSlider();
		}
		checkOutsideClickClose(event) {
			const target = event.target || event.srcElement;
			this.outsideMouseUp = this.checkOutsideMouseClickTarget(target);
			if (main_core.Dom.hasClass(target, 'popup-window-close-icon') && main_core.Dom.hasClass(target.parentElement, 'calendar-simple-view-popup')) {
				this.close(true, true);
				return;
			}
			if (this.couldBeClosedByEsc() && this.outsideMouseDown && this.outsideMouseUp && (this.getMode() === CompactEventForm.VIEW_MODE || !this.formDataChanged() || this.isNewEntry())) {
				setTimeout(() => {
					this.close(false);
				}, 0);
			}
		}
		checkOutsideMouseClickTarget(target) {
			return !target.closest('button.aiassistant-marta') && !target.closest('div.aiassistant-marta__chat-popup') && !target.closest('div.popup-window');
		}
		couldBeClosedByEsc() {
			return !main_popup.PopupManager._popups.find(popup => {
				return popup && popup.getId() !== this.popupId && popup.isShown();
			});
		}
		emitOnChange() {
			this.emit('onChange', new main_core_events.BaseEvent({
				data: {
					form: this,
					entry: this.entry
				}
			}));
		}
		showError(errorList) {
			let errorText = '';
			if (main_core.Type.isArray(errorList)) {
				errorList.forEach(error => {
					errorText += `${error.message}\n`;
				});
			}
			if (errorText !== '') {
				alert(errorText);
			}
		}
		reloadEntryData() {
			if (this.isShown() && !this.isNewEntry() && this.getMode() === CompactEventForm.VIEW_MODE) {
				const calendar = calendar_util.Util.getCalendarContext();
				if (calendar) {
					const entry = calendar_entry.EntryManager.getEntryInstance(calendar.getView().getEntryById(this.entry.getUniqueId()));
					if (entry && entry.getUniqueId()) {
						this.entry = entry;
						if (this.isLocationMode()) {
							this.setFormValuesLocation();
						} else {
							this.setFormValues();
						}
					}
				}
			}
		}
		checkCurrentUsersAccessibility() {
			return this.getFormDataChanges().includes('date&time');
		}
		handlePull(params) {
			if (this.userPlannerSelector && this.userPlannerSelector?.planner?.isShown()) {
				const userIdList = main_core.Type.isArray(params?.fields?.ATTENDEES) ? params.fields.ATTENDEES : [];
				const eventOwner = params?.fields?.CAL_TYPE === 'user' ? parseInt(params?.fields?.OWNER_ID) : parseInt(params?.fields?.CREATED_BY);
				if (!userIdList.includes(eventOwner)) {
					userIdList.push(eventOwner);
				}
				this.userPlannerSelector.clearAccessibilityData(userIdList);
				this.userPlannerSelector.refreshPlannerStateDebounce();
			}
			const entry = this.getCurrentEntry();
			if (!this.isNewEntry() && entry && entry.parentId === parseInt(params?.fields?.PARENT_ID)) {
				if (params.command === 'delete_event' && entry.getType() === params?.fields?.CAL_TYPE) {
					this.close();
				} else {
					const onEntryListReloadHandler = () => {
						this.reloadEntryDataDebounce();
						BX.Event.EventEmitter.unsubscribe('BX.Calendar:onEntryListReload', onEntryListReloadHandler);
					};
					BX.Event.EventEmitter.subscribe('BX.Calendar:onEntryListReload', onEntryListReloadHandler);
				}
			}
		}
		isSyncSection(section) {
			return section.isGoogle() || section.isIcloud() || section.isOffice365() || section.isCalDav() || section.hasConnection();
		}
		getSectionsForEditEvent(sections, currentSection) {
			const result = [];
			const currentType = currentSection.type;
			result.push(currentSection);
			sections.forEach(section => {
				if (!this.isSyncSection(section) && section.type === currentType) {
					result.push(section);
				}
			});
			this.sections = result;
			this.updateSectionIndex();
		}
		releaseLocation(options = {}) {
			const entry = this.getCurrentEntry();
			if (entry.id && entry.isRecursive() && !options.confirmed) {
				calendar_entry.EntryManager.showConfirmEditDialog({
					callback: params => {
						options.confirmed = true;
						this.releaseLocation({
							recursionMode: params.recursionMode,
							confirmed: true
						});
					}
				});
				return false;
			}
			if (!options.recursionMode) {
				options.recursionMode = '';
			}
			this.state = this.STATE.REQUEST;
			this.freezePopup();
			this.BX.ajax.runAction('calendar.api.locationajax.cancelBooking', {
				data: {
					parent_event_id: entry.parentId,
					recursion_mode: options.recursionMode,
					section_id: entry.sectionId,
					current_event_date_from: entry.data.DATE_FROM,
					current_event_date_to: entry.data.DATE_TO,
					owner_id: entry.data.CREATED_BY
				}
			}).then(response => {
				this.unfreezePopup();
				this.state = this.STATE.READY;
				calendar_entry.EntryManager.showReleaseLocationNotification();
				this.calendarContext.reloadDebounce();
				this.close();
			}, response => {
				this.unfreezePopup();
				this.state = this.STATE.ERROR;
				this.close();
			});
			return true;
		}
		showConfirmClosePopup() {
			this.DOM.confirmPopup = new ui_dialogs_messagebox.MessageBox({
				useAirDesign: true,
				title: main_core.Loc.getMessage('EC_LEAVE_EVENT_CONFIRM_QUESTION'),
				message: main_core.Loc.getMessage('EC_LEAVE_EVENT_CONFIRM_DESC'),
				minHeight: 120,
				minWidth: 350,
				maxWidth: 350,
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
				onOk: () => {
					this.DOM.confirmPopup.close();
					this.close(true, true);
				},
				onCancel: () => {
					this.DOM.confirmPopup.close();
				},
				okCaption: main_core.Loc.getMessage('EC_SEC_SLIDER_CLOSE'),
				popupOptions: {
					events: {
						onPopupClose: () => {
							delete this.DOM.confirmPopup;
						}
					},
					closeByEsc: true,
					animation: 'fading-slide'
				}
			});
			this.DOM.confirmPopup.show();
		}
		getUndeselectedItems() {
			if (this.canDo('edit')) {
				return [];
			}
			return [['user', this.entry.data.MEETING_HOST || 0], ['user', this.entry.getOwnerId()]];
		}
		sendOpenViewCardAnalytics() {
			ui_analytics.sendData({
				tool: 'im',
				category: 'events',
				event: 'view_card',
				c_section: 'card_compact',
				p5: `eventId_${this.entry.data.PARENT_ID}`
			});
		}
		getGuestLinkControl() {
			this.guestLinkLoading = this.guestLinkLoading || false;
			this.DOM.guestLinkUrl = main_core.Tag.render`<a class="calendar-compact-form-guest-link-url" target="_blank" rel="noopener" data-testid="calendar-event-guest-link-compact-url"></a>`;
			this.DOM.guestLinkCopyButton = main_core.Tag.render`
			<button
				type="button"
				class="ui-btn ui-btn-xs ui-btn-light-border calendar-compact-form-guest-link-btn"
				data-testid="calendar-event-guest-link-compact-copy-btn"
			>${main_core.Loc.getMessage('EC_GUEST_LINK_COPY')}</button>
		`;
			this.DOM.guestLinkGetButton = main_core.Tag.render`
			<button
				type="button"
				class="ui-btn ui-btn-xs ui-btn-light-border calendar-compact-form-guest-link-btn"
				data-testid="calendar-event-guest-link-compact-get-btn"
			>${main_core.Loc.getMessage('EC_GUEST_LINK_GET')}</button>
		`;
			this.DOM.guestLinkHint = main_core.Tag.render`
			<div class="calendar-compact-form-guest-link-hint" data-testid="calendar-event-guest-link-compact-hint">
				${main_core.Loc.getMessage('EC_GUEST_LINK_HINT')}
			</div>
		`;
			this.DOM.guestLinkLoader = main_core.Tag.render`
			<div class="calendar-compact-form-guest-link-skeleton" data-testid="calendar-event-guest-link-compact-loader">
				<span class="calendar-compact-form-guest-link-skeleton-line"></span>
			</div>
		`;
			main_core.Event.bind(this.DOM.guestLinkCopyButton, 'click', this.handleCopyGuestLink.bind(this));
			main_core.Event.bind(this.DOM.guestLinkGetButton, 'click', this.handleGetGuestLink.bind(this));
			this.DOM.guestLinkValueWrap = main_core.Tag.render`<div class="calendar-field-value calendar-compact-form-guest-link-value"></div>`;
			this.DOM.guestLinkOuterWrap = main_core.Tag.render`
			<div class="calendar-field-container calendar-field-container-info" style="display: none;" data-testid="calendar-event-guest-link-compact-block">
				<div class="calendar-field-block">
					<div class="calendar-field-title">${main_core.Loc.getMessage('EC_GUEST_LINK_TITLE')}:</div>
					${this.DOM.guestLinkValueWrap}
				</div>
			</div>
		`;
			return this.DOM.guestLinkOuterWrap;
		}
		updateGuestLinkControl() {
			if (!this.DOM?.guestLinkOuterWrap) {
				return;
			}

			// Creation form: show hint when the feature is enabled (event has no type yet)
			if (this.isNewEntry()) {
				if (this.guestLinkFeatureEnabled) {
					main_core.Dom.clean(this.DOM.guestLinkValueWrap);
					main_core.Dom.append(this.DOM.guestLinkHint, this.DOM.guestLinkValueWrap);
					main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', '');
				} else {
					main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', 'none');
				}
				return;
			}

			// Existing event: the link block lives in view mode only.
			if (!this.isViewMode()) {
				main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', 'none');
				return;
			}

			// While the per-event state is resolving, hold the block open with a skeleton so
			// the control does not pop in once the response lands (see loadGuestLinkState).
			if (this.guestLinkStateLoading) {
				main_core.Dom.clean(this.DOM.guestLinkValueWrap);
				main_core.Dom.append(this.DOM.guestLinkLoader, this.DOM.guestLinkValueWrap);
				main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', '');
				return;
			}
			if (!this.guestLinkAvailable) {
				main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', 'none');
				return;
			}
			main_core.Dom.clean(this.DOM.guestLinkValueWrap);
			if (this.guestLinkUrl !== null) {
				this.DOM.guestLinkUrl.textContent = this.guestLinkUrl;
				this.DOM.guestLinkUrl.href = this.guestLinkUrl;
				this.DOM.guestLinkUrl.title = this.guestLinkUrl;
				main_core.Dom.append(this.DOM.guestLinkUrl, this.DOM.guestLinkValueWrap);
				main_core.Dom.append(this.DOM.guestLinkCopyButton, this.DOM.guestLinkValueWrap);
			} else {
				main_core.Dom.append(this.DOM.guestLinkGetButton, this.DOM.guestLinkValueWrap);
			}
			main_core.Dom.style(this.DOM.guestLinkOuterWrap, 'display', '');
		}
		loadGuestLinkState() {
			// The control is per-event: the feature being enabled for the user is only a
			// pre-gate. Skip the request (and keep the block hidden) when the feature is off
			// or on the creation form; otherwise resolve availability/url against the saved
			// event so an event without access or eligibility no longer shows a button that
			// fails on click. Any saved non-excluded event may qualify - not just meetings.
			//
			// Resolve at most once per opened entry. Getting the link creates the meeting
			// chat, which a pull re-delivers as an entry change -> reloadEntryData ->
			// setFormValues -> here again; re-resolving would blank the just-shown link back
			// to the skeleton and read as flicker. setProps resets the flag for a new entry.
			// The loading guard is part of the once-per-entry contract: setFormValues() may run
			// again while the request is still in flight (a pull-driven reload), and without it
			// the same request would be sent twice.
			if (!this.guestLinkFeatureEnabled || this.isNewEntry() || !this.isViewMode() || this.guestLinkStateResolved || this.guestLinkStateLoading) {
				return;
			}
			this.guestLinkStateLoading = true;
			this.updateGuestLinkControl();
			const requestToken = this.guestLinkRequestToken;
			this.BX.ajax.runAction('calendar.api.calendarajax.getEventGuestLinkState', {
				data: {
					entryId: this.entry.id
				}
			}).then(response => {
				if (requestToken !== this.guestLinkRequestToken) {
					return;
				}
				this.guestLinkStateLoading = false;
				this.guestLinkStateResolved = true;
				this.guestLinkAvailable = Boolean(response.data.available);
				this.guestLinkUrl = response.data.url ?? null;
				this.updateGuestLinkControl();
			}, () => {
				if (requestToken !== this.guestLinkRequestToken) {
					return;
				}
				this.guestLinkStateLoading = false;
				this.guestLinkStateResolved = true;
				this.updateGuestLinkControl();
			});
		}
		handleGetGuestLink() {
			if (this.guestLinkLoading) {
				return;
			}
			this.guestLinkLoading = true;
			main_core.Dom.addClass(this.DOM.guestLinkGetButton, 'ui-btn-wait');
			this.DOM.guestLinkGetButton.disabled = true;
			this.DOM.guestLinkGetButton.setAttribute('aria-busy', 'true');
			const requestToken = this.guestLinkRequestToken;
			this.BX.ajax.runAction('calendar.api.calendarajax.getEventGuestLink', {
				data: {
					entryId: this.entry.id
				}
			}).then(response => {
				if (requestToken !== this.guestLinkRequestToken) {
					return;
				}
				this.guestLinkLoading = false;
				main_core.Dom.removeClass(this.DOM.guestLinkGetButton, 'ui-btn-wait');
				this.DOM.guestLinkGetButton.disabled = false;
				this.DOM.guestLinkGetButton.removeAttribute('aria-busy');
				this.guestLinkUrl = response.data.url;
				this.updateGuestLinkControl();
				this.DOM.guestLinkCopyButton.focus();
			}, response => {
				if (requestToken !== this.guestLinkRequestToken) {
					return;
				}
				this.guestLinkLoading = false;
				main_core.Dom.removeClass(this.DOM.guestLinkGetButton, 'ui-btn-wait');
				this.DOM.guestLinkGetButton.disabled = false;
				this.DOM.guestLinkGetButton.removeAttribute('aria-busy');
				const errorMessage = response.errors && response.errors.length > 0 ? response.errors[0].message : main_core.Loc.getMessage('EC_GUEST_LINK_ERROR_UNKNOWN');
				ui_dialogs_messagebox.MessageBox.alert(errorMessage);
			});
		}
		handleCopyGuestLink() {
			if (!this.guestLinkUrl || !this.BX.clipboard.copy(this.guestLinkUrl)) {
				return;
			}
			this.showGuestLinkCopiedPopup();

			// ui.a11y is intentionally not a hard dependency: the extension sits on
			// the calendar hot path (via calendar.entry), so the announcer is loaded
			// only when the link actually gets copied.
			main_core.Runtime.loadExtension('ui.a11y').then(({
				LiveAnnouncer
			}) => LiveAnnouncer.announce(main_core.Loc.getMessage('EC_GUEST_LINK_COPIED'))).catch(() => {});
		}
		showGuestLinkCopiedPopup() {
			const popup = new this.BX.PopupWindow(`calendar_guest_link_copy_${main_core.Text.getRandom().toLowerCase()}`, this.DOM.guestLinkCopyButton, {
				content: main_core.Loc.getMessage('EC_GUEST_LINK_COPIED'),
				darkMode: true,
				autoHide: true,
				zIndex: this.zIndex + 10,
				angle: true,
				offsetLeft: 20,
				cachable: false
			});
			popup.show();
			setTimeout(() => popup.close(), 1500);
		}
		updateSectionIndex() {
			this.sectionIndex = {};
			if (main_core.Type.isArray(this.sections)) {
				this.sections.forEach((value, ind) => {
					const id = parseInt(value.ID || value.id, 10);
					if (id > 0) {
						this.sectionIndex[id] = ind;
					}
				});
			}
		}
		getFormAnalyticsContext() {
			if (this.type === 'group') {
				return 'calendar_collab';
			}
			return 'calendar_personal';
		}
	}

	exports.CompactEventForm = CompactEventForm;

})(this.BX.Calendar = this.BX.Calendar || {}, BX.UI, BX, BX.Event, BX.Calendar, BX.Main, BX.Calendar.Controls, BX.Calendar, BX.Calendar, BX.UI.Analytics, BX.UI.Dialogs, BX.Calendar);
//# sourceMappingURL=compacteventform.bundle.js.map
