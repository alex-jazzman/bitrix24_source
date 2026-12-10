;(function (window)
{
	BX.namespace('BX.Sender');
	if (BX.Sender.TileGrid)
	{
		return;
	}

	var Helper = BX.Sender.Helper;

	function Grid(options)
	{
		this.rows = Object.create(null);
		this.items = Object.create(null);
		this.buttons = [];
		this.container = options.container;
		this.tpls = options.templates;
		this.type = options.type;
		this.mess = options.mess;

		if (!this.tpls)
		{
			throw new Error('Templates parameter `templates` is not set.');
		}
		this.loadData(options);
	}
	Grid.prototype = {

		events: {
			itemClick: 'item-click',
			itemButtonClick: 'item-button-click'
		},
		getRow: function (rowId)
		{
			return this.rows[rowId] ? this.rows[rowId] : null;
		},

		getItem: function (itemId)
		{
			return this.items[itemId] ? this.items[itemId] : null;
		},

		draw: function ()
		{
			var docFragment = document.createDocumentFragment();

			for (var id in this.rows)
			{
				docFragment.appendChild(this.rows[id].render());
			}

			this.container.classList.add('sender-tpl-' + this.type);
			this.container.appendChild(docFragment);
		},

		getItemInRow: function ()
		{
			return Math.round(this.container.offsetWidth / 320);
		},

		// the selector is built inside a hidden container when an existing letter or template is
		// edited, so the row may have no measurable width: one item per row keeps the whole row
		// from being hidden, while the tile width falls back to the stylesheet (getItemWidthStyle)
		getVisibleItemLimit: function ()
		{
			return Math.max(1, this.getItemInRow()) * 3;
		},

		addRow: function(options)
		{
			options = options || {};

			if (this.getRow(options.id) !== null)
			{
				return;
			}

			options.tpl = this.tpls.row;
			options.manager = this;
			this.rows[options.id] = new GridRow(options);
		},

		addItem: function (options)
		{
			options = options || {};

			if (this.getItem(options.id) !== null)
			{
				return;
			}

			var row = this.getRow(options.rowId);
			if(row)
			{
				if (!options.buttons)
				{
					options.buttons = this.buttons;
				}
				options.tpl = this.tpls.item;
				options.tplButton = this.tpls.button;
				options.manager = this;
				var item = new GridItem(options);
				this.items[options.id] = item;
				row.addItem(item);
			}
		},

		loadData: function(json)
		{
			if (json.buttons)
			{
				this.buttons = json.buttons;
			}

			json.rows.forEach(function(row)
			{
				this.addRow(row)
			}, this);

			json.items.forEach(function(item)
			{
				this.addItem(item)
			}, this)
		}
	};

	function GridRow(options)
	{
		this.manager = options.manager;
		this.id = options.id;
		this.name = options.name;
		this.items = [];
		this.tpl = options.tpl;
		this.showMoreButton = null;
		this.moreOnServer = options.hasMore === true;
		this.isExpanded = false;
		this.isLoading = false;
		this.renderedItemLimit = null;
		this.layout = {
			container: null,
			items: null,
			name: null
		}
	}

	GridRow.prototype =
	{
		addItem: function (item)
		{
			item.rowId = this.id;

			this.items.push(item);

			if (this.layout.container)
			{
				this.render();
			}
		},

		createLayout: function ()
		{
			this.layout.container = Helper.getTemplatedNode(this.tpl, {'name': this.name});
			this.layout.name = Helper.getNode('row-name', this.layout.container);
			this.layout.items = Helper.getNode('row-items', this.layout.container);

			return this.layout.container;
		},

		// items are hidden by a class assigned at render(), and the row is not re-rendered on resize,
		// so the limit of the last render is the only one that matches the DOM
		getVisibleItemLimit: function ()
		{
			return this.renderedItemLimit === null ? this.manager.getVisibleItemLimit() : this.renderedItemLimit;
		},

		hasHiddenItems: function ()
		{
			return !this.isExpanded && this.items.length > this.getVisibleItemLimit();
		},

		// only USER row is paged, and whether anything is left there is answered by the page of the
		// row (`hasMore`), not by a count of an item
		hasItemsToLoad: function ()
		{
			if (this.id !== 'USER' || !this.moreOnServer)
			{
				return false;
			}

			var lastItem = this.items[this.items.length - 1];

			return !!(lastItem && lastItem.data && lastItem.data.templateId);
		},

		getShowMoreButton: function ()
		{
			var buttonClassName = 'sender-tpl-item-show-more-button'
				+ ' webform-small-button webform-small-button-transparent';

			this.showMoreButton = BX.create('div', {
				attrs: {
					className: 'sender-tpl-item-show-more',
					'data-testid': 'sender-template-selector-show-more-container'
				},
				children: [
					BX.create('div', {
						attrs: {
							className: buttonClassName,
							'data-testid': 'sender-template-selector-show-more'
						},
						events: {
							click: function() {
								// expanding is also the fallback when there is nothing left on the server:
								// the button must never turn into a click that does nothing
								if (this.hasHiddenItems() || !this.hasItemsToLoad())
								{
									return this.showAllItems();
								}

								return this.loadMore();
							}.bind(this),
						},
						html: this.manager.mess.showMore
					})
				]
			});

			return this.showMoreButton;
		},

		showAllItems: function()
		{
			this.isExpanded = true;
			this.layout.container.classList.add('sender-tpl-items-show-all');
			if (this.showMoreButton && !this.hasItemsToLoad())
			{
				this.showMoreButton.classList.add('sender-tpl-item-show-hide');
			}
		},

		loadMore: function()
		{
			if (this.isLoading || !this.hasItemsToLoad())
			{
				return;
			}

			this.isLoading = true;
			BX.ajax.runComponentAction('bitrix:sender.template.selector', 'load', {
				mode: 'class',
				data: {
					lastId: this.items[this.items.length - 1].data.templateId,
					templateType: 'USER',
					messageCode: this.manager.type,
				},
			}).then((response) => {
				// BX.Promise has no finally(), so the flag is released in both handlers
				this.isLoading = false;
				this.takeLoadedPage(response.data || {});
			}).catch((response) => {
				this.isLoading = false;
				this.showLoadMoreError();
				console.error('Sender template selector: could not load more templates.', response);
			});
		},

		/**
		 * A failure of the drawing is not a failure of the request and must not be reported as one,
		 * so it is kept out of the catch of the request.
		 */
		takeLoadedPage: function (data)
		{
			var items = data.items || [];

			items.forEach((item) => {
				item.manager = this.manager;
				item.buttons = [];
				item.tpl = this.manager.tpls.item;
				item.tplButton = this.manager.tpls.button;
				this.items.push(new GridItem(item));
			});

			this.moreOnServer = data.hasMore === true;

			try
			{
				this.redraw();
				this.showAllItems();
			}
			catch (error)
			{
				console.error('Sender template selector: could not draw the loaded templates.', error);
			}
		},

		showLoadMoreError: function ()
		{
			var text = this.manager.mess.showMoreError;
			if (!text)
			{
				return;
			}

			// notifications are needed only when the loading fails, so the extension is asked for
			// here and not on every draw of the selector
			BX.Runtime.loadExtension('ui.notification')
				.then(() => {
					BX.UI.Notification.Center.notify({
						content: BX.util.htmlspecialchars(text),
						autoHideDelay: 5000,
					});
				})
				.catch((e) => {
					console.error('Sender template selector: could not load the notification extension.', e);
				});
		},

		// the redrawn row takes the place of the previous one, so the order of the sections survives
		// the loading
		redraw: function ()
		{
			var previousContainer = this.layout.container;
			this.layout.container = null;
			var container = this.render();

			if (previousContainer && previousContainer.parentElement)
			{
				previousContainer.parentElement.replaceChild(container, previousContainer);
			}
			else
			{
				this.manager.container.appendChild(container);
			}
		},

		render: function ()
		{
			if (this.layout.container === null)
			{
				this.createLayout();
			}

			this.renderedItemLimit = this.manager.getVisibleItemLimit();

			for (var i = 0; i < this.items.length; i++)
			{
				var item = this.items[i];
				this.layout.items.appendChild(item.render(i, this.renderedItemLimit));
			}

			this.showMoreButton = null;
			if (this.hasHiddenItems() || this.hasItemsToLoad())
			{
				this.layout.items.appendChild(this.getShowMoreButton());
			}

			return this.layout.container;
		}
	};

	function GridItem(options)
	{
		this.manager = options.manager;
		this.id = options.id;
		this.name = options.name || '';
		this.data = options.data || {};
		this.rowId = options.rowId;
		this.description = options.description || '';
		this.type = options.type || '';
		this.image = options.image;
		this.image2x = options.image2x;
		this.buttons = options.buttons;
		this.tpl = options.tpl;
		this.tplButton = options.tplButton;
		this.hot = options.hot;
		this.hint = options.hint;
		this.layout = {
			container: null,
			title: null,
			image: null,
			description: null,
			buttons: null
		}
	}

	GridItem.prototype = {

		// no measurable container width means no honest per-row count: the tile keeps the width of
		// the stylesheet instead of a made-up one, because the grid is not redrawn when the hidden
		// container is finally shown
		getItemWidthStyle: function ()
		{
			var itemsInRow = this.manager.getItemInRow();

			return itemsInRow > 0 ? 'width: ' + (100 / itemsInRow) + '%' : '';
		},

		getImageStyle: function ()
		{
			if (!this.image)
			{
				return '';
			}

			var backgroundImage = 'background-image: url(' + this.image + ')';
			if (this.image2x)
			{
				var imageSet = 'image-set(url(' + this.image + ') 1x, url(' + this.image2x + ') 2x)';
				backgroundImage += '; background-image: -webkit-' + imageSet;
				backgroundImage += '; background-image: ' + imageSet;
			}

			return backgroundImage + '; background-size: cover;';
		},

		clipDescription: function ()
		{
			if (this.hot )
			{
				return this.description.substr(0, 40) + '...';
			}
			return this.description.substr(0, 55) + '...';

		},

		initButton: function (button)
		{
			var node = Helper.getTemplatedNode(this.tplButton, button);
			this.layout.buttons.appendChild(node);
			BX.bind(node, 'click', this.onButtonClick.bind(this, button));
		},

		onButtonClick: function (button)
		{
			BX.onCustomEvent(this.manager, this.manager.events.itemButtonClick, [this, button]);
			if (button.handler)
			{
				button.handler.apply(this.manager, [this, button]);
			}
		},

		onClick: function ()
		{
			BX.onCustomEvent(this.manager, this.manager.events.itemClick, [this]);
		},

		render: function (num, visibleItemLimit)
		{
			this.layout.container = Helper.getTemplatedNode(
				this.tpl,
				{
					'name': this.name,
					'style': this.getItemWidthStyle(),
					'image-style': this.getImageStyle(),
					'desc': this.clipDescription()
				}
			);

			this.layout.content = Helper.getNode('item-content', this.layout.container);
			this.layout.title = Helper.getNode('item-title', this.layout.container);
			this.layout.image = Helper.getNode('item-image', this.layout.container);
			this.layout.description = Helper.getNode('item-desc', this.layout.container);

			this.hot ? this.layout.description.classList.add('sender-tpl-item-description-hot') : null;
			this.description === '' ? this.layout.container.classList.add('sender-tpl-content-without-description') : null;

			if (this.hint)
			{
				var hintNode = document.createElement('span');
				hintNode.setAttribute('data-hint', this.hint);
				hintNode.setAttribute('data-hint-html','');
				BX.UI.Hint.initNode(hintNode)

				this.layout.title.appendChild(hintNode);
			}

			if (num >= (visibleItemLimit || this.manager.getVisibleItemLimit()))
			{
				this.layout.container.classList.add('sender-tpl-item-hidden')
			}

			if (this.buttons)
			{
				this.layout.buttons = Helper.getNode('item-buttons', this.layout.container);
				this.buttons.forEach(this.initButton, this);
			}

			BX.bind(this.layout.content, 'click', this.onClick.bind(this));


			return this.layout.container;
		}
	};


	BX.Sender.TileGrid = Grid;

})(window);
