'use strict';

BX.Tasks.CheckList = (function()
{
	var instanceByNode = new WeakMap();
	var messageFallbackWindows = new WeakSet();
	var liveInstances = [];
	var instanceSequence = 0;

	var registerLiveInstance = function(instance)
	{
		if (liveInstances.indexOf(instance) === -1)
		{
			liveInstances.push(instance);
		}
	};

	var unregisterLiveInstance = function(instance)
	{
		var index = liveInstances.indexOf(instance);
		if (index !== -1)
		{
			liveInstances.splice(index, 1);
		}

		if (BX.Tasks.CheckListInstance !== instance)
		{
			return;
		}

		var previousInstance = null;
		for (var i = liveInstances.length - 1; i >= 0; i--)
		{
			if (!liveInstances[i].destroyed)
			{
				previousInstance = liveInstances[i];
				break;
			}
		}

		if (previousInstance)
		{
			BX.Tasks.CheckListInstance = previousInstance;
		}
		else
		{
			delete BX.Tasks.CheckListInstance;
		}
	};

	var getElement = function(node)
	{
		if (!node)
		{
			return null;
		}

		return node.nodeType === 1 ? node : node.parentElement;
	};

	var createInstanceId = function(options)
	{
		var seed = options.suffixDomId || options.renderTo.id || 'instance';
		var safeSeed = String(seed).replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '');

		instanceSequence += 1;

		return 'tasks-checklist-' + (safeSeed || 'instance') + '-' + instanceSequence;
	};

	var onMessageNotFound = function(messageApi, message)
	{
		if (message === 'DISK_TMPLT_THUMB' || message === 'DISK_TMPLT_THUMB2')
		{
			var fallback = {};
			fallback[message] = '';

			messageApi.message(fallback);
		}
	};

	var CheckList = function(options)
	{
		this.renderTo = options.renderTo;
		this.ownerDocument = this.renderTo.ownerDocument || document;
		this.ownerWindow = this.ownerDocument.defaultView || window;
		this.suffixDomId = options.suffixDomId;
		this.instanceId = createInstanceId(options);
		this.ownedNodes = new Set();
		this.modelRegistry = new Set();
		this.destroyed = false;
		this.treeGeneration = 0;
		this.controlsBound = false;
		this.loadingActive = false;
		this.formNode = null;
		this.addChecklistNode = null;
		this.focusElement = null;

		this.onFormSubmitHandler = this.onFormSubmit.bind(this);
		this.onAddChecklistClickHandler = this.onAddCheckListClick.bind(this);
		this.onDocumentMouseDownHandler = this.onDocumentMouseDown.bind(this);
		this.onDocumentMouseUpHandler = this.onDocumentMouseUp.bind(this);
		this.disableTabbingHandler = this.disableTabbing.bind(this);

		this.optionManager = new BX.Tasks.CheckList.OptionManager(options);
		this.editorPanelController = new BX.Tasks.CheckListEditorPanel();
		this.moveMenuController = new BX.Tasks.CheckListMoveMenu(this);
		this.treeStructure = this.buildTreeStructure(options.items);
		this.dragndrop = new BX.Tasks.CheckList.DragManager({
			dndZone: this.renderTo,
			treeStructure: this.treeStructure,
			canDrag: this.optionManager.getCanDrag(),
			ownerDocument: this.ownerDocument,
			ownerWindow: this.ownerWindow,
		});
		this.clickEventHandler = new BX.Tasks.CheckList.ClickEventHandler({
			treeStructure: this.treeStructure,
			ownerWindow: this.ownerWindow,
		});
		this.loader = new BX.Loader({target: this.renderTo});

		this.configureTreeStructure(this.treeStructure);
		this.registerOwnedNode(this.renderTo);

		this.saveStableTreeStructure();
		this.bindControls();
		this.render();
		this.treeStructure.handleTaskOptions();
		registerLiveInstance(this);
	};

	CheckList.prototype.bindControls = function()
	{
		if (this.destroyed || this.controlsBound)
		{
			return;
		}
		this.controlsBound = true;

		this.formNode = this.renderTo.closest('form');
		if (this.formNode)
		{
			BX.bind(this.formNode, 'submit', this.onFormSubmitHandler);
		}

		this.addChecklistNode = this.ownerDocument.getElementById('addCheckList_' + this.suffixDomId);
		if (this.addChecklistNode)
		{
			BX.bind(this.addChecklistNode, 'click', this.onAddChecklistClickHandler);
		}

		BX.bind(this.ownerDocument, 'mousedown', this.onDocumentMouseDownHandler);
		BX.bind(this.ownerDocument, 'mouseup', this.onDocumentMouseUpHandler);
	};

	CheckList.prototype.unbindControls = function()
	{
		if (!this.controlsBound)
		{
			return;
		}
		this.controlsBound = false;

		if (this.formNode)
		{
			BX.unbind(this.formNode, 'submit', this.onFormSubmitHandler);
			this.formNode = null;
		}

		if (this.addChecklistNode)
		{
			BX.unbind(this.addChecklistNode, 'click', this.onAddChecklistClickHandler);
			this.addChecklistNode = null;
		}

		if (this.ownerDocument)
		{
			BX.unbind(this.ownerDocument, 'mousedown', this.onDocumentMouseDownHandler);
			BX.unbind(this.ownerDocument, 'mouseup', this.onDocumentMouseUpHandler);
		}
	};

	CheckList.prototype.onFormSubmit = function()
	{
		if (!this.destroyed && this.treeStructure)
		{
			this.treeStructure.appendRequestLayout();
		}
	};

	CheckList.prototype.buildTreeStructure = function(items)
	{
		var treeStructure = new BX.Tasks.CheckListItem();
		treeStructure.setNodeId(0);

		if (items.length !== 0)
		{
			var self = this;
			var descendants = items.DESCENDANTS;

			Object.keys(descendants).forEach(function(key) {
				treeStructure.add(self.makeTree(descendants[key]));
			});
		}

		return treeStructure;
	};

	CheckList.prototype.makeTree = function(root)
	{
		var fields = root.FIELDS;
		var descendants = root.DESCENDANTS;

		fields.action = root.ACTION;

		var tree = new BX.Tasks.CheckListItem(fields);
		tree.fields.setTotalCount(0);

		if (typeof descendants !== 'undefined')
		{
			var self = this;

			Object.keys(descendants).forEach(function(key) {
				tree.add(self.makeTree(descendants[key]));
				tree.fields.setTotalCount(tree.fields.getTotalCount() + 1);
			});
		}

		return tree;
	};

	CheckList.prototype.setOptionManager = function(treeStructure)
	{
		var self = this;

		treeStructure.optionManager = this.optionManager;
		treeStructure.getDescendants().forEach(function(descendant) {
			self.setOptionManager(descendant);
		});
	};

	CheckList.prototype.setClickEventHandler = function(treeStructure)
	{
		var self = this;

		treeStructure.clickEventHandler = this.clickEventHandler;
		treeStructure.getDescendants().forEach(function(descendant) {
			self.setClickEventHandler(descendant);
		});
	};

	CheckList.prototype.configureTreeStructure = function(treeStructure)
	{
		this.registerModelTree(treeStructure);
		this.setOptionManager(treeStructure);
		this.setClickEventHandler(treeStructure);
		treeStructure.setEditorPanelController(this.editorPanelController, this);
		treeStructure.setMoveMenuController(this.moveMenuController, this);
	};

	CheckList.prototype.registerModelTree = function(model)
	{
		if (this.destroyed || !this.modelRegistry || !model)
		{
			return;
		}

		model.lifecycleOwner = this;
		this.modelRegistry.add(model);
		model.getDescendants().forEach(function(descendant) {
			this.registerModelTree(descendant);
		}, this);
	};

	CheckList.prototype.unregisterDiscardedModel = function(model)
	{
		if (
			!this.modelRegistry
			|| !model
			|| model.lifecycleOwner !== this
			|| !this.modelRegistry.has(model)
			|| model === this.treeStructure
			|| model.disposed !== true
			|| model.getParent() !== null
			|| model.getDescendantsCount() !== 0
		)
		{
			return false;
		}

		this.modelRegistry.delete(model);
		model.lifecycleOwner = null;

		return true;
	};

	CheckList.prototype.disposeModelRegistry = function()
	{
		if (!this.modelRegistry)
		{
			return;
		}

		this.modelRegistry.forEach(function(model) {
			model.disposeRuntimeResources();
		});
		this.modelRegistry.forEach(function(model) {
			if (model.lifecycleOwner === this)
			{
				model.lifecycleOwner = null;
			}
		}, this);
		this.modelRegistry.clear();
	};

	CheckList.prototype.getTreeStructure = function()
	{
		return this.treeStructure;
	};

	CheckList.prototype.getInstanceId = function()
	{
		return this.instanceId;
	};

	CheckList.prototype.getRenderTo = function()
	{
		return this.renderTo;
	};

	CheckList.prototype.registerOwnedNode = function(node)
	{
		if (
			this.destroyed
			|| !node
			|| node.nodeType !== 1
			|| node.ownerDocument !== this.ownerDocument
		)
		{
			return false;
		}

		var registeredInstance = instanceByNode.get(node);
		if (registeredInstance && registeredInstance !== this && !registeredInstance.destroyed)
		{
			return false;
		}

		instanceByNode.set(node, this);
		this.ownedNodes.add(node);

		return true;
	};

	CheckList.prototype.unregisterOwnedNode = function(node)
	{
		if (!node || !this.ownedNodes || !this.ownedNodes.has(node))
		{
			return false;
		}

		if (instanceByNode.get(node) === this)
		{
			instanceByNode.delete(node);
		}

		this.ownedNodes.delete(node);

		return true;
	};

	CheckList.prototype.resolveEditorPanelFocus = function(context, lastAction)
	{
		if (this.destroyed || !context || context.instance !== this)
		{
			return null;
		}

		var InteractivityChecker = BX.UI.Accessibility.InteractivityChecker;
		var FocusNavigator = BX.UI.Accessibility.FocusNavigator;
		var resolveFocusable = function(node)
		{
			if (!node || !node.isConnected)
			{
				return null;
			}

			if (InteractivityChecker.isFocusable(node))
			{
				return node;
			}

			return FocusNavigator.getFirst(node, {tabbableOnly: true});
		};
		var activeElement = this.ownerDocument.activeElement;
		var focusIsLost = !activeElement
			|| activeElement === this.ownerDocument.body
			|| activeElement === this.ownerDocument.documentElement
			|| this.treeStructure.containsEditorPanelTarget(activeElement);

		if (!focusIsLost && InteractivityChecker.isFocusable(activeElement))
		{
			return activeElement;
		}

		var anchorNode = context.anchorNode;
		if (
			!anchorNode
			|| anchorNode.getRootNode() !== this.treeStructure
			|| this.treeStructure.findChild(anchorNode.getNodeId()) !== anchorNode
		)
		{
			anchorNode = null;
		}

		var candidates = [];
		if (lastAction === 'move-to-checklist')
		{
			candidates.push(anchorNode && anchorNode.getMoveTrigger());
		}
		candidates.push(context.anchorElement);
		if (anchorNode)
		{
			var container = anchorNode.getContainer();
			candidates.push(container && container.querySelector('#select_' + anchorNode.getNodeId()));
			candidates.push(anchorNode.getMoveTrigger());
			candidates.push(container);
		}
		candidates.push(this.addChecklistNode);

		for (var index = 0; index < candidates.length; index++)
		{
			var focusTarget = resolveFocusable(candidates[index]);
			if (focusTarget && this.renderTo.contains(focusTarget))
			{
				return focusTarget;
			}
		}

		return null;
	};

	CheckList.prototype.render = function()
	{
		var layoutToRender = this.treeStructure.getLayout();

		if (this.optionManager.converted)
		{
			BX.append(layoutToRender, this.renderTo);
		}
		else
		{
			var text = '<div>PART_1</div><br><div>PART_2</div><div>PART_3</div><br><div>PART_4</div>';
			var search = [
				'PART_1',
				'PART_2',
				'PART_3',
				'PART_4'
			];

			search.forEach(function(key) {
				text = text.replace(key, BX.message('TASKS_CHECKLIST_COMPONENT_JS_CHECKLIST_NOT_CONVERTED_MESSAGE_' + key));
			});

			var alert = new BX.UI.Alert({
				text: text,
				color: BX.UI.Alert.Color.PRIMARY,
				icon: BX.UI.Alert.Icon.DANGER
			});

			BX.append(alert.getContainer(), this.renderTo);
		}
	};

	CheckList.prototype.activateLoading = function()
	{
		if (this.destroyed || this.loadingActive)
		{
			return;
		}

		this.loadingActive = true;
		this.loader.show();

		if (this.renderTo.parentElement)
		{
			BX.addClass(this.renderTo.parentElement, 'tasks-checklist-zone-disabled');
		}
		BX.bind(this.ownerWindow, 'keydown', this.disableTabbingHandler);
	};

	CheckList.prototype.deactivateLoading = function()
	{
		if (this.renderTo && this.renderTo.parentElement)
		{
			BX.removeClass(this.renderTo.parentElement, 'tasks-checklist-zone-disabled');
		}
		if (this.ownerWindow)
		{
			BX.unbind(this.ownerWindow, 'keydown', this.disableTabbingHandler);
		}

		if (this.loader)
		{
			this.loader.hide();
		}

		this.loadingActive = false;
	};

	CheckList.prototype.disableTabbing = function(e)
	{
		if (e.keyCode === 9)
		{
			e.preventDefault();
		}
	};

	CheckList.prototype.getDestructedTreeStructure = function(treeStructure)
	{
		var self = this;
		var fields = {};
		var memberTypes = {
			accomplice: 'A',
			auditor: 'U'
		};

		Object.keys(treeStructure.fields).forEach(function(key) {
			if (key === 'members')
			{
				fields[key] = {};

				treeStructure.fields[key].forEach(function(value, id) {
					fields[key][id] = {
						TYPE: memberTypes[value.type],
						NAME: BX.util.htmlspecialcharsback(value.nameFormatted),
					}
				});

				return;
			}
			else if (key === 'attachments')
			{
				fields[key] = {};

				Object.keys(treeStructure.fields[key]).forEach(function(id) {
					fields[key][id] = treeStructure.fields[key][id];
				});

				return;
			}
			else if (key === 'title')
			{
				fields[key] = BX.util.htmlspecialcharsback(treeStructure.fields[key]);
				return;
			}

			fields[key] = treeStructure.fields[key];
		});

		var destructedTreeStructure = {
			FIELDS: fields,
			ACTION: {
				MODIFY: treeStructure.checkCanUpdate(),
				REMOVE: treeStructure.checkCanRemove(),
				TOGGLE: treeStructure.checkCanToggle(),
				DRAG: treeStructure.checkCanDrag(),
			},
			DESCENDANTS: [],
		};


		treeStructure.getDescendants().forEach(function(descendant) {
			destructedTreeStructure.DESCENDANTS.push(self.getDestructedTreeStructure(descendant));
		});

		return destructedTreeStructure;
	};

	CheckList.prototype.saveStableTreeStructure = function()
	{
		this.optionManager.setStableTreeStructure(this.getDestructedTreeStructure(this.treeStructure));
	};

	CheckList.prototype.loadStableTreeStructure = function()
	{
		return this.buildTreeStructure(this.optionManager.getStableTreeStructure());
	};

	CheckList.prototype.rerender = function()
	{
		if (this.destroyed)
		{
			return;
		}

		var previousTreeStructure = this.treeStructure;
		this.moveMenuController.close({reason: 'rerender', restoreFocus: false});
		this.treeGeneration += 1;
		this.dragndrop.reset();
		this.clickEventHandler.reset();
		this.disposeModelRegistry();
		previousTreeStructure.destroyEditorPanel();
		this.editorPanelController = new BX.Tasks.CheckListEditorPanel();

		this.treeStructure = this.loadStableTreeStructure();
		this.dragndrop.treeStructure = this.treeStructure;
		this.clickEventHandler.treeStructure = this.treeStructure;

		this.configureTreeStructure(this.treeStructure);

		while (this.renderTo.lastChild)
		{
			this.renderTo.removeChild(this.renderTo.lastChild);
		}

		this.render();
		this.treeStructure.handleTaskOptions();
	};

	CheckList.prototype.onAddCheckListClick = function()
	{
		if (this.destroyed || this.treeStructure.checkActiveUpdateExist())
		{
			return;
		}

		var self = this;
		var treeGeneration = this.treeGeneration;
		var treeStructure = this.treeStructure;
		var addCheckListPromise = this.addCheckList();
		if (!addCheckListPromise)
		{
			return;
		}

		addCheckListPromise.then(function(newCheckList) {
			if (
				self.destroyed
				|| self.treeGeneration !== treeGeneration
				|| self.treeStructure !== treeStructure
				|| !newCheckList
				|| newCheckList.getRootNode() !== treeStructure
			)
			{
				return;
			}

			newCheckList.addCheckListItem();
		});

		BX.Event.EventEmitter.emit('BX.Tasks.CheckListItem:CheckListChanged', {
			action: 'addChecklist',
			instance: this,
			renderTo: this.renderTo
		});
	};

	CheckList.prototype.addCheckList = function()
	{
		if (!this.optionManager.getCanAdd())
		{
			return;
		}

		var p = new BX.Promise();
		var title = BX.message('TASKS_CHECKLIST_COMPONENT_JS_NEW_CHECKLIST_TITLE_2').replace('#ITEM_NUMBER#', this.treeStructure.getDescendantsCount() + 1);
		var newCheckList = new BX.Tasks.CheckListItem({TITLE: title});

		this.treeStructure.addCheckListItem(newCheckList).then(function(resolve) {
			p.resolve(resolve);
		});

		return p;
	};

	CheckList.prototype.onDocumentMouseDown = function(e)
	{
		var target = getElement(e.target);
		this.focusElement = null;

		if (this.destroyed || e.button !== 0 || !target)
		{
			return;
		}

		var focusElement = target.closest('.ui-ctl-textbox');
		if (focusElement && this.renderTo.contains(focusElement))
		{
			this.focusElement = focusElement;
		}
	};

	CheckList.prototype.onDocumentMouseUp = function(e)
	{
		var target = getElement(e.target);
		if (this.destroyed || e.button !== 0 || !target)
		{
			return;
		}

		var localAreas = [
			target.closest('.tasks-checklist-item-content-block'),
			target.closest('.tasks-checklist-item-attachment-file'),
			target.closest('.tasks-checklist-header-name'),
		];
		var localAreaDetected = localAreas.some(function(area) {
			return area !== null && this.renderTo.contains(area);
		}, this);
		var ownedPanelAreaDetected = this.treeStructure.containsEditorPanelTarget(target);
		var ownedMoveMenuAreaDetected = this.moveMenuController.contains(target);

		if (localAreaDetected || ownedPanelAreaDetected || ownedMoveMenuAreaDetected || this.focusElement)
		{
			this.focusElement = null;
			return;
		}

		this.focusElement = null;
		this.treeStructure.disableAllUpdateModes();
		this.treeStructure.handleTaskOptions();
	};

	CheckList.prototype.destroy = function()
	{
		if (this.destroyed)
		{
			return;
		}

		this.destroyed = true;
		unregisterLiveInstance(this);
		this.treeGeneration += 1;
		if (this.moveMenuController)
		{
			this.moveMenuController.destroy();
		}
		this.unbindControls();
		this.deactivateLoading();

		if (this.dragndrop)
		{
			this.dragndrop.destroy();
		}
		if (this.clickEventHandler)
		{
			this.clickEventHandler.destroy();
		}
		if (this.treeStructure)
		{
			this.disposeModelRegistry();
			this.treeStructure.destroyEditorPanel();
		}
		else if (this.editorPanelController)
		{
			this.editorPanelController.destroy();
		}

		Array.from(this.ownedNodes).forEach(function(node) {
			this.unregisterOwnedNode(node);
		}, this);
		this.ownedNodes.clear();

		this.focusElement = null;
		this.controlsBound = false;
		this.treeStructure = null;
		this.editorPanelController = null;
		this.moveMenuController = null;
		this.dragndrop = null;
		this.clickEventHandler = null;
		this.loader = null;
		this.optionManager = null;
		this.ownedNodes = null;
		this.modelRegistry = null;
		this.renderTo = null;
		this.ownerDocument = null;
		this.ownerWindow = null;
		this.onFormSubmitHandler = null;
		this.onAddChecklistClickHandler = null;
		this.onDocumentMouseDownHandler = null;
		this.onDocumentMouseUpHandler = null;
		this.disableTabbingHandler = null;
	};

	CheckList.prototype.onSave = function()
	{
		if (!this.destroyed)
		{
			this.treeStructure.disableAllGroup();
		}
	};

	CheckList.getInstanceByNode = function(node)
	{
		var currentNode = getElement(node);

		while (currentNode)
		{
			var instance = instanceByNode.get(currentNode);
			if (instance && !instance.destroyed)
			{
				return instance;
			}

			currentNode = currentNode.parentElement;
		}

		return null;
	};

	CheckList.registerMessageFallback = function(targetWindow)
	{
		var eventWindow = targetWindow || window;
		if (!eventWindow || messageFallbackWindows.has(eventWindow))
		{
			return;
		}

		var eventApi = eventWindow.BX || BX;
		if (
			typeof eventApi.addCustomEvent !== 'function'
			|| typeof eventApi.message !== 'function'
		)
		{
			return;
		}

		messageFallbackWindows.add(eventWindow);
		eventApi.addCustomEvent(eventWindow, 'onBXMessageNotFound', function(message) {
			onMessageNotFound(eventApi, message);
		});
	};

	return CheckList;
})();

