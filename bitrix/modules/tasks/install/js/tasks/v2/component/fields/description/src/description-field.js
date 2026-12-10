import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { FocusNavigator } from 'ui.a11y';
import type { VueUploaderAdapter } from 'ui.uploader.vue';
import type { TextEditor } from 'ui.text-editor';

import { Endpoint, EventName } from 'tasks.v2.const';
import { analytics } from 'tasks.v2.lib.analytics';
import { fileService } from 'tasks.v2.provider.service.file-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { entityTextEditor, type EntityTextEditor } from 'tasks.v2.component.entity-text';
import type { TaskModel } from 'tasks.v2.model.tasks';
import type { UserModel } from 'tasks.v2.model.users';
import type { FileService } from 'tasks.v2.provider.service.file-service';

import { MiniFormButton } from './mini-form-button.js';
import { MiniForm } from './mini-form.js';
import { DescriptionPreview } from './description-preview';
import { DescriptionSheet } from './description-sheet';

import './description.css';

// @vue/component
export const DescriptionField = {
	name: 'TaskDescriptionField',
	components: {
		MiniFormButton,
		MiniForm,
		DescriptionPreview,
		DescriptionSheet,
	},
	inject: {
		analytics: {},
		cardType: {},
		embedded: { default: false },
		task: {},
		isEdit: {},
	},
	props: {
		isSheetShown: {
			type: Boolean,
			required: true,
		},
		taskId: {
			type: [Number, String],
			required: true,
		},
		sheetBindProps: {
			type: Object,
			required: true,
		},
	},
	expose: ['save'],
	// eslint-disable-next-line max-len
	setup(props): { task: TaskModel, fileService: FileService, uploaderAdapter: VueUploaderAdapter, entityTextEditor: EntityTextEditor }
	{
		return {
			fileService: fileService.get(props.taskId),
			uploaderAdapter: fileService.get(props.taskId).getAdapter(),
			entityTextEditor: entityTextEditor.get(props.taskId),
		};
	},
	data(): Object
	{
		return {
			checksum: '',
			isSaving: false,
			enableSaveButton: false,
			hasFilesChanges: false,
			files: this.fileService.getFiles(),
			trigger: null,
		};
	},
	computed: {
		taskDescription(): string
		{
			return this.task.description ?? '';
		},
		taskFileIds(): Array
		{
			return this.task.fileIds ?? [];
		},
		taskDescriptionChecksum(): string
		{
			return this.task.descriptionChecksum ?? '';
		},
		readonly(): boolean
		{
			return !this.task.rights.edit;
		},
		taskFilesCount(): number
		{
			return this.taskFileIds.length;
		},
		shouldShowDescriptionField(): boolean
		{
			return !this.readonly
				|| this.taskDescription.length > 0
				|| (this.taskFilesCount > 0 && !this.readonly)
			;
		},
		shouldShowMiniForm(): boolean
		{
			return !this.readonly;
		},
		shouldShowMiniFormButton(): boolean
		{
			return this.isEdit && this.taskFilesCount === 0 && this.taskDescription.length === 0;
		},
		shouldShowDescriptionPreview(): boolean
		{
			return this.isEdit
				&& !this.isSheetShown
				&& (this.taskDescription.length > 0 || this.taskFilesCount > 0)
			;
		},
		miniFormStyle(): Object | null
		{
			if (this.isEdit)
			{
				return { display: 'none' };
			}

			return null;
		},
		editor(): TextEditor
		{
			return this.entityTextEditor.getEditor();
		},
	},
	watch: {
		taskDescriptionChecksum: {
			handler(): void
			{
				if (this.editor && this.isSheetShown && !this.hasChanges())
				{
					this.updateChecksum();
				}
			},
			deep: true,
		},
	},
	mounted(): void
	{
		this.entityTextEditor.setEditorText(this.taskDescription);
		this.updateChecksum();

		this.fileService.subscribe('onFileRemove', this.onFileRemove);
		this.fileService.subscribe('onFilesDetachComplete', this.reloadTaskOnFileRemove);

		this.$bitrix.eventEmitter.subscribe(EventName.CheckListAddFromTextResolved, this.handleCheckListAddResolved);
	},
	beforeUnmount(): void
	{
		this.fileService.unsubscribe('onFileRemove', this.onFileRemove);
		this.fileService.unsubscribe('onFilesDetachComplete', this.reloadTaskOnFileRemove);

		this.$bitrix.eventEmitter.unsubscribe(EventName.CheckListAddFromTextResolved, this.handleCheckListAddResolved);
	},
	methods: {
		expandDescription(): void
		{
			this.captureTrigger();
			this.setSheetShown(true);
		},
		openEditMode(): void
		{
			this.captureTrigger();

			if (this.editor && this.hasChanges() && !this.isSaving)
			{
				this.entityTextEditor.setEditorText(this.taskDescription);
			}

			this.updateChecksum();
			this.fileService.beginDraft();

			this.setSheetShown(true);
		},
		async closeEditMode(): void
		{
			this.hasFilesChanges = false;
			this.enableSaveButton = false;

			if (this.fileService.isDraftActive())
			{
				await this.fileService.commitDraft();
			}

			await this.handleSave();

			this.setSheetShown(false);

			await this.restoreTriggerFocus();
		},
		captureTrigger(): void
		{
			const active = document.activeElement;
			this.trigger = (active && active !== document.body) ? active : null;
		},
		async restoreTriggerFocus(): Promise<void>
		{
			const trigger = this.trigger;
			this.trigger = null;

			if (trigger === null)
			{
				return;
			}

			await this.$nextTick();

			if (document.body.contains(trigger))
			{
				FocusNavigator.restoreFocus(trigger);

				return;
			}

			FocusNavigator.restoreFocus(this.getLiveTrigger());
		},
		getLiveTrigger(): ?HTMLElement
		{
			return this.$refs.field?.querySelector(
				'.tasks-card-entity-collapsible-edit-button, .tasks-card-change-description-mini-btn',
			) ?? null;
		},
		addCheckListFromSheet(payload: { text: string, anchor?: ?HTMLElement }): void
		{
			// Don't close the form yet: a picker may still appear. Close on CheckListAddFromTextResolved.
			this.addCheckList(payload);
		},
		async handleCheckListAddResolved(): void
		{
			// Close the floating toolbar now the action finished; it stayed open as the picker's anchor.
			this.entityTextEditor.closeFloatingToolbar();

			if (this.isSheetShown)
			{
				await this.closeEditMode();
			}
		},
		async handleTextChanges(): void
		{
			if (this.isEdit)
			{
				if (this.hasFilesChanges)
				{
					return;
				}

				this.enableSaveButton = this.hasChanges();
			}
			else
			{
				this.enableSaveButton = true;

				await this.save();
			}
		},
		async addCheckListFromMiniForm(payload: { text: string, anchor?: ?HTMLElement }): void
		{
			await this.handleTextChanges();

			this.addCheckList(payload);
		},
		addCheckList(payload: { text: string, anchor?: ?HTMLElement }): void
		{
			// anchor is optional: without it the receiver creates a new checklist.
			this.$bitrix.eventEmitter.emit(EventName.AddCheckListFromText, payload);
		},
		handleFilesChanges(): void
		{
			if (!this.isSheetShown)
			{
				return;
			}

			this.hasFilesChanges = true;
			this.enableSaveButton = true;
		},
		async handleSave(): void
		{
			if (!this.editor || !this.hasChanges())
			{
				return;
			}

			this.isSaving = true;

			taskService.setSilentErrorMode(true);

			const result = await this.save();

			taskService.setSilentErrorMode(false);

			if (result?.[Endpoint.TaskDescriptionUpdate]?.length > 0)
			{
				const errorData = result[Endpoint.TaskDescriptionUpdate][0];

				const { customData } = errorData;

				if (customData && customData.changed && customData.changedBy)
				{
					this.showDescriptionChangedAlert(customData.changedBy);
				}
				else
				{
					console.error('Error saving description:', errorData);
				}
			}

			this.isSaving = false;
		},
		async save(forceUpdateDescription = false): Promise
		{
			const result = await taskService.update(this.taskId, {
				forceUpdateDescription,
				description: this.editor.getText(),
				descriptionChecksum: this.checksum,
			});

			this.sendAnalytics(result);

			return result;
		},
		sendAnalytics(result: ?Object): void
		{
			// A description typed in the create form belongs to the task creation event, not to an edit.
			if (!this.isEdit)
			{
				return;
			}

			analytics.sendDescriptionEdit(this.analytics, {
				taskId: this.taskId,
				cardType: this.cardType,
				embedded: this.embedded,
				isSuccess: !this.hasSaveErrors(result),
			});
		},
		// Resolving a checksum conflict saves through the force endpoint, so its errors
		// arrive under another key than the ones of a regular save.
		hasSaveErrors(result: ?Object): boolean
		{
			return !taskService.isUpdateConfirmed(this.taskId, result, [
				Endpoint.TaskDescriptionUpdate,
				Endpoint.TaskDescriptionForceUpdate,
			]);
		},
		hasChanges(): boolean
		{
			const preparedOldText = this.getPreparedText(this.taskDescription);
			const preparedNewText = this.getPreparedText(this.editor?.getText());

			return preparedOldText !== preparedNewText;
		},
		getPreparedText(text): string | null
		{
			return text
				.replaceAll(/\[p]\n|\[p]\[\/p]|\[\/p]/gi, '')
				.trim()
			;
		},
		setSheetShown(isShown: boolean): void
		{
			this.$emit('update:isSheetShown', isShown);
		},
		showDescriptionChangedAlert(changedBy: UserModel): string
		{
			MessageBox.show({
				useAirDesign: true,
				title: this.loc('TASKS_V2_DESCRIPTION_CHECKSUM_ERROR_TITLE'),
				message: this.loc(`TASKS_V2_DESCRIPTION_CHECKSUM_ERROR_DESC_${changedBy.gender.toUpperCase()}`, {
					'#NAME#': changedBy.name,
				}),
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: this.loc('TASKS_V2_DESCRIPTION_CHECKSUM_ERROR_BUTTON_OK'),
				onOk: (dialog) => this.onOkDescriptionChangedAlert(dialog),
				popupOptions: {
					closeByEsc: false,
					autoHide: false,
					events: {
						onClose: () => this.onCloseDescriptionChangedAlert(),
					},
				},
			});
		},
		async onOkDescriptionChangedAlert(dialog): void
		{
			dialog.close();

			await this.save(true);
		},
		onCloseDescriptionChangedAlert(): void
		{
			this.updateChecksum();
		},
		updateChecksum(): void
		{
			this.checksum = this.taskDescriptionChecksum;
		},
		reloadTaskOnFileRemove(): void
		{
			if (this.fileService.isDraftActive())
			{
				return;
			}

			void taskService.get(this.taskId);
		},
		onFileRemove(): void
		{
			if (!this.isEdit)
			{
				setTimeout(this.handleTextChanges, 500);
			}
		},
	},
	template: `
		<div
			v-if="shouldShowDescriptionField"
			ref="field"
			class="tasks-card-description-field"
			:data-task-id="taskId"
			:data-task-field-id="'description'"
			data-testid="tasks-description-field"
		>
			<MiniFormButton
				v-if="shouldShowMiniFormButton"
				:filesCount="taskFilesCount"
				data-testid="tasks-description-mini-form-btn"
				@click="openEditMode"
			/>
			<MiniForm
				v-if="shouldShowMiniForm"
				:taskId
				:isSheetShown
				:style="miniFormStyle"
				@expand="expandDescription"
				@change="handleTextChanges"
				@filesChange="handleFilesChanges"
				@addCheckList="addCheckListFromMiniForm"
			/>
			<DescriptionPreview
				v-if="shouldShowDescriptionPreview"
				:taskId
				:files
				@editButtonClick="openEditMode"
			/>
		</div>
		<DescriptionSheet
			v-if="isSheetShown"
			:sheetBindProps
			:enableSaveButton
			@close="closeEditMode"
			@addCheckList="addCheckListFromSheet"
		/>
	`,
};
