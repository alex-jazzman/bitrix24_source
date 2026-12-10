import {ajax, Event, Loc, Tag, Uri, Type} from 'main.core';
import { Popup } from 'main.popup';

import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import {Manual} from 'ui.manual';
import {PopupComponentsMaker} from 'ui.popupcomponentsmaker';

import {RequestSender} from './request.sender';
import {SidePanel} from './side.panel';

import 'ui.hint';
import 'ui.icon-set.outline';
import 'ui.fonts.opensans';

import '../css/base.css';

// Repeats the angle offset ui.popupcomponentsmaker computes for its own popup: half of its fixed 350px
// width minus 16. The width is private, so this value stops matching once its owner changes it.
const POPUP_ANGLE_OFFSET = 159;

type Params = {
	groupId: number,
	teamSpeedPath: string,
	burnDownPath: string
}

type EpicInfoResponse = {
	data: {
		existsEpic: boolean
	}
}

type DodInfoResponse = {
	data: {
		existsDod: boolean
	}
}

type TeamSpeedResponse = {
	data: {
		existsCompletedSprint: boolean
	}
}

type TutorResponse = {
	data: {
		url: string,
		urlParams: Object
	}
}

type BurnDownResponse = {
	data: {
		sprint: ?SprintData
	}
}

type SprintData = {
	id: number,
	name: string
}

export class Methodology
{
	constructor(params: Params)
	{
		this.groupId = parseInt(params.groupId, 10);

		this.teamSpeedPath = Type.isString(params.teamSpeedPath) ? params.teamSpeedPath : '';
		this.burnDownPath = Type.isString(params.burnDownPath) ? params.burnDownPath : '';
		this.pathToTask = Type.isString(params.pathToTask) ? params.pathToTask : '';

		this.requestSender = new RequestSender();
		this.sidePanel = new SidePanel();

		this.menu = null;
		this.hintManager = null;
	}

	showMenu(targetNode: HTMLElement)
	{
		if (!Type.isDomNode(targetNode))
		{
			return;
		}

		const opener = targetNode.closest('button, a') ?? targetNode;

		if (this.menu)
		{
			if (this.menu.isShown())
			{
				this.menu.close();

				return;
			}
		}

		const openerName = this.getAccessibleName(opener);

		let popupContainer = null;

		const popup = new Popup({
			id: 'tasks-scrum-methodology-widget-popup',
			bindElement: opener,
			angle: {
				offset: POPUP_ANGLE_OFFSET,
			},
			role: 'dialog',
			ariaLabel: Type.isStringFilled(openerName) ? openerName : Loc.getMessage('TSM_ACCESSIBLE_TITLE'),
			closeByEsc: true,
			focusTrap: {
				initialFocus: true,
				restoreFocus: () => this.getRestoreFocusTarget(opener, popupContainer),
			},
		});

		popupContainer = popup.getPopupContainer();
		popupContainer.dataset.testid = 'tasks-scrum-methodology-popup';

		this.menu = new PopupComponentsMaker({
			id: 'tasks-scrum-methodology-widget',
			target: opener,
			cacheable: false,
			popupLoader: popup,
			content: [
				{
					html: [
						{
							html: this.renderEpics(),
							backgroundColor: '#fafafa'
						},
						{
							html: this.renderDod(),
							backgroundColor: '#fafafa'

						}
					]
				},
				{
					html: [
						{
							html: this.renderTeamSpeed()
						}
					]
				},
				{
					html: [
						{
							html: this.renderBurnDown()
						}
					]
				},
				{
					html: [
						{
							html: this.renderTutor(),
							backgroundColor: '#fafafa'
						}
					]
				},
				{
					html: [
						{
							html: this.renderMigration()
						}
					]
				}
			]
		});

		this.menu.show();
	}

	getRestoreFocusTarget(opener: HTMLElement, popupContainer: ?HTMLElement): ?HTMLElement
	{
		// The window closes on a click outside itself, and an explicit restoreFocus turns off the
		// protection FocusTrap applies to its own default: keep the focus the user has just set.
		const focusHolder = FocusNavigator.getActiveElement(popupContainer);
		const focusLeftWindow = !Type.isDomNode(popupContainer) || !popupContainer.contains(focusHolder);
		if (focusLeftWindow && InteractivityChecker.isFocusable(focusHolder))
		{
			return focusHolder;
		}

		if (InteractivityChecker.isFocusable(opener))
		{
			return opener;
		}

		const methodologyButton = document.querySelector('button#tasks-scrum-methodology-button');
		if (InteractivityChecker.isFocusable(methodologyButton))
		{
			return methodologyButton;
		}

		const currentViewLink = document.querySelector('#tasks-scrum-switcher a[aria-current="page"]');
		if (
			this.getAccessibleName(currentViewLink) !== ''
			&& InteractivityChecker.isFocusable(currentViewLink)
		)
		{
			return currentViewLink;
		}

		return null;
	}

