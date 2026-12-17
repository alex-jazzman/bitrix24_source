import { Event, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';

import { hasDataTransferOnlyFiles, UploaderEvent, type Uploader } from 'ui.uploader.core';
import { BIcon, Main } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';

import { fileService, EntityTypes, type FileService } from 'tasks.v2.provider.service.file-service';

import './drop-zone.css';

type DropTarget = { container: HTMLElement, uploader: Uploader };

// @vue/component
export const DropZone = {
	components: {
		BIcon,
	},
	props: {
		entityId: {
			type: [Number, String],
			required: true,
		},
		entityType: {
			type: String,
			default: EntityTypes.Task,
		},
		container: {
			type: Object,
			required: true,
		},
		bottom: {
			type: Number,
			default: 100,
		},
	},
	setup(): Object
	{
		return {
			Main,
		};
	},
	data(): Object
	{
		return {
			showDropArea: false,
		};
	},
	computed: {
		fileService(): FileService
		{
			return fileService.get(this.entityId, this.entityType);
		},
		dropTarget(): ?DropTarget
		{
			if (!Type.isElementNode(this.container))
			{
				return null;
			}

			return { container: this.container, uploader: this.fileService.getAdapter().getUploader() };
		},
		dropAreaStyles(): {[bottom: string]: string}
		{
			return {
				bottom: `${this.bottom}px`,
			};
		},
		iconSize(): number
		{
			return 69;
		},
	},
	watch: {
		dropTarget: {
			immediate: true,
			handler(target: ?DropTarget, oldTarget: ?DropTarget, onCleanup: (cleanup: () => void) => void): void
			{
				if (target)
				{
					onCleanup(this.bindDropTarget(target));
				}
			},
		},
	},
	created(): void
	{
		this.isInternalDrag = false;
		this.lastDropAreaEnterTarget = null;
	},
	methods: {
		bindDropTarget({ container, uploader }: DropTarget): () => void
		{
			const handleBeforeDrop = (event: BaseEvent): void => this.handleBeforeDrop(event, container);
			uploader.subscribe(UploaderEvent.BEFORE_DROP, handleBeforeDrop);
			uploader.assignDropzone(container);

			const bindings = [
				['dragstart', this.handleDragStart, { capture: true }],
				['dragend', this.handleDragEnd, { capture: true }],
				['dragenter', this.handleDragEnter],
				['dragleave', this.handleDragLeave],
				['drop', this.handleDrop],
			];
			bindings.forEach(([event, handler, options]) => Event.bind(container, event, handler, options));

			return (): void => {
				bindings.forEach(([event, handler, options]) => Event.unbind(container, event, handler, options));
				if (!uploader.isDestroyed())
				{
					uploader.unsubscribe(UploaderEvent.BEFORE_DROP, handleBeforeDrop);
					uploader.unassignDropzone(container);
				}

				this.resetDragState();
			};
		},
		handleDragStart(): void
		{
			this.isInternalDrag = true;
		},
		handleDragEnd(): void
		{
			this.resetDragState();
		},
		resetDragState(): void
		{
			this.isInternalDrag = false;
			this.showDropArea = false;
			this.lastDropAreaEnterTarget = null;
		},
		handleBeforeDrop(event: BaseEvent, container: HTMLElement): void
		{
			const { dragEvent } = event.getData();
			if (this.isInternalDrag && container.contains(dragEvent.target))
			{
				event.preventDefault();
			}
		},
		async handleDragEnter(event: DragEvent): Promise<void>
		{
			event.stopPropagation();
			event.preventDefault();

			if (this.isInternalDrag)
			{
				return;
			}

			const success = await hasDataTransferOnlyFiles(event.dataTransfer, false);
			if (!success)
			{
				return;
			}
			this.lastDropAreaEnterTarget = event.target;
			this.showDropArea = true;
		},
		handleDragLeave(event: DragEvent): void
		{
			event.stopPropagation();
			event.preventDefault();

			if (this.lastDropAreaEnterTarget !== event.target)
			{
				return;
			}

			this.showDropArea = false;
		},
		handleDrop(event: DragEvent): void
		{
			event.preventDefault();
			this.resetDragState();
		},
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
	`,
};
