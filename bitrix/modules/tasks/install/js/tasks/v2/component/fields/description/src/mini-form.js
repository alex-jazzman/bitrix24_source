import { Event } from 'main.core';

import type { TextEditor } from 'ui.text-editor';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { fileService, type FileService } from 'tasks.v2.provider.service.file-service';
import {
	EntityTextArea,
	EntityTextTypes,
	entityTextEditor,
	CopilotButton,
	AttachButton,
	MentionButton,
	MoreButton,
	NumberListButton,
	BulletListButton,
	type EntityTextEditor,
} from 'tasks.v2.component.entity-text';
import { TasksAiPromo } from 'tasks.v2.lib.promotion';
import { focusVisible } from 'tasks.v2.lib.focus-visible';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { DescriptionCheckListMixin } from './description-check-list-mixin';
import { EditorActionsToolbar } from './editor-actions-toolbar';
import { CheckList } from './actions/check-list';
import { FullDescription } from './actions/full-description';

import './description.css';

// @vue/component
export const MiniForm = {
	name: 'TaskDescriptionMiniForm',
	directives: { focusVisible },
	components: {
		CheckList,
		EditorActionsToolbar,
		CopilotButton,
		AttachButton,
		MentionButton,
		MoreButton,
		FullDescription,
		EntityTextArea,
		NumberListButton,
		BulletListButton,
	},
	mixins: [
		DescriptionCheckListMixin,
	],
	inject: {
		task: {},
		isEdit: {},
	},
	provide(): { fileService: FileService, entityTextEditor: EntityTextEditor }
	{
		return {
			editor: () => this.editor,
			fileService: () => this.fileService,
		};
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		isSheetShown: {
			type: Boolean,
			required: true,
		},
	},
	emits: ['expand', 'change', 'filesChange', 'addCheckList'],
	setup(props): { task: TaskModel, fileService: FileService, entityTextEditor: EntityTextEditor }
	{
		return {
			Outline,
			EntityTextTypes,
			fileService: fileService.get(props.taskId),
			entityTextEditor: entityTextEditor.get(props.taskId),
		};
	},
	data(): Object
	{
		return {
			isNeedTeleport: false,
		};
	},
	computed: {
		readonly(): boolean
		{
			return !this.task.rights.edit;
		},
		title(): string
		{
			return this.task.title ?? '';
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
	watch: {
		isSheetShown(newValue: boolean): void
		{
			this.handleTeleport(newValue);
		},
	},
	created(): void
	{
		this.cancelInitialFocus = null;
		this.teleportTimeout = null;
	},
	mounted(): void
	{
		if (!this.isEdit && this.title.length > 0)
		{
			this.handleEditorFocus(100);
		}

		this.showTasksAiPromo();
	},
	beforeUnmount(): void
	{
		this.cancelInitialFocus?.();
		clearTimeout(this.teleportTimeout);
	},
	methods: {
		handleExpand(): void
		{
			this.$emit('expand');
		},
		handleTeleport(isSheetShown: boolean): void
		{
			this.cancelInitialFocus?.();
			clearTimeout(this.teleportTimeout);

			if (isSheetShown === true)
			{
				this.teleportTimeout = setTimeout(() => {
					this.teleportTimeout = null;
					this.isNeedTeleport = true;
					this.editor.setVisualOptions({ blockSpaceInline: 'var(--ui-space-stack-xl)' });
				}, 100);

				this.handleEditorFocus(300);
			}
			else
			{
				this.isNeedTeleport = false;
				this.editor.setMaxHeight(null);
				this.editor.setVisualOptions({ blockSpaceInline: 'var(--ui-space-stack-md2)' });
			}
		},
		handleEditorFocus(timeout: number): void
		{
			this.cancelInitialFocus?.();

			const editor = this.editor;
			const owner = this.$refs.descriptionTextArea.$el;
			const initialActiveElement = document.activeElement;
			const ownsFocus = (target: HTMLElement): boolean => {
				const root = editor.getRootElement();

				return target === document.body || root?.contains(target) || target?.contains(owner);
			};

			const handleFocus = ({ target }: FocusEvent): void => {
				if (!ownsFocus(target))
				{
					cancelInitialFocus();
				}
			};

			const cancelInitialFocus = (): void => {
				clearTimeout(focusTimeout);
				Event.unbind(document, 'focusin', handleFocus, true);
				Event.unbind(document, 'keydown', cancelInitialFocus, true);
				Event.unbind(document, 'pointerdown', cancelInitialFocus, true);
				this.cancelInitialFocus = null;
			};
			const focusTimeout = setTimeout(() => {
				cancelInitialFocus();

				const active = document.activeElement;
				if (this.editor === editor && owner.isConnected && owner.contains(editor.getRootElement())
					&& (active === initialActiveElement || ownsFocus(active)))
				{
					editor.focus(null, { defaultSelection: 'rootEnd' });
				}
			}, timeout);

			this.cancelInitialFocus = cancelInitialFocus;
			// The popup may focus its container before the editor is teleported into it.
			this.$nextTick(() => {
				if (this.cancelInitialFocus === cancelInitialFocus)
				{
					Event.bind(document, 'focusin', handleFocus, true);
				}
			});
			Event.bind(document, 'keydown', cancelInitialFocus, true);
			Event.bind(document, 'pointerdown', cancelInitialFocus, true);
		},
		showTasksAiPromo(): void
		{
			if (this.isEdit || !this.isCopilotEnabled)
			{
				return;
			}

			const promo = new TasksAiPromo({ targetElement: this.$refs.copilotButton.$el });

			promo.show();
		},
	},
	template: `
		<div
			class="tasks-card-change-description-mini-container"
			:data-testid="'tasks-description-mini-form-' + taskId"
		>
			<div
				v-focus-visible
				class="tasks-full-card-field-container --description-preview"
				ref="container"
				tabindex="-1"
			>
				<Teleport :to="isNeedTeleport ? '#descriptionTextAreaDestination' : undefined" :disabled="!isNeedTeleport">
					<EntityTextArea
						:entityId="taskId"
						:entityType="EntityTextTypes.Task"
						:readonly
						:removeFromServer="!isEdit"
						data-testid="tasks-description-mini-editor"
						@change="$emit('change')"
						@filesChange="$emit('filesChange')"
						ref="descriptionTextArea"
					/>
				</Teleport>
				<div class="tasks-card-description-footer-container">
					<div class="tasks-card-description-footer">
						<EditorActionsToolbar class="tasks-card-description-action-list">
							<AttachButton v-if="isDiskModuleInstalled" :fileService/>
							<MentionButton :editor/>
							<BulletListButton :editor/>
							<NumberListButton :editor/>
							<MoreButton :editor/>
							<CopilotButton v-if="isCopilotEnabled" ref="copilotButton" :editor/>
							<CheckList
								ref="checkListButton"
								v-if="isCopilotEnabled"
								:loading="isAiCommandProcessing"
								@click="handleCheckListButtonClick"
							/>
						</EditorActionsToolbar>
						<div
							class="tasks-card-description-footer-buttons"
							ref="fullDescriptionArea"
						>
							<FullDescription @click="handleExpand"/>
						</div>
					</div>
				</div>
			</div>
		</div>
	`,
};
