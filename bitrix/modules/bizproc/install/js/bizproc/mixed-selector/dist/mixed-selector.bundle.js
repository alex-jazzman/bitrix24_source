/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_popup) {
	'use strict';

	class BpMixedSelector extends main_core_events.EventEmitter {
		targetNode = null;
		tabs = null;
		template = [];
		activityName = '';
		maxWidth = 300;
		maxHeight = 500;
		minWidth = 100;
		minHeight = 60;
		objectName = 'mixed_selector[object]';
		fieldName = 'mixed_selector[field]';
		checkActivityChildren = true;
		activityFilter = [];
		exceptErrorMessages = false;
		map = null;
		menuItems = null;
		menuTargetNode = null;
		menuId = null;
		objectInputNode = null;
		fieldInputNode = null;
		constructor(selectorOptions) {
			super();
			this.setEventNamespace('BX.Bizproc.MixedSelector.BpMixedSelector');
			const options = main_core.Type.isPlainObject(selectorOptions) ? selectorOptions : {};
			this.setTargetNode(options.targetNode);
			this.setObjectTabs(options.objectTabs);
			this.setTemplate(options.template);
			this.setActivityName(options.activityName);
			this.setSize(options.size);
			this.setInputNames(options.inputNames);
			this.setTargetTitle(options.targetTitle);
			this.setCheckActivityChildren(options.checkActivityChildren);
			this.setActivityFilter(options.activityFilter);
			this.setExceptErrorMessages(options.exceptErrorMessages);
		}
		static getAvailableTabsName() {
			return ['Parameter', 'Variable', 'Constant', 'GlobalConst', 'GlobalVar', 'Document', 'Activity'];
		}
		static getAvailableTabsLocMessages() {
			return {
				Parameter: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_PARAMETER'),
				Variable: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_VARIABLE'),
				Constant: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_CONSTANT'),
				GlobalConst: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_GLOBAL_CONSTANT'),
				GlobalVar: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_GLOBAL_VARIABLE'),
				Document: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_DOCUMENT_FIELDS'),
				Activity: main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_ACTIVITY_RESULTS')
			};
		}

		/* region basic SET/GET */

		setTargetNode(node) {
			if (main_core.Type.isDomNode(node)) {
				this.targetNode = node;
			}
		}
		getTargetNode() {
			return this.targetNode;
		}
		setObjectTabs(tabs) {
			if (main_core.Type.isPlainObject(tabs)) {
				this.tabs = tabs;
			}
		}
		getObjectTabs() {
			return this.tabs;
		}
		setTemplate(template) {
			if (main_core.Type.isArrayFilled(template)) {
				this.template = template;
			}
		}
		getTemplate() {
			return this.template;
		}
		setActivityName(name) {
			if (main_core.Type.isStringFilled(name)) {
				this.activityName = name;
			}
		}
		getActivityName() {
			return this.activityName;
		}
		setSize(size) {
			if (!main_core.Type.isPlainObject(size)) {
				return;
			}
			if (main_core.Type.isNumber(size.maxWidth)) {
				this.maxWidth = size.maxWidth;
			}
			if (main_core.Type.isNumber(size.minWidth)) {
				this.minWidth = size.minWidth;
			}
			if (main_core.Type.isNumber(size.maxHeight)) {
				this.maxHeight = size.maxHeight;
			}
			if (main_core.Type.isNumber(size.minHeight)) {
				this.minHeight = size.minHeight;
			}
		}
		getSize() {
			return {
				maxWidth: this.maxWidth,
				minWidth: this.minWidth,
				maxHeight: this.maxHeight,
				minHeight: this.minHeight
			};
		}
		setInputNames(names) {
			if (!main_core.Type.isPlainObject(names)) {
				return;
			}
			if (main_core.Type.isStringFilled(names.object)) {
				this.objectName = names.object;
			}
			if (main_core.Type.isStringFilled(names.field)) {
				this.fieldName = names.field;
			}
		}
		getInputNames() {
			return {
				object: this.objectName,
				field: this.fieldName
			};
		}
		setTargetTitle(title) {
			if (main_core.Type.isStringFilled(title)) {
				this.targetTitle = title;
				return;
			}
			this.targetTitle = main_core.Loc.getMessage('BIZPROC_MIXED_SELECTOR_EXT_CHOOSE_TARGET');
		}
		getTargetTitle() {
			return this.targetTitle;
		}
		setCheckActivityChildren(check) {
			if (main_core.Type.isBoolean(check)) {
				this.checkActivityChildren = check;
			}
		}
		getCheckActivityChildren() {
			return this.checkActivityChildren;
		}
		setActivityFilter(filter) {
			if (main_core.Type.isArray(filter)) {
				this.activityFilter = filter;
			}
		}
		getActivityFilter() {
			return this.activityFilter;
		}
		setExceptErrorMessages(except) {
			if (main_core.Type.isBoolean(except)) {
				this.exceptErrorMessages = except;
			}
		}
		getExceptErrorMessages() {
			return this.exceptErrorMessages;
		}

		/* endregion */

		getMenu() {
			const me = this;
			if (this.menuId) {
				// todo: modify popup position.
				return main_popup.MenuManager.getMenuById(this.menuId);
			}
			this.menuId = BX.util.getRandomString();
			const size = this.getSize();
			return main_popup.MenuManager.create(me.menuId, me.getMenuTargetNode(), me.getMenuItems(), {
				zIndex: 200,
				autoHide: true,
				offsetLeft: main_core.Dom.getPosition(me.getMenuTargetNode()).width / 2,
				angle: {
					position: 'top',
					offset: 0
				},
				maxWidth: size.maxWidth,
				maxHeight: size.maxHeight,
				minWidth: size.minWidth,
				minHeight: size.minHeight
			});
		}
		getMenuTargetNode() {
			return this.menuTargetNode;
		}
		getMenuItems() {
			if (this.menuItems) {
				return this.menuItems;
			}
			this.menuItems = [];
			this.#fillMenuItems();
			return this.menuItems;
		}
		getMenuItemsByTabName(tabName) {
			const tabsItems = this.getMenuItems();
			for (const i in tabsItems) {
				if (tabsItems[i].tabName === tabName) {
					return tabsItems[i].items;
				}
			}
			return [];
		}
		#fillMenuItems() {
			const me = this;
			const map = this.#getTabsMap();
			const locMapNames = BpMixedSelector.getAvailableTabsLocMessages();
			const mapKeys = BX.util.object_keys(map);
			for (const i in mapKeys) {
				if (mapKeys[i] === 'Activity') {
					const activitiesItems = this.#getTemplateActivitiesItems(this.template, map[mapKeys[i]]);
					const groupByItemActivitiesItems = [];
					activitiesItems.forEach(activityItem => {
						if (!main_core.Type.isArrayFilled(activityItem)) {
							return;
						}
						const items = [];
						activityItem.forEach(item => {
							if (!main_core.Type.isStringFilled(item.description)) {
								return;
							}
							if ((item.field !== 'ErrorMessage' || this.getExceptErrorMessages() === false) && (this.getActivityFilter().length === 0 || this.getActivityFilter().includes(item.activity))) {
								items.push({
									text: main_core.Text.encode(`${item.text} (${item.description})`),
									object: item.object,
									field: item.field,
									onclick: me.#onChooseFieldClick.bind(me)
								});
							}
						});
						if (main_core.Type.isArrayFilled(items)) {
							groupByItemActivitiesItems.push({
								text: activityItem[0].description,
								object: activityItem[0].object,
								items
							});
						}
					});
					if (main_core.Type.isArrayFilled(groupByItemActivitiesItems)) {
						this.menuItems.push({
							text: locMapNames[mapKeys[i]],
							items: groupByItemActivitiesItems,
							tabName: 'Activity'
						});
					}
				} else {
					this.menuItems.push({
						text: locMapNames[mapKeys[i]],
						items: this.#extractMenuItem(map[mapKeys[i]], mapKeys[i]),
						tabName: mapKeys[i]
					});
				}
			}
		}
		#getTabsMap() {
			if (this.map) {
				return this.map;
			}
			this.map = {};
			const availableTabs = BpMixedSelector.getAvailableTabsName();
			const keys = Object.keys(this.tabs);
			for (const i in keys) {
				if (availableTabs.includes(keys[i]) && Object.keys(this.tabs[keys[i]]).length > 0) {
					this.map[keys[i]] = this.tabs[keys[i]];
				}
			}
			if (this.template.length < 0 && this.map.Activity) {
				delete this.map.Activity;
			}
			return this.map;
		}
		#extractMenuItem(items, object) {
			const result = [];
			const itemsKeys = Object.keys(items);
			for (const i in itemsKeys) {
				result.push({
					text: BX.util.htmlspecialchars(items[itemsKeys[i]].Name),
					object,
					field: itemsKeys[i],
					property: items[itemsKeys[i]],
					onclick: this.#onChooseFieldClick.bind(this)
				});
			}
			return result;
		}
		#getTemplateActivitiesItems(template, activities) {
			let result = [];
			for (let i = 0, s = template.length; i < s; ++i) {
				if (template[i].Name === this.activityName && !this.checkActivityChildren) {
					continue;
				}
				const activityType = template[i].Type.toLowerCase();
				const activityData = activities[activityType] ?? {};
				const returnActivityData = activityData.RETURN;
				const additionalResult = activityData.ADDITIONAL_RESULT;
				const activityResult = [];
				if (returnActivityData) {
					const keys = Object.keys(returnActivityData);
					for (const j in keys) {
						activityResult.push({
							text: returnActivityData[keys[j]].NAME || returnActivityData[keys[j]].Name,
							description: template[i].Properties.Title || activityData.NAME,
							activity: activityType,
							value: `{=${template[i].Name}:${keys[j]}}`,
							object: template[i].Name,
							field: keys[j],
							property: {
								Name: returnActivityData[keys[j]].NAME || returnActivityData[keys[j]].Name,
								Type: returnActivityData[keys[j]].TYPE || returnActivityData[keys[j]].Type
							}
						});
					}
				}
				if (main_core.Type.isArray(additionalResult)) {
					const properties = template[i].Properties;
					additionalResult.forEach(addProp => {
						if (properties[addProp]) {
							const keys = Object.keys(properties[addProp]);
							for (const j in keys) {
								const field = properties[addProp][keys[j]];
								activityResult.push({
									text: field.Name,
									description: properties.Title || activityData.NAME,
									value: `{=${template[i].Name}:${keys[j]}}`,
									object: template[i].Name,
									field: keys[j],
									property: field
								});
							}
						}
					});
				}
				if (activityResult.length > 0) {
					result.push(activityResult);
				}
				if (template[i].Children && template[i].Children.length > 0) {
					const subResult = this.#getTemplateActivitiesItems(template[i].Children, activities);
					result = result.concat(subResult);
				}
			}
			return result;
		}
		#onChooseFieldClick(event, item) {
			const menu = this.getMenu();
			menu.close();

			// todo: item.text htmlspecialchars applied twice
			this.setSelectedObjectAndField(item.object, item.field, item.text);
			main_core_events.EventEmitter.emit(this, 'onSelect', {
				item
			});
		}
		renderMixedSelector() {
			const link = main_core.Tag.render`<a href="#">${BX.util.htmlspecialchars(this.getTargetTitle())}</a>`;
			this.menuTargetNode = link;
			main_core.Event.bind(link, 'click', this.#onChooseTargetClick.bind(this));
			const objectInput = main_core.Tag.render`
			<input 
				type="hidden" 
				name="${this.objectName}" 
				data-role="mixed-selector-object"
				value=""
			>
		`;
			this.objectInputNode = objectInput;
			const fieldInput = main_core.Tag.render`
			<input 
				type="hidden" 
				name="${this.fieldName}" 
				data-role="mixed-selector-field"
				value=""
			>
		`;
			this.fieldInputNode = fieldInput;
			main_core.Dom.append(link, this.targetNode);
			main_core.Dom.append(objectInput, this.targetNode);
			main_core.Dom.append(fieldInput, this.targetNode);
		}
		#onChooseTargetClick(event) {
			const listenersResult = main_core_events.EventEmitter.emit(this.getTargetNode(), 'Bizproc.NodeSettings:askShowValueSelector', {
				showOnlyRealProperties: true,
				onSelect: (value, property) => {
					const {
						object,
						field
					} = this.parseExpression(value);
					if (!object || !field) {
						return;
					}
					this.setSelectedObjectAndField(object, field);
					main_core_events.EventEmitter.emit(this, 'onSelect', {
						item: {
							object: object,
							field: field,
							property
						}
					});
				}
			});
			if (listenersResult.length > 0) {
				return;
			}
			const menu = this.getMenu();
			menu.show();
			event.preventDefault();
		}
		getSelectedObjectValue() {
			if (this.objectInputNode) {
				return this.objectInputNode.value;
			}
			return null;
		}
		parseExpression(expression) {
			const re = /^\{=\s*(?<object>[a-z0-9_]+)\s*:\s*(?<field>[a-z0-9_.]+)(?:\s*>\s*(?<mod1>[a-z0-9_:]+)(?:\s*,\s*(?<mod2>[a-z0-9_]+))?)?\s*\}$/i;
			const match = expression.match(re);
			const {
				object = null,
				field = null,
				mod1 = null,
				mod2 = null
			} = match?.groups ?? {};
			return {
				object,
				field
			};
		}
		getSelectedFieldValue() {
			if (this.fieldInputNode) {
				return this.fieldInputNode.value;
			}
			return null;
		}
		setSelectedObjectAndField(object, field, fieldTitle) {
			const target = this.getMenuTargetNode();
			const tabsLocMessage = BpMixedSelector.getAvailableTabsLocMessages();
			if (!fieldTitle) {
				target.innerText = `${object}:${field}`;
			} else if (BpMixedSelector.getAvailableTabsName().includes(object)) {
				target.innerText = `${tabsLocMessage[object]}: ${fieldTitle}`;
			} else {
				target.innerText = `${tabsLocMessage.Activity}: ${fieldTitle}`;
			}
			if (main_core.Type.isStringFilled(object) && main_core.Type.isStringFilled(field)) {
				this.objectInputNode.value = object;
				this.fieldInputNode.value = field;
			}
		}
	}

	const MixedSelector = {
		BpMixedSelector
	};

	exports.BpMixedSelector = BpMixedSelector;
	exports.MixedSelector = MixedSelector;

})(this.BX.Bizproc = this.BX.Bizproc || {}, BX, BX.Event, BX.Main);
//# sourceMappingURL=mixed-selector.bundle.js.map
