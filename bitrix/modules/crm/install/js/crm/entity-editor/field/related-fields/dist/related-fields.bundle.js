/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_popup, ui_iconSet_outline, crm_entityEditor_field_address_base, ui_dialogs_checkboxList, ui_buttons, ui_system_dialog, ui_system_skeleton, ui_system_typography, ui_entitySelector, ui_system_input, core_money_editor, date, currency_moneyEditor, crm_entityEditor_field_phoneNumberInput) {
	'use strict';

	const FieldType = Object.freeze({
		String: 'string',
		Integer: 'integer',
		Double: 'double',
		Boolean: 'boolean',
		Url: 'url',
		Date: 'date',
		Datetime: 'datetime',
		Enumeration: 'enumeration',
		CrmStatus: 'crm_status',
		Employee: 'employee',
		User: 'user',
		Money: 'money',
		CrmEntity: 'crm_entity',
		CrmMultifield: 'crm_multifield',
		CrmAddress: 'crm_address',
		CrmRequisite: 'crm_requisite'
	});
	const KNOWN_TYPES = new Set(Object.values(FieldType));
	function isKnownType(type) {
		return KNOWN_TYPES.has(type);
	}

	function stringOf(value) {
		return main_core.Type.isNil(value) ? '' : String(value);
	}
	function objectOf(value) {
		return main_core.Type.isPlainObject(value) ? value : {};
	}
	function listOf(value) {
		return main_core.Type.isArray(value) ? value : [];
	}
	function addressListOf(value) {
		const list = {};
		listOf(objectOf(value).addresses).forEach(item => {
			const address = objectOf(item);
			list[stringOf(address.type)] = stringOf(address.value);
		});
		return list;
	}

	const EXTENSION_NAME$1 = 'crm.entity-editor.field.related-fields';
	const PHONE_KEY = 'PHONE';
	const MULTIFIELD_KEYS = Object.freeze([PHONE_KEY, 'EMAIL']);
	const MARK_TYPES = Object.freeze([FieldType.CrmStatus, FieldType.Enumeration]);
	const DIGIT_START = /^\d/;
	const SHOW_ALL_SELECTOR = '.ui-link-secondary.ui-link-dotted';
	const OUTER_LINK = /^https?:\/\//i;
	const INNER_LINK = /^\/(?![/\\])/;
	const CONTROL_CHAR = /\p{Cc}/u;
	class FieldsView {
		static #liveViews = [];
		#options;
		#root = null;
		#entity = null;
		#rows = [];
		#addressControls = [];
		#addInfoNode = null;
		#icons = {};
		#selectableTitles = null;
		#menuId;
		constructor(options) {
			this.#options = options;
			this.#menuId = `crm-related-fields-add-info-${main_core.Text.getRandom()}`;
		}
		static findLive(entityKey) {
			const live = FieldsView.#liveViews.filter(view => {
				return view.#options.entityKey === entityKey && view.#root?.isConnected === true;
			});
			return live.length > 0 ? live[live.length - 1] : null;
		}
		static #register(view) {
			const kept = FieldsView.#liveViews.filter(item => {
				return item !== view && (item.#options.entityKey !== view.#options.entityKey || item.#root?.isConnected === true);
			});
			FieldsView.#liveViews = [...kept, view];
		}
		render() {
			this.#root ??= main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields'
				}
			});
			this.#layout();
			return this.#root;
		}
		refresh() {
			if (this.#root !== null) {
				this.#layout();
			}
		}
		getRowNode(fieldName, valueId) {
			const rows = this.#rows.filter(row => row.fieldName === fieldName);
			const byValue = main_core.Type.isNumber(valueId) ? rows.find(row => row.valueIds.includes(valueId)) : undefined;
			return (byValue ?? rows[0])?.node ?? null;
		}
		getAddInfoNode() {
			return this.#addInfoNode;
		}
		getNameNode() {
			return main_core.Type.isFunction(this.#options.getNameNode) ? this.#options.getNameNode() ?? null : null;
		}
		destroy() {
			main_popup.MenuManager.destroy(this.#menuId);
			FieldsView.#liveViews = FieldsView.#liveViews.filter(view => view !== this);
			this.#releaseAddressControls();
			main_core.Dom.remove(this.#root);
			this.#rows = [];
			this.#addInfoNode = null;
		}
		#layout() {
			main_popup.MenuManager.destroy(this.#menuId);
			this.#releaseAddressControls();
			main_core.Dom.clean(this.#root);
			this.#rows = [];
			this.#addInfoNode = null;
			this.#selectableTitles = null;
			this.#icons = this.#loadValueTypeIcons();
			this.#entity = this.#options.dataSource.getEntities().find(entity => {
				return entity.key === this.#options.entityKey;
			}) ?? null;
			FieldsView.#register(this);
			if (this.#entity !== null && this.#entity.hidden !== true) {
				this.#layoutFieldSet(this.#entity);
			}
		}
		#layoutFieldSet(entity) {
			const headValues = entity.values.filter(item => item.head === true);
			headValues.forEach(item => FieldsView.#warnUnknownType(item));
			const fieldSet = {
				values: headValues.filter(item => !FieldsView.#isEmpty(item)),
				communications: [],
				addItems: headValues.filter(item => FieldsView.#isEmpty(item)).map(item => FieldsView.#toAddItem(item))
			};
			const setValues = new Map(entity.values.filter(item => item.head !== true).map(item => [item.name, item]));
			this.#options.dataSource.getSet(entity.typeId).forEach(name => {
				if (MULTIFIELD_KEYS.includes(name)) {
					FieldsView.#collectMultifield(name, entity.multifields[name], fieldSet);
				} else {
					FieldsView.#collectValue(setValues.get(name), fieldSet);
				}
			});
			this.#layoutView(fieldSet.values, fieldSet.communications);
			const fillable = this.#canEdit() ? fieldSet.addItems.filter(item => item.fillable) : [];
			if (fillable.length > 0) {
				this.#addInfoNode = this.#createAddLine(fillable);
				main_core.Dom.append(this.#addInfoNode, this.#root);
			}
		}
		static #collectMultifield(name, list, fieldSet) {
			if (!main_core.Type.isArray(list)) {
				return;
			}
			list.forEach(item => fieldSet.communications.push({
				key: name,
				item
			}));
			if (list.length === 0) {
				fieldSet.addItems.push({
					name,
					fillable: true
				});
			}
		}
		static #collectValue(item, fieldSet) {
			if (!item) {
				return;
			}
			FieldsView.#warnUnknownType(item);
			if (FieldsView.#isEmpty(item)) {
				fieldSet.addItems.push(FieldsView.#toAddItem(item));
			} else if (item.type !== FieldType.CrmRequisite) {
				fieldSet.values.push(item);
			}
		}
		#layoutView(values, communications) {
			const wrapper = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-layout'
				}
			});
			main_core.Dom.append(wrapper, this.#root);
			const groups = this.#splitValuesByType(values);
			this.#layoutLines(wrapper, groups, communications);
			groups.addresses.forEach(item => {
				const line = {
					...FieldsView.#line('address', item.name, item.name, this.#canChange(item)),
					node: this.#createAddressLine(item)
				};
				main_core.Dom.append(this.#createLineRow(line), this.#root);
			});
		}
		#splitValuesByType(values) {
			const groups = {
				head: [],
				owners: [],
				marks: [],
				details: [],
				addresses: []
			};
			values.forEach(item => {
				if (item.head === true) {
					groups.head.push(item);
				} else if (item.type === FieldType.CrmAddress) {
					groups.addresses.push(item);
				} else if (item.type === FieldType.User) {
					groups.owners.push(item);
				} else if (MARK_TYPES.includes(item.type)) {
					groups.marks.push(item);
				} else {
					groups.details.push(item);
				}
			});
			return groups;
		}
		#layoutLines(wrapper, groups, communications) {
			const descriptionLines = [];
			if (groups.head.length > 0) {
				descriptionLines.push({
					node: this.#createHeadLine(groups.head),
					items: groups.head
				});
			}
			if (groups.marks.length > 0) {
				descriptionLines.push({
					node: this.#createMarkLine(groups.marks),
					items: groups.marks
				});
			}
			descriptionLines.forEach(line => {
				main_core.Dom.addClass(line.node, ['crm-related-fields-description', 'crm-entity-widget-client-box-position']);
				this.#bindDescriptionLine(line.node, line.items);
				main_core.Dom.append(line.node, wrapper);
			});
			this.#appendLineGroups(wrapper, this.#getLines(groups, communications));
		}
		#getLines(groups, communications) {
			const lines = [];
			const phoneLines = new Map();
			const canEdit = this.#canEdit();
			communications.forEach(({
				key,
				item
			}) => {
				if (key !== PHONE_KEY) {
					lines.push({
						...FieldsView.#line('icon', `${key}:${item.id}`, key, canEdit),
						valueIds: [item.id],
						node: this.#createCommunicationItem(key, item)
					});
					return;
				}
				const lineKey = `${key}:${item.valueType}`;
				let line = phoneLines.get(lineKey);
				if (!line) {
					line = FieldsView.#line('icon', lineKey, key, canEdit);
					phoneLines.set(lineKey, line);
					lines.push(line);
				}
				line.values.push(item);
				line.valueIds.push(item.id);
			});
			phoneLines.forEach(line => {
				if (line.values.length === 1) {
					Object.assign(line, {
						key: `${PHONE_KEY}:${line.values[0].id}`,
						node: this.#createCommunicationItem(PHONE_KEY, line.values[0])
					});
				} else {
					Object.assign(line, {
						node: this.#createCommunicationGroupItem(PHONE_KEY, line.values)
					});
				}
			});
			groups.owners.forEach(item => {
				lines.push({
					...FieldsView.#line('icon', item.name, item.name, this.#canChange(item)),
					node: this.#createOwnerLine(item)
				});
			});
			groups.details.forEach(item => {
				lines.push({
					...FieldsView.#line('detail', item.name, item.name, this.#canChange(item)),
					node: this.#createPair(item)
				});
			});
			return lines;
		}
		static #line(group, key, fieldName, editable) {
			return {
				group,
				key,
				fieldName,
				valueIds: [],
				editable,
				values: [],
				node: null
			};
		}
		#appendLineGroups(container, lines) {
			let groupNode = null;
			let group = null;
			lines.forEach(line => {
				if (line.group !== group) {
					group = line.group;
					groupNode = main_core.Dom.create('div', {
						props: {
							className: 'crm-related-fields-layout-group'
						}
					});
					if (group === 'icon') {
						main_core.Dom.addClass(groupNode, 'crm-related-fields-icon-stack');
					}
					main_core.Dom.append(groupNode, container);
				}
				main_core.Dom.append(this.#createLineRow(line), groupNode);
			});
		}
		#createLineRow(line) {
			const row = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-line-row'
				},
				attrs: {
					'data-line-key': line.key,
					'data-editor-control-type': 'button'
				},
				children: line.node === null ? [] : [line.node]
			});
			this.#rows.push({
				fieldName: line.fieldName,
				valueIds: line.valueIds,
				node: row
			});
			if (!line.editable) {
				return row;
			}
			main_core.Dom.addClass(row, '--editable');
			const open = event => {
				event.preventDefault();
				this.#openField(line.fieldName, row, line.valueIds);
			};
			main_core.Event.bind(row, 'click', event => {
				const target = event.target;
				if (main_core.Type.isElementNode(target) && target.closest(`a, button, ${SHOW_ALL_SELECTOR}`) !== null) {
					return;
				}
				open(event);
			});
			FieldsView.#bindKeyboardOpen(row, open);
			return row;
		}
		static #bindKeyboardOpen(node, open) {
			main_core.Dom.attr(node, 'tabindex', '0');
			main_core.Event.bind(node, 'keydown', event => {
				if (event.target !== node || event.key !== 'Enter' && event.key !== ' ' || event.isComposing) {
					return;
				}
				open(event);
			});
		}
		#bindDescriptionLine(node, items) {
			main_core.Dom.attr(node, 'data-editor-control-type', 'button');
			const names = items.filter(item => this.#canChange(item)).map(item => item.name);
			if (names.length === 0) {
				return;
			}
			main_core.Dom.addClass(node, '--editable');
			main_core.Event.bind(node, 'click', event => {
				const target = event.target;
				const valueNode = main_core.Type.isElementNode(target) ? target.closest('[data-field-name]') : null;
				const name = valueNode === null ? '' : valueNode.getAttribute('data-field-name') ?? '';
				if (valueNode !== null && !names.includes(name)) {
					return;
				}
				event.preventDefault();
				const fieldName = names.includes(name) ? name : names[0];
				this.#openField(fieldName, this.getRowNode(fieldName) ?? node);
			});
		}
		#createHeadLine(items) {
			const line = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-head'
				}
			});
			items.forEach((item, index) => {
				if (index > 0) {
					main_core.Dom.append(main_core.Dom.create('span', {
						props: {
							className: 'crm-related-fields-dot'
						},
						text: ' · '
					}), line);
				}
				main_core.Dom.append(this.#markValueField(FieldsView.#createValueNode(item), item, true), line);
			});
			return line;
		}
		#createMarkLine(items) {
			const line = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-marks'
				}
			});
			items.forEach((item, index) => {
				if (index > 0) {
					line.append(', ');
				}
				if (DIGIT_START.test(item.display)) {
					main_core.Dom.append(this.#markValueField(FieldsView.#createLabelNode(item), item, false), line);
				}
				main_core.Dom.append(this.#markValueField(FieldsView.#createValueNode(item), item, true), line);
			});
			return line;
		}
		#markValueField(node, item, isStop) {
			main_core.Dom.attr(node, 'data-field-name', item.name);
			if (!isStop) {
				return node;
			}
			this.#rows.push({
				fieldName: item.name,
				valueIds: [],
				node
			});
			if (this.#canChange(item)) {
				main_core.Dom.addClass(node, '--editable');
				FieldsView.#bindKeyboardOpen(node, event => {
					event.preventDefault();
					this.#openField(item.name, node);
				});
			}
			return node;
		}
		#createOwnerLine(item) {
			return main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-owner'
				},
				children: [FieldsView.#createOwnerIcon(), FieldsView.#createLinkValueNode(item)]
			});
		}
		static #createOwnerIcon() {
			return main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-owner-icon ui-icon-set --o-person'
				},
				attrs: {
					'aria-hidden': 'true'
				}
			});
		}
		#createPair(item) {
			return main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-inline-pair'
				},
				children: [FieldsView.#createLabelNode(item), FieldsView.#createLinkValueNode(item)]
			});
		}
		#createAddressLine(item) {
			const types = item.settings?.types;
			const addresses = addressListOf(item.value);
			if (!FieldsView.#isLocationInstalled() || !main_core.Type.isPlainObject(types) || Object.keys(types).length === 0 || Object.keys(addresses).length === 0) {
				return this.#createPair(item);
			}
			const control = crm_entityEditor_field_address_base.EntityEditorBaseAddressField.create(`crm-related-fields-address-${main_core.Text.getRandom()}`, {
				showFirstItemOnly: true,
				showAddressTypeInViewMode: true
			});
			control.setMultiple(true);
			control.setTypesList(types);
			control.setValue(addresses);
			this.#addressControls.push(control);
			return main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-address'
				},
				children: [control.layout(false)]
			});
		}
		static #isLocationInstalled() {
			const location = Reflect.get(BX, 'Location');
			return main_core.Type.isObjectLike(location) && !main_core.Type.isUndefined(location.Core) && !main_core.Type.isUndefined(location.Widget);
		}
		#releaseAddressControls() {
			this.#addressControls.forEach(control => control.release());
			this.#addressControls = [];
		}
		static #createLabelNode(item) {
			return main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-label'
				},
				text: `${item.title} `
			});
		}
		static #createValueNode(item) {
			return main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-value'
				},
				text: item.display
			});
		}
		static #createLinkValueNode(item) {
			const link = FieldsView.#linkOf(item.href);
			if (link === null) {
				return FieldsView.#createValueNode(item);
			}
			const newTab = link.outer ? {
				target: '_blank',
				rel: 'noopener noreferrer'
			} : {};
			return main_core.Dom.create('a', {
				props: {
					className: 'crm-related-fields-value-link'
				},
				attrs: {
					href: link.href,
					...newTab
				},
				text: item.display
			});
		}
		static #linkOf(href) {
			const value = href ?? '';
			if (value === '' || CONTROL_CHAR.test(value)) {
				return null;
			}
			if (OUTER_LINK.test(value)) {
				return {
					href: value,
					outer: true
				};
			}
			return INNER_LINK.test(value) ? {
				href: value,
				outer: false
			} : null;
		}
		#createCommunicationItem(key, item) {
			return this.#createCommunicationItemNode(key, item, [this.#createCommunicationValue(key, item)]);
		}
		#createCommunicationGroupItem(key, items) {
			const valueNodes = [];
			items.forEach((item, index) => {
				if (index > 0) {
					valueNodes.push(', ');
				}
				valueNodes.push(this.#createCommunicationValue(key, item));
			});
			const node = this.#createCommunicationItemNode(key, items[0], valueNodes);
			main_core.Dom.addClass(node, 'crm-related-fields-value-group');
			return node;
		}
		#createCommunicationItemNode(key, item, valueNodes) {
			const kind = key === PHONE_KEY ? 'crm-related-fields-value-item-phone' : 'crm-related-fields-value-item-email';
			const node = main_core.Dom.create('div', {
				props: {
					className: `crm-related-fields-value-item ${kind}`
				},
				attrs: {
					'x-ms-format-detection': 'none'
				}
			});
			const icon = this.#getValueTypeIcon(key, item.valueType);
			if (icon !== '') {
				main_core.Dom.append(main_core.Dom.create('span', {
					props: {
						className: `crm-related-fields-value-type ui-icon-set ${icon}`
					},
					attrs: {
						'aria-hidden': 'true'
					}
				}), node);
			}
			node.append(...valueNodes);
			return node;
		}
		#createCommunicationValue(key, item) {
			const text = main_core.Type.isStringFilled(item.value) ? item.value : '';
			if (text === '' || this.#options.communicationsEnabled === false) {
				return main_core.Dom.create('span', {
					props: {
						className: 'crm-related-fields-value'
					},
					text
				});
			}
			const link = main_core.Dom.create('a', {
				props: {
					className: 'crm-related-fields-value-link',
					href: '#'
				},
				text
			});
			main_core.Event.bind(link, 'click', event => {
				event.preventDefault();
				event.stopPropagation();
				this.#options.onValueClick({
					entityKey: this.#options.entityKey,
					fieldName: key,
					valueId: item.id,
					anchor: link
				});
			});
			return link;
		}
		#getValueTypeIcon(key, valueType) {
			const icons = this.#icons[key];
			if (!main_core.Type.isPlainObject(icons)) {
				return '';
			}
			const icon = icons[valueType] ?? icons.OTHER;
			return main_core.Type.isStringFilled(icon) ? icon : '';
		}
		#loadValueTypeIcons() {
			const icons = main_core.Extension.getSettings(EXTENSION_NAME$1).get('valueTypeIcons', {});
			return main_core.Type.isPlainObject(icons) ? icons : {};
		}
		#createAddLine(items) {
			const trigger = main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-add-link crm-related-fields-add-trigger'
				},
				attrs: {
					role: 'button',
					tabindex: '0',
					'aria-haspopup': 'menu',
					'aria-expanded': 'false'
				},
				children: FieldsView.#createAddContent(main_core.Loc.getMessage('CRM_RELATED_FIELDS_ADD_INFO') ?? '')
			});
			const open = event => {
				this.#openAddMenu(trigger, items, event);
			};
			main_core.Event.bind(trigger, 'click', open);
			main_core.Event.bind(trigger, 'keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					open(event);
				}
			});
			return main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-add-line crm-related-fields-add-info'
				},
				attrs: {
					'data-editor-control-type': 'button'
				},
				children: [trigger]
			});
		}
		static #createAddContent(text) {
			return [main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-add-icon ui-icon-set --plus-m'
				},
				attrs: {
					'aria-hidden': 'true'
				}
			}), main_core.Dom.create('span', {
				text
			})];
		}
		#openAddMenu(trigger, items, event) {
			event.preventDefault();
			event.stopPropagation();
			const menuItems = items.map(item => ({
				id: item.name,
				text: this.#titleOf(item.name),
				onclick: (clickEvent, menuItem) => {
					menuItem.getMenuWindow()?.close();
					this.#openField(item.name, trigger);
				}
			}));
			main_popup.MenuManager.destroy(this.#menuId);
			main_popup.MenuManager.show(this.#menuId, trigger, menuItems, {
				autoHide: true,
				offsetTop: 4,
				angle: false,
				focusTrap: {
					initialFocus: 'container'
				},
				events: {
					onPopupShow: () => {
						main_core.Dom.attr(trigger, 'aria-expanded', 'true');
					},
					onPopupClose: () => {
						main_core.Dom.attr(trigger, 'aria-expanded', 'false');
					}
				}
			});
		}
		#openField(fieldName, anchor, valueIds = []) {
			const request = {
				entityKey: this.#options.entityKey,
				fieldName,
				title: this.#titleOf(fieldName),
				anchor
			};
			if (valueIds.length === 1) {
				request.valueId = valueIds[0];
			} else if (valueIds.length > 1) {
				request.valueIds = [...valueIds];
			}
			this.#options.onOpenField(request);
		}
		#titleOf(fieldName) {
			const value = this.#entity?.values.find(item => item.name === fieldName);
			if (value) {
				return value.title;
			}
			if (this.#selectableTitles === null) {
				const fields = this.#entity === null ? [] : this.#options.dataSource.getSelectable(this.#entity.typeId);
				this.#selectableTitles = new Map(fields.map(field => [field.name, field.title]));
			}
			return this.#selectableTitles.get(fieldName) ?? fieldName;
		}
		static #toAddItem(item) {
			return {
				name: item.name,
				fillable: item.editable === true && isKnownType(item.type)
			};
		}
		#canEdit() {
			return this.#entity !== null && this.#entity.canEdit === true && this.#entity.hidden !== true;
		}
		#canChange(item) {
			return this.#canEdit() && item.editable === true && isKnownType(item.type);
		}
		static #warnUnknownType(item) {
			if (!isKnownType(item.type)) {
				console.warn(`${EXTENSION_NAME$1}: the type "${item.type}" of the field ${item.name} is unknown,`, 'the field is read-only');
			}
		}
		static #isEmpty(item) {
			return !main_core.Type.isStringFilled(item.display);
		}
	}

	const ID_SEPARATOR = '::';
	const COLUMN_COUNT = 3;
	const POPUP_WIDTH = 900;
	const POPUP_CLASS_NAME = 'ui-checkbox-list-popup crm-related-fields crm-related-fields-set-popup';
	const ScopeValue = Object.freeze({
		Personal: 'P',
		Custom: 'CUSTOM'
	});
	function getPhrase(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function getScopeNote(scope) {
		if (scope === ScopeValue.Personal) {
			return getPhrase('CRM_RELATED_FIELDS_SCOPE_PERSONAL');
		}
		if (scope === ScopeValue.Custom) {
			return getPhrase('CRM_RELATED_FIELDS_SCOPE_CUSTOM');
		}
		return getPhrase('CRM_RELATED_FIELDS_SCOPE_COMMON');
	}
	function isSameSet(names, other) {
		return names.length === other.length && names.every(name => other.includes(name));
	}
	function isSameList(names, other) {
		return names.length === other.length && names.every((name, index) => other[index] === name);
	}
	function getErrorText(reason) {
		const errors = main_core.Type.isPlainObject(reason) && main_core.Type.isArray(reason.errors) ? reason.errors : [];
		const messages = errors.map(error => main_core.Type.isPlainObject(error) ? error.message : '').filter(message => main_core.Type.isStringFilled(message));
		return messages.length > 0 ? messages.join(' ') : getPhrase('CRM_RELATED_FIELDS_SAVE_ERROR');
	}
	class FieldsSetPopup {
		static #current = null;
		#options;
		#sections;
		#list = null;
		#alert = null;
		#resolve = null;
		#defaultPressed = false;
		#saving = false;
		#closed = false;
		static open(options) {
			if (!main_core.Type.isArrayFilled(options.typeIds)) {
				return Promise.resolve();
			}
			if (FieldsSetPopup.#current) {
				FieldsSetPopup.#current.#destroy();
			}
			const popup = new FieldsSetPopup(options);
			FieldsSetPopup.#current = popup;
			return popup.#show();
		}
		constructor(options) {
			this.#options = options;
			this.#sections = options.typeIds.map(typeId => this.#createSection(typeId));
		}
		#createSection(typeId) {
			const {
				dataSource,
				titles
			} = this.#options;
			const offered = dataSource.getSelectable(typeId);
			const selectable = main_core.Type.isArray(offered) ? offered : [];
			const set = dataSource.getSet(typeId);
			const byName = new Map(selectable.map(item => [item.name, item]));
			const used = new Set();
			const selected = [];
			(main_core.Type.isArray(set) ? set : []).forEach(name => {
				const item = byName.get(name);
				if (item && !used.has(name)) {
					selected.push(item);
					used.add(name);
				}
			});
			const others = selectable.filter(item => {
				if (used.has(item.name)) {
					return false;
				}
				used.add(item.name);
				return true;
			});
			return {
				typeId,
				key: String(typeId),
				title: main_core.Type.isStringFilled(titles?.[typeId]) ? titles[typeId] : String(typeId),
				items: [...selected, ...others],
				initial: selected.map(item => item.name),
				startSet: selectable.filter(item => item.isDefault === true).map(item => item.name)
			};
		}
		#show() {
			return new Promise(resolve => {
				this.#resolve = resolve;
				const list = this.#createList();
				this.#list = list;
				list.show();
				list.getPopup().subscribe('onClose', this.#handleClose);
				this.#appendNote(list.getPopup().getContentContainer());
			});
		}
		#createList() {
			const sections = [];
			const categories = [];
			const options = [];
			this.#sections.forEach(section => {
				sections.push({
					key: section.key,
					title: section.title,
					value: true
				});
				categories.push({
					key: section.key,
					sectionKey: section.key,
					title: section.title
				});
				const marked = new Set(section.initial);
				section.items.forEach(item => {
					options.push({
						id: FieldsSetPopup.#getOptionId(section, item.name),
						title: item.title,
						categoryKey: section.key,
						value: marked.has(item.name),
						defaultValue: item.isDefault === true,
						data: {
							typeId: section.typeId,
							name: item.name
						}
					});
				});
			});
			const lang = {
				title: getPhrase('CRM_RELATED_FIELDS_SET_TITLE'),
				switcher: '',
				placeholder: getPhrase('CRM_RELATED_FIELDS_SET_SEARCH'),
				acceptBtn: getPhrase('CRM_RELATED_FIELDS_SAVE'),
				cancelBtn: getPhrase('CRM_RELATED_FIELDS_SET_CANCEL'),
				defaultBtn: getPhrase('CRM_RELATED_FIELDS_SET_DEFAULT'),
				selectAllBtn: '',
				deselectAllBtn: '',
				emptyStateTitle: getPhrase('CRM_RELATED_FIELDS_SET_EMPTY_TITLE'),
				emptyStateDescription: getPhrase('CRM_RELATED_FIELDS_SET_EMPTY_TEXT'),
				allSectionsDisabledTitle: getPhrase('CRM_RELATED_FIELDS_SET_ALL_HIDDEN')
			};
			return new ui_dialogs_checkboxList.CheckboxList({
				columnCount: COLUMN_COUNT,
				lang,
				sections,
				categories,
				options,
				params: {
					useSearch: true,
					showBackToDefaultSettings: true,
					destroyPopupAfterClose: true,
					closeAfterApply: false
				},
				popupOptions: {
					className: POPUP_CLASS_NAME,
					width: POPUP_WIDTH
				},
				events: {
					onDefault: this.#handleDefault,
					onApply: this.#handleApply,
					onCancel: this.#handleCancel
				}
			});
		}
		static #getOptionId(section, name) {
			return `${section.key}${ID_SEPARATOR}${name}`;
		}
		#appendNote(content) {
			this.#alert = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-set-popup-error'
				},
				attrs: {
					role: 'alert'
				}
			});
			const row = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-set-popup-row'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'crm-related-fields-set-popup-note'
					},
					text: getScopeNote(this.#options.scopeCaption)
				}), this.#alert]
			});
			const footer = content.querySelector('.ui-checkbox-list__footer');
			if (footer) {
				main_core.Dom.insertBefore(row, footer);
			} else {
				main_core.Dom.append(row, content);
			}
		}
		#handleDefault = () => {
			this.#defaultPressed = true;
		};
		#handleCancel = () => {
			this.#closed = true;
		};
		#handleClose = () => {
			this.#closed = true;
		};
		#handleApply = event => {
			if (this.#closed || this.#saving) {
				return;
			}
			const data = event.getData();
			const checked = new Set(main_core.Type.isArray(data?.fields) ? data.fields : []);
			const sets = this.#getChangedSets(checked);
			this.#saving = true;
			this.#showError('');
			const write = Object.keys(sets).length > 0 ? Promise.resolve().then(() => this.#options.dataSource.saveSet(sets)) : Promise.resolve();
			write.then(() => {
				this.#saving = false;
				if (!this.#closed) {
					this.#finish();
				}
			}).catch(reason => {
				this.#saving = false;
				if (!this.#closed) {
					this.#showError(getErrorText(reason));
				}
			});
		};
		#getChangedSets(checked) {
			const sets = {};
			this.#sections.forEach(section => {
				const names = section.items.filter(item => checked.has(FieldsSetPopup.#getOptionId(section, item.name))).map(item => item.name);
				if (this.#defaultPressed && isSameSet(names, section.startSet)) {
					sets[section.typeId] = null;
				} else if (!isSameList(names, section.initial)) {
					sets[section.typeId] = names;
				}
			});
			return sets;
		}
		#showError(message) {
			if (this.#alert) {
				main_core.Dom.adjust(this.#alert, {
					text: message
				});
			}
		}
		#finish() {
			this.#destroy();
			this.#resolve?.();
		}
		#destroy() {
			this.#closed = true;
			this.#list?.destroy();
			this.#list = null;
			if (FieldsSetPopup.#current === this) {
				FieldsSetPopup.#current = null;
			}
		}
	}

	const EXTENSION_NAME = 'crm.entity-editor.field.related-fields';
	const USER_CONTEXT = 'CRM_RELATED_FIELDS_USER';
	const ENTITY_CONTEXT = 'CRM_RELATED_FIELDS_ENTITY';
	const PHONE_CONTEXT = 'CRM_ENTITY_EDITOR_PHONE';
	const PHONE_TYPE = 'PHONE';
	const DIALOG_HEIGHT = 280;
	const MULTIPLE_TYPES = new Set([FieldType.CrmEntity, FieldType.CrmMultifield]);
	const SIDE_LIST_CLASS = 'crm-related-fields-fill-side';
	const CURRENCY_CLASS = 'crm-related-fields-fill-currency';
	const MENU_KEYS = new Set(['Enter', ' ', 'Spacebar', 'ArrowDown', 'ArrowUp', 'F4']);
	const MENU_ROOM_ABOVE = 50;
	const MENU_ROOM_BELOW = 100;
	const NO_NAME = '\u00A0';
	const LIST_LOOK = {
		chevronUp: false,
		keepsFrame: true
	};
	const VALUE_TYPE_LOOK = {
		chevronUp: true,
		keepsFrame: false
	};
	const CURRENCY_LOOK = {
		chevronUp: false,
		keepsFrame: false
	};
	function phrase$1(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function listLabel(code, title) {
		const label = main_core.Loc.getMessage(code, {
			'#TITLE#': title
		});
		return main_core.Type.isStringFilled(label) ? label : title;
	}
	function textOf(value) {
		if (main_core.Type.isArray(value)) {
			return value.map(item => textOf(item)).filter(item => main_core.Type.isStringFilled(item)).join(', ');
		}
		if (main_core.Type.isPlainObject(value)) {
			const object = value;
			return [textOf(object.value), textOf(object.currency)].filter(item => main_core.Type.isStringFilled(item)).join(' ');
		}
		return stringOf(value);
	}
	function listItems(value) {
		return listOf(value).map(item => {
			const option = objectOf(item);
			const itemValue = stringOf(option.value);
			return {
				value: itemValue,
				name: main_core.Type.isNil(option.name) ? itemValue : String(option.name),
				editable: option.editable !== false
			};
		});
	}
	function createAirField(element, options = {}) {
		main_core.Dom.addClass(element, options.multi ? 'ui-system-input-value --multi' : 'ui-system-input-value');
		const container = main_core.Dom.create('div', {
			props: {
				className: 'ui-system-input-container'
			}
		});
		if (options.before) {
			main_core.Dom.append(options.before, container);
		}
		main_core.Dom.append(element, container);
		if (options.icon) {
			main_core.Dom.append(options.icon, container);
		}
		const classNames = ['ui-system-input', `--${ui_system_input.InputDesign.Grey}`, `--${ui_system_input.InputSize.Md}`, options.dropdown ? '--dropdown' : '', options.multi ? '--multi' : '', options.className ?? ''];
		const node = main_core.Dom.create('div', {
			props: {
				className: classNames.filter(className => className !== '').join(' ')
			},
			children: [container]
		});
		main_core.Event.bind(element, 'focus', () => main_core.Dom.addClass(node, '--active'));
		main_core.Event.bind(element, 'blur', () => main_core.Dom.removeClass(node, '--active'));
		return node;
	}
	function createAirIcon(icon, className = '') {
		const classNames = ['ui-icon-set', `--${icon}`, className];
		return main_core.Dom.create('div', {
			props: {
				className: classNames.filter(name => name !== '').join(' ')
			},
			attrs: {
				'aria-hidden': 'true'
			}
		});
	}
	function createInput(value, title, options = {}) {
		const attrs = {
			type: options.type ?? 'text',
			autocomplete: 'off'
		};
		if (options.inputMode) {
			attrs.inputmode = options.inputMode;
		}
		if (options.placeholder) {
			attrs.placeholder = options.placeholder;
		}
		if (title !== '') {
			attrs['aria-label'] = title;
		}
		return main_core.Dom.create('input', {
			props: {
				value
			},
			attrs
		});
	}
	function createTextControl(value, title, options) {
		const field = options.multiline ? main_core.Dom.create('textarea', {
			props: {
				value
			},
			attrs: {
				rows: '3',
				'aria-label': title
			},
			style: {
				resize: 'none'
			}
		}) : createInput(value, title, options);
		return {
			node: createAirField(field, {
				multi: options.multiline === true
			}),
			singleLine: options.multiline !== true,
			readOnly: false,
			focus: () => {
				field.focus();
				field.select();
			},
			getValue: () => field.value,
			destroy: () => {}
		};
	}
	function listMenuOptions(field, narrow, byKeyboard, onClose) {
		const width = field.offsetWidth;
		const top = field.getBoundingClientRect().top;
		const below = document.documentElement.clientHeight - top;
		const options = {
			angle: false,
			maxHeight: top > below ? top - MENU_ROOM_ABOVE : below - MENU_ROOM_BELOW,
			events: {
				onPopupClose: onClose
			}
		};
		if (narrow) {
			options.minWidth = width;
		} else {
			options.width = width;
		}
		if (byKeyboard) {
			options.focusTrap = {
				initialFocus: 'container'
			};
		}
		return options;
	}
	function bindOpenLook(select, field, chevron, look) {
		let looksOpen = false;
		let isPointed = false;
		const showFrame = () => {
			const framed = looksOpen ? look.keepsFrame || isPointed : document.activeElement === select;
			if (framed) {
				main_core.Dom.addClass(field, '--active');
			} else {
				main_core.Dom.removeClass(field, '--active');
			}
		};
		const followOpen = () => {
			if (looksOpen) {
				showFrame();
			}
		};
		main_core.Event.bind(select, 'focus', followOpen);
		main_core.Event.bind(select, 'blur', followOpen);
		main_core.Event.bind(field, 'mouseenter', () => {
			isPointed = true;
			followOpen();
		});
		main_core.Event.bind(field, 'mouseleave', () => {
			isPointed = false;
			followOpen();
		});
		return open => {
			looksOpen = open;
			isPointed = isPointed || field.matches(':hover');
			const up = open && look.chevronUp;
			main_core.Dom.removeClass(chevron, up ? '--chevron-down-l' : '--chevron-top-l');
			main_core.Dom.addClass(chevron, up ? '--chevron-top-l' : '--chevron-down-l');
			showFrame();
		};
	}
	function bindListMenu(select, field, chevron, entries, narrow, look) {
		const menuId = `crm-related-fields-list-${main_core.Text.getRandom().toLowerCase()}`;
		let isDestroyed = false;
		const isOpen = () => main_popup.MenuManager.getMenuById(menuId)?.getPopupWindow().isShown() === true;
		const close = () => main_popup.MenuManager.getMenuById(menuId)?.close();
		const showOpen = bindOpenLook(select, field, chevron, look);
		const choose = value => {
			close();
			select.focus();
			const option = [...select.options].find(item => item.value === value);
			if (option && !option.selected) {
				option.selected = true;
				select.dispatchEvent(new window.Event('input', {
					bubbles: true
				}));
				select.dispatchEvent(new window.Event('change', {
					bubbles: true
				}));
			}
		};
		const handleClose = () => {
			const container = main_popup.MenuManager.getMenuById(menuId)?.getPopupWindow().getPopupContainer();
			const hadFocus = container?.contains(document.activeElement) === true;
			main_popup.MenuManager.destroy(menuId);
			if (hadFocus && !isDestroyed) {
				select.focus();
			}
			showOpen(false);
		};
		const open = byKeyboard => {
			if (isDestroyed) {
				return;
			}
			main_popup.MenuManager.destroy(menuId);
			const items = entries.filter(entry => entry.editable !== false).map(entry => ({
				text: entry.name === '' ? NO_NAME : entry.name,
				onclick: () => choose(entry.value)
			}));
			const scroller = document.scrollingElement;
			const scrollTop = scroller?.scrollTop ?? 0;
			main_popup.MenuManager.show(menuId, field, items, listMenuOptions(field, narrow, byKeyboard, handleClose));
			showOpen(true);
			if (byKeyboard) {
				main_popup.MenuManager.getMenuById(menuId)?.getNavigation().focusFirst();
			}
			if (scroller) {
				scroller.scrollTop = scrollTop;
			}
		};
		main_core.Event.bind(field, 'mousedown', event => {
			if (event.button === 0) {
				event.preventDefault();
				select.focus();
			}
		});
		main_core.Event.bind(field, 'click', () => {
			if (isOpen()) {
				close();
			} else {
				open(false);
			}
		});
		main_core.Event.bind(select, 'keydown', event => {
			if (event.ctrlKey || event.metaKey || event.isComposing || !MENU_KEYS.has(event.key)) {
				return;
			}
			event.preventDefault();
			if (!event.repeat) {
				open(true);
			}
		});
		return () => {
			isDestroyed = true;
			main_popup.MenuManager.destroy(menuId);
			showOpen(false);
		};
	}
	function createSelect(items, value, emptyText, title, look, className = '') {
		const select = main_core.Dom.create('select', {
			attrs: {
				'aria-label': title
			}
		});
		if (emptyText !== null) {
			main_core.Dom.append(main_core.Dom.create('option', {
				props: {
					value: ''
				},
				text: emptyText
			}), select);
		}
		items.forEach(item => {
			main_core.Dom.append(main_core.Dom.create('option', {
				props: {
					value: item.value,
					selected: item.value === value
				},
				text: item.name
			}), select);
		});
		const chevron = createAirIcon('chevron-down-l', 'ui-system-input-dropdown');
		const node = createAirField(select, {
			dropdown: true,
			icon: chevron,
			className
		});
		const entries = emptyText === null ? items : [{
			value: '',
			name: emptyText
		}, ...items];
		return {
			node,
			select,
			destroy: bindListMenu(select, node, chevron, entries, className === SIDE_LIST_CLASS, look)
		};
	}
	function createListControl(descriptor, builder) {
		const value = stringOf(descriptor.value);
		const items = listItems(descriptor.settings.items).filter(item => {
			return item.editable !== false || item.value === value;
		});
		const list = createSelect(items, value, items.some(item => item.value === '') ? null : phrase$1('CRM_RELATED_FIELDS_NOT_SELECTED'), builder.title, LIST_LOOK);
		return {
			node: list.node,
			singleLine: true,
			readOnly: false,
			focus: () => list.select.focus(),
			getValue: () => list.select.value,
			destroy: () => list.destroy()
		};
	}
	function createDateControl(descriptor, builder, withTime) {
		const format = phrase$1(withTime ? 'FORMAT_DATETIME' : 'FORMAT_DATE');
		const field = createInput(stringOf(descriptor.value), builder.title, {
			placeholder: format.replace(/:SS$/, '').toLowerCase()
		});
		const icon = createAirIcon('o-calendar', 'crm-related-fields-fill-calendar');
		const node = createAirField(field, {
			icon,
			className: `crm-related-fields-fill-date${withTime ? ' --with-time' : ''}`
		});
		const openCalendar = () => {
			BX.calendar({
				node,
				field,
				bTime: withTime,
				bHideTime: !withTime,
				callback_after: () => builder.context.onChange?.()
			});
		};
		main_core.Event.bind(field, 'click', openCalendar);
		main_core.Event.bind(icon, 'click', openCalendar);
		return {
			node,
			singleLine: true,
			readOnly: false,
			focus: () => field.focus(),
			getValue: () => field.value,
			destroy: () => {
				const calendar = BX.calendar.get();
				if (calendar.popup && calendar.params?.field === field) {
					calendar.Close();
				}
			}
		};
	}
	function createBooleanControl(descriptor, builder) {
		const list = createSelect([{
			value: 'Y',
			name: phrase$1('CRM_RELATED_FIELDS_YES')
		}, {
			value: 'N',
			name: phrase$1('CRM_RELATED_FIELDS_NO')
		}], descriptor.value === 'Y' ? 'Y' : 'N', null, builder.title, LIST_LOOK);
		return {
			node: list.node,
			singleLine: true,
			readOnly: false,
			focus: () => list.select.focus(),
			getValue: () => list.select.value,
			destroy: () => list.destroy()
		};
	}
	function dialogOptionsOf(options) {
		return options;
	}
	function createSelectorControl(selector, getValue) {
		const node = main_core.Dom.create('div', {
			props: {
				className: 'crm-related-fields-fill-user'
			}
		});
		selector.renderTo(node);
		let dialog = selector.getDialog();
		dialog?.setAutoHideHandler(event => !node.contains(event.target));
		const observer = new ResizeObserver(() => {
			if (dialog?.isOpen()) {
				dialog.adjustPosition();
			}
		});
		observer.observe(selector.getOuterContainer());
		dialog?.subscribe('onDestroy', () => {
			observer.disconnect();
			dialog = null;
		});
		return {
			node,
			singleLine: true,
			readOnly: false,
			focus: () => {
				if (dialog && !dialog.isOpen()) {
					dialog.show();
				}
			},
			getValue,
			destroy: () => {
				observer.disconnect();
				dialog?.destroy();
			}
		};
	}
	const EMPLOYEE = {
		entities: () => [{
			id: 'user',
			options: {
				inviteEmployeeLink: false
			}
		}],
		kept: false
	};
	const RESPONSIBLE = {
		entities: () => [{
			id: 'user',
			options: {
				inviteEmployeeLink: false,
				emailUsers: false,
				inviteGuestLink: false,
				intranetUsersOnly: true
			}
		}, {
			id: 'structure-node',
			options: {
				selectMode: 'usersOnly'
			}
		}],
		kept: true
	};
	function keepChosen(event) {
		event.getData().item.setDeselectable(false);
	}
	function createUserControl(descriptor, builder, kind) {
		const user = objectOf(descriptor.settings.user);
		const userId = main_core.Type.isNil(user.id) || user.id === '' ? null : user.id;
		const current = () => userId === null ? [] : [['user', userId]];
		const notify = () => builder.context.onChange?.();
		const selector = new ui_entitySelector.TagSelector({
			multiple: false,
			deselectable: !kind.kept,
			items: userId === null ? [] : [{
				id: userId,
				entityId: 'user',
				title: stringOf(user.name),
				avatar: stringOf(user.avatar)
			}],
			textBoxWidth: '100%',
			addButtonCaption: phrase$1('CRM_RELATED_FIELDS_SELECT'),
			addButtonCaptionMore: phrase$1('CRM_RELATED_FIELDS_CHANGE'),
			dialogOptions: dialogOptionsOf({
				context: USER_CONTEXT,
				preselectedItems: current(),
				undeselectedItems: kind.kept ? current() : [],
				entities: kind.entities(),
				height: DIALOG_HEIGHT,
				events: kind.kept ? {
					'Item:onBeforeSelect': keepChosen
				} : {}
			}),
			events: {
				onAfterTagAdd: notify,
				onAfterTagRemove: notify
			}
		});
		const control = createSelectorControl(selector, () => {
			const tags = selector.getTags();
			return tags.length > 0 ? String(tags[0].getId()) : '';
		});
		selector.setAddButtonCaptionMore(phrase$1('CRM_RELATED_FIELDS_CHANGE'));
		return control;
	}
	function createEntityControl(descriptor, builder) {
		const items = listOf(descriptor.settings.items).map(item => {
			const option = objectOf(item);
			return {
				entityId: stringOf(option.entityId),
				id: option.id,
				title: stringOf(option.title)
			};
		});
		const preselectedItems = items.map(item => [item.entityId, item.id]);
		const entities = listOf(descriptor.settings.selectorEntities).map(entity => {
			const options = objectOf(entity);
			return {
				...options,
				id: stringOf(options.id),
				dynamicLoad: true,
				dynamicSearch: true
			};
		});
		const notify = () => builder.context.onChange?.();
		const selector = new ui_entitySelector.TagSelector({
			multiple: true,
			textBoxWidth: '100%',
			addButtonCaption: phrase$1('CRM_RELATED_FIELDS_SELECT'),
			addButtonCaptionMore: phrase$1('CRM_RELATED_FIELDS_ADD_MORE'),
			items: items.map(item => ({
				id: item.id,
				entityId: item.entityId,
				title: item.title
			})),
			dialogOptions: dialogOptionsOf({
				context: ENTITY_CONTEXT,
				preselectedItems,
				entities,
				height: DIALOG_HEIGHT
			}),
			events: {
				onAfterTagAdd: notify,
				onAfterTagRemove: notify
			}
		});
		const control = createSelectorControl(selector, () => {
			return selector.getTags().map(tag => String(tag.getId()));
		});
		selector.setAddButtonCaptionMore(phrase$1('CRM_RELATED_FIELDS_ADD_MORE'));
		return control;
	}
	function currencyOf(saved) {
		return saved === '' ? currency_moneyEditor.MoneyEditor.getBaseCurrencyId() : saved;
	}
	function createMoneyControl(descriptor, builder) {
		const money = objectOf(descriptor.value);
		const sum = stringOf(money.value);
		const state = {
			currency: currencyOf(stringOf(money.currency))
		};
		const listed = listItems(descriptor.settings.currencies);
		const currencies = listed.some(item => item.value === state.currency) ? listed : [{
			value: state.currency,
			name: state.currency
		}, ...listed];
		const field = createInput(currency_moneyEditor.MoneyEditor.getFormattedValue(sum, state.currency), builder.title, {
			inputMode: 'decimal'
		});
		const amount = createAirField(field, {
			className: 'crm-related-fields-fill-grow'
		});
		const currency = createSelect(currencies, state.currency, null, listLabel('CRM_RELATED_FIELDS_CURRENCY_ARIA', builder.title), CURRENCY_LOOK, SIDE_LIST_CLASS);
		main_core.Dom.addClass(currency.node, CURRENCY_CLASS);
		const editor = new currency_moneyEditor.MoneyEditor({
			input: field,
			currency: state.currency,
			value: sum,
			callback: () => {}
		});
		editor.changeValue();
		const format = () => editor.formatValue();
		main_core.Event.bind(field, 'input', format);
		main_core.Event.bind(currency.select, 'change', () => {
			state.currency = currency.select.value;
			editor.setCurrency(state.currency);
		});
		return {
			node: main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-fill-row'
				},
				children: [amount, currency.node]
			}),
			singleLine: true,
			readOnly: false,
			focus: () => field.focus(),
			getValue: () => ({
				value: currency_moneyEditor.MoneyEditor.getUnFormattedValue(field.value, state.currency),
				currency: state.currency
			}),
			destroy: () => {
				main_core.Event.unbind(field, 'input', format);
				editor.clean();
				currency.destroy();
			}
		};
	}
	function createMultifieldControl(descriptor, builder) {
		const settings = descriptor.settings;
		const isPhone = settings.multifieldTypeId === PHONE_TYPE;
		const valueId = builder.context.valueId;
		const edited = (main_core.Type.isNil(valueId) ? null : listOf(descriptor.value).map(item => objectOf(item)).find(item => Number(item.id) === valueId)) ?? {};
		const editedId = main_core.Type.isNil(edited.id) ? null : Number(edited.id);
		const state = {
			value: null,
			countryCode: stringOf(edited.countryCode)
		};
		const field = createInput(stringOf(edited.value), builder.title, isPhone ? {
			inputMode: 'tel'
		} : {
			type: 'email'
		});
		let masked = null;
		let flag = null;
		if (isPhone) {
			flag = main_core.Dom.create('span', {
				props: {
					className: 'crm-related-fields-fill-flag'
				}
			});
			const options = {
				node: field,
				flagNode: flag,
				defaultCountry: null,
				forceLeadingPlus: null,
				countryPopupHeight: null,
				countryPopupClassName: null,
				countryTopList: null,
				onInitialize: null,
				isSelectionIndicatorEnabled: true,
				searchDialogContextCode: PHONE_CONTEXT,
				userDefaultCountry: stringOf(settings.defaultCountry) || null,
				savedCountryCode: state.countryCode,
				onChange: event => {
					const countryCode = event.countryCode ?? null;
					state.value = crm_entityEditor_field_phoneNumberInput.PhoneNumberInput.isCountryCodeOnly(event.value, countryCode) ? '' : event.value;
					state.countryCode = event.countryCode || state.countryCode;
					builder.context.onChange?.();
				},
				onCountryChange: event => {
					state.countryCode = event.country || '';
					builder.context.onChange?.();
				}
			};
			try {
				masked = new crm_entityEditor_field_phoneNumberInput.PhoneNumberInput(options);
			} catch {
				masked = null;
				flag = null;
			}
		}
		const valueNode = createAirField(field, {
			before: flag,
			className: `crm-related-fields-fill-grow${flag ? ' crm-related-fields-fill-phone' : ''}`
		});
		const valueType = createSelect(listItems(settings.valueTypes), editedId === null ? stringOf(settings.defaultValueType) : stringOf(edited.valueType), null, listLabel('CRM_RELATED_FIELDS_VALUE_TYPE_ARIA', builder.title), VALUE_TYPE_LOOK, SIDE_LIST_CLASS);
		return {
			node: main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-fill-row --value-with-type'
				},
				children: [valueNode, valueType.node]
			}),
			singleLine: true,
			readOnly: false,
			focus: () => field.focus(),
			getValue: () => {
				const item = {
					...(editedId === null ? {} : {
						id: editedId
					}),
					value: masked && state.value !== null ? state.value : field.value,
					valueType: valueType.select.value
				};
				if (isPhone) {
					item.countryCode = state.countryCode || '';
				}
				return [item];
			},
			destroy: () => {
				masked?.destroy();
				valueType.destroy();
			}
		};
	}
	function createAddressControl(descriptor, builder) {
		const settings = descriptor.settings;
		const requisiteId = Number.parseInt(stringOf(settings.requisiteId), 10) || 0;
		const control = crm_entityEditor_field_address_base.EntityEditorBaseAddressField.create(`crm-related-fields-address-${main_core.Text.getRandom()}`, {
			crmCompatibilityMode: true,
			enableAutocomplete: settings.autocompleteEnabled === true,
			hideDefaultAddressType: true,
			showAddressTypeInViewMode: true,
			addressZoneConfig: objectOf(settings.addressZoneConfig),
			countryId: Number.parseInt(stringOf(settings.countryId), 10) || 0,
			defaultAddressTypeByCategory: Number.parseInt(stringOf(settings.defaultAddressTypeByCategory), 10) || 0
		});
		control.setMultiple(true);
		control.setTypesList(objectOf(settings.types));
		control.setValue(addressListOf(descriptor.value));
		const getValue = () => ({
			requisiteId,
			addresses: listOf(control.getValue()).map(item => objectOf(item)).filter(address => main_core.Type.isStringFilled(address.value)).map(address => ({
				type: stringOf(address.type),
				value: stringOf(address.value)
			}))
		});
		const initial = JSON.stringify(getValue());
		const node = control.layout(true);
		main_core.Event.EventEmitter.subscribe(control, 'onStartLoadAddress', () => builder.context.onSaveLock?.(true));
		main_core.Event.EventEmitter.subscribe(control, 'onAddressLoaded', () => builder.context.onSaveLock?.(false));
		main_core.Event.EventEmitter.subscribe(control, 'onError', () => builder.context.onSaveLock?.(false));
		main_core.Event.EventEmitter.subscribe(control, 'onUpdate', () => builder.context.onChange?.());
		return {
			node,
			singleLine: false,
			readOnly: false,
			focus: () => node.querySelector('input.ui-ctl-textbox')?.focus(),
			getValue,
			isUnchanged: () => JSON.stringify(getValue()) === initial,
			destroy: () => control.release()
		};
	}
	function createReadOnlyControl(descriptor) {
		return {
			node: main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-fill-read-only'
				},
				text: textOf(descriptor.value)
			}),
			singleLine: true,
			readOnly: true,
			focus: () => {},
			getValue: () => descriptor.value,
			isUnchanged: () => true,
			destroy: () => {}
		};
	}
	const FACTORIES = Object.freeze({
		[FieldType.String]: (descriptor, builder) => createTextControl(stringOf(descriptor.value), builder.title, {
			multiline: Number(descriptor.settings.rows) > 1
		}),
		[FieldType.Integer]: (descriptor, builder) => createTextControl(stringOf(descriptor.value), builder.title, {
			inputMode: 'numeric'
		}),
		[FieldType.Double]: (descriptor, builder) => createTextControl(stringOf(descriptor.value), builder.title, {
			inputMode: 'decimal'
		}),
		[FieldType.Boolean]: createBooleanControl,
		[FieldType.Url]: (descriptor, builder) => createTextControl(stringOf(descriptor.value), builder.title, {
			type: 'url',
			placeholder: 'https://'
		}),
		[FieldType.Date]: (descriptor, builder) => createDateControl(descriptor, builder, false),
		[FieldType.Datetime]: (descriptor, builder) => createDateControl(descriptor, builder, true),
		[FieldType.Enumeration]: createListControl,
		[FieldType.CrmStatus]: createListControl,
		[FieldType.Employee]: (descriptor, builder) => createUserControl(descriptor, builder, EMPLOYEE),
		[FieldType.User]: (descriptor, builder) => createUserControl(descriptor, builder, RESPONSIBLE),
		[FieldType.Money]: createMoneyControl,
		[FieldType.CrmEntity]: createEntityControl,
		[FieldType.CrmMultifield]: createMultifieldControl,
		[FieldType.CrmAddress]: createAddressControl
	});
	function isSupported(type, multiple = false) {
		return Object.hasOwn(FACTORIES, type) && (!multiple || MULTIPLE_TYPES.has(type));
	}
	function createControl(descriptor, context = {}) {
		const multiple = descriptor.multiple === true;
		if (!isKnownType(descriptor.type) || multiple && !MULTIPLE_TYPES.has(descriptor.type)) {
			console.warn(`${EXTENSION_NAME}: the type "${descriptor.type}"${multiple ? ' (multiple)' : ''}`, `of the field ${descriptor.name} has no control, the field is read-only`);
		}
		if (!main_core.Type.isBoolean(descriptor.editable)) {
			console.warn(`${EXTENSION_NAME}: the field ${descriptor.name} has no "editable" flag,`, 'the field is read-only');
		}
		if (descriptor.editable !== true || !isSupported(descriptor.type, multiple)) {
			return createReadOnlyControl(descriptor);
		}
		return FACTORIES[descriptor.type](descriptor, {
			title: descriptor.title,
			context
		});
	}

	const REFERENCE_WIDTH = 360;
	const VIEWPORT_MARGIN = 16;
	const NARROW_CONTROL_CLASS = 'crm-related-fields-fill-date';
	const NARROW_WINDOW_CLASS = '--narrow-control';
	const LOADER_BAR_WIDTH = 0;
	const LOADER_BAR_HEIGHT = 34;
	const LOADER_BAR_RADIUS = 8;
	const SINGLE_LINE_FIELDS = new Set(['INPUT', 'SELECT']);
	const FOCUSABLE = ['a[href]', 'button:not([disabled])', 'input:not([type="hidden"])', 'select', 'textarea', '[tabindex]:not([tabindex="-1"])'].join(', ');
	function phrase(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function refusalText(reason) {
		const errors = main_core.Type.isPlainObject(reason) ? reason.errors : null;
		if (!main_core.Type.isArray(errors)) {
			return '';
		}
		return errors.map(error => main_core.Type.isPlainObject(error) ? error.message : '').filter(message => main_core.Type.isStringFilled(message)).join(' ');
	}
	function buttonOptionsOf(options) {
		return options;
	}
	function isInDocument(node) {
		return main_core.Type.isElementNode(node) && document.body.contains(node);
	}
	function focusNode(node) {
		if (!isInDocument(node)) {
			return false;
		}
		const target = node.matches(FOCUSABLE) ? node : node.querySelector(FOCUSABLE);
		target?.focus();
		return target !== null && document.activeElement === target;
	}
	class FieldWindow {
		static #current = null;
		#options;
		#popupId;
		#descriptor = null;
		#control = null;
		#popup = null;
		#boundTo = null;
		#contentNode = null;
		#bodyNode = null;
		#bodyObserver = null;
		#loaderNode = null;
		#errorNode = null;
		#closeButton = null;
		#saveButton = null;
		#isSaving = false;
		#isSaved = false;
		#isSaveLocked = false;
		#isReleased = false;
		constructor(options) {
			this.#options = options;
			this.#popupId = `crm-related-fields-fill-${main_core.Text.getRandom().toLowerCase()}`;
		}
		static open(options) {
			const current = FieldWindow.#current;
			if (current !== null && current.#popup?.isShown() === true) {
				current.#focusInside();
				return current;
			}
			current?.close();
			const fieldWindow = new FieldWindow(options);
			FieldWindow.#current = fieldWindow;
			fieldWindow.#load();
			return fieldWindow;
		}
		close() {
			if (this.#popup !== null) {
				this.#popup.close();
			} else if (FieldWindow.#current === this) {
				FieldWindow.#current = null;
			}
		}
		#load() {
			const {
				dataSource,
				entityKey
			} = this.#options;
			this.#show();
			dataSource.loadDescriptors(entityKey).then(descriptors => this.#handleDescriptors(descriptors)).catch(reason => {
				if (this.#isLive()) {
					this.#showLoadError(refusalText(reason));
				}
			});
		}
		#handleDescriptors(descriptors) {
			if (!this.#isLive()) {
				return;
			}
			const {
				fieldName
			} = this.#options;
			const descriptor = main_core.Type.isArray(descriptors) ? descriptors.find(item => item.name === fieldName) : undefined;
			if (descriptor) {
				this.#setDescriptor(descriptor);
				this.#fillControl();
			} else {
				this.#showLoadError('');
			}
		}
		#isLive() {
			return FieldWindow.#current === this && this.#popup !== null;
		}
		#setDescriptor(descriptor) {
			this.#descriptor = main_core.Runtime.clone(descriptor);
		}
		#fillControl() {
			const popup = this.#popup;
			if (popup === null || this.#bodyNode === null || this.#descriptor === null) {
				return;
			}
			const active = document.activeElement;
			const keepFocus = active !== null && popup.getPopupContainer().contains(active) && active !== this.#closeButton;
			const control = this.#createControl(this.#descriptor);
			this.#control = control;
			main_core.Dom.remove(this.#loaderNode);
			this.#loaderNode = null;
			main_core.Dom.prepend(control.node, this.#bodyNode);
			main_core.Dom.attr(this.#bodyNode, 'aria-busy', null);
			this.#saveButton?.setDisabled(this.#isSaveLocked || control.readOnly);
			this.#fitWidth(control);
			this.#adjustPosition();
			if (!keepFocus) {
				control.focus();
			}
		}
		#fitWidth(control) {
			const popup = this.#popup;
			if (popup === null || !main_core.Dom.hasClass(control.node, NARROW_CONTROL_CLASS)) {
				return;
			}
			popup.setMinWidth(null);
			main_core.Dom.addClass(popup.getPopupContainer(), NARROW_WINDOW_CLASS);
		}
		#createControl(descriptor) {
			const {
				valueId
			} = this.#options;
			return createControl(descriptor, {
				...(main_core.Type.isNumber(valueId) ? {
					valueId
				} : {}),
				onSaveLock: locked => this.#setSaveLocked(locked)
			});
		}
		#setSaveLocked(locked) {
			this.#isSaveLocked = locked;
			this.#saveButton?.setDisabled(locked || this.#control === null || this.#control.readOnly);
		}
		#showLoadError(text) {
			if (this.#popup === null) {
				return;
			}
			main_core.Dom.remove(this.#loaderNode);
			this.#loaderNode = null;
			main_core.Dom.attr(this.#bodyNode, 'aria-busy', null);
			this.#showError(text === '' ? phrase('CRM_RELATED_FIELDS_LOAD_ERROR') : text);
		}
		#show() {
			this.#loaderNode = FieldWindow.#createLoader();
			this.#errorNode = main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-fill-error'
				},
				attrs: {
					role: 'alert'
				},
				style: {
					display: 'none'
				}
			});
			const closeButton = this.#createCloseButton();
			this.#closeButton = closeButton;
			const saveButton = FieldWindow.#createButton('CRM_RELATED_FIELDS_SAVE', ui_buttons.AirButtonStyle.FILLED, () => this.#submit());
			saveButton.setDisabled(true);
			this.#saveButton = saveButton;
			const cancelButton = FieldWindow.#createButton('CRM_RELATED_FIELDS_CANCEL', ui_buttons.AirButtonStyle.OUTLINE, () => this.close());
			const footer = main_core.Dom.create('footer', {
				props: {
					className: 'ui-system-dialog__footer'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'ui-system-dialog__center-buttons'
					},
					children: [saveButton.render(), cancelButton.render()]
				})]
			});
			const body = main_core.Dom.create('div', {
				props: {
					className: 'ui-system-dialog__content'
				},
				attrs: {
					'aria-busy': 'true'
				},
				children: [this.#loaderNode, this.#errorNode]
			});
			this.#bodyNode = body;
			const content = main_core.Dom.create('div', {
				props: {
					className: 'ui-system-dialog__content-wrapper crm-related-fields-fill'
				},
				children: [this.#createHeader(closeButton), body, footer]
			});
			main_core.Event.bind(content, 'keydown', this.#handleKeyDown);
			this.#contentNode = content;
			this.#fitHeight();
			const anchor = this.#options.returnFocusTo;
			this.#boundTo = isInDocument(anchor) ? anchor : null;
			this.#popup = new main_popup.Popup({
				id: this.#popupId,
				className: ['ui-system-dialog', `--bg-${ui_system_dialog.DialogBackground.default}`, 'crm-related-fields', 'crm-related-fields-fill-popup'].join(' '),
				bindElement: this.#boundTo,
				content,
				noAllPaddings: true,
				contentBackground: 'transparent',
				minWidth: REFERENCE_WIDTH,
				maxWidth: FieldWindow.#getMostWidth(),
				offsetTop: 4,
				closeIcon: false,
				closeByEsc: true,
				autoHide: false,
				focusTrap: true,
				ariaLabelledBy: this.#getTitleId(),
				events: {
					onAfterPopupShow: () => this.#focusInside(),
					onPopupClose: () => this.#handleClose(),
					onPopupDestroy: () => this.#release(),
					onBeforeAdjustPosition: event => this.#keepInViewport(event)
				}
			});
			this.#popup.show();
			main_core.Event.bind(window, 'resize', this.#handleWindowResize);
			this.#bodyObserver = new ResizeObserver(() => this.#adjustPosition());
			this.#bodyObserver.observe(body);
		}
		#fitHeight() {
			const height = Math.max(window.innerHeight - 2 * VIEWPORT_MARGIN, 0);
			main_core.Dom.style(this.#contentNode, 'max-height', `${height}px`);
		}
		#handleWindowResize = () => {
			this.#fitHeight();
			this.#popup?.setMaxWidth(FieldWindow.#getMostWidth());
			this.#adjustPosition();
		};
		static #getVisibleWidth() {
			return Math.min(window.innerWidth, document.documentElement.clientWidth);
		}
		static #getMostWidth() {
			return Math.max(FieldWindow.#getVisibleWidth() - 2 * VIEWPORT_MARGIN, 0);
		}
		#keepSideways(left, width) {
			const field = this.#boundTo;
			const start = isInDocument(field) ? field.getBoundingClientRect().left + window.scrollX : left;
			const viewLeft = window.scrollX;
			const viewRight = viewLeft + FieldWindow.#getVisibleWidth();
			if (start + width > viewRight - VIEWPORT_MARGIN) {
				return Math.max(viewRight - VIEWPORT_MARGIN - width, viewLeft + VIEWPORT_MARGIN);
			}
			return start < viewLeft ? viewLeft + VIEWPORT_MARGIN : start;
		}
		#keepInViewport(event) {
			const container = this.#popup?.getPopupContainer();
			if (!container) {
				return;
			}
			event.left = this.#keepSideways(event.left, container.offsetWidth);
			if (!this.#isFieldSeen()) {
				return;
			}
			const height = container.offsetHeight;
			const viewTop = window.scrollY;
			const viewBottom = viewTop + window.innerHeight;
			let top = event.top;
			if (event.top + height > viewBottom) {
				top = Math.max(viewBottom - VIEWPORT_MARGIN - height, viewTop + VIEWPORT_MARGIN);
			} else if (event.top < viewTop) {
				top = viewTop + VIEWPORT_MARGIN;
			}
			event.top = top;
		}
		#isFieldSeen() {
			const field = this.#boundTo;
			if (!isInDocument(field)) {
				return true;
			}
			const box = field.getBoundingClientRect();
			return box.bottom > 0 && box.top < window.innerHeight;
		}
		#getTitleId() {
			return `${this.#popupId}-title`;
		}
		#createHeader(closeButton) {
			const {
				title,
				fieldName
			} = this.#options;
			const headline = ui_system_typography.Headline.render(main_core.Type.isStringFilled(title) ? title : fieldName, {
				size: 'sm'
			});
			main_core.Dom.attr(headline, 'id', this.#getTitleId());
			return main_core.Dom.create('header', {
				props: {
					className: 'ui-system-dialog__header'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'ui-system-dialog__header-left'
					},
					children: [headline]
				}), closeButton]
			});
		}
		static #createButton(textCode, style, onClick) {
			const button = new ui_buttons.Button(buttonOptionsOf({
				text: phrase(textCode),
				useAirDesign: true,
				style,
				size: ui_buttons.ButtonSize.MEDIUM
			}));
			main_core.Event.bind(button.render(), 'click', onClick);
			return button;
		}
		#createCloseButton() {
			const button = main_core.Dom.create('button', {
				props: {
					className: 'ui-system-dialog__header-close-btn',
					type: 'button'
				},
				attrs: {
					'aria-label': phrase('CRM_RELATED_FIELDS_WINDOW_CLOSE_ARIA')
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'ui-icon-set --cross-l'
					},
					attrs: {
						'aria-hidden': 'true'
					}
				})]
			});
			main_core.Event.bind(button, 'click', () => this.close());
			return button;
		}
		static #createLoader() {
			return main_core.Dom.create('div', {
				props: {
					className: 'crm-related-fields-loader'
				},
				attrs: {
					role: 'progressbar',
					'aria-label': phrase('CRM_RELATED_FIELDS_LOADING_ARIA')
				},
				children: [ui_system_skeleton.Line(LOADER_BAR_WIDTH, LOADER_BAR_HEIGHT, LOADER_BAR_RADIUS)]
			});
		}
		#focusInside() {
			if (this.#control !== null && !this.#control.readOnly) {
				this.#control.focus();
			} else {
				this.#closeButton?.focus();
			}
		}
		#handleKeyDown = event => {
			const control = this.#control;
			const target = event.target;
			if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented || control === null || !main_core.Type.isElementNode(target)) {
				return;
			}
			const element = target;
			if (!control.node.contains(element)) {
				return;
			}
			const isSave = element.tagName === 'TEXTAREA' ? event.ctrlKey || event.metaKey : control.singleLine && SINGLE_LINE_FIELDS.has(element.tagName);
			if (isSave) {
				event.preventDefault();
				this.#submit();
			}
		};
		#submit() {
			const control = this.#control;
			if (this.#isSaving || this.#isSaveLocked || control === null || control.readOnly) {
				return;
			}
			this.#showError('');
			if (main_core.Type.isFunction(control.isUnchanged) && control.isUnchanged()) {
				this.close();
				return;
			}
			this.#isSaving = true;
			this.#saveButton?.setWaiting(true);
			const {
				dataSource,
				entityKey,
				fieldName,
				valueId
			} = this.#options;
			const knownIds = main_core.Type.isNumber(valueId) ? [] : this.#getValueIds(this.#findEntity());
			dataSource.saveField(entityKey, {
				[fieldName]: control.getValue()
			}).then(entity => this.#handleSaved(entity, knownIds)).catch(reason => this.#handleSaveError(reason));
		}
		#findEntity() {
			const {
				dataSource,
				entityKey
			} = this.#options;
			return dataSource.getEntities().find(entity => entity.key === entityKey) ?? null;
		}
		#getValueIds(entity) {
			const multifields = main_core.Type.isPlainObject(entity) ? entity.multifields : null;
			const list = main_core.Type.isPlainObject(multifields) ? multifields[this.#options.fieldName] : null;
			return main_core.Type.isArray(list) ? list.map(item => item.id) : [];
		}
		#handleSaved(entity, knownIds) {
			this.#isSaving = false;
			this.#isSaved = true;
			this.close();
			const view = FieldsView.findLive(this.#options.entityKey);
			view?.refresh();
			this.#focusAfterSave(view, this.#getSavedValueId(entity, knownIds));
		}
		#getSavedValueId(entity, knownIds) {
			const {
				valueId
			} = this.#options;
			if (main_core.Type.isNumber(valueId)) {
				return valueId;
			}
			return this.#getValueIds(entity).find(id => !knownIds.includes(id));
		}
		#focusAfterSave(view, valueId) {
			const {
				fieldName,
				returnFocusTo
			} = this.#options;
			const nodes = view === null ? [] : [view.getRowNode(fieldName, valueId), view.getAddInfoNode(), view.getNameNode()];
			[...nodes, returnFocusTo].some(node => focusNode(node));
		}
		#handleSaveError(reason) {
			this.#isSaving = false;
			if (this.#popup === null) {
				return;
			}
			this.#saveButton?.setWaiting(false);
			const text = refusalText(reason);
			this.#showError(text === '' ? phrase('CRM_RELATED_FIELDS_SAVE_ERROR') : text);
			this.#control?.focus();
		}
		#showError(text) {
			if (this.#errorNode === null) {
				return;
			}
			this.#errorNode.textContent = text;
			main_core.Dom.style(this.#errorNode, 'display', text === '' ? 'none' : null);
			this.#adjustPosition();
		}
		#getAnchors() {
			const {
				entityKey,
				fieldName,
				valueId,
				returnFocusTo
			} = this.#options;
			const view = FieldsView.findLive(entityKey);
			const nodes = view === null ? [] : [view.getRowNode(fieldName, valueId), view.getAddInfoNode(), view.getNameNode()];
			return [returnFocusTo, ...nodes];
		}
		#adjustPosition() {
			const popup = this.#popup;
			if (popup === null) {
				return;
			}
			const anchor = this.#getAnchors().find(node => isInDocument(node)) ?? null;
			if (anchor !== null && anchor !== this.#boundTo) {
				popup.setBindElement(anchor);
				this.#boundTo = anchor;
			}
			popup.adjustPosition({
				forceBindPosition: true
			});
		}
		#release() {
			if (this.#isReleased) {
				return;
			}
			this.#isReleased = true;
			this.#popup = null;
			main_core.Event.unbind(window, 'resize', this.#handleWindowResize);
			this.#bodyObserver?.disconnect();
			this.#bodyObserver = null;
			this.#control?.destroy();
			if (FieldWindow.#current === this) {
				FieldWindow.#current = null;
			}
		}
		#handleClose() {
			const popup = this.#popup;
			this.#release();
			if (!this.#isSaved) {
				this.#getAnchors().some(node => focusNode(node));
			}
			if (popup !== null) {
				setTimeout(() => popup.destroy(), 0);
			}
		}
	}

	exports.FieldWindow = FieldWindow;
	exports.FieldsSetPopup = FieldsSetPopup;
	exports.FieldsView = FieldsView;

})(this.BX.Crm.RelatedFields = this.BX.Crm.RelatedFields || {}, BX, BX.Main, window, BX.Crm, BX.UI, BX.UI, BX.UI.System, BX.UI.System, BX.UI.System.Typography, BX.UI.EntitySelector, BX.UI.System.Input, BX, BX, BX.Currency, BX.Crm);
//# sourceMappingURL=related-fields.bundle.js.map
