import {Tag, Event, Type, Reflection, Loc, ajax as Ajax} from 'main.core';
import {EventEmitter, type BaseEvent} from 'main.core.events';
import {PopupMenu, PopupMenuWindow, PopupWindow, PopupWindowButton} from 'main.popup';
import {FocusMonitor, FocusNavigator} from 'ui.a11y';

import {Manager} from 'salescenter.manager';

import 'marketplace';
import 'applayout';

const namespace = Reflection.namespace('BX.Salescenter');

const menusWithExpandedState = new WeakSet();
const tilesOfMenus = new WeakMap();

class ControlPanel
{
	static shopRoot = '/shop/settings/';
	static commonConnectionDependentTiles = [];
	static pageMenuTiles = [];
	static paymentSystemsTile;
	static userConsentTile;

	static init(options: {
		shopRoot: string,
	})
	{
		if(Type.isPlainObject(options))
		{
			this.constructor.shopRoot = options.shopRoot;
		}

		Event.ready(() =>
		{
			if (BX.SidePanel.Instance)
			{
				BX.SidePanel.Instance.bindAnchors(top.BX.clone({
					rules: [
						{
							condition: [
								this.constructor.shopRoot + "sale_delivery_service_edit/",
								this.constructor.shopRoot + "sale_pay_system_edit/"
							],
							handler: this.constructor.adjustSidePanelOpener
						},
						{
							condition: [
								"/shop/orders/details/(\\d+)/",
								"/shop/orders/payment/details/(\\d+)/",
								"/shop/orders/shipment/details/(\\d+)/"
							]
						},
						{
							condition: [
								"/crm/configs/sale/"
							]
						}
					]
				}));
			}

			var adminSidePanel = top.BX.adminSidePanel || BX.adminSidePanel;
			if (adminSidePanel)
			{
				if (!top.window["adminSidePanel"] || !BX.is_subclass_of(top.window["adminSidePanel"], adminSidePanel))
				{
					top.window["adminSidePanel"] = new adminSidePanel({
						publicMode: true
					});
				}
			}
		});

		EventEmitter.subscribe('SidePanel.Slider:onOpenStart', ControlPanel.onSliderOpenStart);
	}

	// An item of a tile menu opens a slider while the keyboard focus is on the item. The menu may be destroyed
	// before the slider closes, and then the slider returns the focus to nothing: it goes back to the tile instead.
	static onSliderOpenStart(event: BaseEvent)
	{
		const [sliderEvent] = event.getCompatData();
		const slider = sliderEvent?.getSlider?.();
		const menu = PopupMenu.getCurrentMenu();
		const tile = menu ? tilesOfMenus.get(menu) : null;
		if (!slider || !tile || !menu.getPopupWindow().getPopupContainer().contains(document.activeElement))
		{
			return;
		}

		slider.getFocusTrap?.()?.setRestoreFocus(() => tile.layout.innerContent);
	}

	static addCommonConnectionDependentTile(tile: BaseItem)
	{
		ControlPanel.commonConnectionDependentTiles.push(tile);
	}

	static addPageMenuTile(tile: BaseItem)
	{
		ControlPanel.pageMenuTiles.push(tile);
	}

	static adjustSidePanelOpener(event, link)
	{
		if (BX.SidePanel.Instance)
		{
			const isSidePanelParams = (link.url.indexOf("IFRAME=Y&IFRAME_TYPE=SIDE_SLIDER") >= 0);
			if (!isSidePanelParams || (isSidePanelParams && !BX.SidePanel.Instance.getTopSlider()))
			{
				event.preventDefault();
				link.url =	BX.util.add_url_param(link.url, {"publicSidePanel": "Y"});
				BX.SidePanel.Instance.open(link.url, {
					allowChangeHistory: false
				});
			}
		}
	}

	static connectShop(id: string)
	{
		Manager.startConnection({
			context: id,
		}).then(() =>
		{
			Manager.loadConfig().then((result) =>
			{
				if(result.isSiteExists)
				{
					Manager.showAfterConnectPopup();
					ControlPanel.commonConnectionDependentTiles.forEach((item) =>
					{
						item.data.active = true;
						item.dropMenu();
						item.rerender({ isInitiator: item.id === id });
					})
				}
			});
		});
	}

