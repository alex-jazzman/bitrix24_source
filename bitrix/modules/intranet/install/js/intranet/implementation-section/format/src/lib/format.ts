function getLocale(): string | undefined
{
	const language = document.documentElement.lang;
	const locales: Record<string, string> = {
		br: 'pt-BR',
		kz: 'kk',
		la: 'es',
		sc: 'zh-CN',
		tc: 'zh-TW',
		ua: 'uk',
		vn: 'vi',
	};

	return locales[language] ?? (language || undefined);
}

export function formatCount(value: number): string
{
	return new Intl.NumberFormat(getLocale()).format(value);
}

export function formatPercent(value: number): string
{
	return new Intl.NumberFormat(getLocale(), {
		style: 'unit',
		unit: 'percent',
		maximumFractionDigits: 20,
	}).format(value);
}
