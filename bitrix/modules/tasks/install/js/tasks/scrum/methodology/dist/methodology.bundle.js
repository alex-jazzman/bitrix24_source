/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_popup, ui_a11y, ui_manual, ui_popupcomponentsmaker, ui_dialogs_messagebox, main_core_events) {
	'use strict';

	const ERROR_DIALOG_MIN_WIDTH = 400;
	const ERROR_DIALOG_MAX_WIDTH = 420;
	const ERROR_DIALOG_HORIZONTAL_GAP = 20;
	class RequestSender {
		sendRequest(controller, action, data = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('bitrix:tasks.scrum.' + controller + '.' + action, {
					data: data
				}).then(resolve, reject);
			});
		}
		getEpicInfo(data) {
			return this.sendRequest('epic', 'getEpicInfo', data);
		}
		getDodInfo(data) {
			return this.sendRequest('dod', 'getDodInfo', data);
		}
		getTeamSpeedInfo(data) {
			return this.sendRequest('sprint', 'getTeamSpeedInfo', data);
		}
		getTutorInfo(data) {
			return this.sendRequest('info', 'getTutorInfo', data);
		}
		getBurnDownInfo(data) {
			return this.sendRequest('sprint', 'getBurnDownInfo', data);
		}
		getMarketPath() {
			return this.sendRequest('info', 'getMarketPath');
		}
		showErrorAlert(response, alertTitle) {
			if (main_core.Type.isUndefined(response.errors)) {
				console.error(response);
				return;
			}
			if (response.errors.length) {
				const firstError = response.errors.shift();
				if (firstError) {
					const errorCode = firstError.code ? firstError.code : '';
					const message = firstError.message + ' ' + errorCode;
					const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TSM_ERROR_POPUP_TITLE');
					this.createErrorMessageBox(message, title).show();
				}
			}
		}
		createErrorMessageBox(message, title) {
			const description = document.createElement('div');
			description.id = `tasks-scrum-methodology-error-${main_core.Text.getRandom()}`;
			description.textContent = message;
			const {
				minWidth,
				maxWidth
			} = this.getErrorDialogWidth();
			let messageBox = null;
			messageBox = ui_dialogs_messagebox.MessageBox.create({
				title,
				message: description,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				minWidth,
				maxWidth,
				popupOptions: {
					role: 'alertdialog',
					ariaLabel: title,
					ariaDescribedBy: description.id,
					closeByEsc: true,
					focusTrap: {
						looped: true,
						initialFocus: () => messageBox.getOkButton().getContainer()
					}
				}
			});
			messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-methodology-error-dialog';
			return messageBox;
		}
		getErrorDialogWidth() {
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
			if (viewportWidth <= 0) {
				return {
					minWidth: ERROR_DIALOG_MIN_WIDTH,
					maxWidth: ERROR_DIALOG_MAX_WIDTH
				};
			}
			const dialogWidth = Math.max(0, viewportWidth - ERROR_DIALOG_HORIZONTAL_GAP);
			return {
				minWidth: Math.min(ERROR_DIALOG_MIN_WIDTH, dialogWidth),
				maxWidth: Math.min(ERROR_DIALOG_MAX_WIDTH, dialogWidth)
			};
		}
	}

	class SidePanel extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Tasks.Scrum.Methodology.SidePanel');

			/* eslint-disable */
			this.sidePanelManager = BX.SidePanel.Instance;
			/* eslint-enable */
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

	// Repeats the angle offset ui.popupcomponentsmaker computes for its own popup: half of its fixed 350px
	// width minus 16. The width is private, so this value stops matching once its owner changes it.
	const POPUP_ANGLE_OFFSET = 159;
	class Methodology {
		constructor(params) {
			this.groupId = parseInt(params.groupId, 10);
			this.teamSpeedPath = main_core.Type.isString(params.teamSpeedPath) ? params.teamSpeedPath : '';
			this.burnDownPath = main_core.Type.isString(params.burnDownPath) ? params.burnDownPath : '';
			this.pathToTask = main_core.Type.isString(params.pathToTask) ? params.pathToTask : '';
			this.requestSender = new RequestSender();
			this.sidePanel = new SidePanel();
			this.menu = null;
			this.hintManager = null;
		}
		showMenu(targetNode) {
			if (!main_core.Type.isDomNode(targetNode)) {
				return;
			}
			const opener = targetNode.closest('button, a') ?? targetNode;
			if (this.menu) {
				if (this.menu.isShown()) {
					this.menu.close();
					return;
				}
			}
			const openerName = this.getAccessibleName(opener);
			let popupContainer = null;
			const popup = new main_popup.Popup({
				id: 'tasks-scrum-methodology-widget-popup',
				bindElement: opener,
				angle: {
					offset: POPUP_ANGLE_OFFSET
				},
				role: 'dialog',
				ariaLabel: main_core.Type.isStringFilled(openerName) ? openerName : main_core.Loc.getMessage('TSM_ACCESSIBLE_TITLE'),
				closeByEsc: true,
				focusTrap: {
					initialFocus: true,
					restoreFocus: () => this.getRestoreFocusTarget(opener, popupContainer)
				}
			});
			popupContainer = popup.getPopupContainer();
			popupContainer.dataset.testid = 'tasks-scrum-methodology-popup';
			this.menu = new ui_popupcomponentsmaker.PopupComponentsMaker({
				id: 'tasks-scrum-methodology-widget',
				target: opener,
				cacheable: false,
				popupLoader: popup,
				content: [{
					html: [{
						html: this.renderEpics(),
						backgroundColor: '#fafafa'
					}, {
						html: this.renderDod(),
						backgroundColor: '#fafafa'
					}]
				}, {
					html: [{
						html: this.renderTeamSpeed()
					}]
				}, {
					html: [{
						html: this.renderBurnDown()
					}]
				}, {
					html: [{
						html: this.renderTutor(),
						backgroundColor: '#fafafa'
					}]
				}, {
					html: [{
						html: this.renderMigration()
					}]
				}]
			});
			this.menu.show();
		}
		getRestoreFocusTarget(opener, popupContainer) {
			// The window closes on a click outside itself, and an explicit restoreFocus turns off the
			// protection FocusTrap applies to its own default: keep the focus the user has just set.
			const focusHolder = ui_a11y.FocusNavigator.getActiveElement(popupContainer);
			const focusLeftWindow = !main_core.Type.isDomNode(popupContainer) || !popupContainer.contains(focusHolder);
			if (focusLeftWindow && ui_a11y.InteractivityChecker.isFocusable(focusHolder)) {
				return focusHolder;
			}
			if (ui_a11y.InteractivityChecker.isFocusable(opener)) {
				return opener;
			}
			const methodologyButton = document.querySelector('button#tasks-scrum-methodology-button');
			if (ui_a11y.InteractivityChecker.isFocusable(methodologyButton)) {
				return methodologyButton;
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
		renderEpics() {
			return this.requestSender.getEpicInfo({
				groupId: this.groupId
			}).then(response => {
				const existsEpic = response.data.existsEpic;
				const buttonText = existsEpic ? main_core.Loc.getMessage('TSF_EPIC_OPEN_BUTTON') : main_core.Loc.getMessage('TSF_EPIC_CREATE_BUTTON');
				const buttonClass = existsEpic ? '--border' : '';
				const iconClass = existsEpic ? 'ui-icon-service-epics' : 'ui-icon-service-light-epics';
				const blockClass = existsEpic ? '--active' : '';
				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
				const node = main_core.Tag.render`
					<button
						type="button"
						class="${baseClasses} tasks-scrum__widget-methodology--bg ${blockClass}"
						data-role="open-epics"
						data-testid="tasks-scrum-methodology-epics-btn"
					>
						<span class="tasks-scrum__widget-methodology--conteiner">
							<span
								class="ui-icon ${iconClass} tasks-scrum__widget-methodology--icon"
							><i></i></span>
							<span class="tasks-scrum__widget-methodology--content">
								<span class="tasks-scrum__widget-methodology--name">
									<span>${main_core.Loc.getMessage('TSF_EPIC_TITLE')}</span>
									<span
										class="tasks-scrum__methodology-hint"
										data-hint="${main_core.Loc.getMessage('TSF_EPIC_HINT')}"
										data-hint-no-icon
									>
										<span class="ui-icon-set --o-question" aria-hidden="true"></span>
									</span>
								</span>
								<span class="tasks-scrum__widget-methodology--btn-box">
									<span class="ui-qr-popupcomponentmaker__btn ${buttonClass}">
										${buttonText}
									</span>
								</span>
							</span>
						</span>
					</button>
				`;
				this.initHints(node);
				main_core.Event.bind(node, 'click', () => {
					if (existsEpic) {
						this.showEpics();
					} else {
						this.createEpic();
					}
				});
				return node;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		renderDod() {
			return this.requestSender.getDodInfo({
				groupId: this.groupId
			}).then(response => {
				const existsDod = response.data.existsDod;
				const buttonText = existsDod ? main_core.Loc.getMessage('TSF_DOD_OPEN_BUTTON') : main_core.Loc.getMessage('TSF_DOD_CREATE_BUTTON');
				const buttonClass = existsDod ? '--border' : '';
				const iconClass = existsDod ? 'ui-icon-service-dod' : 'ui-icon-service-light-dod';
				const blockClass = existsDod ? '--active' : '';
				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
				const node = main_core.Tag.render`
					<button
						type="button"
						class="${baseClasses} tasks-scrum__widget-methodology--bg ${blockClass}"
						data-role="open-dod"
						data-testid="tasks-scrum-methodology-dod-btn"
					>
						<span class="tasks-scrum__widget-methodology--conteiner">
							<span
								class="ui-icon ${iconClass} tasks-scrum__widget-methodology--icon"
							><i></i></span>
							<span class="tasks-scrum__widget-methodology--content">
								<span class="tasks-scrum__widget-methodology--name">
									<span>${main_core.Loc.getMessage('TSF_DOD_TITLE_NEW')}</span>
									<span
										class="tasks-scrum__methodology-hint"
										data-hint="${main_core.Loc.getMessage('TSF_DOD_HINT_NEW')}"
										data-hint-no-icon
									>
										<span class="ui-icon-set --o-question" aria-hidden="true"></span>
									</span>
								</span>
								<span class="tasks-scrum__widget-methodology--btn-box">
									<span class="ui-qr-popupcomponentmaker__btn ${buttonClass}">
										${buttonText}
									</span>
								</span>
							</span>
						</span>
					</button>
				`;
				this.initHints(node);
				main_core.Event.bind(node, 'click', this.showDodSettings.bind(this));
				return node;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		renderTeamSpeed() {
			return this.requestSender.getTeamSpeedInfo({
				groupId: this.groupId
			}).then(response => {
				const isDisabled = !response.data.existsCompletedSprint;
				const btnUiClasses = 'ui-qr-popupcomponentmaker__btn --border';
				const disableClass = isDisabled ? '--disabled' : '';
				const node = main_core.Tag.render`
					<button
						type="button"
						class="tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope"
						data-role="show-team-speed-chart"
						data-testid="tasks-scrum-methodology-team-speed-btn"
					>
						<span class="tasks-scrum__widget-methodology--btn-box-center">
							<span class="tasks-scrum__widget-methodology--image ${disableClass}">
							</span>
							<span class="${btnUiClasses} ${disableClass}">
								${main_core.Loc.getMessage('TSF_TEAM_SPEED_BUTTON')}
							</span>
						</span>
					</button>
				`;
				node.disabled = isDisabled;
				if (!isDisabled) {
					main_core.Event.bind(node, 'click', this.showTeamSpeedChart.bind(this));
				}
				return node;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		renderBurnDown() {
			return this.requestSender.getBurnDownInfo({
				groupId: this.groupId
			}).then(response => {
				const existsChart = !main_core.Type.isNull(response.data.sprint);
				const btnUiClasses = 'ui-qr-popupcomponentmaker__btn --border';
				const disableClass = existsChart ? '' : '--disabled';
				const node = main_core.Tag.render`
					<button
						type="button"
						class="tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope"
						data-role="show-burn-down-chart"
						data-testid="tasks-scrum-methodology-burn-down-btn"
					>
						<span class="tasks-scrum__widget-methodology--btn-box-center">
							<span class="tasks-scrum__widget-methodology--image-diagram ${disableClass}">
							</span>
							<span class="${btnUiClasses} ${disableClass}">
								${main_core.Loc.getMessage('TSF_TEAM_SPEED_DIAGRAM')}
							</span>
						</span>
					</button>
				`;
				node.disabled = !existsChart;
				if (existsChart) {
					main_core.Event.bind(node, 'click', this.showBurnDownChart.bind(this, response.data.sprint.id));
				}
				return node;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		renderTutor() {
			return this.requestSender.getTutorInfo({
				groupId: this.groupId
			}).then(response => {
				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
				const tutorClasses = 'tasks-scrum__widget-methodology--training tasks-scrum__widget-methodology--bg';
				const node = main_core.Tag.render`
					<button
						type="button"
						class="${baseClasses} ${tutorClasses} --active"
						data-role="open-tutor"
						data-testid="tasks-scrum-methodology-tutor-btn"
					>
						<span class="tasks-scrum__widget-methodology--conteiner">
							<span class="tasks-scrum__widget-methodology--conteiner">
								<span class="ui-icon ui-icon-service-tutorial tasks-scrum__widget-methodology--icon">
									<i></i>
								</span>
								<span class="tasks-scrum__widget-methodology--content">
									<span class="tasks-scrum__widget-methodology--name">
										${main_core.Loc.getMessage('TSF_TUTORIAL_TITLE')}
									</span>
									<span class="tasks-scrum__widget-methodology--description">
										${main_core.Loc.getMessage('TSF_TUTORIAL_TEXT')}
									</span>
								</span>
								<span class="tasks-scrum__widget-methodology--label --hidden">
									${main_core.Loc.getMessage('TSF_TEAM_SPEED_LABEL')}
								</span>
							</span>
						</span>
					</button>
				`;
				main_core.Event.bind(node, 'click', () => {
					ui_manual.Manual.show('scrum', response.data.urlParams, {
						scrum: 'Y',
						action: 'guide_open'
					});
				});
				return node;
			}).catch(response => {
				this.requestSender.showErrorAlert(response);
			});
		}
		renderMigration() {
			const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
			const migrationClasses = 'tasks-scrum__widget-methodology--migration tasks-scrum__widget-methodology--bg';
			const iconClass = 'ui-icon-service-tutorial tasks-scrum__widget-methodology--migration-btn';
			const node = main_core.Tag.render`
			<a
				class="${baseClasses} ${migrationClasses}"
				data-role="open-migration"
				data-testid="tasks-scrum-methodology-migration-link"
				role="link"
				aria-disabled="true"
				tabindex="-1"
			>
				<span class="tasks-scrum__widget-methodology--conteiner">
					<span class="tasks-scrum__widget-methodology--conteiner">
						<span class="ui-icon ${iconClass} tasks-scrum__widget-methodology--icon">
							<i></i>
						</span>
						<span class="tasks-scrum__widget-methodology--content">
							<span class="tasks-scrum__widget-methodology--name">
								${main_core.Loc.getMessage('TSF_MIGRATION_TITLE')}
							</span>
						</span>
						<span class="tasks-scrum__widget-methodology--label --migration">
							${main_core.Loc.getMessage('TSF_MIGRATION_LABEL')}
						</span>
					</span>
				</span>
			</a>
		`;
			this.requestSender.getMarketPath().then(response => {
				const marketUri = new main_core.Uri(response.data).toString();
				node.setAttribute('href', marketUri);
				node.removeAttribute('role');
				node.removeAttribute('aria-disabled');
				node.removeAttribute('tabindex');
				main_core.Event.bind(node, 'click', event => {
					const opensInNewContext = event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
					if (opensInNewContext) {
						return;
					}
					event.preventDefault();
					this.sidePanel.openSidePanelByUrl(marketUri);
					this.menu.close();
				});
			});
			return node;
		}
		showEpics() {
			this.sidePanel.showByExtension('Epic', {
				view: 'list',
				groupId: this.groupId,
				pathToTask: this.pathToTask
			}).then(extension => {
				BX.Tasks.Scrum.EpicInstance = extension;
			});
			this.menu.close();
		}
		createEpic() {
			this.sidePanel.showByExtension('Epic', {
				view: 'add',
				groupId: this.groupId
			});
			this.menu.close();
		}
		showDodSettings() {
			this.sidePanel.showByExtension('Dod', {
				view: 'settings',
				groupId: this.groupId
			});
			this.menu.close();
		}
		showTeamSpeedChart() {
			if (this.teamSpeedPath) {
				this.sidePanel.openSidePanel(this.teamSpeedPath);
			} else {
				throw new Error('Could not find a page to display the chart.');
			}
			this.menu.close();
			main_core.ajax.runAction('bitrix:tasks.scrum.info.saveAnalyticsLabel', {
				data: {},
				analyticsLabel: {
					scrum: 'Y',
					action: 'open_team_speed_diag'
				}
			});
		}
		showBurnDownChart(sprintId) {
			if (this.burnDownPath) {
				this.sidePanel.openSidePanel(this.burnDownPath.replace('#sprint_id#', sprintId));
			} else {
				throw new Error('Could not find a page to display the chart.');
			}
			this.menu.close();
			main_core.ajax.runAction('bitrix:tasks.scrum.info.saveAnalyticsLabel', {
				data: {},
				analyticsLabel: {
					scrum: 'Y',
					action: 'open_burn_diag'
				}
			});
		}
		initHints(node) {
			this.hintManager = BX.UI.Hint.createInstance({
				popupParameters: {
					closeByEsc: true,
					autoHide: true
				}
			});
			this.hintManager.init(node);
		}
	}

	exports.Methodology = Methodology;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Main, BX.UI.Accessibility, BX.UI.Manual, BX.UI, BX.UI.Dialogs, BX.Event);
//# sourceMappingURL=methodology.bundle.js.map
