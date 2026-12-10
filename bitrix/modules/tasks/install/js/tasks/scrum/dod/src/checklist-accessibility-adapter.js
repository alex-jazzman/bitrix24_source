import { Event, Loc, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { InteractivityChecker } from 'ui.a11y';

import {
	CHECKLIST_ACTION_TEST_ID_PREFIX,
	CHECKLIST_DESTRUCTIVE_ACTIONS,
	CHECKLIST_MODEL_CONTAINER_SELECTOR,
	CHECKLIST_TOP_ADD_TEST_ID,
	ChecklistFocusDispatcher,
} from './checklist-focus-dispatcher';

const CHECKLIST_CHANGED_EVENT = 'BX.Tasks.CheckListItem:CheckListChanged';
const NATIVE_CONTROL_SELECTOR = 'button, input, select, textarea';
const ANIMATION_STYLE_PROPERTIES = new Set([
	'height',
	'opacity',
	'overflow',
	'overflow-x',
	'overflow-y',
]);

type ChecklistFields = {
	getTitle?: () => mixed,
	getDisplaySortIndex?: () => mixed,
	getIsComplete?: () => mixed,
	getIsImportant?: () => mixed,
	getIsSelected?: () => mixed,
	getIsCollapse?: () => mixed,
};

type ChecklistNode = {
	fields?: ChecklistFields,
	findChild?: (nodeId: string) => ChecklistNode | null,
	getNodesById?: () => Map<string, ChecklistNode>,
	getContainer?: () => HTMLElement | null,
	isCheckList?: () => boolean,
	checkCanAdd?: () => boolean,
	checkCanUpdate?: () => boolean,
	checkCanRemove?: () => boolean,
	checkCanToggle?: () => boolean,
	showCompleteAllButton?: () => boolean,
	toggleUpdateMode?: () => void,
};

type CapabilityMethod =
	| 'checkCanAdd'
	| 'checkCanUpdate'
	| 'checkCanRemove'
	| 'checkCanToggle'
	| 'showCompleteAllButton'
;

type StateGetter =
	| 'getIsComplete'
	| 'getIsImportant'
	| 'getIsSelected'
	| 'getIsCollapse'
;

type ChecklistInstance = {
	renderTo?: HTMLElement | null,
	getRenderTo?: () => HTMLElement | null,
	getTreeStructure: () => ChecklistNode | null,
};

type OwnedAttribute = {
	originalValue: string | null,
	appliedValue: string,
};

type MountState = {
	renderTo: HTMLElement,
	tree: ChecklistNode,
};

type NodeIndex = {
	tree: ChecklistNode,
	nodes: Map<string, ChecklistNode>,
};

export class ChecklistAccessibilityAdapter
{
	root: HTMLElement | null = null;
	instance: ChecklistInstance | null = null;
	tree: ChecklistNode | null = null;
	renderTo: HTMLElement | null = null;
	observer: MutationObserver | null = null;
	focusDispatcher: ChecklistFocusDispatcher | null = null;
	pendingFocusContext: Object | null = null;
	pendingFocusEvent: MouseEvent | null = null;
	actions: Map<HTMLElement, () => void> = new Map();
	localRefreshScopes: Map<HTMLElement, HTMLElement> = new Map();
	ownedAttributes: Map<HTMLElement, Map<string, OwnedAttribute>> = new Map();
	refreshTouchedElements: Set<HTMLElement> | null = null;
	pendingRefreshScopes: Set<HTMLElement> = new Set();
	refreshScheduled = false;
	refreshRevision = 0;

	constructor(root?: HTMLElement, instance?: ChecklistInstance)
	{
		if (root && instance)
		{
			this.mount(root, instance);
		}
	}

	mount(
		root: HTMLElement,
		instance: ChecklistInstance,
		focusDispatcher: ?ChecklistFocusDispatcher = null,
	): boolean
	{
		this.destroy();

		const mountState = this.getMountState(root, instance);
		if (!mountState)
		{
			return false;
		}
		const { renderTo, tree } = mountState;

		this.root = root;
		this.instance = instance;
		this.tree = tree;
		this.renderTo = renderTo;
		this.focusDispatcher = focusDispatcher || this.createFocusDispatcher(root);

		Event.bind(root, 'keydown', this.handleKeyDown);
		Event.bind(root, 'click', this.handleCaptureClick, true);
		Event.bind(root, 'click', this.handleClick);
		EventEmitter.subscribe(CHECKLIST_CHANGED_EVENT, this.handleChecklistChanged);
		this.observeRoot(root);
		if (!this.refresh(root))
		{
			this.destroy();

			return false;
		}

		return true;
	}

	refresh(scope?: HTMLElement): boolean
	{
		const root = this.root;
		const instance = this.instance;
		if (!root || !instance)
		{
			return false;
		}

		const renderTo = this.getInstanceRenderTo(instance);
		const tree = this.getInstanceTree(instance);
		if (
			!this.isElement(renderTo)
			|| renderTo === root
			|| !root.contains(renderTo)
			|| renderTo !== this.renderTo
			|| !tree
			|| !Type.isFunction(tree.findChild)
		)
		{
			this.destroy();

			return false;
		}

		const refreshScope = this.isElement(scope) ? scope : root;
		if (refreshScope !== root && !root.contains(refreshScope))
		{
			return false;
		}

		this.tree = tree;
		const previouslyManaged = [...this.ownedAttributes.keys()].filter((element) => (
			!root.contains(element) || element === refreshScope || refreshScope.contains(element)
		));
		this.refreshTouchedElements = new Set();
		this.removeActionsWithin(refreshScope);
		this.adaptTopAddAction(refreshScope, tree, renderTo);

		const nodeIndex = this.createNodeIndex(tree);
		this.queryWithin(refreshScope, CHECKLIST_MODEL_CONTAINER_SELECTOR).forEach((container) => {
			const node = this.resolveNode(container, nodeIndex);
			if (!node)
			{
				this.restoreManagedWithin(container);

				return;
			}

			if (container.classList.contains('tasks-checklist-wrapper'))
			{
				this.adaptChecklist(container, node);
			}
			else
			{
				this.adaptItem(container, node);
			}

			this.adaptEditControls(container, node);
		});

		previouslyManaged.forEach((element) => {
			if (!this.refreshTouchedElements?.has(element))
			{
				this.clearManagedElement(element);
			}
		});
		this.refreshTouchedElements = null;

		return true;
	}

	destroy(): void
	{
		this.observer?.disconnect();
		this.observer = null;

		if (this.root)
		{
			Event.unbind(this.root, 'keydown', this.handleKeyDown);
			Event.unbind(this.root, 'click', this.handleCaptureClick, true);
			Event.unbind(this.root, 'click', this.handleClick);
			EventEmitter.unsubscribe(CHECKLIST_CHANGED_EVENT, this.handleChecklistChanged);
		}

		this.ownedAttributes.forEach((attributes, element) => {
			attributes.forEach((attribute, name) => {
				if (element.getAttribute(name) !== attribute.appliedValue)
				{
					return;
				}

				if (Type.isNull(attribute.originalValue))
				{
					element.removeAttribute(name);
				}
				else
				{
					element.setAttribute(name, attribute.originalValue);
				}
			});
		});

		this.actions.clear();
		this.localRefreshScopes.clear();
		this.ownedAttributes.clear();
		this.refreshTouchedElements = null;
		this.pendingRefreshScopes.clear();
		this.refreshScheduled = false;
		this.refreshRevision++;
		this.root = null;
		this.instance = null;
		this.tree = null;
		this.renderTo = null;
		this.focusDispatcher = null;
		this.pendingFocusContext = null;
		this.pendingFocusEvent = null;
	}

	createFocusDispatcher(root: HTMLElement): ChecklistFocusDispatcher
	{
		return new ChecklistFocusDispatcher({
			getActiveElement: () => {
				const activeElement = root.ownerDocument.activeElement;

				return this.isElement(activeElement) && activeElement.isConnected ? activeElement : null;
			},
			isFocusTarget: (element) => this.isElement(element) && InteractivityChecker.isFocusable(element),
			getFallbackTarget: () => null,
		});
	}

	adaptTopAddAction(scope: HTMLElement, tree: ChecklistNode, renderTo: HTMLElement): void
	{
		const prefix = 'checklistArea_';
		if (!renderTo.id.startsWith(prefix))
		{
			return;
		}

		const expectedId = `addCheckList_${renderTo.id.slice(prefix.length)}`;
		this.queryWithin(scope, '.tasks-checklist-list-actions .tasks-checklist-item-add-btn[id]')
			.forEach((element) => {
				const allowed = element.id === expectedId && this.callCapability(tree, 'checkCanAdd');
				if (!allowed)
				{
					this.clearManagedElement(element);

					return;
				}

				this.enhanceCustomAction(
					element,
					{
						role: 'button',
						tabindex: '0',
						'data-testid': CHECKLIST_TOP_ADD_TEST_ID,
					},
					() => {
						const currentTree = this.getCurrentTree();
						if (!currentTree || !this.callCapability(currentTree, 'checkCanAdd'))
						{
							return;
						}

						element.click();
						this.refresh(this.root || undefined);
					},
					this.root || scope,
				);
			});
	}

	adaptChecklist(container: HTMLElement, node: ChecklistNode): void
	{
		const nodeId = container.id;
		const header = this.getDirectChild(container, 'tasks-checklist-header-wrapper');
		const itemsWrapper = this.getDirectChild(container, 'tasks-checklist-items-wrapper');
		const actions = header?.querySelector('.tasks-checklist-header-actions');
		const listActions = itemsWrapper
			? this.getDirectChild(itemsWrapper, 'tasks-checklist-items-list-actions')
			: null
		;

		this.adaptModelAction(
			header?.querySelector('.tasks-checklist-header-name-edit-btn'),
			container,
			node,
			this.callCapability(node, 'checkCanUpdate'),
			{
				role: 'button',
				tabindex: '0',
				'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_RENAME', node),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.title}${nodeId}`,
			},
			'edit',
			'checkCanUpdate',
		);

		this.adaptModelAction(
			actions?.querySelector('.tasks-checklist-action-complete-all-btn'),
			container,
			node,
			this.callCapability(node, 'showCompleteAllButton'),
			{
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['complete-all']}${nodeId}`,
			},
			'click',
			'showCompleteAllButton',
		);

		this.adaptModelAction(
			actions?.querySelector('.tasks-checklist-action-group-btn'),
			container,
			node,
			this.callCapability(node, 'checkCanAdd'),
			{
				role: 'button',
				tabindex: '0',
				'aria-pressed': this.getFieldState(node, 'getIsSelected'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.group}${nodeId}`,
			},
			'click',
			'checkCanAdd',
		);

		const collapse = actions?.querySelector('.tasks-checklist-action-collapse-btn');
		this.adaptModelAction(
			collapse,
			container,
			node,
			Boolean(collapse),
			{
				role: 'button',
				tabindex: '0',
				'aria-label': this.getCollapseLabel(node),
				'aria-expanded': this.getFieldState(node, 'getIsCollapse', true),
				'aria-controls': `subItems_${nodeId}`,
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.collapse}${nodeId}`,
			},
			'click',
		);

		this.adaptModelAction(
			listActions?.querySelector('.tasks-checklist-item-add-btn'),
			container,
			node,
			this.callCapability(node, 'checkCanAdd'),
			{
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-add']}${nodeId}`,
			},
			'click',
			'checkCanAdd',
		);

		this.adaptModelAction(
			listActions?.querySelector('.tasks-checklist-item-remove-btn'),
			container,
			node,
			this.callCapability(node, 'checkCanRemove'),
			{
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.remove}${nodeId}`,
			},
			'click',
			'checkCanRemove',
		);
	}

	adaptItem(container: HTMLElement, node: ChecklistNode): void
	{
		const nodeId = container.id;
		const inner = this.getDirectChild(container, 'tasks-checklist-item-inner');
		if (!inner)
		{
			return;
		}

		this.adaptModelAction(
			inner.querySelector('.tasks-checklist-item-number'),
			container,
			node,
			this.callCapability(node, 'checkCanUpdate'),
			{
				role: 'button',
				tabindex: '0',
				'aria-label': this.getItemEditLabel(node),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-title']}${nodeId}`,
			},
			'edit',
			'checkCanUpdate',
		);

		this.adaptModelAction(
			this.getCompleteControl(inner),
			container,
			node,
			this.callCapability(node, 'checkCanToggle'),
			{
				role: 'checkbox',
				tabindex: '0',
				'aria-label': this.getNodeTitle(node),
				'aria-checked': this.getFieldState(node, 'getIsComplete'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.complete}${nodeId}`,
			},
			'click',
			'checkCanToggle',
		);

		this.adaptModelAction(
			inner.querySelector('.tasks-checklist-item-important'),
			container,
			node,
			this.callCapability(node, 'checkCanUpdate'),
			{
				role: 'button',
				tabindex: '0',
				'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_IMPORTANT', node),
				'aria-pressed': this.getFieldState(node, 'getIsImportant'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.important}${nodeId}`,
			},
			'click',
			'checkCanUpdate',
		);

		const removeButton = inner.querySelector('button.tasks-checklist-item-remove');
		if (this.isElement(removeButton))
		{
			if (this.callCapability(node, 'checkCanRemove'))
			{
				this.enhanceNativeControl(removeButton, {
					type: 'button',
					'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_REMOVE', node),
					'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-remove']}${nodeId}`,
				});
			}
			else
			{
				this.clearManagedElement(removeButton);
			}
		}

		const select = inner.querySelector('input.tasks-checklist-item-group-checkbox');
		if (this.isElement(select))
		{
			const canSelect = this.callCapability(node, 'checkCanUpdate');
			const checklistContainer = select.closest('.tasks-checklist-wrapper[id]');
			this.enhanceNativeControl(select, {
				'aria-label': this.getContextLabel('TASKS_CHECKLIST_GROUP_ACTIONS', node),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.select}${nodeId}`,
				...(canSelect ? {} : { disabled: '' }),
			}, this.isElement(checklistContainer) ? checklistContainer : container);
			if (canSelect)
			{
				this.restoreOwnedAttribute(select, 'disabled');
			}
		}

		const attachmentContainer = this.getDirectChild(container, 'tasks-checklist-item-attachment');
		attachmentContainer?.querySelectorAll('.tasks-checklist-item-attachment-file-remove')
			.forEach((remove) => {
				if (!this.isElement(remove))
				{
					return;
				}

				const attachment = remove.closest('.tasks-checklist-item-attachment-file');
				const fileId = this.isElement(attachment)
					? attachment.dataset.bxId || attachment.id.replace(/^disk-attach-/, '')
					: ''
				;
				const fileName = this.isElement(attachment)
					? attachment.querySelector('.tasks-checklist-item-attachment-file-name-text')?.textContent?.trim() || ''
					: ''
				;
				this.adaptModelAction(
					remove,
					container,
					node,
					Boolean(fileId) && this.callCapability(node, 'checkCanUpdate'),
					{
						role: 'button',
						tabindex: '0',
						'aria-label': this.joinLabel(
							Loc.getMessage('TASKS_CHECKLIST_MOBILE_POPUP_MENU_REMOVE') || '',
							fileName,
						),
						'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-${fileId}`,
					},
					'click',
					'checkCanUpdate',
				);
			});
	}

	adaptEditControls(container: HTMLElement, node: ChecklistNode): void
	{
		const nodeId = container.id;
		const input = [...container.querySelectorAll('input.ui-ctl-element')].find((candidate) => (
			candidate.id === `text_${nodeId}`
			&& candidate.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === container
		));
		if (!this.isElement(input))
		{
			return;
		}
		if (!this.callCapability(node, 'checkCanUpdate'))
		{
			this.clearManagedElement(input);
			const clearButton = input.parentElement?.querySelector('button.ui-ctl-icon-clear');
			if (this.isElement(clearButton))
			{
				this.clearManagedElement(clearButton);
			}

			return;
		}

		const inputLabel = node.isCheckList?.() === true
			? Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_2') || this.getNodeTitle(node)
			: Loc.getMessage('TASKS_CHECKLIST_NEW_ITEM_PLACEHOLDER') || this.getNodeTitle(node)
		;
		this.enhanceNativeControl(input, {
			'aria-label': inputLabel,
			'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['edit-input']}${nodeId}`,
		});

		const clearButton = input.parentElement?.querySelector('button.ui-ctl-icon-clear');
		if (this.isElement(clearButton))
		{
			this.enhanceNativeControl(clearButton, {
				type: 'button',
				'aria-label': Loc.getMessage(
					'TASKS_SCRUM_DOD_CHECKLIST_CLEAR_FIELD',
					{ '#FIELD#': inputLabel },
				) || inputLabel,
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['edit-clear']}${nodeId}`,
			});
		}
	}

	adaptModelAction(
		element: Element | null | undefined,
		container: HTMLElement,
		node: ChecklistNode,
		allowed: boolean,
		attributes: { [key: string]: string },
		activation: 'click' | 'edit',
		capability?: CapabilityMethod,
	): void
	{
		if (!this.isElement(element))
		{
			return;
		}

		if (!allowed)
		{
			this.clearManagedElement(element);

			return;
		}

		this.enhanceCustomAction(element, attributes, () => {
			const currentNode = this.resolveNode(container);
			if (
				!currentNode
				|| (capability && !this.callCapability(currentNode, capability))
			)
			{
				return;
			}

			if (activation === 'edit')
			{
				if (!Type.isFunction(currentNode.toggleUpdateMode))
				{
					return;
				}

				currentNode.toggleUpdateMode();
			}
			else
			{
				element.click();
			}

			this.refresh(this.root?.contains(container) ? container : this.root || undefined);
		}, container);
	}

	enhanceCustomAction(
		element: HTMLElement,
		attributes: { [key: string]: string },
		action: () => void,
		refreshScope: HTMLElement,
	): void
	{
		if (element.matches(NATIVE_CONTROL_SELECTOR))
		{
			return;
		}

		Object.entries(attributes).forEach(([name, value]) => this.setOwnedAttribute(element, name, value));
		this.actions.set(element, action);
		this.localRefreshScopes.set(element, refreshScope);
	}

	enhanceNativeControl(
		element: HTMLElement,
		attributes: { [key: string]: string },
		refreshScope?: HTMLElement,
	): void
	{
		Object.entries(attributes).forEach(([name, value]) => this.setOwnedAttribute(element, name, value));
		this.actions.delete(element);
		if (refreshScope)
		{
			this.localRefreshScopes.set(element, refreshScope);
		}
		else
		{
			this.localRefreshScopes.delete(element);
		}
	}

	setOwnedAttribute(element: HTMLElement, name: string, value: string): void
	{
		this.refreshTouchedElements?.add(element);
		let attributes = this.ownedAttributes.get(element);
		if (!attributes)
		{
			attributes = new Map();
			this.ownedAttributes.set(element, attributes);
		}

		const owned = attributes.get(name);
		attributes.set(name, {
			originalValue: owned ? owned.originalValue : element.getAttribute(name),
			appliedValue: value,
		});
		element.setAttribute(name, value);
	}

	restoreOwnedAttribute(element: HTMLElement, name: string): void
	{
		const attributes = this.ownedAttributes.get(element);
		const attribute = attributes?.get(name);
		if (!attributes || !attribute)
		{
			return;
		}

		if (element.getAttribute(name) === attribute.appliedValue)
		{
			if (Type.isNull(attribute.originalValue))
			{
				element.removeAttribute(name);
			}
			else
			{
				element.setAttribute(name, attribute.originalValue);
			}
		}

		attributes.delete(name);
		if (attributes.size === 0)
		{
			this.ownedAttributes.delete(element);
		}
	}

	clearManagedElement(element: HTMLElement): void
	{
		this.actions.delete(element);
		this.localRefreshScopes.delete(element);
		const names = [...(this.ownedAttributes.get(element)?.keys() || [])];
		names.forEach((name) => this.restoreOwnedAttribute(element, name));
	}

	restoreManagedWithin(scope: HTMLElement): void
	{
		[...this.ownedAttributes.keys()].forEach((element) => {
			if (element === scope || scope.contains(element))
			{
				this.clearManagedElement(element);
			}
		});
	}

	removeActionsWithin(scope: HTMLElement): void
	{
		[...this.actions.keys()].forEach((element) => {
			if (element === scope || scope.contains(element))
			{
				this.actions.delete(element);
			}
		});
		[...this.localRefreshScopes.keys()].forEach((element) => {
			if (element === scope || scope.contains(element))
			{
				this.localRefreshScopes.delete(element);
			}
		});
	}

	resolveNode(container: HTMLElement, nodeIndex: ?NodeIndex = null): ChecklistNode | null
	{
		const root = this.root;
		const renderTo = this.renderTo;
		const tree = this.getCurrentTree();
		if (
			!root
			|| !renderTo
			|| !root.contains(container)
			|| !renderTo.contains(container)
			|| !tree
			|| !Type.isFunction(tree.findChild)
		)
		{
			return null;
		}

		const node = nodeIndex?.tree === tree
			? nodeIndex.nodes.get(container.id) || null
			: tree.findChild(container.id)
		;

		return node && Type.isFunction(node.getContainer) && node.getContainer() === container
			? node
			: null
		;
	}

	createNodeIndex(tree: ChecklistNode): ?NodeIndex
	{
		return Type.isFunction(tree.getNodesById) ? { tree, nodes: tree.getNodesById() } : null;
	}

	getCurrentTree(): ChecklistNode | null
	{
		const instance = this.instance;
		const root = this.root;
		const renderTo = instance ? this.getInstanceRenderTo(instance) : null;
		if (
			!instance
			|| !root
			|| !renderTo
			|| renderTo === root
			|| renderTo !== this.renderTo
			|| !root.contains(renderTo)
		)
		{
			return null;
		}

		const tree = this.getInstanceTree(instance);
		if (!tree || !Type.isFunction(tree.findChild))
		{
			return null;
		}

		this.tree = tree;

		return tree;
	}

	getInstanceTree(instance: ChecklistInstance): ChecklistNode | null
	{
		return Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
	}

	getInstanceRenderTo(instance: ChecklistInstance): HTMLElement | null
	{
		const renderTo = Type.isFunction(instance?.getRenderTo)
			? instance.getRenderTo()
			: instance?.renderTo
		;

		return this.isElement(renderTo) ? renderTo : null;
	}

	getMountState(root: HTMLElement, instance: ChecklistInstance): MountState | null
	{
		const renderTo = this.getInstanceRenderTo(instance);
		const tree = this.getInstanceTree(instance);
		if (
			!this.isElement(root)
			|| !this.isElement(renderTo)
			|| renderTo === root
			|| !root.contains(renderTo)
			|| root.ownerDocument !== renderTo.ownerDocument
			|| !tree
			|| !Type.isFunction(tree.findChild)
		)
		{
			return null;
		}

		return { renderTo, tree };
	}

	callCapability(node: ChecklistNode, method: CapabilityMethod): boolean
	{
		const capability = node?.[method];

		return Type.isFunction(capability) && capability.call(node) === true;
	}

	getNodeTitle(node: ChecklistNode): string
	{
		const title = Type.isFunction(node.fields?.getTitle) ? node.fields.getTitle() : '';
		const decodedTitle = Text.decode(String(title || '')).trim();

		return decodedTitle || Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_2') || '';
	}

	getItemEditLabel(node: ChecklistNode): string
	{
		const index = Type.isFunction(node.fields?.getDisplaySortIndex)
			? String(node.fields.getDisplaySortIndex() || '').trim()
			: ''
		;

		return this.joinLabel(
			Loc.getMessage('TASKS_CHECKLIST_MOBILE_POPUP_MENU_RENAME') || '',
			[index, this.getNodeTitle(node)].filter(Boolean).join(' '),
		);
	}

	getContextLabel(messageId: string, node: ChecklistNode): string
	{
		return this.joinLabel(Loc.getMessage(messageId) || '', this.getNodeTitle(node));
	}

	getCollapseLabel(node: ChecklistNode): string
	{
		return this.getContextLabel(
			this.getFieldState(node, 'getIsCollapse') === 'true'
				? 'TASKS_SCRUM_DOD_CHECKLIST_EXPAND'
				: 'TASKS_SCRUM_DOD_CHECKLIST_COLLAPSE',
			node,
		);
	}

	joinLabel(action: string, context: string): string
	{
		return [action.trim(), context.trim()].filter(Boolean).join(': ');
	}

	getFieldState(node: ChecklistNode, getter: StateGetter, invert = false): string
	{
		const stateGetter = node.fields?.[getter];
		const value = Type.isFunction(stateGetter) && stateGetter.call(node.fields) === true;

		return String(invert ? !value : value);
	}

	getCompleteControl(inner: HTMLElement): HTMLElement | null
	{
		const flag = inner.querySelector('.tasks-checklist-item-flag-element');

		return this.isElement(flag)
			? this.getDirectChild(flag, 'tasks-checklist-item-flag-element-decorate')
			: null
		;
	}

	getDirectChild(container: HTMLElement, className: string): HTMLElement | null
	{
		const child = [...container.children].find((candidate) => candidate.classList.contains(className));

		return this.isElement(child) ? child : null;
	}

	queryWithin(scope: HTMLElement, selector: string): HTMLElement[]
	{
		const result = scope.matches(selector) ? [scope] : [];
		const descendants: HTMLElement[] = [];
		scope.querySelectorAll(selector).forEach((element) => {
			if (this.isElement(element))
			{
				descendants.push(element);
			}
		});

		return [
			...result,
			...descendants,
		];
	}

	observeRoot(root: HTMLElement): void
	{
		const Observer = root.ownerDocument.defaultView?.MutationObserver;
		if (!Observer)
		{
			return;
		}

		this.observer = new Observer(this.handleMutations);
		this.observer.observe(root, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['class', 'style'],
		});
	}

	handleKeyDown = (event: KeyboardEvent): void =>
	{
		if (
			event.isComposing
			|| event.repeat
			|| (event.key !== 'Enter' && event.key !== ' ')
			|| !this.root
		)
		{
			return;
		}

		const target = this.isElement(event.target) ? event.target : null;
		if (!target || target.closest(NATIVE_CONTROL_SELECTOR))
		{
			return;
		}

		let actionElement: HTMLElement | null = target;
		while (actionElement && actionElement !== this.root && !this.actions.has(actionElement))
		{
			actionElement = actionElement.parentElement;
		}

		const action = actionElement ? this.actions.get(actionElement) : null;
		if (!action)
		{
			return;
		}

		event.preventDefault();
		action();
	};

	handleCaptureClick = (event: MouseEvent): void =>
	{
		this.pendingFocusEvent = null;
		this.pendingFocusContext = null;
		if (!this.isDestructiveActionTarget(event.target))
		{
			return;
		}

		this.pendingFocusEvent = event;
		this.pendingFocusContext = this.captureFocusContext();
	};

	isDestructiveActionTarget(target: mixed): boolean
	{
		const root = this.root;
		const actionElement = this.isElement(target) ? target.closest('[data-testid]') : null;
		if (!root || !this.isElement(actionElement) || !root.contains(actionElement))
		{
			return false;
		}

		const action = this.focusDispatcher?.getFocusDescriptor(actionElement, root)?.action;

		return Boolean(action) && CHECKLIST_DESTRUCTIVE_ACTIONS.includes(action);
	}

	captureFocusContext(): Object | null
	{
		const root = this.root;
		const instance = this.instance;

		return root && instance
			? this.focusDispatcher?.captureFocusContext(root, instance) || null
			: null
		;
	}

	restoreFocusAfterDestructiveAction(context: Object | null): void
	{
		const root = this.root;
		const instance = this.instance;
		if (context && root && instance)
		{
			this.focusDispatcher?.restoreFocusAfterDestructiveAction(context, root, instance);
		}
	}

	handleClick = (event: MouseEvent): void =>
	{
		const focusContext = this.pendingFocusEvent === event ? this.pendingFocusContext : null;
		this.pendingFocusEvent = null;
		this.pendingFocusContext = null;
		if (!this.root)
		{
			return;
		}

		this.restoreFocusAfterDestructiveAction(focusContext);

		let actionElement = this.isElement(event.target) ? event.target : null;
		while (actionElement && actionElement !== this.root && !this.localRefreshScopes.has(actionElement))
		{
			actionElement = actionElement.parentElement;
		}

		const refreshScope = actionElement ? this.localRefreshScopes.get(actionElement) : null;
		if (refreshScope)
		{
			this.scheduleRefresh(refreshScope);
		}
	};

	handleChecklistChanged = (event): void =>
	{
		const data = Type.isFunction(event?.getData) ? event.getData() : null;
		if (
			!this.root
			|| !this.instance
			|| !data
			|| data.instance !== this.instance
			|| data.renderTo !== this.renderTo
		)
		{
			return;
		}

		this.scheduleRefresh(this.root);
	};

	handleMutations = (records: MutationRecord[]): void =>
	{
		const root = this.root;
		if (!root)
		{
			return;
		}

		const scopes = new Set();
		records.forEach((record) => {
			if (this.checkAnimationStyleRecord(record))
			{
				return;
			}

			const target = this.isElement(record.target) ? record.target : record.target.parentElement;
			const container = target?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
			if (this.isElement(container) && root.contains(container))
			{
				scopes.add(container);
			}
			else
			{
				scopes.add(root);
			}
		});

		if (scopes.size === 0)
		{
			return;
		}

		if (scopes.has(root) || scopes.size > 12)
		{
			this.scheduleRefresh(root);

			return;
		}

		scopes.forEach((scope) => this.scheduleRefresh(scope));
	};

	checkAnimationStyleRecord(record: MutationRecord): boolean
	{
		if (record.type !== 'attributes' || record.attributeName !== 'style' || !this.isElement(record.target))
		{
			return false;
		}

		const style = record.target.style;

		return style.length > 0 && [...style].every(property => ANIMATION_STYLE_PROPERTIES.has(property));
	}

	scheduleRefresh(scope: HTMLElement): void
	{
		if (!this.root || (scope !== this.root && !this.root.contains(scope)))
		{
			return;
		}

		this.pendingRefreshScopes.add(scope);
		if (this.refreshScheduled)
		{
			return;
		}

		this.refreshScheduled = true;
		const revision = this.refreshRevision;
		Promise.resolve().then(() => {
			if (revision !== this.refreshRevision || !this.root)
			{
				return;
			}

			this.refreshScheduled = false;
			const scopes = [...this.pendingRefreshScopes];
			this.pendingRefreshScopes.clear();
			if (scopes.includes(this.root))
			{
				this.refresh(this.root);

				return;
			}

			scopes
				.filter((candidate, index) => !scopes.some((other, otherIndex) => (
					index !== otherIndex && other.contains(candidate)
				)))
				.forEach((candidate) => this.refresh(candidate))
			;
		});
	}

	isElement(value: mixed): boolean
	{
		return Type.isElementNode(value);
	}
}
