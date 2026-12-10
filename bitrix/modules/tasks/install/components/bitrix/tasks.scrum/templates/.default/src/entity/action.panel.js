import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';

import type {Entity} from './entity';
import type {Item} from '../item/item';
import type {ActionPanelDialogSurface} from '../utility/action.panel.dialog.state';

import 'ui.hint';
import 'main.polyfill.intersectionobserver';

import '../css/action-panel.css';

const PANEL_SELECTOR = '.tasks-scrum__action-panel';
const MOVE_BUTTON_SELECTORS = [
	'.tasks-scrum__action-panel--btn-move',
	'.tasks-scrum__action-panel--btn-sprint',
	'.tasks-scrum__action-panel--btn-backlog',
];
const AVAILABLE_MOVE_BUTTON_SELECTOR = MOVE_BUTTON_SELECTORS
	.map((selector: string) => `${selector}:not(:disabled)`)
	.join(',')
;
const DIALOG_TRIGGER_SELECTORS = {
	attachment: '.tasks-scrum__action-panel--btn-attachment',
	tags: '.tasks-scrum__action-panel--btn-tags',
	epic: '.tasks-scrum__action-panel--btn-epics',
};

type Params = {
	entity: Entity,
	item: Item,
	bindElement: HTMLElement,
	itemList: Object
}

