/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
this.BX.Salescenter.Component = this.BX.Salescenter.Component || {};
(function (exports, main_popup) {
	'use strict';

	class Popup {
		show(target, message, timer) {
			if (this.popup) {
				this.popup.destroy();
				this.popup = null;
			}
			if (!target && !message) {
				return;
			}
			this.popup = new main_popup.Popup(null, target, {
				events: {
					onPopupClose: () => {
						this.popup.destroy();
						this.popup = null;
					}
				},
				darkMode: true,
				closeByEsc: true,
				content: message,
				offsetLeft: target.offsetWidth
			});
			if (timer) {
				setTimeout(() => {
					this.popup.destroy();
					this.popup = null;
				}, timer);
			}
			this.popup.show();
		}
		hide() {
			if (this.popup) {
				this.popup.destroy();
			}
		}
	}

	exports.Popup = Popup;

})(this.BX.Salescenter.Component.StageBlock = this.BX.Salescenter.Component.StageBlock || {}, BX.Main);
//# sourceMappingURL=hint.bundle.js.map
