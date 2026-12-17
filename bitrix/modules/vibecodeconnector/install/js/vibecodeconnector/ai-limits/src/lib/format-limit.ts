import { Loc } from 'main.core';
import { type LimitsView } from '../const/types';

const locales: Record<string, string> = {
	br: 'pt-BR', kz: 'kk', la: 'es', sc: 'zh-CN', tc: 'zh-TW', ua: 'uk', vn: 'vi',
};

function interfaceLocale(): string | undefined
{
	const language = Loc.getMessage('LANGUAGE_ID');

	return language ? locales[language] ?? language : undefined;
}

export function formatPersonalWindowName(window: LimitsView['windows'][number]): string
{
	return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_PERSONAL_WINDOW_${window.id.toUpperCase()}`)
		|| window.name || window.id;
}

export function formatUsedPercent(value: number | null): string
{
	return value === null ? '' : new Intl.NumberFormat(interfaceLocale(), {
		style: 'percent', maximumSignificantDigits: 15,
	}).format(value / 100);
}

export function formatUsedPercentParts(value: number): Intl.NumberFormatPart[]
{
	return new Intl.NumberFormat(interfaceLocale(), {
		style: 'percent', maximumSignificantDigits: 15,
	}).formatToParts(value / 100);
}

export function formatRemainingPercent(usedPercent: number): string
{
	return new Intl.NumberFormat(interfaceLocale(), { style: 'percent', maximumFractionDigits: 2 })
		.format(Math.max(0, 100 - usedPercent) / 100);
}

export function formatMultiplier(value: number): string
{
	return '×' + new Intl.NumberFormat(interfaceLocale(), { maximumSignificantDigits: 21 }).format(value);
}

export function formatVibeAmount(amount: string): string
{
	// Billing amounts retain all decimal places supplied by the platform, including trailing zeroes.
	const [integer, fraction] = amount.split('.');
	const locale = interfaceLocale();
	const formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: fraction ? 1 : 0 });
	const digits = new Intl.NumberFormat(locale);
	const parts = formatter.formatToParts(BigInt(integer));
	const value = parts.map((part) => part.type === 'fraction'
		? fraction.replace(/\d/g, (digit) => digits.format(Number(digit)))
		: part.value).join('');

	return value + '\u00A0Ꝟ';
}
