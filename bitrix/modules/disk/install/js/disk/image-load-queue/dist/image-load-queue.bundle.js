/* eslint-disable */
this.BX = this.BX || {};
(function (exports) {
	'use strict';

	const ROOT_MARGIN = '50% 0px';
	class ImageLazyLoader {
		#queue;
		#observer = null;
		#targets = new Map();
		#imageTargets = new Map();
		#loadedImages = new WeakSet();
		constructor(queue) {
			this.#queue = queue;
		}
		observe(target, image, src) {
			if (this.#loadedImages.has(image)) {
				return;
			}
			const previousTarget = this.#imageTargets.get(image);
			if (previousTarget && previousTarget !== target) {
				this.unobserve(previousTarget);
			}
			const current = this.#targets.get(target);
			if (current) {
				if (current.image !== image) {
					this.#imageTargets.delete(current.image);
				}
				current.image = image;
				current.src = src;
				this.#imageTargets.set(image, target);
				return;
			}
			this.#targets.set(target, {
				image,
				src
			});
			this.#imageTargets.set(image, target);
			this.#getObserver(target).observe(target);
		}
		unobserve(target) {
			if (!this.#targets.has(target)) {
				return;
			}
			this.#forget(target);
		}
		disconnect() {
			this.#observer?.disconnect();
			this.#observer = null;
			this.#targets.clear();
			this.#imageTargets.clear();
		}
		#getObserver(target) {
			if (!this.#observer) {
				this.#observer = new IntersectionObserver(this.#handleIntersection, {
					root: target.ownerDocument,
					rootMargin: ROOT_MARGIN,
					threshold: 0
				});
			}
			return this.#observer;
		}
		#handleIntersection = entries => {
			entries.forEach(entry => {
				if (!entry.isIntersecting) {
					return;
				}
				const observed = this.#targets.get(entry.target);
				if (!observed) {
					return;
				}
				this.#forget(entry.target);
				this.#loadedImages.add(observed.image);
				this.#queue.load(observed.image, observed.src);
			});
		};
		#forget(target) {
			const observed = this.#targets.get(target);
			this.#targets.delete(target);
			if (observed && this.#imageTargets.get(observed.image) === target) {
				this.#imageTargets.delete(observed.image);
			}
			this.#observer?.unobserve(target);
		}
	}

	const DEFAULT_LIMIT = 20;
	const DEFAULT_TIMEOUT = 30000;
	class ImageLoadQueue {
		#limit;
		#timeout;
		#activeCount = 0;
		#pending = [];
		#queuedImages = new WeakSet();
		constructor(options = {}) {
			this.#limit = options.limit ?? DEFAULT_LIMIT;
			this.#timeout = options.timeout ?? DEFAULT_TIMEOUT;
		}
		load(image, src) {
			if (this.#queuedImages.has(image)) {
				return;
			}
			this.#queuedImages.add(image);
			this.#pending.push({
				image,
				src
			});
			this.#startNext();
		}
		#startNext() {
			while (this.#activeCount < this.#limit) {
				const next = this.#pending.shift();
				if (!next) {
					return;
				}
				if (next.image.isConnected) {
					this.#start(next.image, next.src);
				}
			}
		}
		#start(image, src) {
			this.#activeCount++;
			let timeoutId = null;
			const finish = () => {
				image.removeEventListener('load', finish);
				image.removeEventListener('error', finish);
				if (timeoutId !== null) {
					clearTimeout(timeoutId);
				}
				this.#activeCount--;
				this.#startNext();
			};
			image.addEventListener('load', finish);
			image.addEventListener('error', finish);
			timeoutId = setTimeout(finish, this.#timeout);
			image.src = src;
		}
	}
	const imageLoadQueue = new ImageLoadQueue();
	const imageLazyLoader = new ImageLazyLoader(imageLoadQueue);

	exports.ImageLazyLoader = ImageLazyLoader;
	exports.ImageLoadQueue = ImageLoadQueue;
	exports.imageLazyLoader = imageLazyLoader;
	exports.imageLoadQueue = imageLoadQueue;

})(this.BX.Disk = this.BX.Disk || {});
//# sourceMappingURL=image-load-queue.bundle.js.map