	static paymentSystemsTileClick()
	{
		if(ControlPanel.paymentSystemsTile)
		{
			ControlPanel.paymentSystemsTile.onClick();
		}
	}

	static closeMenu()
	{
		const menu = PopupMenu.getCurrentMenu();
		if(menu)
		{
			menu.destroy();
		}
	}

	static dropPageMenus()
	{
		ControlPanel.pageMenuTiles.forEach((item: BaseItem) =>
		{
			item.dropMenu();
		});
	}

	// The item «Настроить» of the menu of the tile: the slider returns the focus to the tile, redrawn or not.
	static openUserConsentSettings(url: string)
	{
		const tile = ControlPanel.userConsentTile;
		const menu = PopupMenu.getCurrentMenu();
		const focusInMenu = Boolean(menu && menu.getPopupWindow().getPopupContainer().contains(document.activeElement));
		ControlPanel.closeMenu();
		if (!tile)
		{
			Manager.openSlider(url).then(ControlPanel.reloadUserConsentTile);

			return;
		}

		tile.openTileSlider(url, null, focusInMenu || null).then(() => tile.reloadTile());
	}

	static reloadUserConsentTile()
	{
		if(ControlPanel.userConsentTile)
		{
			ControlPanel.userConsentTile.reloadTile();
		}
	}
}

class BaseItem extends BX.TileGrid.Item
{
	constructor(options)
	{
		super(options);

		this.title = options.title;
		this.image = options.image;
		this.data = options.data || {};

		if(this.isDependsOnConnection())
		{
			ControlPanel.addCommonConnectionDependentTile(this);
		}
		if(this.hasPagesMenu())
		{
			ControlPanel.addPageMenuTile(this);
		}
		if(this.id === 'payment-systems')
		{
			ControlPanel.paymentSystemsTile = this;
		}
		else if (this.id === 'userconsent')
		{
			ControlPanel.userConsentTile = this;
		}
	}

	isDependsOnConnection(): boolean
	{
		return (this.data.isDependsOnConnection === true);
	}

	hasPagesMenu(): boolean
	{
		return (this.data.hasPagesMenu === true);
	}

	getContent(): Element
	{
		const title = this.getTitle();
		this.layout.innerContent = Tag.render`<div class="salescenter-item salescenter-a11y-focusable ${this.getAdditionalContentClass()}" onclick="${this.onClick.bind(this)}" style="${this.getContentStyles()}">
			<div class="salescenter-item-content">
				${this.getImage()}
				${title}
				${(this.isActive() ? this.getStatus() : '')}
				${this.getLabel()}
			</div>
		</div>`;

		this.setButtonAttributes(this.layout.innerContent, title);
		Event.bind(this.layout.innerContent, 'keydown', this.onKeyDown.bind(this));

		return this.layout.innerContent;
	}

	setButtonAttributes(node: Element, title: Element)
	{
		node.setAttribute('role', 'button');
		node.setAttribute('tabindex', '0');

		const ariaLabel = this.getAriaLabel(title);
		if (ariaLabel !== '')
		{
			node.setAttribute('aria-label', ariaLabel);
		}

		if (this.opensMenu())
		{
			node.setAttribute('aria-haspopup', 'menu');
			node.setAttribute('aria-expanded', 'false');
		}
	}

	getAriaLabel(title: Element): string
	{
		const name = title.textContent.trim();
		if (this.id === 'recommendation' || name === '')
		{
			// Without a state the visible text stays the accessible name.
			return '';
		}

		const phrase = Loc.getMessage(
			this.isActive() ? 'SALESCENTER_A11Y_TILE_CONNECTED_ARIA' : 'SALESCENTER_A11Y_TILE_NOT_CONNECTED_ARIA',
		);

		return phrase.replace('#NAME#', () => name);
	}

