import { Loc, Type } from 'main.core';

export function formatTemplateBlockCount(value)
{
	const lang = Type.isFunction(Loc.getCurrentLang) ? Loc.getCurrentLang() : Loc.getMessage('LANGUAGE_ID');
	const locale = ['ru', 'en', 'de', 'kz'].includes(lang) ? (lang === 'kz' ? 'kk-KZ' : lang) : undefined;

	return new Intl.NumberFormat(locale, { useGrouping: value >= 10000 }).format(value);
}

export function templateBlockCountMessage(
	getMessage,
	key,
	count,
)
{
	return getMessage(`${key}_PLURAL_${Loc.getPluralForm(count)}`, { '#COUNT#': formatTemplateBlockCount(count) });
}
