import { Loc } from 'main.core';

export function formatCount(count: number): string
{
	const languageId = (Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
	const locale = languageId === 'kz' ? 'kk-KZ' : languageId;

	return new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(count);
}
