<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import;

use Bitrix\Main\ModuleManager;

class WikiImportAvailability
{
	public function isEnabled(): bool
	{
		return ModuleManager::isModuleInstalled('wiki');
	}
}
