import {Loc} from 'main.core';
import {LiveAnnouncer} from 'ui.a11y';

import type {Sprint} from '../sprint';

import {AnnouncementQueue} from './announcement.queue';

export const AnnouncementCategory = {
	stats: 'stats',
	counters: 'counters',
};

const announcementQueue = new AnnouncementQueue((texts: Array<string>, sprint: Sprint) => {
	LiveAnnouncer.announce(
		Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STATS_UPDATED', {
			'#name#': sprint.getName(),
			'#stats#': texts.join(', '),
		}),
		'polite',
	);
});

/**
 * Every caller reports a success so far: the assertive branch waits for the sprint save result,
 * which only the sprint list can emit (the header never sees the response).
 */
export function announceResult(phraseCode: string, isSuccess: boolean): void
{
	const phrase = Loc.getMessage(phraseCode);

	if (phrase)
	{
		LiveAnnouncer.announce(phrase, isSuccess ? 'polite' : 'assertive');
	}
}

/**
 * Sprint data arrives in bursts: a push update, a counter recalculation and a local edit can land
 * within the same frame, while the live region plays queued messages one by one for seconds each.
 * Only the last state of every category is kept, so the region is never held busy with intermediate
 * values the user can no longer act on. Categories of the same sprint are independent sources and
 * never evict each other: they are merged into a single message that names the sprint once.
 */
export function announceUpdate(text: string, sprint: Sprint, category: string): void
{
	announcementQueue.enqueue(text, sprint, category);
}
