<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Config;

use Bitrix\Main\Config\Option;

/**
 * Reads an option the way the database holds it now: the options of a module are loaded once per process,
 * so a value another process wrote meanwhile is not seen by a plain Option::get.
 */
final class FreshOption extends Option
{
	public static function read(string $moduleId, string $name, string $default = ''): string
	{
		static::clearCache($moduleId);

		return (string)static::get($moduleId, $name, $default);
	}
}
