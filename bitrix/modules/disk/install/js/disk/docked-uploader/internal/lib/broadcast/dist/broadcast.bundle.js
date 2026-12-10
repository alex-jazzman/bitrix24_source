/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const STORAGE_PREFIX = 'bx-disk-docked-broadcast:';
	const SHARED_CHANNEL_NAME = 'disk-docked-uploader-ownership';
	class Broadcast {
		#name;
		#channel = null;
		#listeners = new Set();
		#storageKey;
		#storageHandler = null;
		constructor(name) {
			this.#name = name;
			this.#storageKey = `${STORAGE_PREFIX}${name}`;
			if (typeof BroadcastChannel !== 'undefined') {
				this.#channel = new BroadcastChannel(name);
				this.#channel.onmessage = event => {
					this.#dispatch(event.data);
				};
				return;
			}
			this.#storageHandler = event => {
				if (event.key !== this.#storageKey || event.newValue === null) {
					return;
				}
				try {
					this.#dispatch(JSON.parse(event.newValue).message);
				} catch {
				}
			};
			window.addEventListener('storage', this.#storageHandler);
		}
		post(message) {
			if (this.#channel !== null) {
				this.#channel.postMessage(message);
				return;
			}
			try {
				const payload = JSON.stringify({
					message,
					nonce: `${Date.now()}-${Math.random()}`
				});
				window.localStorage.setItem(this.#storageKey, payload);
			} catch {
			}
		}
		subscribe(listener) {
			this.#listeners.add(listener);
		}
		unsubscribe(listener) {
			this.#listeners.delete(listener);
		}
		getName() {
			return this.#name;
		}
		destroy() {
			this.#listeners.clear();
			if (this.#channel !== null) {
				this.#channel.close();
				this.#channel = null;
			}
			if (this.#storageHandler !== null) {
				window.removeEventListener('storage', this.#storageHandler);
				this.#storageHandler = null;
			}
		}
		#dispatch(message) {
			this.#listeners.forEach(listener => listener(message));
		}
	}
	let shared = null;
	function getSharedBroadcast() {
		if (shared === null) {
			shared = new Broadcast(SHARED_CHANNEL_NAME);
		}
		return shared;
	}

	exports.Broadcast = Broadcast;
	exports.getSharedBroadcast = getSharedBroadcast;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=broadcast.bundle.js.map
