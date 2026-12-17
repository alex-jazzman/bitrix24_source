import { Event, Text } from 'main.core';
import { PopupManager } from 'main.popup';

import { Core } from 'tasks.v2.core';
import { EntityTypes } from 'tasks.v2.provider.service.file-service';
import { BottomSheet } from 'tasks.v2.component.elements.bottom-sheet';
import { DropZone } from 'tasks.v2.component.drop-zone';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { DescriptionEditor } from './description-editor';

import './description.css';

const expandedSheetWidth = 800;

// @vue/component
export const DescriptionSheet = {
	name: 'TaskDescriptionSheet',
	components: {
		BottomSheet,
		DescriptionEditor,
		DropZone,
	},
	inject: {
		task: {},
		taskId: {},
		embedded: {},
	},
	props: {
		sheetBindProps: {
			type: Object,
			required: true,
		},
		enableSaveButton: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['close', 'addCheckList'],
	setup(): { task: TaskModel }
	{
		return {
			EntityTypes,
		};
	},
	data(): void
	{
		return {
			uniqueKey: Text.getRandom(),
			targetContainerWidth: 0,
		};
	},
	computed: {
		bottomSheetContainer(): HTMLElement | null
		{
			return document.getElementById(`b24-bottom-sheet-${this.uniqueKey}`) || null;
		},
		isDiskModuleInstalled(): boolean
		{
			return Core.getParams().features.disk;
		},
		isExpanded(): boolean
		{
			return !this.embedded && this.targetContainerWidth >= expandedSheetWidth;
		},
	},
	created(): void
	{
		this.isUnmounted = false;
		this.observedContainer = null;
		this.resizeObserver = new ResizeObserver(this.handleResize);
		this.handleResize();
	},
	mounted(): void
	{
		this.handleResize();
		Event.bind(window, 'resize', this.handleResize);
	},
	updated(): void
	{
		this.handleResize();
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
		this.resizeObserver.disconnect();
		Event.unbind(window, 'resize', this.handleResize);
	},
	methods: {
		handleOpened(): void
		{
			this.$nextTick(() => {
				if (this.isUnmounted)
				{
					return;
				}

				const popup = PopupManager.getPopupById(`b24-bottom-sheet-${this.uniqueKey}`);
				if (popup?.isShown())
				{
					popup.getFocusTrap()?.setPreventScroll(false);
				}
			});
		},
		handleResize(): void
		{
			const container = this.sheetBindProps.getTargetContainer?.();
			if (container !== this.observedContainer)
			{
				this.resizeObserver.disconnect();
				this.observedContainer = container;
				if (container)
				{
					this.resizeObserver.observe(container);
				}
			}

			this.targetContainerWidth = container?.clientWidth ?? 0;
		},
	},
	template: `
		<BottomSheet
			:isExpanded
			:padding="0"
			:popupPadding="0"
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_DESCRIPTION_TITLE')"
			:uniqueKey
			@opened="handleOpened"
			@close="$emit('close')"
		>
			<DescriptionEditor
				:taskId
				:enableSaveButton
				@close="$emit('close')"
				@addCheckList="(checklistString) => $emit('addCheckList', checklistString)"
			/>
			<DropZone
				v-if="isDiskModuleInstalled && task.rights.edit"
				:container="bottomSheetContainer || {}"
				:entityId="taskId"
				:entityType="EntityTypes.Task"
			/>
		</BottomSheet>
	`,
};
