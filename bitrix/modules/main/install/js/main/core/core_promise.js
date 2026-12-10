/* eslint-disable */
(function () {
	'use strict';

	const win = window;
	win.BX = win.BX || {};
	const BX = win.BX;
	function BxPromise(fn, ctx) {
		this.state = null;
		this.value = null;
		this.reason = null;
		this.next = null;
		this.ctx = ctx || this;
		this.onFulfilled = [];
		this.onRejected = [];
	}
	BxPromise.prototype.fulfill = function (value) {
		this.checkState();
		this.value = value;
		this.state = true;
		this.execute();
	};
	BxPromise.prototype.reject = function (reason) {
		this.checkState();
		this.reason = reason;
		this.state = false;
		this.execute();
	};
	BxPromise.prototype.then = function (onFulfilled, onRejected) {
		if (typeof onFulfilled === 'function' || onFulfilled instanceof Function) {
			this.onFulfilled.push(onFulfilled);
		}
		if (typeof onRejected === 'function' || onRejected instanceof Function) {
			this.onRejected.push(onRejected);
		}
		if (this.next === null) {
			this.next = new BX.Promise(null, this.ctx);
		}
		if (this.state !== null) {
			this.execute();
		}
		return this.next;
	};
	BxPromise.prototype.catch = function (onRejected) {
		if (typeof onRejected === 'function' || onRejected instanceof Function) {
			this.onRejected.push(onRejected);
		}
		if (this.next === null) {
			this.next = new BX.Promise(null, this.ctx);
		}
		if (this.state !== null) {
			this.execute();
		}
		return this.next;
	};
	BxPromise.prototype.setAutoResolve = function (way, ms) {
		this.timer = setTimeout(() => {
			if (this.state === null) {
				this[way ? 'fulfill' : 'reject']();
			}
		}, ms || 15);
	};
	BxPromise.prototype.cancelAutoResolve = function () {
		clearTimeout(this.timer);
	};
	BxPromise.prototype.resolve = function (x) {
		if (this === x) {
			this.reject(new TypeError('Promise cannot fulfill or reject itself'));
		} else if (x && x.toString() === '[object BX.Promise]') {
			x.then(value => {
				this.fulfill(value);
			}, reason => {
				this.reject(reason);
			});
		} else {
			this.fulfill(x);
		}
	};
	BxPromise.prototype.toString = function () {
		return '[object BX.Promise]';
	};
	BxPromise.prototype.execute = function () {
		if (this.state === null) {
			return;
		}
		let value;
		let reason;
		let x;
		if (this.state === true) {
			if (this.onFulfilled.length > 0) {
				try {
					for (let k = 0; k < this.onFulfilled.length; k++) {
						x = this.onFulfilled[k].apply(this.ctx, [this.value]);
						if (typeof x !== 'undefined') {
							value = x;
						}
					}
				} catch (e) {
					if ('console' in window) {
						console.dir(e);
					}
					if (typeof BX.debug !== 'undefined') {
						BX.debug(e);
					}
					reason = e;
				}
			} else {
				value = this.value;
			}
		} else if (this.state === false) {
			if (this.onRejected.length > 0) {
				try {
					for (let k = 0; k < this.onRejected.length; k++) {
						x = this.onRejected[k].apply(this.ctx, [this.reason]);
						if (typeof x !== 'undefined') {
							value = x;
						}
					}
				} catch (e) {
					if ('console' in window) {
						console.dir(e);
					}
					if (typeof BX.debug !== 'undefined') {
						BX.debug(e);
					}
					reason = e;
				}
			} else {
				reason = this.reason;
			}
		}
		if (this.next !== null) {
			if (typeof reason !== 'undefined') {
				this.next.reject(reason);
			} else if (typeof value !== 'undefined') {
				this.next.resolve(value);
			}
		}
	};
	BxPromise.prototype.checkState = function () {
		if (this.state !== null) {
			throw new Error('You can not do fulfill() or reject() multiple times');
		}
	};
	BX.Promise = BxPromise;

})();
