export function generateCellId(resourceId: number, fromTs: number, toTs: number): string
{
	return `${resourceId}-${fromTs}-${toTs}`;
}
