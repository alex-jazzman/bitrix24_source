BX.namespace("BX.Disk");
BX.Disk.BreadcrumbsClass = (function ()
{
	var ARROW_HIDDEN_CLASS = '--hidden';

	/**
	 * A folder name is free text, and `$&`, `$'` and their kin are replacement patterns for the
	 * string form of replace(): the functional form hands the name over as it is.
	 */
	function withFolderName(message, folderName)
	{
		return message.replace('#NAME#', function () {
			return folderName;
		});
	}

	var BreadcrumbsClass = function (parameters)
	{
		this.storageId = parameters.storageId;
		this.containerId = parameters.containerId;
		this.collapsedCrumbs = parameters.collapsedCrumbs || [];
		this.showOnlyDeleted = parameters.showOnlyDeleted || 0;
		this.enableDropdown = parameters.enableDropdown;
		this.container = BX(this.containerId);
		this.boundMenuIds = {};
		this.lastFocused = null;

		this.ajaxUrl = '/bitrix/components/bitrix/disk.breadcrumbs/ajax.php';

		this.container.style.opacity = 1;

		this.setEvents();
		this.initTreeButton();
	};

	BreadcrumbsClass.prototype.setEvents = function ()
	{
		BX.bindDelegate(this.container, "click", {className: 'js-disk-breadcrumbs-arrow'}, this.onClickArrow.bind(this));

		BX.bindDelegate(this.container, 'dblclick', {className: 'js-disk-breadcrumbs-folder'}, this.onDoubleClickCrumb.bind(this));

		BX.bindDelegate(this.container, "click", {className: 'js-disk-breadcrumbs-folder-link'}, this.onClickBreadcrumbInRow.bind(this));

		BX.bind(this.container, 'focusin', this.onFocusIn.bind(this));
		BX.bind(this.container, 'focusout', this.onFocusOut.bind(this));

		BX.addCustomEvent("Disk.FolderListClass:onFolderOpen", this.onOpenGridFolder.bind(this));
		BX.addCustomEvent("Disk.FolderListComponent:onFolderOpen", this.onOpenGridFolder.bind(this));
		BX.addCustomEvent("Disk.FolderListClass:onPopState", this.reloadByPath.bind(this));
		BX.addCustomEvent("Disk.FolderListComponent:onPopState", this.reloadByPath.bind(this));
		BX.addCustomEvent("Disk.FolderListClass:openFolderAfterFilter", this.reloadByPath.bind(this));
		BX.addCustomEvent("Disk.TrashCanClass:openFolderAfterFilter", this.reloadByPath.bind(this));
		BX.addCustomEvent("Disk.TrashCanClass:onPopState", this.reloadByPath.bind(this));
		BX.addCustomEvent("Disk.TrashCanClass:onFolderOpen", this.onOpenGridFolder.bind(this));
	};

	/**
	 * The tree button stays hidden where the tree modal is not on the page (public link list) or where
	 * dropdowns are off (trashcan): there it would be an unreachable stop in the tab order.
	 */
	BreadcrumbsClass.prototype.initTreeButton = function ()
	{
		var button = this.container.querySelector('.js-disk-breadcrumbs-tree');
		if (!button || !this.enableDropdown || !this.hasTreeModal())
		{
			return;
		}

		button.hidden = false;
		BX.bind(button, 'click', this.openFolderTree.bind(this));
	};

	BreadcrumbsClass.prototype.hasTreeModal = function ()
	{
		return !!(BX.Disk.Tree && BX.Disk.Tree.NavigateModal);
	};

	/**
	 * Only the root crumb opens the tree by a double click. The handler lives on the container because
	 * the crumbs themselves are replaced whenever the path is redrawn from the server.
	 */
	BreadcrumbsClass.prototype.onDoubleClickCrumb = function (event)
	{
		var eventTarget = event.target || event.srcElement;
		var crumb = eventTarget.closest('.js-disk-breadcrumbs-folder');
		if (!crumb || crumb !== this.getFirstCrumb())
		{
			return;
		}

		this.openFolderTree(event);
	};

	BreadcrumbsClass.prototype.openFolderTree = function (event)
	{
		var mainCrumb = this.getFirstCrumb();
		if (!mainCrumb || !this.hasTreeModal())
		{
			return;
		}

		(new BX.Disk.Tree.NavigateModal({
			id: mainCrumb.dataset.objectId,
			name: mainCrumb.dataset.objectName
		}, {})).show();

		event.preventDefault();
	};

	/**
	 * Get right siblings of an element.
	 *
	 * @param  {Element} elem
	 * @return {Object}
	 */
	BreadcrumbsClass.prototype.getSiblings = function (elem) {

		var siblings = [];
		var sibling = elem;
		for (; sibling; sibling = sibling.nextSibling)
		{
			if (sibling.nodeType == 1 && sibling != elem)
			{
				siblings.push(sibling);
			}
		}

		return siblings;
	};

	BreadcrumbsClass.prototype.expand = function (crumb, arrow, items)
	{
		var objectId = crumb.dataset.objectId;
		var basePath = crumb.dataset.objectParentPath;
		if (basePath == '/') {
			basePath = '';
		}
		else if (basePath.lastIndexOf('/') == basePath.length - 1) {
			basePath = basePath.substr(0, basePath.length - 1);
		}

		var dropdownElements = [];
		for (var i in items) {
			if (!items.hasOwnProperty(i)) {
				continue;
			}
			var item = items[i];
			var menuItem = {
				text: item.name,
				title: item.name,
				href: basePath + '/' + encodeURIComponent(item.uriComponent) + '/',
				dataset: {
					objectId: item.id
				},
				onclick : function(event, item){
					item.menuWindow.close();

					var crumb = BX.findParent(item.menuWindow.bindElement, {className: 'js-disk-breadcrumbs-folder'});
					this.removeRightSidedCrumbs(crumb);
					this.syncCrumbsState();
					this.handleCommonClickOnBreadcrumb(item.layout.item, event)

				}.bind(this)
			};

			if(item.className)
			{
				menuItem.className = item.className + ' menu-popup-no-icon';
			}

			dropdownElements.push(menuItem);
		}

		var menuId = 'disk_breadcrumbs_' + objectId;
		BX.PopupMenu.show(
			menuId,
			arrow,
			dropdownElements,
			{
				autoHide: true,
				//offsetTop: 0,
				//offsetLeft:25,
				angle: {offset: 0},
				focusTrap: true
			}
		);

		this.watchMenuState(menuId, objectId, crumb.dataset.objectName);
	};

	/**
	 * A menu with the same id is reused by BX.PopupMenu, so the options of the second show() are dropped:
	 * the state is taken from the popup itself and subscribed to once per menu instance.
	 */
	BreadcrumbsClass.prototype.watchMenuState = function (menuId, objectId, folderName)
	{
		var menu = BX.PopupMenu.getMenuById(menuId);
		if (!menu)
		{
			return;
		}

		var popup = menu.getPopupWindow();
		this.setMenuLabel(popup, folderName);
		this.setArrowExpanded(objectId, popup.isShown());

		if (this.boundMenuIds[menuId])
		{
			return;
		}
		this.boundMenuIds[menuId] = true;

		popup.subscribe('onShow', this.setArrowExpanded.bind(this, objectId, true));
		popup.subscribe('onClose', this.setArrowExpanded.bind(this, objectId, false));
		popup.subscribe('onDestroy', function () {
			delete this.boundMenuIds[menuId];
		}.bind(this));
	};

	/**
	 * The menu is read as a surface of its own, and the name of the arrow that opened it is not
	 * announced there: the popup container is the node that carries `role="menu"`.
	 */
	BreadcrumbsClass.prototype.setMenuLabel = function (popup, folderName)
	{
		var message = BX.message('DISK_BREADCRUMBS_SUBFOLDERS_LABEL');
		var container = popup.getPopupContainer();
		if (!message || !container || !folderName)
		{
			return;
		}

		container.setAttribute('aria-label', withFolderName(message, folderName));
	};

	BreadcrumbsClass.prototype.setArrowExpanded = function (objectId, isExpanded)
	{
		var crumb = this.getCrumbByObjectId(objectId);
		var arrow = crumb ? crumb.querySelector('.js-disk-breadcrumbs-arrow') : null;
		if (arrow)
		{
			arrow.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
		}
	};

	BreadcrumbsClass.prototype.onClickBreadcrumbInRow = function(event)
	{
		const crumb = event.target || event.srcElement;
		if (BX.hasClass(crumb, 'js-disk-breadcrumbs-arrow'))
		{
			return;
		}

		this.handleCommonClickOnBreadcrumb(crumb, event);
	};

	BreadcrumbsClass.prototype.handleCommonClickOnBreadcrumb = function(anchor, event)
	{
		if (anchor.nodeName !== 'A')
		{
			return;
		}

		BX.onCustomEvent("Disk.Breadcrumbs:onClickBreadcrumb", [anchor, event]);

		if (!BX.hasClass(anchor, 'js-disk-breadcrumbs-folder'))
		{
			anchor = BX.findParent(anchor, {className: 'js-disk-breadcrumbs-folder'});
		}
		if (BX.hasClass(anchor, 'js-disk-breadcrumbs-folder'))
		{
			this.removeRightSidedCrumbs(anchor);
			this.syncCrumbsState();
		}
	};

	BreadcrumbsClass.prototype.removeRightSidedCrumbs = function(crumbNode)
	{
		this.getSiblings(crumbNode).forEach(function(node){
			BX.remove(node);
		});
	};

	BreadcrumbsClass.prototype.onOpenGridFolder = function (folder, isJumpFromFilteredList)
	{
		if(isJumpFromFilteredList)
		{
			return;
		}

		var crumb = this.getCrumbByObjectId(folder.id);
		if(crumb)
		{
			this.removeRightSidedCrumbs(crumb);
			this.syncCrumbsState();

			return;
		}

		this.appendCrumb(folder);
	};

	BreadcrumbsClass.prototype.getCrumbByObjectId = function (objectId)
	{
		var crumbs = this.container.querySelectorAll('.js-disk-breadcrumbs-folder');
		for(var i = 0; i < crumbs.length; i++)
		{
			if(crumbs[i].dataset.objectId == objectId)
			{
				return crumbs[i];
			}
		}

		return null;
	};

	BreadcrumbsClass.prototype.getLastCrumb = function ()
	{
		var crumbs = this.container.querySelectorAll('.js-disk-breadcrumbs-folder');
		if(!crumbs.length)
		{
			return null;
		}

		return crumbs[crumbs.length - 1];
	};

	BreadcrumbsClass.prototype.getFirstCrumb = function ()
	{
		return this.container.querySelector('.js-disk-breadcrumbs-folder');
	};

	BreadcrumbsClass.prototype.getList = function ()
	{
		return this.container.querySelector('.js-disk-breadcrumbs-list');
	};

	BreadcrumbsClass.prototype.getCurrentLink = function ()
	{
		var lastCrumb = this.getLastCrumb();

		return lastCrumb ? lastCrumb.querySelector('.js-disk-breadcrumbs-folder-link') : null;
	};

	BreadcrumbsClass.prototype.appendCrumb = function (folder)
	{
		var list = this.getList();
		if (!list)
		{
			return;
		}

		list.appendChild(this.createCrumb(folder));
		this.syncCrumbsState();
	};

	/**
	 * Keeps the invariants of the path after any client side change: exactly one current crumb,
	 * no arrow on it, and no focus left on an element that has just been hidden or removed.
	 */
	BreadcrumbsClass.prototype.syncCrumbsState = function ()
	{
		var crumbs = this.container.querySelectorAll('.js-disk-breadcrumbs-folder');
		for (var i = 0; i < crumbs.length; i++)
		{
			var crumb = crumbs[i];
			var isCurrent = (i === crumbs.length - 1);

			var link = crumb.querySelector('.js-disk-breadcrumbs-folder-link');
			if (link)
			{
				if (isCurrent)
				{
					link.setAttribute('aria-current', 'page');
				}
				else
				{
					link.removeAttribute('aria-current');
				}
			}

			if (isCurrent)
			{
				this.hideArrow(crumb);
			}
			else
			{
				this.showArrow(crumb);
			}
		}

		this.restorePathFocus();
	};

	BreadcrumbsClass.prototype.onFocusIn = function (event)
	{
		this.lastFocused = event.target;
	};

	BreadcrumbsClass.prototype.onFocusOut = function (event)
	{
		if (event.relatedTarget && this.container.contains(event.relatedTarget))
		{
			return;
		}

		// Only a crumb the path has just removed or hidden has focus to hand over. A crumb still
		// standing lost it to the user, by a tab away or by a click on a dead area of the page,
		// and a click reports no related target either.
		if (!this.isFocusLost(event.target))
		{
			this.lastFocused = null;
		}
	};

	/**
	 * The browser drops the focus to the body by the time the state is synced, so the element the path held
	 * last is what tells whether the focus has to be handed over to the current crumb.
	 */
	BreadcrumbsClass.prototype.restorePathFocus = function ()
	{
		var focused = document.activeElement;
		if (focused && focused !== document.body && !this.isFocusLost(focused))
		{
			return;
		}

		if (this.lastFocused && this.isFocusLost(this.lastFocused))
		{
			this.focusCurrentCrumb();
		}
	};

	BreadcrumbsClass.prototype.isFocusLost = function (element)
	{
		if (!document.body.contains(element))
		{
			return true;
		}

		return BX.hasClass(element, 'js-disk-breadcrumbs-arrow') && BX.hasClass(element, ARROW_HIDDEN_CLASS);
	};

	BreadcrumbsClass.prototype.focusCurrentCrumb = function ()
	{
		var link = this.getCurrentLink();
		if (link)
		{
			link.focus();
		}
	};

	BreadcrumbsClass.prototype.announceOpenedFolder = function (link)
	{
		var message = BX.message('DISK_BREADCRUMBS_FOLDER_OPENED');
		if (!link || !message)
		{
			return;
		}

		BX.UI?.Accessibility?.LiveAnnouncer?.announce(withFolderName(message, link.textContent.trim()));
	};

	/**
	 * The server matches the path against the base url of the listing, so it has to be the address
	 * alone: the list hands over `window.location.href` on the way back, and a path with a scheme
	 * and a host in front of it never matches.
	 */
	BreadcrumbsClass.prototype.toListingPath = function (link)
	{
		if (!link)
		{
			return '';
		}

		try
		{
			return new URL(link, window.location.href).pathname;
		}
		catch (error)
		{
			return link;
		}
	};

	BreadcrumbsClass.prototype.reloadByPath = function (folder, isTrashcan)
	{
		isTrashcan = isTrashcan || false;

		BX.Disk.ajax({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'reloadBreadcrumbs'),
			data: {
				storageId: this.storageId,
				path: this.toListingPath(folder.link),
				isTrashcan: isTrashcan? 1 : 0
			},
			onsuccess: function (data)
			{
				if (!data || !data.html)
				{
					return;
				}

				var newCrumbs = BX.create('div', {
					html: data.html
				});

				var newContainer = newCrumbs.querySelector('.js-disk-breadcrumbs');
				if (!newContainer)
				{
					return;
				}

				var hadFocus = this.container.contains(document.activeElement);
				if (!hadFocus)
				{
					this.lastFocused = null;
				}

				this.container.innerHTML = newContainer.innerHTML;

				this.initTreeButton();
				this.syncCrumbsState();

				var currentLink = this.getCurrentLink();
				if (hadFocus && currentLink)
				{
					currentLink.focus();
				}

				this.announceOpenedFolder(currentLink);
			}.bind(this)
		});

	};

	BreadcrumbsClass.prototype.createCrumb = function (folder)
	{
		var mainCrumb = this.getFirstCrumb();
		var newCrumb = BX.clone(mainCrumb);
		newCrumb.setAttribute('data-object-parent-path', folder.link);
		newCrumb.setAttribute('data-is-root', '');
		newCrumb.setAttribute('data-object-id', folder.id);
		newCrumb.setAttribute('data-object-name', folder.name);

		var link = newCrumb.querySelector('.js-disk-breadcrumbs-folder-link');
		link.href = folder.link;
		link.dataset.objectId = folder.id;
		link.dataset.uniqueCode = folder.uniqueCode || '';
		link.dataset.uls = folder.uls || '';
		link.removeAttribute('aria-current');
		newCrumb.setAttribute('title', folder.name);
		newCrumb.setAttribute('alt', folder.name);

		var treeButton = newCrumb.querySelector('.js-disk-breadcrumbs-tree');
		if (treeButton)
		{
			BX.remove(treeButton);
		}

		this.setArrowLabel(newCrumb, folder.name);

		// The source crumb may be cloned while its own menu is open, and that menu does not belong to the clone.
		var arrow = newCrumb.querySelector('.js-disk-breadcrumbs-arrow');
		if (arrow)
		{
			arrow.setAttribute('aria-expanded', 'false');
		}

		BX.adjust(link, {text: folder.name});

		return newCrumb;
	};

	BreadcrumbsClass.prototype.setArrowLabel = function (crumbNode, folderName)
	{
		var arrow = crumbNode.querySelector('.js-disk-breadcrumbs-arrow');
		var message = BX.message('DISK_BREADCRUMBS_SUBFOLDERS_LABEL');
		if (!arrow || !arrow.hasAttribute('aria-label') || !message)
		{
			return;
		}

		arrow.setAttribute('aria-label', withFolderName(message, folderName));
	};

	BreadcrumbsClass.prototype.hideArrow = function (crumbNode)
	{
		var arrow = crumbNode.querySelector('.js-disk-breadcrumbs-arrow');
		if(arrow)
		{
			BX.addClass(arrow, ARROW_HIDDEN_CLASS);
		}
	};

	BreadcrumbsClass.prototype.showArrow = function (crumbNode)
	{
		var arrow = crumbNode.querySelector('.js-disk-breadcrumbs-arrow');
		if(arrow)
		{
			BX.removeClass(arrow, ARROW_HIDDEN_CLASS);
		}
	};

	BreadcrumbsClass.prototype.onClickDots = function (event)
	{
		var arrowTarget = event.srcElement || event.target;
		BX.PopupMenu.show(
			'disk_breadcrumbs_dots',
			arrowTarget,
			this.collapsedCrumbs,
			{
				autoHide: true,
				//offsetTop: 0,
				//offsetLeft:25,
				angle: {offset: 0},
				events: {
					onPopupClose: function ()
					{
					}
				}
			}
		);

		BX.PreventDefault(event);
	};

	BreadcrumbsClass.prototype.onClickArrow = function (event)
	{
		if(!this.enableDropdown)
		{
			event.preventDefault();
			return;
		}

		var eventTarget = event.target || event.srcElement;
		var arrowTarget = eventTarget.closest('.js-disk-breadcrumbs-arrow');
		if (!arrowTarget)
		{
			return;
		}

		var crumb = BX.findParent(arrowTarget, {
			className: 'js-disk-breadcrumbs-folder'
		}, this.container);

		var objectId = crumb.getAttribute('data-object-id');
		var isRoot = crumb.getAttribute('data-is-root');
		var link = crumb.querySelector('.js-disk-breadcrumbs-folder-link');
		var uls = link ? link.dataset.uls : '';
		if (!objectId) {
			BX.PreventDefault(event);
			return;
		}

		BX.Disk.ajax({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showSubFolders'),
			data: {
				objectId: objectId,
				showOnlyDeleted: this.showOnlyDeleted? 1 : 0,
				isRoot: isRoot? 1 : 0,
				_uls: uls
			},
			onsuccess: function (data) {
				if (!data)
				{
					return;
				}

				this.expand(crumb, arrowTarget, data.items);
			}.bind(this)
		});


		BX.PreventDefault(event);
	};

	return BreadcrumbsClass;
})();
