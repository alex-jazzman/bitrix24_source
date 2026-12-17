import { Text } from 'main.core';

import { Outline } from 'ui.icon-set.api.core';

import { EntitySelectorEntity } from 'tasks.v2.const';
import { Core } from 'tasks.v2.core';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { type TaskModel } from 'tasks.v2.model.tasks';

export type CopyCreateAction = {
	placement: string,
	isVisible: () => boolean,
};

export type CopyTargetConfig = {
	type: string,
	menuEnabled: boolean,
	canReceive: (entity: TaskModel) => boolean,
	labels: {
		targetThis: string,
		targetOther: string,
		targetCreate: string,
		pickerLabel: string,
		errorAccess: string,
	},
	icons: {
		targetThis: string,
		targetOther: string,
		targetCreate?: string,
	},
	selectorEntity: string,
	selectorOptions: (sourceId: TaskId) => Object,
	toEntityId: (itemId: number | string) => TaskId,
	newEntityId: () => TaskId,
	createAction: CopyCreateAction,
};

export const CopyTargetType = Object.freeze({
	Task: 'task',
	Template: 'template',
});

export const CopyCreateActionPlacement = Object.freeze({
	Menu: 'menu',
	Footer: 'footer',
});

export const copyTargetConfigs: { [type: string]: CopyTargetConfig } = {
	[CopyTargetType.Task]: {
		type: CopyTargetType.Task,
		menuEnabled: true,
		canReceive: (entity: TaskModel): boolean => entity?.rights?.checklistAdd === true,
		labels: {
			targetThis: 'TASKS_V2_CHECK_LIST_COPY_TARGET_THIS_TASK',
			targetOther: 'TASKS_V2_CHECK_LIST_COPY_TARGET_OTHER_TASK',
			targetCreate: 'TASKS_V2_CHECK_LIST_COPY_TARGET_CREATE_TASK',
			pickerLabel: 'TASKS_V2_CHECK_LIST_COPY_PICKER_LABEL',
			errorAccess: 'TASKS_V2_CHECK_LIST_COPY_ERROR_ACCESS',
		},
		icons: {
			targetThis: Outline.CHECK_LIST,
			targetOther: Outline.SEARCH,
			targetCreate: Outline.PLUS_L,
		},
		selectorEntity: EntitySelectorEntity.Task,
		selectorOptions: (sourceId: TaskId): Object => ({
			checkListCopyTarget: true,
			excludeIds: [idUtils.unbox(sourceId)],
		}),
		toEntityId: (itemId: number | string): TaskId => Number(itemId),
		newEntityId: (): TaskId => Text.getRandom(),
		createAction: {
			placement: CopyCreateActionPlacement.Footer,
			isVisible: (): boolean => true,
		},
	},
	[CopyTargetType.Template]: {
		type: CopyTargetType.Template,
		menuEnabled: true,
		canReceive: (entity: TaskModel): boolean => entity?.rights?.edit === true,
		labels: {
			targetThis: 'TASKS_V2_CHECK_LIST_COPY_TARGET_THIS_TEMPLATE',
			targetOther: 'TASKS_V2_CHECK_LIST_COPY_TARGET_OTHER_TEMPLATE',
			targetCreate: 'TASKS_V2_CHECK_LIST_COPY_TARGET_CREATE_TEMPLATE',
			pickerLabel: 'TASKS_V2_CHECK_LIST_COPY_PICKER_LABEL_TEMPLATE',
			errorAccess: 'TASKS_V2_CHECK_LIST_COPY_ERROR_ACCESS_TEMPLATE',
		},
		icons: {
			targetThis: Outline.TEMPLATE_TASK,
			targetOther: Outline.SEARCH,
		},
		selectorEntity: EntitySelectorEntity.TemplateCommon,
		selectorOptions: (sourceId: TaskId): Object => ({
			checkListCopyTarget: true,
			templateId: idUtils.unbox(sourceId),
			withFooter: false,
		}),
		toEntityId: (itemId: number | string): TaskId => idUtils.boxTemplate(Number(itemId)),
		newEntityId: (): TaskId => idUtils.boxTemplate(Text.getRandom()),
		createAction: {
			placement: CopyCreateActionPlacement.Footer,
			isVisible: (): boolean => Core.getParams().rights.templates.create === true,
		},
	},
};

export function resolveCopyTargetType(entityId: TaskId): string
{
	return idUtils.isTemplate(entityId) ? CopyTargetType.Template : CopyTargetType.Task;
}

export function getCopyTargetConfig(entityId: TaskId): ?CopyTargetConfig
{
	return copyTargetConfigs[resolveCopyTargetType(entityId)] ?? null;
}
