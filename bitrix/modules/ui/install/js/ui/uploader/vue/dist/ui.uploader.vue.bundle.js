/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_uploader_core) {
	'use strict';

	class VueUploaderAdapter extends main_core_events.EventEmitter {
		#uploader = null;
		#items;
		#uploaderError;
		#removeFilesFromServer = true;
		constructor(uploaderOptions) {
			super();
			this.setEventNamespace('BX.UI.Uploader.Vue.Adapter');
			ui_vue3.markRaw(this);
			this.#items = ui_vue3.ref([]);
			this.#uploaderError = ui_vue3.shallowRef(null);
			const events = {
				[ui_uploader_core.UploaderEvent.FILE_ADD_START]: this.#handleFileAdd.bind(this),
				[ui_uploader_core.UploaderEvent.FILE_REMOVE]: this.#handleFileRemove.bind(this),
				[ui_uploader_core.UploaderEvent.FILE_STATE_CHANGE]: this.#handleFileStateChange.bind(this),
				[ui_uploader_core.UploaderEvent.FILE_COMPLETE]: this.#handleFileComplete.bind(this),
				[ui_uploader_core.UploaderEvent.FILE_ERROR]: this.#handleFileError.bind(this),
				[ui_uploader_core.UploaderEvent.ERROR]: this.#handleError.bind(this),
				[ui_uploader_core.UploaderEvent.UPLOAD_START]: this.#handleUploadStart.bind(this),
				[ui_uploader_core.UploaderEvent.UPLOAD_COMPLETE]: this.#handleUploadComplete.bind(this)
			};
			if (uploaderOptions instanceof ui_uploader_core.Uploader) {
				const uploader = uploaderOptions;
				this.#uploader = uploader;
				if (uploader.getFileCount() > 0) {
					throw new Error('VueUploaderAdapter: an uploader have some files. We cannot create an adapter.');
				}
				Object.keys(events).forEach(eventName => {
					const currentListeners = [...uploader.getListeners(eventName).keys()];
					uploader.unsubscribeAll(eventName);
					uploader.subscribe(eventName, events[eventName]);
					currentListeners.forEach(listener => {
						uploader.subscribe(eventName, listener);
					});
				});
			} else {
				const options = main_core.Type.isPlainObject(uploaderOptions) ? {
					...uploaderOptions
				} : {};
				const userEvents = options.events;
				options.events = events;
				const uploader = new ui_uploader_core.Uploader(options);
				this.#uploader = uploader;
				if (userEvents) {
					uploader.subscribeFromOptions(userEvents);
				}
			}
		}
		getUploader() {
			return this.#uploader;
		}
		getReactiveItems() {
			return this.#items;
		}
		getUploaderError() {
			return this.#uploaderError;
		}
		getItems() {
			return this.#items.value;
		}
		getItem(id) {
			return this.getItems().find(item => item.id === id) || null;
		}
		setRemoveFilesFromServerWhenDestroy(value = true) {
			this.#removeFilesFromServer = value;
		}
		destroy() {
			if (this.#uploader === null) {
				return;
			}
			this.#uploader.destroy({
				removeFilesFromServer: this.#removeFilesFromServer
			});
			this.#uploader = null;
		}
		#handleFileAdd(event) {
			const file = event.getData().file;
			const item = file.getState();
			this.emit('Item:onBeforeAdd', {
				item
			});
			this.getItems().push(item);
			this.emit('Item:onAdd', {
				item
			});
		}
		#handleFileRemove(event) {
			const file = event.getData().file;
			const position = this.getItems().findIndex(fileInfo => {
				return fileInfo.id === file.getId();
			});
			if (position >= 0) {
				const result = this.getItems().splice(position, 1);
				this.emit('Item:onRemove', {
					item: result[0]
				});
			}
		}
		#handleFileStateChange(event) {
			const file = event.getData().file;
			const item = this.getItem(file.getId());
			if (item) {
				Object.assign(item, file.getState());
			}
		}
		#handleFileComplete(event) {
			const file = event.getData().file;
			const item = file.getState();
			this.emit('Item:onComplete', {
				item
			});
		}
		#handleFileError(event) {
			const file = event.getData().file;
			const error = event.getData().error;
			const item = file.getState();
			this.emit('Item:onError', {
				item,
				error
			});
		}
		#handleError(event) {
			const {
				error
			} = event.getData();
			this.#uploaderError.value = error.toJSON();
			this.emit('Uploader:onError', new main_core_events.BaseEvent({
				data: event.getData()
			}));
		}
		#handleUploadStart(event) {
			this.emit('Uploader:onUploadStart', new main_core_events.BaseEvent({
				data: event.getData()
			}));
		}
		#handleUploadComplete(event) {
			this.emit('Uploader:onUploadComplete', new main_core_events.BaseEvent({
				data: event.getData()
			}));
		}
	}

	class VueUploaderWidget extends main_core_events.EventEmitter {
		#vueAdapter = null;
		#uploaderOptions = null;
		#widgetOptions = {};
		#vueApp = null;
		#rootComponent = null;
		constructor(uploaderOptions, widgetOptions = {}) {
			super();
			this.setEventNamespace('BX.UI.Uploader.Vue.Widget');
			this.#uploaderOptions = uploaderOptions;
			this.#widgetOptions = widgetOptions;
		}
		defineComponent() {
			return null;
		}
		getAdapter() {
			if (this.#vueAdapter === null) {
				this.#vueAdapter = new VueUploaderAdapter(this.#uploaderOptions);
			}
			return this.#vueAdapter;
		}
		getUploader() {
			return this.getAdapter().getUploader();
		}
		getVueApp() {
			if (this.#vueApp !== null) {
				return this.#vueApp;
			}
			this.#vueApp = ui_vue3.BitrixVue.createApp(this.defineComponent(), {
				uploaderOptions: this.#uploaderOptions,
				widgetOptions: this.#widgetOptions,
				uploaderAdapter: this.getAdapter()
			});
			return this.#vueApp;
		}
		getRootComponent() {
			return this.#rootComponent;
		}
		renderTo(node) {
			if (main_core.Type.isDomNode(node) && this.#rootComponent === null) {
				this.#rootComponent = this.getVueApp().mount(node);
			}
			return this.#rootComponent;
		}
	}

	const VueUploaderComponent = {
		name: 'VueUploaderComponent',
		provide() {
			return {
				uploader: this.uploader,
				adapter: this.adapter,
				widgetOptions: this.widgetOptions,
				emitter: this.emitter
			};
		},
		props: {
			uploaderOptions: {
				type: Object,
				default: () => ({})
			},
			widgetOptions: {
				type: Object,
				default: () => ({})
			},
			uploaderAdapter: {
				type: Object,
				default: null
			}
		},
		data: () => ({
			items: [],
			uploaderError: null
		}),
		beforeCreate() {
			if (this.uploaderAdapter === null) {
				this.hasOwnAdapter = true;
				const uploaderOptions = {
					...(main_core.Type.isPlainObject(this.customUploaderOptions) ? this.customUploaderOptions : {}),
					...this.uploaderOptions
				};
				this.adapter = new VueUploaderAdapter(uploaderOptions);
			} else {
				this.hasOwnAdapter = false;
				this.adapter = this.uploaderAdapter;
			}
			this.uploader = this.adapter.getUploader();
			this.emitter = new main_core_events.EventEmitter(this, `BX.UI.Uploader.${this.$options.name}`);
			this.emitter.subscribeFromOptions(this.widgetOptions.events);
		},
		created() {
			this.items = this.adapter.getReactiveItems();
			this.uploaderError = this.adapter.getUploaderError();
		},
		unmounted() {
			if (this.hasOwnAdapter) {
				this.adapter.destroy();
				this.adapter = null;
				this.uploader = null;
			}
		}
	};

	exports.VueUploaderAdapter = VueUploaderAdapter;
	exports.VueUploaderComponent = VueUploaderComponent;
	exports.VueUploaderWidget = VueUploaderWidget;

})(this.BX.UI.Uploader = this.BX.UI.Uploader || {}, BX, BX.Event, BX.Vue3, BX.UI.Uploader);
//# sourceMappingURL=ui.uploader.vue.bundle.js.map
