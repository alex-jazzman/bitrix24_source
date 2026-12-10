/**
 * Splits a list into consecutive chunks of at most `size` elements, keeping order.
 * The batched queue endpoints cap a request (server ceiling 500 rows), so the callers
 * slice their volleys client-side: ownership at 200 rows, the commit flush at 25.
 */
export function chunkList<T>(list: T[], size: number): T[][]
{
	if (size < 1)
	{
		return [list];
	}

	const chunks: T[][] = [];
	for (let offset = 0; offset < list.length; offset += size)
	{
		chunks.push(list.slice(offset, offset + size));
	}

	return chunks;
}
