import { Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { type TemplateItemDto, type TemplateListDto } from '../infrastructure/service/types';

export type TemplateItem = TemplateItemDto;

function toItem(dto: TemplateItemDto): TemplateItem
{
	return {
		id: Number(dto.id),
		title: String(dto.title ?? ''),
		emoji: Type.isStringFilled(dto.emoji) ? dto.emoji : null,
		description: String(dto.description ?? ''),
		excerpt: String(dto.excerpt ?? ''),
		imageUrls: Type.isPlainObject(dto.imageUrls) ? dto.imageUrls : {},
		sourceTitle: String(dto.sourceTitle ?? ''),
		updatedAt: String(dto.updatedAt ?? ''),
		authorId: Number(dto.authorId ?? 0),
		authorName: String(dto.authorName ?? ''),
		authorPhotoUrl: Type.isStringFilled(dto.authorPhotoUrl) ? dto.authorPhotoUrl : null,
		authorColor: String(dto.authorColor ?? ''),
		isPublic: dto.isPublic === true,
		canManage: dto.canManage === true,
	};
}

/**
 * The templates of a tab in the order the server gave them (the latest change first): a live update of
 * one template must not shuffle the list under the pointer.
 */
export function toTemplateItems(dto: TemplateListDto | null): TemplateItem[]
{
	return (Type.isArray(dto?.templates) ? dto.templates : []).map(toItem);
}

export function filterTemplates(items: TemplateItem[], query: string): TemplateItem[]
{
	const needle = String(query ?? '').trim().toLocaleLowerCase();
	if (needle === '')
	{
		return items;
	}

	return items.filter((item: TemplateItem): boolean => item.title.toLocaleLowerCase().includes(needle)
		|| item.description.toLocaleLowerCase().includes(needle));
}

function formatOf(code: string): string
{
	return DateTimeFormat.getFormat(code) ?? '';
}

/**
 * The day of the last change, short enough for a narrow card: the time for today, the day and the month
 * within the year, with the year before that. The formats are the portal's own, so the order of the parts
 * and the names of the months follow its language.
 */
export function shortDate(value: string, now: Date = new Date()): string
{
	const ms = value === '' ? Number.NaN : Date.parse(value);
	if (Number.isNaN(ms))
	{
		return '';
	}

	const date = new Date(ms);
	let format = formatOf('MEDIUM_DATE_FORMAT');
	if (date.toDateString() === now.toDateString())
	{
		format = formatOf('SHORT_TIME_FORMAT');
	}
	else if (date.getFullYear() === now.getFullYear())
	{
		format = formatOf('DAY_SHORT_MONTH_FORMAT');
	}

	return format === '' ? '' : DateTimeFormat.format(format, date);
}
