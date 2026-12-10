/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, disk_dockedUploader_internal_infrastructure_pull_queuePullHandler, ui_vue3, ui_vue3_pinia, ui_vue3_mixins_locMixin, disk_dockedUploader_internal_feature_mountSingleton, disk_dockedUploader_internal_feature_pickFiles, disk_dockedUploader_internal_feature_restore, disk_dockedUploader_internal_feature_ownership, disk_dockedUploader_internal_feature_bizprocGate, disk_dockedUploader_internal_feature_a11yAnnouncer, disk_dockedUploader_internal_feature_unloadGuard, disk_dockedUploader_internal_component_folderConflict, disk_dockedUploader_internal_component_bizprocDrawer, disk_dockedUploader_internal_lib_zIndex, disk_dockedUploader_internal_lib_drag, disk_dockedUploader_internal_lib_directoryWalk, disk_dockedUploader_internal_model, disk_dockedUploader_internal_component_dockedWidget) {
	'use strict';

	const App = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderApp',
		components: {
			DockedWidget: disk_dockedUploader_internal_component_dockedWidget.DockedWidget
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['hasQueues', 'isAnalyzing']),
			isVisible() {
				return this.hasQueues || this.isAnalyzing;
			}
		},
		template: `
		<DockedWidget v-if="isVisible"/>
	`
	});

	const DRAG_ZONE_SELECTOR = '.disk-docked-uploader-header-row';
	const askConflictPolicy = folderNames => disk_dockedUploader_internal_component_folderConflict.showFolderConflictDialog(folderNames);
	class DockedUploaderApp {
		#pinia = null;
		mount(context = {}, surface = 'disk') {
			disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.ensure(container => {
				this.#pinia = ui_vue3_pinia.createPinia();
				disk_dockedUploader_internal_model.setWidgetPinia(this.#pinia);
				const app = ui_vue3.BitrixVue.createApp(App);
				app.mixin(ui_vue3_mixins_locMixin.locMixin);
				app.use(this.#pinia);
				app.mount(container);
				disk_dockedUploader_internal_lib_zIndex.registerAboveSliders(container);
				disk_dockedUploader_internal_lib_drag.makeDraggable(container, DRAG_ZONE_SELECTOR);
				disk_dockedUploader_internal_feature_unloadGuard.UnloadGuard.start();
				void disk_dockedUploader_internal_feature_restore.Restore.run(this.#pinia).then(() => {
					disk_dockedUploader_internal_feature_ownership.Ownership.start();
					disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.start();
					return disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.hydrate();
				}).then(() => {
					disk_dockedUploader_internal_feature_restore.CommitRestoredTemp.run(this.#pinia);
				});
			});
			if (this.#pinia !== null) {
				disk_dockedUploader_internal_model.useQueueStore(this.#pinia).setSurface(surface);
			}
			if (context !== null) {
				this.routeContext(context);
			}
		}
		routeContext(context = {}) {
			if (!disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.isMounted() || this.#pinia === null) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore(this.#pinia);
			store.setContext(this.#normalizeContext(context));
		}
		pickFromFiles(files, context) {
			const target = this.#resolveEnqueueContext(context);
			this.#expandForPick();
			return disk_dockedUploader_internal_feature_pickFiles.PickFiles.handleFiles(files, target, askConflictPolicy, disk_dockedUploader_internal_component_bizprocDrawer.openBizProcDrawer);
		}
		pickFromCapture(capture, context) {
			const target = this.#resolveEnqueueContext(context);
			this.#expandForPick();
			return disk_dockedUploader_internal_feature_pickFiles.PickFiles.handleCapture(capture, target, askConflictPolicy, disk_dockedUploader_internal_component_bizprocDrawer.openBizProcDrawer);
		}
		pickFromInput(fileList, context) {
			return this.pickFromFiles(disk_dockedUploader_internal_lib_directoryWalk.captureFileList(fileList), context);
		}
		pickFromDrop(dataTransfer, context) {
			return this.pickFromCapture(disk_dockedUploader_internal_lib_directoryWalk.captureDrop(dataTransfer), context);
		}
		#resolveEnqueueContext(context) {
			if (!disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.isMounted() || this.#pinia === null) {
				this.mount(context);
			} else if (context !== undefined) {
				this.routeContext(context);
			}
			const target = context ?? this.#storeContext();
			return {
				storageId: target.storageId ?? null,
				folderId: target.folderId ?? null
			};
		}
		#expandForPick() {
			disk_dockedUploader_internal_model.useQueueStore(this.#pinia).expandForPick();
		}
		#storeContext() {
			return disk_dockedUploader_internal_model.useQueueStore(this.#pinia).context;
		}
		#normalizeContext(context) {
			return {
				storageId: context.storageId ?? null,
				folderId: context.folderId ?? null,
				componentId: context.componentId ?? null
			};
		}
	}
	const DockedUploader = new DockedUploaderApp();

	exports.DockedUploader = DockedUploader;

})(this.BX.Disk.DockedUploaderInternal.Application = this.BX.Disk.DockedUploaderInternal.Application || {}, BX.Disk.DockedUploaderInternal.Infrastructure.Pull, BX.Vue3, BX.Vue3.Pinia, BX.Vue3.Mixins, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Component);
//# sourceMappingURL=docked-uploader.bundle.js.map
