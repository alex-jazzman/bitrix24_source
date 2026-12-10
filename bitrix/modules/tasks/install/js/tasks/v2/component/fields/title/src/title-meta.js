import { Loc } from 'main.core';
import { TaskField } from 'tasks.v2.const';

export const titleMeta = Object.freeze({
	id: TaskField.Title,
	getTitle: (isTemplate: boolean, isRegular: boolean = false): string => {
		if (isRegular)
		{
			return Loc.getMessage('TASKS_V2_REGULAR_TASK_TITLE_PLACEHOLDER');
		}

		if (isTemplate)
		{
			return Loc.getMessage('TASKS_V2_TEMPLATE_TITLE_PLACEHOLDER');
		}

		return Loc.getMessage('TASKS_V2_TITLE_PLACEHOLDER');
	},
	getEditLabel: (isTemplate: boolean, isRegular: boolean = false): string => {
		if (isRegular)
		{
			return Loc.getMessage('TASKS_V2_REGULAR_TASK_TITLE_EDIT_LABEL');
		}

		if (isTemplate)
		{
			return Loc.getMessage('TASKS_V2_TEMPLATE_TITLE_EDIT_LABEL');
		}

		return Loc.getMessage('TASKS_V2_TITLE_EDIT_LABEL');
	},
});
