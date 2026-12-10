/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core_zIndexManager) {
	'use strict';

	const SLIDER_LAYER = 0;
	const WIDGET_LAYER = 1;
	const ABOVE_WIDGET_LAYER = 2;

	function registerAboveSliders(container) {
		main_core_zIndexManager.ZIndexManager.register(container, {
			alwaysOnTop: WIDGET_LAYER
		});
	}

	function findComponent(element) {
		return main_core_zIndexManager.ZIndexManager.getStack(document.body)?.getComponent(element) ?? main_core_zIndexManager.ZIndexManager.getComponent(element) ?? null;
	}
	function findRegisteredContainer(node) {
		let current = node;
		while (current && current !== document.body) {
			const component = findComponent(current);
			if (component) {
				return component;
			}
			current = current.parentElement;
		}
		return null;
	}

	function raiseAboveWidget(node) {
		const component = findRegisteredContainer(node);
		if (!component || Number(component.getAlwaysOnTop()) === WIDGET_LAYER) {
			return;
		}
		component.setAlwaysOnTop(ABOVE_WIDGET_LAYER);
		component.getStack()?.sort();
	}

	function lowerBelowWidget(node) {
		const component = findRegisteredContainer(node);
		if (!component || Number(component.getAlwaysOnTop()) !== ABOVE_WIDGET_LAYER) {
			return;
		}
		component.setAlwaysOnTop(SLIDER_LAYER);
		component.getStack()?.sort();
	}

	exports.lowerBelowWidget = lowerBelowWidget;
	exports.raiseAboveWidget = raiseAboveWidget;
	exports.registerAboveSliders = registerAboveSliders;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {}, BX);
//# sourceMappingURL=z-index.bundle.js.map
