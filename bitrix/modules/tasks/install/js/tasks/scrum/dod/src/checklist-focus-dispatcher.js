import { Type } from 'main.core';
import { FocusNavigator } from 'ui.a11y';

export const CHECKLIST_MODEL_CONTAINER_SELECTOR = '.tasks-checklist-wrapper[id], .tasks-checklist-item[id]';
export const CHECKLIST_PENDING_REMOVAL_SELECTOR = '[data-checklist-pending-removal]';
export const CHECKLIST_MOVE_TEST_ID_PREFIX = 'tasks-checklist-move-';
export const CHECKLIST_TOP_ADD_TEST_ID = 'tasks-scrum-dod-checklist-add';
export const CHECKLIST_ACTION_TEST_ID_PREFIX = Object.freeze({
	'attachment': 'tasks-scrum-dod-checklist-attachment-remove-',
	'edit-input': 'tasks-scrum-dod-checklist-edit-input-',
	'edit-clear': 'tasks-scrum-dod-checklist-edit-clear-',
	'item-remove': 'tasks-scrum-dod-checklist-item-remove-',
	'item-title': 'tasks-scrum-dod-checklist-item-title-',
	'complete': 'tasks-scrum-dod-checklist-item-complete-',
	'important': 'tasks-scrum-dod-checklist-item-important-',
	'select': 'tasks-scrum-dod-checklist-item-select-',
	'item-add': 'tasks-scrum-dod-checklist-item-add-',
	'complete-all': 'tasks-scrum-dod-checklist-complete-all-',
	'title': 'tasks-scrum-dod-checklist-title-',
	'group': 'tasks-scrum-dod-checklist-group-',
	'collapse': 'tasks-scrum-dod-checklist-collapse-',
	'remove': 'tasks-scrum-dod-checklist-remove-',
});

export const CHECKLIST_DESTRUCTIVE_ACTIONS = Object.freeze([
	'attachment',
	'important',
	'item-remove',
	'remove',
]);

const ACTION_TEST_ID_PREFIX_ENTRIES = Object.entries(CHECKLIST_ACTION_TEST_ID_PREFIX);
const CHECKLIST_MAIN_ACTIONS = Object.freeze(['title']);
const ITEM_MAIN_ACTIONS = Object.freeze(['item-title', 'complete']);

type FocusHost = {
	getActiveElement: () => ?HTMLElement,
	isFocusTarget: (element: ?HTMLElement) => boolean,
	getFallbackTarget: () => ?HTMLElement,
};

export class ChecklistFocusDispatcher
{
	constructor(host: FocusHost)
	{
		this.host = host;
	}

	captureFocusContext(root: ?HTMLElement, instance: ?Object): ?Object
	{
		const activeElement = this.host.getActiveElement();
		if (
			!Type.isElementNode(root)
			|| !instance
			|| !Type.isElementNode(activeElement)
			|| !root.contains(activeElement)
		)
		{
			return null;
		}

		const descriptor = this.getFocusDescriptor(activeElement, root);
		const tree = Type.isFunction(instance.getTreeStructure) ? instance.getTreeStructure() : null;
		const node = descriptor?.nodeId && Type.isFunction(tree?.findChild)
			? tree.findChild(descriptor.nodeId)
			: null
		;
		const container = activeElement.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
		if (
			descriptor?.nodeId
			&& descriptor.nodeId !== '0'
			&& (
				!node
				|| !Type.isFunction(node.getContainer)
				|| node.getContainer() !== container
			)
		)
		{
			return null;
		}

		const nextNode = this.getSibling(node, 1);
		const previousNode = this.getSibling(node, -1);
		const parentChecklistNode = this.getParentChecklistNode(node);

		return {
			descriptor,
			element: activeElement,
			nodeIdentity: this.getNodeIdentity(node),
			nextNodeIdentity: this.getNodeIdentity(nextNode),
			previousNodeIdentity: this.getNodeIdentity(previousNode),
			parentChecklistIdentity: this.getNodeIdentity(parentChecklistNode),
			nextNodeId: this.getNodeId(nextNode),
			previousNodeId: this.getNodeId(previousNode),
			parentChecklistNodeId: this.getNodeId(parentChecklistNode),
			useTopLevelAdd: Boolean(node && Type.isFunction(node.isCheckList) && node.isCheckList()),
			...this.getSameNodeNeighbours(activeElement, descriptor, container),
		};
	}

