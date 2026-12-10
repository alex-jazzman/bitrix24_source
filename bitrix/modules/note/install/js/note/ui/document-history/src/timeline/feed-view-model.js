import { Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { LabelStyle } from 'ui.system.label';
import { formatTime } from '../format-date';

/**
 * The whole feed-to-rows conversion of the history panel, kept away from the component: the panel
 * loads events and owns the filter and the expanded runs, this module decides what is drawn.
 *
 * The order of the conversions is fixed: server order -> type filter -> day groups -> runs inside one
 * day. Nothing here sorts or reorders the feed, and collapsing is presentation only — pagination
 * counts loaded events, never drawn rows.
 */

// Canonical event types, mirroring EventVisibilityPolicy on the server. The labels are
// gender-neutral nouns — no gendered "changed" verb forms.
export const EVENT_LABEL_KEYS = {
	created: 'historyEventCreated',
	content_changed: 'historyEventContentChanged',
	title_changed: 'historyEventTitleChanged',
	archived: 'historyEventArchived',
	archive_restored: 'historyEventArchiveRestored',
	trashed: 'historyEventTrashed',
	trash_restored: 'historyEventTrashRestored',
	moved: 'historyEventMoved',
	access_changed: 'historyEventAccessChanged',
};

// Two adjacent versions of one author already make a run; the mark of the latest version stays out
// of every collapsed block.
export const RUN_MIN_SIZE = 2;

// The panel rebuilds the model on every page, push, opened run and filter change. A row that comes
// out the same is handed back as the very same object, and so is its list of authors: that is what
// lets the row and its avatar stack skip the redraw. Keyed by objects only, so a feed that is gone
// takes its rows with it.
const milestoneCache: WeakMap<Object, Object> = new WeakMap();
const memberCache: WeakMap<Object, Object> = new WeakMap();
const runCache: WeakMap<Object, Object> = new WeakMap();
const runAuthorsCache: WeakMap<Object, Array<Object>> = new WeakMap();
// A day is kept by its first row: a fresh event lands in the day at the top, and every day below it
// comes out the same and is not redrawn.
const groupCache: WeakMap<Object, Object> = new WeakMap();

/**
 * Rows of the panel, grouped by calendar day.
 *
 * @param {Array<Object>} events feed as loaded, in server order. The server narrows the pages by type
 *        already, but pushed events of other types are kept in the feed too: they are still part of
 *        the document's history and are drawn once the filter lets them through.
 * @param {{
 *   messages: Object,
 *   selectedTypes: ?Array<string>,
 *   expandedRuns: ?Array<string>,
 *   newestKey: ?string,
 * }} options
 *        An empty (or absent) `selectedTypes` is not "nothing is shown" but "nothing is narrowed":
 *        the whole feed passes through. Narrowing to an empty list is not a state the interface
 *        offers — the way back to everything is the reset row of the filter.
 *        `newestKey` names the freshest event of the document; without it, the head of the feed.
 * @return {Array<Object>} groups of { key, testKey, dayKey, dateLabel, rows }
 */
export function buildFeedGroups(events: Array<Object>, options: Object): Array<Object>
{
	const feed = Array.isArray(events) ? events : [];
	const messages = Type.isPlainObject(options?.messages) ? options.messages : {};
	const selectedTypes = normalizeSelection(options?.selectedTypes);
	const expandedRuns = new Set(Array.isArray(options?.expandedRuns) ? options.expandedRuns : []);

	// The freshest milestone of the DOCUMENT, not of the narrowed feed: narrowing the list by type
	// must promote neither the mark of the latest version nor a run head. A feed loaded under
	// a filter does not start with that event, so the caller names it.
	const newestKey = Type.isStringFilled(options?.newestKey) ? options.newestKey : eventKey(feed[0]);
	const visible = selectedTypes === null
		? feed
		: feed.filter((event) => selectedTypes.has(String(event?.type || '')))
	;

	// "today" and "yesterday" in the day headings move with the clock, not with the feed.
	const todayKey = DateTimeFormat.format('Ymd');
	const days = groupByDay(visible.map((event) => getMilestone(event, messages, newestKey, todayKey)));

	return days.map((day) => getGroup(day, collapseRuns(day.items, newestKey, expandedRuns, messages)));
}

function getGroup(day: Object, rows: Array<Object>): Object
{
	const cached = groupCache.get(rows[0]);
	if (
		cached
		&& cached.key === day.key
		&& cached.dateLabel === day.dateLabel
		&& cached.rows.length === rows.length
		&& cached.rows.every((row, index) => row === rows[index])
	)
	{
		return cached;
	}

	const group = { ...day, rows };
	groupCache.set(rows[0], group);

	return group;
}

function normalizeSelection(selectedTypes: mixed): ?Set<string>
{
	if (!Array.isArray(selectedTypes) || selectedTypes.length === 0)
	{
		return null;
	}

	return new Set(selectedTypes.map((type) => String(type)));
}

function eventKey(event: ?Object): string
{
	return String(event?.id ?? '');
}

export function toTimestampSeconds(value: mixed): ?number
{
	if (!Type.isStringFilled(value))
	{
		return null;
	}

	const ms = Date.parse(value);

	return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

function getMilestone(event: mixed, messages: Object, newestKey: string, todayKey: string): Object
{
	if (!Type.isObject(event))
	{
		return buildMilestone(event, messages, newestKey, normalizeAuthors(event));
	}

	// Read on every build, not only when something is rebuilt: an event changed in place must be
	// noticed.
	const fingerprint = fingerprintOf(event);
	const key = eventKey(event);
	const isNewest = key !== '' && key === newestKey;
	const cached = milestoneCache.get(event);
	const sameEvent = cached?.fingerprint === fingerprint;
	if (sameEvent && cached.messages === messages && cached.isNewest === isNewest && cached.todayKey === todayKey)
	{
		return cached.milestone;
	}

	// The people of a version depend on the event alone: a new mark or dictionary keeps them.
	const authors = sameEvent ? cached.milestone.authors : normalizeAuthors(event);
	const milestone = buildMilestone(event, messages, newestKey, authors);
	milestoneCache.set(event, { fingerprint, messages, isNewest, todayKey, milestone });

	return milestone;
}

// Everything of an event that its row is drawn from, so a row is rebuilt exactly when it may read
// differently.
function fingerprintOf(event: Object): string
{
	const restoredFrom = event.restoredFrom;

	return JSON.stringify([
		eventKey(event),
		event.type,
		event.createdAt,
		event.versionId,
		event.openVersionId,
		event.openVersionCreatedAt,
		event.versionAvailable,
		Type.isPlainObject(restoredFrom) ? [restoredFrom.createdAt] : null,
		event.type === 'content_changed' ? null : fingerprintOfAuthor(event.actor),
		Array.isArray(event.authors) ? event.authors.map((author) => fingerprintOfAuthor(author)) : null,
	]);
}

function fingerprintOfAuthor(author: mixed): ?Array<mixed>
{
	return Type.isPlainObject(author) ? [author.id, author.name, author.avatar, author.color] : null;
}

function buildMilestone(event: mixed, messages: Object, newestKey: string, authors: Array<Object>): Object
{
	const type = String(event?.type || '');
	const key = eventKey(event);
	const ts = toTimestampSeconds(event?.createdAt);
	const isNewest = key !== '' && key === newestKey;
	// What the row opens, decided by the server: for a content change its own snapshot, for a
	// rename or an archiving the state the document stood on back then. See
	// FeedProvider::resolveOpenVersion().
	const openVersionId = Number(event?.openVersionId);
	const cleared = isClearedContent(type, event);

	return {
		kind: 'milestone',
		key,
		// The test ids of a row follow its event, not its place: a fresh event on top must not
		// renumber, and so redraw, every row below it.
		testKey: key,
		type,
		// A restore names the version its content came from, and that is the whole story of the row:
		// saying "content changed" above it would only repeat what the signature already implies.
		// The signature is gone together with that version's own row, so an old milestone falls back
		// to the plain event name.
		title: buildTitle(type, event, cleared, messages),
		// The head of the unfiltered feed: the state the document is in right now. It is drawn like
		// any other row, with the mark of the latest version beside its time, and it is the row the
		// panel marks while no older version is being previewed.
		isNewest,
		timeText: buildTimeText(ts),
		latestText: isNewest ? String(messages.historyLabelLatestVersion || '') : '',
		label: buildStateLabel(type, event, cleared, messages),
		unavailable: isUnavailableContent(type, event, cleared),
		cleared,
		// dayKey is a non-displayed grouping key (stable 'Ymd'); dayLabel is the visible sticky
		// header — see formatDayLabel() for why no format is spelled out there.
		dayKey: ts === null ? '' : DateTimeFormat.format('Ymd', ts),
		dayLabel: ts === null ? '' : formatDayLabel(ts),
		// Raw ISO timestamp (not the localized time) — handed over as-is in the `preview` payload so
		// the caller's own chip (ActivityLineComponent) can format it the same way it formats
		// `lastChange.time`. It dates the VERSION the row opens, not the
		// event: on a rename those differ, and the strip above the document must not announce a time
		// other than the one whose content is on screen. The row itself still sits under the day of
		// its event — grouping goes by dayKey below.
		createdAt: Type.isString(event?.openVersionCreatedAt) && event.openVersionCreatedAt !== ''
			? event.openVersionCreatedAt
			: (Type.isString(event?.createdAt) ? event.createdAt : ''),
		// Moment of the event itself, in seconds — what the time span of a run is read from.
		ts,
		authors,
		authorsLabel: buildAuthorsLabel(authors, messages),
		authorsTitle: authors.map((author) => author.name).join(', '),
		// Any restore stands on its own row, signed or not: it is not an edit to fold with others.
		restored: Type.isPlainObject(event?.restoredFrom),
		// Any row with something behind it can be opened, service milestones included: a permission
		// change or an archiving happened to a document that looked a certain way, and that is what
		// opening the row shows. Only a row with nothing to show stays shut — an event older than the
		// first snapshot, an emptied document, or a content change whose own snapshot the TTL agent
		// has cleaned.
		restorable: Number.isInteger(openVersionId) && openVersionId > 0,
		versionId: Number.isInteger(openVersionId) && openVersionId > 0 ? openVersionId : null,
		// Set on the milestones of an expanded run: they give up their node on the rail.
		inRun: false,
	};
}

// A content change that wrote no version at all is the document being emptied: there was nothing to
// keep a version of.
function isClearedContent(type: string, event: Object): boolean
{
	const versionId = Number(event?.versionId);

	return type === 'content_changed'
		&& event?.versionAvailable !== true
		&& !(Number.isInteger(versionId) && versionId > 0)
	;
}

// A version that was written and later cleaned up by the TTL agent. An emptied document had no
// version to lose, so it is cleared rather than unavailable.
function isUnavailableContent(type: string, event: Object, cleared: boolean): boolean
{
	return type === 'content_changed' && !cleared && event?.versionAvailable !== true;
}

// What the row says happened. A restore names the version its content came from, and that is the
// whole story: saying "content changed" above it would only repeat what the signature implies. The
// signature is gone together with that version's own row, so an old restore falls back to the plain
// name of the event.
function buildTitle(type: string, event: Object, cleared: boolean, messages: Object): string
{
	return buildRestoredFromText(event, messages)
		|| (cleared ? messages.historyEventContentCleared : '')
		|| messages[EVENT_LABEL_KEYS[type]]
		|| messages.historyEventContentChanged;
}

/**
 * Everyone who took part in the milestone: of a content change — its authors in the order the server
 * gives them, never whoever compacted or saved it; of any other event — whoever made it. An entry
 * without a known user is dropped, so the list may be empty.
 */
function normalizeAuthors(event: mixed): Array<Object>
{
	const actor = event?.type !== 'content_changed' && Type.isPlainObject(event?.actor) ? [event.actor] : [];
	const listed = Array.isArray(event?.authors) ? event.authors : [];
	const seen = new Set();
	const authors = [];

	[...actor, ...listed].forEach((author) => {
		const id = Number(author?.id);
		if (!Number.isInteger(id) || id <= 0 || seen.has(id))
		{
			return;
		}

		seen.add(id);
		authors.push({
			id,
			name: String(author?.name || ''),
			avatar: author?.avatar || null,
			// Preserve the server identity color so the avatar matches the caret / views / chip;
			// dropping it here made NoteAvatarStack fall back to the palette (wrong color).
			color: author?.color || null,
		});
	});

	return authors;
}

// Time only, in the portal's 12h/24h format — the calendar day is named by the sticky group header
// above, so the row does not repeat the date (see format-date.js).
function buildTimeText(ts: ?number): string
{
	return ts === null ? '' : formatTime(ts);
}

// "today" / "yesterday" fall back to the portal's own long date for anything older. The words and
// the date order are the culture's, not ours — no format is spelled out here.
function formatDayLabel(ts: number): string
{
	return DateTimeFormat.format(
		[
			['today', 'today'],
			['yesterday', 'yesterday'],
			['', DateTimeFormat.getFormat('LONG_DATE_FORMAT')],
		],
		ts,
	);
}

/**
 * State label of the row, or null when the row has none. Both conditions can meet on the only
 * milestone of a document: it is the newest one (the mark of the latest version) and it is the
 * creation (label).
 *
 * @return {?{text: string, style: string}}
 */
function buildStateLabel(type: string, event: Object, cleared: boolean, messages: Object): ?Object
{
	if (type === 'created')
	{
		return { text: messages.historyLabelCreated, style: LabelStyle.TINTED_NO_ACCENT };
	}

	if (isUnavailableContent(type, event, cleared))
	{
		return { text: messages.historyLabelUnavailable, style: LabelStyle.TINTED_ALERT };
	}

	return null;
}

function buildRestoredFromText(event: Object, messages: Object): string
{
	const restoredFrom = Type.isPlainObject(event?.restoredFrom) ? event.restoredFrom : null;
	const ts = toTimestampSeconds(restoredFrom?.createdAt);
	if (ts === null)
	{
		return '';
	}

	const format = [
		DateTimeFormat.getFormat('LONG_DATE_FORMAT'),
		DateTimeFormat.getFormat('SHORT_TIME_FORMAT'),
	].join(', ');

	return fillPhrase(messages.historyRestoredFrom, { '#DATE#': DateTimeFormat.format(format, ts) });
}

// Only a single author is written out. A joint version is told by its avatars, as an avatar stack
// usually is: each avatar names its person in a hint, and authorsTitle gives a screen reader all of
// them.
function buildAuthorsLabel(authors: Array<Object>, messages: Object): string
{
	if (authors.length !== 1)
	{
		return '';
	}

	return fillPhrase(messages.historyAuthorsOne, { '#NAME#': authors[0].name });
}

// All placeholders in one pass, each value taken literally: a user name may hold "$&" or another
// placeholder, and neither may reshape the phrase.
function fillPhrase(phrase: mixed, values: {[string]: string}): string
{
	return String(phrase || '').replaceAll(
		/#[\dA-Z_]+#/g,
		(placeholder) => (Type.isString(values[placeholder]) ? values[placeholder] : placeholder),
	);
}

// Adjacent milestones of the same calendar day. Adjacent only: the feed keeps the server order, so
// one day interrupted by a milestone of another day legitimately gives two groups of the same date.
// The key of a group is its date, and a repeated date is told apart by how many groups of it came
// before. Nothing of the rows goes into it: a fresh event of today joins the group at its head, and
// a key that moved with it would redraw the whole day under the reader's focus.
function groupByDay(milestones: Array<Object>): Array<Object>
{
	const groups = [];
	const seenDays = new Map();
	let current = null;

	milestones.forEach((milestone) => {
		if (!current || current.dayKey !== milestone.dayKey)
		{
			const repeat = seenDays.get(milestone.dayKey) ?? 0;
			seenDays.set(milestone.dayKey, repeat + 1);
			const testKey = repeat === 0 ? milestone.dayKey : `${milestone.dayKey}-${repeat}`;
			current = {
				key: `day-${testKey}`,
				testKey,
				dayKey: milestone.dayKey,
				dateLabel: milestone.dayLabel,
				items: [],
				rows: [],
			};
			groups.push(current);
		}

		current.items.push(milestone);
	});

	return groups;
}

// A run is a stretch of adjacent plain content changes of one and the same author inside one day
// group. Whatever tells its own story stays a row of its own: the freshest milestone (its mark),
// a version whose snapshot is gone, an emptied document (no version to count), a restore, a joint
// edit, an edit of nobody known.
function isRunCandidate(milestone: Object, newestKey: string): boolean
{
	return milestone.type === 'content_changed'
		&& milestone.key !== newestKey
		&& !milestone.unavailable
		&& !milestone.cleared
		&& !milestone.restored
		&& milestone.authors.length === 1
	;
}

function collapseRuns(
	items: Array<Object>,
	newestKey: string,
	expandedRuns: Set<string>,
	messages: Object,
): Array<Object>
{
	const rows = [];
	let index = 0;

	while (index < items.length)
	{
		const head = items[index];
		if (!isRunCandidate(head, newestKey))
		{
			rows.push(head);
			index += 1;
			continue;
		}

		const authorId = head.authors[0].id;
		let last = index;
		while (
			last + 1 < items.length
			&& isRunCandidate(items[last + 1], newestKey)
			&& items[last + 1].authors[0].id === authorId
		)
		{
			last += 1;
		}

		const members = items.slice(index, last + 1);
		if (members.length < RUN_MIN_SIZE)
		{
			rows.push(head);
			index += 1;
			continue;
		}

		// A run stays open while any of its members was opened with it: a fresh event joins a run at
		// its head and the next page at its tail, and neither should fold what the reader unfolded.
		const memberKeys = members.map((member) => memberRunKey(member));
		const expanded = memberKeys.some((key) => expandedRuns.has(key));
		rows.push(getRun(members, memberKeys, expanded, messages));
		if (expanded)
		{
			// The members are drawn as siblings of the run row — only their node on the rail is traded
			// for a spacer.
			members.forEach((member) => rows.push(getRunMember(member)));
		}

		index = last + 1;
	}

	return rows;
}

function memberRunKey(member: Object): string
{
	return `run-${member.key}`;
}

// The row of a run is named after its oldest member. The newest end is the one that moves: the
// latest version drops into the run as soon as a fresher one is saved, and a row renamed by that
// would be drawn anew, taking the reader's focus with it.
function runKey(members: Array<Object>): string
{
	return memberRunKey(members[members.length - 1]);
}

function getRunMember(member: Object): Object
{
	let row = memberCache.get(member);
	if (!row)
	{
		row = { ...member, inRun: true };
		memberCache.set(member, row);
	}

	return row;
}

function getRun(members: Array<Object>, memberKeys: Array<string>, expanded: boolean, messages: Object): Object
{
	const head = members[0];
	const cached = runCache.get(head);
	if (
		cached
		&& cached.expanded === expanded
		&& cached.messages === messages
		&& cached.members.length === members.length
		&& cached.members.every((member, index) => member === members[index])
	)
	{
		return cached.run;
	}

	const run = buildRun(members, memberKeys, expanded, messages);
	runCache.set(head, { members, expanded, messages, run });

	return run;
}

function getRunAuthors(author: Object): Array<Object>
{
	let authors = runAuthorsCache.get(author);
	if (!authors)
	{
		authors = [author];
		runAuthorsCache.set(author, authors);
	}

	return authors;
}

function buildRun(members: Array<Object>, memberKeys: Array<string>, expanded: boolean, messages: Object): Object
{
	const head = members[0];
	const title = Type.isFunction(messages.historyRunSummary)
		? messages.historyRunSummary(members.length, buildRunTime(members, messages))
		: ''
	;

	return {
		kind: 'run',
		key: runKey(members),
		testKey: members[members.length - 1].key,
		memberKeys,
		count: members.length,
		title,
		// The author is drawn as a column of its own, the way a single version row draws it.
		authors: getRunAuthors(head.authors[0]),
		authorsLabel: head.authorsLabel,
		authorsTitle: head.authorsTitle,
		expanded,
		// A run row is neither restorable nor selectable: to reach a version inside it, open it.
		inRun: false,
	};
}

// From the earliest version of the run to the latest, read by their moments rather than by their
// places in the feed. A run that fits one minute prints that minute once.
function buildRunTime(members: Array<Object>, messages: Object): string
{
	const moments = members.map((member) => member.ts).filter((ts) => ts !== null);
	if (moments.length === 0)
	{
		return '';
	}

	const from = formatTime(Math.min(...moments));
	const to = formatTime(Math.max(...moments));
	if (from === to)
	{
		return from;
	}

	return fillPhrase(messages.historyRunTimeRange, { '#FROM#': from, '#TO#': to });
}
