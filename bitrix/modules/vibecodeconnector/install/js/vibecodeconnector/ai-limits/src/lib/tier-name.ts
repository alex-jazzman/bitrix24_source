export function formatTierName(tier: unknown): string | null
{
	if (typeof tier !== 'string' || tier.trim() === '')
	{
		return null;
	}

	const name = tier.trim();

	return /^[A-Z]+$/.test(name) ? name.charAt(0) + name.slice(1).toLowerCase() : name;
}
