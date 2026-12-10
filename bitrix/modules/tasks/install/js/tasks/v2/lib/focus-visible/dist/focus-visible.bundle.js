/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, ui_a11y) {
	'use strict';

	const focusVisibleAttribute = 'data-focus-visible';
	const handlersByElement = new WeakMap();
	const focusVisible = {
		mounted(element) {
			const handlers = {
				focusIn: () => {
					if (ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'keyboard') {
						element.removeAttribute(focusVisibleAttribute);
					} else {
						element.setAttribute(focusVisibleAttribute, 'false');
					}
				},
				focusOut: () => element.removeAttribute(focusVisibleAttribute)
			};
			handlersByElement.set(element, handlers);
			main_core.Event.bind(element, 'focusin', handlers.focusIn);
			main_core.Event.bind(element, 'focusout', handlers.focusOut);
		},
		beforeUnmount(element) {
			const handlers = handlersByElement.get(element);
			if (handlers) {
				main_core.Event.unbind(element, 'focusin', handlers.focusIn);
				main_core.Event.unbind(element, 'focusout', handlers.focusOut);
				handlersByElement.delete(element);
			}
			element.removeAttribute(focusVisibleAttribute);
		}
	};

	exports.focusVisible = focusVisible;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX, BX.UI.Accessibility);
//# sourceMappingURL=focus-visible.bundle.js.map
