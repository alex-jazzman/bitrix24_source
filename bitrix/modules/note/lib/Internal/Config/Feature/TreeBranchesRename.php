<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Config\Feature;

use Bitrix\Main\Config\Feature\AbstractFlag;

/**
 * Kill switch for the remembered tree branches and the in-place rename. Default on.
 */
final class TreeBranchesRename extends AbstractFlag
{
	public function enabledByDefault(): bool
	{
		return true;
	}
}
