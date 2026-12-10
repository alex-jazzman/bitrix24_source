/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, ui_a11y, ui_dialogs_messagebox, main_loader, ui_buttons, ui_sidepanel_layout) {
	'use strict';

	const MESSAGE_BOX_VIEWPORT_MARGIN = 16;
	const MESSAGE_BOX_MAX_WIDTH = 420;
	function getMessageBoxPopupSize(targetContainer) {
		const ownerDocument = targetContainer?.ownerDocument || document;
		const ownerViewportWidth = ownerDocument.defaultView?.innerWidth;
		const targetWidth = targetContainer?.clientWidth;
		const widths = [targetWidth, ownerViewportWidth].filter(width => main_core.Type.isNumber(width) && width > 0);
		const availableWidth = widths.length > 0 ? Math.min(...widths) : MESSAGE_BOX_MAX_WIDTH;
		return {
			minWidth: 0,
			maxWidth: Math.max(0, Math.min(MESSAGE_BOX_MAX_WIDTH, availableWidth - MESSAGE_BOX_VIEWPORT_MARGIN * 2))
		};
	}
	class RequestSender {
		constructor(params = {}) {
			this.initiator = params.initiator;
		}
		sendRequest(controller, action, data = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('bitrix:tasks.scrum.' + controller + '.' + action, {
					data: data
				}).then(resolve, reject);
			});
		}
		isNecessary(data) {
			return this.sendRequest('doD', 'isNecessary', data);
		}
		getSettings(data) {
			return this.sendRequest('doD', 'getSettings', data);
		}
		getChecklist(data) {
			return this.sendRequest('doD', 'getChecklist', data);
		}
		saveSettings(data) {
			return this.sendRequest('doD', 'saveSettings', data);
		}
		getList(data) {
			return this.sendRequest('doD', 'getList', data);
		}
		saveList(data) {
			return this.sendRequest('doD', 'saveList', data);
		}
		createType(data) {
			return this.sendRequest('type', 'createType', data);
		}
		changeTypeName(data) {
			return this.sendRequest('type', 'changeTypeName', data);
		}
		removeType(data) {
			return this.sendRequest('type', 'removeType', data);
		}
		showErrorAlert(response, alertTitle, options = {}) {
			if (main_core.Type.isUndefined(response.errors)) {
				console.error(response);
				return;
			}
			if (response.errors.length) {
				const firstError = response.errors[0];
				if (firstError) {
					const errorCode = firstError.code ? firstError.code : '';
					const message = main_core.Text.encode(firstError.message + ' ' + errorCode);
					const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TSD_ERROR_POPUP_TITLE');
					this.showErrorMessageBox(message, title, options);
				}
			}
		}
		showErrorMessageBox(message, title, options) {
			const activeElement = this.getActiveElement();
			const directInitiator = this.isFocusTarget(options.initiator) ? options.initiator : activeElement;
			const fallbackInitiator = options.fallbackInitiator || activeElement;
			const externalInitiator = this.isFocusTarget(this.initiator) ? this.initiator : null;
			const initiators = [directInitiator, externalInitiator, fallbackInitiator];
			const targetContainer = this.getTargetContainer(options.targetContainer);
			let messageBox = null;
			messageBox = new ui_dialogs_messagebox.MessageBox({
				title,
				message,
				modal: true,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				popupOptions: {
					...getMessageBoxPopupSize(targetContainer),
					closeByEsc: true,
					bindElement: this.getFirstFocusTarget(initiators),
					ariaLabel: title,
					targetContainer,
					focusTrap: {
						restoreFocus: () => {
							return this.getRestoreFocusTarget(messageBox.getPopupWindow().getPopupContainer(), initiators);
						}
					}
				}
			});
			messageBox.show();
		}
		getTargetContainer(targetContainer) {
			if (main_core.Type.isElementNode(targetContainer) && targetContainer.isConnected) {
				return targetContainer;
			}
			return document.body;
		}
		getActiveElement() {
			const activeElement = document.activeElement;
			return main_core.Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
		}
		getFirstFocusTarget(initiators) {
			return initiators.find(initiator => this.isFocusTarget(initiator)) || null;
		}
		getRestoreFocusTarget(surface, initiators) {
			const activeElement = this.getActiveElement();
			if (this.isFocusTarget(activeElement) && main_core.Type.isElementNode(surface) && !surface.contains(activeElement)) {
				main_core.Event.bindOnce(activeElement, ui_a11y.RESTORE_FOCUS_EVENT, event => event.preventDefault());
				return activeElement;
			}
			return this.getFirstFocusTarget(initiators);
		}
		isFocusTarget(element) {
			return main_core.Type.isElementNode(element) && ui_a11y.InteractivityChecker.isFocusable(element);
		}
	}

	class ItemType {
		constructor(params = {}) {
			this.setId(params.id);
			this.setName(params.name);
			this.setSort(params.sort);
			this.setDodRequired(params.dodRequired);
			this.setParticipants(params.participants);
			this.setActive(params.active === 'Y');
		}
		setId(id) {
			this.id = main_core.Type.isInteger(id) ? parseInt(id, 10) : main_core.Type.isString(id) && id ? id : main_core.Text.getRandom();
		}
		getId() {
			return this.id;
		}
		setName(name) {
			this.name = main_core.Type.isString(name) ? name : '';
		}
		getName() {
			return this.name;
		}
		setSort(sort) {
			this.sort = main_core.Type.isInteger(sort) ? parseInt(sort, 10) : 0;
		}
		getSort() {
			return this.sort;
		}
		setDodRequired(value) {
			this.dodRequired = value === 'Y';
		}
		isDodRequired() {
			return this.dodRequired;
		}
		setActive(value) {
			this.active = main_core.Type.isBoolean(value) ? value : false;
		}
		isActive() {
			return this.active;
		}
		setParticipants(participants) {
			this.participants = [];
			if (!main_core.Type.isArray(participants)) {
				return;
			}
			participants.forEach(participant => {
				this.participants.push([participant.entityId, participant.id]);
			});
		}
		getParticipants() {
			return this.participants;
		}
	}

	class TypeStorage {
		constructor() {
			this.types = new Map();
		}
		setTypes(types) {
			this.types = types;
		}
		getTypes() {
			return this.types;
		}
		addType(type) {
			this.types.set(type.getId(), type);
		}
		getType(typeId) {
			return this.types.get(typeId);
		}
		getTypeIndex(type) {
			return [...this.types.keys()].indexOf(type.getId());
		}
		getTypeByIndex(index) {
			return [...this.types.values()][index] || null;
		}
		removeType(type) {
			this.types.delete(type.getId());
		}
		setActiveType(inputType) {
			inputType = main_core.Type.isNil(inputType) ? this.types.values().next().value : inputType;
			this.types.forEach(type => type.setActive(inputType.getId() === type.getId()));
		}
		getActiveType() {
			const foundItem = [...this.types.values()].find(type => type.isActive());
			if (main_core.Type.isNil(foundItem)) {
				return this.types.values().next().value;
			}
			return foundItem;
		}
		isEmpty() {
			return this.types.size === 0;
		}
	}

	const CHECKLIST_MODEL_CONTAINER_SELECTOR = '.tasks-checklist-wrapper[id], .tasks-checklist-item[id]';
	const CHECKLIST_PENDING_REMOVAL_SELECTOR = '[data-checklist-pending-removal]';
	const CHECKLIST_MOVE_TEST_ID_PREFIX = 'tasks-checklist-move-';
	const CHECKLIST_TOP_ADD_TEST_ID = 'tasks-scrum-dod-checklist-add';
	const CHECKLIST_ACTION_TEST_ID_PREFIX = Object.freeze({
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
		'remove': 'tasks-scrum-dod-checklist-remove-'
	});
	const CHECKLIST_DESTRUCTIVE_ACTIONS = Object.freeze(['attachment', 'important', 'item-remove', 'remove']);
	const ACTION_TEST_ID_PREFIX_ENTRIES = Object.entries(CHECKLIST_ACTION_TEST_ID_PREFIX);
	const CHECKLIST_MAIN_ACTIONS = Object.freeze(['title']);
	const ITEM_MAIN_ACTIONS = Object.freeze(['item-title', 'complete']);
	class ChecklistFocusDispatcher {
		constructor(host) {
			this.host = host;
		}
		captureFocusContext(root, instance) {
			const activeElement = this.host.getActiveElement();
			if (!main_core.Type.isElementNode(root) || !instance || !main_core.Type.isElementNode(activeElement) || !root.contains(activeElement)) {
				return null;
			}
			const descriptor = this.getFocusDescriptor(activeElement, root);
			const tree = main_core.Type.isFunction(instance.getTreeStructure) ? instance.getTreeStructure() : null;
			const node = descriptor?.nodeId && main_core.Type.isFunction(tree?.findChild) ? tree.findChild(descriptor.nodeId) : null;
			const container = activeElement.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
			if (descriptor?.nodeId && descriptor.nodeId !== '0' && (!node || !main_core.Type.isFunction(node.getContainer) || node.getContainer() !== container)) {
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
				useTopLevelAdd: Boolean(node && main_core.Type.isFunction(node.isCheckList) && node.isCheckList()),
				...this.getSameNodeNeighbours(activeElement, descriptor, container)
			};
		}
		getSameNodeNeighbours(activeElement, descriptor, container) {
			const prefix = descriptor ? CHECKLIST_ACTION_TEST_ID_PREFIX[descriptor.action] : null;
			const actionElement = activeElement.closest('[data-testid]');
			if (!prefix || !main_core.Type.isElementNode(container) || !main_core.Type.isElementNode(actionElement)) {
				return {
					nextSameNodeTestId: null,
					previousSameNodeTestId: null
				};
			}
			const peers = [...container.querySelectorAll('[data-testid]')].filter(element => element.dataset.testid?.startsWith(prefix) && element.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === container);
			const index = peers.indexOf(actionElement);
			return {
				nextSameNodeTestId: index === -1 ? null : peers[index + 1]?.dataset.testid || null,
				previousSameNodeTestId: index <= 0 ? null : peers[index - 1]?.dataset.testid || null
			};
		}
		getFocusDescriptor(element, root) {
			const actionElement = element.closest('[data-testid]');
			if (!main_core.Type.isElementNode(actionElement) || !root.contains(actionElement)) {
				return null;
			}
			const testId = actionElement.dataset.testid || '';
			const container = actionElement.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
			const nodeId = actionElement.dataset.checklistMoveNodeId || container?.id || '';
			const action = ACTION_TEST_ID_PREFIX_ENTRIES.find(([, prefix]) => testId.startsWith(prefix))?.[0] || (testId.startsWith(CHECKLIST_MOVE_TEST_ID_PREFIX) ? 'move' : null) || (testId === CHECKLIST_TOP_ADD_TEST_ID ? 'add' : null);
			if (!action) {
				return null;
			}
			let optionalFileId = null;
			if (action === 'attachment' && nodeId) {
				const nodePrefix = `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-`;
				optionalFileId = testId.slice(nodePrefix.length) || null;
			}
			return {
				action,
				nodeId: nodeId || (action === 'add' ? '0' : ''),
				optionalFileId
			};
		}
		getSibling(node, direction) {
			const method = direction > 0 ? 'getNextVisibleSibling' : 'getPreviousVisibleSibling';
			if (main_core.Type.isFunction(node?.[method])) {
				return node[method]();
			}
			const parent = main_core.Type.isFunction(node?.getParent) ? node.getParent() : null;
			const siblings = main_core.Type.isFunction(parent?.getDescendants) ? parent.getDescendants() : [];
			const index = siblings.indexOf(node);
			return index === -1 ? null : siblings[index + direction] || null;
		}
		getNodeId(node) {
			if (main_core.Type.isFunction(node?.getNodeId)) {
				return String(node.getNodeId());
			}
			const container = main_core.Type.isFunction(node?.getContainer) ? node.getContainer() : null;
			return main_core.Type.isElementNode(container) && container.id ? container.id : null;
		}
		getParentChecklistNode(node) {
			if (!node || main_core.Type.isFunction(node.isCheckList) && node.isCheckList()) {
				return null;
			}
			let parent = main_core.Type.isFunction(node.getParent) ? node.getParent() : null;
			while (parent && main_core.Type.isFunction(parent.isCheckList) && !parent.isCheckList()) {
				parent = main_core.Type.isFunction(parent.getParent) ? parent.getParent() : null;
			}
			return main_core.Type.isFunction(parent?.isCheckList) && parent.isCheckList() ? parent : null;
		}
		getNodeIdentity(node) {
			const id = main_core.Type.isFunction(node?.fields?.getId) ? node.fields.getId() : null;
			if (main_core.Type.isNil(id) || id === '' || id === 0 || id === '0') {
				return null;
			}
			return Object.freeze({
				id: String(id)
			});
		}
		resolveNodeIdentity(root, instance, identity) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			if (!identity?.id || !main_core.Type.isFunction(tree?.findById)) {
				return null;
			}
			const node = tree.findById(identity.id);
			const id = main_core.Type.isFunction(node?.fields?.getId) ? node.fields.getId() : null;
			const nodeId = this.getNodeId(node);
			const container = main_core.Type.isFunction(node?.getContainer) ? node.getContainer() : null;
			if (String(id || '') !== identity.id || !nodeId || !main_core.Type.isElementNode(container) || container.id !== nodeId || !root.contains(container) || !main_core.Type.isFunction(tree.findChild) || tree.findChild(nodeId) !== node || node.getContainer() !== container) {
				return null;
			}
			return {
				node,
				nodeId,
				container
			};
		}
		resolveNodeId(root, instance, nodeId) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			if (!nodeId || nodeId === '0' || !main_core.Type.isFunction(tree?.findChild)) {
				return null;
			}
			const node = tree.findChild(nodeId);
			const container = main_core.Type.isFunction(node?.getContainer) ? node.getContainer() : null;
			if (this.getNodeId(node) !== nodeId || !main_core.Type.isElementNode(container) || container.id !== nodeId || !root.contains(container)) {
				return null;
			}
			return {
				node,
				nodeId,
				container
			};
		}
		restoreFocus(context, root, instance) {
			if (!context?.descriptor || this.host.isFocusTarget(this.host.getActiveElement())) {
				return;
			}
			this.focusFirstCandidate(this.getSiblingCandidates(root, instance, context));
		}
		restoreFocusAfterDestructiveAction(context, root, instance) {
			if (!context?.descriptor || !main_core.Type.isElementNode(root) || !instance || !this.isDestroyed(context.element) || this.isLiveFocusTarget(this.host.getActiveElement())) {
				return false;
			}
			const survivingNode = this.resolveSurvivingNode(root, instance, context);
			const candidates = survivingNode ? this.getSameNodeCandidates(root, context, survivingNode) : this.getSurvivingSiblingCandidates(root, instance, context);
			return this.focusFirstCandidate(candidates);
		}
		focusFirstCandidate(candidates) {
			const target = [...candidates, this.host.getFallbackTarget()].find(candidate => this.isLiveFocusTarget(candidate));
			if (!target) {
				return false;
			}
			ui_a11y.FocusNavigator.focusTarget(target);
			return true;
		}
		isDestroyed(element) {
			return !main_core.Type.isElementNode(element) || !element.isConnected || Boolean(element.closest(CHECKLIST_PENDING_REMOVAL_SELECTOR));
		}
		isLiveFocusTarget(element) {
			return this.host.isFocusTarget(element) && !this.isDestroyed(element);
		}
		resolveSurvivingNode(root, instance, context) {
			const resolvedNode = this.resolveNodeIdentity(root, instance, context.nodeIdentity) || this.resolveNodeId(root, instance, context.descriptor?.nodeId);
			return resolvedNode && !this.isDestroyed(resolvedNode.container) ? resolvedNode : null;
		}
		getSameNodeCandidates(root, context, survivingNode) {
			const mainActions = this.getMainActions(survivingNode.node).map(action => this.findSameNodeElement(root, this.getActionTestId({
				action,
				nodeId: survivingNode.nodeId,
				optionalFileId: null
			}), survivingNode));
			return [this.findSameNodeElement(root, context.nextSameNodeTestId, survivingNode), this.findSameNodeElement(root, context.previousSameNodeTestId, survivingNode), ...mainActions];
		}
		getMainActions(node) {
			return main_core.Type.isFunction(node?.isCheckList) && node.isCheckList() ? CHECKLIST_MAIN_ACTIONS : ITEM_MAIN_ACTIONS;
		}
		findSameNodeElement(root, testId, survivingNode) {
			const element = this.findElementByTestId(root, testId);
			return element?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === survivingNode.container ? element : null;
		}
		getSiblingCandidates(root, instance, context) {
			return this.buildSiblingCandidates(root, instance, context, identity => this.resolveNodeIdentity(root, instance, identity));
		}
		getSurvivingSiblingCandidates(root, instance, context) {
			return this.buildSiblingCandidates(root, instance, context, (identity, nodeId) => this.resolveNodeIdentity(root, instance, identity) || this.resolveNodeId(root, instance, nodeId));
		}
		buildSiblingCandidates(root, instance, context, resolveRef) {
			const descriptor = context.descriptor;
			const siblingDescriptor = {
				...descriptor,
				optionalFileId: null
			};
			const parentRef = resolveRef(context.parentChecklistIdentity, context.parentChecklistNodeId);
			return [this.findActionByNodeRef(root, instance, descriptor, resolveRef(context.nodeIdentity, descriptor.nodeId)), this.findActionByNodeRef(root, instance, siblingDescriptor, resolveRef(context.nextNodeIdentity, context.nextNodeId)), this.findActionByNodeRef(root, instance, siblingDescriptor, resolveRef(context.previousNodeIdentity, context.previousNodeId)), parentRef ? this.findActionByNodeRef(root, instance, {
				action: 'item-add',
				nodeId: '',
				optionalFileId: null
			}, parentRef) : context.useTopLevelAdd ? this.findElementByTestId(root, CHECKLIST_TOP_ADD_TEST_ID) : null];
		}
		findActionByIdentity(root, instance, descriptor, identity) {
			return this.findActionByNodeRef(root, instance, descriptor, this.resolveNodeIdentity(root, instance, identity));
		}
		findActionByNodeRef(root, instance, descriptor, nodeRef) {
			if (descriptor.action === 'add' && descriptor.nodeId === '0') {
				return this.findElementByTestId(root, CHECKLIST_TOP_ADD_TEST_ID);
			}
			if (!nodeRef) {
				return null;
			}
			const target = this.findAction(root, instance, {
				...descriptor,
				nodeId: nodeRef.nodeId
			});
			const targetContainer = target?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
			return targetContainer === nodeRef.container ? target : null;
		}
		findAction(root, instance, descriptor) {
			const nodeId = descriptor.nodeId;
			if (descriptor.action === 'move') {
				const movePrefix = `${CHECKLIST_MOVE_TEST_ID_PREFIX}${instance.getInstanceId()}-`;
				return [...root.querySelectorAll('[data-checklist-move-node-id]')].find(element => element.dataset.checklistMoveNodeId === nodeId && element.dataset.testid?.startsWith(movePrefix)) || null;
			}
			if (descriptor.action === 'attachment' && !descriptor.optionalFileId) {
				const prefix = `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-`;
				return [...root.querySelectorAll('[data-testid]')].find(element => element.dataset.testid?.startsWith(prefix)) || null;
			}
			const target = this.findElementByTestId(root, this.getActionTestId(descriptor));
			if (target || !descriptor.action.startsWith('edit-')) {
				return target;
			}
			return this.findElementByTestId(root, `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-title']}${nodeId}`) || this.findElementByTestId(root, `${CHECKLIST_ACTION_TEST_ID_PREFIX.title}${nodeId}`);
		}
		getActionTestId(descriptor) {
			if (descriptor.action === 'add') {
				return CHECKLIST_TOP_ADD_TEST_ID;
			}
			const prefix = CHECKLIST_ACTION_TEST_ID_PREFIX[descriptor.action];
			if (!prefix) {
				return null;
			}
			return descriptor.action === 'attachment' ? `${prefix}${descriptor.nodeId}-${descriptor.optionalFileId || ''}` : `${prefix}${descriptor.nodeId}`;
		}
		findElementByTestId(root, testId) {
			if (!testId) {
				return null;
			}
			return [...root.querySelectorAll('[data-testid]')].find(element => element.dataset.testid === testId) || null;
		}
	}

	const CHECKLIST_CHANGED_EVENT = 'BX.Tasks.CheckListItem:CheckListChanged';
	const NATIVE_CONTROL_SELECTOR = 'button, input, select, textarea';
	const ANIMATION_STYLE_PROPERTIES = new Set(['height', 'opacity', 'overflow', 'overflow-x', 'overflow-y']);
	class ChecklistAccessibilityAdapter {
		root = null;
		instance = null;
		tree = null;
		renderTo = null;
		observer = null;
		focusDispatcher = null;
		pendingFocusContext = null;
		pendingFocusEvent = null;
		actions = new Map();
		localRefreshScopes = new Map();
		ownedAttributes = new Map();
		refreshTouchedElements = null;
		pendingRefreshScopes = new Set();
		refreshScheduled = false;
		refreshRevision = 0;
		constructor(root, instance) {
			if (root && instance) {
				this.mount(root, instance);
			}
		}
		mount(root, instance, focusDispatcher = null) {
			this.destroy();
			const mountState = this.getMountState(root, instance);
			if (!mountState) {
				return false;
			}
			const {
				renderTo,
				tree
			} = mountState;
			this.root = root;
			this.instance = instance;
			this.tree = tree;
			this.renderTo = renderTo;
			this.focusDispatcher = focusDispatcher || this.createFocusDispatcher(root);
			main_core.Event.bind(root, 'keydown', this.handleKeyDown);
			main_core.Event.bind(root, 'click', this.handleCaptureClick, true);
			main_core.Event.bind(root, 'click', this.handleClick);
			main_core_events.EventEmitter.subscribe(CHECKLIST_CHANGED_EVENT, this.handleChecklistChanged);
			this.observeRoot(root);
			if (!this.refresh(root)) {
				this.destroy();
				return false;
			}
			return true;
		}
		refresh(scope) {
			const root = this.root;
			const instance = this.instance;
			if (!root || !instance) {
				return false;
			}
			const renderTo = this.getInstanceRenderTo(instance);
			const tree = this.getInstanceTree(instance);
			if (!this.isElement(renderTo) || renderTo === root || !root.contains(renderTo) || renderTo !== this.renderTo || !tree || !main_core.Type.isFunction(tree.findChild)) {
				this.destroy();
				return false;
			}
			const refreshScope = this.isElement(scope) ? scope : root;
			if (refreshScope !== root && !root.contains(refreshScope)) {
				return false;
			}
			this.tree = tree;
			const previouslyManaged = [...this.ownedAttributes.keys()].filter(element => !root.contains(element) || element === refreshScope || refreshScope.contains(element));
			this.refreshTouchedElements = new Set();
			this.removeActionsWithin(refreshScope);
			this.adaptTopAddAction(refreshScope, tree, renderTo);
			const nodeIndex = this.createNodeIndex(tree);
			this.queryWithin(refreshScope, CHECKLIST_MODEL_CONTAINER_SELECTOR).forEach(container => {
				const node = this.resolveNode(container, nodeIndex);
				if (!node) {
					this.restoreManagedWithin(container);
					return;
				}
				if (container.classList.contains('tasks-checklist-wrapper')) {
					this.adaptChecklist(container, node);
				} else {
					this.adaptItem(container, node);
				}
				this.adaptEditControls(container, node);
			});
			previouslyManaged.forEach(element => {
				if (!this.refreshTouchedElements?.has(element)) {
					this.clearManagedElement(element);
				}
			});
			this.refreshTouchedElements = null;
			return true;
		}
		destroy() {
			this.observer?.disconnect();
			this.observer = null;
			if (this.root) {
				main_core.Event.unbind(this.root, 'keydown', this.handleKeyDown);
				main_core.Event.unbind(this.root, 'click', this.handleCaptureClick, true);
				main_core.Event.unbind(this.root, 'click', this.handleClick);
				main_core_events.EventEmitter.unsubscribe(CHECKLIST_CHANGED_EVENT, this.handleChecklistChanged);
			}
			this.ownedAttributes.forEach((attributes, element) => {
				attributes.forEach((attribute, name) => {
					if (element.getAttribute(name) !== attribute.appliedValue) {
						return;
					}
					if (main_core.Type.isNull(attribute.originalValue)) {
						element.removeAttribute(name);
					} else {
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
		createFocusDispatcher(root) {
			return new ChecklistFocusDispatcher({
				getActiveElement: () => {
					const activeElement = root.ownerDocument.activeElement;
					return this.isElement(activeElement) && activeElement.isConnected ? activeElement : null;
				},
				isFocusTarget: element => this.isElement(element) && ui_a11y.InteractivityChecker.isFocusable(element),
				getFallbackTarget: () => null
			});
		}
		adaptTopAddAction(scope, tree, renderTo) {
			const prefix = 'checklistArea_';
			if (!renderTo.id.startsWith(prefix)) {
				return;
			}
			const expectedId = `addCheckList_${renderTo.id.slice(prefix.length)}`;
			this.queryWithin(scope, '.tasks-checklist-list-actions .tasks-checklist-item-add-btn[id]').forEach(element => {
				const allowed = element.id === expectedId && this.callCapability(tree, 'checkCanAdd');
				if (!allowed) {
					this.clearManagedElement(element);
					return;
				}
				this.enhanceCustomAction(element, {
					role: 'button',
					tabindex: '0',
					'data-testid': CHECKLIST_TOP_ADD_TEST_ID
				}, () => {
					const currentTree = this.getCurrentTree();
					if (!currentTree || !this.callCapability(currentTree, 'checkCanAdd')) {
						return;
					}
					element.click();
					this.refresh(this.root || undefined);
				}, this.root || scope);
			});
		}
		adaptChecklist(container, node) {
			const nodeId = container.id;
			const header = this.getDirectChild(container, 'tasks-checklist-header-wrapper');
			const itemsWrapper = this.getDirectChild(container, 'tasks-checklist-items-wrapper');
			const actions = header?.querySelector('.tasks-checklist-header-actions');
			const listActions = itemsWrapper ? this.getDirectChild(itemsWrapper, 'tasks-checklist-items-list-actions') : null;
			this.adaptModelAction(header?.querySelector('.tasks-checklist-header-name-edit-btn'), container, node, this.callCapability(node, 'checkCanUpdate'), {
				role: 'button',
				tabindex: '0',
				'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_RENAME', node),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.title}${nodeId}`
			}, 'edit', 'checkCanUpdate');
			this.adaptModelAction(actions?.querySelector('.tasks-checklist-action-complete-all-btn'), container, node, this.callCapability(node, 'showCompleteAllButton'), {
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['complete-all']}${nodeId}`
			}, 'click', 'showCompleteAllButton');
			this.adaptModelAction(actions?.querySelector('.tasks-checklist-action-group-btn'), container, node, this.callCapability(node, 'checkCanAdd'), {
				role: 'button',
				tabindex: '0',
				'aria-pressed': this.getFieldState(node, 'getIsSelected'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.group}${nodeId}`
			}, 'click', 'checkCanAdd');
			const collapse = actions?.querySelector('.tasks-checklist-action-collapse-btn');
			this.adaptModelAction(collapse, container, node, Boolean(collapse), {
				role: 'button',
				tabindex: '0',
				'aria-label': this.getCollapseLabel(node),
				'aria-expanded': this.getFieldState(node, 'getIsCollapse', true),
				'aria-controls': `subItems_${nodeId}`,
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.collapse}${nodeId}`
			}, 'click');
			this.adaptModelAction(listActions?.querySelector('.tasks-checklist-item-add-btn'), container, node, this.callCapability(node, 'checkCanAdd'), {
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-add']}${nodeId}`
			}, 'click', 'checkCanAdd');
			this.adaptModelAction(listActions?.querySelector('.tasks-checklist-item-remove-btn'), container, node, this.callCapability(node, 'checkCanRemove'), {
				role: 'button',
				tabindex: '0',
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.remove}${nodeId}`
			}, 'click', 'checkCanRemove');
		}
		adaptItem(container, node) {
			const nodeId = container.id;
			const inner = this.getDirectChild(container, 'tasks-checklist-item-inner');
			if (!inner) {
				return;
			}
			this.adaptModelAction(inner.querySelector('.tasks-checklist-item-number'), container, node, this.callCapability(node, 'checkCanUpdate'), {
				role: 'button',
				tabindex: '0',
				'aria-label': this.getItemEditLabel(node),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-title']}${nodeId}`
			}, 'edit', 'checkCanUpdate');
			this.adaptModelAction(this.getCompleteControl(inner), container, node, this.callCapability(node, 'checkCanToggle'), {
				role: 'checkbox',
				tabindex: '0',
				'aria-label': this.getNodeTitle(node),
				'aria-checked': this.getFieldState(node, 'getIsComplete'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.complete}${nodeId}`
			}, 'click', 'checkCanToggle');
			this.adaptModelAction(inner.querySelector('.tasks-checklist-item-important'), container, node, this.callCapability(node, 'checkCanUpdate'), {
				role: 'button',
				tabindex: '0',
				'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_IMPORTANT', node),
				'aria-pressed': this.getFieldState(node, 'getIsImportant'),
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.important}${nodeId}`
			}, 'click', 'checkCanUpdate');
			const removeButton = inner.querySelector('button.tasks-checklist-item-remove');
			if (this.isElement(removeButton)) {
				if (this.callCapability(node, 'checkCanRemove')) {
					this.enhanceNativeControl(removeButton, {
						type: 'button',
						'aria-label': this.getContextLabel('TASKS_CHECKLIST_MOBILE_POPUP_MENU_REMOVE', node),
						'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['item-remove']}${nodeId}`
					});
				} else {
					this.clearManagedElement(removeButton);
				}
			}
			const select = inner.querySelector('input.tasks-checklist-item-group-checkbox');
			if (this.isElement(select)) {
				const canSelect = this.callCapability(node, 'checkCanUpdate');
				const checklistContainer = select.closest('.tasks-checklist-wrapper[id]');
				this.enhanceNativeControl(select, {
					'aria-label': this.getContextLabel('TASKS_CHECKLIST_GROUP_ACTIONS', node),
					'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.select}${nodeId}`,
					...(canSelect ? {} : {
						disabled: ''
					})
				}, this.isElement(checklistContainer) ? checklistContainer : container);
				if (canSelect) {
					this.restoreOwnedAttribute(select, 'disabled');
				}
			}
			const attachmentContainer = this.getDirectChild(container, 'tasks-checklist-item-attachment');
			attachmentContainer?.querySelectorAll('.tasks-checklist-item-attachment-file-remove').forEach(remove => {
				if (!this.isElement(remove)) {
					return;
				}
				const attachment = remove.closest('.tasks-checklist-item-attachment-file');
				const fileId = this.isElement(attachment) ? attachment.dataset.bxId || attachment.id.replace(/^disk-attach-/, '') : '';
				const fileName = this.isElement(attachment) ? attachment.querySelector('.tasks-checklist-item-attachment-file-name-text')?.textContent?.trim() || '' : '';
				this.adaptModelAction(remove, container, node, Boolean(fileId) && this.callCapability(node, 'checkCanUpdate'), {
					role: 'button',
					tabindex: '0',
					'aria-label': this.joinLabel(main_core.Loc.getMessage('TASKS_CHECKLIST_MOBILE_POPUP_MENU_REMOVE') || '', fileName),
					'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX.attachment}${nodeId}-${fileId}`
				}, 'click', 'checkCanUpdate');
			});
		}
		adaptEditControls(container, node) {
			const nodeId = container.id;
			const input = [...container.querySelectorAll('input.ui-ctl-element')].find(candidate => candidate.id === `text_${nodeId}` && candidate.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR) === container);
			if (!this.isElement(input)) {
				return;
			}
			if (!this.callCapability(node, 'checkCanUpdate')) {
				this.clearManagedElement(input);
				const clearButton = input.parentElement?.querySelector('button.ui-ctl-icon-clear');
				if (this.isElement(clearButton)) {
					this.clearManagedElement(clearButton);
				}
				return;
			}
			const inputLabel = node.isCheckList?.() === true ? main_core.Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_2') || this.getNodeTitle(node) : main_core.Loc.getMessage('TASKS_CHECKLIST_NEW_ITEM_PLACEHOLDER') || this.getNodeTitle(node);
			this.enhanceNativeControl(input, {
				'aria-label': inputLabel,
				'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['edit-input']}${nodeId}`
			});
			const clearButton = input.parentElement?.querySelector('button.ui-ctl-icon-clear');
			if (this.isElement(clearButton)) {
				this.enhanceNativeControl(clearButton, {
					type: 'button',
					'aria-label': main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_CLEAR_FIELD', {
						'#FIELD#': inputLabel
					}) || inputLabel,
					'data-testid': `${CHECKLIST_ACTION_TEST_ID_PREFIX['edit-clear']}${nodeId}`
				});
			}
		}
		adaptModelAction(element, container, node, allowed, attributes, activation, capability) {
			if (!this.isElement(element)) {
				return;
			}
			if (!allowed) {
				this.clearManagedElement(element);
				return;
			}
			this.enhanceCustomAction(element, attributes, () => {
				const currentNode = this.resolveNode(container);
				if (!currentNode || capability && !this.callCapability(currentNode, capability)) {
					return;
				}
				if (activation === 'edit') {
					if (!main_core.Type.isFunction(currentNode.toggleUpdateMode)) {
						return;
					}
					currentNode.toggleUpdateMode();
				} else {
					element.click();
				}
				this.refresh(this.root?.contains(container) ? container : this.root || undefined);
			}, container);
		}
		enhanceCustomAction(element, attributes, action, refreshScope) {
			if (element.matches(NATIVE_CONTROL_SELECTOR)) {
				return;
			}
			Object.entries(attributes).forEach(([name, value]) => this.setOwnedAttribute(element, name, value));
			this.actions.set(element, action);
			this.localRefreshScopes.set(element, refreshScope);
		}
		enhanceNativeControl(element, attributes, refreshScope) {
			Object.entries(attributes).forEach(([name, value]) => this.setOwnedAttribute(element, name, value));
			this.actions.delete(element);
			if (refreshScope) {
				this.localRefreshScopes.set(element, refreshScope);
			} else {
				this.localRefreshScopes.delete(element);
			}
		}
		setOwnedAttribute(element, name, value) {
			this.refreshTouchedElements?.add(element);
			let attributes = this.ownedAttributes.get(element);
			if (!attributes) {
				attributes = new Map();
				this.ownedAttributes.set(element, attributes);
			}
			const owned = attributes.get(name);
			attributes.set(name, {
				originalValue: owned ? owned.originalValue : element.getAttribute(name),
				appliedValue: value
			});
			element.setAttribute(name, value);
		}
		restoreOwnedAttribute(element, name) {
			const attributes = this.ownedAttributes.get(element);
			const attribute = attributes?.get(name);
			if (!attributes || !attribute) {
				return;
			}
			if (element.getAttribute(name) === attribute.appliedValue) {
				if (main_core.Type.isNull(attribute.originalValue)) {
					element.removeAttribute(name);
				} else {
					element.setAttribute(name, attribute.originalValue);
				}
			}
			attributes.delete(name);
			if (attributes.size === 0) {
				this.ownedAttributes.delete(element);
			}
		}
		clearManagedElement(element) {
			this.actions.delete(element);
			this.localRefreshScopes.delete(element);
			const names = [...(this.ownedAttributes.get(element)?.keys() || [])];
			names.forEach(name => this.restoreOwnedAttribute(element, name));
		}
		restoreManagedWithin(scope) {
			[...this.ownedAttributes.keys()].forEach(element => {
				if (element === scope || scope.contains(element)) {
					this.clearManagedElement(element);
				}
			});
		}
		removeActionsWithin(scope) {
			[...this.actions.keys()].forEach(element => {
				if (element === scope || scope.contains(element)) {
					this.actions.delete(element);
				}
			});
			[...this.localRefreshScopes.keys()].forEach(element => {
				if (element === scope || scope.contains(element)) {
					this.localRefreshScopes.delete(element);
				}
			});
		}
		resolveNode(container, nodeIndex = null) {
			const root = this.root;
			const renderTo = this.renderTo;
			const tree = this.getCurrentTree();
			if (!root || !renderTo || !root.contains(container) || !renderTo.contains(container) || !tree || !main_core.Type.isFunction(tree.findChild)) {
				return null;
			}
			const node = nodeIndex?.tree === tree ? nodeIndex.nodes.get(container.id) || null : tree.findChild(container.id);
			return node && main_core.Type.isFunction(node.getContainer) && node.getContainer() === container ? node : null;
		}
		createNodeIndex(tree) {
			return main_core.Type.isFunction(tree.getNodesById) ? {
				tree,
				nodes: tree.getNodesById()
			} : null;
		}
		getCurrentTree() {
			const instance = this.instance;
			const root = this.root;
			const renderTo = instance ? this.getInstanceRenderTo(instance) : null;
			if (!instance || !root || !renderTo || renderTo === root || renderTo !== this.renderTo || !root.contains(renderTo)) {
				return null;
			}
			const tree = this.getInstanceTree(instance);
			if (!tree || !main_core.Type.isFunction(tree.findChild)) {
				return null;
			}
			this.tree = tree;
			return tree;
		}
		getInstanceTree(instance) {
			return main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
		}
		getInstanceRenderTo(instance) {
			const renderTo = main_core.Type.isFunction(instance?.getRenderTo) ? instance.getRenderTo() : instance?.renderTo;
			return this.isElement(renderTo) ? renderTo : null;
		}
		getMountState(root, instance) {
			const renderTo = this.getInstanceRenderTo(instance);
			const tree = this.getInstanceTree(instance);
			if (!this.isElement(root) || !this.isElement(renderTo) || renderTo === root || !root.contains(renderTo) || root.ownerDocument !== renderTo.ownerDocument || !tree || !main_core.Type.isFunction(tree.findChild)) {
				return null;
			}
			return {
				renderTo,
				tree
			};
		}
		callCapability(node, method) {
			const capability = node?.[method];
			return main_core.Type.isFunction(capability) && capability.call(node) === true;
		}
		getNodeTitle(node) {
			const title = main_core.Type.isFunction(node.fields?.getTitle) ? node.fields.getTitle() : '';
			const decodedTitle = main_core.Text.decode(String(title || '')).trim();
			return decodedTitle || main_core.Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_2') || '';
		}
		getItemEditLabel(node) {
			const index = main_core.Type.isFunction(node.fields?.getDisplaySortIndex) ? String(node.fields.getDisplaySortIndex() || '').trim() : '';
			return this.joinLabel(main_core.Loc.getMessage('TASKS_CHECKLIST_MOBILE_POPUP_MENU_RENAME') || '', [index, this.getNodeTitle(node)].filter(Boolean).join(' '));
		}
		getContextLabel(messageId, node) {
			return this.joinLabel(main_core.Loc.getMessage(messageId) || '', this.getNodeTitle(node));
		}
		getCollapseLabel(node) {
			return this.getContextLabel(this.getFieldState(node, 'getIsCollapse') === 'true' ? 'TASKS_SCRUM_DOD_CHECKLIST_EXPAND' : 'TASKS_SCRUM_DOD_CHECKLIST_COLLAPSE', node);
		}
		joinLabel(action, context) {
			return [action.trim(), context.trim()].filter(Boolean).join(': ');
		}
		getFieldState(node, getter, invert = false) {
			const stateGetter = node.fields?.[getter];
			const value = main_core.Type.isFunction(stateGetter) && stateGetter.call(node.fields) === true;
			return String(invert ? !value : value);
		}
		getCompleteControl(inner) {
			const flag = inner.querySelector('.tasks-checklist-item-flag-element');
			return this.isElement(flag) ? this.getDirectChild(flag, 'tasks-checklist-item-flag-element-decorate') : null;
		}
		getDirectChild(container, className) {
			const child = [...container.children].find(candidate => candidate.classList.contains(className));
			return this.isElement(child) ? child : null;
		}
		queryWithin(scope, selector) {
			const result = scope.matches(selector) ? [scope] : [];
			const descendants = [];
			scope.querySelectorAll(selector).forEach(element => {
				if (this.isElement(element)) {
					descendants.push(element);
				}
			});
			return [...result, ...descendants];
		}
		observeRoot(root) {
			const Observer = root.ownerDocument.defaultView?.MutationObserver;
			if (!Observer) {
				return;
			}
			this.observer = new Observer(this.handleMutations);
			this.observer.observe(root, {
				subtree: true,
				childList: true,
				attributes: true,
				attributeFilter: ['class', 'style']
			});
		}
		handleKeyDown = event => {
			if (event.isComposing || event.repeat || event.key !== 'Enter' && event.key !== ' ' || !this.root) {
				return;
			}
			const target = this.isElement(event.target) ? event.target : null;
			if (!target || target.closest(NATIVE_CONTROL_SELECTOR)) {
				return;
			}
			let actionElement = target;
			while (actionElement && actionElement !== this.root && !this.actions.has(actionElement)) {
				actionElement = actionElement.parentElement;
			}
			const action = actionElement ? this.actions.get(actionElement) : null;
			if (!action) {
				return;
			}
			event.preventDefault();
			action();
		};
		handleCaptureClick = event => {
			this.pendingFocusEvent = null;
			this.pendingFocusContext = null;
			if (!this.isDestructiveActionTarget(event.target)) {
				return;
			}
			this.pendingFocusEvent = event;
			this.pendingFocusContext = this.captureFocusContext();
		};
		isDestructiveActionTarget(target) {
			const root = this.root;
			const actionElement = this.isElement(target) ? target.closest('[data-testid]') : null;
			if (!root || !this.isElement(actionElement) || !root.contains(actionElement)) {
				return false;
			}
			const action = this.focusDispatcher?.getFocusDescriptor(actionElement, root)?.action;
			return Boolean(action) && CHECKLIST_DESTRUCTIVE_ACTIONS.includes(action);
		}
		captureFocusContext() {
			const root = this.root;
			const instance = this.instance;
			return root && instance ? this.focusDispatcher?.captureFocusContext(root, instance) || null : null;
		}
		restoreFocusAfterDestructiveAction(context) {
			const root = this.root;
			const instance = this.instance;
			if (context && root && instance) {
				this.focusDispatcher?.restoreFocusAfterDestructiveAction(context, root, instance);
			}
		}
		handleClick = event => {
			const focusContext = this.pendingFocusEvent === event ? this.pendingFocusContext : null;
			this.pendingFocusEvent = null;
			this.pendingFocusContext = null;
			if (!this.root) {
				return;
			}
			this.restoreFocusAfterDestructiveAction(focusContext);
			let actionElement = this.isElement(event.target) ? event.target : null;
			while (actionElement && actionElement !== this.root && !this.localRefreshScopes.has(actionElement)) {
				actionElement = actionElement.parentElement;
			}
			const refreshScope = actionElement ? this.localRefreshScopes.get(actionElement) : null;
			if (refreshScope) {
				this.scheduleRefresh(refreshScope);
			}
		};
		handleChecklistChanged = event => {
			const data = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			if (!this.root || !this.instance || !data || data.instance !== this.instance || data.renderTo !== this.renderTo) {
				return;
			}
			this.scheduleRefresh(this.root);
		};
		handleMutations = records => {
			const root = this.root;
			if (!root) {
				return;
			}
			const scopes = new Set();
			records.forEach(record => {
				if (this.checkAnimationStyleRecord(record)) {
					return;
				}
				const target = this.isElement(record.target) ? record.target : record.target.parentElement;
				const container = target?.closest(CHECKLIST_MODEL_CONTAINER_SELECTOR);
				if (this.isElement(container) && root.contains(container)) {
					scopes.add(container);
				} else {
					scopes.add(root);
				}
			});
			if (scopes.size === 0) {
				return;
			}
			if (scopes.has(root) || scopes.size > 12) {
				this.scheduleRefresh(root);
				return;
			}
			scopes.forEach(scope => this.scheduleRefresh(scope));
		};
		checkAnimationStyleRecord(record) {
			if (record.type !== 'attributes' || record.attributeName !== 'style' || !this.isElement(record.target)) {
				return false;
			}
			const style = record.target.style;
			return style.length > 0 && [...style].every(property => ANIMATION_STYLE_PROPERTIES.has(property));
		}
		scheduleRefresh(scope) {
			if (!this.root || scope !== this.root && !this.root.contains(scope)) {
				return;
			}
			this.pendingRefreshScopes.add(scope);
			if (this.refreshScheduled) {
				return;
			}
			this.refreshScheduled = true;
			const revision = this.refreshRevision;
			Promise.resolve().then(() => {
				if (revision !== this.refreshRevision || !this.root) {
					return;
				}
				this.refreshScheduled = false;
				const scopes = [...this.pendingRefreshScopes];
				this.pendingRefreshScopes.clear();
				if (scopes.includes(this.root)) {
					this.refresh(this.root);
					return;
				}
				scopes.filter((candidate, index) => !scopes.some((other, otherIndex) => index !== otherIndex && other.contains(candidate))).forEach(candidate => this.refresh(candidate));
			});
		}
		isElement(value) {
			return main_core.Type.isElementNode(value);
		}
	}

	let listInstanceSequence = 0;
	class List extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Dod.List');
			this.sidePanelManager = BX.SidePanel.Instance;
			this.requestSender = params.requestSender;
			this.groupId = parseInt(params.groupId, 10);
			this.taskId = parseInt(params.taskId, 10);
			this.initiator = params.initiator;
			this.resolveChecklistInstance = params.resolveChecklistInstance;
			this.scheduleChecklistRender = params.scheduleChecklistRender;
			this.skipNotifications = main_core.Type.isBoolean(params.skipNotifications) ? params.skipNotifications : false;
			this.typeStorage = new TypeStorage();
			this.empty = true;
			this.node = null;
			this.slider = null;
			this.directInitiator = null;
			this.externalInitiator = null;
			this.fallbackInitiator = null;
			this.liveAnnouncer = null;
			this.checklistAccessibilityAdapter = null;
			this.checklistFocusDispatcher = null;
			this.checklistInstance = null;
			this.checklistRoot = null;
			this.checklistContext = null;
			this.checklistGeneration = 0;
			this.checklistLoader = null;
			this.checklistLoadingHost = null;
			this.checklistReadiness = null;
			this.checklistSaveGeneration = 0;
			this.checklistSaveRequest = null;
			this.openingGeneration = 0;
			listInstanceSequence++;
			this.typeSelectId = `tasks-scrum-dod-type-select-${listInstanceSequence}`;
			this.typeSelectLabelId = `${this.typeSelectId}-label`;
			this.typeSelectValueId = `${this.typeSelectId}-value`;
			this.typeOptionsId = `${this.typeSelectId}-options`;
			this.typeDisclosureOutsideClose = null;
			this.sliderClosedExplicitly = false;
			this.outcome = null;
		}
		show(directInitiator, fallbackInitiator) {
			this.startOpeningCycle(directInitiator, fallbackInitiator);
			const opened = this.sidePanelManager.open('tasks-scrum-dod-list-side-panel', {
				cacheable: false,
				width: 800,
				title: main_core.Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
				focusTrap: {
					initialFocus: [() => this.getInitialFocusTarget(), 'container'],
					restoreFocus: () => {
						return this.getRestoreFocusTarget(this.slider ? this.slider.getContainer() : null, [this.directInitiator, this.externalInitiator, this.fallbackInitiator]);
					}
				},
				contentCallback: slider => {
					this.slider = slider;
					return ui_sidepanel_layout.Layout.createContent({
						extensions: ['tasks.scrum.dod', 'tasks'],
						title: main_core.Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
						content: this.renderContent.bind(this),
						design: {
							section: false
						},
						toolbar: ({
							Button
						}) => {
							const settingsButton = new Button({
								color: Button.Color.LIGHT_BORDER,
								text: main_core.Loc.getMessage('TASKS_SCRUM_DOD_TOOLBAR_SETTINGS'),
								onclick: button => {
									this.emit('showSettings', {
										close: false,
										initiator: button.getContainer()
									});
								}
							});
							return [settingsButton];
						},
						buttons: ({
							SaveButton
						}) => {
							return [new SaveButton({
								text: this.getListButtonText(),
								onclick: button => this.onSaveList(button.getContainer())
							}), new ui_buttons.CancelButton({
								onclick: () => {
									this.settleOutcome('reject');
									this.closeSidePanel();
								}
							})];
						}
					});
				},
				events: {
					onLoad: this.onLoadList.bind(this),
					onClosing: this.onCloseList.bind(this),
					onDestroy: this.destroyOpeningCycle.bind(this)
				}
			});
			if (opened === false) {
				this.destroyOpeningCycle();
				this.settleOutcome('reject');
			}
		}
		startOpeningCycle(directInitiator, fallbackInitiator) {
			this.invalidateChecklistLoading();
			this.invalidateChecklistSave();
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			this.unbindTypeDisclosureOutsideClose();
			this.openingGeneration++;
			this.liveAnnouncer?.destroy();
			this.liveAnnouncer = new ui_a11y.LiveAnnouncer();
			this.directInitiator = directInitiator;
			this.externalInitiator = this.isFocusTarget(this.initiator) ? this.initiator : null;
			this.fallbackInitiator = fallbackInitiator;
			this.slider = null;
			this.node = null;
			this.empty = true;
			this.sliderClosedExplicitly = false;
		}
		destroyOpeningCycle() {
			this.invalidateChecklistLoading();
			this.invalidateChecklistSave();
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			this.unbindTypeDisclosureOutsideClose();
			this.openingGeneration++;
			this.liveAnnouncer?.destroy();
			this.liveAnnouncer = null;
			this.directInitiator = null;
			this.externalInitiator = null;
			this.fallbackInitiator = null;
			this.slider = null;
			this.node = null;
		}
		onCloseList() {
			this.invalidateChecklistLoading();
			this.invalidateChecklistSave();
			this.releaseOwnedChecklist();
			const wasClosedExplicitly = this.sliderClosedExplicitly;
			this.sliderClosedExplicitly = false;
			if (!wasClosedExplicitly) {
				this.settleOutcome('reject');
			}
		}
		onLoadList() {
			if (this.isEmpty()) {
				return;
			}
			this.renderList();
		}
		onSaveList(initiator) {
			if (this.isEmpty()) {
				return;
			}
			this.save(initiator).then(decision => {
				if (decision === 'resolve' || decision === 'reject') {
					this.settleOutcome(decision);
					this.closeSidePanel();
				}
			});
		}
		closeSidePanel() {
			this.sliderClosedExplicitly = true;
			this.sidePanelManager.close(false);
		}
		settleOutcome(outcome) {
			if (this.outcome) {
				return false;
			}
			this.outcome = outcome;
			this.emit(outcome);
			return true;
		}
		getListButtonText() {
			if (this.isSkipNotifications()) {
				return main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_SAVE_BUTTON_TEXT');
			} else {
				return main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_COMPLETE_BUTTON_TEXT');
			}
		}
		renderContent() {
			const openingGeneration = this.openingGeneration;
			return this.requestSender.getSettings({
				groupId: this.groupId,
				taskId: this.taskId,
				saveRequest: this.isSkipNotifications() ? 'Y' : 'N'
			}).then(response => {
				if (openingGeneration !== this.openingGeneration) {
					return document.createElement('div');
				}
				const types = main_core.Type.isArray(response.data.types) ? response.data.types : [];
				const activeTypeId = main_core.Type.isInteger(response.data.activeTypeId) ? parseInt(response.data.activeTypeId, 10) : 0;
				this.empty = types.length === 0;
				const itemTypes = new Map();
				types.forEach(typeData => {
					const itemType = new ItemType(typeData);
					itemTypes.set(itemType.getId(), itemType);
				});
				this.typeStorage.setTypes(itemTypes);
				this.typeStorage.setActiveType(itemTypes.get(activeTypeId));
				if (this.isEmpty()) {
					if (!this.isSkipNotifications()) {
						this.settleOutcome('resolve');
					}
					return this.renderEmpty();
				}
				return this.render();
			}).catch(response => {
				if (openingGeneration !== this.openingGeneration) {
					return document.createElement('div');
				}
				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions());
			});
		}
		renderList(initiator) {
			this.invalidateChecklistSave();
			const listNode = this.node.querySelector('.tasks-scrum-dod-checklist');
			const typeId = this.getActiveType()?.getId();
			if (!main_core.Type.isInteger(typeId) && !main_core.Type.isStringFilled(typeId)) {
				return;
			}
			const checklistContext = this.createChecklistContext(typeId);
			const generation = this.startChecklistLoading(listNode);
			this.requestSender.getList({
				groupId: this.groupId,
				taskId: this.taskId,
				typeId
			}).then(response => {
				if (!this.isChecklistGenerationCurrent(generation, listNode)) {
					return null;
				}
				return this.runChecklistRender(async () => {
					if (!this.isChecklistGenerationCurrent(generation, listNode)) {
						return;
					}
					const isReady = await this.waitForChecklistReadiness(listNode);
					if (!isReady) {
						this.finishFailedChecklistMount(generation, listNode, 'readiness', initiator);
						return;
					}
					if (!this.isChecklistGenerationCurrent(generation, listNode)) {
						return;
					}
					const root = this.createChecklistStagingRoot(listNode);
					try {
						await this.executeChecklistHtml(root, response.data.html);
						if (!this.isChecklistGenerationCurrent(generation, listNode)) {
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							return;
						}
						const instance = await this.resolveRenderedChecklist(root, 'SCRUM_ITEM');
						if (!this.isChecklistGenerationCurrent(generation, listNode)) {
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							return;
						}
						if (!instance || !this.replaceOwnedChecklist(root, instance, listNode, checklistContext)) {
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							main_core.Dom.remove(root);
							this.finishFailedChecklistMount(generation, listNode, instance ? 'ownership' : 'instance', initiator);
							return;
						}
						this.finishChecklistLoading(generation, listNode);
						this.liveAnnouncer?.announce(main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOADED_ANNOUNCEMENT') || '', 'polite');
					} catch (error) {
						this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
						main_core.Dom.remove(root);
						throw error;
					}
				});
			}).catch(response => {
				if (!this.isChecklistGenerationCurrent(generation, listNode)) {
					return;
				}
				this.finishChecklistLoading(generation, listNode);
				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions(initiator));
			});
		}
		finishFailedChecklistMount(generation, host, reason, initiator) {
			const isCurrent = this.isChecklistGenerationCurrent(generation, host);
			this.finishChecklistLoading(generation, host);
			if (isCurrent) {
				this.reportChecklistMountFailure(reason, initiator);
			}
		}
		reportChecklistMountFailure(reason, initiator) {
			console.error(`tasks.scrum.dod: list checklist is not mounted (${reason})`);
			const message = main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOAD_FAILED') || '';
			this.liveAnnouncer?.announce(message, 'assertive');
			this.requestSender.showErrorAlert({
				errors: [{
					message
				}]
			}, undefined, this.getAlertOptions(initiator));
		}
		destroyChecklistAccessibilityAdapter() {
			this.checklistAccessibilityAdapter?.destroy();
			this.checklistAccessibilityAdapter = null;
		}
		runChecklistRender(render) {
			return main_core.Type.isFunction(this.scheduleChecklistRender) ? this.scheduleChecklistRender(render) : Promise.resolve().then(render);
		}
		createChecklistStagingRoot(host) {
			const root = host.ownerDocument.createElement('div');
			root.hidden = true;
			root.setAttribute('inert', '');
			root.setAttribute('aria-hidden', 'true');
			root.dataset.checklistGeneration = String(this.checklistGeneration);
			host.ownerDocument.body.insertBefore(root, host.ownerDocument.body.firstChild);
			return root;
		}
		executeChecklistHtml(root, html) {
			const ownerRuntime = root?.ownerDocument?.defaultView?.BX?.Runtime;
			const runtime = main_core.Type.isFunction(ownerRuntime?.html) ? ownerRuntime : main_core.Runtime;
			return runtime.html(root, html);
		}
		resolveRenderedChecklist(root, entityType) {
			if (!main_core.Type.isFunction(this.resolveChecklistInstance)) {
				return Promise.resolve(null);
			}
			return this.waitForChecklistReadiness(root).then(isReady => isReady ? this.resolveChecklistInstance(root, entityType) : null);
		}
		waitForChecklistReadiness(node) {
			const ownerWindow = node?.ownerDocument?.defaultView;
			const ready = ownerWindow?.BX?.ready;
			if (!main_core.Type.isFunction(ready)) {
				return Promise.resolve(false);
			}
			this.cancelChecklistReadiness();
			return new Promise((resolve, reject) => {
				const readiness = {
					node,
					settled: false,
					cancel: () => {
						if (readiness.settled) {
							return;
						}
						readiness.settled = true;
						if (this.checklistReadiness === readiness) {
							this.checklistReadiness = null;
						}
						resolve(false);
					}
				};
				this.checklistReadiness = readiness;
				const settle = callback => {
					if (readiness.settled) {
						return;
					}
					readiness.settled = true;
					if (this.checklistReadiness === readiness) {
						this.checklistReadiness = null;
					}
					try {
						callback();
					} catch (error) {
						reject(error);
					}
				};
				try {
					ready.call(ownerWindow.BX, () => {
						if (readiness.settled) {
							return;
						}
						settle(() => resolve(true));
					});
				} catch (error) {
					settle(() => reject(error));
				}
			});
		}
		cancelChecklistReadiness() {
			this.checklistReadiness?.cancel();
			this.checklistReadiness = null;
		}
		getChecklistCandidate(root) {
			const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
			if (!main_core.Type.isElementNode(root) || !checklistClass || !main_core.Type.isFunction(checklistClass.getInstanceByNode)) {
				return null;
			}
			const renderTargets = root.querySelectorAll('[id^="checklistArea_"]');
			return renderTargets.length === 1 ? checklistClass.getInstanceByNode(renderTargets[0]) : null;
		}
		startChecklistLoading(host) {
			this.cancelChecklistReadiness();
			this.clearChecklistLoader();
			const generation = ++this.checklistGeneration;
			this.checklistLoadingHost = host;
			this.checklistLoader = this.showLoader(host);
			host.setAttribute('aria-busy', 'true');
			return generation;
		}
		finishChecklistLoading(generation, host) {
			if (!this.isChecklistGenerationCurrent(generation, host)) {
				return;
			}
			this.clearChecklistLoader();
		}
		invalidateChecklistLoading() {
			this.checklistGeneration++;
			this.cancelChecklistReadiness();
			this.clearChecklistLoader();
		}
		clearChecklistLoader() {
			this.checklistLoader?.hide();
			this.checklistLoadingHost?.removeAttribute('aria-busy');
			this.checklistLoader = null;
			this.checklistLoadingHost = null;
		}
		isChecklistGenerationCurrent(generation, host) {
			return generation === this.checklistGeneration && this.checklistLoadingHost === host && main_core.Type.isElementNode(this.node) && this.node.contains(host);
		}
		replaceOwnedChecklist(root, instance, host, checklistContext) {
			if (!this.isChecklistCandidateOwned(root, instance) || !this.isChecklistContextCurrent(checklistContext) || !main_core.Type.isElementNode(this.node) || !this.node.contains(host)) {
				return false;
			}
			const adapter = new ChecklistAccessibilityAdapter();
			if (!adapter.mount(root, instance, this.getChecklistFocusDispatcher())) {
				adapter.destroy();
				return false;
			}
			const previousRoot = this.checklistRoot;
			const previousInstance = this.checklistInstance;
			if ((previousRoot || previousInstance) && (!main_core.Type.isElementNode(previousRoot) || !previousInstance || !this.isExactChecklistOwnership(previousRoot, previousInstance))) {
				adapter.destroy();
				return false;
			}
			const focusContext = this.captureChecklistFocusContext(previousRoot, previousInstance);
			this.releaseOwnedChecklist();
			this.destroyChecklistAccessibilityAdapter();
			main_core.Dom.append(root, host);
			root.hidden = false;
			root.removeAttribute('inert');
			root.removeAttribute('aria-hidden');
			this.checklistRoot = root;
			this.checklistInstance = instance;
			this.checklistContext = checklistContext;
			this.checklistAccessibilityAdapter = adapter;
			if (main_core.Type.isElementNode(previousRoot) && previousRoot !== root) {
				main_core.Dom.remove(previousRoot);
			}
			this.restoreChecklistFocus(focusContext, root, instance);
			return true;
		}
		isChecklistCandidateOwned(root, instance) {
			return main_core.Type.isFunction(this.resolveChecklistInstance) && this.resolveChecklistInstance(root, 'SCRUM_ITEM') === instance;
		}
		isChecklistOwnershipForSave(root, instance) {
			return main_core.Type.isFunction(this.resolveChecklistInstance) && this.resolveChecklistInstance(root, 'SCRUM_ITEM', {
				ignorePendingRemoval: true
			}) === instance;
		}
		isChecklistInstanceAttached(root, instance) {
			const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
			if (!main_core.Type.isElementNode(root) || !instance || !main_core.Type.isFunction(instance.getRenderTo) || !checklistClass || !main_core.Type.isFunction(checklistClass.getInstanceByNode)) {
				return false;
			}
			const renderTo = instance.getRenderTo();
			return main_core.Type.isElementNode(renderTo) && root.contains(renderTo) && checklistClass.getInstanceByNode(renderTo) === instance;
		}
		releaseChecklistCandidate(root, instance) {
			if (!this.isChecklistInstanceAttached(root, instance)) {
				return false;
			}
			this.finishChecklistEditing(instance);
			if (main_core.Type.isFunction(instance.destroy)) {
				instance.destroy();
			}
			return true;
		}
		releaseOwnedChecklist(options = {}) {
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			const adapter = this.checklistAccessibilityAdapter;
			this.checklistRoot = null;
			this.checklistInstance = null;
			this.checklistContext = null;
			if (adapter?.root === root && adapter.instance === instance) {
				adapter.destroy();
				this.checklistAccessibilityAdapter = null;
			}
			if (!this.isChecklistInstanceAttached(root, instance)) {
				return false;
			}
			if (options.finishEditing !== false) {
				this.finishChecklistEditing(instance);
			}
			if (main_core.Type.isFunction(instance.destroy)) {
				instance.destroy();
			}
			return true;
		}
		isExactChecklistOwnership(root, instance) {
			return this.isChecklistCandidateOwned(root, instance);
		}
		createChecklistContext(typeId) {
			if (!main_core.Type.isInteger(typeId) && !main_core.Type.isStringFilled(typeId)) {
				return null;
			}
			return Object.freeze({
				openingGeneration: this.openingGeneration,
				taskId: this.taskId,
				typeId
			});
		}
		isChecklistContextEqual(first, second) {
			return Boolean(first && second) && first.openingGeneration === second.openingGeneration && first.taskId === second.taskId && String(first.typeId) === String(second.typeId);
		}
		isChecklistContextCurrent(context) {
			const activeTypeId = this.getActiveType()?.getId();
			return this.isChecklistContextEqual(context, this.createChecklistContext(activeTypeId));
		}
		finishChecklistEditing(instance) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			if (main_core.Type.isFunction(tree?.disableAllUpdateModes)) {
				tree.disableAllUpdateModes();
			}
		}
		getChecklistFocusDispatcher() {
			if (!this.checklistFocusDispatcher) {
				this.checklistFocusDispatcher = new ChecklistFocusDispatcher({
					getActiveElement: () => this.getActiveElement(),
					isFocusTarget: element => this.isFocusTarget(element),
					getFallbackTarget: () => this.node?.querySelector('.tasks-scrum-dod-types') || null
				});
			}
			return this.checklistFocusDispatcher;
		}
		captureChecklistFocusContext(root, instance) {
			return this.getChecklistFocusDispatcher().captureFocusContext(root, instance);
		}
		getChecklistFocusDescriptor(element, root) {
			return this.getChecklistFocusDispatcher().getFocusDescriptor(element, root);
		}
		restoreChecklistFocus(context, root, instance) {
			this.getChecklistFocusDispatcher().restoreFocus(context, root, instance);
		}
		renderEmpty() {
			const node = main_core.Tag.render`
				<div class="ui-form ui-form-line tasks-scrum-dod-form" data-testid="tasks-scrum-dod-list-empty">
					<div class="ui-form-row">
						<div class="ui-form-label">
							<div class="ui-ctl-label-text">
								${main_core.Loc.getMessage('TASKS_SCRUM_DOD_LABEL_EMPTY')}
							</div>
						</div>
					</div>
				</div>
			`;
			this.node = node;
			const settingsAction = node.querySelector('span');
			if (!settingsAction) {
				return node;
			}
			settingsAction.tabIndex = 0;
			settingsAction.setAttribute('role', 'button');
			settingsAction.setAttribute('data-testid', 'tasks-scrum-dod-list-settings');
			main_core.Event.bind(settingsAction, 'click', event => {
				this.emit('showSettings', {
					close: true,
					initiator: event.currentTarget
				});
			});
			main_core.Event.bind(settingsAction, 'keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					this.emit('showSettings', {
						close: true,
						initiator: event.currentTarget
					});
				}
			});
			return node;
		}
		render() {
			const activeType = this.getActiveType();
			const renderOption = typeData => {
				const active = activeType.getId() === typeData.id;
				return `
				<li class="tasks-scrum-dod-type-option-item">
					<button
						type="button"
						class="tasks-scrum-dod-type-option${active ? ' --active' : ''}"
						data-type-id="${parseInt(typeData.id, 10)}"
						data-testid="tasks-scrum-dod-type-option-${parseInt(typeData.id, 10)}"
						${active ? 'aria-current="true"' : ''}
					>
						${main_core.Text.encode(typeData.name)}
					</button>
				</li>
			`;
			};
			this.node = main_core.Tag.render`
			<div class="ui-form ui-form-line tasks-scrum-dod-form" data-testid="tasks-scrum-dod-list">
				<div class="ui-form-row tasks-scrum-dod-type-row">
					<div class="ui-form-label">
						<label
							class="ui-ctl-label-text"
							id="${this.typeSelectLabelId}"
							for="${this.typeSelectId}"
						>
							${main_core.Loc.getMessage('TASKS_SCRUM_DOD_LABEL_TYPES')}
						</label>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown tasks-scrum-dod-type-disclosure">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<button
								type="button"
								class="ui-ctl-element tasks-scrum-dod-types"
								id="${this.typeSelectId}"
								data-testid="tasks-scrum-dod-type-select"
								aria-expanded="false"
								aria-controls="${this.typeOptionsId}"
								aria-labelledby="${this.typeSelectLabelId} ${this.typeSelectValueId}"
							>
								<span
									class="tasks-scrum-dod-type-value"
									id="${this.typeSelectValueId}"
								>
									${main_core.Text.encode(activeType.getName())}
								</span>
							</button>
							<ul
								class="tasks-scrum-dod-type-options"
								id="${this.typeOptionsId}"
								hidden
							>
								${[...this.typeStorage.getTypes().values()].map(typeData => renderOption(typeData)).join('')}
							</ul>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div
						class="ui-form-content tasks-scrum-dod-checklist"
						data-testid="tasks-scrum-dod-list-checklist"
					></div>
				</div>
			</div>
		`;
			const typeSelector = this.node.querySelector('.tasks-scrum-dod-types');
			const typeOptions = this.node.querySelector('.tasks-scrum-dod-type-options');
			const typeDisclosure = this.node.querySelector('.tasks-scrum-dod-type-disclosure');
			main_core.Event.bind(typeSelector, 'click', () => {
				this.setTypeDisclosureExpanded(typeSelector.getAttribute('aria-expanded') !== 'true');
			});
			main_core.Event.bind(typeOptions, 'click', event => {
				if (!main_core.Type.isElementNode(event.target)) {
					return;
				}
				const option = event.target.closest('.tasks-scrum-dod-type-option');
				if (!main_core.Type.isElementNode(option) || option.disabled || this.checklistSaveRequest) {
					return;
				}
				const type = this.typeStorage.getType(parseInt(option.dataset.typeId, 10));
				this.setTypeDisclosureExpanded(false, true);
				if (!(type instanceof ItemType) || type === this.getActiveType()) {
					return;
				}
				this.typeStorage.setActiveType(type);
				this.syncTypeDisclosureSelection(type);
				this.renderList(typeSelector);
			});
			main_core.Event.bind(typeDisclosure, 'keydown', event => {
				if (event.key !== 'Escape' || typeSelector.getAttribute('aria-expanded') !== 'true') {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.setTypeDisclosureExpanded(false, true);
			});
			main_core.Event.bind(typeDisclosure, 'focusout', event => {
				if (typeSelector.getAttribute('aria-expanded') !== 'true' || !main_core.Type.isElementNode(event.relatedTarget) || typeDisclosure.contains(event.relatedTarget)) {
					return;
				}
				this.setTypeDisclosureExpanded(false);
			});
			return this.node;
		}
		setTypeDisclosureExpanded(expanded, restoreFocus = false) {
			const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
			const typeOptions = this.node?.querySelector('.tasks-scrum-dod-type-options');
			if (!main_core.Type.isElementNode(typeSelector) || !main_core.Type.isElementNode(typeOptions)) {
				return;
			}
			typeSelector.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			typeOptions.hidden = !expanded;
			if (expanded) {
				this.bindTypeDisclosureOutsideClose();
			} else {
				this.unbindTypeDisclosureOutsideClose();
			}
			if (!expanded && restoreFocus && !typeSelector.disabled) {
				typeSelector.focus();
			}
		}
		bindTypeDisclosureOutsideClose() {
			const ownerDocument = this.node?.ownerDocument;
			if (!ownerDocument || this.typeDisclosureOutsideClose?.ownerDocument === ownerDocument) {
				return;
			}
			this.unbindTypeDisclosureOutsideClose();
			const handler = event => this.closeTypeDisclosureOnOutsideTarget(event.target);
			this.typeDisclosureOutsideClose = {
				ownerDocument,
				handler
			};
			main_core.Event.bind(ownerDocument, 'pointerdown', handler);
			main_core.Event.bind(ownerDocument, 'click', handler);
		}
		unbindTypeDisclosureOutsideClose() {
			const outsideClose = this.typeDisclosureOutsideClose;
			if (!outsideClose) {
				return;
			}
			this.typeDisclosureOutsideClose = null;
			main_core.Event.unbind(outsideClose.ownerDocument, 'pointerdown', outsideClose.handler);
			main_core.Event.unbind(outsideClose.ownerDocument, 'click', outsideClose.handler);
		}
		closeTypeDisclosureOnOutsideTarget(target) {
			const typeDisclosure = this.node?.querySelector('.tasks-scrum-dod-type-disclosure');
			if (!main_core.Type.isElementNode(typeDisclosure)) {
				this.unbindTypeDisclosureOutsideClose();
				return;
			}
			if (main_core.Type.isElementNode(target) && typeDisclosure.contains(target)) {
				return;
			}
			const holdsFocus = typeDisclosure.contains(this.getActiveElement());
			this.setTypeDisclosureExpanded(false);
			if (holdsFocus) {
				setTimeout(() => this.restoreTypeDisclosureFocusIfLost(), 0);
			}
		}
		restoreTypeDisclosureFocusIfLost() {
			const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
			if (this.isFocusTarget(this.getActiveElement()) || !this.isFocusTarget(typeSelector)) {
				return;
			}
			typeSelector.focus();
		}
		syncTypeDisclosureSelection(activeType) {
			const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
			if (!main_core.Type.isElementNode(typeSelector)) {
				return;
			}
			const typeValue = typeSelector.querySelector('.tasks-scrum-dod-type-value');
			if (main_core.Type.isElementNode(typeValue)) {
				typeValue.textContent = activeType.getName();
			}
			this.node.querySelectorAll('.tasks-scrum-dod-type-option').forEach(option => {
				const active = option.dataset.typeId === String(activeType.getId());
				option.classList.toggle('--active', active);
				if (active) {
					option.setAttribute('aria-current', 'true');
				} else {
					option.removeAttribute('aria-current');
				}
			});
		}
		save(initiator) {
			const activeType = this.getActiveType();
			if (!(activeType instanceof ItemType) || this.checklistSaveRequest) {
				return Promise.resolve('stale');
			}
			const saveState = this.createChecklistSaveState(activeType, initiator);
			if (!saveState) {
				return Promise.resolve('stale');
			}
			return Promise.resolve().then(() => this.requestSender.saveList({
				typeId: saveState.context.typeId,
				taskId: this.taskId,
				groupId: this.groupId,
				items: saveState.items
			})).then(() => {
				if (!this.isChecklistSaveStateCurrent(saveState)) {
					this.finishChecklistSaveRequest(saveState);
					return 'stale';
				}
				this.finishChecklistSaveRequest(saveState);
				this.liveAnnouncer?.announce(main_core.Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_SAVED_ANNOUNCEMENT') || '', 'polite');
				if (this.isSkipNotifications()) {
					return this.solve(saveState.allToggled);
				} else {
					if (this.isListRequired(activeType)) {
						if (saveState.allToggled) {
							return 'resolve';
						} else {
							this.showInfoPopup(initiator);
							return 'wait';
						}
					} else {
						if (saveState.allToggled) {
							return 'resolve';
						} else {
							this.showConfirmPopup(initiator);
							return 'wait';
						}
					}
				}
			}).catch(response => {
				if (this.isChecklistSaveStateCurrent(saveState)) {
					this.finishChecklistSaveRequest(saveState);
					this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions(initiator));
				} else {
					this.finishChecklistSaveRequest(saveState);
				}
				return 'stale';
			});
		}
		isSkipNotifications() {
			return this.skipNotifications;
		}
		isEmpty() {
			return this.empty;
		}
		getActiveType() {
			return this.typeStorage.getActiveType();
		}
		isListRequired(type) {
			return type.isDodRequired();
		}
		solve(allToggled = this.isAllToggled()) {
			if (this.isListRequired(this.getActiveType())) {
				if (allToggled) {
					return 'resolve';
				} else {
					return 'reject';
				}
			} else {
				return 'resolve';
			}
		}
		getListItems(instance = this.checklistInstance) {
			const tree = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			const items = main_core.Type.isFunction(tree?.getRequestData) ? tree.getRequestData() : null;
			return main_core.Type.isArray(items) ? items : null;
		}
		isAllToggled(instance = this.checklistInstance) {
			const treeStructure = main_core.Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
			if (!main_core.Type.isFunction(treeStructure?.getDescendants)) {
				return false;
			}
			let isAllToggled = true;
			treeStructure.getDescendants().forEach(checkList => {
				if (checkList.countTotalCount() > 0 && !checkList.checkIsComplete()) {
					isAllToggled = false;
				}
			});
			return isAllToggled;
		}
		createChecklistSaveState(activeType, initiator) {
			const context = this.createChecklistContext(activeType.getId());
			if (!this.isOwnedChecklistQualifiedForSave(context)) {
				return null;
			}
			if (this.checklistLoadingHost || this.checklistReadiness) {
				this.invalidateChecklistLoading();
				return null;
			}
			this.invalidateChecklistLoading();
			if (!this.isOwnedChecklistReadyForSave(context)) {
				return null;
			}
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			this.finishChecklistEditing(instance);
			const requestItems = this.getListItems(instance);
			if (!main_core.Type.isArray(requestItems)) {
				return null;
			}
			const items = this.createImmutableChecklistSnapshot(requestItems);
			const allToggled = this.isAllToggled(instance);
			const saveState = {
				generation: ++this.checklistSaveGeneration,
				openingGeneration: this.openingGeneration,
				context,
				root,
				instance,
				adapter: this.checklistAccessibilityAdapter,
				items,
				allToggled,
				lock: null
			};
			this.checklistSaveRequest = saveState;
			this.lockChecklistSaveState(saveState, initiator);
			return saveState;
		}
		isOwnedChecklistReadyForSave(context) {
			return !this.checklistLoadingHost && !this.checklistReadiness && this.isOwnedChecklistQualifiedForSave(context);
		}
		isOwnedChecklistQualifiedForSave(context) {
			const root = this.checklistRoot;
			const instance = this.checklistInstance;
			const adapter = this.checklistAccessibilityAdapter;
			return main_core.Type.isElementNode(this.node) && main_core.Type.isElementNode(root) && this.node.contains(root) && Boolean(instance) && adapter?.root === root && adapter.instance === instance && this.isChecklistContextEqual(this.checklistContext, context) && this.isChecklistContextCurrent(context) && this.isChecklistOwnershipForSave(root, instance);
		}
		isChecklistSaveStateCurrent(saveState) {
			return this.checklistSaveRequest === saveState && saveState.generation === this.checklistSaveGeneration && saveState.openingGeneration === this.openingGeneration && this.checklistRoot === saveState.root && this.checklistInstance === saveState.instance && this.checklistAccessibilityAdapter === saveState.adapter && this.isOwnedChecklistReadyForSave(saveState.context);
		}
		lockChecklistSaveState(saveState, initiator) {
			const typeControl = this.node?.querySelector('.tasks-scrum-dod-types');
			const typeOptions = [...(this.node?.querySelectorAll('.tasks-scrum-dod-type-option') || [])].map(option => ({
				option,
				disabled: Boolean(option.disabled)
			}));
			const initiatorKeptFocusable = main_core.Type.isElementNode(initiator) && 'disabled' in initiator && this.isFocusedControl(initiator);
			saveState.lock = {
				rootHadInert: saveState.root.hasAttribute('inert'),
				typeControl,
				typeControlDisabled: Boolean(typeControl?.disabled),
				typeOptions,
				initiator,
				initiatorDisabled: Boolean(initiator?.disabled),
				initiatorKeptFocusable
			};
			this.setTypeDisclosureExpanded(false);
			saveState.root.setAttribute('inert', '');
			if (typeControl) {
				typeControl.disabled = true;
			}
			typeOptions.forEach(({
				option
			}) => {
				option.disabled = true;
			});
			if (initiatorKeptFocusable) {
				initiator.setAttribute('aria-disabled', 'true');
			} else if (main_core.Type.isElementNode(initiator) && 'disabled' in initiator) {
				initiator.disabled = true;
			}
		}
		unlockChecklistSaveState(saveState) {
			const lock = saveState.lock;
			if (!lock) {
				return;
			}
			if (this.checklistRoot === saveState.root && this.checklistInstance === saveState.instance && this.isChecklistContextEqual(this.checklistContext, saveState.context) && !lock.rootHadInert) {
				saveState.root.removeAttribute('inert');
			}
			if (main_core.Type.isElementNode(lock.typeControl) && lock.typeControl === this.node?.querySelector('.tasks-scrum-dod-types')) {
				lock.typeControl.disabled = lock.typeControlDisabled;
			}
			lock.typeOptions.forEach(({
				option,
				disabled
			}) => {
				if (main_core.Type.isElementNode(option) && this.node?.contains(option)) {
					option.disabled = disabled;
				}
			});
			if (main_core.Type.isElementNode(lock.initiator) && 'disabled' in lock.initiator) {
				if (lock.initiatorKeptFocusable) {
					lock.initiator.removeAttribute('aria-disabled');
				}
				lock.initiator.disabled = lock.initiatorDisabled;
			}
			saveState.lock = null;
		}
		finishChecklistSaveRequest(saveState) {
			if (this.checklistSaveRequest !== saveState) {
				return false;
			}
			this.checklistSaveRequest = null;
			this.unlockChecklistSaveState(saveState);
			return true;
		}
		invalidateChecklistSave() {
			this.checklistSaveGeneration++;
			const saveState = this.checklistSaveRequest;
			this.checklistSaveRequest = null;
			if (saveState) {
				this.unlockChecklistSaveState(saveState);
			}
		}
		createImmutableChecklistSnapshot(value) {
			if (main_core.Type.isArray(value)) {
				return Object.freeze(value.map(item => this.createImmutableChecklistSnapshot(item)));
			}
			if (main_core.Type.isPlainObject(value)) {
				const snapshot = {};
				Object.keys(value).forEach(key => {
					snapshot[key] = this.createImmutableChecklistSnapshot(value[key]);
				});
				return Object.freeze(snapshot);
			}
			return value;
		}
		showInfoPopup(initiator) {
			const title = main_core.Loc.getMessage('TASKS_SCRUM_DOD_INFO_POPUP_TITLE');
			let messageBox = null;
			messageBox = new ui_dialogs_messagebox.MessageBox({
				title,
				message: main_core.Loc.getMessage('TASKS_SCRUM_DOD_INFO_TEXT'),
				modal: true,
				popupOptions: this.getPopupOptions(initiator, title, () => messageBox.getPopupWindow().getPopupContainer()),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK
			});
			messageBox.show();
		}
		showConfirmPopup(initiator) {
			const title = main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_POPUP_TITLE');
			let messageBox = null;
			messageBox = new ui_dialogs_messagebox.MessageBox({
				title,
				popupOptions: this.getPopupOptions(initiator, title, () => messageBox.getPopupWindow().getPopupContainer()),
				message: main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_TEXT_COMPLETE'),
				modal: true,
				buttons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_COMPLETE_BUTTON_TEXT'),
					color: ui_buttons.Button.Color.SUCCESS,
					events: {
						click: () => {
							this.settleOutcome('resolve');
							messageBox.close();
							this.closeSidePanel();
						}
					}
				}), new ui_buttons.Button({
					text: main_core.Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_SAVE_BUTTON_TEXT'),
					color: ui_buttons.Button.Color.LINK,
					events: {
						click: () => {
							this.settleOutcome('reject');
							messageBox.close();
							this.closeSidePanel();
						}
					}
				})]
			});
			messageBox.show();
		}
		getInitialFocusTarget() {
			if (!main_core.Type.isElementNode(this.node)) {
				return null;
			}
			return this.isEmpty() ? this.node.querySelector('[role="button"]') : this.node.querySelector('.tasks-scrum-dod-types');
		}
		getAlertOptions(initiator) {
			return {
				initiator,
				fallbackInitiator: this.fallbackInitiator,
				targetContainer: this.getTargetContainer()
			};
		}
		getPopupOptions(initiator, ariaLabel, getSurface) {
			const initiators = [initiator, this.externalInitiator, this.fallbackInitiator];
			const targetContainer = this.getTargetContainer();
			return {
				...getMessageBoxPopupSize(targetContainer),
				closeByEsc: true,
				bindElement: this.getFirstFocusTarget(initiators),
				ariaLabel,
				targetContainer,
				focusTrap: {
					restoreFocus: () => this.getRestoreFocusTarget(getSurface(), initiators)
				}
			};
		}
		getTargetContainer() {
			return this.slider ? this.slider.getContainer() : document.body;
		}
		getActiveElement() {
			const activeElement = document.activeElement;
			return main_core.Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
		}
		getFirstFocusTarget(initiators) {
			return initiators.find(initiator => this.isFocusTarget(initiator)) || null;
		}
		getRestoreFocusTarget(surface, initiators) {
			const activeElement = this.getActiveElement();
			if (this.isFocusTarget(activeElement) && main_core.Type.isElementNode(surface) && !surface.contains(activeElement)) {
				main_core.Event.bindOnce(activeElement, ui_a11y.RESTORE_FOCUS_EVENT, event => event.preventDefault());
				return activeElement;
			}
			return this.getFirstFocusTarget(initiators);
		}
		isFocusTarget(element) {
			return main_core.Type.isElementNode(element) && ui_a11y.InteractivityChecker.isFocusable(element);
		}
		isFocusedControl(element) {
			return main_core.Type.isElementNode(element) && element.ownerDocument?.activeElement === element;
		}
		showLoader(container) {
			const listPosition = main_core.Dom.getPosition(container);
			const loader = new main_loader.Loader({
				target: container,
				size: 60,
				mode: 'inline',
				color: 'rgba(82, 92, 105, 0.9)',
				offset: {
					left: `${listPosition.width / 2 - 30}px`
				}
			});
			loader.show();
			return loader;
		}
	}

	const PENDING_REMOVAL_SELECTOR = '[data-checklist-pending-removal]';
	let checklistRenderQueue = Promise.resolve();
	class Dod extends main_core_events.EventEmitter {
		constructor(params) {
			super(params);
			this.setEventNamespace('BX.Tasks.Scrum.Dod');
			this.view = params.view;
			this.groupId = parseInt(params.groupId, 10);
			this.taskId = parseInt(params.taskId, 10);
			this.skipErrorAlert = params.skipErrorAlert === true;
			this.initiator = params.initiator;

			// eslint-disable-next-line unicorn/no-abusive-eslint-disable
			this.sidePanelManager = BX.SidePanel.Instance;
			/* eslint-enable */

			this.requestSender = new RequestSender({
				initiator: this.initiator
			});
			this.settings = null;
			this.settingsExtensionPromise = null;
			this.settingsOpenRequest = null;
			this.settingsOpenGeneration = 0;
			this.list = new List({
				requestSender: this.requestSender,
				groupId: this.groupId,
				taskId: this.taskId,
				skipNotifications: params.skipNotifications,
				initiator: this.initiator,
				resolveChecklistInstance: this.resolveChecklistInstance.bind(this),
				scheduleChecklistRender: this.scheduleChecklistRender.bind(this)
			});
			this.list.subscribe('resolve', () => {
				this.emit('resolve');
			});
			this.list.subscribe('reject', () => {
				this.emit('reject');
			});
			this.list.subscribe('showSettings', baseEvent => {
				const data = baseEvent.getData();
				const close = main_core.Type.isPlainObject(data) ? data.close : data;
				const initiator = main_core.Type.isPlainObject(data) ? data.initiator : null;
				if (close) {
					this.sidePanelManager.close(false, () => this.showSettings(initiator));
				} else {
					this.showSettings(initiator);
				}
			});
		}
		isNecessary() {
			return this.requestSender.isNecessary({
				groupId: this.groupId,
				taskId: this.taskId
			}).then(response => {
				return response.data;
			}).catch(response => {
				if (!this.skipErrorAlert) {
					this.requestSender.showErrorAlert(response);
				}
				throw response;
			});
		}
		show() {
			// eslint-disable-next-line default-case
			switch (this.view) {
				case 'settings':
					this.showSettings();
					break;
				case 'list':
					this.showList();
					break;
			}
		}
		showSettings(initiator) {
			const request = Object.freeze({
				directInitiator: initiator,
				fallbackInitiator: this.getFallbackInitiator(),
				generation: (this.settingsOpenGeneration || 0) + 1
			});
			this.settingsOpenGeneration = request.generation;
			this.settingsOpenRequest = request;
			if (this.settings) {
				this.settingsOpenRequest = null;
				return this.settings.show(request.directInitiator, request.fallbackInitiator);
			}
			this.loadSettings().then(result => {
				if (!this.isSettingsOpenRequestCurrent(request)) {
					return;
				}
				this.settingsOpenRequest = null;
				if (!result.settings || result.settings !== this.settings) {
					this.reportSettingsLoadFailure(request, result.error);
					return;
				}
				try {
					result.settings.show(request.directInitiator, request.fallbackInitiator);
				} catch (error) {
					this.reportSettingsLoadFailure(request, error);
				}
			});
			return true;
		}
		showList(initiator) {
			this.settingsOpenGeneration = (this.settingsOpenGeneration || 0) + 1;
			this.settingsOpenRequest = null;
			this.list.show(initiator, this.getFallbackInitiator());
		}
		loadSettings() {
			if (this.settings) {
				return Promise.resolve({
					settings: this.settings,
					error: null
				});
			}
			if (!this.settingsExtensionPromise) {
				this.settingsExtensionPromise = Promise.resolve().then(() => main_core.Runtime.loadExtension('tasks.scrum.dod.settings')).then(exports => this.createSettingsLoadResult(exports?.Settings), error => ({
					settings: null,
					error
				}));
			}
			return this.settingsExtensionPromise;
		}
		createSettingsLoadResult(SettingsClass) {
			if (typeof SettingsClass !== 'function') {
				return {
					settings: null,
					error: new TypeError('Invalid tasks.scrum.dod.settings export')
				};
			}
			try {
				const settings = new SettingsClass({
					requestSender: this.requestSender,
					groupId: this.groupId,
					taskId: this.taskId,
					initiator: this.initiator,
					resolveChecklistInstance: this.resolveChecklistInstance.bind(this),
					scheduleChecklistRender: this.scheduleChecklistRender.bind(this)
				});
				if (typeof settings?.show !== 'function') {
					settings?.destroy?.();
					return {
						settings: null,
						error: new TypeError('Invalid Settings instance')
					};
				}
				this.settings = settings;
				return {
					settings,
					error: null
				};
			} catch (error) {
				return {
					settings: null,
					error
				};
			}
		}
		isSettingsOpenRequestCurrent(request) {
			return this.settingsOpenRequest === request && this.settingsOpenGeneration === request.generation;
		}
		reportSettingsLoadFailure(request, error) {
			this.restoreSettingsLoadFocus(request);
			if (!this.skipErrorAlert) {
				this.requestSender.showErrorAlert(this.normalizeSettingsLoadError(error), undefined, {
					initiator: request.directInitiator,
					fallbackInitiator: request.fallbackInitiator,
					targetContainer: document.body
				});
			}
		}
		restoreSettingsLoadFocus(request) {
			const activeElement = document.activeElement;
			if (this.requestSender.isFocusTarget(activeElement) && activeElement !== document.body && activeElement !== document.documentElement) {
				return;
			}
			const target = this.requestSender.getFirstFocusTarget([request.directInitiator, request.fallbackInitiator, this.initiator]);
			target?.focus({
				preventScroll: true
			});
		}
		normalizeSettingsLoadError(error) {
			if (main_core.Type.isPlainObject(error) && main_core.Type.isArray(error.errors)) {
				return error;
			}
			return {
				errors: [{
					message: main_core.Loc.getMessage('TSD_ERROR_POPUP_TITLE') || ''
				}]
			};
		}
		getFallbackInitiator() {
			const activeElement = document.activeElement;
			return main_core.Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
		}
		scheduleChecklistRender(render) {
			const result = checklistRenderQueue.then(render, render);
			checklistRenderQueue = result.then(() => {}, () => {});
			return result;
		}
		resolveChecklistInstance(root, expectedEntityType, options = {}) {
			const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
			if (!main_core.Type.isElementNode(root) || !checklistClass || !main_core.Type.isFunction(checklistClass.getInstanceByNode)) {
				return null;
			}
			const renderTargets = [...root.querySelectorAll('[id^="checklistArea_"]')];
			if (renderTargets.length !== 1) {
				return null;
			}
			const renderTo = renderTargets[0];
			const instance = checklistClass.getInstanceByNode(renderTo);
			if (!instance || !main_core.Type.isFunction(instance.getInstanceId) || !main_core.Type.isFunction(instance.getRenderTo) || !main_core.Type.isFunction(instance.getTreeStructure) || !main_core.Type.isFunction(instance.destroy)) {
				return null;
			}
			const instanceId = instance.getInstanceId();
			const ownedRenderTo = instance.getRenderTo();
			const suffix = String(instance.suffixDomId || '');
			const safeSuffix = suffix.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
			const instanceIdPrefix = `tasks-checklist-${safeSuffix || 'instance'}-`;
			const tree = instance.getTreeStructure();
			if (!main_core.Type.isStringFilled(instanceId) || !main_core.Type.isStringFilled(suffix) || !instanceId.startsWith(instanceIdPrefix) || !/^\d+$/.test(instanceId.slice(instanceIdPrefix.length)) || ownedRenderTo !== renderTo || ownedRenderTo === root || !root.contains(ownedRenderTo) || checklistClass.getInstanceByNode(ownedRenderTo) !== instance || renderTo.id !== `checklistArea_${suffix}` || instance.optionManager?.entityType !== expectedEntityType || !tree || !main_core.Type.isFunction(tree.findChild)) {
				return null;
			}
			const containers = renderTo.querySelectorAll('.tasks-checklist-wrapper, .tasks-checklist-item');
			const nodesById = main_core.Type.isFunction(tree.getNodesById) ? tree.getNodesById() : null;
			const ignorePendingRemoval = options.ignorePendingRemoval === true;
			for (const container of containers) {
				if (!main_core.Type.isStringFilled(container.id)) {
					return null;
				}
				const node = nodesById ? nodesById.get(container.id) || null : tree.findChild(container.id);
				if (!node || !main_core.Type.isFunction(node.getContainer) || node.getContainer() !== container) {
					if (ignorePendingRemoval && container.closest(PENDING_REMOVAL_SELECTOR)) {
						continue;
					}
					return null;
				}
			}
			return instance;
		}
	}

	exports.ChecklistAccessibilityAdapter = ChecklistAccessibilityAdapter;
	exports.ChecklistFocusDispatcher = ChecklistFocusDispatcher;
	exports.Dod = Dod;
	exports.ItemType = ItemType;
	exports.RequestSender = RequestSender;
	exports.TypeStorage = TypeStorage;
	exports.getMessageBoxPopupSize = getMessageBoxPopupSize;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX.UI.Accessibility, BX.UI.Dialogs, BX, BX.UI, BX.UI.SidePanel);
//# sourceMappingURL=dod.bundle.js.map
