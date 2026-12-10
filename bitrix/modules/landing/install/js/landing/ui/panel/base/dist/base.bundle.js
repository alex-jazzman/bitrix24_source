/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.UI = this.BX.Landing.UI || {};
(function (exports, main_core, main_core_events, landing_loc, landing_ui_a11y, landing_pageobject) {
	'use strict';

	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration(e, a), a.add(e); }
	function _classPrivateFieldInitSpec(e, t, a) { _checkPrivateRedeclaration(e, t), t.set(e, a); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _classPrivateFieldSet(s, a, r) { return s.set(_assertClassBrand(s, a), r), r; }
	function _classPrivateFieldGet(s, a) { return s.get(_assertClassBrand(s, a)); }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }

	// A property of the root window, not a module variable: the root window and the editor frame load their own
	// copies of this extension, and both have to share one stack.
	var INSTANCE_KEY = '__landingEscapeCoordinator';
	var windowResolver = null;
	function resolveDefaultWindows() {
		var _PageObject$findEdito = landing_pageobject.PageObject.findEditorWindows(),
			rootWindow = _PageObject$findEdito.rootWindow,
			editorWindow = _PageObject$findEdito.editorWindow;
		var home = rootWindow !== null && rootWindow !== void 0 ? rootWindow : window;
		var listen = [rootWindow, editorWindow].filter(function (win, index, list) {
			return win !== null && list.indexOf(win) === index;
		});
		var copies = [];
		var roles = [[editorWindow, 'editor'], [home, 'root'], [window.top, 'top']];
		roles.forEach(function (_ref) {
			var _ref2 = babelHelpers.slicedToArray(_ref, 2),
				win = _ref2[0],
				role = _ref2[1];
			if (win === null || copies.some(function (copy) {
				return copy.window === win;
			})) {
				return;
			}
			try {
				copies.push({
					window: win,
					BX: win.BX,
					document: win.document,
					role: role
				});
			} catch (_unused) {
				// cross-origin window
			}
		});
		return {
			home: home,
			listen: listen.length > 0 ? listen : [window],
			copies: copies,
			top: window.top
		};
	}
	function resolveWindows() {
		return main_core.Type.isFunction(windowResolver) ? windowResolver() : resolveDefaultWindows();
	}
	function isEscapeKey(event) {
		return event.key === 'Escape' || event.keyCode === 27;
	}
	function getEventDocument(event) {
		var _ref3, _target$document;
		var target = event.currentTarget;
		if (main_core.Type.isNil(target)) {
			return null;
		}
		if (target.nodeType === Node.DOCUMENT_NODE) {
			return target;
		}
		return (_ref3 = (_target$document = target.document) !== null && _target$document !== void 0 ? _target$document : target.ownerDocument) !== null && _ref3 !== void 0 ? _ref3 : null;
	}
	function isOnExpandedCombobox(event, eventDocument) {
		var selector = '[role="combobox"][aria-expanded="true"]';
		var candidates = [event.target, eventDocument === null || eventDocument === void 0 ? void 0 : eventDocument.activeElement];
		return candidates.some(function (element) {
			return main_core.Type.isElementNode(element) && element.matches(selector);
		});
	}
	function getPopupManager(copy) {
		var _copy$BX;
		var popupManager = (_copy$BX = copy.BX) === null || _copy$BX === void 0 || (_copy$BX = _copy$BX.Main) === null || _copy$BX === void 0 ? void 0 : _copy$BX.PopupManager;
		return main_core.Type.isNil(popupManager) ? null : popupManager;
	}
	function isInDocument(popup, eventDocument) {
		var container = main_core.Type.isFunction(popup.getPopupContainer) ? popup.getPopupContainer() : null;
		return Boolean(container) && container.ownerDocument === eventDocument;
	}
	function getShownHint(copy, eventDocument) {
		var _copy$BX2;
		var hintId = (_copy$BX2 = copy.BX) === null || _copy$BX2 === void 0 || (_copy$BX2 = _copy$BX2.UI) === null || _copy$BX2 === void 0 || (_copy$BX2 = _copy$BX2.Hint) === null || _copy$BX2 === void 0 ? void 0 : _copy$BX2.id;
		var popupManager = getPopupManager(copy);
		if (!hintId || !popupManager || !main_core.Type.isFunction(popupManager.getPopupById)) {
			return null;
		}
		var hint = popupManager.getPopupById(hintId);
		if (hint && main_core.Type.isFunction(hint.isShown) && hint.isShown() && isInDocument(hint, eventDocument)) {
			return hint;
		}
		return null;
	}
	function hasBlockingPopup(copy, eventDocument) {
		var _copy$BX3;
		var popupManager = getPopupManager(copy);
		if (!popupManager || !main_core.Type.isFunction(popupManager.getPopups)) {
			return false;
		}
		if (main_core.Type.isFunction(popupManager.isAnyPopupBlockingBackgroundEscShown) && !popupManager.isAnyPopupBlockingBackgroundEscShown()) {
			return false;
		}
		var hintId = (_copy$BX3 = copy.BX) === null || _copy$BX3 === void 0 || (_copy$BX3 = _copy$BX3.UI) === null || _copy$BX3 === void 0 || (_copy$BX3 = _copy$BX3.Hint) === null || _copy$BX3 === void 0 ? void 0 : _copy$BX3.id;
		var hint = hintId && main_core.Type.isFunction(popupManager.getPopupById) ? popupManager.getPopupById(hintId) : null;
		return popupManager.getPopups().some(function (popup) {
			return popup !== hint && main_core.Type.isFunction(popup.shouldBlockBackgroundEsc) && popup.isShown() && popup.shouldBlockBackgroundEsc() && isInDocument(popup, eventDocument);
		});
	}
	function isEditingIn(copy, eventDocument) {
		var _copy$BX4, _landing$UI, _field$isEditable, _landing$UI2, _landing$Node, _node$isEditable;
		if (copy.role !== 'editor' && copy.role !== 'root') {
			return false;
		}
		var landing = (_copy$BX4 = copy.BX) === null || _copy$BX4 === void 0 ? void 0 : _copy$BX4.Landing;
		var field = landing === null || landing === void 0 || (_landing$UI = landing.UI) === null || _landing$UI === void 0 || (_landing$UI = _landing$UI.Field) === null || _landing$UI === void 0 || (_landing$UI = _landing$UI.BaseField) === null || _landing$UI === void 0 ? void 0 : _landing$UI.currentField;
		if (field !== null && field !== void 0 && (_field$isEditable = field.isEditable) !== null && _field$isEditable !== void 0 && _field$isEditable.call(field) && (landing === null || landing === void 0 || (_landing$UI2 = landing.UI) === null || _landing$UI2 === void 0 || (_landing$UI2 = _landing$UI2.Panel) === null || _landing$UI2 === void 0 || (_landing$UI2 = _landing$UI2.EditorPanel) === null || _landing$UI2 === void 0 || (_landing$UI2 = _landing$UI2.instance) === null || _landing$UI2 === void 0 || (_landing$UI2 = _landing$UI2.layout) === null || _landing$UI2 === void 0 ? void 0 : _landing$UI2.ownerDocument) === eventDocument) {
			return true;
		}
		var node = landing === null || landing === void 0 || (_landing$Node = landing.Node) === null || _landing$Node === void 0 || (_landing$Node = _landing$Node.Text) === null || _landing$Node === void 0 ? void 0 : _landing$Node.currentNode;
		return Boolean(node === null || node === void 0 || (_node$isEditable = node.isEditable) === null || _node$isEditable === void 0 ? void 0 : _node$isEditable.call(node)) && copy.document === eventDocument;
	}

	/**
	 * One Escape closes one top layer of the editor: the panels register here while they are shown, and the
	 * coordinator listens to the documents of the root window and of the editor frame only while it has any.
	 * The decision is taken from a snapshot in the capture phase on the window and applied in the bubble phase
	 * on the document, so the handlers of the layers themselves run in between.
	 *
	 * @internal for the extensions of landing only
	 * @memberOf BX.Landing.UI.Panel
	 */
	var _stack = /*#__PURE__*/new WeakMap();
	var _decisions = /*#__PURE__*/new WeakMap();
	var _isHolding = /*#__PURE__*/new WeakMap();
	var _isKeyUpTaken = /*#__PURE__*/new WeakMap();
	var _listened = /*#__PURE__*/new WeakMap();
	var _topWindow = /*#__PURE__*/new WeakMap();
	var _EscapeCoordinator_brand = /*#__PURE__*/new WeakSet();
	var _handleKeyDownCapture = /*#__PURE__*/new WeakMap();
	var _handleKeyDownBubble = /*#__PURE__*/new WeakMap();
	var _handleKeyUpCapture = /*#__PURE__*/new WeakMap();
	var _handleBlur = /*#__PURE__*/new WeakMap();
	var EscapeCoordinator = /*#__PURE__*/function () {
		function EscapeCoordinator() {
			var _this = this;
			babelHelpers.classCallCheck(this, EscapeCoordinator);
			_classPrivateMethodInitSpec(this, _EscapeCoordinator_brand);
			_classPrivateFieldInitSpec(this, _stack, []);
			_classPrivateFieldInitSpec(this, _decisions, new WeakMap());
			_classPrivateFieldInitSpec(this, _isHolding, false);
			// main.popup closes on keyup: the keyup of a press that closed a hint must not close the popup under it.
			_classPrivateFieldInitSpec(this, _isKeyUpTaken, false);
			_classPrivateFieldInitSpec(this, _listened, []);
			_classPrivateFieldInitSpec(this, _topWindow, null);
			_classPrivateFieldInitSpec(this, _handleKeyDownCapture, function (event) {
				if (!event.repeat) {
					_assertClassBrand(_EscapeCoordinator_brand, _this, _stopHolding).call(_this);
				}
				if (isEscapeKey(event)) {
					if (!event.repeat) {
						_classPrivateFieldSet(_isKeyUpTaken, _this, false);
					}
					_classPrivateFieldGet(_decisions, _this).set(event, _assertClassBrand(_EscapeCoordinator_brand, _this, _decide).call(_this, event));
				}
			});
			_classPrivateFieldInitSpec(this, _handleKeyDownBubble, function (event) {
				var decision = _classPrivateFieldGet(_decisions, _this).get(event);
				if (!decision || decision.applied || decision.type === 'none') {
					return;
				}
				decision.applied = true;
				_assertClassBrand(_EscapeCoordinator_brand, _this, _apply).call(_this, decision, event);
			});
			// The capture phase on the window comes before the listener of main.popup on the document.
			_classPrivateFieldInitSpec(this, _handleKeyUpCapture, function (event) {
				if (isEscapeKey(event)) {
					if (_classPrivateFieldGet(_isKeyUpTaken, _this)) {
						_classPrivateFieldSet(_isKeyUpTaken, _this, false);
						event.stopPropagation();
					}
					_assertClassBrand(_EscapeCoordinator_brand, _this, _stopHolding).call(_this);
				}
			});
			_classPrivateFieldInitSpec(this, _handleBlur, function () {
				try {
					if (_classPrivateFieldGet(_topWindow, _this) && _classPrivateFieldGet(_topWindow, _this).document.hasFocus()) {
						return;
					}
				} catch (_unused2) {
					// a cross-origin top tells nothing about the focus
				}
				_classPrivateFieldSet(_isKeyUpTaken, _this, false);
				_assertClassBrand(_EscapeCoordinator_brand, _this, _stopHolding).call(_this);
			});
		}
		return babelHelpers.createClass(EscapeCoordinator, [{
			key: "hasActiveLayer",
			value: function hasActiveLayer() {
				var _this2 = this;
				var now = performance.now();
				return _classPrivateFieldGet(_stack, this).some(function (entry) {
					return _assertClassBrand(_EscapeCoordinator_brand, _this2, _getState).call(_this2, entry, now) !== 'inactive';
				});
			}
		}, {
			key: "register",
			value: function register(layer) {
				if (!_classPrivateFieldGet(_stack, this).some(function (entry) {
					return entry.layer === layer;
				})) {
					_classPrivateFieldGet(_stack, this).push({
						layer: layer,
						registeredAt: performance.now()
					});
				}
				_assertClassBrand(_EscapeCoordinator_brand, this, _syncSubscriptions).call(this);
			}
		}, {
			key: "unregister",
			value: function unregister(layer) {
				var index = _classPrivateFieldGet(_stack, this).findIndex(function (entry) {
					return entry.layer === layer;
				});
				if (index === -1) {
					return;
				}
				_classPrivateFieldGet(_stack, this).splice(index, 1);
				_assertClassBrand(_EscapeCoordinator_brand, this, _syncSubscriptions).call(this);
			}

			/**
			 * @internal the decision taken for the event in the capture phase, if it was taken
			 */
		}, {
			key: "getDecision",
			value: function getDecision(event) {
				var _classPrivateFieldGet2, _classPrivateFieldGet3;
				return (_classPrivateFieldGet2 = (_classPrivateFieldGet3 = _classPrivateFieldGet(_decisions, this).get(event)) === null || _classPrivateFieldGet3 === void 0 ? void 0 : _classPrivateFieldGet3.type) !== null && _classPrivateFieldGet2 !== void 0 ? _classPrivateFieldGet2 : null;
			}

			/**
			 * @internal drops the stack, the hold and the listeners
			 */
		}, {
			key: "dispose",
			value: function dispose() {
				_classPrivateFieldSet(_stack, this, []);
				_classPrivateFieldSet(_isHolding, this, false);
				_classPrivateFieldSet(_isKeyUpTaken, this, false);
				_classPrivateFieldSet(_decisions, this, new WeakMap());
				_assertClassBrand(_EscapeCoordinator_brand, this, _syncSubscriptions).call(this);
			}
		}], [{
			key: "getInstance",
			value: function getInstance() {
				var home = resolveWindows().home;
				if (!home[INSTANCE_KEY]) {
					Object.defineProperty(home, INSTANCE_KEY, {
						value: new EscapeCoordinator(),
						configurable: true,
						enumerable: false,
						writable: true
					});
				}
				return home[INSTANCE_KEY];
			}
		}, {
			key: "peekInstance",
			value: function peekInstance() {
				var _resolveWindows$home$;
				return (_resolveWindows$home$ = resolveWindows().home[INSTANCE_KEY]) !== null && _resolveWindows$home$ !== void 0 ? _resolveWindows$home$ : null;
			}

			/**
			 * Whether Escape pressed in the document of the event belongs to something above the editing handlers:
			 * a shown blocking popup other than a hint, or the decision of the coordinator to close a hint or to swallow
			 * a repeat. Popups are checked live, so the answer holds with an empty stack too.
			 */
		}, {
			key: "isEscapeTakenAbove",
			value: function isEscapeTakenAbove(event) {
				var _EscapeCoordinator$pe;
				var eventDocument = getEventDocument(event);
				if (eventDocument === null) {
					return false;
				}
				if (resolveWindows().copies.some(function (copy) {
					return hasBlockingPopup(copy, eventDocument);
				})) {
					return true;
				}
				var decision = (_EscapeCoordinator$pe = EscapeCoordinator.peekInstance()) === null || _EscapeCoordinator$pe === void 0 ? void 0 : _EscapeCoordinator$pe.getDecision(event);
				return decision === 'hint' || decision === 'repeat';
			}
		}, {
			key: "setWindowResolverForTests",
			value: function setWindowResolverForTests(resolver) {
				windowResolver = resolver;
			}
		}, {
			key: "resetForTests",
			value: function resetForTests() {
				[resolveWindows().home, window].forEach(function (win) {
					var _win$INSTANCE_KEY;
					(_win$INSTANCE_KEY = win[INSTANCE_KEY]) === null || _win$INSTANCE_KEY === void 0 || _win$INSTANCE_KEY.dispose();
					Reflect.deleteProperty(win, INSTANCE_KEY);
				});
				windowResolver = null;
			}
		}]);
	}();
	function _getState(entry, now) {
		var layer = entry.layer,
			registeredAt = entry.registeredAt;
		if (!main_core.Type.isFunction(layer.getEscapeLayerState)) {
			return 'active';
		}
		return layer.getEscapeLayerState(now - registeredAt);
	}
	function _getTopLayer(now) {
		var _this3 = this;
		var top = null;
		_classPrivateFieldGet(_stack, this).forEach(function (entry) {
			var state = _assertClassBrand(_EscapeCoordinator_brand, _this3, _getState).call(_this3, entry, now);
			if (state === 'inactive') {
				return;
			}
			var priority = main_core.Type.isFunction(entry.layer.getEscapeLayerPriority) ? entry.layer.getEscapeLayerPriority() : 0;

			// The stack is in the order of showing, so among equal priorities the later one wins.
			if (top === null || priority >= top.priority) {
				top = {
					layer: entry.layer,
					state: state,
					priority: priority
				};
			}
		});
		return top;
	}
	function _syncSubscriptions() {
		var _this4 = this;
		var isNeeded = _classPrivateFieldGet(_stack, this).length > 0 || _classPrivateFieldGet(_isHolding, this);
		var windows = isNeeded ? resolveWindows() : null;
		var listen = isNeeded ? windows.listen : [];
		_classPrivateFieldGet(_listened, this).filter(function (win) {
			return !listen.includes(win);
		}).forEach(function (win) {
			return _assertClassBrand(_EscapeCoordinator_brand, _this4, _unbind).call(_this4, win);
		});
		listen.filter(function (win) {
			return !_classPrivateFieldGet(_listened, _this4).includes(win);
		}).forEach(function (win) {
			return _assertClassBrand(_EscapeCoordinator_brand, _this4, _bind).call(_this4, win);
		});
		_classPrivateFieldSet(_listened, this, babelHelpers.toConsumableArray(listen));
		_classPrivateFieldSet(_topWindow, this, isNeeded ? windows.top : null);
	}
	function _bind(win) {
		main_core.Event.bind(win, 'keydown', _classPrivateFieldGet(_handleKeyDownCapture, this), true);
		main_core.Event.bind(win.document, 'keydown', _classPrivateFieldGet(_handleKeyDownBubble, this));
		main_core.Event.bind(win, 'keyup', _classPrivateFieldGet(_handleKeyUpCapture, this), true);
		main_core.Event.bind(win, 'blur', _classPrivateFieldGet(_handleBlur, this));
	}
	function _unbind(win) {
		try {
			main_core.Event.unbind(win, 'keydown', _classPrivateFieldGet(_handleKeyDownCapture, this), true);
			main_core.Event.unbind(win.document, 'keydown', _classPrivateFieldGet(_handleKeyDownBubble, this));
			main_core.Event.unbind(win, 'keyup', _classPrivateFieldGet(_handleKeyUpCapture, this), true);
			main_core.Event.unbind(win, 'blur', _classPrivateFieldGet(_handleBlur, this));
		} catch (_unused3) {
			// the frame is gone together with its listeners
		}
	}
	function _startHolding() {
		_classPrivateFieldSet(_isHolding, this, true);
	}
	function _stopHolding() {
		if (!_classPrivateFieldGet(_isHolding, this)) {
			return;
		}
		_classPrivateFieldSet(_isHolding, this, false);
		_assertClassBrand(_EscapeCoordinator_brand, this, _syncSubscriptions).call(this);
	}
	function _decide(event) {
		var now = performance.now();
		var topLayer = _assertClassBrand(_EscapeCoordinator_brand, this, _getTopLayer).call(this, now);
		if (topLayer === null && !_classPrivateFieldGet(_isHolding, this)) {
			return {
				type: 'none'
			};
		}
		if (event.repeat) {
			return {
				type: 'repeat'
			};
		}
		var eventDocument = getEventDocument(event);
		if (event.isComposing || isOnExpandedCombobox(event, eventDocument)) {
			return {
				type: 'ignored'
			};
		}
		var copies = resolveWindows().copies;
		var hintCopy = copies.find(function (copy) {
			return getShownHint(copy, eventDocument) !== null;
		});
		if (hintCopy) {
			return {
				type: 'hint',
				copy: hintCopy
			};
		}
		if (copies.some(function (copy) {
			return hasBlockingPopup(copy, eventDocument);
		})) {
			return {
				type: 'popup'
			};
		}
		if (copies.some(function (copy) {
			return isEditingIn(copy, eventDocument);
		})) {
			return {
				type: 'editing'
			};
		}
		if (topLayer === null) {
			return {
				type: 'none'
			};
		}
		return {
			type: topLayer.state === 'entering' ? 'guard' : 'close',
			layer: topLayer.layer
		};
	}
	function _apply(decision, event) {
		var type = decision.type,
			copy = decision.copy,
			layer = decision.layer;
		if (type === 'repeat') {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		if (type === 'ignored') {
			event.stopPropagation();
			return;
		}
		_assertClassBrand(_EscapeCoordinator_brand, this, _startHolding).call(this);
		_classPrivateFieldSet(_isKeyUpTaken, this, type === 'hint');
		var isHandled = event.defaultPrevented && ['hint', 'guard', 'close'].includes(type);
		if (isHandled || type === 'popup' || type === 'editing') {
			event.stopPropagation();
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if (type === 'hint') {
			copy.BX.UI.Hint.hide();
		} else if (type === 'close') {
			layer.closeByEscapeKey();
		}
	}

	var _templateObject;
	function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
	function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), true).forEach(function (r) { babelHelpers.defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
	function _callSuper(t, o, e) { return o = babelHelpers.getPrototypeOf(o), babelHelpers.possibleConstructorReturn(t, o.apply(t, e) || t); }
	// Patched after build: super() initialises the given `this`; legacy heirs steal these constructors via .apply().

	// Longest panel leave animation (400ms) plus slack. Only matters when `animationend` is late.
	var HIDE_ANIMATION_TIMEOUT = 600;

	/**
	 * @memberOf BX.Landing.UI.Panel
	 */
	var BasePanel = /*#__PURE__*/function (_EventEmitter) {
		function BasePanel() {
			var _this;
			var id = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
			babelHelpers.classCallCheck(this, BasePanel);
			_this = _callSuper(this, BasePanel);
			_this.setEventNamespace('BX.Landing.UI.Panel.BasePanel');
			_this.id = main_core.Type.isString(id) ? id : BasePanel.makeId();
			_this.layout = BasePanel.createLayout(_this.id);
			_this.classShow = 'landing-ui-show';
			_this.classHide = 'landing-ui-hide';
			_this.forms = new BX.Landing.UI.Collection.FormCollection();
			_this.contextDocument = document;
			_this.contextWindow = _this.contextDocument.defaultView;
			_this.isDialog = false;
			_this._focusOpener = null;
			_this._focusTrapPromise = null;
			_this._onDialogEscape = _this.onDialogEscape.bind(_this);
			return _this;
		}

		// eslint-disable-next-line no-unused-vars
		babelHelpers.inherits(BasePanel, _EventEmitter);
		return babelHelpers.createClass(BasePanel, [{
			key: "show",
			value: function show(options) {
				if (!this.isShown()) {
					this.prepareFocusReturn();

					// The semantics follow the show: `Utils.Show` unmarks the layout as hidden right away,
					// and the focus trap takes no layout that still carries the mark.
					var showing = BX.Landing.Utils.Show(this.layout);
					this.applyDialogSemanticsOnShow();
					return showing;
				}
				return Promise.resolve();
			}
		}, {
			key: "hide",
			value: function hide() {
				if (this.isShown()) {
					this.applyDialogSemanticsOnHide();

					// `Utils.Hide` hides only an element carrying the mark of a finished enter animation
					// and leaves the rest on screen, so the leave is real only when the mark is there.
					var isLeaving = BX.Landing.Utils.isShown(this.layout);
					return this.restoreFocusAfterHide(BX.Landing.Utils.Hide(this.layout), isLeaving);
				}
				return Promise.resolve();
			}
		}, {
			key: "hasFocusInside",
			value: function hasFocusInside() {
				var activeElement = this.layout.ownerDocument.activeElement;
				return activeElement !== null && this.layout.contains(activeElement);
			}

			// Nothing holds the focus any more: it is gone or fell back onto <body>.
		}, {
			key: "isFocusLost",
			value: function isFocusLost() {
				var ownerDocument = this.layout.ownerDocument;
				var activeElement = ownerDocument.activeElement;
				return activeElement === null || activeElement === ownerDocument.body;
			}

			/**
			 * The initial focus a dialog gets from its trap on activation. A panel opened without a trap
			 * has to move the focus itself, otherwise its content is only reachable by tabbing from the
			 * element that opened the panel. The focus goes to the container, not to the first control
			 * inside it: the next Tab then walks the panel from the start of its markup instead of from
			 * the close button, which is the last child of the layout, and the result does not depend on
			 * whether the content of the panel is on screen yet. Panels that want it call this once they
			 * are being opened, so the opener is already remembered by prepareFocusReturn() and a repeated
			 * show() moves nothing. The caller has to wait for the panel to be on screen: a hidden layout
			 * takes no focus.
			 */
		}, {
			key: "moveFocusInside",
			value: function moveFocusInside() {
				var _this2 = this;
				void landing_ui_a11y.A11y.load().then(function (_ref) {
					var FocusNavigator = _ref.FocusNavigator;
					if (!_this2.layout.isConnected || _this2.hasFocusInside()) {
						return;
					}
					FocusNavigator.focusContainer(_this2.layout, {
						preventScroll: true
					});
				}).catch(function () {});
			}

			/**
			 * The element that holds the focus, as seen from the panel. Panels of the editor are opened
			 * from buttons living inside `iframe.landing-ui-view`, and for the document of the panel the
			 * active element is then the iframe itself: only FocusNavigator descends into the frame and
			 * reaches the button. The answer is needed synchronously, before the focus moves on, so a
			 * ui.a11y that is not on the page yet leaves nothing but the own document to look at.
			 * @return {?HTMLElement}
			 */
		}, {
			key: "getActiveElement",
			value: function getActiveElement() {
				var _ref2 = landing_ui_a11y.A11y.getLoaded() || {},
					FocusNavigator = _ref2.FocusNavigator;
				if (FocusNavigator && main_core.Type.isFunction(FocusNavigator.getActiveElement)) {
					return FocusNavigator.getActiveElement(this.layout);
				}
				return this.layout.ownerDocument.activeElement;
			}

			/**
			 * A non-dialog panel returns focus on its own (see restoreFocusAfterHide), and both halves of
			 * that have to be in place before it closes: the element that opened the panel, taken while
			 * focus is still outside, and a running input modality tracker, which only knows about the
			 * interactions that happened after it attached to the document. Dialogs use the trap instead.
			 */
		}, {
			key: "prepareFocusReturn",
			value: function prepareFocusReturn() {
				if (this.isDialog) {
					return;
				}
				var activeElement = this.getActiveElement();
				// The <body> that is no anchor is the one of the active element: an opener from the editor
				// iframe belongs to another document, and the body of that document is as empty an anchor.
				var isOpener = activeElement !== null && activeElement !== activeElement.ownerDocument.body && !this.layout.contains(activeElement);
				this._focusOpener = isOpener ? activeElement : null;
				void landing_ui_a11y.A11y.load().catch(function () {});
			}

			/**
			 * A non-dialog panel has no focus trap, so nothing brings focus back when the layout gets
			 * hidden and focus falls to <body>. Dialogs keep doing this through the trap.
			 * @param {Promise} hiding
			 * @param {boolean} [isLeaving] whether the panel really goes away, see hide()
			 * @return {Promise}
			 */
		}, {
			key: "restoreFocusAfterHide",
			value: function restoreFocusAfterHide(hiding) {
				var _this3 = this;
				var isLeaving = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : true;
				// A panel that stays on screen keeps both its focus and its opener: the opener is still
				// needed by the next attempt to close it.
				if (!isLeaving) {
					return hiding;
				}
				var opener = this._focusOpener;
				this._focusOpener = null;
				if (this.isDialog || !this.hasFocusInside()) {
					return hiding;
				}

				// Restoring must not delay the hide chain, hence no waiting for the extension here.
				void landing_ui_a11y.A11y.load().then(function (a11y) {
					return _this3.returnFocusOutside(opener, a11y, hiding);
				}).catch(function () {});
				return hiding;
			}

			/**
			 * @param {HTMLElement} opener
			 * @param {?Object} focusNavigator
			 * @return {boolean} whether the return of focus is settled and needs no fallback
			 */
		}, {
			key: "focusOpener",
			value: function focusOpener(opener, focusNavigator) {
				// The platform restore announces itself with a cancelable event, so a menu item or a
				// slider can take the return over; a ui.a11y without it gets the bare focus() below.
				if (focusNavigator && main_core.Type.isFunction(focusNavigator.restoreFocus)) {
					if (focusNavigator.restoreFocus(opener, {
						preventScroll: true
					}) === null) {
						return true;
					}
				} else {
					opener.focus({
						preventScroll: true
					});
				}
				if (this.getActiveElement() === opener) {
					return true;
				}

				// An opener that lives in the editor iframe takes two calls in Firefox while the layout
				// being hidden still holds the focus: the first one stops at the <iframe> element.
				opener.focus({
					preventScroll: true
				});
				return this.getActiveElement() === opener;
			}

			/**
			 * @param {?HTMLElement} opener
			 * @param {Object} a11y exports of the ui.a11y extension
			 * @param {Promise} hiding
			 * @return {?Promise}
			 */
		}, {
			key: "returnFocusOutside",
			value: function returnFocusOutside(opener, a11y, hiding) {
				var _this4 = this;
				// Focus may have landed somewhere meaningful on its own while the extension was loading.
				if (!this.hasFocusInside() && !this.isFocusLost()) {
					return null;
				}

				// A known anchor is returned to unconditionally, the way a focus trap does it.
				if (opener !== null && opener.isConnected && this.focusOpener(opener, a11y.FocusNavigator)) {
					return null;
				}
				var focusMonitor = a11y.FocusMonitor.Instance;

				// What is left is the focus history, and that is a guess about where the user came from.
				// A pointer user did not ask for a focus ring on a control the history picked for them.
				if (focusMonitor.getLastInputModality() !== 'keyboard') {
					return null;
				}

				// The focus history skips the nodes of the panel only once the layout is really hidden. The
				// hide chain resolves on `animationend`, which can bubble from a descendant animation while
				// the panel is still visible or never fire at all in a background tab, so the wait is capped
				// instead of being trusted.
				var waiting = null;
				var hidden = new Promise(function (resolve) {
					waiting = setTimeout(resolve, HIDE_ANIMATION_TIMEOUT);
				});
				return Promise.race([hiding, hidden]).then(function () {
					clearTimeout(waiting);

					// The wait is long enough for focus to land somewhere on its own: the next panel, a
					// neighbouring widget, a Tab of the user. Only a still lost focus is worth restoring.
					if (_this4.hasFocusInside() || _this4.isFocusLost()) {
						focusMonitor.restoreFocus();
					}
				});
			}
		}, {
			key: "setAriaLabel",
			value: function setAriaLabel(text) {
				if (!main_core.Type.isString(text)) {
					return;
				}
				this.layout.setAttribute('aria-label', text);
				this.layout.removeAttribute('aria-labelledby');
			}
		}, {
			key: "setAriaLabelledBy",
			value: function setAriaLabelledBy(source) {
				var id = null;
				if (main_core.Type.isDomNode(source)) {
					// No meaningful text: drop labelledby so the aria-label fallback applies.
					if ((source.textContent || '').trim() === '') {
						this.layout.removeAttribute('aria-labelledby');
						return;
					}
					id = source.id;
					if (!id) {
						id = BasePanel.makeId();
						source.setAttribute('id', id);
					}
				} else if (main_core.Type.isStringFilled(source)) {
					id = source;
				}
				if (id === null) {
					return;
				}
				this.layout.setAttribute('aria-labelledby', id);
				this.layout.removeAttribute('aria-label');
			}

			// Subclasses override this to tune the trap (isolation, looping) without owning its promise cache.
		}, {
			key: "getFocusTrapOptions",
			value: function getFocusTrapOptions() {
				return {};
			}
		}, {
			key: "getFocusTrap",
			value: function getFocusTrap() {
				if (this._focusTrapPromise === null) {
					var options = _objectSpread({
						restoreFocus: true
					}, this.getFocusTrapOptions());
					this._focusTrapPromise = landing_ui_a11y.A11y.createFocusTrap(this.layout, options);
				}
				return this._focusTrapPromise;
			}
		}, {
			key: "onDialogEscape",
			value: function onDialogEscape(event) {
				if (event.key === 'Escape') {
					this.hide();
				}
			}

			/**
			 * The role and the name of a dialog, without the base Escape listener: subclasses own their
			 * own Escape. The focus trap is not part of it — it is activated separately, so that a panel
			 * playing an enter animation can name itself right away and trap the focus once it is really
			 * on screen.
			 */
		}, {
			key: "activateDialogA11y",
			value: function activateDialogA11y() {
				if (!this.isDialog) {
					return;
				}

				// No aria-modal here: the trap does not isolate the outside anymore, so the editor top
				// panel stays operable. Claiming modality would keep hiding it from screen readers.
				this.layout.setAttribute('role', 'dialog');
				if (!this.layout.hasAttribute('aria-label') && !this.layout.hasAttribute('aria-labelledby')) {
					this.layout.setAttribute('aria-label', landing_loc.Loc.getMessage('LANDING_UI_PANEL_BASE_DIALOG_LABEL'));
				}
			}

			/**
			 * The trap moves the focus into the dialog on activation, and it has something to move it to
			 * only once the panel is on screen: nothing inside a layout that is still hidden counts as
			 * focusable, and the focus lands on the bare container instead of the first control. A panel
			 * that waits for its enter animation can be closed or destroyed before it ends, and a trap of
			 * a panel that is no longer there would steal the focus from whatever took its place.
			 * `FocusTrap.activate()` is idempotent, so calling this more than once costs nothing.
			 */
		}, {
			key: "activateFocusTrap",
			value: function activateFocusTrap() {
				if (!this.isDialog || !this.layout.isConnected || main_core.Dom.hasClass(this.layout, this.classHide)) {
					return;
				}
				this.getFocusTrap().then(function (trap) {
					return trap && trap.activate();
				}).catch(function () {});
			}
		}, {
			key: "deactivateDialogA11y",
			value: function deactivateDialogA11y() {
				if (!this.isDialog) {
					return;
				}
				this.getFocusTrap().then(function (trap) {
					return trap && trap.deactivate();
				}).catch(function () {});
			}
		}, {
			key: "applyDialogSemanticsOnShow",
			value: function applyDialogSemanticsOnShow() {
				if (!this.isDialog) {
					return;
				}
				this.activateDialogA11y();
				main_core.Event.bind(this.contextDocument, 'keydown', this._onDialogEscape);
				this.activateFocusTrap();
			}
		}, {
			key: "applyDialogSemanticsOnHide",
			value: function applyDialogSemanticsOnHide() {
				if (!this.isDialog) {
					return;
				}
				main_core.Event.unbind(this.contextDocument, 'keydown', this._onDialogEscape);
				this.deactivateDialogA11y();
			}
		}, {
			key: "isShown",
			value: function isShown() {
				return !main_core.Dom.hasClass(this.layout, this.classHide);
			}

			/**
			 * The contract of a layer of EscapeCoordinator. A layer with a higher priority is above the others whatever
			 * the order of showing.
			 */
		}, {
			key: "getEscapeLayerPriority",
			value: function getEscapeLayerPriority() {
				return 0;
			}

			/**
			 * @param {number} elapsedMs time since the layer got into the stack of EscapeCoordinator
			 * @return {'active'|'entering'|'inactive'} an inactive layer lets Escape go to the layers below
			 */
		}, {
			key: "getEscapeLayerState",
			value: function getEscapeLayerState(elapsedMs) {
				if (this.closeByEsc === false || !this.isShown()) {
					return 'inactive';
				}
				return 'active';
			}
		}, {
			key: "closeByEscapeKey",
			value: function closeByEscapeKey() {
				void this.hide();
			}
		}, {
			key: "setContent",
			value: function setContent(content) {
				this.clear();
				if (main_core.Type.isString(content)) {
					this.layout.innerHTML = content;
				} else if (main_core.Type.isDomNode(content)) {
					this.appendContent(content);
				} else if (main_core.Type.isArray(content)) {
					content.forEach(this.appendContent, this);
				}
			}
		}, {
			key: "appendContent",
			value: function appendContent(content) {
				if (main_core.Type.isDomNode(content)) {
					this.layout.appendChild(content);
				}
			}
		}, {
			key: "prependContent",
			value: function prependContent(content) {
				if (main_core.Type.isDomNode(content)) {
					main_core.Dom.prepend(content, this.layout);
				}
			}
		}, {
			key: "renderTo",
			value: function renderTo(target) {
				if (main_core.Type.isDomNode(target)) {
					main_core.Dom.append(this.layout, target);
				}
			}
		}, {
			key: "remove",
			value: function remove() {
				var _EscapeCoordinator$pe;
				// release dialog semantics (Escape listener, focus trap) even when destroyed without hide(),
				// but only if the focus trap was ever created: an unshown panel has nothing to release
				if (this._focusTrapPromise !== null) {
					this.applyDialogSemanticsOnHide();
				}

				// A layout taken out of the document drops focus to <body> the same way a hidden one does.
				this.restoreFocusAfterHide(Promise.resolve(), this.isShown());
				this._focusOpener = null;
				(_EscapeCoordinator$pe = EscapeCoordinator.peekInstance()) === null || _EscapeCoordinator$pe === void 0 || _EscapeCoordinator$pe.unregister(this);
				main_core.Dom.remove(this.layout);
			}
		}, {
			key: "appendForm",
			value: function appendForm(form) {
				this.layout.appendChild(form.getNode());
			}
		}, {
			key: "clear",
			value: function clear() {
				main_core.Dom.clean(this.layout);
			}
		}, {
			key: "setLayoutClass",
			value: function setLayoutClass(className) {
				main_core.Dom.addClass(this.layout, className);
			}
		}, {
			key: "setContextDocument",
			value: function setContextDocument(contextDocument) {
				this.contextDocument = contextDocument;
				this.contextWindow = this.contextDocument.defaultView;
			}
		}], [{
			key: "makeId",
			value: function makeId() {
				return "landing_ui_panel_".concat(main_core.Text.getRandom());
			}
		}, {
			key: "createLayout",
			value: function createLayout(id) {
				return main_core.Tag.render(_templateObject || (_templateObject = babelHelpers.taggedTemplateLiteral(["\n\t\t\t<div class=\"landing-ui-panel landing-ui-hide\" data-id=\"", "\"></div>\n\t\t"])), id);
			}
		}]);
	}(main_core_events.EventEmitter);

	exports.BasePanel = BasePanel;
	exports.EscapeCoordinator = EscapeCoordinator;

})(this.BX.Landing.UI.Panel = this.BX.Landing.UI.Panel || {}, BX, BX.Event, BX.Landing, BX.Landing.UI, BX.Landing);
//# sourceMappingURL=base.bundle.js.map
