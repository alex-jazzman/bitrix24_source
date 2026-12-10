import { type TaskNodeDuration, type TaskNodeSettings } from '../types';
import { createDuration, type DurationPatch, durationSeconds, patchDuration } from './duration';

/**
 * Every offset becomes an agent of its own for every task the node creates, so the plan is bounded
 * (`ReminderPlan::MAX_OFFSETS`): the limit comes from the activity, the way the one of the buttons does.
 */
export function canAddReminder(
	reminders: TaskNodeDuration[],
	settings: TaskNodeSettings,
): boolean
{
	return reminders.length < settings.remindersLimit;
}

export function addReminder(
	reminders: TaskNodeDuration[],
	settings: TaskNodeSettings,
): TaskNodeDuration[]
{
	if (!canAddReminder(reminders, settings))
	{
		return reminders;
	}

	return [...reminders, createDuration()];
}

export function updateReminder(
	reminders: TaskNodeDuration[],
	index: number,
	patch: DurationPatch,
): TaskNodeDuration[]
{
	return reminders.map((reminder, position) => (
		position === index ? patchDuration(reminder, patch) : reminder
	));
}

export function removeReminder(reminders: TaskNodeDuration[], index: number): TaskNodeDuration[]
{
	return reminders.filter((reminder, position) => position !== index);
}

/**
 * The sequence of reminders the author is shown before the node is saved (AC-040). The rule is the one
 * the runtime applies (`ReminderSchedule::timestamps`): an offset is counted back from the deadline, so
 * a longer offset is an earlier reminder, two equal offsets send one reminder, and an offset that is not
 * a positive interval sends nothing.
 */
export function reminderSequence(reminders: TaskNodeDuration[]): TaskNodeDuration[]
{
	const bySeconds = new Map<number, TaskNodeDuration>();

	reminders.forEach((reminder) => {
		const seconds = durationSeconds(reminder);
		if (seconds > 0 && !bySeconds.has(seconds))
		{
			bySeconds.set(seconds, reminder);
		}
	});

	return [...bySeconds.keys()]
		.sort((first, second) => second - first)
		.map((seconds) => bySeconds.get(seconds) as TaskNodeDuration)
	;
}
