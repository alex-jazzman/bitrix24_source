/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const SIZE_CLASSES = {
		XS: 'ui-loader__bullet--xs',
		S: 'ui-loader__bullet--sm',
		M: 'ui-loader__bullet--md',
		L: 'ui-loader__bullet--lg',
		XL: 'ui-loader__bullet--xl'
	};
	class Loader {
		target;
		type;
		size;
		color;
		layout;
		constructor(options = {}) {
			const settings = main_core.Type.isObjectLike(options) ? options : {};
			this.target = main_core.Type.isElementNode(settings.target) ? settings.target : null;
			this.type = main_core.Type.isString(settings.type) ? settings.type : null;
			this.size = main_core.Type.isString(settings.size) ? settings.size : null;
			this.color = main_core.Type.isStringFilled(settings.color) ? settings.color : null;
			this.layout = {
				container: null,
				bulletContainer: null
			};
		}
		getContainer() {
			if (!this.layout.container) {
				this.layout.container = main_core.Tag.render`
				<div class="ui-loader__container ui-loader__scope">
					${this.type === 'BULLET' ? this.bulletLoader() : ''}
				</div>
			`;
			}
			return this.layout.container;
		}
		bulletLoader() {
			const color = this.color ? `background: ${this.color};` : '';
			if (!this.layout.bulletContainer) {
				this.layout.bulletContainer = main_core.Tag.render`
				<div class="ui-loader__bullet">
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
				</div>
			`;
			}
			return this.layout.bulletContainer;
		}
		show() {
			main_core.Dom.style(this.getContainer(), 'display', 'block');
		}
		hide() {
			main_core.Dom.style(this.getContainer(), 'display', '');
		}
		render() {
			if (!main_core.Type.isElementNode(this.target)) {
				console.warn('BX.UI.Loader: target is not a DOM element, the loader is not rendered');
				return;
			}
			main_core.Dom.append(this.getContainer(), this.target);
			this.applySize();
		}
		applySize() {
			if (this.type !== 'BULLET') {
				return;
			}
			main_core.Dom.removeClass(this.layout.container, Object.values(SIZE_CLASSES));
			const className = this.size ? SIZE_CLASSES[this.size.toUpperCase()] : null;
			if (className) {
				main_core.Dom.addClass(this.layout.container, className);
			}
		}
	}

	exports.Loader = Loader;

})(this.BX.UI = this.BX.UI || {}, BX);
//# sourceMappingURL=loader.bundle.js.map
