<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Market;

interface MarketGatewayInterface
{
	public function isMarketplaceAvailable(): bool;

	public function canInstallApplications(): bool;

	/**
	 * Local path of the migrator application card, or an empty string when there is no Marketplace.
	 */
	public function getMigratorUrl(): string;
}
