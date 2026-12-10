/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.UI = this.BX.Landing.UI || {};
(function (exports, landing_ui_panel_basepresetpanel, landing_pageobject, landing_loc, main_core, landing_backend, main_loader, crm_form_client, ui_buttons, landing_env, landing_ui_panel_stylepanel, ui_dialogs_messagebox, ui_alerts, landing_ui_button_sidebarbutton, ui_tour, landing_ui_panel_fieldspanel, bitrix24_phoneverify, ui_switcher, ui_hint, ui_fonts_opensans, landing_history) {
	'use strict';

	var _templateObject, _templateObject2, _templateObject3;
	function _regenerator() { /*! regenerator-runtime -- Copyright (c) 2014-present, Facebook, Inc. -- license (MIT): https://github.com/babel/babel/blob/main/packages/babel-helpers/LICENSE */ var e, t, r = "function" == typeof Symbol ? Symbol : {}, n = r.iterator || "@@iterator", o = r.toStringTag || "@@toStringTag"; function i(r, n, o, i) { var c = n && n.prototype instanceof Generator ? n : Generator, u = Object.create(c.prototype); return _regeneratorDefine2(u, "_invoke", function (r, n, o) { var i, c, u, f = 0, p = o || [], y = false, G = { p: 0, n: 0, v: e, a: d, f: d.bind(e, 4), d: function d(t, r) { return i = t, c = 0, u = e, G.n = r, a; } }; function d(r, n) { for (c = r, u = n, t = 0; !y && f && !o && t < p.length; t++) { var o, i = p[t], d = G.p, l = i[2]; r > 3 ? (o = l === n) && (u = i[(c = i[4]) ? 5 : (c = 3, 3)], i[4] = i[5] = e) : i[0] <= d && ((o = r < 2 && d < i[1]) ? (c = 0, G.v = n, G.n = i[1]) : d < l && (o = r < 3 || i[0] > n || n > l) && (i[4] = r, i[5] = n, G.n = l, c = 0)); } if (o || r > 1) return a; throw y = true, n; } return function (o, p, l) { if (f > 1) throw TypeError("Generator is already running"); for (y && 1 === p && d(p, l), c = p, u = l; (t = c < 2 ? e : u) || !y;) { i || (c ? c < 3 ? (c > 1 && (G.n = -1), d(c, u)) : G.n = u : G.v = u); try { if (f = 2, i) { if (c || (o = "next"), t = i[o]) { if (!(t = t.call(i, u))) throw TypeError("iterator result is not an object"); if (!t.done) return t; u = t.value, c < 2 && (c = 0); } else 1 === c && (t = i.return) && t.call(i), c < 2 && (u = TypeError("The iterator does not provide a '" + o + "' method"), c = 1); i = e; } else if ((t = (y = G.n < 0) ? u : r.call(n, G)) !== a) break; } catch (t) { i = e, c = 1, u = t; } finally { f = 1; } } return { value: t, done: y }; }; }(r, o, i), true), u; } var a = {}; function Generator() {} function GeneratorFunction() {} function GeneratorFunctionPrototype() {} t = Object.getPrototypeOf; var c = [][n] ? t(t([][n]())) : (_regeneratorDefine2(t = {}, n, function () { return this; }), t), u = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(c); function f(e) { return Object.setPrototypeOf ? Object.setPrototypeOf(e, GeneratorFunctionPrototype) : (e.__proto__ = GeneratorFunctionPrototype, _regeneratorDefine2(e, o, "GeneratorFunction")), e.prototype = Object.create(u), e; } return GeneratorFunction.prototype = GeneratorFunctionPrototype, _regeneratorDefine2(u, "constructor", GeneratorFunctionPrototype), _regeneratorDefine2(GeneratorFunctionPrototype, "constructor", GeneratorFunction), GeneratorFunction.displayName = "GeneratorFunction", _regeneratorDefine2(GeneratorFunctionPrototype, o, "GeneratorFunction"), _regeneratorDefine2(u), _regeneratorDefine2(u, o, "Generator"), _regeneratorDefine2(u, n, function () { return this; }), _regeneratorDefine2(u, "toString", function () { return "[object Generator]"; }), (_regenerator = function _regenerator() { return { w: i, m: f }; })(); }
	function _regeneratorDefine2(e, r, n, t) { var i = Object.defineProperty; try { i({}, "", {}); } catch (e) { i = 0; } _regeneratorDefine2 = function _regeneratorDefine(e, r, n, t) { function o(r, n) { _regeneratorDefine2(e, r, function (e) { return this._invoke(r, n, e); }); } r ? i ? i(e, r, { value: n, enumerable: !t, configurable: !t, writable: !t }) : e[r] = n : (o("next", 0), o("throw", 1), o("return", 2)); }, _regeneratorDefine2(e, r, n, t); }
	function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
	function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), true).forEach(function (r) { babelHelpers.defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
	function _callSuper(t, o, e) { return o = babelHelpers.getPrototypeOf(o), babelHelpers.possibleConstructorReturn(t, o.apply(t, e) || t); }
	// Patched after build: super() initialises the given `this`; legacy heirs steal these constructors via .apply().
	function _superPropGet(t, o, e, r) { var p = babelHelpers.get(babelHelpers.getPrototypeOf(t.prototype ), o, e); return 2 & r && "function" == typeof p ? function (t) { return p.apply(e, t); } : p; }
	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration(e, a), a.add(e); }
	function _classPrivateFieldInitSpec(e, t, a) { _checkPrivateRedeclaration(e, t), t.set(e, a); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _classPrivateFieldSet(s, a, r) { return s.set(_assertClassBrand(s, a), r), r; }
	function _classPrivateFieldGet(s, a) { return s.get(_assertClassBrand(s, a)); }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var PHONE_VERIFY_FORM_ENTITY = 'crm_webform';

	// Escape and the close icon of a confirmation shown above the panel mean "Cancel": the answer of the current
	// show is tracked to call the dismissal branch exactly once, since close() of the answer emits onClose too.
	var confirmShows = new WeakMap();
	var showConfirm = function showConfirm(messageBox, onDismiss) {
		confirmShows.set(messageBox, {
			answered: false,
			onDismiss: onDismiss
		});
		messageBox.show();
	};
	var answerConfirm = function answerConfirm(messageBox) {
		var confirmShow = confirmShows.get(messageBox);
		if (confirmShow) {
			confirmShow.answered = true;
		}
	};
	var dismissConfirm = function dismissConfirm(messageBox) {
		var confirmShow = confirmShows.get(messageBox);
		if (confirmShow && !confirmShow.answered) {
			confirmShow.answered = true;
			confirmShow.onDismiss();
		}
	};

	/**
	 * @memberOf BX.Landing.UI.Panel
	 */
	var _phoneDoesntVerifiedResponseCode = /*#__PURE__*/new WeakMap();
	var _formSession = /*#__PURE__*/new WeakMap();
	var _formChangeQueue = /*#__PURE__*/new WeakMap();
	var _latestPrepareByContent = /*#__PURE__*/new WeakMap();
	var _contentRequest = /*#__PURE__*/new WeakMap();
	var _latestNoticePreviewToken = /*#__PURE__*/new WeakMap();
	var _noticePreviewSequence = /*#__PURE__*/new WeakMap();
	var _contentTimer = /*#__PURE__*/new WeakMap();
	var _currentContent = /*#__PURE__*/new WeakMap();
	var _previewTimer = /*#__PURE__*/new WeakMap();
	var _FormSettingsPanel_brand = /*#__PURE__*/new WeakSet();
	var FormSettingsPanel = /*#__PURE__*/function (_BasePresetPanel) {
		function FormSettingsPanel() {
			var _this;
			babelHelpers.classCallCheck(this, FormSettingsPanel);
			_this = _callSuper(this, FormSettingsPanel);
			_classPrivateMethodInitSpec(_this, _FormSettingsPanel_brand);
			babelHelpers.defineProperty(_this, "adjustActionsPanels", false);
			_classPrivateFieldInitSpec(_this, _phoneDoesntVerifiedResponseCode, 'PHONE_NOT_VERIFIED');
			_classPrivateFieldInitSpec(_this, _formSession, 0);
			_classPrivateFieldInitSpec(_this, _formChangeQueue, Promise.resolve());
			_classPrivateFieldInitSpec(_this, _latestPrepareByContent, new WeakMap());
			_classPrivateFieldInitSpec(_this, _contentRequest, 0);
			_classPrivateFieldInitSpec(_this, _latestNoticePreviewToken, null);
			_classPrivateFieldInitSpec(_this, _noticePreviewSequence, 0);
			_classPrivateFieldInitSpec(_this, _contentTimer, null);
			_classPrivateFieldInitSpec(_this, _currentContent, null);
			_classPrivateFieldInitSpec(_this, _previewTimer, null);
			_this.setEventNamespace('BX.Landing.UI.Panel.FormSettingsPanel');
			_this.setTitle(landing_loc.Loc.getMessage('LANDING_FORM_SETTINGS_PANEL_TITLE'));
			_this.lsCache = new main_core.Cache.LocalStorageCache();
			main_core.Dom.addClass(_this.layout, 'landing-ui-panel-form-settings');
			main_core.Dom.attr(_this.layout, 'data-testid', 'landing-formsettings-panel');
			_this.subscribe('onCancel', function () {
				BX.onCustomEvent(_this, 'BX.Landing.Block:onFormSettingsClose', [_this.getCurrentBlock().id]);
			});
			_this.disableOverlay();
			if (_this.isCrmFormPage()) {
				var dictionary = landing_env.Env.getInstance().getOptions().formEditorData.dictionary;
				var preparedSidebarButtons = dictionary.sidebarButtons.map(function (buttonOptions) {
					return new landing_ui_button_sidebarbutton.SidebarButton(_objectSpread(_objectSpread({}, buttonOptions), {}, {
						child: true,
						attrs: _objectSpread(_objectSpread({}, buttonOptions.attrs), {}, {
							'data-testid': "landing-formsettings-section-".concat(buttonOptions.id)
						})
					}));
				});
				_this.setSidebarButtons(preparedSidebarButtons);
				var preparedPresets = dictionary.scenarios.map(function (presetOptions) {
					return new landing_ui_panel_basepresetpanel.Preset(presetOptions);
				});
				_this.setPresets(preparedPresets);
				var preparedPresetCategories = dictionary.scenarioCategories.map(function (categoryOptions) {
					return new landing_ui_panel_basepresetpanel.PresetCategory(categoryOptions);
				});
				_this.setCategories(preparedPresetCategories);
			} else {
				main_core.Dom.append(_this.getBlockSettingsButton().render(), _this.getRightHeaderControls());
			}
			_this.subscribe('onCancel', _this.onCancelClick.bind(_this));
			main_core.Dom.append(_this.getExpertSwitcherLayout(), _this.layout);
			return _this;
		}
		babelHelpers.inherits(FormSettingsPanel, _BasePresetPanel);
		return babelHelpers.createClass(FormSettingsPanel, [{
			key: "getExpertSwitcherLayout",
			value: function getExpertSwitcherLayout() {
				var _this2 = this;
				return this.cache.remember('switcherLayout', function () {
					var onClick = function onClick() {
						_this2.getExpertModeSwitcher().node.click();
					};
					return main_core.Tag.render(_templateObject || (_templateObject = babelHelpers.taggedTemplateLiteral(["\n\t\t\t\t<div class=\"landing-ui-expert-switcher\">\n\t\t\t\t\t", "\n\t\t\t\t\t<span onclick=\"", "\" class=\"landing-ui-expert-switcher-label\">\n\t\t\t\t\t\t", "\n\t\t\t\t\t</span>\n\t\t\t\t</div>\n\t\t\t"])), _this2.getExpertModeSwitcher().node, onClick, landing_loc.Loc.getMessage('LANDING_FORM_EXPERT_MODE_SWITCHER_LABEL'));
				});
			}
		}, {
			key: "getExpertModeSwitcher",
			value: function getExpertModeSwitcher() {
				var _this3 = this;
				return this.cache.remember('expertModeSwitcher', function () {
					var rootWindow = landing_pageobject.PageObject.getRootWindow();
					var switcher = new rootWindow.BX.UI.Switcher({
						checked: _this3.isExpertModeEnabled()
					});
					main_core.Dom.addClass(switcher.node, 'ui-switcher-size-sm ui-switcher-color-green');
					main_core.Event.bind(switcher.node, 'click', _this3.onExpertSwitcherClick.bind(_this3));
					return switcher;
				});
			}
		}, {
			key: "onExpertSwitcherClick",
			value: function onExpertSwitcherClick() {
				this.lsCache.set('formEditorExpertMode', this.getExpertModeSwitcher().isChecked());
				this.onExpertModeChange();
			}
		}, {
			key: "getCurrentPreset",
			value: function getCurrentPreset() {
				var _this$getFormOptions = this.getFormOptions(),
					templateId = _this$getFormOptions.templateId;
				var preset = this.getPresets().find(function (currentPreset) {
					return currentPreset.options.id === templateId;
				});
				if (preset) {
					return preset;
				}
				return this.getPresets().find(function (currentPreset) {
					return currentPreset.options.id === 'expert';
				});
			}
		}, {
			key: "onExpertModeChange",
			value: function onExpertModeChange() {
				var _this4 = this;
				var currentPreset = this.getCurrentPreset();
				if (this.getExpertModeSwitcher().isChecked() && main_core.Type.isArrayFilled(currentPreset.options.expertModeItems)) {
					this.clearSidebar();
					this.getSidebarButtons().filter(function (button) {
						return currentPreset.options.expertModeItems.includes(button.id);
					}).forEach(function (button) {
						if (!currentPreset.options.items.includes(button.id)) {
							button.deactivate();
						}
						_this4.appendSidebarButton(button);
					});
				} else {
					var currentSidebarButton = this.getSidebarButtons().find(function (button) {
						return button.isActive();
					});
					var buttons = this.getSidebarButtons().filter(function (button) {
						return currentPreset.options.items.includes(button.id);
					});
					this.clearSidebar();
					buttons.forEach(function (button) {
						_this4.appendSidebarButton(button);
					});
					if (currentSidebarButton && !currentPreset.options.items.includes(currentSidebarButton.id)) {
						var defaultSection = function () {
							if (main_core.Type.isStringFilled(currentPreset.options.defaultSection)) {
								return currentPreset.options.defaultSection;
							}
							return 'fields';
						}();
						var defaultSectionButton = this.getSidebarButtons().find(function (button) {
							return button.id === defaultSection;
						});
						if (defaultSectionButton) {
							defaultSectionButton.getLayout().click();
						}
					}
				}
			}
		}, {
			key: "isExpertModeEnabled",
			value: function isExpertModeEnabled() {
				return this.lsCache.get('formEditorExpertMode', false);
			}

			// eslint-disable-next-line class-methods-use-this
		}, {
			key: "isCrmFormPage",
			value: function isCrmFormPage() {
				return landing_env.Env.getInstance().getSpecialType() === 'crm_forms';
			}
		}, {
			key: "getFormDesignButton",
			value: function getFormDesignButton() {
				var _this5 = this;
				return this.cache.remember('formDesignButton', function () {
					return new ui_buttons.Button({
						text: landing_loc.Loc.getMessage('LANDING_FORM_DESIGN_BUTTON'),
						color: ui_buttons.Button.Color.LIGHT_BORDER,
						round: true,
						className: 'landing-ui-panel-top-button',
						onclick: _this5.onFormDesignButtonClick.bind(_this5)
					});
				});
			}
		}, {
			key: "getBlockSettingsButton",
			value: function getBlockSettingsButton() {
				var _this6 = this;
				return this.cache.remember('blockSettingsButton', function () {
					return new ui_buttons.Button({
						text: landing_loc.Loc.getMessage('LANDING_FORM_SETTINGS_BLOCK_SETTINGS_BUTTON_TEXT'),
						color: ui_buttons.Button.Color.LIGHT_BORDER,
						round: true,
						className: 'landing-ui-panel-top-button',
						onclick: _this6.onBlockSettingsButtonClick.bind(_this6)
					});
				});
			}
		}, {
			key: "onBlockSettingsButtonClick",
			value: function onBlockSettingsButtonClick() {
				var _this7 = this;
				if (this.getCurrentBlock()) {
					this.hide().then(function () {
						_this7.getCurrentBlock().showContentPanel();
					});
				}
			}
		}, {
			key: "onFormDesignButtonClick",
			value: function onFormDesignButtonClick() {
				if (this.getCurrentBlock()) {
					this.getCurrentBlock().onFormDesignClick();
				}
			}
		}, {
			key: "getLoader",
			value: function getLoader() {
				var _this8 = this;
				return this.cache.remember('loader', function () {
					return new main_loader.Loader({
						target: _this8.body
					});
				});
			}
		}, {
			key: "showLoader",
			value: function showLoader() {
				main_core.Dom.addClass(this.layout, 'landing-ui-panel-state-content-load');
				void this.getLoader().show();
				main_core.Dom.hide(this.sidebar);
				main_core.Dom.hide(this.content);
				main_core.Dom.hide(this.getExpertSwitcherLayout());
			}
		}, {
			key: "hideLoader",
			value: function hideLoader() {
				main_core.Dom.removeClass(this.layout, 'landing-ui-panel-state-content-load');
				this.getLoader().hide();
				main_core.Dom.show(this.sidebar);
				main_core.Dom.show(this.content);
				if (main_core.Type.isArrayFilled(this.getCurrentPreset().options.expertModeItems)) {
					main_core.Dom.show(this.getExpertSwitcherLayout());
				}
			}
		}, {
			key: "showContentLoader",
			value: function showContentLoader() {
				main_core.Dom.addClass(this.layout, 'landing-ui-panel-state-body-load');
				_superPropGet(FormSettingsPanel, "showContentLoader", this, 3)([]);
			}
		}, {
			key: "hideContentLoader",
			value: function hideContentLoader() {
				main_core.Dom.removeClass(this.layout, 'landing-ui-panel-state-body-load');
				_superPropGet(FormSettingsPanel, "hideContentLoader", this, 3)([]);
			}
		}, {
			key: "load",
			value: function load() {
				var _this9 = this;
				var options = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {};
				if (options.showWithOptions) {
					var editorData = landing_env.Env.getInstance().getOptions().formEditorData;
					var dictionary = editorData.dictionary;
					var preparedSidebarButtons = dictionary.sidebarButtons.map(function (buttonOptions) {
						return new landing_ui_button_sidebarbutton.SidebarButton(_objectSpread(_objectSpread({}, buttonOptions), {}, {
							child: true,
							attrs: _objectSpread(_objectSpread({}, buttonOptions.attrs), {}, {
								'data-testid': "landing-formsettings-section-".concat(buttonOptions.id)
							})
						}));
					});
					this.setSidebarButtons(preparedSidebarButtons);
					var preparedPresets = dictionary.scenarios.map(function (presetOptions) {
						return new landing_ui_panel_basepresetpanel.Preset(presetOptions);
					});
					this.setPresets(preparedPresets);
					var preparedPresetCategories = dictionary.scenarioCategories.map(function (categoryOptions) {
						return new landing_ui_panel_basepresetpanel.PresetCategory(categoryOptions);
					});
					this.setCategories(preparedPresetCategories);
					this.setCrmFields(editorData.crmFields);
					this.setCrmCompanies(editorData.crmCompanies);
					this.setCrmCategories(editorData.crmCategories);
					this.setAgreements(editorData.agreements);
					var currentOptions = main_core.Runtime.clone(editorData.formOptions);
					if (currentOptions.agreements.use !== true) {
						currentOptions.agreements.use = true;
						currentOptions.data.agreements = [];
					}
					this.setFormOptions(currentOptions);
					this.adjustCrmFormIdentification(currentOptions);
					this.setFormDictionary(editorData.dictionary);
					return Promise.resolve();
				}
				var crmData = landing_backend.Backend.getInstance().batch('Form::getCrmFields', {
					crmFields: {
						action: 'Form::getCrmFields',
						data: null
					},
					crmCompanies: {
						action: 'Form::getCrmCompanies',
						data: null
					},
					crmCategories: {
						action: 'Form::getCrmCategories',
						data: null
					},
					agreements: {
						action: 'Form::getAgreements',
						data: null
					}
				}).then(function (result) {
					_this9.setCrmFields(result.crmFields.result);
					_this9.setCrmCompanies(result.crmCompanies.result);
					_this9.setCrmCategories(result.crmCategories.result);
					_this9.setAgreements(result.agreements.result);
				});
				var formOptions = crm_form_client.FormClient.getInstance().getOptions(this.getCurrentFormId()).then(function (options) {
					var currentOptions = main_core.Runtime.clone(options);
					if (currentOptions.agreements.use !== true) {
						currentOptions.agreements.use = true;
						currentOptions.data.agreements = [];
					}
					_this9.setFormOptions(currentOptions);
					_this9.adjustCrmFormIdentification(currentOptions);
				});
				var formDictionary = crm_form_client.FormClient.getInstance().getDictionary().then(function (dictionary) {
					_this9.setFormDictionary(dictionary);
					var preparedSidebarButtons = dictionary.sidebarButtons.map(function (buttonOptions) {
						return new landing_ui_button_sidebarbutton.SidebarButton(_objectSpread(_objectSpread({}, buttonOptions), {}, {
							child: true,
							attrs: _objectSpread(_objectSpread({}, buttonOptions.attrs), {}, {
								'data-testid': "landing-formsettings-section-".concat(buttonOptions.id)
							})
						}));
					});
					_this9.setSidebarButtons(preparedSidebarButtons);
					var preparedPresets = dictionary.scenarios.map(function (presetOptions) {
						return new landing_ui_panel_basepresetpanel.Preset(presetOptions);
					});
					_this9.setPresets(preparedPresets);
					var preparedPresetCategories = dictionary.scenarioCategories.map(function (categoryOptions) {
						return new landing_ui_panel_basepresetpanel.PresetCategory(categoryOptions);
					});
					_this9.setCategories(preparedPresetCategories);
				});
				return Promise.all([crmData, formOptions, formDictionary]);
			}
		}, {
			key: "setAgreements",
			value: function setAgreements(agreements) {
				this.cache.set('agreements', main_core.Runtime.orderBy(agreements, ['id'], ['asc']));
			}
		}, {
			key: "getAgreements",
			value: function getAgreements() {
				return this.cache.get('agreements');
			}
		}, {
			key: "isLeadEnabled",
			value: function isLeadEnabled() {
				return this.getFormDictionary().document.lead.enabled;
			}
		}, {
			key: "setCurrentBlock",
			value: function setCurrentBlock(block) {
				this.cache.set('currentBlock', block);
			}
		}, {
			key: "getCurrentBlock",
			value: function getCurrentBlock() {
				return this.cache.get('currentBlock');
			}
		}, {
			key: "getSaveOriginalFileNameAlert",
			value: function getSaveOriginalFileNameAlert() {
				return this.cache.remember('saveOriginalFileNameAlert', function () {
					var alert = new ui_alerts.Alert({
						text: landing_loc.Loc.getMessage('LANDING_CRM_FORM_MAIN_OPTION_WARNING'),
						color: ui_alerts.AlertColor.WARNING
					});
					return alert.render();
				});
			}
		}, {
			key: "show",
			value: function show() {
				var _this0 = this;
				var options = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {
					formOptions: {}
				};
				_assertClassBrand(_FormSettingsPanel_brand, this, _cancelPreview).call(this);
				_classPrivateFieldSet(_formSession, this, _classPrivateFieldGet(_formSession, this) + 1);
				_classPrivateFieldSet(_formChangeQueue, this, Promise.resolve());
				main_core.Dom.removeClass(this.getSaveButton().layout, 'ui-btn-wait');
				if (!this.layout.parentNode) {
					this.enableToggleMode();
				}
				if (!this.isFormCreated()) {
					this.disableTransparentMode();
				}
				var _Env$getInstance$getO = landing_env.Env.getInstance().getOptions(),
					mainOptions = _Env$getInstance$getO.mainOptions;
				if (mainOptions.saveOriginalFileName === false) {
					this.prependContent(this.getSaveOriginalFileNameAlert());
					var closeButtonTop = main_core.Text.toNumber(main_core.Dom.style(this.closeButton.getLayout(), 'top'));
					var alertHeight = this.getSaveOriginalFileNameAlert().getBoundingClientRect().height;
					main_core.Dom.style(this.closeButton.getLayout(), 'top', "".concat(closeButtonTop + alertHeight, "px"));
				}
				this.setCurrentBlock(options.block);
				this.setCurrentFormId(options.formId);
				this.setCurrentFormInstanceId(options.instanceId);
				this.showLoader();
				this.load(options).then(function () {
					_this0.hideLoader();
					var formOptions = _this0.getFormOptions();
					if (main_core.Type.isPlainObject(options.formOptions)) {
						var _formOptions = main_core.Runtime.merge(_this0.getFormOptions(), options.formOptions);
						_this0.setFormOptions(_formOptions);
					}
					if (options.state === 'presets') {
						var presetFromRequest = _this0.getPresetIdFromRequest();
						var preset = false;
						if (presetFromRequest) {
							preset = _this0.getPresets().find(function (item) {
								return item.options.id === presetFromRequest;
							});
						}
						if (preset) {
							_this0.applyPreset(preset);
						} else {
							_this0.onPresetFieldClick();
							_this0.activatePreset(formOptions.templateId);
						}
					} else {
						var _preset = _this0.getPresets().find(function (item) {
							return item.options.id === formOptions.templateId;
						});
						if (!_preset) {
							_preset = _this0.getPresets().find(function (item) {
								return item.options.id === 'expert';
							});
						}
						if (_this0.isFormCreated()) {
							_this0.applyPreset(_preset);
							_this0.onPresetFieldClick();
						} else {
							_this0.applyPreset(_preset, true);
						}
					}
					_this0.setInitialFormOptions(main_core.Runtime.clone(_this0.getFormOptions()));
					if (!_this0.isFormCreated()) {
						_this0.onExpertModeChange();
					}
				}).catch(function (error) {
					if (main_core.Type.isArrayFilled(error)) {
						var accessDeniedCode = 510;
						var isAccessDenied = error.some(function (errorItem) {
							return String(errorItem.code) === String(accessDeniedCode);
						});
						if (isAccessDenied) {
							_this0.getLoader().hide();
							main_core.Dom.show(_this0.sidebar);
							main_core.Dom.show(_this0.content);
							main_core.Dom.hide(_this0.footer);
							main_core.Dom.append(_this0.getAccessError(), _this0.content);
						}
					}
					console.error(error);
				});
				var editorWindow = landing_pageobject.PageObject.getEditorWindow();
				main_core.Dom.addClass(editorWindow.document.body, 'landing-ui-hide-action-panels-form');
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				main_core.Dom.addClass(rootWindow.document.body, 'landing-ui-hide-action-panels-form');
				void landing_ui_panel_stylepanel.StylePanel.getInstance().hide();
				this.disableHistory();
				return _superPropGet(FormSettingsPanel, "show", this, 3)([options]).then(function () {
					setTimeout(function () {
						var y = _this0.getCurrentBlock().node.offsetTop;
						landing_pageobject.PageObject.getEditorWindow().scrollTo(0, y);
					}, 300);
					BX.onCustomEvent(_this0, 'BX.Landing.Block:onFormSettingsOpen', [_this0.getCurrentBlock().id]);
					return Promise.resolve(true);
				});
			}
		}, {
			key: "getHistoryHint",
			value: function getHistoryHint() {
				return this.cache.remember('historyHint', function () {
					var layout = main_core.Tag.render(_templateObject2 || (_templateObject2 = babelHelpers.taggedTemplateLiteral(["\n\t\t\t\t<span \n\t\t\t\t\tclass=\"landing-ui-history-hint\"\n\t\t\t\t\tdata-hint=\"", "\"\n\t\t\t\t\tdata-hint-no-icon\n\t\t\t\t></span>\n\t\t\t"])), main_core.Text.encode(landing_loc.Loc.getMessage('LANDING_FORM_HISTORY_DISABLED_HINT')));
					var rootWindow = landing_pageobject.PageObject.getRootWindow();
					rootWindow.BX.UI.Hint.initNode(layout);
					return layout;
				});
			}
		}, {
			key: "disableHistory",
			value: function disableHistory() {
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				var TopPanel = rootWindow.BX.Landing.UI.Panel.Top;
				if (TopPanel) {
					var _TopPanel$getInstance = TopPanel.getInstance(),
						undoButton = _TopPanel$getInstance.undoButton,
						redoButton = _TopPanel$getInstance.redoButton;
					main_core.Dom.addClass(undoButton, 'landing-ui-disabled-from-form');
					main_core.Dom.addClass(redoButton, 'landing-ui-disabled-from-form');
					main_core.Dom.append(this.getHistoryHint(), undoButton.parentElement);
				}
			}
		}, {
			key: "enableHistory",
			value: function enableHistory() {
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				var TopPanel = rootWindow.BX.Landing.UI.Panel.Top;
				if (TopPanel) {
					var _TopPanel$getInstance2 = TopPanel.getInstance(),
						undoButton = _TopPanel$getInstance2.undoButton,
						redoButton = _TopPanel$getInstance2.redoButton;
					main_core.Dom.removeClass(undoButton, 'landing-ui-disabled-from-form');
					main_core.Dom.removeClass(redoButton, 'landing-ui-disabled-from-form');
					main_core.Dom.remove(this.getHistoryHint());
				}
			}
		}, {
			key: "getAccessError",
			value: function getAccessError() {
				return this.cache.remember('accessErrorMessage', function () {
					return main_core.Tag.render(_templateObject3 || (_templateObject3 = babelHelpers.taggedTemplateLiteral(["\n\t\t\t\t<div class=\"landing-ui-access-error-message\">\n\t\t\t\t\t<div class=\"landing-ui-access-error-message-text\">\n\t\t\t\t\t\t", "\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n\t\t\t"])), landing_loc.Loc.getMessage('LANDING_CRM_ACCESS_ERROR_MESSAGE'));
				});
			}

			// eslint-disable-next-line class-methods-use-this
		}, {
			key: "getPresetIdFromRequest",
			value: function getPresetIdFromRequest() {
				var uri = new main_core.Uri(window.top.location.href);
				return uri.getQueryParam('preset');
			}

			// eslint-disable-next-line class-methods-use-this
		}, {
			key: "isFormCreated",
			value: function isFormCreated() {
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				var uri = new main_core.Uri(rootWindow.location.href);
				return main_core.Text.toBoolean(uri.getQueryParam('formCreated'));
			}
		}, {
			key: "setCurrentFormId",
			value: function setCurrentFormId(formId) {
				this.cache.set('currentFormId', main_core.Text.toNumber(formId));
			}
		}, {
			key: "getCurrentFormId",
			value: function getCurrentFormId() {
				return this.cache.get('currentFormId');
			}
		}, {
			key: "setCurrentFormInstanceId",
			value: function setCurrentFormInstanceId(formId) {
				this.cache.set('currentFormInstanceId', formId);
			}
		}, {
			key: "getCurrentFormInstanceId",
			value: function getCurrentFormInstanceId() {
				return this.cache.get('currentFormInstanceId');
			}
		}, {
			key: "setCrmFields",
			value: function setCrmFields(fields) {
				this.cache.set('fields', fields);
			}
		}, {
			key: "getCrmFields",
			value: function getCrmFields() {
				return this.cache.get('fields') || {};
			}
		}, {
			key: "setCrmCompanies",
			value: function setCrmCompanies(companies) {
				this.cache.set('companies', companies);
			}
		}, {
			key: "getCrmCompanies",
			value: function getCrmCompanies() {
				return this.cache.get('companies') || [];
			}
		}, {
			key: "setCrmCategories",
			value: function setCrmCategories(categories) {
				this.cache.set('crmCategories', categories);
			}
		}, {
			key: "getCrmCategories",
			value: function getCrmCategories() {
				return this.cache.get('crmCategories') || [];
			}
		}, {
			key: "setFormOptions",
			value: function setFormOptions(options) {
				var _options$data;
				var bindings = options === null || options === void 0 || (_options$data = options.data) === null || _options$data === void 0 ? void 0 : _options$data.legalDocuments;
				if (main_core.Type.isPlainObject(bindings) && bindings.expectedSourceRevision === '') {
					this.cache.set('formOptions', _objectSpread(_objectSpread({}, options), {}, {
						data: _objectSpread(_objectSpread({}, options.data), {}, {
							legalDocuments: _objectSpread(_objectSpread({}, bindings), {}, {
								expectedSourceRevision: null
							})
						})
					}));
					return;
				}
				this.cache.set('formOptions', options);
			}
		}, {
			key: "stageLegalDocuments",
			value: function stageLegalDocuments(bindings) {
				var options = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : null;
				var current = options || this.getFormOptions();
				var next = _objectSpread(_objectSpread({}, current), {}, {
					data: _objectSpread(_objectSpread({}, current.data), {}, {
						legalDocuments: main_core.Runtime.clone(bindings)
					})
				});
				this.setFormOptions(next);
				return next;
			}
		}, {
			key: "getLegalDocumentsField",
			value: function getLegalDocumentsField() {
				var _classPrivateFieldGet2;
				return ((_classPrivateFieldGet2 = _classPrivateFieldGet(_currentContent, this)) === null || _classPrivateFieldGet2 === void 0 || (_classPrivateFieldGet2 = _classPrivateFieldGet2.listForm) === null || _classPrivateFieldGet2 === void 0 || (_classPrivateFieldGet2 = _classPrivateFieldGet2.fields) === null || _classPrivateFieldGet2 === void 0 ? void 0 : _classPrivateFieldGet2.find(function (field) {
					return main_core.Type.isFunction(field.setLegalDocumentError);
				})) || null;
			}
		}, {
			key: "retainLegalDocumentsOnConflict",
			value: function retainLegalDocumentsOnConflict(errors) {
				var _conflict$customData, _this$getLegalDocumen;
				var errorList = main_core.Type.isArray(errors) ? errors : [errors];
				var conflict = errorList.find(function (error) {
					return main_core.Type.isString(error === null || error === void 0 ? void 0 : error.code) && error.code.includes('CONFLICT');
				});
				if (!conflict) {
					return;
				}
				var documentId = Number(((_conflict$customData = conflict.customData) === null || _conflict$customData === void 0 ? void 0 : _conflict$customData.documentId) || 0);
				(_this$getLegalDocumen = this.getLegalDocumentsField) === null || _this$getLegalDocumen === void 0 || (_this$getLegalDocumen = _this$getLegalDocumen.call(this)) === null || _this$getLegalDocumen === void 0 || _this$getLegalDocumen.setLegalDocumentError(documentId);
			}
		}, {
			key: "getFormOptions",
			value: function getFormOptions() {
				return main_core.Runtime.clone(this.cache.get('formOptions') || {});
			}
		}, {
			key: "adjustCrmFormIdentification",
			value: function adjustCrmFormIdentification(formOptions) {
				var form = this.getCrmForm();
				if (form && main_core.Type.isPlainObject(formOptions.identification)) {
					form.adjust(_objectSpread(_objectSpread({}, main_core.Runtime.clone(formOptions.data)), {}, {
						identification: formOptions.identification
					}));
				}
			}
		}, {
			key: "setFormDictionary",
			value: function setFormDictionary(dictionary) {
				this.cache.set('formDictionary', dictionary);
			}
		}, {
			key: "getFormDictionary",
			value: function getFormDictionary() {
				return this.cache.get('formDictionary') || {};
			}
		}, {
			key: "setInitialFormOptions",
			value: function setInitialFormOptions(options) {
				this.cache.set('initialFormOptions', main_core.Runtime.clone(options));
			}
		}, {
			key: "getInitialFormOptions",
			value: function getInitialFormOptions() {
				return this.cache.get('initialFormOptions');
			}

			// eslint-disable-next-line
		}, {
			key: "getCrmForm",
			value: function getCrmForm() {
				var _this1 = this;
				var formApp = main_core.Reflection.getClass('b24form.App');
				if (formApp) {
					if (this.getCurrentFormInstanceId()) {
						return formApp.get(this.getCurrentFormInstanceId());
					}
					var tmpIndex = -1;
					var currentFormIndex = babelHelpers.toConsumableArray(this.getCurrentBlock().node.parentElement.childNodes).reduce(function (acc, item) {
						if (main_core.Dom.attr(item, 'data-subtype') === 'form') {
							tmpIndex += 1;
							if (item === _this1.getCurrentBlock().node) {
								return tmpIndex;
							}
						}
						return acc;
					}, 0);
					return formApp.list()[currentFormIndex];
				}
				return null;
			}
		}, {
			key: "onChange",
			value: function onChange(event) {
				var _this$noticePreviewSe,
					_this10 = this;
				var formSession = _classPrivateFieldGet(_formSession, this);
				var contentRequest = _classPrivateFieldGet(_contentRequest, this);
				var eventData = event.getData();
				var content = event.getTarget();
				var capturedValue = content.getValue();
				var noticePreviewToken = eventData.debouncePreview && eventData.skipPrepare ? {
					formSession: formSession,
					sequence: _classPrivateFieldSet(_noticePreviewSequence, this, (_this$noticePreviewSe = _classPrivateFieldGet(_noticePreviewSequence, this), ++_this$noticePreviewSe))
				} : null;
				var eventTargetValue = noticePreviewToken ? Promise.resolve(capturedValue).then(function (value) {
					var _classPrivateFieldGet3;
					if (main_core.Type.isPlainObject(value) && formSession === _classPrivateFieldGet(_formSession, _this10) && (((_classPrivateFieldGet3 = _classPrivateFieldGet(_latestNoticePreviewToken, _this10)) === null || _classPrivateFieldGet3 === void 0 ? void 0 : _classPrivateFieldGet3.formSession) !== formSession || _classPrivateFieldGet(_latestNoticePreviewToken, _this10).sequence < noticePreviewToken.sequence)) {
						_classPrivateFieldSet(_latestNoticePreviewToken, _this10, noticePreviewToken);
					}
					return value;
				}) : capturedValue;
				var prepareToken = eventData.skipPrepare ? null : {};
				if (prepareToken) {
					_classPrivateFieldGet(_latestPrepareByContent, this).set(content, prepareToken);
				}
				var formChange = Promise.all([_classPrivateFieldGet(_formChangeQueue, this).catch(function () {
					return undefined;
				}), eventTargetValue]).then(function (_ref) {
					var _ref2 = babelHelpers.slicedToArray(_ref, 2),
						value = _ref2[1];
					if (formSession !== _classPrivateFieldGet(_formSession, _this10) || prepareToken && _classPrivateFieldGet(_latestPrepareByContent, _this10).get(content) !== prepareToken) {
						return;
					}
					if (eventData.skipPrepare) {
						var formOptions = _this10.getFormOptions();
						if (Reflect.has(value, 'presetFields') || Reflect.has(value, 'document') || Reflect.has(value, 'result')) {
							var additionalValue = {};
							if (Reflect.has(value, 'document')) {
								additionalValue.payment = value.document.payment;
								delete value.document.payment;
							}
							return _objectSpread(_objectSpread(_objectSpread({}, formOptions), value), additionalValue);
						}
						if (Reflect.has(value, 'embedding') || Reflect.has(value, 'callback') || Reflect.has(value, 'whatsapp') || Reflect.has(value, 'bookingResourceAutoSelection') || Reflect.has(value, 'name') && Reflect.has(value, 'data') && Reflect.has(value.data, 'useSign')) {
							var mergedOptions = main_core.Runtime.merge(formOptions, value);
							if (Reflect.has(value, 'responsible')) {
								mergedOptions.responsible.users = value.responsible.users;
							}
							return mergedOptions;
						}
						if (Reflect.has(value, 'captcha')) {
							var _value$captcha, _value$captcha2;
							var recaptcha = {};
							var captcha = {};
							var yandexCaptcha = {};
							if ((_value$captcha = value.captcha) !== null && _value$captcha !== void 0 && _value$captcha.recaptcha) {
								var _value$captcha$recapt = value.captcha.recaptcha,
									_key = _value$captcha$recapt.key,
									secret = _value$captcha$recapt.secret,
									use = _value$captcha$recapt.use;
								// eslint-disable-next-line no-param-reassign
								delete value.captcha.recaptcha.key;
								// eslint-disable-next-line no-param-reassign
								delete value.captcha.recaptcha.secret;
								if (!main_core.Type.isNil(_key)) {
									recaptcha.key = _key;
								}
								if (!main_core.Type.isNil(secret)) {
									recaptcha.secret = secret;
								}
								if (!main_core.Type.isNil(use)) {
									recaptcha.use = use;
								}
							}
							if ((_value$captcha2 = value.captcha) !== null && _value$captcha2 !== void 0 && _value$captcha2.yandexCaptcha) {
								var _value$captcha$yandex = value.captcha.yandexCaptcha,
									_key2 = _value$captcha$yandex.key,
									_secret = _value$captcha$yandex.secret,
									_use = _value$captcha$yandex.use;
								// eslint-disable-next-line no-param-reassign
								delete value.captcha.yandexCaptcha.key;
								// eslint-disable-next-line no-param-reassign
								delete value.captcha.yandexCaptcha.secret;
								if (!main_core.Type.isNil(_key2)) {
									yandexCaptcha.key = _key2;
								}
								if (!main_core.Type.isNil(_secret)) {
									yandexCaptcha.secret = _secret;
								}
								if (!main_core.Type.isNil(_use)) {
									yandexCaptcha.use = _use;
								}
							}
							if (value.captcha) {
								var service = value.captcha.service;
								if (!main_core.Type.isNil(service)) {
									captcha.service = service;
								}
							}
							captcha.recaptcha = _objectSpread(_objectSpread({}, formOptions.captcha.recaptcha), recaptcha);
							captcha.yandexCaptcha = _objectSpread(_objectSpread({}, formOptions.captcha.yandexCaptcha), yandexCaptcha);
							return _objectSpread(_objectSpread({}, formOptions), {}, {
								captcha: _objectSpread(_objectSpread({}, formOptions.captcha), captcha),
								data: _objectSpread(_objectSpread({}, formOptions.data), value)
							});
						}
						return _objectSpread(_objectSpread({}, formOptions), {}, {
							data: _objectSpread(_objectSpread({}, formOptions.data), value)
						});
					}
					return crm_form_client.FormClient.getInstance().prepareOptions(_this10.getFormOptions(), value).then(function (result) {
						if (main_core.Type.isArray(value.agreements)) {
							result.data.agreements = value.agreements.map(function (agreement) {
								return result.data.agreements.find(function (item) {
									return String(item.id) === String(agreement.id);
								});
							}).filter(Boolean);
						}
						if (value.integration) {
							result.integration = value.integration;
						}
						if (value.fields) {
							result.data.fields = result.data.fields.map(function (field, index) {
								return main_core.Runtime.merge(field, value.fields[index]);
							});
						}
						return result;
					});
				}).then(function (result) {
					var _this10$getFormOption;
					if (!result || formSession !== _classPrivateFieldGet(_formSession, _this10)) {
						return;
					}
					var staged = eventData.legalDocuments;
					var currentBindings = (_this10$getFormOption = _this10.getFormOptions().data) === null || _this10$getFormOption === void 0 ? void 0 : _this10$getFormOption.legalDocuments;
					var nextOptions = result;
					if (main_core.Type.isPlainObject(staged)) {
						nextOptions = _this10.stageLegalDocuments(staged, result);
					} else if (main_core.Type.isPlainObject(currentBindings)) {
						nextOptions = _this10.stageLegalDocuments(currentBindings, result);
					} else {
						_this10.setFormOptions(result);
					}
					if (eventData.debouncePreview) {
						if (noticePreviewToken && noticePreviewToken !== _classPrivateFieldGet(_latestNoticePreviewToken, _this10)) {
							return;
						}
						if (contentRequest !== _classPrivateFieldGet(_contentRequest, _this10)) {
							_assertClassBrand(_FormSettingsPanel_brand, _this10, _cancelPreview).call(_this10);
							_assertClassBrand(_FormSettingsPanel_brand, _this10, _updatePreview).call(_this10, nextOptions);
							return;
						}
						_assertClassBrand(_FormSettingsPanel_brand, _this10, _cancelPreview).call(_this10);
						_classPrivateFieldSet(_previewTimer, _this10, setTimeout(function () {
							return _assertClassBrand(_FormSettingsPanel_brand, _this10, _flushPreview).call(_this10);
						}, 300));
					} else {
						_assertClassBrand(_FormSettingsPanel_brand, _this10, _cancelPreview).call(_this10);
						_assertClassBrand(_FormSettingsPanel_brand, _this10, _updatePreview).call(_this10, nextOptions);
					}
				});
				_classPrivateFieldSet(_formChangeQueue, this, formChange);
				return formChange;
			}
		}, {
			key: "getPersonalizationVariables",
			value: function getPersonalizationVariables() {
				var _this11 = this;
				return this.cache.remember('personalizationVariables', function () {
					return _this11.getFormDictionary().personalization.list.map(function (item) {
						return {
							name: item.name,
							value: item.id
						};
					});
				});
			}
		}, {
			key: "getDefaultValuesVariables",
			value: function getDefaultValuesVariables() {
				var _this12 = this;
				return this.cache.remember('personalizationVariables', function () {
					var _this12$getFormDictio = _this12.getFormDictionary(),
						properties = _this12$getFormDictio.properties;
					if (main_core.Type.isPlainObject(properties) && main_core.Type.isArrayFilled(properties.list)) {
						return properties.list.map(function (item) {
							return {
								name: item.name,
								value: item.id
							};
						});
					}
					return [];
				});
			}
		}, {
			key: "getContent",
			value: function getContent(id) {
				var _this13 = this;
				var contentRequest = _classPrivateFieldGet(_contentRequest, this);
				var currentButton = this.getSidebarButtons().find(function (button) {
					return id === button.options.id;
				});
				var extension = currentButton.options.data.extension;
				var contentExtension = this.cache.remember(extension, function () {
					var rootWindow = landing_pageobject.PageObject.getRootWindow();
					return rootWindow.BX.Runtime.loadExtension(extension).then(function (exports) {
						return exports.Content;
					});
				});
				return contentExtension.then(function (ContentWrapperClass) {
					if (contentRequest !== _classPrivateFieldGet(_contentRequest, _this13)) {
						return null;
					}
					if (main_core.Type.isFunction(ContentWrapperClass)) {
						return new ContentWrapperClass({
							formOptions: _this13.getFormOptions(),
							dictionary: _this13.getFormDictionary(),
							crmFields: _this13.getCrmFields(),
							companies: _this13.getCrmCompanies(),
							categories: _this13.getCrmCategories(),
							agreements: _this13.getAgreements(),
							isLeadEnabled: _this13.isLeadEnabled(),
							form: _this13.getCrmForm()
						});
					}
					return null;
				});
			}
		}, {
			key: "onPresetClick",
			value: function onPresetClick(event) {
				if (event.getTarget().options.openable) {
					this.disableTransparentMode();
				}
				var uri = new main_core.Uri(window.top.location.toString());
				uri.removeQueryParam('formCreated');
				uri.removeQueryParam('preset');
				window.top.history.replaceState(null, document.title, uri.toString());
				this.applyPreset(event.getTarget());
			}
		}, {
			key: "getCheckActionConfirm",
			value: function getCheckActionConfirm() {
				return this.cache.remember('checkActionConfirm', function () {
					var rootWindow = landing_pageobject.PageObject.getRootWindow();
					var messageBox = new rootWindow.BX.UI.Dialogs.MessageBox({
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
						useAirDesign: true,
						popupOptions: {
							closeByEsc: true,
							events: {
								onClose: function onClose() {
									return dismissConfirm(messageBox);
								}
							}
						}
					});
					return messageBox;
				});
			}
		}, {
			key: "applyPreset",
			value: function applyPreset(preset) {
				var _this14 = this;
				var skipOptions = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
				var lastPreset = this.getPresets().find(function (currentPreset) {
					return main_core.Dom.hasClass(currentPreset.getLayout(), 'landing-ui-panel-preset-active');
				});
				this.getPresets().forEach(function (currentPreset) {
					currentPreset.deactivate();
				});
				if (!skipOptions) {
					var runAction = function () {
						if (main_core.Type.isArrayFilled(preset.options.actions)) {
							return Promise.all(preset.options.actions.map(function (action) {
								if (action.id === 'showTour') {
									var _guide$getPopup, _guide$getPopup$setCl;
									var rootWindow = landing_pageobject.PageObject.getRootWindow();
									var guide = new rootWindow.BX.UI.Tour.Guide({
										onEvents: false,
										steps: action.data.steps
									});
									(_guide$getPopup = guide.getPopup()) === null || _guide$getPopup === void 0 || (_guide$getPopup$setCl = _guide$getPopup.setClosingByEsc) === null || _guide$getPopup$setCl === void 0 || _guide$getPopup$setCl.call(_guide$getPopup, true);
									guide.start();
								}
								if (action.id === 'showHelp') {
									if (window.top.BX.Helper) {
										window.top.BX.Helper.show(action.data.href);
									}
								}
								if (action.id === 'check') {
									return crm_form_client.FormClient.getInstance().check({
										templateId: preset.options.id
									}).then(function (result) {
										if (result.success === false) {
											var checkActionConfirm = _this14.getCheckActionConfirm();
											checkActionConfirm.setTitle(result.message.title);
											checkActionConfirm.setMessage(result.message.description);
											checkActionConfirm.setOkCaption(result.message.confirmButton);
											checkActionConfirm.setCancelCaption(result.message.cancelButton);
											return new Promise(function (resolve) {
												checkActionConfirm.setOkCallback(function () {
													answerConfirm(checkActionConfirm);
													checkActionConfirm.getOkButton().setDisabled(false);
													checkActionConfirm.getCancelButton().setDisabled(false);
													checkActionConfirm.close();
													resolve(true);
												});
												checkActionConfirm.setCancelCallback(function () {
													answerConfirm(checkActionConfirm);
													checkActionConfirm.getOkButton().setDisabled(false);
													checkActionConfirm.getCancelButton().setDisabled(false);
													checkActionConfirm.close();
													resolve(false);
												});
												showConfirm(checkActionConfirm, function () {
													checkActionConfirm.cancelCallback(checkActionConfirm);
												});
											});
										}
										return Promise.resolve(true);
									});
								}
								return Promise.resolve();
							}));
						}
						return Promise.resolve();
					}();
					if (preset.options.openable) {
						this.showLoader();
						void runAction.then(function (actions) {
							var actionsResult = function () {
								if (main_core.Type.isArrayFilled(preset.options.actions)) {
									return preset.options.actions.reduce(function (acc, item, index) {
										return _objectSpread(_objectSpread({}, acc), {}, babelHelpers.defineProperty({}, item.id, actions[index]));
									}, {});
								}
								return {};
							}();
							if (Reflect.has(actionsResult, 'check') && actionsResult.check === true || !Reflect.has(actionsResult, 'check')) {
								_this14.getPresets().forEach(function (currentPreset) {
									currentPreset.deactivate();
								});
								preset.activate();
								crm_form_client.FormClient.getInstance().prepareOptions(_this14.getFormOptions(), {
									templateId: preset.options.id
								}).then(function (result) {
									return landing_backend.Backend.getInstance().action('Form::getCrmFields').then(function (crmFields) {
										_this14.setCrmFields(crmFields);
										landing_ui_panel_fieldspanel.FieldsPanel.getInstance().setCrmFields(crmFields);
										return result;
									});
								}).then(function (result) {
									var _this14$getFormOption;
									BX.Landing.UI.Panel.Top.getInstance().setFormName(result.name);
									var currentBindings = (_this14$getFormOption = _this14.getFormOptions().data) === null || _this14$getFormOption === void 0 ? void 0 : _this14$getFormOption.legalDocuments;
									var preparedOptions = _objectSpread(_objectSpread({}, result), {}, {
										templateId: preset.options.id
									});
									if (main_core.Type.isPlainObject(currentBindings)) {
										_this14.stageLegalDocuments(currentBindings, preparedOptions);
									} else {
										_this14.setFormOptions(preparedOptions);
									}
									_this14.getCrmForm().adjust(main_core.Runtime.clone(_this14.getFormOptions().data));
									if (_this14.isFormCreated()) {
										_this14.onPresetFieldClick();
										_this14.activatePreset(preset.options.id);
									} else {
										_superPropGet(FormSettingsPanel, "applyPreset", _this14, 3)([preset]);
										if (main_core.Type.isArrayFilled(preset.options.expertModeItems)) {
											main_core.Dom.show(_this14.getExpertSwitcherLayout());
											_this14.onExpertModeChange();
										} else {
											main_core.Dom.hide(_this14.getExpertSwitcherLayout());
										}
									}
									_this14.hideLoader();
								});
							} else {
								_this14.hideLoader();
								_this14.enableTransparentMode();
								if (lastPreset) {
									lastPreset.activate();
									preset.deactivate();
								}
							}
						});
					}
				} else {
					if (preset.options.openable) {
						_superPropGet(FormSettingsPanel, "applyPreset", this, 3)([preset]);
						if (main_core.Type.isArrayFilled(preset.options.expertModeItems)) {
							main_core.Dom.show(this.getExpertSwitcherLayout());
							this.onExpertModeChange();
						} else {
							main_core.Dom.hide(this.getExpertSwitcherLayout());
						}
						this.hideLoader();
					}
					preset.activate();
				}
			}
		}, {
			key: "getFormNode",
			value: function getFormNode() {
				var _this15 = this;
				return this.cache.remember('formNode', function () {
					return _this15.getCurrentBlock().node.querySelector('[data-b24form-use-style]');
				});
			}
		}, {
			key: "useBlockDesign",
			value: function useBlockDesign() {
				var _this16 = this;
				return this.cache.remember('useBlockDesign', function () {
					return main_core.Text.toBoolean(main_core.Dom.attr(_this16.getFormNode(), 'data-b24form-use-style'));
				});
			}
		}, {
			key: "getCurrentCrmEntityName",
			value: function getCurrentCrmEntityName() {
				var scheme = this.getFormOptions().document.scheme;
				var schemeItem = this.getFormDictionary().document.schemes.find(function (item) {
					return String(scheme) === String(item.id);
				});
				return schemeItem.name;
			}
		}, {
			key: "getNotSynchronizedFields",
			value: function getNotSynchronizedFields() {
				return crm_form_client.FormClient.getInstance().checkFields(this.getFormOptions()).then(function (result) {
					return result;
				});
			}
		}, {
			key: "showSynchronizationPopup",
			value: function showSynchronizationPopup(notSynchronizedFields) {
				var _this17 = this;
				return new Promise(function (resolve) {
					var _messageBox$getPopupW;
					var answered = false;
					var onOk = function onOk(messageBox) {
						answered = true;
						messageBox.close();
						resolve(true);
					};
					var onCancel = function onCancel(messageBox) {
						answered = true;
						messageBox.close();
						resolve(false);
					};
					var messageDescription = function () {
						var entityName = landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_ENTITY_TEMPLATE').replace('{entityName}', main_core.Text.encode(_this17.getCurrentCrmEntityName()));
						return landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_DESCRIPTION').replace('{entityName}', main_core.Text.encode(entityName));
					}();
					var messageText = function () {
						var fields = babelHelpers.toConsumableArray(notSynchronizedFields).map(function (field) {
							return landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_FIELD_TEMPLATE').replace('{fieldName}', main_core.Text.encode(field));
						});
						if (notSynchronizedFields.length > 1) {
							var lastField = fields.pop();
							return landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_TEXT').replace('{fieldsList}', fields.join(', ')).replace('{lastField}', lastField);
						}
						return landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_TEXT_1').replace('{field}', fields.join(', '));
					}();
					var messageBox = window.top.BX.UI.Dialogs.MessageBox.confirm("".concat(messageDescription, "<br><br>").concat(messageText), landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_TITLE'), onOk, landing_loc.Loc.getMessage('LANDING_SYNCHRONIZATION_POPUP_OK_BUTTON_LABEL'), onCancel, null, true);
					var popup = messageBox === null || messageBox === void 0 || (_messageBox$getPopupW = messageBox.getPopupWindow) === null || _messageBox$getPopupW === void 0 ? void 0 : _messageBox$getPopupW.call(messageBox);
					if (popup) {
						popup.setClosingByEsc(true);
						popup.subscribe('onClose', function () {
							if (!answered) {
								onCancel(messageBox);
							}
						});
					}
				});
			}
		}, {
			key: "showSynchronizationErrorPopup",
			value: function showSynchronizationErrorPopup(errors) {
				var message = errors.reduce(function (acc, item) {
					return "".concat(acc, "\n\n").concat(item);
				}, '');
				window.top.BX.UI.Dialogs.MessageBox.show({
					message: message,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
					useAirDesign: true,
					popupOptions: {
						closeByEsc: true
					}
				});
			}
		}, {
			key: "getErrorAlert",
			value: function getErrorAlert() {
				return this.cache.remember('errorAlert', function () {
					var rootWindow = landing_pageobject.PageObject.getRootWindow();
					return new rootWindow.BX.UI.Dialogs.MessageBox({
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
						okCaption: landing_loc.Loc.getMessage('LANDING_FORM_SAVE_CAPTCHA_ALERT_OK_TEXT'),
						useAirDesign: true,
						popupOptions: {
							maxHeight: 310,
							closeByEsc: true
						}
					});
				});
			}
		}, {
			key: "onSaveClick",
			value: function () {
				var _onSaveClick = babelHelpers.asyncToGenerator(/*#__PURE__*/_regenerator().m(function _callee() {
					var _this18 = this;
					var formSession, dictionary, rootWindow, _rootWindow, formChanges, _t;
					return _regenerator().w(function (_context) {
						while (1) switch (_context.p = _context.n) {
							case 0:
								formSession = _classPrivateFieldGet(_formSession, this);
								dictionary = this.getFormDictionary();
								BX.onCustomEvent(this, 'BX.Landing.Block:onFormSave', [this.getCurrentBlock().id]);
								if (!(main_core.Type.isPlainObject(dictionary.permissions) && main_core.Type.isPlainObject(dictionary.permissions.tariff) && dictionary.permissions.tariff.restricted === true)) {
									_context.n = 1;
									break;
								}
								rootWindow = landing_pageobject.PageObject.getRootWindow();
								rootWindow.BX.UI.InfoHelper.show('limit_crm_webform_edit');
								return _context.a(2);
							case 1:
								if (!(main_core.Type.isPlainObject(dictionary.permissions) && main_core.Type.isPlainObject(dictionary.permissions.form) && dictionary.permissions.form.edit === false)) {
									_context.n = 2;
									break;
								}
								_rootWindow = landing_pageobject.PageObject.getRootWindow();
								_rootWindow.BX.UI.Dialogs.MessageBox.show({
									message: landing_loc.Loc.getMessage('LANDING_FORM_SAVE_PERMISSION_DENIED'),
									buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
									useAirDesign: true,
									popupOptions: {
										closeByEsc: true
									}
								});
								return _context.a(2);
							case 2:
								main_core.Dom.addClass(this.getSaveButton().layout, 'ui-btn-wait');
								_context.p = 3;
							case 4:
								formChanges = _classPrivateFieldGet(_formChangeQueue, this);
								_context.n = 5;
								return formChanges;
							case 5:
								if (formSession === _classPrivateFieldGet(_formSession, this) && formChanges !== _classPrivateFieldGet(_formChangeQueue, this)) {
									_context.n = 4;
									break;
								}
							case 6:
								_context.n = 8;
								break;
							case 7:
								_context.p = 7;
								_t = _context.v;
								if (formSession === _classPrivateFieldGet(_formSession, this)) {
									_assertClassBrand(_FormSettingsPanel_brand, this, _onSaveError).call(this, _t);
								}
								return _context.a(2);
							case 8:
								if (!(formSession !== _classPrivateFieldGet(_formSession, this))) {
									_context.n = 9;
									break;
								}
								return _context.a(2);
							case 9:
								_assertClassBrand(_FormSettingsPanel_brand, this, _flushPreview).call(this);
								this.getNotSynchronizedFields().then(function (result) {
									if (main_core.Type.isPlainObject(result.sync)) {
										if (main_core.Type.isArrayFilled(result.sync.errors)) {
											_this18.showSynchronizationErrorPopup(result.sync.errors);
											return false;
										}
										if (main_core.Type.isArrayFilled(result.sync.fields)) {
											var fieldLabels = result.sync.fields.map(function (field) {
												return field.label;
											});
											return _this18.showSynchronizationPopup(fieldLabels);
										}
									}
									return true;
								}).then(function (isConfirmed) {
									if (formSession !== _classPrivateFieldGet(_formSession, _this18)) {
										return;
									}
									if (isConfirmed) {
										var uri = new main_core.Uri(window.top.location.toString());
										uri.removeQueryParam('formCreated');
										window.top.history.replaceState(null, document.title, uri.toString());
										var initialOptions = _this18.getInitialFormOptions();
										var currentOptions = _this18.getFormOptions();
										var options = function () {
											if (!_this18.isCrmFormPage()) {
												var clonedOptions = main_core.Runtime.clone(currentOptions);
												clonedOptions.data.design = main_core.Runtime.clone(initialOptions.data.design);
												return clonedOptions;
											}
											return currentOptions;
										}();
										void crm_form_client.FormClient.getInstance().saveOptions(options).then(function (result) {
											BX.onCustomEvent(_this18, 'BX.Landing.Block:onAfterFormSave', [_this18.getCurrentBlock().id]);
											_this18.setFormOptions(result);
											_this18.setInitialFormOptions(result);
											_this18.adjustCrmFormIdentification(result);
											crm_form_client.FormClient.getInstance().resetCache(result.id);
											main_core.Dom.removeClass(_this18.getSaveButton().layout, 'ui-btn-wait');
											var activeButton = _this18.getSidebarButtons().find(function (button) {
												return button.isActive();
											});
											return landing_backend.Backend.getInstance().action('Form::getCrmFields').then(function (crmFields) {
												_this18.setCrmFields(crmFields);
												landing_ui_panel_fieldspanel.FieldsPanel.getInstance().setCrmFields(crmFields);
												if (activeButton && !main_core.Dom.hasClass(_this18.layout, 'landing-ui-panel-mode-transparent')) {
													activeButton.getLayout().click();
												}
												return result;
											});
										}).catch(function (errors) {
											return _assertClassBrand(_FormSettingsPanel_brand, _this18, _onSaveError).call(_this18, errors);
										});
										if (_this18.useBlockDesign() && _this18.isCrmFormPage()) {
											_this18.disableUseBlockDesign();
										}
									} else {
										main_core.Dom.removeClass(_this18.getSaveButton().layout, 'ui-btn-wait');
									}
								});
							case 10:
								return _context.a(2);
						}
					}, _callee, this, [[3, 7]]);
				}));
				function onSaveClick() {
					return _onSaveClick.apply(this, arguments);
				}
				return onSaveClick;
			}()
		}, {
			key: "isChanged",
			value: function isChanged() {
				return JSON.stringify(this.getFormOptions()) !== JSON.stringify(this.getInitialFormOptions());
			}
		}, {
			key: "disableUseBlockDesign",
			value: function disableUseBlockDesign() {
				main_core.Dom.attr(this.getFormNode(), 'data-b24form-use-style', 'N');
				this.cache.set('useBlockDesign', false);
				landing_backend.Backend.getInstance().action('Landing\\Block::updateNodes', {
					block: this.getCurrentBlock().id,
					data: {
						'.bitrix24forms': {
							attrs: {
								'data-b24form-use-style': 'N'
							}
						}
					},
					lid: this.getCurrentBlock().lid,
					siteId: this.getCurrentBlock().siteId
				}, {
					code: this.getCurrentBlock().manifest.code
				}).then(function (result) {
					return landing_history.History.getInstance().push();
				});
			}
		}, {
			key: "onCancelClick",
			value: function onCancelClick() {
				_assertClassBrand(_FormSettingsPanel_brand, this, _cancelPreview).call(this);
				var initialFormOptions = this.getInitialFormOptions();
				this.getCrmForm().adjust(initialFormOptions.data);
				BX.Landing.UI.Panel.Top.getInstance().setFormName(initialFormOptions.name);
				void this.hide();
			}
		}, {
			key: "hide",
			value: function hide() {
				_assertClassBrand(_FormSettingsPanel_brand, this, _cancelPreview).call(this);
				_classPrivateFieldSet(_formSession, this, _classPrivateFieldGet(_formSession, this) + 1);
				_classPrivateFieldSet(_formChangeQueue, this, Promise.resolve());
				main_core.Dom.removeClass(this.getSaveButton().layout, 'ui-btn-wait');
				this.clearContent();
				var editorWindow = landing_pageobject.PageObject.getEditorWindow();
				main_core.Dom.removeClass(editorWindow.document.body, 'landing-ui-hide-action-panels-form');
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				main_core.Dom.removeClass(rootWindow.document.body, 'landing-ui-hide-action-panels-form');
				this.enableHistory();
				return _superPropGet(FormSettingsPanel, "hide", this, 3)([]);
			}
		}, {
			key: "onSidebarButtonClick",
			value: function onSidebarButtonClick(event) {
				var _this19 = this;
				var target = event.getTarget();
				_assertClassBrand(_FormSettingsPanel_brand, this, _flushPreview).call(this);
				this.clearContent();
				if (target.options.id === 'design') {
					this.onFormDesignButtonClick();
				} else {
					var contentRequest = _classPrivateFieldGet(_contentRequest, this);
					var activeButton = this.sidebarButtons.getActive();
					if (activeButton) {
						activeButton.deactivate();
					}
					target.activate();
					main_core.Dom.addClass(this.content, 'landing-ui-panel-base-preset-fade');
					this.showContentLoader();
					void this.getContent(target.id).then(function (content) {
						if (contentRequest !== _classPrivateFieldGet(_contentRequest, _this19)) {
							var _content$destroy;
							content === null || content === void 0 || (_content$destroy = content.destroy) === null || _content$destroy === void 0 || _content$destroy.call(content);
							return;
						}
						_classPrivateFieldSet(_currentContent, _this19, content);
						_classPrivateFieldSet(_contentTimer, _this19, setTimeout(function () {
							main_core.Dom.removeClass(_this19.content, 'landing-ui-panel-base-preset-fade');
							_this19.hideContentLoader();
							if (content) {
								content.subscribe('onChange', _this19.onChange);
								main_core.Dom.append(content.getLayout(), _this19.content);
							}
						}, 300));
					});
				}
			}
		}, {
			key: "clearContent",
			value: function clearContent() {
				_assertClassBrand(_FormSettingsPanel_brand, this, _cancelPreview).call(this);
				_classPrivateFieldSet(_contentRequest, this, _classPrivateFieldGet(_contentRequest, this) + 1);
				clearTimeout(_classPrivateFieldGet(_contentTimer, this));
				main_core.Dom.removeClass(this.content, 'landing-ui-panel-base-preset-fade');
				if (_classPrivateFieldGet(_currentContent, this)) {
					var _classPrivateFieldGet4, _classPrivateFieldGet5;
					_classPrivateFieldGet(_currentContent, this).unsubscribe('onChange', this.onChange);
					(_classPrivateFieldGet4 = (_classPrivateFieldGet5 = _classPrivateFieldGet(_currentContent, this)).destroy) === null || _classPrivateFieldGet4 === void 0 || _classPrivateFieldGet4.call(_classPrivateFieldGet5);
					_classPrivateFieldSet(_currentContent, this, null);
				}
				_superPropGet(FormSettingsPanel, "clearContent", this, 3)([]);
			}
		}], [{
			key: "getInstance",
			value: function getInstance() {
				var rootWindow = landing_pageobject.PageObject.getRootWindow();
				var rootWindowPanel = rootWindow.BX.Landing.UI.Panel.FormSettingsPanel;
				if (!rootWindowPanel.instance && !FormSettingsPanel.instance) {
					rootWindowPanel.instance = new FormSettingsPanel();
				}
				return rootWindowPanel.instance || FormSettingsPanel.instance;
			}
		}, {
			key: "sanitize",
			value: function sanitize(value) {
				if (main_core.Type.isStringFilled(value)) {
					return main_core.Text.decode(value).replace(/<style[^>]*>.*<\/style>/gm, '').replace(/<script[^>]*>.*<\/script>/gm, '').replace(/<[^>]+>/gm, '');
				}
				return value;
			}
		}]);
	}(landing_ui_panel_basepresetpanel.BasePresetPanel);
	function _updatePreview(options) {
		BX.Landing.UI.Panel.Top.getInstance().setFormName(options.name);
		this.getCrmForm().adjust(main_core.Runtime.clone(options.data));
	}
	function _cancelPreview() {
		clearTimeout(_classPrivateFieldGet(_previewTimer, this));
		_classPrivateFieldSet(_previewTimer, this, null);
	}
	function _flushPreview() {
		if (_classPrivateFieldGet(_previewTimer, this) !== null) {
			_assertClassBrand(_FormSettingsPanel_brand, this, _cancelPreview).call(this);
			_assertClassBrand(_FormSettingsPanel_brand, this, _updatePreview).call(this, this.getFormOptions());
		}
	}
	function _onSaveError(errors) {
		this.retainLegalDocumentsOnConflict(errors);
		if (main_core.Type.isArrayFilled(errors)) {
			if (_assertClassBrand(_FormSettingsPanel_brand, this, _isPhoneValidationError).call(this, errors)) {
				_assertClassBrand(_FormSettingsPanel_brand, this, _showPhoneVerifySlider).call(this);
			} else {
				var errorMessage = errors.map(function (item) {
					return main_core.Text.encode(item.message);
				}).join('<br><br>');
				var errorAlert = this.getErrorAlert();
				errorAlert.setMessage(errorMessage);
				errorAlert.show();
			}
		} else {
			var rootWindow = landing_pageobject.PageObject.getRootWindow();
			rootWindow.BX.UI.Dialogs.MessageBox.show({
				message: landing_loc.Loc.getMessage('LANDING_FORM_SAVE_UNKNOWN_ERROR_ALERT_TEXT'),
				title: landing_loc.Loc.getMessage('LANDING_FORM_SAVE_ERROR_ALERT_TITLE'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				useAirDesign: true,
				popupOptions: {
					closeByEsc: true
				}
			});
		}
		main_core.Dom.removeClass(this.getSaveButton().layout, 'ui-btn-wait');
	}
	function _isPhoneValidationError(errors) {
		var _this20 = this;
		return errors.some(function (error) {
			return error.code === _classPrivateFieldGet(_phoneDoesntVerifiedResponseCode, _this20);
		});
	}
	function _showPhoneVerifySlider() {
		if (typeof bitrix24_phoneverify.PhoneVerify !== 'undefined') {
			bitrix24_phoneverify.PhoneVerify.getInstance().setEntityType(PHONE_VERIFY_FORM_ENTITY).setEntityId(this.getCurrentFormId()).startVerify({
				sliderTitle: landing_loc.Loc.getMessage('LANDING_FORM_EDITOR_PHONE_VERIFY_CUSTOM_SLIDER_TITLE'),
				title: landing_loc.Loc.getMessage('LANDING_FORM_EDITOR_PHONE_VERIFY_CUSTOM_TITLE'),
				description: landing_loc.Loc.getMessage('LANDING_FORM_EDITOR_PHONE_VERIFY_CUSTOM_DESCRIPTION')
			});
		}
	}

	exports.FormSettingsPanel = FormSettingsPanel;

})(this.BX.Landing.UI.Panel = this.BX.Landing.UI.Panel || {}, BX.Landing.UI.Panel, BX.Landing, BX.Landing, BX, BX.Landing, BX, BX.Crm.Form, BX.UI, BX.Landing, BX.Landing.UI.Panel, BX.UI.Dialogs, BX.UI, BX.Landing.UI.Button, BX.UI.Tour, BX.Landing.UI.Panel, BX.Bitrix24, BX.UI, BX.UI, BX, BX.Landing);
//# sourceMappingURL=formsettingspanel.bundle.js.map
