/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core, ui_entitySelector, main_sidepanel) {
	'use strict';

	function openEntitySlider(url, onSaved, options = {}) {
		main_sidepanel.SidePanel.Instance.open(url, {
			cacheable: false,
			...options,
			width: 1000,
			events: {
				onCloseComplete: event => {
					const data = event.getSlider()?.getData().get('data');
					if (!main_core.Type.isPlainObject(data)) {
						return;
					}
					const id = data.storageId || data.id;
					if (!id) {
						return;
					}
					onSaved({
						id,
						title: data.storageTitle || data.title || ''
					});
				}
			}
		});
	}

	class Footer extends ui_entitySelector.DefaultFooter {
		constructor(dialog, options) {
			super(dialog, options);
			this.label = options.label ? options.label.toString() : '';
			this.url = options.url ? options.url.toString() : '';
			this.itemLink = options.itemLink ? options.itemLink.toString() : '';
			this.requestMethod = options.requestMethod === 'get' ? 'get' : 'post';
		}
		getContent() {
			const link = main_core.Tag.render`
			<span class="ui-selector-footer-link ui-selector-footer-link-add">
				${main_core.Text.encode(this.label)}
			</span>
		`;
			this.#bindEvent(link);
			return link;
		}
		#bindEvent(link) {
			main_core.Event.bind(link, 'click', event => {
				event.preventDefault();
				openEntitySlider(this.url, data => this.#onItemCreated(data), {
					requestMethod: this.requestMethod
				});
			});
		}
		#onItemCreated(data) {
			const itemOptions = {
				id: data.id,
				entityId: this.getDialog().getEntities()[0].id,
				title: data.title
			};
			if (main_core.Type.isStringFilled(this.itemLink)) {
				itemOptions.link = `${this.itemLink}${data.id}`;
			}
			this.getDialog().addItem(itemOptions).select();
		}
	}

	const HIDE_ON_SELECT_DELAY = 1000;
	const ProjectEntityId = 'project';
	class EntitySelector {
		static selectors = null;
		#containerId;
		#config;
		#inputName;
		#property;
		#initialValue;
		#container = null;
		#selector = null;
		#hiddenInputsContainer = null;
		#hideTimeout = null;
		constructor(options) {
			this.#containerId = options.containerId;
			this.#config = options.config || {};
			this.#inputName = options.inputName;
			this.#property = options.property;
			this.#initialValue = options.initialValue || '';
		}
		init() {
			this.#container = document.getElementById(this.#containerId);
			if (!this.#container) {
				return;
			}
			this.#createSelector();
			this.#createHiddenInputsContainer();
			this.#renderHiddenInputs(this.#parseInitialValue(this.#initialValue));
			this.#bindEvents();
		}
		#isMultiple() {
			const multiple = this.#property.Multiple;
			return multiple === true;
		}
		#useObjectResponse() {
			return this.#config.useObjectResponse === true;
		}
		#createSelector() {
			if (this.#config.dialogOptions.footerOptions) {
				this.#config.dialogOptions.footer = Footer;
			}
			this.#config.dialogOptions.id = `entityselector_${this.#inputName}`;
			if (this.#useObjectResponse()) {
				this.#config.dialogOptions.preselectedItems = this.#getPreselectedItems();
			}
			this.#selector = new ui_entitySelector.TagSelector(this.#config);
			this.#selector.renderTo(this.#container);
		}
		#getPreselectedItems() {
			const preselectedItems = [];
			const initialValue = main_core.Type.isArray(this.#initialValue) ? this.#initialValue : [this.#initialValue];
			initialValue.forEach(initialValueItem => {
				if (main_core.Type.isStringFilled(initialValueItem.id) && main_core.Type.isStringFilled(initialValueItem.entityId)) {
					preselectedItems.push([initialValueItem.entityId, initialValueItem.id]);
				}
			});
			return preselectedItems;
		}
		#createHiddenInputsContainer() {
			this.#hiddenInputsContainer = main_core.Tag.render`<div></div>`;
			main_core.Dom.hide(this.#hiddenInputsContainer);
			main_core.Dom.append(this.#hiddenInputsContainer, this.#container);
		}
		#bindEvents() {
			if (!this.#selector?.dialog) {
				return;
			}
			this.#selector.dialog.subscribe('Item:onSelect', event => {
				this.#handleItemSelect(event);
				if (this.#config.dialogOptions.hideOnSelect === false) {
					this.#scheduleHide();
				}
			});
			this.#selector.dialog.subscribe('Item:onDeselect', event => {
				this.#updateInputValues();
			});
			this.#selector.dialog.subscribe('onHide', () => {
				this.#clearHideTimeout();
			});
			if (this.#isProjectSelector()) {
				this.#selector.dialog.subscribe('Tab:onSelect', () => {
					this.#addSelectedProjectItemsToProjectTabs();
				});
			}
			if (this.#config.openLinkInSlider === true) {
				this.#bindLinkOpening();
			}
		}
		#bindLinkOpening() {
			this.#selector.dialog.subscribe('ItemNode:onLinkClick', event => {
				const {
					node,
					event: clickEvent
				} = event.getData();
				this.#openLinkInSlider(clickEvent, node.getItem());
			});
			main_core.Event.bind(this.#container, 'click', this.#handleTagLinkClick);
		}
		#handleTagLinkClick = event => {
			const anchor = event.target.closest('a.ui-tag-selector-tag-content');
			const tag = anchor && this.#selector?.getTags().find(tagItem => {
				return tagItem.getContentContainer() === anchor;
			});
			if (tag) {
				this.#openLinkInSlider(event, tag);
			}
		};
		#openLinkInSlider(event, entity) {
			const link = entity.getLink();
			if (event.defaultPrevented || !main_core.Type.isStringFilled(link)) {
				return;
			}
			event.preventDefault();
			const itemId = {
				id: entity.getId(),
				entityId: entity.getEntityId()
			};
			openEntitySlider(link, ({
				title
			}) => this.#updateTitle(itemId, title));
		}
		#updateTitle(itemId, title) {
			if (!main_core.Type.isStringFilled(title)) {
				return;
			}
			this.#selector?.getDialog()?.getItem(itemId)?.setTitle(title);
			const tag = this.#selector?.getTag(itemId);
			tag?.setTitle(title);
			tag?.render();
		}
		#scheduleHide() {
			this.#clearHideTimeout();
			this.#hideTimeout = setTimeout(() => {
				this.#selector?.getDialog()?.hide();
				this.#hideTimeout = null;
			}, HIDE_ON_SELECT_DELAY);
		}
		#clearHideTimeout() {
			if (this.#hideTimeout === null) {
				return;
			}
			clearTimeout(this.#hideTimeout);
			this.#hideTimeout = null;
		}
		#isProjectSelector() {
			const entities = main_core.Type.isArray(this.#config.dialogOptions?.entities) ? this.#config.dialogOptions.entities : [];
			return this.#config.entity?.id === ProjectEntityId || entities.some(entity => entity.id === ProjectEntityId) || this.#getDialogEntityId() === ProjectEntityId;
		}
		#handleItemSelect(event) {
			const item = this.#getEventItem(event);
			if (this.#isProjectSelector() && this.#isProjectItem(item)) {
				this.#addProjectItemToProjectTabs(item);
			}
			this.#updateInputValues();
		}
		#getEventItem(event) {
			if (!event || !main_core.Type.isFunction(event.getData)) {
				return null;
			}
			const data = event.getData();
			return main_core.Type.isObjectLike(data) && this.#isProjectItem(data.item) ? data.item : null;
		}
		#addSelectedProjectItemsToProjectTabs() {
			const dialog = this.#selector?.getDialog();
			if (!dialog) {
				return;
			}
			dialog.getSelectedItems().filter(item => this.#isProjectItem(item)).forEach(item => this.#addProjectItemToProjectTabs(item));
		}
		#addProjectItemToProjectTabs(item) {
			const tabIds = this.#getProjectTabIds();
			if (tabIds.length === 0) {
				return;
			}
			if (main_core.Type.isFunction(item.getSort) && main_core.Type.isFunction(item.setSort) && item.getSort() === null) {
				item.setSort(2);
			}
			this.#addProjectItemToTabs(item, tabIds);
		}
		#isProjectItem(item) {
			if (!item || !main_core.Type.isFunction(item.getEntityId)) {
				return false;
			}
			return item.getEntityId() === ProjectEntityId;
		}
		#addProjectItemToTabs(item, tabIds) {
			const dialog = this.#selector?.getDialog();
			if (!dialog) {
				return;
			}
			tabIds.forEach(tabId => {
				if (this.#hasProjectItemNode(item, tabId)) {
					return;
				}
				const tab = dialog.getTab(tabId);
				if (tab) {
					tab.getRootNode().addItem(item);
				}
			});
		}
		#hasProjectItemNode(item, tabId) {
			return [...item.getNodes()].some(node => {
				return node.getTab().getId() === tabId;
			});
		}
		#getProjectTabIds() {
			if (!this.#selector) {
				return [];
			}
			const dialog = this.#selector.getDialog();
			if (!dialog) {
				return [];
			}
			const tabs = [dialog.getTab(ProjectEntityId), dialog.getTab('projects')];
			const tabIds = [];
			tabs.forEach(tab => {
				const tabId = tab ? tab.getId() : null;
				if (main_core.Type.isStringFilled(tabId) && !tabIds.includes(tabId)) {
					tabIds.push(tabId);
				}
			});
			return tabIds;
		}
		#getDialogEntityId() {
			if (!this.#selector?.dialog) {
				return '';
			}
			const entity = this.#selector.dialog.getEntities()[0];
			if (!entity) {
				return '';
			}
			return entity.id || (main_core.Type.isFunction(entity.getId) ? entity.getId() : '');
		}
		#updateInputValues() {
			if (!this.#selector) {
				return;
			}
			const dialog = this.#selector.getDialog();
			if (!dialog) {
				return;
			}
			const items = dialog.getSelectedItems().map(item => {
				return {
					id: item.getId(),
					entityId: item.getEntityId()
				};
			});
			this.#renderHiddenInputs(items);
			this.#notifyValueChange();
		}

		// The hidden inputs holding the value are written by hand, so no native event reaches the host form.
		// Sent on a change of the value by the user only: on the initial render it would read as an edit.
		#notifyValueChange() {
			const input = this.#hiddenInputsContainer?.firstElementChild;
			if (input) {
				input.dispatchEvent(new window.Event('change', {
					bubbles: true
				}));
			}
		}
		#renderHiddenInputs(items) {
			if (!this.#hiddenInputsContainer) {
				return;
			}
			main_core.Dom.clean(this.#hiddenInputsContainer);
			let index = 0;
			if (items.length === 0) {
				this.#appendInput(null, index);
				return;
			}
			items.forEach(item => this.#appendInput(item, index++));
		}
		#appendInput(item, index) {
			if (!this.#hiddenInputsContainer) {
				return;
			}
			if (this.#useObjectResponse()) {
				if (item === null) {
					const nullInput = main_core.Tag.render`<input type="hidden" name="${this.#inputName}[]" value="">`;
					main_core.Dom.append(nullInput, this.#hiddenInputsContainer);
					return;
				}
				const idInput = main_core.Tag.render`<input type="hidden">`;
				idInput.name = this.#isMultiple() ? `${this.#inputName}[${index}][id]` : `${this.#inputName}[id]`;
				idInput.value = item.id;
				main_core.Dom.append(idInput, this.#hiddenInputsContainer);
				const entityIdInput = main_core.Tag.render`<input type="hidden">`;
				entityIdInput.name = this.#isMultiple() ? `${this.#inputName}[${index}][entityId]` : `${this.#inputName}[entityId]`;
				entityIdInput.value = item.entityId;
				main_core.Dom.append(entityIdInput, this.#hiddenInputsContainer);
				return;
			}
			const input = main_core.Tag.render`<input type="hidden" />`;
			input.name = this.#isMultiple() ? `${this.#inputName}[]` : this.#inputName;
			input.value = item?.id ?? '';
			main_core.Dom.append(input, this.#hiddenInputsContainer);
		}
		#parseInitialValue(value) {
			if (!value) {
				return [];
			}
			if (this.#useObjectResponse()) {
				const values = main_core.Type.isArray(value) ? value : [value];
				return values.map(valueItem => {
					if (main_core.Type.isStringFilled(valueItem.id) && main_core.Type.isStringFilled(valueItem.entityId)) {
						return {
							id: valueItem.id,
							entityId: valueItem.entityId
						};
					}
					return null;
				}).filter(valueItem => valueItem !== null);
			}
			const values = this.#isMultiple() && main_core.Type.isArray(value) ? value : [value];
			return values.map(valueItem => {
				if (main_core.Type.isStringFilled(valueItem.id)) {
					return {
						id: valueItem.id
					};
				}
				return {
					id: valueItem
				};
			});
		}
		static create(options) {
			const instance = new EntitySelector(options);
			instance.init();
			return instance;
		}
		static decorateNode(container, options) {
			if (!container) {
				return null;
			}
			if (!EntitySelector.selectors) {
				EntitySelector.selectors = new WeakMap();
			}
			let selector = EntitySelector.selectors.get(container);
			if (!selector) {
				const config = JSON.parse(container.dataset.config || '{}');
				config.containerId = container.id;
				const configs = main_core.Type.isPlainObject(options) ? options : {};
				config.config = {
					...config.config,
					...configs
				};
				selector = BX.Bizproc.EntitySelector.create(config);
				EntitySelector.selectors.set(container, selector);
			}
			return selector;
		}
		destroy() {
			this.#clearHideTimeout();
			main_core.Event.unbind(this.#container, 'click', this.#handleTagLinkClick);
			this.#container = null;
			this.#selector = null;
			this.#hiddenInputsContainer = null;
		}
	}
	BX.Bizproc.EntitySelector = EntitySelector;

	exports.EntitySelector = EntitySelector;

})(this.BX.Bizproc.EntitySelector = this.BX.Bizproc.EntitySelector || {}, BX, BX.UI.EntitySelector, BX.SidePanel);
//# sourceMappingURL=bp-entity-selector.bundle.js.map
