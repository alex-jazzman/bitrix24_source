import { Loc } from 'main.core';
import { Core } from 'tasks.v2.core';
import { GroupType, Model, TaskField } from 'tasks.v2.const';

type GroupTypeMessageIds = {
	project: string,
	collab: string,
	scrum: string,
};

const getMessageIdByGroupType = (groupId: number, messageIds: GroupTypeMessageIds): string => {
	const group = Core.getStore().getters[`${Model.Groups}/getById`](groupId);
	const collabMessageId = (
		Core.getParams().features.isNewProjectsOn
			? messageIds.project
			: messageIds.collab
	);

	return {
		[GroupType.Collab]: collabMessageId,
		[GroupType.Scrum]: messageIds.scrum,
	}[group?.type] ?? messageIds.project;
};

export const groupMeta = Object.freeze({
	id: TaskField.Group,
	title: Loc.getMessage('TASKS_V2_GROUP_TITLE'),
	stageTitle: Loc.getMessage('TASKS_V2_GROUP_STAGE_TITLE'),
	epicTitle: Loc.getMessage('TASKS_V2_GROUP_EPIC_TITLE'),
	storyPointsTitle: Loc.getMessage('TASKS_V2_GROUP_STORY_POINTS_TITLE'),
	getTitle: (groupId: number): string => Loc.getMessage(getMessageIdByGroupType(groupId, {
		project: 'TASKS_V2_GROUP_TITLE',
		collab: 'TASKS_V2_GROUP_TITLE_COLLAB',
		scrum: 'TASKS_V2_GROUP_TITLE_SCRUM',
	})),
	getAbout: (groupId: number): string => Loc.getMessage(getMessageIdByGroupType(groupId, {
		project: 'TASKS_V2_GROUP_ABOUT',
		collab: 'TASKS_V2_GROUP_ABOUT_COLLAB',
		scrum: 'TASKS_V2_GROUP_ABOUT_SCRUM',
	})),
	getAboutAriaLabel: (groupId: number, groupName: string): string => Loc.getMessage(
		getMessageIdByGroupType(groupId, {
			project: 'TASKS_V2_GROUP_ABOUT_ARIA_LABEL',
			collab: 'TASKS_V2_GROUP_ABOUT_COLLAB_ARIA_LABEL',
			scrum: 'TASKS_V2_GROUP_ABOUT_SCRUM_ARIA_LABEL',
		}),
		{ '#VALUE#': groupName },
	),
});
