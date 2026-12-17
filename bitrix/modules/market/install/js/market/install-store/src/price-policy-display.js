export const PricePolicyDisplay = Object.freeze({
	FREE: 'FREE',
	SUBSCRIPTION: 'SUBSCRIPTION',
});

export function getPricePolicyDisplay(app, legacySubscription)
{
	if (!app)
	{
		return '';
	}

	if (Object.prototype.hasOwnProperty.call(app, 'PRICE_POLICY_DISPLAY'))
	{
		return app.PRICE_POLICY_DISPLAY === PricePolicyDisplay.FREE ? PricePolicyDisplay.FREE : '';
	}

	return legacySubscription() ? PricePolicyDisplay.SUBSCRIPTION : PricePolicyDisplay.FREE;
}

export function isSubscriptionPricePolicy(display)
{
	return display === PricePolicyDisplay.SUBSCRIPTION;
}

export function isFreePricePolicy(display)
{
	return display === PricePolicyDisplay.FREE;
}
