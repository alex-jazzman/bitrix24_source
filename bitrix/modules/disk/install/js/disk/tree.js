(function() {

	"use strict";

	// The node of the tree is built by `disk.dialog-markup`, and this namespace is public: a call
	// made without that extension is told what it is missing instead of failing on a property of
	// nothing.
	var markup = function ()
	{
		if (!BX.Disk.DialogMarkup)
		{
			throw new Error('BX.Disk.Tree: extension "disk.dialog-markup" is not loaded.');
		}

		return BX.Disk.DialogMarkup;
	};

	var TREE_ITEM_SELECTOR = 'li[role="treeitem"]';

	/**
	 * @typedef {object} BX.Disk.Tree.Node
	 * @property {int} id - ID
	 * @property {string} name - Name
	 * @property {bool} hasSubFolders
	 * @property {{bool}} canAdd
	 */

	/**
	 * @namespace BX.Disk.Tree
	 */
	BX.namespace("BX.Disk.Tree");

	/**
	 * @class
	 * @constructor
	 * @param {BX.Disk.Tree.Node} rootObject
	 * @param parameters
	 */
	BX.Disk.Tree.Structure = function(rootObject, parameters)
	{
		parameters = BX.type.isPlainObject(parameters)? parameters : {};
		parameters.events = parameters.events || {};

		this.multipleChoice = parameters.multipleChoice || false;
		this.rootObject = rootObject;
		this.parameters = parameters;
		this.ajaxUrl = parameters.ajaxUrl || '/bitrix/components/bitrix/disk.folder.list/ajax.php';
		this.rootNode = null;
		this.container = null;
		this.willLoadSubTrees = {};

		this.events = {
			onSelectFolder: this.parameters.events.onSelectFolder,
			onUnSelectFolder: this.parameters.events.onUnSelectFolder
		};

		this.setEvents();
	};

	BX.Disk.Tree.Structure.prototype =
	{
		setEvents: function ()
		{},

		buildByRoot: function ()
		{
			return this.buildByObject(this.rootObject);
		},

		buildByObject: function (rootObject)
		{
			this.rootNode = this.buildTreeNode(rootObject, 1);

			// The first load of the root goes past expand(), so the root is marked busy here: a key
			// pressed before the answer must not load the same children twice.
			this.setBusy(this.rootNode, true);
			this.loadSubFolders(rootObject.id).then(function (response) {
				this.setBusy(this.rootNode, false);
				var ul = BX.create('ul', {
					props: {
						className: 'bx-disk-wood-folder'
					},
					attrs: {
						role: 'none'
					}
				});
				this.rootNode.appendChild(ul);
				this.buildTree(this.rootNode, response);
			}.bind(this), function () {
				this.onLoadSubFoldersFailed(this.rootNode, rootObject.id);
			}.bind(this));

			return this.rootNode;
		},

		getRootNode: function ()
		{
			return this.rootNode;
		},

		loadSubFolders: function (objectId)
		{
			if (this.willLoadSubTrees.hasOwnProperty(objectId))
			{
				const result = BX.Promise();

				return result.fulfill(this.willLoadSubTrees[objectId]);
			}

			this.willLoadSubTrees[objectId] = BX.Disk.ajaxPromise({
				method: 'POST',
				dataType: 'json',
				url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showSubFolders'),
				data: {
					objectId: objectId
				}
			}).then(response => {
				this.willLoadSubTrees[objectId] = response;

				return response;
			});

			return this.willLoadSubTrees[objectId];
		},

		showSubFolders: function (node)
		{
			if (!node)
			{
				return;
			}
			var objectId = node.getAttribute('data-object-id');
			if (!objectId)
			{
				return;
			}

			this.setBusy(node, true);
			this.loadSubFolders(objectId).then(function(response) {
				this.setBusy(node, false);
				this.buildTree(node, response);
			}.bind(this), function () {
				this.onLoadSubFoldersFailed(node, objectId);
			}.bind(this));
		},

		/**
		 * The request failed: the node is free again and stays collapsed, and the failed request
		 * leaves the cache, so the next attempt asks the server again.
		 *
		 * @private
		 * @param {HTMLElement} node
		 * @param {string|number} objectId
		 */
		onLoadSubFoldersFailed: function (node, objectId)
		{
			this.setBusy(node, false);
			this.setExpanded(node, false);
			delete this.willLoadSubTrees[objectId];
		},

		buildTree: function (rootNode, response, ignoreNode)
		{
			ignoreNode = ignoreNode || {};

			var ul = BX.create('ul', {
				props: {
					className: 'bx-disk-wood-folder'
				},
				attrs: {
					role: 'group'
				}
			});
			rootNode.appendChild(ul);

			// The root may get its subfolders on a later attempt, through expand(), after the first
			// load failed: the choice is looked for in the whole tree whichever attempt it was.
			if (rootNode === this.rootNode)
			{
				this.container = rootNode.parentNode;
			}

			var level = (parseInt(rootNode.getAttribute('aria-level'), 10) || 0) + 1;

			if (response.items.length)
			{
				response.items.forEach(function (item) {
					if (item.id == ignoreNode.id)
					{
						return;
					}

					ul.appendChild(this.buildTreeNode(item, level));
				}, this);
			}
			else
			{
				BX.cleanNode(BX.findChildByClassName(rootNode, 'bx-disk-wf-arrow', true));
			}

			BX.removeClass(rootNode, 'bx-disk-close');
			BX.addClass(rootNode, 'bx-disk-open');
			BX.addClass(rootNode, 'bx-disk-loaded');
			this.setExpanded(rootNode, response.items.length ? true : null);
		},

		/**
		 * @param {BX.Disk.Tree.Node} object
		 * @param {number} [level] - the level of the node in the tree, the root being the first
		 * @returns {Element}
		 */
		buildTreeNode: function (object, level)
		{
			level = level || 1;

			return markup().renderTreeItem(object, {
				level: level,
				selected: false,
				tabbable: level === 1
			});
		},

		/**
		 * The list of the children of the node, once they are loaded.
		 *
		 * @param {HTMLElement} node
		 * @returns {HTMLElement|null}
		 */
		getGroup: function (node)
		{
			var children = node ? node.children : [];
			for (var i = 0; i < children.length; i++)
			{
				if (children[i].tagName === 'UL' && children[i].getAttribute('role') === 'group')
				{
					return children[i];
				}
			}

			return null;
		},

		/**
		 * Keeps the state of expansion the screen reader reads in line with the classes. `null`
		 * is a node that has turned out to have no subfolders: it has no state of expansion at all.
		 *
		 * @param {HTMLElement} node
		 * @param {boolean|null} expanded
		 */
		setExpanded: function (node, expanded)
		{
			if (!node)
			{
				return;
			}

			var group = this.getGroup(node);
			if (expanded === null)
			{
				node.removeAttribute('aria-expanded');
				if (group)
				{
					group.hidden = false;
				}

				return;
			}

			node.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			if (group)
			{
				// The collapsed children are cut off by the styles only, and stay in the tree of
				// accessibility unless the group itself is hidden.
				group.hidden = !expanded;
			}
		},

		/**
		 * @param {HTMLElement} node
		 * @param {boolean} selected
		 */
		setSelected: function (node, selected)
		{
			if (node)
			{
				node.setAttribute('aria-selected', selected ? 'true' : 'false');
			}
		},

		/**
		 * @private
		 * @param {HTMLElement} node
		 * @param {boolean} busy
		 */
		setBusy: function (node, busy)
		{
			if (!node)
			{
				return;
			}

			if (busy)
			{
				node.setAttribute('aria-busy', 'true');
			}
			else
			{
				node.removeAttribute('aria-busy');
			}
		},

		/**
		 * The subfolders of the node are being loaded.
		 *
		 * @param {HTMLElement} node
		 * @returns {boolean}
		 */
		isBusy: function (node)
		{
			return Boolean(node) && node.getAttribute('aria-busy') === 'true';
		},

		/**
		 * Whether the user may choose the folder of the node. A window decides it for its own tree.
		 *
		 * @param {HTMLElement} node
		 * @returns {boolean}
		 */
		isSelectable: function (node)
		{
			return true;
		},

		/**
		 * The nodes the user can reach: the ones no collapsed parent hides, in the order of the tree.
		 *
		 * @returns {HTMLElement[]}
		 */
		getVisibleNodes: function ()
		{
			var container = this.rootNode ? this.rootNode.parentNode : null;
			if (!container)
			{
				return [];
			}

			return [].slice.call(container.querySelectorAll(TREE_ITEM_SELECTOR)).filter(function (node) {
				var parent = node.parentNode;
				while (parent && parent !== container)
				{
					if (parent.hidden)
					{
						return false;
					}
					parent = parent.parentNode;
				}

				return true;
			});
		},

		/**
		 * Moves the only stop of the tree in the order of Tab onto the node and focuses it.
		 *
		 * @param {HTMLElement} node
		 */
		focusNode: function (node)
		{
			if (!node)
			{
				return;
			}

			var container = this.rootNode ? this.rootNode.parentNode : null;
			if (container)
			{
				[].slice.call(container.querySelectorAll(TREE_ITEM_SELECTOR + '[tabindex="0"]')).forEach(function (item) {
					if (item !== node)
					{
						item.setAttribute('tabindex', '-1');
					}
				});
			}

			node.setAttribute('tabindex', '0');
			node.focus();
		},

		/**
		 * The choice of the node made by the user: the click, Enter or Space.
		 *
		 * @param {HTMLElement} node
		 * @returns {string} 'selected' | 'unselected' | 'unchanged' | 'refused'
		 */
		activateNode: function (node)
		{
			if (!node)
			{
				return 'unchanged';
			}

			// The folder the user may not choose leaves the previous choice as it was.
			if (!this.isSelectable(node))
			{
				return 'refused';
			}

			if (this.isSelectedNode(node))
			{
				if (!this.multipleChoice)
				{
					return 'unchanged';
				}

				this.unselectNode(node);

				return 'unselected';
			}

			if (!this.multipleChoice)
			{
				this.unselectAllNodes();
			}

			this.selectNode(node);

			return 'selected';
		},

		/**
		 * @private
		 * @param {Event} e
		 */
		onClickToExpand: function (e)
		{
			var target = e.target || e.srcElement;
			var parent = BX.findParent(target, {
				className: 'bx-disk-parent'
			});

			if (this.isOpened(parent))
			{
				this.collapse(parent);
			}
			else
			{
				this.expand(parent);
			}
		},

		collapse: function (node)
		{
			if (BX.hasClass(node, 'bx-disk-open'))
			{
				BX.removeClass(node, 'bx-disk-open');
				BX.addClass(node, 'bx-disk-close');
				// A node without subfolders has no state of expansion to report.
				if (node.hasAttribute('aria-expanded'))
				{
					this.setExpanded(node, false);
				}
			}
		},

		expand: function (node)
		{
			// The subfolders are on their way: the arrow, the key and the double click must not ask
			// for them once more.
			if (this.isBusy(node))
			{
				return;
			}

			if (BX.hasClass(node, 'bx-disk-loaded'))
			{
				BX.removeClass(node, 'bx-disk-close');
				BX.addClass(node, 'bx-disk-open');
				if (node.hasAttribute('aria-expanded'))
				{
					this.setExpanded(node, true);
				}
				return;
			}

			this.showSubFolders(node);
		},

		isSelectedNode: function (node)
		{
			return BX.hasClass(node, 'selected');
		},

		isOpened: function (node)
		{
			return BX.hasClass(node, 'bx-disk-open');
		},

		hasSubFolders: function (node)
		{
			return !!node.dataset.hasSubFolders;
		},

		unselectNode: function (node)
		{
			if (!node)
			{
				return;
			}

			BX.removeClass(node, 'selected');
			this.setSelected(node, false);
			BX.onCustomEvent(this, 'Tree:onUnSelectFolder', [node, node.dataset.objectId]);
			this.lastUnselectedFolder = node;

			if(BX.type.isFunction(this.events.onUnSelectFolder))
			{
				this.events.onUnSelectFolder(node, node.dataset.objectId);
			}
		},

		selectNode: function (node)
		{
			if (!node)
			{
				return;
			}

			BX.addClass(node, 'selected');
			this.setSelected(node, true);
			BX.onCustomEvent(this, 'Tree:onSelectFolder', [node, node.dataset.objectId, this.lastUnselectedFolder]);

			if(BX.type.isFunction(this.events.onSelectFolder))
			{
				this.events.onSelectFolder(node, node.dataset.objectId, this.lastUnselectedFolder);
			}
		},

		/**
		 * @private
		 * @param {Event} e
		 */
		onClickTreeNode: function (e)
		{
			var target = e.target || e.srcElement;
			var parent = BX.findParent(target, {
				className: 'bx-disk-parent'
			});

			return this.activateNode(parent);
		},

		getSelectedNodes: function ()
		{
			return getByClass(this.container, 'selected');
		},

		getFirstSelectedNode: function ()
		{
			var nodes = this.getSelectedNodes();

			return nodes.length? nodes[0] : null;
		},

		getFirstSelectedId: function ()
		{
			var ids = this.getSelectedIds();

			return ids? ids[0] : null;
		},

		unselectAllNodes: function ()
		{
			var nodes = getByClass(this.container, 'selected');

			nodes.forEach(function (node) {
				this.unselectNode(node);
			}, this);
		},

		getSelectedIds: function ()
		{
			var nodes = getByClass(this.container, 'selected');

			return nodes.map(function(node) {
				return node.dataset.objectId;
			});
		}
	};

	/**
	 *
	 * @param {BX.Disk.Tree.Node|null} rootObject
	 * @param {object} parameters
	 * @constructor
	 */
	BX.Disk.Tree.Modal = function (rootObject, parameters)
	{
		parameters = BX.type.isPlainObject(parameters)? parameters : {};

		this.tree = parameters.tree || new BX.Disk.Tree.Structure(rootObject, parameters);
		this.modalParameters = "modalParameters" in parameters? parameters.modalParameters : {};
		this.modalWindow = null;
		// Kept for the callers that still pass it: the keyboard of the tree is always on now.
		this.enableKeyboardNavigation = "enableKeyboardNavigation" in parameters? parameters.enableKeyboardNavigation : true;
		// The control the focus goes back to once the window is closed: the element itself or the
		// function that returns it. Without the key it is the control focused when the window opens.
		this.hasReturnFocusTo = "returnFocusTo" in parameters;
		this.returnFocusTo = this.hasReturnFocusTo? parameters.returnFocusTo : null;
		// The trap the window makes for itself when the popup has none of its own.
		this.focusTrap = null;
		this.treeContainer = null;

		this.heightNode = 30;
		this.paddingModal = 20;

		this.tree.isSelectable = this.isSelectableNode.bind(this);

		this.addHandlers();
	};

	BX.Disk.Tree.Modal.prototype =
	{
		show: function ()
		{
			if (this.modalWindow)
			{
				this.modalWindow.show();
				return;
			}

			if (!this.hasReturnFocusTo)
			{
				this.returnFocusTo = document.activeElement;
			}

			var title = this.modalParameters.title || BX.message('DISK_FOLDER_LIST_TITLE_MODAL_TREE');
			this.treeContainer = BX.create('ul', {
				props: {
					className: 'bx-disk-wood-folder'
				},
				attrs: {
					role: 'tree',
					'aria-label': this.modalParameters.contentTitle || title
				},
				children: [this.tree.buildByRoot()]
			});
			if (this.tree.multipleChoice)
			{
				this.treeContainer.setAttribute('aria-multiselectable', 'true');
			}

			// The nodes carry no handlers: the tree listens on its own container.
			BX.bind(this.treeContainer, 'click', this.handleTreeClick.bind(this));
			BX.bind(this.treeContainer, 'dblclick', this.handleTreeClick.bind(this));
			BX.bind(this.treeContainer, 'keydown', this.handleTreeKeydown.bind(this));

			this.modalWindow = BX.Disk.modalWindow({
				height: Math.min(document.documentElement.clientHeight - 100, 400),
				bindElement: this.modalParameters.bindElement || null,
				title: title,
				overlay: true,
				autoHide: true,
				modalId: this.modalParameters.modalId || 'bx-disk-toolbar-tree',
				content: [
					this.modalParameters.contentTitle? this.buildContentTitle(this.modalParameters.contentTitle) : null,
					this.treeContainer
				],
				events: {
					onPopupShow: function () {
						// The window opens on the root, but chooses it only when the user could have.
						var root = this.tree.getRootNode();
						if (this.tree.isSelectable(root))
						{
							this.tree.selectNode(root);
						}
					}.bind(this),
					onPopupClose: this.destroyFocusTrap.bind(this),
					onPopupDestroy: this.destroyFocusTrap.bind(this)
				},
				buttons: this.modalParameters.buttons || null
			});

			// Not in `onAfterPopupShow`: the window shows without an animation, so the event comes
			// inside the call above, before the window is known here.
			this.setUpWindowFocus();
		},

		/**
		 * Keeps the focus inside the window and gives it back on close. The popup makes its own trap
		 * while the portal asks for one; two traps on one container fight each other, so the window
		 * makes its trap only when the popup has none.
		 *
		 * @private
		 */
		setUpWindowFocus: function ()
		{
			var container = this.modalWindow.getPopupContainer();
			BX.bind(container, 'keydown', this.handleWindowKeydown.bind(this));

			var restoreFocus = this.getReturnFocusTarget.bind(this);
			var popupTrap = BX.type.isFunction(this.modalWindow.getFocusTrap) ? this.modalWindow.getFocusTrap() : null;
			if (popupTrap)
			{
				popupTrap.setRestoreFocus(restoreFocus);

				return;
			}

			var accessibility = BX.UI && BX.UI.Accessibility;
			if (!accessibility || !BX.type.isFunction(accessibility.FocusTrap))
			{
				return;
			}

			this.focusTrap = new accessibility.FocusTrap(container, {
				initialFocus: '[data-autofocus]',
				restoreFocus: restoreFocus
			});
			this.focusTrap.activate();
		},

		/**
		 * Lets go of the trap the window made for itself and gives the focus back. Both the close and
		 * the destruction of the window call it, the second call finds nothing to do.
		 */
		destroyFocusTrap: function ()
		{
			var focusTrap = this.focusTrap;
			if (focusTrap)
			{
				this.focusTrap = null;
				focusTrap.destroy();
			}
		},

		/**
		 * The control the focus goes back to, while it is still in the page: the row it belonged to
		 * may be gone once the object has been moved.
		 *
		 * @returns {HTMLElement|null}
		 */
		getReturnFocusTarget: function ()
		{
			var target = BX.type.isFunction(this.returnFocusTo) ? this.returnFocusTo() : this.returnFocusTo;

			return BX.type.isElementNode(target) && document.body.contains(target) ? target : null;
		},

		/**
		 * Enter on a button of the window presses that very button: the page itself presses the first
		 * button of the window on Enter (`c_disk.js`), so the key must not reach it.
		 *
		 * @private
		 * @param {KeyboardEvent} e
		 */
		handleWindowKeydown: function (e)
		{
			if (e.key === 'Enter' && e.target && e.target.tagName === 'BUTTON')
			{
				e.stopPropagation();
			}
		},

		/**
		 * The choice of the node made by the user, told to the screen reader.
		 *
		 * @private
		 * @param {HTMLElement} node
		 * @param {boolean} [repeated] - the choice repeats the one just made: its refusal is not told again
		 * @returns {string} the result of `BX.Disk.Tree.Structure.activateNode`
		 */
		activateNode: function (node, repeated)
		{
			var result = this.tree.activateNode(node);
			if (!(repeated && result === 'refused'))
			{
				this.announceActivation(node, result);
			}

			return result;
		},

		/**
		 * Says which folder the user has chosen, or that the folder cannot be chosen. Only the user
		 * choice is told: the folder the window chooses on open is not.
		 *
		 * @param {HTMLElement} node
		 * @param {string} result - 'selected' | 'unselected' | 'unchanged' | 'refused'
		 */
		announceActivation: function (node, result)
		{
			var text = '';
			if (result === 'selected')
			{
				text = BX.message('DISK_JS_DIALOG_MARKUP_TREE_ARIA_FOLDER_SELECTED').replace('#NAME#', this.getNodeName(node));
			}
			else if (result === 'refused')
			{
				text = BX.message('DISK_JS_DIALOG_MARKUP_TREE_ARIA_NO_ADD_RIGHTS');
			}

			// The announcer is looked up at every call: whoever wraps it later is the one called.
			var announcer = BX.UI && BX.UI.Accessibility && BX.UI.Accessibility.LiveAnnouncer;
			if (text && announcer && BX.type.isFunction(announcer.announce))
			{
				announcer.announce(text, 'polite');
			}
		},

		/**
		 * @private
		 * @param {HTMLElement} node
		 * @returns {string}
		 */
		getNodeName: function (node)
		{
			var name = node ? document.getElementById(node.getAttribute('aria-labelledby')) : null;

			return name ? name.textContent : '';
		},

		/**
		 * The window lets the user choose a folder the object can be put into.
		 *
		 * @param {HTMLElement} node
		 * @returns {boolean}
		 */
		isSelectableNode: function (node)
		{
			return Boolean(node && node.dataset.canAdd);
		},

		/**
		 * @private
		 * @param {Event} e
		 * @returns {HTMLElement|null}
		 */
		getEventNode: function (e)
		{
			var target = e.target;
			var node = target && target.closest ? target.closest(TREE_ITEM_SELECTOR) : null;

			return node && this.treeContainer && this.treeContainer.contains(node) ? node : null;
		},

		/**
		 * The arrow expands and collapses, the icon and the name choose, the double click on the name
		 * expands and collapses. Any of them moves the focus onto the node.
		 *
		 * @private
		 * @param {MouseEvent} e
		 */
		handleTreeClick: function (e)
		{
			var node = this.getEventNode(e);
			var cell = node ? e.target.closest('td') : null;
			if (!cell || cell.closest(TREE_ITEM_SELECTOR) !== node)
			{
				return;
			}

			if (e.type === 'dblclick')
			{
				if (BX.hasClass(cell, 'bx-disk-wf-folder-name'))
				{
					this.tree.focusNode(node);
					this.toggleNode(node);
				}

				return;
			}

			if (BX.hasClass(cell, 'bx-disk-wf-arrow'))
			{
				this.tree.focusNode(node);
				this.toggleNode(node);
			}
			else if (BX.hasClass(cell, 'bx-disk-wf-folder-icon') || BX.hasClass(cell, 'bx-disk-wf-folder-name'))
			{
				this.tree.focusNode(node);
				// The second click of a double click repeats the choice: a refusal is not told twice.
				this.activateNode(node, e.detail > 1);
			}
		},

		/**
		 * @private
		 * @param {HTMLElement} node
		 */
		toggleNode: function (node)
		{
			if (this.tree.isOpened(node))
			{
				this.tree.collapse(node);
			}
			else
			{
				this.tree.expand(node);
			}
		},

		/**
		 * @private
		 * @param {KeyboardEvent} e
		 */
		handleTreeKeydown: function (e)
		{
			var node = this.getEventNode(e);
			if (!node)
			{
				return;
			}

			if (e.altKey || e.ctrlKey || e.metaKey)
			{
				// The tree leaves the keys with a modifier to the browser, yet Enter must not reach
				// the page either: the page presses the first button of the window on any Enter.
				if (e.key === 'Enter')
				{
					e.stopPropagation();
				}

				return;
			}

			var handled = true;
			switch (e.key)
			{
				case 'ArrowDown':
					this.focusSiblingNode(node, 1);
					break;
				case 'ArrowUp':
					this.focusSiblingNode(node, -1);
					break;
				case 'ArrowRight':
					this.handleExpandKey(node);
					break;
				case 'ArrowLeft':
					this.handleCollapseKey(node);
					break;
				case 'Home':
					this.focusEdgeNode(false);
					break;
				case 'End':
					this.focusEdgeNode(true);
					break;
				case 'Enter':
				case ' ':
				case 'Spacebar':
					this.handleEnter(node, node.dataset.objectId, e);
					break;
				default:
					handled = false;
			}

			if (handled)
			{
				// The keys of the tree stay in the tree: Enter must not reach the page, which presses
				// the first button of the window.
				e.preventDefault();
				e.stopPropagation();
			}
		},

		/**
		 * @private
		 * @param {HTMLElement} node
		 * @param {number} step
		 */
		focusSiblingNode: function (node, step)
		{
			var nodes = this.tree.getVisibleNodes();
			var index = nodes.indexOf(node);
			if (index >= 0 && nodes[index + step])
			{
				this.tree.focusNode(nodes[index + step]);
			}
		},

		/**
		 * @private
		 * @param {boolean} last
		 */
		focusEdgeNode: function (last)
		{
			var nodes = this.tree.getVisibleNodes();
			if (nodes.length)
			{
				this.tree.focusNode(last ? nodes[nodes.length - 1] : nodes[0]);
			}
		},

		/**
		 * A collapsed node expands, an expanded one gives the focus to its first child. The state is
		 * read from the node itself: the root carries no flag of subfolders.
		 *
		 * @private
		 * @param {HTMLElement} node
		 */
		handleExpandKey: function (node)
		{
			if (this.tree.isBusy(node))
			{
				return;
			}

			var expanded = node.getAttribute('aria-expanded');
			if (expanded === 'false')
			{
				this.tree.expand(node);
			}
			else if (expanded === 'true')
			{
				var group = this.tree.getGroup(node);
				var child = group ? group.querySelector(TREE_ITEM_SELECTOR) : null;
				if (child)
				{
					this.tree.focusNode(child);
				}
			}
		},

		/**
		 * An expanded node collapses, any other gives the focus to its parent.
		 *
		 * @private
		 * @param {HTMLElement} node
		 */
		handleCollapseKey: function (node)
		{
			if (node.getAttribute('aria-expanded') === 'true')
			{
				this.tree.collapse(node);

				return;
			}

			var parent = node.parentNode ? node.parentNode.closest(TREE_ITEM_SELECTOR) : null;
			if (parent && this.treeContainer.contains(parent))
			{
				this.tree.focusNode(parent);
			}
		},

		/**
		 *
		 * @param {string} titleMessage
		 * @returns {Element}
		 */
		buildContentTitle: function(titleMessage)
		{
			return BX.create('div', {
				props: {
					className: 'bx-disk-popup-content-title'
				},
				text: titleMessage
			});
		},

		/**
		 * Enter and Space on the node choose its folder; the window stays open, the choice is
		 * confirmed with the button of the window.
		 *
		 * @param {HTMLElement} node
		 * @param {string} objectId
		 * @param {KeyboardEvent} e
		 */
		handleEnter: function(node, objectId, e)
		{
			this.activateNode(node);
		},

		getNextSibling: function(node)
		{
			if (!node)
			{
				return null;
			}
			if (node.nextSibling)
			{
				return node.nextSibling;
			}

			return this.getNextSibling(BX.findParent(node, {
				className: 'bx-disk-open'
			}, 10));
		},

		handleSelectFolder: function(node, objectId, previousSelected)
		{
			if(
				this.isVisibleNode(previousSelected) &&
				!this.isVisibleNode(node) &&
				previousSelected.offsetTop > node.offsetTop
			)
			{
				this.modalWindow.contentContainer.scrollTop -= this.heightNode*2;
			}
			else if (
				this.isVisibleNode(previousSelected) &&
				this.getNextSibling(node) && !this.isVisibleNode(this.getNextSibling(node))
			)
			{
				this.modalWindow.contentContainer.scrollTop += this.heightNode*2;
			}
			else if (!this.isVisibleNode(node))
			{
				this.scrollToNode(node);
			}
		},

		addHandlers: function()
		{
			BX.addCustomEvent(this.tree, 'Tree:onSelectFolder', this.handleSelectFolder.bind(this));
		},

		scrollToNode: function(node)
		{
			if(this.modalWindow)
			{
				this.modalWindow.contentContainer.scrollTop = node.offsetTop - this.heightNode - this.paddingModal;
			}
		},

		isVisibleNode: function(node)
		{
			if (!node)
			{
				return false;
			}

			if(!this.modalWindow)
			{
				return false;
			}

			return (
				this.modalWindow.contentContainer.scrollTop + this.heightNode + this.paddingModal <= node.offsetTop &&
				this.modalWindow.contentContainer.scrollTop + this.heightNode + this.paddingModal >= node.offsetTop - 400
			);
		}
	};

	/**
	 *
	 * @param {BX.Disk.Tree.Structure} tree
	 * @param {object} parameters
	 */
	BX.Disk.Tree.Modal.buildByTree = function(tree, parameters)
	{
		parameters = BX.type.isPlainObject(parameters)? parameters : {};
		parameters.tree = tree;

		return new BX.Disk.Tree.Modal(null, parameters);
	};

	/**
	 *
	 * @param {BX.Disk.Tree.Node|null} rootObject
	 * @param {object} parameters
	 * @extends {BX.Disk.Tree.Modal}
	 * @constructor
	 */
	BX.Disk.Tree.NavigateModal = function (rootObject, parameters)
	{
		BX.Disk.Tree.Modal.apply(this, arguments);

		this.modalWindow = null;
	};

	BX.Disk.Tree.NavigateModal.prototype =
	{
		__proto__: BX.Disk.Tree.Modal.prototype,
		constructor: BX.Disk.Tree.NavigateModal,

		/**
		 * Enter goes to the folder of the focused node, Space chooses it as the click does.
		 */
		handleEnter: function (node, objectId, e)
		{
			if (e.key !== 'Enter')
			{
				this.tree.activateNode(node);

				return;
			}

			window.location = BX.Disk.getUrlToShowObjectInGrid(objectId);
			e.preventDefault();
		},

		/**
		 * The tree of the breadcrumbs goes to the folder, it chooses no destination to announce.
		 */
		announceActivation: function (node, result)
		{},

		/**
		 * Any folder can be gone to, the right to add into it does not matter here.
		 */
		isSelectableNode: function (node)
		{
			return true;
		}
	};

	/**
	 * Gets elements by class name
	 * @param rootElement
	 * @param className
	 * @param first
	 * @returns {Array|null}
	 */
	var getByClass = function(rootElement, className, first)
	{
		var result = [];

		if (className)
		{
			result = rootElement ? rootElement.getElementsByClassName(className) : [];

			if (first)
			{
				result = result.length ? result[0] : null;
			}
			else
			{
				result = [].slice.call(result);
			}
		}

		return result;
	};

})();
