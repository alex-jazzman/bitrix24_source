/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_designTokens, main_core) {
	'use strict';

	class AlertColor {
		static DEFAULT = 'ui-alert-default';
		static DANGER = 'ui-alert-danger';
		static SUCCESS = 'ui-alert-success';
		static WARNING = 'ui-alert-warning';
		static PRIMARY = 'ui-alert-primary';
		static INFO = 'ui-alert-info';
	}

	class AlertSize {
		static MD = 'ui-alert-md';
		static XS = 'ui-alert-xs';
	}

	class AlertIcon {
		static NONE = '';
		static INFO = 'ui-alert-icon-info';
		static WARNING = 'ui-alert-icon-warning';
		static DANGER = 'ui-alert-icon-danger';
		static FORBIDDEN = 'ui-alert-icon-forbidden';
	}

	const ANIMATED_STYLES = ['overflow', 'height', 'paddingTop', 'paddingBottom', 'marginBottom', 'opacity'];
	class Alert {
		static Color = AlertColor;
		static Size = AlertSize;
		static Icon = AlertIcon;
		#text = '';
		#color;
		#size;
		#icon;
		#closeBtn;
		#animated;
		#customClass;
		#beforeMessageHtml;
		#afterMessageHtml;
		#container = null;
		#textContainer = null;
		#classList = '';
		#closeNode = null;
		#isOpeningAnimated = false;
		#closingTimers = [];
		#openingTimers = [];
		#savedStyles = null;
		#lastPlace = null;
		constructor(options = {}) {
			this.#color = options.color;
			this.#size = options.size;
			this.#icon = options.icon;
			this.#closeBtn = options.closeBtn === true;
			this.#animated = options.animated === true;
			this.#customClass = options.customClass;
			this.#beforeMessageHtml = main_core.Type.isElementNode(options.beforeMessageHtml) ? options.beforeMessageHtml : undefined;
			this.#afterMessageHtml = main_core.Type.isElementNode(options.afterMessageHtml) ? options.afterMessageHtml : undefined;
			this.setText(options.text);
			this.#setClassList();
		}
		setColor(color) {
			this.#color = color;
			this.#setClassList();
		}
		getColor() {
			return this.#color;
		}
		setSize(size) {
			this.#size = size;
			this.#setClassList();
		}
		getSize() {
			return this.#size;
		}
		setIcon(icon) {
			this.#icon = icon;
			this.#setClassList();
		}
		getIcon() {
			return this.#icon;
		}
		setText(text) {
			this.#text = Alert.#normalizeText(text);
			this.getTextContainer().innerHTML = this.#text;
			this.#syncContainer();
		}
		static #normalizeText(text) {
			if (main_core.Type.isString(text)) {
				return text;
			}
			return main_core.Type.isNumber(text) ? String(text) : '';
		}
		getText() {
			return this.#text;
		}
		getTextContainer() {
			if (!this.#textContainer) {
				this.#textContainer = main_core.Dom.create('span', {
					props: {
						className: 'ui-alert-message'
					}
				});
			}
			return this.#textContainer;
		}
		setCloseBtn(closeBtn) {
			this.#closeBtn = closeBtn === true;
			if (this.#closeBtn) {
				this.#syncContainer();
			} else {
				main_core.Dom.remove(this.#closeNode);
			}
		}
		getCloseBtn() {
			if (!this.#closeBtn) {
				return null;
			}
			if (!this.#closeNode) {
				this.#closeNode = main_core.Dom.create('span', {
					props: {
						className: 'ui-alert-close-btn'
					},
					attrs: {
						role: 'button',
						tabindex: '0',
						'aria-label': main_core.Loc.getMessage('JS_CORE_WINDOW_CLOSE') ?? ''
					},
					events: {
						click: this.#handleCloseBtnClick.bind(this),
						keydown: this.#handleCloseBtnKeyDown.bind(this)
					}
				});
			}
			return this.#closeNode;
		}
		#handleCloseBtnClick() {
			if (this.#animated === true) {
				this.animateClosing();
				return;
			}
			if (this.#isClosing()) {
				this.#cancelClosing();
				this.#restoreStyles();
			}
			this.#removeContainer();
		}
		#handleCloseBtnKeyDown(event) {
			const {
				key
			} = event;
			if (key === 'Enter' || key === ' ') {
				event.preventDefault();
				this.#handleCloseBtnClick();
			}
		}
		setBeforeMessageHtml(element) {
			if (!main_core.Type.isElementNode(element)) {
				return;
			}
			this.#replaceMessageNode(this.#beforeMessageHtml, element);
			this.#beforeMessageHtml = element;
			this.#syncContainer();
		}
		getBeforeMessageHtml() {
			return this.#beforeMessageHtml;
		}
		setAfterMessageHtml(element) {
			if (!main_core.Type.isElementNode(element)) {
				return;
			}
			this.#replaceMessageNode(this.#afterMessageHtml, element);
			this.#afterMessageHtml = element;
			this.#syncContainer();
		}
		#replaceMessageNode(previous, next) {
			if (previous && previous !== next && previous.parentNode === this.#textContainer) {
				main_core.Dom.remove(previous);
			}
		}
		#syncContainer() {
			if (this.#container) {
				this.#getOrCreateContainer();
			}
		}
		getAfterMessageHtml() {
			return this.#afterMessageHtml;
		}
		setCustomClass(customClass) {
			this.#customClass = customClass;
			this.#setClassList();
		}
		getCustomClass() {
			return this.#customClass;
		}
		#setClassList() {
			this.#classList = ['ui-alert', this.#color, this.#size, this.#icon, this.#customClass].filter(Boolean).join(' ');
			this.updateClassList();
		}
		updateClassList() {
			this.#container?.setAttribute('class', this.#classList);
		}
		#style(props) {
			main_core.Dom.style(this.#container, props);
		}
		animateOpening() {
			this.#cancelClosing();
			this.#saveStyles();
			this.#style({
				overflow: 'hidden',
				height: 0,
				paddingTop: 0,
				paddingBottom: 0,
				marginBottom: 0,
				opacity: 0
			});
			this.#cancelOpening();
			this.#openingTimers = [setTimeout(() => {
				this.#restoreStyles(ANIMATED_STYLES.filter(name => name !== 'overflow'));
			}, 10),
			setTimeout(() => {
				this.#openingTimers = [];
				this.#restoreStyles();
			}, 200)];
		}
		animateClosing() {
			this.#cancelOpening();
			this.#cancelClosing();
			if (!this.#container) {
				return;
			}
			this.#saveStyles();
			this.#style({
				overflow: 'hidden'
			});
			const alertWrapPos = main_core.Dom.getPosition(this.#container);
			this.#style({
				height: `${alertWrapPos.height}px`
			});
			this.#closingTimers = [setTimeout(() => {
				this.#style({
					height: 0,
					paddingTop: 0,
					paddingBottom: 0,
					marginBottom: 0,
					opacity: 0
				});
			}, 10), setTimeout(() => {
				this.#closingTimers = [];
				this.#restoreStyles();
				this.#removeContainer();
			}, 260)];
		}
		#cancelOpening() {
			this.#openingTimers.forEach(timer => clearTimeout(timer));
			this.#openingTimers = [];
		}
		#isClosing() {
			return this.#closingTimers.length > 0;
		}
		#cancelClosing() {
			this.#closingTimers.forEach(timer => clearTimeout(timer));
			this.#closingTimers = [];
		}
		#resumeCancelledClosing() {
			if (!this.#isClosing()) {
				return;
			}
			this.#cancelClosing();
			if (this.#animated) {
				this.animateOpening();
			} else {
				this.#restoreStyles();
			}
		}
		#saveStyles() {
			const container = this.#container;
			if (!container || this.#savedStyles) {
				return;
			}
			const inlineStyle = container.style;
			this.#savedStyles = Object.fromEntries(ANIMATED_STYLES.map(name => [name, inlineStyle[name]]));
		}
		#restoreStyles(names = ANIMATED_STYLES) {
			const saved = this.#savedStyles ?? {};
			this.#style(Object.fromEntries(names.map(name => [name, saved[name] || null])));
			if (names.length === ANIMATED_STYLES.length) {
				this.#savedStyles = null;
			}
		}
		show() {
			const container = this.#container;
			if (container?.isConnected && !this.#isClosing()) {
				return;
			}
			if (this.#restoreToLastPlace()) {
				this.#isOpeningAnimated = true;
			}
			this.animateOpening();
		}
		#restoreToLastPlace() {
			const container = this.#container;
			const place = this.#lastPlace;
			const parent = place?.parent.deref();
			if (!container || container.isConnected || !place || !parent?.isConnected) {
				return false;
			}
			const next = place.next?.deref();
			const previous = place.previous?.deref();
			if (next?.parentNode === parent) {
				main_core.Dom.insertBefore(container, next);
			} else if (previous?.parentNode === parent) {
				main_core.Dom.insertAfter(container, previous);
			} else if (place.previous === null) {
				main_core.Dom.prepend(container, parent);
			} else {
				main_core.Dom.append(container, parent);
			}
			return true;
		}
		hide() {
			this.animateClosing();
		}
		getContainer() {
			const container = this.#getOrCreateContainer();
			if (this.#animated === true && !this.#isOpeningAnimated) {
				this.#isOpeningAnimated = true;
				this.animateOpening();
			}
			return container;
		}
		#getOrCreateContainer() {
			if (!this.#container) {
				this.#container = main_core.Tag.render`<div class="${this.#classList}">${this.getTextContainer()}</div>`;
			}
			const container = this.#container;
			const textContainer = this.getTextContainer();
			const closeNode = this.getCloseBtn();
			const before = this.#beforeMessageHtml;
			const after = this.#afterMessageHtml;
			if (closeNode && closeNode.parentNode !== container) {
				main_core.Dom.append(closeNode, container);
			}
			if (main_core.Type.isElementNode(before) && textContainer.firstChild !== before) {
				main_core.Dom.prepend(before, textContainer);
			}
			if (main_core.Type.isElementNode(after) && textContainer.lastChild !== after) {
				main_core.Dom.append(after, textContainer);
			}
			return container;
		}
		#removeContainer() {
			const container = this.#container;
			const parent = container?.parentElement;
			if (container && parent) {
				const {
					previousSibling,
					nextSibling
				} = container;
				this.#lastPlace = {
					parent: new WeakRef(parent),
					previous: previousSibling ? new WeakRef(previousSibling) : null,
					next: nextSibling ? new WeakRef(nextSibling) : null
				};
			}
			main_core.Dom.remove(container);
			this.#isOpeningAnimated = false;
		}
		render() {
			return this.getContainer();
		}
		renderTo(node) {
			if (!main_core.Type.isDomNode(node)) {
				return null;
			}
			this.#resumeCancelledClosing();
			this.#lastPlace = null;
			if (this.#container && !this.#container.isConnected) {
				this.#isOpeningAnimated = false;
			}
			const container = this.getContainer();
			main_core.Dom.append(container, node);
			return container;
		}
		destroy() {
			this.#cancelOpening();
			this.#cancelClosing();
			this.#removeContainer();
			this.#lastPlace = null;
			this.#savedStyles = null;
			this.#container = null;
			this.#textContainer = null;
			this.#closeNode = null;
			this.#beforeMessageHtml = null;
			this.#afterMessageHtml = null;
			this.#text = '';
		}
	}

	exports.Alert = Alert;
	exports.AlertColor = AlertColor;
	exports.AlertIcon = AlertIcon;
	exports.AlertSize = AlertSize;

})(this.BX.UI = this.BX.UI || {}, window, BX);
//# sourceMappingURL=alert.bundle.js.map