	getSameNodeNeighbours(activeElement: HTMLElement, descriptor: ?Object, container: ?HTMLElement): Object
	{
		const prefix = descriptor ? CHECKLIST_ACTION_TEST_ID_PREFIX[descriptor.action] : null;
		const actionElement = activeElement.closest('[data-testid]');
		if (!prefix || !Type.isElementNode(container) || !Type.isElementNode(actionElement))
		{
			return { nextSameNodeTestId: null, previousSameNodeTestId: null };
		}

		const peers = [...container.querySelectorAll('[data-testid]')].filter((element) => (
			element.dataset.testid?.startsWith(prefix)
			&& element.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === container
		));
		const index = peers.indexOf(actionElement);

		return {
			nextSameNodeTestId: index === -1 ? null : peers[index + 1]?.dataset.testid || null,
			previousSameNodeTestId: index <= 0 ? null : peers[index - 1]?.dataset.testid || null,
		};
	}

	getFocusDescriptor(element: HTMLElement, root: HTMLElement): ?Object
	{
		const actionElement = element.closest('[data-testid]');
		if (!Type.isElementNode(actionElement) || !root.contains(actionElement))
		{
			return null;
		}

		const testId = actionElement.dataset.testid || '';
		const container = actionElement.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
		const nodeId = actionElement.dataset.checklistMoveNodeId || container?.id || '';
		const action = ACTION_TEST_ID_PREFIX_ENTRIES.find(([, prefix]) => testId.startsWith(prefix))?.[0]
			|| (testId.startsWith(CHECKLIST_MOVE_TEST_ID_PREFIX) ? 'move' : null)
			|| (testId === CHECKLIST_TOP_ADD_TEST_ID ? 'add' : null)
		;
		if (!action)
		{
			return null;
		}

		let optionalFileId = null;
		if (action === 'attachment' && nodeId)
		{
			const nodePrefix = `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-`;
			optionalFileId = testId.slice(nodePrefix.length) || null;
		}

		return {
			action,
			nodeId: nodeId || (action === 'add' ? '0' : ''),
			optionalFileId,
		};
	}

	getSibling(node: ?Object, direction: number): ?Object
	{
		const method = direction > 0 ? 'getNextVisibleSibling' : 'getPreviousVisibleSibling';
		if (Type.isFunction(node?.[method]))
		{
			return node[method]();
		}

		const parent = Type.isFunction(node?.getParent) ? node.getParent() : null;
		const siblings = Type.isFunction(parent?.getDescendants) ? parent.getDescendants() : [];
		const index = siblings.indexOf(node);

		return index === -1 ? null : siblings[index + direction] || null;
	}

	getNodeId(node: ?Object): ?string
	{
		if (Type.isFunction(node?.getNodeId))
		{
			return String(node.getNodeId());
		}

		const container = Type.isFunction(node?.getContainer) ? node.getContainer() : null;

		return Type.isElementNode(container) && container.id ? container.id : null;
	}

	getParentChecklistNode(node: ?Object): ?Object
	{
		if (!node || (Type.isFunction(node.isCheckList) && node.isCheckList()))
		{
			return null;
		}

		let parent = Type.isFunction(node.getParent) ? node.getParent() : null;
		while (parent && Type.isFunction(parent.isCheckList) && !parent.isCheckList())
		{
			parent = Type.isFunction(parent.getParent) ? parent.getParent() : null;
		}

		return Type.isFunction(parent?.isCheckList) && parent.isCheckList() ? parent : null;
	}

	getNodeIdentity(node: ?Object): ?Object
	{
		const id = Type.isFunction(node?.fields?.getId) ? node.fields.getId() : null;
		if (Type.isNil(id) || id === '' || id === 0 || id === '0')
		{
			return null;
		}

		return Object.freeze({ id: String(id) });
	}

	resolveNodeIdentity(root: HTMLElement, instance: Object, identity: ?Object): ?Object
	{
		const tree = Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
		if (!identity?.id || !Type.isFunction(tree?.findById))
		{
			return null;
		}

		const node = tree.findById(identity.id);
		const id = Type.isFunction(node?.fields?.getId) ? node.fields.getId() : null;
		const nodeId = this.getNodeId(node);
		const container = Type.isFunction(node?.getContainer) ? node.getContainer() : null;
		if (
			String(id || '') !== identity.id
			|| !nodeId
			|| !Type.isElementNode(container)
			|| container.id !== nodeId
			|| !root.contains(container)
			|| !Type.isFunction(tree.findChild)
			|| tree.findChild(nodeId) !== node
			|| node.getContainer() !== container
		)
		{
			return null;
		}

		return { node, nodeId, container };
	}