BX.Tasks.CheckList.ClickEventHandler = (function()
{
	var ClickEventHandler = function(options)
	{
		options = options || {};

		this.pos = {x: 0, y: 0};
		this.time = 0;
		this.timeoutHandle = 0;
		this.clearClickedTimeoutHandle = 0;
		this.clicked = 0;
		this.callback = null;
		this.treeStructure = options.treeStructure || null;
		this.ownerWindow = options.ownerWindow || window;
		this.destroyed = false;
		this.clearClickedHandler = this.clearClicked.bind(this);
	};

	ClickEventHandler.prototype.registerClickDoneCallback = function(callback)
	{
		if (!this.destroyed)
		{
			this.callback = callback;
		}
	};

	ClickEventHandler.prototype.handleMouseDown = function(e)
	{
		if (this.destroyed)
		{
			return;
		}

		if (this.timeoutHandle > 0)
		{
			this.clearTimeout();
		}

		this.time = new Date().valueOf();
		this.pos = {x: e.clientX, y: e.clientY};
	};

	ClickEventHandler.prototype.handleMouseUp = function(e)
	{
		if (this.destroyed)
		{
			return;
		}

		if (this.timeoutHandle > 0)
		{
			this.clearTimeout();
		}

		if ((new Date().valueOf() - this.time) < 400 && Math.abs(this.pos.x - e.clientX) < 2)
		{
			this.clicked += 1;

			if (this.clicked < 2)
			{
				if (typeof this.callback === 'function')
				{
					this.timeoutHandle = this.ownerWindow.setTimeout(this.callback, 150);
				}
				this.scheduleClearClicked();
			}
			else
			{
				this.clearTimeout();
				this.scheduleClearClicked();
			}
		}

		this.time = 0;
	};

	ClickEventHandler.prototype.clearTimeout = function()
	{
		if (this.ownerWindow)
		{
			this.ownerWindow.clearTimeout(this.timeoutHandle);
		}
		this.timeoutHandle = 0;
	};

	ClickEventHandler.prototype.scheduleClearClicked = function()
	{
		if (this.clearClickedTimeoutHandle > 0)
		{
			this.ownerWindow.clearTimeout(this.clearClickedTimeoutHandle);
		}

		this.clearClickedTimeoutHandle = this.ownerWindow.setTimeout(this.clearClickedHandler, 200);
	};

	ClickEventHandler.prototype.clearClicked = function()
	{
		this.clicked = 0;
		this.clearClickedTimeoutHandle = 0;
	};

	ClickEventHandler.prototype.reset = function()
	{
		this.clearTimeout();
		if (this.ownerWindow && this.clearClickedTimeoutHandle > 0)
		{
			this.ownerWindow.clearTimeout(this.clearClickedTimeoutHandle);
		}

		this.clearClickedTimeoutHandle = 0;
		this.clicked = 0;
		this.time = 0;
		this.pos = {x: 0, y: 0};
		this.callback = null;
	};

	ClickEventHandler.prototype.destroy = function()
	{
		if (this.destroyed)
		{
			return;
		}

		this.destroyed = true;
		this.reset();
		this.treeStructure = null;
		this.ownerWindow = null;
		this.clearClickedHandler = null;
	};

	return ClickEventHandler;
})();

