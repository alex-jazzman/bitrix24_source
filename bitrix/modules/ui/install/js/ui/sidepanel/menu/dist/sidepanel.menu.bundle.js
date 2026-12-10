/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_fonts_opensans, main_core_events, main_popup) {
	'use strict';

	class Item extends main_core_events.EventEmitter {
		#id;
		#label;
		#active;
		#notice;
		#onclick;
		#collection;
		#node = null;
		#actions;
		#moduleId;
		actionsMenu = null;
		constructor(options) {
			super(options);
			this.setEventNamespace('ui:sidepanel:menu:item');
			this.#collection = new Collection();
			this.setLabel(options.label).setActive(options.active).setNotice(options.notice).setId(options.id).setItems(options.items).setClickHandler(options.onclick).setActions(options.actions).setModuleId(options.moduleId);
			this.#collection.subscribe('sync:active', () => this.emit('sync:active'));
			this.#collection.subscribe('click', event => this.emit('click', event));
		}
		setLabel(label = '') {
			if (this.#label === label) {
				return this;
			}
			this.#label = label;
			this.#emitChange();
			return this;
		}
		setId(id) {
			if (this.#id === id) {
				return this;
			}
			this.#id = id;
			this.#emitChange();
			return this;
		}
		setActive(mode = true) {
			const active = Boolean(mode);
			if (this.#active === active) {
				return this;
			}
			this.#active = active;
			this.#emitChange({
				active: this.#active
			}, 'active');
			return this;
		}
		setNotice(mode = false) {
			this.#notice = Boolean(mode);
			this.#emitChange();
			return this;
		}
		setClickHandler(handler) {
			this.#onclick = handler;
			return this;
		}
		setModuleId(moduleId) {
			this.#moduleId = moduleId;
			return this;
		}
		setActions(actions = []) {
			this.#actions = actions;
			return this;
		}
		setItems(items = []) {
			this.#collection.setItems(items || []);
			this.#emitChange();
			return this;
		}
		getCollection() {
			return this.#collection;
		}
		getLabel() {
			return this.#label;
		}
		getId() {
			return this.#id;
		}
		getModuleId() {
			return this.#moduleId;
		}
		getClickHandler() {
			return this.#onclick;
		}
		isActive() {
			return this.#active;
		}
		hasNotice() {
			return this.#notice;
		}
		hasActions() {
			return this.#actions.length > 0;
		}
		change(options) {
			if (!main_core.Type.isUndefined(options.label)) {
				this.setLabel(options.label);
			}
			if (!main_core.Type.isUndefined(options.active)) {
				this.setActive(options.active);
			}
			if (!main_core.Type.isUndefined(options.notice)) {
				this.setNotice(options.notice);
			}
			if (!main_core.Type.isUndefined(options.id)) {
				this.setId(options.id);
			}
			if (!main_core.Type.isUndefined(options.items)) {
				this.setItems(options.items);
			}
			if (!main_core.Type.isUndefined(options.onclick)) {
				this.setClickHandler(options.onclick);
			}
			if (!main_core.Type.isUndefined(options.actions)) {
				this.setActions(options.actions);
			}
		}
		remove() {
			main_core.Dom.remove(this.#node);
			this.#node = null;
		}
		#emitChange(data = {}, type = null) {
			this.emit('change', data);
			if (type) {
				this.emit(`change:${type}`, data);
			}
		}
		#handleClick(event) {
			event.preventDefault();
			event.stopPropagation();
			this.setActive(this.#collection.isEmpty() || !this.isActive());
			this.emit('click', {
				item: this
			});
			if (main_core.Type.isFunction(this.#onclick)) {
				this.#onclick.apply(this);
			}
		}
		#showActionMenu(event) {
			event.preventDefault();
			event.stopPropagation();
			if (this.actionsMenu) {
				this.actionsMenu.getPopupWindow().close();
				return;
			}
			const targetIcon = event.currentTarget;
			const targetParent = targetIcon.parentNode;
			main_core.Dom.addClass(targetIcon, '--hover');
			main_core.Dom.addClass(targetParent, '--hover');
			const actionsMenu = new main_popup.Menu({
				id: `ui-sidepanel-menu-item-actions-${this.getId()}`,
				bindElement: targetIcon
			});
			this.actionsMenu = actionsMenu;
			this.#actions.forEach(action => {
				actionsMenu.addMenuItem({
					text: action.label,
					onclick: (clickEvent, menuItem) => {
						menuItem.getMenuWindow()?.close();
						action.onclick(this);
					}
				}, null);
			});
			actionsMenu.getPopupWindow().subscribe('onClose', () => {
				main_core.Dom.removeClass(targetIcon, '--hover');
				main_core.Dom.removeClass(targetParent, '--hover');
				actionsMenu.destroy();
				this.actionsMenu = null;
			});
			actionsMenu.show();
		}
		render() {
			const isEmpty = this.#collection.isEmpty();
			const classes = [];
			if (this.#active) {
				if (isEmpty) {
					classes.push('ui-sidepanel-menu-active');
				} else {
					classes.push('ui-sidepanel-menu-expand');
				}
			}
			const actionText = main_core.Loc.getMessage(`UI_SIDEPANEL_MENU_JS_${this.isActive() ? 'COLLAPSE' : 'EXPAND'}`);
			const node = main_core.Tag.render`
			<li class="ui-sidepanel-menu-item ${classes.join(' ')}">
				<a
					class="ui-sidepanel-menu-link"
					onclick="${this.#handleClick.bind(this)}"
					title="${main_core.Tag.safe`${this.#label}`}"
				>
					<div class="ui-sidepanel-menu-link-text">${main_core.Tag.safe`${this.#label}`}</div>
					${isEmpty ? '' : `<div class="ui-sidepanel-toggle-btn">${actionText}</div>`}
					${this.#notice ? '<span class="ui-sidepanel-menu-notice-icon"></span>' : ''}
					${this.hasActions() ? '<span class="ui-sidepanel-menu-action-icon ui-btn ui-btn-link ui-btn-icon-edit"></span>' : ''}
				</a>
			</li>
		`;
			this.#node = node;
			if (this.hasActions()) {
				main_core.Event.bind(node.querySelector('.ui-sidepanel-menu-action-icon'), 'click', this.#showActionMenu.bind(this));
			}
			if (!this.#collection.isEmpty()) {
				main_core.Dom.append(this.#collection.render(), node);
			}
			return node;
		}
	}

	class Collection extends main_core_events.EventEmitter {
		#list = [];
		#node = null;
		#sync = false;
		constructor(options = {}) {
			super();
			this.setEventNamespace('ui:sidepanel:menu:collection');
			this.setItems(options.items);
		}
		#addSilent(itemOptions) {
			if (itemOptions.active) {
				itemOptions.active = !this.hasActive();
			} else {
				itemOptions.active = false;
			}
			const item = new Item(itemOptions);
			this.#list.push(item);
			item.subscribe('change:active', () => {
				if (item.isActive() && item.getCollection().isEmpty()) {
					this.syncActive(item);
				}
			});
			item.subscribe('sync:active', () => this.syncActive(item));
			item.subscribe('click', event => this.emit('click', event));
			item.subscribe('change', () => setTimeout(() => this.render(), 0));
			return item;
		}
		setActiveFirstItem() {
			const item = this.list()[0];
			if (!item) {
				return;
			}
			item.setActive(true);
			item.getCollection().setActiveFirstItem();
		}
		getActiveItem() {
			return this.list().find(item => item.isActive());
		}
		syncActive(excludeItem) {
			if (this.#sync) {
				return this;
			}
			this.#sync = true;
			this.list().filter(otherItem => otherItem !== excludeItem).forEach(otherItem => {
				if (otherItem.getCollection().isEmpty()) {
					otherItem.setActive(false);
				} else {
					otherItem.getCollection().syncActive(otherItem);
				}
			});
			this.emit('sync:active');
			this.#sync = false;
			return this;
		}
		add(itemOptions) {
			const item = this.#addSilent(itemOptions);
			this.emit('change');
			if (this.#node) {
				this.render();
			}
			return item;
		}
		get(id) {
			return this.list().find(item => item.getId() === id);
		}
		change(id, options) {
			const foundItem = this.list().find(item => item.getId() === id);
			if (foundItem) {
				foundItem.change(options);
				return foundItem;
			}
			return null;
		}
		remove(id) {
			const foundItem = this.list().find(item => item.getId() === id);
			if (foundItem) {
				this.emit('change');
				this.#list = this.list().filter(otherItem => otherItem !== foundItem);
				foundItem.remove();
			}
		}
		setItems(items = []) {
			this.#list = items.map(itemOptions => this.#addSilent(itemOptions));
			this.emit('change');
			if (this.#node) {
				this.render();
			}
			return this;
		}
		list() {
			return this.#list;
		}
		isEmpty() {
			return this.list().length === 0;
		}
		hasActive(recursively = true) {
			const has = this.list().some(item => item.isActive());
			if (has) {
				return true;
			}
			if (!recursively) {
				return false;
			}
			return this.list().some(item => item.getCollection().hasActive());
		}
		render() {
			const node = this.#node ?? main_core.Tag.render`<div class="ui-sidepanel-menu-items"></div>`;
			this.#node = node;
			node.innerHTML = '';
			this.#list.forEach(item => main_core.Dom.append(item.render(), node));
			return node;
		}
	}

	class Menu extends Collection {
		#node = null;
		constructor(options = {}) {
			super({
				items: options.items
			});
			if (!this.hasActive()) {
				this.setActiveFirstItem();
			}
		}
		render() {
			const itemsNode = super.render();
			const node = this.#node ?? main_core.Tag.render`<ul class="ui-sidepanel-menu"></ul>`;
			if (!this.#node) {
				main_core.Dom.append(itemsNode, node);
				this.#node = node;
			}
			return node;
		}
		renderTo(target) {
			const node = this.render();
			main_core.Dom.append(node, target);
			return node;
		}
	}

	exports.Item = Item;
	exports.Menu = Menu;

})(this.BX.UI.SidePanel = this.BX.UI.SidePanel || {}, BX, BX, BX.Event, BX.Main);
//# sourceMappingURL=sidepanel.menu.bundle.js.map
