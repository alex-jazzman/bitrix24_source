/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.UI = this.BX.Landing.UI || {};
(function (exports, landing_ui_field_basefield, main_core, main_core_events, landing_ui_component_internal, landing_ui_panel_base) {
	'use strict';

	var _templateObject, _templateObject2;
	function _callSuper(t, o, e) { return o = babelHelpers.getPrototypeOf(o), babelHelpers.possibleConstructorReturn(t, o.apply(t, e) || t); }
	// Patched after build: super() initialises the given `this`; legacy heirs steal these constructors via .apply().
	function _superPropGet(t, o, e, r) { var p = babelHelpers.get(babelHelpers.getPrototypeOf(t.prototype ), o, e); return 2 & r && "function" == typeof p ? function (t) { return p.apply(e, t); } : p; }
	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration(e, a), a.add(e); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var NBSP = "\xA0";
	var NBSP_ENTITY_PATTERN = /&(?:amp;)*(?:nbsp|#160|#x0*a0);/gi;
	var EDGE_REGULAR_WHITESPACE_PATTERN = /^[\t\n\r ]+|[\t\n\r ]+$/g;
	var _TextField_brand = /*#__PURE__*/new WeakSet();
	var TextField = /*#__PURE__*/function (_BaseField) {
		function TextField(options) {
			var _this$options$footerT;
			var _this;
			babelHelpers.classCallCheck(this, TextField);
			_this = _callSuper(this, TextField, [options]);
			_classPrivateMethodInitSpec(_this, _TextField_brand);
			_this.setEventNamespace('BX.Landing.UI.Field.TextField');
			_this.subscribeFromOptions(landing_ui_component_internal.fetchEventsFromOptions(options));
			_this.bind = _this.options.bind;
			_this.changeTagButton = _this.options.changeTagButton;
			_this.onInputHandler = main_core.Type.isFunction(_this.options.onInput) ? _this.options.onInput : function () {};
			_this.onValueChangeHandler = main_core.Type.isFunction(_this.options.onValueChange) ? _this.options.onValueChange : function () {};
			_this.textOnly = main_core.Type.isBoolean(_this.options.textOnly) ? _this.options.textOnly : false;
			if (_this.textOnly) {
				_this.input.textContent = _this.decodeTextOnlyContent(_this.content);
			} else {
				_this.input.innerHTML = _this.content;
			}
			_assertClassBrand(_TextField_brand, _this, _createFooter).call(_this);
			_this.setFooterText((_this$options$footerT = _this.options.footerText) !== null && _this$options$footerT !== void 0 ? _this$options$footerT : '');
			_this.onInputClick = _this.onInputClick.bind(_this);
			_this.onInputMousedown = _this.onInputMousedown.bind(_this);
			_this.onDocumentMouseup = _this.onDocumentMouseup.bind(_this);
			_this.onInputInput = _this.onInputInput.bind(_this);
			_this.onDocumentClick = _this.onDocumentClick.bind(_this);
			_this.onDocumentKeydown = _this.onDocumentKeydown.bind(_this);
			_this.onInputKeydown = _this.onInputKeydown.bind(_this);
			_this.onInputFocus = _this.onInputFocus.bind(_this);
			_this.enableTextboxAccessibility({
				multiline: !_this.isTextOnly()
			});
			main_core.Event.bind(_this.input, 'click', _this.onInputClick);
			main_core.Event.bind(_this.input, 'mousedown', _this.onInputMousedown);
			main_core.Event.bind(_this.input, 'input', _this.onInputInput);
			main_core.Event.bind(_this.input, 'keydown', _this.onInputKeydown);
			main_core.Event.bind(_this.input, 'focus', _this.onInputFocus);
			var editorPanel = BX.Landing.UI.Panel.EditorPanel.getInstance();
			var editorPanelDocument = editorPanel && editorPanel.layout ? editorPanel.layout.ownerDocument : null;
			if (editorPanelDocument) {
				main_core.Event.bind(editorPanelDocument, 'click', _this.onDocumentClick);
				main_core.Event.bind(editorPanelDocument, 'keydown', _this.onDocumentKeydown);
				main_core.Event.bind(editorPanelDocument, 'mouseup', _this.onDocumentMouseup);
			}
			return _this;
		}
		babelHelpers.inherits(TextField, _BaseField);
		return babelHelpers.createClass(TextField, [{
			key: "createInput",
			value: function createInput() {
				var _this$options;
				// BaseField calls createInput() from its constructor, before this.textOnly is set:
				// text-only string content must never reach innerHTML, even for a moment.
				var isTextOnly = ((_this$options = this.options) === null || _this$options === void 0 ? void 0 : _this$options.textOnly) === true;
				if (isTextOnly && (main_core.Type.isString(this.content) || main_core.Type.isNumber(this.content))) {
					var input = main_core.Tag.render(_templateObject || (_templateObject = babelHelpers.taggedTemplateLiteral(["<div class=\"landing-ui-field-input\"></div>"])));
					input.textContent = this.decodeTextOnlyContent(this.content);
					return input;
				}
				return _superPropGet(TextField, "createInput", this, 3)([]);
			}
		}, {
			key: "onInputInput",
			value: function onInputInput() {
				this.onInputHandler(this.input.innerText);
				this.onValueChangeHandler(this);
				var event = new main_core_events.BaseEvent({
					data: {
						value: this.getValue()
					},
					compatData: [this.getValue()]
				});
				this.emit('onChange', event);
			}
		}, {
			key: "onDocumentKeydown",
			value: function onDocumentKeydown(event) {
				if (event.keyCode === 27) {
					if (this.isEditable()) {
						// a popup or a hint above takes this Escape, editing goes on
						if (landing_ui_panel_base.EscapeCoordinator.isEscapeTakenAbove(event)) {
							return;
						}
						if (this === BX.Landing.UI.Field.BaseField.currentField) {
							BX.Landing.UI.Panel.EditorPanel.getInstance().hide();
						}
						this.disableEdit();
					}
				}
			}
		}, {
			key: "onInputKeydown",
			value: function onInputKeydown(event) {
				if (event.keyCode === 13) {
					if (this.isTextOnly()) {
						event.preventDefault();
					}
				}
			}
		}, {
			key: "onInputFocus",
			value: function onInputFocus() {
				this.enableEdit();
			}
		}, {
			key: "enableTextOnly",
			value: function enableTextOnly() {
				this.textOnly = true;
				this.input.textContent = this.trimTextOnlyValue(this.input.innerText);
				main_core.Dom.attr(this.input, 'aria-multiline', null);
			}
		}, {
			key: "disableTextOnly",
			value: function disableTextOnly() {
				this.textOnly = false;
				main_core.Dom.attr(this.input, 'aria-multiline', 'true');
			}
		}, {
			key: "isTextOnly",
			value: function isTextOnly() {
				return this.textOnly;
			}
		}, {
			key: "isContentEditable",
			value: function isContentEditable() {
				return this.contentEditable !== false;
			}
		}, {
			key: "onDocumentClick",
			value: function onDocumentClick(event) {
				if (this.isClickInsideField(event) || this.isClickInsideEditorPanel(event) || this.isClickInsidePopup(event)) {
					this.fromInput = false;
					return;
				}
				if (this.isEditable() && !this.fromInput) {
					if (this === BX.Landing.UI.Field.BaseField.currentField) {
						BX.Landing.UI.Panel.EditorPanel.getInstance().hide();
					}
					this.disableEdit();
				}
				this.fromInput = false;
			}
		}, {
			key: "isClickInsideField",
			value: function isClickInsideField(event) {
				if (!event || !event.target) {
					return false;
				}
				return Boolean(this.input && this.input.contains(event.target));
			}
		}, {
			key: "isClickInsideEditorPanel",
			value: function isClickInsideEditorPanel(event) {
				if (!event || !event.target) {
					return false;
				}
				var editorPanel = BX.Landing.UI.Panel.EditorPanel.getInstance();
				return Boolean(editorPanel && editorPanel.layout && editorPanel.layout.contains(event.target));
			}
		}, {
			key: "isClickInsidePopup",
			value: function isClickInsidePopup(event) {
				return Boolean(event && event.target && event.target.closest && event.target.closest('.popup-window'));
			}
		}, {
			key: "onDocumentMouseup",
			value: function onDocumentMouseup() {
				var _this2 = this;
				setTimeout(function () {
					_this2.fromInput = false;
				}, 10);
			}
		}, {
			key: "onInputClick",
			value: function onInputClick(event) {
				event.preventDefault();
				event.stopPropagation();
				this.fromInput = false;
			}
		}, {
			key: "onInputMousedown",
			value: function onInputMousedown(event) {
				this.enableEdit();
				BX.Landing.UI.Tool.ColorPicker.hideAll();
				requestAnimationFrame(function () {
					if (event.target.nodeName === 'A') {
						var range = document.createRange();
						range.selectNode(event.target);
						window.getSelection().removeAllRanges();
						window.getSelection().addRange(range);
					}
				});
				this.fromInput = true;
				event.stopPropagation();
			}
		}, {
			key: "enableEdit",
			value: function enableEdit() {
				if (!this.isEditable()) {
					if (this !== BX.Landing.UI.Field.BaseField.currentField && BX.Landing.UI.Field.BaseField.currentField !== null) {
						BX.Landing.UI.Field.BaseField.currentField.disableEdit();
					}
					BX.Landing.UI.Field.BaseField.currentField = this;
					if (!this.isTextOnly()) {
						if (this.changeTagButton) {
							this.changeTagButton.onChangeHandler = this.onChangeTag.bind(this);
						}
						BX.Landing.UI.Panel.EditorPanel.getInstance().show(this.layout, null, this.changeTagButton ? [this.changeTagButton] : null);
						this.input.contentEditable = true;
					} else {
						BX.Landing.UI.Panel.EditorPanel.getInstance().hide();
						this.input.contentEditable = true;
					}
					if (!this.isContentEditable()) {
						this.input.contentEditable = false;
					}
				}
			}
		}, {
			key: "onChangeTag",
			value: function onChangeTag(value) {
				this.tag = value;
			}
		}, {
			key: "disableEdit",
			value: function disableEdit() {
				this.input.contentEditable = false;
			}
		}, {
			key: "isEditable",
			value: function isEditable() {
				return this.input.isContentEditable;
			}
		}, {
			key: "reset",
			value: function reset() {
				this.setValue('');
			}
		}, {
			key: "adjustTags",
			value: function adjustTags(element) {
				if (element.lastChild && element.lastChild.nodeName === 'BR') {
					main_core.Dom.remove(element.lastChild);
					this.adjustTags(element);
				}
				return element;
			}
		}, {
			key: "getValue",
			value: function getValue() {
				if (this.textOnly) {
					return this.input.innerText;
				}
				return this.adjustTags(main_core.Runtime.clone(this.input)).innerHTML;
			}
		}, {
			key: "isChanged",
			value: function isChanged() {
				if (this.textOnly) {
					var content = this.trimTextOnlyValue(this.decodeTextOnlyContent(this.content));
					var value = this.trimTextOnlyValue(this.getValue());
					return content !== value;
				}
				return _superPropGet(TextField, "isChanged", this, 3)([]);
			}
		}, {
			key: "setValue",
			value: function setValue() {
				var value = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : '';
				if (this.textOnly) {
					this.input.textContent = this.trimTextOnlyValue(this.decodeTextOnlyContent(value));
					this.onValueChangeHandler(this);
					var event = new main_core_events.BaseEvent({
						data: {
							value: this.getValue()
						},
						compatData: [this.getValue()]
					});
					this.emit('change', event);
					this.emit('onChange', event);
					return;
				}
				_superPropGet(TextField, "setValue", this, 3)([value]);
			}
		}, {
			key: "setFooterText",
			value: function setFooterText(text) {
				this.footer.innerText = text;
			}
		}, {
			key: "showFooter",
			value: function showFooter() {
				main_core.Dom.show(this.footer);
			}
		}, {
			key: "hideFooter",
			value: function hideFooter() {
				main_core.Dom.hide(this.footer);
			}
		}, {
			key: "decodeTextOnlyContent",
			value: function decodeTextOnlyContent(content) {
				return String(content !== null && content !== void 0 ? content : '').replaceAll(NBSP_ENTITY_PATTERN, NBSP);
			}
		}, {
			key: "trimTextOnlyValue",
			value: function trimTextOnlyValue(content) {
				return String(content !== null && content !== void 0 ? content : '').replaceAll(EDGE_REGULAR_WHITESPACE_PATTERN, '');
			}
		}, {
			key: "setWarningStatus",
			value: function setWarningStatus() {
				main_core.Dom.addClass(this.getLayout(), 'landing-ui-field-warning');
			}
		}, {
			key: "unsetWarningStatus",
			value: function unsetWarningStatus() {
				main_core.Dom.removeClass(this.layout, 'landing-ui-field-warning');
			}
		}]);
	}(landing_ui_field_basefield.BaseField);
	function _createFooter() {
		this.footer = main_core.Tag.render(_templateObject2 || (_templateObject2 = babelHelpers.taggedTemplateLiteral(["<div class=\"landing-ui-field-bottom ui-ctl-bottom\" hidden></div>"])));
		main_core.Dom.append(this.footer, this.getLayout());
	}

	exports.Text = TextField;
	exports.TextField = TextField;

})(this.BX.Landing.UI.Field = this.BX.Landing.UI.Field || {}, BX.Landing.UI.Field, BX, BX.Event, BX.Landing.UI.Component, BX.Landing.UI.Panel);
//# sourceMappingURL=textfield.bundle.js.map
