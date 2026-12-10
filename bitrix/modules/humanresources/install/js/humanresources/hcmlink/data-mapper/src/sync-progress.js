/**
 * The excluded take no part in the matching, so they leave the denominator: kept there, they would
 * make 100% unreachable for every company that excluded anybody. Nobody left to match reads as done,
 * which also keeps the empty set away from a division by zero.
 */
export function calcMappedPercent(
	countMappedPersons: number,
	countUnmappedPersons: number,
	excludedCount: number = 0,
): number
{
	const countToMap = countMappedPersons + countUnmappedPersons - excludedCount;
	if (countToMap <= 0)
	{
		return 100;
	}

	return Math.min(100, Math.round(countMappedPersons / countToMap * 100));
}
