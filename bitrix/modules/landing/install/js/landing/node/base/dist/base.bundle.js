/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
(function (exports) {
	'use strict';

	// BX.Landing.Utils is read at module scope below, so landing.utils must be
	// loaded before this bundle: the import declares that order in config.php rel.
	var isFunction = BX.Landing.Utils.isFunction;
	var isString = BX.Landing.Utils.isString;
	var isPlainObject = BX.Landing.Utils.isPlainObject;
	var isArray = BX.Landing.Utils.isArray;
	var bind = BX.Landing.Utils.bind;
	var proxy = BX.Landing.Utils.proxy;
	var data = BX.Landing.Utils.data;
	var Base = /*#__PURE__*/function () {
		function Base(options) {
			babelHelpers.classCallCheck(this, Base);
			this.node = options.node;
			this.manifest = isPlainObject(options.manifest) ? options.manifest : {};
			this.selector = isString(options.selector) ? options.selector : '';
			this.onChangeHandler = isFunction(options.onChange) ? options.onChange : function () {};
			this.onDesignShow = isFunction(options.onDesignShow) ? options.onDesignShow : function () {};
			this.changeOptionsHandler = isFunction(options.onChangeOptions) ? options.onChangeOptions : function () {};
			this.onDocumentClick = proxy(this.onDocumentClick, this);
			this.onDocumentKeydown = proxy(this.onDocumentKeydown, this);

			// Bind on document events
			bind(document, 'click', this.onDocumentClick);
			bind(document, 'keydown', this.onDocumentKeydown);

			// Make manifest as reed only
			Object.freeze(this.manifest);

			// Add selector attribute
			this.node.dataset.selector = this.selector;
			if (this.isAllowInlineEdit()) {
				this.onAllowInlineEdit();
			}
		}

		/**
		 * Handles document click event
		 * @param {MouseEvent} event
		 */
		return babelHelpers.createClass(Base, [{
			key: "onDocumentClick",
			value: function onDocumentClick(event) {}

			/**
			 * Handles document keydown event
			 * @param {KeyboardEvent} event
			 */
		}, {
			key: "onDocumentKeydown",
			value: function onDocumentKeydown(event) {
				if (event.keyCode === 27) {
					this.onEscapePress(event);
				}
			}

			/**
			 * Handles escape press event
			 * @param {KeyboardEvent} [event]
			 */
		}, {
			key: "onEscapePress",
			value: function onEscapePress(event) {}

			/**
			 * Gets field for editor form
			 * @abstract
			 * @return {?BX.Landing.UI.Field.BaseField}
			 */
		}, {
			key: "getField",
			value: function getField() {
				throw new Error('Must be implemented by subclass');
			}

			/**
			 * Shows node content editor
			 */
		}, {
			key: "showEditor",
			value: function showEditor() {}

			/**
			 * Hides node content editor
			 */
		}, {
			key: "hideEditor",
			value: function hideEditor() {}

			/**
			 * Handles allow inline edit event
			 */
		}, {
			key: "onAllowInlineEdit",
			value: function onAllowInlineEdit() {}

			/**
			 * Checks that allow inline edit
			 * @return {boolean}
			 */
		}, {
			key: "isAllowInlineEdit",
			value: function isAllowInlineEdit() {
				return this.manifest.allowInlineEdit !== false;
			}

			/**
			 * Checks that this node is grouped
			 * @return {boolean}
			 */
		}, {
			key: "isGrouped",
			value: function isGrouped() {
				return typeof this.manifest.group === 'string' && this.manifest.group.length > 0;
			}

			/**
			 * Sets node value
			 * @abstract
			 * @param {*} value
			 * @param {?boolean} [preventSave = false]
			 * @param {?boolean} [preventHistory = false]
			 * @return void
			 */
		}, {
			key: "setValue",
			value: function setValue(value, preventSave, preventHistory) {
				throw new Error('Must be implemented by subclass');
			}

			/**
			 * Gets value
			 * @abstract
			 * @return {string|object}
			 */
		}, {
			key: "getValue",
			value: function getValue() {
				throw new Error('Must be implemented by subclass');
			}

			/**
			 * Gets additional values
			 * @return {*}
			 */
		}, {
			key: "getAdditionalValue",
			value: function getAdditionalValue() {
				var _this = this;
				if (isPlainObject(this.manifest.extend) && isArray(this.manifest.extend.attrs)) {
					return this.manifest.extend.attrs.reduce(function (accumulator, key) {
						return accumulator[key] = data(_this.node, key), accumulator;
					}, {});
				}
				return {};
			}

			/**
			 * Handles content change event and calls external onChange handler
			 * @param {?boolean} [preventHistory = false]
			 */
		}, {
			key: "onChange",
			value: function onChange(preventHistory) {
				this.onChangeHandler.apply(null, [this, preventHistory]);
			}

			/**
			 * Gets node index
			 * @return {int}
			 */
		}, {
			key: "getIndex",
			value: function getIndex() {
				var index = parseInt(this.selector.split('@')[1], 10);
				index = index === index ? index : 0;
				return index;
			}

			/**
			 * Prevents save
			 * @param {boolean} value
			 */
		}, {
			key: "preventSave",
			value: function preventSave(value) {
				this.isSavePreventedValue = value;
			}

			/**
			 * Checks that save is prevented
			 * @return {boolean}
			 */
		}, {
			key: "isSavePrevented",
			value: function isSavePrevented() {
				return !!this.isSavePreventedValue;
			}

			/**
			 * Gets current block
			 * @return {number|*}
			 */
		}, {
			key: "getBlock",
			value: function getBlock() {
				return BX.Landing.PageObject.getBlocks().getByChildNode(this.node);
			}
		}]);
	}();
	BX.Landing.Base = Base;
	BX.Landing.Base.storage = [];

	exports.Base = Base;

})(this.BX.Landing.Node = this.BX.Landing.Node || {});
//# sourceMappingURL=base.bundle.js.map
