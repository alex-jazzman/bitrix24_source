<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Config\Feature;

use Bitrix\Main\Config\Feature\AbstractFlag;

/**
 * Switch for the article templates. On by default; off, the template entry points are hidden and the
 * template controller refuses; templates already saved are kept and come back when it is on again.
 */
final class Templates extends AbstractFlag
{
	public function enabledByDefault(): bool
	{
		return true;
	}
}
