import { Loc, Text, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';

/**
 * A literal that carries the zone of its author: `<date> [<offset>]`, the offset of the zone from the one of
 * the server in seconds - the form Bitrix\Bizproc\BaseType\Value\DateTime reads and writes.
 */
const WITH_OFFSET = /^(.+)\s\[(-?\d+)]$/;

const isExpression = (text: string): boolean => text.startsWith('=') || text.includes('{=');

const formatDateTime = (date: Date): string => {
	// The dates here keep the wall-clock time in their UTC fields.
	return DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), date, null, true);
};

/** Offset of the zone of the current user from the one of the server, in seconds (CTimeZone::GetOffset()). */
export const getUserOffset = (): number => Text.toInteger(Loc.getMessage('USER_TZ_OFFSET'));

/**
 * The end date as the rule keeps it. A date typed by the user is the wall-clock time of their zone, so it
 * gets their offset: whoever saves the rule later, it stands for the same moment. An expression, a text that
 * carries an offset already and a text that is no date go as typed - the save checks them. Nothing typed is no date.
 */
export const toStoredEndAt = (value: string): string | null => {
	const text = value.trim();
	if (text === '')
	{
		return null;
	}

	if (isExpression(text) || WITH_OFFSET.test(text) || DateTimeFormat.parse(text) === null)
	{
		return text;
	}

	return `${text} [${getUserOffset()}]`;
};

/** A date picked in the calendar: its wall-clock time in the zone of the user who picked it. */
export const toStoredPickedEndAt = (date: Date): string => `${formatDateTime(date)} [${getUserOffset()}]`;

/**
 * The end date as the current user reads it: a literal with the offset of its author is shown at the time
 * of the zone of the viewer. A literal without an offset (an old rule, a value of the AI agent) and an
 * expression are shown as they are.
 */
export const toDisplayedEndAt = (endAt: ?string): string => {
	if (Type.isNil(endAt))
	{
		return '';
	}

	const value = String(endAt);
	const match = value.match(WITH_OFFSET);
	if (!match)
	{
		return value;
	}

	const [, literal, authorOffset] = match;
	const shift = getUserOffset() - Number(authorOffset);
	if (shift === 0)
	{
		return literal;
	}

	const date = DateTimeFormat.parse(literal, true);

	return date === null ? value : formatDateTime(new Date(date.getTime() + shift * 1000));
};
