import {clone, Type, Dom, Loc, Event, Tag} from "main.core";
import { EventEmitter } from "main.core.events";
import { ViewMode } from "./view-mode";
import {
	createCardControlButton,
	getCardControlAriaLabel,
	removeCardControlsFromTabOrder,
	restoreCardControlsTabOrder,
} from "./card-control";
import { getGlobalContext, ConditionGroup, TrackingStatus, HelpHint } from "bizproc.automation";

const ADD_CONTROL_ROLE = 'trigger-add-insertion';
const ADD_CONTROL_BUTTON_ROLE = 'trigger-add-insertion-button';
const CARD_ROLE = 'trigger-container';
const FOCUSABLE_SELECTOR = 'a[href], button, input, select, textarea, [tabindex]';

/**
 * Card controls: a stable role to find the control in the markup, and the phrase
 * its accessible name is built from.
 */
const CONTROLS = {
	SETTINGS: { role: 'trigger-settings', message: 'BIZPROC_AUTOMATION_TRIGGER_SETTINGS_BUTTON_ARIA' },
	COPY: { role: 'trigger-copy', message: 'BIZPROC_AUTOMATION_TRIGGER_COPY_BUTTON_ARIA' },
	// the delete role is older than TPL-01 and is looked up by the manage mode, so it is kept as is
	DELETE: { role: 'btn-delete-trigger', message: 'BIZPROC_AUTOMATION_TRIGGER_DELETE_BUTTON_ARIA' },
	SELECT: { role: 'trigger-select', message: 'BIZPROC_AUTOMATION_TRIGGER_SELECT_CHECKBOX_ARIA' },
};

export class Trigger extends EventEmitter
{
	draft: boolean;

	#data: Object<string, any>;
	#deleted: boolean;
	#viewMode: ViewMode;
	#condition: ConditionGroup;
	#node: ?HTMLDivElement;
	#searchMismatch: boolean = false;
	#draggableItem: ?HTMLElement;
	#droppableItem: ?HTMLElement;
	#droppableColumn: ?HTMLElement;
	#stub: ?HTMLElement;

	constructor()
	{
		super();
		this.setEventNamespace('BX.Bizproc.Automation');

		this.draft = false;
		this.#data = {};
		this.#deleted = false;
		this.#viewMode = ViewMode.none();
		this.#condition = new ConditionGroup();
	}

	get node(): HTMLDivElement
	{
		return this.#node;
	}

	get deleted(): boolean
	{
		return this.#deleted;
	}

	get documentStatus(): string
	{
		return this.#data['DOCUMENT_STATUS'] ?? '';
	}