	resolveNodeId(root: HTMLElement, instance: Object, nodeId: ?string): ?Object
	{
		const tree = Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
		if (!nodeId || nodeId === '0' || !Type.isFunction(tree?.findChild))
		{
			return null;
		}

		const node = tree.findChild(nodeId);
		const container = Type.isFunction(node?.getContainer) ? node.getContainer() : null;
		if (
			this.getNodeId(node) !== nodeId
			|| !Type.isElementNode(container)
			|| container.id !== nodeId
			|| !root.contains(container)
		)
		{
			return null;
		}

		return { node, nodeId, container };
	}

	restoreFocus(context: ?Object, root: HTMLElement, instance: Object): void
	{
		if (!context?.descriptor || this.host.isFocusTarget(this.host.getActiveElement()))
		{
			return;
		}

		this.focusFirstCandidate(this.getSiblingCandidates(root, instance, context));
	}

	restoreFocusAfterDestructiveAction(context: ?Object, root: HTMLElement, instance: Object): boolean
	{
		if (
			!context?.descriptor
			|| !Type.isElementNode(root)
			|| !instance
			|| !this.isDestroyed(context.element)
			|| this.isLiveFocusTarget(this.host.getActiveElement())
		)
		{
			return false;
		}

		const survivingNode = this.resolveSurvivingNode(root, instance, context);
		const candidates = survivingNode
			? this.getSameNodeCandidates(root, context, survivingNode)
			: this.getSurvivingSiblingCandidates(root, instance, context)
		;

		return this.focusFirstCandidate(candidates);
	}

	focusFirstCandidate(candidates: Array<?HTMLElement>): boolean
	{
		const target = [...candidates, this.host.getFallbackTarget()]
			.find((candidate) => this.isLiveFocusTarget(candidate))
		;
		if (!target)
		{
			return false;
		}

		FocusNavigator.focusTarget(target);

		return true;
	}

	isDestroyed(element: ?HTMLElement): boolean
	{
		return !Type.isElementNode(element)
			|| !element.isConnected
			|| Boolean(element.closest(CHECKLIST_PENDING_REMOVAL_SELECTOR))
		;
	}

	isLiveFocusTarget(element: ?HTMLElement): boolean
	{
		return this.host.isFocusTarget(element) && !this.isDestroyed(element);
	}

	resolveSurvivingNode(root: HTMLElement, instance: Object, context: Object): ?Object
	{
		const resolvedNode = this.resolveNodeIdentity(root, instance, context.nodeIdentity)
			|| this.resolveNodeId(root, instance, context.descriptor?.nodeId)
		;

		return resolvedNode && !this.isDestroyed(resolvedNode.container) ? resolvedNode : null;
	}

	getSameNodeCandidates(root: HTMLElement, context: Object, survivingNode: Object): Array<?HTMLElement>
	{
		const mainActions = this.getMainActions(survivingNode.node).map((action) => this.findSameNodeElement(
			root,
			this.getActionTestId({ action, nodeId: survivingNode.nodeId, optionalFileId: null }),
			survivingNode,
		));

		return [
			this.findSameNodeElement(root, context.nextSameNodeTestId, survivingNode),
			this.findSameNodeElement(root, context.previousSameNodeTestId, survivingNode),
			...mainActions,
		];
	}

	getMainActions(node: ?Object): Array<string>
	{
		return Type.isFunction(node?.isCheckList) && node.isCheckList()
			? CHECKLIST_MAIN_ACTIONS
			: ITEM_MAIN_ACTIONS
		;
	}

	findSameNodeElement(root: HTMLElement, testId: ?string, survivingNode: Object): ?HTMLElement
	{
		const element = this.findElementByTestId(root, testId);

		return element?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === survivingNode.container ? element : null;
	}

	getSiblingCandidates(root: HTMLElement, instance: Object, context: Object): Array<?HTMLElement>
	{
		return this.buildSiblingCandidates(
			root,
			instance,
			context,
			(identity) => this.resolveNodeIdentity(root, instance, identity),
		);
	}

