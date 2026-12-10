// Counted in Unicode code points to hold the same unit as the `mb_strlen()` of API-01: UTF-16
// `string.length` counts an emoji as two, so a two-emoji query would pass a client threshold the server
// refuses.
export function getQueryLength(query: string): number
{
	return [...query].length;
}
