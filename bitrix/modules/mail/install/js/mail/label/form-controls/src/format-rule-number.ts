import { Loc } from 'main.core';

export function formatRuleNumber(value: number): string
{
	const languageId = Loc.getMessage('LANGUAGE_ID');
	if (!languageId)
	{
		return String(value);
	}

	const locale = { kz: 'kk', ua: 'uk' }[languageId] ?? languageId;

	try
	{
		return new Intl.NumberFormat(locale).format(value);
	}
	catch (error)
	{
		if (error instanceof RangeError)
		{
			return String(value);
		}

		throw error;
	}
}
