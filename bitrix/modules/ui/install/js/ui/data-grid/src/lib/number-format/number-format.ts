/** A count as the culture of the page writes it, its digits grouped: 12 345 rows, not 12345. */
export function formatCount(count: number, locale?: string): string
{
	try
	{
		return new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined)).format(count);
	}
	catch
	{
		// An unknown locale keeps the digits as they are.
		return String(count);
	}
}
