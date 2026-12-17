/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, ui_uploader_core, ui_iconSet_api_vue, ui_iconSet_main, tasks_v2_provider_service_fileService) {
	'use strict';

	// @vue/component
	const DropZone = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			entityId: {
				type: [Number, String],
				required: true
			},
			entityType: {
				type: String,
				default: tasks_v2_provider_service_fileService.EntityTypes.Task
			},
			container: {
				type: Object,
				required: true
			},
			bottom: {
				type: Number,
				default: 100
			}
		},
		setup() {
			return {
				Main: ui_iconSet_api_vue.Main
			};
		},
		data() {
			return {
				showDropArea: false
			};
		},
		computed: {
			fileService() {
				return tasks_v2_provider_service_fileService.fileService.get(this.entityId, this.entityType);
			},
			dropTarget() {
				if (!main_core.Type.isElementNode(this.container)) {
					return null;
				}
				return {
					container: this.container,
					uploader: this.fileService.getAdapter().getUploader()
				};
			},
			dropAreaStyles() {
				return {
					bottom: `${this.bottom}px`
				};
			},
			iconSize() {
				return 69;
			}
		},
		watch: {
			dropTarget: {
				immediate: true,
				handler(target, oldTarget, onCleanup) {
					if (target) {
						onCleanup(this.bindDropTarget(target));
					}
				}
			}
		},
		created() {
			this.isInternalDrag = false;
			this.lastDropAreaEnterTarget = null;
		},
		methods: {
			bindDropTarget({
				container,
				uploader
			}) {
				const handleBeforeDrop = event => this.handleBeforeDrop(event, container);
				uploader.subscribe(ui_uploader_core.UploaderEvent.BEFORE_DROP, handleBeforeDrop);
				uploader.assignDropzone(container);
				const bindings = [['dragstart', this.handleDragStart, {
					capture: true
				}], ['dragend', this.handleDragEnd, {
					capture: true
				}], ['dragenter', this.handleDragEnter], ['dragleave', this.handleDragLeave], ['drop', this.handleDrop]];
				bindings.forEach(([event, handler, options]) => main_core.Event.bind(container, event, handler, options));
				return () => {
					bindings.forEach(([event, handler, options]) => main_core.Event.unbind(container, event, handler, options));
					if (!uploader.isDestroyed()) {
						uploader.unsubscribe(ui_uploader_core.UploaderEvent.BEFORE_DROP, handleBeforeDrop);
						uploader.unassignDropzone(container);
					}
					this.resetDragState();
				};
			},
			handleDragStart() {
				this.isInternalDrag = true;
			},
			handleDragEnd() {
				this.resetDragState();
			},
			resetDragState() {
				this.isInternalDrag = false;
				this.showDropArea = false;
				this.lastDropAreaEnterTarget = null;
			},
			handleBeforeDrop(event, container) {
				const {
					dragEvent
				} = event.getData();
				if (this.isInternalDrag && container.contains(dragEvent.target)) {
					event.preventDefault();
				}
			},
			async handleDragEnter(event) {
				event.stopPropagation();
				event.preventDefault();
				if (this.isInternalDrag) {
					return;
				}
				const success = await ui_uploader_core.hasDataTransferOnlyFiles(event.dataTransfer, false);
				if (!success) {
					return;
				}
				this.lastDropAreaEnterTarget = event.target;
				this.showDropArea = true;
			},
			handleDragLeave(event) {
				event.stopPropagation();
				event.preventDefault();
				if (this.lastDropAreaEnterTarget !== event.target) {
					return;
				}
				this.showDropArea = false;
			},
			handleDrop(event) {
				event.preventDefault();
				this.resetDragState();
			}
		},
		template: `
		<Transition name="tasks-drop-zone-fade">
			<div v-if="showDropArea" :style="dropAreaStyles" class="tasks-drop-zone__container">
				<div class="tasks-drop-zone__box">
					<BIcon :name="Main.ATTACH" :size="iconSize" class="tasks-drop-zone__icon"/>
					<label class="tasks-drop-zone__label_text">{{ loc('TASKS_V2_DROP_ZONE_TITLE') }}</label>
				</div>
			</div>
		</Transition>
	`
	};

	exports.DropZone = DropZone;

})(this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {}, BX, BX.UI.Uploader, BX.UI.IconSet, window, BX.Tasks.V2.Provider.Service);
//# sourceMappingURL=drop-zone.bundle.js.map
