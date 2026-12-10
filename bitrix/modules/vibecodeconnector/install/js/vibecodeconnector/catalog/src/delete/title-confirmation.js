export function normalizeTitle(value: string): string
{
	return String(value ?? '').replaceAll(/\s+/g, ' ').trim();
}

export function isTitleConfirmed(value: string, reference: string): boolean
{
	const typed = normalizeTitle(value);
	if (typed === '')
	{
		return false;
	}

	return typed === normalizeTitle(reference);
}
