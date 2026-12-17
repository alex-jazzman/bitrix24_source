/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup) {
	'use strict';

	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration$3(e, a), a.add(e); }
	function _checkPrivateRedeclaration$3(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _assertClassBrand$3(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var _Section_brand = new WeakSet();
	let Section = function () {
		function Section(params) {
			babelHelpers.classCallCheck(this, Section);
			_classPrivateMethodInitSpec(this, _Section_brand);
			babelHelpers.defineProperty(this, "title", void 0);
			babelHelpers.defineProperty(this, "id", void 0);
			babelHelpers.defineProperty(this, "content", void 0);
			babelHelpers.defineProperty(this, "isOpen", void 0);
			babelHelpers.defineProperty(this, "canCollapse", void 0);
			babelHelpers.defineProperty(this, "className", {
				titleIcon: '',
				arrowTop: '--chevron-up',
				arrowDown: '--chevron-down',
				arrowRight: '--chevron-right',
				bodyActive: '--body-active '
			});
			babelHelpers.defineProperty(this, "rowsWrapper", void 0);
			babelHelpers.defineProperty(this, "sectionWrapper", void 0);
			babelHelpers.defineProperty(this, "isEnable", void 0);
			babelHelpers.defineProperty(this, "bannerCode", void 0);
			babelHelpers.defineProperty(this, "singleLink", {
				href: '',
				isSidePanel: false
			});
			this.title = main_core.Type.isString(params.title) ? params.title : '';
			if (main_core.Type.isStringFilled(params.titleIconClasses)) {
				this.className.titleIcon = params.titleIconClasses;
			}
			if (main_core.Type.isStringFilled(params.iconArrowDown)) {
				this.className.arrowDown = params.iconArrowDown;
			}
			if (main_core.Type.isStringFilled(params.iconArrowTop)) {
				this.className.arrowTop = params.iconArrowTop;
			}
			if (main_core.Type.isStringFilled(params.iconArrowRight)) {
				this.className.arrowRight = params.iconArrowRight;
			}
			if (main_core.Type.isStringFilled(params.bodyActive)) {
				this.className.bodyActive += params.bodyActive;
			}
			this.isOpen = main_core.Type.isBoolean(params.isOpen) ? params.isOpen : true;
			this.isEnable = main_core.Type.isBoolean(params.isEnable) ? params.isEnable : true;
			this.canCollapse = params.canCollapse !== false;
			this.id = main_core.Type.isNil(params.id) ? `section_${main_core.Text.getRandom(8)}` : params.id;
			this.bannerCode = main_core.Type.isStringFilled(params.bannerCode) ? params.bannerCode : null;
			if (params.singleLink) {
				if (main_core.Type.isStringFilled(params.singleLink.href)) {
					this.singleLink.href = params.singleLink.href;
				}
				if (main_core.Type.isBoolean(params.singleLink.isSidePanel)) {
					this.singleLink.isSidePanel = params.singleLink.isSidePanel;
				}
			}
		}
		return babelHelpers.createClass(Section, [{
			key: "render",
			value: function render() {
				if (this.content) {
					return this.content;
				}
				this.content = this.getContent();
				const triggerElements = this.content.querySelectorAll('.ui-section__header');
				const elementList = [...triggerElements];
				if (this.canCollapse && !this.singleLink.href) {
					for (const element of elementList) {
						if (main_core.Type.isElementNode(element)) {
							main_core.Event.bind(element, 'click', () => {
								this.toggle();
							});
						}
					}
				} else if (this.singleLink.href) {
					for (const element of elementList) {
						if (main_core.Type.isElementNode(element)) {
							main_core.Event.bind(element, 'click', () => {
								if (this.singleLink.isSidePanel) {
									void _assertClassBrand$3(_Section_brand, this, _openSidePanel).call(this, this.singleLink.href);
								} else {
									window.open(this.singleLink.href, '_blank');
								}
							});
						}
					}
				}
				return this.content;
			}
		}, {
			key: "getId",
			value: function getId() {
				return this.id;
			}
		}, {
			key: "toggle",
			value: function toggle(open, withAnimation = true) {
				const container = this.render();
				const iconNode = container.querySelector('.ui-section__collapse-icon');
				this.isOpen = open === true || open === false ? open : !this.isOpen;
				const innerContainer = container.querySelector('.ui-section__section-body_inner');
				main_core.Dom.removeClass(innerContainer, 'ui-section__section-toggle-animation');
				if (withAnimation !== false) {
					main_core.Dom.addClass(innerContainer, 'ui-section__section-toggle-animation');
				}
				if (this.isOpen) {
					main_core.Dom.removeClass(iconNode, this.className.arrowDown);
					main_core.Dom.addClass(iconNode, this.className.arrowTop);
					main_core.Dom.addClass(container, this.className.bodyActive);
				} else {
					main_core.Dom.addClass(iconNode, this.className.arrowDown);
					main_core.Dom.removeClass(iconNode, this.className.arrowTop);
					main_core.Dom.removeClass(container, this.className.bodyActive);
				}
			}
		}, {
			key: "getContent",
			value: function getContent() {
				if (this.sectionWrapper) {
					return this.sectionWrapper;
				}
				const wrapperClasses = [this.isOpen ? this.className.bodyActive : '', this.canCollapse || this.singleLink.href ? 'clickable' : ''].join(' ');
				const hiddenClass = this.title ? '' : '--hidden';
				const wrapper = main_core.Tag.render`
			<div id="${this.id}" class="ui-section__wrapper ${wrapperClasses}">
				<div class="ui-section__header ${hiddenClass}">
					<span class="ui-section__title-icon ${this.className.titleIcon}"></span>
					<span class="ui-section__title">${this.title}</span>
					${this.isEnable ? '' : this.renderLockElement()}
					${this.singleLink.href ? _assertClassBrand$3(_Section_brand, this, _linkIconRender).call(this) : _assertClassBrand$3(_Section_brand, this, _collapseIconRender).call(this)}
				</div>
				<div class="ui-section__separator ${hiddenClass}"></div>
				<div class="ui-section__content ui-section__section-body_inner">
					<div class="ui-section__section-section-body_container">
						<div class="ui-section__row_box"></div>
					</div>
				</div>
			</div>
		`;
				this.sectionWrapper = wrapper;
				return wrapper;
			}
		}, {
			key: "addRows",
			value: function addRows(rows) {
				rows.forEach(item => {
					this.append(item.render());
				});
			}
		}, {
			key: "addRow",
			value: function addRow(row) {
				this.append(row.render());
			}
		}, {
			key: "append",
			value: function append(content) {
				main_core.Dom.append(content, _assertClassBrand$3(_Section_brand, this, _getRowsWrapper).call(this));
			}
		}, {
			key: "prepend",
			value: function prepend(content) {
				main_core.Dom.prepend(content, _assertClassBrand$3(_Section_brand, this, _getRowsWrapper).call(this));
			}
		}, {
			key: "renderTo",
			value: function renderTo(targetNode) {
				if (!main_core.Type.isDomNode(targetNode)) {
					throw new Error('Target node must be HTMLElement');
				}
				const node = this.render();
				main_core.Dom.append(node, targetNode);
				return node;
			}
		}, {
			key: "getBannerCode",
			value: function getBannerCode() {
				return this.bannerCode;
			}
		}, {
			key: "showBanner",
			value: function showBanner() {
				const bannerCode = this.getBannerCode();
				if (bannerCode) {
					void main_core.Runtime.loadExtension('ui.info-helper').then(extension => {
						extension.InfoHelper.show(bannerCode);
					});
				}
			}
		}, {
			key: "renderLockElement",
			value: function renderLockElement() {
				const lockElement = main_core.Tag.render`
			<span
				class="ui-section__title-icon ui-icon-set --lock field-has-lock"
				onclick="event.stopPropagation()"
			></span>
		`;
				main_core.Event.bind(lockElement, 'click', () => {
					this.showBanner();
				});
				return lockElement;
			}
		}]);
	}();
	async function _openSidePanel(url) {
		const extension = await main_core.Runtime.loadExtension('main.sidepanel');
		extension.SidePanel.Instance.open(url);
	}
	function _linkIconRender() {
		return main_core.Tag.render`
			<span class="ui-section__collapse-icon clickable ui-icon-set ${this.className.arrowRight}"></span>
		`;
	}
	function _collapseIconRender() {
		if (this.canCollapse) {
			const arrowClass = this.isOpen ? this.className.arrowTop : this.className.arrowDown;
			return main_core.Tag.render`<span class="ui-section__collapse-icon clickable ui-icon-set ${arrowClass}"></span>`;
		}
		return main_core.Tag.render`<span class="ui-section__collapse-icon"></span>`;
	}
	function _getRowsWrapper() {
		if (this.rowsWrapper) {
			return this.rowsWrapper;
		}
		this.rowsWrapper = this.render().querySelector('.ui-section__row_box');
		return this.rowsWrapper;
	}

	function _classPrivateFieldInitSpec$2(e, t, a) { _checkPrivateRedeclaration$2(e, t), t.set(e, a); }
	function _checkPrivateRedeclaration$2(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _classPrivateFieldGet$2(s, a) { return s.get(_assertClassBrand$2(s, a)); }
	function _classPrivateFieldSet$2(s, a, r) { return s.set(_assertClassBrand$2(s, a), r), r; }
	function _assertClassBrand$2(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var _node$1 = new WeakMap();
	var _content = new WeakMap();
	var _separatorClass = new WeakMap();
	var _className$1 = new WeakMap();
	var _isHidden$1 = new WeakMap();
	let Row = function () {
		function Row(params) {
			babelHelpers.classCallCheck(this, Row);
			_classPrivateFieldInitSpec$2(this, _node$1, null);
			_classPrivateFieldInitSpec$2(this, _content, void 0);
			_classPrivateFieldInitSpec$2(this, _separatorClass, '');
			_classPrivateFieldInitSpec$2(this, _className$1, void 0);
			_classPrivateFieldInitSpec$2(this, _isHidden$1, void 0);
			_classPrivateFieldSet$2(_content, this, params.content);
			_classPrivateFieldSet$2(_separatorClass, this, _getSeparatorClass.call(Row, params.separator));
			_classPrivateFieldSet$2(_className$1, this, main_core.Type.isStringFilled(params.className) ? params.className : '');
			_classPrivateFieldSet$2(_isHidden$1, this, params.isHidden === true);
		}
		return babelHelpers.createClass(Row, [{
			key: "render",
			value: function render() {
				if (_classPrivateFieldGet$2(_node$1, this)) {
					return _classPrivateFieldGet$2(_node$1, this);
				}
				const node = main_core.Tag.render`
			<div class="ui-section__row ${_classPrivateFieldGet$2(_separatorClass, this)} ${_classPrivateFieldGet$2(_className$1, this)}" ${_classPrivateFieldGet$2(_isHidden$1, this) ? 'hidden' : ''}>
				${_classPrivateFieldGet$2(_content, this)}
			</div>
		`;
				_classPrivateFieldSet$2(_node$1, this, node);
				return node;
			}
		}, {
			key: "append",
			value: function append(content) {
				main_core.Dom.append(content, this.render());
			}
		}, {
			key: "renderTo",
			value: function renderTo(targetNode) {
				if (!main_core.Type.isDomNode(targetNode)) {
					throw new Error('Target node must be HTMLElement');
				}
				const node = this.render();
				main_core.Dom.append(node, targetNode);
				return node;
			}
		}, {
			key: "hide",
			value: function hide() {
				main_core.Dom.hide(this.render());
			}
		}, {
			key: "show",
			value: function show() {
				main_core.Dom.show(this.render());
			}
		}, {
			key: "isHidden",
			value: function isHidden() {
				return _classPrivateFieldGet$2(_node$1, this) ? !main_core.Dom.isShown(_classPrivateFieldGet$2(_node$1, this)) : _classPrivateFieldGet$2(_isHidden$1, this);
			}
		}, {
			key: "toggle",
			value: function toggle() {
				main_core.Dom.toggle(this.render());
			}
		}]);
	}();
	function _getSeparatorClass(separator) {
		if (separator === 'top') {
			return '--top-separator';
		}
		return separator === 'bottom' ? '--bottom-separator' : '';
	}

	function _classPrivateFieldInitSpec$1(e, t, a) { _checkPrivateRedeclaration$1(e, t), t.set(e, a); }
	function _checkPrivateRedeclaration$1(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _classPrivateFieldGet$1(s, a) { return s.get(_assertClassBrand$1(s, a)); }
	function _classPrivateFieldSet$1(s, a, r) { return s.set(_assertClassBrand$1(s, a), r), r; }
	function _assertClassBrand$1(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var _popup = new WeakMap();
	let HelpMessage = function () {
		function HelpMessage(id, node, message) {
			babelHelpers.classCallCheck(this, HelpMessage);
			_classPrivateFieldInitSpec$1(this, _popup, void 0);
			_classPrivateFieldSet$1(_popup, this, new main_popup.Popup(id, node, {
				content: message,
				darkMode: true,
				autoHide: true,
				angle: true,
				offsetLeft: 20,
				bindOptions: {
					position: 'bottom'
				},
				closeByEsc: true
			}));
		}
		return babelHelpers.createClass(HelpMessage, [{
			key: "getPopup",
			value: function getPopup() {
				return _classPrivateFieldGet$1(_popup, this);
			}
		}, {
			key: "show",
			value: function show() {
				_classPrivateFieldGet$1(_popup, this).show();
			}
		}]);
	}();

	function _classPrivateFieldInitSpec(e, t, a) { _checkPrivateRedeclaration(e, t), t.set(e, a); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _classPrivateFieldGet(s, a) { return s.get(_assertClassBrand(s, a)); }
	function _classPrivateFieldSet(s, a, r) { return s.set(_assertClassBrand(s, a), r), r; }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	var _isHidden = new WeakMap();
	var _node = new WeakMap();
	var _className = new WeakMap();
	let SeparatorRow = function () {
		function SeparatorRow(params) {
			babelHelpers.classCallCheck(this, SeparatorRow);
			_classPrivateFieldInitSpec(this, _isHidden, void 0);
			_classPrivateFieldInitSpec(this, _node, null);
			_classPrivateFieldInitSpec(this, _className, void 0);
			const options = main_core.Type.isNil(params) ? {} : params;
			_classPrivateFieldSet(_isHidden, this, options.isHidden === true);
			_classPrivateFieldSet(_className, this, main_core.Type.isStringFilled(options.className) ? options.className : '');
		}
		return babelHelpers.createClass(SeparatorRow, [{
			key: "render",
			value: function render() {
				if (_classPrivateFieldGet(_node, this)) {
					return _classPrivateFieldGet(_node, this);
				}
				const node = main_core.Tag.render`
			<div class="ui-section__separator-row ${_classPrivateFieldGet(_className, this)}" ${_classPrivateFieldGet(_isHidden, this) ? 'hidden' : ''}></div>
		`;
				_classPrivateFieldSet(_node, this, node);
				return node;
			}
		}, {
			key: "append",
			value: function append(content) {
				main_core.Dom.append(content, this.render());
			}
		}, {
			key: "renderTo",
			value: function renderTo(targetNode) {
				if (!main_core.Type.isDomNode(targetNode)) {
					throw new Error('Target node must be HTMLElement');
				}
				const node = this.render();
				main_core.Dom.append(node, targetNode);
				return node;
			}
		}, {
			key: "hide",
			value: function hide() {
				main_core.Dom.hide(this.render());
			}
		}, {
			key: "show",
			value: function show() {
				main_core.Dom.show(this.render());
			}
		}, {
			key: "isHidden",
			value: function isHidden() {
				return _classPrivateFieldGet(_node, this) ? !main_core.Dom.isShown(_classPrivateFieldGet(_node, this)) : _classPrivateFieldGet(_isHidden, this);
			}
		}, {
			key: "toggle",
			value: function toggle() {
				main_core.Dom.toggle(this.render());
			}
		}]);
	}();

	exports.HelpMessage = HelpMessage;
	exports.Row = Row;
	exports.Section = Section;
	exports.SeparatorRow = SeparatorRow;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Main);
//# sourceMappingURL=section.bundle.js.map
