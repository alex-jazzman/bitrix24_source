<?php

declare(strict_types=1);

use Bitrix\Bizproc\Public\Entity\Template\NodesInstaller;
use Bitrix\Main\Config\Option;

return new class extends NodesInstaller
{
	/**
	 * The second option belongs to biconnector, and its value is read as a plain option on purpose:
	 * Feature::isBitrixGptBiConstructorEnabled() reads exactly the same option, while referencing the
	 * class would fatal on a portal where the module is absent.
	 */
	public function shouldInstall(): bool
	{
		return
			Option::get('bizproc', 'bitrix_ai_bi_dashboard_available', 'N') === 'Y'
			&& Option::get('biconnector', 'bitrixgpt_bi_constructor', 'N') === 'Y'
		;
	}

	public function getModifiedTime(): int
	{
		return /*mtime*/1791280337/*mtime*/;
	}
};