	opensMenu(): boolean
	{
		return this.isActive();
	}

	onKeyDown(event: KeyboardEvent)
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
	}

	rerender({ isInitiator = false } = {})
	{
		const oldContent = this.layout.innerContent;
		if(!oldContent)
		{
			return;
		}
		const hadFocus = oldContent.contains(document.activeElement);
		const focusLost = FocusNavigator.isFocusLost();
		const contentNode = oldContent.parentNode;
		contentNode.removeChild(oldContent);
		contentNode.appendChild(this.getContent());

		if (hadFocus || (focusLost && isInitiator))
		{
			FocusNavigator.restoreFocus(this.layout.innerContent, { preventScroll: true });
		}
	}

	getAdditionalContentClass(): string
	{
		if(this.isActive())
		{
			return 'salescenter-item-selected';
		}

		return '';
	}

	isActive(): boolean
	{
		return (this.data.active === true);
	}

	getLoadMenuItemsAction(): ?string
	{
		return null;
	}

	onClick()
	{
		if(!this.isActive())
		{
			ControlPanel.connectShop(this.id);
		}
		else
		{
			let menu = this.getMenuItems();
			if(!menu)
			{
				this.reloadTile(true).then((response) =>
				{
					menu = this.getMenuItems();
					if(this.isActive() && menu)
					{
						this.showMenu();
					}
					else
					{
						this.onClick();
					}
				});
			}
			else
			{
				this.showMenu();
			}
		}
	}

	getContentStyles(): string
	{
		let styles = '';
		if(this.isActive() && this.data.activeColor && !this.isMarketplaceAll())
		{
			styles = 'background-color: ' + this.data.activeColor;
		}

		return styles;
	}

	getImage()
	{
		let path = '';
		let className = 'salescenter-item-image';
		if(this.image)
		{
			path = this.image;
		}
		if(this.isActive() && this.data.activeImage)
		{
			path = this.data.activeImage;
		}
		path = encodeURI(path);

		if (this.isMarketplaceAll()
			&& this.data.hasOwnProperty('hasOwnIcon')
			&& this.data.hasOwnIcon
		)
		{
			className = 'salescenter-marketplace-item-image';
		}

		return Tag.render`<div class="${className}" style="background-image:url(${path})"></div>`;
	}

	getStatus(): Element
	{
		return Tag.render`<div class="salescenter-item-status-selected"></div>`;
	}

	getLabel(): ?Element
	{
		if (this.needNewLabel())
		{
			let className = 'salescenter-item-label-new';
			let classNameText = 'salescenter-item-label-new-text';
			if (this.isActive() && this.data.hasOwnProperty('activeColor'))
			{
				className = 'salescenter-item-label-new-active';
				classNameText = 'salescenter-item-label-new-text-active';
			}

			return Tag.render`<div class="${className}"><div class="${classNameText}">${BX.message('SALESCENTER_CONTROL_PANEL_ITEM_LABEL_NEW')}</div></div>`;
		}

		return '';
	}

	getTitle(): Element
	{
		let className = this.isMarketplaceAll() ? 'salescenter-marketplace-item-title' : 'salescenter-item-title';
		return Tag.render`<div class="${className}">${this.title}</div>`;
	}

	getMenuItems(): ?Array
	{
		return this.data.menu;
	}

	hasMenu(): boolean
	{
		return Type.isArrayFilled(this.data.menu);
	}

	dropMenu(): BaseItem
	{
		delete this.data.menu;

		return this;
	}

	showMenu()
	{
		PopupMenu.show(this.id + '-menu', this.layout.container, this.getMenuItems(), {
			offsetLeft: 0,
			offsetTop: 0,
			closeByEsc: true,
			className: 'salescenter-panel-menu',
			ariaLabel: this.title,
			focusTrap: { initialFocus: 'container' },
		});

		const menu = PopupMenu.getCurrentMenu();
		if (menu)
		{
			tilesOfMenus.set(menu, this);
		}
		this.bindMenuExpandedState(menu);
	}

	bindMenuExpandedState(menu: ?PopupMenuWindow)
	{
		if (!menu || menusWithExpandedState.has(menu))
		{
			return;
		}
		menusWithExpandedState.add(menu);

		const popup = menu.getPopupWindow();
		popup.subscribe('onShow', () => this.setMenuExpanded(true));
		popup.subscribe('onClose', () => this.returnFocusAfterEarlyClose(popup));
		popup.subscribe('onClose', () => this.setMenuExpanded(false));
		// Menu items close the menu by destroying it, which does not emit onClose.
		popup.subscribe('onDestroy', () => this.setMenuExpanded(false));

		// The first onShow is emitted inside PopupMenu.show(), before the subscription.
		this.setMenuExpanded(popup.isShown());
	}

	// The focus trap of the menu is armed when the opening animation ends. A menu closed before that leaves
	// the keyboard focus on its hidden item, so the focus is returned to the tile here.
	returnFocusAfterEarlyClose(popup: PopupWindow)
	{
		const focusTrap = popup.getFocusTrap();
		if (
			!focusTrap
			|| focusTrap.isActive()
			|| FocusMonitor.Instance.getLastInputModality() !== 'keyboard'
		)
		{
			return;
		}

		const activeElement = FocusNavigator.getActiveElement();
		if (activeElement && popup.getPopupContainer().contains(activeElement) && this.layout.innerContent)
		{
			FocusNavigator.restoreFocus(this.layout.innerContent, { preventScroll: true });
		}
	}

	setMenuExpanded(isExpanded: boolean)
	{
		// The menu outlives a rerender of the tile, so the node is taken at the moment of the event.
		const node = this.layout.innerContent;
		if (node && node.hasAttribute('aria-expanded'))
		{
			node.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
		}
	}

	getUrl(): ?string
	{
		if(Type.isString(this.data.url))
		{
			return this.data.url;
		}

		return null;
	}

	getSliderOptions()
	{
		if (Type.isPlainObject(this.data.sliderOptions))
		{
			return this.data.sliderOptions;
		}

		return null;
	}

	// The tile is rerendered on onClose, before the slider returns the focus on onCloseComplete. The node the
	// trap remembered is gone by then, so the trap of a slider opened from the tile gets the live node instead.
	openTileSlider(url: string, options: ?Object = null, returnFocus: ?boolean = null): Promise
	{
		const sliderOptions = Type.isPlainObject(options) ? { ...options } : {};
		const tileHasFocus = Boolean(this.layout.innerContent && this.layout.innerContent.contains(document.activeElement));
		if (returnFocus ?? tileHasFocus)
		{
			const events = Type.isPlainObject(sliderOptions.events) ? sliderOptions.events : {};
			const onOpenStart = events.onOpenStart;
			sliderOptions.events = {
				...events,
				onOpenStart: (event) => {
					event.getSlider().getFocusTrap?.()?.setRestoreFocus(() => this.layout.innerContent);
					if (Type.isFunction(onOpenStart))
					{
						onOpenStart(event);
					}
				},
			};
		}

		return Manager.openSlider(url, sliderOptions);
	}

	reloadTile(isClick: boolean = false)
	{
		return new Promise((resolve) =>
		{
			if(Type.isString(this.data.reloadAction))
			{
				Ajax.runComponentAction(
					'bitrix:salescenter.control_panel',
					this.data.reloadAction,
					{
						analyticsLabel: isClick ? 'salescenterControlPanelReloadTile' : null,
						getParameters: isClick ? {
							tileId: this.id,
						} : null,
						mode: 'class',
						data: {
							id: this.id,
						}
					}
				).then((response) =>
				{
					if(!Type.isNil(response.data.active))
					{
						this.data.active = response.data.active;
					}
					if(!Type.isNil(response.data.menu))
					{
						this.data.menu = response.data.menu;
					}

					this.rerender({ isInitiator: true });
					resolve();
				});
			}
			else
			{
				resolve();
			}
		});
	}

	isMarketplaceAll()
	{
		return this.data.hasOwnProperty('itemSubType')
			&& this.data.itemSubType === 'marketplaceApp';
	}

	needNewLabel()
	{
		return this.data.hasOwnProperty('label')
			&& this.data.label === 'new';
	}

	openRestAppLayout(applicationId, appCode)
	{
		Ajax.runComponentAction(
			"bitrix:salescenter.control_panel",
			"getRestApp",
			{
				data: {
					code: appCode
				}
			}
		).then(function(response)
		{
			let app = response.data;
			if(app.TYPE === "A")
			{
				this.showRestApplication(appCode);
			}
			else
			{
				BX.rest.AppLayout.openApplication(applicationId);
			}
		}.bind(this)).catch(function(response)
		{
			this.restAppErrorPopup(" ", response.errors.pop().message);
		}.bind(this));
	}

	showRestApplication(appCode)
	{
		let applicationUrlTemplate = "/marketplace/detail/#app#/";
		let url = applicationUrlTemplate.replace("#app#", encodeURIComponent(appCode));
		this.openTileSlider(url).then(this.reloadTile.bind(this));
	}

	restAppErrorPopup(title, text)
	{
		BX.UI.Dialogs.MessageBox.alert(
			text,
			title,
			(messageBox) => messageBox.close(),
			BX.Loc.getMessage('SALESCENTER_CONTROL_PANEL_POPUP_CLOSE'),
		);
	}
}

