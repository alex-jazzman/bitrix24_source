import { Type } from 'main.core';

export function normalizeRoleText(text = '')
{
	return text.replaceAll('\r\n', '\n');
}

export function countRoleText(text = '')
{
	return [...normalizeRoleText(text)].length;
}

export function formatRoleTextLimit(limit, numberFormat = null)
{
	if (
		Type.isPlainObject(numberFormat)
		&& Type.isString(numberFormat.decimalSeparator)
		&& Type.isString(numberFormat.thousandsSeparator)
	)
	{
		return BX.util.number_format(limit, 0, numberFormat.decimalSeparator, numberFormat.thousandsSeparator);
	}

	return BX.util.number_format(limit, 0);
}
