/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
(function (exports, main_core, ui_a11y) {
	'use strict';

	function hasAccessibleName(options) {
		return !main_core.Type.isNil(options.titleBar) || main_core.Type.isStringFilled(options.ariaLabel) || main_core.Type.isStringFilled(options.ariaLabelledBy);
	}
	function withAccessibleName(options, accessibleName) {
		const result = {
			...options
		};
		if (!hasAccessibleName(result) && main_core.Type.isStringFilled(accessibleName)) {
			result.ariaLabel = accessibleName;
		}
		return result;
	}
	function withMenuDefaults(options, accessibleName) {
		const result = withAccessibleName(options, accessibleName);

		// Menu navigation moves focus into the menu on keyboard open only when the popup has a focus trap,
		// and Menu creates one by default only when the ui.a11y flag is on. Tab still closes the menu.
		if (main_core.Type.isNil(result.focusTrap)) {
			result.focusTrap = {
				initialFocus: 'container'
			};
		}
		return result;
	}
	function withDialogDefaults(options, accessibleName) {
		const result = withAccessibleName(options, accessibleName);
		if (main_core.Type.isNil(result.focusTrap)) {
			result.focusTrap = true;
		}
		if (main_core.Type.isNil(result.closeByEsc)) {
			result.closeByEsc = true;
		}
		return result;
	}
	function isFocusLostOrInside(container) {
		const activeElement = document.activeElement;
		if (!activeElement || activeElement === document.body) {
			return true;
		}
		return main_core.Type.isDomNode(container) && container.contains(activeElement);
	}
	function bindMenuButton(button, menu) {
		if (!main_core.Type.isElementNode(button) || !menu) {
			return;
		}
		main_core.Dom.attr(button, 'aria-haspopup', 'menu');
		main_core.Dom.attr(button, 'aria-expanded', 'false');
		menu.subscribe('onShow', () => {
			main_core.Dom.attr(button, 'aria-expanded', 'true');
		});
		menu.subscribe('onClose', () => {
			main_core.Dom.attr(button, 'aria-expanded', 'false');
			if (button.isConnected && isFocusLostOrInside(menu.getMenuContainer?.())) {
				button.focus();
			}
		});
	}

	function getWindowAnnouncer(targetWindow) {
		const announcer = targetWindow.BX?.UI?.Accessibility?.LiveAnnouncer;
		return main_core.Type.isFunction(announcer?.announce) ? announcer : null;
	}
	function getAnnouncerWindow(currentWindow = window) {
		try {
			const topWindow = currentWindow.top;
			if (topWindow && topWindow !== currentWindow && getWindowAnnouncer(topWindow)) {
				return topWindow;
			}
		} catch {
			// Cross-origin top window is not accessible.
		}
		return currentWindow;
	}
	function announce(text, politeness) {
		if (!main_core.Type.isStringFilled(text) || text.trim() === '') {
			return;
		}
		const targetWindow = getAnnouncerWindow();
		const announcer = getWindowAnnouncer(targetWindow) ?? ui_a11y.LiveAnnouncer;
		announcer.announce(text, politeness);
	}
	function announceValue(text) {
		announce(text, 'polite');
	}
	function announceError(text) {
		if (!main_core.Type.isStringFilled(text) || text.trim() === '') {
			return;
		}
		announce(main_core.Loc.getMessage('SALESCENTER_A11Y_ERROR_ARIA', {
			'#ERROR#': text
		}), 'assertive');
	}
	function announceResult(text) {
		announce(text, 'polite');
	}

	exports.announceError = announceError;
	exports.announceResult = announceResult;
	exports.announceValue = announceValue;
	exports.bindMenuButton = bindMenuButton;
	exports.getAnnouncerWindow = getAnnouncerWindow;
	exports.withDialogDefaults = withDialogDefaults;
	exports.withMenuDefaults = withMenuDefaults;

})(this.BX.Salescenter.A11y = this.BX.Salescenter.A11y || {}, BX, BX.UI.Accessibility);
//# sourceMappingURL=a11y.bundle.js.map
