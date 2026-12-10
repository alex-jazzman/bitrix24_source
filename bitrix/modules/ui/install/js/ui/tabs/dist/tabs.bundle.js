/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_collections, main_core_events, main_loader) {
	'use strict';

	const justCounter$1 = {
		localId: 0,
		localSorting: 0
	};
	class Tab extends main_core_events.EventEmitter {
		#parentElement;
		#id;
		#sort = 0;
		#head;
		#body;
		#dataContainer;
		#active = false;
		#restricted = true;
		#bannerCode = null;
		#helpDeskCode = null;
		#loader = null;
		constructor(options, parentElement = null) {
			super({});
			this.setEventNamespace('UI:Tabs:');
			this.setParent(parentElement);
			this.#id = main_core.Type.isStringFilled(options.id) ? options.id : 'TabId' + ++justCounter$1.localId;
			this.#sort = main_core.Type.isInteger(options.sort) ? options.sort : ++justCounter$1.localSorting;
			this.#active = main_core.Type.isBoolean(options.active) ? options.active : false;
			this.#restricted = options.restricted === true;
			this.#bannerCode = main_core.Type.isStringFilled(options.bannerCode) ? options.bannerCode : null;
			this.#helpDeskCode = main_core.Type.isStringFilled(options.helpDeskCode) ? options.helpDeskCode : null;
			this.#initHead(options.head);
			this.#initBody(options.body);
		}
		getId() {
			return this.#id;
		}
		getSort() {
			return this.#sort;
		}
		setParent(parentElement) {
			if (parentElement instanceof Tabs) {
				this.#parentElement = parentElement;
			}
		}
		#initHead(headOptions) {
			const options = main_core.Type.isPlainObject(headOptions) ? headOptions : main_core.Type.isStringFilled(headOptions) ? {
				title: headOptions
			} : {};
			let innerHeader;
			if (main_core.Type.isDomNode(headOptions)) {
				innerHeader = headOptions;
			} else if (this.#restricted !== true) {
				innerHeader = main_core.Tag.render`<div title="${main_core.Text.encode(options.description ?? '')}">${main_core.Text.encode(options.title) ?? '&nbsp;'}</div>`;
			} else {
				innerHeader = main_core.Tag.render`<div class="ui-tabs__tab-header-container-inner" title="${main_core.Text.encode(options.description ?? '')}">
				<div class="ui-tabs__tab-header-container-inner-title">${main_core.Text.encode(options.title)}</div>
				<div class="ui-tabs__tab-header-container-inner-lockbox"><span class="ui-icon-set --lock field-has-lock"></span></div>
			</div>`;
				main_core.Event.bind(innerHeader, 'click', this.showBanner.bind(this));
			}
			this.#head = main_core.Tag.render`<span class="ui-tabs__tab-header-container ${main_core.Text.encode(options.className ?? '')}" data-bx-role="tab-header" data-bx-name="${main_core.Text.encode(this.#id)}">${innerHeader}</span>`;
			main_core.Event.bind(this.#head, 'click', () => {
				this.emit('changeTab');
			});
		}
		#initBody(body) {
			this.#dataContainer = main_core.Tag.render`<div class="ui-tabs__tab-body_data"></div>`;
			this.#body = main_core.Tag.render`<div class="ui-tabs__tab-body_inner"></div>`;
			this.#body.dataset.id = this.#id;
			this.#body.dataset.role = 'body';
			this.#body.appendChild(this.#dataContainer);
			if (body) {
				this.subscribe('onActive', () => {
					this.#loadBody(body);
				});
			}
		}
		#loadBody(body) {
			let resultBody = body;
			if (main_core.Type.isFunction(body)) {
				resultBody = body(this);
			}
			let promiseBody;
			if (!resultBody || Object.prototype.toString.call(resultBody) === "[object Promise]" || resultBody.toString() === "[object BX.Promise]") {
				promiseBody = resultBody;
				this.#showLoader();
			} else {
				promiseBody = Promise.resolve(resultBody);
			}
			promiseBody.then(result => {
				this.#removeLoader();
				if (main_core.Type.isDomNode(result)) {
					this.#dataContainer.appendChild(result);
				} else if (main_core.Type.isString(result)) {
					this.#dataContainer.innerHTML = result; //HTML! Not Text.encoded
				} else {
					throw new Error('Tab body has to be a text or a dom-element.');
				}
				this.emit('onLoad');
			}, reason => {
				console.log('reason: ', reason);
				this.#removeLoader();
				this.#dataContainer.innerHTML = reason;
				this.emit('onLoadErrored');
			});
		}
		#showLoader() {
			this.#loader = new main_loader.Loader({
				target: this.#dataContainer,
				color: 'rgba(82, 92, 105, 0.9)',
				mode: 'inline'
			});
			void this.#loader.show();
		}
		#removeLoader() {
			if (this.#loader) {
				this.#loader.destroy();
				this.#loader = null;
			}
		}
		isRestricted() {
			return this.#restricted;
		}
		getBannerCode() {
			return this.#bannerCode;
		}
		showBanner(event) {
			if (this.getBannerCode()) {
				BX.UI.InfoHelper.show(this.getBannerCode());
			}
			if (event) {
				event.stopPropagation();
				event.preventDefault();
			}
		}
		getHeader() {
			return this.#head;
		}
		getBody() {
			return this.#body;
		}

		// Here just in case
		getBodyDataContainer() {
			return this.#dataContainer;
		}
		inactivate(withAnimation = true) {
			main_core.Dom.removeClass(this.#body, 'ui-tabs__tab-active-animation');
			if (withAnimation !== false) {
				main_core.Dom.addClass(this.#body, 'ui-tabs__tab-active-animation');
			}
			if (this.#active === true) {
				main_core.Dom.removeClass(this.#head, '--header-active');
				main_core.Dom.removeClass(this.#body, '--body-active');
				this.#active = false;
				this.emit('onInactive');
			}
			return this;
		}
		activate(withAnimation = true) {
			main_core.Dom.removeClass(this.#body, 'ui-tabs__tab-active-animation');
			if (withAnimation !== false) {
				main_core.Dom.addClass(this.#body, 'ui-tabs__tab-active-animation');
			}
			if (this.#active !== true) {
				main_core.Dom.addClass(this.#head, '--header-active');
				main_core.Dom.addClass(this.#body, '--body-active');
				this.#active = true;
				this.emit('onActive');
			}
			return this;
		}
		isActive() {
			return this.#active;
		}
		showError({
			message,
			code
		}) {
			const errorContainer = this.getBody().querySelector('[data-bx-role="error-container"]');
			if (errorContainer) {
				errorContainer.innerText = message || code;
			}
			main_core.Dom.addClass(this.getBodyContainer(), 'ui-avatar-editor--error');
		}
	}

	const justCounter = {
		localId: 0
	};
	class Tabs extends main_core_events.EventEmitter {
		#index;
		#id;
		#items;
		#activeItem = null;
		#body;
		constructor(options) {
			super();
			options = main_core.Type.isObjectLike(options) ? options : {};
			this.#index = ++justCounter.localId;
			this.#id = main_core.Type.isStringFilled(options.id) ? options.id : 'TabsId' + this.#index;
			this.setEventNamespace('UI:Tabs:' + options.id);
			this.#items = new main_core_collections.OrderedArray((tabA, tabB) => {
				return tabA.getSort() > tabB.getSort() ? 1 : -1;
			});
			Array.from(options.items ?? []).forEach(TabOptionsType => this.addItem(new Tab(TabOptionsType)));
			this.activateItemDebounced = main_core.Runtime.debounce(this.activateItemDebounced, 100, this);
			if (this.#items.count() > 0 && !(this.#activeItem instanceof Tab)) {
				this.activateItem(this.#items.getFirst());
			}
		}
		getIndex() {
			return this.#index;
		}
		getId() {
			return this.#id;
		}
		addItem(tab) {
			this.#items.add(tab);
			tab.setParent(this);
			if (tab.isActive()) {
				this.activateItem(tab);
			}
			tab.subscribe('changeTab', () => {
				this.activateItem(tab);
			});
		}
		activateItem(tab, withAnimation = true) {
			if (this.#items.has(tab) && this.#activeItem !== tab) {
				let inactiveTab = null;
				if (this.#activeItem instanceof Tab) {
					inactiveTab = this.#activeItem;
				}
				this.#activeItem = tab;
				this.activateItemDebounced(tab, inactiveTab, withAnimation);
			}
		}
		activateItemDebounced(activeTab, inactiveTab = null, withAnimation = true) {
			if (inactiveTab) {
				inactiveTab.inactivate(withAnimation);
			}
			activeTab.activate(withAnimation);
		}
		getBodyContainer() {
			if (!this.#body) {
				this.#body = main_core.Tag.render`
				<div class="ui-tabs__tabs-body-container" data-bx-role="bodies"></div>
			`;
			}
			return this.#body;
		}
		getContainer() {
			if (this.content) {
				return this.content;
			}
			this.content = main_core.Tag.render`
			<div class="ui-tabs__tabs-container">
				<div class="ui-tabs__tabs-header-container" data-bx-role="headers"></div>
				${this.getBodyContainer()}
			</div>`;
			const headers = this.content.querySelector('[data-bx-role="headers"]');
			this.#items.forEach(tab => {
				main_core.Dom.append(tab.getHeader(), headers);
				main_core.Dom.append(tab.getBody(), this.getBodyContainer());
			});
			return this.content;
		}
		getItems() {
			return this.#items;
		}
	}

	exports.Tab = Tab;
	exports.Tabs = Tabs;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Collections, BX.Event, BX);
//# sourceMappingURL=tabs.bundle.js.map
