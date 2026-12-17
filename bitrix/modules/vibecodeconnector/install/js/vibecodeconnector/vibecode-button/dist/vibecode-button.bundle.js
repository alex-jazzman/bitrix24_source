/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_buttons, vibecodeconnector_openPlatform) {
	'use strict';

	class VibecodeButton {
		#button;
		constructor() {
			const settings = main_core.Extension.getSettings('vibecodeconnector.vibecode-button');
			const href = vibecodeconnector_openPlatform.getPlatformUrl();
			const brand = settings.get('brand') === 'alaio' ? 'alaio' : 'bitrix24';
			const brandName = settings.get('brandName') ?? '';
			this.#button = new ui_buttons.Button({
				useAirDesign: true,
				link: href,
				text: brandName,
				icon: ui_buttons.ButtonIcon.VIBECODE,
				size: ui_buttons.ButtonSize.SMALL,
				className: 'vibecodeconnector-vibecode-button',
				dataset: {
					vibecodeBrand: brand,
					testid: 'vibecode-button'
				},
				props: {
					target: '_blank',
					rel: 'noopener noreferrer'
				}
			});
			this.#button.addClass('--ui-context-edge-dark');
			bindPlatformLink(this.#button.render());
			this.#button.startShimmer();
		}
		render() {
			return this.#button.render();
		}
		setCollapsed(collapsed = true) {
			this.#button.setCollapsed(collapsed);
			return this;
		}
	}
	const boundLinks = new WeakSet();
	function bindPlatformLink(node) {
		if (boundLinks.has(node)) {
			return;
		}
		boundLinks.add(node);
		main_core.Dom.attr(node, 'data-slider-ignore-autobinding', 'true');
		main_core.Event.bind(node, 'click', vibecodeconnector_openPlatform.openPlatform);
	}
	function startServerButtonsShimmer() {
		const selector = '.vibecodeconnector-vibecode-button[data-btn-uniqid]';
		const start = node => {
			bindPlatformLink(node);
			if (node.querySelector('.ui-button__shimmer')) {
				return;
			}
			const button = ui_buttons.ButtonManager.createFromNode(node);
			if (button instanceof ui_buttons.Button) {
				button.startShimmer();
			}
		};
		const attachWithin = root => {
			root.querySelectorAll(selector).forEach(node => start(node));
		};
		attachWithin(document);
		new MutationObserver(mutations => {
			mutations.forEach(({
				addedNodes
			}) => {
				addedNodes.forEach(node => {
					if (node instanceof Element) {
						if (node.matches(selector)) {
							start(node);
						}
						attachWithin(node);
					}
				});
			});
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	startServerButtonsShimmer();

	exports.VibecodeButton = VibecodeButton;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.UI, BX.Vibecodeconnector);
//# sourceMappingURL=vibecode-button.bundle.js.map
