export default function isCategoryLimitReached(restriction, categoriesCount)
{
	if (!restriction.isRestricted('dealCategory'))
	{
		return false;
	}

	const restrictionData = restriction.getData('dealCategory');
	if (!restrictionData)
	{
		return false;
	}

	return restrictionData.quantityLimit <= categoriesCount;
}
