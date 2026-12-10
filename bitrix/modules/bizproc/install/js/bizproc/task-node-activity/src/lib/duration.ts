import {
	DEFAULT_DURATION_TYPE,
	DEFAULT_DURATION_VALUE,
	DURATION_TYPE_PHRASES,
	DURATION_TYPE_SECONDS,
} from '../constants';
import { type TaskNodeDuration } from '../types';

/** What a control of an interval is allowed to change. */
export type DurationPatch = Partial<TaskNodeDuration>;

/** Units a control offers, in the order of the list: from the shortest interval to the longest. */
export function durationTypes(): string[]
{
	return Object.keys(DURATION_TYPE_PHRASES);
}

export function isAllowedDurationType(type: string): boolean
{
	return durationTypes().includes(type);
}

/** An interval the author has just added: a day, the length a deadline is most often set in. */
export function createDuration(): TaskNodeDuration
{
	return { value: DEFAULT_DURATION_VALUE, type: DEFAULT_DURATION_TYPE };
}

/**
 * An interval nothing was typed into. It travels to the form as "not set", the way the activity reads
 * an unfilled deadline, so opening a node and saving it back cannot invent an interval of its own.
 */
export function createEmptyDuration(): TaskNodeDuration
{
	return { value: 0, type: DEFAULT_DURATION_TYPE };
}

/** Length of the interval in seconds; mirrors `Duration::toSeconds()` of the activity. */
export function durationSeconds(duration: TaskNodeDuration): number
{
	return duration.value * (DURATION_TYPE_SECONDS[duration.type] ?? 0);
}

/** Only a positive interval of a known unit is an interval at all, the way the activity parses it. */
export function isFilledDuration(duration: TaskNodeDuration): boolean
{
	return durationSeconds(duration) > 0;
}

/** A unit outside the enum of the activity is refused here as well as on save (DTO-01). */
export function patchDuration(duration: TaskNodeDuration, patch: DurationPatch): TaskNodeDuration
{
	if (patch.type !== undefined && !isAllowedDurationType(patch.type))
	{
		return duration;
	}

	return { ...duration, ...patch };
}
