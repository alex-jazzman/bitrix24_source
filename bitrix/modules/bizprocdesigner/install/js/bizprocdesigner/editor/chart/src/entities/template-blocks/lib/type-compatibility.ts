import { Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';

export function isCompatible(target, source)
{
	const flags = new Set([true, false, 1, 0, '1', '0', 'Y', 'N']);
	const valid = (value) => Type.isUndefined(value) || flags.has(value);
	const multiple = (value) => value === true || value === 1 || value === '1' || value === 'Y';

	if (!valid(target.Multiple) || !valid(source.Multiple))
	{
		return false;
	}

	if (target.Type !== source.Type || multiple(target.Multiple) !== multiple(source.Multiple))
	{
		return false;
	}

	if (target.Type === 'select')
	{
		const hasOptions = (options) => Type.isPlainObject(options) || Array.isArray(options);
		if (!hasOptions(target.Options) || !hasOptions(source.Options)
			|| !Object.keys(source.Options).every((key) => Object.hasOwn(target.Options, key)))
		{
			return false;
		}
	}
	else if (!equalDescriptorValue(target.Options ?? null, source.Options ?? null))
	{
		return false;
	}

	if (target.Type === 'document')
	{
		const targetType = documentTypeOf(target);
		const sourceType = documentTypeOf(source);

		// The engine compares document types part by part, see CBPHelper::isEqualDocument().
		return targetType !== null && sourceType !== null
			&& targetType.every((part, index) => String(part) === String(sourceType[index]));
	}

	return DOCUMENT_TYPE_KEYS.every((key) => equalDescriptorValue(target[key] ?? null, source[key] ?? null));
}

const DOCUMENT_TYPE_KEYS = ['Subtype', 'SubType', 'DocumentType'];

// A document descriptor holds its document type in Default, as the return properties of the engine do.
// The `in` check makes a reactive descriptor track the key: Object.hasOwn alone is not tracked.
export function hasDefaultValue(descriptor)
{
	return ('ValueDefault' in descriptor && Object.hasOwn(descriptor, 'ValueDefault'))
		|| ('Default' in descriptor && Object.hasOwn(descriptor, 'Default') && descriptor.Type !== 'document');
}

export function isRequiredInput(value)
{
	return Boolean(value) && value !== '0' && value !== 'false' && String(value).toUpperCase() !== 'N'
		&& !(Array.isArray(value) && value.length === 0)
	;
}

function documentTypeOf(descriptor)
{
	const key = DOCUMENT_TYPE_KEYS.find((name) => !Type.isNil(descriptor[name]));
	const documentType = key ? descriptor[key] : descriptor.Default;

	return Array.isArray(documentType) && documentType.length === 3 ? documentType : null;
}

function equalDescriptorValue(target, source)
{
	if (target === source)
	{
		return true;
	}

	const isArray = (value) => Type.isPlainObject(value) || Array.isArray(value);
	if (!isArray(target) || !isArray(source))
	{
		return false;
	}

	const targetEntries = Object.entries(target);
	const sourceEntries = Object.entries(source);

	return targetEntries.length === sourceEntries.length && targetEntries.every(([key, value], index) => {
		return key === sourceEntries[index][0] && equalDescriptorValue(value, sourceEntries[index][1]);
	});
}

export function isValidInputValue(input, value)
{
	if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0))
	{
		return false;
	}

	if (Type.isString(value) && (/^\s*{=\s*\w+\s*:\s*[\w.]+(?:\s*>[^}]+)?\s*}\s*$/i.test(value)
		|| /^\s*(?:=.+|{{=.+}})\s*$/s.test(value)))
	{
		return true;
	}

	const multiple = [true, 1, '1', 'Y'].includes(input.Multiple);
	if (Array.isArray(value))
	{
		return (multiple || value.length === 1)
			&& value.every((item) => isValidInputValue({ ...input, Multiple: false }, item));
	}

	if (multiple)
	{
		return false;
	}

	switch (input.Type)
	{
		case 'bool':
			return Type.isBoolean(value)
				|| (Type.isString(value) && ['y', 'n', 'yes', 'no', 'true', 'false', '1', '0']
					.includes(value.toLowerCase()));
		case 'int':
			return (Type.isNumber(value) && Number.isInteger(value))
				|| (Type.isString(value) && /^-?\d+$/.test(value));
		case 'double':
			return (Type.isNumber(value) && Number.isFinite(value))
				|| (Type.isString(value) && isValidDecimal(value));
		case 'select':
			return (Type.isString(value) || Type.isNumber(value)) && Object.hasOwn(input.Options ?? {}, value);
		case 'string':
		case 'text':
			return Type.isString(value);
		case 'date':
		case 'datetime':
			return Type.isString(value) && isValidDateValue(value, input.Type);
		default:
			return false;
	}
}

