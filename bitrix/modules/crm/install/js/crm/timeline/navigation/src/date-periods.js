import
{
	Loc,
}
	from 'main.core';
import
{
	DateTimeFormat,
}
	from 'main.date';
import
{
	DatePeriod,
}
	from './const';
export function getDatePresets()
{
	return [
		{
			code: DatePeriod.Last7Days,
			label: Loc.getMessage('CRM_TIMELINE_NAV_PERIOD_LAST_7_DAYS'),
		}];
}

export function createdPatch(period, from = null, to = null)
{
	if (period === DatePeriod.Last7Days)
	{
		return {
			CREATED_datesel: DatePeriod.Last7Days,
			CREATED_from: '',
			CREATED_to: '',
		};
	}

	return {
		CREATED_datesel: from || to ? 'RANGE' : '',
		CREATED_from: from ?? '',
		CREATED_to: to ?? '',
	};
}

export function getDateTitle(fields, dateSelection = fields.CREATED_datesel)
{
	if (dateSelection !== 'RANGE')
	{
		return Loc.getMessage('CRM_TIMELINE_NAV_PERIOD_LAST_7_DAYS');
	}

	const dates = [fields.CREATED_from, fields.CREATED_to]
		.filter(Boolean)
		.map((value) => formatDate(value));

	return dates.length > 0
		? dates.join(' — ')
		: Loc.getMessage('CRM_TIMELINE_NAV_PERIOD_LAST_7_DAYS');
}

export function getDateInputValue(value)
{
	if (!value)
	{
		return '';
	}

	if (/^\d{4}-\d{2}-\d{2}/.test(value))
	{
		return value.slice(0, 10);
	}
	const date = DateTimeFormat.parse(value);
	if (!date)
	{
		return '';
	}

	return [
		date.getFullYear(),
		String(date.getMonth() + 1).padStart(2, '0'),
		String(date.getDate()).padStart(2, '0'),
	].join('-');
}

function formatDate(value)
{
	const isIso = /^\d{4}-\d{2}-\d{2}/.test(value);
	const date = DateTimeFormat.parse(
		value,
		false,
		isIso ? 'YYYY-MM-DD' : undefined,
		isIso ? 'YYYY-MM-DD HH:MI:SS' : undefined,
	);

	return date
		? DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATE'), date)
		: value;
}
