import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

const MOVE_MENU_EXTENSION = 'tasks.checklist.move-menu';

const moveMenuExtensionLoads = new WeakMap();

const reportExtensionFailure = (error) => {
	console.error(`tasks.checklist: "${MOVE_MENU_EXTENSION}" is not available`, error);
};

const clearMoveTriggerMenuSemantics = (trigger) => {
	trigger.removeAttribute('aria-haspopup');
	trigger.removeAttribute('aria-controls');
	trigger.removeAttribute('aria-expanded');
};

const getSafePopupIdPart = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '-');

const getCheckListMovePopupId = (instanceId, nodeId, mode = 'row') => (
	`tasks-checklist-move-${getSafePopupIdPart(instanceId)}-${getSafePopupIdPart(nodeId)}-${getSafePopupIdPart(mode)}`
);

const loadMoveMenuClass = (ownerWindow) => {
	const runtime = ownerWindow?.BX?.Runtime;
	const loadExtension = runtime?.loadExtension;
	if (typeof loadExtension !== 'function')
	{
		return Promise.resolve(null);
	}

	const cached = moveMenuExtensionLoads.get(ownerWindow);
	if (cached?.loadExtension === loadExtension)
	{
		return cached.promise;
	}

	let extensionRequest = null;
	try
	{
		extensionRequest = loadExtension.call(runtime, MOVE_MENU_EXTENSION);
	}
	catch (error)
	{
		extensionRequest = Promise.reject(error);
	}

	const promise = Promise.resolve(extensionRequest).then(
		(exports) => {
			if (typeof exports?.CheckListMoveMenu === 'function')
			{
				return exports.CheckListMoveMenu;
			}

			reportExtensionFailure(new TypeError('CheckListMoveMenu is not exported'));

			return null;
		},
		(error) => {
			reportExtensionFailure(error);

			return null;
		},
	);
	moveMenuExtensionLoads.set(ownerWindow, { loadExtension, promise });

	return promise;
};

class CheckListMoveMenu
{
	static getPopupId(instanceId, nodeId, mode = 'row')
	{
		return getCheckListMovePopupId(instanceId, nodeId, mode);
	}

	constructor(instance)
	{
		this.instance = instance;
		this.controller = null;
		this.controllerPromise = null;
		this.pendingOpen = null;
		this.generation = 0;
		this.destroyed = false;
		this.unavailable = false;
		this.announcer = null;
	}

	getOwnerInstance()
	{
		return this.instance;
	}

	getCurrentRoot()
	{
		if (
			this.destroyed
			|| this.instance?.destroyed === true
			|| typeof this.instance?.getTreeStructure !== 'function'
		)
		{
			return null;
		}

		return this.instance.getTreeStructure();
	}

	getOwnerDocument()
	{
		const renderTo = typeof this.instance?.getRenderTo === 'function'
			? this.instance.getRenderTo()
			: null
		;

		return renderTo?.ownerDocument || null;
	}

	getOwnerWindow()
	{
		return this.getOwnerDocument()?.defaultView || null;
	}

	isUnavailable()
	{
		return this.unavailable;
	}

	openRow({ sourceNode, trigger, initialFocus = 'first' })
	{
		const request = this.createOpenRequest({
			mode: 'row',
			sourceNode,
			trigger,
			initialFocus,
		});
		if (!request || !this.isOpenRequestCurrent(request, false))
		{
			return false;
		}

		return this.acceptOpenRequest(request);
	}

	openDestinations({ ownerNode, trigger, initialFocus = 'first' })
	{
		const rootNode = this.getCurrentRoot();
		const groupMode = rootNode?.checkSelectedItems?.() === true;
		const request = this.createOpenRequest({
			mode: groupMode ? 'group' : 'destinations',
			sourceNode: ownerNode,
			trigger,
			initialFocus,
			selectedNodeIds: groupMode ? this.getSelectedNodeIds(rootNode) : [],
		});
		if (!request || !this.isOpenRequestCurrent(request, false))
		{
			return false;
		}

		return this.acceptOpenRequest(request);
	}