	getAccessibleName(element: ?HTMLElement): string
	{
		if (!Type.isDomNode(element))
		{
			return '';
		}

		const ariaLabel = element.getAttribute('aria-label');
		const name = Type.isStringFilled(ariaLabel) ? ariaLabel : element.textContent;

		return Type.isString(name) ? name.replaceAll(/\s+/g, ' ').trim() : '';
	}

	renderEpics(): Promise
	{
		return this.requestSender.getEpicInfo({
			groupId: this.groupId
		})
			.then((response: EpicInfoResponse) => {

				const existsEpic = response.data.existsEpic;

				const buttonText = existsEpic
					? Loc.getMessage('TSF_EPIC_OPEN_BUTTON')
					: Loc.getMessage('TSF_EPIC_CREATE_BUTTON')
				;

				const buttonClass = existsEpic
					? '--border'
					: ''
				;

				const iconClass = existsEpic
					? 'ui-icon-service-epics'
					: 'ui-icon-service-light-epics'
				;

				const blockClass = existsEpic
					? '--active'
					: ''
				;

				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';

				const node = Tag.render`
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
									<span>${Loc.getMessage('TSF_EPIC_TITLE')}</span>
									<span
										class="tasks-scrum__methodology-hint"
										data-hint="${Loc.getMessage('TSF_EPIC_HINT')}"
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

				Event.bind(node, 'click', () => {
					if (existsEpic)
					{
						this.showEpics();
					}
					else
					{
						this.createEpic();
					}
				});

				return node;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	renderDod(): Promise
	{
		return this.requestSender.getDodInfo({
			groupId: this.groupId
		})
			.then((response: DodInfoResponse) => {

				const existsDod = response.data.existsDod;

				const buttonText = existsDod
					? Loc.getMessage('TSF_DOD_OPEN_BUTTON')
					: Loc.getMessage('TSF_DOD_CREATE_BUTTON')
				;

				const buttonClass = existsDod
					? '--border'
					: ''
				;

				const iconClass = existsDod
					? 'ui-icon-service-dod'
					: 'ui-icon-service-light-dod'
				;

				const blockClass = existsDod
					? '--active'
					: ''
				;

				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';

				const node = Tag.render`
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
									<span>${Loc.getMessage('TSF_DOD_TITLE_NEW')}</span>
									<span
										class="tasks-scrum__methodology-hint"
										data-hint="${Loc.getMessage('TSF_DOD_HINT_NEW')}"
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

				Event.bind(node, 'click', this.showDodSettings.bind(this));

				return node;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	renderTeamSpeed(): Promise
	{
		return this.requestSender.getTeamSpeedInfo({
			groupId: this.groupId
		})
			.then((response: TeamSpeedResponse) => {

				const isDisabled = (!response.data.existsCompletedSprint);

				const btnUiClasses = 'ui-qr-popupcomponentmaker__btn --border';
				const disableClass = isDisabled ? '--disabled' : '';

				const node = Tag.render`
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
								${Loc.getMessage('TSF_TEAM_SPEED_BUTTON')}
							</span>
						</span>
					</button>
				`;
				node.disabled = isDisabled;

				if (!isDisabled)
				{
					Event.bind(node, 'click', this.showTeamSpeedChart.bind(this));
				}

				return node;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	renderBurnDown(): Promise
	{
		return this.requestSender.getBurnDownInfo({
			groupId: this.groupId
		})
			.then((response: BurnDownResponse) => {
				const existsChart = !Type.isNull(response.data.sprint);
				const btnUiClasses = 'ui-qr-popupcomponentmaker__btn --border';
				const disableClass = existsChart ? '' : '--disabled';

				const node = Tag.render`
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
								${Loc.getMessage('TSF_TEAM_SPEED_DIAGRAM')}
							</span>
						</span>
					</button>
				`;
				node.disabled = !existsChart;

				if (existsChart)
				{
					Event.bind(node, 'click', this.showBurnDownChart.bind(this, response.data.sprint.id));
				}

				return node;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	renderTutor(): HTMLElement
	{
		return this.requestSender.getTutorInfo({
			groupId: this.groupId
		})
			.then((response: TutorResponse) => {
				const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
				const tutorClasses = 'tasks-scrum__widget-methodology--training tasks-scrum__widget-methodology--bg';

				const node = Tag.render`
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
										${Loc.getMessage('TSF_TUTORIAL_TITLE')}
									</span>
									<span class="tasks-scrum__widget-methodology--description">
										${Loc.getMessage('TSF_TUTORIAL_TEXT')}
									</span>
								</span>
								<span class="tasks-scrum__widget-methodology--label --hidden">
									${Loc.getMessage('TSF_TEAM_SPEED_LABEL')}
								</span>
							</span>
						</span>
					</button>
				`;

				Event.bind(node, 'click', () => {
					Manual.show(
						'scrum',
						response.data.urlParams,
						{
							scrum: 'Y',
							action: 'guide_open'
						}
					);
				});

				return node;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	renderMigration()
	{
		const baseClasses = 'tasks-scrum__widget-methodology tasks-scrum__widget-methodology--scope';
		const migrationClasses = 'tasks-scrum__widget-methodology--migration tasks-scrum__widget-methodology--bg';
		const iconClass = 'ui-icon-service-tutorial tasks-scrum__widget-methodology--migration-btn';

		const node = Tag.render`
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
								${Loc.getMessage('TSF_MIGRATION_TITLE')}
							</span>
						</span>
						<span class="tasks-scrum__widget-methodology--label --migration">
							${Loc.getMessage('TSF_MIGRATION_LABEL')}
						</span>
					</span>
				</span>
			</a>
		`;

		this.requestSender.getMarketPath()
			.then((response) => {
				const marketUri = new Uri(response.data).toString();

				node.setAttribute('href', marketUri);
				node.removeAttribute('role');
				node.removeAttribute('aria-disabled');
				node.removeAttribute('tabindex');

				Event.bind(node, 'click', (event) => {
					const opensInNewContext = (
						event.button !== 0
						|| event.ctrlKey
						|| event.metaKey
						|| event.shiftKey
						|| event.altKey
					);
					if (opensInNewContext)
					{
						return;
					}

					event.preventDefault();
					this.sidePanel.openSidePanelByUrl(marketUri);

					this.menu.close();
				});
			})
		;

		return node;
	}

	showEpics()
	{
		this.sidePanel.showByExtension(
			'Epic',
			{
				view: 'list',
				groupId: this.groupId,
				pathToTask: this.pathToTask
			}
		)
			.then((extension) => {
				BX.Tasks.Scrum.EpicInstance = extension;
			})
		;

		this.menu.close();
	}

	createEpic()
	{
		this.sidePanel.showByExtension(
			'Epic',
			{
				view: 'add',
				groupId: this.groupId
			}
		);

		this.menu.close();
	}

	showDodSettings()
	{
		this.sidePanel.showByExtension(
			'Dod',
			{
				view: 'settings',
				groupId: this.groupId
			}
		);

		this.menu.close();
	}

	showTeamSpeedChart()
	{
		if (this.teamSpeedPath)
		{
			this.sidePanel.openSidePanel(this.teamSpeedPath);
		}
		else
		{
			throw new Error('Could not find a page to display the chart.');
		}

		this.menu.close();

		ajax.runAction(
			'bitrix:tasks.scrum.info.saveAnalyticsLabel',
			{
				data: {},
				analyticsLabel: {
					scrum: 'Y',
					action: 'open_team_speed_diag'
				}
			}
		);
	}

	showBurnDownChart(sprintId: number)
	{
		if (this.burnDownPath)
		{
			this.sidePanel.openSidePanel(this.burnDownPath.replace('#sprint_id#', sprintId));
		}
		else
		{
			throw new Error('Could not find a page to display the chart.');
		}

		this.menu.close();

		ajax.runAction(
			'bitrix:tasks.scrum.info.saveAnalyticsLabel',
			{
				data: {},
				analyticsLabel: {
					scrum: 'Y',
					action: 'open_burn_diag'
				}
			}
		);
	}

	initHints(node: HTMLElement)
	{
		this.hintManager = BX.UI.Hint.createInstance({
			popupParameters: {
				closeByEsc: true,
				autoHide: true
			}
		});

		this.hintManager.init(node);
	}
}
