;(function () {
	'use strict';

	BX.namespace('BX.Salescenter.CrmFormPanel');

	BX.Salescenter.CrmFormPanel = {
		grid: null,
		signedParameters: null,

		init: function(config)
		{
			this.gridParams = config.gridParams;
			this.signedParameters = config.signedParameters;

			this.grid = new BX.TileGrid.Grid(this.gridParams);
			this.grid.draw();
		},

		closeContextMenus: function()
		{
			this.grid.items.map(function(item)
			{
				if (item.contextMenu)
				{
					item.contextMenu.close();
				}
			});
		}
	};

	/**
	 *
	 * @param options
	 * @extends {BX.TileGrid.Item}
	 * @constructor
	 */
	BX.Salescenter.CrmFormPanel.TileGrid = function(options)
	{
		BX.TileGrid.Item.apply(this, arguments);

		this.title = options.title;
		this.titleColor = options.titleColor;
		this.image = options.image;
		this.itemSelected = options.itemSelected;
		this.itemSelectedColor = options.itemSelectedColor;
		this.itemSelectedImage = options.itemSelectedImage;
		this.outerImage = options.outerImage || false;
		this.layout = {
			wrapper: null,
			image: null,
			title: null,
		};
		this.data = options.data || {};
		this.contextMenu = null;
	};

	BX.Salescenter.CrmFormPanel.TileGrid.prototype =
	{
		__proto__: BX.TileGrid.Item.prototype,
		constructor: BX.TileGrid.Item,

		getContent: function()
		{
			if(!this.layout.wrapper)
			{
				this.layout.wrapper = BX.create('div', {
					props: {
						className: 'salescenter-crmform-panel-item salescenter-a11y-focusable'
					},
					attrs: this.getButtonAttributes(),
					children: [
						BX.create('div', {
							props: {
								className: 'salescenter-crmform-panel-item-content'
							},
							children: [
								this.getImage(),
								this.getTitle(),
								this.getStatus(),
							],
						})
					],
					events: {
						click: function()
						{
							this.onClick();
						}.bind(this),
						keydown: this.onKeyDown.bind(this)
					}
				});
			}

			if (this.itemSelected)
			{
				this.setSelected();
			}

			return this.layout.wrapper;
		},

		getButtonAttributes: function()
		{
			var attributes = {
				role: 'button',
				tabindex: '0',
				'aria-label': this.getAriaLabel()
			};

			if (this.hasItemMenu())
			{
				attributes['aria-haspopup'] = 'menu';
				attributes['aria-expanded'] = 'false';
			}

			return attributes;
		},

		getAriaLabel: function()
		{
			var phrase = BX.message(
				this.itemSelected
					? 'SALESCENTER_CRM_FORM_PANEL_TILE_HAS_FORMS_ARIA'
					: 'SALESCENTER_CRM_FORM_PANEL_TILE_NO_FORMS_ARIA'
			);
			var title = this.title;

			return phrase.replace('#NAME#', function()
			{
				return title;
			});
		},

		hasItemMenu: function()
		{
			return BX.Type.isArrayFilled(this.data.menu);
		},

		setItemMenuExpanded: function(isExpanded)
		{
			this.layout.wrapper.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
		},

		// The focus trap of the menu is armed when the opening animation ends. A menu closed before that leaves
		// the keyboard focus on its hidden item, so the focus is returned to the tile here.
		returnFocusAfterEarlyClose: function(popupWindow)
		{
			var Accessibility = BX.UI.Accessibility;
			var focusTrap = popupWindow.getFocusTrap();
			if (
				!focusTrap
				|| focusTrap.isActive()
				|| Accessibility.FocusMonitor.Instance.getLastInputModality() !== 'keyboard'
			)
			{
				return;
			}

			var activeElement = Accessibility.FocusNavigator.getActiveElement();
			if (activeElement && popupWindow.getPopupContainer().contains(activeElement))
			{
				Accessibility.FocusNavigator.restoreFocus(this.layout.wrapper, { preventScroll: true });
			}
		},

		onKeyDown: function(event)
		{
			if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' '))
			{
				return;
			}

			event.preventDefault();
			if (!event.repeat)
			{
				this.onClick();
			}
		},

		getImage: function()
		{
			if(!this.layout.image)
			{
				var logo = BX.create('div', {
					props: {
						className: 'salescenter-crmform-panel-item-image'
					},
					style: {
						backgroundImage: this.image ? 'url(\'' + this.image + '\')' : null
					}
				});

				this.layout.image = logo;
			}

			return this.layout.image;
		},

		getStatus: function()
		{
			if(!this.itemSelected)
				return;

			this.layout.itemSelected = BX.create('div', {
				props: {
					className: 'salescenter-crmform-panel-item-status-selected'
				}
			});

			return this.layout.itemSelected;
		},

		setSelected: function()
		{
			BX.addClass(this.layout.wrapper, 'salescenter-crmform-panel-item-selected');

			if(this.itemSelectedImage)
			{
				this.layout.image.style.backgroundImage = 'url(' + this.itemSelectedImage + ')';
			}

			if(this.itemSelectedColor)
			{
				this.layout.wrapper.style.backgroundColor = this.itemSelectedColor;
			}
		},

		getTitle: function()
		{
			if(!this.layout.title)
			{
				this.layout.title = BX.create('div', {
					props: {
						className: 'salescenter-crmform-panel-item-title'
					},
					text: this.title
				});

				if(this.itemSelected)
				{
					this.layout.title.style.color = '#fff';
				}
			}

			return this.layout.title;
		},

		onClick: function()
		{
			if (this.data.menu)
			{
				if (!this.contextMenu)
				{
					var opensInNewTab = this.data.menu.map(function(item)
					{
						if (item.link)
						{
							item.onclick = function (event, item)
							{
								item.getMenuWindow().close();
								window.open(item.link, '_blank');
							};
						}

						return item;
					});

					this.contextMenu = new BX.PopupMenuWindow({
						bindElement: this.layout.wrapper,
						items: opensInNewTab,
						offsetTop: 3,
						ariaLabel: this.title,
						focusTrap: { initialFocus: 'container' }
					});

					var popupWindow = this.contextMenu.getPopupWindow();
					popupWindow.subscribe('onShow', this.setItemMenuExpanded.bind(this, true));
					popupWindow.subscribe('onClose', this.returnFocusAfterEarlyClose.bind(this, popupWindow));
					popupWindow.subscribe('onClose', this.setItemMenuExpanded.bind(this, false));
				}

				this.contextMenu.show();
			}
		},
	};
})();
