/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_designTokens, ui_iconSet_outline, main_core, main_core_events, ui_a11y, ui_iconSet_api_core) {
	'use strict';

	class TreeItem {
		static generateUniqueNodeId() {
			return Math.random().toString(36).substr(2, 9);
		}
		constructor() {
			this.setNodeId(TreeItem.generateUniqueNodeId());
			this.setParent(null);
		}
		getRootNode() {
			let parent = this;
			while (parent.getParent() !== null) {
				parent = parent.getParent();
			}
			return parent;
		}
		getNodeId() {
			return this.nodeId;
		}
		setNodeId(nodeId) {
			this.nodeId = nodeId;
		}
		getParent() {
			return this.parent;
		}
		setParent(parent) {
			this.parent = parent;
		}
	}

	class CompositeTreeItem extends TreeItem {
		constructor() {
			super();
			this.descendants = [];
		}
		add(item, position = null) {
			item.setParent(this);
			if (position === null) {
				this.descendants.push(item);
			} else {
				this.descendants.splice(position, 0, item);
			}
		}
		addAfter(item, after) {
			const index = this.descendants.findIndex(descendant => descendant === after);
			if (index !== -1) {
				this.add(item, index + 1);
			}
		}
		addBefore(item, before) {
			const index = this.descendants.findIndex(descendant => descendant === before);
			if (index !== -1) {
				this.add(item, index);
			}
		}
		remove(item) {
			const index = this.descendants.findIndex(descendant => descendant === item);
			if (index !== -1) {
				this.descendants.splice(index, 1);
			}
		}
		getDescendants() {
			return this.descendants;
		}
		getDescendantsCount() {
			return this.descendants.length;
		}
		getFirstDescendant() {
			if (this.descendants.length > 0) {
				return this.descendants[0];
			}
			return false;
		}
		getLastDescendant() {
			if (this.descendants.length > 0) {
				return this.descendants[this.descendants.length - 1];
			}
			return false;
		}
		isFirstDescendant() {
			return this === this.getParent().getFirstDescendant();
		}
		isLastDescendant() {
			return this === this.getParent().getLastDescendant();
		}
		getLeftSibling() {
			if (this.isFirstDescendant()) {
				return null;
			}
			const parentDescendants = this.getParent().getDescendants();
			const index = parentDescendants.findIndex(descendant => descendant === this);
			if (index !== -1) {
				return parentDescendants[index - 1];
			}
			return null;
		}
		getRightSibling() {
			if (this.isLastDescendant()) {
				return null;
			}
			const parentDescendants = this.getParent().getDescendants();
			const index = parentDescendants.findIndex(descendant => descendant === this);
			if (index !== -1) {
				return parentDescendants[index + 1];
			}
			return null;
		}
		getLeftSiblingThrough() {
			if (this === this.getRootNode()) {
				return null;
			}
			if (this.isFirstDescendant()) {
				return this.getParent();
			}
			let leftSiblingThrough = this.getLeftSibling();
			while (leftSiblingThrough && leftSiblingThrough.getDescendantsCount() > 0) {
				leftSiblingThrough = leftSiblingThrough.getLastDescendant();
			}
			return leftSiblingThrough;
		}
		getRightSiblingThrough() {
			if (this.getDescendantsCount() > 0) {
				return this.getFirstDescendant();
			}
			if (!this.isLastDescendant()) {
				return this.getRightSibling();
			}
			let parent = this;
			while (parent.getParent() !== null && parent.isLastDescendant()) {
				parent = parent.getParent();
			}
			if (parent !== this.getRootNode()) {
				return parent.getRightSibling();
			}
			return null;
		}
		findChild(nodeId) {
			if (!nodeId) {
				return null;
			}
			return this.findChildByKey(nodeId.toString());
		}
		findChildByKey(key) {
			if (this.getNodeId().toString() === key) {
				return this;
			}
			let found = null;
			this.descendants.forEach(descendant => {
				if (found === null) {
					found = descendant.findChildByKey(key);
				}
			});
			return found;
		}
		getNodesById(nodes = new Map()) {
			const key = this.getNodeId().toString();
			if (!nodes.has(key)) {
				nodes.set(key, this);
			}
			this.descendants.forEach(descendant => descendant.getNodesById(nodes));
			return nodes;
		}
		countTreeSize() {
			let size = this.getDescendantsCount();
			this.descendants.forEach(descendant => {
				size += descendant.countTreeSize();
			});
			return size;
		}
		getTreeSize() {
			return this.getRootNode().countTreeSize() + 1;
		}
	}

	class CheckListEditorPanel {
		constructor() {
			this.instance = null;
			this.portal = null;
			this.toolbar = null;
			this.focusZone = null;
			this.toolbarTabOrderObserver = null;
			this.focusBridge = null;
			this.focusScope = null;
			this.context = null;
			this.lastAction = null;
			this.overlays = new Map();
			this.registeredNodes = new Set();
			this.scrollTargets = [];
			this.ownerWindow = null;
			this.resizeObserver = null;
			this.zIndexComponent = null;
			this.contextGeneration = 0;
			this.focusRestoreTimer = null;
			this.viewportFrame = null;
			this.viewportFrameWindow = null;
			this.positionedPortal = null;
			this.appliedPosition = null;
			this.destroyed = false;
			this.onFocusIn = this.onFocusIn.bind(this);
			this.onFocusOut = this.onFocusOut.bind(this);
			this.onToolbarTabOrderMutation = this.onToolbarTabOrderMutation.bind(this);
			this.onFocusBridge = this.onFocusBridge.bind(this);
			this.onToolbarKeyDown = this.onToolbarKeyDown.bind(this);
			this.onViewportChange = this.onViewportChange.bind(this);
		}
		mount(instance, ownerNode, anchorNode, anchorElement, mode = 'item') {
			const context = this.resolveContext(instance, ownerNode, anchorNode, anchorElement, mode);
			if (!context || this.destroyed || this.instance && this.instance !== instance) {
				return false;
			}
			this.cancelFocusRestore();
			this.stopPositionTracking();
			this.stopToolbarTabOrderTracking();
			this.removeFocusBridge();
			this.invalidateContext();
			const activeElement = context.ownerDocument.activeElement;
			const focusWasOwned = this.contains(activeElement);
			const activeAction = this.getActionFromElement(activeElement) || this.lastAction;
			if (!this.isSameContext(context)) {
				this.closeOverlays();
			}
			this.instance = instance;
			this.context = context;
			this.ensurePortal();
			const toolbar = ownerNode.getPanelBodyLayout();
			const actions = this.getActionElements(toolbar);
			const position = main_core.Dom.getPosition(anchorElement);
			if (!toolbar || toolbar.ownerDocument !== context.ownerDocument || actions.length === 0 || this.isEmptyPosition(position)) {
				this.hide('unavailable');
				return false;
			}
			this.applyContextAttributes(this.portal);
			this.positionPortal(position);
			main_core.Dom.show(this.portal);
			this.registerPortalLayer();
			this.renderToolbar(toolbar, activeAction);
			this.createFocusBridge();
			this.startPositionTracking();
			if (focusWasOwned && !this.focusAction(activeAction) && this.lastAction) {
				this.focusAction(this.lastAction);
			}
			return true;
		}
		refresh() {
			if (!this.context) {
				return false;
			}
			const {
				instance,
				ownerNode,
				anchorNode,
				anchorElement,
				mode
			} = this.context;
			return this.mount(instance, ownerNode, anchorNode, anchorElement, mode);
		}
		hide(reason = 'manual') {
			this.cancelFocusRestore();
			this.stopPositionTracking();
			this.stopToolbarTabOrderTracking();
			this.removeFocusBridge();
			this.invalidateContext();
			if (!this.portal) {
				return;
			}
			const activeElement = ui_a11y.FocusNavigator.getActiveElement(this.portal);
			const focusWasOwned = this.contains(activeElement);
			this.closeOverlays();
			this.unregisterPortalLayer();
			this.portal.removeAttribute('data-a11y-ignore-inert');
			main_core.Dom.hide(this.portal);
			this.portal.setAttribute('data-checklist-panel-hide-reason', reason);
			if (focusWasOwned) {
				this.scheduleFocusRestore(this.contextGeneration);
			}
		}
		destroy() {
			if (this.destroyed) {
				return;
			}
			this.cancelFocusRestore();
			this.stopPositionTracking();
			this.removeFocusBridge();
			this.invalidateContext();
			this.destroyed = true;
			this.closeOverlays();
			this.unregisterPortalLayer();
			this.overlays.forEach((element, overlay) => {
				if (typeof overlay.destroy === 'function') {
					overlay.destroy();
				}
				this.unregisterNode(element);
			});
			this.overlays.clear();
			this.deactivateFocusZone();
			if (this.portal) {
				main_core.Event.unbind(this.portal, 'focusin', this.onFocusIn);
				main_core.Event.unbind(this.portal, 'focusout', this.onFocusOut);
				this.unregisterNode(this.portal);
				main_core.Dom.remove(this.portal);
			}
			this.registeredNodes.forEach(node => this.unregisterNode(node));
			this.instance = null;
			this.portal = null;
			this.toolbar = null;
			this.context = null;
			this.lastAction = null;
			this.focusScope = null;
			this.positionedPortal = null;
			this.appliedPosition = null;
		}
		ownOverlay(overlay, element = null) {
			if (!overlay || this.destroyed) {
				return overlay;
			}
			const overlayElement = element || this.resolveOverlayElement(overlay);
			if (overlayElement && overlayElement.ownerDocument !== this.context?.ownerDocument) {
				return overlay;
			}
			this.overlays.set(overlay, overlayElement);
			if (overlayElement) {
				this.applyContextAttributes(overlayElement);
				this.registerNode(overlayElement);
			}
			return overlay;
		}
		releaseOverlay(overlay) {
			if (!this.overlays.has(overlay)) {
				return;
			}
			this.unregisterNode(this.overlays.get(overlay));
			this.overlays.get(overlay)?.removeAttribute('data-a11y-ignore-inert');
			this.overlays.delete(overlay);
		}
		contains(element) {
			if (!element) {
				return false;
			}
			if (this.portal && (this.portal === element || this.portal.contains(element))) {
				return true;
			}
			let found = false;
			this.overlays.forEach((storedElement, overlay) => {
				if (found) {
					return;
				}
				const overlayElement = this.getOwnedOverlayElement(overlay, storedElement);
				if (overlayElement && (overlayElement === element || overlayElement.contains(element))) {
					found = true;
				}
			});
			return found;
		}
		focusAction(action) {
			const actionElement = this.getActionElements(this.toolbar).find(element => {
				return element.getAttribute('data-checklist-panel-action') === action && !element.disabled;
			});
			if (!actionElement) {
				return false;
			}
			actionElement.focus();
			this.lastAction = action;
			return true;
		}
		getPortal() {
			return this.portal;
		}
		getContext() {
			return this.context ? {
				...this.context
			} : null;
		}
		captureAsyncContext(targetNode) {
			if (!this.isContextTargetAvailable(targetNode)) {
				return null;
			}
			return {
				generation: this.contextGeneration,
				context: this.context,
				toolbar: this.toolbar
			};
		}
		isAsyncContextCurrent(asyncContext, targetNode) {
			return Boolean(asyncContext && asyncContext.generation === this.contextGeneration && asyncContext.context === this.context && asyncContext.toolbar === this.toolbar && this.isContextTargetAvailable(targetNode));
		}
		getOverlayId(suffix) {
			const instanceId = this.context ? this.context.instanceId : 'detached';
			const ownerNodeId = this.context ? this.context.ownerNodeId : 'none';
			const safePart = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '-');
			return `tasks-checklist-${safePart(instanceId)}-${safePart(ownerNodeId)}-${safePart(suffix)}`;
		}
		resolveContext(instance, ownerNode, anchorNode, anchorElement, mode) {
			if (!instance || typeof instance.getTreeStructure !== 'function' || typeof instance.registerOwnedNode !== 'function' || typeof instance.unregisterOwnedNode !== 'function' || !ownerNode || typeof ownerNode.getPanelBodyLayout !== 'function' || !anchorNode || !anchorElement) {
				return null;
			}
			const tree = instance.getTreeStructure();
			const renderTo = typeof instance.getRenderTo === 'function' ? instance.getRenderTo() : instance.renderTo;
			const instanceId = typeof instance.getInstanceId === 'function' ? instance.getInstanceId() : instance.instanceId;
			const ownerDocument = renderTo ? renderTo.ownerDocument : null;
			const anchorContainer = typeof anchorNode.getContainer === 'function' ? anchorNode.getContainer() : null;
			if (!tree || !renderTo || !ownerDocument?.body || instanceId === null || typeof instanceId === 'undefined' || anchorElement.ownerDocument !== ownerDocument || !renderTo.contains(anchorElement) || !anchorContainer || anchorContainer !== anchorElement && !anchorContainer.contains(anchorElement) || !this.isTreeNode(tree, ownerNode) || !this.isTreeNode(tree, anchorNode)) {
				return null;
			}
			const normalizedMode = ['checklist', 'group', 'item'].includes(mode) ? mode : 'item';
			if (normalizedMode === 'group' && (ownerNode !== tree || String(ownerNode.getNodeId()) !== '0' || anchorNode === tree || !anchorNode.fields?.getIsSelected?.()) || normalizedMode !== 'group' && ownerNode !== anchorNode) {
				return null;
			}
			return {
				instance,
				instanceId: String(instanceId),
				ownerNode,
				ownerNodeId: String(ownerNode.getNodeId()),
				anchorNode,
				anchorNodeId: String(anchorNode.getNodeId()),
				anchorElement,
				mode: normalizedMode,
				ownerDocument,
				renderTo
			};
		}
		isTreeNode(tree, node) {
			if (node === tree) {
				return true;
			}
			return typeof node.getRootNode === 'function' && node.getRootNode() === tree && tree.findChild(node.getNodeId()) === node;
		}
		isSameContext(context) {
			return this.context && this.context.instance === context.instance && this.context.ownerNode === context.ownerNode && this.context.anchorNode === context.anchorNode && this.context.anchorElement === context.anchorElement && this.context.mode === context.mode;
		}
		ensurePortal() {
			const {
				ownerDocument
			} = this.context;
			if (!this.portal) {
				this.portal = ownerDocument.createElement('div');
				this.portal.className = 'tasks-checklist-item-editor-panel-container';
				main_core.Event.bind(this.portal, 'focusin', this.onFocusIn);
				main_core.Event.bind(this.portal, 'focusout', this.onFocusOut);
			}
			if (!this.portal.isConnected) {
				main_core.Dom.append(this.portal, ownerDocument.body);
			}
			this.registerNode(this.portal);
		}
		registerPortalLayer() {
			if (!this.portal?.isConnected) {
				return;
			}
			if (!this.zIndexComponent) {
				this.zIndexComponent = main_core.ZIndexManager.register(this.portal) || null;
			}
			if (this.zIndexComponent) {
				main_core.ZIndexManager.bringToFront(this.portal);
			}
		}
		unregisterPortalLayer() {
			if (!this.portal || !this.zIndexComponent) {
				return;
			}
			main_core.ZIndexManager.unregister(this.portal);
			this.zIndexComponent = null;
		}
		renderToolbar(toolbar, preferredAction) {
			this.deactivateFocusZone();
			if (this.toolbar) {
				main_core.Event.unbind(this.toolbar, 'keydown', this.onToolbarKeyDown);
				main_core.Dom.replace(this.toolbar, toolbar);
			} else {
				main_core.Dom.append(toolbar, this.portal);
			}
			this.toolbar = toolbar;
			this.toolbar.setAttribute('role', 'toolbar');
			this.toolbar.setAttribute('aria-label', main_core.Loc.getMessage(this.getToolbarLabelKey()) || main_core.Loc.getMessage('TASKS_CHECKLIST_GROUP_ACTIONS') || '');
			const actions = this.getActionElements(this.toolbar).filter(element => !element.disabled);
			const currentAction = actions.find(element => {
				return element.getAttribute('data-checklist-panel-action') === preferredAction;
			}) || actions[0];
			this.getActionElements(this.toolbar).forEach(element => {
				element.tabIndex = element === currentAction ? 0 : -1;
			});
			this.focusZone = new ui_a11y.FocusZone(this.toolbar, {
				bindKeys: ui_a11y.FocusKeys.ArrowHorizontal | ui_a11y.FocusKeys.HomeAndEnd,
				focusOutBehavior: 'wrap',
				focusInStrategy: 'previous',
				focusableElementFilter: element => element.hasAttribute('data-checklist-panel-action') && !element.disabled
			});
			this.focusZone.activate();
			this.excludeToolbarFromTabOrder();
			this.startToolbarTabOrderTracking();
			main_core.Event.bind(this.toolbar, 'keydown', this.onToolbarKeyDown);
			if (currentAction) {
				this.lastAction = currentAction.getAttribute('data-checklist-panel-action');
			}
		}
		createFocusBridge() {
			this.removeFocusBridge();
			if (!this.context || !this.toolbar) {
				return;
			}
			const {
				anchorElement,
				renderTo
			} = this.context;
			const bridgeAnchor = anchorElement.matches('input, textarea, select') ? anchorElement.parentElement : anchorElement;
			if (!bridgeAnchor?.isConnected || !renderTo.contains(bridgeAnchor)) {
				return;
			}
			this.focusBridge = this.context.ownerDocument.createElement('span');
			this.focusBridge.className = 'tasks-checklist-item-editor-panel-focus-bridge';
			this.focusBridge.tabIndex = 0;
			this.focusBridge.setAttribute('data-checklist-panel-focus-bridge', 'true');
			main_core.Event.bind(this.focusBridge, 'focus', this.onFocusBridge);
			main_core.Dom.insertAfter(this.focusBridge, bridgeAnchor);
			this.focusScope = renderTo.closest('.side-panel-container') || renderTo;
			this.updateFocusBridgeTabOrder();
		}
		updateFocusBridgeTabOrder() {
			if (!this.focusBridge) {
				return;
			}
			const hasAvailableAction = this.getActionElements(this.toolbar).some(element => !element.disabled);
			this.focusBridge.tabIndex = hasAvailableAction ? 0 : -1;
		}
		removeFocusBridge() {
			if (this.focusBridge) {
				main_core.Event.unbind(this.focusBridge, 'focus', this.onFocusBridge);
				main_core.Dom.remove(this.focusBridge);
			}
			this.focusBridge = null;
			this.focusScope = null;
		}
		focusToolbar() {
			if (this.destroyed || !this.portal?.isConnected || !this.toolbar?.isConnected || !ui_a11y.InteractivityChecker.isVisible(this.portal)) {
				return false;
			}
			const preferredAction = this.lastAction || this.getActionElements(this.toolbar)[0]?.getAttribute('data-checklist-panel-action');
			if (preferredAction && this.focusAction(preferredAction)) {
				return true;
			}
			const firstAction = this.getActionElements(this.toolbar).find(element => !element.disabled);
			return Boolean(firstAction) && this.focusAction(firstAction.getAttribute('data-checklist-panel-action'));
		}
		onFocusBridge() {
			if (this.focusToolbar()) {
				return;
			}
			this.updateFocusBridgeTabOrder();
			this.moveFocusAfterToolbar();
		}
		onToolbarKeyDown(event) {
			if (event.key !== 'Tab' || !this.focusBridge?.isConnected || !this.focusScope?.isConnected || !this.toolbar?.contains(event.target)) {
				return;
			}
			if (!this.moveFocusAfterToolbar(event.shiftKey)) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
		}
		moveFocusAfterToolbar(reverse = false) {
			if (!this.focusBridge?.isConnected || !this.focusScope?.isConnected) {
				return false;
			}
			const focusTarget = this.focusScope.matches('.side-panel-container') ? this.resolveSidePanelTabTarget(reverse) : this.resolveDocumentTabTarget(reverse);
			if (!focusTarget || !ui_a11y.InteractivityChecker.isTabbable(focusTarget)) {
				return false;
			}
			ui_a11y.FocusNavigator.focusTarget(focusTarget, {
				preventScroll: true
			});
			return true;
		}
		resolveSidePanelTabTarget(reverse) {
			const traversalOptions = {
				from: this.focusBridge,
				tabbableOnly: true
			};
			const focusTarget = reverse ? ui_a11y.FocusNavigator.getPrevious(this.focusScope, traversalOptions) : ui_a11y.FocusNavigator.getNext(this.focusScope, traversalOptions);
			if (focusTarget) {
				return focusTarget;
			}
			const boundaryOptions = {
				tabbableOnly: true,
				accept: element => element !== this.focusBridge
			};
			return reverse ? ui_a11y.FocusNavigator.getLast(this.focusScope, boundaryOptions) : ui_a11y.FocusNavigator.getFirst(this.focusScope, boundaryOptions);
		}
		resolveDocumentTabTarget(reverse) {
			const documentBody = this.context?.ownerDocument.body;
			if (!documentBody?.contains(this.focusBridge)) {
				return null;
			}
			const traversalOptions = {
				from: this.focusBridge,
				tabbableOnly: true,
				accept: element => element === this.focusBridge || !this.contains(element)
			};
			return reverse ? ui_a11y.FocusNavigator.getPrevious(documentBody, traversalOptions) : ui_a11y.FocusNavigator.getNext(documentBody, traversalOptions);
		}
		startPositionTracking() {
			this.stopPositionTracking();
			if (!this.context) {
				return;
			}
			const {
				anchorElement,
				ownerDocument,
				renderTo
			} = this.context;
			this.ownerWindow = ownerDocument.defaultView;
			for (let parent = anchorElement.parentElement; parent; parent = parent.parentElement) {
				main_core.Event.bind(parent, 'scroll', this.onViewportChange);
				this.scrollTargets.push(parent);
				if (parent === ownerDocument.body) {
					break;
				}
			}
			if (this.ownerWindow) {
				main_core.Event.bind(this.ownerWindow, 'scroll', this.onViewportChange);
				main_core.Event.bind(this.ownerWindow, 'resize', this.onViewportChange);
				if (typeof this.ownerWindow.ResizeObserver === 'function') {
					this.resizeObserver = new this.ownerWindow.ResizeObserver(this.onViewportChange);
					this.resizeObserver.observe(anchorElement);
					if (renderTo !== anchorElement) {
						this.resizeObserver.observe(renderTo);
					}
				}
			}
		}
		stopPositionTracking() {
			this.cancelViewportFrame();
			this.scrollTargets.forEach(target => main_core.Event.unbind(target, 'scroll', this.onViewportChange));
			this.scrollTargets = [];
			if (this.ownerWindow) {
				main_core.Event.unbind(this.ownerWindow, 'scroll', this.onViewportChange);
				main_core.Event.unbind(this.ownerWindow, 'resize', this.onViewportChange);
			}
			this.resizeObserver?.disconnect();
			this.resizeObserver = null;
			this.ownerWindow = null;
		}
		onViewportChange() {
			const ownerWindow = this.ownerWindow;
			if (typeof ownerWindow?.requestAnimationFrame !== 'function') {
				this.applyViewportPosition();
				return;
			}
			this.cancelViewportFrame();
			this.viewportFrameWindow = ownerWindow;
			this.viewportFrame = ownerWindow.requestAnimationFrame(() => {
				this.viewportFrame = null;
				this.viewportFrameWindow = null;
				this.applyViewportPosition();
			});
		}
		cancelViewportFrame() {
			if (this.viewportFrame === null) {
				return;
			}
			if (typeof this.viewportFrameWindow?.cancelAnimationFrame === 'function') {
				this.viewportFrameWindow.cancelAnimationFrame(this.viewportFrame);
			}
			this.viewportFrame = null;
			this.viewportFrameWindow = null;
		}
		applyViewportPosition() {
			if (!this.context || !this.portal?.isConnected || !this.context.anchorElement.isConnected || !this.context.renderTo.contains(this.context.anchorElement)) {
				return;
			}
			const position = main_core.Dom.getPosition(this.context.anchorElement);
			if (!this.isEmptyPosition(position)) {
				this.positionPortal(position);
			}
		}
		getToolbarLabelKey() {
			const keys = {
				checklist: 'TASKS_CHECKLIST_EDITOR_PANEL_CHECKLIST_LABEL',
				group: 'TASKS_CHECKLIST_EDITOR_PANEL_GROUP_LABEL',
				item: 'TASKS_CHECKLIST_EDITOR_PANEL_ITEM_LABEL'
			};
			return keys[this.context.mode];
		}
		getActionElements(container) {
			return container ? [...container.querySelectorAll('button[data-checklist-panel-action]')] : [];
		}
		getActionFromElement(element) {
			if (!element || !this.toolbar) {
				return null;
			}
			const actionElement = element.closest('button[data-checklist-panel-action]');
			return actionElement && this.toolbar.contains(actionElement) ? actionElement.getAttribute('data-checklist-panel-action') : null;
		}
		onFocusIn(event) {
			const action = this.getActionFromElement(event.target);
			if (action) {
				this.lastAction = action;
			}
		}
		onFocusOut(event) {
			if (this.toolbar?.contains(event.target) && !this.toolbar.contains(event.relatedTarget)) {
				this.excludeToolbarFromTabOrder();
			}
		}
		excludeToolbarFromTabOrder() {
			this.getActionElements(this.toolbar).forEach(element => {
				if (element.tabIndex !== -1) {
					element.tabIndex = -1;
				}
			});
		}
		startToolbarTabOrderTracking() {
			this.stopToolbarTabOrderTracking();
			const MutationObserverClass = this.toolbar?.ownerDocument.defaultView?.MutationObserver;
			if (typeof MutationObserverClass !== 'function') {
				return;
			}
			this.toolbarTabOrderObserver = new MutationObserverClass(this.onToolbarTabOrderMutation);
			this.toolbarTabOrderObserver.observe(this.toolbar, {
				attributes: true,
				subtree: true,
				childList: true,
				attributeFilter: ['tabindex', 'disabled']
			});
		}
		stopToolbarTabOrderTracking() {
			this.toolbarTabOrderObserver?.disconnect();
			this.toolbarTabOrderObserver = null;
		}
		onToolbarTabOrderMutation() {
			const activeElement = ui_a11y.FocusNavigator.getActiveElement(this.toolbar);
			if (!this.toolbar?.contains(activeElement) || !ui_a11y.InteractivityChecker.isFocusable(activeElement)) {
				this.excludeToolbarFromTabOrder();
			}
			this.updateFocusBridgeTabOrder();
		}
		positionPortal(position) {
			const applied = this.positionedPortal === this.portal ? this.appliedPosition : null;
			const positionChanged = !applied || applied.top !== position.top || applied.left !== position.left;
			const widthChanged = !applied || applied.width !== position.width;
			if (positionChanged) {
				this.portal.style.setProperty('transform', `translate3d(${position.left}px, ${position.top}px, 0)`);
			}
			if (widthChanged) {
				this.portal.style.setProperty('width', `${position.width}px`);
			}
			if (positionChanged || widthChanged) {
				this.positionedPortal = this.portal;
				this.appliedPosition = {
					top: position.top,
					left: position.left,
					width: position.width
				};
			}
			this.portal.removeAttribute('data-checklist-panel-hide-reason');
		}
		isEmptyPosition(position) {
			return position.left === 0 && position.right === 0 && position.width === 0;
		}
		applyContextAttributes(element) {
			if (!element || !this.context) {
				return;
			}
			element.setAttribute('data-checklist-instance-id', this.context.instanceId);
			element.setAttribute('data-checklist-owner-node-id', this.context.ownerNodeId);
			element.setAttribute('data-checklist-anchor-node-id', this.context.anchorNodeId);
			element.setAttribute('data-checklist-panel-mode', this.context.mode);
			element.setAttribute('data-a11y-ignore-inert', 'true');
		}
		registerNode(node) {
			if (!node || this.registeredNodes.has(node)) {
				return;
			}
			this.instance.registerOwnedNode(node);
			this.registeredNodes.add(node);
		}
		unregisterNode(node) {
			if (!node || !this.registeredNodes.has(node)) {
				return;
			}
			this.instance?.unregisterOwnedNode(node);
			this.registeredNodes.delete(node);
		}
		resolveOverlayElement(overlay) {
			if (overlay?.nodeType === 1) {
				return overlay;
			}
			const methodNames = ['getPopupContainer', 'getContainer'];
			for (const methodName of methodNames) {
				if (typeof overlay?.[methodName] === 'function') {
					const element = overlay[methodName]();
					if (element?.nodeType === 1) {
						return element;
					}
				}
			}
			const propertyNames = ['popupContainer', 'contentContainer'];
			for (const propertyName of propertyNames) {
				if (overlay?.[propertyName]?.nodeType === 1) {
					return overlay[propertyName];
				}
			}
			return null;
		}
		getOwnedOverlayElement(overlay, storedElement) {
			const overlayElement = storedElement || this.resolveOverlayElement(overlay);
			if (!overlayElement || overlayElement.ownerDocument !== this.context?.ownerDocument) {
				return null;
			}
			if (!storedElement) {
				this.overlays.set(overlay, overlayElement);
				this.applyContextAttributes(overlayElement);
				this.registerNode(overlayElement);
			}
			return overlayElement;
		}
		closeOverlays() {
			[...this.overlays.keys()].forEach(overlay => {
				if (typeof overlay.close === 'function') {
					overlay.close();
				} else if (typeof overlay.hide === 'function') {
					overlay.hide();
				}
			});
		}
		invalidateContext() {
			this.contextGeneration += 1;
		}
		isContextTargetAvailable(targetNode) {
			if (this.destroyed || !this.context || !this.portal?.isConnected || !this.toolbar?.isConnected || !targetNode?.isConnected || !this.portal.contains(this.toolbar) || !ui_a11y.InteractivityChecker.isVisible(this.portal) || !ui_a11y.InteractivityChecker.isVisible(targetNode)) {
				return false;
			}
			const anchorElement = this.context.anchorElement;
			return this.toolbar.contains(targetNode) || anchorElement === targetNode || anchorElement.contains(targetNode);
		}
		scheduleFocusRestore(contextGeneration) {
			this.focusRestoreTimer = setTimeout(() => {
				this.focusRestoreTimer = null;
				if (this.destroyed || contextGeneration !== this.contextGeneration || !this.context || !this.portal) {
					return;
				}
				const activeElement = ui_a11y.FocusNavigator.getActiveElement(this.portal);
				const focusIsLost = !activeElement || activeElement === this.context.ownerDocument.body || activeElement === this.context.ownerDocument.documentElement || !activeElement.isConnected;
				const focusIsInHiddenOwnedSurface = this.contains(activeElement) && !ui_a11y.InteractivityChecker.isVisible(activeElement);
				if (focusIsLost || focusIsInHiddenOwnedSurface) {
					this.restoreFocus();
				}
			}, 0);
		}
		cancelFocusRestore() {
			if (this.focusRestoreTimer !== null) {
				clearTimeout(this.focusRestoreTimer);
				this.focusRestoreTimer = null;
			}
		}
		restoreFocus() {
			let focusTarget = null;
			if (typeof this.instance?.resolveEditorPanelFocus === 'function') {
				focusTarget = this.instance.resolveEditorPanelFocus(this.getContext(), this.lastAction);
			}
			focusTarget = this.resolveFocusableTarget(focusTarget);
			if (!focusTarget) {
				focusTarget = this.resolveFocusableTarget(this.context?.anchorElement);
			}
			if (!focusTarget) {
				focusTarget = this.resolveFocusableTarget(this.context?.anchorNode?.getContainer?.());
			}
			if (focusTarget) {
				ui_a11y.FocusNavigator.restoreFocus(focusTarget, {
					preventScroll: true
				});
			}
		}
		resolveFocusableTarget(target) {
			if (!target?.isConnected) {
				return null;
			}
			if (ui_a11y.InteractivityChecker.isFocusable(target)) {
				return target;
			}
			return ui_a11y.FocusNavigator.getFirst(target, {
				tabbableOnly: true
			});
		}
		deactivateFocusZone() {
			this.stopToolbarTabOrderTracking();
			if (this.toolbar) {
				main_core.Event.unbind(this.toolbar, 'keydown', this.onToolbarKeyDown);
			}
			if (this.focusZone) {
				this.focusZone.deactivate();
				this.focusZone = null;
			}
		}
	}

	class CheckListItemFields {
		static snakeToCamelCase(string) {
			let camelCaseString = string;
			if (main_core.Type.isString(camelCaseString)) {
				camelCaseString = camelCaseString.toLowerCase();
				camelCaseString = camelCaseString.replace(/[-_\s]+(.)?/g, (match, chr) => chr ? chr.toUpperCase() : '');
				return camelCaseString.substr(0, 1).toLowerCase() + camelCaseString.substr(1);
			}
			return camelCaseString;
		}
		static camelToSnakeCase(string) {
			let snakeCaseString = string;
			if (main_core.Type.isString(snakeCaseString)) {
				snakeCaseString = snakeCaseString.replace(/(.)([A-Z])/g, '$1_$2').toUpperCase();
			}
			return snakeCaseString;
		}
		constructor(fields) {
			this.fields = ['id', 'copiedId', 'nodeId', 'parentId', 'title', 'sortIndex', 'displaySortIndex', 'isComplete', 'isImportant', 'isSelected', 'isCollapse', 'completedCount', 'totalCount', 'members', 'attachments'];
			this.id = null;
			this.nodeId = null;
			this.parentId = null;
			this.title = '';
			this.sortIndex = 0;
			this.displaySortIndex = '';
			this.isComplete = false;
			this.isImportant = false;
			this.isSelected = false;
			this.isCollapse = false;
			this.completedCount = 0;
			this.totalCount = 0;
			this.members = new Map();
			this.attachments = {};
			this.setFields(fields);
		}
		setFields(fields) {
			Object.keys(fields).forEach(name => {
				const camelCaseName = CheckListItemFields.snakeToCamelCase(name);
				if (this.fields.indexOf(name) !== -1) {
					const snakeCaseName = CheckListItemFields.camelToSnakeCase(name);
					const setMethod = this[CheckListItemFields.snakeToCamelCase(`SET_${snakeCaseName}`)].bind(this);
					setMethod(fields[name]);
				} else if (this.fields.indexOf(camelCaseName) !== -1) {
					const setMethod = this[CheckListItemFields.snakeToCamelCase(`SET_${name}`)].bind(this);
					setMethod(fields[name]);
				}
			});
		}
		getId() {
			return this.id;
		}
		setId(id) {
			this.id = id;
		}
		getNodeId() {
			return this.nodeId;
		}
		setNodeId(nodeId) {
			this.nodeId = nodeId;
		}
		getCopiedId() {
			return this.copiedId;
		}
		setCopiedId(copiedId) {
			this.copiedId = copiedId;
		}
		getParentId() {
			return this.parentId;
		}
		setParentId(parentId) {
			this.parentId = parentId;
		}
		getTitle() {
			return this.title;
		}
		setTitle(title) {
			this.title = main_core.Text.encode(title);
		}
		getSortIndex() {
			return this.sortIndex;
		}
		setSortIndex(sortIndex) {
			this.sortIndex = sortIndex;
		}
		getDisplaySortIndex() {
			return this.displaySortIndex;
		}
		setDisplaySortIndex(displaySortIndex) {
			this.displaySortIndex = displaySortIndex;
		}
		getIsComplete() {
			return this.isComplete;
		}
		setIsComplete(isComplete) {
			this.isComplete = isComplete;
		}
		getIsImportant() {
			return this.isImportant;
		}
		setIsImportant(isImportant) {
			this.isImportant = isImportant;
		}
		getIsSelected() {
			return this.isSelected;
		}
		setIsSelected(isSelected) {
			this.isSelected = isSelected;
		}
		getIsCollapse() {
			return this.isCollapse;
		}
		setIsCollapse(isCollapse) {
			this.isCollapse = isCollapse;
		}
		getCompletedCount() {
			return this.completedCount;
		}
		setCompletedCount(completedCount) {
			this.completedCount = completedCount;
		}
		getTotalCount() {
			return this.totalCount;
		}
		setTotalCount(totalCount) {
			this.totalCount = totalCount;
		}
		getMembers() {
			return this.members;
		}
		setMembers(members) {
			const types = {
				A: 'accomplice',
				U: 'auditor'
			};
			this.members.clear();
			Object.keys(members).forEach(id => {
				const {
					ID,
					NAME,
					TYPE,
					IS_COLLABER: isCollaber
				} = members[id];
				const userId = Number(ID);
				this.members.set(userId, {
					id: userId,
					nameFormatted: main_core.Text.encode(NAME),
					type: types[TYPE],
					isCollaber
				});
			});
		}
		addMember(member) {
			this.members.set(member.id, member);
		}
		removeMember(id) {
			this.members.delete(id);
		}
		getAttachments() {
			return this.attachments;
		}
		setAttachments(attachments) {
			this.attachments = attachments;
		}
		addAttachments(attachments) {
			Object.keys(attachments).forEach(id => {
				this.attachments[id] = attachments[id];
			});
		}
		removeAttachment(id) {
			delete this.attachments[id];
		}
	}

	const MOVE_MENU_EXTENSION = 'tasks.checklist.move-menu';
	const moveMenuExtensionLoads = new WeakMap();
	const reportExtensionFailure = error => {
		console.error(`tasks.checklist: "${MOVE_MENU_EXTENSION}" is not available`, error);
	};
	const clearMoveTriggerMenuSemantics = trigger => {
		trigger.removeAttribute('aria-haspopup');
		trigger.removeAttribute('aria-controls');
		trigger.removeAttribute('aria-expanded');
	};
	const getSafePopupIdPart = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '-');
	const getCheckListMovePopupId = (instanceId, nodeId, mode = 'row') => `tasks-checklist-move-${getSafePopupIdPart(instanceId)}-${getSafePopupIdPart(nodeId)}-${getSafePopupIdPart(mode)}`;
	const loadMoveMenuClass = ownerWindow => {
		const runtime = ownerWindow?.BX?.Runtime;
		const loadExtension = runtime?.loadExtension;
		if (typeof loadExtension !== 'function') {
			return Promise.resolve(null);
		}
		const cached = moveMenuExtensionLoads.get(ownerWindow);
		if (cached?.loadExtension === loadExtension) {
			return cached.promise;
		}
		let extensionRequest = null;
		try {
			extensionRequest = loadExtension.call(runtime, MOVE_MENU_EXTENSION);
		} catch (error) {
			extensionRequest = Promise.reject(error);
		}
		const promise = Promise.resolve(extensionRequest).then(exports => {
			if (typeof exports?.CheckListMoveMenu === 'function') {
				return exports.CheckListMoveMenu;
			}
			reportExtensionFailure(new TypeError('CheckListMoveMenu is not exported'));
			return null;
		}, error => {
			reportExtensionFailure(error);
			return null;
		});
		moveMenuExtensionLoads.set(ownerWindow, {
			loadExtension,
			promise
		});
		return promise;
	};
	class CheckListMoveMenu {
		static getPopupId(instanceId, nodeId, mode = 'row') {
			return getCheckListMovePopupId(instanceId, nodeId, mode);
		}
		constructor(instance) {
			this.instance = instance;
			this.controller = null;
			this.controllerPromise = null;
			this.pendingOpen = null;
			this.generation = 0;
			this.destroyed = false;
			this.unavailable = false;
			this.announcer = null;
		}
		getOwnerInstance() {
			return this.instance;
		}
		getCurrentRoot() {
			if (this.destroyed || this.instance?.destroyed === true || typeof this.instance?.getTreeStructure !== 'function') {
				return null;
			}
			return this.instance.getTreeStructure();
		}
		getOwnerDocument() {
			const renderTo = typeof this.instance?.getRenderTo === 'function' ? this.instance.getRenderTo() : null;
			return renderTo?.ownerDocument || null;
		}
		getOwnerWindow() {
			return this.getOwnerDocument()?.defaultView || null;
		}
		isUnavailable() {
			return this.unavailable;
		}
		openRow({
			sourceNode,
			trigger,
			initialFocus = 'first'
		}) {
			const request = this.createOpenRequest({
				mode: 'row',
				sourceNode,
				trigger,
				initialFocus
			});
			if (!request || !this.isOpenRequestCurrent(request, false)) {
				return false;
			}
			return this.acceptOpenRequest(request);
		}
		openDestinations({
			ownerNode,
			trigger,
			initialFocus = 'first'
		}) {
			const rootNode = this.getCurrentRoot();
			const groupMode = rootNode?.checkSelectedItems?.() === true;
			const request = this.createOpenRequest({
				mode: groupMode ? 'group' : 'destinations',
				sourceNode: ownerNode,
				trigger,
				initialFocus,
				selectedNodeIds: groupMode ? this.getSelectedNodeIds(rootNode) : []
			});
			if (!request || !this.isOpenRequestCurrent(request, false)) {
				return false;
			}
			return this.acceptOpenRequest(request);
		}
		createOpenRequest({
			mode,
			sourceNode,
			trigger,
			initialFocus,
			selectedNodeIds = []
		}) {
			const rootNode = this.getCurrentRoot();
			if (!rootNode || !sourceNode || !trigger) {
				return null;
			}
			return Object.freeze({
				instance: this.instance,
				rootNode,
				treeGeneration: this.instance.treeGeneration,
				sourceNode,
				sourceNodeId: sourceNode.getNodeId?.(),
				trigger,
				mode,
				initialFocus: initialFocus === 'last' ? 'last' : 'first',
				selectedNodeIds: Object.freeze(selectedNodeIds),
				generation: this.generation + 1
			});
		}
		acceptOpenRequest(request) {
			this.generation = request.generation;
			this.pendingOpen = request;
			this.loadController().then(controller => {
				if (!controller) {
					if (this.pendingOpen === request) {
						this.pendingOpen = null;
					}
					this.reportUnavailable(request);
					return;
				}
				if (!this.isOpenRequestCurrent(request)) {
					if (this.pendingOpen === request) {
						this.pendingOpen = null;
					}
					return;
				}
				this.pendingOpen = null;
				if (request.mode === 'row') {
					controller.openRow({
						sourceNode: request.sourceNode,
						trigger: request.trigger,
						initialFocus: request.initialFocus
					});
					return;
				}
				controller.openDestinations({
					ownerNode: request.sourceNode,
					trigger: request.trigger,
					initialFocus: request.initialFocus
				});
			});
			return true;
		}
		reportUnavailable(request) {
			if (this.destroyed || this.generation !== request.generation || !this.isExactTrigger(request.trigger)) {
				return;
			}
			if (!this.unavailable) {
				this.unavailable = true;
				console.error(`tasks.checklist: "${MOVE_MENU_EXTENSION}" did not provide a move menu controller`);
				this.getCurrentRoot()?.updateMoveTriggerStates();
			}
			clearMoveTriggerMenuSemantics(request.trigger);
			this.getAnnouncer()?.announce(main_core.Loc.getMessage('TASKS_CHECKLIST_MOVE_UNAVAILABLE') || '', 'assertive');
		}
		getAnnouncer() {
			if (this.announcer === null && !this.destroyed) {
				const container = this.getOwnerDocument()?.body || null;
				this.announcer = container ? new ui_a11y.LiveAnnouncer({
					politeness: 'polite',
					container
				}) : null;
			}
			return this.announcer;
		}
		loadController() {
			if (this.controllerPromise === null) {
				const instance = this.instance;
				this.controllerPromise = loadMoveMenuClass(this.getOwnerWindow()).then(Controller => {
					if (!Controller || this.destroyed || this.instance !== instance) {
						return null;
					}
					let controller = null;
					try {
						controller = new Controller(instance, undefined, getCheckListMovePopupId);
					} catch (error) {
						reportExtensionFailure(error);
						return null;
					}
					if (!this.isControllerOwned(controller, instance)) {
						reportExtensionFailure(new TypeError('CheckListMoveMenu does not own the checklist instance'));
						controller?.destroy?.();
						return null;
					}
					this.controller = controller;
					return controller;
				}).catch(error => {
					reportExtensionFailure(error);
					return null;
				});
			}
			return this.controllerPromise;
		}
		isControllerOwned(controller, instance) {
			return controller?.getOwnerInstance?.() === instance && typeof controller.openRow === 'function' && typeof controller.openDestinations === 'function' && typeof controller.close === 'function' && typeof controller.destroy === 'function' && typeof controller.contains === 'function';
		}
		isOpenRequestCurrent(request, accepted = true) {
			const rootNode = this.getCurrentRoot();
			if (this.destroyed || accepted && this.pendingOpen !== request || accepted && this.generation !== request.generation || this.instance !== request.instance || this.instance.treeGeneration !== request.treeGeneration || rootNode !== request.rootNode || !this.isExactTrigger(request.trigger)) {
				return false;
			}
			if (request.mode === 'group') {
				return request.sourceNode === rootNode && rootNode.containsEditorPanelTarget?.(request.trigger) === true && this.areSelectedNodeIdsCurrent(rootNode, request.selectedNodeIds) && rootNode.checkHasDestinationMoveCommands?.() === true;
			}
			if (!this.isCurrentNode(rootNode, request.sourceNode, request.sourceNodeId)) {
				return false;
			}
			if (request.mode === 'row') {
				return request.sourceNode.isTaskRoot?.() !== true && request.sourceNode.getMoveTrigger?.() === request.trigger && request.trigger.disabled !== true && request.sourceNode.checkHasRowMoveCommands?.() === true;
			}
			return request.sourceNode.isTaskRoot?.() !== true && request.sourceNode.isCheckList?.() !== true && rootNode.containsEditorPanelTarget?.(request.trigger) === true && request.sourceNode.checkHasDestinationMoveCommands?.() === true;
		}
		isExactTrigger(trigger) {
			const ownerDocument = this.instance?.getRenderTo?.()?.ownerDocument;
			return trigger?.isConnected === true && trigger.ownerDocument === ownerDocument;
		}
		isCurrentNode(rootNode, sourceNode, sourceNodeId) {
			return typeof rootNode.findChild === 'function' && sourceNode.getRootNode?.() === rootNode && rootNode.findChild(sourceNodeId) === sourceNode;
		}
		getSelectedNodeIds(rootNode) {
			return (rootNode?.getSelectedItems?.() || []).map(node => String(node.getNodeId?.())).sort();
		}
		areSelectedNodeIdsCurrent(rootNode, expectedIds) {
			const currentIds = this.getSelectedNodeIds(rootNode);
			return currentIds.length === expectedIds.length && currentIds.every((id, index) => id === expectedIds[index]);
		}
		close({
			reason = 'manual',
			restoreFocus = false
		} = {}) {
			this.pendingOpen = null;
			this.generation++;
			this.controller?.close({
				reason,
				restoreFocus
			});
		}
		destroy() {
			if (this.destroyed) {
				return;
			}
			this.destroyed = true;
			this.close({
				reason: 'destroy',
				restoreFocus: false
			});
			this.controller?.destroy();
			this.controller = null;
			this.announcer?.destroy();
			this.announcer = null;
			this.instance = null;
		}
		contains(node) {
			return this.controller?.contains(node) === true;
		}
		isOpen() {
			return this.controller?.isOpen?.() === true;
		}
	}

	const PENDING_REMOVAL_ATTRIBUTE = 'data-checklist-pending-removal';
	const diskFileDialogStates = new WeakMap();
	const getDiskFileDialogState = globalObject => {
		if (!diskFileDialogStates.has(globalObject)) {
			diskFileDialogStates.set(globalObject, {
				generation: 0,
				activeLease: null,
				queue: Promise.resolve()
			});
		}
		return diskFileDialogStates.get(globalObject);
	};
	const getDiskFileDialog = lease => lease.globalObject.DiskFileDialog || null;
	const isDiskFileDialogSession = session => session && typeof session.close === 'function' && typeof session.getContainer === 'function';
	const restoreDiskFileDialogOpen = lease => {
		const diskFileDialog = getDiskFileDialog(lease);
		if (diskFileDialog && lease.openDialogWrapper && diskFileDialog.openDialog === lease.openDialogWrapper) {
			diskFileDialog.openDialog = lease.originalOpenDialog;
		}
		lease.openDialogWrapper = null;
		lease.originalOpenDialog = null;
	};
	const captureDiskFileDialogCallback = lease => {
		const diskFileDialog = getDiskFileDialog(lease);
		const callback = diskFileDialog?.obCallback?.[lease.dialogId] || null;
		if (callback && callback !== lease.previousCallback) {
			lease.callback = callback;
		}
	};
	const cleanupDiskFileDialogCallback = lease => {
		const diskFileDialog = getDiskFileDialog(lease);
		if (lease.callback && diskFileDialog?.obCallback?.[lease.dialogId] === lease.callback) {
			delete diskFileDialog.obCallback[lease.dialogId];
		}
	};
	const finishDiskFileDialogLease = lease => {
		if (lease.finished) {
			return;
		}
		lease.finished = true;
		restoreDiskFileDialogOpen(lease);
		if (!lease.dialogSession) {
			captureDiskFileDialogCallback(lease);
		}
		if (lease.dialogSession) {
			lease.treeStructure.releaseEditorPanelOverlay(lease.dialogSession);
		}
		if (lease.popupWindow) {
			lease.treeStructure.releaseEditorPanelOverlay(lease.popupWindow);
		}
		if (lease.owner.diskFileDialogLease === lease) {
			lease.owner.diskFileDialogLease = null;
		}
		if (!lease.dialogSession) {
			cleanupDiskFileDialogCallback(lease);
		}
		lease.status = 'closed';
		if (lease.state.activeLease === lease) {
			lease.state.activeLease = null;
		}
		lease.resolveCompletion();
	};
	const closeDiskFileDialogLeaseSession = lease => {
		try {
			lease.dialogSession.close();
		} finally {
			finishDiskFileDialogLease(lease);
		}
	};
	const closeDiskFileDialogLeasePopup = lease => {
		const diskFileDialog = getDiskFileDialog(lease);
		if (lease.popupWindow && diskFileDialog?.popupWindow === lease.popupWindow && typeof lease.popupWindow.close === 'function') {
			lease.popupWindow.close();
			Promise.resolve().then(() => finishDiskFileDialogLease(lease));
			return;
		}
		finishDiskFileDialogLease(lease);
	};
	const invalidateDiskFileDialogLease = lease => {
		if (!lease || lease.finished) {
			return;
		}
		lease.valid = false;
		try {
			lease.abortController?.abort();
		} catch {}
		if (!lease.helperInvoked) {
			finishDiskFileDialogLease(lease);
		} else if (lease.dialogSession) {
			closeDiskFileDialogLeaseSession(lease);
		} else if (lease.popupWindow) {
			closeDiskFileDialogLeasePopup(lease);
		} else {
			finishDiskFileDialogLease(lease);
		}
	};
	const createReorderContext = rootNode => {
		const nodes = [];
		const nodeSnapshots = new Map();
		const childSnapshots = new Map();
		const checkLists = [];
		let sequence = 0;
		const visit = (node, checkList, level) => {
			const entry = sequence++;
			const descendants = [...node.getDescendants()];
			const descendantPositions = new Map();
			const visibleDescendants = [];
			const visiblePositions = new Map();
			descendants.forEach((descendant, index) => {
				descendantPositions.set(descendant, index);
				const container = descendant.getContainer();
				if (container?.isConnected === true && main_core.Dom.isShown(container)) {
					visiblePositions.set(descendant, visibleDescendants.length);
					visibleDescendants.push(descendant);
				}
			});
			const isCheckList = !node.isTaskRoot() && node.isCheckList();
			const currentCheckList = isCheckList ? node : checkList;
			const currentLevel = node.isTaskRoot() || isCheckList ? 0 : level;
			const snapshot = {
				parent: node.getParent(),
				checkList: currentCheckList,
				level: currentLevel,
				entry,
				exit: entry
			};
			nodes.push(node);
			nodeSnapshots.set(node, snapshot);
			childSnapshots.set(node, {
				descendants,
				descendantPositions,
				visibleDescendants,
				visiblePositions
			});
			if (isCheckList && snapshot.parent === rootNode) {
				checkLists.push(node);
			}
			descendants.forEach(descendant => {
				visit(descendant, currentCheckList, currentLevel + 1);
			});
			snapshot.exit = sequence;
		};
		visit(rootNode, null, 0);
		return {
			rootNode,
			nodes,
			nodeSnapshots,
			childSnapshots,
			checkLists
		};
	};
	class CheckListItem extends CompositeTreeItem {
		class = CheckListItem;
		checkedClass = 'tasks-checklist-item-solved';
		hiddenClass = 'tasks-checklist-item-hidden';
		collapseClass = 'tasks-checklist-collapse';
		wrapperClass = 'tasks-checklist-items-wrapper';
		showClass = 'tasks-checklist-item-show';
		hideClass = 'tasks-checklist-item-hide';
		skipUpdateClasses = {
			header: ['.tasks-checklist-item-auditor', '.tasks-checklist-item-accomplice', '.tasks-checklist-item-link'],
			item: ['.tasks-checklist-item-auditor', '.tasks-checklist-item-accomplice', '.tasks-checklist-item-link', '.tasks-checklist-item-important', '.tasks-checklist-item-dragndrop', '.tasks-checklist-move-button', '.tasks-checklist-item-group-checkbox', '.tasks-checklist-item-remove', '.tasks-checklist-item-flag-block']
		};
		static addDangerToElement(element) {
			const dangerClass = 'ui-ctl-danger';
			if (!main_core.Dom.hasClass(element, dangerClass)) {
				main_core.Dom.addClass(element, dangerClass);
			}
		}
		static updateParents(oldParent, newParent) {
			if (oldParent !== newParent) {
				oldParent.updateCounts();
				newParent.updateCounts();
				oldParent.updateProgress();
				newParent.updateProgress();
				oldParent.updateIndexes();
				newParent.updateIndexes();
			} else {
				newParent.updateIndexes();
			}
		}
		static getProgressText(completed, total) {
			const replaces = {
				'#total#': total,
				'#completed#': completed
			};
			let progressText = main_core.Loc.getMessage('TASKS_CHECKLIST_PROGRESS_BAR_PROGRESS_TEXT');
			Object.keys(replaces).forEach(search => {
				progressText = progressText.replace(search, replaces[search]);
			});
			return progressText;
		}
		static getFileExtension(ext) {
			let fileExtension;
			switch (ext) {
				case 'mp4':
				case 'mkv':
				case 'mpeg':
				case 'avi':
				case '3gp':
				case 'flv':
				case 'm4v':
				case 'ogg':
				case 'swf':
				case 'wmv':
					fileExtension = 'mov';
					break;
				case 'txt':
					fileExtension = 'txt';
					break;
				case 'doc':
				case 'docx':
					fileExtension = 'doc';
					break;
				case 'xls':
				case 'xlsx':
					fileExtension = 'xls';
					break;
				case 'php':
					fileExtension = 'php';
					break;
				case 'pdf':
					fileExtension = 'pdf';
					break;
				case 'ppt':
				case 'pptx':
					fileExtension = 'ppt';
					break;
				case 'rar':
					fileExtension = 'rar';
					break;
				case 'zip':
					fileExtension = 'zip';
					break;
				case 'set':
					fileExtension = 'set';
					break;
				case 'mov':
					fileExtension = 'mov';
					break;
				case 'img':
				case 'jpg':
				case 'jpeg':
				case 'gif':
					fileExtension = 'img';
					break;
				case 'flp':
				case 'board':
					fileExtension = 'board';
					break;
				default:
					fileExtension = 'empty';
					break;
			}
			return fileExtension;
		}
		static getInputSelection(input) {
			let start = 0;
			let end = 0;
			let normalizedValue;
			let range;
			let textInputRange;
			let len;
			let endRange;
			if (typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
				start = input.selectionStart;
				end = input.selectionEnd;
			} else {
				range = document.selection.createRange();
				if (range && range.parentElement() === input) {
					len = input.value.length;
					normalizedValue = input.value.replace(/\r\n/g, '\n');

					// Create a working TextRange that lives only in the input
					textInputRange = input.createTextRange();
					textInputRange.moveToBookmark(range.getBookmark());

					// Check if the start and end of the selection are at the very end
					// of the input, since moveStart/moveEnd doesn't return what we want
					// in those cases
					endRange = input.createTextRange();
					endRange.collapse(false);
					if (textInputRange.compareEndPoints('StartToEnd', endRange) > -1) {
						start = len;
						end = len;
					} else {
						start = -textInputRange.moveStart('character', -len);
						start += normalizedValue.slice(0, start).split('\n').length - 1;
						if (textInputRange.compareEndPoints('EndToEnd', endRange) > -1) {
							end = len;
						} else {
							end = -textInputRange.moveEnd('character', -len);
							end += normalizedValue.slice(0, end).split('\n').length - 1;
						}
					}
				}
			}
			return {
				start,
				end
			};
		}
		static getDefaultCheckListTitle(title) {
			let defaultTitle = title;
			if (title.indexOf('BX_CHECKLIST') === 0) {
				if (title === 'BX_CHECKLIST') {
					defaultTitle = main_core.Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_2');
				} else if (title.match(/BX_CHECKLIST_\d+$/)) {
					const itemNumber = title.replace('BX_CHECKLIST_', '');
					defaultTitle = main_core.Loc.getMessage('TASKS_CHECKLIST_DEFAULT_DISPLAY_TITLE_WITH_NUMBER').replace('#ITEM_NUMBER#', itemNumber);
				}
			}
			return defaultTitle;
		}
		static smoothScroll(node, scheduleTimeout) {
			const posFrom = BX.GetWindowScrollPos().scrollTop;
			const posTo = BX.pos(node).top - Math.round(BX.GetWindowInnerSize().innerHeight / 2);
			const toBottom = posFrom < posTo;
			const distance = Math.abs(posTo - posFrom);
			const speed = Math.round(distance / 100) > 20 ? 20 : Math.round(distance / 100);
			const step = speed / 2;
			if (step <= 0) {
				return;
			}
			let posCurrent = toBottom ? posFrom + step : posFrom - step;
			let timer = 0;
			if (toBottom) {
				for (let i = posFrom; i < posTo; i += step) {
					const nextPosition = posCurrent;
					scheduleTimeout(() => window.scrollTo(0, nextPosition), timer * speed);
					posCurrent += step;
					if (posCurrent > posTo) {
						posCurrent = posTo;
					}
					timer += 1;
				}
			} else {
				for (let i = posFrom; i > posTo; i -= step) {
					const nextPosition = posCurrent;
					scheduleTimeout(() => window.scrollTo(0, nextPosition), timer * speed);
					posCurrent -= step;
					if (posCurrent < posTo) {
						posCurrent = posTo;
					}
					timer += 1;
				}
			}
		}
		static getMemberLinkLayout(type, name, url, isCollaber) {
			const messageId = `TASKS_CHECKLIST_${type.toUpperCase()}_ICON_HINT`;
			return `
			<span class="tasks-checklist-item-auditor">
				<a class="tasks-checklist-item-${type}-icon" title="${main_core.Loc.getMessage(messageId)}"></a>
				<a href="${url}" class="tasks-checklist-item-${type}-link ${isCollaber ? 'tasks-checklist-item-collaber' : ''}">${name}</a>
			</span> 
		`;
		}
		static getLinkLayout(url) {
			return `<a class="tasks-checklist-item-link" href="${url}" target="_blank">${url}</a>`;
		}
		static get keyCodes() {
			return {
				esc: 27,
				enter: 13,
				plus: 43,
				atsign: 64,
				tab: 9,
				up: 38,
				down: 40,
				backspace: 8,
				f10: 121
			};
		}
		constructor(fields = {}) {
			const {
				action
			} = fields;
			super();
			this.fields = new CheckListItemFields(fields);
			this.action = {
				canUpdate: action && 'MODIFY' in action ? action.MODIFY : true,
				canRemove: action && 'REMOVE' in action ? action.REMOVE : true,
				canToggle: action && 'TOGGLE' in action ? action.TOGGLE : true,
				canDrag: action && 'DRAG' in action ? action.DRAG : true
			};
			this.input = null;
			this.progress = null;
			this.filesLoaderPopup = null;
			this.filesLoaderAnchor = null;
			this.filesLoaderControls = [];
			this.filesLoaderFocusZone = null;
			this.suppressFilesLoaderFocusRestore = false;
			this.filesLoaderProgressBars = new Map();
			this.updateMode = false;
			this.updateModeReturnFocus = null;
			this.editorPanelController = null;
			this.editorPanelInstance = null;
			this.moveMenuController = null;
			this.moveMenuInstance = null;
			this.moveToNewCheckListPromise = null;
			this.moveToNewCheckListCancel = null;
			this.runtimeGeneration = 0;
			this.runtimeTimeouts = new Set();
			this.transitionEndHandlers = new Map();
			this.disposed = false;
			this.lifecycleOwner = null;
			this.diskUploadMenuRegistration = null;
			this.attachmentsLoaderEventNode = null;
			this.attachmentsLoaderEventGlobal = null;
			this.attachmentsLoaderEventHandlers = null;
			this.diskFileDialogControl = null;
			this.diskFileDialogAnchor = null;
			this.diskFileDialogLease = null;
			this.diskFileDialogClickHandler = this.onDiskFileDialogClick.bind(this);
			this.attachmentsLoaderKeyDownHandler = this.onAttachmentsLoaderKeyDown.bind(this);
			this.attachmentsLoaderPopupCloseHandler = this.onAttachmentsLoaderPopupClose.bind(this);
		}
		get panel() {
			return this.getRootNode().getEditorPanelController()?.getPortal() || null;
		}
		setEditorPanelController(controller, instance) {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.setEditorPanelController(controller, instance);
			}
			if (!(controller instanceof CheckListEditorPanel) || typeof instance?.getTreeStructure !== 'function' || instance.getTreeStructure() !== this) {
				return false;
			}
			if (this.editorPanelController && this.editorPanelController !== controller) {
				this.editorPanelController.destroy();
			}
			this.editorPanelController = controller;
			this.editorPanelInstance = instance;
			return true;
		}
		getEditorPanelController() {
			return this.getRootNode().editorPanelController;
		}
		getOwnerDocument() {
			const rootNode = this.getRootNode();
			const instance = rootNode.editorPanelInstance || rootNode.lifecycleOwner;
			const renderTo = typeof instance?.getRenderTo === 'function' ? instance.getRenderTo() : null;
			return renderTo?.ownerDocument || this.getContainer()?.ownerDocument || document;
		}
		getOwnerWindow() {
			return this.getOwnerDocument().defaultView || window;
		}
		getOwnerGlobal() {
			const ownerGlobal = this.getOwnerWindow().BX;
			const ownerHasCore = typeof ownerGlobal?.Tag?.render === 'function' && typeof ownerGlobal?.PopupWindow === 'function';
			return ownerHasCore ? ownerGlobal : BX;
		}
		setMoveMenuController(controller, instance) {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.setMoveMenuController(controller, instance);
			}
			if (controller?.getOwnerInstance?.() !== instance || typeof controller.openRow !== 'function' || typeof controller.openDestinations !== 'function' || typeof controller.close !== 'function' || typeof controller.destroy !== 'function' || typeof controller.contains !== 'function' || typeof instance?.getTreeStructure !== 'function' || instance.getTreeStructure() !== this) {
				return false;
			}
			this.moveMenuController = controller;
			this.moveMenuInstance = instance;
			return true;
		}
		getMoveMenuController() {
			return this.getRootNode().moveMenuController;
		}
		showMoveMenu(sourceNode, trigger, options = {}) {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.showMoveMenu(sourceNode, trigger, options);
			}
			const controller = this.getMoveMenuController();
			if (!controller) {
				return false;
			}
			const initialFocus = options.initialFocus === 'last' ? 'last' : 'first';
			return options.destinations === true ? controller.openDestinations({
				ownerNode: sourceNode,
				trigger,
				initialFocus
			}) : controller.openRow({
				sourceNode,
				trigger,
				initialFocus
			});
		}
		closeMoveMenu(reason = 'manual') {
			this.getMoveMenuController()?.close({
				reason,
				restoreFocus: false
			});
		}
		getMoveTrigger() {
			if (!this.container) {
				return null;
			}
			const nodeId = String(this.getNodeId()).replace(/["\\]/g, '\\$&');
			return this.container.querySelector(`[data-checklist-move-node-id="${nodeId}"]`);
		}
		getMoveTriggerId(mode = 'row') {
			const instanceId = this.getRootNode().moveMenuInstance?.getInstanceId?.() || 'detached';
			return getCheckListMovePopupId(instanceId, this.getNodeId(), mode);
		}
		checkMoveMenuUnavailable() {
			return this.getMoveMenuController()?.isUnavailable?.() === true;
		}
		applyMoveTriggerMenuSemantics(trigger, mode = 'row') {
			if (this.checkMoveMenuUnavailable()) {
				clearMoveTriggerMenuSemantics(trigger);
				return;
			}
			trigger.setAttribute('aria-haspopup', 'menu');
			trigger.setAttribute('aria-expanded', 'false');
			trigger.setAttribute('aria-controls', this.getMoveTriggerId(mode));
		}
		hideEditorPanel(reason = 'manual') {
			this.getEditorPanelController()?.hide(reason);
		}
		refreshEditorPanel() {
			return this.getEditorPanelController()?.refresh() || false;
		}
		ownEditorPanelOverlay(overlay, element = null) {
			return this.getEditorPanelController()?.ownOverlay(overlay, element) || overlay;
		}
		releaseEditorPanelOverlay(overlay) {
			this.getEditorPanelController()?.releaseOverlay(overlay);
		}
		containsEditorPanelTarget(element) {
			return this.getEditorPanelController()?.contains(element) || false;
		}
		getEditorPanelOverlayId(suffix) {
			return this.getEditorPanelController()?.getOverlayId(suffix) || `tasks-checklist-${this.getNodeId()}-${suffix}`;
		}
		destroyEditorPanel() {
			const rootNode = this.getRootNode();
			rootNode.editorPanelController?.destroy();
			rootNode.editorPanelController = null;
			rootNode.editorPanelInstance = null;
		}
		scheduleRuntimeTimeout(callback, delay) {
			if (this.disposed) {
				return null;
			}
			const generation = this.runtimeGeneration;
			const timeoutId = setTimeout(() => {
				this.runtimeTimeouts.delete(timeoutId);
				if (!this.disposed && generation === this.runtimeGeneration) {
					callback();
				}
			}, delay);
			this.runtimeTimeouts.add(timeoutId);
			return timeoutId;
		}
		disposeRuntimeResources() {
			if (this.disposed) {
				return;
			}
			this.disposed = true;
			this.runtimeGeneration += 1;
			this.runtimeTimeouts.forEach(timeoutId => {
				clearTimeout(timeoutId);
			});
			this.runtimeTimeouts.clear();
			if (typeof this.moveToNewCheckListCancel === 'function') {
				this.moveToNewCheckListCancel();
			}
			this.transitionEndHandlers.forEach((handler, element) => {
				main_core.Event.unbind(element, 'transitionend', handler);
			});
			this.transitionEndHandlers.clear();
			this.releaseAttachmentsLoaderControls();
			this.closeDiskFileDialog();
			try {
				this.releaseDiskUploadMenu();
			} finally {
				try {
					this.releaseAttachmentsLoaderEvents();
					this.unbindDiskFileDialogControl();
				} finally {
					this.destroyAttachmentsLoaderPopup();
				}
			}
		}
		destroyAttachmentsLoaderPopup() {
			const popup = this.filesLoaderPopup;
			if (popup === null) {
				return;
			}
			this.filesLoaderPopup = null;
			this.getRootNode().releaseEditorPanelOverlay(popup);
			popup.close();
			popup.destroy();
		}
		add(item, position = null) {
			super.add(item, position);
			item.optionManager = this.optionManager;
			item.clickEventHandler = this.clickEventHandler;
			this.lifecycleOwner?.registerModelTree(item);
		}
		isTaskRoot() {
			return this.getNodeId() === 0 && this.getParent() === null;
		}
		isCheckList() {
			return !this.isTaskRoot() && this.getParent().isTaskRoot();
		}
		getCheckList() {
			let parent = this;
			while (!parent.getParent().isTaskRoot()) {
				parent = parent.getParent();
			}
			return parent;
		}
		findById(id) {
			if (!id) {
				return null;
			}
			if (this.fields.getId() && this.fields.getId().toString() === id.toString()) {
				return this;
			}
			let found = null;
			this.getDescendants().forEach(descendant => {
				if (found === null) {
					found = descendant.findById(id);
				}
			});
			return found;
		}
		countCompletedCount(recursively = false) {
			let completedCount = 0;
			this.getDescendants().forEach(descendant => {
				if (descendant.fields.getIsComplete()) {
					completedCount += 1;
				}
				if (recursively) {
					completedCount += descendant.countCompletedCount(recursively);
				}
			});
			return completedCount;
		}
		countTotalCount(recursively = false) {
			let totalCount = 0;
			if (!recursively) {
				totalCount = this.getDescendantsCount();
			} else {
				this.getDescendants().forEach(descendant => {
					totalCount += 1;
					totalCount += descendant.countTotalCount(recursively);
				});
			}
			return totalCount;
		}
		updateCompletedCount() {
			const completedCount = this.countCompletedCount();
			this.fields.setCompletedCount(completedCount);
		}
		updateTotalCount() {
			const totalCount = this.countTotalCount();
			this.fields.setTotalCount(totalCount);
		}
		updateCounts() {
			this.updateCompletedCount();
			this.updateTotalCount();
		}
		updateProgress() {
			if (this.progress === null) {
				return;
			}
			const total = this.fields.getTotalCount();
			const completed = this.fields.getCompletedCount();
			this.progress.setMaxValue(total);
			this.progress.update(completed);
			if (this.isCheckList()) {
				this.updateProgressText(completed, total);
			}
		}
		updateProgressText(completed, total) {
			const progressText = CheckListItem.getProgressText(completed, total);
			this.progress.setTextAfter(progressText);
		}
		setDefaultStyles(layout, action = 'add') {
			if (action === 'add') {
				layout.style.overflow = 'hidden';
				layout.style.height = 0;
				layout.style.opacity = 0;
				main_core.Dom.addClass(layout, this.showClass);
			} else if (action === 'delete') {
				layout.style.overflow = 'hidden';
				layout.style.height = `${layout.scrollHeight}px`;
				layout.style.opacity = 1;
				main_core.Dom.addClass(layout, this.hideClass);
			}
		}
		delete() {
			const parent = this.getParent();
			parent.remove(this);
			parent.updateCounts();
			parent.updateProgress();
			parent.getRootNode().updateMoveTriggerStates();
			this.container.setAttribute(PENDING_REMOVAL_ATTRIBUTE, 'true');
			this.setDefaultStyles(this.container, 'delete');
			this.scheduleRuntimeTimeout(() => {
				this.container.style.height = 0;
				this.container.style.opacity = 0;
				this.container.style.paddingTop = 0;
			}, 1);
			this.scheduleRuntimeTimeout(() => {
				main_core.Dom.remove(this.container);
			}, 250);
		}
		restore() {
			const parent = this.getParent();
			const position = this.fields.getSortIndex();
			this.container.removeAttribute(PENDING_REMOVAL_ATTRIBUTE);
			if (position === 0) {
				if (parent.getDescendantsCount() > 0) {
					parent.addCheckListItem(this, parent.getFirstDescendant(), 'before');
				} else {
					parent.addCheckListItem(this);
				}
			} else {
				parent.addCheckListItem(this, parent.getDescendants()[position - 1]);
			}
		}
		deleteAction(showBalloon = true) {
			const title = this.fields.getTitle();
			this.delete();
			if (showBalloon && title.length > 0 && title !== '') {
				const action = 'DELETE';
				const data = {
					type: this.isCheckList() ? 'CHECKLIST' : 'ITEM'
				};
				this.getNotificationBalloon(action, data);
			}
			this.emitCheckListChanged('delete');
			this.input = null;
			this.updateMode = false;
		}
		onDeleteClick(e) {
			e.preventDefault();
			this.getRootNode().hideEditorPanel('delete');
			if (this.checkSelectedItems()) {
				const items = this.getSelectedItems();
				const action = 'DELETE_SELECTED';
				const data = {
					items
				};
				this.runForEachSelectedItem(item => {
					item.fields.setIsSelected(false);
					item.deleteAction(false);
				});
				items.forEach(item => {
					item.getParent().updateIndexes();
					item.handleCheckListChanges();
				});
				this.getNotificationBalloon(action, data);
				return;
			}
			this.deleteAction();
			this.getParent().updateIndexes();
			this.handleCheckListChanges();
		}
		getNotificationBalloon(action, data) {
			const actions = [];
			let content = '';
			switch (action) {
				case 'DELETE':
					{
						content = main_core.Loc.getMessage(`TASKS_CHECKLIST_NOTIFICATION_BALLOON_ACTION_${action}_${data.type}`);
						actions.push({
							title: main_core.Loc.getMessage('TASKS_CHECKLIST_NOTIFICATION_BALLOON_CANCEL'),
							events: {
								click: (event, balloon) => {
									balloon.close();
									this.restore();
									this.handleCheckListChanges();
									this.handleTaskOptions();
								}
							}
						});
						break;
					}
				case 'DELETE_SELECTED':
					{
						content = main_core.Loc.getMessage(`TASKS_CHECKLIST_NOTIFICATION_BALLOON_ACTION_${action}_ITEMS`);
						actions.push({
							title: main_core.Loc.getMessage('TASKS_CHECKLIST_NOTIFICATION_BALLOON_CANCEL'),
							events: {
								click: (event, balloon) => {
									balloon.close();
									data.items.forEach(item => {
										item.restore();
										item.handleCheckListChanges();
									});
									this.handleTaskOptions();
								}
							}
						});
						break;
					}
				case 'AUDITOR_ADDED':
				case 'ACCOMPLICE_ADDED':
					{
						let image = '';
						if (data.avatar) {
							image = main_core.Tag.render`
						<img class="tasks-checklist-notification-balloon-avatar-img" src="${encodeURI(data.avatar)}" alt=""/>
					`;
						}
						content = main_core.Tag.render`
					<div class="tasks-checklist-notification-balloon-message-container">
						<div class="tasks-checklist-notification-balloon-avatar">
							${image}
						</div>
						<span class="tasks-checklist-notification-balloon-message">
							${main_core.Loc.getMessage(`TASKS_CHECKLIST_NOTIFICATION_BALLOON_ACTION_${action}`)}
						</span>
					</div>
				`;
						break;
					}
			}
			BX.loadExt('ui.notification').then(() => {
				BX.UI.Notification.Center.notify({
					content,
					actions
				});
			});
		}
		onToAnotherCheckListClick(e) {
			this.getMoveMenuController()?.openDestinations({
				ownerNode: this,
				trigger: e.currentTarget
			});
		}
		moveToNewCheckList(number, mode = 'row') {
			return this.moveToNewCheckListWithOutcome(number, mode).then(outcome => outcome.changed === true);
		}
		moveToNewCheckListWithOutcome(number, mode = 'row') {
			const createEmptyOutcome = () => ({
				changed: false,
				count: 0,
				focusNode: null
			});
			const rootNode = this.getRootNode();
			if (rootNode.moveToNewCheckListPromise !== null || mode !== 'row' && mode !== 'group') {
				return Promise.resolve(createEmptyOutcome());
			}
			const canMove = mode === 'group' ? rootNode.checkCanMoveSelectedItems() : this.checkCanMoveToNewCheckList();
			if (!canMove || rootNode.checkCanAdd() !== true) {
				return Promise.resolve(createEmptyOutcome());
			}
			const title = `${main_core.Loc.getMessage('TASKS_CHECKLIST_NEW_CHECKLIST_TITLE')}`.replace('#ITEM_NUMBER#', number);
			const newCheckList = new rootNode.class({
				TITLE: title
			});
			const lifecycleOwner = rootNode.lifecycleOwner;
			const removeCreatedCheckList = () => {
				if (newCheckList.getParent() !== rootNode || !rootNode.getDescendants().includes(newCheckList) || newCheckList.getDescendantsCount() !== 0) {
					return false;
				}
				rootNode.remove(newCheckList);
				rootNode.updateCounts();
				rootNode.updateProgress();
				rootNode.updateIndexes();
				const container = newCheckList.getContainer();
				if (container) {
					main_core.Dom.remove(container);
				}
				newCheckList.disposeRuntimeResources();
				newCheckList.setParent(null);
				lifecycleOwner?.unregisterDiscardedModel?.(newCheckList);
				if (!rootNode.disposed) {
					rootNode.updateMoveTriggerStates();
				}
				return true;
			};
			let cancelMove;
			const cancellationPromise = new Promise(resolve => {
				cancelMove = () => {
					if (rootNode.moveToNewCheckListCancel !== cancelMove) {
						return;
					}
					rootNode.moveToNewCheckListCancel = null;
					removeCreatedCheckList();
					resolve(createEmptyOutcome());
				};
			});
			let movePromise;
			try {
				const operationPromise = rootNode.addCheckListItem(newCheckList).then(addedCheckList => {
					const sourceIsLive = this.disposed === false && this.getRootNode() === rootNode && rootNode.containsNode(this);
					const checkListIsLive = addedCheckList === newCheckList && newCheckList.disposed === false && newCheckList.getParent() === rootNode && rootNode.containsNode(newCheckList);
					const lifecycleIsLive = rootNode.disposed === false && rootNode.lifecycleOwner === lifecycleOwner && this.lifecycleOwner === lifecycleOwner && newCheckList.lifecycleOwner === lifecycleOwner && (lifecycleOwner === null || lifecycleOwner.destroyed !== true && typeof lifecycleOwner.getTreeStructure === 'function' && lifecycleOwner.getTreeStructure() === rootNode);
					if (!sourceIsLive || !checkListIsLive || !lifecycleIsLive) {
						removeCreatedCheckList();
						return createEmptyOutcome();
					}
					let outcome;
					if (mode === 'group') {
						outcome = rootNode.moveSelectedItemsToCheckList(newCheckList);
					} else {
						const changed = this.moveToCheckList(newCheckList);
						outcome = {
							changed,
							count: changed ? 1 : 0,
							focusNode: changed ? this : null
						};
						const input = this.input;
						if (changed && this.updateMode === true && input !== null && input.isConnected === true && this.container?.querySelector(`#text_${this.getNodeId()}`) === input) {
							this.handleUpdateEnding();
						}
					}
					if (!outcome.changed) {
						removeCreatedCheckList();
					}
					return outcome;
				}).catch(() => {
					removeCreatedCheckList();
					return createEmptyOutcome();
				});
				movePromise = Promise.race([operationPromise, cancellationPromise]).finally(() => {
					if (rootNode.moveToNewCheckListPromise === movePromise) {
						rootNode.moveToNewCheckListPromise = null;
					}
					if (rootNode.moveToNewCheckListCancel === cancelMove) {
						rootNode.moveToNewCheckListCancel = null;
					}
					if (!rootNode.disposed) {
						rootNode.updateMoveTriggerStates();
					}
				});
			} catch {
				removeCreatedCheckList();
				return Promise.resolve(createEmptyOutcome());
			}
			rootNode.moveToNewCheckListPromise = movePromise;
			rootNode.moveToNewCheckListCancel = cancelMove;
			return movePromise;
		}
		processMemberSelect(member) {
			if (this.checkSelectedItems()) {
				this.runForEachSelectedItem(selectedItem => {
					const title = selectedItem.fields.getTitle();
					const space = title.slice(-1) === ' ' ? '' : ' ';
					const newTitle = `${title}${space}${member.nameFormatted}`;
					selectedItem.fields.addMember(member);
					selectedItem.updateTitle(main_core.Text.decode(newTitle));
					selectedItem.updateTitleNode();
				});
				return;
			}
			const inputText = this.input.value;
			const mentioned = +this.mentioned;
			const start = this.inputCursorPosition.start || 0;
			const startSpace = start === 0 || start - mentioned === 0 || inputText.charAt(start - mentioned - 1) === ' ' ? '' : ' ';
			const endSpace = inputText.charAt(start) === ' ' ? '' : ' ';
			this.fields.addMember(member);
			const newInputText = `${inputText.slice(0, start - mentioned)}${startSpace}${main_core.Text.decode(member.nameFormatted)}${endSpace}`;
			this.inputCursorPosition.start = newInputText.length;
			this.inputCursorPosition.end = newInputText.length;
			this.input.value = `${newInputText}${inputText.slice(start)}`;
			this.mentioned = false;
			this.retrieveFocus();
		}
		onSocNetSelectorAuditorSelected(auditor) {
			const type = 'auditor';
			const userData = this.prepareUserData(auditor);
			const resultAuditor = {
				...userData,
				type
			};
			const notificationAction = `${type.toUpperCase()}_ADDED`;
			const notificationData = {
				avatar: auditor.avatar
			};
			this.processMemberSelect(resultAuditor);
			this.getNotificationBalloon(notificationAction, notificationData);
			main_core_events.EventEmitter.emit('BX.Tasks.CheckListItem:auditorAdded', userData);
			this.emitCheckListChanged('addAuditor');
		}
		onSocNetSelectorAccompliceSelected(accomplice) {
			const type = 'accomplice';
			const userData = this.prepareUserData(accomplice);
			const resultAccomplice = {
				...userData,
				type
			};
			const notificationAction = `${type.toUpperCase()}_ADDED`;
			const notificationData = {
				avatar: accomplice.avatar
			};
			this.processMemberSelect(resultAccomplice);
			this.getNotificationBalloon(notificationAction, notificationData);
			main_core_events.EventEmitter.emit('BX.Tasks.CheckListItem:accompliceAdded', userData);
			this.emitCheckListChanged('addAccomplice');
		}
		prepareUserData(user) {
			const customData = user.getCustomData();
			const entityType = user.getEntityType();
			return {
				avatar: user.avatar,
				description: '',
				entityType: 'U',
				id: user.getId(),
				name: customData.get('name'),
				lastName: customData.get('lastName'),
				email: customData.get('email'),
				nameFormatted: main_core.Text.encode(user.getTitle()),
				networkId: '',
				type: {
					crmemail: false,
					extranet: entityType === 'extranet',
					email: entityType === 'email',
					network: entityType === 'network'
				},
				isCollaber: entityType === 'collaber'
			};
		}
		getMemberSelector(e, memberType = 'auditor', mentioned = false) {
			if (!this.checkCanAddAccomplice()) {
				return;
			}
			const typeFunctionMap = {
				auditor: this.onSocNetSelectorAuditorSelected.bind(this),
				accomplice: this.onSocNetSelectorAccompliceSelected.bind(this)
			};
			const typeFunction = typeFunctionMap[memberType] || typeFunctionMap.auditor;
			const targetNode = e.currentTarget;
			const rootNode = this.getRootNode();
			const editorPanelController = rootNode.getEditorPanelController();
			const editorPanelContext = editorPanelController?.captureAsyncContext(targetNode) || null;
			const isEditorPanelContextCurrent = () => {
				return !editorPanelController || rootNode.getEditorPanelController() === editorPanelController && editorPanelController.isAsyncContextCurrent(editorPanelContext, targetNode);
			};
			if (editorPanelController && !editorPanelContext) {
				return;
			}
			this.isSelectorLoading = true;
			main_core.Runtime.loadExtension('ui.entity-selector').then(exports => {
				if (!isEditorPanelContextCurrent()) {
					this.isSelectorLoading = false;
					return;
				}
				const {
					Dialog
				} = exports;
				let dialog = null;
				const releaseDialog = destroy => {
					const currentDialog = dialog;
					if (!currentDialog) {
						return;
					}
					dialog = null;
					rootNode.releaseEditorPanelOverlay(currentDialog);
					if (destroy && currentDialog.destroyed !== true && typeof currentDialog.destroy === 'function') {
						currentDialog.destroy();
					}
				};
				dialog = new Dialog({
					targetNode,
					enableSearch: true,
					multiple: false,
					entities: [{
						id: 'user',
						options: {
							inviteGuestLink: false,
							inviteEmployeeLink: false,
							emailUsers: true,
							networkUsers: this.optionManager.isNetworkEnabled,
							extranetUsers: true,
							analyticModuleName: 'task'
						}
					}],
					events: {
						'onLoad': event => {
							this.isSelectorLoading = false;
						},
						'Item:onSelect': event => {
							this.isSelectorLoading = false;
							this.mentioned = mentioned;
							this.retrieveFocus();
							const {
								item: selectedItem
							} = event.getData();
							typeFunction(selectedItem);
						},
						'onHide': () => releaseDialog(true),
						'onDestroy': () => releaseDialog(false)
					}
				});
				if (!isEditorPanelContextCurrent()) {
					this.isSelectorLoading = false;
					releaseDialog(true);
					return;
				}
				dialog.show();
				rootNode.ownEditorPanelOverlay(dialog);
			});
		}
		onAddAuditorClick(e) {
			this.getMemberSelector(e, 'auditor');
		}
		onAddAccompliceClick(e) {
			this.getMemberSelector(e, 'accomplice');
		}
		getDiskUploadMenuUID() {
			const instanceId = this.lifecycleOwner?.getInstanceId?.() || 'detached';
			return `${instanceId}-${this.getNodeId()}`;
		}
		bindDiskFileDialogControl(UID, uploadMenu, anchorElement) {
			if (typeof uploadMenu?.getUploader !== 'function') {
				return;
			}
			this.diskUploadMenuRegistration = {
				UID,
				uploadMenu,
				globalObject: this.getOwnerGlobal()
			};
			const link = this.filesLoaderPopup?.contentContainer?.querySelector('.diskuf-selector-link');
			const control = link?.closest('.diskuf-extended-item') || null;
			if (!control || !this.filesLoaderPopup.contentContainer.contains(control)) {
				this.unbindDiskFileDialogControl();
				return;
			}
			if (this.diskFileDialogControl !== control) {
				this.unbindDiskFileDialogControl();
				this.diskFileDialogControl = control;
				main_core.Event.bind(this.diskFileDialogControl, 'click', this.diskFileDialogClickHandler, true);
			}
			this.diskFileDialogAnchor = anchorElement;
		}
		releaseDiskUploadMenu() {
			if (!this.diskUploadMenuRegistration) {
				return;
			}
			const {
				UID,
				uploadMenu,
				globalObject
			} = this.diskUploadMenuRegistration;
			try {
				if (typeof globalObject?.Disk?.UF?.remove === 'function') {
					globalObject.Disk.UF.remove(UID, uploadMenu);
				} else {
					this.destroyDiskUploader(uploadMenu);
				}
			} catch {} finally {
				this.diskUploadMenuRegistration = null;
			}
		}
		destroyDiskUploader(uploadMenu) {
			const uploader = typeof uploadMenu?.getUploader === 'function' ? uploadMenu.getUploader() : null;
			if (typeof uploader?.destroy !== 'function' || uploader.isDestroyed?.() === true) {
				return;
			}

			// keep already uploaded files on the server: the default is the opposite
			uploader.destroy({
				removeFilesFromServer: false
			});
		}
		unbindDiskFileDialogControl() {
			if (this.diskFileDialogControl) {
				main_core.Event.unbind(this.diskFileDialogControl, 'click', this.diskFileDialogClickHandler, true);
			}
			this.diskFileDialogControl = null;
			this.diskFileDialogAnchor = null;
		}
		isDiskFileDialogContextCurrent(runtimeGeneration, treeStructure, editorPanelController, asyncContext) {
			return !this.disposed && this.runtimeGeneration === runtimeGeneration && this.getRootNode() === treeStructure && treeStructure.getEditorPanelController() === editorPanelController && editorPanelController.isAsyncContextCurrent(asyncContext, this.diskFileDialogAnchor);
		}
		isDiskFileDialogLeaseCurrent(lease) {
			return !lease.finished && lease.valid && lease.state.activeLease === lease && this.isDiskFileDialogContextCurrent(lease.runtimeGeneration, lease.treeStructure, lease.editorPanelController, lease.asyncContext);
		}
		onDiskFileDialogClick(event) {
			event.preventDefault();
			event.stopImmediatePropagation();
			this.onAttachmentsLoaderMenuItemClick();
			const uploadMenu = this.diskUploadMenuRegistration?.uploadMenu;
			if (this.disposed || typeof uploadMenu?.getUploader !== 'function') {
				return;
			}
			const treeStructure = this.getRootNode();
			const editorPanelController = treeStructure.getEditorPanelController();
			const asyncContext = editorPanelController?.captureAsyncContext(this.diskFileDialogAnchor);
			if (!asyncContext) {
				return;
			}
			this.enqueueDiskFileDialogLease({
				treeStructure,
				editorPanelController,
				asyncContext,
				uploader: uploadMenu.getUploader()
			});
		}
		enqueueDiskFileDialogLease(options) {
			const {
				treeStructure,
				editorPanelController,
				asyncContext,
				uploader
			} = options;
			const ownerDocument = asyncContext.context.ownerDocument;
			const ownerWindow = ownerDocument.defaultView;
			const isLexicalRealm = ownerWindow === window || ownerDocument === document;
			const globalObject = ownerWindow?.BX || (isLexicalRealm ? BX : null);
			const runtime = globalObject?.Runtime || (isLexicalRealm ? main_core.Runtime : null);
			if (!globalObject || typeof runtime?.loadExtension !== 'function') {
				return;
			}
			const AbortControllerClass = ownerWindow?.AbortController || (isLexicalRealm ? window.AbortController : null);
			const state = getDiskFileDialogState(globalObject);
			const generation = ++state.generation;
			let resolveCompletion;
			const completion = new Promise(resolve => {
				resolveCompletion = resolve;
			});
			const lease = {
				generation,
				state,
				globalObject,
				runtime,
				ownerDocument,
				ownerWindow,
				bridgeUploader: !isLexicalRealm,
				owner: this,
				treeStructure,
				editorPanelController,
				asyncContext,
				runtimeGeneration: this.runtimeGeneration,
				uploader,
				dialogId: treeStructure.getEditorPanelOverlayId(`disk-file-dialog-${this.getNodeId()}-${generation}`),
				status: 'pending',
				valid: true,
				finished: false,
				helperInvoked: false,
				popupWindow: null,
				dialogSession: null,
				callback: null,
				previousCallback: null,
				openDialogWrapper: null,
				originalOpenDialog: null,
				abortController: typeof AbortControllerClass === 'function' ? new AbortControllerClass() : null,
				completion,
				resolveCompletion
			};
			const previousLease = state.activeLease;
			state.activeLease = lease;
			this.diskFileDialogLease = lease;
			invalidateDiskFileDialogLease(previousLease);
			const startLease = () => {
				if (!this.isDiskFileDialogLeaseCurrent(lease)) {
					finishDiskFileDialogLease(lease);
					return null;
				}
				try {
					return this.startDiskFileDialogLease(lease);
				} catch {
					finishDiskFileDialogLease(lease);
					return null;
				}
			};
			state.queue = state.queue.then(startLease, startLease);
		}
		startDiskFileDialogLease(lease) {
			lease.status = 'opening';
			lease.runtime.loadExtension('disk.uploader.user-field-widget').then(exports => {
				if (!this.isDiskFileDialogLeaseCurrent(lease) || typeof exports.openDiskFileDialog !== 'function') {
					finishDiskFileDialogLease(lease);
					return;
				}
				lease.helperInvoked = true;
				try {
					const dialogOptions = {
						dialogId: lease.dialogId,
						signal: lease.abortController?.signal,
						isCurrent: () => this.isDiskFileDialogLeaseCurrent(lease),
						onOpen: () => this.handleDiskFileDialogLeaseOpen(lease),
						onClose: () => finishDiskFileDialogLease(lease),
						onError: () => finishDiskFileDialogLease(lease)
					};
					if (lease.bridgeUploader) {
						dialogOptions.onSelect = (...selection) => {
							this.addDiskFileDialogSelectedItems(lease.uploader, selection[2]);
						};
					} else {
						dialogOptions.uploader = lease.uploader;
					}
					const dialogSession = exports.openDiskFileDialog(dialogOptions);
					if (isDiskFileDialogSession(dialogSession)) {
						lease.dialogSession = dialogSession;
						if (!this.isDiskFileDialogLeaseCurrent(lease)) {
							closeDiskFileDialogLeaseSession(lease);
						} else {
							lease.treeStructure.ownEditorPanelOverlay(dialogSession);
						}
					}
				} catch {
					finishDiskFileDialogLease(lease);
				}
			}, () => finishDiskFileDialogLease(lease));
			return lease.completion;
		}
		addDiskFileDialogSelectedItems(uploader, selectedItems) {
			if (typeof uploader?.addFile !== 'function') {
				return;
			}
			Object.values(selectedItems).forEach(item => {
				uploader.addFile(item.id, {
					name: item.name,
					preload: true
				});
			});
		}
		handleDiskFileDialogLeaseOpen(lease) {
			if (!this.isDiskFileDialogLeaseCurrent(lease)) {
				finishDiskFileDialogLease(lease);
				return;
			}
			if (lease.dialogSession) {
				this.completeDiskFileDialogLeaseOpening(lease);
				return;
			}
			const diskFileDialog = getDiskFileDialog(lease);
			lease.previousCallback = diskFileDialog?.obCallback?.[lease.dialogId] || null;
			if (typeof diskFileDialog?.openDialog === 'function') {
				lease.originalOpenDialog = diskFileDialog.openDialog;
				lease.openDialogWrapper = function (dialogId) {
					if (dialogId === lease.dialogId && !lease.owner.isDiskFileDialogLeaseCurrent(lease)) {
						finishDiskFileDialogLease(lease);
						return null;
					}
					const previousPopupWindow = getDiskFileDialog(lease)?.popupWindow || null;
					const result = lease.originalOpenDialog.apply(this, arguments);
					const popupWindow = getDiskFileDialog(lease)?.popupWindow || null;
					if (dialogId === lease.dialogId && popupWindow && popupWindow !== previousPopupWindow) {
						lease.popupWindow = popupWindow;
					}
					return result;
				};
				diskFileDialog.openDialog = lease.openDialogWrapper;
			}
			Promise.resolve().then(() => this.completeDiskFileDialogLeaseOpening(lease));
		}
		completeDiskFileDialogLeaseOpening(lease) {
			if (lease.dialogSession) {
				const popupContainer = lease.dialogSession.getContainer();
				if (!lease.valid || lease.state.activeLease !== lease || !popupContainer || popupContainer.ownerDocument !== lease.ownerDocument || !this.isDiskFileDialogContextCurrent(lease.runtimeGeneration, lease.treeStructure, lease.editorPanelController, lease.asyncContext)) {
					closeDiskFileDialogLeaseSession(lease);
					return;
				}
				lease.status = 'open';
				this.diskFileDialogLease = lease;
				lease.treeStructure.ownEditorPanelOverlay(lease.dialogSession, popupContainer);
				return;
			}
			restoreDiskFileDialogOpen(lease);
			captureDiskFileDialogCallback(lease);
			if (lease.finished) {
				cleanupDiskFileDialogCallback(lease);
				return;
			}
			const diskFileDialog = getDiskFileDialog(lease);
			const popupContainer = lease.popupWindow?.getPopupContainer?.() || null;
			if (!lease.callback || !lease.popupWindow) {
				if (lease.popupWindow && diskFileDialog?.popupWindow === lease.popupWindow) {
					closeDiskFileDialogLeasePopup(lease);
				} else {
					finishDiskFileDialogLease(lease);
				}
				return;
			}
			if (!lease.valid || lease.state.activeLease !== lease || diskFileDialog?.popupWindow !== lease.popupWindow || !popupContainer || popupContainer.ownerDocument !== lease.ownerDocument || !this.isDiskFileDialogContextCurrent(lease.runtimeGeneration, lease.treeStructure, lease.editorPanelController, lease.asyncContext)) {
				closeDiskFileDialogLeasePopup(lease);
				return;
			}
			lease.status = 'open';
			this.diskFileDialogLease = lease;
			lease.treeStructure.ownEditorPanelOverlay(lease.popupWindow, popupContainer);
		}
		closeDiskFileDialog() {
			invalidateDiskFileDialogLease(this.diskFileDialogLease);
		}
		onUploadAttachmentClick(e) {
			const nodeId = this.getNodeId();
			const diskUploadMenuUID = this.getDiskUploadMenuUID();
			const anchorElement = e.currentTarget;
			this.filesLoaderAnchor = anchorElement;
			const {
				prefix,
				diskUrls
			} = this.optionManager;
			const {
				urlSelect,
				urlRenameFile,
				urlDeleteFile,
				urlUpload
			} = diskUrls;
			const ownerGlobal = this.getOwnerGlobal();
			if (this.filesLoaderPopup === null) {
				this.filesLoaderPopup = new ownerGlobal.PopupWindow({
					ariaLabel: main_core.Loc.getMessage('TASKS_CHECKLIST_EDITOR_PANEL_ADD_ATTACHMENT') || main_core.Loc.getMessage('TASKS_CHECKLIST_MOBILE_POPUP_MENU_ADD_FILE') || '',
					content: this.getAttachmentsLoaderLayout(),
					bindElement: anchorElement,
					targetContainer: this.getOwnerDocument().body,
					offsetLeft: anchorElement.offsetWidth / 2,
					autoHide: true,
					closeByEsc: true,
					angle: true,
					events: {
						onPopupClose: this.attachmentsLoaderPopupCloseHandler
					}
				});
			} else {
				this.filesLoaderPopup.setBindElement(anchorElement);
			}
			this.filesLoaderPopup.show();
			this.getRootNode().ownEditorPanelOverlay(this.filesLoaderPopup);
			const diskUploadMenu = ownerGlobal.Disk.UF.add({
				UID: diskUploadMenuUID,
				controlName: `${prefix}[${nodeId}][UF_CHECKLIST_FILES][]`,
				hideSelectDialog: false,
				urlSelect,
				urlRenameFile,
				urlDeleteFile,
				urlUpload
			});
			this.bindDiskFileDialogControl(diskUploadMenuUID, diskUploadMenu, anchorElement);
			this.prepareAttachmentsLoaderControls();
			ownerGlobal.onCustomEvent(this.filesLoaderPopup.contentContainer.querySelector('#files_chooser'), 'DiskLoadFormController', ['show']);
		}
		getAttachmentsLoaderControls() {
			const contentContainer = this.filesLoaderPopup?.contentContainer;
			if (!contentContainer) {
				return [];
			}
			return [contentContainer.querySelector('.diskuf-fileUploader')?.closest('.diskuf-extended-item'), contentContainer.querySelector('.diskuf-selector-link')?.closest('.diskuf-extended-item'), contentContainer.querySelector('.diskuf-selector-link-cloud')?.closest('.diskuf-extended-item')].filter((control, index, controls) => control && controls.indexOf(control) === index);
		}
		prepareAttachmentsLoaderControls() {
			this.releaseAttachmentsLoaderControls();
			this.filesLoaderControls = this.getAttachmentsLoaderControls();
			if (this.filesLoaderControls.length === 0) {
				return;
			}
			this.filesLoaderControls.forEach(control => {
				control.setAttribute('role', 'button');
				control.setAttribute('data-checklist-attachment-source', 'true');
				control.tabIndex = 0;
				main_core.Event.bind(control, 'keydown', this.attachmentsLoaderKeyDownHandler);
			});
			const firstControl = this.filesLoaderControls.find(control => ui_a11y.InteractivityChecker.isFocusable(control));
			if (!firstControl) {
				return;
			}
			const focusZoneContainer = this.filesLoaderControls[0].parentElement;
			this.filesLoaderFocusZone = new ui_a11y.FocusZone(focusZoneContainer, {
				bindKeys: ui_a11y.FocusKeys.ArrowVertical | ui_a11y.FocusKeys.HomeAndEnd,
				focusOutBehavior: 'wrap',
				focusInStrategy: () => this.filesLoaderControls.find(control => ui_a11y.InteractivityChecker.isFocusable(control)) || null,
				focusableElementFilter: element => element.hasAttribute('data-checklist-attachment-source')
			});
			this.filesLoaderFocusZone.activate();
			ui_a11y.FocusNavigator.focusTarget(firstControl, {
				preventScroll: true
			});
		}
		deactivateAttachmentsLoaderFocusZone() {
			this.filesLoaderFocusZone?.deactivate();
			this.filesLoaderFocusZone = null;
		}
		releaseAttachmentsLoaderControls() {
			this.deactivateAttachmentsLoaderFocusZone();
			this.filesLoaderControls.forEach(control => {
				main_core.Event.unbind(control, 'keydown', this.attachmentsLoaderKeyDownHandler);
				control.removeAttribute('role');
				control.removeAttribute('data-checklist-attachment-source');
				control.removeAttribute('tabindex');
			});
			this.filesLoaderControls = [];
		}
		onAttachmentsLoaderKeyDown(event) {
			if (!this.filesLoaderControls.includes(event.currentTarget)) {
				return;
			}
			if (event.key === 'Tab') {
				event.preventDefault();
				event.stopPropagation();
				this.suppressFilesLoaderFocusRestore = true;
				this.filesLoaderPopup?.close();
				this.suppressFilesLoaderFocusRestore = false;
				if (!this.getRootNode().getEditorPanelController()?.moveFocusAfterToolbar(event.shiftKey)) {
					this.restoreAttachmentsLoaderAnchor();
				}
				return;
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				this.filesLoaderPopup?.close();
				return;
			}
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
				event.preventDefault();
				event.stopPropagation();
				event.currentTarget.click();
				this.filesLoaderPopup?.close();
			}
		}
		onAttachmentsLoaderPopupClose() {
			const contentContainer = this.filesLoaderPopup?.contentContainer;
			const activeElement = contentContainer ? ui_a11y.FocusNavigator.getActiveElement(contentContainer) : null;
			const focusWasOwned = Boolean(activeElement && contentContainer?.contains(activeElement));
			this.deactivateAttachmentsLoaderFocusZone();
			if (!this.suppressFilesLoaderFocusRestore && focusWasOwned) {
				this.restoreAttachmentsLoaderAnchor();
			}
		}
		restoreAttachmentsLoaderAnchor() {
			if (this.disposed || !this.filesLoaderAnchor?.isConnected || this.filesLoaderAnchor.disabled || !ui_a11y.InteractivityChecker.isFocusable(this.filesLoaderAnchor)) {
				return false;
			}
			ui_a11y.FocusNavigator.focusTarget(this.filesLoaderAnchor, {
				preventScroll: true
			});
			return true;
		}
		onDeleteAttachmentClick(fileId) {
			this.fields.removeAttachment(fileId);
			main_core.Dom.remove(this.getAttachmentsContainer().querySelector(`#disk-attach-${fileId}`));
			this.emitCheckListChanged('deleteAttachment');
		}
		createPanelElement(tagName, className) {
			const element = this.getOwnerDocument().createElement(tagName);
			element.className = className;
			return element;
		}
		createPanelActionButton(action, className, labelKey, handler, options = {}) {
			const button = this.createPanelElement('button', 'tasks-checklist-item-editor-panel-btn');
			const icon = this.createPanelElement('span', 'tasks-checklist-item-editor-panel-icon');
			const label = main_core.Loc.getMessage(labelKey) || main_core.Loc.getMessage(options.fallbackLabelKey) || '';
			button.type = 'button';
			icon.setAttribute('aria-hidden', 'true');
			if (action === 'important') {
				main_core.Dom.append(new ui_iconSet_api_core.Icon({
					icon: options.pressed === 'true' ? ui_iconSet_api_core.Outline.FIRE_SOLID : ui_iconSet_api_core.Outline.FIRE,
					size: 20,
					color: 'var(--tasks-checklist-important-paint)'
				}).render(), icon);
			}
			main_core.Dom.addClass(button, className);
			button.setAttribute('data-checklist-panel-action', action);
			button.setAttribute('data-testid', `tasks-checklist-panel-${action}`);
			button.setAttribute('aria-label', label);
			button.disabled = Boolean(options.disabled);
			main_core.Event.bind(button, 'click', handler);
			main_core.Dom.append(icon, button);
			if (typeof options.pressed !== 'undefined') {
				button.setAttribute('aria-pressed', options.pressed);
			}
			if (options.selected) {
				main_core.Dom.addClass(button, 'tasks-checklist-item-editor-panel-btn-important-selected');
			}
			if (options.text) {
				const text = this.createPanelElement('span', 'tasks-checklist-item-editor-panel-text');
				text.textContent = options.text;
				main_core.Dom.append(text, button);
			}
			return button;
		}
		getPanelSeparator() {
			const separator = this.createPanelElement('div', 'tasks-checklist-item-editor-panel-separator');
			separator.setAttribute('role', 'presentation');
			separator.setAttribute('aria-hidden', 'true');
			return separator;
		}
		getPanelActionItems() {
			const selectedItems = this.getRootNode().getSelectedItems();
			return selectedItems.length > 0 ? selectedItems : [this];
		}
		getPanelImportantState() {
			const items = this.getPanelActionItems();
			const importantCount = items.filter(item => item.fields.getIsImportant()).length;
			if (importantCount === 0) {
				return 'false';
			}
			return importantCount === items.length ? 'true' : 'mixed';
		}
		checkCanIndentPanelItems() {
			if (!this.checkSelectedItems()) {
				return this.checkCanIndent();
			}
			return this.getRootNode().checkCanMoveSelectedItems() && this.getPanelActionItems().some(item => item.checkCanTabIn());
		}
		checkCanOutdentPanelItems() {
			if (!this.checkSelectedItems()) {
				return this.checkCanOutdent();
			}
			return this.getRootNode().checkCanMoveSelectedItems() && this.getPanelActionItems().some(item => item.checkCanTabOut());
		}
		getPanelBodyLayout() {
			const panel = this.createPanelElement('div', 'tasks-checklist-item-editor-panel');
			panel.setAttribute('data-testid', 'tasks-checklist-panel');
			const actionItems = this.getPanelActionItems();
			const hasSelectedItems = this.checkSelectedItems();
			const canUpdate = actionItems.every(item => item.checkCanUpdate());
			const canRemove = actionItems.every(item => item.checkCanRemove());
			const importantState = this.getPanelImportantState();
			if (this.isTaskRoot() || this.isCheckList()) {
				main_core.Dom.addClass(panel, 'tasks-checklist-item-editor-group-panel');
			}
			if (this.checkCanAddAccomplice()) {
				main_core.Dom.append(this.createPanelActionButton('add-auditor', 'tasks-checklist-item-editor-panel-btn-auditor', 'TASKS_CHECKLIST_EDITOR_PANEL_ADD_AUDITOR', this.onAddAuditorClick.bind(this), {
					fallbackLabelKey: 'TASKS_CHECKLIST_PANEL_AUDITOR',
					text: `+ ${main_core.Loc.getMessage('TASKS_CHECKLIST_PANEL_AUDITOR') || ''}`
				}), panel);
				main_core.Dom.append(this.getPanelSeparator(), panel);
				main_core.Dom.append(this.createPanelActionButton('add-accomplice', 'tasks-checklist-item-editor-panel-btn-accomplice', 'TASKS_CHECKLIST_EDITOR_PANEL_ADD_ACCOMPLICE', this.onAddAccompliceClick.bind(this), {
					fallbackLabelKey: 'TASKS_CHECKLIST_PANEL_ACCOMPLICE',
					text: `+ ${main_core.Loc.getMessage('TASKS_CHECKLIST_PANEL_ACCOMPLICE') || ''}`
				}), panel);
			}
			if (!this.isCheckList()) {
				if (this.checkCanAddAccomplice()) {
					main_core.Dom.append(this.getPanelSeparator(), panel);
				}
				if (!hasSelectedItems) {
					main_core.Dom.append(this.createPanelActionButton('add-attachment', 'tasks-checklist-item-editor-panel-btn-attachment', 'TASKS_CHECKLIST_EDITOR_PANEL_ADD_ATTACHMENT', this.onUploadAttachmentClick.bind(this), {
						disabled: !canUpdate,
						fallbackLabelKey: 'TASKS_CHECKLIST_MOBILE_POPUP_MENU_ADD_FILE'
					}), panel);
				}
				main_core.Dom.append(this.createPanelActionButton('indent', 'tasks-checklist-item-editor-panel-btn-tabin', 'TASKS_CHECKLIST_EDITOR_PANEL_INDENT', this.onTabInClick.bind(this), {
					disabled: !this.checkCanIndentPanelItems(),
					fallbackLabelKey: 'TASKS_CHECKLIST_MOBILE_POPUP_MENU_TAB_IN'
				}), panel);
				main_core.Dom.append(this.createPanelActionButton('outdent', 'tasks-checklist-item-editor-panel-btn-tabout', 'TASKS_CHECKLIST_EDITOR_PANEL_OUTDENT', this.onTabOutClick.bind(this), {
					disabled: !this.checkCanOutdentPanelItems(),
					fallbackLabelKey: 'TASKS_CHECKLIST_MOBILE_POPUP_MENU_TAB_OUT'
				}), panel);
				main_core.Dom.append(this.getPanelSeparator(), panel);
				main_core.Dom.append(this.createPanelActionButton('important', 'tasks-checklist-item-editor-panel-btn-important', 'TASKS_CHECKLIST_EDITOR_PANEL_IMPORTANT', this.onImportantClick.bind(this), {
					disabled: !canUpdate,
					fallbackLabelKey: 'TASKS_CHECKLIST_PANEL_IMPORTANT',
					pressed: importantState,
					selected: importantState === 'true',
					text: main_core.Loc.getMessage('TASKS_CHECKLIST_PANEL_IMPORTANT') || ''
				}), panel);
				main_core.Dom.append(this.getPanelSeparator(), panel);
				const moveButton = this.createPanelActionButton('move-to-checklist', 'tasks-checklist-item-editor-panel-btn-checklist', 'TASKS_CHECKLIST_EDITOR_PANEL_MOVE_TO_CHECKLIST', this.onToAnotherCheckListClick.bind(this), {
					disabled: !canUpdate || !this.checkHasDestinationMoveCommands(),
					fallbackLabelKey: 'TASKS_CHECKLIST_PANEL_TO_ANOTHER_CHECKLIST',
					text: main_core.Loc.getMessage('TASKS_CHECKLIST_PANEL_TO_ANOTHER_CHECKLIST') || ''
				});
				this.applyMoveTriggerMenuSemantics(moveButton, hasSelectedItems ? 'group' : 'destinations');
				main_core.Dom.append(moveButton, panel);
				main_core.Dom.append(this.getPanelSeparator(), panel);
				main_core.Dom.append(this.createPanelActionButton('remove', 'tasks-checklist-item-editor-panel-btn-remove', hasSelectedItems ? 'TASKS_CHECKLIST_EDITOR_PANEL_REMOVE_SELECTED_ITEMS' : 'TASKS_CHECKLIST_EDITOR_PANEL_REMOVE_ITEM', this.onDeleteClick.bind(this), {
					disabled: !canRemove,
					fallbackLabelKey: 'TASKS_CHECKLIST_MOBILE_POPUP_MENU_REMOVE'
				}), panel);
			}
			return panel;
		}
		updateTitle(text) {
			this.fields.setTitle(text);
		}
		updateTitleNode() {
			main_core.Dom.replace(this.getTitleNodeContainer(), this.getTitleLayout());
		}
		getTitleLayout() {
			const {
				userPath
			} = this.optionManager;
			const escapeRegExp = string => string.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
			let title = this.fields.getTitle();
			title = this.isCheckList() ? CheckListItem.getDefaultCheckListTitle(title) : title;
			this.fields.getMembers().forEach(({
				id,
				nameFormatted,
				type,
				isCollaber
			}) => {
				const regExp = new RegExp(escapeRegExp(nameFormatted), 'g');
				const url = userPath.replace('#user_id#', id).replace('#USER_ID#', id);
				title = title.replace(regExp, CheckListItem.getMemberLinkLayout(type, nameFormatted, url, isCollaber));
			});
			title = title.replace(/(https?:\/\/[^\s]+)/g, url => CheckListItem.getLinkLayout(url));
			return main_core.Tag.render`
			<div class="${this.getTitleNodeClass()}">
				${title}
			</div>
		`;
		}
		processMembersFromText() {
			const membersToDelete = [];
			this.fields.getMembers().forEach(({
				id,
				nameFormatted
			}) => {
				if (this.fields.getTitle().indexOf(nameFormatted) === -1) {
					membersToDelete.push(id);
				}
			});
			membersToDelete.forEach(id => {
				this.fields.removeMember(id);
			});
		}
		updateIndexes() {
			this.updateSortIndexes();
			this.updateDisplaySortIndexes();
		}
		updateSortIndexes() {
			let sortIndex = 0;
			this.getDescendants().forEach(descendant => {
				descendant.fields.setSortIndex(sortIndex);
				sortIndex += 1;
			});
		}
		updateDisplaySortIndexes() {
			const parentSortIndex = this.isCheckList() || this.isTaskRoot() ? '' : `${this.fields.getDisplaySortIndex()}.`;
			let localSortIndex = 0;
			this.getDescendants().forEach(descendant => {
				localSortIndex += 1;
				const newSortIndex = `${parentSortIndex}${localSortIndex}`;
				descendant.fields.setDisplaySortIndex(newSortIndex);
				if (!descendant.isCheckList()) {
					descendant.container.querySelector('.tasks-checklist-item-number').innerText = newSortIndex;
				}
				descendant.updateDisplaySortIndexes();
			});
		}
		handleTaskOptions() {
			const {
				userId,
				showCompleted,
				showOnlyMine
			} = this.optionManager;
			this.getRootNode().hideByCondition(item => {
				const isComplete = item.fields.getIsComplete();
				const hasUserInMembers = item.fields.getMembers().has(userId.toString());
				let condition;
				if (!showCompleted && showOnlyMine) {
					condition = isComplete || !hasUserInMembers;
				} else if (!showCompleted) {
					condition = isComplete;
				} else if (showOnlyMine) {
					condition = !hasUserInMembers;
				} else {
					condition = false;
				}
				return condition;
			});
			this.getRootNode().updateMoveTriggerStates();
		}
		hideByCondition(condition) {
			if (this.checkCanHide(condition)) {
				this.hide();
			} else {
				this.show();
				this.getDescendants().forEach(descendant => {
					descendant.hideByCondition(condition);
				});
			}
		}
		checkCanHide(condition) {
			if (this.isTaskRoot() || this.updateMode || main_core.Dom.hasClass(this.container, this.showClass) || !condition(this)) {
				return false;
			}
			let canHide = true;
			this.getDescendants().forEach(descendant => {
				if (!condition(descendant)) {
					canHide = false;
				} else if (canHide) {
					canHide = descendant.checkCanHide(condition);
				}
			});
			return canHide;
		}
		hide() {
			main_core.Dom.hide(this.container);
		}
		show() {
			main_core.Dom.show(this.container);
		}
		checkIsComplete() {
			let isComplete;
			if (this.isTaskRoot()) {
				isComplete = false;
			} else if (this.isCheckList()) {
				const completedCount = this.countCompletedCount(true);
				const totalCount = this.countTotalCount(true);
				isComplete = completedCount === totalCount && totalCount > 0;
			} else {
				isComplete = this.fields.getIsComplete();
			}
			return isComplete;
		}
		checkActiveUpdateExist() {
			if (this.updateMode) {
				return true;
			}
			let found = false;
			this.getDescendants().forEach(descendant => {
				if (found === false) {
					found = descendant.checkActiveUpdateExist();
				}
			});
			return found;
		}
		disableAllGroup() {
			this.getDescendants().forEach(descendant => {
				if (descendant.fields.getIsSelected()) {
					descendant.toggleGroup();
				}
			});
		}
		disableAllUpdateModes() {
			if (this.updateMode) {
				this.handleUpdateEnding();
			}
			this.getDescendants().forEach(descendant => {
				descendant.disableAllUpdateModes();
			});
		}
		rememberInputState() {
			this.input = this.container.querySelector(`#text_${this.getNodeId()}`);
			this.inputCursorPosition = CheckListItem.getInputSelection(this.input);
		}
		clearInput(e) {
			e.preventDefault();
			this.container.querySelector(`#text_${this.getNodeId()}`).value = '';
			this.retrieveFocus();
		}
		retrieveFocus() {
			if (this.input !== null && this.inputCursorPosition) {
				const {
					start,
					end
				} = this.inputCursorPosition;
				const input = this.input;
				this.scheduleRuntimeTimeout(() => {
					if (this.input !== input || !input.isConnected) {
						return;
					}
					input.focus();
					input.setSelectionRange(start, end);
				}, 10);
			}
		}
		getUpdateModeHintLayout() {
			const hint = main_core.Tag.render`
			<span class="tasks-checklist-item-editor-panel-hint" id="editHint_${this.getNodeId()}"></span>
		`;
			hint.textContent = main_core.Loc.getMessage('TASKS_CHECKLIST_EDITOR_PANEL_INPUT_HINT') || '';
			return hint;
		}
		getUpdateModeLayout() {
			const nodeId = this.getNodeId();
			if (this.isCheckList()) {
				const checkListEditor = main_core.Tag.render`
				<div class="tasks-checklist-header-name tasks-checklist-header-name-edit-mode">
					<div class="ui-ctl ui-ctl-w100 ui-ctl-textbox ui-ctl-after-icon ui-ctl-xs ui-ctl-no-padding ui-ctl-underline
								tasks-checklist-header-name-editor">
						<input class="ui-ctl-element" type="text" id="text_${nodeId}"
								 aria-describedby="editHint_${nodeId}"
								 value="${this.fields.getTitle()}"
								 onkeydown="${this.onInputKeyDown.bind(this)}"
								 onblur="${this.rememberInputState.bind(this)}"/>
						<button class="ui-ctl-after ui-ctl-icon-clear" onclick="${this.clearInput.bind(this)}"></button>
					</div>
					${this.getUpdateModeHintLayout()}
				</div>
			`;
				this.setEditControlsTestIds(checkListEditor, nodeId);
				return checkListEditor;
			}
			const progressBarLayout = new BX.UI.ProgressRound({
				value: this.fields.getCompletedCount(),
				maxValue: this.fields.getTotalCount(),
				width: 20,
				lineSize: 3,
				fill: false,
				color: BX.UI.ProgressRound.Color.PRIMARY
			});
			const itemEditor = main_core.Tag.render`
			<div class="tasks-checklist-item-inner tasks-checklist-item-new ${this.fields.getIsComplete() ? 'tasks-checklist-item-solved' : ''}">
				<div class="tasks-checklist-item-flag-block">
					<div class="tasks-checklist-item-flag">
						<label class="tasks-checklist-item-flag-element" onclick="${this.onCompleteButtonClick.bind(this)}">
							<span class="tasks-checklist-item-flag-sub-checklist-progress" aria-hidden="true">
								${progressBarLayout.getContainer()}
							</span>
							<span class="tasks-checklist-item-flag-element-decorate"></span>
						</label>
					</div>
				</div>
				<div class="tasks-checklist-item-content-block">
					<div class="ui-ctl ui-ctl-textbox ui-ctl-after-icon ui-ctl-w100">
						<input class="ui-ctl-element" type="text" id="text_${nodeId}"
								 aria-describedby="editHint_${nodeId}"
								 placeholder="${main_core.Loc.getMessage('TASKS_CHECKLIST_NEW_ITEM_PLACEHOLDER')}"
								 value="${this.fields.getTitle()}"
								 onkeydown="${this.onInputKeyDown.bind(this)}"
								 onblur="${this.rememberInputState.bind(this)}"/>
						<button class="ui-ctl-after ui-ctl-icon-clear" onclick="${this.clearInput.bind(this)}"></button>
					</div>
					${this.getUpdateModeHintLayout()}
				</div>
			</div>
		`;
			this.setEditControlsTestIds(itemEditor, nodeId);
			return itemEditor;
		}
		setEditControlsTestIds(editorLayout, nodeId) {
			editorLayout.querySelector('input.ui-ctl-element').setAttribute('data-testid', `tasks-checklist-edit-input-${nodeId}`);
			editorLayout.querySelector('button.ui-ctl-icon-clear').setAttribute('data-testid', `tasks-checklist-edit-clear-${nodeId}`);
		}
		showEditorPanel(ownerNode, anchorNode, anchorElement, mode = 'item') {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.showEditorPanel(ownerNode, anchorNode, anchorElement, mode);
			}
			if (!this.editorPanelController || !this.editorPanelInstance) {
				return false;
			}
			return this.editorPanelController.mount(this.editorPanelInstance, ownerNode, anchorNode, anchorElement, mode);
		}
		enableUpdateMode() {
			const viewModeLayout = this.getInnerContainer();
			const updateModeLayout = this.getUpdateModeLayout();
			const activeElement = ui_a11y.FocusNavigator.getActiveElement(viewModeLayout);
			this.updateModeReturnFocus = viewModeLayout.contains(activeElement) ? activeElement : null;
			main_core.Dom.addClass(viewModeLayout, this.hiddenClass);
			main_core.Dom.insertBefore(updateModeLayout, viewModeLayout);
			this.input = updateModeLayout.querySelector(`#text_${this.getNodeId()}`);
			this.input.focus();
			this.input.setSelectionRange(this.input.value.length, this.input.value.length);
			this.inputCursorPosition = CheckListItem.getInputSelection(this.input);
			main_core.Event.bind(this.input, 'beforeinput', this.onInputBeforeInput.bind(this));
			if (this.input.value === '' || this.input.value.length === 0) {
				this.scheduleRuntimeTimeout(() => {
					if (main_core.Dom.isShown(this.input)) {
						this.getRootNode().showEditorPanel(this, this, this.input, this.isCheckList() ? 'checklist' : 'item');
					}
				}, 250);
			} else {
				this.getRootNode().showEditorPanel(this, this, this.input, this.isCheckList() ? 'checklist' : 'item');
			}
			this.updateMode = true;
		}
		disableUpdateMode() {
			const currentInner = this.getInnerContainer();
			const text = currentInner.querySelector(`#text_${this.getNodeId()}`).value.trim();
			const returnFocusTarget = this.updateModeReturnFocus;
			const focusWasInUpdateMode = currentInner.contains(ui_a11y.FocusNavigator.getActiveElement(currentInner));
			this.updateTitle(text);
			this.processMembersFromText();
			this.updateTitleNode();
			main_core.Dom.removeClass(currentInner.nextElementSibling, this.hiddenClass);
			main_core.Dom.remove(currentInner);
			this.getRootNode().hideEditorPanel('update-complete');
			this.input = null;
			this.updateMode = false;
			this.updateModeReturnFocus = null;
			if (focusWasInUpdateMode) {
				this.restoreFocusAfterUpdateMode(returnFocusTarget);
			}
		}
		restoreFocusAfterUpdateMode(preferredTarget) {
			const viewModeLayout = this.getInnerContainer();
			const focusTarget = preferredTarget?.isConnected && ui_a11y.InteractivityChecker.isFocusable(preferredTarget) ? preferredTarget : viewModeLayout && ui_a11y.FocusNavigator.getFirst(viewModeLayout, {
				tabbableOnly: true
			});
			if (focusTarget) {
				ui_a11y.FocusNavigator.focusTarget(focusTarget, {
					preventScroll: true
				});
			}
		}
		checkCanDeleteOnUpdateEnding() {
			return this.getDescendantsCount() === 0 && Object.keys(this.fields.getAttachments()).length === 0 && this.filesLoaderProgressBars.size === 0;
		}
		handleUpdateEnding(createNewItem = false) {
			const input = this.container.querySelector(`#text_${this.getNodeId()}`);
			const text = input.value.trim();
			if (text.length === 0) {
				if (this.checkCanDeleteOnUpdateEnding()) {
					this.deleteAction(false);
					this.getParent().updateIndexes();
					this.handleCheckListIsEmpty();
					this.getRootNode().hideEditorPanel('empty-item');
				} else {
					CheckListItem.addDangerToElement(input.parentElement);
					if (this.input !== null) {
						this.getRootNode().showEditorPanel(this, this, this.input, this.isCheckList() ? 'checklist' : 'item');
					}
				}
			} else if (createNewItem) {
				this.getParent().addCheckListItem(null, this);
			} else {
				this.disableUpdateMode();
				this.handleTaskOptions();
			}
			if (this.filesLoaderPopup !== null) {
				this.filesLoaderPopup.close();
			}
		}
		toggleUpdateMode(e) {
			if (this.updateMode) {
				if (e.keyCode === CheckListItem.keyCodes.enter || e.keyCode === CheckListItem.keyCodes.tab) {
					this.handleUpdateEnding(!this.isCheckList());
				} else if (e.keyCode === CheckListItem.keyCodes.esc) {
					this.handleUpdateEnding();
				}
			} else {
				const rootNode = this.getRootNode();
				rootNode.disableAllUpdateModes();
				rootNode.disableAllGroup();
				if (!rootNode.checkActiveUpdateExist()) {
					this.enableUpdateMode();
					this.emitCheckListChanged('toggleUpdateMode');
				}
			}
		}
		applyUpdateModeIndent(reverse) {
			if (this.isCheckList() || (reverse ? !this.checkCanTabOut() : !this.checkCanTabIn())) {
				return false;
			}
			if (reverse) {
				this.tabOut();
			} else {
				this.tabIn();
			}
			return true;
		}
		focusEditorPanel() {
			return this.getEditorPanelController()?.focusToolbar() === true;
		}
		onInputKeyDown(e) {
			if (this.isSelectorLoading) {
				e.preventDefault();
				return;
			}
			switch (e.keyCode) {
				case CheckListItem.keyCodes.esc:
					{
						e.preventDefault();
						e.stopPropagation();
						this.scheduleRuntimeTimeout(() => this.toggleUpdateMode(e));
						break;
					}
				case CheckListItem.keyCodes.enter:
					{
						e.preventDefault();
						this.scheduleRuntimeTimeout(() => this.toggleUpdateMode(e));
						break;
					}
				case CheckListItem.keyCodes.f10:
					{
						if (e.altKey && this.focusEditorPanel()) {
							e.preventDefault();
							e.stopPropagation();
						}
						break;
					}
				case CheckListItem.keyCodes.tab:
					{
						if (this.applyUpdateModeIndent(e.shiftKey)) {
							e.preventDefault();
							this.retrieveFocus();
						}
						break;
					}
				case CheckListItem.keyCodes.up:
					{
						const leftSiblingThrough = this.getLeftSiblingThrough();
						if (leftSiblingThrough && leftSiblingThrough !== this.getRootNode()) {
							leftSiblingThrough.toggleUpdateMode(e);
						}
						break;
					}
				case CheckListItem.keyCodes.down:
					{
						const rightSiblingThrough = this.getRightSiblingThrough();
						if (rightSiblingThrough) {
							rightSiblingThrough.toggleUpdateMode(e);
						}
						break;
					}
			}
		}
		onInputBeforeInput(e) {
			if (this.isSelectorLoading) {
				e.preventDefault();
				return;
			}
			if (['+', '@'].includes(e.data)) {
				this.getMemberSelector(e, this.optionManager.defaultMemberSelectorType, true);
			}
		}
		onHeaderMouseDown(e) {
			this.clickEventHandler.handleMouseDown(e);
			this.clickEventHandler.registerClickDoneCallback(this.onHeaderClickDone.bind(this, e));
		}
		onHeaderMouseUp(e) {
			this.clickEventHandler.handleMouseUp(e);
		}
		onHeaderClickDone(e) {
			if (!this.checkCanUpdate() || this.checkSkipUpdate(e, 'header')) {
				return;
			}
			this.toggleUpdateMode(e);
		}
		onInnerContainerMouseDown(e) {
			this.clickEventHandler.handleMouseDown(e);
			this.clickEventHandler.registerClickDoneCallback(this.onInnerContainerClickDone.bind(this, e));
		}
		onInnerContainerMouseUp(e) {
			this.clickEventHandler.handleMouseUp(e);
		}
		onInnerContainerClickDone(e) {
			if (!this.checkCanUpdate() || this.checkSkipUpdate(e, 'item')) {
				return;
			}
			if (this.getCheckList().fields.getIsSelected()) {
				this.toggleSelect(e);
				return;
			}
			this.toggleUpdateMode(e);
		}
		getImportantLayout() {
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.FIRE_SOLID,
				size: 17,
				color: 'var(--tasks-checklist-important-paint)'
			}).render();
			icon.setAttribute('aria-hidden', 'true');
			main_core.Dom.addClass(icon, 'tasks-checklist-item-important-icon');
			const important = main_core.Tag.render`
			<div class="tasks-checklist-item-important" onclick="${this.onImportantClick.bind(this)}">${icon}</div>
		`;
			important.setAttribute('data-testid', `tasks-checklist-item-important-${this.getNodeId()}`);
			return important;
		}
		toggleImportant(restoreInputFocus = true) {
			if (this.fields.getIsImportant()) {
				this.fields.setIsImportant(false);
				main_core.Dom.remove(this.container.querySelector('.tasks-checklist-item-important'));
			} else {
				this.fields.setIsImportant(true);
				main_core.Dom.insertBefore(this.getImportantLayout(), this.container.querySelector('.tasks-checklist-item-description'));
			}
			this.emitCheckListChanged('toggleImportant');
			if (restoreInputFocus) {
				this.retrieveFocus();
			}
		}
		checkSelectedItems() {
			return this.getRootNode().getSelectedItems().length > 0;
		}
		runForEachSelectedItem(callback, reverse = false) {
			let selectedItems = this.getRootNode().getSelectedItems();
			if (reverse) {
				selectedItems = [...selectedItems.reverse()];
			}
			selectedItems.forEach(item => {
				callback(item);
			});
		}
		onImportantClick(e) {
			if (!this.checkCanUpdate()) {
				return;
			}
			const panelAction = e.currentTarget.hasAttribute('data-checklist-panel-action');
			if (this.checkSelectedItems()) {
				const markImportant = this.getPanelImportantState() !== 'true';
				this.runForEachSelectedItem(selectedItem => {
					if (!panelAction || selectedItem.fields.getIsImportant() !== markImportant) {
						selectedItem.toggleImportant(!panelAction);
					}
				});
				this.getRootNode().refreshEditorPanel();
				return;
			}
			this.toggleImportant(!panelAction);
			if (panelAction) {
				this.getRootNode().refreshEditorPanel();
			}
		}
		onCompleteAllButtonClick() {
			if (this.fields.getIsSelected() || this.updateMode) {
				return;
			}
			if (this.completeAll()) {
				this.handleCheckListChanges();
				this.handleTaskOptions();
			}
			this.runAjaxCompleteAll();
		}
		completeAll() {
			let completed = false;
			this.getDescendants().forEach(descendant => {
				if (descendant.checkCanToggle() && !descendant.updateMode && !descendant.fields.getIsComplete()) {
					descendant.toggleComplete(false, true);
					completed = true;
				}
				completed = descendant.completeAll() || completed;
			});
			return completed;
		}
		runAjaxCompleteAll() {
			const {
				ajaxActions,
				entityId,
				entityType,
				stableTreeStructure
			} = this.optionManager;
			if (!ajaxActions || !ajaxActions.COMPLETE_ALL) {
				return;
			}
			BX.ajax.runAction(ajaxActions.COMPLETE_ALL, {
				data: {
					[`${entityType.toLowerCase()}Id`]: entityId,
					checkListItemId: this.fields.getId()
				}
			}).then(response => {
				response.data.forEach(item => {
					this.findById(item.id)?.updateStableTreeStructure(item.isComplete, stableTreeStructure, stableTreeStructure);
				});
			});
		}
		onCompleteButtonClick() {
			if (this.getCheckList().fields.getIsSelected() || this.updateMode || !this.checkCanToggle()) {
				return;
			}
			this.toggleComplete();
		}
		toggleComplete(runAjax = true, deferTreeRefresh = false) {
			const isComplete = this.fields.getIsComplete();
			this.fields.setIsComplete(!isComplete);
			this.getParent().updateCounts();
			this.getParent().updateProgress();
			main_core.Dom.toggleClass(this.getInnerContainer(), this.checkedClass);
			if (!deferTreeRefresh) {
				this.handleCheckListChanges();
				this.handleTaskOptions();
			}
			if (runAjax) {
				this.runAjaxToggleComplete();
			}
		}
		runAjaxToggleComplete() {
			const id = this.fields.getId();
			if (!id) {
				return;
			}
			const data = {};
			const {
				ajaxActions,
				entityId,
				entityType,
				stableTreeStructure
			} = this.optionManager;
			const actionName = this.fields.getIsComplete() ? ajaxActions.COMPLETE : ajaxActions.RENEW;
			data[`${entityType.toLowerCase()}Id`] = entityId;
			data.checkListItemId = id;
			BX.ajax.runAction(actionName, {
				data
			}).then(response => {
				const {
					isComplete
				} = response.data.checkListItem;
				this.updateStableTreeStructure(isComplete, stableTreeStructure, stableTreeStructure);
			});
		}
		updateStableTreeStructure(isComplete, item, parent) {
			if (this.fields.getId() === item.FIELDS.id) {
				item.FIELDS.isComplete = isComplete;
				parent.FIELDS.completedCount += isComplete ? 1 : -1;
				return this;
			}
			let found = null;
			item.DESCENDANTS.forEach(descendant => {
				if (found === null) {
					found = this.updateStableTreeStructure(isComplete, descendant, item);
				}
			});
			return found;
		}
		unselectAll() {
			const checkBox = this.container.querySelector(`#select_${this.getNodeId()}`);
			if (checkBox && checkBox.checked === true) {
				this.fields.setIsSelected(false);
				checkBox.checked = false;
				main_core.Dom.removeClass(this.getInnerContainer(), 'tasks-checklist-item-selected');
			}
			this.getDescendants().forEach(descendant => {
				descendant.unselectAll();
			});
		}
		getSelected() {
			let selected = [];
			if (this.fields.getIsSelected()) {
				selected.push(this);
			}
			this.getDescendants().forEach(descendant => {
				selected = [...selected, ...descendant.getSelected()];
			});
			return selected;
		}
		getSelectedItems() {
			return this.getSelected().filter(item => !item.isCheckList() && !item.isTaskRoot());
		}
		onSelectCheckboxClick(e) {
			if (!this.checkCanUpdate()) {
				e.target.checked = false;
				return;
			}
			this.toggleSelect();
		}
		toggleSelect() {
			const rootNode = this.getRootNode();
			if (this.fields.getIsSelected()) {
				this.container.querySelector(`#select_${this.getNodeId()}`).checked = false;
				this.fields.setIsSelected(false);
				const anchorNode = rootNode.getSelectedItems()[0];
				if (anchorNode) {
					rootNode.showEditorPanel(rootNode, anchorNode, anchorNode.getContainer(), 'group');
				}
				if (!this.checkSelectedItems()) {
					rootNode.hideEditorPanel('selection-empty');
				}
			} else {
				this.container.querySelector(`#select_${this.getNodeId()}`).checked = true;
				this.fields.setIsSelected(true);
				rootNode.showEditorPanel(rootNode, this, this.container, 'group');
			}
			main_core.Dom.toggleClass(this.getInnerContainer(), 'tasks-checklist-item-selected');
			rootNode.updateMoveTriggerStates();
		}
		onGroupButtonClick() {
			if (!this.getRootNode().checkActiveUpdateExist()) {
				this.toggleGroup();
			}
		}
		toggleGroup() {
			if (this.fields.getIsSelected()) {
				this.unselectAll();
				this.fields.setIsSelected(false);
				if (!this.checkSelectedItems()) {
					this.getRootNode().hideEditorPanel('selection-empty');
				}
			} else {
				this.fields.setIsSelected(true);
				if (this.fields.getIsCollapse()) {
					this.toggleCollapse();
				}
			}
			main_core.Dom.toggleClass(this.container, 'tasks-checklist-item-group-editor-collapse');
			main_core.Dom.toggleClass(this.container, 'tasks-checklist-item-group-editor-expand');
			this.getRootNode().updateMoveTriggerStates();
		}
		onCollapseButtonClick() {
			if (this.collapseFreezed) {
				return;
			}
			this.toggleCollapse();
		}
		toggleCollapse() {
			this.collapseFreezed = true;
			const wrapperList = this.container.querySelector(`.${this.wrapperClass}`);
			const previousTransitionEndHandler = this.transitionEndHandlers.get(wrapperList);
			if (previousTransitionEndHandler) {
				main_core.Event.unbind(wrapperList, 'transitionend', previousTransitionEndHandler);
				this.transitionEndHandlers.delete(wrapperList);
			}
			const wrapperListHeight = `${main_core.Dom.getPosition(wrapperList).height}px`;
			if (!main_core.Dom.hasClass(this.container, this.collapseClass)) {
				this.fields.setIsCollapse(true);
				wrapperList.style.overflow = 'hidden';
				wrapperList.style.height = wrapperListHeight;
				this.scheduleRuntimeTimeout(() => {
					wrapperList.style.height = 0;
				}, 0);
				main_core.Dom.addClass(this.container, this.collapseClass);
				this.excludeCollapsedContent(wrapperList);
				this.collapseFreezed = false;
			} else {
				this.fields.setIsCollapse(false);
				wrapperList.removeAttribute('inert');
				wrapperList.style.height = 0;
				wrapperList.style.height = `${wrapperList.scrollHeight}px`;
				const setAutoHeight = () => {
					main_core.Event.unbind(wrapperList, 'transitionend', setAutoHeight);
					this.transitionEndHandlers.delete(wrapperList);
					if (this.disposed) {
						return;
					}
					wrapperList.style.height = 'auto';
					this.collapseFreezed = false;
				};
				this.transitionEndHandlers.set(wrapperList, setAutoHeight);
				main_core.Event.bind(wrapperList, 'transitionend', setAutoHeight);
				main_core.Dom.removeClass(this.container, this.collapseClass);
			}
		}
		excludeCollapsedContent(wrapperList) {
			const collapseButton = this.container.querySelector('.tasks-checklist-action-collapse-btn');
			if (wrapperList.contains(ui_a11y.FocusNavigator.getActiveElement(wrapperList)) && collapseButton && ui_a11y.InteractivityChecker.isFocusable(collapseButton)) {
				ui_a11y.FocusNavigator.focusTarget(collapseButton, {
					preventScroll: true
				});
			}
			wrapperList.setAttribute('inert', '');
		}
		toggleEmpty() {
			main_core.Dom.toggleClass(this.container, 'tasks-checklist-empty');
		}
		handleCheckListIsComplete() {
			const checkList = this.getCheckList();
			const checkListIsComplete = checkList.checkIsComplete();
			checkList.fields.setIsComplete(checkListIsComplete);
			if (checkListIsComplete && !main_core.Dom.hasClass(checkList.container, 'tasks-checklist-collapse') && this.collapseOnCompleteAll()) {
				checkList.toggleCollapse();
			}
		}
		handleCheckListIsEmpty() {
			const checkList = this.getCheckList();
			const checkListIsEmpty = checkList.getDescendantsCount() === 0;
			if (checkListIsEmpty && !main_core.Dom.hasClass(checkList.container, 'tasks-checklist-empty') || !checkListIsEmpty && main_core.Dom.hasClass(checkList.container, 'tasks-checklist-empty')) {
				checkList.toggleEmpty();
			}
		}
		handleCheckListChanges() {
			this.handleCheckListIsComplete();
			this.handleCheckListIsEmpty();
		}
		emitCheckListChanged(action) {
			const rootNode = this.getRootNode();
			const instance = rootNode.lifecycleOwner || null;
			const renderTo = typeof instance?.getRenderTo === 'function' ? instance.getRenderTo() : instance?.renderTo || null;
			main_core_events.EventEmitter.emit('BX.Tasks.CheckListItem:CheckListChanged', {
				action,
				instance,
				renderTo
			});
		}
		checkSkipUpdate(e, area) {
			return this.skipUpdateClasses[area] && this.skipUpdateClasses[area].find(item => e.target.closest(item));
		}
		showCompleteAllButton() {
			return this.optionManager.getShowCompleteAllButton();
		}
		collapseOnCompleteAll() {
			return this.optionManager.getCollapseOnCompleteAll();
		}
		checkCanAdd() {
			return this.optionManager.getCanAdd();
		}
		checkCanAddAccomplice() {
			return this.optionManager.getCanAddAccomplice();
		}
		checkCanUpdate() {
			return this.action.canUpdate;
		}
		checkCanRemove() {
			return this.action.canRemove;
		}
		checkCanToggle() {
			return this.action.canToggle;
		}
		checkCanDrag() {
			return this.action.canDrag;
		}
		getTitleNodeClass() {
			return this.isCheckList() ? 'tasks-checklist-header-name-text' : 'tasks-checklist-item-description-text';
		}
		getTitleNodeContainer() {
			return this.container.querySelector(`.${this.getTitleNodeClass()}`);
		}
		getAttachmentsContainer() {
			return this.container.querySelector(`#attachments_${this.getNodeId()}`);
		}
		getSubItemsContainer() {
			return this.container.querySelector(`#subItems_${this.getNodeId()}`);
		}
		getInnerContainer() {
			return this.container.querySelector(this.isCheckList() ? '.tasks-checklist-header-name' : '.tasks-checklist-item-inner');
		}
		getContainer() {
			return this.container;
		}
		checkCanRenderMoveTrigger() {
			return !this.isTaskRoot() && this.optionManager?.getCanDrag() === true && this.checkCanDrag() === true && this.checkCanUpdate() === true;
		}
		checkHasRowMoveCommands(reorderState = null) {
			if (!this.checkCanRenderMoveTrigger()) {
				return false;
			}
			const state = reorderState || this.getReorderState();
			return state.canMoveUp || state.canMoveDown || state.type === 'item' && (state.canIndent || state.canOutdent || state.checklistDestinations.length > 0 || state.canCreateChecklist);
		}
		checkHasDestinationMoveCommands() {
			const rootNode = this.getRootNode();
			if (this.checkSelectedItems()) {
				if (rootNode.checkCanMoveSelectedItems() !== true) {
					return false;
				}
				const selectedItems = rootNode.getSelectedItems();
				const hasExistingDestination = rootNode.getDescendants().some(checkList => selectedItems.some(item => item.getCheckList() !== checkList && item.checkChildTarget(checkList, 'bottom')));
				return hasExistingDestination || rootNode.checkCanAdd() === true && rootNode.moveToNewCheckListPromise === null;
			}
			if (this.isTaskRoot() || this.isCheckList()) {
				return false;
			}
			const state = this.getReorderState();
			return state.checklistDestinations.length > 0 || state.canCreateChecklist;
		}
		getMoveTriggerLabel(title = null) {
			const sourceTitle = title === null ? main_core.Text.decode(this.isCheckList() ? CheckListItem.getDefaultCheckListTitle(this.fields.getTitle()) : this.fields.getTitle()) : title;
			const labelKey = this.isCheckList() ? 'TASKS_CHECKLIST_MOVE_CHECKLIST_BUTTON_LABEL' : 'TASKS_CHECKLIST_MOVE_ITEM_BUTTON_LABEL';
			return `${main_core.Loc.getMessage(labelKey) || ''}`.split('#TITLE#').join(sourceTitle);
		}
		createMoveTrigger() {
			if (!this.checkCanRenderMoveTrigger()) {
				return '';
			}
			const button = main_core.Tag.render`<button type="button" class="tasks-checklist-move-button"></button>`;
			const instanceId = this.getRootNode().moveMenuInstance?.getInstanceId?.() || 'detached';
			this.applyMoveTriggerMenuSemantics(button);
			button.setAttribute('aria-label', this.getMoveTriggerLabel());
			button.setAttribute('data-checklist-move-node-id', this.getNodeId());
			button.setAttribute('data-testid', `tasks-checklist-move-${instanceId}-${this.getNodeId()}`);
			button.disabled = true;
			main_core.Event.bind(button, 'click', this.onMoveTriggerClick.bind(this));
			main_core.Event.bind(button, 'keydown', this.onMoveTriggerKeyDown.bind(this));
			return button;
		}
		onMoveTriggerClick(event) {
			this.showMoveMenu(this, event.currentTarget, {
				initialFocus: 'first'
			});
		}
		onMoveTriggerKeyDown(event) {
			if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.showMoveMenu(this, event.currentTarget, {
				initialFocus: event.key === 'ArrowUp' ? 'last' : 'first'
			});
		}
		updateMoveTriggerState(reorderContext = null) {
			const trigger = this.getMoveTrigger();
			if (!trigger) {
				return;
			}
			const state = this.getReorderState(reorderContext);
			trigger.setAttribute('aria-label', this.getMoveTriggerLabel(state.title));
			if (this.checkMoveMenuUnavailable()) {
				clearMoveTriggerMenuSemantics(trigger);
				return;
			}
			trigger.disabled = !this.checkHasRowMoveCommands(state);
		}
		updateMoveTriggerStates() {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.updateMoveTriggerStates();
			}
			const reorderContext = createReorderContext(this);
			reorderContext.nodes.forEach(node => {
				if (!node.isTaskRoot()) {
					node.updateMoveTriggerState(reorderContext);
				}
			});
			return true;
		}
		finishMoveFromEditor() {
			const input = this.input;
			if (this.updateMode !== true || input === null || input.isConnected !== true || this.container?.querySelector(`#text_${this.getNodeId()}`) !== input) {
				return false;
			}
			this.handleUpdateEnding();
			return true;
		}
		containsNode(item, reorderContext = null) {
			if (!(item instanceof CheckListItem)) {
				return false;
			}
			if (reorderContext !== null) {
				const containerSnapshot = reorderContext.nodeSnapshots.get(this);
				const itemSnapshot = reorderContext.nodeSnapshots.get(item);
				return containerSnapshot !== undefined && itemSnapshot !== undefined && itemSnapshot.entry >= containerSnapshot.entry && itemSnapshot.entry < containerSnapshot.exit;
			}
			const visitedItems = new Set();
			let currentItem = item;
			while (currentItem !== null && !visitedItems.has(currentItem)) {
				if (currentItem === this) {
					return true;
				}
				visitedItems.add(currentItem);
				const parent = currentItem.getParent();
				if (parent === null || !parent.getDescendants().includes(currentItem)) {
					return false;
				}
				currentItem = parent;
			}
			return false;
		}
		isNoOpMove(item, position, reorderContext = null) {
			if (!(item instanceof CheckListItem) || position !== 'top' && position !== 'bottom' || this.getParent() === null || this.getParent() !== item.getParent()) {
				return false;
			}
			const parent = this.getParent();
			const childSnapshot = reorderContext?.childSnapshots.get(parent);
			const siblings = childSnapshot?.descendants || parent.getDescendants();
			const sourceIndex = childSnapshot?.descendantPositions.get(this) ?? siblings.findIndex(sibling => sibling === this);
			const targetIndex = childSnapshot?.descendantPositions.get(item) ?? siblings.findIndex(sibling => sibling === item);
			if (sourceIndex === -1 || targetIndex === -1) {
				return false;
			}
			return position === 'top' ? sourceIndex === targetIndex - 1 : sourceIndex === targetIndex + 1;
		}
		checkMoveTarget(item, position, reorderContext = null) {
			if (!(item instanceof CheckListItem) || position !== 'top' && position !== 'bottom' || this.getParent() === null || item.getParent() === null || this.isTaskRoot() || item.isTaskRoot() || this.isCheckList() !== item.isCheckList()) {
				return false;
			}
			const sourceParent = this.getParent();
			const targetParent = item.getParent();
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			const sourceParentSnapshot = reorderContext?.childSnapshots.get(sourceParent);
			const targetParentSnapshot = reorderContext?.childSnapshots.get(targetParent);
			const sourceAttached = reorderContext === null ? sourceParent.getDescendants().includes(this) : sourceParentSnapshot?.descendantPositions.has(this) === true;
			const targetAttached = reorderContext === null ? targetParent.getDescendants().includes(item) : targetParentSnapshot?.descendantPositions.has(item) === true;
			const sameRoot = reorderContext === null ? rootNode === item.getRootNode() : reorderContext.nodeSnapshots.has(this) && reorderContext.nodeSnapshots.has(item);
			if (!sourceAttached || !targetAttached || !sameRoot || !rootNode.containsNode(this, reorderContext) || !rootNode.containsNode(item, reorderContext) || this.containsNode(item, reorderContext) || this.isNoOpMove(item, position, reorderContext)) {
				return false;
			}
			return true;
		}
		checkChildTarget(item, position, reorderContext = null) {
			if (!(item instanceof CheckListItem) || position !== 'top' && position !== 'bottom' || this.getParent() === null || item.getParent() === null || this.isTaskRoot() || this.isCheckList() || item.isTaskRoot()) {
				return false;
			}
			const sourceParent = this.getParent();
			const targetParent = item.getParent();
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			const sourceParentSnapshot = reorderContext?.childSnapshots.get(sourceParent);
			const targetParentSnapshot = reorderContext?.childSnapshots.get(targetParent);
			const itemSnapshot = reorderContext?.childSnapshots.get(item);
			const sourceAttached = reorderContext === null ? sourceParent.getDescendants().includes(this) : sourceParentSnapshot?.descendantPositions.has(this) === true;
			const targetAttached = reorderContext === null ? targetParent.getDescendants().includes(item) : targetParentSnapshot?.descendantPositions.has(item) === true;
			const sameRoot = reorderContext === null ? rootNode === item.getRootNode() : reorderContext.nodeSnapshots.has(this) && reorderContext.nodeSnapshots.has(item);
			if (!sourceAttached || !targetAttached || !sameRoot || !rootNode.containsNode(this, reorderContext) || !rootNode.containsNode(item, reorderContext) || this.containsNode(item, reorderContext)) {
				return false;
			}
			const descendants = itemSnapshot?.descendants || item.getDescendants();
			if (descendants.length === 0) {
				return true;
			}
			const borderItem = position === 'top' ? descendants[0] : descendants[descendants.length - 1];
			return borderItem !== this && this.checkMoveTarget(borderItem, position, reorderContext);
		}
		getVisibleSiblings(reorderContext = null) {
			const parent = this.getParent();
			if (parent === null) {
				return [];
			}
			if (reorderContext !== null) {
				const childSnapshot = reorderContext.childSnapshots.get(parent);
				if (childSnapshot?.descendantPositions.has(this) !== true) {
					return [];
				}
				return childSnapshot.visibleDescendants;
			}
			if (!parent.getDescendants().includes(this)) {
				return [];
			}
			return parent.getDescendants().filter(item => {
				const container = item.getContainer();
				return container?.isConnected === true && main_core.Dom.isShown(container);
			});
		}
		getPreviousVisibleSibling(reorderContext = null) {
			const siblings = this.getVisibleSiblings(reorderContext);
			const index = reorderContext === null ? siblings.findIndex(item => item === this) : reorderContext.childSnapshots.get(this.getParent())?.visiblePositions.get(this) ?? -1;
			return index > 0 ? siblings[index - 1] : null;
		}
		getNextVisibleSibling(reorderContext = null) {
			const siblings = this.getVisibleSiblings(reorderContext);
			const index = reorderContext === null ? siblings.findIndex(item => item === this) : reorderContext.childSnapshots.get(this.getParent())?.visiblePositions.get(this) ?? -1;
			return index !== -1 && index < siblings.length - 1 ? siblings[index + 1] : null;
		}
		getReorderLevel(reorderContext = null) {
			const snapshotLevel = reorderContext?.nodeSnapshots.get(this)?.level;
			if (snapshotLevel !== undefined) {
				return snapshotLevel;
			}
			if (this.isTaskRoot() || this.getParent() === null || this.isCheckList()) {
				return 0;
			}
			let level = 1;
			let parent = this.getParent();
			while (parent !== null && !parent.isCheckList() && !parent.isTaskRoot()) {
				level += 1;
				parent = parent.getParent();
			}
			return level;
		}
		checkCanReorder(reorderContext = null) {
			if (this.isTaskRoot() || this.getParent() === null) {
				return false;
			}
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			const nodeSnapshot = reorderContext?.nodeSnapshots.get(this);
			const checkList = reorderContext === null ? this.getCheckList() : nodeSnapshot?.checkList;
			const lifecycleOwner = rootNode.lifecycleOwner;
			if (!rootNode.isTaskRoot() || !rootNode.containsNode(this, reorderContext) || checkList === null || checkList === undefined || this.disposed || rootNode.disposed || this.optionManager?.getCanDrag() !== true || this.checkCanDrag() !== true || this.checkCanUpdate() !== true || checkList.fields.getIsSelected() !== false || this.fields.getIsSelected() !== false || this.lifecycleOwner !== lifecycleOwner || lifecycleOwner !== null && (lifecycleOwner.destroyed === true || typeof lifecycleOwner.getTreeStructure !== 'function' || lifecycleOwner.getTreeStructure() !== rootNode)) {
				return false;
			}
			return true;
		}
		checkCanMoveUp(reorderContext = null) {
			return this.checkCanMoveAfter(this.getPreviousVisibleSibling(reorderContext), reorderContext);
		}
		checkCanMoveAfter(item, reorderContext = null) {
			return this.checkCanReorder(reorderContext) && this.checkMoveTarget(item, 'top', reorderContext);
		}
		checkCanMoveDown(reorderContext = null) {
			return this.checkCanMoveBefore(this.getNextVisibleSibling(reorderContext), reorderContext);
		}
		checkCanMoveBefore(item, reorderContext = null) {
			return this.checkCanReorder(reorderContext) && this.checkMoveTarget(item, 'bottom', reorderContext);
		}
		checkCanIndent(reorderContext = null) {
			return this.checkCanIndentUnder(this.getPreviousVisibleSibling(reorderContext), reorderContext);
		}
		checkCanIndentUnder(item, reorderContext = null) {
			return this.checkCanReorder(reorderContext) && !this.isCheckList() && item !== null && !item.isCheckList() && this.checkChildTarget(item, 'bottom', reorderContext);
		}
		checkCanOutdent(reorderContext = null) {
			const item = this.getParent();
			return this.checkCanReorder(reorderContext) && !this.isCheckList() && item !== null && !item.isTaskRoot() && !item.isCheckList() && this.checkMoveTarget(item, 'bottom', reorderContext);
		}
		checkCanMoveToCheckList(checkList, reorderContext = null) {
			if (!this.checkCanReorder(reorderContext) || this.isCheckList() || !(checkList instanceof CheckListItem)) {
				return false;
			}
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			const rootSnapshot = reorderContext?.childSnapshots.get(rootNode);
			const nodeSnapshot = reorderContext?.nodeSnapshots.get(this);
			const checkListInRoot = reorderContext === null ? rootNode.getDescendants().includes(checkList) : rootSnapshot?.descendantPositions.has(checkList) === true;
			const checkListHasSameRoot = reorderContext === null ? checkList.getRootNode() === rootNode : reorderContext.nodeSnapshots.has(checkList);
			return checkList.getParent() === rootNode && checkListInRoot && checkList.isCheckList() && checkList.disposed === false && checkList.lifecycleOwner === rootNode.lifecycleOwner && checkListHasSameRoot && checkList !== (reorderContext === null ? this.getCheckList() : nodeSnapshot?.checkList) && this.checkChildTarget(checkList, 'bottom', reorderContext);
		}
		checkCanMoveToNewCheckList(reorderContext = null) {
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			return this.checkCanReorder(reorderContext) && !this.isCheckList() && rootNode.checkCanAdd() === true && rootNode.moveToNewCheckListPromise === null;
		}
		getReorderState(reorderContext = null) {
			const getNodeState = item => {
				if (item === null) {
					return null;
				}
				const isCheckList = item.getParent() !== null && item.isCheckList();
				const title = isCheckList ? CheckListItem.getDefaultCheckListTitle(item.fields.getTitle()) : item.fields.getTitle();
				return {
					nodeId: item.getNodeId(),
					title: main_core.Text.decode(title)
				};
			};
			const siblings = this.getVisibleSiblings(reorderContext);
			const position = reorderContext === null ? siblings.findIndex(item => item === this) : reorderContext.childSnapshots.get(this.getParent())?.visiblePositions.get(this) ?? -1;
			const previousSibling = position > 0 ? siblings[position - 1] : null;
			const nextSibling = position !== -1 && position < siblings.length - 1 ? siblings[position + 1] : null;
			const rootNode = reorderContext?.rootNode || this.getRootNode();
			const checklistDestinations = rootNode.isTaskRoot() && !this.isCheckList() ? (reorderContext?.checkLists || rootNode.getDescendants()).filter(checkList => this.checkCanMoveToCheckList(checkList, reorderContext)).map(checkList => getNodeState(checkList)) : [];
			const sourceState = getNodeState(this);
			return {
				nodeId: sourceState.nodeId,
				type: this.getParent() !== null && this.isCheckList() ? 'checklist' : 'item',
				title: sourceState.title,
				previousVisibleSibling: getNodeState(previousSibling),
				nextVisibleSibling: getNodeState(nextSibling),
				canMoveUp: this.checkCanMoveAfter(previousSibling, reorderContext),
				canMoveDown: this.checkCanMoveBefore(nextSibling, reorderContext),
				canIndent: this.checkCanIndentUnder(previousSibling, reorderContext),
				canOutdent: this.checkCanOutdent(reorderContext),
				checklistDestinations,
				canCreateChecklist: this.checkCanMoveToNewCheckList(reorderContext),
				position: position === -1 ? 0 : position + 1,
				total: siblings.length,
				level: this.getReorderLevel(reorderContext)
			};
		}
		moveUp() {
			const item = this.getPreviousVisibleSibling();
			if (!this.checkCanReorder() || !this.checkMoveTarget(item, 'top')) {
				return false;
			}
			return this.move(item, 'top', 'moveUp');
		}
		moveDown() {
			const item = this.getNextVisibleSibling();
			if (!this.checkCanReorder() || !this.checkMoveTarget(item, 'bottom')) {
				return false;
			}
			return this.move(item, 'bottom', 'moveDown');
		}
		indent() {
			const item = this.getPreviousVisibleSibling();
			if (!this.checkCanReorder() || this.isCheckList() || item === null || item.isCheckList() || !this.checkChildTarget(item, 'bottom')) {
				return false;
			}
			return this.makeChildOf(item, 'bottom', 'tabIn');
		}
		outdent() {
			const item = this.getParent();
			if (!this.checkCanReorder() || this.isCheckList() || item === null || item.isTaskRoot() || item.isCheckList() || !this.checkMoveTarget(item, 'bottom')) {
				return false;
			}
			return this.move(item, 'bottom', 'tabOut');
		}
		moveToCheckList(checkList) {
			const rootNode = this.getRootNode();
			const targetCheckList = rootNode.getDescendants().find(item => item === checkList) || null;
			if (!this.checkCanMoveToCheckList(targetCheckList)) {
				return false;
			}
			return this.makeChildOf(targetCheckList, 'bottom', 'moveToCheckList');
		}
		checkCanMoveSelectedItems() {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.checkCanMoveSelectedItems();
			}
			const selectedItems = [...this.getSelectedItems()];
			const lifecycleOwner = this.lifecycleOwner;
			if (selectedItems.length === 0 || this.disposed || !this.isTaskRoot() || this.optionManager?.getCanDrag() !== true || lifecycleOwner !== null && (lifecycleOwner.destroyed === true || typeof lifecycleOwner.getTreeStructure !== 'function' || lifecycleOwner.getTreeStructure() !== this)) {
				return false;
			}
			const canMoveItems = selectedItems.every(item => item.getRootNode() === this && this.containsNode(item) && item.disposed === false && item.lifecycleOwner === lifecycleOwner && item.checkCanUpdate() === true && item.checkCanDrag() === true && item.fields.getIsSelected() === true && item.getCheckList().fields.getIsSelected() === true);
			return canMoveItems;
		}
		moveSelectedItemsToCheckList(checkList) {
			const rootNode = this.getRootNode();
			if (rootNode !== this) {
				return rootNode.moveSelectedItemsToCheckList(checkList);
			}
			const result = {
				changed: false,
				count: 0,
				focusNode: null
			};
			const selectedItems = [...this.getSelectedItems()];
			const lifecycleOwner = this.lifecycleOwner;
			if (!this.checkCanMoveSelectedItems()) {
				return result;
			}
			const currentSelectedItems = [...this.getSelectedItems()];
			if (currentSelectedItems.length !== selectedItems.length || currentSelectedItems.some((item, index) => item !== selectedItems[index]) || !(checkList instanceof CheckListItem) || checkList.getParent() !== this || !this.getDescendants().includes(checkList) || !checkList.isCheckList() || checkList.disposed || checkList.lifecycleOwner !== lifecycleOwner) {
				return result;
			}
			const sourceCheckLists = new Map(selectedItems.map(item => [item, item.getCheckList()]));
			const movableItems = new Set(selectedItems.filter(item => sourceCheckLists.get(item) !== checkList && item.checkChildTarget(checkList, 'bottom')));
			const countedItems = new Set();
			let hasDirectMutation = false;
			if (movableItems.size === 0) {
				return result;
			}
			selectedItems.forEach(item => {
				const sourceCheckList = sourceCheckLists.get(item);
				if (sourceCheckList === checkList || this.disposed || !this.isTaskRoot() || this.optionManager?.getCanDrag() !== true || item.disposed || checkList.disposed || item.getRootNode() !== this || !this.containsNode(item) || item.lifecycleOwner !== lifecycleOwner || checkList.lifecycleOwner !== lifecycleOwner || item.checkCanUpdate() !== true || item.checkCanDrag() !== true || item.fields.getIsSelected() !== true || lifecycleOwner !== null && (lifecycleOwner.destroyed === true || typeof lifecycleOwner.getTreeStructure !== 'function' || lifecycleOwner.getTreeStructure() !== this)) {
					return;
				}
				const currentCheckList = item.getCheckList();
				if (currentCheckList === checkList || currentCheckList.fields.getIsSelected() !== true) {
					return;
				}
				if (!movableItems.has(item) || !item.checkChildTarget(checkList, 'bottom') || item.makeChildOf(checkList, 'bottom', 'moveToCheckList') !== true) {
					return;
				}
				hasDirectMutation = true;
			});
			if (hasDirectMutation) {
				selectedItems.forEach(item => {
					if (sourceCheckLists.get(item) !== checkList && movableItems.has(item) && !this.disposed && this.isTaskRoot() && !item.disposed && !checkList.disposed && item.getRootNode() === this && this.containsNode(item) && item.lifecycleOwner === lifecycleOwner && checkList.lifecycleOwner === lifecycleOwner && checkList.getParent() === this && this.getDescendants().includes(checkList) && item.getCheckList() === checkList && (lifecycleOwner === null || lifecycleOwner.destroyed !== true && typeof lifecycleOwner.getTreeStructure === 'function' && lifecycleOwner.getTreeStructure() === this)) {
						countedItems.add(item);
					}
				});
				result.count = countedItems.size;
				result.changed = result.count > 0;
				result.focusNode = selectedItems.find(item => countedItems.has(item)) || null;
			}
			if (result.changed) {
				selectedItems.forEach(item => item.unselectAll());
				this.updateMoveTriggerStates();
				if (!this.checkSelectedItems()) {
					this.hideEditorPanel('selection-empty');
				}
			}
			return result;
		}
		move(item, position = 'bottom', action = 'move') {
			if (!this.checkMoveTarget(item, position)) {
				return false;
			}
			const oldParent = this.getParent();
			const newParent = item.getParent();
			oldParent.remove(this);
			if (position === 'top') {
				newParent.addBefore(this, item);
			} else {
				newParent.addAfter(this, item);
			}
			CheckListItem.updateParents(oldParent, newParent);
			if (position === 'top') {
				main_core.Dom.insertBefore(this.container, item.container);
			} else {
				main_core.Dom.insertAfter(this.container, item.container);
			}
			this.handleCheckListIsEmpty();
			this.handleTaskOptions();
			this.emitCheckListChanged(action);
			return true;
		}
		makeChildOf(item, position = 'bottom', action = 'makeChildOf') {
			if (!this.checkChildTarget(item, position)) {
				return false;
			}
			if (item.getDescendantsCount() > 0) {
				const borderItems = {
					top: item.getFirstDescendant(),
					bottom: item.getLastDescendant()
				};
				return this.move(borderItems[position], position, action);
			}
			const oldParent = this.getParent();
			const newParent = item;
			oldParent.remove(this);
			newParent.add(this);
			CheckListItem.updateParents(oldParent, newParent);
			main_core.Dom.append(this.container, newParent.getSubItemsContainer());
			main_core.Dom.addClass(this.container, 'mobile-task-checklist-item-wrapper-animate');
			this.handleCheckListIsEmpty();
			this.handleTaskOptions();
			this.emitCheckListChanged(action);
			return true;
		}
		checkCanTabIn() {
			return !this.isTaskRoot() && !this.isCheckList() && !this.isFirstDescendant();
		}
		checkCanTabOut() {
			return !this.isTaskRoot() && !this.isCheckList() && !this.getParent().isCheckList();
		}
		tabIn() {
			if (this.checkCanTabIn()) {
				this.makeChildOf(this.getLeftSibling(), 'bottom', 'tabIn');
			}
		}
		onTabInClick(e) {
			const panelAction = e?.currentTarget?.hasAttribute('data-checklist-panel-action');
			if (this.checkSelectedItems()) {
				if (this.getRootNode().checkCanMoveSelectedItems()) {
					this.runForEachSelectedItem(selectedItem => {
						selectedItem.tabIn();
					});
				}
				this.getRootNode().refreshEditorPanel();
				return;
			}
			this.indent();
			if (panelAction) {
				this.getRootNode().refreshEditorPanel();
			} else {
				this.retrieveFocus();
			}
		}
		tabOut() {
			const parent = this.getParent();
			if (!this.checkCanTabOut()) {
				return;
			}
			this.move(parent, 'bottom', 'tabOut');
		}
		onTabOutClick(e) {
			const panelAction = e?.currentTarget?.hasAttribute('data-checklist-panel-action');
			if (this.checkSelectedItems()) {
				if (this.getRootNode().checkCanMoveSelectedItems()) {
					this.runForEachSelectedItem(selectedItem => {
						selectedItem.tabOut();
					}, true);
				}
				this.getRootNode().refreshEditorPanel();
				return;
			}
			this.outdent();
			if (panelAction) {
				this.getRootNode().refreshEditorPanel();
			} else {
				this.retrieveFocus();
			}
		}
		addCheckListItem(item = null, dependsOn = null, position = 'after') {
			const itemGet = item instanceof this.class;
			return new Promise(resolve => {
				const newCheckListItem = item || new this.class();
				let newCheckListItemLayout;
				if (dependsOn instanceof this.class) {
					if (position === 'before') {
						this.addBefore(newCheckListItem, dependsOn);
						newCheckListItemLayout = newCheckListItem.getLayout();
						this.setDefaultStyles(newCheckListItemLayout);
						main_core.Dom.insertBefore(newCheckListItemLayout, dependsOn.container);
					} else if (position === 'after') {
						this.addAfter(newCheckListItem, dependsOn);
						newCheckListItemLayout = newCheckListItem.getLayout();
						this.setDefaultStyles(newCheckListItemLayout);
						main_core.Dom.insertAfter(newCheckListItemLayout, dependsOn.container);
					}
				} else {
					this.add(newCheckListItem);
					newCheckListItemLayout = newCheckListItem.getLayout();
					this.setDefaultStyles(newCheckListItemLayout);
					main_core.Dom.append(newCheckListItemLayout, this.getSubItemsContainer());
				}
				this.updateCounts();
				this.updateIndexes();
				this.getRootNode().updateMoveTriggerStates();
				if (!this.isTaskRoot()) {
					this.updateProgress();
					this.handleCheckListIsEmpty();
					if (!itemGet) {
						newCheckListItem.toggleUpdateMode();
					}
				}
				this.scheduleRuntimeTimeout(() => {
					newCheckListItemLayout.style.height = `${newCheckListItemLayout.scrollHeight}px`;
					newCheckListItemLayout.style.opacity = 1;
				}, 1);
				this.scheduleRuntimeTimeout(() => {
					newCheckListItemLayout.style.overflow = '';
					newCheckListItemLayout.style.height = '';
					newCheckListItemLayout.style.opacity = '';
					main_core.Dom.removeClass(newCheckListItemLayout, this.showClass);
					this.getRootNode().updateMoveTriggerStates();
					if (!this.isTaskRoot() && !itemGet && newCheckListItem.input !== null) {
						this.class.smoothScroll(newCheckListItem.getContainer(), (callback, delay) => newCheckListItem.scheduleRuntimeTimeout(callback, delay));
					}
					resolve(newCheckListItem);
				}, 250);
			});
		}
		onAddCheckListItemClick() {
			if (this.getRootNode().checkActiveUpdateExist()) {
				return;
			}
			this.addCheckListItem();
		}
		getItemRequestData() {
			const itemRequestData = {
				NODE_ID: this.getNodeId(),
				PARENT_NODE_ID: this.getParent().getNodeId(),
				ID: this.fields.getId(),
				COPIED_ID: this.fields.getCopiedId(),
				PARENT_ID: this.fields.getParentId(),
				TITLE: main_core.Text.decode(this.fields.getTitle()),
				SORT_INDEX: this.fields.getSortIndex(),
				IS_COMPLETE: this.fields.getIsComplete(),
				IS_IMPORTANT: this.fields.getIsImportant(),
				MEMBERS: [],
				ATTACHMENTS: {}
			};
			this.fields.getMembers().forEach((value, key) => {
				const {
					nameFormatted,
					type
				} = value;
				itemRequestData.MEMBERS.push({
					[key]: {
						TYPE: type,
						NAME: main_core.Text.decode(nameFormatted)
					}
				});
			});
			const attachments = this.fields.getAttachments();
			Object.keys(attachments).forEach(id => {
				itemRequestData.ATTACHMENTS[id] = attachments[id];
			});
			return itemRequestData;
		}
		getRequestData(inputData = null) {
			const title = this.fields.getTitle();
			let data = inputData || [];
			if (!this.isTaskRoot() && title !== '' && title.length > 0) {
				data.push(this.getItemRequestData());
			}
			this.getDescendants().forEach(descendant => {
				data = descendant.getRequestData(data);
			});
			return data;
		}
		appendRequestLayout() {
			if (!this.isTaskRoot()) {
				const nodeId = this.getNodeId();
				const attachments = this.fields.getAttachments();
				const prefix = `${this.optionManager.prefix}[${nodeId}]`;
				let membersLayout = '';
				let attachmentsLayout = '';
				this.fields.getMembers().forEach((value, key) => {
					membersLayout += `<input type="hidden" id="MEMBERS_TYPE_${key}" name="${prefix}[MEMBERS][${key}][TYPE]" value="${value.type}"/>`;
					membersLayout += `<input type="hidden" id="MEMBERS_NAME_${key}" name="${prefix}[MEMBERS][${key}][NAME]" value="${value.nameFormatted}"/>`;
				});
				Object.keys(attachments).forEach(id => {
					attachmentsLayout += `<input type="hidden" id="ATTACHMENTS_${id}" name="${prefix}[ATTACHMENTS][${id}]" value="${attachments[id]}"/>`;
				});
				const requestLayout = main_core.Tag.render`
				<div id="request_${nodeId}">
					<input type="hidden" id="NODE_ID" name="${prefix}[NODE_ID]" value="${nodeId}"/>
					<input type="hidden" id="PARENT_NODE_ID" name="${prefix}[PARENT_NODE_ID]" value="${this.getParent().getNodeId()}"/>
					<input type="hidden" id="ID" name="${prefix}[ID]" value="${this.fields.getId()}"/>
					<input type="hidden" id="COPIED_ID" name="${prefix}[COPIED_ID]" value="${this.fields.getCopiedId()}"/>
					<input type="hidden" id="PARENT_ID" name="${prefix}[PARENT_ID]" value="${this.fields.getParentId()}"/>
					<input type="hidden" id="TITLE" name="${prefix}[TITLE]" value="${this.fields.getTitle()}"/>
					<input type="hidden" id="SORT_INDEX" name="${prefix}[SORT_INDEX]" value="${this.fields.getSortIndex()}"/>
					<input type="hidden" id="IS_COMPLETE" name="${prefix}[IS_COMPLETE]" value="${this.fields.getIsComplete()}"/>
					<input type="hidden" id="IS_IMPORTANT" name="${prefix}[IS_IMPORTANT]" value="${this.fields.getIsImportant()}"/>
					<input type="hidden" id="MODIFY" name="${prefix}[ACTION][MODIFY]" value="${this.checkCanUpdate()}"/>
					<input type="hidden" id="REMOVE" name="${prefix}[ACTION][REMOVE]" value="${this.checkCanRemove()}"/>
					<input type="hidden" id="TOGGLE" name="${prefix}[ACTION][TOGGLE]" value="${this.checkCanToggle()}"/>
					${membersLayout}
					${attachmentsLayout}
				</div>
			`;
				main_core.Dom.remove(this.container.querySelector(`#request_${nodeId}`));
				main_core.Dom.append(requestLayout, this.container);
			}
			this.getDescendants().forEach(descendant => {
				descendant.appendRequestLayout();
			});
		}
		getAttachmentsLayout() {
			const searchId = this.fields.getId() || this.fields.getCopiedId() || this.fields.getNodeId();
			const {
				optionManager
			} = this;
			const optionAttachments = optionManager.attachments;
			let attachmentsLayout = '';
			if (optionAttachments && searchId in optionAttachments) {
				const attachments = main_core.Tag.render`${optionAttachments[searchId]}`;
				const stableAttachments = this.getStableAttachments(optionManager.getStableTreeStructure());
				const attachmentsToDelete = [];
				if (!attachments) {
					return attachmentsLayout;
				}
				attachmentsLayout = attachments;
				if (!Array.isArray(attachments)) {
					attachmentsLayout = [attachments];
				}
				Object.keys(attachmentsLayout).forEach(key => {
					const attachment = attachmentsLayout[key];
					if ('serverPreviewUrl' in attachment) {
						attachmentsLayout[key] = this.getLoadedAttachmentLayout({
							id: attachment.serverFileId,
							name: attachment.name,
							viewUrl: attachment.serverPreviewUrl,
							size: attachment.size,
							ext: attachment.name.split('.').splice(-1)[0].toLowerCase()
						});
						return;
					}
					const fileId = attachment.getAttribute('data-bx-id');
					const extension = CheckListItem.getFileExtension(attachment.getAttribute('data-bx-extension'));
					const extensionClass = `ui-icon-file-${extension}`;
					const iconContainer = attachment.querySelector(`#disk-attach-file-${fileId}`);
					const deleteButton = main_core.Tag.render`
					<div class="tasks-checklist-item-attachment-file-remove"
						 onclick="${this.onDeleteAttachmentClick.bind(this, fileId)}"></div>
				`;
					deleteButton.setAttribute('data-testid', `tasks-checklist-attachment-remove-${this.getNodeId()}-${fileId}`);
					const has = Object.prototype.hasOwnProperty;
					if (!has.call(stableAttachments, fileId)) {
						attachmentsToDelete.push(key);
						return;
					}
					if (iconContainer && !main_core.Dom.hasClass(iconContainer, extensionClass)) {
						main_core.Dom.addClass(iconContainer, extensionClass);
					}
					if (this.checkCanUpdate()) {
						main_core.Dom.append(deleteButton, attachment.querySelector('.tasks-checklist-item-attachment-file-cover'));
					}
				});
				attachmentsToDelete.sort((a, b) => b - a);
				attachmentsToDelete.forEach(id => {
					attachmentsLayout.splice(id, 1);
				});
			} else {
				this.fields.setAttachments({});
			}
			return attachmentsLayout;
		}
		getStableAttachments(item) {
			const fields = item.FIELDS;
			const id = fields.id || fields.copiedId;
			if ((id === this.fields.getId() || id === this.fields.getCopiedId()) && fields.nodeId === this.fields.getNodeId()) {
				return fields.attachments;
			}
			let found = null;
			item.DESCENDANTS.forEach(descendant => {
				if (found === null) {
					found = this.getStableAttachments(descendant);
				}
			});
			return found;
		}
		getLoadedAttachmentLayout(attachment) {
			const {
				id,
				name,
				viewUrl,
				size,
				ext
			} = attachment;
			let img = '';
			if (viewUrl) {
				img = main_core.Tag.render`
				<div class="tasks-checklist-item-attachment-file-cover" style="background-image: url(${viewUrl})">
					<div class="tasks-checklist-item-attachment-file-remove" onclick="${this.onDeleteAttachmentClick.bind(this, id)}"></div>
				</div>
			`;
			} else {
				const extension = CheckListItem.getFileExtension(ext);
				img = main_core.Tag.render`
				<div class="tasks-checklist-item-attachment-file-cover">
					<div class="ui-icon ui-icon-file-${extension}"><i></i></div>
					<div class="tasks-checklist-item-attachment-file-remove" onclick="${this.onDeleteAttachmentClick.bind(this, id)}"></div>
				</div>
			`;
			}
			const attachmentLayout = main_core.Tag.render`
			<div class="tasks-checklist-item-attachment-file" id="disk-attach-${id}" data-bx-id="${id}">
				${img}
				<div class="tasks-checklist-item-attachment-file-name">
					<label class="tasks-checklist-item-attachment-file-name-text" title="${name}">${name}</label>
				</div>
				<div class="tasks-checklist-item-attachment-file-size">
					<label class="tasks-checklist-item-attachment-file-size-text">${size}</label>
				</div>
			</div>
		`;
			attachmentLayout.querySelector('.tasks-checklist-item-attachment-file-remove').setAttribute('data-testid', `tasks-checklist-attachment-remove-${this.getNodeId()}-${id}`);
			return attachmentLayout;
		}
		onAttachmentsLoaderMenuItemClick() {
			if (this.filesLoaderPopup !== null) {
				this.filesLoaderPopup.close();
			}
		}
		getAttachmentsLoaderLayout() {
			const nodeId = this.getNodeId();
			const diskUploadMenuUID = this.getDiskUploadMenuUID();
			const {
				prefix
			} = this.optionManager;
			const ownerGlobal = this.getOwnerGlobal();
			const renderInOwnerDocument = ownerGlobal.Tag.render;
			const filesChooser = renderInOwnerDocument`
			<div id="files_chooser" data-testid="tasks-checklist-attachment-sources">
				<div id="diskuf-selectdialog-${diskUploadMenuUID}" class="diskuf-files-entity diskuf-selectdialog bx-disk">
					<div class="diskuf-files-block tasks-checklist-loader-files">
						<div class="diskuf-placeholder">
							<table class="files-list">
								<tbody class="diskuf-placeholder-tbody"></tbody>
							</table>
						</div>
					</div>
					<div class="diskuf-extended" style="display: block">
						<input type="hidden" name="${prefix}[${nodeId}][UF_CHECKLIST_FILES][]" value=""/>
						<div class="diskuf-extended-item" data-testid="tasks-checklist-attachment-source-computer">
							<label for="file_loader_${nodeId}" onclick="${this.onAttachmentsLoaderMenuItemClick.bind(this)}">
								${main_core.Loc.getMessage('TASKS_CHECKLIST_FILES_LOADER_POPUP_FROM_COMPUTER')}
							</label>
							<input class="diskuf-fileUploader" id="file_loader_${nodeId}" type="file"
									 multiple="multiple" size="1" style="display: none"/>
						</div>
						<div class="diskuf-extended-item" data-testid="tasks-checklist-attachment-source-disk"
							 onclick="${this.onAttachmentsLoaderMenuItemClick.bind(this)}">
							<span class="diskuf-selector-link">
								${main_core.Loc.getMessage('TASKS_CHECKLIST_FILES_LOADER_POPUP_FROM_B24')}
							</span>
						</div>
						<div class="diskuf-extended-item" data-testid="tasks-checklist-attachment-source-cloud"
							 onclick="${this.onAttachmentsLoaderMenuItemClick.bind(this)}">
							<span class="diskuf-selector-link-cloud" data-bx-doc-handler="gdrive">
								<span>${main_core.Loc.getMessage('TASKS_CHECKLIST_FILES_LOADER_POPUP_FROM_CLOUD')}</span>
							</span>
						</div>
					</div>
				</div>
			</div>
		`;
			this.releaseAttachmentsLoaderEvents();
			this.attachmentsLoaderEventNode = filesChooser;
			this.attachmentsLoaderEventGlobal = ownerGlobal;
			this.attachmentsLoaderEventHandlers = {
				uploadSuccess: this.OnFileUploadSuccess.bind(this),
				controllerInit: uf => {
					uf._onUploadProgress = this.onUploadProgress.bind(this);
				}
			};
			ownerGlobal.addCustomEvent(filesChooser, 'OnFileUploadSuccess', this.attachmentsLoaderEventHandlers.uploadSuccess);
			ownerGlobal.addCustomEvent(filesChooser, 'DiskDLoadFormControllerInit', this.attachmentsLoaderEventHandlers.controllerInit);
			return filesChooser;
		}
		releaseAttachmentsLoaderEvents() {
			const node = this.attachmentsLoaderEventNode;
			const handlers = this.attachmentsLoaderEventHandlers;
			const globalObject = this.attachmentsLoaderEventGlobal;
			if (node && handlers && typeof globalObject?.removeCustomEvent === 'function') {
				globalObject.removeCustomEvent(node, 'OnFileUploadSuccess', handlers.uploadSuccess);
				globalObject.removeCustomEvent(node, 'DiskDLoadFormControllerInit', handlers.controllerInit);
			}
			this.attachmentsLoaderEventNode = null;
			this.attachmentsLoaderEventGlobal = null;
			this.attachmentsLoaderEventHandlers = null;
		}
		onUploadProgress(item, progress) {
			const {
				id,
				name,
				size
			} = item;
			const newProgress = Math.min(progress, 98);
			if (!this.filesLoaderProgressBars.has(id)) {
				const myProgress = new BX.UI.ProgressRound({
					id: `load_progress_${id}`,
					value: newProgress,
					maxValue: 100,
					width: 69,
					lineSize: 5,
					fill: false,
					color: BX.UI.ProgressRound.Color.PRIMARY,
					statusType: BX.UI.ProgressRound.Status.INCIRCLE
				});
				const filePreview = main_core.Tag.render`
				<div class="tasks-checklist-item-attachment-file" id="disk-attach-${id}">
					${myProgress.getContainer()}
					<div class="tasks-checklist-item-attachment-file-name">
						<label class="tasks-checklist-item-attachment-file-name-text" title="${name}">${name}</label>
					</div>
					<div class="tasks-checklist-item-attachment-file-size">
						<label class="tasks-checklist-item-attachment-file-size-text">${size}</label>
					</div>
				</div>
			`;
				this.filesLoaderProgressBars.set(id, myProgress);
				main_core.Dom.append(filePreview, this.getAttachmentsContainer());
			}
			if (!item.progressBarWidth) {
				item.progressBarWidth = 5;
			}
			if (newProgress > item.progressBarWidth) {
				item.progressBarWidth = Math.ceil(newProgress);
				item.progressBarWidth = item.progressBarWidth > 100 ? 100 : item.progressBarWidth;
				if (this.filesLoaderProgressBars.has(id)) {
					this.filesLoaderProgressBars.get(id).update(item.progressBarWidth);
				}
			}
		}
		OnFileUploadSuccess(fileResult, uf, file, uploaderFile) {
			if (typeof file === 'undefined' || typeof uploaderFile === 'undefined') {
				return;
			}
			const attachmentId = fileResult.element_id.toString();
			const attachment = {
				id: attachmentId,
				name: fileResult.element_name,
				viewUrl: fileResult.element_url,
				size: uploaderFile.size,
				ext: uploaderFile.ext
			};
			this.fields.addAttachments({
				[attachmentId]: attachmentId
			});
			this.filesLoaderProgressBars.delete(uploaderFile.id);
			const attachmentProgress = this.getAttachmentsContainer().querySelector(`#disk-attach-${uploaderFile.id}`);
			const attachmentLayout = this.getLoadedAttachmentLayout(attachment);
			if (attachmentProgress) {
				main_core.Dom.replace(attachmentProgress, attachmentLayout);
			} else {
				main_core.Dom.append(attachmentLayout, this.getAttachmentsContainer());
			}
			const id = this.fields.getId();
			const optionAttachments = this.optionManager.attachments;
			if (optionAttachments) {
				if (id in optionAttachments) {
					this.optionManager.attachments[id] += attachmentLayout.outerHTML;
				} else {
					this.optionManager.attachments[id] = attachmentLayout.outerHTML;
				}
			}
			this.emitCheckListChanged('fileUpload');
		}
		getTaskRootLayout(children) {
			this.container = main_core.Tag.render`
			<div class="tasks-checklist-task-root">
				<div id="subItems_${this.getNodeId()}">
					${children}
				</div>
			</div>
		`;
			return this.container;
		}
		getCheckListLayout(children) {
			const nodeId = this.getNodeId();
			const value = this.fields.getCompletedCount();
			const maxValue = this.fields.getTotalCount();
			const layouts = {
				listActionsPanel: main_core.Tag.render`<div class="tasks-checklist-items-list-actions droppable"></div>`,
				completeAllButton: main_core.Tag.render`
				<div class="tasks-checklist-action-complete-all-btn" onclick="${this.onCompleteAllButtonClick.bind(this)}">
					${main_core.Loc.getMessage('TASKS_CHECKLIST_COMPLETE_ALL')}
				</div>
			`,
				groupButton: '',
				dndButton: main_core.Tag.render`<div class="tasks-checklist-wrapper-dragndrop"></div>`,
				moveButton: this.createMoveTrigger()
			};
			layouts.dndButton.setAttribute('aria-hidden', 'true');
			layouts.completeAllButton.setAttribute('data-testid', `tasks-checklist-complete-all-${nodeId}`);
			if (this.checkCanAdd()) {
				const addButtonLayout = main_core.Tag.render`
				<a class="tasks-checklist-item-add-btn" onclick="${this.onAddCheckListItemClick.bind(this)}">
					${main_core.Loc.getMessage('TASKS_CHECKLIST_ADD_NEW_ITEM')}
				</a>
			`;
				const groupButton = main_core.Tag.render`
				<div class="tasks-checklist-action-group-btn" onclick="${this.onGroupButtonClick.bind(this)}">
					${main_core.Loc.getMessage('TASKS_CHECKLIST_GROUP_ACTIONS')}
				</div>
			`;
				addButtonLayout.setAttribute('data-testid', `tasks-checklist-item-add-${nodeId}`);
				groupButton.setAttribute('data-testid', `tasks-checklist-group-${nodeId}`);
				main_core.Dom.append(addButtonLayout, layouts.listActionsPanel);
				layouts.groupButton = groupButton;
			}
			if (this.checkCanRemove()) {
				const removeButtonLayout = main_core.Tag.render`
				<a class="tasks-checklist-item-remove-btn" onclick="${this.onDeleteClick.bind(this)}">
					${main_core.Loc.getMessage('TASKS_CHECKLIST_DELETE_CHECKLIST')}
				</a>
			`;
				removeButtonLayout.setAttribute('data-testid', `tasks-checklist-remove-${nodeId}`);
				main_core.Dom.append(removeButtonLayout, layouts.listActionsPanel);
			}
			if (!this.checkCanDrag()) {
				layouts.dndButton.style.visibility = 'hidden';
			}
			if (!this.showCompleteAllButton()) {
				layouts.completeAllButton = '';
			}
			this.progress = new BX.UI.ProgressBar({
				value,
				maxValue,
				size: BX.UI.ProgressBar.Size.MEDIUM,
				textAfter: CheckListItem.getProgressText(value, maxValue)
			});
			this.container = main_core.Tag.render`
			<div class="tasks-checklist-wrapper tasks-checklist-item-group-editor-collapse" id="${nodeId}">
				<div class="tasks-checklist-header-wrapper droppable">
					${layouts.dndButton}
					<div class="tasks-checklist-header-block">
						<div class="tasks-checklist-header-inner">
							<div class="tasks-checklist-header-name"
								 onmousedown="${this.onHeaderMouseDown.bind(this)}"
								 onmouseup="${this.onHeaderMouseUp.bind(this)}">
								${this.getTitleLayout()}
								<div class="tasks-checklist-header-name-edit-btn"></div>
							</div>
							<div class="tasks-checklist-header-progress-block">
								<div class="tasks-checklist-header-progress" id="progress_${nodeId}">
									${this.progress.getContainer()}
								</div>
							</div>
						</div>
					</div>
					<div class="tasks-checklist-header-actions">
						${layouts.moveButton}
						${layouts.completeAllButton}
						${layouts.groupButton}
						<div class="tasks-checklist-action-collapse-btn collapsed" onclick="${this.onCollapseButtonClick.bind(this)}"></div>
					</div>
				</div>
				<div class="tasks-checklist-items-wrapper">
					<div class="tasks-checklist-items-list" id="subItems_${nodeId}">
						${children}
					</div>
					${layouts.listActionsPanel}
				</div>
			</div>
		`;
			this.container.setAttribute('data-testid', `tasks-checklist-root-${nodeId}`);
			this.container.querySelector('.tasks-checklist-header-wrapper .tasks-checklist-header-name-edit-btn').setAttribute('data-testid', `tasks-checklist-title-${nodeId}`);
			this.container.querySelector('.tasks-checklist-header-actions .tasks-checklist-action-collapse-btn').setAttribute('data-testid', `tasks-checklist-collapse-${nodeId}`);
			this.container.querySelector(':scope > .tasks-checklist-items-wrapper > .tasks-checklist-items-list').setAttribute('data-testid', `tasks-checklist-items-${nodeId}`);
			return this.container;
		}
		getCheckListItemLayout(children) {
			const nodeId = this.getNodeId();
			const layouts = {
				deleteButton: main_core.Tag.render`<button class="tasks-checklist-item-remove" onclick="${this.onDeleteClick.bind(this)}"></button>`,
				dndButton: main_core.Tag.render`<div class="tasks-checklist-item-dragndrop"></div>`,
				moveButton: this.createMoveTrigger(),
				attachments: this.getAttachmentsLayout()
			};
			layouts.dndButton.setAttribute('aria-hidden', 'true');
			layouts.deleteButton.setAttribute('data-testid', `tasks-checklist-item-remove-${nodeId}`);
			if (!this.checkCanRemove()) {
				layouts.deleteButton = '';
			}
			if (!this.checkCanDrag()) {
				layouts.dndButton.style.visibility = 'hidden';
			}
			this.progress = new BX.UI.ProgressRound({
				id: `progress_${nodeId}`,
				value: this.fields.getCompletedCount(),
				maxValue: this.fields.getTotalCount(),
				width: 20,
				lineSize: 3,
				fill: false,
				color: BX.UI.ProgressRound.Color.PRIMARY
			});
			this.container = main_core.Tag.render`
			<div class="tasks-checklist-item" id="${nodeId}">
				<div class="tasks-checklist-item-inner droppable ${this.fields.getIsComplete() ? 'tasks-checklist-item-solved' : ''}"
					 onmousedown="${this.onInnerContainerMouseDown.bind(this)}" onmouseup="${this.onInnerContainerMouseUp.bind(this)}">
					${layouts.dndButton}
					<div class="tasks-checklist-item-flag-block">
						<div class="tasks-checklist-item-flag">
							<label class="tasks-checklist-item-flag-element" onclick="${this.onCompleteButtonClick.bind(this)}">
								<span class="tasks-checklist-item-flag-sub-checklist-progress" id="progress_${nodeId}"
										aria-hidden="true">
									${this.progress.getContainer()}
								</span>
								<span class="tasks-checklist-item-flag-element-decorate"></span>
							</label>
						</div>
					</div>
					<div class="tasks-checklist-item-content-block">
						<div class="tasks-checklist-item-number">${this.fields.getDisplaySortIndex()}</div>
						${this.fields.getIsImportant() ? this.getImportantLayout() : ''}
						<div class="tasks-checklist-item-description">
							${this.getTitleLayout()}
						</div>
					</div>
					<div class="tasks-checklist-item-additional-block">
						${layouts.moveButton}
						${layouts.deleteButton}
					</div>
					<div class="tasks-checklist-item-actions-block">
						<input class="tasks-checklist-item-group-checkbox" id="select_${nodeId}" type="checkbox"
								 onclick="${this.onSelectCheckboxClick.bind(this)}"/>
					</div>
				</div>
				<div class="tasks-checklist-item-attachment">
					<div class="tasks-checklist-item-attachment-list" id="attachments_${nodeId}">
						${layouts.attachments}
					</div>
				</div>
				<div class="tasks-checklist-sublist-items-wrapper" id="subItems_${nodeId}">
					${children}
				</div>
			</div>
		`;
			this.container.setAttribute('data-testid', `tasks-checklist-item-${nodeId}`);
			this.container.querySelector(':scope > .tasks-checklist-item-inner .tasks-checklist-item-flag-element-decorate').setAttribute('data-testid', `tasks-checklist-item-complete-${nodeId}`);
			this.container.querySelector(':scope > .tasks-checklist-item-inner .tasks-checklist-item-number').setAttribute('data-testid', `tasks-checklist-item-title-${nodeId}`);
			this.container.querySelector(':scope > .tasks-checklist-item-inner .tasks-checklist-item-group-checkbox').setAttribute('data-testid', `tasks-checklist-item-select-${nodeId}`);
			return this.container;
		}
		getLayout() {
			const children = [];
			this.descendants.forEach(descendant => {
				children.push(descendant.getLayout());
			});
			if (this.isTaskRoot()) {
				return this.getTaskRootLayout(children);
			}
			if (this.isCheckList()) {
				const checkListLayout = this.getCheckListLayout(children);
				this.handleCheckListChanges();
				return checkListLayout;
			}
			return this.getCheckListItemLayout(children);
		}
	}
	class MobileCheckListItem extends CheckListItem {
		class = MobileCheckListItem;
		checkedClass = 'mobile-task-checklist-item-checked';
		hiddenClass = 'mobile-task-checklist-item-hidden';
		collapseClass = 'mobile-task-checklist-section-collapse';
		wrapperClass = 'mobile-task-checklist-wrapper';
		showClass = 'mobile-checklist-item-show';
		hideClass = 'mobile-checklist-item-hide';
		skipUpdateClasses = {
			header: ['.tasks-checklist-item-auditor', '.tasks-checklist-item-accomplice', '.tasks-checklist-item-link'],
			item: ['.tasks-checklist-item-auditor', '.tasks-checklist-item-accomplice', '.tasks-checklist-item-link', '.mobile-task-checklist-item-checker', '.mobile-task-checklist-item-param', '.mobile-task-checklist-item-controls']
		};
		static addDangerToElement(element) {
			const dangerClass = 'mobile-task-checklist-error';
			if (!main_core.Dom.hasClass(element, dangerClass)) {
				main_core.Dom.addClass(element, dangerClass);
			}
		}
		getItemRequestData() {
			const itemRequestData = {
				PARENT_ID: this.fields.getParentId(),
				TITLE: main_core.Text.decode(this.fields.getTitle()),
				IS_COMPLETE: this.fields.getIsComplete(),
				IS_IMPORTANT: this.fields.getIsImportant(),
				MEMBERS: {},
				ATTACHMENTS: this.fields.getAttachments() || {}
			};
			const membersTypes = {
				accomplice: 'A',
				auditor: 'U'
			};
			this.fields.getMembers().forEach((value, key) => {
				itemRequestData.MEMBERS[key] = {
					TYPE: membersTypes[value.type]
				};
			});
			return itemRequestData;
		}
		onChecklistAjaxError() {
			BXMobileApp.Events.postToComponent('onChecklistAjaxError', {
				taskId: this.optionManager.entityId,
				taskGuid: this.optionManager.taskGuid
			}, 'tasks.view');
		}
		sendAddAjaxAction() {
			return new Promise((resolve, reject) => {
				const fields = this.getItemRequestData();
				const parent = this.getParent();
				fields.PARENT_ID = parent.fields.getId() || (parent.isTaskRoot() ? 0 : null);
				BX.ajax.runAction('tasks.task.checklist.add', {
					data: {
						taskId: this.optionManager.entityId,
						fields
					}
				}).then(response => {
					if (response.status === 'success') {
						const {
							checkListItem
						} = response.data;
						this.fields.setId(checkListItem.id);
						resolve();
					} else {
						this.onChecklistAjaxError();
						reject();
					}
				}).catch(() => {
					this.onChecklistAjaxError();
					reject();
				});
			});
		}
		sendUpdateAjaxAction(fields, onFailCallback = null) {
			const onFailFunction = onFailCallback || this.onChecklistAjaxError.bind(this);
			BX.ajax.runAction('tasks.task.checklist.update', {
				data: {
					taskId: this.optionManager.entityId,
					checkListItemId: this.fields.getId(),
					fields
				}
			}).then(response => {
				if (response.status !== 'success') {
					onFailFunction();
				}
			}).catch(() => onFailFunction());
		}
		sendRemoveAjaxAction() {
			BX.ajax.runAction('tasks.task.checklist.delete', {
				data: {
					taskId: this.optionManager.entityId,
					checkListItemId: this.fields.getId()
				}
			}).then(response => {
				if (response.status !== 'success') {
					this.onChecklistAjaxError();
				}
			}).catch(() => this.onChecklistAjaxError());
		}
		sendMembersAddAjaxAction(member, focusInput) {
			const map = {
				auditor: {
					actionName: 'addAuditors',
					paramName: 'auditorsIds',
					letter: 'U'
				},
				accomplice: {
					actionName: 'addAccomplices',
					paramName: 'accomplicesIds',
					letter: 'A'
				}
			};
			const currentType = map[member.type];
			const toChecklistAddAction = 'tasks.task.checklist.addMembers';
			const toChecklistAddData = {
				taskId: this.optionManager.entityId,
				checkListItemId: this.fields.getId(),
				members: {
					[member.id]: currentType.letter
				}
			};
			BX.ajax.runAction(toChecklistAddAction, {
				data: toChecklistAddData
			}).then(toChecklistAddResponse => {
				if (toChecklistAddResponse.status === 'success') {
					if (focusInput) {
						this.toggleUpdateMode();
					}
					BX.ajax.runAction(`tasks.task.${currentType.actionName}`, {
						data: {
							taskId: this.optionManager.entityId,
							[currentType.paramName]: [member.id]
						}
					});
				} else {
					this.fields.removeMember(member.id);
				}
			}).catch(() => this.fields.removeMember(member.id));
		}
		sendMoveAfterAjaxAction(afterItem) {
			BX.ajax.runAction('tasks.task.checklist.moveAfter', {
				data: {
					taskId: this.optionManager.entityId,
					checkListItemId: this.fields.getId(),
					afterItemId: afterItem.fields.getId()
				}
			}).then(response => {
				if (response.status !== 'success') {
					this.onChecklistAjaxError();
				}
			}).catch(() => this.onChecklistAjaxError());
		}
		getPopupMenuItems() {
			const locPrefix = 'TASKS_CHECKLIST_MOBILE_POPUP_MENU_';
			const popupMenuItems = [];
			const popupMenuItemsBuildMap = {
				checklist: {
					addAuditor: {
						condition: this.checkCanAddAccomplice.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}ADD_AUDITOR`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-add-auditor.png'
					},
					addAccomplice: {
						condition: this.checkCanAddAccomplice.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}ADD_ACCOMPLICE`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-add-accomplice.png'
					},
					rename: {
						condition: this.checkCanUpdate.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}RENAME`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-rename.png'
					},
					remove: {
						condition: this.checkCanRemove.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}REMOVE`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-remove.png'
					}
				},
				checklistItem: {
					addFile: {
						condition: this.checkCanUpdate.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}ADD_FILE`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-add-file.png'
					},
					addAuditor: {
						condition: this.checkCanAddAccomplice.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}ADD_AUDITOR`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-add-auditor.png'
					},
					addAccomplice: {
						condition: this.checkCanAddAccomplice.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}ADD_ACCOMPLICE`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-add-accomplice.png'
					},
					tabIn: {
						condition: this.checkCanTabIn.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}TAB_IN`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-tab-in.png'
					},
					tabOut: {
						condition: this.checkCanTabOut.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}TAB_OUT`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-tab-out.png'
					},
					important: {
						condition: this.checkCanUpdate.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}IMPORTANT`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-important.png'
					},
					toAnotherChecklist: {
						condition: this.checkCanUpdate.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}TO_ANOTHER_CHECKLIST`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-to-another-checklist.png'
					},
					remove: {
						condition: this.checkCanRemove.bind(this),
						sectionCode: '0',
						title: main_core.Loc.getMessage(`${locPrefix}REMOVE`),
						iconUrl: '/bitrix/js/tasks/checklist/images/mobile-checklist-remove.png'
					}
				}
			};
			const type = this.isCheckList() ? 'checklist' : 'checklistItem';
			Object.keys(popupMenuItemsBuildMap[type]).forEach(id => {
				const {
					sectionCode,
					title,
					iconUrl,
					condition
				} = popupMenuItemsBuildMap[type][id];
				popupMenuItems.push({
					id,
					sectionCode,
					title,
					iconUrl,
					disable: !condition()
				});
			});
			return popupMenuItems;
		}
		getPopupChecklistsList() {
			const checkList = this.getCheckList();
			const checkLists = this.getRootNode().getDescendants().filter(item => item !== checkList);
			const popupChecklistsList = [];
			checkLists.forEach(descendant => {
				popupChecklistsList.push({
					id: descendant.getNodeId(),
					title: main_core.Text.decode(descendant.fields.getTitle()),
					sectionCode: '0'
				});
			});
			popupChecklistsList.push({
				id: 'newChecklist',
				title: main_core.Tag.message`+ ${'TASKS_CHECKLIST_PANEL_TO_ANOTHER_CHECKLIST_POPUP_NEW_CHECKLIST'}`,
				sectionCode: '0'
			});
			return popupChecklistsList;
		}
		onMemberSelectedEvent(eventData) {
			const {
				nodeId,
				member,
				position,
				focusInput
			} = eventData;
			const node = this.findChild(nodeId);
			if (!node) {
				return;
			}
			const title = node.fields.getTitle();
			let newTitle = '';
			member.nameFormatted = main_core.Text.encode(member.nameFormatted);
			if (focusInput) {
				const start = position || 0;
				const startSpace = start === 0 || start - 1 === 0 || title.charAt(start - 2) === ' ' ? '' : ' ';
				const endSpace = title.charAt(start - 1) === ' ' ? '' : ' ';
				const newInputText = `${title.slice(0, start - 1)}${startSpace}${member.nameFormatted}${endSpace}`;
				newTitle = `${newInputText}${title.slice(start)}`;
			} else {
				const space = title.slice(-1) === ' ' ? '' : ' ';
				newTitle = `${title}${space}${member.nameFormatted}`;
			}
			node.fields.addMember(member);
			node.updateTitle(main_core.Text.decode(newTitle));
			node.updateTitleNode();
			if (!this.checkEditMode()) {
				node.sendUpdateAjaxAction({
					TITLE: main_core.Text.decode(node.fields.getTitle())
				});
				node.sendMembersAddAjaxAction(member, focusInput);
			} else if (focusInput) {
				node.toggleUpdateMode();
			}
		}
		onAddAttachmentEvent(eventData) {
			const {
				nodeId,
				attachment
			} = eventData;
			const node = this.findChild(nodeId);
			if (node) {
				const key = Object.keys(attachment)[0];
				const value = Object.values(attachment)[0];
				node.fields.addAttachments({
					[`n${key}`]: value
				});
			}
		}
		onRemoveAttachmentEvent(eventData) {
			const {
				nodeId,
				attachmentId
			} = eventData;
			const node = this.findChild(nodeId);
			if (node) {
				node.fields.removeAttachment(attachmentId);
				node.fields.removeAttachment(`n${attachmentId}`);
			}
		}
		getFakeAttachmentsCount(filesToRemove, filesToAdd) {
			const attachmentsIds = Object.keys(this.fields.getAttachments());
			const countWithRemovable = attachmentsIds.filter(id => !filesToRemove.includes(id)).length;
			return countWithRemovable + filesToAdd.length;
		}
		setLayoutAttachmentsCount(attachmentsCount) {
			const newAttachmentsLayout = main_core.Tag.render`
			<div class="mobile-task-checklist-item-param" id="attachments_${this.getNodeId()}" onclick="${this.onAttachmentsLayoutClick.bind(this)}">
				${attachmentsCount > 0 ? `<div class="mobile-task-checklist-item-param-attach">${attachmentsCount}</div>` : ''}
			</div>
		`;
			main_core.Dom.replace(this.getAttachmentsContainer(), newAttachmentsLayout);
		}
		updateNodeAttachments(filesToRemove, filesToAdd, attachments = null) {
			if (attachments) {
				this.fields.setAttachments(attachments);
			}
			const fakeAttachmentsCount = this.getFakeAttachmentsCount(filesToRemove, filesToAdd);
			this.setLayoutAttachmentsCount(fakeAttachmentsCount);
		}
		onAttachFilesEvent(eventData) {
			const {
				nodeId,
				filesToRemove,
				filesToAdd,
				attachments,
				checkListItemId
			} = eventData;
			const node = nodeId ? this.findChild(nodeId) : this.findById(checkListItemId);
			if (node) {
				node.updateNodeAttachments(filesToRemove, filesToAdd, attachments);
			}
		}
		onRemoveFilesEvent(eventData) {
			const {
				nodeId,
				filesToRemove,
				filesToAdd,
				attachments
			} = eventData;
			const node = this.findChild(nodeId);
			if (node) {
				node.updateNodeAttachments(filesToRemove, filesToAdd, attachments);
			}
		}
		onFakeAttachFilesEvent(eventData) {
			const {
				nodeId,
				filesToRemove,
				filesToAdd,
				checkListItemId
			} = eventData;
			const node = nodeId ? this.findChild(nodeId) : this.findById(checkListItemId);
			if (node) {
				node.updateNodeAttachments(filesToRemove, filesToAdd);
			}
		}
		onFakeRemoveFilesEvent(eventData) {
			const {
				nodeId,
				filesToRemove,
				filesToAdd
			} = eventData;
			const node = this.findChild(nodeId);
			if (node) {
				node.updateNodeAttachments(filesToRemove, filesToAdd);
			}
		}
		onRenameEvent(eventData) {
			const node = this.findChild(eventData.nodeId);
			if (node) {
				node.toggleUpdateMode();
			}
		}
		onRemoveEvent(eventData) {
			const node = this.findChild(eventData.nodeId);
			if (node) {
				if (!this.checkEditMode() && node.fields.getId()) {
					node.sendRemoveAjaxAction();
				}
				node.deleteAction(false);
				node.getParent().updateIndexes();
				node.handleCheckListChanges();
			}
		}
		onTabInEvent(eventData) {
			const node = this.findChild(eventData.nodeId);
			if (node && node.checkCanTabIn()) {
				node.tabIn();
				if (!this.checkEditMode()) {
					if (node.getLeftSibling()) {
						node.sendMoveAfterAjaxAction(node.getLeftSibling());
					} else {
						const fields = {
							PARENT_ID: node.getParent().fields.getId(),
							SORT_INDEX: node.fields.getSortIndex()
						};
						const onFailCallback = () => {
							node.tabOut();
						};
						node.sendUpdateAjaxAction(fields, onFailCallback);
					}
				}
			}
		}
		onTabOutEvent(eventData) {
			const node = this.findChild(eventData.nodeId);
			if (node && node.checkCanTabOut()) {
				if (!this.checkEditMode()) {
					node.sendMoveAfterAjaxAction(node.getParent());
				}
				node.tabOut();
			}
		}
		onImportantEvent(eventData) {
			const node = this.findChild(eventData.nodeId);
			if (node) {
				node.toggleImportant();
				if (!this.checkEditMode()) {
					const onFailCallback = () => {
						node.toggleImportant();
					};
					node.sendUpdateAjaxAction({
						IS_IMPORTANT: node.fields.getIsImportant()
					}, onFailCallback);
				}
			}
		}
		onToAnotherCheckListEvent(eventData) {
			const {
				nodeId,
				checklistId
			} = eventData;
			const node = this.findChild(nodeId);
			if (!node) {
				return;
			}
			if (checklistId === 'newChecklist') {
				node.moveToNewCheckList(this.getDescendantsCount() + 1);
			} else {
				node.makeChildOf(this.findChild(checklistId));
				node.handleCheckListChanges();
				if (!this.checkEditMode()) {
					if (node.getLeftSibling()) {
						node.sendMoveAfterAjaxAction(node.getLeftSibling());
					} else {
						node.sendUpdateAjaxAction({
							PARENT_ID: node.getParent().fields.getId(),
							SORT_INDEX: node.fields.getSortIndex()
						});
					}
				}
			}
		}
		getNativeComponentName() {
			return this.checkEditMode() ? 'tasks.edit' : 'tasks.view';
		}
		checkEditMode() {
			return this.optionManager.isEditMode();
		}
		checkCanTabIn() {
			return !this.isTaskRoot() && !this.isCheckList() && !this.isFirstDescendant();
		}
		checkCanTabOut() {
			return !this.isTaskRoot() && !this.isCheckList() && !this.getParent().isCheckList();
		}
		showEditorPanel(item, nodeToPosition = null) {
			// no editor panel in mobile version
		}
		getTitleNodeClass() {
			return this.isCheckList() ? 'mobile-task-checklist-head-title-text' : 'mobile-task-checklist-item-text';
		}
		getInnerContainer() {
			return this.container.querySelector(this.isCheckList() ? '.mobile-task-checklist-head-title' : '.mobile-task-checklist-item');
		}
		moveToNewCheckList(number) {
			const title = `${main_core.Loc.getMessage('TASKS_CHECKLIST_NEW_CHECKLIST_TITLE')}`.replace('#ITEM_NUMBER#', number);
			const newCheckList = new MobileCheckListItem({
				TITLE: title
			});
			this.getRootNode().addCheckListItem(newCheckList).then(() => {
				this.makeChildOf(newCheckList);
				this.handleCheckListChanges();
				if (!this.checkEditMode()) {
					newCheckList.sendAddAjaxAction().then(() => {
						this.sendUpdateAjaxAction({
							PARENT_ID: this.getParent().fields.getId(),
							SORT_INDEX: this.fields.getSortIndex()
						});
					}, () => {});
				}
			});
		}
		toggleImportant() {
			if (this.fields.getIsImportant()) {
				this.fields.setIsImportant(false);
				main_core.Dom.removeClass(this.getInnerContainer(), 'mobile-task-checklist-item-important');
			} else {
				this.fields.setIsImportant(true);
				main_core.Dom.addClass(this.getInnerContainer(), 'mobile-task-checklist-item-important');
			}
		}
		handleUpdateEnding(createNewItem = false) {
			const input = this.container.querySelector(`#text_${this.getNodeId()}`);
			const text = input.value.trim();
			if (text.length === 0) {
				if (this.checkCanDeleteOnUpdateEnding()) {
					if (!this.checkEditMode() && this.fields.getId()) {
						this.sendRemoveAjaxAction();
					}
					this.deleteAction(false);
					this.getParent().updateIndexes();
					this.handleCheckListIsEmpty();
				} else {
					MobileCheckListItem.addDangerToElement(input.parentElement);
				}
			} else if (createNewItem) {
				this.getParent().addCheckListItem(null, this);
			} else {
				this.disableUpdateMode();
				this.handleTaskOptions();
				if (!this.checkEditMode()) {
					if (this.fields.getId()) {
						const itemRequestData = this.getItemRequestData();
						const members = itemRequestData.MEMBERS;
						this.sendUpdateAjaxAction({
							TITLE: itemRequestData.TITLE,
							MEMBERS: Object.keys(members).length > 0 ? members : ''
						});
					} else {
						this.sendAddAjaxAction().then(() => {}, () => {});
					}
				}
			}
		}
		onInputBeforeInput(e) {
			const memberSelectorCallKeys = ['@', '+'];
			const position = CheckListItem.getInputSelection(this.input).start;
			if (memberSelectorCallKeys.includes(e.data) && this.checkCanAddAccomplice()) {
				const params = {
					position,
					nodeId: this.getNodeId()
				};
				BXMobileApp.Events.postToComponent('onChecklistInputMemberSelectorCall', params, this.getNativeComponentName());
				e.preventDefault();
			}
		}
		onInputKeyPressed(e) {
			if (e.keyCode === CheckListItem.keyCodes.enter) {
				this.toggleUpdateMode(e);
				e.preventDefault();
			}
		}
		getParamsForMobileEvent(type) {
			if (!['settings', 'attachments'].includes(type)) {
				return {};
			}
			const {
				entityId,
				entityType,
				taskGuid,
				diskOptions,
				mode
			} = this.optionManager;
			const defaultParams = {
				taskGuid,
				taskId: entityId,
				nodeId: this.getNodeId(),
				disk: diskOptions,
				ajaxData: {
					entityId,
					mode,
					checkListItemId: this.checkEditMode() ? this.getNodeId() : this.fields.getId(),
					entityTypeId: `${entityType.toLowerCase()}Id`
				}
			};
			let localParams = {};
			if (type === 'settings') {
				localParams = {
					popupChecklists: this.getPopupChecklistsList(),
					popupMenuItems: this.getPopupMenuItems(),
					popupMenuSections: [{
						id: '0',
						title: main_core.Text.decode(this.fields.getTitle())
					}]
				};
			} else if (type === 'attachments') {
				localParams = {
					attachmentsIds: Object.keys(this.fields.getAttachments()),
					canUpdate: this.checkCanUpdate()
				};
			}
			return {
				...defaultParams,
				...localParams
			};
		}
		onAttachmentsLayoutClick() {
			const params = this.getParamsForMobileEvent('attachments');
			BXMobileApp.Events.postToComponent('onChecklistAttachmentsClick', params, this.getNativeComponentName());
		}
		onSettingsClick() {
			const params = this.getParamsForMobileEvent('settings');
			BXMobileApp.Events.postToComponent('onChecklistSettingsClick', params, this.getNativeComponentName());
		}
		getUpdateModeLayout() {
			const nodeId = this.getNodeId();
			if (this.isCheckList()) {
				return main_core.Tag.render`
				<div class="mobile-task-checklist-head-title mobile-task-checklist-item-edit-mode">
					<input class="mobile-task-checklist-item-input" type="text" id="text_${nodeId}"
							 value="${this.fields.getTitle()}"
							 onkeypress="${this.onInputKeyPressed.bind(this)}"
							 onblur="${this.rememberInputState.bind(this)}"/>
				</div>
			`;
			}
			const progressBarLayout = new BX.Mobile.Tasks.CheckList.ProgressRound({
				value: this.fields.getCompletedCount(),
				maxValue: this.fields.getTotalCount(),
				width: 29,
				lineSize: 3,
				fill: false,
				color: BX.UI.ProgressRound.Color.PRIMARY
			});
			return main_core.Tag.render`
			<div class="mobile-task-checklist-item mobile-task-checklist-item-edit-mode ${this.fields.getIsComplete() ? this.checkedClass : ''}">
				<div class="mobile-task-checklist-item-checker">
					${progressBarLayout.getContainer()}
				</div>
				<div class="mobile-task-checklist-item-title">
					<div class="tasks-checklist-item-number" style="display: none">${this.fields.getDisplaySortIndex()}</div>
					<input class="mobile-task-checklist-item-input" type="text" id="text_${nodeId}"
							 placeholder="${main_core.Loc.getMessage('TASKS_CHECKLIST_NEW_ITEM_PLACEHOLDER')}"
							 value="${this.fields.getTitle()}"
							 onkeypress="${this.onInputKeyPressed.bind(this)}"
							 onblur="${this.rememberInputState.bind(this)}"/>
				</div>
			</div>
		`;
		}
		getAttachmentsLayout() {
			const attachmentsCount = Object.keys(this.fields.getAttachments()).length;
			return main_core.Tag.render`
			<div class="mobile-task-checklist-item-param" id="attachments_${this.getNodeId()}" onclick="${this.onAttachmentsLayoutClick.bind(this)}">
				${attachmentsCount > 0 ? `<div class="mobile-task-checklist-item-param-attach">${attachmentsCount}</div>` : ''}
			</div>
		`;
		}
		getCheckListLayout(children) {
			const nodeId = this.getNodeId();
			const settingsLayout = main_core.Tag.render`
			<div class="mobile-task-checklist-setting" onclick="${this.onSettingsClick.bind(this)}"></div>
		`;
			const addButtonLayout = main_core.Tag.render`
			<div class="mobile-task-checklist-add-button" onclick="${this.onAddCheckListItemClick.bind(this)}">
				<div class="mobile-task-checklist-add-text">
					${main_core.Loc.getMessage('TASKS_CHECKLIST_ADD_NEW_ITEM')}
				</div>
			</div>
		`;
			this.progress = new BX.Mobile.Tasks.CheckList.ProgressRound({
				width: 29,
				lineSize: 3,
				value: this.fields.getCompletedCount(),
				maxValue: this.fields.getTotalCount(),
				statusType: BX.UI.ProgressRound.Status.COUNTER
			});
			this.container = main_core.Tag.render`
			<div class="mobile-task-checklist-section" id="${nodeId}" data-role="mobile-task-checklist">
				<div class="mobile-task-checklist-head">
					<div class="mobile-task-checklist-counter">
						<div class="mobile-task-checklist-counter-progress" id="progress_${nodeId}">
							${this.progress.getContainer()}
						</div>
					</div>
					<div class="mobile-task-checklist-head-title" onclick="${this.onHeaderClickDone.bind(this)}">
						${this.getTitleLayout()}
					</div>
					<div class="mobile-task-checklist-controls">
						${this.checkCanUpdate() ? settingsLayout : ''}
						<div class="mobile-task-checklist-visible"
							 onclick="${this.onCollapseButtonClick.bind(this)}"></div>
					</div>
				</div>
				<div class="mobile-task-checklist-wrapper">
					<div class="mobile-task-checklist" id="subItems_${nodeId}">
						${children}
					</div>
					${this.checkCanAdd() ? addButtonLayout : ''}
				</div>
			</div>
		`;
			return this.container;
		}
		getCheckListItemLayout(children) {
			const nodeId = this.getNodeId();
			const settingsLayout = main_core.Tag.render`
			<div class="mobile-task-checklist-item-setting" onclick="${this.onSettingsClick.bind(this)}"></div>
		`;
			this.progress = new BX.Mobile.Tasks.CheckList.ProgressRound({
				id: `progress_${nodeId}`,
				value: this.fields.getCompletedCount(),
				maxValue: this.fields.getTotalCount(),
				width: 29,
				lineSize: 3,
				fill: false,
				color: BX.UI.ProgressRound.Color.PRIMARY
			});
			this.container = main_core.Tag.render`
			<div class="mobile-task-checklist-item-wrapper" id="${nodeId}">
				<div class="mobile-task-checklist-item ${this.fields.getIsComplete() ? this.checkedClass : ''} ${this.fields.getIsImportant() ? 'mobile-task-checklist-item-important' : ''}"
					 onclick="${this.onInnerContainerClickDone.bind(this)}">
					<div class="mobile-task-checklist-item-checker" id="progress_${nodeId}"
						 onclick="${this.onCompleteButtonClick.bind(this)}">
						${this.progress.getContainer()}
					</div>
					<div class="mobile-task-checklist-item-title">
						<div class="tasks-checklist-item-number" style="display: none">${this.fields.getDisplaySortIndex()}</div>
						${this.getTitleLayout()}
					</div>
					${this.getAttachmentsLayout()}
					<div class="mobile-task-checklist-item-controls">
						${this.checkCanUpdate() ? settingsLayout : ''}
					</div>
				</div>
				<div class="mobile-task-checklist" id="subItems_${nodeId}">
					${children}
				</div>
			</div>
		`;
			return this.container;
		}
	}

	exports.CheckListEditorPanel = CheckListEditorPanel;
	exports.CheckListItem = CheckListItem;
	exports.CheckListMoveMenu = CheckListMoveMenu;
	exports.MobileCheckListItem = MobileCheckListItem;
	exports.getCheckListMovePopupId = getCheckListMovePopupId;

})(this.BX.Tasks = this.BX.Tasks || {}, window, window, BX, BX.Event, BX.UI.Accessibility, BX.UI.IconSet);
//# sourceMappingURL=check-list-item.bundle.js.map
