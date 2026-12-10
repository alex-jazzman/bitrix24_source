import { Loc, Type } from 'main.core';

import { type RuleTask } from '../rule/batch-rule';

const MESSAGE_TASK = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_TASK';

/** A task as the surfaces of a group show it: what the mechanics walks, plus what the person reads. */
export type InformerTask = RuleTask & {
	name?: string,
	description?: string,
	activity?: ?string,
};

/** The name of a task, or the word for one: a task with no name of its own still has to be named. */
export function taskName(task: InformerTask): string
{
	return Type.isStringFilled(task.name) ? task.name : Loc.getMessage(MESSAGE_TASK);
}
