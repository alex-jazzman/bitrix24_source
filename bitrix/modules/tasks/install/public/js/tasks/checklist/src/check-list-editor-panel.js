import { Dom, Event, Loc, ZIndexManager } from 'main.core';
import { FocusKeys, FocusNavigator, FocusZone, InteractivityChecker } from 'ui.a11y';

class CheckListEditorPanel
{
	constructor()
	{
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

	mount(instance, ownerNode, anchorNode, anchorElement, mode = 'item')
	{
		const context = this.resolveContext(instance, ownerNode, anchorNode, anchorElement, mode);
		if (!context || this.destroyed || (this.instance && this.instance !== instance))
		{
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

		if (!this.isSameContext(context))
		{
			this.closeOverlays();
		}

		this.instance = instance;
		this.context = context;
		this.ensurePortal();

		const toolbar = ownerNode.getPanelBodyLayout();
		const actions = this.getActionElements(toolbar);
		const position = Dom.getPosition(anchorElement);

		if (
			!toolbar
			|| toolbar.ownerDocument !== context.ownerDocument
			|| actions.length === 0
			|| this.isEmptyPosition(position)
		)
		{
			this.hide('unavailable');

			return false;
		}

		this.applyContextAttributes(this.portal);
		this.positionPortal(position);
		Dom.show(this.portal);
		this.registerPortalLayer();
		this.renderToolbar(toolbar, activeAction);
		this.createFocusBridge();
		this.startPositionTracking();

		if (focusWasOwned && !this.focusAction(activeAction) && this.lastAction)
		{
			this.focusAction(this.lastAction);
		}

		return true;
	}

	refresh()
	{
		if (!this.context)
		{
			return false;
		}

		const { instance, ownerNode, anchorNode, anchorElement, mode } = this.context;

		return this.mount(instance, ownerNode, anchorNode, anchorElement, mode);
	}

	hide(reason = 'manual')
	{
		this.cancelFocusRestore();
		this.stopPositionTracking();
		this.stopToolbarTabOrderTracking();
		this.removeFocusBridge();
		this.invalidateContext();

		if (!this.portal)
		{
			return;
		}

		const activeElement = FocusNavigator.getActiveElement(this.portal);
		const focusWasOwned = this.contains(activeElement);

		this.closeOverlays();
		this.unregisterPortalLayer();
		this.portal.removeAttribute('data-a11y-ignore-inert');
		Dom.hide(this.portal);
		this.portal.setAttribute('data-checklist-panel-hide-reason', reason);

		if (focusWasOwned)
		{
			this.scheduleFocusRestore(this.contextGeneration);
		}
	}

	destroy()
	{
		if (this.destroyed)
		{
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
			if (typeof overlay.destroy === 'function')
			{
				overlay.destroy();
			}
			this.unregisterNode(element);
		});
		this.overlays.clear();
		this.deactivateFocusZone();

		if (this.portal)
		{
			Event.unbind(this.portal, 'focusin', this.onFocusIn);
			Event.unbind(this.portal, 'focusout', this.onFocusOut);
			this.unregisterNode(this.portal);
			Dom.remove(this.portal);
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

	ownOverlay(overlay, element = null)
	{
		if (!overlay || this.destroyed)
		{
			return overlay;
		}

		const overlayElement = element || this.resolveOverlayElement(overlay);
		if (overlayElement && overlayElement.ownerDocument !== this.context?.ownerDocument)
		{
			return overlay;
		}

		this.overlays.set(overlay, overlayElement);

		if (overlayElement)
		{
			this.applyContextAttributes(overlayElement);
			this.registerNode(overlayElement);
		}

		return overlay;
	}

	releaseOverlay(overlay)
	{
		if (!this.overlays.has(overlay))
		{
			return;
		}

		this.unregisterNode(this.overlays.get(overlay));
		this.overlays.get(overlay)?.removeAttribute('data-a11y-ignore-inert');
		this.overlays.delete(overlay);
	}

	contains(element)
	{
		if (!element)
		{
			return false;
		}

		if (this.portal && (this.portal === element || this.portal.contains(element)))
		{
			return true;
		}

		let found = false;
		this.overlays.forEach((storedElement, overlay) => {
			if (found)
			{
				return;
			}

			const overlayElement = this.getOwnedOverlayElement(overlay, storedElement);
			if (overlayElement && (overlayElement === element || overlayElement.contains(element)))
			{
				found = true;
			}
		});

		return found;
	}

	focusAction(action)
	{
		const actionElement = this.getActionElements(this.toolbar).find((element) => {
			return element.getAttribute('data-checklist-panel-action') === action && !element.disabled;
		});

		if (!actionElement)
		{
			return false;
		}

		actionElement.focus();
		this.lastAction = action;

		return true;
	}

	getPortal()
	{
		return this.portal;
	}

	getContext()
	{
		return this.context ? { ...this.context } : null;
	}

	captureAsyncContext(targetNode)
	{
		if (!this.isContextTargetAvailable(targetNode))
		{
			return null;
		}

		return {
			generation: this.contextGeneration,
			context: this.context,
			toolbar: this.toolbar,
		};
	}

	isAsyncContextCurrent(asyncContext, targetNode)
	{
		return Boolean(
			asyncContext
			&& asyncContext.generation === this.contextGeneration
			&& asyncContext.context === this.context
			&& asyncContext.toolbar === this.toolbar
			&& this.isContextTargetAvailable(targetNode)
		);
	}

	getOverlayId(suffix)
	{
		const instanceId = this.context ? this.context.instanceId : 'detached';
		const ownerNodeId = this.context ? this.context.ownerNodeId : 'none';
		const safePart = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '-');

		return `tasks-checklist-${safePart(instanceId)}-${safePart(ownerNodeId)}-${safePart(suffix)}`;
	}

	resolveContext(instance, ownerNode, anchorNode, anchorElement, mode)
	{
		if (
			!instance
			|| typeof instance.getTreeStructure !== 'function'
			|| typeof instance.registerOwnedNode !== 'function'
			|| typeof instance.unregisterOwnedNode !== 'function'
			|| !ownerNode
			|| typeof ownerNode.getPanelBodyLayout !== 'function'
			|| !anchorNode
			|| !anchorElement
		)
		{
			return null;
		}

		const tree = instance.getTreeStructure();
		const renderTo = typeof instance.getRenderTo === 'function' ? instance.getRenderTo() : instance.renderTo;
		const instanceId = typeof instance.getInstanceId === 'function' ? instance.getInstanceId() : instance.instanceId;
		const ownerDocument = renderTo ? renderTo.ownerDocument : null;
		const anchorContainer = typeof anchorNode.getContainer === 'function' ? anchorNode.getContainer() : null;

		if (
			!tree
			|| !renderTo
			|| !ownerDocument?.body
			|| instanceId === null
			|| typeof instanceId === 'undefined'
			|| anchorElement.ownerDocument !== ownerDocument
			|| !renderTo.contains(anchorElement)
			|| !anchorContainer
			|| (anchorContainer !== anchorElement && !anchorContainer.contains(anchorElement))
			|| !this.isTreeNode(tree, ownerNode)
			|| !this.isTreeNode(tree, anchorNode)
		)
		{
			return null;
		}

		const normalizedMode = ['checklist', 'group', 'item'].includes(mode) ? mode : 'item';
		if (
			(normalizedMode === 'group' && (
				ownerNode !== tree
				|| String(ownerNode.getNodeId()) !== '0'
				|| anchorNode === tree
				|| !anchorNode.fields?.getIsSelected?.()
			))
			|| (normalizedMode !== 'group' && ownerNode !== anchorNode)
		)
		{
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
			renderTo,
		};
	}

	isTreeNode(tree, node)
	{
		if (node === tree)
		{
			return true;
		}

		return typeof node.getRootNode === 'function'
			&& node.getRootNode() === tree
			&& tree.findChild(node.getNodeId()) === node;
	}

	isSameContext(context)
	{
		return this.context
			&& this.context.instance === context.instance
			&& this.context.ownerNode === context.ownerNode
			&& this.context.anchorNode === context.anchorNode
			&& this.context.anchorElement === context.anchorElement
			&& this.context.mode === context.mode;
	}

	ensurePortal()
	{
		const { ownerDocument } = this.context;
		if (!this.portal)
		{
			this.portal = ownerDocument.createElement('div');
			this.portal.className = 'tasks-checklist-item-editor-panel-container';
			Event.bind(this.portal, 'focusin', this.onFocusIn);
			Event.bind(this.portal, 'focusout', this.onFocusOut);
		}

		if (!this.portal.isConnected)
		{
			Dom.append(this.portal, ownerDocument.body);
		}

		this.registerNode(this.portal);
	}

	registerPortalLayer()
	{
		if (!this.portal?.isConnected)
		{
			return;
		}

		if (!this.zIndexComponent)
		{
			this.zIndexComponent = ZIndexManager.register(this.portal) || null;
		}

		if (this.zIndexComponent)
		{
			ZIndexManager.bringToFront(this.portal);
		}
	}

	unregisterPortalLayer()
	{
		if (!this.portal || !this.zIndexComponent)
		{
			return;
		}

		ZIndexManager.unregister(this.portal);
		this.zIndexComponent = null;
	}

	renderToolbar(toolbar, preferredAction)
	{
		this.deactivateFocusZone();

		if (this.toolbar)
		{
			Event.unbind(this.toolbar, 'keydown', this.onToolbarKeyDown);
			Dom.replace(this.toolbar, toolbar);
		}
		else
		{
			Dom.append(toolbar, this.portal);
		}

		this.toolbar = toolbar;
		this.toolbar.setAttribute('role', 'toolbar');
		this.toolbar.setAttribute(
			'aria-label',
			Loc.getMessage(this.getToolbarLabelKey()) || Loc.getMessage('TASKS_CHECKLIST_GROUP_ACTIONS') || '',
		);

		const actions = this.getActionElements(this.toolbar).filter(element => !element.disabled);
		const currentAction = actions.find((element) => {
			return element.getAttribute('data-checklist-panel-action') === preferredAction;
		}) || actions[0];

		this.getActionElements(this.toolbar).forEach((element) => {
			element.tabIndex = element === currentAction ? 0 : -1;
		});

		this.focusZone = new FocusZone(this.toolbar, {
			bindKeys: FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd,
			focusOutBehavior: 'wrap',
			focusInStrategy: 'previous',
			focusableElementFilter: element => element.hasAttribute('data-checklist-panel-action') && !element.disabled,
		});
		this.focusZone.activate();
		this.excludeToolbarFromTabOrder();
		this.startToolbarTabOrderTracking();
		Event.bind(this.toolbar, 'keydown', this.onToolbarKeyDown);

		if (currentAction)
		{
			this.lastAction = currentAction.getAttribute('data-checklist-panel-action');
		}
	}

	createFocusBridge()
	{
		this.removeFocusBridge();
		if (!this.context || !this.toolbar)
		{
			return;
		}

		const { anchorElement, renderTo } = this.context;
		const bridgeAnchor = anchorElement.matches('input, textarea, select')
			? anchorElement.parentElement
			: anchorElement;
		if (!bridgeAnchor?.isConnected || !renderTo.contains(bridgeAnchor))
		{
			return;
		}

		this.focusBridge = this.context.ownerDocument.createElement('span');
		this.focusBridge.className = 'tasks-checklist-item-editor-panel-focus-bridge';
		this.focusBridge.tabIndex = 0;
		this.focusBridge.setAttribute('data-checklist-panel-focus-bridge', 'true');
		Event.bind(this.focusBridge, 'focus', this.onFocusBridge);
		Dom.insertAfter(this.focusBridge, bridgeAnchor);

		this.focusScope = renderTo.closest('.side-panel-container') || renderTo;
		this.updateFocusBridgeTabOrder();
	}

	updateFocusBridgeTabOrder()
	{
		if (!this.focusBridge)
		{
			return;
		}

		const hasAvailableAction = this.getActionElements(this.toolbar).some(element => !element.disabled);
		this.focusBridge.tabIndex = hasAvailableAction ? 0 : -1;
	}

	removeFocusBridge()
	{
		if (this.focusBridge)
		{
			Event.unbind(this.focusBridge, 'focus', this.onFocusBridge);
			Dom.remove(this.focusBridge);
		}

		this.focusBridge = null;
		this.focusScope = null;
	}

	focusToolbar()
	{
		if (
			this.destroyed
			|| !this.portal?.isConnected
			|| !this.toolbar?.isConnected
			|| !InteractivityChecker.isVisible(this.portal)
		)
		{
			return false;
		}

		const preferredAction = this.lastAction
			|| this.getActionElements(this.toolbar)[0]?.getAttribute('data-checklist-panel-action');
		if (preferredAction && this.focusAction(preferredAction))
		{
			return true;
		}

		const firstAction = this.getActionElements(this.toolbar).find(element => !element.disabled);

		return Boolean(firstAction) && this.focusAction(firstAction.getAttribute('data-checklist-panel-action'));
	}

	onFocusBridge()
	{
		if (this.focusToolbar())
		{
			return;
		}

		this.updateFocusBridgeTabOrder();
		this.moveFocusAfterToolbar();
	}

	onToolbarKeyDown(event)
	{
		if (
			event.key !== 'Tab'
			|| !this.focusBridge?.isConnected
			|| !this.focusScope?.isConnected
			|| !this.toolbar?.contains(event.target)
		)
		{
			return;
		}

		if (!this.moveFocusAfterToolbar(event.shiftKey))
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
	}

	moveFocusAfterToolbar(reverse = false)
	{
		if (!this.focusBridge?.isConnected || !this.focusScope?.isConnected)
		{
			return false;
		}

		const focusTarget = this.focusScope.matches('.side-panel-container')
			? this.resolveSidePanelTabTarget(reverse)
			: this.resolveDocumentTabTarget(reverse);

		if (!focusTarget || !InteractivityChecker.isTabbable(focusTarget))
		{
			return false;
		}

		FocusNavigator.focusTarget(focusTarget, { preventScroll: true });

		return true;
	}

	resolveSidePanelTabTarget(reverse)
	{
		const traversalOptions = {
			from: this.focusBridge,
			tabbableOnly: true,
		};
		const focusTarget = reverse
			? FocusNavigator.getPrevious(this.focusScope, traversalOptions)
			: FocusNavigator.getNext(this.focusScope, traversalOptions);
		if (focusTarget)
		{
			return focusTarget;
		}

		const boundaryOptions = {
			tabbableOnly: true,
			accept: element => element !== this.focusBridge,
		};

		return reverse
			? FocusNavigator.getLast(this.focusScope, boundaryOptions)
			: FocusNavigator.getFirst(this.focusScope, boundaryOptions);
	}

	resolveDocumentTabTarget(reverse)
	{
		const documentBody = this.context?.ownerDocument.body;
		if (!documentBody?.contains(this.focusBridge))
		{
			return null;
		}

		const traversalOptions = {
			from: this.focusBridge,
			tabbableOnly: true,
			accept: element => element === this.focusBridge || !this.contains(element),
		};

		return reverse
			? FocusNavigator.getPrevious(documentBody, traversalOptions)
			: FocusNavigator.getNext(documentBody, traversalOptions);
	}

	startPositionTracking()
	{
		this.stopPositionTracking();
		if (!this.context)
		{
			return;
		}

		const { anchorElement, ownerDocument, renderTo } = this.context;
		this.ownerWindow = ownerDocument.defaultView;
		for (let parent = anchorElement.parentElement; parent; parent = parent.parentElement)
		{
			Event.bind(parent, 'scroll', this.onViewportChange);
			this.scrollTargets.push(parent);
			if (parent === ownerDocument.body)
			{
				break;
			}
		}

		if (this.ownerWindow)
		{
			Event.bind(this.ownerWindow, 'scroll', this.onViewportChange);
			Event.bind(this.ownerWindow, 'resize', this.onViewportChange);

			if (typeof this.ownerWindow.ResizeObserver === 'function')
			{
				this.resizeObserver = new this.ownerWindow.ResizeObserver(this.onViewportChange);
				this.resizeObserver.observe(anchorElement);
				if (renderTo !== anchorElement)
				{
					this.resizeObserver.observe(renderTo);
				}
			}
		}
	}

	stopPositionTracking()
	{
		this.cancelViewportFrame();
		this.scrollTargets.forEach(target => Event.unbind(target, 'scroll', this.onViewportChange));
		this.scrollTargets = [];

		if (this.ownerWindow)
		{
			Event.unbind(this.ownerWindow, 'scroll', this.onViewportChange);
			Event.unbind(this.ownerWindow, 'resize', this.onViewportChange);
		}

		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.ownerWindow = null;
	}

	onViewportChange()
	{
		const ownerWindow = this.ownerWindow;
		if (typeof ownerWindow?.requestAnimationFrame !== 'function')
		{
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

	cancelViewportFrame()
	{
		if (this.viewportFrame === null)
		{
			return;
		}

		if (typeof this.viewportFrameWindow?.cancelAnimationFrame === 'function')
		{
			this.viewportFrameWindow.cancelAnimationFrame(this.viewportFrame);
		}

		this.viewportFrame = null;
		this.viewportFrameWindow = null;
	}

	applyViewportPosition()
	{
		if (
			!this.context
			|| !this.portal?.isConnected
			|| !this.context.anchorElement.isConnected
			|| !this.context.renderTo.contains(this.context.anchorElement)
		)
		{
			return;
		}

		const position = Dom.getPosition(this.context.anchorElement);
		if (!this.isEmptyPosition(position))
		{
			this.positionPortal(position);
		}
	}

	getToolbarLabelKey()
	{
		const keys = {
			checklist: 'TASKS_CHECKLIST_EDITOR_PANEL_CHECKLIST_LABEL',
			group: 'TASKS_CHECKLIST_EDITOR_PANEL_GROUP_LABEL',
			item: 'TASKS_CHECKLIST_EDITOR_PANEL_ITEM_LABEL',
		};

		return keys[this.context.mode];
	}

	getActionElements(container)
	{
		return container ? [...container.querySelectorAll('button[data-checklist-panel-action]')] : [];
	}

	getActionFromElement(element)
	{
		if (!element || !this.toolbar)
		{
			return null;
		}

		const actionElement = element.closest('button[data-checklist-panel-action]');

		return actionElement && this.toolbar.contains(actionElement)
			? actionElement.getAttribute('data-checklist-panel-action')
			: null;
	}

	onFocusIn(event)
	{
		const action = this.getActionFromElement(event.target);
		if (action)
		{
			this.lastAction = action;
		}
	}

	onFocusOut(event)
	{
		if (this.toolbar?.contains(event.target) && !this.toolbar.contains(event.relatedTarget))
		{
			this.excludeToolbarFromTabOrder();
		}
	}

	excludeToolbarFromTabOrder()
	{
		this.getActionElements(this.toolbar).forEach((element) => {
			if (element.tabIndex !== -1)
			{
				element.tabIndex = -1;
			}
		});
	}

	startToolbarTabOrderTracking()
	{
		this.stopToolbarTabOrderTracking();
		const MutationObserverClass = this.toolbar?.ownerDocument.defaultView?.MutationObserver;
		if (typeof MutationObserverClass !== 'function')
		{
			return;
		}

		this.toolbarTabOrderObserver = new MutationObserverClass(this.onToolbarTabOrderMutation);
		this.toolbarTabOrderObserver.observe(this.toolbar, {
			attributes: true,
			subtree: true,
			childList: true,
			attributeFilter: ['tabindex', 'disabled'],
		});
	}

	stopToolbarTabOrderTracking()
	{
		this.toolbarTabOrderObserver?.disconnect();
		this.toolbarTabOrderObserver = null;
	}

	onToolbarTabOrderMutation()
	{
		const activeElement = FocusNavigator.getActiveElement(this.toolbar);
		if (!this.toolbar?.contains(activeElement) || !InteractivityChecker.isFocusable(activeElement))
		{
			this.excludeToolbarFromTabOrder();
		}

		this.updateFocusBridgeTabOrder();
	}

	positionPortal(position)
	{
		const applied = this.positionedPortal === this.portal ? this.appliedPosition : null;
		const positionChanged = (
			!applied
			|| applied.top !== position.top
			|| applied.left !== position.left
		);
		const widthChanged = !applied || applied.width !== position.width;
		if (positionChanged)
		{
			this.portal.style.setProperty(
				'transform',
				`translate3d(${position.left}px, ${position.top}px, 0)`,
			);
		}
		if (widthChanged)
		{
			this.portal.style.setProperty('width', `${position.width}px`);
		}
		if (positionChanged || widthChanged)
		{
			this.positionedPortal = this.portal;
			this.appliedPosition = { top: position.top, left: position.left, width: position.width };
		}

		this.portal.removeAttribute('data-checklist-panel-hide-reason');
	}

	isEmptyPosition(position)
	{
		return position.left === 0 && position.right === 0 && position.width === 0;
	}

	applyContextAttributes(element)
	{
		if (!element || !this.context)
		{
			return;
		}

		element.setAttribute('data-checklist-instance-id', this.context.instanceId);
		element.setAttribute('data-checklist-owner-node-id', this.context.ownerNodeId);
		element.setAttribute('data-checklist-anchor-node-id', this.context.anchorNodeId);
		element.setAttribute('data-checklist-panel-mode', this.context.mode);
		element.setAttribute('data-a11y-ignore-inert', 'true');
	}

	registerNode(node)
	{
		if (!node || this.registeredNodes.has(node))
		{
			return;
		}

		this.instance.registerOwnedNode(node);
		this.registeredNodes.add(node);
	}

	unregisterNode(node)
	{
		if (!node || !this.registeredNodes.has(node))
		{
			return;
		}

		this.instance?.unregisterOwnedNode(node);
		this.registeredNodes.delete(node);
	}

	resolveOverlayElement(overlay)
	{
		if (overlay?.nodeType === 1)
		{
			return overlay;
		}

		const methodNames = ['getPopupContainer', 'getContainer'];
		for (const methodName of methodNames)
		{
			if (typeof overlay?.[methodName] === 'function')
			{
				const element = overlay[methodName]();
				if (element?.nodeType === 1)
				{
					return element;
				}
			}
		}

		const propertyNames = ['popupContainer', 'contentContainer'];
		for (const propertyName of propertyNames)
		{
			if (overlay?.[propertyName]?.nodeType === 1)
			{
				return overlay[propertyName];
			}
		}

		return null;
	}

	getOwnedOverlayElement(overlay, storedElement)
	{
		const overlayElement = storedElement || this.resolveOverlayElement(overlay);
		if (!overlayElement || overlayElement.ownerDocument !== this.context?.ownerDocument)
		{
			return null;
		}

		if (!storedElement)
		{
			this.overlays.set(overlay, overlayElement);
			this.applyContextAttributes(overlayElement);
			this.registerNode(overlayElement);
		}

		return overlayElement;
	}

	closeOverlays()
	{
		[...this.overlays.keys()].forEach((overlay) => {
			if (typeof overlay.close === 'function')
			{
				overlay.close();
			}
			else if (typeof overlay.hide === 'function')
			{
				overlay.hide();
			}
		});
	}

	invalidateContext()
	{
		this.contextGeneration += 1;
	}

	isContextTargetAvailable(targetNode)
	{
		if (
			this.destroyed
			|| !this.context
			|| !this.portal?.isConnected
			|| !this.toolbar?.isConnected
			|| !targetNode?.isConnected
			|| !this.portal.contains(this.toolbar)
			|| !InteractivityChecker.isVisible(this.portal)
			|| !InteractivityChecker.isVisible(targetNode)
		)
		{
			return false;
		}

		const anchorElement = this.context.anchorElement;

		return this.toolbar.contains(targetNode)
			|| anchorElement === targetNode
			|| anchorElement.contains(targetNode);
	}

	scheduleFocusRestore(contextGeneration)
	{
		this.focusRestoreTimer = setTimeout(() => {
			this.focusRestoreTimer = null;

			if (
				this.destroyed
				|| contextGeneration !== this.contextGeneration
				|| !this.context
				|| !this.portal
			)
			{
				return;
			}

			const activeElement = FocusNavigator.getActiveElement(this.portal);
			const focusIsLost = !activeElement
				|| activeElement === this.context.ownerDocument.body
				|| activeElement === this.context.ownerDocument.documentElement
				|| !activeElement.isConnected;
			const focusIsInHiddenOwnedSurface = this.contains(activeElement)
				&& !InteractivityChecker.isVisible(activeElement);

			if (focusIsLost || focusIsInHiddenOwnedSurface)
			{
				this.restoreFocus();
			}
		}, 0);
	}

	cancelFocusRestore()
	{
		if (this.focusRestoreTimer !== null)
		{
			clearTimeout(this.focusRestoreTimer);
			this.focusRestoreTimer = null;
		}
	}

	restoreFocus()
	{
		let focusTarget = null;
		if (typeof this.instance?.resolveEditorPanelFocus === 'function')
		{
			focusTarget = this.instance.resolveEditorPanelFocus(this.getContext(), this.lastAction);
		}

		focusTarget = this.resolveFocusableTarget(focusTarget);

		if (!focusTarget)
		{
			focusTarget = this.resolveFocusableTarget(this.context?.anchorElement);
		}

		if (!focusTarget)
		{
			focusTarget = this.resolveFocusableTarget(this.context?.anchorNode?.getContainer?.());
		}

		if (focusTarget)
		{
			FocusNavigator.restoreFocus(focusTarget, { preventScroll: true });
		}
	}

	resolveFocusableTarget(target)
	{
		if (!target?.isConnected)
		{
			return null;
		}

		if (InteractivityChecker.isFocusable(target))
		{
			return target;
		}

		return FocusNavigator.getFirst(target, { tabbableOnly: true });
	}

	deactivateFocusZone()
	{
		this.stopToolbarTabOrderTracking();

		if (this.toolbar)
		{
			Event.unbind(this.toolbar, 'keydown', this.onToolbarKeyDown);
		}

		if (this.focusZone)
		{
			this.focusZone.deactivate();
			this.focusZone = null;
		}
	}
}

export { CheckListEditorPanel };
