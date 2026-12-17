/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core) {
	'use strict';

	const ACTION = 'disk.api.file.attachVideoFrame';
	const FRAME_OPTIONS = {
		width: 1280,
		height: 720,
		mode: 'contain',
		upscale: false,
		mimeType: 'image/jpeg',
		quality: 0.85
	};
	const SEEK_TIME = 0;
	const attempted = new Set();
	class VideoFrameSender {
		static send(file, fileName, fileId) {
			const attemptKey = `${fileId}:${file.size}`;
			if (!main_core.Type.isInteger(fileId) || fileId <= 0 || attempted.has(attemptKey)) {
				return Promise.resolve(false);
			}
			if (main_core.Browser.isSafari()) {
				return Promise.resolve(false);
			}
			if (main_core.Type.isStringFilled(file.type) && !/^video\//i.test(file.type)) {
				return Promise.resolve(false);
			}
			attempted.add(attemptKey);
			return main_core.Runtime.loadExtension('ui.uploader.core').then(core => {
				if (!core.isSupportedVideo(fileName, main_core.Type.isStringFilled(file.type) ? file.type : null)) {
					return false;
				}
				return VideoFrameSender.#sendFrame(core, file, fileId);
			}).catch(error => {
				console.warn('disk.thumbnail: video frame was not sent', error);
				return false;
			});
		}
		static #sendFrame(core, file, fileId) {
			return core.createVideoPreview(file, FRAME_OPTIONS, SEEK_TIME).then(({
				preview
			}) => {
				const data = new FormData();
				data.append('fileId', String(fileId));
				data.append('size', String(file.size));
				data.append('frame', preview, 'frame.jpg');
				return main_core.ajax.runAction(ACTION, {
					data
				});
			}).then(response => response?.data?.accepted === true);
		}
	}

	const EXTEND_INTERVAL = 600_000;
	const STATUS_BATCH_SIZE = 100;
	class UfThumbnailReadyListener {
		static #instance;
		#pending = new Map();
		#tags = new Set();
		#pull = null;
		#unsubscribe = null;
		#timer = null;
		#statusTimer = null;
		#statusLoading = false;
		static observe(root) {
			if (!main_core.Type.isDomNode(root)) {
				return;
			}
			this.#instance ??= new UfThumbnailReadyListener();
			this.#instance.#observe(root);
		}
		#observe(root) {
			this.#prune();
			if (!this.#start()) {
				return;
			}
			root.querySelectorAll('[data-disk-uf-thumbnail]').forEach(icon => {
				if (this.#pending.has(icon)) {
					return;
				}
				const identity = this.#readIdentity(icon);
				if (!identity) {
					return;
				}
				const pending = {
					...identity,
					icon,
					loading: false,
					retry: false,
					ready: false,
					statusQueued: true
				};
				this.#pending.set(icon, pending);
				const tag = this.#tag(pending);
				if (!this.#tags.has(tag)) {
					this.#tags.add(tag);
					this.#pull?.extendWatch(tag);
				}
			});
			this.#prune();
			this.#scheduleStatus();
		}
		#scheduleStatus() {
			if (this.#statusLoading || this.#statusTimer !== null || ![...this.#pending.values()].some(pending => pending.statusQueued && !pending.ready)) {
				return;
			}
			this.#statusTimer = setTimeout(() => {
				this.#statusTimer = null;
				void this.#checkStatus();
			}, 0);
		}
		async #checkStatus() {
			this.#prune();
			const items = new Map();
			const requested = [];
			for (const pending of this.#pending.values()) {
				if (!pending.statusQueued || pending.ready) {
					continue;
				}
				const key = this.#statusKey(pending);
				if (!items.has(key) && items.size >= STATUS_BATCH_SIZE) {
					continue;
				}
				const {
					attachedId,
					objectId,
					contentId
				} = pending;
				items.set(key, {
					attachedId,
					objectId,
					contentId
				});
				pending.statusQueued = false;
				requested.push(pending);
			}
			if (items.size === 0) {
				return;
			}
			this.#statusLoading = true;
			try {
				const response = await main_core.ajax.runComponentAction('bitrix:disk.uf.file', 'getThumbnailStatus', {
					mode: 'class',
					data: {
						items: [...items.values()]
					}
				});
				const ready = response?.data?.ready;
				if (!Array.isArray(ready)) {
					return;
				}
				for (const pending of requested) {
					if (!pending.ready && this.#isCurrent(pending) && ready.some(item => {
						return main_core.Type.isPlainObject(item) && item.attachedId === pending.attachedId && item.objectId === pending.objectId && item.contentId === pending.contentId;
					})) {
						pending.ready = true;
						this.#load(pending.icon);
					}
				}
			} catch {
			} finally {
				this.#statusLoading = false;
				this.#prune();
				this.#scheduleStatus();
			}
		}
		#statusKey(identity) {
			return `${identity.attachedId}_${identity.objectId}_${identity.contentId}`;
		}
		#start() {
			if (this.#pull) {
				return true;
			}
			const pull = main_core.Reflection.getClass('BX.PULL');
			if (!pull || !main_core.Type.isFunction(pull.subscribe) || !main_core.Type.isFunction(pull.extendWatch) || !main_core.Type.isFunction(pull.clearWatch)) {
				return false;
			}
			this.#pull = pull;
			const unsubscribe = pull.subscribe({
				moduleId: 'disk',
				command: 'ufThumbnailReady',
				callback: this.#handleEvent
			});
			this.#unsubscribe = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
			this.#timer = setInterval(this.#extend, EXTEND_INTERVAL);
			return true;
		}
		#handleEvent = params => {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			const {
				objectId,
				contentId
			} = params;
			this.#prune();
			for (const pending of this.#pending.values()) {
				if (pending.objectId === Number(objectId) && pending.contentId === Number(contentId)) {
					pending.ready = true;
					this.#load(pending.icon);
				}
			}
		};
		#load(icon) {
			const pending = this.#pending.get(icon);
			if (!pending) {
				return;
			}
			if (pending.loading) {
				pending.retry = true;
				return;
			}
			pending.loading = true;
			pending.retry = false;
			const image = new Image();
			image.onload = () => {
				if (this.#isCurrent(pending) && image.naturalWidth > 0) {
					main_core.Dom.addClass(image, ['disk-uf-file-thumbnail', 'disk-uf-file-thumbnail-document']);
					image.alt = pending.icon.closest('.feed-com-file-wrap')?.querySelector('.feed-com-file-name')?.textContent ?? '';
					main_core.Dom.replace(pending.icon, image);
					this.#pending.delete(pending.icon);
				}
				this.#finish(pending);
			};
			image.onerror = () => this.#finish(pending);
			image.src = pending.url;
		}
		#finish(completed) {
			const pending = this.#pending.get(completed.icon);
			if (pending !== completed) {
				this.#prune();
				return;
			}
			pending.loading = false;
			if (pending.retry && this.#isCurrent(pending)) {
				this.#load(pending.icon);
			}
			this.#prune();
		}
		#isCurrent(pending) {
			const identity = this.#readIdentity(pending.icon);
			return pending.icon.isConnected && this.#pending.get(pending.icon) === pending && identity?.attachedId === pending.attachedId && identity?.objectId === pending.objectId && identity?.contentId === pending.contentId && identity?.url === pending.url && !pending.icon.querySelector('.disk-locked-document-block-icon-small-file');
		}
		#readIdentity(icon) {
			try {
				const identity = JSON.parse(icon.dataset.diskUfThumbnail ?? '');
				if (!main_core.Type.isPlainObject(identity) || !main_core.Type.isStringFilled(identity.url) || !Number.isInteger(identity.attachedId) || identity.attachedId <= 0 || !Number.isInteger(identity.objectId) || identity.objectId <= 0 || !Number.isInteger(identity.contentId) || identity.contentId <= 0) {
					return null;
				}
				const url = new URL(identity.url, window.location.href);
				return url.origin === window.location.origin ? identity : null;
			} catch {
				return null;
			}
		}
		#tag(identity) {
			return `disk_thumbnail_file_${identity.objectId}_${identity.contentId}`;
		}
		#extend = () => {
			this.#prune();
			this.#tags.forEach(tag => this.#pull?.extendWatch(tag));
		};
		#prune() {
			const activeTags = new Set();
			this.#pending.forEach((pending, icon) => {
				if (this.#isCurrent(pending)) {
					activeTags.add(this.#tag(pending));
				} else {
					this.#pending.delete(icon);
				}
			});
			this.#tags.forEach(tag => {
				if (!activeTags.has(tag)) {
					this.#pull?.clearWatch(tag);
					this.#tags.delete(tag);
				}
			});
			if (this.#pending.size === 0) {
				if (this.#statusTimer !== null) {
					clearTimeout(this.#statusTimer);
					this.#statusTimer = null;
				}
				if (!main_core.Type.isNull(this.#timer)) {
					clearInterval(this.#timer);
					this.#timer = null;
				}
				this.#unsubscribe?.();
				this.#unsubscribe = null;
				this.#pull = null;
			}
		}
	}

	const PULL_MODULE_ID = 'disk';
	const PULL_COMMAND = 'thumbnailReady';
	const EXTEND_WATCH_INTERVAL_MS = 600_000;
	const THUMBNAIL_KINDS = new Set(['video', 'document', 'svg']);
	class ThumbnailReadyListener {
		#tag;
		#handler;
		#pull = null;
		#unsubscribe = null;
		#extendTimer = null;
		constructor(tag, handler) {
			this.#tag = tag;
			this.#handler = handler;
		}
		start() {
			if (this.#pull !== null) {
				return;
			}
			const pull = main_core.Reflection.getClass('BX.PULL');
			if (!pull || !main_core.Type.isFunction(pull.subscribe) || !main_core.Type.isFunction(pull.extendWatch) || !main_core.Type.isFunction(pull.clearWatch)) {
				return;
			}
			this.#pull = pull;
			const unsubscribe = pull.subscribe({
				moduleId: PULL_MODULE_ID,
				command: PULL_COMMAND,
				callback: this.#handleEvent
			});
			this.#unsubscribe = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
			this.#extendWatch();
			this.#extendTimer = setInterval(this.#extendWatch, EXTEND_WATCH_INTERVAL_MS);
		}
		stop() {
			if (this.#pull === null) {
				return;
			}
			if (this.#extendTimer !== null) {
				clearInterval(this.#extendTimer);
				this.#extendTimer = null;
			}
			this.#pull.clearWatch(this.#tag);
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.#pull = null;
		}
		#extendWatch = () => {
			this.#pull?.extendWatch(this.#tag);
		};
		#handleEvent = params => {
			const event = ThumbnailReadyListener.#normalize(params);
			if (event !== null) {
				this.#handler(event);
			}
		};
		static #normalize(params) {
			if (!main_core.Type.isPlainObject(params)) {
				return null;
			}
			const {
				objectId,
				realObjectId,
				previewUrl,
				kind
			} = params;
			const id = Number(objectId);
			const realId = Number(realObjectId);
			if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(realId) || realId <= 0 || !main_core.Type.isStringFilled(previewUrl)) {
				return null;
			}
			const event = {
				objectId: id,
				realObjectId: realId,
				previewUrl
			};
			if (main_core.Type.isString(kind) && THUMBNAIL_KINDS.has(kind)) {
				event.kind = kind;
			}
			return event;
		}
	}

	exports.ThumbnailReadyListener = ThumbnailReadyListener;
	exports.UfThumbnailReadyListener = UfThumbnailReadyListener;
	exports.VideoFrameSender = VideoFrameSender;

})(this.BX.Disk.Thumbnail = this.BX.Disk.Thumbnail || {}, BX);
//# sourceMappingURL=thumbnail.bundle.js.map
