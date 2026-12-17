/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	/* eslint-disable no-underscore-dangle, @bitrix24/bitrix24-rules/no-pseudo-private */


	// the form of the settings of a system field is needed only once the settings are opened, so it is not
	// a part of what every card of the module downloads
	const SYSTEM_FIELD_EXTENSION = 'crm.entity-editor.system-field-configurator';
	let systemFieldExtension = null;
	let systemFieldExtensionLoading = null;

	/**
	 * @memberOf BX.Crm
	 */
	class EntityConfigurationManager extends BX.UI.EntityConfigurationManager {
		/**
		 * Returns a promise when the form of the field is not ready yet and null when it may be built right away.
		 * The promise is always fulfilled: a failed load leaves the base form of the module ui to the field.
		 *
		 * @param {Object} params
		 *
		 * @returns {?Promise}
		 */
		loadFieldConfigurator(params) {
			if (systemFieldExtension || !this.isSystemFieldConfiguration(params)) {
				return null;
			}
			if (!systemFieldExtensionLoading) {
				systemFieldExtensionLoading = main_core.Runtime.loadExtension(SYSTEM_FIELD_EXTENSION).then(exports => {
					if (!main_core.Type.isFunction(exports?.createSystemFieldConfigurator)) {
						throw new TypeError(`EntityConfigurationManager: The extension "${SYSTEM_FIELD_EXTENSION}" is not loaded.`);
					}
					systemFieldExtension = exports;
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					systemFieldExtensionLoading = null;
				});
			}
			return systemFieldExtensionLoading;
		}

		/**
		 * Whether the field gets the form of the settings of a system field (getSimpleFieldConfigurator):
		 * the choice of createFieldConfigurator of the base class repeated.
		 *
		 * @param {Object} params
		 *
		 * @returns {boolean}
		 */
		isSystemFieldConfiguration(params) {
			const child = BX.prop.get(params, 'field', null);
			if (!child) {
				return false;
			}
			const userFieldManager = this._editor.getUserFieldManager();
			return !(child.getType() === 'userField' && (userFieldManager ? userFieldManager.isModificationEnabled() : false));
		}

		/**
		 * @param {Object} params
		 * @param {Object} parent
		 *
		 * @returns {BX.UI.EntityEditorFieldConfigurator}
		 *
		 * @override
		 */
		getSimpleFieldConfigurator(params, parent) {
			if (!main_core.Type.isPlainObject(params)) {
				throw new TypeError('EntityConfigurationManager: The "params" argument must be object.');
			}
			let typeId = '';
			const {
				field: child,
				mandatoryConfigurator,
				visibilityConfigurator
			} = params;
			if (child) {
				typeId = child.getType();
				child.setVisible(false);
			} else {
				typeId = BX.prop.get(params, 'typeId', BX.UI.EntityUserFieldType.string);
			}
			const fieldConfiguratorOptions = {
				editor: this._editor,
				schemeElement: null,
				model: parent._model,
				mode: BX.UI.EntityEditorMode.edit,
				parent,
				typeId,
				field: child,
				mandatoryConfigurator,
				visibilityConfigurator
			};
			if (systemFieldExtension) {
				this._fieldConfigurator = systemFieldExtension.createSystemFieldConfigurator(fieldConfiguratorOptions);
			} else {
				// the form was requested before its extension is loaded (a section that does not wait for
				// loadFieldConfigurator) or the extension failed to load: the field keeps the base form
				this.loadFieldConfigurator(params);
				this._fieldConfigurator = BX.UI.EntityEditorFieldConfigurator.create('', fieldConfiguratorOptions);
			}
			return this._fieldConfigurator;
		}

		/**
		 * @param {Object} params
		 * @param {Object} parent
		 *
		 * @returns { BX.UI.EntityEditorUserFieldConfigurator}
		 *
		 * @override
		 */
		getUserFieldConfigurator(params, parent) {
			if (!main_core.Type.isPlainObject(params)) {
				throw 'EntityConfigurationManager: The "params" argument must be object.';
			}
			let typeId = '';
			let field = BX.prop.get(params, 'field', null);
			if (field) {
				if (!(field instanceof BX.UI.EntityEditorUserField)) {
					throw 'EntityConfigurationManager: The "field" param must be EntityEditorUserField.';
				}
				typeId = field.getFieldType();
				field.setVisible(false);
			} else {
				typeId = BX.prop.get(params, 'typeId', BX.UI.EntityUserFieldType.string);
			}
			let tooltipConfigurator = null;
			if (params?.enableTooltipConfigurator) {
				tooltipConfigurator = new BX.UI.EntityEditorUfConfigurators.TooltipConfigurator(this.id, this._editor, field);
			}
			if (typeId === 'resourcebooking') {
				let options = {
					parent,
					typeId,
					field,
					tooltipConfigurator,
					editor: this._editor,
					schemeElement: null,
					model: parent.getModel(),
					mode: BX.UI.EntityEditorMode.edit,
					showAlways: true,
					enableMandatoryControl: BX.prop.getBoolean(params, 'enableMandatoryControl', true),
					mandatoryConfigurator: params.mandatoryConfigurator
				};
				if (BX.Calendar && BX.type.isFunction(BX.Calendar.ResourcebookingUserfield)) {
					return BX.Calendar.ResourcebookingUserfield.getCrmFieldConfigurator('', options);
				} else if (BX.Calendar && BX.Calendar.UserField && BX.Calendar.UserField.EntityEditorUserFieldConfigurator) {
					return BX.Calendar.UserField.EntityEditorUserFieldConfigurator.create('', options);
				}
			} else {
				return BX.Crm.EntityEditorUserFieldConfigurator.create('', {
					parent,
					typeId,
					field,
					tooltipConfigurator,
					editor: this._editor,
					schemeElement: null,
					model: parent.getModel(),
					mode: BX.UI.EntityEditorMode.edit,
					mandatoryConfigurator: params.mandatoryConfigurator,
					visibilityConfigurator: params.visibilityConfigurator,
					showAlways: true
				});
			}
		}
		getTypeInfos() {
			let typeInfos = super.getTypeInfos();
			let ufAddRestriction = this._editor.getRestriction('userFieldAdd');
			let ufResourceBookingRestriction = this._editor.getRestriction('userFieldResourceBooking');
			if (ufAddRestriction && !ufAddRestriction['isPermitted'] && ufAddRestriction['restrictionCallback']) {
				for (let i = 0, length = typeInfos.length; i < length; i++) {
					typeInfos[i].callback = function () {
						eval(ufAddRestriction['restrictionCallback']);
					};
				}
			} else if (ufResourceBookingRestriction && !ufResourceBookingRestriction['isPermitted'] && ufResourceBookingRestriction['restrictionCallback']) {
				for (let j = 0; j < typeInfos.length; j++) {
					if (typeInfos[j].name === 'resourcebooking') {
						typeInfos[j].callback = function () {
							eval(ufResourceBookingRestriction['restrictionCallback']);
						};
					}
				}
			}
			return typeInfos;
		}
		static create(id, settings) {
			const self = new this();
			self.initialize(id, settings);
			return self;
		}
	}

	exports.EntityConfigurationManager = EntityConfigurationManager;

})(this.BX.Crm = this.BX.Crm || {}, BX);
//# sourceMappingURL=field-configurator.bundle.js.map
