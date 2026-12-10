;(function () {
	'use strict';

	BX.namespace('BX.SaleCenterCashbox');

	BX.SaleCenterCashbox = {
		init: function(config)
		{
			this.cashboxParams = config.cashboxParams;

			var cashbox = new BX.TileGrid.Grid(this.cashboxParams);
			cashbox.draw();
		},
	};

	/**
	 *
	 * @param options
	 * @extends {BX.TileGrid.Item}
	 * @constructor
	 */
	BX.SaleCenterCashbox.TileGrid = function(options)
	{
		BX.TileGrid.Item.apply(this, arguments);

		this.title = options.title;
		this.image = options.image;
		this.itemSelected = options.itemSelected;
		this.itemSelectedColor = options.itemSelectedColor;
		this.itemSelectedImage = options.itemSelectedImage;
		this.layout = {
			container: null,
			image: null,
			title: null,
			clipTitle: null,
			company: null,
			controls: null,
			buttonAction: null,
			price: null
		};
		this.cashboxId = options.id;
		this.data = options.data || {};
	};

	BX.SaleCenterCashbox.TileGrid.prototype =
	{
		__proto__: BX.TileGrid.Item.prototype,
		constructor: BX.TileGrid.Item,

		getContent: function()
		{
			if (this.data.type === 'counter')
			{
				return this.getItemCounter();
			}

			if(!this.layout.wrapper)
			{
				this.layout.wrapper = BX.create('div', {
					props: {
						className: 'salescenter-cashbox-item salescenter-a11y-focusable'
					},
					attrs: this.getButtonAttributes(),
					children: [
						BX.create('div', {
							props: {
								className: 'salescenter-cashbox-item-content'
							},
							children: [
								this.getImage(),
								this.getTitle(),
								this.getStatus(),
								this.getLabel(),
							],
						})
					],
					events: {
						click: function()
						{
							this.onClick();
						}.bind(this),
						keydown: this.onKeyDown.bind(this),
					}
				});
			}

			this.itemSelected ? this.setSelected() : null;

			return this.layout.wrapper;
		},

		getButtonAttributes: function()
		{
			const attributes = {
				role: 'button',
				tabindex: '0',
			};

			const ariaLabel = this.getAriaLabel();
			if (ariaLabel !== '')
			{
				attributes['aria-label'] = ariaLabel;
			}

			if (this.hasItemMenu())
			{
				attributes['aria-haspopup'] = 'menu';
				attributes['aria-expanded'] = 'false';
			}

			return attributes;
		},

		hasItemMenu: function()
		{
			return (
				this.data.type === 'cashbox'
				&& !(this.data.paySystem && this.data.menuItems.length === 1)
				&& (this.itemSelected || this.data.showMenu)
			);
		},

		setItemMenuExpanded: function(isExpanded)
		{
			if (this.layout.wrapper && this.hasItemMenu())
			{
				this.layout.wrapper.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
			}
		},

		restoreItemMenuFocus: function(popupWindow)
		{
			const wrapper = this.layout.wrapper;
			if (!wrapper || !document.body.contains(wrapper))
			{
				return;
			}

			const active = document.activeElement;
			const popupContainer = popupWindow.getPopupContainer();
			if (!active || active === document.body || (popupContainer && popupContainer.contains(active)))
			{
				wrapper.focus();
			}
		},

		getAriaLabel: function()
		{
			if (this.data.type !== 'cashbox' || !BX.Type.isStringFilled(this.title))
			{
				// Without a state the visible text stays the accessible name.
				return '';
			}

			const phrase = BX.Loc.getMessage(
				this.itemSelected ? 'SCP_SALESCENTER_TILE_CONNECTED_ARIA' : 'SCP_SALESCENTER_TILE_NOT_CONNECTED_ARIA',
			);

			return phrase.replace('#NAME#', () => this.title);
		},

		updateItemMenuAttributes: function()
		{
			if (!this.layout.wrapper)
			{
				return;
			}

			if (this.hasItemMenu())
			{
				this.layout.wrapper.setAttribute('aria-haspopup', 'menu');
				this.layout.wrapper.setAttribute('aria-expanded', 'false');
			}
			else
			{
				this.layout.wrapper.removeAttribute('aria-haspopup');
				this.layout.wrapper.removeAttribute('aria-expanded');
			}
		},

		updateAriaLabel: function()
		{
			const ariaLabel = this.getAriaLabel();
			if (!this.layout.wrapper || ariaLabel === '')
			{
				return;
			}

			this.layout.wrapper.setAttribute('aria-label', ariaLabel);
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

		getItemCounter: function()
		{
			return BX.create(
				'div',
				{
					props: {
						className: 'salescenter-cashbox-item salescenter-cashbox-integration-marketplace-tile-item salescenter-cashbox-integration-marketplace-tile-counter salescenter-a11y-focusable',
					},
					attrs: this.getButtonAttributes(),
					children: [
						BX.create('div', {
							props: {
								className: 'salescenter-cashbox-integration-marketplace-tile-counter-head',
							},
							children: [
								BX.create('div', {
									props: {
										className: 'salescenter-cashbox-integration-marketplace-tile-counter-name',
									},
									text: this.title,
								}),
								BX.create('div', {
									props: {
										className: 'salescenter-cashbox-integration-marketplace-tile-counter-value',
									},
									text: this.data.count,
								}),
							],
						}),
						BX.create('div', {
							props: {
								className: 'salescenter-cashbox-integration-marketplace-tile-counter-link-box',
							},
							children: [
								BX.create('div', {
									props: {
										className: 'salescenter-cashbox-integration-marketplace-tile-counter-link',
									},
									text: this.data.description,
								}),
							],
						}),
					],
					events: {
						click: function()
						{
							this.onClick();
						}.bind(this),
						keydown: this.onKeyDown.bind(this),
					},
				},
			);
		},

		getImage: function()
		{
			if(!this.layout.image)
			{
				this.layout.image = BX.create('div', {
					props: {
						className: 'salescenter-cashbox-item-image'
					},
					style: {
						backgroundImage: this.image ? 'url(' + this.image + ')' : null
					}
				});
				this.setBackgroundImage(this.image);
			}

			return this.layout.image;
		},

		setBackgroundImage: function(image)
		{
			if (!image)
			{
				return;
			}

			var encodedImage = encodeURI(image);
			var encodedImage2x = encodedImage.replace(/\.webp$/i, '-2x.webp');

			this.layout.image.style.backgroundImage = 'url("' + encodedImage + '")';
			if (encodedImage2x !== encodedImage)
			{
				this.layout.image.style.backgroundImage =
					'-webkit-image-set(url("' + encodedImage + '") 1x, url("' + encodedImage2x + '") 2x)'
				;
				this.layout.image.style.backgroundImage =
					'image-set(url("' + encodedImage + '") 1x, url("' + encodedImage2x + '") 2x)'
				;
			}
		},

		getStatus: function()
		{
			if(!this.itemSelected)
				return;

			this.layout.itemSelected = BX.create('div', {
				props: {
					className: 'salescenter-cashbox-item-status-selected'
				}
			});

			return this.layout.itemSelected;
		},

		getLabel: function()
		{
			if (!this.data.recommendation)
				return;

			this.layout.itemLabel = BX.create('div', {
				props: {
					className: 'salescenter-item-label'
				},
				children: [
					BX.create('div', {
						props: {
							className: 'salescenter-item-label-text'
						},
						text: BX.message('SALESCENTER_CONTROL_PANEL_ITEM_LABEL_RECOMMENDATION')
					})
				]
			});

			return this.layout.itemLabel;
		},

		setSelected: function()
		{
			if(!this.itemSelected)
				return;

			BX.addClass(this.layout.wrapper, 'salescenter-cashbox-item-selected');

			if(this.itemSelectedImage)
			{
				this.setBackgroundImage(this.itemSelectedImage);
			}

			if(this.itemSelectedColor)
			{
				this.layout.wrapper.style.backgroundColor = this.itemSelectedColor;
			}

			this.layout.itemSelected = BX.create('div', {
				props: {
					className: 'salescenter-cashbox-item-status-selected'
				}
			});

			this.layout.wrapper.appendChild(this.layout.itemSelected);
		},

		setUnselected: function()
		{
			if(this.itemSelected)
			{
				return;
			}

			BX.removeClass(this.layout.wrapper, 'salescenter-cashbox-item-selected');

			if(this.image)
			{
				this.setBackgroundImage(this.image);
			}

			this.layout.wrapper.style.backgroundColor = '';

			var itemSelected = this.layout.wrapper.querySelector('.salescenter-cashbox-item-status-selected');
			if(itemSelected)
			{
				itemSelected.parentNode.removeChild(itemSelected);
			}
		},

		getTitle: function()
		{
			if(!this.layout.title)
			{
				this.layout.title = BX.create('div', {
					props: {
						className: 'salescenter-cashbox-item-title'
					},
					text: this.title
				});
			}

			return this.layout.title;
		},

		onClick: function()
		{
			if (this.data.type === 'cashbox')
			{
				var sliderOptions = {
					allowChangeHistory: false,
					width: 1050,
					events: {
						onCloseComplete: function (e)
						{
							this.reloadCashboxItem(this.data.handler, this.cashboxId);
						}.bind(this),
					}
				};

				if (
					this.data.hasOwnProperty('paySystem')
					&& this.data.paySystem
					&& this.data.menuItems.length === 1
				)
				{
					BX.SidePanel.Instance.open(this.data.menuItems[0].LINK, sliderOptions);
				}
				else if(!this.itemSelected && !this.data.showMenu)
				{
					BX.SidePanel.Instance.open(this.data.connectPath, sliderOptions);
				}
				else
				{
					this.showItemMenu(this, {
						sliderOptions: sliderOptions
					});
				}
			}
			else if (this.data.type === 'counter')
			{
				BX.SidePanel.Instance.open(this.data.connectPath);
			}
			else if (this.data.type === 'recommend')
			{
				BX.Salescenter.Manager.openFeedbackFormParams(null, this.data.feedbackConfig);
			}
		},

		showItemMenu: function (item, options)
		{
			var menu = [],
				menuItemIndex,
				itemNode = item.layout.container,
				menuitemId = 'salescenter-item-menu-' + BX.util.getRandomString();

			item.sliderOptions = {};
			if (options.sliderOptions)
			{
				item.sliderOptions = options.sliderOptions;
			}

			for (menuItemIndex in item.data.menuItems)
			{
				if (item.data.menuItems.hasOwnProperty(menuItemIndex))
				{
					if (item.data.menuItems[menuItemIndex].DELIMITER)
					{
						menu.push({
							delimiter: true
						});
					}
					else
					{
						menu.push({
							text: item.data.menuItems[menuItemIndex].NAME,
							link: item.data.menuItems[menuItemIndex].LINK,
							onclick: function(e, tile)
							{
								item.moreTabsMenu.close();
								BX.SidePanel.Instance.open(tile.options.link, item.sliderOptions);
							}
						});
					}

				}
			}

			item.moreTabsMenu = BX.PopupMenu.create(
				menuitemId,
				itemNode,
				menu,
				{
					autoHide: true,
					offsetLeft: 0,
					offsetTop: 0,
					closeByEsc: true,
					events: {
						onPopupShow: function()
						{
							item.setItemMenuExpanded(true);
						},
						onPopupClose : function()
						{
							item.setItemMenuExpanded(false);
							item.restoreItemMenuFocus(item.moreTabsMenu.popupWindow);
							item.moreTabsMenu.popupWindow.destroy();
							BX.PopupMenu.destroy(menuitemId);
						},
						onPopupDestroy: function ()
						{
							item.moreTabsMenu = null;
						}
					}
				}
			);
			item.moreTabsMenu.popupWindow.show();
		},

		reloadCashboxItem: function(handler, cashboxId)
		{
			var self = this;
			BX.ajax.runComponentAction(
				'bitrix:salescenter.cashbox.panel',
				'reloadCashboxItem',
				{
					mode: 'class',
					data: {
						handler: handler,
						cashboxId: cashboxId,
					}
				}
			).then(function(response)
			{
				self.itemSelected = response.data.itemSelected;
				if (self.itemSelected)
				{
					self.setSelected();
				}
				else
				{
					self.setUnselected();
				}
				self.updateAriaLabel();

				self.data.menuItems = response.data.menuItems;
				self.data.showMenu = response.data.showMenu;
				self.updateItemMenuAttributes();
			});
		},
	};

})();
