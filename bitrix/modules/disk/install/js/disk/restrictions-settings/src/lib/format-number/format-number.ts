import { Extension, Loc, Type } from 'main.core';

const EXTENSION_NAME = 'disk.restrictions-settings';
const THOUSANDS_SEPARATOR_SETTING = 'numberThousandsSeparator';

/**
 * Writes a whole number with its thousands grouped by the culture of the portal - the mark the
 * server groups the numbers of its own messages by. A page the culture did not reach groups them
 * the way the language of the interface does.
 */
export function formatInteger(value: number): string
{
	const separator = Extension.getSettings(EXTENSION_NAME).get(THOUSANDS_SEPARATOR_SETTING, null);
	if (Type.isString(separator))
	{
		return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
			.formatToParts(value)
			.map((part: Intl.NumberFormatPart): string => (part.type === 'group' ? separator : part.value))
			.join('');
	}

	return formatByLanguage(value);
}

function formatByLanguage(value: number): string
{
	const language = Loc.getMessage('LANGUAGE_ID');
	const locale = language === 'kz' ? 'kk-KZ' : language;
	try
	{
		return new Intl.NumberFormat(Type.isStringFilled(locale) ? locale : undefined).format(value);
	}
	catch
	{
		return new Intl.NumberFormat().format(value);
	}
}
