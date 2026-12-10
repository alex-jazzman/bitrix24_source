/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, main_date, ui_a11y, ui_sidepanel_layout, ui_confetti, ui_dialogs_messagebox) {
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
		getDataForSprintCompletionForm(data) {
			return this.sendRequest('sprint', 'getDataForSprintCompletionForm', data);
		}
		completeSprint(data) {
			return this.sendRequest('sprint', 'completeSprint', data, {
				scrum: 'Y',
				action: 'finish_sprint'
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
			description.id = `tasks-scrum-sprint-completion-error-${main_core.Text.getRandom()}`;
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
			messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-sprint-completion-error-dialog';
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

	const MOVE_SELECT_TEST_ID = 'tasks-scrum-sprint-completion-form-move-select';
	const DATE_ROW_TEST_ID = 'tasks-scrum-sprint-completion-form-date-row';
	const ACTIONS_TITLE_TEST_ID = 'tasks-scrum-sprint-completion-form-actions-title';
	class SprintCompletionForm extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.SprintCompletionForm');
			this.groupId = parseInt(params.groupId, 10);
			this.opener = main_core.Type.isDomNode(params.opener) ? params.opener : null;
			this.openerScope = this.getOpenerScope(this.opener);

			/* eslint-disable */
			this.sidePanelManager = BX.SidePanel.Instance;
			/* eslint-enable */

			this.sidePanelId = 'tasks-scrum-sprint-completion-form-side-panel';
			this.requestSender = new RequestSender();
			this.node = null;
			this.completeButton = null;
		}
		show() {
			const title = main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_TITLE');
			this.sidePanelManager.open(this.sidePanelId, {
				cacheable: false,
				width: 700,
				title,
				focusTrap: {
					looped: true,
					initialFocus: [() => this.getMoveSelect(), 'container'],
					restoreFocus: this.getRestoreFocusTarget.bind(this)
				},
				contentCallback: () => {
					return ui_sidepanel_layout.Layout.createContent({
						extensions: ['tasks.scrum.sprint-completion-form'],
						title,
						content: this.createContent.bind(this),
						design: {
							section: false
						},
						buttons: ({
							cancelButton,
							SaveButton
						}) => {
							this.completeButton = new SaveButton({
								text: main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_BUTTON'),
								onclick: this.onComplete.bind(this),
								dataset: {
									testid: 'tasks-scrum-sprint-completion-form-complete-btn'
								}
							});
							cancelButton.setDataSet({
								testid: 'tasks-scrum-sprint-completion-form-cancel-btn'
							});
							return [this.completeButton, cancelButton];
						}
					});
				}
			});
		}
		onComplete() {
			const direction = this.getMoveSelect()?.value ?? 'backlog';
			this.completeButton.setWaiting();
			this.requestSender.completeSprint({
				groupId: this.groupId,
				direction: direction
			}).then(response => {
				if (ui_confetti.Confetti) {
					ui_confetti.Confetti.fire({
						particleCount: 400,
						spread: 80,
						origin: {
							x: 0.7,
							y: 0.2
						},
						zIndex: this.sidePanelManager.getTopSlider().getZindex() + 1
					}).then(() => {
						this.closeSidePanel();
						this.emit('afterComplete');
					});
				} else {
					this.closeSidePanel();
					this.emit('afterComplete');
				}
			}).catch(response => {
				this.completeButton.setWaiting(false);
				this.requestSender.showErrorAlert(response, main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_ERROR_TITLE_POPUP'), this.getErrorAlertOptions());
			});
		}
		getMoveSelect() {
			return this.node?.querySelector(`[data-testid="${MOVE_SELECT_TEST_ID}"]`);
		}
		getErrorAlertOptions() {
			const options = {
				restoreFocus: () => this.completeButton.getContainer()
			};
			const slider = this.sidePanelManager.getTopSlider();
			if (slider?.getUrl() === this.sidePanelId) {
				options.targetContainer = slider.getContainer();
			}
			return options;
		}
		closeSidePanel() {
			const openSliders = this.sidePanelManager.getOpenSliders();
			if (openSliders.length > 0) {
				openSliders.forEach(slider => {
					if (slider.getUrl() === this.sidePanelId) {
						slider.getFocusTrap().setRestoreFocus(false);
						slider.close(false);
					}
				});
			}
		}
		getRestoreFocusTarget() {
			if (ui_a11y.InteractivityChecker.isFocusable(this.opener)) {
				return this.opener;
			}
			const sprintButton = this.findSprintButton();
			if (ui_a11y.InteractivityChecker.isFocusable(sprintButton)) {
				return sprintButton;
			}
			const currentViewLink = document.querySelector('#tasks-scrum-switcher a[aria-current="page"]');
			if (this.getAccessibleName(currentViewLink) !== '' && ui_a11y.InteractivityChecker.isFocusable(currentViewLink)) {
				return currentViewLink;
			}
			return null;
		}
		getOpenerScope(opener) {
			if (!main_core.Type.isDomNode(opener)) {
				return null;
			}
			if (main_core.Type.isDomNode(opener.closest('#tasks-scrum-right-container'))) {
				return {
					type: 'active'
				};
			}
			const sprintScope = opener.closest('[data-sprint-id]');
			if (main_core.Type.isDomNode(sprintScope)) {
				const sprintId = parseInt(sprintScope.dataset.sprintId, 10);
				if (!Number.isNaN(sprintId)) {
					return {
						type: 'sprint',
						sprintId
					};
				}
			}
			return null;
		}
		findSprintButton() {
			let sprintScope = null;
			if (this.openerScope?.type === 'active') {
				sprintScope = document.getElementById('tasks-scrum-right-container');
			} else if (this.openerScope?.type === 'sprint') {
				sprintScope = document.querySelector(`#tasks-scrum-container [data-sprint-id="${this.openerScope.sprintId}"]`);
			}
			return sprintScope?.querySelector('button[data-role="complete-sprint"]') ?? null;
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
				this.requestSender.getDataForSprintCompletionForm({
					groupId: this.groupId
				}).then(response => {
					Culture.getInstance().setData(response.data.culture);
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
			const storyPoints = sprintData.storyPoints === '' ? 0 : sprintData.storyPoints;
			const periodDays = this.getPeriodDays(sprintData.dateStart);
			this.node = main_core.Tag.render`
			<div
				id="${main_core.Text.getRandom()}"
				class="tasks-scrum__scope--side-panel-completion"
				data-testid="tasks-scrum-sprint-completion-form"
			>

			<div class="tasks-scrum__side-panel-completion--block">

				<div class="tasks-scrum__side-panel-completion--info-basic">
					<div class="tasks-scrum__side-panel-completion--info-basic-block">
						<div class="tasks-scrum__side-panel-completion--info-basic-title">
							${main_core.Text.encode(sprintData.name)}
						</div>
					</div>
					${this.renderGoal(sprintData.info.sprintGoal)}
				</div>

				<div class="tasks-scrum__side-panel-completion--info-additional">

					${this.renderEpics(sprintData.epics)}

					<div class="tasks-scrum__side-panel-completion--info-row">
						<div class="tasks-scrum__side-panel-completion--info-title">
							${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_TIME_ROW_LABEL')}
						</div>
						${this.renderSprintTiming(sprintData, periodDays)}
					</div>

					<div class="tasks-scrum__side-panel-completion--info-row">

						<div class="tasks-scrum__side-panel-completion--info-title">
							${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_PLAN_ROW_LABEL')}
						</div>
						<div class="tasks-scrum__side-panel-completion--info-content">
							<div class="tasks-scrum__side-panel-completion--plan-block">

								<div class="tasks-scrum__side-panel-completion--sprint-plans">
									<div class="tasks-scrum__side-panel-completion--plan-block-number --percent">
										<div 
											class="tasks-scrum__side-panel-completion--plan-block-number-date"
											title="${main_core.Text.encode(storyPoints)}"
										>
											${main_core.Text.encode(storyPoints)}
										</div>
									</div>
									<div class="tasks-scrum__side-panel-completion--plan-block-name">
										<div class="tasks-scrum__side-panel-completion--plan-block-name-text">
											${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_PLAN_SP')}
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

								<div class="tasks-scrum__side-panel-completion--sprint-plans">
									${this.renderWheelCompletedStoryPoints(sprintData)}
									<div class="tasks-scrum__side-panel-completion--plan-block-name">
										<div class="tasks-scrum__side-panel-completion--plan-block-name-text">
											${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_DONE_SP')}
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
			</div>

			${this.renderUncompletedTasks(sprintData)}

			</div>
		`;
			this.initHints(this.node);
			return this.node;
		}
		renderSprintTiming(sprintData, periodDays) {
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-completion--info-content tasks-scrum__side-panel-completion--sprint-timing">
				<div
					class="tasks-scrum__side-panel-completion--date-row"
					data-testid="${DATE_ROW_TEST_ID}"
				>
					<div class="tasks-scrum__side-panel-completion--date-name">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_DATE_START_LABEL_MSGVER_1')}
					</div>
					<div class="tasks-scrum__side-panel-completion--date-result">
						${this.getFormattedDateStart(sprintData.dateStart)}
					</div>
				</div>
				<div
					class="tasks-scrum__side-panel-completion--date-row"
					data-testid="${DATE_ROW_TEST_ID}"
				>
					<div class="tasks-scrum__side-panel-completion--date-name">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_DATE_END_LABEL')}
					</div>
					<div class="tasks-scrum__side-panel-completion--date-result">
						${this.getFormattedDateEnd(sprintData.dateEnd)}
					</div>
				</div>
				${this.renderPeriodDays(periodDays)}
			</div>
		`;
		}
		renderPeriodDays(periodDays) {
			if (main_core.Type.isNull(periodDays)) {
				return '';
			}
			return main_core.Tag.render`
			<div
				class="tasks-scrum__side-panel-completion--date-row"
				data-testid="${DATE_ROW_TEST_ID}"
			>
				<div class="tasks-scrum__side-panel-completion--date-name">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_PERIOD_LABEL')}
				</div>
				<div class="tasks-scrum__side-panel-completion--date-result">
					${main_core.Text.encode(periodDays)}
				</div>
			</div>
		`;
		}
		renderGoal(goal) {
			if (goal === '') {
				return '';
			}
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-completion--info-basic-block">
				<div class="tasks-scrum__side-panel-completion--info-basic-description">
					${main_core.Text.encode(goal)}
				</div>
			</div>
		`;
		}
		renderEpics(epics) {
			if (!epics.length) {
				return '';
			}
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-completion--info-row">
				<div class="tasks-scrum__side-panel-completion--info-title">
					${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_EPICS_ROW_LABEL')}
				</div>
				<div class="tasks-scrum__side-panel-completion--info-content">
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
		renderWheelCompletedStoryPoints(sprintData) {
			let differencePercentage = 0;
			const currentPercentage = this.calculatePercentage(sprintData.storyPoints, sprintData.completedStoryPoints);
			if (sprintData.existsLastSprint) {
				const lastPercentage = this.calculatePercentage(sprintData.lastStoryPoints, sprintData.lastCompletedStoryPoints);
				differencePercentage = parseFloat(currentPercentage) - parseFloat(lastPercentage);
			} else {
				differencePercentage = currentPercentage;
			}
			let wheelClass = '';
			if (differencePercentage > 0) {
				wheelClass = `tasks-scrum__side-panel-completion--plan-block-number --arrow-up --percent --success`;
			} else {
				wheelClass = `tasks-scrum__side-panel-completion--plan-block-number --arrow-down --percent --warning`;
			}
			const absoluteValue = Math.abs(differencePercentage);
			const renderProgress = percent => {
				if (percent === 0) {
					return '';
				}
				return main_core.Tag.render`
				<div class="tasks-scrum__side-panel-completion--progress">
					<span class="tasks-scrum__side-panel-completion--progress-number">${percent}</span>
					<span class="tasks-scrum__side-panel-completion--progress-percent">%</span></div>
				</div>
			`;
			};
			return main_core.Tag.render`
			<div class="${wheelClass}">
				<div 
					class="tasks-scrum__side-panel-completion--plan-block-number-date"
					title="${main_core.Text.encode(sprintData.completedStoryPoints)}"
				>
					${main_core.Text.encode(sprintData.completedStoryPoints)}
				</div>
				${renderProgress(absoluteValue)}
			</div>
		`;
		}
		renderUncompletedTasks(sprintData) {
			if (sprintData.uncompletedTasks.length === 0) {
				return '';
			}
			const moveSelectId = `tasks-scrum-sprint-completion-move-${main_core.Text.getRandom()}`;
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-completion--block">
				<div class="tasks-scrum__side-panel-completion--info-basic">
					<div class="tasks-scrum__side-panel-completion--info-basic-block">
						<div
							class="tasks-scrum__side-panel-completion--info-basic-title-icon"
							data-testid="${ACTIONS_TITLE_TEST_ID}"
						>
							${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_ACTION_ROW_LABEL')}
						</div>
					</div>
					<label
						class="tasks-scrum__side-panel-completion--info-basic-description"
						for="${moveSelectId}"
					>
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_ACTION_MOVE_LABEL')}
					</label>
					${this.renderMoveSelect(sprintData.plannedSprints, moveSelectId)}
				</div>
				<div class="tasks-scrum__side-panel-completion--info-items">
					${sprintData.uncompletedTasks.map(item => this.renderItem(item))}
				</div>
			</div>
		`;
		}
		renderMoveSelect(plannedSprints, selectId) {
			const uiClasses = 'ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100';
			let sprintsOptions = '';
			plannedSprints.forEach(sprint => {
				sprintsOptions += `<option value="${sprint.id}">${main_core.Text.encode(sprint.name)}</option>`;
			});
			return main_core.Tag.render`
			<div class="tasks-scrum__side-panel-completion--info-select ${uiClasses}">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				<select
					class="ui-ctl-element tasks-scrum__side-panel-completion--info-select-control"
					id="${selectId}"
					data-testid="${MOVE_SELECT_TEST_ID}"
				>
					<option value="0">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_SELECTOR_SPRINT')}
					</option>
					<option value="backlog">
						${main_core.Loc.getMessage('TASKS_SCRUM_SPRINT_COMPLETION_FORM_SELECTOR_BACKLOG')}
					</option>
					${sprintsOptions}
				</select>
			</div>
		`;
		}
		renderItem(item) {
			const src = item.responsible.photo ? main_core.Text.encode(item.responsible.photo.src) : null;
			const photoStyle = src ? `background-image: url('${encodeURI(src)}');` : '';
			const storyPointsClass = item.storyPoints === '' ? '--empty' : '';
			const titleId = `tasks-scrum-sprint-completion-task-${main_core.Text.getRandom()}`;
			const node = main_core.Tag.render`
			<button
				class="tasks-scrum__item-side-panel"
				type="button"
				aria-labelledby="${titleId}"
				data-testid="tasks-scrum-sprint-completion-form-task-btn"
			>
				<span class="tasks-scrum__item-side-panel--info">
					<span class="tasks-scrum__item-side-panel--main-info">
						<span class="tasks-scrum__item-side-panel--title" id="${titleId}">
							${main_core.Text.encode(item.name)}
						</span>
						<span class="tasks-scrum__item-side-panel--tags">
							${this.renderEpic(item.epic)}
							${this.renderTags(item.tags)}
						</span>
					</span>
				</span>
				<span class="tasks-scrum__item-side-panel--responsible">
					<span
						class="tasks-scrum__item-side-panel--responsible-photo ui-icon ui-icon-common-user"
						title="${main_core.Text.encode(item.responsible.name)}"
					><i style="${photoStyle}"></i></span>
					<span>${main_core.Text.encode(item.responsible.name)}</span>
				</span>
				<span class="tasks-scrum__item-side-panel--story-points ${storyPointsClass}">
					<span class="tasks-scrum__item-side-panel--story-points-content">
						<span class="tasks-scrum__item-side-panel--story-points-element">
							${item.storyPoints === '' ? '-' : main_core.Text.encode(item.storyPoints)}
						</span>
					</span>
				</span>
			</button>
		`;
			main_core.Event.bind(node, 'click', () => this.emit('taskClick', item.sourceId));
			return node;
		}
		renderEpic(epic) {
			if (main_core.Type.isArray(epic) || main_core.Type.isUndefined(epic)) {
				return '';
			}
			return main_core.Tag.render`
			<span class="tasks-scrum__item-side-panel--epic --visible">
				<i
					class="tasks-scrum__item-side-panel--epic-point"
					style="${`background-color: ${epic.color}`}"
				></i>
				<span>${main_core.Text.encode(epic.name)}</span>
			</span>
		`;
		}
		renderTags(tags) {
			if (tags.length === 0) {
				return '';
			}
			return main_core.Tag.render`
			${tags.map(tag => main_core.Tag.render`
				<span class="tasks-scrum__item-side-panel--hashtag --visible">#${main_core.Text.encode(tag)}</span>
			`)}
		`;
		}
		getFormattedDateStart(dateStart) {
			return main_date.DateTimeFormat.format(Culture.getInstance().getLongDateFormat(), dateStart);
		}
		getFormattedDateEnd(dateEnd) {
			return main_date.DateTimeFormat.format(Culture.getInstance().getLongDateFormat(), dateEnd);
		}
		getPeriodDays(dateStartTime) {
			const dateWithWeekendOffset = new Date();
			dateWithWeekendOffset.setSeconds(dateWithWeekendOffset.getSeconds());
			dateWithWeekendOffset.setHours(0, 0, 0, 0);
			const dateStart = new Date(dateStartTime * 1000);
			const date = new Date();
			if (dateStart >= date) {
				return null;
			}
			return main_date.DateTimeFormat.format('ddiff', dateStart, dateWithWeekendOffset);
		}
		calculatePercentage(first, second) {
			if (first === 0) {
				return 0;
			}
			const result = Math.round(second * 100 / first);
			return isNaN(result) ? 0 : result;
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

	exports.SprintCompletionForm = SprintCompletionForm;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX.Main, BX.UI.Accessibility, BX.UI.SidePanel, BX.UI, BX.UI.Dialogs);
//# sourceMappingURL=sprint.completion.form.bundle.js.map
