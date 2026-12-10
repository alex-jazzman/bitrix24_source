/* eslint-disable */
(function (exports) {
	'use strict';

	if (typeof window.BX === 'function')
	{
		return;
	}

	var commonjsGlobal = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : typeof global !== 'undefined' ? global : typeof self !== 'undefined' ? self : {};

	var babelExternalHelpers = {};


	var hasRequiredBabelExternalHelpers;

	function requireBabelExternalHelpers () {
		if (hasRequiredBabelExternalHelpers) return babelExternalHelpers;
		hasRequiredBabelExternalHelpers = 1;
		(function (global) {
			var babelHelpers = global.babelHelpers = {};
			function _typeof(obj) {
				if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") {
					babelHelpers.typeof = _typeof = function (obj) {
						return typeof obj;
					};
				} else {
					babelHelpers.typeof = _typeof = function (obj) {
						return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj;
					};
				}
				return _typeof(obj);
			}
			babelHelpers.typeof = _typeof;
			var REACT_ELEMENT_TYPE;
			function _createRawReactElement(type, props, key, children) {
				if (!REACT_ELEMENT_TYPE) {
					REACT_ELEMENT_TYPE = typeof Symbol === "function" && Symbol.for && Symbol.for("react.element") || 0xeac7;
				}
				var defaultProps = type && type.defaultProps;
				var childrenLength = arguments.length - 3;
				if (!props && childrenLength !== 0) {
					props = {
						children: void 0
					};
				}
				if (props && defaultProps) {
					for (var propName in defaultProps) {
						if (props[propName] === void 0) {
							props[propName] = defaultProps[propName];
						}
					}
				} else if (!props) {
					props = defaultProps || {};
				}
				if (childrenLength === 1) {
					props.children = children;
				} else if (childrenLength > 1) {
					var childArray = new Array(childrenLength);
					for (var i = 0; i < childrenLength; i++) {
						childArray[i] = arguments[i + 3];
					}
					props.children = childArray;
				}
				return {
					$$typeof: REACT_ELEMENT_TYPE,
					type: type,
					key: key === undefined ? null : '' + key,
					ref: null,
					props: props,
					_owner: null
				};
			}
			babelHelpers.jsx = _createRawReactElement;
			function _asyncIterator(iterable) {
				var method;
				if (typeof Symbol === "function") {
					if (Symbol.asyncIterator) {
						method = iterable[Symbol.asyncIterator];
						if (method != null) return method.call(iterable);
					}
					if (Symbol.iterator) {
						method = iterable[Symbol.iterator];
						if (method != null) return method.call(iterable);
					}
				}
				throw new TypeError("Object is not async iterable");
			}
			babelHelpers.asyncIterator = _asyncIterator;
			function _AwaitValue(value) {
				this.wrapped = value;
			}
			babelHelpers.AwaitValue = _AwaitValue;
			function AsyncGenerator(gen) {
				var front, back;
				function send(key, arg) {
					return new Promise(function (resolve, reject) {
						var request = {
							key: key,
							arg: arg,
							resolve: resolve,
							reject: reject,
							next: null
						};
						if (back) {
							back = back.next = request;
						} else {
							front = back = request;
							resume(key, arg);
						}
					});
				}
				function resume(key, arg) {
					try {
						var result = gen[key](arg);
						var value = result.value;
						var wrappedAwait = value instanceof babelHelpers.AwaitValue;
						Promise.resolve(wrappedAwait ? value.wrapped : value).then(function (arg) {
							if (wrappedAwait) {
								resume("next", arg);
								return;
							}
							settle(result.done ? "return" : "normal", arg);
						}, function (err) {
							resume("throw", err);
						});
					} catch (err) {
						settle("throw", err);
					}
				}
				function settle(type, value) {
					switch (type) {
						case "return":
							front.resolve({
								value: value,
								done: true
							});
							break;
						case "throw":
							front.reject(value);
							break;
						default:
							front.resolve({
								value: value,
								done: false
							});
							break;
					}
					front = front.next;
					if (front) {
						resume(front.key, front.arg);
					} else {
						back = null;
					}
				}
				this._invoke = send;
				if (typeof gen.return !== "function") {
					this.return = undefined;
				}
			}
			if (typeof Symbol === "function" && Symbol.asyncIterator) {
				AsyncGenerator.prototype[Symbol.asyncIterator] = function () {
					return this;
				};
			}
			AsyncGenerator.prototype.next = function (arg) {
				return this._invoke("next", arg);
			};
			AsyncGenerator.prototype.throw = function (arg) {
				return this._invoke("throw", arg);
			};
			AsyncGenerator.prototype.return = function (arg) {
				return this._invoke("return", arg);
			};
			babelHelpers.AsyncGenerator = AsyncGenerator;
			function _wrapAsyncGenerator(fn) {
				return function () {
					return new babelHelpers.AsyncGenerator(fn.apply(this, arguments));
				};
			}
			babelHelpers.wrapAsyncGenerator = _wrapAsyncGenerator;
			function _awaitAsyncGenerator(value) {
				return new babelHelpers.AwaitValue(value);
			}
			babelHelpers.awaitAsyncGenerator = _awaitAsyncGenerator;
			function _asyncGeneratorDelegate(inner, awaitWrap) {
				var iter = {},
					waiting = false;
				function pump(key, value) {
					waiting = true;
					value = new Promise(function (resolve) {
						resolve(inner[key](value));
					});
					return {
						done: false,
						value: awaitWrap(value)
					};
				}
				if (typeof Symbol === "function" && Symbol.iterator) {
					iter[Symbol.iterator] = function () {
						return this;
					};
				}
				iter.next = function (value) {
					if (waiting) {
						waiting = false;
						return value;
					}
					return pump("next", value);
				};
				if (typeof inner.throw === "function") {
					iter.throw = function (value) {
						if (waiting) {
							waiting = false;
							throw value;
						}
						return pump("throw", value);
					};
				}
				if (typeof inner.return === "function") {
					iter.return = function (value) {
						return pump("return", value);
					};
				}
				return iter;
			}
			babelHelpers.asyncGeneratorDelegate = _asyncGeneratorDelegate;
			function asyncGeneratorStep(gen, resolve, reject, _next, _throw, key, arg) {
				try {
					var info = gen[key](arg);
					var value = info.value;
				} catch (error) {
					reject(error);
					return;
				}
				if (info.done) {
					resolve(value);
				} else {
					Promise.resolve(value).then(_next, _throw);
				}
			}
			function _asyncToGenerator(fn) {
				return function () {
					var self = this,
						args = arguments;
					return new Promise(function (resolve, reject) {
						var gen = fn.apply(self, args);
						function _next(value) {
							asyncGeneratorStep(gen, resolve, reject, _next, _throw, "next", value);
						}
						function _throw(err) {
							asyncGeneratorStep(gen, resolve, reject, _next, _throw, "throw", err);
						}
						_next(undefined);
					});
				};
			}
			babelHelpers.asyncToGenerator = _asyncToGenerator;
			function _classCallCheck(instance, Constructor) {
				if (!(instance instanceof Constructor)) {
					throw new TypeError("Cannot call a class as a function");
				}
			}
			babelHelpers.classCallCheck = _classCallCheck;
			function _defineProperties(target, props) {
				for (var i = 0; i < props.length; i++) {
					var descriptor = props[i];
					descriptor.enumerable = descriptor.enumerable || false;
					descriptor.configurable = true;
					if ("value" in descriptor) descriptor.writable = true;
					Object.defineProperty(target, descriptor.key, descriptor);
				}
			}
			function _createClass(Constructor, protoProps, staticProps) {
				if (protoProps) _defineProperties(Constructor.prototype, protoProps);
				if (staticProps) _defineProperties(Constructor, staticProps);
				return Constructor;
			}
			babelHelpers.createClass = _createClass;
			function _defineEnumerableProperties(obj, descs) {
				for (var key in descs) {
					var desc = descs[key];
					desc.configurable = desc.enumerable = true;
					if ("value" in desc) desc.writable = true;
					Object.defineProperty(obj, key, desc);
				}
				if (Object.getOwnPropertySymbols) {
					var objectSymbols = Object.getOwnPropertySymbols(descs);
					for (var i = 0; i < objectSymbols.length; i++) {
						var sym = objectSymbols[i];
						var desc = descs[sym];
						desc.configurable = desc.enumerable = true;
						if ("value" in desc) desc.writable = true;
						Object.defineProperty(obj, sym, desc);
					}
				}
				return obj;
			}
			babelHelpers.defineEnumerableProperties = _defineEnumerableProperties;
			function _defaults(obj, defaults) {
				var keys = Object.getOwnPropertyNames(defaults);
				for (var i = 0; i < keys.length; i++) {
					var key = keys[i];
					var value = Object.getOwnPropertyDescriptor(defaults, key);
					if (value && value.configurable && obj[key] === undefined) {
						Object.defineProperty(obj, key, value);
					}
				}
				return obj;
			}
			babelHelpers.defaults = _defaults;
			function _defineProperty(obj, key, value) {
				if (key in obj) {
					Object.defineProperty(obj, key, {
						value: value,
						enumerable: true,
						configurable: true,
						writable: true
					});
				} else {
					obj[key] = value;
				}
				return obj;
			}
			babelHelpers.defineProperty = _defineProperty;
			function _extends() {
				babelHelpers.extends = _extends = Object.assign || function (target) {
					for (var i = 1; i < arguments.length; i++) {
						var source = arguments[i];
						for (var key in source) {
							if (Object.prototype.hasOwnProperty.call(source, key)) {
								target[key] = source[key];
							}
						}
					}
					return target;
				};
				return _extends.apply(this, arguments);
			}
			babelHelpers.extends = _extends;
			function _objectSpread(target) {
				for (var i = 1; i < arguments.length; i++) {
					var source = arguments[i] != null ? arguments[i] : {};
					var ownKeys = Object.keys(source);
					if (typeof Object.getOwnPropertySymbols === 'function') {
						ownKeys = ownKeys.concat(Object.getOwnPropertySymbols(source).filter(function (sym) {
							return Object.getOwnPropertyDescriptor(source, sym).enumerable;
						}));
					}
					ownKeys.forEach(function (key) {
						babelHelpers.defineProperty(target, key, source[key]);
					});
				}
				return target;
			}
			babelHelpers.objectSpread = _objectSpread;
			function _inherits(subClass, superClass) {
				if (typeof superClass !== "function" && superClass !== null) {
					throw new TypeError("Super expression must either be null or a function");
				}
				subClass.prototype = Object.create(superClass && superClass.prototype, {
					constructor: {
						value: subClass,
						writable: true,
						configurable: true
					}
				});
				if (superClass) babelHelpers.setPrototypeOf(subClass, superClass);
			}
			babelHelpers.inherits = _inherits;
			function _inheritsLoose(subClass, superClass) {
				subClass.prototype = Object.create(superClass.prototype);
				subClass.prototype.constructor = subClass;
				subClass.__proto__ = superClass;
			}
			babelHelpers.inheritsLoose = _inheritsLoose;
			function _getPrototypeOf(o) {
				babelHelpers.getPrototypeOf = _getPrototypeOf = Object.setPrototypeOf ? Object.getPrototypeOf : function _getPrototypeOf(o) {
					return o.__proto__ || Object.getPrototypeOf(o);
				};
				return _getPrototypeOf(o);
			}
			babelHelpers.getPrototypeOf = _getPrototypeOf;
			function _setPrototypeOf(o, p) {
				babelHelpers.setPrototypeOf = _setPrototypeOf = Object.setPrototypeOf || function _setPrototypeOf(o, p) {
					o.__proto__ = p;
					return o;
				};
				return _setPrototypeOf(o, p);
			}
			babelHelpers.setPrototypeOf = _setPrototypeOf;
			function isNativeReflectConstruct() {
				if (typeof Reflect === "undefined" || !Reflect.construct) return false;
				if (Reflect.construct.sham) return false;
				if (typeof Proxy === "function") return true;
				try {
					Date.prototype.toString.call(Reflect.construct(Date, [], function () {}));
					return true;
				} catch (e) {
					return false;
				}
			}
			function _construct(Parent, args, Class) {
				if (isNativeReflectConstruct()) {
					babelHelpers.construct = _construct = Reflect.construct;
				} else {
					babelHelpers.construct = _construct = function _construct(Parent, args, Class) {
						var a = [null];
						a.push.apply(a, args);
						var Constructor = Function.bind.apply(Parent, a);
						var instance = new Constructor();
						if (Class) babelHelpers.setPrototypeOf(instance, Class.prototype);
						return instance;
					};
				}
				return _construct.apply(null, arguments);
			}
			babelHelpers.construct = _construct;
			function _isNativeFunction(fn) {
				return Function.toString.call(fn).indexOf("[native code]") !== -1;
			}
			babelHelpers.isNativeFunction = _isNativeFunction;
			function _wrapNativeSuper(Class) {
				var _cache = typeof Map === "function" ? new Map() : undefined;
				babelHelpers.wrapNativeSuper = _wrapNativeSuper = function _wrapNativeSuper(Class) {
					if (Class === null || !babelHelpers.isNativeFunction(Class)) return Class;
					if (typeof Class !== "function") {
						throw new TypeError("Super expression must either be null or a function");
					}
					if (typeof _cache !== "undefined") {
						if (_cache.has(Class)) return _cache.get(Class);
						_cache.set(Class, Wrapper);
					}
					function Wrapper() {
						return babelHelpers.construct(Class, arguments, babelHelpers.getPrototypeOf(this).constructor);
					}
					Wrapper.prototype = Object.create(Class.prototype, {
						constructor: {
							value: Wrapper,
							enumerable: false,
							writable: true,
							configurable: true
						}
					});
					return babelHelpers.setPrototypeOf(Wrapper, Class);
				};
				return _wrapNativeSuper(Class);
			}
			babelHelpers.wrapNativeSuper = _wrapNativeSuper;
			function _instanceof(left, right) {
				if (right != null && typeof Symbol !== "undefined" && right[Symbol.hasInstance]) {
					return right[Symbol.hasInstance](left);
				} else {
					return left instanceof right;
				}
			}
			babelHelpers.instanceof = _instanceof;
			function _interopRequireDefault(obj) {
				return obj && obj.__esModule ? obj : {
					default: obj
				};
			}
			babelHelpers.interopRequireDefault = _interopRequireDefault;
			function _interopRequireWildcard(obj) {
				if (obj && obj.__esModule) {
					return obj;
				} else {
					var newObj = {};
					if (obj != null) {
						for (var key in obj) {
							if (Object.prototype.hasOwnProperty.call(obj, key)) {
								var desc = Object.defineProperty && Object.getOwnPropertyDescriptor ? Object.getOwnPropertyDescriptor(obj, key) : {};
								if (desc.get || desc.set) {
									Object.defineProperty(newObj, key, desc);
								} else {
									newObj[key] = obj[key];
								}
							}
						}
					}
					newObj.default = obj;
					return newObj;
				}
			}
			babelHelpers.interopRequireWildcard = _interopRequireWildcard;
			function _newArrowCheck(innerThis, boundThis) {
				if (innerThis !== boundThis) {
					throw new TypeError("Cannot instantiate an arrow function");
				}
			}
			babelHelpers.newArrowCheck = _newArrowCheck;
			function _objectDestructuringEmpty(obj) {
				if (obj == null) throw new TypeError("Cannot destructure undefined");
			}
			babelHelpers.objectDestructuringEmpty = _objectDestructuringEmpty;
			function _objectWithoutPropertiesLoose(source, excluded) {
				if (source == null) return {};
				var target = {};
				var sourceKeys = Object.keys(source);
				var key, i;
				for (i = 0; i < sourceKeys.length; i++) {
					key = sourceKeys[i];
					if (excluded.indexOf(key) >= 0) continue;
					target[key] = source[key];
				}
				return target;
			}
			babelHelpers.objectWithoutPropertiesLoose = _objectWithoutPropertiesLoose;
			function _objectWithoutProperties(source, excluded) {
				if (source == null) return {};
				var target = babelHelpers.objectWithoutPropertiesLoose(source, excluded);
				var key, i;
				if (Object.getOwnPropertySymbols) {
					var sourceSymbolKeys = Object.getOwnPropertySymbols(source);
					for (i = 0; i < sourceSymbolKeys.length; i++) {
						key = sourceSymbolKeys[i];
						if (excluded.indexOf(key) >= 0) continue;
						if (!Object.prototype.propertyIsEnumerable.call(source, key)) continue;
						target[key] = source[key];
					}
				}
				return target;
			}
			babelHelpers.objectWithoutProperties = _objectWithoutProperties;
			function _assertThisInitialized(self) {
				if (self === void 0) {
					throw new ReferenceError("this hasn't been initialised - super() hasn't been called");
				}
				return self;
			}
			babelHelpers.assertThisInitialized = _assertThisInitialized;
			function _possibleConstructorReturn(self, call) {
				if (call && (typeof call === "object" || typeof call === "function")) {
					return call;
				}
				return babelHelpers.assertThisInitialized(self);
			}
			babelHelpers.possibleConstructorReturn = _possibleConstructorReturn;
			function _superPropBase(object, property) {
				while (!Object.prototype.hasOwnProperty.call(object, property)) {
					object = babelHelpers.getPrototypeOf(object);
					if (object === null) break;
				}
				return object;
			}
			babelHelpers.superPropBase = _superPropBase;
			function _get(target, property, receiver) {
				if (typeof Reflect !== "undefined" && Reflect.get) {
					babelHelpers.get = _get = Reflect.get;
				} else {
					babelHelpers.get = _get = function _get(target, property, receiver) {
						var base = babelHelpers.superPropBase(target, property);
						if (!base) return;
						var desc = Object.getOwnPropertyDescriptor(base, property);
						if (desc.get) {
							return desc.get.call(receiver);
						}
						return desc.value;
					};
				}
				return _get(target, property, receiver || target);
			}
			babelHelpers.get = _get;
			function set(target, property, value, receiver) {
				if (typeof Reflect !== "undefined" && Reflect.set) {
					set = Reflect.set;
				} else {
					set = function set(target, property, value, receiver) {
						var base = babelHelpers.superPropBase(target, property);
						var desc;
						if (base) {
							desc = Object.getOwnPropertyDescriptor(base, property);
							if (desc.set) {
								desc.set.call(receiver, value);
								return true;
							} else if (!desc.writable) {
								return false;
							}
						}
						desc = Object.getOwnPropertyDescriptor(receiver, property);
						if (desc) {
							if (!desc.writable) {
								return false;
							}
							desc.value = value;
							Object.defineProperty(receiver, property, desc);
						} else {
							babelHelpers.defineProperty(receiver, property, value);
						}
						return true;
					};
				}
				return set(target, property, value, receiver);
			}
			function _set(target, property, value, receiver, isStrict) {
				var s = set(target, property, value, receiver || target);
				if (!s && isStrict) {
					throw new Error('failed to set property');
				}
				return value;
			}
			babelHelpers.set = _set;
			function _taggedTemplateLiteral(strings, raw) {
				if (!raw) {
					raw = strings.slice(0);
				}
				return Object.freeze(Object.defineProperties(strings, {
					raw: {
						value: Object.freeze(raw)
					}
				}));
			}
			babelHelpers.taggedTemplateLiteral = _taggedTemplateLiteral;
			function _taggedTemplateLiteralLoose(strings, raw) {
				if (!raw) {
					raw = strings.slice(0);
				}
				strings.raw = raw;
				return strings;
			}
			babelHelpers.taggedTemplateLiteralLoose = _taggedTemplateLiteralLoose;
			function _temporalRef(val, name) {
				if (val === babelHelpers.temporalUndefined) {
					throw new ReferenceError(name + " is not defined - temporal dead zone");
				} else {
					return val;
				}
			}
			babelHelpers.temporalRef = _temporalRef;
			function _readOnlyError(name) {
				throw new Error("\"" + name + "\" is read-only");
			}
			babelHelpers.readOnlyError = _readOnlyError;
			function _classNameTDZError(name) {
				throw new Error("Class \"" + name + "\" cannot be referenced in computed property keys.");
			}
			babelHelpers.classNameTDZError = _classNameTDZError;
			babelHelpers.temporalUndefined = {};
			function _slicedToArray(arr, i) {
				return babelHelpers.arrayWithHoles(arr) || babelHelpers.iterableToArrayLimit(arr, i) || babelHelpers.nonIterableRest();
			}
			babelHelpers.slicedToArray = _slicedToArray;
			function _slicedToArrayLoose(arr, i) {
				return babelHelpers.arrayWithHoles(arr) || babelHelpers.iterableToArrayLimitLoose(arr, i) || babelHelpers.nonIterableRest();
			}
			babelHelpers.slicedToArrayLoose = _slicedToArrayLoose;
			function _toArray(arr) {
				return babelHelpers.arrayWithHoles(arr) || babelHelpers.iterableToArray(arr) || babelHelpers.nonIterableRest();
			}
			babelHelpers.toArray = _toArray;
			function _toConsumableArray(arr) {
				return babelHelpers.arrayWithoutHoles(arr) || babelHelpers.iterableToArray(arr) || babelHelpers.nonIterableSpread();
			}
			babelHelpers.toConsumableArray = _toConsumableArray;
			function _arrayWithoutHoles(arr) {
				if (Array.isArray(arr)) {
					for (var i = 0, arr2 = new Array(arr.length); i < arr.length; i++) arr2[i] = arr[i];
					return arr2;
				}
			}
			babelHelpers.arrayWithoutHoles = _arrayWithoutHoles;
			function _arrayWithHoles(arr) {
				if (Array.isArray(arr)) return arr;
			}
			babelHelpers.arrayWithHoles = _arrayWithHoles;
			function _iterableToArray(iter) {
				if (Symbol.iterator in Object(iter) || Object.prototype.toString.call(iter) === "[object Arguments]") return Array.from(iter);
			}
			babelHelpers.iterableToArray = _iterableToArray;
			function _iterableToArrayLimit(arr, i) {
				var _arr = [];
				var _n = true;
				var _d = false;
				var _e = undefined;
				try {
					for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) {
						_arr.push(_s.value);
						if (i && _arr.length === i) break;
					}
				} catch (err) {
					_d = true;
					_e = err;
				} finally {
					try {
						if (!_n && _i["return"] != null) _i["return"]();
					} finally {
						if (_d) throw _e;
					}
				}
				return _arr;
			}
			babelHelpers.iterableToArrayLimit = _iterableToArrayLimit;
			function _iterableToArrayLimitLoose(arr, i) {
				var _arr = [];
				for (var _iterator = arr[Symbol.iterator](), _step; !(_step = _iterator.next()).done;) {
					_arr.push(_step.value);
					if (i && _arr.length === i) break;
				}
				return _arr;
			}
			babelHelpers.iterableToArrayLimitLoose = _iterableToArrayLimitLoose;
			function _nonIterableSpread() {
				throw new TypeError("Invalid attempt to spread non-iterable instance");
			}
			babelHelpers.nonIterableSpread = _nonIterableSpread;
			function _nonIterableRest() {
				throw new TypeError("Invalid attempt to destructure non-iterable instance");
			}
			babelHelpers.nonIterableRest = _nonIterableRest;
			function _skipFirstGeneratorNext(fn) {
				return function () {
					var it = fn.apply(this, arguments);
					it.next();
					return it;
				};
			}
			babelHelpers.skipFirstGeneratorNext = _skipFirstGeneratorNext;
			function _toPropertyKey(key) {
				if (typeof key === "symbol") {
					return key;
				} else {
					return String(key);
				}
			}
			babelHelpers.toPropertyKey = _toPropertyKey;
			function _initializerWarningHelper(descriptor, context) {
				throw new Error('Decorating class property failed. Please ensure that ' + 'proposal-class-properties is enabled and set to use loose mode. ' + 'To use proposal-class-properties in spec mode with decorators, wait for ' + 'the next major version of decorators in stage 2.');
			}
			babelHelpers.initializerWarningHelper = _initializerWarningHelper;
			function _initializerDefineProperty(target, property, descriptor, context) {
				if (!descriptor) return;
				Object.defineProperty(target, property, {
					enumerable: descriptor.enumerable,
					configurable: descriptor.configurable,
					writable: descriptor.writable,
					value: descriptor.initializer ? descriptor.initializer.call(context) : void 0
				});
			}
			babelHelpers.initializerDefineProperty = _initializerDefineProperty;
			function _applyDecoratedDescriptor(target, property, decorators, descriptor, context) {
				var desc = {};
				Object['ke' + 'ys'](descriptor).forEach(function (key) {
					desc[key] = descriptor[key];
				});
				desc.enumerable = !!desc.enumerable;
				desc.configurable = !!desc.configurable;
				if ('value' in desc || desc.initializer) {
					desc.writable = true;
				}
				desc = decorators.slice().reverse().reduce(function (desc, decorator) {
					return decorator(target, property, desc) || desc;
				}, desc);
				if (context && desc.initializer !== void 0) {
					desc.value = desc.initializer ? desc.initializer.call(context) : void 0;
					desc.initializer = undefined;
				}
				if (desc.initializer === void 0) {
					Object['define' + 'Property'](target, property, desc);
					desc = null;
				}
				return desc;
			}
			babelHelpers.applyDecoratedDescriptor = _applyDecoratedDescriptor;
			var id = 0;
			function _classPrivateFieldKey(name) {
				return "__private_" + id++ + "_" + name;
			}
			babelHelpers.classPrivateFieldLooseKey = _classPrivateFieldKey;
			function _classPrivateFieldBase(receiver, privateKey) {
				if (!Object.prototype.hasOwnProperty.call(receiver, privateKey)) {
					throw new TypeError("attempted to use private field on non-instance");
				}
				return receiver;
			}
			babelHelpers.classPrivateFieldLooseBase = _classPrivateFieldBase;
			function _classPrivateFieldGet(receiver, privateMap) {
				if (!privateMap.has(receiver)) {
					throw new TypeError("attempted to get private field on non-instance");
				}
				return privateMap.get(receiver).value;
			}
			babelHelpers.classPrivateFieldGet = _classPrivateFieldGet;
			function _classPrivateFieldSet(receiver, privateMap, value) {
				if (!privateMap.has(receiver)) {
					throw new TypeError("attempted to set private field on non-instance");
				}
				var descriptor = privateMap.get(receiver);
				if (!descriptor.writable) {
					throw new TypeError("attempted to set read only private field");
				}
				descriptor.value = value;
				return value;
			}
			babelHelpers.classPrivateFieldSet = _classPrivateFieldSet;
		})(typeof commonjsGlobal === "undefined" ? window : commonjsGlobal);
		return babelExternalHelpers;
	}

	requireBabelExternalHelpers();

	var babelRegeneratorRuntime = {};


	var hasRequiredBabelRegeneratorRuntime;

	function requireBabelRegeneratorRuntime () {
		if (hasRequiredBabelRegeneratorRuntime) return babelRegeneratorRuntime;
		hasRequiredBabelRegeneratorRuntime = 1;
		!function (global) {

			var Op = Object.prototype;
			var hasOwn = Op.hasOwnProperty;
			var undefined$1;
			var $Symbol = typeof Symbol === "function" ? Symbol : {};
			var iteratorSymbol = $Symbol.iterator || "@@iterator";
			var asyncIteratorSymbol = $Symbol.asyncIterator || "@@asyncIterator";
			var toStringTagSymbol = $Symbol.toStringTag || "@@toStringTag";

			var runtime = global.regeneratorRuntime = {};
			function wrap(innerFn, outerFn, self, tryLocsList) {
				var protoGenerator = outerFn && outerFn.prototype instanceof Generator ? outerFn : Generator;
				var generator = Object.create(protoGenerator.prototype);
				var context = new Context(tryLocsList || []);

				generator._invoke = makeInvokeMethod(innerFn, self, context);
				return generator;
			}
			runtime.wrap = wrap;

			function tryCatch(fn, obj, arg) {
				try {
					return {
						type: "normal",
						arg: fn.call(obj, arg)
					};
				} catch (err) {
					return {
						type: "throw",
						arg: err
					};
				}
			}
			var GenStateSuspendedStart = "suspendedStart";
			var GenStateSuspendedYield = "suspendedYield";
			var GenStateExecuting = "executing";
			var GenStateCompleted = "completed";

			var ContinueSentinel = {};

			function Generator() {}
			function GeneratorFunction() {}
			function GeneratorFunctionPrototype() {}

			var IteratorPrototype = {};
			IteratorPrototype[iteratorSymbol] = function () {
				return this;
			};
			var getProto = Object.getPrototypeOf;
			var NativeIteratorPrototype = getProto && getProto(getProto(values([])));
			if (NativeIteratorPrototype && NativeIteratorPrototype !== Op && hasOwn.call(NativeIteratorPrototype, iteratorSymbol)) {
				IteratorPrototype = NativeIteratorPrototype;
			}
			var Gp = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(IteratorPrototype);
			GeneratorFunction.prototype = Gp.constructor = GeneratorFunctionPrototype;
			GeneratorFunctionPrototype.constructor = GeneratorFunction;
			GeneratorFunctionPrototype[toStringTagSymbol] = GeneratorFunction.displayName = "GeneratorFunction";

			function defineIteratorMethods(prototype) {
				["next", "throw", "return"].forEach(function (method) {
					prototype[method] = function (arg) {
						return this._invoke(method, arg);
					};
				});
			}
			runtime.isGeneratorFunction = function (genFun) {
				var ctor = typeof genFun === "function" && genFun.constructor;
				return ctor ? ctor === GeneratorFunction ||
				(ctor.displayName || ctor.name) === "GeneratorFunction" : false;
			};
			runtime.mark = function (genFun) {
				if (Object.setPrototypeOf) {
					Object.setPrototypeOf(genFun, GeneratorFunctionPrototype);
				} else {
					genFun.__proto__ = GeneratorFunctionPrototype;
					if (!(toStringTagSymbol in genFun)) {
						genFun[toStringTagSymbol] = "GeneratorFunction";
					}
				}
				genFun.prototype = Object.create(Gp);
				return genFun;
			};

			runtime.awrap = function (arg) {
				return {
					__await: arg
				};
			};
			function AsyncIterator(generator) {
				function invoke(method, arg, resolve, reject) {
					var record = tryCatch(generator[method], generator, arg);
					if (record.type === "throw") {
						reject(record.arg);
					} else {
						var result = record.arg;
						var value = result.value;
						if (value && typeof value === "object" && hasOwn.call(value, "__await")) {
							return Promise.resolve(value.__await).then(function (value) {
								invoke("next", value, resolve, reject);
							}, function (err) {
								invoke("throw", err, resolve, reject);
							});
						}
						return Promise.resolve(value).then(function (unwrapped) {
							result.value = unwrapped;
							resolve(result);
						}, reject);
					}
				}
				var previousPromise;
				function enqueue(method, arg) {
					function callInvokeWithMethodAndArg() {
						return new Promise(function (resolve, reject) {
							invoke(method, arg, resolve, reject);
						});
					}
					return previousPromise =
					previousPromise ? previousPromise.then(callInvokeWithMethodAndArg,
					callInvokeWithMethodAndArg) : callInvokeWithMethodAndArg();
				}

				this._invoke = enqueue;
			}
			defineIteratorMethods(AsyncIterator.prototype);
			AsyncIterator.prototype[asyncIteratorSymbol] = function () {
				return this;
			};
			runtime.AsyncIterator = AsyncIterator;

			runtime.async = function (innerFn, outerFn, self, tryLocsList) {
				var iter = new AsyncIterator(wrap(innerFn, outerFn, self, tryLocsList));
				return runtime.isGeneratorFunction(outerFn) ? iter
				: iter.next().then(function (result) {
					return result.done ? result.value : iter.next();
				});
			};
			function makeInvokeMethod(innerFn, self, context) {
				var state = GenStateSuspendedStart;
				return function invoke(method, arg) {
					if (state === GenStateExecuting) {
						throw new Error("Generator is already running");
					}
					if (state === GenStateCompleted) {
						if (method === "throw") {
							throw arg;
						}

						return doneResult();
					}
					context.method = method;
					context.arg = arg;
					while (true) {
						var delegate = context.delegate;
						if (delegate) {
							var delegateResult = maybeInvokeDelegate(delegate, context);
							if (delegateResult) {
								if (delegateResult === ContinueSentinel) continue;
								return delegateResult;
							}
						}
						if (context.method === "next") {
							context.sent = context._sent = context.arg;
						} else if (context.method === "throw") {
							if (state === GenStateSuspendedStart) {
								state = GenStateCompleted;
								throw context.arg;
							}
							context.dispatchException(context.arg);
						} else if (context.method === "return") {
							context.abrupt("return", context.arg);
						}
						state = GenStateExecuting;
						var record = tryCatch(innerFn, self, context);
						if (record.type === "normal") {
							state = context.done ? GenStateCompleted : GenStateSuspendedYield;
							if (record.arg === ContinueSentinel) {
								continue;
							}
							return {
								value: record.arg,
								done: context.done
							};
						} else if (record.type === "throw") {
							state = GenStateCompleted;
							context.method = "throw";
							context.arg = record.arg;
						}
					}
				};
			}

			function maybeInvokeDelegate(delegate, context) {
				var method = delegate.iterator[context.method];
				if (method === undefined$1) {
					context.delegate = null;
					if (context.method === "throw") {
						if (delegate.iterator.return) {
							context.method = "return";
							context.arg = undefined$1;
							maybeInvokeDelegate(delegate, context);
							if (context.method === "throw") {
								return ContinueSentinel;
							}
						}
						context.method = "throw";
						context.arg = new TypeError("The iterator does not provide a 'throw' method");
					}
					return ContinueSentinel;
				}
				var record = tryCatch(method, delegate.iterator, context.arg);
				if (record.type === "throw") {
					context.method = "throw";
					context.arg = record.arg;
					context.delegate = null;
					return ContinueSentinel;
				}
				var info = record.arg;
				if (!info) {
					context.method = "throw";
					context.arg = new TypeError("iterator result is not an object");
					context.delegate = null;
					return ContinueSentinel;
				}
				if (info.done) {
					context[delegate.resultName] = info.value;

					context.next = delegate.nextLoc;

					if (context.method !== "return") {
						context.method = "next";
						context.arg = undefined$1;
					}
				} else {
					return info;
				}

				context.delegate = null;
				return ContinueSentinel;
			}

			defineIteratorMethods(Gp);
			Gp[toStringTagSymbol] = "Generator";

			Gp[iteratorSymbol] = function () {
				return this;
			};
			Gp.toString = function () {
				return "[object Generator]";
			};
			function pushTryEntry(locs) {
				var entry = {
					tryLoc: locs[0]
				};
				if (1 in locs) {
					entry.catchLoc = locs[1];
				}
				if (2 in locs) {
					entry.finallyLoc = locs[2];
					entry.afterLoc = locs[3];
				}
				this.tryEntries.push(entry);
			}
			function resetTryEntry(entry) {
				var record = entry.completion || {};
				record.type = "normal";
				delete record.arg;
				entry.completion = record;
			}
			function Context(tryLocsList) {
				this.tryEntries = [{
					tryLoc: "root"
				}];
				tryLocsList.forEach(pushTryEntry, this);
				this.reset(true);
			}
			runtime.keys = function (object) {
				var keys = [];
				for (var key in object) {
					keys.push(key);
				}
				keys.reverse();

				return function next() {
					while (keys.length) {
						var key = keys.pop();
						if (key in object) {
							next.value = key;
							next.done = false;
							return next;
						}
					}

					next.done = true;
					return next;
				};
			};
			function values(iterable) {
				if (iterable) {
					var iteratorMethod = iterable[iteratorSymbol];
					if (iteratorMethod) {
						return iteratorMethod.call(iterable);
					}
					if (typeof iterable.next === "function") {
						return iterable;
					}
					if (!isNaN(iterable.length)) {
						var i = -1,
							next = function next() {
								while (++i < iterable.length) {
									if (hasOwn.call(iterable, i)) {
										next.value = iterable[i];
										next.done = false;
										return next;
									}
								}
								next.value = undefined$1;
								next.done = true;
								return next;
							};
						return next.next = next;
					}
				}

				return {
					next: doneResult
				};
			}
			runtime.values = values;
			function doneResult() {
				return {
					value: undefined$1,
					done: true
				};
			}
			Context.prototype = {
				constructor: Context,
				reset: function (skipTempReset) {
					this.prev = 0;
					this.next = 0;
					this.sent = this._sent = undefined$1;
					this.done = false;
					this.delegate = null;
					this.method = "next";
					this.arg = undefined$1;
					this.tryEntries.forEach(resetTryEntry);
					if (!skipTempReset) {
						for (var name in this) {
							if (name.charAt(0) === "t" && hasOwn.call(this, name) && !isNaN(+name.slice(1))) {
								this[name] = undefined$1;
							}
						}
					}
				},
				stop: function () {
					this.done = true;
					var rootEntry = this.tryEntries[0];
					var rootRecord = rootEntry.completion;
					if (rootRecord.type === "throw") {
						throw rootRecord.arg;
					}
					return this.rval;
				},
				dispatchException: function (exception) {
					if (this.done) {
						throw exception;
					}
					var context = this;
					function handle(loc, caught) {
						record.type = "throw";
						record.arg = exception;
						context.next = loc;
						if (caught) {
							context.method = "next";
							context.arg = undefined$1;
						}
						return !!caught;
					}
					for (var i = this.tryEntries.length - 1; i >= 0; --i) {
						var entry = this.tryEntries[i];
						var record = entry.completion;
						if (entry.tryLoc === "root") {
							return handle("end");
						}
						if (entry.tryLoc <= this.prev) {
							var hasCatch = hasOwn.call(entry, "catchLoc");
							var hasFinally = hasOwn.call(entry, "finallyLoc");
							if (hasCatch && hasFinally) {
								if (this.prev < entry.catchLoc) {
									return handle(entry.catchLoc, true);
								} else if (this.prev < entry.finallyLoc) {
									return handle(entry.finallyLoc);
								}
							} else if (hasCatch) {
								if (this.prev < entry.catchLoc) {
									return handle(entry.catchLoc, true);
								}
							} else if (hasFinally) {
								if (this.prev < entry.finallyLoc) {
									return handle(entry.finallyLoc);
								}
							} else {
								throw new Error("try statement without catch or finally");
							}
						}
					}
				},
				abrupt: function (type, arg) {
					for (var i = this.tryEntries.length - 1; i >= 0; --i) {
						var entry = this.tryEntries[i];
						if (entry.tryLoc <= this.prev && hasOwn.call(entry, "finallyLoc") && this.prev < entry.finallyLoc) {
							var finallyEntry = entry;
							break;
						}
					}
					if (finallyEntry && (type === "break" || type === "continue") && finallyEntry.tryLoc <= arg && arg <= finallyEntry.finallyLoc) {
						finallyEntry = null;
					}
					var record = finallyEntry ? finallyEntry.completion : {};
					record.type = type;
					record.arg = arg;
					if (finallyEntry) {
						this.method = "next";
						this.next = finallyEntry.finallyLoc;
						return ContinueSentinel;
					}
					return this.complete(record);
				},
				complete: function (record, afterLoc) {
					if (record.type === "throw") {
						throw record.arg;
					}
					if (record.type === "break" || record.type === "continue") {
						this.next = record.arg;
					} else if (record.type === "return") {
						this.rval = this.arg = record.arg;
						this.method = "return";
						this.next = "end";
					} else if (record.type === "normal" && afterLoc) {
						this.next = afterLoc;
					}
					return ContinueSentinel;
				},
				finish: function (finallyLoc) {
					for (var i = this.tryEntries.length - 1; i >= 0; --i) {
						var entry = this.tryEntries[i];
						if (entry.finallyLoc === finallyLoc) {
							this.complete(entry.completion, entry.afterLoc);
							resetTryEntry(entry);
							return ContinueSentinel;
						}
					}
				},
				"catch": function (tryLoc) {
					for (var i = this.tryEntries.length - 1; i >= 0; --i) {
						var entry = this.tryEntries[i];
						if (entry.tryLoc === tryLoc) {
							var record = entry.completion;
							if (record.type === "throw") {
								var thrown = record.arg;
								resetTryEntry(entry);
							}
							return thrown;
						}
					}

					throw new Error("illegal catch attempt");
				},
				delegateYield: function (iterable, resultName, nextLoc) {
					this.delegate = {
						iterator: values(iterable),
						resultName: resultName,
						nextLoc: nextLoc
					};
					if (this.method === "next") {
						this.arg = undefined$1;
					}
					return ContinueSentinel;
				}
			};
		}(
		typeof window === "undefined" ? function () {
			return this;
		}() || Function("return this")() : window);
		return babelRegeneratorRuntime;
	}

	requireBabelRegeneratorRuntime();

	if (window._main_polyfill_core) {
		console.warn('main.polyfill.core is loaded more than once on this page');
	}
	window._main_polyfill_core = true;

	let BX$2 = window.BX;
	let resolve = BX$2;
	function rebindGlobal() {
		BX$2 = window.BX;
		resolve = BX$2;
	}

	const bxTmp = window.BX;
	window.BX = function (node) {
		if (window.BX.type.isNotEmptyString(node)) {
			return document.getElementById(node);
		}
		if (window.BX.type.isDomNode(node)) {
			return node;
		}
		if (window.BX.type.isFunction(node)) {
			return window.BX.ready(node);
		}
		return null;
	};
	if (bxTmp) {
		Object.keys(bxTmp).forEach(key => {
			window.BX[key] = bxTmp[key];
		});
	}
	rebindGlobal();
	exports = window.BX;

	const win = window;
	win.BX = win.BX || {};
	const BX$1 = win.BX;
	function BxPromise(fn, ctx) {
		this.state = null;
		this.value = null;
		this.reason = null;
		this.next = null;
		this.ctx = ctx || this;
		this.onFulfilled = [];
		this.onRejected = [];
	}
	BxPromise.prototype.fulfill = function (value) {
		this.checkState();
		this.value = value;
		this.state = true;
		this.execute();
	};
	BxPromise.prototype.reject = function (reason) {
		this.checkState();
		this.reason = reason;
		this.state = false;
		this.execute();
	};
	BxPromise.prototype.then = function (onFulfilled, onRejected) {
		if (typeof onFulfilled === 'function' || onFulfilled instanceof Function) {
			this.onFulfilled.push(onFulfilled);
		}
		if (typeof onRejected === 'function' || onRejected instanceof Function) {
			this.onRejected.push(onRejected);
		}
		if (this.next === null) {
			this.next = new BX$1.Promise(null, this.ctx);
		}
		if (this.state !== null) {
			this.execute();
		}
		return this.next;
	};
	BxPromise.prototype.catch = function (onRejected) {
		if (typeof onRejected === 'function' || onRejected instanceof Function) {
			this.onRejected.push(onRejected);
		}
		if (this.next === null) {
			this.next = new BX$1.Promise(null, this.ctx);
		}
		if (this.state !== null) {
			this.execute();
		}
		return this.next;
	};
	BxPromise.prototype.setAutoResolve = function (way, ms) {
		this.timer = setTimeout(() => {
			if (this.state === null) {
				this[way ? 'fulfill' : 'reject']();
			}
		}, ms || 15);
	};
	BxPromise.prototype.cancelAutoResolve = function () {
		clearTimeout(this.timer);
	};
	BxPromise.prototype.resolve = function (x) {
		if (this === x) {
			this.reject(new TypeError('Promise cannot fulfill or reject itself'));
		} else if (x && x.toString() === '[object BX.Promise]') {
			x.then(value => {
				this.fulfill(value);
			}, reason => {
				this.reject(reason);
			});
		} else {
			this.fulfill(x);
		}
	};
	BxPromise.prototype.toString = function () {
		return '[object BX.Promise]';
	};
	BxPromise.prototype.execute = function () {
		if (this.state === null) {
			return;
		}
		let value;
		let reason;
		let x;
		if (this.state === true) {
			if (this.onFulfilled.length > 0) {
				try {
					for (let k = 0; k < this.onFulfilled.length; k++) {
						x = this.onFulfilled[k].apply(this.ctx, [this.value]);
						if (typeof x !== 'undefined') {
							value = x;
						}
					}
				} catch (e) {
					if ('console' in window) {
						console.dir(e);
					}
					if (typeof BX$1.debug !== 'undefined') {
						BX$1.debug(e);
					}
					reason = e;
				}
			} else {
				value = this.value;
			}
		} else if (this.state === false) {
			if (this.onRejected.length > 0) {
				try {
					for (let k = 0; k < this.onRejected.length; k++) {
						x = this.onRejected[k].apply(this.ctx, [this.reason]);
						if (typeof x !== 'undefined') {
							value = x;
						}
					}
				} catch (e) {
					if ('console' in window) {
						console.dir(e);
					}
					if (typeof BX$1.debug !== 'undefined') {
						BX$1.debug(e);
					}
					reason = e;
				}
			} else {
				reason = this.reason;
			}
		}
		if (this.next !== null) {
			if (typeof reason !== 'undefined') {
				this.next.reject(reason);
			} else if (typeof value !== 'undefined') {
				this.next.resolve(value);
			}
		}
	};
	BxPromise.prototype.checkState = function () {
		if (this.state !== null) {
			throw new Error('You can not do fulfill() or reject() multiple times');
		}
	};
	BX$1.Promise = BxPromise;

	function getTag(value) {
		return Object.prototype.toString.call(value);
	}

	const objectCtorString = Function.prototype.toString.call(Object);
	class Type {
		static isString(value) {
			return typeof value === 'string';
		}
		static isStringFilled(value) {
			return Type.isString(value) && value !== '';
		}
		static isFunction(value) {
			return typeof value === 'function';
		}
		static isObject(value) {
			return Boolean(value) && (typeof value === 'object' || typeof value === 'function');
		}
		static isObjectLike(value) {
			return Boolean(value) && typeof value === 'object';
		}
		static isPlainObject(value) {
			if (!Type.isObjectLike(value) || getTag(value) !== '[object Object]') {
				return false;
			}
			const proto = Object.getPrototypeOf(value);
			if (proto === null) {
				return true;
			}
			const ctor = proto.hasOwnProperty('constructor') && proto.constructor;
			return typeof ctor === 'function' && Function.prototype.toString.call(ctor) === objectCtorString;
		}
		static isBoolean(value) {
			return value === true || value === false;
		}
		static isNumber(value) {
			return !Number.isNaN(value) && typeof value === 'number';
		}
		static isInteger(value) {
			return Type.isNumber(value) && value % 1 === 0;
		}
		static isFloat(value) {
			return Type.isNumber(value) && !Type.isInteger(value);
		}
		static isNil(value) {
			return value === null || value === undefined;
		}
		static isArray(value) {
			return !Type.isNil(value) && Array.isArray(value);
		}
		static isArrayFilled(value) {
			return Type.isArray(value) && value.length > 0;
		}
		static isArrayLike(value) {
			if (Type.isNil(value) || Type.isFunction(value) || !('length' in value)) {
				return false;
			}
			const {
				length
			} = value;
			return Type.isNumber(length) && length > -1 && length <= Number.MAX_SAFE_INTEGER;
		}
		static isDate(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object Date]';
		}
		static isDomNode(value) {
			return Type.isObjectLike(value) && !Type.isPlainObject(value) && 'nodeType' in value;
		}
		static isElementNode(value) {
			return Type.isDomNode(value) && value.nodeType === Node.ELEMENT_NODE;
		}
		static isEventTargetLike(value) {
			return Type.isObjectLike(value) && Type.isFunction(value.addEventListener) && Type.isFunction(value.removeEventListener) && Type.isFunction(value.dispatchEvent);
		}
		static isTextNode(value) {
			return Type.isDomNode(value) && value.nodeType === Node.TEXT_NODE;
		}
		static isMap(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object Map]';
		}
		static isSet(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object Set]';
		}
		static isWeakMap(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object WeakMap]';
		}
		static isWeakSet(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object WeakSet]';
		}
		static isPrototype(value) {
			if (!Type.isObjectLike(value)) {
				return false;
			}
			const ctor = value.constructor;
			const proto = Type.isFunction(ctor) ? ctor.prototype : Object.prototype;
			return proto === value;
		}
		static isRegExp(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object RegExp]';
		}
		static isNull(value) {
			return value === null;
		}
		static isUndefined(value) {
			return typeof value === 'undefined';
		}
		static isArrayBuffer(value) {
			return Type.isObjectLike(value) && getTag(value) === '[object ArrayBuffer]';
		}
		static isTypedArray(value) {
			const regExpTypedTag = /^\[object (?:Float(?:32|64)|(?:Int|Uint)(?:8|16|32)|Uint8Clamped)]$/;
			return Type.isObjectLike(value) && regExpTypedTag.test(getTag(value));
		}
		static isBlob(value) {
			return Type.isObjectLike(value) && Type.isNumber(value.size) && Type.isString(value.type) && Type.isFunction(value.slice);
		}
		static isFile(value) {
			if (!Type.isBlob(value) || !('name' in value) || !Type.isString(value.name)) {
				return false;
			}
			if ('lastModified' in value && Type.isNumber(value.lastModified)) {
				return true;
			}
			return 'lastModifiedDate' in value && Type.isObjectLike(value.lastModifiedDate);
		}
		static isFormData(value) {
			return value instanceof FormData;
		}
		static isJsonValue(value) {
			return Type.isPlainObject(value) || Type.isString(value) || Type.isNumber(value) || Type.isBoolean(value) || Type.isNull(value) || Type.isArray(value);
		}
	}

	class Reflection {
		static getClass(className) {
			if (Type.isString(className) && Boolean(className)) {
				let classFn = null;
				let currentNamespace = window;
				const namespaces = className.split('.');
				for (const namespace of namespaces) {
					if (!currentNamespace[namespace]) {
						return null;
					}
					currentNamespace = currentNamespace[namespace];
					classFn = currentNamespace;
				}
				return classFn;
			}
			if (Type.isFunction(className)) {
				return className;
			}
			return null;
		}
		static namespace(namespaceName) {
			let parts = namespaceName.split('.');
			let parent = window.BX;
			if (parts[0] === 'BX') {
				parts = parts.slice(1);
			}
			for (const part of parts) {
				if (Type.isUndefined(parent[part])) {
					parent[part] = {};
				}
				parent = parent[part];
			}
			return parent;
		}
	}

	const reEscape = /["&'<>]/g;
	const reUnescape = /&(?:amp|#38|lt|#60|gt|#62|apos|#39|quot|#34);/g;
	const escapeEntities = {
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		"'": '&#39;',
		'"': '&quot;'
	};
	const unescapeEntities = {
		'&amp;': '&',
		'&#38;': '&',
		'&lt;': '<',
		'&#60;': '<',
		'&gt;': '>',
		'&#62;': '>',
		'&apos;': "'",
		'&#39;': "'",
		'&quot;': '"',
		'&#34;': '"'
	};
	class Text {
		static encode(value) {
			if (Type.isString(value)) {
				return value.replaceAll(reEscape, item => escapeEntities[item]);
			}
			return value;
		}
		static decode(value) {
			if (Type.isString(value)) {
				return value.replaceAll(reUnescape, item => unescapeEntities[item]);
			}
			return value;
		}
		static getRandom(length = 8) {
			return Array.from({
				length
			}, () => Math.trunc(Math.random() * 36).toString(36)).join('');
		}
		static toNumber(value) {
			const parsedValue = Number.parseFloat(String(value));
			if (Type.isNumber(parsedValue)) {
				return parsedValue;
			}
			return 0;
		}
		static toInteger(value) {
			return Text.toNumber(Number.parseInt(String(value), 10));
		}
		static toBoolean(value, trueValues = []) {
			const transformedValue = Type.isString(value) ? value.toLowerCase() : value;
			const truthyValues = ['true', 'y', '1', 1, true, ...trueValues];
			return truthyValues.includes(transformedValue);
		}
		static toCamelCase(str) {
			if (!Type.isStringFilled(str)) {
				return str;
			}
			const regex = /[\s_-]+(.)?/g;
			if (!regex.test(str)) {
				return /^[A-Z]+$/.test(str) ? str.toLowerCase() : str[0].toLowerCase() + str.slice(1);
			}
			const result = str.toLowerCase().replaceAll(regex, (match, letter) => {
				return letter ? letter.toUpperCase() : '';
			});
			return result[0].toLowerCase() + result.slice(1);
		}
		static toPascalCase(str) {
			if (!Type.isStringFilled(str)) {
				return str;
			}
			return this.capitalize(this.toCamelCase(str));
		}
		static toKebabCase(str) {
			if (!Type.isStringFilled(str)) {
				return str;
			}
			const matches = str.match(/[A-Z]{2,}(?=[A-Z][a-z]+\d*|\b)|[A-Z]?[a-z]+\d*|[A-Z]|\d+/g);
			if (!matches) {
				return str;
			}
			return matches.map(x => x.toLowerCase()).join('-');
		}
		static capitalize(str) {
			if (!Type.isStringFilled(str)) {
				return str;
			}
			return str[0].toUpperCase() + str.slice(1);
		}
	}

	const aliases = {
		mousewheel: ['DOMMouseScroll'],
		bxchange: ['change', 'cut', 'paste', 'drop', 'keyup'],
		animationend: ['animationend', 'oAnimationEnd', 'webkitAnimationEnd', 'MSAnimationEnd'],
		transitionend: ['webkitTransitionEnd', 'otransitionend', 'oTransitionEnd', 'msTransitionEnd', 'transitionend'],
		fullscreenchange: ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'],
		fullscreenerror: ['fullscreenerror', 'webkitfullscreenerror', 'mozfullscreenerror', 'MSFullscreenError']
	};

	class Registry {
		registry = new WeakMap();
		set(target, event, listener) {
			if (!Type.isEventTargetLike(target)) {
				return;
			}
			const events = this.get(target);
			if (!Type.isSet(events[event])) {
				events[event] = new Set();
			}
			events[event].add(listener);
			this.registry.set(target, events);
		}
		get(target) {
			return this.registry.get(target) || {};
		}
		has(target, event, listener) {
			if (event && listener) {
				const events = this.registry.get(target);
				return this.registry.has(target) && Boolean(events && events[event]?.has(listener));
			}
			return this.registry.has(target);
		}
		delete(target, event, listener) {
			if (!Type.isEventTargetLike(target)) {
				return;
			}
			if (Type.isString(event) && Type.isFunction(listener)) {
				const events = this.registry.get(target);
				if (Type.isPlainObject(events) && Type.isSet(events[event])) {
					events[event].delete(listener);
				}
				return;
			}
			if (Type.isString(event)) {
				const events = this.registry.get(target);
				if (Type.isPlainObject(events) && Type.isSet(events[event])) {
					events[event] = new Set();
				}
				return;
			}
			this.registry.delete(target);
		}
	}
	const registry = new Registry();

	function bind$1(target, eventName, handler, options) {
		if (!Type.isEventTargetLike(target) || handler === null) {
			return;
		}
		if (eventName in aliases) {
			aliases[eventName].forEach(key => {
				target.addEventListener(key, handler, options);
				registry.set(target, eventName, handler);
			});
			return;
		}
		target.addEventListener(eventName, handler, options);
		registry.set(target, eventName, handler);
	}

	function unbind$1(target, eventName, handler, options) {
		if (!Type.isEventTargetLike(target) || handler === null) {
			return;
		}
		if (eventName in aliases) {
			aliases[eventName].forEach(key => {
				target.removeEventListener(key, handler, options);
				registry.delete(target, key, handler);
			});
			return;
		}
		target.removeEventListener(eventName, handler, options);
		registry.delete(target, eventName, handler);
	}

	function unbindAll$1(target, eventName) {
		const events = registry.get(target);
		Object.keys(events).forEach(currentEvent => {
			events[currentEvent].forEach(handler => {
				if (!Type.isString(eventName) || eventName === currentEvent) {
					unbind$1(target, currentEvent, handler);
				}
			});
		});
	}

	function bindOnce$1(target, eventName, handler, options) {
		if (handler === null) {
			return;
		}
		const once = function once(event) {
			unbind$1(target, eventName, once, options);
			if (Type.isFunction(handler)) {
				handler(event);
			} else if (Type.isObject(handler) && Type.isFunction(handler.handleEvent)) {
				handler.handleEvent(event);
			}
		};
		bind$1(target, eventName, once, options);
	}

	const MSLEFT = 1;
	const MSMIDDLE = 2;
	const MSRIGHT = 4;
	const AM_PM_UPPER = 1;
	const AM_PM_LOWER = 2;
	const AM_PM_NONE = false;
	const eventTypes = {
		click: 'MouseEvent',
		dblclick: 'MouseEvent',
		mousedown: 'MouseEvent',
		mousemove: 'MouseEvent',
		mouseout: 'MouseEvent',
		mouseover: 'MouseEvent',
		mouseup: 'MouseEvent',
		focus: 'MouseEvent',
		blur: 'MouseEvent'
	};
	const CHECK_FORM_ELEMENTS = {
		tagName: /^INPUT|SELECT|TEXTAREA|BUTTON$/i
	};

	const util = {
		array_values(ar) {
			if (!BX$2.type.isArray(ar)) {
				return util._array_values_ob(ar);
			}
			const arv = [];
			for (let i = 0, l = ar.length; i < l; i++) {
				if (ar[i] !== null && typeof ar[i] !== 'undefined') {
					arv.push(ar[i]);
				}
			}
			return arv;
		},
		_array_values_ob(ar) {
			const arv = [];
			for (const i in ar) {
				if (ar[i] !== null && typeof ar[i] !== 'undefined') {
					arv.push(ar[i]);
				}
			}
			return arv;
		},
		array_keys(ar) {
			if (!BX$2.type.isArray(ar)) {
				return util._array_keys_ob(ar);
			}
			const arv = [];
			for (let i = 0, l = ar.length; i < l; i++) {
				if (ar[i] !== null && typeof ar[i] !== 'undefined') {
					arv.push(i);
				}
			}
			return arv;
		},
		_array_keys_ob(ar) {
			const arv = [];
			for (const i in ar) {
				if (ar[i] !== null && typeof ar[i] !== 'undefined') {
					arv.push(i);
				}
			}
			return arv;
		},
		object_keys(obj) {
			const arv = [];
			for (const k in obj) {
				if (Object.prototype.hasOwnProperty.call(obj, k)) {
					arv.push(k);
				}
			}
			return arv;
		},
		array_merge(first, second) {
			if (!BX$2.type.isArray(first)) {
				first = [];
			}
			if (!BX$2.type.isArray(second)) {
				second = [];
			}
			let i = first.length;
			let j = 0;
			if (typeof second.length === 'number') {
				for (const l = second.length; j < l; j++) {
					first[i++] = second[j];
				}
			} else {
				while (second[j] !== undefined) {
					first[i++] = second[j++];
				}
			}
			first.length = i;
			return first;
		},
		array_flip(object) {
			const newObject = {};
			for (const key in object) {
				newObject[object[key]] = key;
			}
			return newObject;
		},
		array_diff(ar1, ar2, hash) {
			hash = BX$2.type.isFunction(hash) ? hash : null;
			let i = 0;
			let length = 0;
			let v;
			let h;
			const map = {};
			const result = [];
			for (i = 0, length = ar2.length; i < length; i++) {
				v = ar2[i];
				h = hash ? hash(v) : v;
				map[h] = true;
			}
			for (i = 0, length = ar1.length; i < length; i++) {
				v = ar1[i];
				h = hash ? hash(v) : v;
				if (typeof map[h] === 'undefined') {
					result.push(v);
				}
			}
			return result;
		},
		array_unique(ar) {
			let i = 0;
			let j;
			let len = ar.length;
			if (len < 2) {
				return ar;
			}
			for (; i < len - 1; i++) {
				for (j = i + 1; j < len; j++) {
					if (ar[i] == ar[j]) {
						ar.splice(j--, 1);
						len--;
					}
				}
			}
			return ar;
		},
		in_array(needle, haystack) {
			for (let i = 0; i < haystack.length; i++) {
				if (haystack[i] == needle) {
					return true;
				}
			}
			return false;
		},
		array_search(needle, haystack) {
			for (let i = 0; i < haystack.length; i++) {
				if (haystack[i] == needle) {
					return i;
				}
			}
			return -1;
		},
		object_search_key(needle, haystack) {
			if (typeof haystack[needle] !== 'undefined') {
				return haystack[needle];
			}
			for (const i in haystack) {
				if (typeof haystack[i] === 'object') {
					const result = util.object_search_key(needle, haystack[i]);
					if (result !== false) {
						return result;
					}
				}
			}
			return false;
		},
		trim(s) {
			if (BX$2.type.isString(s)) {
				return s.trim();
			}
			return s;
		},
		urlencode(s) {
			return encodeURIComponent(s);
		},
		deleteFromArray(ar, ind) {
			return ar.slice(0, ind).concat(ar.slice(ind + 1));
		},
		insertIntoArray(ar, ind, el) {
			return ar.slice(0, ind).concat([el]).concat(ar.slice(ind));
		},
		htmlspecialchars(str) {
			return BX$2.Text.encode(str);
		},
		htmlspecialcharsback(str) {
			return BX$2.Text.decode(str);
		},
		preg_quote(str, delimiter) {
			if (!str.replace) {
				return str;
			}
			return str.replace(new RegExp(`[.\\\\+*?\\[\\^\\]$(){}=!<>|:\\${delimiter || ''}-]`, 'g'), '\\$&');
		},
		jsencode(str) {
			if (!str || !str.replace) {
				return str;
			}
			const escapes = [{
				c: '\\\\',
				r: '\\\\'
			},
			{
				c: '\\t',
				r: '\\t'
			}, {
				c: '\\n',
				r: '\\n'
			}, {
				c: '\\r',
				r: '\\r'
			}, {
				c: '"',
				r: '\\"'
			}, {
				c: "'",
				r: "\\'"
			}, {
				c: '<',
				r: '\\x3C'
			}, {
				c: '>',
				r: '\\x3E'
			}, {
				c: '\\u2028',
				r: '\\u2028'
			}, {
				c: '\\u2029',
				r: '\\u2029'
			}];
			for (const rule of escapes) {
				str = str.replace(new RegExp(rule.c, 'g'), rule.r);
			}
			return str;
		},
		getCssName(jsName) {
			if (!BX$2.type.isNotEmptyString(jsName)) {
				return '';
			}
			return jsName.replaceAll(/[A-Z]/g, match => {
				return `-${match.toLowerCase()}`;
			});
		},
		getJsName(cssName) {
			const regex = /-([a-z])/g;
			if (regex.test(cssName)) {
				return cssName.replaceAll(regex, (match, letter) => {
					return letter.toUpperCase();
				});
			}
			return cssName;
		},
		nl2br(str) {
			if (!str || !str.replace) {
				return str;
			}
			return str.replace(/([^>])\n/g, '$1<br/>');
		},
		str_pad(input, pad_length, pad_string, pad_type) {
			pad_string = pad_string || ' ';
			pad_type = pad_type || 'right';
			input = input.toString();
			if (pad_type === 'left') {
				return util.str_pad_left(input, pad_length, pad_string);
			}
			return util.str_pad_right(input, pad_length, pad_string);
		},
		str_pad_left(input, pad_length, pad_string) {
			return input.toString().padStart(pad_length, pad_string);
		},
		str_pad_right(input, pad_length, pad_string) {
			return input.toString().padEnd(pad_length, pad_string);
		},
		strip_tags(str) {
			return str.split(/<[^>]+>/g).join('');
		},
		strip_php_tags(str) {
			return str.replaceAll(/<\?(.|[\n\r])*?\?>/g, '');
		},
		popup(url, width, height) {
			const w = screen.width;
			const h = screen.height;
			return window.open(url, '', `status=no,scrollbars=yes,resizable=yes,width=${width},height=${height},top=${Math.floor((h - height) / 2 - 14)},left=${Math.floor((w - width) / 2 - 5)}`);
		},
		shuffle(array) {
			let temporaryValue = null;
			let randomIndex = 0;
			let currentIndex = array.length;
			while (currentIndex !== 0) {
				randomIndex = Math.floor(Math.random() * currentIndex);
				currentIndex -= 1;
				temporaryValue = array[currentIndex];
				array[currentIndex] = array[randomIndex];
				array[randomIndex] = temporaryValue;
			}
			return array;
		},
		objectSort(object, sortBy, sortDir) {
			sortDir = sortDir == 'asc' ? 'asc' : 'desc';
			const arItems = [];
			for (const key in object) {
				if (Object.prototype.hasOwnProperty.call(object, key) && object[key][sortBy]) {
					arItems.push([key, object[key][sortBy]]);
				}
			}
			const sortValue = item => {
				if (BX$2.type.isDate(item[1])) {
					return item[1].getTime();
				}
				if (isNaN(item[1])) {
					return item[1].toString().toLowerCase();
				}
				return parseInt(item[1]);
			};
			if (sortDir == 'asc') {
				arItems.sort((a, b) => {
					const s1 = sortValue(a);
					const s2 = sortValue(b);
					if (s1 > s2) {
						return 1;
					}
					if (s1 < s2) {
						return -1;
					}
					return 0;
				});
			} else {
				arItems.sort((a, b) => {
					const s1 = sortValue(a);
					const s2 = sortValue(b);
					if (s1 < s2) {
						return 1;
					}
					if (s1 > s2) {
						return -1;
					}
					return 0;
				});
			}
			const arReturnArray = [];
			for (const item of arItems) {
				arReturnArray.push(object[item[0]]);
			}
			return arReturnArray;
		},
		objectMerge() {
			return BX$2.mergeEx.apply(window, arguments);
		},
		objectClone(object) {
			return BX$2.clone(object, true);
		},
		hex2rgb(color) {
			const rgb = color.replaceAll(/[ #]/g, '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3').match(/.{2}/g);
			for (let i = 0; i < 3; i++) {
				rgb[i] = parseInt(rgb[i], 16);
			}
			return {
				r: rgb[0],
				g: rgb[1],
				b: rgb[2]
			};
		},
		remove_url_param(url, param) {
			return BX$2.Uri.removeParam(url, param);
		},
		add_url_param(url, params) {
			const preparedParams = Object.entries(params).reduce((acc, item) => {
				acc[item[0]] = BX$2.type.isArray(item[1]) ? item[1].join(',') : item[1];
				return acc;
			}, {});
			return BX$2.Uri.addParam(url, preparedParams);
		},
		buildQueryString(params) {
			let result = '';
			for (const key in params) {
				const value = params[key];
				if (BX$2.type.isArray(value)) {
					value.forEach((valueElement, index) => {
						const indexedKey = `${key}[${index}]`;
						result += `${encodeURIComponent(indexedKey)}=${encodeURIComponent(valueElement)}&`;
					});
				} else {
					result += `${encodeURIComponent(key)}=${encodeURIComponent(value)}&`;
				}
			}
			if (result.length > 0) {
				result = result.slice(0, -1);
			}
			return result;
		},
		even(digit) {
			return parseInt(digit) % 2 == 0;
		},
		hashCode(str) {
			if (!BX$2.type.isNotEmptyString(str)) {
				return 0;
			}
			let hash = 0;
			for (let i = 0; i < str.length; i++) {
				const c = str.charCodeAt(i);
				hash = (hash << 5) - hash + c;
				hash &= hash;
			}
			return hash;
		},
		getRandomString(length) {
			return BX$2.Text.getRandom(length);
		},
		number_format(number, decimals, dec_point, thousands_sep) {
			let sign = '';
			decimals = Math.abs(decimals);
			if (isNaN(decimals) || decimals < 0) {
				decimals = 2;
			}
			dec_point = dec_point || ',';
			if (typeof thousands_sep === 'undefined') {
				thousands_sep = '.';
			}
			number = (Number(number) || 0).toFixed(decimals);
			if (number < 0) {
				sign = '-';
				number = -number;
			}
			const i = String(parseInt(number, 10));
			const j = i.length > 3 ? i.length % 3 : 0;
			const km = j ? i.slice(0, j) + thousands_sep : '';
			const kw = i.slice(j).replaceAll(/(\d{3})(?=\d)/g, `$1${thousands_sep}`);
			const kd = decimals ? dec_point + Math.abs(number - i).toFixed(decimals).replace(/-/, '0').slice(2) : '';
			return sign + km + kw + kd;
		},
		getExtension(url) {
			url = url || '';
			const items = url.split('?')[0].split('.');
			return items[items.length - 1].toLowerCase();
		},
		addObjectToForm(object, form, prefix) {
			if (!BX$2.type.isString(prefix)) {
				prefix = '';
			}
			for (const key in object) {
				if (!Object.prototype.hasOwnProperty.call(object, key)) {
					continue;
				}
				let value = object[key];
				const name = prefix === '' ? key : `${prefix}[${key}]`;
				if (BX$2.type.isArray(value)) {
					const obj = {};
					for (let i = 0; i < value.length; i++) {
						obj[i] = value[i];
					}
					util.addObjectToForm(obj, form, name);
				} else if (BX$2.type.isPlainObject(value)) {
					util.addObjectToForm(value, form, name);
				} else {
					value = BX$2.type.isFunction(value.toString) ? value.toString() : '';
					if (value !== '') {
						form.appendChild(BX$2.create('INPUT', {
							attrs: {
								type: 'hidden',
								name,
								value
							}
						}));
					}
				}
			}
		},
		observe(object, enable) {
			console.error('BX.util.observe: function is no longer supported by browser.');
			return false;
		},
		escapeRegExp(str) {
			return str.replaceAll(/[$()*+./?[\\\]^{|}-]/g, '\\$&');
		}
	};

	function firstChild(el) {
		return BX$2.type.isDomNode(el) ? el.firstElementChild : null;
	}
	function lastChild(el) {
		return BX$2.type.isDomNode(el) ? el.lastElementChild : null;
	}
	function previousSibling(el) {
		return BX$2.type.isDomNode(el) ? el.previousElementSibling : null;
	}
	function nextSibling(el) {
		return BX$2.type.isDomNode(el) ? el.nextElementSibling : null;
	}
	function findChildrenByClassName(obj, className, recursive) {
		if (!obj || !obj.childNodes) {
			return null;
		}
		let result = [];
		if (typeof obj.getElementsByClassName == 'undefined') {
			recursive = recursive !== false;
			result = findChildren(obj, {
				className
			}, recursive);
		} else {
			const col = obj.getElementsByClassName(className);
			for (let i = 0, l = col.length; i < l; i++) {
				result[i] = col[i];
			}
		}
		return result;
	}
	function findChildByClassName(obj, className, recursive) {
		if (!obj || !obj.childNodes) {
			return null;
		}
		let result = null;
		if (typeof obj.getElementsByClassName == 'undefined') {
			recursive = recursive !== false;
			result = findChild(obj, {
				className
			}, recursive);
		} else {
			const col = obj.getElementsByClassName(className);
			if (col && typeof col[0] != 'undefined') {
				result = col[0];
			} else {
				result = null;
			}
		}
		return result;
	}
	function findChildren(obj, params, recursive) {
		return findChild(obj, params, recursive, true);
	}
	function findChild(obj, params, recursive, get_all) {
		if (!obj || !obj.childNodes) {
			return null;
		}
		recursive = Boolean(recursive);
		get_all = Boolean(get_all);
		const n = obj.childNodes.length;
		let result = [];
		for (let j = 0; j < n; j++) {
			const child = obj.childNodes[j];
			if (checkNode(child, params)) {
				if (get_all) {
					result.push(child);
				} else {
					return child;
				}
			}
			if (recursive == true) {
				const res = findChild(child, params, recursive, get_all);
				if (res) {
					if (get_all) {
						result = util.array_merge(result, res);
					} else {
						return res;
					}
				}
			}
		}
		if (get_all || result.length > 0) {
			return result;
		}
		return null;
	}
	function findParent(obj, params, maxParent) {
		if (!obj) {
			return null;
		}
		let o = obj;
		while (o.parentNode) {
			const parent = o.parentNode;
			if (checkNode(parent, params)) {
				return parent;
			}
			o = parent;
			if (maxParent && (BX$2.type.isFunction(maxParent) || typeof maxParent == 'object')) {
				if (BX$2.type.isElementNode(maxParent)) {
					if (o == maxParent) {
						break;
					}
				} else if (checkNode(o, maxParent)) {
					break;
				}
			}
		}
		return null;
	}
	function findNextSibling(obj, params) {
		if (!obj) {
			return null;
		}
		let o = obj;
		while (o.nextSibling) {
			const sibling = o.nextSibling;
			if (checkNode(sibling, params)) {
				return sibling;
			}
			o = sibling;
		}
		return null;
	}
	function findPreviousSibling(obj, params) {
		if (!obj) {
			return null;
		}
		let o = obj;
		while (o.previousSibling) {
			const sibling = o.previousSibling;
			if (checkNode(sibling, params)) {
				return sibling;
			}
			o = sibling;
		}
		return null;
	}
	function findFormElements(form) {
		if (BX$2.type.isString(form)) {
			form = document.forms[form] || resolve(form);
		}
		let res = [];
		if (BX$2.type.isElementNode(form)) {
			if (form.tagName.toUpperCase() == 'FORM') {
				res = form.elements;
			} else {
				res = findChildren(form, CHECK_FORM_ELEMENTS, true);
			}
		}
		return res;
	}
	function isParentForNode(whichNode, forNode) {
		if (BX$2.type.isDomNode(whichNode) && BX$2.type.isDomNode(forNode)) {
			return whichNode.contains(forNode);
		}
		return false;
	}
	function clearNodeCache() {
		return false;
	}
	function createFragment(nodes) {
		const fragment = document.createDocumentFragment();
		if (!BX$2.type.isArray(nodes)) {
			return fragment;
		}
		for (let i = 0; i < nodes.length; i++) {
			fragment.appendChild(nodes[i]);
		}
		return fragment;
	}
	function isNodeInDom(node, doc) {
		return node === (doc || document) ? true : node.parentNode ? isNodeInDom(node.parentNode) : false;
	}
	function isNodeHidden(node) {
		if (node === document) {
			return false;
		}
		if (BX$2.style(node, 'display') == 'none') {
			return true;
		}
		return node.parentNode ? isNodeHidden(node.parentNode) : true;
	}
	function checkNode(obj, params) {
		params = params || {};
		if (BX$2.type.isFunction(params)) {
			return params.call(window, obj);
		}
		if (!params.allowTextNodes && !BX$2.type.isElementNode(obj)) {
			return false;
		}
		let j;
		let len;
		for (const i in params) {
			if (Object.prototype.hasOwnProperty.call(params, i)) {
				switch (i) {
					case 'tag':
					case 'tagName':
						if (BX$2.type.isString(params[i])) {
							if (obj.tagName.toUpperCase() != params[i].toUpperCase()) {
								return false;
							}
						} else if (params[i] instanceof RegExp) {
							if (!params[i].test(obj.tagName)) {
								return false;
							}
						}
						break;
					case 'class':
					case 'className':
						if (BX$2.type.isString(params[i])) {
							if (!BX$2.hasClass(obj, params[i])) {
								return false;
							}
						} else if (params[i] instanceof RegExp) {
							if (!BX$2.type.isString(obj.className) || !params[i].test(obj.className)) {
								return false;
							}
						}
						break;
					case 'attr':
					case 'attrs':
					case 'attribute':
						if (BX$2.type.isString(params[i])) {
							if (!obj.getAttribute(params[i])) {
								return false;
							}
						} else if (BX$2.type.isArray(params[i])) {
							for (j = 0, len = params[i].length; j < len; j++) {
								if (params[i] && !obj.getAttribute(params[i])) {
									return false;
								}
							}
						} else {
							for (j in params[i]) {
								if (Object.prototype.hasOwnProperty.call(params[i], j)) {
									const q = obj.getAttribute(j);
									if (params[i][j] instanceof RegExp) {
										if (!BX$2.type.isString(q) || !params[i][j].test(q)) {
											return false;
										}
									} else if (q != `${params[i][j]}`) {
										return false;
									}
								}
							}
						}
						break;
					case 'property':
					case 'props':
						if (BX$2.type.isString(params[i])) {
							if (!obj[params[i]]) {
								return false;
							}
						} else if (BX$2.type.isArray(params[i])) {
							for (j = 0, len = params[i].length; j < len; j++) {
								if (params[i] && !obj[params[i]]) {
									return false;
								}
							}
						} else {
							for (j in params[i]) {
								if (BX$2.type.isString(params[i][j])) {
									if (obj[j] != params[i][j]) {
										return false;
									}
								} else if (params[i][j] instanceof RegExp) {
									if (!BX$2.type.isString(obj[j]) || !params[i][j].test(obj[j])) {
										return false;
									}
								}
							}
						}
						break;
					case 'callback':
						return params[i](obj);
				}
			}
		}
		return true;
	}

	const MESSAGES_BLOCK_TYPE = 'extension/messages';
	function parseMessagesBlock(body) {
		let messages = null;
		try {
			messages = JSON.parse(body);
		} catch {
			return null;
		}
		return Type.isPlainObject(messages) ? messages : null;
	}
	function applyMessages(messages) {
		const bx = window.BX;
		if (Object.keys(messages).length > 0 && Type.isFunction(bx?.message)) {
			bx.message(messages);
		}
	}

	const REGISTERED_EXTENSIONS_TYPE = 'extension/registered';
	function parseRegisteredExtensions(body) {
		let namespaces = null;
		try {
			namespaces = JSON.parse(body);
		} catch {
			return {};
		}
		if (!Type.isPlainObject(namespaces)) {
			return {};
		}
		return Object.fromEntries(Object.entries(namespaces).map(([name, namespace]) => [name, Type.isString(namespace) ? namespace : 'window']));
	}

	const LOADED_ASSETS_TYPE = 'assets/loaded';
	const LOADED_ASSETS_KEY = Symbol.for('BX.processHTML.loadedAssets');
	function readList(value) {
		return Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
	}
	function parseLoadedAssets(body) {
		let lists = null;
		try {
			lists = JSON.parse(body);
		} catch {
			return null;
		}
		if (lists === null || typeof lists !== 'object' || Array.isArray(lists)) {
			return null;
		}
		return {
			js: readList(lists.js),
			css: readList(lists.css)
		};
	}
	function applyLoadedAssets(lists) {
		const bx = window.BX;
		if (lists.js.length > 0 && typeof bx?.setJSList === 'function') {
			bx.setJSList([...lists.js]);
		}
		if (lists.css.length > 0 && typeof bx?.setCSSList === 'function') {
			bx.setCSSList([...lists.css]);
		}
	}

	const DEFAULT_TEMPLATE_TYPES = ['text/html', 'text/template', 'extension/settings', 'importmap'];
	const RUN_FIRST_ATTRIBUTE = 'bxrunfirst';
	const EMPTY_RESULT = Object.freeze({
		html: '',
		scripts: Object.freeze([]),
		styles: Object.freeze([]),
		registrations: Object.freeze({}),
		messages: Object.freeze({}),
		loadedAssets: Object.freeze({
			js: Object.freeze([]),
			css: Object.freeze([])
		})
	});
	function extractAssets(data, options = {}) {
		if (!Type.isStringFilled(data)) {
			return EMPTY_RESULT;
		}
		const scriptTag = /<script\b([^>]*)>/gi;
		const scriptEnd = /<\/script(?=[\s/>])[^>]*>/gi;
		const scripts = [];
		const registrations = {};
		const messages = {};
		const loadedAssets = {
			js: [],
			css: []
		};
		const collections = {
			registrations,
			messages,
			loadedAssets
		};
		const kept = [];
		let copiedTo = 0;
		const runFirstForAll = options.runFirst === true;
		const templateTypes = options.templateTypes ?? DEFAULT_TEMPLATE_TYPES;
		let match = scriptTag.exec(data);
		for (; match !== null; match = scriptTag.exec(data)) {
			const attributes = match[1] ?? '';
			scriptEnd.lastIndex = scriptTag.lastIndex;
			const end = scriptEnd.exec(data);
			if (end === null) {
				break;
			}
			const parsed = readAttributes(attributes);
			const type = parsed.get('type') ?? null;
			if (type !== null && templateTypes.includes(type)) {
				scriptTag.lastIndex = scriptEnd.lastIndex;
				continue;
			}
			kept.push(data.slice(copiedTo, match.index));
			if (readDataBlock(type, data.slice(scriptTag.lastIndex, end.index), collections)) {
				copiedTo = scriptEnd.lastIndex;
				scriptTag.lastIndex = scriptEnd.lastIndex;
				continue;
			}
			const src = parsed.get('src') ?? null;
			const runFirst = runFirstForAll || parsed.has(RUN_FIRST_ATTRIBUTE);
			if (Type.isStringFilled(src)) {
				scripts.push({
					isInternal: false,
					src,
					runFirst,
					type
				});
			} else {
				const body = data.slice(scriptTag.lastIndex, end.index);
				scripts.push({
					isInternal: true,
					text: body,
					runFirst,
					type
				});
			}
			copiedTo = scriptEnd.lastIndex;
			scriptTag.lastIndex = scriptEnd.lastIndex;
		}
		kept.push(data.slice(copiedTo));
		const {
			html,
			styles
		} = collectStyles(kept.join(''));
		return {
			html,
			scripts,
			styles,
			registrations,
			messages,
			loadedAssets
		};
	}
	function readDataBlock(type, body, {
		registrations,
		messages,
		loadedAssets
	}) {
		if (type === REGISTERED_EXTENSIONS_TYPE) {
			Object.assign(registrations, parseRegisteredExtensions(body));
			return true;
		}
		if (type === MESSAGES_BLOCK_TYPE) {
			Object.assign(messages, parseMessagesBlock(body));
			return true;
		}
		if (type === LOADED_ASSETS_TYPE) {
			const lists = parseLoadedAssets(body);
			if (lists !== null) {
				loadedAssets.js.push(...lists.js);
				loadedAssets.css.push(...lists.css);
			}
			return true;
		}
		return false;
	}
	function collectStyles(data) {
		const linkTag = /<link\b([^>]*)>/gi;
		const styles = [];
		const kept = [];
		let copiedTo = 0;
		for (let link = linkTag.exec(data); link !== null; link = linkTag.exec(data)) {
			const parsed = readAttributes(link[1] ?? '');
			const href = parsed.get('href') ?? null;
			if (!isStylesheetLink(parsed) || !Type.isStringFilled(href)) {
				continue;
			}
			styles.push({
				href,
				media: parsed.get('media') ?? null
			});
			kept.push(data.slice(copiedTo, link.index));
			copiedTo = linkTag.lastIndex;
		}
		kept.push(data.slice(copiedTo));
		return {
			html: kept.join(''),
			styles
		};
	}
	function readAttributes(attributes) {
		const pair = /([^\s/=>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
		const result = new Map();
		for (let match = pair.exec(attributes); match !== null; match = pair.exec(attributes)) {
			const name = match[1].toLowerCase();
			if (!result.has(name)) {
				result.set(name, match[2] ?? match[3] ?? match[4] ?? '');
			}
		}
		return result;
	}
	const SCREEN_MEDIA_TYPES = new Set(['all', 'screen']);
	function appliesToScreen(style) {
		if (style.media === null) {
			return true;
		}
		const queries = style.media.toLowerCase().split(',').map(query => query.trim()).filter(query => query !== '');
		return queries.length === 0 || queries.some(query => queryAppliesToScreen(query));
	}
	function queryAppliesToScreen(query) {
		const words = query.split(/\s+/);
		const negated = words[0] === 'not';
		if (negated || words[0] === 'only') {
			words.shift();
		}
		const isTypeNamed = Boolean(words[0]) && !words[0].startsWith('(');
		const isScreenType = SCREEN_MEDIA_TYPES.has(isTypeNamed ? words[0] : 'all');
		if (!negated) {
			return isScreenType;
		}
		return !isScreenType || words.length > (isTypeNamed ? 1 : 0);
	}
	function isStylesheetLink(attributes) {
		const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
		if (rel.includes('alternate')) {
			return false;
		}
		return attributes.get('type') === 'text/css' || rel.includes('stylesheet');
	}

	function processHTML(data, scriptsRunFirst) {
		if (data === null || data === undefined) {
			throw new TypeError('BX.processHTML: data is null or undefined');
		}
		const assets = extractAssets(data, {
			runFirst: Boolean(scriptsRunFirst)
		});
		applyMessages(assets.messages);
		const scripts = assets.scripts.map(item => ({
			bRunFirst: item.runFirst,
			isInternal: item.isInternal,
			JS: item.isInternal ? item.text : item.src
		}));
		if (assets.loadedAssets.js.length > 0 || assets.loadedAssets.css.length > 0) {
			Object.defineProperty(scripts, LOADED_ASSETS_KEY, {
				value: {
					lists: assets.loadedAssets,
					runFirst: Boolean(scriptsRunFirst),
					applied: false
				},
				writable: true,
				configurable: true
			});
		}
		return {
			HTML: assets.html,
			SCRIPT: scripts,
			STYLE: assets.styles.filter(item => appliesToScreen(item)).map(item => item.href),
			REGISTRATIONS: assets.registrations,
			LOADED_ASSETS: assets.loadedAssets
		};
	}
	function parseJSON(data, context) {
		let result = null;
		if (BX$2.type.isNotEmptyString(data)) {
			try {
				if (data.indexOf('\n') >= 0) {
					eval(`result = ${data}`);
				} else {
					result = new Function(`return ${data}`)();
				}
			} catch (e) {
				BX$2.onCustomEvent(context, 'onParseJSONFailure', [data, context]);
			}
		} else if (BX$2.type.isPlainObject(data)) {
			return data;
		}
		return result;
	}
	function evalPack(code) {
		while (code.length > 0) {
			const c = code.shift();
			if (c.TYPE == 'SCRIPT_EXT' || c.TYPE == 'SCRIPT_SRC') {
				BX$2.loadScript(c.DATA, function () {
					evalPack(code);
				});
				return;
			} else if (c.TYPE == 'SCRIPT') {
				evalGlobal(c.DATA);
			}
		}
	}
	function evalGlobal(data) {
		if (data) {
			const head = document.getElementsByTagName('head')[0] || document.documentElement;
			const script = document.createElement('script');
			script.type = 'text/javascript';
			script.appendChild(document.createTextNode(data));
			head.insertBefore(script, head.firstChild);
			head.removeChild(script);
		}
	}
	function template(tpl, callback, bKillTpl) {
		BX$2.ready(function () {
			_processTpl(resolve(tpl), callback, bKillTpl);
		});
	}
	function _processTpl(tplNode, cb, bKillTpl) {
		if (tplNode) {
			if (bKillTpl) {
				tplNode.parentNode.removeChild(tplNode);
			}
			const res = {};
			const nodes = findChildren(tplNode, {
				attribute: 'data-role'
			}, true);
			for (let i = 0, l = nodes.length; i < l; i++) {
				res[nodes[i].getAttribute('data-role')] = nodes[i];
			}
			cb.apply(tplNode, [res]);
		}
	}

	let debugState = true;
	function enableDebug() {
		debugState = true;
	}
	function disableDebug() {
		debugState = false;
	}
	function isDebugEnabled() {
		return debugState;
	}
	function debug$1(...args) {
		if (!isDebugEnabled() || !Type.isObject(window.console)) {
			return;
		}
		let limit = 5;
		if (typeof args[args.length - 1] === 'number') {
			limit = args.pop();
		}
		if (Type.isFunction(window.console.log)) {
			window.console.log('BX.debug:', ...args);
			if (args[0] instanceof Error && args[0].stack) {
				const errorStack = args[0].stack.split('\n').slice(0, limit).join('\n');
				window.console.log(`BX.debug error stack trace:\n${errorStack}`);
			}
		}
		const stack = new Error('debug').stack;
		if (stack && Type.isFunction(window.console.log)) {
			const formattedStack = stack.split('\n').slice(1, limit + 1).join('\n');
			window.console.log(`BX.debug trace:\n${formattedStack}`);
		}
	}

	const extensionsStorage = new Map();

	const isError = Symbol.for('BX.BaseError.isError');
	class BaseError {
		[isError];
		message;
		code;
		customData;
		constructor(message, code, customData) {
			this[isError] = true;
			this.message = '';
			this.code = null;
			this.customData = null;
			this.setMessage(message);
			this.setCode(code);
			this.setCustomData(customData);
		}
		getMessage() {
			return this.message;
		}
		setMessage(message) {
			if (Type.isString(message)) {
				this.message = message;
			}
			return this;
		}
		getCode() {
			return this.code;
		}
		setCode(code) {
			if (Type.isStringFilled(code) || code === null) {
				this.code = code;
			}
			return this;
		}
		getCustomData() {
			return this.customData;
		}
		setCustomData(customData) {
			if (!Type.isUndefined(customData)) {
				this.customData = customData;
			}
			return this;
		}
		toString() {
			const code = this.getCode();
			const message = this.getMessage();
			if (!Type.isStringFilled(code) && !Type.isStringFilled(message)) {
				return '';
			}
			if (!Type.isStringFilled(code)) {
				return `Error: ${message}`;
			}
			if (!Type.isStringFilled(message)) {
				return code;
			}
			return `${code}: ${message}`;
		}
		static isError(error) {
			return Type.isObject(error) && error[isError] === true;
		}
	}

	function createDefaultOptions() {
		return {
			data: {}
		};
	}
	let BaseEvent = function () {
		function BaseEvent(options = createDefaultOptions()) {
			babelHelpers.classCallCheck(this, BaseEvent);
			babelHelpers.defineProperty(this, "type", '');
			babelHelpers.defineProperty(this, "data", null);
			babelHelpers.defineProperty(this, "target", null);
			babelHelpers.defineProperty(this, "compatData", null);
			babelHelpers.defineProperty(this, "defaultPrevented", false);
			babelHelpers.defineProperty(this, "immediatePropagationStopped", false);
			babelHelpers.defineProperty(this, "errors", []);
			this.setData(options.data);
			this.setCompatData(options.compatData);
		}
		return babelHelpers.createClass(BaseEvent, [{
			key: "getType",
			value:
			function getType() {
				return this.type;
			}
		}, {
			key: "setType",
			value: function setType(type) {
				if (Type.isStringFilled(type)) {
					this.type = type;
				}
				return this;
			}
		}, {
			key: "getData",
			value: function getData() {
				return this.data;
			}
		}, {
			key: "setData",
			value: function setData(data) {
				if (!Type.isUndefined(data)) {
					this.data = data;
				}
				return this;
			}
		}, {
			key: "getCompatData",
			value: function getCompatData() {
				return this.compatData;
			}
		}, {
			key: "setCompatData",
			value: function setCompatData(data) {
				if (Type.isArrayLike(data)) {
					this.compatData = data;
				}
				return this;
			}
		}, {
			key: "setTarget",
			value: function setTarget(target) {
				this.target = target;
				return this;
			}
		}, {
			key: "getTarget",
			value: function getTarget() {
				return this.target;
			}
		}, {
			key: "getErrors",
			value: function getErrors() {
				return this.errors;
			}
		}, {
			key: "setError",
			value: function setError(error) {
				if (BaseError.isError(error)) {
					this.errors.push(error);
				}
			}
		}, {
			key: "preventDefault",
			value: function preventDefault() {
				this.defaultPrevented = true;
			}
		}, {
			key: "isDefaultPrevented",
			value: function isDefaultPrevented() {
				return this.defaultPrevented;
			}
		}, {
			key: "stopImmediatePropagation",
			value: function stopImmediatePropagation() {
				this.immediatePropagationStopped = true;
			}
		}, {
			key: "isImmediatePropagationStopped",
			value: function isImmediatePropagationStopped() {
				return this.immediatePropagationStopped;
			}
		}], [{
			key: "create",
			value: function create(options) {
				return new this(options);
			}
		}]);
	}();

	const message$1 = function (value) {
		if (Type.isString(value)) {
			if (Type.isNil(message$1[value])) {
				EventEmitter.emit('onBXMessageNotFound', new BaseEvent({
					compatData: [value]
				}));
				if (Type.isNil(message$1[value])) {
					Runtime.debug(`message undefined: ${value}`);
					message$1[value] = '';
				}
			}
			return message$1[value];
		}
		if (Type.isPlainObject(value)) {
			Object.keys(value).forEach(key => {
				message$1[key] = value[key];
			});
		}
		return undefined;
	};
	const appliedBlocks = new WeakSet();
	function isMessagesBlock(node) {
		return node.nodeName === 'SCRIPT' && node.getAttribute('type') === MESSAGES_BLOCK_TYPE;
	}
	function applyBlocks(blocks) {
		for (const block of blocks) {
			if (!appliedBlocks.has(block)) {
				const messages = parseMessagesBlock(block.textContent ?? '');
				if (messages !== null) {
					appliedBlocks.add(block);
					message$1(messages);
				}
			}
		}
	}
	function applyMessagesFromDocument(doc = document) {
		applyBlocks(doc.querySelectorAll(`script[type="${MESSAGES_BLOCK_TYPE}"]`));
	}
	function watchParsedBlocks(doc = document) {
		let pending = [];
		const observer = new MutationObserver(records => {
			records.forEach(record => {
				record.addedNodes.forEach(node => {
					if (isMessagesBlock(node)) {
						pending.push(node);
					}
				});
			});
			applyBlocks(pending);
			pending = pending.filter(block => !appliedBlocks.has(block));
		});
		observer.observe(doc, {
			childList: true,
			subtree: true
		});
		doc.addEventListener('DOMContentLoaded', () => {
			observer.disconnect();
			applyMessagesFromDocument(doc);
		}, {
			once: true
		});
	}
	if (typeof document !== 'undefined') {
		applyMessagesFromDocument();
		if (document.readyState === 'loading') {
			watchParsedBlocks();
		}
	}
	if (!Type.isNil(window.BX) && Type.isFunction(window.BX.message)) {
		Object.keys(window.BX.message).forEach(key => {
			message$1({
				[key]: window.BX.message[key]
			});
		});
	}

	class Loc {
		static getMessage(messageId, replacements = null) {
			let mess = message$1(messageId);
			if (Type.isString(mess) && Type.isPlainObject(replacements)) {
				const escape = str => String(str).replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');
				Object.keys(replacements).forEach(replacement => {
					const globalRegexp = new RegExp(escape(replacement), 'gi');
					mess = mess.replaceAll(globalRegexp, () => {
						return Type.isNil(replacements[replacement]) ? '' : String(replacements[replacement]);
					});
				});
			}
			return mess;
		}
		static hasMessage(messageId) {
			return Type.isString(messageId) && !Type.isNil(message$1[messageId]);
		}
		static setMessage(id, value) {
			if (Type.isString(id) && Type.isString(value)) {
				message$1({
					[id]: value
				});
			}
			if (Type.isObject(id)) {
				message$1(id);
			}
		}
		static getMessagePlural(messageId, value, replacements = null) {
			let result = '';
			if (Type.isNumber(value)) {
				if (this.hasMessage(`${messageId}_PLURAL_${this.getPluralForm(value)}`)) {
					result = this.getMessage(`${messageId}_PLURAL_${this.getPluralForm(value)}`, replacements);
				} else {
					result = this.getMessage(`${messageId}_PLURAL_1`, replacements);
				}
			} else {
				result = this.getMessage(messageId, replacements);
			}
			return result;
		}
		static getPluralForm(value, languageId) {
			let pluralForm = 1;
			let lang = languageId;
			if (!Type.isStringFilled(lang)) {
				lang = message$1('LANGUAGE_ID');
			}
			const absValue = Math.abs(Math.trunc(value));
			switch (lang) {
				case 'ar':
					if (absValue === 0) {
						pluralForm = 0;
					} else if (absValue === 1 || absValue % 100 === 0) {
						pluralForm = 1;
					} else if (absValue === 2) {
						pluralForm = 2;
					} else if (absValue % 100 >= 3 && absValue % 100 <= 10) {
						pluralForm = 3;
					} else {
						pluralForm = 4;
					}
					break;
				case 'br':
				case 'fr':
				case 'tr':
					pluralForm = absValue > 1 ? 1 : 0;
					break;
				case 'de':
				case 'en':
				case 'hi':
				case 'it':
				case 'la':
					pluralForm = absValue === 1 ? 0 : 1;
					break;
				case 'ru':
				case 'ua':
					if (absValue % 10 === 1 && absValue % 100 !== 11) {
						pluralForm = 0;
					} else if (absValue % 10 >= 2 && absValue % 10 <= 4 && (absValue % 100 < 10 || absValue % 100 >= 20)) {
						pluralForm = 1;
					} else {
						pluralForm = 2;
					}
					break;
				case 'pl':
					if (absValue === 1) {
						pluralForm = 0;
					} else if (absValue % 10 >= 2 && absValue % 10 <= 4 && (absValue % 100 < 10 || absValue % 100 >= 20)) {
						pluralForm = 1;
					} else {
						pluralForm = 2;
					}
					break;
				case 'id':
				case 'ja':
				case 'ms':
				case 'sc':
				case 'tc':
				case 'th':
				case 'vn':
					pluralForm = 0;
					break;
				default:
					pluralForm = 1;
					break;
			}
			return pluralForm;
		}
	}

	const ajaxController = 'main.bitrix.main.controller.loadext.resolveextensions';
	function loadAssets(options) {
		return new Promise((resolve, reject) => {
			const extension = options?.extension || [];
			const data = {
				extension,
				coreLoaded: options?.coreLoaded === true ? 'Y' : 'N',
				loadedExtension: options?.loadedExtension || []
			};
			const getParameters = {
				e: extension.join(',')
			};
			BX.ajax.runAction(ajaxController, {
				data,
				getParameters
			}).then(result => {
				resolve(result?.data);
			}).catch(err => {
				reject(err);
			});
		});
	}

	const coreExtensionName = 'main.core';
	const registeredNames = new Set();
	const consumedScripts = new WeakSet();
	let documentParsed = false;
	function isCoreRegistered() {
		return registeredNames.has(coreExtensionName);
	}
	function getRegisteredNames() {
		return [...registeredNames];
	}
	function markRegistered(name) {
		if (typeof name === 'string' && name !== '') {
			registeredNames.add(name);
		}
	}
	function registerExtension(options) {
		markRegistered(options?.name);
		if (!extensionsStorage.has(options.name)) {
			const namespace = options?.namespace ?? 'window';
			extensionsStorage.set(options.name, Promise.resolve(namespace));
		}
	}
	function registerInActiveRuntime(namespaces) {
		const runtime = window.BX?.Runtime;
		Object.entries(namespaces).forEach(([name, namespace]) => {
			if (typeof runtime?.registerExtension === 'function') {
				runtime.registerExtension({
					name,
					namespace
				});
			} else {
				registerExtension({
					name,
					namespace
				});
			}
			markRegistered(name);
		});
	}
	function registerFromDocument() {
		if (documentParsed) {
			return;
		}
		documentParsed = document.readyState !== 'loading';
		document.querySelectorAll(`script[type="${REGISTERED_EXTENSIONS_TYPE}"]`).forEach(script => {
			if (!consumedScripts.has(script)) {
				consumedScripts.add(script);
				Object.entries(parseRegisteredExtensions(script.textContent ?? '')).forEach(([name, namespace]) => {
					registerExtension({
						name,
						namespace
					});
				});
			}
		});
	}
	if (typeof document !== 'undefined' && document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', () => registerFromDocument(), {
			once: true
		});
	}

	function waitOnline() {
		return new Promise(resolve => {
			Event.bindOnce(window, 'online', () => resolve());
		});
	}

	const TIMEOUTS = [1000, 3000, 5000];
	async function tryLoad(extensions, callback) {
		for (let i = 0; i <= TIMEOUTS.length; i++) {
			try {
				return await callback();
			} catch {
				if (navigator.onLine === false) {
					console.warn(`Wait online for load ${extensions.join(', ')}`);
					await waitOnline();
					i--;
					continue;
				}
				if (i === TIMEOUTS.length) {
					throw new Error(`${extensions.join(', ')} loading failed...`);
				}
				const delay = TIMEOUTS[i];
				const displayRetryCount = i + 1;
				console.warn(`Retry load #${displayRetryCount}: ${extensions.join(', ')}`);
				await new Promise(resolve => {
					setTimeout(resolve, delay);
				});
			}
		}
		throw new Error('Unexpected end of retry loop');
	}

	function DataStorage() {
		this.keyOffset = 1;
		this.data = {};
		this.uniqueTag = `BX-${Math.random()}`;
		this.resolve = function (owner, create) {
			if (typeof owner[this.uniqueTag] == 'undefined') {
				if (create) {
					try {
						Object.defineProperty(owner, this.uniqueTag, {
							value: this.keyOffset++
						});
					} catch (e) {
						owner[this.uniqueTag] = this.keyOffset++;
					}
				} else {
					return undefined;
				}
			}
			return owner[this.uniqueTag];
		};
		this.get = function (owner, key) {
			if (owner != document && !BX$2.type.isElementNode(owner) || typeof key == 'undefined') {
				return undefined;
			}
			owner = this.resolve(owner, false);
			if (typeof owner == 'undefined' || typeof this.data[owner] == 'undefined') {
				return undefined;
			}
			return this.data[owner][key];
		};
		this.set = function (owner, key, value) {
			if (owner != document && !BX$2.type.isElementNode(owner) || typeof value == 'undefined') {
				return;
			}
			const o = this.resolve(owner, true);
			if (typeof this.data[o] == 'undefined') {
				this.data[o] = {};
			}
			this.data[o][key] = value;
		};
	}
	const dataStorage = new DataStorage();
	function data(node, key, value) {
		if (typeof node == 'undefined') {
			return undefined;
		}
		if (typeof key == 'undefined') {
			return undefined;
		}
		if (typeof value != 'undefined') {
			dataStorage.set(node, key, value);
		} else {
			let stored;
			if ((stored = dataStorage.get(node, key)) != undefined) {
				return stored;
			}
			if ('getAttribute' in node) {
				stored = node.getAttribute(`data-${key.toString()}`);
				if (stored === null) {
					return undefined;
				}
				return stored;
			}
			return undefined;
		}
		return undefined;
	}

	const deniedEvents = [];
	function getEventButton(e) {
		e = e || window.event;
		let flags = 0;
		if (typeof e.which != 'undefined') {
			switch (e.which) {
				case 1:
					flags |= BX$2.MSLEFT;
					break;
				case 2:
					flags |= BX$2.MSMIDDLE;
					break;
				case 3:
					flags |= BX$2.MSRIGHT;
					break;
			}
		} else if (typeof e.button != 'undefined') {
			flags = window.event.button;
		}
		return flags || BX$2.MSLEFT;
	}
	let captured_events = null;
	let _bind = null;
	function CaptureEvents(el_c, evname_c) {
		if (_bind) {
			return;
		}
		_bind = BX$2.bind;
		captured_events = [];
		BX$2.bind = function (el, evname, func) {
			if (el === el_c && evname === evname_c) {
				captured_events.push(func);
			}
			_bind.apply(this, arguments);
		};
	}
	function CaptureEventsGet() {
		if (_bind) {
			BX$2.bind = _bind;
			const captured = captured_events;
			_bind = null;
			captured_events = null;
			return captured;
		}
		return null;
	}
	function fireEvent(ob, ev) {
		let result = false;
		let e = null;
		if (BX$2.type.isDomNode(ob)) {
			switch (eventTypes[ev]) {
				case 'MouseEvent':
					e = document.createEvent('MouseEvent');
					try {
						e.initMouseEvent(ev, true, true, top, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, null);
					} catch (initException) {
						e.initMouseEvent(ev, true, true, window, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, null);
					}
					break;
				default:
					e = document.createEvent('Event');
					e.initEvent(ev, true, true);
			}
			result = ob.dispatchEvent(e);
		}
		return result;
	}
	function getWheelData(e) {
		e = e || window.event;
		e.wheelData = e.detail ? e.detail * -1 : e.wheelDelta / 40;
		return e.wheelData;
	}
	function False() {
		return false;
	}
	function DoNothing() {}
	function denyEvent(el, ev) {
		deniedEvents.push([el, ev, el[`on${ev}`]]);
		el[`on${ev}`] = DoNothing;
	}
	function allowEvent(el, ev) {
		for (let i = 0, len = deniedEvents.length; i < len; i++) {
			if (deniedEvents[i][0] == el && deniedEvents[i][1] == ev) {
				el[`on${ev}`] = deniedEvents[i][2];
				util.deleteFromArray(deniedEvents, i);
				return;
			}
		}
	}
	function fixEventPageXY(event) {
		BX$2.fixEventPageX(event);
		BX$2.fixEventPageY(event);
		return event;
	}
	function fixEventPageX(event) {
		if (event.pageX == null && event.clientX != null) {
			event.pageX = event.clientX + (document.documentElement && document.documentElement.scrollLeft || document.body && document.body.scrollLeft || 0) - (document.documentElement.clientLeft || 0);
		}
		return event;
	}
	function fixEventPageY(event) {
		if (event.pageY == null && event.clientY != null) {
			event.pageY = event.clientY + (document.documentElement && document.documentElement.scrollTop || document.body && document.body.scrollTop || 0) - (document.documentElement.clientTop || 0);
		}
		return event;
	}
	function PreventDefault(e) {
		if (!e) {
			e = window.event;
		}
		if (e.stopPropagation) {
			e.preventDefault();
			e.stopPropagation();
		} else {
			e.cancelBubble = true;
			e.returnValue = false;
		}
		return false;
	}
	function eventReturnFalse(e) {
		e = e || window.event;
		if (e && e.preventDefault) {
			e.preventDefault();
		} else {
			e.returnValue = false;
		}
		return false;
	}
	function eventCancelBubble(e) {
		e = e || window.event;
		if (e && e.stopPropagation) {
			e.stopPropagation();
		} else {
			e.cancelBubble = true;
		}
	}
	function bindDebouncedChange(node, fn, fnInstant, timeout, ctx) {
		ctx = ctx || window;
		timeout = timeout || 300;
		const dataTag = 'bx-dc-previous-value';
		data(node, dataTag, node.value);
		const act = function (handler, val) {
			const pVal = data(node, dataTag);
			if (typeof pVal == 'undefined' || pVal != val) {
				if (typeof ctx != 'object') {
					handler(val);
				} else {
					handler.apply(ctx, [val]);
				}
			}
		};
		const actD = BX$2.debounce(function () {
			const val = node.value;
			act(fn, val);
			data(node, dataTag, val);
		}, timeout);
		BX$2.bind(node, 'keyup', actD);
		BX$2.bind(node, 'change', actD);
		BX$2.bind(node, 'input', actD);
		if (BX$2.type.isFunction(fnInstant)) {
			const actI = function () {
				act(fnInstant, node.value);
			};
			BX$2.bind(node, 'keyup', actI);
			BX$2.bind(node, 'change', actI);
			BX$2.bind(node, 'input', actI);
		}
	}
	function getEventTarget(e) {
		if (e.target) {
			return e.target;
		}
		if (e.srcElement) {
			return e.srcElement;
		}
		return null;
	}

	let cssList = [];
	let cssInit = false;
	let jsList = [];
	let jsInit = false;
	const LOADING = 3;
	const LOADED = 4;
	const FAILED = 5;
	const assets = {};
	const loadingAssetCallbacks = {};
	const readBlocks = new WeakSet();
	let documentRead = false;
	function setJSList(scripts) {
		if (BX$2.type.isArray(scripts)) {
			scripts = scripts.map(function (script) {
				return normalizeUrl(script);
			});
			jsList = jsList.concat(scripts);
		}
	}
	function getJSList() {
		readListsFromDocument();
		initJsList();
		return jsList;
	}
	function setCSSList(cssFiles) {
		if (BX$2.type.isArray(cssFiles)) {
			cssFiles = cssFiles.map(function (cssFile) {
				return normalizeUrl(cssFile);
			});
			cssList = cssList.concat(cssFiles);
		}
	}
	function getCSSList() {
		readListsFromDocument();
		initCssList();
		return cssList;
	}
	function getJSPath(js) {
		return js.replace(/^(http[s]*:)*\/\/[^/]+/i, '');
	}
	function getCSSPath(css) {
		return css.replace(/^(http[s]*:)*\/\/[^/]+/i, '');
	}
	function getCDNPath(path) {
		return path;
	}
	function loadScript$1(script, callback, doc) {
		if (BX$2.type.isString(script)) {
			script = [script];
		}
		return BX$2.load(script, callback, doc);
	}
	function loadCSS(css, doc, win) {
		if (BX$2.type.isString(css)) {
			css = [css];
		}
		if (BX$2.type.isArray(css)) {
			css = css.map(function (url) {
				return {
					url,
					ext: 'css'
				};
			});
			BX$2.load(css, null, doc);
		}
	}
	function load(items, callback, doc, reject) {
		if (!BX$2.isReady) {
			const _args = arguments;
			BX$2.ready(function () {
				BX$2.load.apply(this, _args);
			});
			return null;
		}
		doc = doc || document;
		callback = BX$2.Type.isFunction(callback) ? callback : () => {};
		return loadAsync(items, callback, doc, reject);
	}
	function loadAsync(items, callback, doc, reject) {
		if (!BX$2.type.isArray(items)) {
			callback();
			return;
		}
		function onLoad(failedAsset) {
			if (failedAsset) {
				delete assetMap[failedAsset.name];
			}
			const nextAsset = queue.shift();
			if (nextAsset) {
				loadSingleAsset(nextAsset, onLoad, doc, reject);
			} else if (allLoaded()) {
				callback();
			}
		}
		function allLoaded() {
			for (const name in assetMap) {
				if (assetMap[name].state !== LOADED) {
					return false;
				}
			}
			return true;
		}
		const queue = [];
		const assetMap = {};
		items.forEach(item => {
			const asset = getAsset(item);
			if (asset && asset.state !== LOADED && !queue.includes(asset)) {
				queue.push(asset);
				assetMap[asset.name] = asset;
			}
		});
		if (queue.length > 0) {
			const maxParallelLoads = 6;
			const parallelLoads = Math.min(queue.length, maxParallelLoads);
			const firstPackage = queue.splice(0, parallelLoads);
			firstPackage.forEach(asset => {
				loadSingleAsset(asset, onLoad, doc, reject);
			});
		} else {
			callback();
		}
	}
	function loadSingleAsset(asset, callback, doc, reject) {
		callback = callback || DoNothing;
		if (asset.state === LOADED) {
			callback();
			return;
		}
		if (asset.state === FAILED) {
			if (BX$2.Type.isFunction(reject)) {
				reject();
			} else {
				callback(asset);
			}
			return;
		}
		if (asset.state === LOADING) {
			if (!BX$2.Type.isArray(loadingAssetCallbacks[asset.name])) {
				loadingAssetCallbacks[asset.name] = [];
			}
			loadingAssetCallbacks[asset.name].push({
				callback,
				reject
			});
			return;
		}
		asset.state = LOADING;
		const onReject = () => {
			const waiters = loadingAssetCallbacks[asset.name] || [];
			asset.state = FAILED;
			delete assets[asset.name];
			delete loadingAssetCallbacks[asset.name];
			reject();
			for (const waiter of waiters) {
				if (!BX$2.Type.isFunction(waiter.reject)) {
					waiter.callback(asset);
				} else {
					waiter.reject();
				}
			}
		};
		loadAsset(asset, function () {
			asset.state = LOADED;
			callback();
			if (BX$2.Type.isArrayFilled(loadingAssetCallbacks[asset.name])) {
				for (const waiter of loadingAssetCallbacks[asset.name]) {
					waiter.callback();
				}
			}
			delete loadingAssetCallbacks[asset.name];
		}, doc, BX$2.Type.isFunction(reject) ? onReject : null);
	}
	function loadAsset(asset, callback, doc, reject) {
		callback = callback || DoNothing;
		function error(event) {
			window.clearTimeout(asset.errorTimeout);
			window.clearTimeout(asset.cssTimeout);
			ele.onload = ele.onerror = null;
			if (BX$2.Type.isFunction(reject)) {
				reject();
			} else {
				callback();
			}
		}
		function process(event) {
			if (ext === 'css') {
				cssList.push(normalizeMinUrl(normalizeUrl(asset.url)));
			} else {
				jsList.push(normalizeMinUrl(normalizeUrl(asset.url)));
			}
			event = event || window.event;
			if (event.type === 'load') {
				window.clearTimeout(asset.errorTimeout);
				window.clearTimeout(asset.cssTimeout);
				ele.onload = ele.onerror = null;
				callback();
			}
		}
		function pollStyleSheet() {
			if (asset.state !== LOADED && asset.cssRetries <= 20) {
				for (let i = 0, l = doc.styleSheets.length; i < l; i++) {
					if (doc.styleSheets[i].href === ele.href) {
						process({
							type: 'load'
						});
						return;
					}
				}
				asset.cssRetries++;
				asset.cssTimeout = window.setTimeout(pollStyleSheet, 250);
			}
		}
		let ele = null;
		const ext = BX$2.type.isNotEmptyString(asset.ext) ? asset.ext : util.getExtension(asset.url);
		if (ext === 'css') {
			ele = doc.createElement('link');
			ele.type = `text/${asset.type || 'css'}`;
			ele.rel = 'stylesheet';
			ele.href = asset.url;
			asset.cssRetries = 0;
			asset.cssTimeout = window.setTimeout(pollStyleSheet, 500);
		} else {
			ele = doc.createElement('script');
			ele.type = `text/${asset.type || 'javascript'}`;
			ele.src = asset.url;
		}
		ele.onload = process;
		ele.onerror = error;
		ele.async = asset.async === true;
		ele.defer = false;
		asset.errorTimeout = window.setTimeout(function () {
			error();
		}, 7000);
		let templateLink = null;
		const head = doc.head || doc.getElementsByTagName('head')[0];
		if (ext === 'css' && (templateLink = getTemplateLink(head)) !== null) {
			templateLink.parentNode.insertBefore(ele, templateLink);
		} else {
			head.insertBefore(ele, head.lastChild);
		}
	}
	function getAsset(item) {
		let asset = {};
		if (typeof item === 'object') {
			asset = item;
			asset.name = asset.name ? asset.name : util.hashCode(item.url);
			if (asset.state === FAILED) {
				delete asset.state;
			}
		} else {
			asset = {
				name: util.hashCode(item),
				url: item
			};
		}
		const ext = BX$2.type.isNotEmptyString(asset.ext) ? asset.ext : util.getExtension(asset.url);
		if (ext === 'css' && isCssLoaded(asset.url) || isScriptLoaded(asset.url)) {
			asset.state = LOADED;
		}
		const existing = assets[asset.name];
		if (existing && existing.url === asset.url) {
			return existing;
		}
		assets[asset.name] = asset;
		return asset;
	}
	function normalizeUrl(url) {
		if (!BX$2.type.isNotEmptyString(url)) {
			return '';
		}
		url = BX$2.getJSPath(url);
		url = url.replace(/\?[0-9]*$/, '');
		return url;
	}
	function normalizeMinUrl(url) {
		if (!BX$2.type.isNotEmptyString(url)) {
			return '';
		}
		const minPos = url.indexOf('.min');
		return minPos >= 0 ? url.substr(0, minPos) + url.substr(minPos + 4) : url;
	}
	function isCssLoaded(fileSrc) {
		readListsFromDocument();
		initCssList();
		fileSrc = normalizeUrl(fileSrc);
		const fileSrcMin = normalizeMinUrl(fileSrc);
		return fileSrc !== fileSrcMin && util.in_array(fileSrcMin, cssList) || util.in_array(fileSrc, cssList);
	}
	function initCssList() {
		if (!cssInit) {
			const linksCol = document.getElementsByTagName('link');
			if (!!linksCol && linksCol.length > 0) {
				for (let i = 0; i < linksCol.length; i++) {
					let href = linksCol[i].getAttribute('href');
					if (BX$2.type.isNotEmptyString(href)) {
						href = normalizeMinUrl(normalizeUrl(href));
						cssList.push(href);
					}
				}
			}
			cssInit = true;
		}
	}
	function getTemplateLink(head) {
		const findLink = function (tag) {
			const links = head.getElementsByTagName(tag);
			for (let i = 0, length = links.length; i < length; i++) {
				const templateStyle = links[i].getAttribute('data-template-style');
				if (BX$2.type.isNotEmptyString(templateStyle) && templateStyle == 'true') {
					return links[i];
				}
			}
			return null;
		};
		let link = findLink('link');
		if (link === null) {
			link = findLink('style');
		}
		return link;
	}
	function isScriptLoaded(fileSrc) {
		readListsFromDocument();
		initJsList();
		fileSrc = normalizeUrl(fileSrc);
		const fileSrcMin = normalizeMinUrl(fileSrc);
		return fileSrc !== fileSrcMin && util.in_array(fileSrcMin, jsList) || util.in_array(fileSrc, jsList);
	}
	function initJsList() {
		if (!jsInit) {
			const scriptCol = document.getElementsByTagName('script');
			if (!!scriptCol && scriptCol.length > 0) {
				for (let i = 0; i < scriptCol.length; i++) {
					let src = scriptCol[i].getAttribute('src');
					if (BX$2.type.isNotEmptyString(src)) {
						src = normalizeMinUrl(normalizeUrl(src));
						jsList.push(src);
					}
				}
			}
			jsInit = true;
		}
	}
	function readListsFromDocument() {
		if (documentRead) {
			return;
		}
		documentRead = document.readyState !== 'loading';
		document.querySelectorAll(`script[type="${LOADED_ASSETS_TYPE}"]`).forEach(block => {
			if (readBlocks.has(block)) {
				return;
			}
			const lists = parseLoadedAssets(block.textContent ?? '');
			if (lists === null && !documentRead) {
				return;
			}
			readBlocks.add(block);
			if (lists !== null && lists.js.length > 0) {
				setJSList([...lists.js]);
			}
			if (lists !== null && lists.css.length > 0) {
				setCSSList([...lists.css]);
			}
		});
	}
	if (typeof document !== 'undefined' && document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', () => readListsFromDocument(), {
			once: true
		});
	}
	function reloadInternal(back_url, bAddClearCache) {
		if (back_url === true) {
			bAddClearCache = true;
			back_url = null;
		}
		const topWindow = function () {
			if (BX$2.PageObject && BX$2.PageObject.getRootWindow) {
				return BX$2.PageObject.getRootWindow();
			}
			return window.top;
		}();
		let new_href = back_url || topWindow.location.href;
		const hashpos = new_href.indexOf('#');
		let hash = '';
		if (hashpos != -1) {
			hash = new_href.substr(hashpos);
			new_href = new_href.substr(0, hashpos);
		}
		if (bAddClearCache && new_href.indexOf('clear_cache=Y') < 0) {
			new_href += (new_href.indexOf('?') == -1 ? '?' : '&') + 'clear_cache=Y';
		}
		if (hash) {
			if (bAddClearCache && (hash.substr(0, 5) == 'view/' || hash.substr(0, 6) == '#view/') && hash.indexOf('clear_cache%3DY') < 0) {
				hash += (hash.indexOf('%3F') == -1 ? '%3F' : '%26') + 'clear_cache%3DY';
			}
			new_href = new_href.replace(/([?&])_r=\d*/, '');
			new_href += `${(new_href.indexOf('?') == -1 ? '?' : '&') + '_r='}${Math.round(Math.random() * 10000)}${hash}`;
		}
		topWindow.location.href = new_href;
	}
	function reload(back_url, bAddClearCache) {
		reloadInternal(back_url, bAddClearCache);
	}
	function clearCache() {
		BX$2.showWait();
		BX$2.reload(true);
	}

	function registerAssetsAsLoaded(js, css) {
		if (Type.isArrayFilled(js)) {
			setJSList(js);
		}
		if (Type.isArrayFilled(css)) {
			setCSSList(css);
		}
	}
	function loadAll(items) {
		const itemsList = Type.isArray(items) ? items : [items];
		if (itemsList.length === 0) {
			return Promise.resolve();
		}
		return new Promise((resolve, reject) => {
			load(itemsList, resolve, document, reject);
		});
	}

	function isNotEmptyObject(value) {
		return Type.isPlainObject(value) && Object.keys(value).length > 0;
	}
	function hasSettings(settings) {
		return Type.isArrayFilled(settings) || isNotEmptyObject(settings);
	}
	function appendSettingsTag(entry) {
		const script = document.createElement('script');
		script.type = 'extension/settings';
		script.dataset.extension = entry.extension;
		script.textContent = JSON.stringify(entry.settings).replaceAll('<', '\\u003C');
		document.head.append(script);
	}
	function collect(entries, field) {
		return entries.flatMap(entry => entry[field] ?? []);
	}
	function collectCoreIncludes(entries, field) {
		return entries.flatMap(entry => entry.coreIncludes?.[field] ?? []);
	}
	function findNamespace(entries, name) {
		const entry = entries.find(item => item.extension === name);
		return entry ? entry.namespace : null;
	}
	async function applyExtensions(entries, queue, loader = loadAll, retry = tryLoad) {
		entries.forEach(entry => {
			if (isNotEmptyObject(entry.messages)) {
				Loc.setMessage(entry.messages);
			}
			if (hasSettings(entry.settings)) {
				appendSettingsTag(entry);
			}
		});
		const js = collect(entries, 'js');
		const css = collect(entries, 'css');
		const coreIncludesJs = collectCoreIncludes(entries, 'js');
		const coreIncludesCss = collectCoreIncludes(entries, 'css');
		const loadableExtensions = [...queue.keys()];
		try {
			await Promise.all([retry(loadableExtensions, () => loader(js)), retry(loadableExtensions, () => loader(css))]);
		} catch (error) {
			queue.forEach(item => item.reject(error));
			return;
		}
		registerAssetsAsLoaded(coreIncludesJs, coreIncludesCss);
		registerInActiveRuntime(Object.fromEntries(entries.map(entry => [entry.extension, entry.namespace ?? 'window'])));
		queue.forEach((item, name) => {
			item.resolve(findNamespace(entries, name) ?? 'window');
		});
	}
	async function processExtensions(queue, transport = loadAssets, retry = tryLoad) {
		const loadableExtensions = [...queue.keys()];
		registerFromDocument();
		const coreLoaded = isCoreRegistered();
		const loadedExtension = getRegisteredNames();
		let entries = [];
		try {
			entries = (await retry(loadableExtensions, () => transport({
				extension: loadableExtensions,
				coreLoaded,
				loadedExtension
			}))) ?? [];
		} catch (error) {
			queue.forEach(item => item.reject(error));
			return;
		}
		try {
			await applyExtensions(entries, queue, loadAll, retry);
		} catch (error) {
			queue.forEach(item => item.reject(error));
		}
	}

	const queue = new Map();
	let timerId = null;
	async function loadExtension(...name) {
		if (Type.isNumber(timerId)) {
			clearTimeout(timerId);
		}
		registerFromDocument();
		const requestedNames = name.flat();
		const extensionsToLoad = requestedNames.filter(extensionName => {
			return !extensionsStorage.has(extensionName);
		});
		extensionsToLoad.forEach(extensionName => {
			let resolve = null;
			let rejectPromise = null;
			const promise = new Promise((sourceResolve, sourceReject) => {
				resolve = sourceResolve;
				rejectPromise = sourceReject;
			});
			const reject = error => {
				if (extensionsStorage.get(extensionName) === promise) {
					extensionsStorage.delete(extensionName);
				}
				rejectPromise(error);
			};
			const loadableExtensionEntry = {
				promise,
				resolve,
				reject
			};
			extensionsStorage.set(extensionName, loadableExtensionEntry.promise);
			queue.set(extensionName, loadableExtensionEntry);
		});
		timerId = setTimeout(() => {
			if (queue.size > 0) {
				void processExtensions(new Map(queue.entries()));
				queue.clear();
			}
		});
		const namespaces = await Promise.all(requestedNames.map(extensionName => {
			return extensionsStorage.get(extensionName);
		}));
		return namespaces.reduce((acc, namespace) => {
			return {
				...acc,
				...Reflection.getClass(namespace)
			};
		}, {});
	}

	const cloneableTags = new Set(['[object Object]', '[object Array]', '[object RegExp]', '[object Arguments]', '[object Date]', '[object Error]', '[object Map]', '[object Set]', '[object ArrayBuffer]', '[object DataView]', '[object Float32Array]', '[object Float64Array]', '[object Int8Array]', '[object Int16Array]', '[object Int32Array]', '[object Uint8Array]', '[object Uint16Array]', '[object Uint32Array]', '[object Uint8ClampedArray]']);
	function isCloneable(value) {
		const isCloneableValue = Type.isObjectLike(value) && cloneableTags.has(getTag(value));
		return isCloneableValue || Type.isDomNode(value);
	}
	function internalClone(value, map) {
		if (map.has(value)) {
			return map.get(value);
		}
		if (isCloneable(value)) {
			if (Type.isArray(value)) {
				return cloneArray(value, map);
			}
			if (Type.isDomNode(value)) {
				return value.cloneNode(true);
			}
			if (Type.isMap(value)) {
				return cloneMap(value, map);
			}
			if (Type.isSet(value)) {
				return cloneSet(value, map);
			}
			if (Type.isDate(value)) {
				return new Date(value);
			}
			if (Type.isRegExp(value)) {
				return cloneRegExp(value);
			}
			const proto = Object.getPrototypeOf(value);
			const result = Object.assign(Object.create(proto), value);
			map.set(value, result);
			Object.keys(value).forEach(key => {
				result[key] = internalClone(value[key], map);
			});
			return result;
		}
		return value;
	}
	function cloneArray(value, map) {
		const cloned = [...value];
		map.set(value, cloned);
		value.forEach((item, index) => {
			cloned[index] = internalClone(item, map);
		});
		return map.get(value);
	}
	function cloneMap(value, map) {
		const result = new Map();
		map.set(value, result);
		value.forEach((item, key) => {
			result.set(internalClone(key, map), internalClone(item, map));
		});
		return result;
	}
	function cloneSet(value, map) {
		const result = new Set();
		map.set(value, result);
		value.forEach(item => {
			result.add(internalClone(item, map));
		});
		return result;
	}
	function cloneRegExp(value) {
		const regExpFlags = /\w*$/;
		const flags = regExpFlags.exec(value);
		let result = new RegExp(value.source);
		if (flags && Type.isArray(flags)) {
			result = new RegExp(value.source, flags[0]);
		}
		result.lastIndex = value.lastIndex;
		return result;
	}
	function clone$1(value) {
		return internalClone(value, new WeakMap());
	}

	function isMergeableKey(key) {
		return key !== '__proto__';
	}

	function merge$1(current, target) {
		return Object.entries(target).reduce((acc, [key, value]) => {
			if (!isMergeableKey(key)) {
				return acc;
			}
			if (!Type.isDomNode(acc[key]) && Type.isObjectLike(acc[key]) && Type.isObjectLike(value)) {
				acc[key] = merge$1(acc[key], value);
				return acc;
			}
			acc[key] = value;
			return acc;
		}, current);
	}

	function createComparator(fields, orders = []) {
		return (a, b) => {
			const field = fields[0];
			const order = orders[0] || 'asc';
			if (Type.isUndefined(field)) {
				return 0;
			}
			let valueA = a[field];
			let valueB = b[field];
			if (Type.isString(valueA) && Type.isString(valueB)) {
				valueA = valueA.toLowerCase();
				valueB = valueB.toLowerCase();
			}
			if (valueA < valueB) {
				return order === 'asc' ? -1 : 1;
			}
			if (valueA > valueB) {
				return order === 'asc' ? 1 : -1;
			}
			return createComparator(fields.slice(1), orders.slice(1))(a, b);
		};
	}

	class Runtime {
		static debug = debug$1;
		static extractAssets = extractAssets;
		static loadExtension = loadExtension;
		static registerExtension = registerExtension;
		static clone = clone$1;
		static debounce(func, wait = 0, context = null) {
			let timeoutId = null;
			return function debounced(...args) {
				if (Type.isNumber(timeoutId)) {
					clearTimeout(timeoutId);
				}
				timeoutId = setTimeout(() => {
					func.apply(context || this, args);
				}, wait);
			};
		}
		static throttle(func, wait = 0, context = null) {
			let timer = null;
			let invoke = false;
			return function wrapper(...args) {
				invoke = true;
				if (!timer) {
					const q = function q() {
						if (invoke) {
							func.apply(context || this, args);
							invoke = false;
							timer = setTimeout(q, wait);
						} else {
							timer = null;
						}
					};
					q();
				}
			};
		}
		static html(node, html, params = {}) {
			if (Type.isNil(html) && Type.isDomNode(node)) {
				return node.innerHTML;
			}
			const assets = extractAssets(html);
			applyMessages(assets.messages);
			const externalCss = assets.styles.filter(item => appliesToScreen(item)).map(item => ({
				url: item.href,
				ext: 'css'
			}));
			const externalJs = assets.scripts.filter(item => !item.isInternal).map(item => item.src);
			const inlineJs = assets.scripts.filter(item => item.isInternal).map(item => item.text);
			if (Type.isDomNode(node) && (params.htmlFirst || externalJs.length === 0 && externalCss.length === 0)) {
				if (params.useAdjacentHTML) {
					node.insertAdjacentHTML('beforeend', assets.html);
				} else {
					node.innerHTML = assets.html;
				}
			}
			return Promise.all([loadAll(externalJs), loadAll(externalCss)]).then(() => {
				if (Type.isDomNode(node) && (externalJs.length > 0 || externalCss.length > 0)) {
					if (params.useAdjacentHTML) {
						node.insertAdjacentHTML('beforeend', assets.html);
					} else {
						node.innerHTML = assets.html;
					}
				}
				registerInActiveRuntime(assets.registrations);
				applyLoadedAssets(assets.loadedAssets);
				inlineJs.forEach(script => evalGlobal(script));
				if (Type.isFunction(params.callback)) {
					params.callback();
				}
			});
		}
		static merge(...targets) {
			if (Type.isArray(targets[0])) {
				targets.unshift([]);
			} else if (Type.isObject(targets[0])) {
				targets.unshift({});
			}
			return targets.reduce((acc, item) => {
				return merge$1(acc, item);
			}, targets[0]);
		}
		static orderBy(collection, fields = [], orders = []) {
			const comparator = createComparator(fields, orders);
			return Object.values(collection).sort(comparator);
		}
		static destroy(target, errorMessage = 'Object is destroyed') {
			if (Type.isObject(target)) {
				const onPropertyAccess = () => {
					throw new Error(errorMessage);
				};
				const ownProperties = Object.keys(target);
				const prototypeProperties = (() => {
					const targetPrototype = Object.getPrototypeOf(target);
					if (Type.isObject(targetPrototype)) {
						return Object.getOwnPropertyNames(targetPrototype);
					}
					return [];
				})();
				const uniquePropertiesList = [...new Set([...ownProperties, ...prototypeProperties])];
				uniquePropertiesList.filter(name => {
					const descriptor = Object.getOwnPropertyDescriptor(target, name);
					return !/__(.+)__/.test(name) && (!Type.isObject(descriptor) || descriptor.configurable === true);
				}).forEach(name => {
					Object.defineProperty(target, name, {
						get: onPropertyAccess,
						set: onPropertyAccess,
						configurable: false
					});
				});
				Object.setPrototypeOf(target, null);
			}
		}
	}

	class EventStore {
		defaultMaxListeners;
		eventStore = new WeakMap();
		constructor(options = {}) {
			this.defaultMaxListeners = Type.isNumber(options.defaultMaxListeners) ? options.defaultMaxListeners : 10;
		}
		add(target, options = {}) {
			const record = this.getRecordScheme();
			if (Type.isNumber(options.maxListeners)) {
				record.maxListeners = options.maxListeners;
			}
			this.eventStore.set(target, record);
			return record;
		}
		get(target) {
			return this.eventStore.get(target);
		}
		getOrAdd(target, options = {}) {
			return this.get(target) || this.add(target, options);
		}
		delete(context) {
			this.eventStore.delete(context);
		}
		getRecordScheme() {
			return {
				eventsMap: new Map(),
				onceMap: new Map(),
				maxListeners: this.getDefaultMaxListeners(),
				eventsMaxListeners: new Map()
			};
		}
		getDefaultMaxListeners() {
			return this.defaultMaxListeners;
		}
	}

	class WarningStore {
		warnings = new Map();
		printDelayed;
		constructor() {
			this.printDelayed = Runtime.debounce(this.print.bind(this), 500);
		}
		add(target, eventName, listeners) {
			let contextWarnings = this.warnings.get(target);
			if (!contextWarnings) {
				contextWarnings = Object.create(null);
				this.warnings.set(target, contextWarnings);
			}
			if (!contextWarnings[eventName]) {
				contextWarnings[eventName] = {};
			}
			contextWarnings[eventName].size = listeners.size;
			if (!Type.isArray(contextWarnings[eventName].errors)) {
				contextWarnings[eventName].errors = [];
			}
			contextWarnings[eventName].errors.push(new Error('EventEmitter warning'));
		}
		print() {
			this.warnings.forEach(warnings => {
				for (const eventName of Object.keys(warnings)) {
					console.groupCollapsed('Possible BX.Event.EventEmitter memory leak detected. ' + `${warnings[eventName].size} "${eventName}" listeners added. ` + 'Use emitter.setMaxListeners() to increase limit.');
					console.dir(warnings[eventName].errors);
					console.groupEnd();
				}
			});
			this.clear();
		}
		clear() {
			this.warnings.clear();
		}
	}

	const eventStore = new EventStore({
		defaultMaxListeners: 10
	});
	const warningStore = new WarningStore();
	const aliasStore = new Map();
	const globalTarget = {
		GLOBAL_TARGET: 'GLOBAL_TARGET'
	};
	eventStore.add(globalTarget, {
		maxListeners: 25
	});
	const isEmitterProperty = Symbol.for('BX.Event.EventEmitter.isEmitter');
	const namespaceProperty = Symbol('namespaceProperty');
	const targetProperty = Symbol('targetProperty');
	let EventEmitter = function () {
		function EventEmitter(...args) {
			babelHelpers.classCallCheck(this, EventEmitter);
			this[targetProperty] = null;
			this[namespaceProperty] = null;
			this[isEmitterProperty] = true;
			let target = this;
			if (Object.getPrototypeOf(this) === EventEmitter.prototype && args.length > 0) {
				if (!Type.isObject(args[0])) {
					throw new TypeError('The "target" argument must be an object.');
				}
				target = args[0];
				this.setEventNamespace(args[1]);
			}
			this[targetProperty] = target;
		}
		return babelHelpers.createClass(EventEmitter, [{
			key: "setEventNamespace",
			value: function setEventNamespace(namespace) {
				if (Type.isStringFilled(namespace)) {
					this[namespaceProperty] = namespace;
				}
			}
		}, {
			key: "getEventNamespace",
			value: function getEventNamespace() {
				return this[namespaceProperty];
			}
		}, {
			key: "subscribe",
			value:
			function subscribe(eventName, listener) {
				EventEmitter.subscribe(this, eventName, listener);
				return this;
			}
		}, {
			key: "subscribeFromOptions",
			value: function subscribeFromOptions(options, aliases, compatMode) {
				if (Type.isArrayFilled(options)) {
					options.forEach(events => {
						this.subscribeFromOptions(events, aliases, compatMode);
					});
					return;
				}
				if (!Type.isPlainObject(options)) {
					return;
				}
				const normalizedAliases = Type.isPlainObject(aliases) ? EventEmitter.normalizeAliases(aliases) : {};
				const optionsRecord = options;
				Object.keys(optionsRecord).forEach(eventName => {
					const listener = EventEmitter.normalizeListener(optionsRecord[eventName]);
					eventName = EventEmitter.normalizeEventName(eventName);
					if (normalizedAliases[eventName]) {
						const {
							eventName: actualName
						} = normalizedAliases[eventName];
						EventEmitter.subscribe(this, actualName, listener, {
							compatMode: compatMode !== false
						});
					} else {
						EventEmitter.subscribe(this, eventName, listener, {
							compatMode: compatMode === true
						});
					}
				});
			}
		}, {
			key: "subscribeOnce",
			value:
			function subscribeOnce(eventName, listener) {
				EventEmitter.subscribeOnce(this, eventName, listener);
				return this;
			}
		}, {
			key: "unsubscribe",
			value:
			function unsubscribe(eventName, listener) {
				EventEmitter.unsubscribe(this, eventName, listener);
				return this;
			}
		}, {
			key: "unsubscribeAll",
			value:
			function unsubscribeAll(eventName) {
				EventEmitter.unsubscribeAll(this, eventName);
			}
		}, {
			key: "emit",
			value:
			function emit(eventName, event) {
				if (this.getEventNamespace() === null) {
					console.warn('The instance of BX.Event.EventEmitter is supposed to have an event namespace. ' + 'Use emitter.setEventNamespace() to make events more unique.');
				}
				EventEmitter.emit(this, eventName, event);
				return this;
			}
		}, {
			key: "emitAsync",
			value:
			function emitAsync(eventName, event) {
				if (this.getEventNamespace() === null) {
					console.warn('The instance of BX.Event.EventEmitter is supposed to have an event namespace. ' + 'Use emitter.setEventNamespace() to make events more unique.');
				}
				return EventEmitter.emitAsync(this, eventName, event);
			}
		}, {
			key: "setMaxListeners",
			value:
			function setMaxListeners(...args) {
				EventEmitter.setMaxListeners(this, ...args);
				return this;
			}
		}, {
			key: "getMaxListeners",
			value:
			function getMaxListeners(eventName) {
				return EventEmitter.getMaxListeners(this, eventName);
			}
		}, {
			key: "incrementMaxListeners",
			value:
			function incrementMaxListeners(...args) {
				return EventEmitter.incrementMaxListeners(this, ...args);
			}
		}, {
			key: "decrementMaxListeners",
			value:
			function decrementMaxListeners(...args) {
				return EventEmitter.decrementMaxListeners(this, ...args);
			}
		}, {
			key: "getListeners",
			value:
			function getListeners(eventName) {
				return EventEmitter.getListeners(this, eventName);
			}
		}, {
			key: "getFullEventName",
			value: function getFullEventName(eventName) {
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				return EventEmitter.makeFullEventName(this.getEventNamespace(), eventName);
			}
		}], [{
			key: "makeObservable",
			value: function makeObservable(target, namespace) {
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				if (!Type.isStringFilled(namespace)) {
					throw new TypeError('The "namespace" must be an non-empty string.');
				}
				if (EventEmitter.isEventEmitter(target)) {
					throw new TypeError('The "target" is an event emitter already.');
				}
				const targetProto = Object.getPrototypeOf(target);
				const emitter = new EventEmitter();
				emitter.setEventNamespace(namespace);
				Object.setPrototypeOf(emitter, targetProto);
				Object.setPrototypeOf(target, emitter);
				Object.getOwnPropertyNames(EventEmitter.prototype).forEach(method => {
					if (['constructor'].includes(method)) {
						return;
					}
					emitter[method] = function (...args) {
						return EventEmitter.prototype[method].apply(target, args);
					};
				});
			}
		}, {
			key: "subscribe",
			value: function subscribe(target, eventName, listener, options) {
				if (Type.isString(target)) {
					options = listener;
					listener = eventName;
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				listener = this.normalizeListener(listener);
				options = Type.isPlainObject(options) ? options : {};
				const fullEventName = this.resolveEventName(eventName, target, options.useGlobalNaming === true);
				const {
					eventsMap,
					onceMap
				} = eventStore.getOrAdd(target);
				const onceListeners = onceMap.get(fullEventName);
				let listeners = eventsMap.get(fullEventName);
				if (listeners && listeners.has(listener) || onceListeners && onceListeners.has(listener)) {
					console.error(`You cannot subscribe the same "${fullEventName}" event listener twice.`);
				} else if (listeners) {
					listeners.set(listener, {
						listener,
						options,
						sort: this.getNextSequenceValue()
					});
				} else {
					listeners = new Map([[listener, {
						listener,
						options,
						sort: this.getNextSequenceValue()
					}]]);
					eventsMap.set(fullEventName, listeners);
				}
				const maxListeners = this.getMaxListeners(target, eventName);
				if (listeners.size > maxListeners) {
					warningStore.add(target, fullEventName, listeners);
					warningStore.printDelayed();
				}
			}
		}, {
			key: "subscribeOnce",
			value: function subscribeOnce(target, eventName, listener) {
				if (Type.isString(target)) {
					listener = eventName;
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				listener = this.normalizeListener(listener);
				const fullEventName = this.resolveEventName(eventName, target);
				const {
					eventsMap,
					onceMap
				} = eventStore.getOrAdd(target);
				const listeners = eventsMap.get(fullEventName);
				let onceListeners = onceMap.get(fullEventName);
				if (listeners && listeners.has(listener) || onceListeners && onceListeners.has(listener)) {
					console.error(`You cannot subscribe the same "${fullEventName}" event listener twice.`);
				} else {
					const once = (...args) => {
						this.unsubscribe(target, eventName, once);
						onceListeners.delete(listener);
						listener(...args);
					};
					if (onceListeners) {
						onceListeners.set(listener, once);
					} else {
						onceListeners = new Map([[listener, once]]);
						onceMap.set(fullEventName, onceListeners);
					}
					this.subscribe(target, eventName, once);
				}
			}
		}, {
			key: "unsubscribe",
			value: function unsubscribe(target, eventName, listener, options) {
				if (Type.isString(target)) {
					listener = eventName;
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				listener = this.normalizeListener(listener);
				options = Type.isPlainObject(options) ? options : {};
				const fullEventName = this.resolveEventName(eventName, target, options.useGlobalNaming === true);
				const targetInfo = eventStore.get(target);
				const listeners = targetInfo && targetInfo.eventsMap.get(fullEventName);
				const onceListeners = targetInfo && targetInfo.onceMap.get(fullEventName);
				if (listeners) {
					listeners.delete(listener);
				}
				if (onceListeners) {
					const once = onceListeners.get(listener);
					if (once) {
						onceListeners.delete(listener);
						listeners.delete(once);
					}
				}
			}
		}, {
			key: "unsubscribeAll",
			value: function unsubscribeAll(target, eventName, options) {
				if (Type.isString(target)) {
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				if (Type.isStringFilled(eventName)) {
					const targetInfo = eventStore.get(target);
					if (targetInfo) {
						options = Type.isPlainObject(options) ? options : {};
						const fullEventName = this.resolveEventName(eventName, target, options.useGlobalNaming === true);
						targetInfo.eventsMap.delete(fullEventName);
						targetInfo.onceMap.delete(fullEventName);
					}
				} else if (Type.isNil(eventName)) {
					if (target === this.GLOBAL_TARGET) {
						console.error('You cannot unsubscribe all global listeners.');
					} else {
						eventStore.delete(target);
					}
				}
			}
		}, {
			key: "emit",
			value: function emit(target, eventName, event, options) {
				if (Type.isString(target)) {
					options = event;
					event = eventName;
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				options = Type.isPlainObject(options) ? options : {};
				const fullEventName = this.resolveEventName(eventName, target, options.useGlobalNaming === true);
				const globalEvents = eventStore.get(this.GLOBAL_TARGET);
				const globalListeners = globalEvents && globalEvents.eventsMap.get(fullEventName) || new Map();
				let targetListeners = new Set();
				if (target !== this.GLOBAL_TARGET) {
					const targetEvents = eventStore.get(target);
					targetListeners = targetEvents && targetEvents.eventsMap.get(fullEventName) || new Map();
				}
				const listeners = [...globalListeners.values(), ...targetListeners.values()];
				listeners.sort((a, b) => {
					return a.sort - b.sort;
				});
				const preparedEvent = this.prepareEvent(target, fullEventName, event);
				const result = [];
				for (const {
					listener,
					options: listenerOptions
				} of listeners) {
					if (preparedEvent.isImmediatePropagationStopped()) {
						break;
					}
					if (globalListeners.has(listener) || targetListeners.has(listener)) {
						let listenerResult = null;
						if (listenerOptions.compatMode) {
							const compatData = preparedEvent.getCompatData();
							const params = compatData === null ? [preparedEvent] : options.cloneData === true ? Runtime.clone(compatData) : compatData;
							const context = Type.isUndefined(options.thisArg) ? target : options.thisArg;
							listenerResult = listener.apply(context, params);
						} else {
							listenerResult = Type.isUndefined(options.thisArg) ? listener(preparedEvent) : listener.call(options.thisArg, preparedEvent);
						}
						result.push(listenerResult);
					}
				}
				return result;
			}
		}, {
			key: "emitAsync",
			value: function emitAsync(target, eventName, event) {
				if (Type.isString(target)) {
					event = eventName;
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				return Promise.all(this.emit(target, eventName, event));
			}
		}, {
			key: "prepareEvent",
			value: function prepareEvent(target, eventName, event) {
				const preparedEvent = event instanceof BaseEvent ? event : new BaseEvent();
				if (!(event instanceof BaseEvent)) {
					preparedEvent.setData(event);
				}
				preparedEvent.setTarget(this.isEventEmitter(target) ? target[targetProperty] : target);
				preparedEvent.setType(eventName);
				return preparedEvent;
			}
		}, {
			key: "getNextSequenceValue",
			value: function getNextSequenceValue() {
				return this.sequenceValue++;
			}
		}, {
			key: "setMaxListeners",
			value: function setMaxListeners(...args) {
				let target = this.GLOBAL_TARGET;
				let eventName = null;
				let count = null;
				if (args.length === 1) {
					count = args[0];
				} else if (args.length === 2) {
					if (Type.isString(args[0])) {
						[eventName, count] = args;
					} else {
						[target, count] = args;
					}
				} else if (args.length >= 3) {
					[target, eventName, count] = args;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				if (eventName !== null && !Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				if (!Type.isNumber(count) || count < 0) {
					throw new TypeError(`The value of "count" is out of range. It must be a non-negative number. Received ${count}.`);
				}
				const targetInfo = eventStore.getOrAdd(target);
				if (Type.isStringFilled(eventName)) {
					const fullEventName = this.resolveEventName(eventName, target);
					targetInfo.eventsMaxListeners.set(fullEventName, count);
				} else {
					targetInfo.maxListeners = count;
				}
			}
		}, {
			key: "getMaxListeners",
			value: function getMaxListeners(target, eventName) {
				if (Type.isString(target)) {
					eventName = target;
					target = this.GLOBAL_TARGET;
				} else if (Type.isNil(target)) {
					target = this.GLOBAL_TARGET;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				const targetInfo = eventStore.get(target);
				if (targetInfo) {
					let maxListeners = targetInfo.maxListeners;
					if (Type.isStringFilled(eventName)) {
						const fullEventName = this.resolveEventName(eventName, target);
						maxListeners = targetInfo.eventsMaxListeners.get(fullEventName) || maxListeners;
					}
					return maxListeners;
				}
				return this.DEFAULT_MAX_LISTENERS;
			}
		}, {
			key: "addMaxListeners",
			value: function addMaxListeners(...args) {
				const [target, eventName, increment] = this.destructMaxListenersArgs(...args);
				const maxListeners = Math.max(this.getMaxListeners(target, eventName) + increment, 0);
				if (Type.isStringFilled(eventName)) {
					EventEmitter.setMaxListeners(target, eventName, maxListeners);
				} else {
					EventEmitter.setMaxListeners(target, maxListeners);
				}
				return maxListeners;
			}
		}, {
			key: "incrementMaxListeners",
			value: function incrementMaxListeners(...args) {
				const [target, eventName, increment] = this.destructMaxListenersArgs(...args);
				return this.addMaxListeners(target, eventName, Math.abs(increment));
			}
		}, {
			key: "decrementMaxListeners",
			value: function decrementMaxListeners(...args) {
				const [target, eventName, increment] = this.destructMaxListenersArgs(...args);
				return this.addMaxListeners(target, eventName, -Math.abs(increment));
			}
		}, {
			key: "destructMaxListenersArgs",
			value: function destructMaxListenersArgs(...args) {
				let eventName = null;
				let increment = 1;
				let target = this.GLOBAL_TARGET;
				if (args.length === 1) {
					if (Type.isNumber(args[0])) {
						increment = args[0];
					} else if (Type.isString(args[0])) {
						eventName = args[0];
					} else {
						target = args[0];
					}
				} else if (args.length === 2) {
					if (Type.isString(args[0])) {
						[eventName, increment] = args;
					} else if (Type.isString(args[1])) {
						[target, eventName] = args;
					} else {
						[target, increment] = args;
					}
				} else if (args.length >= 3) {
					[target, eventName, increment] = args;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				if (eventName !== null && !Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				if (!Type.isNumber(increment)) {
					throw new TypeError('The value of "increment" must be a number.');
				}
				return [target, eventName, increment];
			}
		}, {
			key: "getListeners",
			value: function getListeners(target, eventName) {
				if (Type.isString(target)) {
					eventName = target;
					target = this.GLOBAL_TARGET;
				}
				if (!Type.isObject(target)) {
					throw new TypeError('The "target" argument must be an object.');
				}
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					throw new TypeError('The "eventName" argument must be a string.');
				}
				const targetInfo = eventStore.get(target);
				if (!targetInfo) {
					return new Map();
				}
				const fullEventName = this.resolveEventName(eventName, target);
				return targetInfo.eventsMap.get(fullEventName) || new Map();
			}
		}, {
			key: "registerAliases",
			value: function registerAliases(aliases) {
				const normalizedAliases = this.normalizeAliases(aliases);
				Object.keys(normalizedAliases).forEach(alias => {
					aliasStore.set(alias, {
						eventName: normalizedAliases[alias].eventName,
						namespace: normalizedAliases[alias].namespace
					});
				});
				EventEmitter.mergeEventAliases(normalizedAliases);
			}
		}, {
			key: "normalizeAliases",
			value: function normalizeAliases(aliases) {
				if (!Type.isPlainObject(aliases)) {
					throw new TypeError('The "aliases" argument must be an object.');
				}
				const aliasesRecord = aliases;
				const result = Object.create(null);
				for (const key of Object.keys(aliasesRecord)) {
					if (!Type.isStringFilled(key)) {
						throw new TypeError('The alias must be an non-empty string.');
					}
					const options = aliasesRecord[key];
					if (!options || !Type.isStringFilled(options.eventName) || !Type.isStringFilled(options.namespace)) {
						throw new TypeError('The alias options must set the "eventName" and the "namespace".');
					}
					const normalizedAlias = this.normalizeEventName(key);
					result[normalizedAlias] = {
						eventName: options.eventName,
						namespace: options.namespace
					};
				}
				return result;
			}
		}, {
			key: "mergeEventAliases",
			value: function mergeEventAliases(aliases) {
				const globalEvents = eventStore.get(this.GLOBAL_TARGET);
				if (!globalEvents) {
					return;
				}
				Object.keys(aliases).forEach(alias => {
					const options = aliases[alias];
					alias = this.normalizeEventName(alias);
					const fullEventName = this.makeFullEventName(options.namespace, options.eventName);
					const aliasListeners = globalEvents.eventsMap.get(alias);
					if (aliasListeners) {
						const listeners = globalEvents.eventsMap.get(fullEventName) || new Map();
						globalEvents.eventsMap.set(fullEventName, new Map([...listeners, ...aliasListeners]));
						globalEvents.eventsMap.delete(alias);
					}
					const aliasOnceListeners = globalEvents.onceMap.get(alias);
					if (aliasOnceListeners) {
						const onceListeners = globalEvents.onceMap.get(fullEventName) || new Map();
						globalEvents.onceMap.set(fullEventName, new Map([...onceListeners, ...aliasOnceListeners]));
						globalEvents.onceMap.delete(alias);
					}
					const aliasMaxListeners = globalEvents.eventsMaxListeners.get(alias);
					if (aliasMaxListeners) {
						const eventMaxListeners = globalEvents.eventsMaxListeners.get(fullEventName) || 0;
						globalEvents.eventsMaxListeners.set(fullEventName, Math.max(eventMaxListeners, aliasMaxListeners));
						globalEvents.eventsMaxListeners.delete(alias);
					}
				});
			}
		}, {
			key: "isEventEmitter",
			value: function isEventEmitter(target) {
				return Type.isObject(target) && target[isEmitterProperty] === true;
			}
		}, {
			key: "normalizeEventName",
			value: function normalizeEventName(eventName) {
				if (!Type.isStringFilled(eventName)) {
					return '';
				}
				return eventName.toLowerCase();
			}
		}, {
			key: "normalizeListener",
			value: function normalizeListener(listener) {
				if (Type.isString(listener)) {
					listener = Reflection.getClass(listener);
				}
				if (!Type.isFunction(listener)) {
					throw new TypeError(`The "listener" argument must be of type Function. Received type ${typeof listener}.`);
				}
				return listener;
			}
		}, {
			key: "resolveEventName",
			value: function resolveEventName(eventName, target, useGlobalNaming = false) {
				eventName = this.normalizeEventName(eventName);
				if (!Type.isStringFilled(eventName)) {
					return '';
				}
				if (this.isEventEmitter(target) && useGlobalNaming !== true) {
					if (target.getEventNamespace() !== null && eventName.includes('.')) {
						console.warn(`Possible the wrong event name "${eventName}".`);
					}
					eventName = target.getFullEventName(eventName);
				} else if (aliasStore.has(eventName)) {
					const {
						namespace,
						eventName: actualEventName
					} = aliasStore.get(eventName);
					eventName = this.makeFullEventName(namespace, actualEventName);
				}
				return eventName;
			}
		}, {
			key: "makeFullEventName",
			value: function makeFullEventName(namespace, eventName) {
				const fullName = Type.isStringFilled(namespace) ? `${namespace}:${eventName}` : eventName;
				return Type.isStringFilled(fullName) ? fullName.toLowerCase() : '';
			}
		}]);
	}();
	babelHelpers.defineProperty(EventEmitter, "GLOBAL_TARGET", globalTarget);
	babelHelpers.defineProperty(EventEmitter, "DEFAULT_MAX_LISTENERS", eventStore.getDefaultMaxListeners());
	babelHelpers.defineProperty(EventEmitter, "sequenceValue", 1);

	let stack = [];
	exports.isReady = false;
	function ready$1(handler) {
		if (!Type.isFunction(handler)) {
			return;
		}
		if (exports.isReady) {
			handler();
		} else {
			stack.push(handler);
		}
	}
	bindOnce$1(document, 'DOMContentLoaded', () => {
		exports.isReady = true;
		stack.forEach(handler => {
			handler();
		});
		stack = [];
	});

	function getEventListeners(target, eventName) {
		const listeners = [];
		if (Type.isEventTargetLike(target)) {
			const events = registry.get(target);
			if (events[eventName]) {
				events[eventName].forEach(listener => {
					listeners.push({
						type: eventName,
						listener
					});
				});
			}
		}
		return listeners;
	}

	class Event {
		static bind = bind$1;
		static bindOnce = bindOnce$1;
		static unbind = unbind$1;
		static unbindAll = unbindAll$1;
		static ready = ready$1;
		static getEventListeners = getEventListeners;
		static EventEmitter = EventEmitter;
		static BaseEvent = BaseEvent;
	}

	function encodeAttributeValue(value) {
		if (Type.isPlainObject(value) || Type.isArray(value)) {
			return JSON.stringify(value);
		}
		return Text.encode(Text.decode(value));
	}

	function decodeAttributeValue(value) {
		if (Type.isString(value)) {
			const decodedValue = Text.decode(value);
			let result = null;
			try {
				result = JSON.parse(decodedValue);
			} catch {
				result = decodedValue;
			}
			if (result === decodedValue && /^[\d.]+\.?\d+$/.test(result)) {
				return Number(result);
			}
			if (result === 'true' || result === 'false') {
				return Boolean(result);
			}
			return result;
		}
		return value;
	}

	function getPageScroll() {
		const {
			documentElement,
			body
		} = document;
		const scrollTop = Math.max(window.pageYOffset || 0, documentElement ? documentElement.scrollTop : 0, body ? body.scrollTop : 0);
		const scrollLeft = Math.max(window.pageXOffset || 0, documentElement ? documentElement.scrollLeft : 0, body ? body.scrollLeft : 0);
		return {
			scrollTop,
			scrollLeft
		};
	}

	class Dom {
		static replace(oldElement, newElement) {
			if (Type.isDomNode(oldElement) && Type.isDomNode(newElement) && Type.isDomNode(oldElement.parentNode)) {
				oldElement.parentNode.replaceChild(newElement, oldElement);
			}
		}
		static remove(element) {
			if (Type.isDomNode(element) && Type.isDomNode(element.parentNode)) {
				element.parentNode.removeChild(element);
			}
		}
		static clean(element) {
			if (Type.isDomNode(element)) {
				while (element.firstChild) {
					element.removeChild(element.firstChild);
				}
				return;
			}
			if (Type.isString(element)) {
				Dom.clean(document.getElementById(element));
			}
		}
		static insertBefore(current, target) {
			if (Type.isDomNode(current) && Type.isDomNode(target) && Type.isDomNode(target.parentNode)) {
				target.parentNode.insertBefore(current, target);
			}
		}
		static insertAfter(current, target) {
			if (Type.isDomNode(current) && Type.isDomNode(target) && Type.isDomNode(target.parentNode)) {
				const parent = target.parentNode;
				if (Type.isDomNode(target.nextSibling)) {
					parent.insertBefore(current, target.nextSibling);
					return;
				}
				parent.appendChild(current);
			}
		}
		static append(current, target) {
			if (Type.isDomNode(current) && Type.isDomNode(target)) {
				target.appendChild(current);
			}
		}
		static prepend(current, target) {
			if (Type.isDomNode(current) && Type.isDomNode(target)) {
				if (Type.isDomNode(target.firstChild)) {
					target.insertBefore(current, target.firstChild);
					return;
				}
				Dom.append(current, target);
			}
		}
		static hasClass(element, className) {
			if (Type.isElementNode(element)) {
				if (Type.isString(className)) {
					const preparedClassName = className.trim();
					if (preparedClassName.length > 0) {
						if (preparedClassName.includes(' ')) {
							return preparedClassName.split(' ').every(name => Dom.hasClass(element, name));
						}
						return element.classList.contains(preparedClassName);
					}
				}
				if (Type.isArray(className) && className.length > 0) {
					return className.every(name => Dom.hasClass(element, name));
				}
			}
			return false;
		}
		static addClass(element, className) {
			if (Type.isElementNode(element)) {
				if (Type.isString(className)) {
					const preparedClassName = className.trim();
					if (preparedClassName.length > 0) {
						if (preparedClassName.includes(' ')) {
							Dom.addClass(element, preparedClassName.split(' '));
							return;
						}
						element.classList.add(preparedClassName);
						return;
					}
				}
				if (Type.isArray(className)) {
					className.forEach(name => Dom.addClass(element, name));
				}
			}
		}
		static removeClass(element, className) {
			if (Type.isElementNode(element)) {
				if (Type.isString(className)) {
					const preparedClassName = className.trim();
					if (preparedClassName.length > 0) {
						if (preparedClassName.includes(' ')) {
							Dom.removeClass(element, preparedClassName.split(' '));
							return;
						}
						element.classList.remove(preparedClassName);
						return;
					}
				}
				if (Type.isArray(className)) {
					className.forEach(name => Dom.removeClass(element, name));
				}
			}
		}
		static toggleClass(element, className, force) {
			if (!Type.isElementNode(element) || !Type.isStringFilled(className) && !Type.isArrayFilled(className)) {
				return;
			}
			[className].flat().flatMap(it => it?.trim?.().split(' ')).forEach(token => {
				if (Type.isStringFilled(token)) {
					element.classList.toggle(token, Type.isBoolean(force) ? force : undefined);
				}
			});
		}
		static style(element, prop, value) {
			if (Type.isElementNode(element)) {
				if (Type.isNull(prop)) {
					element.removeAttribute('style');
					return element;
				}
				if (Type.isPlainObject(prop)) {
					Object.entries(prop).forEach(([currentKey, currentValue]) => {
						Dom.style(element, currentKey, currentValue);
					});
					return element;
				}
				if (Type.isString(prop)) {
					return styleProperty(element, prop, value);
				}
			}
			return null;
		}
		static adjust(target, data = {}) {
			if (!target.nodeType) {
				return null;
			}
			let element = target;
			if (target.nodeType === Node.DOCUMENT_NODE) {
				element = target.body;
			}
			if (Type.isPlainObject(data)) {
				if (Type.isPlainObject(data.attrs)) {
					adjustAttrs(element, data.attrs);
				}
				if (Type.isPlainObject(data.style)) {
					Dom.style(element, data.style);
				}
				if (Type.isPlainObject(data.props)) {
					adjustProps(element, data.props);
				}
				if (Type.isPlainObject(data.events)) {
					adjustEvents(element, data.events);
				}
				if (Type.isPlainObject(data.dataset)) {
					adjustDataset(element, data.dataset);
				}
				adjustContent(element, data);
			}
			return element;
		}
		static create(tag, data = {}, context = document) {
			let tagName = tag;
			let options = data;
			if (Type.isObjectLike(tag)) {
				const tagOptions = tag;
				options = tagOptions;
				tagName = tagOptions.tag;
			}
			return Dom.adjust(context.createElement(tagName), options);
		}
		static show(element) {
			if (Type.isDomNode(element)) {
				element.hidden = false;
			}
		}
		static hide(element) {
			if (Type.isDomNode(element)) {
				element.hidden = true;
			}
		}
		static isShown(element) {
			return Type.isDomNode(element) && !element.hidden && element.style.getPropertyValue('display') !== 'none';
		}
		static isShownRecursive(element) {
			if (!Type.isDomNode(element)) {
				return false;
			}
			if (element === document.body) {
				return Dom.isShown(element);
			}
			return Dom.isShown(element) && Dom.isShownRecursive(element.parentElement);
		}
		static toggle(element) {
			if (Type.isDomNode(element)) {
				if (Dom.isShown(element)) {
					Dom.hide(element);
				} else {
					Dom.show(element);
				}
			}
		}
		static getPosition(element) {
			if (Type.isDomNode(element)) {
				const elementRect = element.getBoundingClientRect();
				const {
					scrollLeft,
					scrollTop
				} = getPageScroll();
				return new DOMRect(elementRect.left + scrollLeft, elementRect.top + scrollTop, elementRect.width, elementRect.height);
			}
			return new DOMRect();
		}
		static getRelativePosition(element, relationElement) {
			if (Type.isDomNode(element) && Type.isDomNode(relationElement)) {
				const elementPosition = Dom.getPosition(element);
				const relationElementPosition = Dom.getPosition(relationElement);
				return new DOMRect(elementPosition.left - relationElementPosition.left, elementPosition.top - relationElementPosition.top, elementPosition.width, elementPosition.height);
			}
			return new DOMRect();
		}
		static attr(element, attr, value) {
			if (Type.isElementNode(element)) {
				if (Type.isString(attr)) {
					if (!Type.isNil(value)) {
						if (Type.isObjectLike(value)) {
							element.setAttribute(attr, encodeAttributeValue(value));
						} else {
							element.setAttribute(attr, String(value));
						}
					} else if (Type.isNull(value)) {
						element.removeAttribute(attr);
					} else {
						return decodeAttributeValue(element.getAttribute(attr));
					}
				}
				if (Type.isPlainObject(attr)) {
					Object.entries(attr).forEach(([attrKey, attrValue]) => {
						Dom.attr(element, attrKey, attrValue);
					});
				}
			}
			return null;
		}
	}
	function styleProperty(element, prop, value) {
		if (Type.isUndefined(value) && element.nodeType !== Node.DOCUMENT_NODE) {
			const computedStyle = getComputedStyle(element);
			if (prop in computedStyle) {
				return computedStyle[prop];
			}
			return computedStyle.getPropertyValue(prop);
		}
		if (Type.isNull(value) || value === '' || value === 'null') {
			if (String(prop).startsWith('--')) {
				element.style.removeProperty(prop);
				return element;
			}
			element.style[prop] = '';
			return element;
		}
		if (Type.isString(value) || Type.isNumber(value)) {
			if (String(prop).startsWith('--')) {
				element.style.setProperty(prop, String(value));
				return element;
			}
			element.style[prop] = value;
			return element;
		}
		return null;
	}
	function adjustAttrs(element, attrs) {
		Object.keys(attrs).forEach(key => {
			if (key === 'class' || key.toLowerCase() === 'classname') {
				element.className = attrs[key];
				return;
			}
			if (attrs[key] == '') {
				element.removeAttribute(key);
				return;
			}
			element.setAttribute(key, attrs[key]);
		});
	}
	function adjustProps(element, props) {
		Object.keys(props).forEach(key => {
			element[key] = props[key];
		});
	}
	function adjustEvents(element, events) {
		Object.keys(events).forEach(key => {
			Event.bind(element, key, events[key]);
		});
	}
	function adjustDataset(element, dataset) {
		Object.keys(dataset).forEach(key => {
			element.dataset[key] = dataset[key];
		});
	}
	function adjustContent(element, data) {
		const children = Type.isString(data.children) ? [data.children] : data.children;
		if (Type.isArray(children) && children.length > 0) {
			appendChildren(element, children);
			return;
		}
		if ('text' in data && !Type.isNil(data.text)) {
			element.textContent = data.text;
			return;
		}
		if ('html' in data && !Type.isNil(data.html)) {
			element.innerHTML = data.html;
		}
	}
	function appendChildren(element, children) {
		children.forEach(item => {
			if (Type.isDomNode(item)) {
				Dom.append(item, element);
			}
			if (Type.isString(item)) {
				element.insertAdjacentHTML('beforeend', item);
			}
		});
	}

	const UA = navigator.userAgent.toLowerCase();
	class Browser {
		static isOpera() {
			return UA.includes('opera');
		}
		static isIE() {
			return false;
		}
		static isIE6() {
			return false;
		}
		static isIE7() {
			return false;
		}
		static isIE8() {
			return false;
		}
		static isIE9() {
			return false;
		}
		static isIE10() {
			return false;
		}
		static isSafari() {
			return UA.includes('safari') && !UA.includes('chrome');
		}
		static isFirefox() {
			return UA.includes('firefox');
		}
		static isChrome() {
			return UA.includes('chrome');
		}
		static detectIEVersion() {
			return -1;
		}
		static isIE11() {
			return false;
		}
		static isMac() {
			return UA.includes('macintosh');
		}
		static isWin() {
			return UA.includes('windows');
		}
		static isLinux() {
			return UA.includes('linux') && !Browser.isAndroid();
		}
		static isAndroid() {
			return UA.includes('android');
		}
		static isIPad() {
			return UA.includes('ipad;') || this.isMac() && this.isTouchDevice();
		}
		static isIPhone() {
			return UA.includes('iphone;');
		}
		static isIOS() {
			return Browser.isIPad() || Browser.isIPhone();
		}
		static isMobile() {
			return Browser.isIPhone() || Browser.isIPad() || Browser.isAndroid() || UA.includes('mobile') || UA.includes('touch');
		}
		static isRetina() {
			return window.devicePixelRatio >= 2;
		}
		static isTouchDevice() {
			return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0;
		}
		static isDoctype(target) {
			const doc = target || document;
			if (doc.compatMode) {
				return doc.compatMode === 'CSS1Compat';
			}
			return Boolean(doc.documentElement && doc.documentElement.clientHeight);
		}
		static isLocalStorageSupported() {
			return true;
		}
		static addGlobalClass(target) {
			const element = Type.isElementNode(target) ? target : document.documentElement;
			let globalClass = 'bx-core';
			if (Dom.hasClass(element, globalClass)) {
				return;
			}
			if (Browser.isIOS()) {
				globalClass += ' bx-ios';
			} else if (Browser.isWin()) {
				globalClass += ' bx-win';
			} else if (Browser.isMac()) {
				globalClass += ' bx-mac';
			} else if (Browser.isLinux()) {
				globalClass += ' bx-linux';
			} else if (Browser.isAndroid()) {
				globalClass += ' bx-android';
			}
			globalClass += Browser.isMobile() ? ' bx-touch' : ' bx-no-touch';
			globalClass += Browser.isRetina() ? ' bx-retina' : ' bx-no-retina';
			if (Browser.isSafari()) {
				globalClass += ' bx-safari';
			} else if (/AppleWebKit/.test(navigator.userAgent)) {
				globalClass += ' bx-chrome';
			} else if (/Opera/.test(navigator.userAgent)) {
				globalClass += ' bx-opera';
			} else if (Browser.isFirefox()) {
				globalClass += ' bx-firefox';
			}
			Dom.addClass(element, globalClass);
		}
		static detectAndroidVersion() {
			const re = /Android ([\d.]+)/;
			if (re.exec(navigator.userAgent) !== null) {
				const res = navigator.userAgent.match(re);
				if (Type.isArrayLike(res) && res.length > 0) {
					return parseFloat(res[1]);
				}
			}
			return 0;
		}
		static isPropertySupported(jsProperty, returnCSSName) {
			if (jsProperty === '') {
				return false;
			}
			function getCssName(propertyName) {
				return propertyName.replaceAll(/[A-Z]/g, match => `-${match.toLowerCase()}`);
			}
			function getJsName(cssName) {
				const reg = /(\\-([a-z]))/g;
				if (reg.test(cssName)) {
					return cssName.replaceAll(reg, (...args) => args[2].toUpperCase());
				}
				return cssName;
			}
			const property = jsProperty.includes('-') ? getJsName(jsProperty) : jsProperty;
			const bReturnCSSName = Boolean(returnCSSName);
			const ucProperty = property.charAt(0).toUpperCase() + property.slice(1);
			const props = ['Webkit', 'Moz', 'O', 'ms'].join(`${ucProperty} `);
			const properties = `${property} ${props} ${ucProperty}`.split(' ');
			const obj = document.body || document.documentElement;
			for (const prop of properties) {
				if (obj && 'style' in obj && prop in obj.style) {
					const lowerProp = prop.slice(0, prop.length - property.length).toLowerCase();
					const prefix = prop === property ? '' : `-${lowerProp}-`;
					return bReturnCSSName ? prefix + getCssName(property) : prop;
				}
			}
			return false;
		}
		static addGlobalFeatures(features) {
			if (!Type.isArray(features)) {
				return;
			}
			const classNames = [];
			for (const feature of features) {
				const support = Boolean(Browser.isPropertySupported(feature));
				classNames.push(`bx-${support ? '' : 'no-'}${feature.toLowerCase()}`);
			}
			Dom.addClass(document.documentElement, classNames.join(' '));
		}
	}

	function decodeSafely(value) {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	}
	function encodeName(name) {
		return name.replaceAll(/[\u0000-\u001F%;=\u007F]/g, encodeURIComponent);
	}
	class Cookie {
		static getList() {
			return document.cookie.split(';').filter(item => item.trim() !== '').reduce((acc, item) => {
				const separatorIndex = item.indexOf('=');
				const key = separatorIndex === -1 ? item : item.slice(0, separatorIndex);
				const value = separatorIndex === -1 ? '' : item.slice(separatorIndex + 1);
				acc[decodeSafely(key.trim())] = decodeSafely(value.trim());
				return acc;
			}, {});
		}
		static get(name) {
			const cookiesList = Cookie.getList();
			if (name in cookiesList) {
				return cookiesList[name];
			}
			return undefined;
		}
		static set(name, value, options = {}) {
			const attributes = {
				expires: '',
				...options
			};
			if (Type.isNumber(attributes.expires)) {
				const now = Date.now();
				const days = attributes.expires;
				const dayInMs = 864e5;
				attributes.expires = new Date(now + days * dayInMs);
			}
			if (Type.isDate(attributes.expires)) {
				attributes.expires = attributes.expires.toUTCString();
			}
			const safeName = encodeName(String(name)).replaceAll(/[()]/g, escape);
			const safeValue = encodeURIComponent(String(value)).replaceAll(/%(23|24|26|2B|3A|3C|3E|3D|2F|3F|40|5B|5D|5E|60|7B|7D|7C)/g, decodeURIComponent);
			const stringifiedAttributes = Object.keys(attributes).reduce((acc, key) => {
				const attributeValue = attributes[key];
				if (!attributeValue) {
					return acc;
				}
				if (attributeValue === true) {
					return `${acc}; ${key}`;
				}
				return `${acc}; ${key}=${attributeValue.split(';')[0]}`;
			}, '');
			document.cookie = `${safeName}=${safeValue}${stringifiedAttributes}`;
		}
		static remove(name, options = {}) {
			Cookie.set(name, '', {
				...options,
				expires: -1
			});
		}
	}

	function objectToFormData(source, formData = new FormData(), pre = null) {
		if (Type.isUndefined(source)) {
			return formData;
		}
		if (Type.isNull(source)) {
			formData.append(pre, '');
		} else if (Type.isArray(source)) {
			if (source.length > 0) {
				source.forEach((value, index) => {
					const key = `${pre}[${index}]`;
					objectToFormData(value, formData, key);
				});
			} else {
				const key = `${pre}[]`;
				formData.append(key, '');
			}
		} else if (Type.isDate(source)) {
			formData.append(pre, source.toISOString());
		} else if (Type.isObject(source) && !Type.isFile(source) && !Type.isBlob(source)) {
			Object.keys(source).forEach(property => {
				const value = source[property];
				let preparedProperty = property;
				if (Type.isArray(value)) {
					while (preparedProperty.length > 2 && preparedProperty.lastIndexOf('[]') === preparedProperty.length - 2) {
						preparedProperty = preparedProperty.slice(0, -2);
					}
				}
				const key = pre ? `${pre}[${preparedProperty}]` : preparedProperty;
				objectToFormData(value, formData, key);
			});
		} else {
			formData.append(pre, source);
		}
		return formData;
	}

	class Data {
		static convertObjectToFormData(source) {
			return objectToFormData(source);
		}
	}

	class Http {
		static Cookie = Cookie;
		static Data = Data;
	}

	const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
	function isVoidElement(element) {
		return voidElements.has(element);
	}

	const matchers = {
		tag: /<[\d!/A-Za-z-](?:"[^"]*"|'[^']*'|[^"'>])*>|{{uid\d+}}/g,
		comment: /<!--(?!<!)[^>[].*?-->/g,
		tagName: /<\/?(\S+?)[\s/>]/,
		attributes: /\s([\w.:-]+)\s?\n?=\s?\n?"([^"]+)?"|\s([\w.:-]+)\s?\n?=\s?\n?'([^']+)?'|\s([\w.:-]+)/gs,
		placeholder: /{{uid\d+}}/g
	};

	function parseTag(tag) {
		const tagResult = {
			type: 'tag',
			name: '',
			svg: false,
			attrs: {},
			children: [],
			voidElement: false
		};
		if (tag.startsWith('<!--')) {
			const endIndex = tag.indexOf('-->');
			const openTagLength = '<!--'.length;
			return {
				type: 'comment',
				content: endIndex === -1 ? '' : tag.slice(openTagLength, endIndex)
			};
		}
		const tagNameMatch = tag.match(matchers.tagName);
		if (Type.isArrayFilled(tagNameMatch)) {
			const [, tagName] = tagNameMatch;
			tagResult.name = tagName;
			tagResult.svg = tagName === 'svg';
			tagResult.voidElement = isVoidElement(tagName) || tag.trim().endsWith('/>');
		}
		const reg = new RegExp(matchers.attributes);
		for (;;) {
			const result = reg.exec(tag);
			if (Type.isNil(result)) {
				break;
			}
			const [, doubleQuoteName, doubleQuoteValue] = result;
			if (Type.isNil(doubleQuoteName)) {
				const singleQuoteName = result[3];
				const singleQuoteValue = result[4];
				if (Type.isNil(singleQuoteName)) {
					const booleanAttrName = result[5];
					tagResult.attrs[booleanAttrName] = '';
				} else {
					tagResult.attrs[singleQuoteName] = Type.isStringFilled(singleQuoteValue) ? singleQuoteValue : '';
				}
			} else {
				tagResult.attrs[doubleQuoteName] = Type.isStringFilled(doubleQuoteValue) ? doubleQuoteValue : '';
			}
		}
		return tagResult;
	}

	function parseText(input) {
		const preparedText = input.replace(/[\t\n\r]$/, '');
		const placeholders = preparedText.match(matchers.placeholder);
		return preparedText.split(matchers.placeholder).reduce((acc, item, index) => {
			if (Type.isStringFilled(item)) {
				acc.push(...item.split(/\n/).reduce((textAcc, text) => {
					const preparedItemText = text.replaceAll(/[\t\r]/g, '');
					if (Type.isStringFilled(preparedItemText)) {
						textAcc.push({
							type: 'text',
							content: preparedItemText
						});
					}
					return textAcc;
				}, []));
			}
			if (placeholders && placeholders[index]) {
				acc.push({
					type: 'placeholder',
					uid: parseInt(placeholders[index].replace(/{{uid|}}/, ''), 10)
				});
			}
			return acc;
		}, []);
	}

	function parse(html, substitutions) {
		const result = [];
		if (html.indexOf('<') !== 0 && !html.startsWith('{{')) {
			const end = html.indexOf('<');
			result.push(...parseText(end === -1 ? html : html.slice(0, end)));
		}
		const commentsContent = [];
		let commentIndex = -1;
		html = html.replace(matchers.comment, tag => {
			commentIndex += 1;
			commentsContent.push(tag.replaceAll(/^<!--|-->$/g, ''));
			return `<!--{{cUid${commentIndex}}}-->`;
		});
		const arr = [];
		let level = -1;
		let current = null;
		html.replace(matchers.tag, (tag, index) => {
			const start = index + tag.length;
			const nextChar = html.charAt(start);
			let parent = null;
			if (tag.startsWith('<!--')) {
				const comment = parseTag(tag);
				comment.content = commentsContent[tag.replaceAll(/<!--{{cUid|}}-->/g, '')];
				if (level < 0) {
					result.push(comment);
					return result;
				}
				parent = arr[level];
				parent.children.push(comment);
				return result;
			}
			if (tag.startsWith('{{')) {
				const [placeholder] = parseText(tag);
				if (level < 0) {
					result.push(placeholder);
					return result;
				}
				parent = arr[level];
				parent.children.push(placeholder);
				return result;
			}
			if (!tag.startsWith('</')) {
				level++;
				current = parseTag(tag);
				if (!current.voidElement && nextChar && nextChar !== '<') {
					current.children.push(...parseText(html.slice(start, html.indexOf('<', start))));
				}
				if (level === 0) {
					result.push(current);
				}
				parent = arr[level - 1];
				if (parent) {
					if (!current.svg) {
						current.svg = parent.svg;
					}
					parent.children.push(current);
				}
				arr[level] = current;
			}
			if (tag.startsWith('</') || current.voidElement) {
				if (level > -1 && (current.voidElement || current.name === tag.slice(2, -1))) {
					level--;
					current = level === -1 ? result : arr[level];
				}
				if (nextChar && nextChar !== '<') {
					parent = level === -1 ? result : arr[level].children;
					const end = html.indexOf('<', start);
					const content = html.slice(start, end === -1 ? undefined : end);
					if (end > -1 && level + parent.length >= 0 || content !== ' ') {
						parent.push(...parseText(content));
					}
				}
			}
			return result;
		});
		return result;
	}

	const appendElement = (current, target) => {
		if (Type.isDomNode(current) && Type.isDomNode(target)) {
			if (target.nodeName === 'TEMPLATE') {
				target.content.append(current);
			} else {
				Dom.append(current, target);
			}
		}
	};
	function renderNode(options) {
		const {
			node,
			parentElement,
			substitutions,
			refs = []
		} = options;
		if (node.type === 'tag') {
			const element = (() => {
				if (node.svg) {
					return document.createElementNS('http://www.w3.org/2000/svg', node.name);
				}
				return document.createElement(node.name);
			})();
			if (Object.hasOwn(node.attrs, 'ref')) {
				refs.push([node.attrs.ref, element]);
				delete node.attrs.ref;
			}
			Object.entries(node.attrs).forEach(([key, value]) => {
				if (key.startsWith('on') && new RegExp(`^${matchers.placeholder.source}$`).test(String(value).trim())) {
					const substitution = substitutions[parseInt(String(value).trim().replace('{{uid', ''), 10) - 1];
					if (Type.isFunction(substitution)) {
						const bindFunctionName = key.endsWith('once') ? 'bindOnce' : 'bind';
						Event[bindFunctionName](element, key.replaceAll(/^on|once$/g, ''), substitution);
					} else {
						element.setAttribute(key, substitution);
					}
				} else if (new RegExp(matchers.placeholder).test(value)) {
					const preparedValue = value.split(/{{|}}/).reduce((acc, item) => {
						if (item.startsWith('uid')) {
							const substitution = substitutions[parseInt(item.replace('uid', ''), 10) - 1];
							return `${acc}${Text.decode(String(substitution))}`;
						}
						return `${acc}${Text.decode(item)}`;
					}, '');
					element.setAttribute(key, preparedValue);
				} else {
					element.setAttribute(key, Text.decode(value));
				}
			});
			node.children.forEach(childNode => {
				const result = renderNode({
					node: childNode,
					parentElement: element,
					substitutions,
					refs
				});
				if (Type.isArray(result)) {
					result.forEach(subChildElement => {
						appendElement(subChildElement, element);
					});
				} else {
					appendElement(result, element);
				}
			});
			return element;
		}
		if (node.type === 'comment') {
			return document.createComment(node.content);
		}
		if (node.type === 'text') {
			if (parentElement) {
				if (parentElement.nodeName === 'TEMPLATE') {
					parentElement.content.append(node.content);
				} else {
					parentElement.insertAdjacentHTML('beforeend', node.content);
				}
				return undefined;
			}
			return document.createTextNode(node.content);
		}
		if (node.type === 'placeholder') {
			return substitutions[node.uid - 1];
		}
		return undefined;
	}

	const SECTION_STATE_OUTSIDE_TAG = 0;
	const SECTION_STATE_IN_TAG = 1;
	const SECTION_STATE_IN_ATTR_VALUE_DOUBLE = 2;
	const SECTION_STATE_IN_ATTR_VALUE_SINGLE = 3;
	const tagNameStart = /[A-Za-z]/;
	function transitionFromOutsideTag(section, position) {
		if (section.charAt(position) === '<') {
			const next = section.charAt(position + 1);
			if (next === '!' || next === '/' || tagNameStart.test(next)) {
				return SECTION_STATE_IN_TAG;
			}
		}
		return SECTION_STATE_OUTSIDE_TAG;
	}
	function transitionFromInTag(char) {
		if (char === '"') {
			return SECTION_STATE_IN_ATTR_VALUE_DOUBLE;
		}
		if (char === '\'') {
			return SECTION_STATE_IN_ATTR_VALUE_SINGLE;
		}
		if (char === '>') {
			return SECTION_STATE_OUTSIDE_TAG;
		}
		return SECTION_STATE_IN_TAG;
	}
	function advanceState(state, section, position) {
		const char = section.charAt(position);
		switch (state) {
			case SECTION_STATE_OUTSIDE_TAG:
				return transitionFromOutsideTag(section, position);
			case SECTION_STATE_IN_TAG:
				return transitionFromInTag(char);
			case SECTION_STATE_IN_ATTR_VALUE_DOUBLE:
				return char === '"' ? SECTION_STATE_IN_TAG : state;
			case SECTION_STATE_IN_ATTR_VALUE_SINGLE:
				return char === '\'' ? SECTION_STATE_IN_TAG : state;
			default:
				return state;
		}
	}
	function computeSectionStates(sections) {
		const states = [];
		let state = SECTION_STATE_OUTSIDE_TAG;
		for (const section of sections) {
			for (let position = 0; position < section.length; position++) {
				state = advanceState(state, section, position);
			}
			states.push(state);
		}
		return states;
	}
	function render(sections, ...substitutions) {
		const sectionStates = computeSectionStates(sections);
		const html = sections.reduce((acc, item, index) => {
			if (index > 0) {
				const substitution = substitutions[index - 1];
				const previousSectionState = sectionStates[index - 1];
				const isInsideAttributeValue = previousSectionState === SECTION_STATE_IN_ATTR_VALUE_DOUBLE || previousSectionState === SECTION_STATE_IN_ATTR_VALUE_SINGLE;
				if (!isInsideAttributeValue && (Type.isString(substitution) || Type.isNumber(substitution))) {
					return `${acc}${substitution}${item}`;
				}
				return `${acc}{{uid${index}}}${item}`;
			}
			return acc;
		}, sections[0]).replaceAll(/^\s+/gm, '').replaceAll(/>\n+/g, '>').replaceAll(/}\n+/g, '}');
		const ast = parse(html);
		if (ast.length === 1) {
			const refs = [];
			const renderedNode = renderNode({
				node: ast[0],
				substitutions,
				refs
			});
			if (Type.isArrayFilled(refs)) {
				return Object.fromEntries([['root', renderedNode], ...refs]);
			}
			return renderedNode;
		}
		if (ast.length > 1) {
			const refs = [];
			const renderedNodes = ast.map(node => {
				return renderNode({
					node,
					substitutions,
					refs
				});
			});
			if (Type.isArrayFilled(refs)) {
				return Object.fromEntries([['root', renderedNodes], ...refs]);
			}
			return renderedNodes;
		}
		return false;
	}

	function parseProps(...args) {
		const [sections, ...substitutions] = args;
		return substitutions.reduce((acc, item, index) => {
			const nextSectionIndex = index + 1;
			if (!Type.isPlainObject(item) && !Type.isArray(item)) {
				return acc + item + sections[nextSectionIndex];
			}
			return `${acc}__s${index}${sections[nextSectionIndex]}`;
		}, sections[0]).replaceAll(/[\t\r]/gm, '').split(';\n').map(item => item.replace(/\n/, '')).reduce((acc, item) => {
			if (item !== '') {
				const matches = item.match(/^[\w-. ]+:/);
				const splitted = item.split(/^[\w-. ]+:/);
				const key = matches[0].replace(':', '').trim();
				const value = splitted[1].trim();
				const substitutionPlaceholderExp = /^__s\d+/;
				if (substitutionPlaceholderExp.test(value)) {
					acc[key] = substitutions[value.replace('__s', '')];
					return acc;
				}
				acc[key] = value;
			}
			return acc;
		}, {});
	}
	class Tag {
		static safe(sections, ...substitutions) {
			return substitutions.reduce((acc, item, index) => {
				return acc + Text.encode('' + item) + sections[index + 1];
			}, sections[0]);
		}
		static unsafe(sections, ...substitutions) {
			return substitutions.reduce((acc, item, index) => acc + Text.decode(item) + sections[index + 1], sections[0]);
		}
		static style(element) {
			if (!Type.isDomNode(element)) {
				throw new Error('element is not HTMLElement');
			}
			return function styleTagHandler(...args) {
				Dom.style(element, parseProps(...args));
			};
		}
		static message(sections, ...substitutions) {
			return substitutions.reduce((acc, item, index) => acc + Loc.getMessage(item) + sections[index + 1], sections[0]);
		}
		static render = render;
		static attrs(element) {
			if (!Type.isDomNode(element)) {
				throw new Error('element is not HTMLElement');
			}
			return function attrsTagHandler(...args) {
				Dom.attr(element, parseProps(...args));
			};
		}
		static attr = Tag.attrs;
	}

	function getParser(format) {
		switch (format) {
			case 'index':
				return (sourceKey, value, accumulator) => {
					const result = /\[(\w*)]$/.exec(sourceKey);
					const key = sourceKey.replace(/\[\w*]$/, '');
					if (Type.isNil(result)) {
						accumulator[key] = value;
						return;
					}
					if (Type.isUndefined(accumulator[key])) {
						accumulator[key] = {};
					}
					accumulator[key][result[1]] = value;
				};
			case 'bracket':
				return (sourceKey, value, accumulator) => {
					const result = /(\[])$/.exec(sourceKey);
					const key = sourceKey.replace(/\[]$/, '');
					if (Type.isNil(result)) {
						accumulator[key] = value;
						return;
					}
					if (Type.isUndefined(accumulator[key])) {
						accumulator[key] = Type.isNil(value) ? [] : [value];
						return;
					}
					accumulator[key] = [].concat(accumulator[key], value);
				};
			default:
				return (sourceKey, value, accumulator) => {
					const key = sourceKey.replace(/\[]$/, '');
					accumulator[key] = value;
				};
		}
	}
	function getKeyFormat(key) {
		if (/^\w+\[(\w+)]$/.test(key)) {
			return 'index';
		}
		if (/^\w+\[]$/.test(key)) {
			return 'bracket';
		}
		return 'default';
	}
	function isAllowedKey(key) {
		return !String(key).startsWith('__proto__');
	}
	function parseQuery(input) {
		if (!Type.isString(input)) {
			return {};
		}
		const url = input.trim().replace(/^[#&?]/, '');
		if (!url) {
			return {};
		}
		const params = url.split('&').reduce((acc, param) => {
			const [key, value] = param.replaceAll('+', ' ').split('=');
			if (isAllowedKey(key)) {
				const keyFormat = getKeyFormat(key);
				const formatter = getParser(keyFormat);
				formatter(key, value, acc);
			}
			return acc;
		}, Object.create(null));
		return {
			...params
		};
	}
	const urlExp = /^((\w+):)?(\/\/((\w+)?(:(\w+))?@)?([^/:?]+)(:(\d+))?)?(\/?([^#/?][^#?]*)?)?(\?([^#]+))?(#((?:[\w-?/:@.~!$&'()*+,;=]|%\w{2})*))?/;
	function prepareParams(params) {
		const paramsEntries = Object.entries(params);
		return paramsEntries.reduce((acc, [key, value]) => {
			if (Type.isNil(value)) {
				acc[key] = '';
			} else if (Type.isPlainObject(value)) {
				acc[key] = prepareParams(value);
			} else {
				acc[key] = value;
			}
			return acc;
		}, {});
	}
	function parseUrl(url) {
		const result = url.match(urlExp);
		if (Type.isArray(result)) {
			const sourceParams = parseQuery(result[14]);
			const preparedParams = prepareParams(sourceParams);
			return {
				useShort: String(url).startsWith('//'),
				href: result[0] || '',
				schema: result[2] || '',
				host: result[8] || '',
				port: result[10] || '',
				path: result[11] || '',
				query: result[14] || '',
				sourceQueryParams: sourceParams,
				queryParams: preparedParams,
				hash: result[16] || '',
				username: result[5] || '',
				password: result[7] || '',
				origin: result[8] || ''
			};
		}
		return {};
	}

	function renderParam(param, value) {
		if (Type.isNil(value)) {
			return param;
		}
		return `${param}=${value}`;
	}

	function buildQueryString(params = {}) {
		const queryString = Object.keys(params).reduce((acc, key) => {
			if (Type.isArray(params[key])) {
				if (Type.isArrayFilled(params[key])) {
					params[key].forEach(paramValue => {
						acc.push(renderParam(`${key}[]`, paramValue));
					});
				} else {
					acc.push(renderParam(`${key}[]`, null));
				}
			}
			if (Type.isPlainObject(params[key])) {
				Object.keys(params[key]).forEach(paramIndex => {
					acc.push(renderParam(`${key}[${paramIndex}]`, params[key][paramIndex]));
				});
			}
			if (!Type.isObject(params[key]) && !Type.isArray(params[key])) {
				acc.push(renderParam(key, params[key]));
			}
			return acc;
		}, []).join('&');
		if (queryString.length > 0) {
			return `?${queryString}`;
		}
		return queryString;
	}

	function prepareParamValue(value) {
		if (Type.isArray(value)) {
			return value.map(item => String(item));
		}
		if (Type.isPlainObject(value)) {
			return {
				...value
			};
		}
		return String(value);
	}

	const map = new WeakMap();
	class Uri {
		static addParam(url, params = {}) {
			return new Uri(url).setQueryParams(params).toString();
		}
		static removeParam(url, params) {
			const removableParams = Type.isArray(params) ? params : [params];
			return new Uri(url).removeQueryParam(...removableParams).toString();
		}
		constructor(url = '') {
			map.set(this, parseUrl(url));
		}
		getSchema() {
			return map.get(this).schema;
		}
		setSchema(schema) {
			map.get(this).schema = String(schema);
			return this;
		}
		getHost() {
			return map.get(this).host;
		}
		setHost(host) {
			map.get(this).host = String(host);
			return this;
		}
		getPort() {
			return map.get(this).port;
		}
		setPort(port) {
			map.get(this).port = String(port);
			return this;
		}
		getPath() {
			return map.get(this).path;
		}
		setPath(path) {
			if (!String(path).startsWith('/')) {
				map.get(this).path = `/${String(path)}`;
				return this;
			}
			map.get(this).path = String(path);
			return this;
		}
		getQuery() {
			return buildQueryString(map.get(this).queryParams);
		}
		getQueryParam(key) {
			const params = this.getQueryParams();
			if (Object.hasOwn(params, key)) {
				return params[key];
			}
			return null;
		}
		setQueryParam(key, value = '') {
			map.get(this).queryParams[key] = prepareParamValue(value);
			map.get(this).sourceQueryParams[key] = prepareParamValue(value);
			return this;
		}
		getQueryParams() {
			return {
				...map.get(this).queryParams
			};
		}
		setQueryParams(params = {}) {
			if (Type.isPlainObject(params)) {
				const {
					queryParams,
					sourceQueryParams
				} = map.get(this);
				Object.entries(params).forEach(([key, value]) => {
					const preparedValue = prepareParamValue(value);
					queryParams[key] = preparedValue;
					sourceQueryParams[key] = preparedValue;
				});
			}
			return this;
		}
		removeQueryParam(...keys) {
			const {
				queryParams,
				sourceQueryParams
			} = map.get(this);
			keys.forEach(key => {
				delete queryParams[key];
				delete sourceQueryParams[key];
			});
			return this;
		}
		getFragment() {
			return map.get(this).hash;
		}
		setFragment(hash) {
			map.get(this).hash = String(hash);
			return this;
		}
		serialize() {
			const serialized = {
				...map.get(this)
			};
			delete serialized.sourceQueryParams;
			serialized.href = this.toString();
			return serialized;
		}
		toString() {
			const data = {
				...map.get(this)
			};
			let protocol = data.schema ? `${data.schema}://` : '';
			if (data.useShort) {
				protocol = '//';
			}
			const port = (() => {
				if (Type.isString(data.port) && !['', '80'].includes(data.port)) {
					return `:${data.port}`;
				}
				return '';
			})();
			const host = this.getHost();
			const path = this.getPath();
			const query = buildQueryString(data.sourceQueryParams);
			const hash = data.hash ? `#${data.hash}` : '';
			return `${host ? protocol : ''}${host}${host ? port : ''}${path}${query}${hash}`;
		}
	}

	class Validation {
		static MAX_EMAIL_LENGTH = 254;
		static MAX_LOCAL_LENGTH = 64;
		static LOCAL_ALLOWED_CHARS = /^[\w%+.ЁА-яё-]+$/;
		static DOMAIN_LABEL_CHARS = /^[\w.ЁА-яё-]+$/;
		static isEmail(email) {
			if (!Type.isStringFilled(email)) {
				return false;
			}
			if (email.length > Validation.MAX_EMAIL_LENGTH) {
				return false;
			}
			const atPos = email.indexOf('@');
			if (atPos <= 0 || atPos === email.length - 1 || email.includes('@', atPos + 1)) {
				return false;
			}
			const local = email.slice(0, atPos);
			const domain = email.slice(atPos + 1);
			return isValidLocalPart(local) && isValidDomain(domain);
		}
	}
	function isValidLocalPart(local) {
		if (!Validation.LOCAL_ALLOWED_CHARS.test(local)) {
			return false;
		}
		return !(local.startsWith('.') || local.endsWith('.') || local.startsWith('-') || local.endsWith('-') || local.includes('..') || local.length > Validation.MAX_LOCAL_LENGTH);
	}
	function isValidDomain(domain) {
		if (!Validation.DOMAIN_LABEL_CHARS.test(domain)) {
			return false;
		}
		if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
			return false;
		}
		const labels = domain.split('.');
		if (labels.length < 2) {
			return false;
		}
		const tld = labels[labels.length - 1];
		if (tld.length < 2 || tld.length > 24) {
			return false;
		}
		for (const label of labels) {
			if (label.startsWith('-') || label.endsWith('-')) {
				return false;
			}
			const startsWithLetterOrDigit = /^[\dA-Za-zЁА-яё]/.test(label);
			const endsWithLetterOrDigit = /[\dA-Za-zЁА-яё]$/.test(label);
			if (!startsWithLetterOrDigit || !endsWithLetterOrDigit) {
				return false;
			}
		}
		return true;
	}

	class MemoryStorage {
		#map = new Map();
		get(key) {
			return this.#map.get(key);
		}
		set(key, value) {
			this.#map.set(key, value);
		}
		has(key) {
			return this.#map.has(key);
		}
		delete(key) {
			this.#map.delete(key);
		}
		get size() {
			return this.#map.size;
		}
		keys() {
			return [...this.#map.keys()];
		}
		values() {
			return [...this.#map.values()];
		}
	}

	class BaseCache {
		storage = new MemoryStorage();
		get(key, defaultValue) {
			if (!this.storage.has(key)) {
				if (Type.isFunction(defaultValue)) {
					return defaultValue();
				}
				if (!Type.isUndefined(defaultValue)) {
					return defaultValue;
				}
			}
			return this.storage.get(key);
		}
		set(key, value) {
			this.storage.set(key, value);
		}
		delete(key) {
			this.storage.delete(key);
		}
		has(key) {
			return this.storage.has(key);
		}
		remember(key, defaultValue) {
			if (!this.storage.has(key)) {
				if (Type.isFunction(defaultValue)) {
					this.storage.set(key, defaultValue());
				} else if (!Type.isUndefined(defaultValue)) {
					this.storage.set(key, defaultValue);
				}
			}
			return this.storage.get(key);
		}
		size() {
			return this.storage.size;
		}
		keys() {
			return this.storage.keys();
		}
		values() {
			return this.storage.values();
		}
	}

	class MemoryCache extends BaseCache {}

	const DEFAULT_STACK_KEY = 'BX.Cache.Storage.LsStorage.stack';
	function setEntry(stack, key, value) {
		Object.defineProperty(stack, key, {
			value,
			writable: true,
			enumerable: true,
			configurable: true
		});
	}
	class LsStorage {
		stackKey = DEFAULT_STACK_KEY;
		stack = null;
		constructor(key) {
			if (!Type.isNil(key)) {
				if (!Type.isStringFilled(key)) {
					throw new TypeError('LocalStorageCache: key must be a non-empty string');
				}
				this.stackKey = `${DEFAULT_STACK_KEY}.${key}`;
			}
		}
		getStack() {
			if (Type.isPlainObject(this.stack)) {
				return this.stack;
			}
			this.stack = this.#readSavedStack();
			return this.stack;
		}
		#readSavedStack() {
			const stack = localStorage.getItem(this.stackKey);
			if (Type.isString(stack) && stack !== '') {
				try {
					const parsedStack = JSON.parse(stack);
					if (Type.isPlainObject(parsedStack)) {
						return parsedStack;
					}
				} catch {
				}
			}
			return {};
		}
		#writeSavedStack(stack) {
			localStorage.setItem(this.stackKey, JSON.stringify(stack));
		}
		#syncStack(savedStack) {
			if (!Type.isPlainObject(this.stack)) {
				this.stack = {
					...savedStack
				};
				return this.stack;
			}
			const stack = this.stack;
			Object.keys(savedStack).forEach(key => {
				if (!Object.hasOwn(stack, key)) {
					setEntry(stack, key, savedStack[key]);
				}
			});
			return stack;
		}
		get(key) {
			const stack = this.getStack();
			return Object.hasOwn(stack, key) ? stack[key] : undefined;
		}
		set(key, value) {
			const savedStack = this.#readSavedStack();
			setEntry(savedStack, key, value);
			setEntry(this.#syncStack(savedStack), key, value);
			this.#writeSavedStack(savedStack);
		}
		delete(key) {
			const savedStack = this.#readSavedStack();
			delete this.#syncStack(savedStack)[key];
			if (Object.hasOwn(savedStack, key)) {
				delete savedStack[key];
				this.#writeSavedStack(savedStack);
			}
		}
		has(key) {
			const stack = this.getStack();
			return Object.hasOwn(stack, key);
		}
		get size() {
			const stack = this.getStack();
			return Object.keys(stack).length;
		}
		keys() {
			const stack = this.getStack();
			return Object.keys(stack);
		}
		values() {
			const stack = this.getStack();
			return Object.values(stack);
		}
	}

	class LocalStorageCache extends BaseCache {
		storage;
		constructor(key) {
			super();
			this.storage = new LsStorage(key);
		}
	}

	class Cache {
		static BaseCache = BaseCache;
		static MemoryCache = MemoryCache;
		static LocalStorageCache = LocalStorageCache;
	}

	function convertPath(path) {
		if (Type.isStringFilled(path)) {
			return path.split('.').reduce((acc, item) => {
				item.split(/\[["']?(.+?)["']?]/g).forEach(key => {
					if (Type.isStringFilled(key)) {
						acc.push(key);
					}
				});
				return acc;
			}, []);
		}
		return [];
	}

	class SettingsCollection {
		constructor(options = {}) {
			if (Type.isPlainObject(options)) {
				Object.assign(this, options);
			}
		}
		get(path, defaultValue = null) {
			const convertedPath = convertPath(path);
			return convertedPath.reduce((acc, key) => {
				if (!Type.isNil(acc) && acc !== defaultValue) {
					if (!Type.isUndefined(acc[key])) {
						return acc[key];
					}
					return defaultValue;
				}
				return acc;
			}, this);
		}
	}

	function deepFreeze(target) {
		if (Type.isObject(target)) {
			Object.values(target).forEach(value => {
				deepFreeze(value);
			});
			return Object.freeze(target);
		}
		return target;
	}

	const settingsStorage = new Map();
	class Extension {
		static getSettings(extensionName) {
			if (Type.isStringFilled(extensionName)) {
				if (settingsStorage.has(extensionName)) {
					return settingsStorage.get(extensionName);
				}
				const settingsScriptNode = document.querySelector(`script[data-extension="${extensionName}"]`);
				if (Type.isDomNode(settingsScriptNode)) {
					const decodedSettings = (() => {
						try {
							return new SettingsCollection(JSON.parse(settingsScriptNode.innerHTML));
						} catch {
							return new SettingsCollection();
						}
					})();
					const frozenSettings = deepFreeze(decodedSettings);
					settingsStorage.set(extensionName, frozenSettings);
					return frozenSettings;
				}
			}
			return deepFreeze(new SettingsCollection());
		}
	}

	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration(e, a), a.add(e); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var _OrderedArray_brand = new WeakSet();
	let OrderedArray = function () {
		function OrderedArray(comparator = null) {
			babelHelpers.classCallCheck(this, OrderedArray);
			_classPrivateMethodInitSpec(this, _OrderedArray_brand);
			babelHelpers.defineProperty(this, "comparator", null);
			babelHelpers.defineProperty(this, "items", []);
			this.comparator = Type.isFunction(comparator) ? comparator : null;
		}
		return babelHelpers.createClass(OrderedArray, [{
			key: "add",
			value: function add(item) {
				let index = -1;
				if (this.comparator) {
					index = _assertClassBrand(_OrderedArray_brand, this, _searchIndexToInsert).call(this, item);
					this.items.splice(index, 0, item);
				} else {
					this.items.push(item);
				}
				return index;
			}
		}, {
			key: "has",
			value: function has(item) {
				return this.items.includes(item);
			}
		}, {
			key: "getIndex",
			value: function getIndex(item) {
				return this.items.indexOf(item);
			}
		}, {
			key: "getByIndex",
			value: function getByIndex(index) {
				if (Type.isNumber(index) && index >= 0) {
					const item = this.items[index];
					return Type.isUndefined(item) ? null : item;
				}
				return null;
			}
		}, {
			key: "getFirst",
			value: function getFirst() {
				const first = this.items[0];
				return Type.isUndefined(first) ? null : first;
			}
		}, {
			key: "getLast",
			value: function getLast() {
				const last = this.items[this.count() - 1];
				return Type.isUndefined(last) ? null : last;
			}
		}, {
			key: "count",
			value: function count() {
				return this.items.length;
			}
		}, {
			key: "delete",
			value: function _delete(item) {
				const index = this.getIndex(item);
				if (index !== -1) {
					this.items.splice(index, 1);
					return true;
				}
				return false;
			}
		}, {
			key: "clear",
			value: function clear() {
				this.items = [];
			}
		}, {
			key: Symbol.iterator,
			value: function () {
				return this.items[Symbol.iterator]();
			}
		}, {
			key: "forEach",
			value: function forEach(callbackfn, thisArg) {
				const callback = thisArg ? callbackfn.bind(thisArg) : callbackfn;
				this.items.forEach((value, index, array) => {
					callback(value, index, array);
				});
			}
		}, {
			key: "getAll",
			value: function getAll() {
				return this.items;
			}
		}, {
			key: "getComparator",
			value: function getComparator() {
				return this.comparator;
			}
		}, {
			key: "sort",
			value: function sort() {
				const comparator = this.getComparator();
				if (comparator === null) {
					return;
				}
				const length = this.items.length;
				const indexes = Array.from({
					length
				}, (_, i) => i);
				indexes.sort((index1, index2) => {
					return comparator(this.items[index1], this.items[index2]) || index1 - index2;
				});
				for (let i = 0; i < length; i++) {
					indexes[i] = this.items[indexes[i]];
				}
				for (let i = 0; i < length; i++) {
					this.items[i] = indexes[i];
				}
			}
		}]);
	}();
	function _searchIndexToInsert(value) {
		let low = 0;
		let high = this.items.length;
		while (low < high) {
			const mid = Math.floor((low + high) / 2);
			if (this.comparator(this.items[mid], value) >= 0) {
				high = mid;
			} else {
				low = mid + 1;
			}
		}
		return low;
	}

	class ZIndexComponent extends EventEmitter {
		sort = 0;
		alwaysOnTop = false;
		zIndex = 0;
		element = null;
		overlay = null;
		overlayGap = -5;
		stack = null;
		constructor(element, componentOptions = {}) {
			super();
			this.setEventNamespace('BX.Main.ZIndexManager.Component');
			if (!Type.isElementNode(element)) {
				throw new Error("ZIndexManager.Component: The argument 'element' must be a DOM element.");
			}
			this.element = element;
			const options = Type.isPlainObject(componentOptions) ? componentOptions : {};
			this.setAlwaysOnTop(options.alwaysOnTop);
			this.setOverlay(options.overlay);
			this.setOverlayGap(options.overlayGap);
			this.subscribeFromOptions(options.events);
		}
		getSort() {
			return this.sort;
		}
		setSort(sort) {
			if (Type.isNumber(sort)) {
				this.sort = sort;
			}
		}
		setStack(stack) {
			this.stack = stack;
		}
		getStack() {
			return this.stack;
		}
		getZIndex() {
			return this.zIndex;
		}
		setZIndex(zIndex) {
			const changed = this.getZIndex() !== zIndex;
			this.getElement().style.setProperty('z-index', String(zIndex), 'important');
			this.zIndex = zIndex;
			if (this.getOverlay() !== null) {
				this.getOverlay().style.setProperty('z-index', String(zIndex + this.getOverlayGap()), 'important');
			}
			if (changed) {
				this.emit('onZIndexChange', {
					component: this
				});
			}
		}
		getAlwaysOnTop() {
			return this.alwaysOnTop;
		}
		setAlwaysOnTop(value) {
			if (Type.isNumber(value) || Type.isBoolean(value)) {
				this.alwaysOnTop = value;
			}
		}
		getElement() {
			return this.element;
		}
		setOverlay(overlay, gap) {
			if (Type.isElementNode(overlay) || overlay === null) {
				this.overlay = overlay;
				this.setOverlayGap(gap);
				if (this.getStack()) {
					this.getStack().sort();
				}
			}
		}
		getOverlay() {
			return this.overlay;
		}
		setOverlayGap(gap) {
			if (Type.isNumber(gap)) {
				this.overlayGap = gap;
			}
		}
		getOverlayGap() {
			return this.overlayGap;
		}
	}

	class ZIndexStack {
		container;
		components;
		elements = new WeakMap();
		baseIndex = 1000;
		baseStep = 50;
		sortCount = 0;
		constructor(container) {
			if (!Type.isDomNode(container)) {
				throw new Error("ZIndexManager.Stack: The 'container' argument must be a DOM element.");
			}
			this.container = container;
			const comparator = (componentA, componentB) => {
				let result = (Number(componentA.getAlwaysOnTop()) || 0) - (Number(componentB.getAlwaysOnTop()) || 0);
				if (!result) {
					result = componentA.getSort() - componentB.getSort();
				}
				return result;
			};
			this.components = new OrderedArray(comparator);
		}
		getBaseIndex() {
			return this.baseIndex;
		}
		setBaseIndex(index) {
			if (Type.isNumber(index) && index >= 0) {
				this.baseIndex = index;
				this.sort();
			}
		}
		setBaseStep(step) {
			if (Type.isNumber(step) && step > 0) {
				this.baseStep = step;
				this.sort();
			}
		}
		getBaseStep() {
			return this.baseStep;
		}
		register(element, options = {}) {
			if (this.getComponent(element)) {
				console.warn('ZIndexManager: You cannot register the element twice.', element);
				return this.getComponent(element);
			}
			const component = new ZIndexComponent(element, options);
			component.setStack(this);
			component.setSort(++this.sortCount);
			this.elements.set(element, component);
			this.components.add(component);
			this.sort();
			return component;
		}
		unregister(element) {
			const component = this.elements.get(element);
			this.components.delete(component);
			this.elements.delete(element);
			this.sort();
		}
		getComponent(element) {
			return this.elements.get(element) || null;
		}
		getComponents() {
			return this.components.getAll();
		}
		getMaxZIndex() {
			const last = this.components.getLast();
			return last ? last.getZIndex() : this.baseIndex;
		}
		sort() {
			this.components.sort();
			let zIndex = this.baseIndex;
			this.components.forEach(component => {
				component.setZIndex(zIndex);
				zIndex += this.baseStep;
			});
		}
		bringToFront(element) {
			const component = this.getComponent(element);
			if (!component) {
				console.error('ZIndexManager: element was not found in the stack.', element);
				return null;
			}
			component.setSort(++this.sortCount);
			this.sort();
			return component;
		}
	}

	class ZIndexManager {
		static stacks = new WeakMap();
		static register(element, options = {}) {
			const parentNode = this.#getParentNode(element);
			if (!parentNode) {
				return null;
			}
			const stack = this.getOrAddStack(parentNode);
			return stack.register(element, options);
		}
		static unregister(element) {
			const parentNode = this.#getParentNode(element);
			const stack = this.getStack(parentNode);
			if (stack) {
				stack.unregister(element);
			}
		}
		static addStack(container) {
			const stack = new ZIndexStack(container);
			this.stacks.set(container, stack);
			return stack;
		}
		static getStack(container) {
			return this.stacks.get(container) || null;
		}
		static getOrAddStack(container) {
			return this.getStack(container) || this.addStack(container);
		}
		static getComponent(element) {
			const parentNode = this.#getParentNode(element, true);
			if (!parentNode) {
				return null;
			}
			const stack = this.getStack(parentNode);
			return stack ? stack.getComponent(element) : null;
		}
		static bringToFront(element) {
			const parentNode = this.#getParentNode(element);
			const stack = this.getStack(parentNode);
			if (stack) {
				return stack.bringToFront(element);
			}
			return null;
		}
		static #getParentNode(element, suppressWarnings = false) {
			if (!Type.isElementNode(element)) {
				if (!suppressWarnings) {
					console.error("ZIndexManager: The argument 'element' must be a DOM element.", element);
				}
				return null;
			}
			if (!Type.isElementNode(element.parentNode)) {
				if (!suppressWarnings) {
					console.error("ZIndexManager: The 'element' doesn't have a parent node.", element);
				}
				return null;
			}
			return element.parentNode;
		}
	}

	class WeakRefMap {
		#refs = new Map();
		#registry;
		constructor() {
			this.#registry = new FinalizationRegistry(this.#cleanupCallback.bind(this));
		}
		clear() {
			this.#refs.forEach(ref => {
				const value = ref.deref();
				if (!Type.isUndefined(value)) {
					this.#registry.unregister(value);
				}
			});
			this.#refs.clear();
		}
		delete(key) {
			const value = this.get(key);
			if (!Type.isUndefined(value)) {
				this.#registry.unregister(value);
			}
			return this.#refs.delete(key);
		}
		get(key) {
			return this.#refs.get(key)?.deref();
		}
		has(key) {
			return !Type.isUndefined(this.#refs.get(key)?.deref());
		}
		set(key, value) {
			this.#refs.set(key, new WeakRef(value));
			this.#registry.register(value, key, value);
			return this;
		}
		#cleanupCallback(key) {
			const ref = this.#refs.get(key);
			if (ref && !ref.deref()) {
				this.#refs.delete(key);
			}
		}
	}

	const collections = {
		OrderedArray,
		SettingsCollection,
		WeakRefMap
	};

	function isCssAnimation(animation) {
		return 'animationName' in animation;
	}
	function isCssTransition(animation) {
		return 'transitionProperty' in animation;
	}
	function isScriptAnimation(animation) {
		return !isCssAnimation(animation) && !isCssTransition(animation);
	}
	class Animation {
		static waitTransitionEnd(element, propertyName = null) {
			return this.#waitForEnd(element, propertyName, isCssTransition, animation => isCssTransition(animation) ? animation.transitionProperty : null);
		}
		static waitAnimationEnd(element, animationName = null) {
			return this.#waitForEnd(element, animationName, animation => isCssAnimation(animation) || isScriptAnimation(animation), animation => isCssAnimation(animation) ? animation.animationName : null);
		}
		static async #waitForEnd(element, names, isKind, readName) {
			if (!Type.isElementNode(element)) {
				return;
			}
			const targets = element.getAnimations().filter(animation => isKind(animation)).filter(animation => this.#matchesName(readName(animation), names)).filter(animation => this.#hasFiniteEnd(animation));
			await Promise.allSettled(targets.map(animation => animation.finished));
		}
		static #matchesName(name, names) {
			if (Type.isNil(names)) {
				return true;
			}
			if (Type.isNil(name)) {
				return false;
			}
			if (Type.isArray(names)) {
				return names.includes(name);
			}
			return name === names;
		}
		static #hasFiniteEnd(animation) {
			const endTime = animation.effect?.getComputedTiming().endTime;
			return Type.isNumber(endTime) && Number.isFinite(endTime);
		}
	}

	class Transition {
		static linear(progress) {
			return progress;
		}
		static quad(progress) {
			return progress ** 2;
		}
		static cubic(progress) {
			return progress ** 3;
		}
		static quart(progress) {
			return progress ** 4;
		}
		static quint(progress) {
			return progress ** 5;
		}
		static circ(progress) {
			return 1 - Math.sin(Math.acos(progress));
		}
		static back(progress) {
			return progress ** 2 * ((1.5 + 1) * progress - 1.5);
		}
		static elasti(progress) {
			return 2 ** (10 * (progress - 1)) * Math.cos(20 * Math.PI * 1.5 / 3 * progress);
		}
		static bounce(progress) {
			for (let a = 0, b = 1;; a += b, b /= 2) {
				if (progress >= (7 - 4 * a) / 11) {
					return -(((11 - 6 * a - 11 * progress) / 4) ** 2) + b ** 2;
				}
			}
		}
	}

	class Easing {
		#duration = 1000;
		#transition = Transition.linear;
		#begin = null;
		#step = null;
		#complete = null;
		#start = {};
		#finish = {};
		#currentState = {};
		#progress = null;
		#timer = null;
		#options = null;
		constructor(easingOptions) {
			this.setOptions(easingOptions);
		}
		setOptions(easingOptions) {
			const options = Type.isPlainObject(easingOptions) ? easingOptions : {};
			this.#duration = Type.isNumber(options.duration) && options.duration > 0 ? options.duration : this.#duration;
			this.#begin = Type.isFunction(options.begin) || options.begin === null ? options.begin : this.#begin;
			this.#step = Type.isFunction(options.step) || options.step === null ? options.step : this.#step;
			this.#complete = Type.isFunction(options.complete) || options.complete === null ? options.complete : this.#complete;
			this.#progress = Type.isFunction(options.progress) || options.progress === null ? options.progress : this.#progress;
			this.#start = Type.isPlainObject(options.start) ? {
				...options.start
			} : this.#start;
			this.#finish = Type.isPlainObject(options.finish) ? {
				...options.finish
			} : this.#finish;
		}
		setTransition(transition) {
			if (Type.isFunction(transition)) {
				this.#transition = transition;
			} else if (Type.isStringFilled(transition)) {
				let funcName = transition;
				let decorator = null;
				if (transition.startsWith('ease-out-')) {
					funcName = funcName.replace('ease-out-', '');
					decorator = Easing.makeEaseOut;
				} else if (transition.startsWith('ease-in-out-')) {
					funcName = funcName.replace('ease-in-out-', '');
					decorator = Easing.makeEaseInOut;
				}
				if (Type.isFunction(Transition[funcName])) {
					this.#transition = decorator === null ? Transition[funcName] : decorator(Transition[funcName]);
				}
			}
		}
		animateProgress() {
			this.#animate();
		}
		animate() {
			this.#progress = progress => {
				this.#currentState = {};
				for (const propName of Object.keys(this.#start)) {
					this.#currentState[propName] = Math.round(this.#start[propName] + (this.#finish[propName] - this.#start[propName]) * progress);
				}
				if (this.#step !== null) {
					this.#step(this.#currentState);
				}
			};
			this.#animate();
		}
		#animate() {
			for (const propName of Object.keys(this.#start)) {
				if (Type.isUndefined(this.#finish[propName])) {
					delete this.#start[propName];
				}
			}
			let start = null;
			const animation = time => {
				if (start === null) {
					start = time;
				}
				let progress = (time - start) / this.#duration;
				if (progress > 1) {
					progress = 1;
				}
				const delta = this.#transition(progress);
				this.#progress(delta);
				if (progress === 1) {
					this.stop(true);
				} else {
					this.#timer = requestAnimationFrame(animation);
				}
			};
			if (this.#begin !== null) {
				this.#begin(this.#currentState);
			}
			this.#timer = requestAnimationFrame(animation);
		}
		get options() {
			if (this.#options === null) {
				this.#options = new Proxy(this, {
					get(target, property, receiver) {
						switch (property) {
							case 'transition':
								return target.#transition;
							case 'start':
								return target.#start;
							case 'finish':
								return target.#finish;
							case 'duration':
								return target.#duration;
							default:
								return null;
						}
					},
					set(target, property, value, receiver) {
						target.setOptions({
							[property]: value
						});
						return true;
					}
				});
			}
			return this.#options;
		}
		stop(completed = false) {
			if (this.#timer !== null) {
				cancelAnimationFrame(this.#timer);
				this.#timer = null;
				if (completed && this.#complete !== null) {
					this.#complete(this.#currentState);
				}
			}
		}
		static makeEaseInOut(delta) {
			return progress => {
				if (progress < 0.5) {
					return delta(2 * progress) / 2;
				}
				return (2 - delta(2 * (1 - progress))) / 2;
			};
		}
		static makeEaseOut(delta) {
			return progress => {
				return 1 - delta(1 - progress);
			};
		}
		static get transitions() {
			return Transition;
		}
	}

	class LocalStorage {
		#prefix = null;
		constructor(storageOptions = {}) {
			const options = Type.isPlainObject(storageOptions) ? storageOptions : {};
			this.#setPrefix(options.prefix);
			Event.bind(window, 'storage', this.#handleStorageChange.bind(this));
			setInterval(this.#clear.bind(this), 5000);
		}
		set(key, value, ttl = 60) {
			if (!Type.isStringFilled(key) || Type.isNil(value)) {
				return false;
			}
			try {
				window.localStorage.setItem(this.getPrefix() + key, `${Math.round(Date.now() / 1000) + ttl}:${this.#encode(value)}`);
			} catch {
				console.error('LocalStorage error', key, ttl);
				return false;
			}
			return true;
		}
		get(key) {
			const storageValue = window.localStorage.getItem(this.getPrefix() + key);
			if (storageValue) {
				const valueParts = this.#parseValue(storageValue);
				if (valueParts === null) {
					return null;
				}
				const [ttl, value] = valueParts;
				if (Date.now() <= ttl) {
					return this.#decode(value);
				}
				this.remove(key);
			}
			return null;
		}
		remove(key) {
			window.localStorage.removeItem(this.getPrefix() + key);
		}
		getPrefix() {
			if (this.#prefix === null) {
				const userId = Loc.hasMessage('USER_ID') ? Loc.getMessage('USER_ID') : '';
				const siteId = Loc.hasMessage('SITE_ID') ? Loc.getMessage('SITE_ID') : 'admin';
				this.#prefix = `${this.getBasePrefix()}${userId}-${siteId}-`;
			}
			return this.#prefix;
		}
		getBasePrefix() {
			return 'bx';
		}
		#setPrefix(prefix) {
			if (Type.isString(prefix)) {
				this.#prefix = `${this.getBasePrefix()}-${prefix}`;
			}
		}
		#handleStorageChange(event) {
			if (!Type.isStringFilled(event.key) || !event.key.startsWith(this.getPrefix())) {
				return;
			}
			const key = event.key.slice(this.getPrefix().length);
			const value = this.#getRealValue(event.newValue);
			const oldValue = this.#getRealValue(event.oldValue);
			const data = {
				key,
				value,
				oldValue
			};
			if (key === 'BXGCE') {
				if (value) {
					const val = data.value;
					EventEmitter.emit(val.e, new BaseEvent({
						data: val.p,
						compatData: val.p
					}));
				}
			} else {
				if (event.newValue) {
					EventEmitter.emit('onLocalStorageSet', new BaseEvent({
						data: [data],
						compatData: [data]
					}));
				}
				if (event.oldValue && !event.newValue) {
					EventEmitter.emit('onLocalStorageRemove', new BaseEvent({
						data: [data],
						compatData: [data]
					}));
				}
				EventEmitter.emit('onLocalStorageChange', new BaseEvent({
					data: [data],
					compatData: [data]
				}));
			}
		}
		#clear() {
			const curDate = Date.now();
			for (let i = 0; i < window.localStorage.length; i++) {
				const key = window.localStorage.key(i);
				if (key !== null && key.startsWith(this.getBasePrefix())) {
					const value = window.localStorage.getItem(key);
					const valueParts = this.#parseValue(value);
					if (valueParts === null) {
						continue;
					}
					const [ttl] = valueParts;
					if (curDate >= ttl) {
						window.localStorage.removeItem(key);
					}
				}
			}
		}
		#encode(value) {
			if (Type.isJsonValue(value)) {
				return JSON.stringify(value);
			}
			return value.toString();
		}
		#decode(value) {
			let result = null;
			if (Type.isStringFilled(value)) {
				try {
					result = JSON.parse(value);
				} catch {
					result = value;
				}
			}
			return result;
		}
		#getRealValue(value) {
			const valueParts = this.#parseValue(value);
			if (valueParts === null) {
				return null;
			}
			return this.#decode(valueParts[1]);
		}
		#parseValue(value) {
			if (!this.#isValueValid(value)) {
				return null;
			}
			const [ttl] = value.split(':', 1);
			const realValue = value.slice(ttl.length + 1);
			return [parseInt(ttl, 10) * 1000, realValue];
		}
		#isValueValid(value) {
			return Type.isStringFilled(value) && /^\d{10}:/.test(value);
		}
	}
	const localStorage$1 = new LocalStorage();

	class Page {
		static getRootWindow() {
			return this.getTopWindowOfCurrentHost(window);
		}
		static isCrossOriginObject(currentWindow) {
			try {
				void currentWindow.location.host;
			} catch {
				return true;
			}
			return false;
		}
		static getTopWindowOfCurrentHost(currentWindow) {
			if (!this.isCrossOriginObject(currentWindow.parent) && currentWindow.parent !== currentWindow && currentWindow.parent.location.host === currentWindow.location.host) {
				return this.getTopWindowOfCurrentHost(currentWindow.parent);
			}
			return currentWindow;
		}
		static getParentWindowOfCurrentHost(currentWindow) {
			if (this.isCrossOriginObject(currentWindow.parent)) {
				return currentWindow;
			}
			return currentWindow.parent;
		}
		static redirect(redirectUrl, redirectOptions = {}) {
			if (!Type.isStringFilled(redirectUrl)) {
				throw new Error('Redirect: "url" must be a non-empty string.');
			}
			const rootWindow = this.getRootWindow();
			let url = null;
			try {
				url = new URL(redirectUrl, rootWindow.location.origin);
			} catch {
				throw new Error(`Redirect: invalid URL: ${redirectUrl}`);
			}
			const options = Type.isPlainObject(redirectOptions) ? redirectOptions : {};
			if (!this.#isSafeUrl(url, options.allowedOrigins)) {
				console.error(`Redirect: blocked potentially unsafe URL: ${url}`);
				return;
			}
			const wholeUrl = url.toString();
			if (options.newTab === true) {
				const win = rootWindow.open(wholeUrl, '_blank', 'noopener,noreferrer');
				if (win) {
					win.opener = null;
				}
				return;
			}
			if (options.replaceHistory === true) {
				rootWindow.location.replace(wholeUrl);
			} else {
				rootWindow.location.assign(wholeUrl);
			}
		}
		static reload() {
			const rootWindow = this.getRootWindow();
			rootWindow.location.reload();
		}
		static #isSafeUrl(url, allowedOrigins = []) {
			if (!(url instanceof URL)) {
				return false;
			}
			const allowedProtocols = ['http:', 'https:'];
			if (!allowedProtocols.includes(url.protocol)) {
				return false;
			}
			const rootWindow = this.getRootWindow();
			if (url.origin === rootWindow.location.origin) {
				return true;
			}
			if (Type.isArray(allowedOrigins) && allowedOrigins.length > 0) {
				return allowedOrigins.includes(url.origin);
			}
			return false;
		}
	}

	const sensitiveParams = ['sessid', 'sessionid', 'access_token', 'refresh_token', 'token', 'tokens', 'auth', 'authtoken', 'bearer', 'jwt', 'sid', 'password', 'pwd', 'secret', 'signature', 'api_key', 'apikey', 'csrf'];
	const nameSeparator = '(?:[_.\\-[\\]]|%5B|%5D)';
	const queryPairPattern = /([&?])([^#&=]*)=([^#&]*)/g;
	const sensitiveNamePattern = new RegExp(`(?:^|${nameSeparator})(?:${sensitiveParams.join('|')})(?:$|${nameSeparator})`, 'i');
	function maskUrl(url) {
		let masked = url;
		try {
			const parsed = new URL(url);
			if (parsed.username !== '' || parsed.password !== '') {
				parsed.username = '***';
				parsed.password = '***';
				masked = parsed.toString();
			}
		} catch {
		}
		return masked.replaceAll(queryPairPattern, (pair, delimiter, name) => {
			return sensitiveNamePattern.test(name) ? `${delimiter}${name}=***` : pair;
		});
	}
	function withUrl(message, url) {
		return url === '' ? message : `${message}: ${url}`;
	}
	class HttpClientError extends Error {
		cause;
		retryCount = 0;
		constructor(message, options = {}) {
			super(message);
			this.name = 'HttpClientError';
			if (!Type.isUndefined(options.cause)) {
				this.cause = options.cause;
			}
		}
	}
	class HttpError extends HttpClientError {
		status;
		response;
		constructor(status, response = null, options = {}) {
			super(withUrl(`Request failed with status ${status}`, maskUrl(response?.raw?.url ?? '')), options);
			this.name = 'HttpError';
			this.status = status;
			this.response = response;
		}
	}
	class NetworkError extends HttpClientError {
		url;
		constructor(options = {}) {
			const url = maskUrl(options.url ?? '');
			super(withUrl('Network request failed', url), options);
			this.name = 'NetworkError';
			this.url = url;
		}
	}
	class TimeoutError extends HttpClientError {
		url;
		timeout;
		constructor(options = {}) {
			const url = maskUrl(options.url ?? '');
			const timeout = options.timeout ?? 0;
			super(withUrl(`Request timed out after ${timeout}ms`, url), options);
			this.name = 'TimeoutError';
			this.url = url;
			this.timeout = timeout;
		}
	}
	class ParseError extends HttpClientError {
		url;
		responseType;
		constructor(options = {}) {
			const url = maskUrl(options.url ?? '');
			const responseType = options.responseType ?? 'json';
			super(withUrl(`Failed to parse response as "${responseType}"`, url), options);
			this.name = 'ParseError';
			this.url = url;
			this.responseType = responseType;
		}
	}
	class AssetLoadError extends HttpClientError {
		url;
		assetType;
		constructor(options) {
			const url = maskUrl(options.url ?? '');
			super(withUrl('Failed to load asset', url), options);
			this.name = 'AssetLoadError';
			this.url = url;
			this.assetType = options.assetType;
		}
	}
	function hasCsrfCustomData(error) {
		return Type.isPlainObject(error?.customData) && 'csrf' in error.customData;
	}
	function withoutCsrfCustomData(errors) {
		if (!errors.some(error => hasCsrfCustomData(error))) {
			return errors;
		}
		return errors.map(error => {
			if (!hasCsrfCustomData(error)) {
				return error;
			}
			const {
				csrf,
				...customData
			} = error.customData;
			return {
				...error,
				customData
			};
		});
	}
	class ControllerError extends HttpClientError {
		errors;
		envelope;
		httpStatus;
		constructor(options = {}) {
			const envelope = options.envelope ?? null;
			const errors = withoutCsrfCustomData(options.errors ?? envelope?.errors ?? []);
			super(errors[0]?.message ?? 'Controller action failed', options);
			this.name = 'ControllerError';
			this.errors = errors;
			this.envelope = ControllerError.#sanitizeEnvelope(envelope);
			this.httpStatus = options.httpStatus ?? 200;
		}
		static #sanitizeEnvelope(envelope) {
			if (envelope === null) {
				return null;
			}
			const errors = withoutCsrfCustomData(envelope.errors ?? []);
			return errors === envelope.errors ? envelope : {
				...envelope,
				errors
			};
		}
	}

	function getAbortReason(signal) {
		return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
	}

	const confirmationTimeout = 1000;
	const transferableResponseTypes = new Set(['json', 'text', 'blob']);
	const transferableHeaderNames = ['content-type', 'content-language', 'content-length', 'etag', 'last-modified', 'x-bitrix-composite', 'x-process-assets'];
	const relayedResponses = new WeakSet();
	function isLocksApiAvailable() {
		return !Type.isUndefined(globalThis.navigator?.locks) && Type.isFunction(globalThis.navigator.locks.request);
	}
	function isChannelApiAvailable() {
		return Type.isFunction(globalThis.BroadcastChannel);
	}
	function isApplicable(options) {
		return Type.isStringFilled(options.key) && transferableResponseTypes.has(options.responseType ?? 'json') && isLocksApiAvailable() && isChannelApiAvailable();
	}
	function snapshotHeaders(headers) {
		if (Type.isNil(headers)) {
			return [];
		}
		return transferableHeaderNames.reduce((pairs, name) => {
			const value = headers.get(name);
			if (!Type.isNull(value)) {
				pairs.push([name, value]);
			}
			return pairs;
		}, []);
	}
	function toSnapshot(response) {
		return {
			status: response.status,
			ok: response.ok,
			headers: snapshotHeaders(response.headers),
			data: response.data
		};
	}
	function fromSnapshot(snapshot) {
		const headers = new Headers(snapshot.headers);
		const raw = new Response(null, {
			status: snapshot.status,
			headers
		});
		relayedResponses.add(raw);
		return {
			status: snapshot.status,
			ok: snapshot.ok,
			headers,
			data: snapshot.data,
			raw,
			retryCount: 0
		};
	}
	function isRelayedResponse(response) {
		return !Type.isNil(response.raw) && relayedResponses.has(response.raw);
	}
	function toMessage(error) {
		if (error instanceof HttpError) {
			return {
				outcome: 'error',
				errorKind: 'http',
				message: error.message,
				response: toSnapshot(error.response)
			};
		}
		if (error instanceof TimeoutError) {
			return {
				outcome: 'error',
				errorKind: 'timeout',
				message: error.message
			};
		}
		if (error instanceof NetworkError) {
			return {
				outcome: 'error',
				errorKind: 'network',
				message: error.message
			};
		}
		if (error instanceof ParseError) {
			return {
				outcome: 'error',
				errorKind: 'parse',
				message: error.message
			};
		}
		return {
			outcome: 'leaderGone'
		};
	}
	function parseMessage(raw) {
		if (!Type.isPlainObject(raw)) {
			return null;
		}
		const message = raw;
		if (message.outcome === 'leaderGone') {
			return {
				outcome: 'leaderGone'
			};
		}
		if (message.outcome === 'response') {
			const snapshot = parseSnapshot(message);
			return snapshot === null ? null : {
				outcome: 'response',
				...snapshot
			};
		}
		if (message.outcome !== 'error' || !Type.isString(message.message)) {
			return null;
		}
		if (message.errorKind === 'http') {
			const response = parseSnapshot(message.response);
			return response === null ? null : {
				outcome: 'error',
				errorKind: 'http',
				message: message.message,
				response
			};
		}
		if (message.errorKind === 'network' || message.errorKind === 'timeout' || message.errorKind === 'parse') {
			return {
				outcome: 'error',
				errorKind: message.errorKind,
				message: message.message
			};
		}
		return null;
	}
	function parseSnapshot(raw) {
		if (!Type.isPlainObject(raw)) {
			return null;
		}
		const snapshot = raw;
		if (!Type.isNumber(snapshot.status) || snapshot.status < 200 || snapshot.status > 599) {
			return null;
		}
		if (!Type.isBoolean(snapshot.ok) || !Type.isArray(snapshot.headers)) {
			return null;
		}
		const headers = [];
		for (const pair of snapshot.headers) {
			if (!Type.isArray(pair) || pair.length !== 2 || !Type.isString(pair[0]) || !Type.isString(pair[1])) {
				return null;
			}
			if (transferableHeaderNames.includes(pair[0].toLowerCase())) {
				headers.push([pair[0], pair[1]]);
			}
		}
		return {
			status: snapshot.status,
			ok: snapshot.ok,
			headers,
			data: snapshot.data
		};
	}
	function rebuildError(message) {
		if (message.errorKind === 'http') {
			const response = fromSnapshot(message.response);
			return new HttpError(response.status, response);
		}
		if (message.errorKind === 'timeout') {
			return new TimeoutError({
				cause: message.message
			});
		}
		if (message.errorKind === 'network') {
			return new NetworkError({
				cause: message.message
			});
		}
		return new ParseError({
			cause: message.message
		});
	}
	function createSettled() {
		let settled = false;
		return {
			get value() {
				return settled;
			},
			mark: () => {
				settled = true;
			}
		};
	}
	function withCrossTabLock(options, execute, signal = null) {
		if (!isApplicable(options)) {
			return execute();
		}
		return runCoordinated(options.key, options.guardTimeout ?? 0, execute, signal);
	}
	async function runCoordinated(key, guardTimeout, execute, signal) {
		const channel = new BroadcastChannel(key);
		const delivered = new Delivery();
		const settled = new AbortController();
		const done = createSettled();
		channel.onmessage = ({
			data
		}) => {
			if (delivered.accept(data)) {
				done.mark();
				confirm(channel, data);
			}
		};
		const guard = createGuard(key, guardTimeout, done);
		const abort = createAbortWatch(signal, done);
		try {
			const outcome = await Promise.race([lead(key, channel, execute, settled.signal, done, guard.cancel), delivered.promise, guard.promise, abort.promise]);
			return await outcome();
		} finally {
			settled.abort();
			guard.cancel();
			abort.cancel();
			channel.close();
		}
	}
	function lead(key, channel, execute, settled, done, stopGuard) {
		return new Promise(resolve => {
			globalThis.navigator.locks.request(key, {
				signal: settled
			}, async () => {
				if (settled.aborted || done.value) {
					return;
				}
				stopGuard();
				await runAsLeader(key, channel, execute, resolve);
			}).catch(() => {
			});
		});
	}
	async function runAsLeader(key, channel, execute, settle) {
		let response;
		try {
			response = await execute();
		} catch (error) {
			const handover = await broadcast(key, channel, toMessage(error));
			settle(() => Promise.reject(error));
			await handover();
			return;
		}
		const handover = await broadcast(key, channel, {
			outcome: 'response',
			...toSnapshot(response)
		});
		settle(() => Promise.resolve(response));
		await handover();
	}
	async function broadcast(key, channel, message) {
		if (message.outcome === 'leaderGone') {
			channel.postMessage(message);
			return () => Promise.resolve();
		}
		const waiting = await countWaiting(key);
		if (Type.isNull(waiting)) {
			channel.postMessage(message);
			return nextTask;
		}
		const windowId = createWindowId();
		const confirmed = waitForConfirmations(key, windowId, waiting);
		channel.postMessage({
			...message,
			windowId
		});
		return () => confirmed;
	}
	async function countWaiting(key) {
		const locks = globalThis.navigator.locks;
		if (!Type.isFunction(locks.query)) {
			return null;
		}
		try {
			const {
				pending = []
			} = await locks.query();
			return pending.filter(request => request.name === key).length;
		} catch {
			return null;
		}
	}
	function waitForConfirmations(key, windowId, expected) {
		if (expected === 0) {
			return Promise.resolve();
		}
		return new Promise(resolve => {
			const replies = new BroadcastChannel(key);
			let received = 0;
			let timer = 0;
			const finish = () => {
				globalThis.clearTimeout(timer);
				replies.close();
				resolve();
			};
			replies.onmessage = ({
				data
			}) => {
				if (isConfirmationOf(data, windowId)) {
					received += 1;
					if (received >= expected) {
						finish();
					}
				}
			};
			timer = globalThis.setTimeout(finish, confirmationTimeout);
		});
	}
	function isConfirmationOf(raw, windowId) {
		return Type.isPlainObject(raw) && raw.confirms === windowId;
	}
	function confirm(channel, raw) {
		const windowId = raw.windowId;
		if (Type.isStringFilled(windowId)) {
			const confirmation = {
				confirms: windowId
			};
			channel.postMessage(confirmation);
		}
	}
	function createWindowId() {
		return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
	}
	function nextTask() {
		return new Promise(resolve => {
			globalThis.setTimeout(resolve, 0);
		});
	}
	class Delivery {
		promise;
		#resolve = () => {};
		#accepted = false;
		constructor() {
			this.promise = new Promise(resolve => {
				this.#resolve = resolve;
			});
		}
		accept(raw) {
			const message = this.#accepted ? null : parseMessage(raw);
			if (message === null) {
				return false;
			}
			if (message.outcome === 'response') {
				this.#accepted = true;
				this.#resolve(() => Promise.resolve(fromSnapshot(message)));
				return true;
			}
			if (message.outcome === 'error') {
				const error = rebuildError(message);
				this.#accepted = true;
				this.#resolve(() => Promise.reject(error));
				return true;
			}
			return false;
		}
	}
	function createGuard(key, guardTimeout, done) {
		if (!(guardTimeout > 0)) {
			return {
				promise: new Promise(() => {}),
				cancel: () => {}
			};
		}
		let timer = 0;
		const promise = new Promise(resolve => {
			timer = globalThis.setTimeout(() => {
				const error = new TimeoutError({
					timeout: guardTimeout,
					cause: `Waiting for the cross-tab lock "${key}" timed out`
				});
				done.mark();
				resolve(() => Promise.reject(error));
			}, guardTimeout);
		});
		return {
			promise,
			cancel: () => globalThis.clearTimeout(timer)
		};
	}
	function createAbortWatch(signal, done) {
		if (Type.isNull(signal)) {
			return {
				promise: new Promise(() => {}),
				cancel: () => {}
			};
		}
		if (signal.aborted) {
			const reason = getAbortReason(signal);
			done.mark();
			return {
				promise: Promise.resolve(() => Promise.reject(reason)),
				cancel: () => {}
			};
		}
		let listener = () => {};
		const promise = new Promise(resolve => {
			listener = () => {
				const reason = getAbortReason(signal);
				done.mark();
				resolve(() => Promise.reject(reason));
			};
			signal.addEventListener('abort', listener, {
				once: true
			});
		});
		return {
			promise,
			cancel: () => signal.removeEventListener('abort', listener)
		};
	}

	const retryableStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);
	const defaultPolicy = {
		retries: 0,
		idempotent: false,
		delay: 300,
		maxDelay: 10000,
		respectRetryAfter: true,
		totalTimeout: 0
	};
	const maxRetries = 100;
	function pickNumber(value, fallback, upperBound = Number.MAX_SAFE_INTEGER) {
		if (!Type.isNumber(value) || !Number.isFinite(value)) {
			return fallback;
		}
		return Math.min(Math.max(0, value), upperBound);
	}
	function pickPositiveNumber(value, fallback) {
		if (!Type.isNumber(value) || !Number.isFinite(value) || value <= 0) {
			return fallback;
		}
		return value;
	}
	function pickBoolean(value, fallback) {
		return Type.isBoolean(value) ? value : fallback;
	}
	function normalizeRetryPolicy(config) {
		if (!Type.isPlainObject(config)) {
			return {
				...defaultPolicy
			};
		}
		return {
			retries: pickNumber(config.retries, defaultPolicy.retries, maxRetries),
			idempotent: pickBoolean(config.idempotent, defaultPolicy.idempotent),
			delay: pickNumber(config.delay, defaultPolicy.delay),
			maxDelay: pickPositiveNumber(config.maxDelay, defaultPolicy.maxDelay),
			respectRetryAfter: pickBoolean(config.respectRetryAfter, defaultPolicy.respectRetryAfter),
			totalTimeout: pickNumber(config.totalTimeout, defaultPolicy.totalTimeout)
		};
	}
	function isRetryableError(context) {
		const {
			error
		} = context;
		if (error instanceof NetworkError) {
			return true;
		}
		if (error instanceof TimeoutError) {
			return true;
		}
		if (error instanceof HttpError) {
			return retryableStatuses.has(error.status);
		}
		return false;
	}

	const secondsPattern = /^\d+$/;
	function parseRetryAfter(value, now) {
		const header = value.trim();
		if (header === '') {
			return null;
		}
		if (secondsPattern.test(header)) {
			return Number(header) * 1000;
		}
		const date = Date.parse(header);
		if (Number.isNaN(date)) {
			return null;
		}
		return Math.max(0, date - now);
	}
	function getRetryAfter(error) {
		if (!(error instanceof HttpError)) {
			return null;
		}
		const header = error.response?.headers?.get('Retry-After') ?? null;
		return Type.isString(header) ? parseRetryAfter(header, Date.now()) : null;
	}
	function calculateDelay(context) {
		const {
			error,
			policy,
			retryCount
		} = context;
		if (policy.respectRetryAfter) {
			const retryAfter = getRetryAfter(error);
			if (!Type.isNull(retryAfter)) {
				return Math.min(retryAfter, policy.maxDelay);
			}
		}
		const exponential = policy.delay * 2 ** retryCount;
		return Math.round(Math.random() * Math.min(exponential, policy.maxDelay));
	}

	function sleep(delay, signal = null) {
		if (!Type.isNil(signal) && signal.aborted) {
			return Promise.reject(getAbortReason(signal));
		}
		return new Promise((resolve, reject) => {
			let timer = 0;
			const onAbort = () => {
				window.clearTimeout(timer);
				reject(getAbortReason(signal));
			};
			timer = window.setTimeout(() => {
				signal?.removeEventListener('abort', onAbort);
				resolve();
			}, delay);
			signal?.addEventListener('abort', onAbort, {
				once: true
			});
		});
	}

	const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
	function isRetryableMethod(method, policy) {
		return policy.idempotent || safeMethods.has(method);
	}
	function isNonReusableBody(body) {
		return !Type.isUndefined(globalThis.ReadableStream) && body instanceof ReadableStream;
	}
	function isAbortError(error) {
		return error instanceof DOMException && error.name === 'AbortError';
	}
	function withRetryCount(error, retryCount) {
		if (error instanceof HttpClientError) {
			error.retryCount = retryCount;
		}
		return error;
	}
	function publishRetryCount(options, result, retryCount) {
		options.publishRetryCount?.(result, retryCount);
		return result;
	}
	function notifyRetry(strategies, context) {
		try {
			strategies.onRetry?.(context);
		} catch (error) {
			console.error('main.core HttpClient: the {retry.onRetry} callback has thrown, the retry goes on.', error);
		}
	}
	function spentBefore(options) {
		return Type.isNumber(options.spentRetries) ? options.spentRetries : 0;
	}
	function isRetryAllowed(context, options) {
		const {
			policy,
			strategies,
			method,
			config,
			userSignal
		} = options;
		if (userSignal?.aborted) {
			return false;
		}
		if (isAbortError(context.error)) {
			return false;
		}
		if (context.attempt > policy.retries) {
			return false;
		}
		if (!isRetryableMethod(method, policy)) {
			return false;
		}
		if (isNonReusableBody(config.body)) {
			return false;
		}
		const shouldRetry = Type.isFunction(strategies.shouldRetry) ? strategies.shouldRetry : isRetryableError;
		return shouldRetry(context);
	}
	async function runAttempts(options, attemptFn) {
		const {
			policy,
			strategies,
			method,
			config,
			userSignal
		} = options;
		const startedAt = Type.isNumber(options.startedAt) ? options.startedAt : Date.now();
		let attempt = spentBefore(options);
		for (;;) {
			attempt += 1;
			try {
				return publishRetryCount(options, await attemptFn(), attempt - 1);
			} catch (error) {
				const context = {
					error,
					attempt,
					retryCount: attempt - 1,
					method,
					config,
					policy
				};
				if (!isRetryAllowed(context, options)) {
					throw withRetryCount(error, context.retryCount);
				}
				const calculateDelay$1 = Type.isFunction(strategies.calculateDelay) ? strategies.calculateDelay : calculateDelay;
				const delay = calculateDelay$1(context);
				if (policy.totalTimeout > 0 && Date.now() - startedAt + delay >= policy.totalTimeout) {
					throw withRetryCount(error, context.retryCount);
				}
				notifyRetry(strategies, {
					...context,
					delay
				});
				await sleep(delay, userSignal);
			}
		}
	}
	function runWithRetry(options, attemptFn) {
		const spent = spentBefore(options);
		if (options.policy.retries <= 0) {
			if (spent === 0) {
				return attemptFn();
			}
			return attemptFn().then(result => publishRetryCount(options, result, spent), error => {
				throw withRetryCount(error, spent);
			});
		}
		return runAttempts(options, attemptFn);
	}

	function isSameOrigin(url, baseUrl) {
		if (typeof url !== 'string' || url.trim() === '') {
			return false;
		}
		try {
			const base = new URL(baseUrl ?? '', window.location.href);
			const target = new URL(url, base);
			return target.origin === window.location.origin;
		} catch {
			return false;
		}
	}

	const settingsScriptType = 'extension/settings';
	const inFlightAssets = new Map();
	const loadedAssets = new Set();
	const scriptOutcomes = new WeakMap();
	const preparedScriptUrls = new WeakMap();
	function recordPreparedScriptUrls(mutations) {
		mutations.forEach(mutation => {
			const script = mutation.target;
			if (script instanceof HTMLScriptElement && Type.isStringFilled(mutation.oldValue) && !preparedScriptUrls.has(script)) {
				preparedScriptUrls.set(script, toAbsoluteUrl(mutation.oldValue));
			}
		});
	}
	function toAbsoluteUrl(url) {
		try {
			return new URL(url, document.baseURI).toString();
		} catch {
			return url;
		}
	}
	function getPreparedScriptUrl(script) {
		return preparedScriptUrls.get(script) ?? script.src;
	}
	function recordScriptOutcome(event) {
		if (event.isTrusted && event.target instanceof HTMLScriptElement) {
			scriptOutcomes.set(event.target, {
				state: event.type === 'load' ? 'loaded' : 'failed',
				url: getPreparedScriptUrl(event.target)
			});
		}
	}
	if (typeof document !== 'undefined') {
		document.addEventListener('load', recordScriptOutcome, true);
		document.addEventListener('error', recordScriptOutcome, true);
		new MutationObserver(recordPreparedScriptUrls).observe(document, {
			subtree: true,
			attributeFilter: ['src'],
			attributeOldValue: true
		});
	}
	function loadOnce(url, load) {
		const pending = inFlightAssets.get(url);
		if (!Type.isUndefined(pending)) {
			return pending;
		}
		const promise = load(url).finally(() => inFlightAssets.delete(url));
		inFlightAssets.set(url, promise);
		return promise;
	}
	function resolveAssetUrl(url) {
		if (!Type.isStringFilled(url)) {
			return null;
		}
		if (!isSameOrigin(url)) {
			console.error(`main.core HttpClient: a cross-origin asset is skipped: ${maskUrl(url)}`);
			return null;
		}
		return new URL(url, window.location.href).toString();
	}
	function collectAssetUrls(urls) {
		if (!Type.isArray(urls)) {
			return [];
		}
		const result = new Set();
		urls.forEach(url => {
			const resolved = resolveAssetUrl(url);
			if (!Type.isNull(resolved)) {
				result.add(resolved);
			}
		});
		return [...result];
	}
	function findAssetElement(selector, urlProperty, url, isUsable = () => true) {
		const found = [...document.querySelectorAll(selector)].find(element => {
			return element[urlProperty] === url && isUsable(element);
		});
		return found ?? null;
	}
	const legacyRegistryGetters = {
		css: 'getCSSList',
		js: 'getJSList'
	};
	const legacyRegistrySetters = {
		css: 'setCSSList',
		js: 'setJSList'
	};
	function isInLegacyRegistry(url, assetType) {
		const bx = window.BX;
		const getList = bx?.[legacyRegistryGetters[assetType]];
		if (!Type.isFunction(getList)) {
			return false;
		}
		const list = getList.call(bx);
		if (!Type.isArray(list)) {
			return false;
		}
		const normalized = normalizeUrl(url);
		const normalizedMin = normalizeMinUrl(normalized);
		return list.includes(normalized) || normalized !== normalizedMin && list.includes(normalizedMin);
	}
	function registerLoadedAsset(url, assetType) {
		loadedAssets.add(url);
		const bx = window.BX;
		const setList = bx?.[legacyRegistrySetters[assetType]];
		if (Type.isFunction(setList)) {
			setList.call(bx, [normalizeMinUrl(normalizeUrl(url))]);
		}
	}
	function assetLoadingFailure(url, assetType) {
		return new AssetLoadError({
			url,
			assetType
		});
	}
	const assetLoadTimeout = 7000;
	function watchAssetElement(element, url, assetType, removeOnFailure) {
		return new Promise((resolve, reject) => {
			let cleanup = () => {};
			const succeed = () => {
				cleanup();
				registerLoadedAsset(url, assetType);
				resolve();
			};
			const fail = () => {
				cleanup();
				if (removeOnFailure) {
					element.remove();
				}
				reject(assetLoadingFailure(url, assetType));
			};
			const timer = window.setTimeout(fail, assetLoadTimeout);
			cleanup = () => {
				window.clearTimeout(timer);
				element.removeEventListener('load', succeed);
				element.removeEventListener('error', fail);
			};
			element.addEventListener('load', succeed);
			element.addEventListener('error', fail);
		});
	}
	function awaitAssetElement(element, url, assetType) {
		const settlement = watchAssetElement(element, url, assetType, true);
		document.head.append(element);
		return settlement;
	}
	function awaitForeignAssetElement(element, url, assetType) {
		const isComplete = assetType === 'css' ? element.sheet !== null : scriptOutcomes.get(element)?.state === 'loaded';
		if (isComplete) {
			registerLoadedAsset(url, assetType);
			return Promise.resolve();
		}
		return watchAssetElement(element, url, assetType, false);
	}
	function isUsableScriptElement(element) {
		const script = element;
		if (getPreparedScriptUrl(script) !== script.src) {
			return false;
		}
		const outcome = scriptOutcomes.get(script);
		return Type.isUndefined(outcome) || outcome.state === 'loaded';
	}
	function loadStyle(url) {
		if (loadedAssets.has(url) || isInLegacyRegistry(url, 'css')) {
			return Promise.resolve();
		}
		const existing = findAssetElement('link[rel="stylesheet"]', 'href', url);
		if (existing !== null) {
			return awaitForeignAssetElement(existing, url, 'css');
		}
		const link = document.createElement('link');
		link.rel = 'stylesheet';
		link.href = url;
		return awaitAssetElement(link, url, 'css');
	}
	function loadScript(url) {
		if (loadedAssets.has(url) || isInLegacyRegistry(url, 'js')) {
			return Promise.resolve();
		}
		const existing = findAssetElement('script[src]', 'src', url, isUsableScriptElement);
		if (existing !== null) {
			return awaitForeignAssetElement(existing, url, 'js');
		}
		const script = document.createElement('script');
		script.src = url;
		script.async = false;
		return awaitAssetElement(script, url, 'js');
	}
	function rebuildSettingsScript(source) {
		const script = document.createElement('script');
		script.type = settingsScriptType;
		script.textContent = source.textContent;
		[...source.attributes].forEach(attribute => {
			if (attribute.name.startsWith('data-')) {
				script.setAttribute(attribute.name, attribute.value);
			}
		});
		return script;
	}
	function toLoadedAssetsOperation(node) {
		if ([...node.childNodes].some(child => child.nodeType !== Node.TEXT_NODE)) {
			return null;
		}
		const lists = parseLoadedAssets(node.textContent ?? '');
		return lists === null ? null : {
			loadedAssets: lists
		};
	}
	function toMessagesOperation(node) {
		if ([...node.childNodes].some(child => child.nodeType !== Node.TEXT_NODE)) {
			return null;
		}
		const messages = parseMessagesBlock(node.textContent ?? '');
		return messages === null ? null : {
			messages
		};
	}
	function toSettingsOperation(node) {
		if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() === '') {
			return undefined;
		}
		if (!(node instanceof HTMLScriptElement)) {
			return null;
		}
		if (node.getAttribute('type') === settingsScriptType) {
			if ([...node.childNodes].some(child => child.nodeType !== Node.TEXT_NODE)) {
				return null;
			}
			return {
				insert: rebuildSettingsScript(node)
			};
		}
		if (node.getAttribute('type') === REGISTERED_EXTENSIONS_TYPE) {
			if ([...node.childNodes].some(child => child.nodeType !== Node.TEXT_NODE)) {
				return null;
			}
			return {
				registrations: parseRegisteredExtensions(node.textContent ?? '')
			};
		}
		if (node.getAttribute('type') === MESSAGES_BLOCK_TYPE) {
			return toMessagesOperation(node);
		}
		if (node.getAttribute('type') === LOADED_ASSETS_TYPE) {
			return toLoadedAssetsOperation(node);
		}
		return null;
	}
	function parseSettingsString(item) {
		const template = document.createElement('template');
		template.innerHTML = item;
		const operations = [];
		for (const node of template.content.childNodes) {
			const operation = toSettingsOperation(node);
			if (operation === undefined) {
				continue;
			}
			if (operation === null) {
				return null;
			}
			operations.push(operation);
		}
		return operations;
	}
	const settingsStringStates = new Map();
	function insertSettingsStrings(strings) {
		if (!Type.isArray(strings)) {
			return [];
		}
		const pending = [];
		const unique = new Set(strings.filter(item => Type.isStringFilled(item)));
		unique.forEach(item => {
			if (settingsStringStates.get(item) === 'applied') {
				return;
			}
			const operations = parseSettingsString(item);
			if (operations === null) {
				console.error('main.core HttpClient: an inline script asset is skipped, response code is never executed.');
				return;
			}
			if (!settingsStringStates.has(item)) {
				operations.forEach(operation => {
					if ('insert' in operation) {
						document.head.append(operation.insert);
					}
					if ('messages' in operation) {
						applyMessages(operation.messages);
					}
				});
				settingsStringStates.set(item, 'inserted');
			}
			pending.push({
				item,
				loadedAssets: operations.filter(operation => 'loadedAssets' in operation).map(operation => operation.loadedAssets),
				registrations: operations.filter(operation => 'registrations' in operation).map(operation => operation.registrations)
			});
		});
		return pending;
	}
	function applySettingsRegistryCalls(pending) {
		pending.forEach(({
			item,
			loadedAssets: loadedLists,
			registrations
		}) => {
			if (settingsStringStates.get(item) === 'applied') {
				return;
			}
			loadedLists.forEach(lists => applyLoadedAssets(lists));
			registrations.forEach(namespaces => registerInActiveRuntime(namespaces));
			settingsStringStates.set(item, 'applied');
		});
	}
	async function processAssets(assets) {
		if (!Type.isPlainObject(assets)) {
			return;
		}
		const pendingSettings = insertSettingsStrings(assets.string);
		await Promise.all(collectAssetUrls(assets.css).map(url => loadOnce(url, loadStyle)));
		await Promise.all(collectAssetUrls(assets.js).map(url => loadOnce(url, loadScript)));
		applySettingsRegistryCalls(pendingSettings);
	}

	const csrfTokenMessageId = 'bitrix_sessid';
	const siteIdMessageId = 'SITE_ID';
	function getMessageValue(messageId) {
		if (!Loc.hasMessage(messageId)) {
			return null;
		}
		const value = Loc.getMessage(messageId);
		return Type.isStringFilled(value) ? value : null;
	}
	function getCsrfToken() {
		return getMessageValue(csrfTokenMessageId);
	}
	function setCsrfToken(token) {
		Loc.setMessage(csrfTokenMessageId, token);
	}
	function getSiteId() {
		return getMessageValue(siteIdMessageId);
	}

	const envelopeStatuses = new Set(['success', 'denied', 'error']);
	function isAjaxEnvelope(value) {
		return Type.isPlainObject(value) && envelopeStatuses.has(value.status) && Object.hasOwn(value, 'data');
	}
	function parseEnvelope(response) {
		const body = response.data;
		if (!isAjaxEnvelope(body)) {
			return null;
		}
		return {
			status: body.status,
			data: body.data,
			errors: Type.isArray(body.errors) ? body.errors : []
		};
	}

	const csrfHeaderName = 'X-Bitrix-Csrf-Token';
	const bxAjaxHeaderName = 'Bx-ajax';
	const siteIdHeaderName = 'X-Bitrix-Site-Id';
	const portalHeaderNames = [csrfHeaderName, bxAjaxHeaderName, siteIdHeaderName];

	const defaultControllerEndpoint = '/bitrix/services/main/ajax.php';
	const actionNamePattern = /^(?:[\w.-]+:)?[\w-]+(?:\.[\w-]+)+$/;
	const componentNamePattern = /^(?:[\w.-]+:)?[\w-]+(?:\.[\w-]+)*$/;
	const componentActionNamePattern = /^[\w.-]+$/;
	const componentModes = new Set(['ajax', 'class']);
	function isValidAnalytics(analytics) {
		const requiredFields = ['event', 'tool', 'category'];
		const invalidRequired = requiredFields.find(field => !Type.isStringFilled(analytics[field]));
		if (!Type.isUndefined(invalidRequired)) {
			console.error(`main.core HttpClient: the "${invalidRequired}" property in the {analytics} object must be a non-empty string.`);
			return false;
		}
		const additionalFields = ['p1', 'p2', 'p3', 'p4', 'p5'];
		const invalidAdditional = additionalFields.find(field => {
			const value = analytics[field];
			return !Type.isUndefined(value) && (!Type.isString(value) || value.split('_').length > 2);
		});
		if (!Type.isUndefined(invalidAdditional)) {
			console.error(`main.core HttpClient: the "${invalidAdditional}" property in the {analytics} object` + ' must be a string containing at most one underscore.');
			return false;
		}
		return true;
	}
	function buildAnalyticsParams(options) {
		const params = {};
		const label = options.analyticsLabel;
		if (Type.isStringFilled(label) || Type.isPlainObject(label)) {
			params.analyticsLabel = label;
		}
		if (Type.isUndefined(options.analytics)) {
			return params;
		}
		if (!Type.isPlainObject(options.analytics)) {
			console.error('main.core HttpClient: {analytics} must be an object and is skipped.');
			return params;
		}
		if (!Type.isUndefined(params.analyticsLabel)) {
			delete params.analyticsLabel;
			console.error('main.core HttpClient: only {analytics} or {analyticsLabel} should be used.' + ' If both are present, {analyticsLabel} will be ignored.');
		}
		if (isValidAnalytics(options.analytics)) {
			params.st = options.analytics;
		} else {
			console.error('main.core HttpClient: {analytics} is invalid and is skipped.');
		}
		return params;
	}
	function buildNavigationValue(navigation) {
		if (!Type.isPlainObject(navigation)) {
			return null;
		}
		const parts = [];
		if (navigation.page) {
			parts.push(`page-${navigation.page}`);
		}
		if (navigation.size) {
			parts.push(`size-${navigation.size}`);
		}
		return parts.length > 0 ? parts.join('-') : null;
	}
	function assertActionName(name) {
		if (!Type.isString(name) || !actionNamePattern.test(name)) {
			throw new TypeError(`main.core HttpClient: invalid action name: "${String(name)}".`);
		}
	}
	function buildComponentTarget(component, action, options) {
		if (!Type.isString(component) || !componentNamePattern.test(component)) {
			throw new TypeError(`main.core HttpClient: invalid component name: "${String(component)}".`);
		}
		if (!Type.isString(action) || !componentActionNamePattern.test(action)) {
			throw new TypeError(`main.core HttpClient: invalid component action name: "${String(action)}".`);
		}
		const {
			mode = 'ajax',
			signedParameters,
			method = 'POST',
			json
		} = options;
		if (!componentModes.has(mode)) {
			throw new TypeError(`main.core HttpClient: invalid component action mode: "${String(mode)}".`);
		}
		const query = {
			c: component,
			action,
			mode
		};
		if (Type.isUndefined(signedParameters)) {
			return {
				query,
				signedParameters: null
			};
		}
		if (!Type.isString(signedParameters)) {
			throw new TypeError('main.core HttpClient: {signedParameters} must be a string.');
		}
		if (method.toUpperCase() !== 'POST' || !Type.isUndefined(json)) {
			throw new TypeError('main.core HttpClient: {signedParameters} travel in the POST form data' + ' and can be sent only with the POST method and without a json payload.');
		}
		return {
			query,
			signedParameters
		};
	}
	function buildFormBody(target, options) {
		const {
			data
		} = options;
		const {
			signedParameters
		} = target;
		if (signedParameters === null) {
			return data;
		}
		if (data instanceof FormData) {
			const copy = new FormData();
			data.forEach((value, key) => copy.append(key, value));
			copy.set('signedParameters', signedParameters);
			return copy;
		}
		return {
			...data,
			signedParameters
		};
	}
	function spentRetriesOf(error) {
		return error instanceof HttpClientError ? error.retryCount : 0;
	}
	function carryOverSpentBudget(config, resend) {
		if (resend === null) {
			return;
		}
		const internal = config;
		internal.startedAt = resend.startedAt;
		if (resend.spentRetries > 0) {
			internal.spentRetries = resend.spentRetries;
		}
	}
	function leaveCrossTabLock(config, resend) {
		if (resend?.ownRequest) {
			config.crossTabLockKey = '';
			config.skipCrossTabLock = true;
		}
	}
	function extractCsrfRetryToken(envelope) {
		const csrfError = envelope.errors.find(error => error?.code === 'invalid_csrf');
		if (Type.isUndefined(csrfError)) {
			return null;
		}
		const {
			customData
		} = csrfError;
		if (!Type.isPlainObject(customData) || !Type.isStringFilled(customData.csrf)) {
			return null;
		}
		return customData.csrf;
	}
	async function loadResponseAssets(response) {
		if (!isSameOrigin(response.raw?.url) || !response.headers.get('X-Process-Assets')) {
			return;
		}
		const envelopeData = parseEnvelope(response)?.data;
		if (Type.isPlainObject(envelopeData)) {
			await processAssets(envelopeData.assets);
		}
	}
	class ActionRunner {
		#client;
		#endpoint;
		#sameOrigin;
		constructor(client, config) {
			this.#client = client;
			this.#endpoint = new URL(config.controllerEndpoint ?? defaultControllerEndpoint, window.location.href).toString();
			this.#sameOrigin = isSameOrigin(this.#endpoint);
		}
		async run(name, options = {}) {
			assertActionName(name);
			return this.#send({
				query: {
					action: name
				},
				signedParameters: null
			}, options, null);
		}
		async runComponent(component, action, options = {}) {
			const target = buildComponentTarget(component, action, options);
			return this.#send(target, options, null);
		}
		async #send(target, options, resend) {
			const startedAt = resend === null ? Date.now() : resend.startedAt;
			const spentBefore = resend?.spentRetries ?? 0;
			const config = this.#buildRequestConfig(target, options, resend);
			let response;
			try {
				response = await this.#client.request(config);
			} catch (error) {
				const errorResponse = error instanceof HttpError ? error.response : null;
				const errorEnvelope = errorResponse === null ? null : parseEnvelope(errorResponse);
				if (errorResponse === null || errorEnvelope === null) {
					throw error;
				}
				return this.#resolveEnvelope(errorEnvelope, errorResponse, target, options, resend, {
					spentRetries: Math.max(spentRetriesOf(error), spentBefore),
					startedAt
				});
			}
			const envelope = parseEnvelope(response);
			if (envelope === null) {
				throw withRetryCount(new ParseError({
					url: response.raw?.url,
					responseType: 'json'
				}), response.retryCount);
			}
			return this.#resolveEnvelope(envelope, response, target, options, resend, {
				spentRetries: Math.max(response.retryCount, spentBefore),
				startedAt
			});
		}
		async #resolveEnvelope(envelope, response, target, options, resend, spent) {
			const csrfToken = resend?.csrfToken ?? null;
			const ownRequest = resend?.ownRequest ?? false;
			const csrfRetried = csrfToken !== null;
			if (!csrfRetried && isSameOrigin(response.raw?.url)) {
				const freshToken = extractCsrfRetryToken(envelope);
				if (freshToken !== null) {
					setCsrfToken(freshToken);
					return this.#send(target, options, {
						...spent,
						csrfToken: freshToken,
						ownRequest
					});
				}
			}
			if (!ownRequest && this.#needsOwnRequest(envelope, response)) {
				return this.#send(target, options, {
					...spent,
					csrfToken,
					ownRequest: true
				});
			}
			if (envelope.status !== 'success' || !response.ok) {
				throw withRetryCount(new ControllerError({
					envelope,
					httpStatus: response.status
				}), spent.spentRetries);
			}
			try {
				await loadResponseAssets(response);
			} catch (error) {
				throw withRetryCount(error, spent.spentRetries);
			}
			return envelope;
		}
		#needsOwnRequest(envelope, response) {
			if (!this.#sameOrigin || !isRelayedResponse(response)) {
				return false;
			}
			if (extractCsrfRetryToken(envelope) !== null) {
				return true;
			}
			return envelope.status === 'success' && response.ok && Boolean(response.headers.get('X-Process-Assets'));
		}
		#buildRequestConfig(target, options, resend) {
			const query = {
				...options.query,
				...buildAnalyticsParams(options)
			};
			const navigation = buildNavigationValue(options.navigation);
			if (navigation !== null) {
				query.nav = navigation;
			}
			Object.assign(query, target.query);
			const headers = new Headers(options.headers);
			if (this.#sameOrigin) {
				const siteId = getSiteId();
				if (siteId !== null) {
					headers.set(siteIdHeaderName, siteId);
				}
				headers.set(bxAjaxHeaderName, 'true');
				const csrfToken = resend?.csrfToken ?? getCsrfToken();
				if (csrfToken !== null) {
					headers.set(csrfHeaderName, csrfToken);
				}
			}
			const config = {
				url: this.#endpoint,
				method: options.method ?? 'POST',
				query,
				headers,
				redirect: 'error'
			};
			const body = buildFormBody(target, options);
			if (!Type.isUndefined(body)) {
				config.body = body;
			}
			if (!Type.isUndefined(options.json)) {
				config.json = options.json;
			}
			if (!Type.isUndefined(options.timeout)) {
				config.timeout = options.timeout;
			}
			if (!Type.isUndefined(options.signal)) {
				config.signal = options.signal;
			}
			if (!Type.isUndefined(options.retry)) {
				config.retry = options.retry;
			}
			if (!Type.isUndefined(options.crossTabLockKey)) {
				config.crossTabLockKey = options.crossTabLockKey;
			}
			if (!Type.isUndefined(options.crossTabLockTimeout)) {
				config.crossTabLockTimeout = options.crossTabLockTimeout;
			}
			leaveCrossTabLock(config, resend);
			carryOverSpentBudget(config, resend);
			return config;
		}
	}

	class InterceptorChain {
		#handlers = [];
		#nextId = 0;
		use(onFulfilled, onRejected) {
			this.#nextId += 1;
			this.#handlers.push({
				id: this.#nextId,
				onFulfilled,
				onRejected: onRejected ?? null
			});
			return this.#nextId;
		}
		eject(id) {
			this.#handlers = this.#handlers.filter(record => record.id !== id);
		}
		run(initial) {
			return this.#handlers.reduce((promise, record) => promise.then(record.onFulfilled, record.onRejected ?? undefined), Promise.resolve(initial));
		}
	}

	const blockedKeys = new Set(['__proto__', 'constructor', 'prototype']);
	function cloneValue(value) {
		if (Type.isPlainObject(value)) {
			return mergeInto(Object.create(null), value);
		}
		if (Type.isArray(value)) {
			return value.map(item => cloneValue(item));
		}
		return value;
	}
	function mergeInto(target, source) {
		Object.keys(source).forEach(key => {
			if (blockedKeys.has(key)) {
				return;
			}
			const value = source[key];
			if (Type.isUndefined(value)) {
				return;
			}
			const existing = target[key];
			if (Type.isPlainObject(value) && Type.isPlainObject(existing)) {
				mergeInto(existing, value);
				return;
			}
			target[key] = cloneValue(value);
		});
		return target;
	}
	function mergeConfig(...sources) {
		return sources.reduce((acc, source) => {
			if (Type.isPlainObject(source)) {
				mergeInto(acc, source);
			}
			return acc;
		}, Object.create(null));
	}

	function serializeEntry(name, value, pairs) {
		if (Type.isUndefined(value)) {
			return;
		}
		if (Type.isNull(value)) {
			pairs.push(`${name}=`);
			return;
		}
		if (Type.isArray(value)) {
			value.forEach((item, index) => serializeEntry(`${name}[${index}]`, item, pairs));
			return;
		}
		if (Type.isDate(value)) {
			pairs.push(`${name}=${encodeURIComponent(value.toISOString())}`);
			return;
		}
		if (Type.isPlainObject(value)) {
			Object.keys(value).forEach(key => {
				serializeEntry(`${name}[${encodeURIComponent(key)}]`, value[key], pairs);
			});
			return;
		}
		pairs.push(`${name}=${encodeURIComponent(String(value))}`);
	}
	function serializeQuery(data) {
		if (!Type.isPlainObject(data)) {
			return '';
		}
		const pairs = [];
		Object.keys(data).forEach(key => {
			serializeEntry(encodeURIComponent(key), data[key], pairs);
		});
		return pairs.join('&');
	}
	function getBodyContentType(body, json) {
		if (!Type.isUndefined(json)) {
			return 'application/json';
		}
		if (Type.isPlainObject(body)) {
			return 'application/x-www-form-urlencoded';
		}
		return null;
	}
	function prepareBody(body, json) {
		const contentType = getBodyContentType(body, json);
		if (!Type.isUndefined(json)) {
			return {
				body: JSON.stringify(json),
				contentType
			};
		}
		if (Type.isNil(body)) {
			return {
				body: null,
				contentType
			};
		}
		if (Type.isPlainObject(body)) {
			return {
				body: serializeQuery(body),
				contentType
			};
		}
		return {
			body,
			contentType
		};
	}

	const maxTimerDelay = 2 ** 31 - 1;
	function createTimeoutSignal(timeout) {
		if (Type.isFunction(AbortSignal.timeout)) {
			return {
				signal: AbortSignal.timeout(timeout),
				cancel: () => {}
			};
		}
		const controller = new AbortController();
		const timer = window.setTimeout(() => {
			controller.abort(new DOMException(`The operation timed out after ${timeout}ms`, 'TimeoutError'));
		}, timeout);
		return {
			signal: controller.signal,
			cancel: () => window.clearTimeout(timer)
		};
	}
	function combineSignals(signals) {
		if (signals.length === 0) {
			return {
				signal: null,
				cleanup: () => {}
			};
		}
		if (signals.length === 1) {
			return {
				signal: signals[0],
				cleanup: () => {}
			};
		}
		if (Type.isFunction(AbortSignal.any)) {
			return {
				signal: AbortSignal.any(signals),
				cleanup: () => {}
			};
		}
		const controller = new AbortController();
		const subscriptions = [];
		signals.forEach(signal => {
			if (controller.signal.aborted) {
				return;
			}
			if (signal.aborted) {
				controller.abort(signal.reason);
				return;
			}
			const listener = () => controller.abort(signal.reason);
			signal.addEventListener('abort', listener, {
				once: true
			});
			subscriptions.push(() => signal.removeEventListener('abort', listener));
		});
		return {
			signal: controller.signal,
			cleanup: () => subscriptions.forEach(unsubscribe => unsubscribe())
		};
	}
	function buildUrl(url, baseUrl, query) {
		const base = new URL(baseUrl ?? '', window.location.href);
		const target = new URL(url, base);
		const queryString = serializeQuery(query);
		if (queryString !== '') {
			target.search = target.search === '' ? queryString : `${target.search.slice(1)}&${queryString}`;
		}
		return target.toString();
	}
	function mergeHeaders(...inits) {
		const result = new Headers();
		inits.forEach(init => {
			if (Type.isNil(init)) {
				return;
			}
			new Headers(init).forEach((value, name) => {
				result.set(name, value);
			});
		});
		return result;
	}
	function getCrossTabGuardTimeout(config) {
		if (!Type.isNil(config.crossTabLockTimeout)) {
			return config.crossTabLockTimeout;
		}
		const timeout = config.timeout ?? 0;
		if (timeout <= 0 || Type.isNil(config.retry)) {
			return timeout;
		}
		const policy = normalizeRetryPolicy(config.retry);
		const method = (config.method ?? 'GET').toUpperCase();
		if (policy.retries <= 0 || !isRetryableMethod(method, policy)) {
			return timeout;
		}
		const series = (policy.retries + 1) * timeout + policy.retries * policy.maxDelay;
		const bound = policy.totalTimeout > 0 ? Math.min(series, policy.totalTimeout + timeout) : series;
		return Math.min(bound, maxTimerDelay);
	}
	function dropInstanceIdempotent(config) {
		const retry = config.retry;
		if (!Type.isPlainObject(retry) || Type.isUndefined(retry.idempotent)) {
			return;
		}
		delete retry.idempotent;
		console.error('main.core HttpClient: {retry.idempotent} of the instance config is ignored — ' + 'the statement that a call is safe to repeat belongs to that call, ' + 'declare it in the request config or the action options.');
	}
	class HttpClient {
		static #defaultInstance = null;
		static HttpClientError = HttpClientError;
		static HttpError = HttpError;
		static NetworkError = NetworkError;
		static TimeoutError = TimeoutError;
		static ParseError = ParseError;
		static ControllerError = ControllerError;
		static AssetLoadError = AssetLoadError;
		static isAjaxEnvelope = isAjaxEnvelope;
		static parseEnvelope = parseEnvelope;
		#config;
		#requestInterceptors;
		#responseInterceptors;
		#actionRunner = null;
		interceptors;
		constructor(config = {}) {
			this.#config = mergeConfig(config);
			dropInstanceIdempotent(this.#config);
			this.#requestInterceptors = new InterceptorChain();
			this.#responseInterceptors = new InterceptorChain();
			this.interceptors = {
				request: this.#requestInterceptors,
				response: this.#responseInterceptors
			};
		}
		request(config) {
			const response = this.#requestInterceptors.run(this.#mergeRequestConfig(config))
			.then(finalConfig => withCrossTabLock({
				key: finalConfig.skipCrossTabLock ? '' : finalConfig.crossTabLockKey,
				guardTimeout: getCrossTabGuardTimeout(finalConfig),
				responseType: finalConfig.responseType
			}, () => this.#runRequest(finalConfig), finalConfig.signal ?? null));
			return this.#responseInterceptors.run(response);
		}
		get(url, config = {}) {
			return this.request({
				...config,
				url,
				method: 'GET'
			});
		}
		delete(url, config = {}) {
			return this.request({
				...config,
				url,
				method: 'DELETE'
			});
		}
		head(url, config = {}) {
			return this.request({
				...config,
				url,
				method: 'HEAD'
			});
		}
		post(url, body = null, config = {}) {
			return this.request({
				...config,
				url,
				body,
				method: 'POST'
			});
		}
		put(url, body = null, config = {}) {
			return this.request({
				...config,
				url,
				body,
				method: 'PUT'
			});
		}
		patch(url, body = null, config = {}) {
			return this.request({
				...config,
				url,
				body,
				method: 'PATCH'
			});
		}
		async action(name, options = {}) {
			const envelope = await this.#getActionRunner().run(name, options);
			return envelope.data;
		}
		async actionRaw(name, options = {}) {
			return this.#getActionRunner().run(name, options);
		}
		async componentAction(component, action, options = {}) {
			const envelope = await this.#getActionRunner().runComponent(component, action, options);
			return envelope.data;
		}
		async componentActionRaw(component, action, options = {}) {
			return this.#getActionRunner().runComponent(component, action, options);
		}
		static get interceptors() {
			return HttpClient.#getDefaultInstance().interceptors;
		}
		static request(config) {
			return HttpClient.#getDefaultInstance().request(config);
		}
		static get(url, config) {
			return HttpClient.#getDefaultInstance().get(url, config);
		}
		static delete(url, config) {
			return HttpClient.#getDefaultInstance().delete(url, config);
		}
		static head(url, config) {
			return HttpClient.#getDefaultInstance().head(url, config);
		}
		static post(url, body, config) {
			return HttpClient.#getDefaultInstance().post(url, body, config);
		}
		static put(url, body, config) {
			return HttpClient.#getDefaultInstance().put(url, body, config);
		}
		static patch(url, body, config) {
			return HttpClient.#getDefaultInstance().patch(url, body, config);
		}
		static action(name, options) {
			return HttpClient.#getDefaultInstance().action(name, options);
		}
		static actionRaw(name, options) {
			return HttpClient.#getDefaultInstance().actionRaw(name, options);
		}
		static componentAction(component, action, options) {
			return HttpClient.#getDefaultInstance().componentAction(component, action, options);
		}
		static componentActionRaw(component, action, options) {
			return HttpClient.#getDefaultInstance().componentActionRaw(component, action, options);
		}
		static #getDefaultInstance() {
			HttpClient.#defaultInstance ??= new HttpClient();
			return HttpClient.#defaultInstance;
		}
		#getActionRunner() {
			this.#actionRunner ??= new ActionRunner(this, this.#config);
			return this.#actionRunner;
		}
		#mergeRequestConfig(config) {
			const merged = mergeConfig(this.#config, {
				...config,
				headers: undefined,
				body: undefined,
				json: undefined
			});
			merged.headers = mergeHeaders(this.#config.headers, config.headers);
			if (!Type.isUndefined(config.body)) {
				merged.body = config.body;
			}
			if (!Type.isUndefined(config.json)) {
				merged.json = config.json;
			}
			const contentType = getBodyContentType(merged.body, merged.json);
			if (!Type.isNull(contentType) && !merged.headers.has('Content-Type')) {
				merged.headers.set('Content-Type', contentType);
			}
			return merged;
		}
		#runRequest(config) {
			const retry = config.retry;
			if (Type.isNil(retry)) {
				return this.#execute(config);
			}
			const method = (config.method ?? 'GET').toUpperCase();
			return runWithRetry({
				policy: normalizeRetryPolicy(retry),
				strategies: {
					shouldRetry: retry.shouldRetry,
					calculateDelay: retry.calculateDelay,
					onRetry: retry.onRetry
				},
				method,
				config,
				userSignal: config.signal ?? null,
				spentRetries: config.spentRetries,
				startedAt: config.startedAt,
				publishRetryCount: (result, retryCount) => {
					result.retryCount = retryCount;
				}
			}, () => this.#execute(config));
		}
		async #execute(config) {
			const prepared = this.#prepareRequest(config);
			try {
				const response = await fetch(prepared.url, prepared.init);
				return await this.#buildResponse(response, prepared.responseType);
			} catch (error) {
				throw this.#mapFetchError(error, prepared);
			} finally {
				prepared.timeoutController?.cancel();
				prepared.cleanupSignals();
			}
		}
		#prepareRequest(merged) {
			const method = merged.method ?? 'GET';
			if (['GET', 'HEAD'].includes(method.toUpperCase()) && (!Type.isNil(merged.body) || !Type.isUndefined(merged.json))) {
				throw new TypeError(`main.core HttpClient: a ${method.toUpperCase()} request cannot have a body.`);
			}
			const url = buildUrl(merged.url, merged.baseUrl, merged.query);
			const headers = mergeHeaders(merged.headers);
			if (!isSameOrigin(url)) {
				portalHeaderNames.forEach(name => headers.delete(name));
			}
			const prepared = prepareBody(merged.body, merged.json);
			const userSignal = merged.signal ?? null;
			const timeout = merged.timeout ?? 0;
			const signals = [];
			if (!Type.isNull(userSignal)) {
				signals.push(userSignal);
			}
			let timeoutController = null;
			if (timeout > 0) {
				timeoutController = createTimeoutSignal(timeout);
				signals.push(timeoutController.signal);
			}
			const carriesPortalHeaders = portalHeaderNames.some(name => headers.has(name));
			const combinedSignal = combineSignals(signals);
			const init = {
				method,
				headers,
				body: prepared.body,
				signal: combinedSignal.signal,
				credentials: 'same-origin',
				redirect: carriesPortalHeaders ? 'error' : merged.redirect ?? 'follow'
			};
			return {
				url,
				init,
				responseType: merged.responseType ?? 'json',
				timeout,
				timeoutController,
				userSignal,
				cleanupSignals: combinedSignal.cleanup
			};
		}
		#mapFetchError(error, prepared) {
			if (prepared.userSignal?.aborted) {
				return error;
			}
			if (prepared.timeoutController?.signal.aborted) {
				return new TimeoutError({
					url: prepared.url,
					timeout: prepared.timeout,
					cause: error
				});
			}
			if (error instanceof TypeError) {
				return new NetworkError({
					url: prepared.url,
					cause: error
				});
			}
			return error;
		}
		async #buildResponse(response, responseType) {
			const data = await this.#parseResponse(response, responseType);
			const result = {
				status: response.status,
				ok: response.ok,
				headers: response.headers,
				data,
				raw: response,
				retryCount: 0
			};
			if (!response.ok) {
				throw new HttpError(response.status, result);
			}
			return result;
		}
		async #parseResponse(response, responseType) {
			try {
				if (responseType === 'text') {
					return await response.text();
				}
				if (responseType === 'blob') {
					return await response.blob();
				}
				if (responseType === 'formData') {
					return await response.formData();
				}
				const text = await response.text();
				return text === '' ? null : JSON.parse(text);
			} catch (error) {
				if (error instanceof DOMException && ['AbortError', 'TimeoutError'].includes(error.name)) {
					throw error;
				}
				if (response.ok) {
					throw new ParseError({
						url: response.url,
						responseType,
						cause: error
					});
				}
				return null;
			}
		}
	}

	function getElement(element) {
		if (Type.isString(element)) {
			return document.getElementById(element);
		}
		return element;
	}

	function getWindow(element) {
		if (Type.isElementNode(element)) {
			return element.ownerDocument.parentWindow || element.ownerDocument.defaultView || window;
		}
		if (Type.isDomNode(element)) {
			return element.parentWindow || element.defaultView || window;
		}
		return window;
	}

	class FX {
		#easing = null;
		constructor(options) {
			const fxOptions = Type.isPlainObject(options) ? options : {};
			const callback = Type.isFunction(fxOptions.callback) ? fxOptions.callback : null;
			const callbackStart = Type.isFunction(fxOptions.callback_start) ? fxOptions.callback_start : null;
			const callbackComplete = Type.isFunction(fxOptions.callback_complete) ? fxOptions.callback_complete : null;
			const easingOptions = {
				transition: 'linear',
				duration: Type.isNumber(fxOptions.time) && fxOptions.time > 0 ? fxOptions.time * 1000 : 1000,
				begin: state => {
					if (callbackStart !== null) {
						callbackStart(Type.isUndefined(state._param) ? state : state._param);
					}
				},
				step: state => {
					if (callback !== null) {
						callback(Type.isUndefined(state._param) ? state : state._param);
					}
				},
				complete: state => {
					if (callbackComplete !== null) {
						callbackComplete(Type.isUndefined(state._param) ? state : state._param);
					}
				}
			};
			if (Type.isPlainObject(fxOptions.start)) {
				easingOptions.start = fxOptions.start;
				easingOptions.finish = fxOptions.finish;
			} else {
				easingOptions.start = {
					_param: fxOptions.start
				};
				easingOptions.finish = {
					_param: fxOptions.finish
				};
			}
			if (fxOptions.type === 'accelerated') {
				easingOptions.transition = 'quint';
			} else if (fxOptions.type === 'decelerated') {
				fxOptions.transition = 'ease-out-quint';
			}
			this.#easing = new Easing(easingOptions);
		}
		start() {
			this.#easing.animate();
			return this;
		}
		stop(silent = false) {
			this.#easing.stop(silent);
		}
		pause() {
		}
		static hide(el, type, opts) {
			return this.#toggle('hide', el, type, opts);
		}
		static show(el, type, opts) {
			return this.#toggle('show', el, type, opts);
		}
		static #toggle(mode, el, type, opts) {
			let options = {};
			let effect = null;
			const element = Type.isStringFilled(el) ? document.getElementById(el) : el;
			if (Type.isPlainObject(type) && Type.isNil(opts)) {
				options = type;
				effect = options.type;
			} else if (Type.isPlainObject(opts)) {
				options = opts;
				effect = type;
			}
			if (!Type.isStringFilled(effect)) {
				Dom.style(element, 'display', mode === 'show' ? 'block' : 'none');
				return undefined;
			}
			const fxOptions = effect === 'scroll' ? this.#scroll(element, options, mode) : this.#fade(element, options, mode);
			fxOptions.callback_complete = () => {
				if (options.show !== false && options.hide !== false) {
					Dom.style(element, 'display', mode === 'show' ? 'block' : 'none');
				}
				if (options.callback_complete) {
					options.callback_complete();
				}
			};
			return new FX(fxOptions).start();
		}
		static #scroll(el, opts, mode) {
			const param = opts.direction === 'horizontal' ? 'width' : 'height';
			let currentValue = parseInt(String(Dom.style(el, param)), 10);
			if (Number.isNaN(currentValue)) {
				currentValue = Dom.getPosition(el)[param];
			}
			const start = currentValue;
			const finish = opts.min_height ? parseInt(opts.min_height, 10) : 0;
			return {
				start,
				finish,
				time: opts.time || 1,
				type: 'linear',
				callback_start: () => {
					if (Dom.style(el, 'position') === 'static') {
						Dom.style(el, 'position', 'relative');
					}
					Dom.style(el, 'overflow', 'hidden');
					Dom.style(el, param, `${start}px`);
					Dom.style(el, 'display', 'block');
				},
				callback: value => {
					Dom.style(el, param, `${value}px`);
				}
			};
		}
		static #fade(element, opts, mode) {
			return {
				time: opts.time || 1,
				type: mode === 'show' ? 'linear' : 'decelerated',
				start: mode === 'show' ? 0 : 100,
				finish: mode === 'show' ? 100 : 0,
				callback_start: () => {
					Dom.style(element, 'display', 'block');
				},
				callback: val => {
					Dom.style(element, 'opacity', val / 100);
				}
			};
		}
	}

	const getClass = Reflection.getClass;
	const namespace = Reflection.namespace;
	const message = message$1;
	const easing = Easing;
	const fx = FX;
	const PageObject = Page;
	const replace = Dom.replace;
	const remove = Dom.remove;
	const clean = Dom.clean;
	const insertBefore = Dom.insertBefore;
	const insertAfter = Dom.insertAfter;
	const append = Dom.append;
	const prepend = Dom.prepend;
	const style = Dom.style;
	const adjust = Dom.adjust;
	const create = Dom.create;
	const isShown = Dom.isShown;
	const addClass = function addClass() {
		Dom.addClass(...Runtime.merge([], [...arguments], [getElement(arguments[0])]));
	};
	const removeClass = function removeClass() {
		Dom.removeClass(...Runtime.merge([...arguments], [getElement(arguments[0])]));
	};
	const hasClass = function hasClass() {
		return Dom.hasClass(...Runtime.merge([...arguments], [getElement(arguments[0])]));
	};
	const toggleClass = function toggleClass() {
		Dom.toggleClass(...Runtime.merge([...arguments], [getElement(arguments[0])]));
	};
	const cleanNode = (element, removeElement = false) => {
		const currentElement = getElement(element);
		if (Type.isDomNode(currentElement)) {
			Dom.clean(currentElement);
			if (removeElement) {
				Dom.remove(currentElement);
				return currentElement;
			}
		}
		return currentElement;
	};
	const getCookie = Http.Cookie.get;
	const setCookie = (name, value, options = {}) => {
		const attributes = {
			...options
		};
		if (Type.isNumber(attributes.expires)) {
			attributes.expires /= 3600 * 24;
		}
		Http.Cookie.set(name, value, attributes);
	};
	const bind = Event.bind;
	const unbind = Event.unbind;
	const unbindAll = Event.unbindAll;
	const bindOnce = Event.bindOnce;
	const ready = Event.ready;
	const debugEnableFlag = debugState;
	const debugStatus = isDebugEnabled;
	const debug = debug$1;
	const debugEnable = value => {
		if (value) {
			enableDebug();
		} else {
			disableDebug();
		}
	};
	const clone = Runtime.clone;
	const loadExt = Runtime.loadExtension;
	const debounce = Runtime.debounce;
	const throttle = Runtime.throttle;
	const html = Runtime.html;
	const type = {
		...Object.getOwnPropertyNames(Type).filter(key => !['name', 'length', 'prototype', 'caller', 'arguments'].includes(key)).reduce((acc, key) => {
			acc[key] = Type[key];
			return acc;
		}, {}),
		isNotEmptyString: value => Type.isString(value) && value !== '',
		isNotEmptyObject: value => Type.isObjectLike(value) && Object.keys(value).length > 0,
		isMapKey: Type.isObject,
		stringToInt: value => {
			const parsed = parseInt(value);
			return Number.isNaN(parsed) ? 0 : parsed;
		}
	};
	const browser = {
		IsOpera: Browser.isOpera,
		IsIE: Browser.isIE,
		IsIE6: Browser.isIE6,
		IsIE7: Browser.isIE7,
		IsIE8: Browser.isIE8,
		IsIE9: Browser.isIE9,
		IsIE10: Browser.isIE10,
		IsIE11: Browser.isIE11,
		IsSafari: Browser.isSafari,
		IsFirefox: Browser.isFirefox,
		IsChrome: Browser.isChrome,
		DetectIeVersion: Browser.detectIEVersion,
		IsMac: Browser.isMac,
		IsAndroid: Browser.isAndroid,
		isIPad: Browser.isIPad,
		isIPhone: Browser.isIPhone,
		IsIOS: Browser.isIOS,
		IsMobile: Browser.isMobile,
		isRetina: Browser.isRetina,
		IsDoctype: Browser.isDoctype,
		SupportLocalStorage: Browser.isLocalStorageSupported,
		addGlobalClass: Browser.addGlobalClass,
		DetectAndroidVersion: Browser.detectAndroidVersion,
		isPropertySupported: Browser.isPropertySupported,
		addGlobalFeatures: Browser.addGlobalFeatures
	};
	function GetWindowScrollSize(doc = document) {
		return {
			scrollWidth: doc.documentElement.scrollWidth,
			scrollHeight: doc.documentElement.scrollHeight
		};
	}
	function GetWindowScrollPos(doc = document) {
		const win = getWindow(doc);
		return {
			scrollLeft: win.pageXOffset,
			scrollTop: win.pageYOffset
		};
	}
	function GetWindowInnerSize(doc = document) {
		const win = getWindow(doc);
		return {
			innerWidth: win.innerWidth,
			innerHeight: win.innerHeight
		};
	}
	function GetWindowSize(doc = document) {
		return {
			...GetWindowInnerSize(doc),
			...GetWindowScrollPos(doc),
			...GetWindowScrollSize(doc)
		};
	}
	function GetContext(node) {
		return getWindow(node);
	}
	function pos(element, relative = false) {
		if (!element) {
			return new DOMRect().toJSON();
		}
		if (element.ownerDocument === document && !relative) {
			const clientRect = element.getBoundingClientRect();
			const root = document.documentElement;
			const {
				body
			} = document;
			return {
				top: Math.round(clientRect.top + (root.scrollTop || body.scrollTop)),
				left: Math.round(clientRect.left + (root.scrollLeft || body.scrollLeft)),
				width: Math.round(clientRect.right - clientRect.left),
				height: Math.round(clientRect.bottom - clientRect.top),
				right: Math.round(clientRect.right + (root.scrollLeft || body.scrollLeft)),
				bottom: Math.round(clientRect.bottom + (root.scrollTop || body.scrollTop))
			};
		}
		let x = 0;
		let y = 0;
		const w = element.offsetWidth;
		const h = element.offsetHeight;
		let first = true;
		for (; element !== null && element !== undefined; element = element.offsetParent) {
			if (!first && relative && window.BX.is_relative(element)) {
				break;
			}
			x += element.offsetLeft;
			y += element.offsetTop;
			if (first) {
				first = false;
				continue;
			}
			x += Text.toNumber(Dom.style(element, 'border-left-width'));
			y += Text.toNumber(Dom.style(element, 'border-top-width'));
		}
		return new DOMRect(x, y, w, h).toJSON();
	}
	function addCustomEvent(eventObject, eventName, eventHandler) {
		if (Type.isString(eventObject)) {
			eventHandler = eventName;
			eventName = eventObject;
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (eventObject === window) {
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (!Type.isObject(eventObject)) {
			console.error(`The "eventObject" argument must be an object. Received type ${typeof eventObject}.`);
			return;
		}
		if (!Type.isStringFilled(eventName)) {
			console.error('The "eventName" argument must be a string.');
			return;
		}
		if (!Type.isFunction(eventHandler)) {
			console.error(`The "eventHandler" argument must be a function. Received type ${typeof eventHandler}.`);
			return;
		}
		eventName = eventName.toLowerCase();
		EventEmitter.subscribe(eventObject, eventName, eventHandler, {
			compatMode: true,
			useGlobalNaming: true
		});
	}
	function onCustomEvent(eventObject, eventName, eventParams, secureParams) {
		if (Type.isString(eventObject)) {
			secureParams = eventParams;
			eventParams = eventName;
			eventName = eventObject;
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (!Type.isObject(eventObject) || eventObject === window) {
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (!eventParams) {
			eventParams = [];
		}
		eventName = eventName.toLowerCase();
		const event = new BaseEvent();
		event.setData(eventParams);
		event.setCompatData(eventParams);
		EventEmitter.emit(eventObject, eventName, event, {
			cloneData: secureParams === true,
			useGlobalNaming: true
		});
	}
	function removeCustomEvent(eventObject, eventName, eventHandler) {
		if (Type.isString(eventObject)) {
			eventHandler = eventName;
			eventName = eventObject;
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (!Type.isFunction(eventHandler)) {
			console.error(`The "eventHandler" argument must be a function. Received type ${typeof eventHandler}.`);
			return;
		}
		if (eventObject === window) {
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		eventName = eventName.toLowerCase();
		EventEmitter.unsubscribe(eventObject, eventName, eventHandler, {
			useGlobalNaming: true
		});
	}
	function removeAllCustomEvents(eventObject, eventName) {
		if (Type.isString(eventObject)) {
			eventName = eventObject;
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		if (eventObject === window) {
			eventObject = EventEmitter.GLOBAL_TARGET;
		}
		eventName = eventName.toLowerCase();
		EventEmitter.unsubscribeAll(eventObject, eventName, {
			useGlobalNaming: true
		});
	}
	function onGlobalCustomEvent(eventName, arEventParams, bSkipSelf) {
		localStorage$1.set('BXGCE', {
			e: eventName,
			p: arEventParams
		}, 1);
		if (!bSkipSelf) {
			onCustomEvent(eventName, arEventParams);
		}
	}

	function ext(ob) {
		for (const i in ob) {
			if (Object.prototype.hasOwnProperty.call(ob, i)) {
				this[i] = ob[i];
			}
		}
	}
	function extend(child, parent) {
		const Surrogate = function () {};
		Surrogate.prototype = parent.prototype;
		child.prototype = new Surrogate();
		child.prototype.constructor = child;
		child.superclass = parent.prototype;
		child.prototype.superclass = parent.prototype;
		if (parent.prototype.constructor == Object.prototype.constructor) {
			parent.prototype.constructor = parent;
		}
	}
	function is_subclass_of(ob, parent_class) {
		if (ob instanceof parent_class) {
			return true;
		}
		if (parent_class.superclass) {
			return is_subclass_of(ob, parent_class.superclass);
		}
		return false;
	}
	function merge(...arg) {
		if (arg.length < 2) {
			return {};
		}
		const result = arg.shift();
		for (const element of arg) {
			for (const k in element) {
				if (typeof element === 'undefined' || element == null) {
					continue;
				}
				if (Object.prototype.hasOwnProperty.call(element, k) && isMergeableKey(k)) {
					if (typeof element[k] === 'undefined' || element[k] == null) {
						continue;
					}
					if (typeof element[k] === 'object' && !BX$2.type.isDomNode(element[k]) && typeof element[k].isUIWidget === 'undefined') {
						const isArray = 'length' in element[k];
						if (typeof result[k] !== 'object') {
							result[k] = isArray ? [] : {};
						}
						if (isArray) {
							BX$2.util.array_merge(result[k], element[k]);
						} else {
							merge(result[k], element[k]);
						}
					} else {
						result[k] = element[k];
					}
				}
			}
		}
		return result;
	}
	function mergeEx(...arg) {
		if (arg.length < 2) {
			return {};
		}
		const result = arg.shift();
		for (const element of arg) {
			for (const k in element) {
				if (typeof element === 'undefined' || element == null || !Object.prototype.hasOwnProperty.call(element, k) || !isMergeableKey(k)) {
					continue;
				}
				if (BX$2.type.isPlainObject(element[k]) && BX$2.type.isPlainObject(result[k])) {
					mergeEx(result[k], element[k]);
				} else {
					result[k] = BX$2.type.isPlainObject(element[k]) ? BX$2.clone(element[k]) : element[k];
				}
			}
		}
		return result;
	}

	const prop = {
		get(object, key, defaultValue) {
			return object && Object.prototype.hasOwnProperty.call(object, key) ? object[key] : defaultValue;
		},
		getObject(object, key, defaultValue) {
			return object && BX$2.type.isPlainObject(object[key]) ? object[key] : defaultValue;
		},
		getElementNode(object, key, defaultValue) {
			return object && BX$2.type.isElementNode(object[key]) ? object[key] : defaultValue;
		},
		getArray(object, key, defaultValue) {
			return object && BX$2.type.isArray(object[key]) ? object[key] : defaultValue;
		},
		getFunction(object, key, defaultValue) {
			return object && BX$2.type.isFunction(object[key]) ? object[key] : defaultValue;
		},
		getNumber(object, key, defaultValue) {
			if (!(object && Object.prototype.hasOwnProperty.call(object, key))) {
				return defaultValue;
			}
			let value = object[key];
			if (BX$2.type.isNumber(value)) {
				return value;
			}
			value = parseFloat(value);
			return isNaN(value) ? defaultValue : value;
		},
		getInteger(object, key, defaultValue) {
			if (!(object && Object.prototype.hasOwnProperty.call(object, key))) {
				return defaultValue;
			}
			let value = object[key];
			if (BX$2.type.isNumber(value)) {
				return value;
			}
			value = parseInt(value);
			return isNaN(value) ? defaultValue : value;
		},
		getBoolean(object, key, defaultValue) {
			if (!(object && Object.prototype.hasOwnProperty.call(object, key))) {
				return defaultValue;
			}
			const value = object[key];
			return BX$2.type.isBoolean(value) ? value : BX$2.type.isString(value) ? value.toLowerCase() === 'true' : Boolean(value);
		},
		getString(object, key, defaultValue) {
			if (!(object && Object.prototype.hasOwnProperty.call(object, key))) {
				return defaultValue;
			}
			const value = object[key];
			return BX$2.type.isString(value) ? value : value ? value.toString() : '';
		},
		extractDate(datetime) {
			if (!BX$2.type.isDate(datetime)) {
				datetime = new Date();
			}
			datetime.setHours(0);
			datetime.setMinutes(0);
			datetime.setSeconds(0);
			datetime.setMilliseconds(0);
			return datetime;
		}
	};

	const proxyList = new WeakMap();
	const deferList = new WeakMap();
	const garbageCollectors = [];
	BX$2.proxy_context = null;
	function delegate(func, thisObject) {
		if (!func || !thisObject) {
			return func;
		}
		return function () {
			const cur = BX$2.proxy_context;
			BX$2.proxy_context = this;
			const res = func.apply(thisObject, arguments);
			BX$2.proxy_context = cur;
			return res;
		};
	}
	function delegateLater(func_name, thisObject, contextObject) {
		return function () {
			if (thisObject[func_name]) {
				const cur = BX$2.proxy_context;
				BX$2.proxy_context = this;
				const res = thisObject[func_name].apply(contextObject || thisObject, arguments);
				BX$2.proxy_context = cur;
				return res;
			}
			return null;
		};
	}
	function proxy(func, thisObject) {
		return getObjectDelegate(func, thisObject, proxyList);
	}
	function defer(func, thisObject) {
		if (thisObject) {
			return defer_proxy(func, thisObject);
		}
		return function () {
			const arg = arguments;
			setTimeout(function () {
				func.apply(this, arg);
			}, 10);
		};
	}
	function defer_proxy(func, thisObject) {
		return getObjectDelegate(func, thisObject, deferList, defer);
	}
	function getObjectDelegate(func, thisObject, collection, decorator) {
		if (!BX$2.type.isFunction(func) || !BX$2.type.isMapKey(thisObject)) {
			return func;
		}
		let objectDelegates = collection.get(thisObject);
		if (!objectDelegates) {
			objectDelegates = new WeakMap();
			collection.set(thisObject, objectDelegates);
		}
		let cached = objectDelegates.get(func);
		if (!cached) {
			cached = decorator ? decorator(delegate(func, thisObject)) : delegate(func, thisObject);
			objectDelegates.set(func, cached);
		}
		return cached;
	}
	function once(el, evname, func) {
		const fn = function () {
			BX$2.unbind(el, evname, fn);
			func.apply(this, arguments);
		};
		return fn;
	}
	function bindDelegate(elem, eventName, isTarget, handler) {
		const h = delegateEvent(isTarget, handler);
		BX$2.bind(elem, eventName, h);
		return h;
	}
	function delegateEvent(isTarget, handler) {
		return function (e) {
			e = e || window.event;
			let target = e.target || e.srcElement;
			while (target != this) {
				if (checkNode(target, isTarget)) {
					return handler.call(target, e);
				}
				if (target && target.parentNode) {
					target = target.parentNode;
				} else {
					break;
				}
			}
			return null;
		};
	}
	function garbage(call, thisObject) {
		garbageCollectors.push({
			callback: call,
			context: thisObject
		});
	}
	window.addEventListener('pagehide', () => {
		garbageCollectors.forEach(({
			callback,
			context = window
		}) => {
			try {
				callback.apply(context);
			} catch (err) {}
		});
	});

	function setOpacity(element, opacity) {
		let opacityValue = Number.parseFloat(opacity);
		if (!isNaN(opacityValue) && BX$2.type.isDomNode(element)) {
			opacityValue = opacityValue < 1 ? opacityValue : opacityValue / 100;
			BX$2.style(element, 'opacity', opacityValue);
		}
	}
	function show(ob, displayType) {
		if (ob.BXDISPLAY || !_checkDisplay(ob, displayType)) {
			ob.style.display = ob.BXDISPLAY;
		}
	}
	function hide(ob, displayType) {
		if (!ob.BXDISPLAY) {
			_checkDisplay(ob, displayType);
		}
		ob.style.display = 'none';
	}
	function toggle(ob, values) {
		if (!values && BX$2.type.isElementNode(ob)) {
			let bShow = true;
			if (ob.BXDISPLAY) {
				bShow = !_checkDisplay(ob);
			} else {
				bShow = ob.style.display == 'none';
			}
			if (bShow) {
				BX$2.show(ob);
			} else {
				BX$2.hide(ob);
			}
		} else if (BX$2.type.isArray(values)) {
			let i;
			let len;
			for (i = 0, len = values.length; i < len; i++) {
				if (ob == values[i]) {
					ob = values[i == len - 1 ? 0 : i + 1];
					break;
				}
			}
			if (i == len) {
				ob = values[0];
			}
		}
		return ob;
	}
	function _checkDisplay(ob, displayType) {
		if (typeof displayType != 'undefined') {
			ob.BXDISPLAY = displayType;
		}
		const d = ob.style.display || BX$2.style(ob, 'display');
		if (d != 'none') {
			ob.BXDISPLAY = ob.BXDISPLAY || d;
			return true;
		}
		ob.BXDISPLAY = ob.BXDISPLAY || 'block';
		return false;
	}
	function GetDocElement(pDoc) {
		pDoc = pDoc || document;
		return BX$2.browser.IsDoctype(pDoc) ? pDoc.documentElement : pDoc.body;
	}
	function scrollTop(node, val) {
		if (typeof val != 'undefined') {
			if (node == window) {
				throw new Error('scrollTop() for window is not implemented');
			}
			node.scrollTop = Number.parseInt(val);
			return undefined;
		}
		if (node == window) {
			return BX$2.GetWindowScrollPos().scrollTop;
		}
		return node.scrollTop;
	}
	function scrollLeft(node, val) {
		if (typeof val != 'undefined') {
			if (node == window) {
				throw new Error('scrollLeft() for window is not implemented');
			}
			node.scrollLeft = Number.parseInt(val);
			return undefined;
		}
		if (node == window) {
			return BX$2.GetWindowScrollPos().scrollLeft;
		}
		return node.scrollLeft;
	}
	function hide_object(ob) {
		ob = resolve(ob);
		ob.style.position = 'absolute';
		ob.style.top = '-1000px';
		ob.style.left = '-1000px';
		ob.style.height = '10px';
		ob.style.width = '10px';
	}
	function is_relative(el) {
		const p = BX$2.style(el, 'position');
		return p == 'relative' || p == 'absolute';
	}
	function is_float(el) {
		const p = BX$2.style(el, 'float');
		return p == 'right' || p == 'left';
	}
	function is_fixed(el) {
		const p = BX$2.style(el, 'position');
		return p == 'fixed';
	}
	function width(node, val) {
		if (typeof val != 'undefined') {
			BX$2.style(node, 'width', `${Number.parseInt(val)}px`);
			return undefined;
		}
		if (node == window) {
			return window.innerWidth;
		}
		return BX$2.pos(node).width;
	}
	function height(node, val) {
		if (typeof val != 'undefined') {
			BX$2.style(node, 'height', `${Number.parseInt(val)}px`);
			return undefined;
		}
		if (node == window) {
			return window.innerHeight;
		}
		return BX$2.pos(node).height;
	}
	function align(pos, w, h, type) {
		if (type) {
			type = type.toLowerCase();
		} else {
			type = '';
		}
		let pDoc = document;
		if (BX$2.type.isElementNode(pos)) {
			pDoc = pos.ownerDocument;
			pos = BX$2.pos(pos);
		}
		let x = pos.left;
		let y = pos.bottom;
		const scroll = BX$2.GetWindowScrollPos(pDoc);
		const size = BX$2.GetWindowInnerSize(pDoc);
		if (size.innerWidth + scroll.scrollLeft - (pos.left + w) < 0) {
			if (pos.right - w >= 0) {
				x = pos.right - w;
			} else {
				x = scroll.scrollLeft;
			}
		}
		if (size.innerHeight + scroll.scrollTop - (pos.bottom + h) < 0 || ~type.indexOf('top')) {
			if (pos.top - h >= 0 || ~type.indexOf('top')) {
				y = pos.top - h;
			} else {
				y = scroll.scrollTop;
			}
		}
		return {
			left: x,
			top: y
		};
	}
	function scrollToNode(node) {
		const obNode = resolve(node);
		if (obNode.scrollIntoView) {
			obNode.scrollIntoView(true);
		} else {
			const arNodePos = BX$2.pos(obNode);
			window.scrollTo(arNodePos.left, arNodePos.top);
		}
	}
	function styleIEPropertyName(name) {
		if (name == 'float') {
			name = 'cssFloat';
		} else {
			const res = BX$2.browser.isPropertySupported(name);
			if (res) {
				name = res;
			} else {
				const reg = /(-([a-z]){1})/g;
				if (reg.test(name)) {
					name = name.replace(reg, function () {
						return arguments[2].toUpperCase();
					});
				}
			}
		}
		return name;
	}

	function focus(el) {
		try {
			el.focus();
			return true;
		} catch (e) {
			return false;
		}
	}
	function hoverEvents(el) {
		if (el) {
			return BX$2.adjust(el, {
				events: hoverEvents()
			});
		}
		return {
			mouseover: hoverEventsHover,
			mouseout: hoverEventsHout
		};
	}
	function hoverEventsHover() {
		BX$2.addClass(this, 'bx-hover');
		this.BXHOVER = true;
	}
	function hoverEventsHout() {
		BX$2.removeClass(this, 'bx-hover');
		this.BXHOVER = false;
	}
	function focusEvents(el) {
		if (el) {
			return BX$2.adjust(el, {
				events: focusEvents()
			});
		}
		return {
			mouseover: focusEventsFocus,
			mouseout: focusEventsBlur
		};
	}
	function focusEventsFocus() {
		BX$2.addClass(this, 'bx-focus');
		this.BXFOCUS = true;
	}
	function focusEventsBlur() {
		BX$2.removeClass(this, 'bx-focus');
		this.BXFOCUS = false;
	}
	function setUnselectable(node) {
		BX$2.style(node, {
			userSelect: 'none',
			MozUserSelect: 'none',
			WebkitUserSelect: 'none',
			KhtmlUserSelect: 'none'
		});
		node.setAttribute('unSelectable', 'on');
	}
	function setSelectable(node) {
		BX$2.style(node, {
			userSelect: null,
			MozUserSelect: null,
			WebkitUserSelect: null,
			KhtmlUserSelect: null
		});
		node.removeAttribute('unSelectable');
	}
	function getCaretPosition(node) {
		let pos = 0;
		if (node.selectionStart || node.selectionStart == 0) {
			pos = node.selectionStart;
		} else if (document.selection) {
			node.focus();
			const selection = document.selection.createRange();
			selection.moveStart('character', -node.value.length);
			pos = selection.text.length;
		}
		return pos;
	}
	function setCaretPosition(node, pos) {
		if (!isNodeInDom(node) || isNodeHidden(node) || node.disabled) {
			return;
		}
		if (node.setSelectionRange) {
			node.focus();
			node.setSelectionRange(pos, pos);
		} else if (node.createTextRange) {
			const range = node.createTextRange();
			range.collapse(true);
			range.moveEnd('character', pos);
			range.moveStart('character', pos);
			range.select();
		}
	}

	let lastWait = [];
	function showWait(node, msg) {
		node = resolve(node) || document.body || document.documentElement;
		msg = msg || BX$2.message('JS_CORE_LOADING');
		const container_id = node.id || Math.random();
		const obMsg = node.bxmsg = document.body.appendChild(BX$2.create('DIV', {
			props: {
				id: `wait_${container_id}`
			},
			style: {
				background: 'url("/bitrix/js/main/core/images/wait.gif") no-repeat scroll 10px center #fcf7d1',
				border: '1px solid #E1B52D',
				color: 'black',
				fontFamily: 'Verdana,Arial,sans-serif',
				fontSize: '11px',
				padding: '10px 30px 10px 37px',
				position: 'absolute',
				textAlign: 'center'
			},
			text: msg
		}));
		BX$2.ZIndexManager.register(obMsg);
		BX$2.ZIndexManager.bringToFront(obMsg);
		setTimeout(delegate(_adjustWait, node), 10);
		lastWait[lastWait.length] = obMsg;
		return obMsg;
	}
	function closeWait(node, obMsg) {
		if (node && !obMsg) {
			obMsg = node.bxmsg;
		}
		if (node && !obMsg && BX$2.hasClass(node, 'bx-core-waitwindow')) {
			obMsg = node;
		}
		if (node && !obMsg) {
			obMsg = resolve(`wait_${node.id}`);
		}
		if (!obMsg) {
			obMsg = lastWait.pop();
		}
		if (obMsg && obMsg.parentNode) {
			for (let i = 0, len = lastWait.length; i < len; i++) {
				if (obMsg == lastWait[i]) {
					lastWait = util.deleteFromArray(lastWait, i);
					break;
				}
			}
			BX$2.ZIndexManager.unregister(obMsg);
			obMsg.parentNode.removeChild(obMsg);
			if (node) {
				node.bxmsg = null;
			}
			BX$2.cleanNode(obMsg, true);
		}
	}
	function _adjustWait() {
		if (!this.bxmsg) {
			return;
		}
		const arContainerPos = BX$2.pos(this);
		let div_top = arContainerPos.top;
		if (div_top < BX$2.GetDocElement().scrollTop) {
			div_top = BX$2.GetDocElement().scrollTop + 5;
		}
		this.bxmsg.style.top = `${div_top + 5}px`;
		if (this == BX$2.GetDocElement()) {
			this.bxmsg.style.right = '5px';
		} else {
			this.bxmsg.style.left = `${arContainerPos.right - this.bxmsg.offsetWidth - 5}px`;
		}
	}

	function isAmPmMode(returnConst) {
		if (returnConst === true) {
			return BX$2.message.AMPM_MODE;
		}
		return BX$2.message.AMPM_MODE !== false;
	}
	function formatDate(date, format) {
		date = date || new Date();
		const bTime = date.getHours() || date.getMinutes() || date.getSeconds();
		const str = format ? format : bTime ? BX$2.message('FORMAT_DATETIME') : BX$2.message('FORMAT_DATE');
		return str.replace(/YYYY/ig, date.getFullYear()).replace(/MMMM/ig, util.str_pad_left((date.getMonth() + 1).toString(), 2, '0')).replace(/MM/ig, util.str_pad_left((date.getMonth() + 1).toString(), 2, '0')).replace(/DD/ig, util.str_pad_left(date.getDate().toString(), 2, '0')).replace(/HH/ig, util.str_pad_left(date.getHours().toString(), 2, '0')).replace(/MI/ig, util.str_pad_left(date.getMinutes().toString(), 2, '0')).replace(/SS/ig, util.str_pad_left(date.getSeconds().toString(), 2, '0'));
	}
	function formatName(user, template, login) {
		user = user || {};
		template = template || '';
		const replacement = {
			TITLE: user.TITLE || '',
			NAME: user.NAME || '',
			LAST_NAME: user.LAST_NAME || '',
			SECOND_NAME: user.SECOND_NAME || '',
			LOGIN: user.LOGIN || '',
			NAME_SHORT: user.NAME ? `${user.NAME.substr(0, 1)}.` : '',
			LAST_NAME_SHORT: user.LAST_NAME ? `${user.LAST_NAME.substr(0, 1)}.` : '',
			SECOND_NAME_SHORT: user.SECOND_NAME ? `${user.SECOND_NAME.substr(0, 1)}.` : '',
			EMAIL: user.EMAIL || '',
			ID: user.ID || '',
			NOBR: '',
			'/NOBR': ''
		};
		let result = template;
		for (const ii in replacement) {
			if (Object.prototype.hasOwnProperty.call(replacement, ii)) {
				result = result.replace(`#${ii}#`, replacement[ii]);
			}
		}
		result = result.replace(/(\s+)/gi, ' ').trim();
		if (result == '') {
			result = login == 'Y' ? replacement.LOGIN : '';
			result = result == '' ? 'Noname' : result;
		}
		return result;
	}
	function getNumMonth(month) {
		const wordMonthCut = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
		const wordMonth = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
		const q = month.toUpperCase();
		let i;
		for (i = 1; i <= 12; i++) {
			if (q == BX$2.message(`MON_${i}`).toUpperCase() || q == BX$2.message(`MONTH_${i}`).toUpperCase() || q == wordMonthCut[i - 1].toUpperCase() || q == wordMonth[i - 1].toUpperCase()) {
				return i;
			}
		}
		return month;
	}
	function parseDate(str, bUTC, dateFormat, formatDatetime) {
		if (BX$2.type.isNotEmptyString(str)) {
			if (!dateFormat) {
				dateFormat = BX$2.message('FORMAT_DATE');
			}
			if (!formatDatetime) {
				formatDatetime = BX$2.message('FORMAT_DATETIME');
			}
			let i;
			let cnt;
			let regMonths = '';
			for (i = 1; i <= 12; i++) {
				regMonths = `${regMonths}|${BX$2.message(`MON_${i}`)}`;
			}
			const expr = new RegExp(`([0-9]+|[a-z]+${regMonths})`, 'ig');
			const aDate = str.match(expr);
			let aFormat = dateFormat.match(/(DD|MI|MMMM|MM|M|YYYY)/ig);
			const aDateArgs = [];
			const aFormatArgs = [];
			const aResult = {};
			if (!aDate) {
				return null;
			}
			if (aDate.length > aFormat.length) {
				aFormat = formatDatetime.match(/(DD|MI|MMMM|MM|M|YYYY|HH|H|SS|TT|T|GG|G)/ig);
			}
			for (i = 0, cnt = aDate.length; i < cnt; i++) {
				if (util.trim(aDate[i]) != '') {
					aDateArgs[aDateArgs.length] = aDate[i];
				}
			}
			for (i = 0, cnt = aFormat.length; i < cnt; i++) {
				if (util.trim(aFormat[i]) != '') {
					aFormatArgs[aFormatArgs.length] = aFormat[i];
				}
			}
			let m = util.array_search('MMMM', aFormatArgs);
			if (m > 0) {
				aDateArgs[m] = getNumMonth(aDateArgs[m]);
				aFormatArgs[m] = 'MM';
			} else {
				m = util.array_search('M', aFormatArgs);
				if (m > 0) {
					aDateArgs[m] = getNumMonth(aDateArgs[m]);
					aFormatArgs[m] = 'MM';
				}
			}
			for (i = 0, cnt = aFormatArgs.length; i < cnt; i++) {
				const k = aFormatArgs[i].toUpperCase();
				aResult[k] = k == 'T' || k == 'TT' ? aDateArgs[i] : parseInt(aDateArgs[i], 10);
			}
			if (aResult.DD > 0 && aResult.MM > 0 && aResult.YYYY > 0) {
				const d = new Date();
				if (bUTC) {
					d.setUTCDate(1);
					d.setUTCFullYear(aResult.YYYY);
					d.setUTCMonth(aResult.MM - 1);
					d.setUTCDate(aResult.DD);
					d.setUTCHours(0, 0, 0, 0);
				} else {
					d.setDate(1);
					d.setFullYear(aResult.YYYY);
					d.setMonth(aResult.MM - 1);
					d.setDate(aResult.DD);
					d.setHours(0, 0, 0, 0);
				}
				if ((!isNaN(aResult.HH) || !isNaN(aResult.GG) || !isNaN(aResult.H) || !isNaN(aResult.G)) && !isNaN(aResult.MI)) {
					if (!isNaN(aResult.H) || !isNaN(aResult.G)) {
						const bPM = (aResult.T || aResult.TT || 'am').toUpperCase() == 'PM';
						const h = parseInt(aResult.H || aResult.G || 0, 10);
						if (bPM) {
							aResult.HH = h + (h == 12 ? 0 : 12);
						} else {
							aResult.HH = h < 12 ? h : 0;
						}
					} else {
						aResult.HH = parseInt(aResult.HH || aResult.GG || 0, 10);
					}
					if (isNaN(aResult.SS)) {
						aResult.SS = 0;
					}
					if (bUTC) {
						d.setUTCHours(aResult.HH, aResult.MI, aResult.SS);
					} else {
						d.setHours(aResult.HH, aResult.MI, aResult.SS);
					}
				}
				return d;
			}
		}
		return null;
	}

	BX$2.CHint = function (params) {
		if (BX$2.CHint.cssLoaded === false) {
			load(['/bitrix/js/main/core/css/core_hint.css']);
			BX$2.CHint.cssLoaded = true;
		}
		this.PARENT = resolve(params.parent);
		this.HINT = params.hint;
		this.HINT_TITLE = params.title;
		this.PARAMS = {};
		for (const i in this.defaultSettings) {
			if (params[i] == null) {
				this.PARAMS[i] = this.defaultSettings[i];
			} else {
				this.PARAMS[i] = params[i];
			}
		}
		if (params.id != null) {
			this.ID = params.id;
		}
		this.timer = null;
		this.bInited = false;
		this.msover = true;
		if (this.PARAMS.showOnce) {
			this.__show();
			this.msover = false;
			this.timer = setTimeout(proxy(this.__hide, this), this.PARAMS.hide_timeout);
		} else if (this.PARENT) {
			BX$2.bind(this.PARENT, 'mouseover', proxy(this.Show, this));
			BX$2.bind(this.PARENT, 'mouseout', proxy(this.Hide, this));
		}
	};
	BX$2.CHint.cssLoaded = false;
	BX$2.CHint.openHints = new Set();
	BX$2.CHint.globalDisabled = false;
	BX$2.CHint.handleMenuOpen = function () {
		BX$2.CHint.globalDisabled = true;
		BX$2.CHint.openHints.forEach(function (openHint) {
			openHint.__hide_immediately();
		});
	};
	BX$2.CHint.handleMenuClose = function () {
		BX$2.CHint.globalDisabled = false;
	};
	BX$2.CHint.prototype.defaultSettings = {
		show_timeout: 1000,
		hide_timeout: 500,
		dx: 2,
		showOnce: false,
		preventHide: true,
		min_width: 250
	};
	BX$2.CHint.prototype.CreateParent = function (element, params) {
		if (this.PARENT) {
			BX$2.unbind(this.PARENT, 'mouseover', proxy(this.Show, this));
			BX$2.unbind(this.PARENT, 'mouseout', proxy(this.Hide, this));
		}
		if (!params) {
			params = {};
		}
		let type = 'icon';
		if (params.type && (params.type == 'link' || params.type == 'icon')) {
			type = params.type;
		}
		if (element) {
			type = 'element';
		}
		if (type == 'icon') {
			element = BX$2.create('IMG', {
				props: {
					src: params.iconSrc ? params.iconSrc : '/bitrix/js/main/core/images/hint.gif'
				}
			});
		} else if (type == 'link') {
			element = BX$2.create('A', {
				props: {
					href: 'javascript:void(0)'
				},
				html: '[?]'
			});
		}
		this.PARENT = element;
		BX$2.bind(this.PARENT, 'mouseover', proxy(this.Show, this));
		BX$2.bind(this.PARENT, 'mouseout', proxy(this.Hide, this));
		return this.PARENT;
	};
	BX$2.CHint.prototype.Show = function () {
		this.msover = true;
		if (this.timer != null) {
			clearTimeout(this.timer);
		}
		this.timer = setTimeout(proxy(this.__show, this), this.PARAMS.show_timeout);
	};
	BX$2.CHint.prototype.Hide = function () {
		this.msover = false;
		if (this.timer != null) {
			clearTimeout(this.timer);
		}
		this.timer = setTimeout(proxy(this.__hide, this), this.PARAMS.hide_timeout);
	};
	BX$2.CHint.prototype.__show = function () {
		if (!this.msover || this.disabled || BX$2.CHint.globalDisabled) {
			return;
		}
		if (!this.bInited) {
			this.Init();
		}
		if (this.prepareAdjustPos()) {
			this.DIV.style.display = 'block';
			BX$2.ZIndexManager.bringToFront(this.DIV);
			this.adjustPos();
			BX$2.CHint.openHints.add(this);
			BX$2.bind(window, 'scroll', proxy(this.__onscroll, this));
			if (this.PARAMS.showOnce) {
				this.timer = setTimeout(proxy(this.__hide, this), this.PARAMS.hide_timeout);
			}
		}
	};
	BX$2.CHint.prototype.__onscroll = function () {
		if (!BX$2.admin || !BX$2.admin.panel || !BX$2.admin.panel.isFixed()) {
			return;
		}
		if (this.scrollTimer) {
			clearTimeout(this.scrollTimer);
		}
		this.DIV.style.display = 'none';
		this.scrollTimer = setTimeout(proxy(this.Reopen, this), this.PARAMS.show_timeout);
	};
	BX$2.CHint.prototype.Reopen = function () {
		if (this.timer != null) {
			clearTimeout(this.timer);
		}
		this.timer = setTimeout(proxy(this.__show, this), 50);
	};
	BX$2.CHint.prototype.__hide = function () {
		if (this.msover) {
			return;
		}
		if (!this.bInited) {
			return;
		}
		BX$2.unbind(window, 'scroll', proxy(this.Reopen, this));
		BX$2.CHint.openHints.delete(this);
		if (this.PARAMS.showOnce) {
			this.Destroy();
		} else {
			this.DIV.style.display = 'none';
		}
	};
	BX$2.CHint.prototype.__hide_immediately = function () {
		this.msover = false;
		this.__hide();
	};
	BX$2.CHint.prototype.Init = function () {
		this.DIV = document.body.appendChild(BX$2.create('DIV', {
			props: {
				className: 'bx-panel-tooltip'
			},
			style: {
				display: 'none',
				position: 'absolute',
				visibility: 'hidden'
			},
			children: [this.CONTENT = BX$2.create('DIV', {
				props: {
					className: 'bx-panel-tooltip-content'
				},
				children: [BX$2.create('DIV', {
					props: {
						className: 'bx-panel-tooltip-underlay'
					},
					children: [BX$2.create('DIV', {
						props: {
							className: 'bx-panel-tooltip-underlay-bg'
						}
					})]
				})]
			})]
		}));
		BX$2.ZIndexManager.register(this.DIV);
		if (this.ID) {
			this.CONTENT.insertBefore(BX$2.create('A', {
				attrs: {
					href: 'javascript:void(0)'
				},
				props: {
					className: 'bx-panel-tooltip-close'
				},
				events: {
					click: delegate(this.Close, this)
				}
			}), this.CONTENT.firstChild);
		}
		if (this.HINT_TITLE) {
			this.CONTENT.appendChild(BX$2.create('DIV', {
				props: {
					className: 'bx-panel-tooltip-title'
				},
				text: this.HINT_TITLE
			}));
		}
		if (this.HINT) {
			this.CONTENT_TEXT = this.CONTENT.appendChild(BX$2.create('DIV', {
				props: {
					className: 'bx-panel-tooltip-text'
				}
			})).appendChild(BX$2.create('SPAN', {
				html: this.HINT
			}));
		}
		if (this.PARAMS.preventHide) {
			BX$2.bind(this.DIV, 'mouseout', proxy(this.Hide, this));
			BX$2.bind(this.DIV, 'mouseover', proxy(this.Show, this));
		}
		this.bInited = true;
	};
	BX$2.CHint.prototype.setContent = function (content) {
		this.HINT = content;
		if (this.CONTENT_TEXT) {
			this.CONTENT_TEXT.innerHTML = this.HINT;
		} else {
			this.CONTENT_TEXT = this.CONTENT.appendChild(BX$2.create('DIV', {
				props: {
					className: 'bx-panel-tooltip-text'
				}
			})).appendChild(BX$2.create('SPAN', {
				html: this.HINT
			}));
		}
	};
	BX$2.CHint.prototype.prepareAdjustPos = function () {
		this._wnd = {
			scrollPos: BX$2.GetWindowScrollPos(),
			scrollSize: BX$2.GetWindowScrollSize()
		};
		return BX$2.style(this.PARENT, 'display') != 'none';
	};
	BX$2.CHint.prototype.getAdjustPos = function () {
		const res = {};
		const pos = BX$2.pos(this.PARENT);
		let min_top = 0;
		res.top = pos.bottom + this.PARAMS.dx;
		if (BX$2.admin && BX$2.admin.panel.DIV) {
			min_top = BX$2.admin.panel.DIV.offsetHeight + this.PARAMS.dx;
			if (BX$2.admin.panel.isFixed()) {
				min_top += this._wnd.scrollPos.scrollTop;
			}
		}
		if (res.top < min_top) {
			res.top = min_top;
		} else if (res.top + this.DIV.offsetHeight > this._wnd.scrollSize.scrollHeight) {
			res.top = pos.top - this.PARAMS.dx - this.DIV.offsetHeight;
		}
		res.left = pos.left;
		if (pos.left >= this.PARAMS.dx) {
			const floatWidth = this.DIV.offsetWidth;
			const max_left = this._wnd.scrollSize.scrollWidth - floatWidth - this.PARAMS.dx;
			if (res.left > max_left) {
				res.left = max_left;
			}
		}
		return res;
	};
	BX$2.CHint.prototype.adjustWidth = function () {
		if (this.bWidthAdjusted) {
			return;
		}
		let w = this.DIV.offsetWidth;
		const h = this.DIV.offsetHeight;
		if (w > this.PARAMS.min_width) {
			w = Math.round(Math.sqrt(1.618 * w * h));
		}
		if (w < this.PARAMS.min_width) {
			w = this.PARAMS.min_width;
		}
		this.DIV.style.width = `${w}px`;
		if (this._adjustWidthInt) {
			clearInterval(this._adjustWidthInt);
		}
		this._adjustWidthInt = setInterval(delegate(this._adjustWidthInterval, this), 5);
		this.bWidthAdjusted = true;
	};
	BX$2.CHint.prototype._adjustWidthInterval = function () {
		if (!this.DIV || this.DIV.style.display == 'none') {
			clearInterval(this._adjustWidthInt);
		}
		const dW = 20;
		const maxWidth = 1500;
		const w = this.DIV.offsetWidth;
		const w1 = this.CONTENT_TEXT.offsetWidth;
		if (w > 0 && w1 > 0 && w - w1 < dW && w < maxWidth) {
			this.DIV.style.width = `${w + dW}px`;
			return;
		}
		clearInterval(this._adjustWidthInt);
	};
	BX$2.CHint.prototype.adjustPos = function () {
		this.adjustWidth();
		const pos = this.getAdjustPos();
		this.DIV.style.top = `${pos.top}px`;
		this.DIV.style.left = `${pos.left}px`;
	};
	BX$2.CHint.prototype.Close = function () {
		if (this.ID && BX$2.WindowManager) {
			BX$2.WindowManager.saveWindowOptions(this.ID, {
				display: 'off'
			});
		}
		this.__hide_immediately();
		this.Destroy();
	};
	BX$2.CHint.prototype.Destroy = function () {
		if (this.PARENT) {
			BX$2.unbind(this.PARENT, 'mouseover', proxy(this.Show, this));
			BX$2.unbind(this.PARENT, 'mouseout', proxy(this.Hide, this));
		}
		if (this.DIV) {
			BX$2.unbind(this.DIV, 'mouseover', proxy(this.Show, this));
			BX$2.unbind(this.DIV, 'mouseout', proxy(this.Hide, this));
			BX$2.ZIndexManager.unregister(this.DIV);
			BX$2.cleanNode(this.DIV, true);
		}
	};
	BX$2.CHint.prototype.enable = function () {
		this.disabled = false;
	};
	BX$2.CHint.prototype.disable = function () {
		this.__hide_immediately();
		this.disabled = true;
	};
	function hint(el, hint_title, hint_html, hint_id) {
		if (hint_html == null) {
			hint_html = hint_title;
			hint_title = '';
		}
		if (el.BXHINT == null) {
			el.BXHINT = new BX$2.CHint({
				parent: el,
				hint: hint_html,
				title: hint_title,
				id: hint_id
			});
			el.BXHINT.Show();
		}
	}
	function hint_replace(el, hint_title, hint_html) {
		if (hint_html == null) {
			hint_html = hint_title;
			hint_title = '';
		}
		if (!el || !el.parentNode || !hint_html) {
			return null;
		}
		const obHint = new BX$2.CHint({
			hint: hint_html,
			title: hint_title
		});
		obHint.CreateParent();
		el.parentNode.insertBefore(obHint.PARENT, el);
		el.parentNode.removeChild(el);
		obHint.PARENT.style.marginLeft = '5px';
		return el;
	}

	const validation = {
		checkIfEmail(s) {
			const atom = "[=a-z0-9_+~'!$&*^`|#%/?{}-]";
			return new RegExp(`^\\s*${atom}+(\\.${atom}+)*@([a-z0-9-]+\\.)+[a-z0-9-]{2,20}\\s*$`, 'i').test(s);
		},
		checkIfPhone(s) {
			const regexp = new RegExp(typeof BX$2.PhoneNumber === 'undefined' ? BX$2.PhoneNumber.getValidNumberPattern()
			: '^\\s*\\+?\s*[0-9(-)\\s]+\\s*$', 'i');
			return regexp.test(s);
		}
	};

	const convert = {
		toNumber(value) {
			if (type.isNumber(value)) {
				return value;
			}
			value = Number(value);
			return !isNaN(value) ? value : 0;
		},
		nodeListToArray(nodes) {
			try {
				return Array.prototype.slice.call(nodes, 0);
			} catch (ex) {
				const ary = [];
				for (let i = 0, l = nodes.length; i < l; i++) {
					ary.push(nodes[i]);
				}
				return ary;
			}
		}
	};

	const selectUtils = {
		addNewOption(oSelect, opt_value, opt_name, do_sort, check_unique) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				const n = oSelect.length;
				if (check_unique !== false) {
					for (let i = 0; i < n; i++) {
						if (oSelect[i].value == opt_value) {
							return;
						}
					}
				}
				oSelect.options[n] = new Option(opt_name, opt_value, false, false);
			}
			if (do_sort === true) {
				this.sortSelect(oSelect);
			}
		},
		deleteOption(oSelect, opt_value) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				for (let i = 0; i < oSelect.length; i++) {
					if (oSelect[i].value == opt_value) {
						oSelect.remove(i);
						break;
					}
				}
			}
		},
		deleteSelectedOptions(oSelect) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				let i = 0;
				while (i < oSelect.length) {
					if (oSelect[i].selected) {
						oSelect[i].selected = false;
						oSelect.remove(i);
					} else {
						i++;
					}
				}
			}
		},
		deleteAllOptions(oSelect) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				for (let i = oSelect.length - 1; i >= 0; i--) {
					oSelect.remove(i);
				}
			}
		},
		optionCompare(record1, record2) {
			const value1 = record1.optText.toLowerCase();
			const value2 = record2.optText.toLowerCase();
			if (value1 > value2) {
				return 1;
			}
			if (value1 < value2) {
				return -1;
			}
			return 0;
		},
		sortSelect(oSelect) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				const myOptions = [];
				let n = oSelect.options.length;
				let i;
				for (i = 0; i < n; i++) {
					myOptions[i] = {
						optText: oSelect[i].text,
						optValue: oSelect[i].value
					};
				}
				myOptions.sort(this.optionCompare);
				oSelect.length = 0;
				n = myOptions.length;
				for (i = 0; i < n; i++) {
					oSelect[i] = new Option(myOptions[i].optText, myOptions[i].optValue, false, false);
				}
			}
		},
		selectAllOptions(oSelect) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				const n = oSelect.length;
				for (let i = 0; i < n; i++) {
					oSelect[i].selected = true;
				}
			}
		},
		selectOption(oSelect, opt_value) {
			oSelect = resolve(oSelect);
			if (oSelect) {
				const n = oSelect.length;
				for (let i = 0; i < n; i++) {
					oSelect[i].selected = oSelect[i].value == opt_value;
				}
			}
		},
		addSelectedOptions(oSelect, to_select_id, check_unique, do_sort) {
			oSelect = resolve(oSelect);
			if (!oSelect) {
				return;
			}
			const n = oSelect.length;
			for (let i = 0; i < n; i++) {
				if (oSelect[i].selected) {
					this.addNewOption(to_select_id, oSelect[i].value, oSelect[i].text, do_sort, check_unique);
				}
			}
		},
		moveOptionsUp(oSelect) {
			oSelect = resolve(oSelect);
			if (!oSelect) {
				return;
			}
			const n = oSelect.length;
			for (let i = 0; i < n; i++) {
				if (oSelect[i].selected && i > 0 && oSelect[i - 1].selected == false) {
					const option = new Option(oSelect[i].text, oSelect[i].value);
					oSelect[i] = new Option(oSelect[i - 1].text, oSelect[i - 1].value);
					oSelect[i].selected = false;
					oSelect[i - 1] = option;
					oSelect[i - 1].selected = true;
				}
			}
		},
		moveOptionsDown(oSelect) {
			oSelect = resolve(oSelect);
			if (!oSelect) {
				return;
			}
			const n = oSelect.length;
			for (let i = n - 1; i >= 0; i--) {
				if (oSelect[i].selected && i < n - 1 && oSelect[i + 1].selected == false) {
					const option = new Option(oSelect[i].text, oSelect[i].value);
					oSelect[i] = new Option(oSelect[i + 1].text, oSelect[i + 1].value);
					oSelect[i].selected = false;
					oSelect[i + 1] = option;
					oSelect[i + 1].selected = true;
				}
			}
		}
	};

	function bitrix_sessid() {
		return BX$2.message('bitrix_sessid');
	}
	function submit(obForm, action_name, action_value, onAfterSubmit) {
		action_name = action_name || 'save';
		if (!obForm[`BXFormSubmit_${action_name}`]) {
			obForm[`BXFormSubmit_${action_name}`] = obForm.appendChild(BX$2.create('INPUT', {
				props: {
					type: 'submit',
					name: action_name,
					value: action_value || 'Y'
				},
				style: {
					display: 'none'
				}
			}));
		}
		if (obForm.sessid) {
			obForm.sessid.value = bitrix_sessid();
		}
		setTimeout(delegate(function () {
			fireEvent(this, 'click');
			if (onAfterSubmit) {
				onAfterSubmit();
			}
		}, obForm[`BXFormSubmit_${action_name}`]), 10);
	}

	addCustomEvent('onMenuOpen', BX$2.CHint.handleMenuOpen);
	addCustomEvent('onMenuClose', BX$2.CHint.handleMenuClose);
	ready(DoNothing);
	browser.addGlobalClass();

	let tempDefaultConfig = {};
	const defaultConfig = {
		method: 'GET',
		dataType: 'html',
		timeout: 0,
		async: true,
		processData: true,
		scriptsRunFirst: false,
		emulateOnload: true,
		skipAuthCheck: false,
		start: true,
		cache: true,
		preparePost: true,
		headers: false,
		lsTimeout: 30,
		lsForce: false
	};
	const loadedScripts = {};
	const r = {
		url_utf: /[^\x1C-\xAC]+/g,
		script_self: /\/bitrix\/js\/main\/core\/core(_ajax)*.js$/i,
		script_self_window: /\/bitrix\/js\/main\/core\/core_window.js$/i,
		script_self_admin: /\/bitrix\/js\/main\/core\/core_admin.js$/i,
		script_onload: /window.onload/g
	};
	const getLastContentTypeHeader = function (headers) {
		if (!BX$2.Type.isArray(headers)) {
			return null;
		}
		const lastHeader = headers
		.filter(header => {
			return header.name === 'Content-Type';
		}).pop();
		return lastHeader ? lastHeader.value : null;
	};
	const ajax = function (config) {
		let status;
		if (!config || !config.url || !BX$2.type.isString(config.url)) {
			return false;
		}
		for (const i in tempDefaultConfig) {
			if (typeof config[i] === 'undefined') {
				config[i] = tempDefaultConfig[i];
			}
		}
		tempDefaultConfig = {};
		for (const i in defaultConfig) {
			if (typeof config[i] === 'undefined') {
				config[i] = defaultConfig[i];
			}
		}
		config.method = config.method.toUpperCase();
		if (!BX$2.localStorage) {
			config.lsId = null;
		}
		if (BX$2.browser.IsIE()) {
			let result = r.url_utf.exec(config.url);
			if (result) {
				do {
					config.url = config.url.replace(result, BX$2.util.urlencode(result));
					result = r.url_utf.exec(config.url);
				} while (result);
			}
		}
		if (config.dataType == 'json') {
			config.emulateOnload = false;
		}
		if (!config.cache && config.method == 'GET') {
			config.url = BX$2.ajax._uncache(config.url);
		}
		if (config.method == 'POST') {
			if (config.preparePost) {
				config.data = BX$2.ajax.prepareData(config.data);
			} else if (getLastContentTypeHeader(config.headers) === 'application/json') {
				const isJson = BX$2.Type.isPlainObject(config.data) || BX$2.Type.isString(config.data) || BX$2.Type.isNumber(config.data) || BX$2.Type.isBoolean(config.data) || BX$2.Type.isArray(config.data);
				if (isJson) {
					config.data = JSON.stringify(config.data);
				}
			}
		}
		let bXHR = true;
		if (config.lsId && !config.lsForce) {
			const v = BX$2.localStorage.get('ajax-' + config.lsId);
			if (v !== null) {
				bXHR = false;
				const lsHandler = function (lsData) {
					if (lsData.key == 'ajax-' + config.lsId && lsData.value != 'BXAJAXWAIT') {
						const data = lsData.value;
						const bRemove = !!lsData.oldValue && data == null;
						if (!bRemove) {
							BX$2.ajax.__run(config, data);
						} else if (config.onfailure) {
							config.onfailure('timeout');
						}
						BX$2.removeCustomEvent('onLocalStorageChange', lsHandler);
					}
				};
				if (v == 'BXAJAXWAIT') {
					BX$2.addCustomEvent('onLocalStorageChange', lsHandler);
				} else {
					setTimeout(() => {
						lsHandler({
							key: 'ajax-' + config.lsId,
							value: v
						});
					}, 10);
				}
			}
		}
		if (bXHR) {
			config.xhr = BX$2.ajax.xhr();
			if (!config.xhr) {
				return undefined;
			}
			if (config.lsId) {
				BX$2.localStorage.set('ajax-' + config.lsId, 'BXAJAXWAIT', config.lsTimeout);
			}
			if (BX$2.Type.isFunction(config.onprogress)) {
				BX$2.bind(config.xhr, 'progress', config.onprogress);
			}
			if (BX$2.Type.isFunction(config.onprogressupload) && config.xhr.upload) {
				BX$2.bind(config.xhr.upload, 'progress', config.onprogressupload);
			}
			config.xhr.open(config.method, config.url, config.async);
			if (!config.skipBxHeader && !BX$2.ajax.isCrossDomain(config.url)) {
				config.xhr.setRequestHeader('Bx-ajax', 'true');
			}
			if (config.method == 'POST' && config.preparePost) {
				config.xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
			}
			if (typeof config.headers === 'object') {
				for (let i = 0; i < config.headers.length; i++) {
					config.xhr.setRequestHeader(config.headers[i].name, config.headers[i].value);
				}
			}
			let bRequestCompleted = false;
			const onreadystatechange = config.xhr.onreadystatechange = function (additional) {
				if (bRequestCompleted) {
					return;
				}
				if (additional === 'timeout') {
					if (config.onfailure) {
						config.onfailure('timeout', '', config);
					}
					BX$2.onCustomEvent(config.xhr, 'onAjaxFailure', ['timeout', '', config]);
					config.xhr.onreadystatechange = BX$2.DoNothing;
					config.xhr.abort();
					if (config.async) {
						config.xhr = null;
					}
				} else if (config.xhr.readyState == 4 || additional == 'run') {
					status = BX$2.ajax.xhrSuccess(config.xhr) ? 'success' : 'error';
					bRequestCompleted = true;
					config.xhr.onreadystatechange = BX$2.DoNothing;
					if (status == 'success') {
						const authHeader = !!config.skipAuthCheck || BX$2.ajax.isCrossDomain(config.url) ? false : config.xhr.getResponseHeader('X-Bitrix-Ajax-Status');
						if (!!authHeader && authHeader == 'Authorize') {
							if (config.onfailure) {
								config.onfailure('auth', config.xhr.status, config);
							}
							BX$2.onCustomEvent(config.xhr, 'onAjaxFailure', ['auth', config.xhr.status, config]);
						} else {
							const data = config.xhr.responseText;
							if (config.lsId) {
								BX$2.localStorage.set('ajax-' + config.lsId, data, config.lsTimeout);
							}
							BX$2.ajax.__run(config, data);
						}
					} else {
						if (config.onfailure) {
							config.onfailure('status', config.xhr.status, config);
						}
						BX$2.onCustomEvent(config.xhr, 'onAjaxFailure', ['status', config.xhr.status, config]);
					}
					if (config.async) {
						config.xhr = null;
					}
				}
			};
			if (config.async && config.timeout > 0) {
				setTimeout(() => {
					if (config.xhr && !bRequestCompleted) {
						onreadystatechange('timeout');
					}
				}, config.timeout * 1000);
			}
			if (config.start) {
				config.xhr.send(config.data);
				if (!config.async) {
					onreadystatechange('run');
				}
			}
			return config.xhr;
		}
		return undefined;
	};
	ajax.xhr = function () {
		if (window.XMLHttpRequest) {
			try {
				return new XMLHttpRequest();
			} catch (e) {}
		} else if (window.ActiveXObject) {
			const ActiveXObject = window.ActiveXObject;
			try {
				return new ActiveXObject('Msxml2.XMLHTTP.6.0');
			} catch (e) {}
			try {
				return new ActiveXObject('Msxml2.XMLHTTP.3.0');
			} catch (e) {}
			try {
				return new ActiveXObject('Msxml2.XMLHTTP');
			} catch (e) {}
			try {
				return new ActiveXObject('Microsoft.XMLHTTP');
			} catch (e) {}
			throw new Error('This browser does not support XMLHttpRequest.');
		}
		return null;
	};
	ajax.isCrossDomain = function (url, location) {
		location = location || window.location;
		if (url.indexOf('//') === 0) {
			url = location.protocol + url;
		}
		if (url.indexOf('http') !== 0) {
			return false;
		}
		const link = window.document.createElement('a');
		link.href = url;
		return link.protocol !== location.protocol || link.hostname !== location.hostname || BX$2.ajax.getHostPort(link.protocol, link.host) !== BX$2.ajax.getHostPort(location.protocol, location.host);
	};
	ajax.getHostPort = function (protocol, host) {
		const match = /:(\d+)$/.exec(host);
		if (match) {
			return match[1];
		}
		if (protocol === 'http:') {
			return '80';
		} else if (protocol === 'https:') {
			return '443';
		}
		return '';
	};
	ajax.__prepareOnload = function (scripts, ajax_session) {
		if (scripts.length > 0) {
			BX$2.ajax['onload_' + ajax_session] = null;
			for (let i = 0, len = scripts.length; i < len; i++) {
				if (scripts[i].isInternal) {
					scripts[i].JS = scripts[i].JS.replace(r.script_onload, 'BX.ajax.onload_' + ajax_session);
				}
			}
		}
		BX$2.CaptureEventsGet();
		BX$2.CaptureEvents(window, 'load');
	};
	ajax.__runOnload = function (ajax_session) {
		if (BX$2.ajax['onload_' + ajax_session] != null) {
			BX$2.ajax['onload_' + ajax_session].apply(window);
			BX$2.ajax['onload_' + ajax_session] = null;
		}
		const h = BX$2.CaptureEventsGet();
		if (h) {
			for (let i = 0; i < h.length; i++) {
				h[i].apply(window);
			}
		}
	};
	ajax.__run = function (config, data) {
		if (!config.processData) {
			if (config.onsuccess) {
				config.onsuccess(data);
			}
			BX$2.onCustomEvent(config.xhr, 'onAjaxSuccess', [data, config]);
		} else {
			data = BX$2.ajax.processRequestData(data, config);
		}
	};
	ajax._onParseJSONFailure = function (data) {
		this.jsonFailure = true;
		this.jsonResponse = data;
		this.jsonProactive = String(data).startsWith('[WAF]');
	};
	ajax.processRequestData = function (data, config) {
		let result;
		let scripts = [];
		let styles = [];
		let registrations = {};
		switch (config.dataType.toUpperCase()) {
			case 'JSON':
				{
					const context = config.xhr || {};
					BX$2.addCustomEvent(context, 'onParseJSONFailure', BX$2.proxy(BX$2.ajax._onParseJSONFailure, config));
					result = BX$2.parseJSON(data, context);
					BX$2.removeCustomEvent(context, 'onParseJSONFailure', BX$2.proxy(BX$2.ajax._onParseJSONFailure, config));
					if (!!result && BX$2.type.isArray(result.bxjs)) {
						for (let i = 0; i < result.bxjs.length; i++) {
							if (BX$2.type.isNotEmptyString(result.bxjs[i])) {
								scripts.push({
									isInternal: false,
									JS: result.bxjs[i],
									bRunFirst: config.scriptsRunFirst
								});
							} else {
								scripts.push(result.bxjs[i]);
							}
						}
					}
					if (!!result && BX$2.type.isArray(result.bxcss)) {
						styles = result.bxcss;
					}
					break;
				}
			case 'SCRIPT':
				scripts.push({
					isInternal: true,
					JS: data,
					bRunFirst: config.scriptsRunFirst
				});
				result = data;
				break;
			default:
				{
					const ob = BX$2.processHTML(data, config.scriptsRunFirst);
					result = ob.HTML;
					scripts = ob.SCRIPT;
					styles = ob.STYLE;
					registrations = ob.REGISTRATIONS;
					break;
				}
		}
		if (styles.length > 0) {
			BX$2.loadCSS(styles);
		}
		let ajax_session = null;
		if (config.emulateOnload) {
			ajax_session = parseInt(String(Math.random() * 1000000));
			BX$2.ajax.__prepareOnload(scripts, ajax_session);
		}
		const cb = BX$2.defer(() => {
			if (config.emulateOnload) {
				BX$2.ajax.__runOnload(ajax_session);
			}
			BX$2.onCustomEvent(config.xhr, 'onAjaxSuccessFinish', [config]);
		});
		try {
			if (config.jsonFailure) {
				throw {
					type: 'json_failure',
					data: config.jsonResponse,
					bProactive: config.jsonProactive
				};
			}
			config.scripts = scripts;
			BX$2.ajax.processScripts(config.scripts, true);
			if (config.onsuccess) {
				config.onsuccess(result);
			}
			BX$2.onCustomEvent(config.xhr, 'onAjaxSuccess', [result, config]);
			BX$2.ajax.processScripts(config.scripts, false, cb, () => {
				Object.entries(registrations).forEach(([name, namespace]) => {
					BX$2.Runtime.registerExtension({
						name,
						namespace
					});
				});
			});
		} catch (e) {
			if (config.onfailure) {
				config.onfailure('processing', e);
			}
			BX$2.onCustomEvent(config.xhr, 'onAjaxFailure', ['processing', e, config]);
		}
	};
	ajax.processScripts = function (scripts, bRunFirst, cb, beforeInline) {
		let scriptsExt = [];
		let scriptsInt = '';
		cb = cb || BX$2.DoNothing;
		const loadedAssets = scripts[LOADED_ASSETS_KEY];
		const marksLoadedAssets = Boolean(loadedAssets) && (typeof bRunFirst === 'undefined' || Boolean(bRunFirst) === loadedAssets.runFirst);
		for (let i = 0, length = scripts.length; i < length; i++) {
			if (typeof bRunFirst !== 'undefined' && bRunFirst != !!scripts[i].bRunFirst) {
				continue;
			}
			if (scripts[i].isInternal) {
				scriptsInt += ';' + scripts[i].JS;
			} else {
				scriptsExt.push(scripts[i].JS);
			}
		}
		scriptsExt = BX$2.util.array_unique(scriptsExt);
		const inlineScripts = function () {
			if (marksLoadedAssets && !loadedAssets.applied) {
				loadedAssets.applied = true;
				applyLoadedAssets(loadedAssets.lists);
			}
			beforeInline?.();
			if (scriptsInt.length > 0) {
				BX$2.evalGlobal(scriptsInt);
			}
		};
		if (scriptsExt.length > 0) {
			BX$2.load(scriptsExt, () => {
				inlineScripts();
				cb();
			});
		} else {
			inlineScripts();
			cb();
		}
	};
	ajax.prepareData = function (arData, prefix) {
		let data = '';
		if (BX$2.type.isString(arData)) {
			data = arData;
		} else if (arData != null) {
			for (const i in arData) {
				if (arData.hasOwnProperty(i)) {
					if (data.length > 0) {
						data += '&';
					}
					let name = BX$2.util.urlencode(i);
					if (prefix) {
						name = prefix + '[' + name + ']';
					}
					if (typeof arData[i] === 'object') {
						data += BX$2.ajax.prepareData(arData[i], name);
					} else {
						data += name + '=' + BX$2.util.urlencode(arData[i]);
					}
				}
			}
		}
		return data;
	};
	ajax.xhrSuccess = function (xhr) {
		return xhr.status >= 200 && xhr.status < 300 || xhr.status === 304 || xhr.status === 1223 || xhr.status === 0;
	};
	ajax.Setup = function (config, bTemp) {
		bTemp = !!bTemp;
		for (const i in config) {
			if (bTemp) {
				tempDefaultConfig[i] = config[i];
			} else {
				defaultConfig[i] = config[i];
			}
		}
	};
	ajax.replaceLocalStorageValue = function (lsId, data, ttl) {
		if (BX$2.localStorage) {
			BX$2.localStorage.set('ajax-' + lsId, data, ttl);
		}
	};
	ajax._uncache = function (url) {
		return url + ((url.indexOf('?') !== -1 ? '&' : '?') + '_=' + Date.now());
	};
	ajax.get = function (url, data, callback) {
		if (BX$2.type.isFunction(data)) {
			callback = data;
			data = '';
		}
		data = BX$2.ajax.prepareData(data);
		if (data) {
			url += (url.indexOf('?') !== -1 ? '&' : '?') + data;
			data = '';
		}
		return BX$2.ajax({
			method: 'GET',
			dataType: 'html',
			url,
			data: '',
			onsuccess: callback
		});
	};
	ajax.getCaptcha = function (callback) {
		return BX$2.ajax.loadJSON('/bitrix/tools/ajax_captcha.php', callback);
	};
	ajax.insertToNode = function (url, node) {
		node = resolve(node);
		if (node) {
			const eventArgs = {
				cancel: false
			};
			BX$2.onCustomEvent('onAjaxInsertToNode', [{
				url,
				node,
				eventArgs
			}]);
			if (eventArgs.cancel === true) {
				return undefined;
			}
			let show = null;
			if (!tempDefaultConfig.denyShowWait) {
				show = BX$2.showWait(node);
				delete tempDefaultConfig.denyShowWait;
			}
			return BX$2.ajax.get(url, data => {
				node.innerHTML = data;
				BX$2.closeWait(node, show);
			});
		}
		return undefined;
	};
	ajax.post = function (url, data, callback) {
		data = BX$2.ajax.prepareData(data);
		return BX$2.ajax({
			method: 'POST',
			dataType: 'html',
			url,
			data,
			onsuccess: callback
		});
	};
	ajax.promise = function (config) {
		const result = new BX$2.Promise();
		config.onsuccess = function (data) {
			result.fulfill(data);
		};
		config.onfailure = function (reason, httpStatus, failedConfig) {
			const ajaxConfig = failedConfig || config;
			result.reject({
				reason,
				data: httpStatus,
				ajaxConfig,
				xhr: ajaxConfig.xhr
			});
		};
		const xhr = BX$2.ajax(config);
		if (xhr) {
			if (typeof config.onrequeststart === 'function') {
				config.onrequeststart(xhr);
			}
		} else {
			result.reject({
				reason: 'init',
				data: false
			});
		}
		return result;
	};
	ajax.loadScriptAjax = function (script_src, callback, bPreload) {
		if (BX$2.type.isArray(script_src)) {
			for (let i = 0, len = script_src.length; i < len; i++) {
				BX$2.ajax.loadScriptAjax(script_src[i], callback, bPreload);
			}
		} else {
			const script_src_test = script_src.replace(/\.js\?.*/, '.js');
			if (r.script_self.test(script_src_test)) {
				return undefined;
			}
			if (r.script_self_window.test(script_src_test) && BX$2.CWindow) {
				return undefined;
			}
			if (r.script_self_admin.test(script_src_test) && BX$2.admin) {
				return undefined;
			}
			if (typeof loadedScripts[script_src_test] === 'undefined') {
				if (bPreload) {
					loadedScripts[script_src_test] = '';
					return BX$2.loadScript(script_src);
				} else {
					return BX$2.ajax({
						url: script_src,
						method: 'GET',
						dataType: 'script',
						processData: true,
						emulateOnload: false,
						scriptsRunFirst: true,
						async: false,
						start: true,
						onsuccess(result) {
							loadedScripts[script_src_test] = result;
							if (callback) {
								callback(result);
							}
						}
					});
				}
			} else if (callback) {
				callback(loadedScripts[script_src_test]);
			}
		}
		return undefined;
	};
	ajax.loadJSON = function (url, data, callback, callback_failure) {
		if (BX$2.type.isFunction(data)) {
			callback_failure = callback;
			callback = data;
			data = '';
		}
		data = BX$2.ajax.prepareData(data);
		if (data) {
			url += (url.indexOf('?') !== -1 ? '&' : '?') + data;
			data = '';
		}
		return BX$2.ajax({
			method: 'GET',
			dataType: 'json',
			url,
			onsuccess: callback,
			onfailure: callback_failure
		});
	};

	const isValidAnalyticsData = function (analytics) {
		if (!BX$2.Type.isPlainObject(analytics)) {
			console.error('BX.ajax: {analytics} must be an object.');
			return false;
		}
		const requiredFields = ['event', 'tool', 'category'];
		for (const field of requiredFields) {
			if (!BX$2.Type.isStringFilled(analytics[field])) {
				console.error(`BX.ajax: The "${field}" property in the "analytics" object must be a non-empty string.`);
				return false;
			}
		}
		const additionalFields = ['p1', 'p2', 'p3', 'p4', 'p5'];
		for (const field of additionalFields) {
			const value = analytics[field];
			if (!BX$2.Type.isStringFilled(value)) {
				continue;
			}
			if (value.split('_').length > 2) {
				console.error(`BX.ajax: The "${field}" property (${value}) in the "analytics" object must be a string containing a single underscore.`);
				return false;
			}
		}
		return true;
	};
	const processAnalyticsDataToGetParameters = function (config) {
		const getParameters = {};
		if (BX$2.Type.isStringFilled(config.analyticsLabel) || BX$2.Type.isPlainObject(config.analyticsLabel)) {
			getParameters.analyticsLabel = config.analyticsLabel;
		}
		if (BX$2.Type.isPlainObject(config.analytics)) {
			if (config.analyticsLabel) {
				delete getParameters.analyticsLabel;
				console.error('BX.ajax: Only {analytics} or {analyticsLabel} should be used. If both are present, {analyticsLabel} will be ignored.');
			}
			if (isValidAnalyticsData(config.analytics)) {
				getParameters.st = config.analytics;
			} else {
				console.error('BX.ajax: {analytics} is invalid and is skipped.');
			}
		}
		return getParameters;
	};
	const prepareAjaxGetParameters = function (config) {
		let getParameters = config.getParameters || {};
		getParameters = {
			...getParameters,
			...processAnalyticsDataToGetParameters(config)
		};
		if (typeof config.mode !== 'undefined') {
			getParameters.mode = config.mode;
		}
		if (config.navigation) {
			if (config.navigation.page) {
				getParameters.nav = 'page-' + config.navigation.page;
			}
			if (config.navigation.size) {
				if (getParameters.nav) {
					getParameters.nav += '-';
				} else {
					getParameters.nav = '';
				}
				getParameters.nav += 'size-' + config.navigation.size;
			}
		}
		return getParameters;
	};
	const prepareAjaxConfig = function (config) {
		config = BX$2.type.isPlainObject(config) ? config : {};
		config.headers = config.headers || [];
		config.headers.push({
			name: 'X-Bitrix-Csrf-Token',
			value: BX$2.bitrix_sessid()
		});
		if (BX$2.message.SITE_ID) {
			config.headers.push({
				name: 'X-Bitrix-Site-Id',
				value: BX$2.message.SITE_ID
			});
		}
		if (typeof config.json !== 'undefined') {
			if (!BX$2.type.isPlainObject(config.json)) {
				throw new Error('Wrong `config.json`, plain object expected.');
			}
			config.headers.push({
				name: 'Content-Type',
				value: 'application/json'
			});
			config.data = config.json;
			config.preparePost = false;
		} else if (config.data instanceof FormData) {
			config.preparePost = false;
			if (typeof config.signedParameters !== 'undefined') {
				config.data.append('signedParameters', config.signedParameters);
			}
		} else if (BX$2.type.isPlainObject(config.data) || BX$2.Type.isNil(config.data)) {
			config.data = BX$2.type.isPlainObject(config.data) ? config.data : {};
			if (typeof config.signedParameters !== 'undefined') {
				config.data.signedParameters = config.signedParameters;
			}
		}
		if (!config.method) {
			config.method = 'POST';
		}
		return config;
	};
	const buildAjaxPromiseToRestoreCsrf = function (config, withoutRestoringCsrf) {
		withoutRestoringCsrf = withoutRestoringCsrf || false;
		const originalConfig = BX$2.clone(config);
		let request = null;
		const onrequeststart = config.onrequeststart;
		config.onrequeststart = function (xhr) {
			request = xhr;
			if (BX$2.type.isFunction(onrequeststart)) {
				onrequeststart(xhr);
			}
		};
		const onrequeststartOrig = originalConfig.onrequeststart;
		originalConfig.onrequeststart = function (xhr) {
			request = xhr;
			if (BX$2.type.isFunction(onrequeststartOrig)) {
				onrequeststartOrig(xhr);
			}
		};
		const promise = BX$2.ajax.promise(config);
		return promise.then(response => {
			if (!withoutRestoringCsrf && BX$2.type.isPlainObject(response) && BX$2.type.isArray(response.errors)) {
				let csrfProblem = false;
				response.errors.forEach(error => {
					if (error.code === 'invalid_csrf' && error.customData.csrf) {
						BX$2.message({
							bitrix_sessid: error.customData.csrf
						});
						originalConfig.headers = originalConfig.headers || [];
						originalConfig.headers = originalConfig.headers.filter(header => {
							return header && header.name !== 'X-Bitrix-Csrf-Token';
						});
						originalConfig.headers.push({
							name: 'X-Bitrix-Csrf-Token',
							value: BX$2.bitrix_sessid()
						});
						csrfProblem = true;
					}
				});
				if (csrfProblem) {
					return buildAjaxPromiseToRestoreCsrf(originalConfig, true);
				}
			}
			if (!BX$2.type.isPlainObject(response) || response.status !== 'success') {
				const errorPromise = new BX$2.Promise();
				errorPromise.reject(response);
				return errorPromise;
			}
			return response;
		}).catch(data => {
			const ajaxReject = new BX$2.Promise();
			let originalJsonResponse;
			if (BX$2.type.isPlainObject(data) && data.xhr && data.xhr.responseText) {
				try {
					originalJsonResponse = JSON.parse(data.xhr.responseText);
					data = originalJsonResponse;
				} catch (err) {}
			}
			if (BX$2.type.isPlainObject(data) && data.status && data.hasOwnProperty('data')) {
				ajaxReject.reject(data);
			} else {
				ajaxReject.reject({
					status: 'error',
					data: {
						ajaxRejectData: data
					},
					errors: [{
						code: 'NETWORK_ERROR',
						message: 'Network error'
					}]
				});
			}
			return ajaxReject;
		}).then(response => {
			const assetsLoaded = new BX$2.Promise();
			const headers = request.getAllResponseHeaders().trim().split(/[\r\n]+/);
			const headerMap = {};
			headers.forEach(line => {
				const parts = line.split(': ');
				const header = parts.shift().toLowerCase();
				headerMap[header] = parts.join(': ');
			});
			if (!headerMap['x-process-assets']) {
				assetsLoaded.fulfill(response);
				return assetsLoaded;
			}
			const assets = BX$2.prop.getObject(BX$2.prop.getObject(response, 'data', {}), 'assets', {});
			const inlineScripts = [];
			if (BX$2.Type.isArrayFilled(assets.string)) {
				assets.string.reduce((acc, item) => {
					if (String(item).length > 0 && !acc.includes(item)) {
						acc.push(item);
					}
					return acc;
				}, []).forEach(item => {
					if (String(item).startsWith('<script type="extension/settings"') || String(item).startsWith('<script type="extension/messages"')) {
						BX$2.html(document.head, item, {
							useAdjacentHTML: true
						});
					} else {
						inlineScripts.push(item);
					}
				});
			}
			const assetsPromise = new Promise(resolve => {
				const css = BX$2.prop.getArray(assets, 'css', []);
				BX$2.load(css, () => {
					BX$2.loadScript(BX$2.prop.getArray(assets, 'js', []), resolve);
				});
			});
			assetsPromise.then(() => {
				const stringAsset = inlineScripts.join('\n');
				BX$2.html(document.head, stringAsset, {
					useAdjacentHTML: true
				}).then(() => {
					assetsLoaded.fulfill(response);
				});
			});
			return assetsLoaded;
		});
	};
	ajax.runAction = function (action, config) {
		config = prepareAjaxConfig(config);
		const getParameters = prepareAjaxGetParameters(config);
		getParameters.action = action;
		const url = '/bitrix/services/main/ajax.php?' + BX$2.ajax.prepareData(getParameters);
		return buildAjaxPromiseToRestoreCsrf({
			method: config.method,
			dataType: 'json',
			url,
			data: config.data,
			timeout: config.timeout,
			preparePost: config.preparePost,
			headers: config.headers,
			onrequeststart: config.onrequeststart,
			onprogress: config.onprogress,
			onprogressupload: config.onprogressupload
		});
	};
	ajax.runComponentAction = function (component, action, config) {
		config = prepareAjaxConfig(config);
		config.mode = config.mode || 'ajax';
		const getParameters = prepareAjaxGetParameters(config);
		getParameters.c = component;
		getParameters.action = action;
		const url = '/bitrix/services/main/ajax.php?' + BX$2.ajax.prepareData(getParameters);
		return buildAjaxPromiseToRestoreCsrf({
			method: config.method,
			dataType: 'json',
			url,
			data: config.data,
			timeout: config.timeout,
			preparePost: config.preparePost,
			headers: config.headers,
			onrequeststart: config.onrequeststart ? config.onrequeststart : null,
			onprogress: config.onprogress,
			onprogressupload: config.onprogressupload
		});
	};

	ajax.load = function (arObs, callback) {
		if (!BX$2.type.isArray(arObs)) {
			arObs = [arObs];
		}
		let cnt = 0;
		if (!BX$2.type.isFunction(callback)) {
			callback = BX$2.DoNothing;
		}
		let len = 0;
		const handler = function (data) {
			if (BX$2.type.isFunction(this.callback)) {
				this.callback(data);
			}
			if (++cnt >= len) {
				callback();
			}
		};
		let i = 0;
		for (i = 0, len = arObs.length; i < len; i++) {
			switch (arObs[i].type.toUpperCase()) {
				case 'SCRIPT':
					BX$2.loadScript([arObs[i].url], BX$2.proxy(handler, arObs[i]));
					break;
				case 'CSS':
					BX$2.loadCSS([arObs[i].url]);
					if (++cnt >= len) {
						callback();
					}
					break;
				case 'JSON':
					BX$2.ajax.loadJSON(arObs[i].url, BX$2.proxy(handler, arObs[i]));
					break;
				default:
					BX$2.ajax.get(arObs[i].url, '', BX$2.proxy(handler, arObs[i]));
					break;
			}
		}
	};
	ajax.submit = function (obForm, callback) {
		if (!obForm.target) {
			if (obForm.BXFormTarget == null) {
				const frame_name = 'formTarget_' + Math.random();
				obForm.BXFormTarget = document.body.appendChild(BX$2.create('IFRAME', {
					props: {
						name: frame_name,
						id: frame_name,
						src: 'javascript:void(0)'
					},
					style: {
						display: 'none'
					}
				}));
			}
			obForm.target = obForm.BXFormTarget.name;
		}
		obForm.BXFormCallback = callback;
		BX$2.bind(obForm.BXFormTarget, 'load', BX$2.proxy(BX$2.ajax._submit_callback, obForm));
		BX$2.submit(obForm);
		return false;
	};
	ajax.submitComponentForm = function (obForm, container, bWait) {
		if (!obForm.target) {
			if (obForm.BXFormTarget == null) {
				const frame_name = 'formTarget_' + Math.random();
				obForm.BXFormTarget = document.body.appendChild(BX$2.create('IFRAME', {
					props: {
						name: frame_name,
						id: frame_name,
						src: 'javascript:void(0)'
					},
					style: {
						display: 'none'
					}
				}));
			}
			obForm.target = obForm.BXFormTarget.name;
		}
		let w;
		if (bWait) {
			w = BX$2.showWait(container);
		}
		obForm.BXFormCallback = function (d) {
			if (bWait) {
				BX$2.closeWait(w);
			}
			const callOnload = function () {
				const win = window;
				if (win.bxcompajaxframeonload) {
					setTimeout(() => {
						win.bxcompajaxframeonload();
						win.bxcompajaxframeonload = null;
					}, 10);
				}
			};
			resolve(container).innerHTML = d;
			BX$2.onCustomEvent('onAjaxSuccess', [null, null, callOnload]);
		};
		BX$2.bind(obForm.BXFormTarget, 'load', BX$2.proxy(BX$2.ajax._submit_callback, obForm));
		return true;
	};
	ajax._submit_callback = function () {
		try {
			if (this.BXFormTarget.contentWindow.location.href.indexOf('http') != 0) {
				return;
			}
		} catch (e) {
			return;
		}
		if (this.BXFormCallback) {
			this.BXFormCallback(this.BXFormTarget.contentWindow.document.body.innerHTML);
		}
		BX$2.unbindAll(this.BXFormTarget);
	};
	ajax.prepareForm = function (obForm, data) {
		data = data ? data : {};
		let i;
		let ii;
		let el;
		const _data = [];
		const n = obForm.elements.length;
		let files = 0;
		let length = 0;
		if (obForm) {
			for (i = 0; i < n; i++) {
				el = obForm.elements[i];
				if (el.disabled) {
					continue;
				}
				if (!el.type) {
					continue;
				}
				switch (el.type.toLowerCase()) {
					case 'text':
					case 'textarea':
					case 'password':
					case 'number':
					case 'hidden':
					case 'select-one':
						_data.push({
							name: el.name,
							value: el.value
						});
						length += el.name.length + el.value.length;
						break;
					case 'file':
						if (el.files) {
							for (ii = 0; ii < el.files.length; ii++) {
								files++;
								_data.push({
									name: el.name,
									value: el.files[ii],
									file: true
								});
								length += el.files[ii].size;
							}
						}
						break;
					case 'radio':
					case 'checkbox':
						if (el.checked) {
							_data.push({
								name: el.name,
								value: el.value
							});
							length += el.name.length + el.value.length;
						}
						break;
					case 'select-multiple':
						for (let j = 0; j < el.options.length; j++) {
							if (el.options[j].selected) {
								_data.push({
									name: el.name,
									value: el.options[j].value
								});
								length += el.name.length + el.options[j].length;
							}
						}
						break;
				}
			}
			i = 0;
			length = 0;
			let current = data;
			let name;
			let rest;
			let pp;
			let tmpKey;
			while (i < _data.length) {
				const p = _data[i].name.indexOf('[');
				if (tmpKey) {
					current[_data[i].name] = {};
					current[_data[i].name][tmpKey.replace(/\[|\]/gi, '')] = _data[i].value;
					current = data;
					tmpKey = null;
					i++;
				} else if (p == -1) {
					current[_data[i].name] = _data[i].value;
					current = data;
					i++;
				} else {
					name = _data[i].name.substring(0, p);
					rest = _data[i].name.substring(p + 1);
					pp = rest.indexOf(']');
					if (pp == -1) {
						if (!current[name]) {
							current[name] = [];
						}
						current = data;
						i++;
					} else if (pp == 0) {
						if (!current[name]) {
							current[name] = [];
						}
						current = current[name];
						_data[i].name = '' + current.length;
						if (rest.substring(pp + 1).indexOf('[') === 0) {
							tmpKey = rest.substring(0, pp) + rest.substring(pp + 1);
						}
					} else {
						if (!current[name]) {
							current[name] = {};
						}
						current = current[name];
						_data[i].name = rest.substring(0, pp) + rest.substring(pp + 1);
					}
				}
			}
		}
		return {
			data,
			filesCount: files,
			roughSize: length
		};
	};
	ajax.submitAjax = function (obForm, config) {
		config = config !== null && typeof config === 'object' ? config : {};
		config.url = config.url || obForm.getAttribute('action');
		const additionalData = config.data || {};
		config.data = BX$2.ajax.prepareForm(obForm).data;
		for (const ii in additionalData) {
			if (additionalData.hasOwnProperty(ii)) {
				config.data[ii] = additionalData[ii];
			}
		}
		if (!window.FormData) {
			BX$2.ajax(config);
		} else {
			const isFile = function (item) {
				const res = Object.prototype.toString.call(item);
				return res == '[object File]' || res == '[object Blob]';
			};
			const appendToForm = function (fd, key, val) {
				if (!!val && typeof val === 'object' && !isFile(val)) {
					for (const ii in val) {
						if (val.hasOwnProperty(ii)) {
							appendToForm(fd, key == '' ? ii : key + '[' + ii + ']', val[ii]);
						}
					}
				} else {
					fd.append(key, val ? val : '');
				}
			};
			const prepareData = function (arData) {
				let data = {};
				if (arData != null) {
					if (typeof arData === 'object') {
						for (const i in arData) {
							if (arData.hasOwnProperty(i)) {
								const name = BX$2.util.urlencode(i);
								if (typeof arData[i] === 'object' && arData[i].file !== true) {
									data[name] = prepareData(arData[i]);
								} else if (arData[i].file === true) {
									data[name] = arData[i].value;
								} else {
									data[name] = BX$2.util.urlencode(arData[i]);
								}
							}
						}
					} else {
						data = BX$2.util.urlencode(arData);
					}
				}
				return data;
			};
			const fd = new window.FormData();
			if (config.method !== 'POST') {
				config.data = BX$2.ajax.prepareData(config.data);
				if (config.data) {
					config.url += (config.url.indexOf('?') !== -1 ? '&' : '?') + config.data;
					config.data = '';
				}
			} else {
				if (config.preparePost === true) {
					config.data = prepareData(config.data);
				}
				appendToForm(fd, '', config.data);
				config.data = fd;
			}
			config.preparePost = false;
			config.start = false;
			const xhr = BX$2.ajax(config);
			if (config.onprogress) {
				xhr.upload.addEventListener('progress', e => {
					let percent = null;
					if (e.lengthComputable && (e.total || e.totalSize)) {
						percent = e.loaded * 100 / (e.total || e.totalSize);
					}
					config.onprogress(e, percent);
				});
			}
			xhr.send(fd);
		}
	};
	const AjaxFormData = function () {
		this.elements = [];
		this.files = [];
		this.features = {};
		this.isSupported();
		this.log('BX FormData init');
	};
	AjaxFormData.isSupported = function () {
		let f = new BX$2.ajax.FormData();
		const result = f.features.supported;
		f = null;
		return result;
	};
	AjaxFormData.prototype.log = function (o) {};
	AjaxFormData.prototype.isSupported = function () {
		const f = {};
		f.fileReader = window.FileReader && window.FileReader.prototype.readAsBinaryString;
		f.readFormData = f.sendFormData = !!window.FormData;
		f.supported = !!(f.readFormData && f.sendFormData);
		this.features = f;
		this.log('features:');
		this.log(f);
		return f.supported;
	};
	AjaxFormData.prototype.append = function (name, value) {
		if (typeof value === 'object') {
			this.files.push({
				name,
				value
			});
		} else {
			this.elements.push({
				name,
				value
			});
		}
	};
	AjaxFormData.prototype.send = function (url, callbackOk, callbackProgress, callbackError) {
		this.log('FD send');
		this.xhr = BX$2.ajax({
			method: 'POST',
			dataType: 'html',
			url,
			onsuccess: callbackOk,
			onfailure: callbackError,
			start: false,
			preparePost: false
		});
		if (callbackProgress) {
			this.xhr.upload.addEventListener('progress', e => {
				if (e.lengthComputable) {
					callbackProgress(e.loaded / (e.total || e.totalSize));
				}
			}, false);
		}
		if (this.features.readFormData && this.features.sendFormData) {
			const fd = new FormData();
			this.log('use browser formdata');
			for (const i in this.elements) {
				if (this.elements.hasOwnProperty(i)) {
					fd.append(this.elements[i].name, this.elements[i].value);
				}
			}
			for (const i in this.files) {
				if (this.files.hasOwnProperty(i)) {
					fd.append(this.files[i].name, this.files[i].value);
				}
			}
			this.xhr.send(fd);
		}
		return this.xhr;
	};
	ajax.FormData = AjaxFormData;

	ajax.UpdatePageData = function (arData) {
		if (arData.TITLE) {
			BX$2.ajax.UpdatePageTitle(arData.TITLE);
		}
		if (arData.WINDOW_TITLE || arData.TITLE) {
			BX$2.ajax.UpdateWindowTitle(arData.WINDOW_TITLE || arData.TITLE);
		}
		if (arData.NAV_CHAIN) {
			BX$2.ajax.UpdatePageNavChain(arData.NAV_CHAIN);
		}
		if (arData.CSS && arData.CSS.length > 0) {
			BX$2.loadCSS(arData.CSS);
		}
		if (arData.SCRIPTS && arData.SCRIPTS.length > 0) {
			const f = function (result, config, cb) {
				if (!!config && BX$2.type.isArray(config.scripts)) {
					for (let i = 0, l = arData.SCRIPTS.length; i < l; i++) {
						config.scripts.push({
							isInternal: false,
							JS: arData.SCRIPTS[i]
						});
					}
				} else {
					BX$2.loadScript(arData.SCRIPTS, cb);
				}
				BX$2.removeCustomEvent('onAjaxSuccess', f);
			};
			BX$2.addCustomEvent('onAjaxSuccess', f);
		} else {
			const f1 = function (result, config, cb) {
				if (BX$2.type.isFunction(cb)) {
					cb();
				}
				BX$2.removeCustomEvent('onAjaxSuccess', f1);
			};
			BX$2.addCustomEvent('onAjaxSuccess', f1);
		}
	};
	ajax.UpdatePageTitle = function (title) {
		const obTitle = resolve('pagetitle');
		if (obTitle) {
			BX$2.remove(obTitle.firstChild);
			if (obTitle.firstChild) {
				obTitle.insertBefore(document.createTextNode(title), obTitle.firstChild);
			} else {
				obTitle.appendChild(document.createTextNode(title));
			}
		}
	};
	ajax.UpdateWindowTitle = function (title) {
		document.title = title;
	};
	ajax.UpdatePageNavChain = function (nav_chain) {
		const obNavChain = resolve('navigation');
		if (obNavChain) {
			obNavChain.innerHTML = nav_chain;
		}
	};
	const jsAjaxHistoryContainer = {
		arHistory: {},
		put(hash, state) {
			this.arHistory[hash] = state;
		},
		get(hash) {
			return this.arHistory[hash];
		}
	};
	ajax.history = {
		expected_hash: '',
		obParams: null,
		obFrame: null,
		obImage: null,
		obTimer: null,
		bInited: false,
		bHashCollision: false,
		bPushState: typeof history.pushState === 'function',
		startState: null,
		init(obParams) {
			if (BX$2.ajax.history.bInited) {
				return;
			}
			this.obParams = obParams;
			const obCurrentState = this.obParams.getState();
			if (BX$2.ajax.history.bPushState) {
				BX$2.ajax.history.expected_hash = window.location.pathname;
				if (window.location.search) {
					BX$2.ajax.history.expected_hash += window.location.search;
				}
				BX$2.ajax.history.put(obCurrentState, BX$2.ajax.history.expected_hash, '', true);
				setTimeout(() => {
					BX$2.bind(window, 'popstate', BX$2.ajax.history.__hashListener);
				}, 500);
			} else {
				BX$2.ajax.history.expected_hash = window.location.hash;
				if (!BX$2.ajax.history.expected_hash || BX$2.ajax.history.expected_hash == '#') {
					BX$2.ajax.history.expected_hash = '__bx_no_hash__';
				}
				jsAjaxHistoryContainer.put(BX$2.ajax.history.expected_hash, obCurrentState);
				BX$2.ajax.history.obTimer = setTimeout(BX$2.ajax.history.__hashListener, 500);
				if (BX$2.browser.IsIE()) {
					BX$2.ajax.history.obFrame = document.createElement('IFRAME');
					BX$2.hide_object(BX$2.ajax.history.obFrame);
					document.body.appendChild(BX$2.ajax.history.obFrame);
					BX$2.ajax.history.obFrame.contentWindow.document.open();
					BX$2.ajax.history.obFrame.contentWindow.document.write(BX$2.ajax.history.expected_hash);
					BX$2.ajax.history.obFrame.contentWindow.document.close();
				} else if (BX$2.browser.IsOpera()) {
					BX$2.ajax.history.obImage = document.createElement('IMG');
					BX$2.hide_object(BX$2.ajax.history.obImage);
					document.body.appendChild(BX$2.ajax.history.obImage);
					BX$2.ajax.history.obImage.setAttribute('src', 'javascript:location.href = \'javascript:BX.ajax.history.__hashListener();\';');
				}
			}
			BX$2.ajax.history.bInited = true;
		},
		__hashListener(e) {
			e = e || window.event || {
				state: false
			};
			if (BX$2.ajax.history.bPushState) {
				BX$2.ajax.history.obParams.setState(e.state || BX$2.ajax.history.startState);
			} else {
				if (BX$2.ajax.history.obTimer) {
					window.clearTimeout(BX$2.ajax.history.obTimer);
					BX$2.ajax.history.obTimer = null;
				}
				let current_hash;
				if (BX$2.ajax.history.obFrame != null) {
					current_hash = BX$2.ajax.history.obFrame.contentWindow.document.body.innerText;
				} else {
					current_hash = window.location.hash;
				}
				if (!current_hash || current_hash == '#') {
					current_hash = '__bx_no_hash__';
				}
				if (current_hash.indexOf('#') == 0) {
					current_hash = current_hash.substring(1);
				}
				if (current_hash != BX$2.ajax.history.expected_hash) {
					const state = jsAjaxHistoryContainer.get(current_hash);
					if (state) {
						BX$2.ajax.history.obParams.setState(state);
						BX$2.ajax.history.expected_hash = current_hash;
						if (BX$2.ajax.history.obFrame != null) {
							const __hash = current_hash == '__bx_no_hash__' ? '' : current_hash;
							if (window.location.hash != __hash && window.location.hash != '#' + __hash) {
								window.location.hash = __hash;
							}
						}
					}
				}
				BX$2.ajax.history.obTimer = setTimeout(BX$2.ajax.history.__hashListener, 500);
			}
		},
		put(state, new_hash, new_hash1, bStartState) {
			if (this.bPushState) {
				if (bStartState) {
					BX$2.ajax.history.startState = state;
				} else {
					history.pushState(state, '', new_hash);
				}
			} else {
				if (typeof new_hash1 !== 'undefined') {
					new_hash = new_hash1;
				} else {
					new_hash = 'view' + new_hash;
				}
				jsAjaxHistoryContainer.put(new_hash, state);
				BX$2.ajax.history.expected_hash = new_hash;
				window.location.hash = BX$2.util.urlencode(new_hash);
				if (BX$2.ajax.history.obFrame != null) {
					BX$2.ajax.history.obFrame.contentWindow.document.open();
					BX$2.ajax.history.obFrame.contentWindow.document.write(new_hash);
					BX$2.ajax.history.obFrame.contentWindow.document.close();
				}
			}
		},
		checkRedirectStart(param_name, param_value) {
			let current_hash = window.location.hash;
			if (current_hash.substring(0, 1) == '#') {
				current_hash = current_hash.substring(1);
			}
			const test = current_hash.substring(0, 5);
			if (test == 'view/' || test == 'view%') {
				BX$2.ajax.history.bHashCollision = true;
				document.write('<' + 'div id="__ajax_hash_collision_' + param_value + '" style="display: none;">');
			}
		},
		checkRedirectFinish(param_name, param_value) {
			document.write('</div>');
			let current_hash = window.location.hash;
			if (current_hash.substring(0, 1) == '#') {
				current_hash = current_hash.substring(1);
			}
			BX$2.ready(() => {
				const test = current_hash.substring(0, 5);
				if (test == 'view/' || test == 'view%') {
					const obColNode = resolve('__ajax_hash_collision_' + param_value);
					const obNode = obColNode.firstChild;
					BX$2.cleanNode(obNode);
					obColNode.style.display = 'block';
					if (test != 'view%') {
						current_hash = BX$2.util.urlencode(current_hash);
					}
					current_hash += (current_hash.indexOf('%3F') == -1 ? '%3F' : '%26') + param_name + '=' + param_value;
					const url = '/bitrix/tools/ajax_redirector.php?hash=' + current_hash;
					BX$2.ajax.insertToNode(url, obNode);
				}
			});
		}
	};
	const AjaxComponent = function (node) {
		this.node = node;
	};
	AjaxComponent.prototype.getState = function () {
		const state = {
			node: this.node,
			title: window.document.title,
			data: resolve(this.node).innerHTML
		};
		const obNavChain = resolve('navigation');
		if (obNavChain != null) {
			state.nav_chain = obNavChain.innerHTML;
		}
		BX$2.onCustomEvent(resolve(state.node), 'onComponentAjaxHistoryGetState', [state]);
		return state;
	};
	AjaxComponent.prototype.setState = function (state) {
		resolve(state.node).innerHTML = state.data;
		BX$2.ajax.UpdatePageTitle(state.title);
		if (state.nav_chain) {
			BX$2.ajax.UpdatePageNavChain(state.nav_chain);
		}
		BX$2.onCustomEvent(resolve(state.node), 'onComponentAjaxHistorySetState', [state]);
	};
	ajax.component = AjaxComponent;

	const userOptions = {
		options: null,
		bSend: false,
		delay: 5000,
		path: '/bitrix/admin/user_options.php?',
		setAjaxPath(url) {
			console.warn('BX.userOptions.setAjaxPath is deprecated. There is no way to change ajax path.');
		},
		save(category, name, valueName, value, common) {
			if (BX$2.userOptions.options === null) {
				BX$2.userOptions.options = {};
			}
			common = Boolean(common);
			BX$2.userOptions.options[`${category}.${name}.${valueName}`] = [category, name, valueName, value, common];
			const stringPackedValue = BX$2.userOptions.__get();
			if (stringPackedValue) {
				document.cookie = `${BX$2.message('COOKIE_PREFIX')}_LAST_SETTINGS=${encodeURIComponent(stringPackedValue)}&sessid=${BX$2.bitrix_sessid()}; expires=Thu, 31 Dec ${new Date().getFullYear() + 1} 23:59:59 GMT; path=/;`;
			}
			if (!BX$2.userOptions.bSend) {
				BX$2.userOptions.bSend = true;
				setTimeout(() => {
					BX$2.userOptions.send(null);
				}, BX$2.userOptions.delay);
			}
		},
		send(callback) {
			const values = BX$2.userOptions.__get_values({
				backwardCompatibility: true
			});
			BX$2.userOptions.options = null;
			BX$2.userOptions.bSend = false;
			if (values) {
				document.cookie = `${BX$2.message('COOKIE_PREFIX')}_LAST_SETTINGS=; path=/;`;
				BX$2.ajax.runAction('main.userOption.saveOptions', {
					json: {
						newValues: values
					}
				}).then(response => {
					if (BX$2.type.isFunction(callback)) {
						callback(response);
					}
				});
			}
		},
		del(category, name, common, callback) {
			BX$2.ajax.runAction('main.userOption.deleteOption', {
				json: {
					category,
					name,
					common
				}
			}).then(response => {
				if (BX$2.type.isFunction(callback)) {
					callback(response);
				}
			});
		},
		__get_values({
			backwardCompatibility
		}) {
			if (!BX$2.userOptions || !BX$2.Type.isPlainObject(BX$2.userOptions.options)) {
				return null;
			}
			const CATEGORY = 0;
			const NAME = 1;
			const VALUE_NAME = 2;
			const VALUE = 3;
			const IS_DEFAULT = 4;
			const packedValues = {
				p: []
			};
			let currentIndex = -1;
			let previousOptionIdentifier = '';
			Object.entries(BX$2.userOptions.options).forEach(([key, userOption]) => {
				const category = userOption[CATEGORY];
				const name = userOption[NAME];
				const currentOptionIdentifier = `${category}.${name}`;
				if (previousOptionIdentifier !== currentOptionIdentifier) {
					currentIndex++;
					packedValues.p.push({
						c: category,
						n: name,
						v: {}
					});
					if (userOption[IS_DEFAULT] === true) {
						packedValues.p[currentIndex].d = 'Y';
					}
					previousOptionIdentifier = currentOptionIdentifier;
				}
				if (userOption[VALUE_NAME] === null) {
					packedValues.p[currentIndex].v = userOption[VALUE];
				} else {
					let data = userOption[VALUE];
					if (backwardCompatibility && Array.isArray(userOption[VALUE])) {
						data = userOption[VALUE].join(',');
					}
					packedValues.p[currentIndex].v[userOption[VALUE_NAME]] = data;
				}
			});
			return packedValues.p.length > 0 ? packedValues.p : null;
		},
		__get() {
			if (!BX$2.userOptions.options) {
				return '';
			}
			let sParam = '';
			let n = -1;
			let prevParam = '';
			let aOpt;
			for (const i in BX$2.userOptions.options) {
				if (BX$2.userOptions.options.hasOwnProperty(i)) {
					aOpt = BX$2.userOptions.options[i];
					if (prevParam != aOpt[0] + '.' + aOpt[1]) {
						n++;
						sParam += '&p[' + n + '][c]=' + BX$2.util.urlencode(aOpt[0]);
						sParam += '&p[' + n + '][n]=' + BX$2.util.urlencode(aOpt[1]);
						if (aOpt[4] == true) {
							sParam += '&p[' + n + '][d]=Y';
						}
						prevParam = aOpt[0] + '.' + aOpt[1];
					}
					const valueName = aOpt[2];
					const value = aOpt[3];
					if (valueName === null) {
						sParam += '&p[' + n + '][v]=' + BX$2.util.urlencode(value);
					} else {
						sParam += '&p[' + n + '][v][' + BX$2.util.urlencode(valueName) + ']=' + BX$2.util.urlencode(value);
					}
				}
			}
			return sParam.substr(1);
		}
	};

	const loadedAjax = BX$2.ajax || null;
	if (!loadedAjax) {
		addCustomEvent('onAjaxFailure', debug);
		BX$2.userOptions = userOptions;
	}
	const published = loadedAjax || ajax;

	const LazyLoad = {
		observer: null,
		images: {},
		imageStatus: {
			hidden: -2,
			error: -1,
			"undefined": 0,
			inited: 1,
			loaded: 2
		},
		imageTypes: {
			image: 1,
			background: 2
		},
		initObserver: function () {
			this.observer = new IntersectionObserver(this.onIntersection.bind(this), {
				rootMargin: '20% 0% 20% 0%',
				threshold: 0.10
			});
		},
		onIntersection: function (entries) {
			entries.forEach(function (entry) {
				if (entry.isIntersecting) {
					this.showImage(entry.target);
				}
			}.bind(this));
		},
		registerImage: function (id, isImageVisibleCallback, options) {
			if (this.observer === null) {
				this.initObserver();
			}
			options = options || {};
			if (!Type.isStringFilled(id)) {
				return;
			}
			if (Type.isObject(this.images[id])) {
				return;
			}
			const element = document.getElementById(id);
			if (!Type.isDomNode(element)) {
				return;
			}
			this.observer.observe(element);
			this.images[id] = {
				id: id,
				node: null,
				src: null,
				dataSrcName: options.dataSrcName || 'src',
				type: null,
				func: Type.isFunction(isImageVisibleCallback) ? isImageVisibleCallback : null,
				status: this.imageStatus.undefined
			};
		},
		registerImages: function (ids, isImageVisibleCallback, options) {
			if (Type.isArray(ids)) {
				for (let i = 0, length = ids.length; i < length; i++) {
					this.registerImage(ids[i], isImageVisibleCallback, options);
				}
			}
		},
		showImage: function (imageNode) {
			const imageNodeId = imageNode.id;
			if (!Type.isStringFilled(imageNodeId)) {
				return;
			}
			let image = this.images[imageNodeId];
			if (!Type.isPlainObject(image)) {
				return;
			}
			if (image.status == this.imageStatus.undefined) {
				this.initImage(image);
			}
			if (image.status !== this.imageStatus.inited) {
				return;
			}
			if (!image.node || !image.node.parentNode) {
				image.node = null;
				image.status = this.imageStatus.error;
				return;
			}
			if (image.type == this.imageTypes.image) {
				image.node.src = image.src;
			} else {
				image.node.style.backgroundImage = "url('" + image.src + "')";
			}
			image.node.dataset[image.dataSrcName] = "";
			image.status = this.imageStatus.loaded;
		},
		showImages: function (checkOwnVisibility) {
			checkOwnVisibility = checkOwnVisibility !== false;
			for (let id in this.images) {
				if (!this.images.hasOwnProperty(id)) {
					continue;
				}
				let image = this.images[id];
				if (image.status == this.imageStatus.undefined) {
					this.initImage(image);
				}
				if (image.status !== this.imageStatus.inited) {
					continue;
				}
				if (!image.node || !image.node.parentNode) {
					image.node = null;
					image.status = this.imageStatus.error;
					continue;
				}
				let isImageVisible = true;
				if (checkOwnVisibility && Type.isFunction(image.func)) {
					isImageVisible = image.func(image);
				}
				if (isImageVisible === true && this.isElementVisibleOnScreen(image.node)) {
					if (image.type == this.imageTypes.image) {
						image.node.src = image.src;
					} else {
						image.node.style.backgroundImage = "url('" + image.src + "')";
					}
					image.node.dataset[image.dataSrcName] = "";
					image.status = this.imageStatus.loaded;
				}
			}
		},
		initImage: function (image) {
			image.status = this.imageStatus.error;
			const node = document.getElementById(image.id);
			if (!Type.isDomNode(node)) {
				return;
			}
			const src = node.dataset[image.dataSrcName];
			if (Type.isStringFilled(src)) {
				image.node = node;
				image.src = src;
				image.status = this.imageStatus.inited;
				image.type = image.node.tagName.toLowerCase() == "img" ? this.imageTypes.image : this.imageTypes.background;
			}
		},
		isElementVisibleOnScreen: function (element) {
			const coords = this.getElementCoords(element);
			const windowTop = window.pageYOffset || document.documentElement.scrollTop;
			const windowBottom = windowTop + document.documentElement.clientHeight;
			coords.bottom = coords.top + element.offsetHeight;
			return coords.top > windowTop && coords.top < windowBottom
			|| coords.bottom < windowBottom && coords.bottom > windowTop
	;
		},
		isElementVisibleOn2Screens: function (element) {
			const windowHeight = document.documentElement.clientHeight;
			var windowTop = window.pageYOffset || document.documentElement.scrollTop;
			var windowBottom = windowTop + windowHeight;
			var coords = this.getElementCoords(element);
			coords.bottom = coords.top + element.offsetHeight;
			windowTop -= windowHeight;
			windowBottom += windowHeight;
			return coords.top > windowTop && coords.top < windowBottom
			|| coords.bottom < windowBottom && coords.bottom > windowTop
	;
		},
		getElementCoords: function (element) {
			const box = element.getBoundingClientRect();
			return {
				originTop: box.top,
				originLeft: box.left,
				top: box.top + window.pageYOffset,
				left: box.left + window.pageXOffset
			};
		},
		onScroll: function () {},
		clearImages: function () {
			this.images = [];
		}
	};

	let ParamBag = function () {
		function ParamBag(params = {}) {
			babelHelpers.classCallCheck(this, ParamBag);
			if (!!params && typeof params === 'object') {
				this.params = new Map(Object.entries(params));
			} else {
				this.params = new Map();
			}
		}
		return babelHelpers.createClass(ParamBag, [{
			key: "getParam",
			value: function getParam(key, defaultValue = null) {
				if (this.params.has(key)) {
					return this.params.get(key);
				}
				return defaultValue;
			}
		}, {
			key: "setParam",
			value: function setParam(key, value) {
				this.params.set(key, value);
			}
		}, {
			key: "clear",
			value: function clear() {
				this.params.clear();
			}
		}], [{
			key: "create",
			value: function create(params = {}) {
				return new ParamBag(params);
			}
		}]);
	}();

	(function () {
		BX.FixFontSize = function (params) {
			var widthNode, computedStyles;
			this.node = null;
			this.prevWindowSize = 0;
			this.prevWrapperSize = 0;
			this.mainWrapper = null;
			this.textWrapper = null;
			this.objList = params.objList;
			this.minFontSizeList = [];
			this.minFontSize = 0;
			if (params.onresize) {
				this.prevWindowSize = window.innerWidth || document.documentElement.clientWidth;
				BX.bind(window, 'resize', BX.throttle(this.onResize, 350, this));
			}
			if (params.onAdaptiveResize) {
				widthNode = this.objList[0].scaleBy || this.objList[0].node;
				computedStyles = getComputedStyle(widthNode);
				this.prevWrapperSize = parseInt(computedStyles["width"]) - parseInt(computedStyles["paddingLeft"]) - parseInt(computedStyles["paddingRight"]);
				BX.bind(window, 'resize', BX.throttle(this.onAdaptiveResize, 350, this));
			}
			this.createTestNodes();
			this.decrease();
		};
		BX.FixFontSize.prototype = {
			createTestNodes: function () {
				this.textWrapper = BX.create('div', {
					style: {
						display: 'inline-block',
						whiteSpace: 'nowrap'
					}
				});
				this.mainWrapper = BX.create('div', {
					style: {
						height: 0,
						overflow: 'hidden'
					},
					children: [this.textWrapper]
				});
			},
			insertTestNodes: function () {
				document.body.appendChild(this.mainWrapper);
			},
			removeTestNodes: function () {
				document.body.removeChild(this.mainWrapper);
			},
			decrease: function () {
				var width, fontSize, widthNode, computedStyles;
				this.insertTestNodes();
				for (var i = this.objList.length - 1; i >= 0; i--) {
					widthNode = this.objList[i].scaleBy || this.objList[i].node;
					computedStyles = getComputedStyle(widthNode);
					width = parseInt(computedStyles["width"]) - parseInt(computedStyles["paddingLeft"]) - parseInt(computedStyles["paddingRight"]);
					fontSize = parseInt(getComputedStyle(this.objList[i].node)["font-size"]);
					this.textWrapperSetStyle(this.objList[i].node);
					if (this.textWrapperInsertText(this.objList[i].node)) {
						while (this.textWrapper.offsetWidth > width && fontSize > 0) {
							this.textWrapper.style.fontSize = --fontSize + 'px';
						}
						if (this.objList[i].smallestValue) {
							this.minFontSize = this.minFontSize ? Math.min(this.minFontSize, fontSize) : fontSize;
							this.minFontSizeList.push(this.objList[i].node);
						} else {
							this.objList[i].node.style.fontSize = fontSize + 'px';
						}
					}
				}
				if (this.minFontSizeList.length > 0) this.setMinFont();
				this.removeTestNodes();
			},
			increase: function () {
				this.insertTestNodes();
				var width, fontSize, widthNode, computedStyles;
				this.insertTestNodes();
				for (var i = this.objList.length - 1; i >= 0; i--) {
					widthNode = this.objList[i].scaleBy || this.objList[i].node;
					computedStyles = getComputedStyle(widthNode);
					width = parseInt(computedStyles["width"]) - parseInt(computedStyles["paddingLeft"]) - parseInt(computedStyles["paddingRight"]);
					fontSize = parseInt(getComputedStyle(this.objList[i].node)["font-size"]);
					this.textWrapperSetStyle(this.objList[i].node);
					if (this.textWrapperInsertText(this.objList[i].node)) {
						while (this.textWrapper.offsetWidth < width && fontSize < this.objList[i].maxFontSize) {
							this.textWrapper.style.fontSize = ++fontSize + 'px';
						}
						fontSize--;
						if (this.objList[i].smallestValue) {
							this.minFontSize = this.minFontSize ? Math.min(this.minFontSize, fontSize) : fontSize;
							this.minFontSizeList.push(this.objList[i].node);
						} else {
							this.objList[i].node.style.fontSize = fontSize + 'px';
						}
					}
				}
				if (this.minFontSizeList.length > 0) this.setMinFont();
				this.removeTestNodes();
			},
			setMinFont: function () {
				for (var i = this.minFontSizeList.length - 1; i >= 0; i--) {
					this.minFontSizeList[i].style.fontSize = this.minFontSize + 'px';
				}
				this.minFontSize = 0;
			},
			onResize: function () {
				var width = window.innerWidth || document.documentElement.clientWidth;
				if (this.prevWindowSize > width) this.decrease();else if (this.prevWindowSize < width) this.increase();
				this.prevWindowSize = width;
			},
			onAdaptiveResize: function () {
				var widthNode = this.objList[0].scaleBy || this.objList[0].node,
					computedStyles = getComputedStyle(widthNode),
					width = parseInt(computedStyles["width"]) - parseInt(computedStyles["paddingLeft"]) - parseInt(computedStyles["paddingRight"]);
				if (this.prevWrapperSize > width) this.decrease();else if (this.prevWrapperSize < width) this.increase();
				this.prevWrapperSize = width;
			},
			textWrapperInsertText: function (node) {
				if (node.textContent) {
					this.textWrapper.textContent = node.textContent;
					return true;
				} else if (node.innerText) {
					this.textWrapper.innerText = node.innerText;
					return true;
				} else {
					return false;
				}
			},
			textWrapperSetStyle: function (node) {
				this.textWrapper.style.fontFamily = getComputedStyle(node)["font-family"];
				this.textWrapper.style.fontSize = getComputedStyle(node)["font-size"];
				this.textWrapper.style.fontStyle = getComputedStyle(node)["font-style"];
				this.textWrapper.style.fontWeight = getComputedStyle(node)["font-weight"];
				this.textWrapper.style.lineHeight = getComputedStyle(node)["line-height"];
			}
		};
		BX.FixFontSize.init = function (params) {
			return new BX.FixFontSize(params);
		};
	})();

	exports.AM_PM_LOWER = AM_PM_LOWER;
	exports.AM_PM_NONE = AM_PM_NONE;
	exports.AM_PM_UPPER = AM_PM_UPPER;
	exports.Animation = Animation;
	exports.AssetLoadError = AssetLoadError;
	exports.BaseError = BaseError;
	exports.Browser = Browser;
	exports.Cache = Cache;
	exports.CaptureEvents = CaptureEvents;
	exports.CaptureEventsGet = CaptureEventsGet;
	exports.Collections = collections;
	exports.ControllerError = ControllerError;
	exports.DataStorage = DataStorage;
	exports.DoNothing = DoNothing;
	exports.Dom = Dom;
	exports.Easing = Easing;
	exports.Event = Event;
	exports.Extension = Extension;
	exports.False = False;
	exports.GetContext = GetContext;
	exports.GetDocElement = GetDocElement;
	exports.GetWindowInnerSize = GetWindowInnerSize;
	exports.GetWindowScrollPos = GetWindowScrollPos;
	exports.GetWindowScrollSize = GetWindowScrollSize;
	exports.GetWindowSize = GetWindowSize;
	exports.Http = Http;
	exports.HttpClient = HttpClient;
	exports.HttpClientError = HttpClientError;
	exports.HttpError = HttpError;
	exports.LazyLoad = LazyLoad;
	exports.Loc = Loc;
	exports.LocalStorage = LocalStorage;
	exports.MSLEFT = MSLEFT;
	exports.MSMIDDLE = MSMIDDLE;
	exports.MSRIGHT = MSRIGHT;
	exports.NetworkError = NetworkError;
	exports.Page = Page;
	exports.PageObject = PageObject;
	exports.ParamBag = ParamBag;
	exports.ParseError = ParseError;
	exports.PreventDefault = PreventDefault;
	exports.Reflection = Reflection;
	exports.Runtime = Runtime;
	exports.Tag = Tag;
	exports.Text = Text;
	exports.TimeoutError = TimeoutError;
	exports.Type = Type;
	exports.Uri = Uri;
	exports.Validation = Validation;
	exports.ZIndexManager = ZIndexManager;
	exports.addClass = addClass;
	exports.addCustomEvent = addCustomEvent;
	exports.adjust = adjust;
	exports.ajax = published;
	exports.align = align;
	exports.allowEvent = allowEvent;
	exports.append = append;
	exports.bind = bind;
	exports.bindDebouncedChange = bindDebouncedChange;
	exports.bindDelegate = bindDelegate;
	exports.bindOnce = bindOnce;
	exports.bitrix_sessid = bitrix_sessid;
	exports.browser = browser;
	exports.checkNode = checkNode;
	exports.clean = clean;
	exports.cleanNode = cleanNode;
	exports.clearCache = clearCache;
	exports.clearNodeCache = clearNodeCache;
	exports.clone = clone;
	exports.closeWait = closeWait;
	exports.convert = convert;
	exports.create = create;
	exports.createFragment = createFragment;
	exports.data = data;
	exports.debounce = debounce;
	exports.debug = debug;
	exports.debugEnable = debugEnable;
	exports.debugEnableFlag = debugEnableFlag;
	exports.debugStatus = debugStatus;
	exports.defer = defer;
	exports.defer_proxy = defer_proxy;
	exports.delegate = delegate;
	exports.delegateEvent = delegateEvent;
	exports.delegateLater = delegateLater;
	exports.denyEvent = denyEvent;
	exports.easing = easing;
	exports.evalGlobal = evalGlobal;
	exports.evalPack = evalPack;
	exports.eventCancelBubble = eventCancelBubble;
	exports.eventReturnFalse = eventReturnFalse;
	exports.ext = ext;
	exports.extend = extend;
	exports.findChild = findChild;
	exports.findChildByClassName = findChildByClassName;
	exports.findChildren = findChildren;
	exports.findChildrenByClassName = findChildrenByClassName;
	exports.findFormElements = findFormElements;
	exports.findNextSibling = findNextSibling;
	exports.findParent = findParent;
	exports.findPreviousSibling = findPreviousSibling;
	exports.fireEvent = fireEvent;
	exports.firstChild = firstChild;
	exports.fixEventPageX = fixEventPageX;
	exports.fixEventPageXY = fixEventPageXY;
	exports.fixEventPageY = fixEventPageY;
	exports.focus = focus;
	exports.focusEvents = focusEvents;
	exports.focusEventsBlur = focusEventsBlur;
	exports.focusEventsFocus = focusEventsFocus;
	exports.formatDate = formatDate;
	exports.formatName = formatName;
	exports.fx = fx;
	exports.garbage = garbage;
	exports.getCDNPath = getCDNPath;
	exports.getCSSList = getCSSList;
	exports.getCSSPath = getCSSPath;
	exports.getCaretPosition = getCaretPosition;
	exports.getClass = getClass;
	exports.getCookie = getCookie;
	exports.getEventButton = getEventButton;
	exports.getEventTarget = getEventTarget;
	exports.getJSList = getJSList;
	exports.getJSPath = getJSPath;
	exports.getNumMonth = getNumMonth;
	exports.getWheelData = getWheelData;
	exports.hasClass = hasClass;
	exports.height = height;
	exports.hide = hide;
	exports.hide_object = hide_object;
	exports.hint = hint;
	exports.hint_replace = hint_replace;
	exports.hoverEvents = hoverEvents;
	exports.hoverEventsHout = hoverEventsHout;
	exports.hoverEventsHover = hoverEventsHover;
	exports.html = html;
	exports.insertAfter = insertAfter;
	exports.insertBefore = insertBefore;
	exports.isAjaxEnvelope = isAjaxEnvelope;
	exports.isAmPmMode = isAmPmMode;
	exports.isNodeHidden = isNodeHidden;
	exports.isNodeInDom = isNodeInDom;
	exports.isParentForNode = isParentForNode;
	exports.isShown = isShown;
	exports.is_fixed = is_fixed;
	exports.is_float = is_float;
	exports.is_relative = is_relative;
	exports.is_subclass_of = is_subclass_of;
	exports.lastChild = lastChild;
	exports.load = load;
	exports.loadCSS = loadCSS;
	exports.loadExt = loadExt;
	exports.loadScript = loadScript$1;
	exports.localStorage = localStorage$1;
	exports.merge = merge;
	exports.mergeEx = mergeEx;
	exports.message = message;
	exports.namespace = namespace;
	exports.nextSibling = nextSibling;
	exports.onCustomEvent = onCustomEvent;
	exports.onGlobalCustomEvent = onGlobalCustomEvent;
	exports.once = once;
	exports.parseDate = parseDate;
	exports.parseEnvelope = parseEnvelope;
	exports.parseJSON = parseJSON;
	exports.pos = pos;
	exports.prepend = prepend;
	exports.previousSibling = previousSibling;
	exports.processHTML = processHTML;
	exports.prop = prop;
	exports.proxy = proxy;
	exports.ready = ready;
	exports.reload = reload;
	exports.remove = remove;
	exports.removeAllCustomEvents = removeAllCustomEvents;
	exports.removeClass = removeClass;
	exports.removeCustomEvent = removeCustomEvent;
	exports.replace = replace;
	exports.scrollLeft = scrollLeft;
	exports.scrollToNode = scrollToNode;
	exports.scrollTop = scrollTop;
	exports.selectUtils = selectUtils;
	exports.setCSSList = setCSSList;
	exports.setCaretPosition = setCaretPosition;
	exports.setCookie = setCookie;
	exports.setJSList = setJSList;
	exports.setOpacity = setOpacity;
	exports.setSelectable = setSelectable;
	exports.setUnselectable = setUnselectable;
	exports.show = show;
	exports.showWait = showWait;
	exports.style = style;
	exports.styleIEPropertyName = styleIEPropertyName;
	exports.submit = submit;
	exports.template = template;
	exports.throttle = throttle;
	exports.toggle = toggle;
	exports.toggleClass = toggleClass;
	exports.type = type;
	exports.unbind = unbind;
	exports.unbindAll = unbindAll;
	exports.util = util;
	exports.validation = validation;
	exports.width = width;

})(this.BX = this.BX || {});
//# sourceMappingURL=core.js.map
