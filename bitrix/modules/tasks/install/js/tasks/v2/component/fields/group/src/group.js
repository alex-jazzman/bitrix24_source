import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Model } from 'tasks.v2.const';
import { Hint } from 'tasks.v2.component.elements.hint';
import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { FieldAdd } from 'tasks.v2.component.elements.field-add';
import { showLimit } from 'tasks.v2.lib.show-limit';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { type GroupModel } from 'tasks.v2.model.groups';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { groupMeta } from './group-meta';
import { GroupPopup } from './group-popup/group-popup';
import { groupDialog } from './group-dialog';
import './group.css';

// @vue/component
export const Group = {
	components: {
		BIcon,
		Hint,
		HoverPill,
		FieldAdd,
		GroupPopup,
	},
	inject: {
		settings: {},
		task: {},
		taskId: {},
		isEdit: {},
		embedded: {},
	},
	setup(): { task: TaskModel }
	{
		return {
			groupMeta,
			Outline,
		};
	},
	data(): Object
	{
		return {
			isHintShown: false,
			isDialogShown: false,
		};
	},
	computed: {
		group(): GroupModel
		{
			return this.$store.getters[`${Model.Groups}/getById`](this.task.groupId);
		},
		groupName(): string
		{
			return this.group?.name ?? this.loc('TASKS_V2_GROUP_HIDDEN');
		},
		groupImage(): string
		{
			return encodeURI(this.group?.image);
		},
		ariaLabel(): string
		{
			if (this.readonly)
			{
				return this.aboutAriaLabel;
			}

			return this.loc('TASKS_V2_GROUP_VALUE_ARIA_LABEL', {
				'#TITLE#': groupMeta.getTitle(this.task.groupId),
				'#VALUE#': this.groupName,
			});
		},
		aboutAriaLabel(): string
		{
			if (!this.readonly)
			{
				return '';
			}

			if (!this.isEdit && this.hasFlow)
			{
				return '';
			}

			if (this.isSecret || this.isRestrictedView)
			{
				return '';
			}

			return groupMeta.getAboutAriaLabel(this.task.groupId, this.groupName);
		},
		addAriaLabel(): string
		{
			return this.readonly ? '' : this.loc('TASKS_V2_GROUP_ADD_ARIA_LABEL');
		},
		isSecret(): boolean
		{
			return Boolean(this.task.groupId) && !this.group;
		},
		hasFlow(): boolean
		{
			return this.task.flowId > 0;
		},
		readonly(): boolean
		{
			return !this.task.rights.edit || this.hasFlow;
		},
		isRestrictedView(): boolean
		{
			return Boolean(this.group?.isRestrictedView);
		},
		isLocked(): boolean
		{
			return !this.settings.restrictions.project.available;
		},
		withClear(): boolean
		{
			return !this.readonly && (this.task.flowId ?? 0) <= 0;
		},
	},
	methods: {
		handleClick(): void
		{
			if (!this.isEdit && this.hasFlow)
			{
				this.isHintShown = true;

				return;
			}

			if (this.readonly)
			{
				if (!this.isSecret && !this.isRestrictedView)
				{
					void this.openGroup();
				}

				return;
			}

			if (this.isLocked)
			{
				this.showLimitDialog();
			}
			else
			{
				this.showDialog();
			}
		},
		async openGroup(): void
		{
			if (!this.group || this.isRestrictedView)
			{
				return;
			}

			if (this.embedded)
			{
				void groupDialog.openProject(this.group);
			}
			else
			{
				void groupDialog.openGroup(false, this.group, this.taskId);
			}
		},
		showDialog(): void
		{
			this.isDialogShown = true;
			groupDialog.show({
				targetNode: this.$refs.group,
				taskId: this.taskId,
				onClose: this.handleDialogClose,
			});
		},
		async handleDialogClose(): void
		{
			this.isDialogShown = false;

			await this.focusTrigger();
		},
		async focusTrigger(): void
		{
			await this.$nextTick();

			this.$refs.group?.querySelector('.b24-hover-pill-content')?.focus();
		},
		async clear(): void
		{
			void taskService.update(this.taskId, {
				groupId: 0,
				stageId: 0,
			});

			await this.focusTrigger();
		},
		showLimitDialog(): void
		{
			void showLimit({
				featureId: this.settings.restrictions.project.featureId,
			});
		},
	},
	template: `
		<div
			:data-task-id="taskId"
			:data-task-field-id="groupMeta.id"
			:data-task-field-value="task.groupId"
			ref="group"
		>
			<div class="tasks-field-group-group" :class="{ '--secret': isSecret, '--restricted': isRestrictedView, }" @click="handleClick">
				<HoverPill
					v-if="task.groupId"
					:withClear
					:clearAriaLabel="loc('TASKS_V2_GROUP_CLEAR_ARIA_LABEL')"
					@clear="clear"
					:readonly
					:ariaLabel
					:ariaHaspopup="readonly ? '' : 'dialog'"
					:ariaExpanded="readonly ? null : isDialogShown"
				>
					<img v-if="groupImage" class="tasks-field-group-image" :src="groupImage" :alt="groupName"/>
					<BIcon v-else class="tasks-field-group-icon" :name="Outline.FOLDER"/>
					<div class="tasks-field-group-title">{{ groupName }}</div>
				</HoverPill>
				<FieldAdd
					v-else
					:icon="Outline.FOLDER_PLUS"
					:ariaLabel="addAriaLabel"
					:ariaHaspopup="readonly ? '' : 'dialog'"
					:ariaExpanded="readonly ? null : isDialogShown"
				/>
			</div>
		</div>
		<Hint v-if="isHintShown" :bindElement="$refs.group" @close="isHintShown = false">
			{{ loc('TASKS_V2_GROUP_CANT_CHANGE_FLOW') }}
		</Hint>
		<GroupPopup :getBindElement="() => $refs.group" @openGroup="openGroup"/>
	`,
};
