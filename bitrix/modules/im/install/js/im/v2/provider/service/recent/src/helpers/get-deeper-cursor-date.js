// Dates in atom format sort lexically, so the smaller one is the deeper one.
export function getDeeperCursorDate(first: ?string, second: ?string): ?string
{
	if (!first)
	{
		return second;
	}

	if (!second)
	{
		return first;
	}

	return first < second ? first : second;
}
