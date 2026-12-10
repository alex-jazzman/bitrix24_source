/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, ui_a11y, ui_sidepanel_layout, ui_dialogs_messagebox) {
	'use strict';

	const ERROR_DIALOG_MIN_WIDTH = 400;
	const ERROR_DIALOG_MAX_WIDTH = 420;
	const ERROR_DIALOG_HORIZONTAL_GAP = 20;
	class RequestSender {
		sendRequest(controller, action, data = {}, analyticsLabel = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('bitrix:tasks.scrum.' + controller + '.' + action, {
					data: data,
					analyticsLabel: analyticsLabel
				}).then(resolve, reject);
			});
		}
		getDataForSprintStartForm(data) {
			return this.sendRequest('sprint', 'getDataForSprintStartForm', data);
		}
		startSprint(data) {
			return this.sendRequest('sprint', 'startSprint', data, {
				scrum: 'Y',
				action: 'sprint_start'
			});
		}
		showErrorAlert(response, alertTitle, options = {}) {
			if (main_core.Type.isUndefined(response.errors)) {
				console.error(response);
				return;
			}
			if (response.errors.length) {
				const firstError = response.errors.shift();
				if (firstError) {
					const errorCode = firstError.code ? firstError.code : '';
					const message = firstError.message + ' ' + errorCode;
					const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP');
					this.createErrorMessageBox(message, title, options).show();
				}
			}
		}
		createErrorMessageBox(message, title, options) {
			const description = document.createElement('div');
			description.id = `tasks-scrum-sprint-start-error-${main_core.Text.getRandom()}`;
			description.textContent = message;
			let messageBox = null;
			const focusTrap = {
				looped: true,
				initialFocus: () => messageBox.getOkButton().getContainer()
			};
			if (options.restoreFocus) {
				focusTrap.restoreFocus = options.restoreFocus;
			}
			const popupOptions = {
				role: 'alertdialog',
				ariaLabel: title,
				ariaDescribedBy: description.id,
				closeByEsc: true,
				focusTrap
			};
			if (options.targetContainer) {
				popupOptions.targetContainer = options.targetContainer;
			}
			const {
				minWidth,
				maxWidth
			} = this.getErrorDialogWidth(options);
			messageBox = ui_dialogs_messagebox.MessageBox.create({
				title,
				message: description,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				minWidth,
				maxWidth,
				popupOptions
			});
			messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-sprint-start-error-dialog';
			return messageBox;
		}
		getErrorDialogWidth(options) {
			const targetContainerWidth = options.targetContainer?.clientWidth ?? 0;
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
			let availableWidth = Math.max(targetContainerWidth, viewportWidth);
			if (targetContainerWidth > 0 && viewportWidth > 0) {
				availableWidth = Math.min(targetContainerWidth, viewportWidth);
			}
			if (availableWidth <= 0) {
				return {
					minWidth: ERROR_DIALOG_MIN_WIDTH,
					maxWidth: ERROR_DIALOG_MAX_WIDTH
				};
			}
			const dialogWidth = Math.max(0, availableWidth - ERROR_DIALOG_HORIZONTAL_GAP);
			return {
				minWidth: Math.min(ERROR_DIALOG_MIN_WIDTH, dialogWidth),
				maxWidth: Math.min(ERROR_DIALOG_MAX_WIDTH, dialogWidth)
			};
		}
	}

	const CALENDAR_BUTTON_BOTTOM_SAFE_AREA = 80;
	class SprintStartForm extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.SprintStartForm');
			this.groupId = parseInt(params.groupId, 10);
			this.sprintId = parseInt(params.sprintId, 10);
			this.opener = main_core.Type.isDomNode(params.opener) ? params.opener : null;

			/* eslint-disable */
			this.sidePanelManager = BX.SidePanel.Instance;
			/* eslint-enable */

			this.requestSender = new RequestSender();
			this.node = null;
			this.startButton = null;
			this.sidePanelId = 'tasks-scrum-sprint-start-form-side-panel';
		}
		show() {
			const title = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_TITLE');
			this.sidePanelManager.open(this.sidePanelId, {
				cacheable: false,
				width: 700,
				title,
				focusTrap: {
					looped: true,
					initialFocus: () => this.getInput('name'),
					restoreFocus: this.getRestoreFocusTarget.bind(this)
				},
				label: {
					text: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_SIDE_PANEL_LABEL')
				},
				contentCallback: () => {
					return ui_sidepanel_layout.Layout.createContent({
						extensions: ['ui.dialogs.messagebox', 'tasks.scrum.sprint-start-form'],
						title,
						content: this.createContent.bind(this),
						design: {
							section: false
						},
						buttons: ({
							cancelButton,
							SaveButton
						}) => {
							this.startButton = new SaveButton({
								text: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_BUTTON'),
								onclick: this.onStart.bind(this),
								dataset: {
									testid: 'tasks-scrum-sprint-start-form-start-btn'
								}
							});
							cancelButton.setDataSet({
								testid: 'tasks-scrum-sprint-start-form-cancel-btn'
							});
							return [this.startButton, cancelButton];
						}
					});
				}
			});
		}
		onStart() {
			this.startButton.setWaiting();
			const dateStartValue = this.getInputValue('date-start');
			const dateEndValue = this.getInputValue('date-end');
			this.requestSender.startSprint({
				groupId: this.groupId,
				sprintId: this.sprintId,
				name: this.getInputValue('name'),
				sprintGoal: this.getInputValue('goal'),
				dateStart: Math.floor(BX.parseDate(dateStartValue).getTime() / 1000),
				dateEnd: Math.floor(BX.parseDate(dateEndValue).getTime() / 1000)
			}).then(response => {
				this.disableFocusRestore();
				this.sidePanelManager.close(false, () => {
					this.emit('afterStart');
				});
			}).catch(response => {
				this.startButton.setWaiting(false);
				this.requestSender.showErrorAlert(response, main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_ERROR_TITLE_POPUP'), this.getErrorAlertOptions());
			});
		}
		getInputTestId(fieldName) {
			return `tasks-scrum-sprint-start-form-${fieldName}-input`;
		}
		getInput(fieldName) {
			return this.node?.querySelector(`[data-testid="${this.getInputTestId(fieldName)}"]`);
		}
		getInputValue(fieldName) {
			return this.getInput(fieldName)?.value ?? '';
		}
		getErrorAlertOptions() {
			const options = {
				restoreFocus: () => this.startButton.getContainer()
			};
			const slider = this.sidePanelManager.getTopSlider();
			if (slider?.getUrl() === this.sidePanelId) {
				options.targetContainer = slider.getContainer();
			}
			return options;
		}
		disableFocusRestore() {
			const slider = this.sidePanelManager.getTopSlider();
			if (slider?.getUrl() === this.sidePanelId) {
				slider.getFocusTrap().setRestoreFocus(false);
			}
		}
		getRestoreFocusTarget() {
			if (ui_a11y.InteractivityChecker.isFocusable(this.opener)) {
				return this.opener;
			}
			const sprintScope = document.querySelector(`#tasks-scrum-container [data-sprint-id="${this.sprintId}"]`);
			const sprintButton = sprintScope?.querySelector('button[data-role="start-sprint"]');
			if (ui_a11y.InteractivityChecker.isFocusable(sprintButton)) {
				return sprintButton;
			}
			const currentViewLink = document.querySelector('#tasks-scrum-switcher a[aria-current="page"]');
			if (this.getAccessibleName(currentViewLink) !== '' && ui_a11y.InteractivityChecker.isFocusable(currentViewLink)) {
				return currentViewLink;
			}
			return null;
		}
		getAccessibleName(element) {
			if (!main_core.Type.isDomNode(element)) {
				return '';
			}
			const ariaLabel = element.getAttribute('aria-label');
			const name = main_core.Type.isStringFilled(ariaLabel) ? ariaLabel : element.textContent;
			return main_core.Type.isString(name) ? name.replaceAll(/\s+/g, ' ').trim() : '';
		}
		createContent() {
			return new Promise((resolve, reject) => {
				this.requestSender.getDataForSprintStartForm({
					groupId: this.groupId,
					sprintId: this.sprintId
				}).then(response => {
					resolve(this.render(response.data));
				}).catch(response => {
					reject();
					this.sidePanelManager.close(false, () => {
						this.requestSender.showErrorAlert(response);
					});
				});
			});
		}
		render(sprintData) {
			const nameInputId = `tasks-scrum-sprint-start-form-name-${this.sprintId}`;
			const goalInputId = `tasks-scrum-sprint-start-form-goal-${this.sprintId}`;
			const dateFields = [{
				name: 'date-start',
				label: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_DATE_START_LABEL'),
				value: sprintData.dateStart
			}, {
				name: 'date-end',
				label: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_DATE_END_LABEL'),
				value: sprintData.dateEnd
			}];
			this.node = main_core.Tag.render`
			<div
				class="tasks-scrum__side-panel-start tasks-scrum__scope--side-panel-start"
				data-testid="tasks-scrum-sprint-start-form"
			>

				<div class="tasks-scrum__side-panel-start--block">

					${this.renderBasicInfo(sprintData.name, nameInputId, goalInputId)}

					<div class="tasks-scrum__side-panel-start--info-additional">

						${this.renderEpics(sprintData.epics)}

						<div class="tasks-scrum__side-panel-start--info-row tasks-scrum__side-panel-start--timing">
							<div class="tasks-scrum__side-panel-start--info-title">
								${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_TIME_ROW_LABEL')}
							</div>
							<div class="tasks-scrum__side-panel-start--info-content">
								${dateFields.map(field => this.renderDateField(field))}
							</div>
						</div>

						<div class="tasks-scrum__side-panel-start--info-row">
							<div class="tasks-scrum__side-panel-start--info-title">
								${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_PLAN_ROW_LABEL')}
							</div>
							<div class="tasks-scrum__side-panel-start--info-content">
								<div class="tasks-scrum__side-panel-start--plan-block">

									<div class="tasks-scrum__side-panel-start--sprint-plans">
										<div class="tasks-scrum__side-panel-start--plan-block-number">
											<div 
												class="tasks-scrum__side-panel-start--plan-block-number-date" 
												title="${sprintData.numberTasks}"
											>
												${sprintData.numberTasks}
											</div>
										</div>
										<div class="tasks-scrum__side-panel-start--plan-block-name">
											<div class="tasks-scrum__side-panel-start--plan-block-name-text">
												${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_TASK_COUNT_LABEL')}
											</div>
										</div>
									</div>

								<div class="tasks-scrum__side-panel-start--sprint-plans">
									${this.renderWheelStoryPoints(sprintData)}
									<div class="tasks-scrum__side-panel-start--plan-block-name">
										<div class="tasks-scrum__side-panel-start--plan-block-name-text">
											${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_STORY_POINTS_LABEL')}
										</div>
										<div class="ui-hint">
											<span
												class="ui-hint-icon"
												data-hint="${main_core.Loc.getMessage('TSS_START_STORY_POINTS_HINT')}"
												data-hint-no-icon
											></span>
										</div>
									</div>
								</div>

								</div>
							</div>
						</div>
					</div>
					${this.renderWarning(sprintData.numberUnevaluatedTasks)}
				</div>
			</div>
		`;
			this.initHints(this.node);
			return this.node;
		}
		renderBasicInfo(sprintName, nameInputId, goalInputId) {
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-start--info-basic">
				<div class="tasks-scrum__side-panel-start--info-basic-block">
					<label class="tasks-scrum__side-panel-start--info-basic-label" for="${nameInputId}">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_NAME_LABEL')}
					</label>
					<input
						id="${nameInputId}"
						placeholder="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_NAME_PLACEHOLDER')}"
						type="text"
						class="tasks-scrum__side-panel-start--info-basic-input"
						value="${main_core.Text.encode(sprintName)}"
						data-testid="${this.getInputTestId('name')}"
					>
				</div>
				<div class="tasks-scrum__side-panel-start--info-basic-block">
					<label class="tasks-scrum__side-panel-start--info-basic-label" for="${goalInputId}">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_GOAL_LABEL')}
					</label>
					<textarea
						id="${goalInputId}"
						placeholder="${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_DESC_PLACEHOLDER')}"
						rows="7"
						class="tasks-scrum__side-panel-start--info-basic-textarea"
						data-testid="${this.getInputTestId('goal')}"
					></textarea>
				</div>
			</div>
		`;
		}
		renderDateField(field) {
			const inputId = `tasks-scrum-sprint-start-form-${field.name}-${this.sprintId}`;
			const node = main_core.Tag.render`
			<div class="tasks-scrum__side-panel-start--date">
				<label class="tasks-scrum__side-panel-start--date-name" for="${inputId}">
					${field.label}
				</label>
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-date">
					<input
						id="${inputId}"
						type="text"
						class="ui-ctl-element"
						value="${main_core.Text.encode(field.value)}"
						readonly="readonly"
						tabindex="-1"
						data-testid="${this.getInputTestId(field.name)}"
					>
					<button
						type="button"
						class="tasks-scrum__side-panel-start--calendar-button"
						aria-label="${main_core.Text.encode(this.getCalendarButtonLabel(field.label, field.value))}"
						aria-haspopup="dialog"
						data-testid="tasks-scrum-sprint-start-form-${field.name}-calendar-btn"
					>
						<span
							class="ui-icon-set --o-calendar tasks-scrum__side-panel-start--calendar-icon"
							aria-hidden="true"
						></span>
					</button>
				</div>
			</div>
		`;
			const input = node.querySelector('input');
			const calendarButton = node.querySelector('.tasks-scrum__side-panel-start--calendar-button');
			main_core.Event.bind(calendarButton, 'focus', this.scrollCalendarButtonIntoView.bind(this, calendarButton));
			main_core.Event.bind(calendarButton, 'click', this.showCalendar.bind(this, calendarButton, input, field.label));
			return node;
		}
		renderEpics(epics) {
			if (!epics.length) {
				return '';
			}
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-start--info-row">
				<div class="tasks-scrum__side-panel-start--info-title">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_EPICS_ROW_LABEL')}
				</div>
				<div class="tasks-scrum__side-panel-start--info-content">
					${epics.map(epic => {
			const colorBorder = this.convertHexToRGBA(epic.color, 0.7);
			const colorBackground = this.convertHexToRGBA(epic.color, 0.3);
			return main_core.Tag.render`
								<span
									class="tasks-scrum__epic-label"
									style="background: ${colorBackground}; border-color: ${colorBorder};"
								>${main_core.Text.encode(epic.name)}</span>`;
		})}
				</div>
			</div>
		`;
		}
		renderWarning(count) {
			if (count === 0) {
				return '';
			}
			return main_core.Tag.render`
			<div
				class="ui-alert ui-alert-icon-danger ui-alert-warning"
				data-testid="tasks-scrum-sprint-start-form-warning"
			>
				<span class="ui-alert-message">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_START_FORM_WARN_TEXT').replace('#count#', count)}
				</span>
			</div>
		`;
		}
		renderWheelStoryPoints(sprintData) {
			let numberClass = '';
			if (sprintData.differenceMarker) {
				const arrowClass = sprintData.storyPoints === '' ? '' : '--arrow-up';
				numberClass = `tasks-scrum__side-panel-start--plan-block-number ${arrowClass} --success`;
			} else {
				const arrowClass = sprintData.storyPoints === '' ? '' : '--arrow-down';
				numberClass = `tasks-scrum__side-panel-start--plan-block-number ${arrowClass} --warning`;
			}
			const renderProgress = differenceStoryPoints => {
				if (parseInt(differenceStoryPoints, 10) === 0) {
					return '';
				}
				return main_core.Tag.render`
				<div class="tasks-scrum__side-panel-start--progress">
					<span class="tasks-scrum__side-panel-start--progress-number">${differenceStoryPoints}</span>
					<span class="tasks-scrum__side-panel-start--progress-percent">%</span></div>
				</div>
			`;
			};
			return main_core.Tag.render`
			<div class="${numberClass}">
			<div 
				class="tasks-scrum__side-panel-start--plan-block-number-date"
				title="${sprintData.storyPoints === '' ? 0 : sprintData.storyPoints}"
			>
				${sprintData.storyPoints === '' ? 0 : sprintData.storyPoints}
			</div>
			${renderProgress(sprintData.differenceStoryPoints)}
		`;
		}
		scrollCalendarButtonIntoView(calendarButton) {
			const rect = calendarButton.getBoundingClientRect();
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
			const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
			const visibleAreaBottom = Math.max(0, viewportHeight - CALENDAR_BUTTON_BOTTOM_SAFE_AREA);
			const isVisible = rect.top >= 0 && rect.left >= 0 && rect.bottom <= visibleAreaBottom && rect.right <= viewportWidth;
			if (!isVisible) {
				calendarButton.scrollIntoView({
					block: 'center',
					inline: 'nearest'
				});
			}
		}
		showCalendar(calendarButton, input, dateLabel) {
			/* eslint-disable */
			new BX.JCCalendar().Show({
				node: input,
				field: input,
				bTime: false,
				bSetFocus: false,
				bHideTime: false,
				callback_after: () => {
					calendarButton.setAttribute('aria-label', this.getCalendarButtonLabel(dateLabel, input.value));
				}
			});
			/* eslint-enable */
		}
		getCalendarButtonLabel(dateLabel, value) {
			return `${dateLabel}: ${value}`;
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
		initHints(node) {
			// todo wtf hint
			BX.UI.Hint.popup = null;
			BX.UI.Hint.id = 'ui-hint-popup-' + +new Date();
			BX.UI.Hint.init(node);
		}
	}

	exports.SprintStartForm = SprintStartForm;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX.UI.Accessibility, BX.UI.SidePanel, BX.UI.Dialogs);
//# sourceMappingURL=sprint.start.form.bundle.js.map
