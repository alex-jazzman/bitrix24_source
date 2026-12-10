/* eslint-disable */
this.BX = this.BX || {};
(function (exports, salescenter_manager, Tile, main_core_events, main_core) {
	'use strict';

	function _interopNamespaceDefault(e) {
		var n = Object.create(null);
		if (e) {
			for (var k in e) {
				n[k] = e[k];
			}
		}
		n.default = e;
		return Object.freeze(n);
	}

	var Tile__namespace = /*#__PURE__*/_interopNamespaceDefault(Tile);

	const EventTypes = {
		AppLocalSliderClose: 'app-local:slider-on-close',
		AppSliderSliderClose: 'app-slider:slider-on-close',
		AppUninstalledSliderClose: 'app-uninstalled:slider-on-close'
	};

	class AppLocal extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Salescenter.TileSlider.AppSystem');
		}
		open(tile, options = {}) {
			this.openLink(tile.link, {
				...options,
				title: tile.name
			}, {
				data: {
					type: tile.getType()
				}
			});
		}
		openLink(link, options = {}, eventOptions = {}) {
			salescenter_manager.Manager.openSlider(link, options).then(() => this.emit(EventTypes.AppLocalSliderClose, new main_core_events.BaseEvent(eventOptions)));
		}
	}

	class AppInstalled {
		open(tile) {
			BX.ajax.runComponentAction("bitrix:salescenter.app", "getRestApp", {
				data: {
					code: tile.code
				}
			}).then(function (response) {
				let app = response.data;
				if (app.TYPE === "A") ; else {
					BX.rest.AppLayout.openApplication(tile.id);
				}
			}.bind(this)).catch(function (response) {
				this.errorPopup(" ", response.errors.pop().message);
			}.bind(this));
		}
		errorPopup(title, text) {
			let popup = new PopupWindow('rest-app-error-alert', null, {
				closeIcon: true,
				closeByEsc: true,
				autoHide: false,
				titleBar: title,
				content: text,
				zIndex: 16000,
				overlay: {
					color: 'gray',
					opacity: 30
				},
				buttons: [new PopupWindowButton({
					'id': 'close',
					'text': main_core.Loc.getMessage('SALESCENTER_JS_POPUP_CLOSE'),
					'events': {
						'click': function () {
							popup.close();
						}
					}
				})],
				events: {
					onPopupClose: function () {
						this.destroy();
					},
					onPopupDestroy: function () {
						popup = null;
					}
				}
			});
			popup.show();
		}
	}

	const URL = '/marketplace/detail/#app#/';
	class AppUninstalled extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Salescenter.Marketplace.TileSlider.AppUninstalled');
		}
		open(tile, options = {}) {
			let url = URL.replace("#app#", encodeURIComponent(tile.code));
			salescenter_manager.Manager.openSlider(url, {
				...options,
				title: tile.name
			}).then(() => this.emit(EventTypes.AppUninstalledSliderClose));
		}
	}

	class AppSlider extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.setEventNamespace('BX.Salescenter.AppSlider');
		}
		openAppLocal(tile, options = {}) {
			if (tile.hasOwnProperty('width')) {
				options.width = Number(tile.width);
			}
			if (tile.getType() === Tile__namespace.Marketplace.type()) {
				this.openApp(tile, options);
			} else {
				let system = new AppLocal();
				system.open(tile, options);
				system.subscribe(EventTypes.AppLocalSliderClose, e => this.emit(EventTypes.AppSliderSliderClose, new main_core_events.BaseEvent({
					data: e.data
				})));
			}
		}
		openAppLocalLink(link, options = {}) {
			let system = new AppLocal();
			system.openLink(link, options);
			system.subscribe(EventTypes.AppLocalSliderClose, e => this.emit(EventTypes.AppSliderSliderClose, new main_core_events.BaseEvent({
				data: e.data
			})));
		}
		openApp(tile, options = {}) {
			if (tile.isInstalled()) {
				new AppInstalled().open(tile);
			} else {
				let uninstalled = new AppUninstalled();
				uninstalled.open(tile, options);
				uninstalled.subscribe(EventTypes.AppUninstalledSliderClose, () => this.emit(EventTypes.AppSliderSliderClose, new main_core_events.BaseEvent({
					data: {
						type: Tile__namespace.Marketplace.type()
					}
				})));
			}
		}
	}

	exports.AppInstalled = AppInstalled;
	exports.AppLocal = AppLocal;
	exports.AppSlider = AppSlider;
	exports.AppUninstalled = AppUninstalled;
	exports.EventTypes = EventTypes;

})(this.BX.Salescenter = this.BX.Salescenter || {}, BX.Salescenter, BX.Salescenter.Tile, BX.Event, BX);
//# sourceMappingURL=marketplace.bundle.js.map