BX.Tasks.CheckList.OptionManager = (function()
{
	var OptionManager = function(options)
	{
		this.userId = options.userId;
		this.entityId = options.entityId;
		this.entityType = options.entityType;
		this.userPath = options.userPath;
		this.prefix = options.prefix;

		this.commonAction = options.commonAction;
		this.converted = options.converted;

		this.ajaxActions = options.ajaxActions;
		this.attachments = options.attachments;
		this.diskUrls = options.diskUrls;

		this.showCompleteAllButton = options.showCompleteAllButton;
		this.collapseOnCompleteAll = options.collapseOnCompleteAll;
		this.isNetworkEnabled = options.isNetworkEnabled;
		this.showCompleted = options.options.SHOW_COMPLETED;
		this.defaultMemberSelectorType = options.options.DEFAULT_MEMBER_SELECTOR_TYPE;
		this.showOnlyMine = false;

		this.stableTreeStructure = null;
		this.slider = BX.SidePanel.Instance.getTopSlider();
	};

	OptionManager.prototype.getUserPath = function()
	{
		return this.userPath;
	};

	OptionManager.prototype.getUserId = function()
	{
		return this.userId;
	};

	OptionManager.prototype.getPrefix = function()
	{
		return this.prefix;
	};

	OptionManager.prototype.getCanAdd = function()
	{
		return this.commonAction.canAdd;
	};

	OptionManager.prototype.getCanDrag = function()
	{
		return this.commonAction.canDrag;
	};

	OptionManager.prototype.getCanAddAccomplice = function()
	{
		return this.commonAction.canAddAccomplice;
	};

	OptionManager.prototype.getShowCompleteAllButton = function()
	{
		return this.showCompleteAllButton;
	};

	OptionManager.prototype.getCollapseOnCompleteAll = function()
	{
		return this.collapseOnCompleteAll;
	};

	OptionManager.prototype.getShowCompleted = function()
	{
		return this.showCompleted;
	};

	OptionManager.prototype.setShowCompleted = function(showCompleted)
	{
		this.showCompleted = showCompleted;
		this.updateTaskOption('show_completed', showCompleted);
	};

	OptionManager.prototype.getShowOnlyMine = function()
	{
		return this.showOnlyMine;
	};

	OptionManager.prototype.setShowOnlyMine = function(showOnlyMine)
	{
		this.showOnlyMine = showOnlyMine;
	};

	OptionManager.prototype.getDefaultMemberSelectorType = function()
	{
		return this.defaultMemberSelectorType;
	};

	OptionManager.prototype.getStableTreeStructure = function()
	{
		return this.stableTreeStructure;
	};

	OptionManager.prototype.setStableTreeStructure = function(stableTreeStructure)
	{
		this.stableTreeStructure = stableTreeStructure;
	};

	OptionManager.prototype.updateTaskOption = function(option, value)
	{
		BX.ajax.runComponentAction('bitrix:tasks.widget.checklist.new', 'updateTaskOption', {
			mode: 'class',
			data: {
				option: option,
				value: value,
				userId: this.userId,
				entityType: this.entityType
			}
		}).then(
			function(response)
			{

			}.bind(this),
			function(response)
			{

			}.bind(this)
		);
	};

	return OptionManager;
})();

