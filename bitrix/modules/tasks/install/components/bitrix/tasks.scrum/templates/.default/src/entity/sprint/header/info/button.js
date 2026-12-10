import {Dom, Event, Loc, Tag} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';

import {Sprint} from '../../sprint';

// The menu is built by the planning view, so the trigger learns its state from the global popup
// events. One subscription is taken for the whole screen: the headers are rebuilt on every counter
// update, and a subscription per render would pile up unbound handlers
const MENU_ID = 'tasks-scrum-sprint-add-menu';

let menuTrigger = null;

function isMenuPopup(baseEvent: BaseEvent): boolean
{
	const [popup] = baseEvent.getCompatData() ?? [];
	if (!popup)
	{
		return false;
	}

	const popupId = popup.getId();

	// main.popup keeps the menu id as is and prefixes it in the compatible mode of Menu
	return (popupId === MENU_ID || popupId === `menu-popup-${MENU_ID}`);
}

function setMenuExpanded(isExpanded: boolean)
{
	if (menuTrigger === null)
	{
		return;
	}

	Dom.attr(menuTrigger, 'aria-expanded', isExpanded ? 'true' : 'false');

	if (!isExpanded)
	{
		menuTrigger = null;
	}
}

function expandMenu(baseEvent: BaseEvent)
{
	if (isMenuPopup(baseEvent))
	{
		setMenuExpanded(true);
	}
}

function collapseMenu(baseEvent: BaseEvent)
{
	if (isMenuPopup(baseEvent))
	{
		setMenuExpanded(false);
	}
}

EventEmitter.subscribe('BX.Main.Popup:onShow', expandMenu);
EventEmitter.subscribe('BX.Main.Popup:onClose', collapseMenu);
// A repeated click destroys the menu without closing it first
EventEmitter.subscribe('BX.Main.Popup:onDestroy', collapseMenu);

export class Button extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.Button');

		this.sprint = sprint;

		this.node = null;
	}

	render(): HTMLElement
	{
		const uiBtnStyles = 'ui-btn ui-btn-xs ui-btn-light ui-btn-round ui-btn-icon-add';

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-add ${uiBtnStyles}"
				aria-label="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_ADD_BUTTON')}"
				data-testid="scrum-sprint-header-add-btn"
			></button>
		`;

		if (this.opensMenu())
		{
			Dom.attr(this.node, 'aria-haspopup', 'true');
			Dom.attr(this.node, 'aria-expanded', 'false');
		}

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	onClick()
	{
		if (this.opensMenu())
		{
			menuTrigger = this.node;
		}

		this.emit('click');
	}

	opensMenu(): boolean
	{
		return !this.sprint.mandatoryExists;
	}
}
