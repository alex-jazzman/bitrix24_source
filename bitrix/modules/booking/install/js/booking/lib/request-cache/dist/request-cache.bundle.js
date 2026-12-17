/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports) {
	'use strict';

	class RequestCache {
		#requests = new Map();
		#lastRequest = null;
		get(key, start) {
			if (!this.#requests.has(key)) {
				this.#requests.set(key, start());
			}
			const request = this.#requests.get(key);
			this.#lastRequest = request;
			return request;
		}
		restart(key, start) {
			const request = start();
			this.#requests.set(key, request);
			this.#lastRequest = request;
			return request;
		}
		isLast(key) {
			return this.#requests.has(key) && this.#requests.get(key) === this.#lastRequest;
		}
		clear() {
			this.#requests.clear();
		}
	}

	exports.RequestCache = RequestCache;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {});
//# sourceMappingURL=request-cache.bundle.js.map
