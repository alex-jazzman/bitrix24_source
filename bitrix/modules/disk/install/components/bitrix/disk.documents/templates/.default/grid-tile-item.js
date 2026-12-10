"use strict";

BX.namespace("BX.Disk.TileGrid");

/**
 *
 * @param options
 * @extends {BX.TileGrid.Item}
 * @constructor
 */
BX.Disk.TileGrid.Item = function(options)
{
	BX.TileGrid.Item.apply(this, arguments);

	this.isDraggable = false;
	this.isDroppable = false;
	this.dblClickDelay = 0;
	this.title = options.name;
	this.isFolder = options.isFolder;
	this.isFile = options.isFile;
	this.canAdd = options.canAdd;
	this.isLocked = options.isLocked;
	this.isSymlink = options.isSymlink;
	this.image = options.image;
	this.actions = options.actions;
	this.attributes = options.attributes;
	this.item = {
		container: null,
		action: null,
		title: null,
		titleWrapper: null,
		titleLink: null,
		titleInput: null,
		renameBlock: null,
		lock: null,
		symlink: null,
		imageBlock: null,
		picture: null,
		fileType: null,
		icons: null
	};
	this.actionsMenu = null;
	this.imageItemHandler = null;
};

BX.Disk.TileGrid.Item.prototype =
	{
		__proto__: BX.TileGrid.Item.prototype,
		constructor: BX.TileGrid.Item,

		handleDblClick: function()
		{
			// BX.onCustomEvent("Disk.TileItem.Item:onItemDblClick", [this]);
			BX.fireEvent(this.item.titleLink, 'click');
		},

		handleEnter: function()
		{
			BX.onCustomEvent("Disk.TileItem.Item:onItemEnter", [this]);
		},

		/**
		 *
		 * @returns {Element}
		 */
		getContent: function()
		{
			this.item.container = BX.create('div', {
				attrs: {
					className: this.isFile ? 'disk-folder-list-item' : 'disk-folder-list-item disk-folder-list-item-folder',
					'data-testid': `disk-documents-tile-item-${this.getId()}`
				},
				children: [
					this.getImage(),
					this.getActionBlock(),
					BX.create('div', {
						props: {
							className: (!this.getLocked() && !this.getSymlink()) ? 'disk-folder-list-item-bottom disk-folder-list-item-bottom-without-icons' : 'disk-folder-list-item-bottom'
						},
						children: [
							this.getTitle(),
							this.getIconsContainer()
						]
					})
				],
				events: {
					contextmenu: function(event) {
						if (event.ctrlKey)
						{
							return;
						}

						this.showActionsMenu(event);
						this.gridTile.resetSelection();
						this.gridTile.selectItem(this);
						event.preventDefault();
					}.bind(this)
				}
			});

			if(this.image)
			{
				this.imageItemHandler = BX.throttle(this.appendImageItem, 20, this);
				BX.bind(window, 'resize', this.imageItemHandler);
				BX.bind(window, 'scroll', this.imageItemHandler);
			}

			return this.item.container
		},

		appendImageItem: function()
		{
			if(this.isVisibleOnFolderList())
			{
				this.item.picture.setAttribute('src', this.image);
				BX.bind(this.item.container, 'animationend', BX.proxy(this.appendImageItem, this));
				BX.unbind(this.item.container, 'animationend', BX.proxy(this.appendImageItem, this));
				BX.unbind(window, 'resize', this.imageItemHandler);
				BX.unbind(window, 'scroll', this.imageItemHandler);
			}
		},

		lock: function()
		{
			this.item.lock.style.display = null;
		},

		unlock: function()
		{
			this.item.lock.style.display = 'none';
		},

		getIconsContainer: function()
		{
			this.item.icons = BX.create("div", {
				props: {
					className: "disk-folder-list-item-icons"
				},
				children: [
					this.getLocked(),
					this.getSymlink()
				]
			});

			return this.item.icons
		},

		getLocked: function()
		{
			this.item.lock = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-locked'
				},
				style: {
					display: this.isLocked? null : 'none'
				}
			});

			return this.item.lock
		},

		getSymlink: function()
		{
			this.item.symlink = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-shared'
				},
				style: {
					display: this.isSymlink? null : 'none'
				}
			});

			return this.item.symlink
		},

		/**
		 *
		 * @returns {Element}
		 */
		getTitle: function()
		{
			return this.item.title = BX.create('div', {
				props: {
					className: 'disk-folder-list-item-title',
				},
				children: [
					this.item.titleWrapper = BX.create('div', {
						props: {
							className: 'disk-folder-list-item-title-wrapper',
						},
						children: [
							// The document is opened by the handler ui.viewer keeps on the whole
							// document, and a link without an address takes no focus.
							this.item.titleLink = BX.create('button', {
								attrs: {
									className: 'disk-folder-list-item-title-link',
									type: 'button',
									title: this.title,
									id: `disk_obj_${this.id}`,
									'data-testid': 'disk-documents-tile-item-title',
								},
								text: this.title,
								dataset: BX.mergeEx({
									objectId: this.id,
									canAdd: this.canAdd,
								}, this.attributes),
							}),
						],
					}),
				],
			});
		},

		/**
		 * The field and its label live only while the card is being renamed.
		 *
		 * @returns {Element}
		 */
		createRenameBlock: function()
		{
			const inputId = `disk-documents-tile-rename-input-${this.getId()}`;

			this.item.titleInput = BX.create('input', {
				attrs: {
					className: 'disk-folder-list-item-title-input',
					id: inputId,
					type: 'text',
					value: this.title,
					'data-testid': 'disk-documents-tile-item-rename-input',
				}
			});

			BX.bind(this.item.titleInput, 'click', (event) => {
				event.stopPropagation();
			});

			BX.bind(this.item.titleInput, 'keydown', (event) => {
				if (event.key === 'Escape')
				{
					// The value goes away with the node, so there is nothing left to save.
					this.cancelRenaming();

					event.preventDefault();
				}

				if (event.key === 'Enter')
				{
					this.runRename(this.cancelRenaming());

					event.preventDefault();
				}

				event.stopPropagation();
			});

			BX.bind(this.item.titleInput, 'blur', () => {
				this.runRename(this.cancelRenaming());
			});

			return BX.create('span', {
				children: [
					BX.create('label', {
						props: {
							className: 'disk-folder-list-item-title-input-label',
						},
						attrs: {
							for: inputId,
						},
						text: BX.message('DISK_DOCUMENTS_TILE_RENAME_INPUT_LABEL'),
					}),
					this.item.titleInput,
				],
			});
		},

		onRename: function()
		{
			if (this.item.titleInput)
			{
				return;
			}

			// resetSelection() emits the grid event this card leaves the renaming by, so it runs
			// before the field exists, not after.
			this.gridTile.resetSelection();
			jsDD.Disable();

			this.item.renameBlock = this.createRenameBlock();
			this.item.titleWrapper.prepend(this.item.renameBlock);

			BX.addClass(this.item.title, 'disk-folder-list-item-title-rename');
			this.item.titleInput.focus();
			if (this.isFile)
			{
				var lastDot = this.title.lastIndexOf('.');
				var selectionEnd = lastDot > 0 ? lastDot : this.title.length;
				this.item.titleInput.setSelectionRange(0, selectionEnd);
			}
			else
			{
				this.item.titleInput.select();
			}
		},

		/**
		 * Leaves the renaming mode and reports the typed value, which the node itself does not
		 * outlive. Cards nobody renamed answer null: the grid cancels renaming for all of them.
		 *
		 * @returns {?string}
		 */
		cancelRenaming: function()
		{
			if (!this.item.titleInput)
			{
				return null;
			}

			const value = this.item.titleInput.value;
			const renameBlock = this.item.renameBlock;
			// A click elsewhere has taken the focus away already, and taking it back would fight for it.
			const keepsFocus = document.activeElement === this.item.titleInput;

			// Dropping the node may blur it, and the blur handler leaves the mode again: the
			// references go first, so the second pass finds nothing to save.
			this.item.titleInput = null;
			this.item.renameBlock = null;

			BX.removeClass(this.item.title, 'disk-folder-list-item-title-rename');
			renameBlock.remove();

			if (keepsFocus)
			{
				this.item.titleLink.focus();
			}

			jsDD.Enable();

			return value;
		},

		rename: function(newName)
		{
			BX.addClass(this.item.titleLink, 'disk-folder-list-item-title-link-renamed');

			this.item.titleLink.addEventListener('animationend', function(){
				BX.removeClass(this.item.titleLink, 'disk-folder-list-item-title-link-renamed');
			}.bind(this));

			this.item.titleLink.textContent = newName;
			this.item.titleLink.setAttribute('title', newName);
			this.title = newName;
			// The button of the menu names the document it acts upon, so it follows the renaming.
			this.getActionBlock().setAttribute('aria-label', this.getActionsButtonName());
			this.destroyActionsMenu();

			jsDD.Enable();
		},

		runRename: function(value)
		{
			if (value === null || value === this.title)
			{
				return;
			}

			var oldTitle = this.title;
			this.rename(value);

			BX.Disk.Documents.Backend
				.renameAction(this.getId(), this.title)
				.then(function (response) {
					if(response.data.object.name !== this.title)
					{
						this.rename(response.data.object.name);
					}
				}.bind(this)).catch(function (response) {
					BX.Disk.showModalWithStatusAction(response);
					this.rename(oldTitle);
				}.bind(this));
		},

		afterRender: function()
		{
			if(!this.item.picture)
				return;

			if(this.isVisibleOnFolderList())
			{
				this.appendImageItem();
			}

			BX.bind(this.item.container, 'animationend', BX.proxy(this.appendImageItem, this));

			this.item.picture.onload = function()
			{
				BX.show(this.item.picture);
				BX.hide(this.item.fileType);
			}.bind(this);
		},

		isVisibleOnFolderList: function()
		{
			var rect = this.layout.container.getBoundingClientRect();
			var rectBody = document.body.getBoundingClientRect();
			var itemHeight = this.layout.container.offsetHeight * 2;

			if (rect.top < 0 || rect.bottom < 0)
				return false;

			return rectBody.height > (rect.top - itemHeight) && rectBody.height >= (rect.bottom - itemHeight);
		},

		getImage: function()
		{
			var fileExtension = this.getFileExtension(this.title);

			this.item.imageBlock = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-image'
				},
				children: [
					this.item.fileType = BX.create('div', {
						attrs: {
							className: 'ui-icon ui-icon-file ui-icon-file-' + fileExtension
						},
						style: {
							width: this.isFolder ? '85%' : '70%'
						},
						html: '<i></i>'
					}),
					this.item.picture = (this.image? BX.create('img', {
						attrs: {
							className: 'disk-folder-list-item-image-img'
							// src: this.image
						},
						style: {
							display: 'none'
						}
					}) : null)
				]
			});

			return this.item.imageBlock
		},

		markAsShared: function ()
		{
			this.isSymlink = true;

			if (this.isFolder)
			{
				this.item.fileType.classList.add('ui-icon-file-folder-shared');
			}
			else if (this.item.symlink)
			{
				this.item.symlink.style.display = null;
			}
		},

		unmarkAsShared: function ()
		{
			this.isSymlink = false;

			if (this.isFolder)
			{
				this.item.fileType.classList.remove('ui-icon-file-folder-shared');
			}
			else if (this.item.symlink)
			{
				this.item.symlink.style.display = 'none';
			}
		},

		/**
		 *
		 * @returns {string}
		 */
		getFileExtension: function(fileName)
		{
			var fileExtension = fileName.substring(fileName.lastIndexOf('.') + 1);

			switch(fileExtension)
			{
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

				case 'odf':
					fileExtension = 'odf';
					break;

				case 'odt':
					fileExtension = 'odt';
					break;

				case 'ods':
					fileExtension = 'ods';
					break;

				case 'odp':
					fileExtension = 'odp';
					break;

				default:
					fileExtension = 'empty';
			}

			this.isFolder ? fileExtension = 'folder' : null;
			this.isSymlink && this.isFolder ? fileExtension = 'folder-shared' : null;

			return fileExtension;

		},

		getActionBlock: function()
		{
			if (!this.item.action)
			{
				this.item.action = BX.create('button', {
					attrs: {
						className: 'disk-folder-list-item-action',
						type: 'button',
						'aria-label': this.getActionsButtonName(),
						'aria-haspopup': 'true',
						'aria-expanded': 'false',
						'data-testid': 'disk-documents-tile-item-actions'
					},
					events: {
						click: function(event) {
							this.showActionsMenu(event, BX.getEventTarget(event));
						}.bind(this),
						keydown: function(event) {
							// The grid opens its current card on Enter pressed anywhere inside the
							// tile, and the button lives inside one. The keys the button acts on
							// itself stop here; its activation stays native.
							if (event.key === 'Enter' || event.key === ' ')
							{
								event.stopPropagation();
							}
						}
					}
				});
			}

			return this.item.action;
		},

		getActionsButtonName: function()
		{
			// A replacer function puts the name in as it is: a string replacement would expand
			// $&, $` and the like, and the name of an object comes from the user.
			return BX.message('DISK_DOCUMENTS_TILE_ACTIONS_BUTTON').replace('#NAME#', () => this.title);
		},

		setActionsExpanded: function(expanded)
		{
			this.getActionBlock().setAttribute('aria-expanded', expanded ? 'true' : 'false');
		},

		getActions: function ()
		{
			return this.actions;
		},

		destroyActionsMenu: function ()
		{
			if (this.actionsMenu)
			{
				this.actionsMenu.destroy();
				this.actionsMenu = null;
			}
		},

		getActionsMenu: function(target)
		{
			if (this.actions.length <= 0)
			{
				return;
			}
			if (this.actionsMenu)
			{
				return this.actionsMenu;
			}

			const menuId = 'disk-tile-grid-actions-menu-' + this.getId();
			// BX.PopupMenu keeps a menu by its id until it is destroyed, and a redraw of the grid takes
			// the cards off the page without destroying anything: a menu left under our id belongs to a
			// card that is gone and would report the state of the menu to the button of that card.
			BX.PopupMenu.destroy(menuId);

			this.actionsMenu = BX.PopupMenu.create(
				menuId,
				target,
				this.actions,
				{
					autoHide: true,
					offsetLeft: 20,
					angle: true,
					ariaLabel: this.getActionsButtonName(),
					// The trap of ui.a11y brings the focus back to the button that opened the menu.
					// Passed explicitly: by default main.popup adds it only when the portal keeps
					// useFocusTrapInDialogs on, and without the trap there is no way back.
					focusTrap: { initialFocus: 'container' },
					events: {
						onPopupShow: () => this.setActionsExpanded(true),
						onPopupClose: () => this.setActionsExpanded(false),
						onPopupDestroy: () => this.setActionsExpanded(false)
					}
				}
			);
			BX.onCustomEvent('Disk:Documents:TileGrid:MenuAction:FirstShow', [this, this.id, this.actionsMenu]);

			BX.bind(this.actionsMenu.popupWindow.popupContainer, 'click', function(event) {
				var actionsMenu = this.getActionsMenu();
				if (actionsMenu)
				{
					var target = BX.getEventTarget(event);
					var item = BX.findParent(target, {
						className: 'menu-popup-item'
					}, 10);

					if (!item || !item.dataset.preventCloseContextMenu)
					{
						actionsMenu.close();
					}
				}
			}.bind(this));

			return this.actionsMenu;
		},

		showActionsMenu: function(event, bindElement)
		{
			BX.fireEvent(document.body, 'click');

			var actionsMenu = this.getActionsMenu(bindElement);
			actionsMenu.show();

			if(!bindElement)
			{
				actionsMenu.popupWindow.popupContainer.style.top = event.pageY + "px";
				actionsMenu.popupWindow.popupContainer.style.left = (event.pageX - 35) + "px";
			}
			else if (bindElement)
			{
				var pos = BX.pos(bindElement);
				pos.forceBindPosition = true;
				actionsMenu.popupWindow.setBindElement(bindElement);
				actionsMenu.popupWindow.adjustPosition(pos);
			}
		}
	};

(function() {
	// One subscription per page, not per card: a card never unsubscribes, so subscriptions of its own
	// would pile up with every card and every redraw of the grid.
	const forEachCard = (grid, callback) => {
		(grid?.items || []).forEach((item) => {
			if (typeof item.cancelRenaming === 'function')
			{
				callback(item);
			}
		});
	};

	// The grid takes every card out of the renaming at once, and the field of a card lives only
	// while it is being renamed.
	const leaveRenaming = (card) => card.runRename(card.cancelRenaming());

	BX.addCustomEvent(window, 'TileGrid.Grid:onItemDragStart', (dragDrop) => {
		forEachCard(dragDrop?.gridTile, (card) => card.actionsMenu?.popupWindow.close());
	});
	BX.addCustomEvent(window, 'BX.TileGrid.Grid:resetSelectAllItems', (grid) => {
		forEachCard(grid, leaveRenaming);
	});
	BX.addCustomEvent(window, 'BX.TileGrid.Grid:selectItem', (item, grid) => {
		forEachCard(grid, leaveRenaming);
	});
})();