	init(data: Object<string, any>, viewMode: ?ViewMode): void
	{
		this.#data = clone(data);

		if (Type.isString(this.#data['ID']))
		{
			const id = parseInt(this.#data['ID']);
			this.#data['ID'] = Type.isNumber(id) ? id : 0;
		}
		if (!Type.isPlainObject(this.#data['APPLY_RULES']))
		{
			this.#data['APPLY_RULES'] = {};
		}

		if (this.#data['APPLY_RULES'].Condition)
		{
			this.#condition = new ConditionGroup(this.#data['APPLY_RULES'].Condition);
		}
		else
		{
			this.#condition = new ConditionGroup();
		}

		this.#viewMode = Type.isNil(viewMode) ? ViewMode.edit() : viewMode;
		this.#node = this.createNode();
	}

	reInit(data: Object<string, any>, viewMode: ?ViewMode)
	{
		const node = this.#node;
		this.#node = this.createNode();
		this.#applySearchMismatch();
		this.#applyManageMode();
		if (node.parentNode)
		{
			node.parentNode.replaceChild(this.#node, node);
			this.#updateAddControlAriaLabel();
		}
	}

	#updateAddControlAriaLabel(): void
	{
		const button = Trigger.#getInsertionButton(this.#node.previousElementSibling);
		if (!button)
		{
			return;
		}

		const addTitle = Loc.getMessage('BIZPROC_AUTOMATION_CMP_ADD');
		const ariaLabel = Loc.getMessage(
			'BIZPROC_AUTOMATION_CMP_ADD_BEFORE',
			{ '#TITLE#': this.getName() },
		);
		Dom.attr(button, 'aria-label', ariaLabel || addTitle);
	}

	canEdit()
	{
		return getGlobalContext().canEdit;
	}

	getId(): number
	{
		return this.#data['ID'] || 0;
	}

	getStatusId(): string
	{
		return String(this.#data['DOCUMENT_STATUS'] || '');
	}

	getStatus(): ?object
	{
		return getGlobalContext().document.statusList.find(status => String(status.STATUS_ID) === this.getStatusId());
	}

	getCode(): string
	{
		return this.#data['CODE'] ?? '';
	}

	getName(): string
	{
		let triggerName = this.#data['NAME'];
		if (!triggerName)
		{
			const code = this.getCode();
			const trigger = getGlobalContext().availableTriggers.find((trigger) => code === trigger['CODE']);
			triggerName = trigger?.NAME ?? code;
		}

		return triggerName;
	}

	setName(name: string): this
	{
		if (Type.isString(name))
		{
			this.#data['NAME'] = name;
		}

		return this;
	}

	getApplyRules()
	{
		return this.#data['APPLY_RULES'];
	}

	setApplyRules(rules: Object): this
	{
		this.#data['APPLY_RULES'] = rules;

		return this;
	}

	getLogStatus()
	{
		const log = getGlobalContext().tracker.getTriggerLog(this.getId());
		return log ? log.status : null;
	}

	getCondition(): ConditionGroup
	{
		return this.#condition;
	}

	setCondition(condition: ConditionGroup): this
	{
		this.#condition = condition;
		return this;
	}

	isBackwardsAllowed(): boolean
	{
		return this.#data['APPLY_RULES']['ALLOW_BACKWARDS'] === 'Y';
	}

	setAllowBackwards(flag: boolean): this
	{
		this.#data['APPLY_RULES']['ALLOW_BACKWARDS'] = flag ? 'Y' : 'N';

		return this;
	}

	getExecuteBy(): string
	{
		return this.#data['APPLY_RULES']['ExecuteBy'] || '';
	}

	setExecuteBy(userId: number): this
	{
		this.#data['APPLY_RULES']['ExecuteBy'] = userId;

		return this;
	}

	enableManageMode(isActive: boolean): void
	{
		this.#viewMode = ViewMode.manage().setProperty('isActive', isActive);
		this.#applyManageMode();
	}

	/**
	 * The manage mode belongs to the trigger, not to the node: reInit builds a new node, which would
	 * otherwise bring the card controls back into the tab order and lose both the selection checkbox
	 * and the card handler that selects the trigger.
	 */
	#applyManageMode(): void
	{
		if (!this.#node || !this.#viewMode.isManage())
		{
			return;
		}

		Dom.hide(this.#node.querySelector(`[data-role="${CONTROLS.DELETE.role}"]`));

		removeCardControlsFromTabOrder(this.#node);

		if (this.#isSelectionAvailable())
		{
			if (!this.#node.querySelector('.bizproc-automation-trigger-checkbox'))
			{
				Dom.append(this.#createCheckbox(), this.#node);
			}
		}
		else
		{
			Dom.addClass(this.#node, '--locked-node');
		}

		this.#node.onclick = () => {
			if (!this.#isSelectionAvailable())
			{
				return;
			}

			if (this.isSelected())
			{
				this.unselectNode();
			}
			else
			{
				this.selectNode();
			}
		};
	}

	#isSelectionAvailable(): boolean
	{
		return this.#viewMode.isManage() && this.#viewMode.getProperty('isActive', false);
	}

	disableManageMode()
	{
		this.#viewMode = ViewMode.edit();

		const checkboxNode = this.#node.querySelector('.bizproc-automation-trigger-checkbox');
		const deleteButton = this.#node.querySelector(`[data-role="${CONTROLS.DELETE.role}"]`);

		this.#node.onclick = undefined;

		this.#viewMode = ViewMode.edit();
		this.unselectNode();

		Dom.removeClass(this.#node, '--locked-node');
		Dom.remove(checkboxNode);
		Dom.show(deleteButton);
		restoreCardControlsTabOrder(this.#node);
	}

	#createCheckbox(): HTMLElement
	{
		const checkbox = Tag.render`
			<div class="ui-ctl ui-ctl-inline bizproc-automation-trigger-checkbox">
				<input class="ui-ctl-checkbox" type="checkbox" name="name" data-role="${CONTROLS.SELECT.role}"/>
			</div>
		`;

		const input = checkbox.querySelector('input');
		Dom.attr(input, 'aria-label', this.#getControlAriaLabel(CONTROLS.SELECT));

		// without this the card handler would invert the selection a second time
		Event.bind(input, 'click', (event) => event.stopPropagation());
		Event.bind(input, 'change', () => {
			if (input.checked)
			{
				this.selectNode();
			}
			else
			{
				this.unselectNode();
			}
		});

		return checkbox;
	}

	selectNode()
	{
		if (this.#node)
		{
			Dom.addClass(this.#node, '--selected');

			const checkboxNode = this.#node.querySelector('input');
			if (checkboxNode)
			{
				checkboxNode.checked = true;
			}

			this.emit('Trigger:selected');
		}
	}

	unselectNode()
	{
		if (this.#node)
		{
			Dom.removeClass(this.#node, '--selected');

			const checkboxNode = this.#node.querySelector('input');
			if (checkboxNode)
			{
				checkboxNode.checked = false;
			}

			this.emit('Trigger:unselected');
		}
	}

	isSelected(): boolean
	{
		return this.#viewMode.isManage() && Dom.hasClass(this.node, '--selected');
	}

	createNode()
	{
		let wrapperClass = 'bizproc-automation-trigger-item-wrapper';

		if (this.#viewMode.isEdit() && this.canEdit())
		{
			wrapperClass += ' bizproc-automation-trigger-item-wrapper-draggable';
		}

		let settingsBtn = null;
		let copyBtn = null;
		if (this.#viewMode.isEdit())
		{
			settingsBtn = this.#createControl(CONTROLS.SETTINGS, {
				className: 'bizproc-automation-trigger-item-wrapper-edit',
				content: Loc.getMessage('BIZPROC_AUTOMATION_CMP_EDIT'),
			});

			// the card keeps its own handler for the non-interactive parts, and in manage mode
			// the card click toggles the selection, so the event is let through there
			Event.bind(settingsBtn, 'click', (event) => {
				if (this.#viewMode.isManage())
				{
					return;
				}

				event.stopPropagation();
				this.onSettingsButtonClick(settingsBtn);
			});

			copyBtn = this.#createControl(CONTROLS.COPY, {
				className: 'bizproc-automation-trigger-btn-copy',
				content: Loc.getMessage('BIZPROC_AUTOMATION_CMP_COPY') || 'copy',
			});

			Event.bind(copyBtn, 'click', this.onCopyButtonClick.bind(this, copyBtn));
		}

		if (this.getLogStatus() === TrackingStatus.COMPLETED)
		{
			wrapperClass += ' bizproc-automation-trigger-item-wrapper-complete';
		}
		else if (getGlobalContext().document.getPreviousStatusIdList().includes(this.getStatusId()))
		{
			wrapperClass += ' bizproc-automation-trigger-item-wrapper-complete-light';
		}

		const triggerName = this.getName();

		let containerClass = 'bizproc-automation-trigger-item';

		if (this.getLogStatus() === TrackingStatus.COMPLETED)
		{
			containerClass += ' --complete';
		}
		else if (this.draft)
		{
			containerClass += ' --draft';
		}

		const div = Dom.create('DIV', {
			attrs: {
				'data-role': CARD_ROLE,
				'className': containerClass,
				'data-type': 'item-trigger'
			},
			children: [
				Dom.create("div", {
					attrs: {
						className: wrapperClass
					},
					children: [
						Dom.create("div", {
							attrs: {
								className: "bizproc-automation-trigger-item-wrapper-text",
								title: triggerName,
							},
							text: triggerName
						})
					]
				}),
				copyBtn,
				settingsBtn,
			]
		});

		if (!this.#viewMode.isEdit())
		{
			return div;
		}

		if (this.canEdit())
		{
			this.registerItem(div);
		}

		const deleteBtn = this.#createControl(CONTROLS.DELETE, {
			className: 'bizproc-automation-trigger-btn-delete',
		});

		Event.bind(deleteBtn, 'click', this.onDeleteButtonClick.bind(this, deleteBtn));

		div.appendChild(deleteBtn);

		if (this.#viewMode.isEdit())
		{
			Event.bind(div, 'click', this.onSettingsButtonClick.bind(this, div));
		}

		return div;
	}

	#createControl(
		control: { role: string, message: string },
		params: { className: string, content?: string },
	): HTMLElement
	{
		return createCardControlButton({
			role: control.role,
			className: params.className,
			ariaLabel: this.#getControlAriaLabel(control),
			content: params.content,
			isDisabled: !this.canEdit(),
		});
	}

	#getControlAriaLabel(control: { role: string, message: string }): string
	{
		return getCardControlAriaLabel(control.message, this.getName());
	}

	onSettingsButtonClick(button)
	{
		if (!this.canEdit())
		{
			HelpHint.showNoPermissionsHint(button);
		}
		else if (!this.#viewMode.isManage())
		{
			this.emit('Trigger:onSettingsOpen', {trigger: this});
		}
	}

	onCopyButtonClick(button: HTMLElement, event)
	{
		event.stopPropagation();

		if (!this.canEdit())
		{
			HelpHint.showNoPermissionsHint(button);
		}
		else if (!this.#viewMode.isManage())
		{
			const trigger = new Trigger();
			const initData = this.serialize();
			delete initData['ID'];

			const clearRules = this.getSettingProperties()
				.filter((property) => property.Copyable === false)
				.map((property) => property.Id)
			;

			clearRules.forEach(key => delete initData['APPLY_RULES'][key]);

			trigger.init(initData, this.#viewMode);
			this.emit('Trigger:copied', {trigger});
		}
	}
	onSearch(event)
	{
		if (!this.#node)
		{
			return;
		}

		const query = event.getData().queryString;
		const match = !query || this.getName().toLowerCase().indexOf(query) >= 0;

		this.#searchMismatch = !match;
		this.#applySearchMismatch();
	}

	/**
	 * A card filtered out by the search is dimmed by a class and taken out of the tab order and of
	 * the accessibility tree by `inert`. The state belongs to the trigger, not to the node: reInit
	 * builds a new node and would otherwise bring the card back into both.
	 */
	#applySearchMismatch(): void
	{
		if (!this.#node)
		{
			return;
		}

		Dom[this.#searchMismatch ? 'addClass' : 'removeClass'](this.#node, '--search-mismatch');
		Dom.attr(this.#node, 'inert', this.#searchMismatch ? true : null);
	}

	registerItem(object)
	{
		if (Type.isNil(object["__bxddid"]))
		{
			object.onbxdragstart = BX.proxy(this.dragStart, this);
			object.onbxdrag = BX.proxy(this.dragMove, this);
			object.onbxdragstop = BX.proxy(this.dragStop, this);
			object.onbxdraghover = BX.proxy(this.dragOver, this);
			jsDD.registerObject(object);
			jsDD.registerDest(object, 1);
		}
	}

	unregisterItem(object)
	{
		object.onbxdragstart = undefined;
		object.onbxdrag = undefined;
		object.onbxdragstop = undefined;
		object.onbxdraghover = undefined;
		jsDD.unregisterObject(object);
		jsDD.unregisterDest(object);
	}

	dragStart()
	{
		this.#draggableItem = BX.proxy_context;

		if (!this.#draggableItem)
		{
			jsDD.stopCurrentDrag();
			return;
		}

		if (!this.#stub)
		{
			const itemWidth = this.#draggableItem.offsetWidth;
			this.#stub = this.#draggableItem.cloneNode(true);
			this.#stub.style.position = "absolute";
			this.#stub.classList.add("bizproc-automation-trigger-item-drag");
			this.#stub.style.width = itemWidth + "px";
			document.body.appendChild(this.#stub);
		}
	}

	dragMove(x, y)
	{
		this.#stub.style.left = x + "px";
		this.#stub.style.top = y + "px";
	}

	dragOver(destination, x, y)
	{
		if (this.#droppableItem)
		{
			this.#droppableItem.classList.remove("bizproc-automation-trigger-item-pre");
		}

		if (this.#droppableColumn)
		{
			this.#droppableColumn.classList.remove("bizproc-automation-trigger-list-pre");
		}

		const type = destination.getAttribute("data-type");

		if (type === "item-trigger")
		{
			this.#droppableItem = destination;
			this.#droppableColumn = null;
		}

		if (type === "column-trigger")
		{
			this.#droppableColumn = destination.querySelector('[data-role="trigger-list"]');
			this.#droppableItem = null;
		}

		if (this.#droppableItem)
		{
			this.#droppableItem.classList.add("bizproc-automation-trigger-item-pre");
		}

		if (this.#droppableColumn)
		{
			this.#droppableColumn.classList.add("bizproc-automation-trigger-list-pre");
		}
	}

	dragStop(x, y, event)
	{
		event = event || window.event;
		let trigger = null;
		const isCopy = event && (event.ctrlKey || event.metaKey);
		const copyTrigger = (parent, statusId) => {
			const trigger = new Trigger();
			const initData = parent.serialize();
			delete initData['ID'];

			const clearRules = this.getSettingProperties()
				.filter((property) => property.Copyable === false)
				.map((property) => property.Id)
			;

			clearRules.forEach(key => delete initData['APPLY_RULES'][key]);

			initData['DOCUMENT_STATUS'] = statusId;
			trigger.init(initData, parent.#viewMode);

			return trigger;
		};

		if (this.#draggableItem)
		{
			if (this.#droppableItem)
			{
				this.#droppableItem.classList.remove("bizproc-automation-trigger-item-pre");
				const thisColumn = this.#droppableItem.parentNode;
				if (!isCopy)
				{
					thisColumn.insertBefore(this.#draggableItem, this.#droppableItem);
					this.moveTo(thisColumn.getAttribute('data-status-id'));
				}
				else
				{
					trigger = copyTrigger(this, thisColumn.getAttribute('data-status-id'));
					thisColumn.insertBefore(trigger.#node, this.#droppableItem);
				}
			}
			else if (this.#droppableColumn)
			{
				this.#droppableColumn.classList.remove("bizproc-automation-trigger-list-pre");
				if (!isCopy)
				{
					this.#droppableColumn.appendChild(this.#draggableItem);
					this.moveTo(this.#droppableColumn.getAttribute('data-status-id'));
				}
				else
				{
					trigger = copyTrigger(this, this.#droppableColumn.getAttribute('data-status-id'));
					this.#droppableColumn.appendChild(trigger.#node);
				}
			}

			if (trigger)
			{
				this.emit('Trigger:copied', {
					trigger,
					skipInsert: true,
				});
			}
		}

		this.#stub.parentNode.removeChild(this.#stub);
		this.#stub = null;
		this.#draggableItem = null;
		this.#droppableItem = null;
	}

	onDeleteButtonClick(button: HTMLElement, event)
	{
		event.stopPropagation();

		if (!this.canEdit())
		{
			HelpHint.showNoPermissionsHint(button);

			return;
		}

		if (this.#viewMode.isManage())
		{
			return;
		}

		const listNode = this.#node.parentNode;
		const nextCardNode = Trigger.#findNextCardNode(this.#node);
		const nextPageStop = Trigger.#findNextPageStop(this.#node);

		// ALG-01: focus leaves the card while the card is still in the document
		this.#findRemovalFocusTarget()?.focus();

		Dom.remove(this.#node);
		this.emit('Trigger:deleted', {trigger: this});

		// the manager rebuilds the insertion controls, so the button focused above no longer exists
		const target = (
			Trigger.#findFirstCardControl(nextCardNode)
			?? Trigger.#findFirstCardControl(Trigger.#findLastCardNode(listNode))
			?? (Trigger.#isFocusable(nextPageStop) ? nextPageStop : null)
			?? Trigger.#findInsertionButtonAt(listNode, nextCardNode)
			?? Trigger.#asFocusableContainer(listNode)
		);

		target?.focus();
	}

	/**
	 * An insertion control of a trigger list is invisible until something inside it is focused, so
	 * the focus left on it after a deletion reads as lost. It goes to the next stop instead: the card
	 * that took the place of the removed one, then the last card left, then out of the emptied list.
	 */
	static #findFirstCardControl(cardNode: ?Element): ?HTMLElement
	{
		if (!Trigger.#isFocusable(cardNode))
		{
			return null;
		}

		return cardNode.querySelector('button[data-role]');
	}

	/**
	 * A card filtered out by the search stays in the list under `inert`, and `focus()` inside an
	 * inert subtree does nothing, so such a node is no stop at all and the focus would fall to `body`.
	 */
	static #isFocusable(node: ?Element): boolean
	{
		return Boolean(node?.isConnected) && node.closest('[inert]') === null;
	}

	static #findLastCardNode(listNode: ?Element): ?Element
	{
		const cards = listNode?.querySelectorAll(`[data-role="${CARD_ROLE}"]`) ?? [];

		return cards[cards.length - 1] ?? null;
	}

	static #findNextPageStop(card: HTMLElement): ?HTMLElement
	{
		const root = card.closest('.automation-base-node') ?? card.ownerDocument.body;
		const stops = [...root.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
			(node) => (
				!card.contains(node)
				&& node.tabIndex >= 0
				&& node.offsetParent !== null
				&& Trigger.#isFocusable(node)
			),
		);

		return stops.find(
			(node) => (card.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) > 0,
		) ?? null;
	}

	#findRemovalFocusTarget(): ?HTMLElement
	{
		return (
			Trigger.#getInsertionButton(this.#node.previousElementSibling)
			?? Trigger.#getInsertionButton(this.#node.nextElementSibling)
			?? Trigger.#asFocusableContainer(this.#node.parentNode)
		);
	}

	static #getInsertionButton(control: ?Element): ?HTMLElement
	{
		if (control?.dataset.role !== ADD_CONTROL_ROLE)
		{
			return null;
		}

		return control.querySelector(`[data-role="${ADD_CONTROL_BUTTON_ROLE}"]`);
	}

	static #findNextCardNode(card: HTMLElement): ?Element
	{
		let node = card.nextElementSibling;
		while (node && node.dataset.role !== CARD_ROLE)
		{
			node = node.nextElementSibling;
		}

		return node;
	}

	/**
	 * The insertion button left on the place of the removed card: the one before the trigger
	 * that moved up, or the trailing one when the removed card was the last.
	 */
	static #findInsertionButtonAt(listNode: ?Element, nextCardNode: ?Element): ?HTMLElement
	{
		if (!listNode)
		{
			return null;
		}

		if (nextCardNode?.parentNode === listNode)
		{
			return Trigger.#getInsertionButton(nextCardNode.previousElementSibling);
		}

		const controls = listNode.querySelectorAll(`[data-role="${ADD_CONTROL_ROLE}"]`);

		return Trigger.#getInsertionButton(controls[controls.length - 1]);
	}

	static #asFocusableContainer(listNode: ?Element): ?HTMLElement
	{
		if (!listNode)
		{
			return null;
		}

		if (listNode.hasAttribute('tabindex'))
		{
			return listNode;
		}

		// last resort of ALG-01: the stage container takes focus from code, never from Tab
		Dom.attr(listNode, 'tabindex', '-1');
		Event.bindOnce(listNode, 'blur', () => {
			Dom.attr(listNode, 'tabindex', null);
		});

		return listNode;
	}

	updateData(data: Object<string, any>): void
	{
		if (Type.isPlainObject(data))
		{
			this.#data = data;
		}
		else
		{
			throw 'Invalid data';
		}
	}

	markDeleted(): this
	{
		this.#deleted = true;

		return this;
	}

	serialize(): Object<string, any>
	{
		const data = clone(this.#data);
		if (this.#deleted)
		{
			data['DELETED'] = 'Y';
		}

		if (!Type.isPlainObject(data.APPLY_RULES))
		{
			data.APPLY_RULES = {};
		}

		if (!this.#condition.items.length)
		{
			delete data.APPLY_RULES.Condition;
		}
		else
		{
			data.APPLY_RULES.Condition = this.#condition.serialize();
		}

		return data;
	}

	moveTo(statusId)
	{
		this.#data['DOCUMENT_STATUS'] = statusId;
		this.emit('Trigger:modified', {trigger: this});
	}

	getReturnProperties()
	{
		const triggerData = getGlobalContext().availableTriggers.find(trigger => trigger['CODE'] === this.getCode());

		return triggerData && Type.isArray(triggerData.RETURN) ? triggerData.RETURN : [];
	}

	getSettingProperties(): Array
	{
		const triggerData = getGlobalContext().availableTriggers.find(trigger => trigger['CODE'] === this.getCode());

		if (triggerData.SETTINGS && triggerData.SETTINGS.Properties)
		{
			return triggerData.SETTINGS.Properties;
		}

		return [];
	}
}