export class ActionPanel extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.ActionPanel');

		this.entity = params.entity;
		this.item = params.item;

		this.bindElement = this.item.getNode();

		this.itemList = {...{
			task: {activity: false},
			attachment: {activity: false},
			dod: {activity: false},
			move: {activity: false},
			sprint: {activity: false},
			backlog: {activity: false},
			tags: {activity: false},
			epic: {activity: false},
			decomposition: {activity: false},
			remove: {activity: false},
		}, ...params.itemList};

		this.node = null;

		this.isBlockBlur = false;

		this.hintManager = null;

		this.focusZone = null;

		this.dialogTriggers = new Map();

		this.observeBindElement();
	}

	show()
	{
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

		Dom.append(this.node, document.body);

		this.activateFocusZone();
	}

	destroy()
	{
		this.deactivateFocusZone();

		Dom.remove(this.node);

		this.node = null;

		this.dialogTriggers.clear();

		if (this.observer)
		{
			this.observer.disconnect();
		}

		this.hideHint();

		this.emit('onDestroy');
	}

	hideHint()
	{
		if (this.hintManager)
		{
			this.hintManager.hide();
		}
	}

	collectDialogTriggers()
	{
		Object.entries(DIALOG_TRIGGER_SELECTORS).forEach(([surface, selector]: [string, string]) => {
			const trigger = this.node.querySelector(selector);

			if (trigger)
			{
				this.dialogTriggers.set(surface, trigger);
			}
		});
	}

	setDialogTriggerState(surface: ActionPanelDialogSurface, expanded: boolean)
	{
		const trigger = this.dialogTriggers.get(surface);

		if (!trigger)
		{
			return;
		}

		Dom.attr(trigger, 'aria-expanded', (expanded ? 'true' : 'false'));
	}

	activateFocusZone()
	{
		const {FocusKeys, FocusZone} = BX.UI.Accessibility;

		this.focusZone = new FocusZone(this.node.querySelector(PANEL_SELECTOR), {
			bindKeys: FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd,
		});

		this.focusZone.activate();
	}

	deactivateFocusZone()
	{
		if (this.focusZone)
		{
			this.focusZone.deactivate();

			this.focusZone = null;
		}
	}

	setInitialFocus()
	{
		const target = this.node.querySelector(AVAILABLE_MOVE_BUTTON_SELECTOR)
			|| this.node.querySelector(PANEL_SELECTOR)
		;

		target.focus();
	}

	hasFocusInside(): boolean
	{
		return Boolean(this.node && this.node.contains(document.activeElement));
	}

	getNode(): HTMLElement
	{
		return this.node;
	}

	getItem(): Item
	{
		return this.item;
	}

	getDecompositionHint(): string
	{
		if (this.entity.isBacklog() && !this.item.isEditAllowed())
		{
			return Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_ACCESS_DENIED_HINT');
		}

		return this.entity.isBacklog()
			? Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_BACKLOG_HINT')
			: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DEC_SPRINT_HINT')
		;
	}

	createActionPanel(): HTMLElement
	{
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

		const selected = Tag.render`
			<div class="tasks-scrum__action-panel--selected-btn tasks-scrum__action-panel--btn-selected">
				<span class="tasks-scrum__action-panel--text" aria-hidden="true">
					${this.getSelectedText(this.entity.getGroupModeItems().size)}
				</span>
				<button
					type="button"
					class="tasks-scrum__action-panel--icon tasks-scrum__action-panel--unselect-btn"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_ACTION_PANEL_UNSELECT_ALL'))}"
					data-testid="tasks-scrum-action-panel-unselect-btn"
				></button>
			</div>
			<div class="tasks-scrum__action-panel--separator"></div>
		`;

		if (this.itemList.task.activity)
		{
			const disableClass = this.itemList.task.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.task.disable === true ? 'disabled' : '';

			task = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-task ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TASK_HINT')}" data-hint-no-icon
					data-testid="tasks-scrum-action-panel-task-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--icon"></span>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TASK')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.attachment.activity)
		{
			const disableClass = this.itemList.attachment.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.attachment.disable === true ? 'disabled' : '';

			attachment = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-attachment ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_FILE_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_FILE_HINT'))}"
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

		if (this.itemList.dod.activity)
		{
			const disableClass = this.itemList.dod.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.dod.disable === true ? 'disabled' : '';

			dod = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-dod ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DOD_HINT_NEW')}" data-hint-no-icon
					data-testid="tasks-scrum-action-panel-dod-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_DOD')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.move.activity)
		{
			const disableClass = this.itemList.move.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.move.disable === true ? 'disabled' : '';

			move = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-move ${arrowClass} ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_BUTTON_LABEL'))}"
					aria-haspopup="menu"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-move-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.sprint.activity)
		{
			const disableClass = this.itemList.sprint.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.sprint.disable === true ? 'disabled' : '';
			const sprintArrowClass = this.itemList.sprint.multiple === true ? arrowClass : '';
			const sprintPopupAttr = this.itemList.sprint.multiple === true ? 'aria-haspopup="menu"' : '';
			const sprintExpandedAttr = this.itemList.sprint.multiple === true ? 'aria-expanded="false"' : '';

			sprint = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-sprint ${sprintArrowClass} ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT_HINT'))}"
					${sprintPopupAttr}
					${sprintExpandedAttr}
					data-testid="tasks-scrum-action-panel-sprint-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SPRINT')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.backlog.activity)
		{
			const disableClass = this.itemList.backlog.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.backlog.disable === true ? 'disabled' : '';

			backlog = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-backlog ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG_HINT'))}"
					data-testid="tasks-scrum-action-panel-backlog-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_BACKLOG')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.tags.activity)
		{
			const disableClass = this.itemList.tags.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.tags.disable === true ? 'disabled' : '';

			tags = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-tags ${arrowClass} ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAG_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAG_HINT'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-tags-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_TAGS')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.epic.activity)
		{
			const disableClass = this.itemList.epic.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.epic.disable === true ? 'disabled' : '';

			epic = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-epics ${arrowClass} ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC_HINT'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-action-panel-epic-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--text">
						${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_EPIC')}
					</span>
				</button>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.decomposition.activity)
		{
			const disableClass = this.itemList.decomposition.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.decomposition.disable === true ? 'disabled' : '';
			const decClass = this.entity.isBacklog()
				? 'tasks-scrum__action-panel--btn-decomposition-backlog'
				: 'tasks-scrum__action-panel--btn-decomposition-sprint'
			;
			const hintText = this.getDecompositionHint();

			// a disabled button gets no pointer events, so the hint lives on the holder around it
			decomposition = Tag.render`
				<span class="tasks-scrum__action-panel--btn-hint" data-hint="${hintText}" data-hint-no-icon>
					<button
						type="button"
						class="${baseBtnClass} ${decClass} ${disableClass}"
						aria-label="${Text.encode(hintText)}"
						data-testid="tasks-scrum-action-panel-decomposition-btn"
						${disabledAttr}
					>
						<span class="tasks-scrum__action-panel--icon"></span>
					</button>
				</span>
				<div class="tasks-scrum__action-panel--separator"></div>
			`;
		}

		if (this.itemList.remove.activity)
		{
			const disableClass = this.itemList.remove.disable === true ? '--disabled' : '';
			const disabledAttr = this.itemList.remove.disable === true ? 'disabled' : '';

			remove = Tag.render`
				<button
					type="button"
					class="${baseBtnClass} tasks-scrum__action-panel--btn-remove ${disableClass}"
					data-hint="${Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_REMOVE_HINT')}" data-hint-no-icon
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_REMOVE_HINT'))}"
					data-testid="tasks-scrum-action-panel-remove-btn"
					${disabledAttr}
				>
					<span class="tasks-scrum__action-panel--icon"></span>
				</button>
			`;
		}

		return Tag.render`
			<div class="tasks-scrum__action-panel--container tasks-scrum__action-panel--scope">
				<div
					class="tasks-scrum__action-panel"
					role="toolbar"
					tabindex="-1"
					aria-label="${Text.encode(ActionPanel.getPanelLabel(this.entity.getGroupModeItems().size))}"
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

	bindItems()
	{
		Event.bind(
			this.node.querySelector('.tasks-scrum__action-panel--unselect-btn'),
			'click',
			() => this.emit('unSelect')
		);

		if (this.itemList.task.activity && this.itemList.task.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-task'),
				'click',
				this.itemList.task.callback
			);
		}

		if (this.itemList.attachment.activity && this.itemList.attachment.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-attachment'),
				'click',
				this.itemList.attachment.callback
			);
		}

		if (this.itemList.dod.activity && this.itemList.dod.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-dod'),
				'click',
				this.itemList.dod.callback
			);
		}

		if (this.itemList.move.activity && this.itemList.move.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-move'),
				'click',
				this.itemList.move.callback
			);
		}

		if (this.itemList.sprint.activity && this.itemList.sprint.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-sprint'),
				'click',
				this.itemList.sprint.callback
			);
		}

		if (this.itemList.backlog.activity && this.itemList.backlog.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-backlog'),
				'click',
				this.itemList.backlog.callback
			);
		}

		if (this.itemList.tags.activity && this.itemList.tags.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-tags'),
				'click',
				this.itemList.tags.callback
			);
		}

		if (this.itemList.epic.activity && this.itemList.epic.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-epics'),
				'click',
				this.itemList.epic.callback
			);
		}

		if (this.itemList.decomposition.activity && this.itemList.decomposition.disable !== true)
		{
			const decClass = this.entity.isBacklog()
				? 'tasks-scrum__action-panel--btn-decomposition-backlog'
				: 'tasks-scrum__action-panel--btn-decomposition-sprint'
			;

			Event.bind(
				this.node.querySelector('.' + decClass),
				'click',
				this.itemList.decomposition.callback
			);
		}

		if (this.itemList.remove.activity && this.itemList.remove.disable !== true)
		{
			Event.bind(
				this.node.querySelector('.tasks-scrum__action-panel--btn-remove'),
				'click',
				this.itemList.remove.callback
			);
		}
	}

	getSelectedText(number: number): string
	{
		return Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_SELECTED') + parseInt(number, 10);
	}

	static getPanelLabel(number: number): string
	{
		return Loc.getMessage('TASKS_SCRUM_A11Y_ACTION_PANEL_LABEL', {
			'#count#': parseInt(number, 10),
		});
	}

	observeBindElement()
	{
		if (Type.isUndefined(IntersectionObserver))
		{
			return;
		}

		this.observer = new IntersectionObserver((entries) =>
			{
				if (entries[0].isIntersecting === true)
				{
					this.displayPanel();
				}
				else
				{
					this.hidePanel();
				}
			},
			{
				threshold: [0]
			}
		);

		this.observer.observe(this.bindElement);
	}

	displayPanel()
	{
		if (!Dom.isShown(this.getNode()))
		{
			Dom.style(this.getNode(), 'display', 'block');
		}
	}

	hidePanel()
	{
		if (this.hasFocusInside())
		{
			this.returnFocusFromPanel();
		}

		if (Dom.isShown(this.getNode()))
		{
			Dom.style(this.getNode(), 'display', 'none');
		}
	}

	returnFocusFromPanel()
	{
		const {InteractivityChecker} = BX.UI.Accessibility;
		const preferredTargets = [
			this.item.getNode(),
			this.entity.getListItemsNode(),
		];
		const focusTarget = preferredTargets.find((target: ?HTMLElement) => {
			return Boolean(target && target.isConnected && InteractivityChecker.isFocusable(target));
		});

		if (focusTarget)
		{
			focusTarget.focus({preventScroll: true});

			return;
		}

		const entityNode = this.entity.getNode();

		if (!entityNode || !entityNode.isConnected)
		{
			return;
		}

		const entityFocusTarget = [...entityNode.querySelectorAll('button, a[href], input, [tabindex]')]
			.find((target: HTMLElement) => InteractivityChecker.isFocusable(target))
		;

		if (entityFocusTarget)
		{
			entityFocusTarget.focus({preventScroll: true});
		}
	}

	calculatePanelPosition(panel: HTMLElement)
	{
		const position = Dom.getPosition(this.bindElement);

		const top = `${position.top}px`;
		let left = `${position.left}px`;

		const fakePanel = panel.cloneNode(true);
		Dom.style(fakePanel, 'visibility', 'hidden');
		Dom.style(fakePanel, 'top', `${position.top}px`);
		Dom.style(fakePanel, 'left', `${position.left}px`);

		Dom.append(fakePanel, document.body);
		if (this.isPanelWiderThanViewport(fakePanel))
		{
			const fakePanelRect = fakePanel.getBoundingClientRect();
			const windowWidth = (window.innerWidth || document.documentElement.clientWidth);
			left = `${fakePanelRect.left - (fakePanelRect.right - windowWidth + 40)}px`;
		}
		Dom.remove(fakePanel);

		Dom.style(panel, 'top', top);
		Dom.style(panel, 'left', left);
		Dom.style(panel, 'zIndex', 1100);

		this.removeLastSeparator(panel);

		return panel;
	}

	isPanelWiderThanViewport(element: HTMLElement): boolean
	{
		const rect = element.getBoundingClientRect();
		const windowWidth = (window.innerWidth || document.documentElement.clientWidth);

		return (rect.right > windowWidth);
	}

	calculatePanelTopPosition()
	{
		if (!this.getNode())
		{
			return;
		}

		const position = Dom.getPosition(this.bindElement);

		Dom.style(this.getNode(), 'top', `${position.top}px`);
	}

	removeLastSeparator(panel: HTMLElement)
	{
		const actionPanel =  panel.querySelector('.tasks-scrum__action-panel');
		if (Dom.hasClass(actionPanel.lastElementChild, 'tasks-scrum__action-panel--separator'))
		{
			Dom.remove(actionPanel.lastElementChild);
		}
	}
}
