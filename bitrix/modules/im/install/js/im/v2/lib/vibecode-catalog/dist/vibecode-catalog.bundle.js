/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core_events, main_core, im_v2_lib_logger) {
	'use strict';

	const EXTENSION_NAME = 'vibecodeconnector.app-creation';
	const AppCreationAbsenceReason = {
		extensionMissing: 'extensionMissing',
		loadFailed: 'loadFailed',
		invalidFunctionName: 'invalidFunctionName'
	};
	async function loadAppCreationFunctions(functionNames) {
		if (functionNames.length === 0) {
			im_v2_lib_logger.Logger.error('VibecodeCatalog: no app-creation functions requested');
			return {
				isAvailable: false,
				reason: AppCreationAbsenceReason.invalidFunctionName
			};
		}
		const windowNames = functionNames.filter(name => name in window);
		if (windowNames.length > 0) {
			im_v2_lib_logger.Logger.error('VibecodeCatalog: requested names collide with window properties', windowNames);
			return {
				isAvailable: false,
				reason: AppCreationAbsenceReason.invalidFunctionName
			};
		}
		let namespace = null;
		try {
			namespace = await main_core.Runtime.loadExtension(EXTENSION_NAME);
		} catch (error) {
			im_v2_lib_logger.Logger.error('VibecodeCatalog: app-creation extension failed to load', error);
			return {
				isAvailable: false,
				reason: AppCreationAbsenceReason.loadFailed
			};
		}
		const functions = {};
		for (const name of functionNames) {
			const value = namespace?.[name];
			if (!main_core.Type.isFunction(value)) {
				im_v2_lib_logger.Logger.warn('VibecodeCatalog: app-creation functions are absent', functionNames);
				return {
					isAvailable: false,
					reason: AppCreationAbsenceReason.extensionMissing
				};
			}
			functions[name] = value;
		}
		return {
			isAvailable: true,
			functions
		};
	}

	const CatalogEvent = {
		request: 'im:vibe-code-catalog:request',
		stateChanged: 'im:vibe-code-catalog:state-changed'
	};
	const CatalogIconMarker = {
		className: 'bx-im-list-container-vibe-code-catalog-button__container',
		eventsAttribute: 'data-bx-vibe-code-catalog-events'
	};
	let isCatalogOpen = false;
	main_core_events.EventEmitter.subscribe(CatalogEvent.stateChanged, event => {
		isCatalogOpen = event.getData()?.active === true;
	});
	class VibecodeCatalogWindow {
		#onStateChange;
		#isDestroyed = false;
		constructor({
			onStateChange
		}) {
			this.#onStateChange = onStateChange;
			main_core_events.EventEmitter.subscribe(CatalogEvent.stateChanged, this.#handleStateChanged);
		}
		isOpen() {
			return isCatalogOpen;
		}
		toggle(anchor) {
			this.#emitRequest(!this.isOpen(), anchor);
		}
		close() {
			if (this.isOpen()) {
				this.#emitRequest(false, null);
			}
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			this.close();
			main_core_events.EventEmitter.unsubscribe(CatalogEvent.stateChanged, this.#handleStateChanged);
		}
		#handleStateChanged = () => {
			this.#onStateChange(isCatalogOpen);
		};
		#emitRequest(open, node) {
			main_core_events.EventEmitter.emit(CatalogEvent.request, {
				open,
				node
			});
		}
	}

	exports.AppCreationAbsenceReason = AppCreationAbsenceReason;
	exports.CatalogEvent = CatalogEvent;
	exports.CatalogIconMarker = CatalogIconMarker;
	exports.VibecodeCatalogWindow = VibecodeCatalogWindow;
	exports.loadAppCreationFunctions = loadAppCreationFunctions;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Event, BX, BX.Messenger.v2.Lib);
//# sourceMappingURL=vibecode-catalog.bundle.js.map