class PaymentItem extends BaseItem
{
	dropMenu(): BaseItem
	{
		return this;
	}

	opensMenu(): boolean
	{
		if (this.isMarketplaceAll() || this.opensSlider() || this.isRecommendTile())
		{
			return false;
		}

		return super.opensMenu();
	}

	onClick()
	{
		if (this.isMarketplaceAll())
		{
			if (this.data.active)
			{
				this.openRestAppLayout(this.data.appId, this.data.code);
			}
			else
			{
				this.showRestApplication(this.data.code);
			}
		}
		else if (this.opensSlider())
		{
			const url = this.getUrl();
			const options = this.getSliderOptions();
			if(url)
			{
				this.openTileSlider(url, options).then(this.reloadTile.bind(this));
			}
		}
		else if (this.isRecommendTile())
		{
			Manager.openFeedbackPayOrderForm();
		}
		else
		{
			super.onClick();
		}
	}

	opensSlider(): boolean
	{
		const tileHasSlider =
			this.isCrmStoreTile()
			|| this.isCrmWithEshopTile()
			|| this.isCrmFormTile()
			|| this.isTerminalTile()
		;
		const tileHasUrl = this.getUrl();
		const tileHasMenu = this.hasMenu();

		return tileHasSlider && tileHasUrl && !tileHasMenu;
	}

