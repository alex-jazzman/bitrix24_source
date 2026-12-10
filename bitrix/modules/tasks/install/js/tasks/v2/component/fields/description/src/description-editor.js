import { Type } from 'main.core';

import { TextEditor } from 'ui.text-editor';
import { Button as UiButton, ButtonColor, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { fileService, type FileService } from 'tasks.v2.provider.service.file-service';
import {
	entityTextEditor,
	CopilotButton,
	AttachButton,
	MentionButton,
	MoreButton,
	NumberListButton,
	BulletListButton,
	type EntityTextEditor,
} from 'tasks.v2.component.entity-text';
import type { TaskModel } from 'tasks.v2.model.tasks';
import { focusVisible } from 'tasks.v2.lib.focus-visible';

import { DescriptionCheckListMixin } from './description-check-list-mixin';
import { EditorActionsToolbar } from './editor-actions-toolbar';
import { CheckList } from './actions/check-list';

import './description.css';

// @vue/component
export const DescriptionEditor = {
	name: 'TaskDescriptionContent',
	directives: { focusVisible },
	components: {
		BIcon,
		UiButton,
		CheckList,
		EditorActionsToolbar,
		CopilotButton,
		AttachButton,
		MentionButton,
		MoreButton,
		NumberListButton,
		BulletListButton,
	},
	mixins: [
		DescriptionCheckListMixin,
	],
	inject: {
		task: {},
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		enableSaveButton: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['close', 'show', 'addCheckList'],
	setup(props): { task: TaskModel, fileService: FileService, entityTextEditor: EntityTextEditor }
	{
		return {
			ButtonSize,
			ButtonColor,
			Outline,
			fileService: fileService.get(props.taskId),
			entityTextEditor: entityTextEditor.get(props.taskId),
		};
	},
	computed: {
		readonly(): boolean
		{
			return !this.task.rights.edit;
		},
		editor(): TextEditor
		{
			return this.entityTextEditor.getEditor();
		},
		isDiskModuleInstalled(): boolean
		{
			return Core.getParams().features.disk;
		},
		isCopilotEnabled(): boolean
		{
			return Core.getParams().features.isCopilotEnabled;
		},
	},
	mounted(): void
	{
		this.$emit('show');

		if (!Type.isStringFilled(this.task.description) || this.taskId === 0)
		{
			setTimeout(this.focusToEnd, 500);
		}
	},
	methods: {
		focusToEnd(): void
		{
			this.editor.focus(null, { defaultSelection: 'rootEnd' });
		},
		handleClose(): void
		{
			this.$emit('close');
		},
	},
	template: `
		<div
			class="tasks-card-description-wrapper"
			:data-testid="'tasks-description-editor-' + taskId"
			ref="wrapper"
		>
			<div class="tasks-card-description-header" ref="descriptionHeader">
				<div class="tasks-card-description-title">
					{{ loc('TASKS_V2_CHANGE_DESCRIPTION') }}
				</div>
				<button
					type="button"
					class="tasks-card-description-header-close"
					:data-testid="'tasks-description-editor-close-btn-' + taskId"
					:aria-label="loc('TASKS_V2_DESCRIPTION_SHEET_CLOSE_ARIA_LABEL')"
					@click="handleClose"
				>
					<BIcon
						:name="Outline.CROSS_L"
						hoverable
						class="tasks-card-description-field-icon"
						aria-hidden="true"
					/>
				</button>
			</div>
			<div
				v-focus-visible
				class="tasks-card-description-editor-wrapper"
				id="descriptionTextAreaDestination"
			/>
			<div v-if="!readonly" class="tasks-card-description-editor-footer" ref="descriptionActions">
				<EditorActionsToolbar class="tasks-card-description-action-list">
					<AttachButton v-if="isDiskModuleInstalled" :fileService/>
					<MentionButton :editor/>
					<BulletListButton :editor/>
					<NumberListButton :editor/>
					<MoreButton :editor/>
					<CopilotButton v-if="isCopilotEnabled" :editor/>
					<CheckList
						ref="checkListButton"
						v-if="isCopilotEnabled"
						:loading="isAiCommandProcessing"
						@click="handleCheckListButtonClick"
					/>
				</EditorActionsToolbar>
				<div class="tasks-card-description-footer-buttons">
					<UiButton
						:text="loc('TASKS_V2_DESCRIPTION_BUTTON_SAVE')"
						:size="ButtonSize.MEDIUM"
						:color="ButtonColor.PRIMARY"
						:disabled="!enableSaveButton"
						:data-testid="'tasks-description-editor-save-btn-' + taskId"
						@click="handleClose"
					/>
				</div>
			</div>
		</div>
	`,
};
