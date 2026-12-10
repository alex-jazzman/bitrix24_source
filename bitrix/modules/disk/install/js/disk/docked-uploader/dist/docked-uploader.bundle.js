/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, disk_dockedUploader_internal_lib_directoryWalk) {
	'use strict';

	const PULL_MODULE_ID = 'disk';
	const PULL_COMMAND = 'diskDockedUploadQueueCommand';
	class QueueWakeHandler {
		#wake;
		constructor(wake) {
			this.#wake = wake;
		}
		getModuleId() {
			return PULL_MODULE_ID;
		}
		getMap() {
			return {
				[PULL_COMMAND]: this.#handleQueueEvent
			};
		}
		#handleQueueEvent = params => {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			if (!main_core.Type.isStringFilled(params.queueId)) {
				return;
			}
			this.#wake();
		};
	}

	const INTERNAL_EXTENSION = 'disk.docked-uploader.internal.application.docked-uploader';
	const LOAD_FAILED_CODE = 'DISK_DOCKED_BUNDLE_UNAVAILABLE';
	const LOAD_TIMEOUT_MS = 30000;
	function withLoadTimeout(load) {
		let timer = null;
		const expiry = new Promise((resolve, reject) => {
			timer = setTimeout(() => reject(new Error('DockedUploader: the internal extension did not arrive in time')), LOAD_TIMEOUT_MS);
		});
		return Promise.race([load, expiry]).finally(() => {
			if (timer !== null) {
				clearTimeout(timer);
			}
		});
	}
	function hasRestorableQueues() {
		return main_core.Extension.getSettings('disk.docked-uploader').get('hasRestorableQueues', false) === true;
	}
	function reportFailure(error) {
		console.error('DockedUploader: the widget bundle is unavailable', error);
	}
	const NOTIFICATION_EXTENSION = 'ui.notification';
	function notifyBundleUnavailable() {
		main_core.Runtime.loadExtension(NOTIFICATION_EXTENSION).then(exports => {
			const center = exports?.Center;
			if (!center || !main_core.Type.isFunction(center.notify)) {
				throw new Error('DockedUploader: ui.notification exports no notification center');
			}
			center.notify({
				content: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_LOAD_FAILED') ?? ''
			});
		})
		.catch(error => {
			console.error('DockedUploader: the failure notification could not be shown', error);
		});
	}
	class DockedUploaderFacade {
		#context = {};
		#surface = null;
		#internal = null;
		#loading = null;
		#mountStarted = false;
		#pullBound = false;
		#unsubscribeFromQueueEvents = null;
		#pullRetryArmed = false;
		#failureNotified = false;
		mount(context = {}) {
			this.#surface = 'disk';
			this.#context = context;
			if (this.#internal !== null) {
				this.#internal.mount(context, 'disk');
				return;
			}
			if (hasRestorableQueues()) {
				void this.#mountInternal(context, 'disk').catch(this.#reportUnattendedFailure);
				return;
			}
			this.#listenForQueueEvents();
		}
		mountOnPortal() {
			if (this.#surface === 'disk') {
				return;
			}
			this.#surface = 'portal';
			if (this.#internal !== null) {
				this.#internal.mount(null, 'portal');
				return;
			}
			if (hasRestorableQueues()) {
				void this.#mountInternal(null, 'portal').catch(this.#reportUnattendedFailure);
				return;
			}
			this.#listenForQueueEvents();
		}
		routeContext(context = {}) {
			this.#context = context;
			this.#internal?.routeContext(context);
			this.#listenForQueueEvents();
		}
		pickFromInput(fileList, context) {
			const files = disk_dockedUploader_internal_lib_directoryWalk.captureFileList(fileList);
			return this.#pick(context, (internal, target) => internal.pickFromFiles(files, target));
		}
		pickFromDrop(dataTransfer, context) {
			const capture = disk_dockedUploader_internal_lib_directoryWalk.captureDrop(dataTransfer);
			return this.#pick(context, (internal, target) => internal.pickFromCapture(capture, target));
		}
		warmUp() {
			return this.#load().then(() => {}, reportFailure);
		}
		async #pick(context, enqueue) {
			if (context !== undefined) {
				this.#context = context;
			}
			const target = this.#context;
			const internal = await this.#mountInternal(target, this.#surface ?? 'disk').catch(error => {
				reportFailure(error);
				return null;
			});
			return internal === null ? LOAD_FAILED_CODE : enqueue(internal, target);
		}
		async #mountInternal(context, surface) {
			this.#mountStarted = true;
			this.#stopListeningForQueueEvents();
			const internal = await this.#load();
			internal.mount(surface === 'portal' ? null : context, surface);
			return internal;
		}
		#listenForQueueEvents() {
			if (this.#pullBound || this.#mountStarted) {
				return;
			}
			const pull = main_core.Reflection.getClass('BX.PULL');
			if (!pull || !main_core.Type.isFunction(pull.subscribe)) {
				this.#retryWhenThePageIsLoaded();
				return;
			}
			const unsubscribe = pull.subscribe(new QueueWakeHandler(() => {
				if (this.#mountStarted) {
					return;
				}
				void this.#mountInternal(this.#context, this.#surface ?? 'disk').catch(this.#reportUnattendedFailure);
			}));
			this.#pullBound = true;
			this.#unsubscribeFromQueueEvents = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
		}
		#retryWhenThePageIsLoaded() {
			if (this.#pullRetryArmed || document.readyState === 'complete') {
				return;
			}
			this.#pullRetryArmed = true;
			main_core.Event.bindOnce(window, 'load', () => {
				this.#listenForQueueEvents();
			});
		}
		#stopListeningForQueueEvents() {
			const unsubscribe = this.#unsubscribeFromQueueEvents;
			this.#unsubscribeFromQueueEvents = null;
			if (unsubscribe !== null) {
				unsubscribe();
			}
		}
		#reportUnattendedFailure = error => {
			reportFailure(error);
			if (this.#failureNotified) {
				return;
			}
			this.#failureNotified = true;
			notifyBundleUnavailable();
		};
		#load() {
			if (this.#internal !== null) {
				return Promise.resolve(this.#internal);
			}
			if (this.#loading === null) {
				this.#loading = main_core.Runtime.loadExtension(INTERNAL_EXTENSION).then(exports => {
					const internal = exports.DockedUploader;
					if (!internal || !main_core.Type.isFunction(internal.mount) || !main_core.Type.isFunction(internal.routeContext) || !main_core.Type.isFunction(internal.pickFromFiles) || !main_core.Type.isFunction(internal.pickFromCapture)) {
						throw new Error('DockedUploader: the internal extension is missing its API');
					}
					this.#internal = internal;
					return internal;
				}).catch(error => {
					this.#loading = null;
					throw error;
				});
			}
			return withLoadTimeout(this.#loading);
		}
	}
	const DockedUploader = new DockedUploaderFacade();

	exports.DockedUploader = DockedUploader;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=docked-uploader.bundle.js.map