	isRecommendTile()
	{
		return this.id === 'recommendation';
	}

	isCrmStoreTile()
	{
		return this.id === 'crmstore';
	}

	isCrmWithEshopTile()
	{
		return this.id === 'crm-with-eshop';
	}

	isCrmFormTile()
	{
		return this.id && this.id === 'crmform';
	}

	isTerminalTile()
	{
		return this.id && this.id === 'terminal';
	}
}

class PaymentSystemItem extends BaseItem
{
	opensMenu(): boolean
	{
		if (this.isDependsOnConnection())
		{
			return super.opensMenu();
		}

		if (this.id === 'userconsent')
		{
			return this.isActive();
		}

		return false;
	}

	onClick()
	{
		if(this.isDependsOnConnection())
		{
			super.onClick();
		}
		else if(this.id === 'userconsent')
		{
			if(!this.isActive())
			{
				const url = this.getUrl();
				if(url)
				{
					this.openTileSlider(url).then(this.reloadTile.bind(this));
				}
			}
			else
			{
				this.showMenu();
			}
		}
		else
		{
			const url = this.getUrl();
			if(url)
			{
				this.openTileSlider(url).then(this.reloadTile.bind(this));
			}
		}
	}
}

namespace.ControlPanel = ControlPanel;
namespace.PaymentItem = PaymentItem;
namespace.PaymentSystemItem = PaymentSystemItem;