BX.Tasks.CheckList.DragManager = (function()
{
	var getDragElement = function(node)
	{
		if (!node)
		{
			return null;
		}

		return node.nodeType === 1 ? node : node.parentElement;
	};

	var DragManager = function(options)
	{
		this.ownerDocument = options.ownerDocument || document;
		this.ownerWindow = options.ownerWindow || this.ownerDocument.defaultView || window;
		this.dragObject = {};
		this.dropObject = {};
		this.dragStarted = false;
		this.dragHandlersBound = false;
		this.destroyed = false;

		this.itemDropPlace = this.ownerDocument.createElement('div');
		this.itemDropPlace.className = 'tasks-checklist-item tasks-checklist-item-drop-place droppable';
		var itemDropPlaceInner = this.ownerDocument.createElement('div');
		itemDropPlaceInner.className = 'tasks-checklist-item-inner';
		this.itemDropPlace.appendChild(itemDropPlaceInner);

		this.checkListDropPlace = this.ownerDocument.createElement('div');
		this.checkListDropPlace.className = 'tasks-checklist-wrapper-drop-place droppable';

		this.canDrag = options.canDrag;
		this.dndZone = options.dndZone;
		this.treeStructure = options.treeStructure;
		this.onMouseDownHandler = this.onMouseDown.bind(this);
		this.onMouseMoveHandler = this.onMouseMove.bind(this);
		this.onMouseUpHandler = this.onMouseUp.bind(this);

		BX.bind(this.ownerDocument, 'mousedown', this.onMouseDownHandler);
	};

	DragManager.prototype.onMouseDown = function(e)
	{
		var target = getDragElement(e.target);
		if (this.destroyed || e.button !== 0 || !this.canDrag || !target)
		{
			return;
		}

		var dragButton = target.closest('.tasks-checklist-item-dragndrop') || target.closest('.tasks-checklist-wrapper-dragndrop');
		if (!dragButton || !this.dndZone.contains(dragButton))
		{
			return;
		}

		var dragObjectNode = this.getNodeByDragButton(dragButton);
		if (!dragObjectNode || dragObjectNode.getCheckList().fields.getIsSelected())
		{
			return;
		}

		this.reset();

		this.dragObject.node = dragObjectNode;

		this.dragObject.downX = e.pageX;
		this.dragObject.downY = e.pageY;

		this.disableSelection();

		this.bindDragHandlers();

		return false;
	};

	DragManager.prototype.bindDragHandlers = function()
	{
		if (this.dragHandlersBound)
		{
			return;
		}

		this.dragHandlersBound = true;
		BX.bind(this.ownerDocument, 'mousemove', this.onMouseMoveHandler);
		BX.bind(this.ownerDocument, 'mouseup', this.onMouseUpHandler);
	};

	DragManager.prototype.unbindDragHandlers = function()
	{
		if (!this.dragHandlersBound || !this.ownerDocument)
		{
			return;
		}

		this.dragHandlersBound = false;
		BX.unbind(this.ownerDocument, 'mousemove', this.onMouseMoveHandler);
		BX.unbind(this.ownerDocument, 'mouseup', this.onMouseUpHandler);
	};

	DragManager.prototype.getNodeByDragButton = function(dragButton)
	{
		return this.treeStructure.findChild(dragButton.parentElement.parentElement.id);
	};

	DragManager.prototype.getDropObjectType = function(targetDrop)
	{
		if (BX.hasClass(targetDrop, 'tasks-checklist-item-drop-place') || BX.hasClass(targetDrop, 'tasks-checklist-wrapper-drop-place'))
		{
			return 'dropPlace';
		}

		if (BX.hasClass(targetDrop, 'tasks-checklist-item-inner'))
		{
			return 'node';
		}

		if (BX.hasClass(targetDrop, 'tasks-checklist-items-list-actions'))
		{
			return 'addButton';
		}

		if (BX.hasClass(targetDrop, 'tasks-checklist-header-wrapper'))
		{
			return 'checklist';
		}
	};

	DragManager.prototype.getDropObjectNode = function()
	{
		var dropObjectNode = null;
		var targetDrop = this.dropObject.targetDrop;

		switch (this.dropObject.type)
		{
			case 'node':
				dropObjectNode = this.treeStructure.findChild(targetDrop.parentElement.id);
				if (this.dropObject.position === 'bottom' && dropObjectNode.getDescendantsCount() > 0)
				{
					this.dropObject.position = 'top';
					dropObjectNode = dropObjectNode.getFirstDescendant();
				}
				break;

			case 'addButton':
				dropObjectNode = this.treeStructure.findChild(targetDrop.parentElement.parentElement.id);
				this.dropObject.position = 'bottom';
				break;

			case 'checklist':
				dropObjectNode = this.treeStructure.findChild(targetDrop.parentElement.id);
				if (!this.dragObject.node.isCheckList())
				{
					this.dropObject.position = 'top';
				}
				break;
		}

		return dropObjectNode;
	};

	DragManager.prototype.spawnDropPlace = function()
	{
		switch (this.dropObject.type)
		{
			case 'node':
				if (this.dropObject.position === 'top')
				{
					BX.insertBefore(this.itemDropPlace, this.dropObject.node.getContainer());
				}
				else
				{
					BX.insertAfter(this.itemDropPlace, this.dropObject.node.getContainer());
				}
				break;

			case 'addButton':
				if (this.dropObject.node.getDescendantsCount() > 0)
				{
					BX.insertAfter(this.itemDropPlace, this.dropObject.node.getLastDescendant().getContainer());
				}
				else
				{
					BX.append(this.itemDropPlace, this.dropObject.node.getSubItemsContainer());
				}
				break;

			case 'checklist':
				if (this.dragObject.node.isCheckList())
				{
					if (this.dropObject.position === 'top')
					{
						BX.insertBefore(this.checkListDropPlace, this.dropObject.node.getContainer());
					}
					else
					{
						BX.insertAfter(this.checkListDropPlace, this.dropObject.node.getContainer())
					}
				}
				else if (this.dropObject.node.getDescendantsCount() > 0)
				{
					BX.insertBefore(this.itemDropPlace, this.dropObject.node.getFirstDescendant().getContainer());
				}
				else
				{
					BX.append(this.itemDropPlace, this.dropObject.node.getSubItemsContainer());
				}
				break;
		}
	};

	DragManager.prototype.onMouseMove = function(e)
	{
		if (this.destroyed || !this.dragObject.node)
		{
			return;
		}

		if (!this.dragObject.avatar)
		{
			var moveX = e.pageX - this.dragObject.downX;
			var moveY = e.pageY - this.dragObject.downY;

			if (Math.abs(moveX) < 5 && Math.abs(moveY) < 5)
			{
				return;
			}

			this.dragObject.avatar = this.createAvatar();
			if (!this.dragObject.avatar)
			{
				this.reset();
				return;
			}

			this.startDrag();
		}

		this.moveAvatar(e);

		var targetDrop = this.findDroppable(e);
		if (!targetDrop)
		{
			return false;
		}

		var dropObjectType = this.getDropObjectType(targetDrop);
		if (dropObjectType === 'node' || (dropObjectType === 'checklist' && this.dragObject.node.isCheckList()))
		{
			var coords = this.getCoords(targetDrop);

			this.dropObject.position = (e.pageY < coords.top + coords.height / 2 ? 'top' : 'bottom');
			this.dropObject.targetDrop = targetDrop;
			this.dropObject.type = dropObjectType;
			this.dropObject.node = this.getDropObjectNode();

			this.spawnDropPlace();
		}
		else if (dropObjectType !== 'dropPlace' && targetDrop !== this.dropObject.targetDrop)
		{
			this.dropObject.position = (dropObjectType === 'checklist' ? 'top' : 'bottom');
			this.dropObject.targetDrop = targetDrop;
			this.dropObject.type = dropObjectType;
			this.dropObject.node = this.getDropObjectNode();

			this.spawnDropPlace();
		}

		return false;
	};

	DragManager.prototype.createAvatar = function()
	{
		var dragNodeContainer = this.dragObject.node.getContainer();
		var avatar = dragNodeContainer.cloneNode(true);

		if (this.dragObject.node.isCheckList())
		{
			BX.addClass(avatar, 'tasks-checklist-wrapper-draggable');

			if (!BX.hasClass(avatar, 'tasks-checklist-collapse'))
			{
				BX.addClass(avatar, 'tasks-checklist-collapse');
			}

			avatar.querySelector('.tasks-checklist-items-wrapper').style.height = 0;
		}
		else
		{
			BX.addClass(avatar, 'tasks-checklist-item-draggable');

			if (this.dragObject.node.getDescendantsCount() > 0)
			{
				var groupMarker = this.ownerDocument.createElement('div');
				groupMarker.className = 'tasks-checklist-group-draggable';
				BX.append(groupMarker, avatar);
			}
		}
		BX.removeClass(avatar.querySelector('.droppable'), 'droppable');

		avatar.style.left = this.dragObject.downX + 'px';
		avatar.style.width = dragNodeContainer.offsetWidth / 2 + 'px';

		return avatar;
	};

	DragManager.prototype.moveAvatar = function(e)
	{
		var dragButtonLeft = this.dragObject.node.isCheckList() ? 10 : 20;
		var dragButtonTop = 25;

		this.dragObject.avatar.style.left = e.pageX - dragButtonLeft + 'px';
		this.dragObject.avatar.style.top = e.pageY - dragButtonTop + 'px';
	};

	DragManager.prototype.startDrag = function()
	{
		var avatar = this.dragObject.avatar;
		this.dragStarted = true;
		BX.hide(this.dragObject.node.getContainer());

		BX.append(avatar, this.ownerDocument.body);

		avatar.style.zIndex = 9999;
		avatar.style.position = 'absolute';

		if (this.dragObject.node.isCheckList())
		{
			this.treeStructure.getDescendants().forEach(function(descendant) {
				if (!descendant.fields.getIsCollapse())
				{
					descendant.toggleCollapse();
					descendant.fields.setIsCollapse(false);
				}
			});
		}
	};

	DragManager.prototype.onMouseUp = function(e)
	{
		if (this.destroyed)
		{
			return;
		}

		try
		{
			if (this.dragObject.avatar)
			{
				this.finishDrag(e);
			}
		}
		finally
		{
			this.reset();
		}
	};

	DragManager.prototype.finishDrag = function(e)
	{
		var targetDrop = this.findDroppable(e);

		BX.remove(this.itemDropPlace);
		BX.remove(this.checkListDropPlace);

		if (!targetDrop || this.dragObject.node.isCheckList() && this.dropObject.type !== 'checklist')
		{
			this.cancelDrag();
		}
		else
		{
			this.endDrag();
		}

		this.restoreExpandedCheckLists();
	};

	DragManager.prototype.restoreExpandedCheckLists = function()
	{
		if (!this.dragStarted || !this.dragObject.node || !this.dragObject.node.isCheckList())
		{
			return;
		}

		this.treeStructure.getDescendants().forEach(function(descendant) {
			if (!descendant.fields.getIsCollapse())
			{
				descendant.toggleCollapse();
			}
		});
		this.dragStarted = false;
	};

	DragManager.prototype.cancelDrag = function()
	{
		if (this.dragObject.node)
		{
			this.dragObject.node.getContainer().style.display = '';
		}
		if (this.dragObject.avatar)
		{
			BX.remove(this.dragObject.avatar);
		}
	};

	DragManager.prototype.endDrag = function()
	{
		var dragNode = this.dragObject.node;
		var dropNode = this.dropObject.node;

		BX.remove(this.dragObject.avatar);

		if (this.dropObject.type === 'node' || (this.dropObject.type === 'checklist' && dragNode.isCheckList()))
		{
			dragNode.move(dropNode, this.dropObject.position);
		}
		else
		{
			dragNode.makeChildOf(dropNode, this.dropObject.position);
		}

		dragNode.getContainer().style.display = '';
	};

	DragManager.prototype.findDroppable = function(e)
	{
		if (!this.dragObject.avatar)
		{
			return null;
		}

		BX.hide(this.dragObject.avatar);
		var deepestElement = this.ownerDocument.elementFromPoint(e.clientX, e.clientY);
		BX.show(this.dragObject.avatar);

		if (deepestElement == null)
		{
			return null;
		}

		var droppable = deepestElement.closest('.droppable');

		return droppable && this.dndZone.contains(droppable) ? droppable : null;
	};

	DragManager.prototype.getCoords = function(element)
	{
		var box = element.getBoundingClientRect();

		return {
			top: box.top + this.ownerWindow.pageYOffset,
			left: box.left + this.ownerWindow.pageXOffset,
			width: box.width,
			height: box.height
		};

	};

	DragManager.prototype.enableSelection = function()
	{
		if (this.ownerDocument && this.ownerDocument.body)
		{
			BX.removeClass(this.ownerDocument.body, 'tasks-checklist-zone-noselect');
		}
	};

	DragManager.prototype.disableSelection = function()
	{
		if (this.ownerDocument.body)
		{
			BX.addClass(this.ownerDocument.body, 'tasks-checklist-zone-noselect');
		}
	};

	DragManager.prototype.reset = function()
	{
		BX.remove(this.itemDropPlace);
		BX.remove(this.checkListDropPlace);

		if (this.dragObject.node)
		{
			this.dragObject.node.getContainer().style.display = '';
		}
		if (this.dragObject.avatar)
		{
			BX.remove(this.dragObject.avatar);
		}

		this.restoreExpandedCheckLists();
		this.dragObject = {};
		this.dropObject = {};
		this.dragStarted = false;
		this.enableSelection();
		this.unbindDragHandlers();
	};

	DragManager.prototype.destroy = function()
	{
		if (this.destroyed)
		{
			return;
		}

		this.destroyed = true;
		BX.unbind(this.ownerDocument, 'mousedown', this.onMouseDownHandler);
		this.reset();

		this.treeStructure = null;
		this.dndZone = null;
		this.itemDropPlace = null;
		this.checkListDropPlace = null;
		this.onMouseDownHandler = null;
		this.onMouseMoveHandler = null;
		this.onMouseUpHandler = null;
		this.ownerDocument = null;
		this.ownerWindow = null;
	};

	return DragManager;
})();

(function()
{
	if (typeof BX.Tasks.Component.TasksWidgetCheckListNew != 'undefined')
	{
		return;
	}

	/**
	 * Main js controller for this template
	 */
	BX.Tasks.Component.TasksWidgetCheckListNew = BX.Tasks.Component.extend({
		sys: {
			code: 'checklist'
		},
		methods: {
			construct: function()
			{
				this.callConstruct(BX.Tasks.Component);
			},

			bindEvents: function()
			{

			}

			// add more methods, then call them like this.methodName()
		}
	});

	// may be some sub-controllers here...
}).call(this);
