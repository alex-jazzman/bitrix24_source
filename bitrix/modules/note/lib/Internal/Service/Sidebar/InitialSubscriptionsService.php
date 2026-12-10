<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Note\Internal\Service\Subscription\SubscriptionListService;
use Bitrix\Note\Public\Provider\SubscriptionProvider;

/**
 * Subscriptions count for the first frame of the sidebar; zero also means the notifications mode is not offered.
 * Returns null instead of throwing so a failure never breaks the page.
 */
class InitialSubscriptionsService
{
	public function __construct(
		private readonly SubscriptionProvider $provider = new SubscriptionProvider(),
	) {}

	public function resolve(int $cap = SubscriptionListService::COUNT_CAP): ?int
	{
		$userId = (int)CurrentUser::get()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		try
		{
			return $this->provider->countSubscriptions($userId, $cap);
		}
		catch (\Throwable)
		{
			return null;
		}
	}
}
