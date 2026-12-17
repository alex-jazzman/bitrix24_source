/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports) {
	'use strict';

	let current = null;
	const EmbeddedChatHostRegistry = {
		register(host) {
			const registration = {
				host
			};
			current = registration;
			return () => {
				if (current === registration) {
					current = null;
				}
			};
		},
		get() {
			return current?.host ?? null;
		},
		resetForTests() {
			current = null;
		}
	};

	exports.EmbeddedChatHostRegistry = EmbeddedChatHostRegistry;

})(this.BX.Call.Lib = this.BX.Call.Lib || {});
//# sourceMappingURL=embedded-chat-host.bundle.js.map