	createOpenRequest({ mode, sourceNode, trigger, initialFocus, selectedNodeIds = [] })
	{
		const rootNode = this.getCurrentRoot();
		if (!rootNode || !sourceNode || !trigger)
		{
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
			generation: this.generation + 1,
		});
	}

	acceptOpenRequest(request)
	{
		this.generation = request.generation;
		this.pendingOpen = request;
		this.loadController().then((controller) => {
			if (!controller)
			{
				if (this.pendingOpen === request)
				{
					this.pendingOpen = null;
				}
				this.reportUnavailable(request);

				return;
			}

			if (!this.isOpenRequestCurrent(request))
			{
				if (this.pendingOpen === request)
				{
					this.pendingOpen = null;
				}

				return;
			}

			this.pendingOpen = null;
			if (request.mode === 'row')
			{
				controller.openRow({
					sourceNode: request.sourceNode,
					trigger: request.trigger,
					initialFocus: request.initialFocus,
				});

				return;
			}

			controller.openDestinations({
				ownerNode: request.sourceNode,
				trigger: request.trigger,
				initialFocus: request.initialFocus,
			});
		});

		return true;
	}

	reportUnavailable(request)
	{
		if (
			this.destroyed
			|| this.generation !== request.generation
			|| !this.isExactTrigger(request.trigger)
		)
		{
			return;
		}

		if (!this.unavailable)
		{
			this.unavailable = true;
			console.error(`tasks.checklist: "${MOVE_MENU_EXTENSION}" did not provide a move menu controller`);
			this.getCurrentRoot()?.updateMoveTriggerStates();
		}

		clearMoveTriggerMenuSemantics(request.trigger);
		this.getAnnouncer()?.announce(Loc.getMessage('TASKS_CHECKLIST_MOVE_UNAVAILABLE') || '', 'assertive');
	}

	getAnnouncer()
	{
		if (this.announcer === null && !this.destroyed)
		{
			const container = this.getOwnerDocument()?.body || null;
			this.announcer = container
				? new LiveAnnouncer({ politeness: 'polite', container })
				: null;
		}

		return this.announcer;
	}

	loadController()
	{
		if (this.controllerPromise === null)
		{
			const instance = this.instance;
			this.controllerPromise = loadMoveMenuClass(this.getOwnerWindow())
				.then((Controller) => {
					if (!Controller || this.destroyed || this.instance !== instance)
					{
						return null;
					}

					let controller = null;
					try
					{
						controller = new Controller(instance, undefined, getCheckListMovePopupId);
					}
					catch (error)
					{
						reportExtensionFailure(error);

						return null;
					}

					if (!this.isControllerOwned(controller, instance))
					{
						reportExtensionFailure(new TypeError('CheckListMoveMenu does not own the checklist instance'));
						controller?.destroy?.();

						return null;
					}

					this.controller = controller;

					return controller;
				})
				.catch((error) => {
					reportExtensionFailure(error);

					return null;
				})
			;
		}

		return this.controllerPromise;
	}

	isControllerOwned(controller, instance)
	{
		return controller?.getOwnerInstance?.() === instance
			&& typeof controller.openRow === 'function'
			&& typeof controller.openDestinations === 'function'
			&& typeof controller.close === 'function'
			&& typeof controller.destroy === 'function'
			&& typeof controller.contains === 'function'
		;
	}

	isOpenRequestCurrent(request, accepted = true)
	{
		const rootNode = this.getCurrentRoot();
		if (
			this.destroyed
			|| (accepted && this.pendingOpen !== request)
			|| (accepted && this.generation !== request.generation)
			|| this.instance !== request.instance
			|| this.instance.treeGeneration !== request.treeGeneration
			|| rootNode !== request.rootNode
			|| !this.isExactTrigger(request.trigger)
		)
		{
			return false;
		}

		if (request.mode === 'group')
		{
			return request.sourceNode === rootNode
				&& rootNode.containsEditorPanelTarget?.(request.trigger) === true
				&& this.areSelectedNodeIdsCurrent(rootNode, request.selectedNodeIds)
				&& rootNode.checkHasDestinationMoveCommands?.() === true
			;
		}

		if (!this.isCurrentNode(rootNode, request.sourceNode, request.sourceNodeId))
		{
			return false;
		}

		if (request.mode === 'row')
		{
			return request.sourceNode.isTaskRoot?.() !== true
				&& request.sourceNode.getMoveTrigger?.() === request.trigger
				&& request.trigger.disabled !== true
				&& request.sourceNode.checkHasRowMoveCommands?.() === true
			;
		}

		return request.sourceNode.isTaskRoot?.() !== true
			&& request.sourceNode.isCheckList?.() !== true
			&& rootNode.containsEditorPanelTarget?.(request.trigger) === true
			&& request.sourceNode.checkHasDestinationMoveCommands?.() === true
		;
	}

	isExactTrigger(trigger)
	{
		const ownerDocument = this.instance?.getRenderTo?.()?.ownerDocument;

		return trigger?.isConnected === true && trigger.ownerDocument === ownerDocument;
	}

	isCurrentNode(rootNode, sourceNode, sourceNodeId)
	{
		return typeof rootNode.findChild === 'function'
			&& sourceNode.getRootNode?.() === rootNode
			&& rootNode.findChild(sourceNodeId) === sourceNode
		;
	}

	getSelectedNodeIds(rootNode)
	{
		return (rootNode?.getSelectedItems?.() || [])
			.map(node => String(node.getNodeId?.()))
			.sort()
		;
	}

	areSelectedNodeIdsCurrent(rootNode, expectedIds)
	{
		const currentIds = this.getSelectedNodeIds(rootNode);

		return currentIds.length === expectedIds.length
			&& currentIds.every((id, index) => id === expectedIds[index])
		;
	}

	close({ reason = 'manual', restoreFocus = false } = {})
	{
		this.pendingOpen = null;
		this.generation++;
		this.controller?.close({ reason, restoreFocus });
	}

	destroy()
	{
		if (this.destroyed)
		{
			return;
		}

		this.destroyed = true;
		this.close({ reason: 'destroy', restoreFocus: false });
		this.controller?.destroy();
		this.controller = null;
		this.announcer?.destroy();
		this.announcer = null;
		this.instance = null;
	}

	contains(node)
	{
		return this.controller?.contains(node) === true;
	}

	isOpen()
	{
		return this.controller?.isOpen?.() === true;
	}
}

export { CheckListMoveMenu, getCheckListMovePopupId, clearMoveTriggerMenuSemantics };
