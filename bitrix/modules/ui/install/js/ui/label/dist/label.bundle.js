/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_designTokens, ui_fonts_opensans, main_core, main_loader, ui_iconSet_api_core) {
	'use strict';

	class LabelColor {
		static DEFAULT = 'ui-label-default';
		static DANGER = 'ui-label-danger';
		static SUCCESS = 'ui-label-success';
		static WARNING = 'ui-label-warning';
		static PRIMARY = 'ui-label-primary';
		static SECONDARY = 'ui-label-secondary';
		static LIGHT = 'ui-label-light';
		static TAG_SECONDARY = 'ui-label-tag-secondary';
		static TAG_LIGHT = 'ui-label-tag-light';
		static LIGHT_BLUE = 'ui-label-lightblue';
		static LIGHT_GREEN = 'ui-label-lightgreen';
		static ORANGE = 'ui-label-orange';
		static LIGHT_ORANGE = 'ui-label-lightorange';
		static YELLOW = 'ui-label-yellow';
		static LIGHT_YELLOW = 'ui-label-lightyellow';
		static LIGHT_RED = 'ui-label-lightred';
		static LAVENDER = 'ui-label-lavender';
		static COPILOT_LIGHT = 'ui-label-copilot-light';
		static COPILOT_LIGHT_REVERSE = 'ui-label-copilot-light-reverse';
	}

	class LabelSize {
		static MD = 'ui-label-md';
		static SM = 'ui-label-sm';
		static LG = 'ui-label-lg';
	}

	const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
	function isLinkAllowed(link) {
		if (!link) {
			return false;
		}
		try {
			return SAFE_LINK_PROTOCOLS.has(new URL(String(link), window.location.href).protocol);
		} catch {
			return false;
		}
	}
	function createContainer(link, className) {
		return isLinkAllowed(link) ? main_core.Tag.render`<a href="${String(link)}" class="${className}"></a>` : main_core.Tag.render`<div class="${className}"></div>`;
	}
	class Label {
		static Color = LabelColor;
		static Size = LabelSize;
		text;
		color;
		size;
		link;
		fill;
		customClass;
		icon;
		status;
		loader = null;
		classList;
		textContainer = null;
		iconNode = null;
		node;
		constructor(options) {
			this.text = options.text;
			this.color = options.color;
			this.size = options.size;
			this.link = options.link;
			this.icon = options.icon;
			this.fill = Boolean(options.fill);
			this.customClass = options.customClass;
			this.classList = 'ui-label';
			this.status = options.status;
			this.loader = options.loader ?? null;
			this.node = {
				container: null,
				status: null
			};
			this.setText(this.text);
			this.setClassList();
		}
		setColor(color) {
			this.color = color;
			this.setClassList();
		}
		getColor() {
			return this.color;
		}
		setFill(fill) {
			this.fill = Boolean(fill);
			this.setClassList();
		}
		getFill() {
			return this.fill;
		}
		setSize(size) {
			this.size = size;
			this.setClassList();
		}
		getSize() {
			return this.size;
		}
		setLink(link) {
			this.link = link;
			const container = this.node.container;
			if (!container) {
				return;
			}
			const hasLink = isLinkAllowed(link);
			const isAnchor = container.tagName === 'A';
			if (hasLink && isAnchor) {
				main_core.Dom.attr(container, 'href', main_core.Text.decode(String(link)));
				return;
			}
			if (hasLink === isAnchor) {
				return;
			}
			if (!container.parentNode) {
				if (isAnchor) {
					container.removeAttribute('href');
				}
				return;
			}
			const hasFocus = document.activeElement === container;
			const newContainer = createContainer(link, this.getClassList());
			[...container.attributes].forEach(({
				name,
				value
			}) => {
				if (name !== 'href') {
					newContainer.setAttribute(name, value);
				}
			});
			[...container.childNodes].forEach(child => {
				main_core.Dom.append(child, newContainer);
			});
			main_core.Dom.replace(container, newContainer);
			this.node.container = newContainer;
			if (hasFocus) {
				newContainer.focus();
			}
		}
		getLink() {
			return this.link;
		}
		setText(text) {
			this.text = text;
			const textContainer = this.getTextContainer();
			if (main_core.Type.isDomNode(text)) {
				main_core.Dom.clean(textContainer);
				main_core.Dom.append(text, textContainer);
			} else {
				textContainer.textContent = main_core.Type.isString(text) || main_core.Type.isNumber(text) ? String(text) : '';
			}
			return this;
		}
		getText() {
			return this.text;
		}
		getTextContainer() {
			if (!this.textContainer) {
				this.textContainer = main_core.Tag.render`<span class="ui-label-inner"></span>`;
			}
			return this.textContainer;
		}
		setCustomClass(customClass) {
			this.customClass = customClass;
			this.setClassList();
		}
		getCustomClass() {
			return this.customClass;
		}
		setClassList() {
			this.classList = 'ui-label';
			if (main_core.Type.isStringFilled(this.getColor())) {
				this.classList = `${this.classList} ${this.color}`;
			}
			if (main_core.Type.isStringFilled(this.getSize())) {
				this.classList = `${this.classList} ${this.size}`;
			}
			if (main_core.Type.isStringFilled(this.getCustomClass())) {
				this.classList = `${this.classList} ${this.customClass}`;
			}
			if (this.fill) {
				this.classList = `${this.classList} ui-label-fill`;
			}
			this.updateClassList();
		}
		getClassList() {
			return this.classList;
		}
		updateClassList() {
			this.node.container?.setAttribute('class', this.classList);
		}
		getIconAction() {
			const iconNode = main_core.Tag.render`<div class="ui-label-icon"></div>`;
			this.iconNode = iconNode;
			Object.entries(this.icon ?? {}).forEach(([eventName, handler]) => {
				main_core.Event.bind(iconNode, eventName, handler);
			});
			return iconNode;
		}
		getLoader() {
			if (!this.loader) {
				this.loader = new main_loader.Loader({
					size: 12,
					target: this.getContainerStatus()
				});
			}
			return this.loader;
		}
		setStatus(status) {
			if (status === '' || status === null) {
				this.status = null;
			} else if (!main_core.Type.isUndefined(status)) {
				this.status = status;
			}
			main_core.Dom.clean(this.getContainerStatus());
			main_core.Dom.removeClass(this.getContainerStatus(), '--icon');
			if (!main_core.Type.isStringFilled(this.status)) {
				return;
			}
			const normalizedStatus = this.status.toUpperCase();
			if (normalizedStatus === 'LOADING') {
				const loader = this.getLoader();
				main_core.Dom.append(loader.layout, this.getContainerStatus());
				void loader.show();
			}
			if (normalizedStatus === 'CHECK') {
				const icon = new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Main.CHECK,
					size: 10
				});
				main_core.Dom.addClass(this.getContainerStatus(), '--icon');
				main_core.Dom.append(icon.render(), this.getContainerStatus());
			}
		}
		getContainerStatus() {
			if (!this.node.status) {
				this.node.status = main_core.Tag.render`
				<div class="ui-label-status"></div>
			`;
			}
			return this.node.status;
		}
		getContainer() {
			if (!this.node.container) {
				this.node.container = createContainer(this.getLink(), this.getClassList());
				main_core.Dom.append(this.getContainerStatus(), this.node.container);
				main_core.Dom.append(this.getTextContainer(), this.node.container);
				if (main_core.Type.isPlainObject(this.icon)) {
					main_core.Dom.append(this.getIconAction(), this.node.container);
				}
			}
			return this.node.container;
		}
		render() {
			if (this.status) {
				this.setStatus(this.status);
			}
			return this.getContainer();
		}
	}

	exports.Label = Label;
	exports.LabelColor = LabelColor;
	exports.LabelSize = LabelSize;

})(this.BX.UI = this.BX.UI || {}, window, BX, BX, BX, BX.UI.IconSet);
//# sourceMappingURL=label.bundle.js.map
