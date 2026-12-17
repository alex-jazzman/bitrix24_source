export type NumericSubtitle = {
	prefix: string;
	suffix: string;
	token: string;
	separator: string;
	target: number;
};

export function parseNumericSubtitle(text: string): NumericSubtitle | null
{
	const runs = [...text.matchAll(/[0-9]+/g)];
	if (runs.length === 0 || /\p{Decimal_Number}/u.test(text.replaceAll(/[0-9]/g, '')))
	{
		return null;
	}

	const first = runs[0];
	const last = runs[runs.length - 1];
	const start = first.index!;
	const end = last.index! + last[0].length;
	const token = text.slice(start, end);
	const grouped = token.match(/^([0-9]{1,3})([ \u00A0\u202F])[0-9]{3}(?:\2[0-9]{3})*$/);
	if (runs.length > 1 && !grouped)
	{
		return null;
	}

	const prefix = text.slice(0, start);
	const suffix = text.slice(end);
	if (/[\p{L}\p{N}_+\-−.,/]$/u.test(prefix) || /^[\p{L}\p{N}_.,/%]/u.test(suffix))
	{
		return null;
	}

	const digits = token.replaceAll(/[ \u00A0\u202F]/g, '');
	const target = Number(digits);
	if ((digits.startsWith('0') && digits !== '0') || !Number.isSafeInteger(target))
	{
		return null;
	}

	return { prefix, suffix, token, separator: grouped?.[2] ?? '', target };
}

export function renderMetricSubtitle(element: HTMLElement, text: string): void
{
	const numeric = parseNumericSubtitle(text);
	if (!numeric)
	{
		element.textContent = text;

		return;
	}

	const number = document.createElement('span');
	number.className = 'intranet-annual-summary-v1__label-number';
	number.textContent = numeric.token;
	const parts: HTMLElement[] = [];
	for (const textPart of [numeric.prefix, numeric.suffix])
	{
		if (textPart !== '')
		{
			const unit = document.createElement('span');
			unit.className = 'intranet-annual-summary-v1__label-text';
			unit.textContent = textPart;
			parts.push(unit);
		}
	}
	parts.splice(numeric.prefix === '' ? 0 : 1, 0, number);
	element.replaceChildren(...parts);
}
