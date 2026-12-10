<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Config\Feature;

use Bitrix\Main\Config\Feature\AbstractFlag;

/**
 * Opens the knowledge base on every cloud tariff. Default off; read it ONLY through
 * LicenseService::isModuleAvailable(), which every entry point and the collabs of socialnetwork share.
 * Enable it for the whole portal: the check ignores per-user rules, since public links and
 * business processes ask without a user. Turning it off restores the tariff check (rollback).
 */
final class AnyTariffFlag extends AbstractFlag
{
	public function enabledByDefault(): bool
	{
		return false;
	}
}
