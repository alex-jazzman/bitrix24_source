// The core extension is loaded by name, the way main.sidepanel does; it has no alias to import.
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import 'clipboard';
import { Dom, Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.disk';
import 'ui.icon-set.outline';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { HeadlineLg, HeadlineMd, HeadlineSm, HeadlineXs, Text3Xs, TextLg, TextMd, TextSm } from 'ui.system.typography.vue';
import { BitrixVue, defineComponent, type PropType } from 'ui.vue3';
import { Avatar as UiAvatar } from 'ui.vue3.components.avatar';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import {
	type AuditEventCard,
	type AuditEventCardResult,
	type AuditEventCardState,
	type AuditRight,
} from '../../feature/open-card/open-card';

import './event-card.css';

type TextValue = boolean | number | string | null;
type ShownDetails = { [key: string]: TextValue };
type AuditCardRow = {
	id: string,
	label: string,
	value: string,
	icon?: string | null,
	avatar?: string | null,
	avatarOptions?: AvatarOptions | null,
	avatarType?: string | null,
	mark?: AuditCardMark | null,
	glyph?: AuditCardGlyph | null,
	person?: boolean,
	machine?: string | null,
	profileId?: string | null,
	separated?: boolean,
	caption?: string | null,
	previous?: string | null,
	stacked?: boolean,
	valuePath?: string[] | null,
	previousPath?: string[] | null,
	tag?: boolean,
};
type AuditCardGlyph = {
	icon: string,
	tone: string,
};
type AuditCardDetailGroup = {
	id: string,
	title: string,
	rows: AuditCardRow[],
	note?: string | null,
	items?: AuditCardChangeItem[],
};
type AuditCardChangeItem = {
	id: string,
	icon: string,
	color: string,
	text: string,
};
type AuditCardSection = {
	id: string,
	title: string,
	icon: string,
	rows: AuditCardRow[],
	detailGroups: AuditCardDetailGroup[],
	path: string[],
	meta: string,
};
type AvatarOptions = {
	size: number,
	title: string,
	baseColor?: string,
	picPath?: string,
};
type AuditCardMark = {
	tint: number,
	initials: string,
};
type VueApplication = ReturnType<typeof BitrixVue.createApp>;

const VALUE_KEY_PREFIX = 'DISK_AUDIT_LOG_VALUE_';

// The core returns an empty string for a phrase it does not have, so emptiness means missing.
function getMessageOr(key: string, fallback: string): string
{
	const message = Loc.getMessage(key);

	return Type.isStringFilled(message) ? message : fallback;
}

function loc(key: string): string
{
	return getMessageOr(key, key);
}

function localizeValue(value: string): string
{
	const key = `${VALUE_KEY_PREFIX}${value.replaceAll(/[^\da-z]+/gi, '_').toUpperCase()}`;

	return getMessageOr(key, value);
}

function stringifyValue(value: TextValue): string
{
	if (Type.isNil(value))
	{
		return loc('DISK_AUDIT_LOG_CARD_EMPTY_VALUE');
	}

	if (Type.isBoolean(value))
	{
		return loc(value ? 'DISK_AUDIT_LOG_CARD_YES' : 'DISK_AUDIT_LOG_CARD_NO');
	}

	return String(value);
}

function getDetailLabel(key: string): string
{
	const localizationKey = `DISK_AUDIT_LOG_CARD_DETAIL_${key.replaceAll(/[A-Z]/g, '_$&').toUpperCase()}`;

	return getMessageOr(localizationKey, loc('DISK_AUDIT_LOG_CARD_DETAIL_FALLBACK').replace('#KEY#', () => key));
}

// Codes of Bitrix\Disk\Internals\ObjectTable::DELETED_TYPE_*.
const DELETED_TYPE_LABELS: { [code: string]: string } = {
	4: 'DISK_AUDIT_LOG_CARD_DELETED_TYPE_CHILD',
};

// Access is stored as a number by a public link, as a task name by a member right and as a
// letter by a unified link; each is named with the words of the Disk sharing dialog.
const LINK_ACCESS_LABELS: { [value: string]: string } = {
	0: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
	2: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT',
};
const TASK_ACCESS_LABELS: { [value: string]: string } = {
	disk_access_read: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
	disk_access_add: 'DISK_AUDIT_LOG_CARD_ACCESS_ADD',
	disk_access_edit: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT',
	disk_access_sharing: 'DISK_AUDIT_LOG_CARD_ACCESS_SHARING',
	disk_access_full: 'DISK_AUDIT_LOG_CARD_ACCESS_FULL',
	disk_access_read_sharing: 'DISK_AUDIT_LOG_CARD_ACCESS_READ_SHARING',
};
const UNIFIED_LINK_ACCESS_LABELS: { [value: string]: string } = {
	R: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
	W: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT_DELETE',
	D: 'DISK_AUDIT_LOG_CARD_ACCESS_DENIED',
};
const ACCESS_LABELS_BY_KEY: { [key: string]: { [value: string]: string } } = {
	accessRight: LINK_ACCESS_LABELS,
	oldAccessRight: LINK_ACCESS_LABELS,
	newAccessRight: LINK_ACCESS_LABELS,
	oldTaskName: TASK_ACCESS_LABELS,
	newTaskName: TASK_ACCESS_LABELS,
	oldAccessLevel: UNIFIED_LINK_ACCESS_LABELS,
	newAccessLevel: UNIFIED_LINK_ACCESS_LABELS,
};
const DELETE_SCOPE_LABELS: { [value: string]: string } = {
	bypass: 'DISK_AUDIT_LOG_CARD_DELETE_SCOPE_BYPASS',
};

function formatLabelled(labels: { [value: string]: string }): (value: TextValue) => string | null
{
	return (value: TextValue): string | null => (labels[String(value)] ? loc(labels[String(value)]) : null);
}

const FILE_SIZE_BASE = 1024;

// The uploader formats sizes the same way, but loading it for one line would cost the page its weight.
function formatSize(value: TextValue): string | null
{
	if (!Type.isNumber(value) || value < 0)
	{
		return null;
	}

	const units = loc('DISK_AUDIT_LOG_CARD_FILE_SIZE_UNITS').split('|');
	let size = value;
	let unit = 0;
	while (size >= FILE_SIZE_BASE && unit < units.length - 1)
	{
		size /= FILE_SIZE_BASE;
		unit++;
	}

	return (Number.isInteger(size) ? String(size) : size.toFixed(1)) + (units[unit] ?? '');
}

// A public link keeps the moment it expires, in seconds, or nothing for a link without an end.
function formatTtl(value: TextValue): string
{
	return Type.isNumber(value) ? formatTimestamp(value * 1000) : loc('DISK_AUDIT_LOG_CARD_TTL_UNLIMITED');
}

// A flag of a link reads as the state it leaves the link in, not as yes or no.
function formatFlag(onKey: string, offKey: string): (value: TextValue) => string | null
{
	return (value: TextValue): string | null => (Type.isBoolean(value) ? loc(value ? onKey : offKey) : null);
}

function formatLocalized(value: TextValue): string
{
	return localizeValue(String(value));
}

// How a value of each field reads; a field without a rule, or a value the rule does not know,
// is shown as it is.
const VALUE_FORMATTERS: { [key: string]: (value: TextValue) => string | null } = {
	...Object.fromEntries(Object.entries(ACCESS_LABELS_BY_KEY).map(([key, labels]) => [key, formatLabelled(labels)])),
	oldSize: formatSize,
	newSize: formatSize,
	oldTtl: formatTtl,
	newTtl: formatTtl,
	deletedType: formatLabelled(DELETED_TYPE_LABELS),
	deleteScope: formatLabelled(DELETE_SCOPE_LABELS),
	passwordEnabled: formatFlag('DISK_AUDIT_LOG_CARD_PASSWORD_SET', 'DISK_AUDIT_LOG_CARD_PASSWORD_NOT_SET'),
	ttlSet: formatFlag('DISK_AUDIT_LOG_CARD_TTL_LIMITED', 'DISK_AUDIT_LOG_CARD_TTL_UNLIMITED'),
	canEditSettings: formatFlag('DISK_AUDIT_LOG_CARD_SETTINGS_EDITABLE', 'DISK_AUDIT_LOG_CARD_SETTINGS_LOCKED'),
	canDownloadWithReadAccess: formatFlag('DISK_AUDIT_LOG_CARD_DOWNLOAD_ALLOWED', 'DISK_AUDIT_LOG_CARD_DOWNLOAD_FORBIDDEN'),
	objectType: formatLocalized,
	oldMode: formatLocalized,
	newMode: formatLocalized,
	oldRetentionPeriod: (value): string => getMessageOr(
		`DISK_AUDIT_LOG_RETENTION_${String(value)}`,
		stringifyValue(value),
	),
	newRetentionPeriod: (value): string => getMessageOr(
		`DISK_AUDIT_LOG_RETENTION_${String(value)}`,
		stringifyValue(value),
	),
};

function formatDetailValue(key: string, value: TextValue): string
{
	return VALUE_FORMATTERS[key]?.(value) ?? stringifyValue(value);
}

function formatDateTime(value: string, options: { withSeconds?: boolean } = {}): string
{
	const timestamp = Date.parse(value);

	return Number.isFinite(timestamp) ? formatTimestamp(timestamp, options) : value;
}

// The moment of the event keeps its seconds: the order of actions within a minute matters to an audit.
function formatTimestamp(timestamp: number, { withSeconds = false }: { withSeconds?: boolean } = {}): string
{
	// The same pair of culture formats a task card glues together: the year shows up only
	// when the event did not happen this year.
	const showYear = new Date(timestamp).getFullYear() !== new Date().getFullYear();
	const dateFormat = DateTimeFormat.getFormat(showYear ? 'LONG_DATE_FORMAT' : 'DAY_MONTH_FORMAT');
	const timeFormat = DateTimeFormat.getFormat(withSeconds ? 'LONG_TIME_FORMAT' : 'SHORT_TIME_FORMAT');

	return DateTimeFormat.format(`${dateFormat} ${timeFormat}`, Math.floor(timestamp / 1000));
}

function createRow(
	id: string,
	label: string,
	value: TextValue,
	options: {
		icon?: string | null,
		avatar?: string | null,
		avatarOptions?: AvatarOptions | null,
		avatarType?: string | null,
		mark?: AuditCardMark | null,
		glyph?: AuditCardGlyph | null,
		person?: boolean,
		machine?: string | null,
		profileId?: string | null,
	} = {},
): AuditCardRow | null
{
	if (Type.isNil(value) || value === '')
	{
		return null;
	}

	return {
		id,
		label,
		value: stringifyValue(value),
		icon: options.icon ?? null,
		avatar: options.avatar ?? null,
		avatarOptions: options.avatarOptions ?? null,
		avatarType: options.avatarType ?? null,
		mark: options.mark ?? null,
		glyph: options.glyph ?? null,
		person: options.person === true,
		machine: options.machine ?? null,
		profileId: options.profileId ?? null,
	};
}

function createSection(
	id: string,
	title: string,
	icon: string,
	rows: Array<AuditCardRow | null>,
	options: {
		detailGroups?: AuditCardDetailGroup[],
		path?: string[],
		meta?: string,
		persistent?: boolean,
	} = {},
): AuditCardSection | null
{
	const availableRows = rows.filter((row): row is AuditCardRow => row !== null);
	const detailGroups = options.detailGroups ?? [];
	const path = options.path ?? [];
	if (
		options.persistent !== true
		&& availableRows.length === 0
		&& detailGroups.length === 0
		&& path.length === 0
	)
	{
		return null;
	}

	return {
		id,
		title,
		icon,
		rows: availableRows,
		detailGroups,
		path,
		meta: options.meta ?? '',
	};
}

// The path already tells where a copy and a restored object lie, so the ids of those folders add
// nothing; the folder a move left and the original of a copy are known by their ids alone.
const HIDDEN_DETAIL_KEYS: ReadonlySet<string> = new Set([
	'targetParentId',
	'restoredParentId',
	'cascadeRootObjectId',
	'oldDomain',
	'newDomain',
	'oldNegative',
	'newNegative',
	'sourceGroupId',
	'targetGroupId',
]);

// What a public link is set to at the moment of the event is not a change of it: those values
// get a block of their own. A value the card already shows elsewhere - in the event title, the
// disk field or the object icon - is left out.
const LINK_SETTING_KEYS: ReadonlyArray<string> = Object.freeze([
	'accessRight',
	'ttlSet',
	'passwordEnabled',
	'canEditSettings',
	'canDownloadWithReadAccess',
	'disabled',
]);
const KEYS_NAMED_BY_EVENT: { [eventCode: string]: ReadonlyArray<string> } = {
	'disk.audit.public_link.password.enabled': ['passwordEnabled'],
	'disk.audit.public_link.password.disabled': ['passwordEnabled'],
	'disk.audit.public_link.disabled': ['disabled'],
	'disk.audit.trashcan.emptied': ['storageId'],
	'disk.audit.object.created': ['objectType'],
	'disk.audit.enabled': ['oldEnabled', 'newEnabled'],
	'disk.audit.rights.cascade.changed': ['addedCount', 'changedCount', 'removedCount'],
	'disk.audit.disabled': ['oldEnabled', 'newEnabled'],
};

// A move between disks names both disks when the portal still knows them, and keeps their ids
// otherwise.
const STORAGE_ID_KEYS: ReadonlySet<string> = new Set(['oldStorageId', 'newStorageId']);

// A value that only restates the usual way of an action says nothing: an object put into the
// recycle bin by itself, not along with its folder, or deleted by a person, not automatically.
const DELETED_TYPE_ROOT = 3;

function isDefaultDetail(key: string, value: unknown): boolean
{
	return (key === 'deletedType' && value === DELETED_TYPE_ROOT) || (key === 'deleteScope' && value === 'object');
}

function formatRight(right: AuditRight): string
{
	return right.negative ? loc('DISK_AUDIT_LOG_CARD_ACCESS_DENIED')
		: formatDetailValue('newTaskName', right.taskName)
	;
}

function formatRightsDetails(card: AuditEventCard): ShownDetails
{
	const details: ShownDetails = {};
	for (const [key, value] of Object.entries(card.details))
	{
		if (Type.isArray(value))
		{
			if (value.length > 0)
			{
				const taskKey = key === 'oldRights' ? 'oldTaskName' : 'newTaskName';
				details[taskKey] = value.map((right) => formatRight(right)).join(', ');
			}
		}
		else
		{
			details[key] = value;
		}
	}

	return details;
}

function getShownDetails(card: AuditEventCard): ShownDetails
{
	const namedByEvent = new Set(KEYS_NAMED_BY_EVENT[card.eventCode] ?? []);
	const details = formatRightsDetails(card);

	for (const side of ['old', 'new'])
	{
		const taskKey = `${side}TaskName`;
		if (Object.hasOwn(details, taskKey) && card.details[`${side}Negative`] === true)
		{
			details[taskKey] = loc('DISK_AUDIT_LOG_CARD_ACCESS_DENIED');
		}
	}

	return Object.fromEntries(
		Object.entries(details)
			.filter(([key, value]) => !HIDDEN_DETAIL_KEYS.has(key) && !namedByEvent.has(key) && !isDefaultDetail(key, value))
			.map(([key, value]) => {
				const storageName = STORAGE_ID_KEYS.has(key) ? card.storageNames[String(value)] : undefined;

				return [key, storageName ?? value];
			}),
	);
}

function buildLinkSettingRows(card: AuditEventCard): Array<AuditCardRow | null>
{
	const details = getShownDetails(card);

	return LINK_SETTING_KEYS
		.filter((key) => Object.hasOwn(details, key))
		.map((key) => createRow(key, getDetailLabel(key), formatDetailValue(key, details[key])))
	;
}

// The member of a rights event leads its changes: named, and a person as a pill with the profile,
// the way the author is shown. Their bare access code then says nothing more.
// A department is named by its own name; how far the access reaches goes under it.
const ACCESS_SCOPE_LABELS: { [scope: string]: string } = {
	department: 'DISK_AUDIT_LOG_CARD_ACCESS_SCOPE_DEPARTMENT',
	department_tree: 'DISK_AUDIT_LOG_CARD_ACCESS_SCOPE_DEPARTMENT_TREE',
};

// The member is labelled by what the event did to their access, so the row says who they are here.
const ACCESS_SUBJECT_LABELS: { [eventCode: string]: string } = {
	'disk.audit.rights.subject.added': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_ADDED',
	'disk.audit.rights.subject.changed': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_CHANGED',
	'disk.audit.rights.subject.removed': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_REMOVED',
};

const ACCESS_LEVEL_KEYS = ['oldTaskName', 'newTaskName'];

// The level of access goes in the member's group: the old one struck through before the new one
// for a change, and the level alone when the access was given or taken away.
function buildAccessLevelRows(details: ShownDetails): AuditCardRow[]
{
	const shownKeys = ACCESS_LEVEL_KEYS.filter((key) => Object.hasOwn(details, key));
	if (shownKeys.length === 0)
	{
		return [];
	}

	const [oldKey, newKey] = ACCESS_LEVEL_KEYS;
	const isChange = shownKeys.length === ACCESS_LEVEL_KEYS.length;
	const shownKey = isChange ? newKey : shownKeys[0];

	return [{
		id: 'taskName',
		label: getDetailLabel('taskName'),
		value: formatDetailValue(shownKey, details[shownKey]),
		previous: isChange ? formatDetailValue(oldKey, details[oldKey]) : null,
	}];
}

function buildAccessSubjectGroup(card: AuditEventCard, details: ShownDetails): AuditCardDetailGroup | null
{
	const subject = card.accessSubject;
	if (subject === null)
	{
		return null;
	}

	const scopeLabelKey = ACCESS_SCOPE_LABELS[subject.scope ?? ''] ?? null;

	return {
		id: 'accessSubject',
		title: '',
		rows: [
			{
				id: 'accessSubject',
				label: loc(ACCESS_SUBJECT_LABELS[card.eventCode] ?? 'DISK_AUDIT_LOG_CARD_FIELD_ACCESS_SUBJECT'),
				value: subject.name ?? subject.code,
				caption: scopeLabelKey === null ? null : loc(scopeLabelKey),
				avatar: subject.avatar,
				person: subject.userId !== null,
				profileId: subject.userId === null ? null : String(subject.userId),
			},
			...buildAccessLevelRows(details),
		],
	};
}

// Rights set on a folder reach everything inside it; the event keeps only how many members each
// kind of change touched, so the card lists which kinds happened, each led by its glyph, and not
// how many.
const CASCADE_CHANGES: ReadonlyArray<{ key: string, icon: string, color: string, message: string }> = [
	{ key: 'addedCount', icon: Outline.ADD_PERSON, color: 'var(--ui-color-accent-main-success)', message: 'DISK_AUDIT_LOG_CARD_CASCADE_ADDED' },
	{ key: 'changedCount', icon: Outline.PERSON_SETTINGS, color: 'var(--ui-color-accent-main-primary)', message: 'DISK_AUDIT_LOG_CARD_CASCADE_CHANGED' },
	{ key: 'removedCount', icon: Outline.REMOVE_PERSON, color: 'var(--ui-color-accent-main-alert)', message: 'DISK_AUDIT_LOG_CARD_CASCADE_REMOVED' },
];

function buildCascadeGroup(card: AuditEventCard): AuditCardDetailGroup | null
{
	if (card.eventCode !== 'disk.audit.rights.cascade.changed')
	{
		return null;
	}

	const items = CASCADE_CHANGES
		.filter(({ key }) => Type.isNumber(card.details[key]) && (card.details[key] as number) > 0)
		.map(({ key, icon, color, message }) => ({ id: key, icon, color, text: loc(message) }))
	;

	return items.length === 0
		? null
		: { id: 'cascade', title: '', rows: [], note: loc('DISK_AUDIT_LOG_CARD_CASCADE_SCOPE'), items }
	;
}

// A place reads as its folders led by arrows, the way the path of the object is laid out;
// the text keeps the slash for what a screen reader says and a copy takes.
function createPathRow(id: string, label: string, value: string[], previous: string[] | null = null): AuditCardRow
{
	return {
		id,
		label,
		value: value.join(' / '),
		valuePath: value,
		previous: previous === null ? null : previous.join(' / '),
		previousPath: previous,
		stacked: previous !== null,
	};
}

// The recycle bin is a place too: an object put there leaves its folder, and a restored one
// comes back from it into the folder where its stored path ends.
// A permanent deletion empties the recycle bin of the object, unless the system deleted it
// straight from its folder.
function buildTrashLocationRow(card: AuditEventCard): AuditCardRow | null
{
	const folder = buildPath(card).slice(0, -1);
	const trashcan = [localizeValue('trashcan')];
	const places: { [eventCode: string]: [string[], string[]] } = {
		'disk.audit.object.marked_deleted': [folder, trashcan],
		'disk.audit.object.restored': [trashcan, folder],
		'disk.audit.object.permanently_deleted': [
			card.details.deleteScope === 'bypass' ? folder : trashcan,
			[loc('DISK_AUDIT_LOG_CARD_PERMANENTLY_DELETED')],
		],
	};
	const [previous, value] = places[card.eventCode] ?? [[], []];
	if (previous.length === 0 || value.length === 0)
	{
		return null;
	}

	return createPathRow('location', loc('DISK_AUDIT_LOG_CARD_DETAIL_LOCATION'), value, previous);
}

// The event keeps only the ids of the folder a move left and of the object a copy was made of;
// they are shown among the changes, as stored. The recycle bin is a place of its own.
function buildLocationRows(card: AuditEventCard): AuditCardRow[]
{
	const trashRow = buildTrashLocationRow(card);

	return trashRow === null ? [] : [trashRow];
}

// Inheritance names the folder the rights come from: the parent of the object in its path.
function formatInheritanceMode(value: TextValue, card: AuditEventCard): string | null
{
	if (value === 'custom')
	{
		return loc('DISK_AUDIT_LOG_CARD_RIGHTS_CUSTOM');
	}

	if (value !== 'inherited')
	{
		return null;
	}

	const parentName = buildPath(card).at(-2);

	return parentName === undefined
		? loc('DISK_AUDIT_LOG_CARD_RIGHTS_INHERITED_PARENT')
		: loc('DISK_AUDIT_LOG_CARD_RIGHTS_INHERITED').replace('#FOLDER#', () => parentName)
	;
}

const CARD_VALUE_FORMATTERS: { [key: string]: (value: TextValue, card: AuditEventCard) => string | null } = {
	oldMode: formatInheritanceMode,
	newMode: formatInheritanceMode,
};

function formatCardDetailValue(key: string, value: TextValue, card: AuditEventCard): string
{
	return CARD_VALUE_FORMATTERS[key]?.(value, card) ?? formatDetailValue(key, value);
}

// An automatic deletion says why it happened: a person cannot delete that way.
const DETAIL_CAPTIONS: { [key: string]: { [value: string]: string } } = {
	deleteScope: { bypass: 'DISK_AUDIT_LOG_CARD_DELETE_SCOPE_BYPASS_CAPTION' },
};

function getDetailCaption(key: string, value: TextValue): string | null
{
	const captionKey = DETAIL_CAPTIONS[key]?.[String(value)] ?? null;

	return captionKey === null ? null : loc(captionKey);
}

// A change reads as the old value struck through before the new one; names and places are
// long, so their new value always starts a line of its own.
const STACKED_PAIRS = new Set(['name']);
const STORAGE_PAIR_KEYS = ['oldStorageId', 'newStorageId'];
const SOURCE_OBJECT_ICONS: { [type: string]: string } = {
	file: Outline.FILE,
	folder: Outline.FOLDER,
};

function getDetailIcon(key: string, card: AuditEventCard): string | null
{
	if (key === 'oldParentId' && card.eventCode === 'disk.audit.object.moved')
	{
		return Outline.FOLDER;
	}

	if (key === 'sourceObjectId' && card.eventCode === 'disk.audit.object.copied')
	{
		return SOURCE_OBJECT_ICONS[card.target.type] ?? null;
	}

	return null;
}

function buildDetailGroups(card: AuditEventCard): AuditCardDetailGroup[]
{
	const details = getShownDetails(card);
	const subjectGroup = buildAccessSubjectGroup(card, details);
	const locationRows = buildLocationRows(card);
	const skippedKeys = new Set([
		...(subjectGroup === null ? [] : ['accessCode', ...ACCESS_LEVEL_KEYS]),
		...(locationRows.length === 0 ? [] : STORAGE_PAIR_KEYS),
	]);
	const entries = Object.entries(details).filter(([key]) => {
		return !LINK_SETTING_KEYS.includes(key) && !skippedKeys.has(key);
	});
	const values = new Map(entries);
	const handledKeys = new Set<string>();
	const groups: AuditCardDetailGroup[] = subjectGroup === null ? [] : [subjectGroup];
	const changeRows: AuditCardRow[] = [...locationRows];
	const cascadeGroup = buildCascadeGroup(card);
	if (cascadeGroup !== null)
	{
		groups.push(cascadeGroup);
	}

	const format = (key: string): string | null => {
		return values.has(key) ? formatCardDetailValue(key, values.get(key) ?? null, card) : null;
	};

	for (const [key] of entries)
	{
		const match = /^(old|new)(.+)$/.exec(key);
		if (match === null)
		{
			continue;
		}

		const baseName = `${match[2].charAt(0).toLowerCase()}${match[2].slice(1)}`;
		const oldKey = `old${match[2]}`;
		const newKey = `new${match[2]}`;
		if (handledKeys.has(oldKey) || handledKeys.has(newKey))
		{
			continue;
		}

		handledKeys.add(oldKey);
		handledKeys.add(newKey);
		const [oldValue, newValue] = [format(oldKey), format(newKey)];
		changeRows.push({
			id: baseName,
			label: getDetailLabel(baseName),
			value: newValue ?? oldValue ?? '',
			previous: newValue === null ? null : oldValue,
			stacked: STACKED_PAIRS.has(baseName),
			icon: getDetailIcon(oldKey, card),
		});
	}

	const remainingRows = entries
		.filter(([key]) => !handledKeys.has(key))
		.map(([key, value]) => ({
			id: key,
			label: getDetailLabel(key),
			value: formatCardDetailValue(key, value, card),
			caption: getDetailCaption(key, value),
			icon: getDetailIcon(key, card),
		}))
	;
	if (changeRows.length > 0 || remainingRows.length > 0)
	{
		groups.push({ id: 'other', title: '', rows: [...changeRows, ...remainingRows] });
	}

	return groups;
}

// Targets that carry no object name of their own: the rest, including rights and both kinds
// of link, keep the name of the file or folder the action was applied to.
// Keep in step with NAMELESS_TARGETS in the component's class.php.
const NAMELESS_TARGET_TYPE_KEYS: { [key: string]: string } = {
	trashcan: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SECTION',
	audit_log: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SECTION',
	audit_settings: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SETTINGS',
};
const NAMELESS_TARGETS = new Set(Object.keys(NAMELESS_TARGET_TYPE_KEYS));

const PERSON_INITIATORS: ReadonlySet<string> = new Set(['employee', 'external_user']);

// An initiator that is not a person keeps the glyph mark the grid gives it.
const MACHINE_INITIATORS: { [key: string]: string } = {
	system: 'system',
	application: 'application',
};

const MACHINE_INITIATOR_ICONS: { [key: string]: string } = {
	system: Outline.SETTINGS,
	application: Outline.ROBOT,
};
const GLYPH_COLORS: { [tone: string]: string } = {
	system: 'var(--ui-color-accent-soft-element-violet)',
	application: 'var(--ui-color-accent-soft-element-blue)',
	warning: 'var(--ui-color-design-tinted-warning-content-icon)',
	violet: 'var(--ui-color-design-tinted-violet-content-icon)',
};

// The header repeats the mark the grid puts in front of the object: the colourful icon of
// the file type or folder, and an outline glyph for a target that is neither.
// Keep in step with NON_OBJECT_TARGET_ICONS in the component's class.php.
const SERVICE_TARGET_ICONS: { [key: string]: string } = {
	rights: Outline.LOCK_M,
	public_link: Outline.LINK,
	unified_link: Outline.LINK,
	trashcan: Outline.TRASHCAN,
	audit_settings: Outline.SETTINGS,
	audit_log: Outline.LOGIN_HISTORY,
};

// Icons of the ui.icon-set.disk set, the same table the grid keeps.
// Keep in step with FILE_ICON_CLASSES in the component's class.php.
const FILE_ICON_CLASSES: { [key: string]: string } = {
	doc: 'doc',
	docx: 'docx',
	xls: 'xls',
	xlsx: 'xlsx',
	ppt: 'ppt',
	pptx: 'pptx',
	pdf: 'pdf',
	txt: 'txt',
	zip: 'zip',
	rar: 'rar',
	psd: 'psd',
	php: 'php',
	board: 'board',
	odt: 'odt',
	ods: 'ods',
	odp: 'odp',
	odf: 'odf',
	jpg: 'image',
	jpeg: 'image',
	png: 'image',
	gif: 'image',
	webp: 'image',
	svg: 'image',
	mp4: 'video',
	avi: 'video',
	mov: 'video',
	mkv: 'video',
	mp3: 'audio',
	wav: 'audio',
	ogg: 'audio',
};

// The glyphs of the disk set carry their own colours, so each is marked as fixed-colour.
function getIconSetClass(type: string): string
{
	return `--fixed-color --${type}`;
}

// Every level above the object is a folder, whatever the object itself is.
const FOLDER_ICON_CLASS = getIconSetClass('folder');
// Keep in step with --ui-size-xl and --ui-size-lg in event-card.css.
const OBJECT_ICON_SIZE = 24;
const PATH_ICON_SIZE = 20;
const ROW_AVATAR_SIZE = 24;

// Older events carry a link or the rights as the target under the file name,
// so a known extension still draws that file, as the grid does.
const OBJECT_NAMED_TARGETS = new Set(['rights', 'public_link', 'unified_link']);

function getServiceTargetIcon(card: AuditEventCard): string | null
{
	const icon = SERVICE_TARGET_ICONS[card.target.type] ?? null;
	if (icon === null || !OBJECT_NAMED_TARGETS.has(card.target.type))
	{
		return icon;
	}

	return Object.hasOwn(FILE_ICON_CLASSES, getFileExtension(card.target.name)) ? null : icon;
}

function getFileExtension(name: string): string
{
	return name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : '';
}

// An action on a file or a folder names what it was done to; the rest keep the name of the event.
// Keep in step with localizeEvent() in the component's class.php.
function getEventTitle(card: AuditEventCard): string
{
	const title = localizeValue(card.eventCode);
	if (card.target.type !== 'file' && card.target.type !== 'folder')
	{
		return title;
	}

	const key = `${VALUE_KEY_PREFIX}${card.eventCode.replaceAll(/[^\da-z]+/gi, '_').toUpperCase()}_${card.target.type.toUpperCase()}`;

	return getMessageOr(key, title);
}

function getObjectIconClass(card: AuditEventCard): string
{
	if (card.target.type === 'folder')
	{
		return 'folder';
	}

	return FILE_ICON_CLASSES[getFileExtension(card.target.name)] ?? 'empty';
}

// The stored path is a plain snapshot string of names; the card reads it as a trail.
function buildPath(card: AuditEventCard): string[]
{
	return Type.isStringFilled(card.pathSnapshot) ? splitPath(card.pathSnapshot) : [];
}

function splitPath(path: string): string[]
{
	return path
		.split('/')
		.map((segment) => segment.trim())
		.filter((segment) => segment !== '')
	;
}

const COPY_PATH_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-path"]';
const COPY_ID_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-id"]';
const COPY_EVENT_ID_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-event-id"]';
type CopyBalloon = { show: () => void, close: () => void, destroy: () => void };
type CopyOwnerWindow = Window & {
	BX?: {
		clipboard?: { copy?: (value: string) => boolean },
		PopupWindowManager?: {
			create: (id: string, bindElement: Element, params: Object) => CopyBalloon,
			getPopupById: (id: string) => CopyBalloon | null,
		},
	},
};

// The skeleton repeats the sections of a typical card: the fields, the object, the changes.
const LOADING_SECTION_ROWS: ReadonlyArray<number> = Object.freeze([5, 2, 2]);

// Card errors take the look of the list states: a 3D illustration over a centred headline.
const CARD_STATE_ILLUSTRATIONS: Readonly<Record<string, string>> = Object.freeze({
	not_found: IllustrationName.SEARCH_FILE,
	access_denied: IllustrationName.LOCK__WARNING,
	license_unavailable: IllustrationName.LOCK__WARNING,
	temporary_error: IllustrationName.REFRESH_ISSUE,
});

const COPY_BALLOON_ID = 'disk-audit-log-event-card-copy-path';
const COPY_BALLOON_DELAY = 1500;
let copyBalloonTimeout: number = 0;

// The balloon takes the parameters of the core copy balloon, created in the window that
// holds the button so it stands over the card and not behind it.
function showCopyBalloon(ownerWindow: CopyOwnerWindow, button: Element | null, message: string): void
{
	const manager = ownerWindow.BX?.PopupWindowManager;
	if (!manager || !button)
	{
		return;
	}

	manager.getPopupById(COPY_BALLOON_ID)?.destroy();

	const balloon = manager.create(COPY_BALLOON_ID, button, {
		content: message,
		darkMode: true,
		autoHide: true,
		angle: true,
		offsetLeft: 5,
		bindOptions: { position: 'top' },
		focusTrap: false,
	});
	balloon.show();

	ownerWindow.clearTimeout(copyBalloonTimeout);
	copyBalloonTimeout = ownerWindow.setTimeout(() => balloon.close(), COPY_BALLOON_DELAY);
}

// The identifier of an object is named by its type: a folder, a file or a service target.
const OBJECT_ID_LABELS: { [key: string]: string } = {
	file: 'DISK_AUDIT_LOG_CARD_META_ID_FILE',
	folder: 'DISK_AUDIT_LOG_CARD_META_ID_FOLDER',
};

// A nameless target is a section of the disk: its id tells the reader nothing, so it goes without one.
function buildObjectMeta(card: AuditEventCard): string
{
	if (NAMELESS_TARGETS.has(card.target.type))
	{
		return '';
	}

	const label = loc(OBJECT_ID_LABELS[card.target.type] ?? 'DISK_AUDIT_LOG_CARD_META_ID');

	return `${label}: ${card.target.id}`;
}

// The tint and the initials of a disk follow the grid: the tint comes from the storage id,
// so it survives a rename.
const TINT_COUNT = 4;

function buildStorageMark(card: AuditEventCard): AuditCardMark | null
{
	const name = getStorageName(card);
	if (!Type.isStringFilled(name))
	{
		return null;
	}

	const words = name.split(/[\s,]/).filter((word) => /[\p{L}\p{N}]/u.test(word.charAt(0)));
	const initials = words.length > 1
		? words[0].charAt(0) + words[1].charAt(0)
		: (words[0]?.charAt(0) ?? '')
	;

	return {
		tint: (Math.abs(card.storage.id ?? 0) % TINT_COUNT) + 1,
		initials: initials.toUpperCase(),
	};
}

function getStorageName(card: AuditEventCard): string | null
{
	return Type.isStringFilled(card.storageName) ? card.storageName : card.storage.name;
}

// Only an employee has a portal profile to show on hover; an external user, an application
// and the system are named in the row and nothing more.
function getProfileId(card: AuditEventCard): string | null
{
	return card.initiator.type === 'employee' && /^[1-9]\d*$/.test(card.initiator.id)
		? card.initiator.id
		: null
	;
}

// The entity an action came from is a field named by its kind - a task, a chat, a deal - with
// the avatar the product draws it with: a chat and a task the way the messenger lists them, its
// own picture or its initials on its colour, a special chat such as the general one its picture
// in a square. A deal and a business process have no picture of their own anywhere in the
// product, so they keep a glyph of their kind. An action made in the Disk itself or by the
// system has no such entity and no field.
// The messenger keeps the picture of the general chat among its own assets and hands it to no
// one else; keep in step with the chat-type images of im.v2.component.elements.avatar.
const SPECIAL_CHAT_PICTURES: { [special: string]: string } = {
	general: '/bitrix/js/im/v2/component/elements/avatar/dist/images/components/base/css/images/chat-type/general.png',
};
const CONTEXT_GLYPHS: { [type: string]: AuditCardGlyph } = {
	crm: { icon: Outline.CRM, tone: 'warning' },
	bizproc: { icon: Outline.BUSINESS_PROCESS, tone: 'violet' },
};

// A deal is named a deal, the way the product calls it everywhere; CRM names it as D_<id>.
const DEAL_ENTITY_ID_PATTERN = /^D_[1-9]\d*$/;

function getContextLabel(type: string, entityId: string | null): string
{
	return type === 'crm' && DEAL_ENTITY_ID_PATTERN.test(entityId ?? '')
		? loc('DISK_AUDIT_LOG_CARD_CONTEXT_DEAL')
		: localizeValue(type)
	;
}

// The row is named the way the list names its column; the kind of the entity goes under its name.
function buildContextRow(card: AuditEventCard): AuditCardRow | null
{
	const type = Type.isStringFilled(card.context.entityType) ? card.context.entityType : card.context.type;
	const entity = card.contextEntity;
	const entityId = card.context.entityId;
	const snapshotName = card.context.entityName;
	if (!Type.isStringFilled(entity?.name) && !Type.isStringFilled(snapshotName))
	{
		// A workflow keeps only its id: the row names it by the id under its kind.
		return Type.isStringFilled(type) && Type.isStringFilled(entityId)
			? {
				...createRow(
					'context',
					loc('DISK_AUDIT_LOG_CARD_FIELD_CONTEXT'),
					`${loc('DISK_AUDIT_LOG_CARD_META_ID')} ${entityId}`,
					{ glyph: CONTEXT_GLYPHS[type] ?? null },
				),
				caption: getContextLabel(type, entityId),
			} as AuditCardRow
			: null
		;
	}

	const name = (Type.isStringFilled(entity?.name) ? entity?.name : snapshotName) as string;
	const glyph = CONTEXT_GLYPHS[type] ?? null;
	const specialPicture = SPECIAL_CHAT_PICTURES[entity?.special ?? ''] ?? null;
	const mark = glyph === null
		? {
			avatarOptions: buildAvatarOptions(ROW_AVATAR_SIZE, name, {
				color: entity?.color,
				avatar: specialPicture ?? entity?.avatar,
			}),
			avatarType: specialPicture === null ? null : 'square',
		}
		: { glyph }
	;
	const row = createRow('context', loc('DISK_AUDIT_LOG_CARD_FIELD_CONTEXT'), name, mark);

	return row === null ? null : { ...row, caption: getContextLabel(type, card.context.entityId) };
}

// The channel names the way the action came in; the address it came from follows it. The system
// channel is not something a reader can act on, so it has no field.
const CHANNEL_ICONS: { [channel: string]: string } = {
	web: Outline.BROWSER,
	mobile: Outline.MOBILE,
	desktop: Outline.SCREEN,
	api: Outline.WEBHOOK,
	bizproc: Outline.BUSINESS_PROCESS,
};
const HIDDEN_CHANNELS: ReadonlySet<string> = new Set(['system']);
// Keep in step with CHANNEL_ICONS in the component's class.php.

function buildChannelRow(card: AuditEventCard): AuditCardRow | null
{
	if (HIDDEN_CHANNELS.has(card.channel))
	{
		return null;
	}

	return {
		id: 'channel',
		label: loc('DISK_AUDIT_LOG_CARD_FIELD_CHANNEL'),
		value: localizeValue(card.channel),
		icon: CHANNEL_ICONS[card.channel] ?? Outline.BROWSER,
		tag: true,
		caption: Type.isStringFilled(card.ip) ? loc('DISK_AUDIT_LOG_CARD_CHANNEL_IP').replace('#IP#', () => card.ip as string) : null,
	};
}

// An avatar is drawn the way the messenger draws it: its picture, or its initials on its colour.
function buildAvatarOptions(
	size: number,
	title: string,
	{ color, avatar }: { color?: string | null, avatar?: string | null },
): AvatarOptions
{
	return {
		size,
		title,
		...(Type.isStringFilled(color) ? { baseColor: color } : {}),
		...(Type.isStringFilled(avatar) ? { picPath: avatar } : {}),
	};
}

// The same rule the grid follows: a nameless initiator and the portal itself are named by
// their type.
function getInitiatorName(card: AuditEventCard): string
{
	const name = card.initiator.name;

	return name === '' || card.initiator.type === 'system'
		? localizeValue(card.initiator.type)
		: name
	;
}

function getTargetDisplayName(card: AuditEventCard): string
{
	return NAMELESS_TARGETS.has(card.target.type)
		? localizeValue(card.target.type)
		: card.target.name
	;
}

// A nameless target already shows its type as the title, so its icon is named by a broader kind.
function getTargetTypeLabel(card: AuditEventCard): string
{
	const key = NAMELESS_TARGET_TYPE_KEYS[card.target.type];

	return key ? loc(key) : localizeValue(card.target.type);
}

// When, who and on which disk come first; where the action came from and how it came in follow
// under a divider.
function separateWhereFrom(
	first: Array<AuditCardRow | null>,
	second: Array<AuditCardRow | null>,
): Array<AuditCardRow | null>
{
	const [leading, ...rest] = second.filter((row): row is AuditCardRow => row !== null);

	return leading === undefined ? first : [...first, { ...leading, separated: true }, ...rest];
}

function buildSections(card: AuditEventCard): AuditCardSection[]
{
	return [
		createSection('summary', '', '', separateWhereFrom([
			createRow(
				'date',
				loc('DISK_AUDIT_LOG_CARD_FIELD_DATE'),
				formatDateTime(card.occurredAt, { withSeconds: true }),
				{ icon: Outline.CALENDAR_WITH_SLOTS },
			),
			createRow(
				'initiator',
				loc('DISK_AUDIT_LOG_CARD_FIELD_INITIATOR'),
				getInitiatorName(card),
				{
					avatar: card.initiator.avatar ?? null,
					person: PERSON_INITIATORS.has(card.initiator.type),
					machine: MACHINE_INITIATORS[card.initiator.type] ?? null,
					profileId: getProfileId(card),
				},
			),
			createRow('storage', loc('DISK_AUDIT_LOG_CARD_FIELD_STORAGE'), getStorageName(card), {
				mark: buildStorageMark(card),
			}),
		], [
			buildContextRow(card),
			buildChannelRow(card),
		])),
		createSection(
			'object',
			getTargetDisplayName(card),
			'',
			[],
			{
				persistent: true,
				meta: buildObjectMeta(card),
				path: buildPath(card),
			},
		),
		createSection('details', loc('DISK_AUDIT_LOG_CARD_SECTION_DETAILS'), Outline.REFRESH, [], {
			detailGroups: buildDetailGroups(card),
		}),
		createSection(
			'link-settings',
			loc('DISK_AUDIT_LOG_CARD_SECTION_LINK_SETTINGS'),
			Outline.LINK,
			buildLinkSettingRows(card),
		),
	].filter((section): section is AuditCardSection => section !== null);
}

// The value of a row: its mark - a machine glyph, a glyph of a kind, an avatar, the lettered
// circle of a disk or an icon - and its text. A person is a pill that shows the portal profile on hover.
// The folders of a place, each led by an arrow; the slash stays for a screen reader.
const AuditCardPathText = defineComponent({
	name: 'DiskAuditEventCardPathText',
	components: { BIcon },
	props: {
		segments: {
			type: Array as PropType<string[]>,
			required: true,
		},
	},
	computed: {
		arrowIcon(): string
		{
			return Outline.CHEVRON_RIGHT_S;
		},
	},
	template: `
		<span class="disk-audit-log-event-card__place">
			<template v-for="(segment, index) in segments" :key="index">
				<template v-if="index > 0">
					<BIcon
						class="disk-audit-log-event-card__place-arrow"
						:name="arrowIcon"
						:size="16"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
					<span class="disk-audit-log-event-card__assistive">/</span>
				</template>
				<span class="disk-audit-log-event-card__place-segment">{{ segment }}</span>
			</template>
		</span>
	`,
});

const AuditCardRowValue = defineComponent({
	name: 'DiskAuditEventCardRowValue',
	components: {
		AuditCardPathText,
		BIcon,
		Text3Xs,
		TextMd,
		TextSm,
		UiAvatar,
	},
	props: {
		row: {
			type: Object as PropType<AuditCardRow>,
			required: true,
		},
	},
	computed: {
		machineIcon(): string
		{
			return MACHINE_INITIATOR_ICONS[this.row.machine ?? ''] ?? '';
		},
		avatarOptions(): AvatarOptions
		{
			return buildAvatarOptions(ROW_AVATAR_SIZE, this.row.value, { avatar: this.row.avatar });
		},
		hasPrevious(): boolean
		{
			return Type.isStringFilled(this.row.previous);
		},
		changeArrowIcon(): string
		{
			return Outline.ARROW_RIGHT_S;
		},
	},
	methods: {
		glyphColor(tone: string | null | undefined): string | null
		{
			return GLYPH_COLORS[tone ?? ''] ?? null;
		},
	},
	template: `
		<div
			class="disk-audit-log-event-card__row-content"
			:class="{ '--person': row.profileId }"
			:bx-tooltip-user-id="row.profileId"
			:bx-tooltip-context="row.profileId ? 'b24' : null"
		>
			<span
				v-if="row.machine"
				class="disk-audit-log-event-card__row-machine"
				:class="'--' + row.machine"
				aria-hidden="true"
			>
				<BIcon :name="machineIcon" :size="14" :color="glyphColor(row.machine)"/>
			</span>
			<span
				v-else-if="row.glyph"
				class="disk-audit-log-event-card__row-machine"
				:class="'--tone-' + row.glyph.tone"
				aria-hidden="true"
			>
				<BIcon :name="row.glyph.icon" :size="14" :color="glyphColor(row.glyph.tone)"/>
			</span>
			<UiAvatar
				v-else-if="row.person || row.avatarOptions"
				class="disk-audit-log-event-card__row-avatar"
				:type="row.avatarType ?? 'round'"
				:options="row.avatarOptions ?? avatarOptions"
				aria-hidden="true"
			/>
			<span
				v-else-if="row.mark"
				class="disk-audit-log-event-card__mark"
				:class="'--tint-' + row.mark.tint"
				aria-hidden="true"
			><Text3Xs class="disk-audit-log-event-card__mark-initials" accent>{{ row.mark.initials }}</Text3Xs></span>
			<BIcon
				v-else-if="row.icon && !row.tag"
				class="disk-audit-log-event-card__row-icon"
				:name="row.icon"
				:size="24"
				color="var(--ui-color-accent-main-primary)"
				aria-hidden="true"
			/>
			<span v-if="row.tag" class="disk-audit-log-event-card__tag-line">
				<span class="disk-audit-log-event-card__tag">
					<BIcon
						:name="row.icon"
						:size="16"
						color="var(--ui-color-design-tinted-content-icon)"
						aria-hidden="true"
					/>
					<TextSm class="disk-audit-log-event-card__tag-text">{{ row.value }}</TextSm>
				</span>
				<TextSm v-if="row.caption" class="disk-audit-log-event-card__row-caption">{{ row.caption }}</TextSm>
			</span>
			<span
				v-else-if="hasPrevious"
				class="disk-audit-log-event-card__row-change"
				:class="{ '--stacked': row.stacked }"
			>
				<span class="disk-audit-log-event-card__assistive">{{ loc('DISK_AUDIT_LOG_CARD_DETAIL_BEFORE') }}:</span>
				<TextMd class="disk-audit-log-event-card__row-previous">
					<AuditCardPathText v-if="row.previousPath" :segments="row.previousPath"/>
					<template v-else>{{ row.previous }}</template>
				</TextMd>
				<span class="disk-audit-log-event-card__row-next">
					<BIcon
						class="disk-audit-log-event-card__change-arrow"
						:name="changeArrowIcon"
						:size="16"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
					<span class="disk-audit-log-event-card__assistive">{{ loc('DISK_AUDIT_LOG_CARD_DETAIL_AFTER') }}:</span>
					<TextMd class="disk-audit-log-event-card__row-text">
						<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
						<template v-else>{{ row.value }}</template>
					</TextMd>
				</span>
			</span>
			<span v-else-if="row.caption" class="disk-audit-log-event-card__row-text-block">
				<TextMd class="disk-audit-log-event-card__row-text">
					<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
					<template v-else>{{ row.value }}</template>
				</TextMd>
				<TextSm class="disk-audit-log-event-card__row-caption">{{ row.caption }}</TextSm>
			</span>
			<TextMd v-else class="disk-audit-log-event-card__row-text">
				<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
				<template v-else>{{ row.value }}</template>
			</TextMd>
		</div>
	`,
});

export const AuditEventCardComponent = defineComponent({
	name: 'DiskAuditEventCard',
	components: {
		AuditCardRowValue,
		BIcon,
		BLine,
		HeadlineLg,
		HeadlineMd,
		HeadlineSm,
		HeadlineXs,
		TextLg,
		TextMd,
		TextSm,
		UiAvatar,
		UiButton,
		UiIllustration,
	},
	props: {
		result: {
			type: Object as PropType<AuditEventCardResult | null>,
			default: null,
		},
	},
	emits: ['retry'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			LOADING_SECTION_ROWS,
			FOLDER_ICON_CLASS,
			OBJECT_ICON_SIZE,
			Outline,
			PATH_ICON_SIZE,
		};
	},
	computed: {
		card(): AuditEventCard | null
		{
			return this.result?.state === 'ok' ? this.result.card : null;
		},
		sections(): AuditCardSection[]
		{
			return this.card === null ? [] : buildSections(this.card);
		},
		state(): AuditEventCardState | 'loading'
		{
			return this.result?.state ?? 'loading';
		},
		stateIllustration(): string
		{
			return CARD_STATE_ILLUSTRATIONS[this.state] ?? IllustrationName.WARNING_GENERIC;
		},
		stateTitle(): string
		{
			return loc(`DISK_AUDIT_LOG_CARD_STATE_${this.state.toUpperCase()}_TITLE`);
		},
		stateDescription(): string
		{
			return loc(`DISK_AUDIT_LOG_CARD_STATE_${this.state.toUpperCase()}_DESCRIPTION`);
		},
		serviceTargetIcon(): string | null
		{
			return this.card === null ? null : getServiceTargetIcon(this.card);
		},
		objectTypeLabel(): string
		{
			return this.card === null ? '' : getTargetTypeLabel(this.card);
		},
		objectIconClass(): string
		{
			return this.card === null ? '' : getIconSetClass(getObjectIconClass(this.card));
		},
		eventTitle(): string
		{
			return this.card === null ? '' : getEventTitle(this.card);
		},
		eventMeta(): string
		{
			return this.card === null ? '' : `${loc('DISK_AUDIT_LOG_CARD_FIELD_ID')}: ${this.card.id}`;
		},
	},
	mounted(): void
	{
		this.nameCopyAction();
	},
	updated(): void
	{
		this.nameCopyAction();
	},
	methods: {
		// The button's short text does not say what is copied, and its component forwards
		// neither title nor aria-label, so the full name is put on the rendered node.
		nameCopyAction(): void
		{
			const actions = [
				[COPY_PATH_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_PATH_HINT'],
				[COPY_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_ID_HINT'],
				[COPY_EVENT_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_EVENT_ID_HINT'],
			];
			// A button that shows an identifier keeps it in its name, the way it reads on screen.
			for (const [selector, labelKey] of actions)
			{
				const button = this.$el?.querySelector?.(selector);
				const text = selector === COPY_PATH_BUTTON_SELECTOR ? '' : (button?.textContent?.trim() ?? '');
				button?.setAttribute('aria-label', text === '' ? loc(labelKey) : `${text}, ${loc(labelKey)}`);
				button?.setAttribute('title', loc(labelKey));
			}
		},
		// The copy repeats BX.clipboard.bindCopyClick: a dark balloon over the button tells how it
		// went. In a slider the card lives in the parent window, and only that window holds the
		// user gesture, so the copy and its balloon go through the window of the button.
		handleCopyPath(path: string[]): void
		{
			this.copyText(path.join(' / '), COPY_PATH_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_PATH_COPIED', 'DISK_AUDIT_LOG_CARD_PATH_COPY_FAILED');
		},
		handleCopyEventId(): void
		{
			this.copyText(String(this.card?.id ?? ''), COPY_EVENT_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_EVENT_ID_COPIED', 'DISK_AUDIT_LOG_EVENT_ID_COPY_FAILED');
		},
		handleCopyId(): void
		{
			this.copyText(String(this.card?.target.id ?? ''), COPY_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_ID_COPIED', 'DISK_AUDIT_LOG_CARD_ID_COPY_FAILED');
		},
		copyText(text: string, buttonSelector: string, copiedKey: string, failedKey: string): void
		{
			const button = this.$el?.querySelector?.(buttonSelector) ?? null;
			const ownerWindow = (button?.ownerDocument?.defaultView ?? window) as CopyOwnerWindow;
			const showResult = (copied: boolean): void => {
				showCopyBalloon(ownerWindow, button, loc(copied ? copiedKey : failedKey));
			};

			// The core helper works over http too, where navigator.clipboard is missing; the system
			// clipboard covers the remaining cases.
			if (ownerWindow.BX?.clipboard?.copy?.(text) === true)
			{
				showResult(true);

				return;
			}

			const systemClipboard = ownerWindow.navigator.clipboard;
			if (!systemClipboard)
			{
				showResult(false);

				return;
			}

			systemClipboard.writeText(text).then(() => showResult(true)).catch(() => showResult(false));
		},
		handleRetry(): void
		{
			this.$emit('retry');
		},
		localizeValue,
	},
	template: `
		<div
			class="disk-audit-log-event-card --ui-context-content-light"
			:class="{ '--state': !card && state !== 'loading' }"
			:data-state="state"
			:data-testid="'disk-audit-log-event-card'"
			:role="card ? 'region' : (state === 'temporary_error' ? 'alert' : 'status')"
			:aria-busy="state === 'loading' ? 'true' : 'false'"
			:aria-label="state === 'loading' ? loc('DISK_AUDIT_LOG_CARD_LOADING') : null"
			:aria-labelledby="card ? 'disk-audit-log-event-card-title' : null"
			aria-atomic="true"
			:aria-live="card ? 'off' : (state === 'temporary_error' ? 'assertive' : 'polite')"
			tabindex="-1"
		>
			<template v-if="state === 'loading'">
				<header class="disk-audit-log-event-card__header --skeleton" aria-hidden="true">
					<div class="disk-audit-log-event-card__title">
						<BLine :width="240" :height="24" :radius="8"/>
					</div>
					<BLine :width="110" :height="12"/>
				</header>
				<div class="disk-audit-log-event-card__content" aria-hidden="true">
					<section
						v-for="(rowCount, sectionIndex) in LOADING_SECTION_ROWS"
						:key="sectionIndex"
						class="disk-audit-log-event-card__section"
					>
						<dl class="disk-audit-log-event-card__rows">
							<div v-for="rowIndex in rowCount" :key="rowIndex" class="disk-audit-log-event-card__row --skeleton">
								<dt class="disk-audit-log-event-card__row-label"><BLine :width="96" :height="12"/></dt>
								<dd class="disk-audit-log-event-card__row-value"><BLine :width="180" :height="12"/></dd>
							</div>
						</dl>
					</section>
				</div>
			</template>
			<template v-else-if="card">
				<header class="disk-audit-log-event-card__header">
					<div class="disk-audit-log-event-card__title">
						<HeadlineLg
							id="disk-audit-log-event-card-title"
							tag="h1"
							wrap="break-words"
						>
							{{ eventTitle }}
						</HeadlineLg>
					</div>
					<div class="disk-audit-log-event-card__event-id">
						<UiButton
							:dataset="{ testid: 'disk-audit-log-event-card-copy-event-id' }"
							:text="eventMeta"
							:left-icon="Outline.COPY"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							no-caps
							@click="handleCopyEventId"
						/>
					</div>
				</header>
				<div class="disk-audit-log-event-card__content">
					<section
						v-for="(section, sectionIndex) in sections"
						:key="section.id"
						class="disk-audit-log-event-card__section"
						:class="{ '--marked': section.id === 'object' }"
						:role="section.title ? 'region' : null"
						:aria-labelledby="section.title ? 'disk-audit-log-event-card-section-' + sectionIndex : null"
					>
						<div v-if="section.title" class="disk-audit-log-event-card__section-header">
							<template v-if="section.id === 'object'">
								<BIcon
									v-if="serviceTargetIcon"
									:name="serviceTargetIcon"
									:size="OBJECT_ICON_SIZE"
									color="var(--ui-color-design-plain-content-icon)"
									role="img"
									:aria-label="objectTypeLabel"
								/>
								<span
									v-else
									class="disk-audit-log-event-card__object-icon ui-icon-set"
									:class="objectIconClass"
									role="img"
									:aria-label="objectTypeLabel"
								></span>
							</template>
							<BIcon
								v-if="section.icon"
								:name="section.icon"
								:size="24"
								color="var(--ui-color-accent-main-primary)"
								aria-hidden="true"
							/>
							<HeadlineSm
								class="disk-audit-log-event-card__section-title"
								:id="'disk-audit-log-event-card-section-' + sectionIndex"
								tag="h2"
							>
								{{ section.title }}
							</HeadlineSm>
						</div>
						<div
							v-for="group in section.detailGroups"
							:key="group.id"
							class="disk-audit-log-event-card__detail-group"
						>
							<TextLg
								v-if="group.title !== ''"
								class="disk-audit-log-event-card__detail-title"
								tag="h3"
								accent
								wrap="break-words"
							>
								{{ group.title }}
							</TextLg>
							<TextSm v-if="group.note" class="disk-audit-log-event-card__detail-note">{{ group.note }}</TextSm>
							<ul v-if="group.items" class="disk-audit-log-event-card__change-list">
								<li
									v-for="item in group.items"
									:key="item.id"
									class="disk-audit-log-event-card__change-item"
								>
									<BIcon :name="item.icon" :size="20" :color="item.color" aria-hidden="true"/>
									<TextMd>{{ item.text }}</TextMd>
								</li>
							</ul>
							<dl v-if="group.rows.length > 0" class="disk-audit-log-event-card__rows">
								<div
									v-for="row in group.rows"
									:key="row.id"
									class="disk-audit-log-event-card__row"
								>
									<TextSm tag="dt" class="disk-audit-log-event-card__row-label">{{ row.label }}</TextSm>
									<dd class="disk-audit-log-event-card__row-value">
										<AuditCardRowValue :row="row"/>
									</dd>
								</div>
							</dl>
						</div>
						<div v-if="section.meta" class="disk-audit-log-event-card__meta">
							<UiButton
								:dataset="{ testid: 'disk-audit-log-event-card-copy-id' }"
								:text="section.meta"
								:left-icon="Outline.COPY"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.PLAIN_NO_ACCENT"
								no-caps
								@click="handleCopyId"
							/>
						</div>
						<div v-if="section.path.length > 0" class="disk-audit-log-event-card__path">
							<div class="disk-audit-log-event-card__path-header">
								<HeadlineXs :id="'disk-audit-log-event-card-path-title-' + card.id" tag="h3">
									{{ loc('DISK_AUDIT_LOG_CARD_FIELD_PATH') }}
								</HeadlineXs>
								<div class="disk-audit-log-event-card__path-copy">
									<UiButton
										:dataset="{ testid: 'disk-audit-log-event-card-copy-path' }"
										:text="loc('DISK_AUDIT_LOG_CARD_COPY_PATH')"
										:left-icon="Outline.COPY"
										:size="ButtonSize.SMALL"
										:style="AirButtonStyle.PLAIN_NO_ACCENT"
										@click="handleCopyPath(section.path)"
									/>
								</div>
							</div>
							<ol
								class="disk-audit-log-event-card__path-tree"
								:aria-labelledby="'disk-audit-log-event-card-path-title-' + card.id"
							>
								<li
									v-for="(segment, segmentIndex) in section.path"
									:key="segmentIndex"
									class="disk-audit-log-event-card__path-level"
									:style="{ '--disk-audit-log-path-level': segmentIndex }"
								>
									<BIcon
										v-if="segmentIndex === section.path.length - 1 && serviceTargetIcon"
										class="disk-audit-log-event-card__path-icon"
										:name="serviceTargetIcon"
										:size="PATH_ICON_SIZE"
										color="var(--ui-color-design-plain-content-icon)"
										aria-hidden="true"
									/>
									<span
										v-else
										class="disk-audit-log-event-card__path-icon ui-icon-set"
										:class="segmentIndex === section.path.length - 1 ? objectIconClass : FOLDER_ICON_CLASS"
										aria-hidden="true"
									></span>
									<TextSm class="disk-audit-log-event-card__path-name" wrap="break-words">{{ segment }}</TextSm>
								</li>
							</ol>
						</div>
						<dl v-if="section.rows.length > 0" class="disk-audit-log-event-card__rows">
							<div
								v-for="row in section.rows"
								:key="row.id"
								class="disk-audit-log-event-card__row"
								:class="{ '--separated': row.separated }"
							>
								<TextSm tag="dt" class="disk-audit-log-event-card__row-label">{{ row.label }}</TextSm>
								<dd class="disk-audit-log-event-card__row-value">
									<AuditCardRowValue :row="row"/>
								</dd>
							</div>
						</dl>
					</section>
				</div>
			</template>
			<div v-else class="disk-audit-log-event-card__state">
				<UiIllustration
					class="disk-audit-log-event-card__state-illustration"
					:name="stateIllustration"
					:size="112"
				/>
				<HeadlineMd align="center">{{ stateTitle }}</HeadlineMd>
				<TextMd class="disk-audit-log-event-card__state-description" align="center">
					{{ stateDescription }}
				</TextMd>
				<div v-if="state === 'temporary_error'" class="disk-audit-log-event-card__state-action">
					<UiButton
						:dataset="{ testid: 'disk-audit-log-event-card-retry' }"
						:text="loc('DISK_AUDIT_LOG_CARD_RETRY')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED"
						@click="handleRetry"
					/>
				</div>
			</div>
		</div>
	`,
});

export class AuditEventCardView
{
	#container: HTMLElement;
	#vueApplication: VueApplication | null = null;
	#disposed: boolean = false;

	constructor()
	{
		this.#container = document.createElement('div');
		this.#container.className = 'disk-audit-log-event-card-view';
		this.showLoading();
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	focus(): void
	{
		this.#container.querySelector<HTMLElement>('[data-testid="disk-audit-log-event-card"]')?.focus();
	}

	showLoading(): void
	{
		this.#render(null, (): void => {});
	}

	showResult(result: AuditEventCardResult, onRetry: () => void): void
	{
		this.#render(result, onRetry);
	}

	dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#vueApplication?.unmount();
		this.#vueApplication = null;
		Dom.clean(this.#container);
	}

	#render(result: AuditEventCardResult | null, onRetry: () => void): void
	{
		if (this.#disposed)
		{
			return;
		}

		// Remounting drops the focused node, so the focus the card held goes to the new root.
		const hadFocus = this.#container.contains(this.#container.ownerDocument.activeElement);
		this.#vueApplication?.unmount();
		Dom.clean(this.#container);
		this.#vueApplication = BitrixVue.createApp(AuditEventCardComponent, {
			result,
			onRetry,
		});
		this.#vueApplication.mixin(locMixin);
		this.#vueApplication.mount(this.#container);
		if (hadFocus)
		{
			this.focus();
		}
	}
}
