/* eslint-disable */
this.BX = this.BX || {};
this.BX.Catalog = this.BX.Catalog || {};
(function (exports, main_core, ui_a11y) {
	'use strict';

	function announceTotal(formattedTotal) {
		if (!main_core.Type.isStringFilled(formattedTotal)) {
			return;
		}
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('CATALOG_STORE_A11Y_TOTAL_ARIA', {
			'#TOTAL#': formattedTotal
		}) ?? formattedTotal, 'polite');
	}
	function announceError(errorText) {
		if (!main_core.Type.isStringFilled(errorText)) {
			return;
		}
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('CATALOG_STORE_A11Y_ERROR_ARIA', {
			'#ERROR_TEXT#': errorText
		}) ?? errorText, 'assertive');
	}
	function resolveTopWindow() {
		try {
			if (window.top && window.top !== window) {
				return window.top.document ? window.top : null;
			}
		} catch {
		}
		return null;
	}
	const DEFERRED_KEY = 'catalog-store-a11y-deferred';
	const DEFERRED_MAX_AGE = 120_000;
	const DELIVERY_DELAY = 1000;
	function getStorage() {
		try {
			return sessionStorage;
		} catch {
			return null;
		}
	}
	function readDeferred(storage) {
		try {
			const records = JSON.parse(storage?.getItem(DEFERRED_KEY) || '[]');
			return main_core.Type.isArray(records) ? records : [];
		} catch {
			return [];
		}
	}
	function writeDeferred(storage, records) {
		try {
			if (records.length === 0) {
				storage?.removeItem(DEFERRED_KEY);
			} else {
				storage?.setItem(DEFERRED_KEY, JSON.stringify(records));
			}
		} catch {
		}
	}
	function announceQueued(announcer, timerWindow, message, isError) {
		const storage = getStorage();
		const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
		writeDeferred(storage, [...readDeferred(storage), {
			id,
			message,
			isError,
			at: Date.now()
		}]);
		announcer.announce(message, isError ? 'assertive' : 'polite');
		timerWindow.setTimeout(() => {
			writeDeferred(storage, readDeferred(storage).filter(record => record.id !== id));
		}, DELIVERY_DELAY);
	}
	function queueOperationResult(message, isError) {
		if (!main_core.Type.isStringFilled(message)) {
			return;
		}
		announceQueued(ui_a11y.LiveAnnouncer, window, message, isError);
	}
	function getTopAnnouncer(topWindow) {
		const announcer = topWindow?.BX?.UI?.Accessibility?.LiveAnnouncer;
		return announcer && main_core.Type.isFunction(announcer.announce) ? announcer : null;
	}
	function announceOperationResult(message, isError) {
		if (!main_core.Type.isStringFilled(message)) {
			return;
		}
		const topWindow = resolveTopWindow();
		const topQueue = topWindow?.BX?.Catalog?.StoreA11y?.queueOperationResult;
		if (main_core.Type.isFunction(topQueue)) {
			topQueue(message, isError);
			return;
		}
		const topAnnouncer = getTopAnnouncer(topWindow);
		if (topWindow && topAnnouncer) {
			announceQueued(topAnnouncer, topWindow, message, isError);
			return;
		}
		ui_a11y.LiveAnnouncer.announce(message, isError ? 'assertive' : 'polite');
	}
	function flushDeferredAnnouncements(now = Date.now()) {
		const storage = getStorage();
		const records = readDeferred(storage);
		if (records.length === 0) {
			return;
		}
		const topWindow = resolveTopWindow();
		const isFrame = window.top !== window;
		if (isFrame && !topWindow) {
			return;
		}
		const isInDelivery = record => isFrame && main_core.Type.isNumber(record.at) && now - record.at < DELIVERY_DELAY;
		writeDeferred(storage, records.filter(record => isInDelivery(record)));
		const announcer = (isFrame ? getTopAnnouncer(topWindow) : null) ?? ui_a11y.LiveAnnouncer;
		records.filter(record => !isInDelivery(record) && main_core.Type.isStringFilled(record.message) && main_core.Type.isNumber(record.at) && now - record.at >= 0 && now - record.at < DEFERRED_MAX_AGE).forEach(record => announcer.announce(record.message, record.isError ? 'assertive' : 'polite'));
	}
	main_core.Event.ready(() => flushDeferredAnnouncements());

	function hasName(options) {
		return main_core.Type.isStringFilled(options.ariaLabel) || main_core.Type.isStringFilled(options.ariaLabelledBy);
	}
	function withDialogDefaults(options, accessibleName) {
		const result = {
			...options
		};
		if (main_core.Type.isUndefined(result.focusTrap)) {
			result.focusTrap = true;
		}
		if (main_core.Type.isUndefined(result.closeByEsc)) {
			result.closeByEsc = true;
		}
		if (!result.titleBar && !hasName(result) && main_core.Type.isStringFilled(accessibleName)) {
			result.ariaLabel = accessibleName;
		}
		return result;
	}
	function withMenuDefaults(options, accessibleName) {
		const result = {
			...options
		};
		if (!hasName(result) && main_core.Type.isStringFilled(accessibleName)) {
			result.ariaLabel = accessibleName;
		}
		return result;
	}

	exports.announceError = announceError;
	exports.announceOperationResult = announceOperationResult;
	exports.announceTotal = announceTotal;
	exports.flushDeferredAnnouncements = flushDeferredAnnouncements;
	exports.queueOperationResult = queueOperationResult;
	exports.withDialogDefaults = withDialogDefaults;
	exports.withMenuDefaults = withMenuDefaults;

})(this.BX.Catalog.StoreA11y = this.BX.Catalog.StoreA11y || {}, BX, BX.UI.Accessibility);
//# sourceMappingURL=store-a11y.bundle.js.map