function isValidDecimal(value)
{
	const normalized = value.replaceAll(' ', '').replaceAll(',', '.').trim();

	return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)
		&& Number.isFinite(Number(normalized));
}

function isValidDateValue(value, type)
{
	const serialized = /(.+)\s\[([\d-]+)]/i.exec(value);
	const dateValue = serialized ? serialized[1] : value;
	const formats = [Loc.getMessage(type === 'date' ? 'FORMAT_DATE' : 'FORMAT_DATETIME')];
	if (type === 'datetime')
	{
		formats.push(Loc.getMessage('FORMAT_DATE'));
		const datetimeFormat = Loc.getMessage('FORMAT_DATETIME');
		if (Type.isStringFilled(datetimeFormat))
		{
			formats.push(datetimeFormat.replace(':SS', ''));
		}
	}

	for (const format of formats)
	{
		if (Type.isStringFilled(format) && matchesDateFormat(dateValue, format, Boolean(serialized), type === 'date'))
		{
			return true;
		}
	}

	if (!serialized)
	{
		return false;
	}

	return /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}[+-]\d{4})?$/.test(dateValue);
}

function matchesDateFormat(value, format, serialized, allowTrailing)
{
	const fields = [];
	const tokens = /YYYY|MMMM|MM|MI|M|DD|HH|H|GG|G|SS|TT|T|./g;
	const pattern = [...format.matchAll(tokens)].map(([token]) => {
		if (/^(YYYY|MM|DD|HH|H|GG|G|MI|SS)$/.test(token))
		{
			fields.push(token);

			return token === 'YYYY' ? '(\\d{4})' : '(\\d{1,2})';
		}

		if (['M', 'MMMM', 'T', 'TT'].includes(token))
		{
			fields.push(token);

			return token === 'T' || token === 'TT' ? '(am|pm|AM|PM)' : '(\\p{L}+)';
		}

		return token.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');
	}).join('');
	const suffix = allowTrailing ? '(?:\\s+.*)?' : '';
	const match = new RegExp(`^${pattern}${suffix}$`, 'u').exec(value);
	if (!match)
	{
		return false;
	}
	const parts = Object.fromEntries(fields.map((field, index) => [field, match[index + 1]]));

	return isValidDateParts(parts, serialized);
}

function isValidDateParts(parts, serialized)
{
	if (serialized)
	{
		return true;
	}

	const month = Number(parts.MM ?? DateTimeFormat.getMonthIndex(parts.M ?? parts.MMMM ?? ''));
	const day = Number(parts.DD);
	const year = Number(parts.YYYY);
	if (!year || !month || !day)
	{
		return false;
	}

	const days = new Date(year, month, 0).getDate();
	let hours = Number(parts.HH ?? parts.H ?? parts.GG ?? parts.G ?? 0);
	if (parts.T || parts.TT)
	{
		hours = (hours % 12) + ((parts.T ?? parts.TT).toLowerCase() === 'pm' ? 12 : 0);
	}

	return month <= 12 && day <= days && hours <= 24
		&& Number(parts.MI ?? 0) <= 59 && Number(parts.SS ?? 0) <= 59;
}