	getSurvivingSiblingCandidates(root: HTMLElement, instance: Object, context: Object): Array<?HTMLElement>
	{
		return this.buildSiblingCandidates(
			root,
			instance,
			context,
			(identity, nodeId) => (
				this.resolveNodeIdentity(root, instance, identity)
				|| this.resolveNodeId(root, instance, nodeId)
			),
		);
	}

	buildSiblingCandidates(
		root: HTMLElement,
		instance: Object,
		context: Object,
		resolveRef: (identity: ?Object, nodeId: ?string) => ?Object,
	): Array<?HTMLElement>
	{
		const descriptor = context.descriptor;
		const siblingDescriptor = { ...descriptor, optionalFileId: null };
		const parentRef = resolveRef(context.parentChecklistIdentity, context.parentChecklistNodeId);

		return [
			this.findActionByNodeRef(
				root,
				instance,
				descriptor,
				resolveRef(context.nodeIdentity, descriptor.nodeId),
			),
			this.findActionByNodeRef(
				root,
				instance,
				siblingDescriptor,
				resolveRef(context.nextNodeIdentity, context.nextNodeId),
			),
			this.findActionByNodeRef(
				root,
				instance,
				siblingDescriptor,
				resolveRef(context.previousNodeIdentity, context.previousNodeId),
			),
			parentRef
				? this.findActionByNodeRef(
					root,
					instance,
					{ action: 'item-add', nodeId: '', optionalFileId: null },
					parentRef,
				)
				: (context.useTopLevelAdd ? this.findElementByTestId(root, CHECKLIST_TOP_ADD_TEST_ID) : null),
		];
	}

	findActionByIdentity(
		root: HTMLElement,
		instance: Object,
		descriptor: Object,
		identity: ?Object,
	): ?HTMLElement
	{
		return this.findActionByNodeRef(
			root,
			instance,
			descriptor,
			this.resolveNodeIdentity(root, instance, identity),
		);
	}

	findActionByNodeRef(
		root: HTMLElement,
		instance: Object,
		descriptor: Object,
		nodeRef: ?Object,
	): ?HTMLElement
	{
		if (descriptor.action === 'add' && descriptor.nodeId === '0')
		{
			return this.findElementByTestId(root, CHECKLIST_TOP_ADD_TEST_ID);
		}

		if (!nodeRef)
		{
			return null;
		}

		const target = this.findAction(root, instance, {
			...descriptor,
			nodeId: nodeRef.nodeId,
		});
		const targetContainer = target?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);

		return targetContainer === nodeRef.container ? target : null;
	}

	findAction(root: HTMLElement, instance: Object, descriptor: Object): ?HTMLElement
	{
		const nodeId = descriptor.nodeId;
		if (descriptor.action === 'move')
		{
			const movePrefix = `${CHECKLIST_MOVE_TEST_ID_PREFIX}${instance.getInstanceId()}-`;

			return [...root.querySelectorAll('[data-checklist-move-node-id]')].find((element) => (
				element.dataset.checklistMoveNodeId === nodeId
				&& element.dataset.testid?.startsWith(movePrefix)
			)) || null;
		}

		if (descriptor.action === 'attachment' && !descriptor.optionalFileId)
		{
			const prefix = `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-`;

			return [...root.querySelectorAll('[data-testid]')].find((element) => (
				element.dataset.testid?.startsWith(prefix)
			)) || null;
		}

		const target = this.findElementByTestId(root, this.getActionTestId(descriptor));
		if (target || !descriptor.action.startsWith('edit-'))
		{
			return target;
		}

		return this.findElementByTestId(root, `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-title']}${nodeId}`)
			|| this.findElementByTestId(root, `${CHECKLIST_ACTION_TEST_ID_PREFIX.title}${nodeId}`)
		;
	}

	getActionTestId(descriptor: Object): ?string
	{
		if (descriptor.action === 'add')
		{
			return CHECKLIST_TOP_ADD_TEST_ID;
		}

		const prefix = CHECKLIST_ACTION_TEST_ID_PREFIX[descriptor.action];
		if (!prefix)
		{
			return null;
		}

		return descriptor.action === 'attachment'
			? `${prefix}${descriptor.nodeId}-${descriptor.optionalFileId || ''}`
			: `${prefix}${descriptor.nodeId}`
		;
	}

	findElementByTestId(root: HTMLElement, testId: ?string): ?HTMLElement
	{
		if (!testId)
		{
			return null;
		}

		return [...root.querySelectorAll('[data-testid]')].find((element) => (
			element.dataset.testid === testId
		)) || null;
	}
}
