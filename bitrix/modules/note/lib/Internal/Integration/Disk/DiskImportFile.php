<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk;

/**
 * A Disk file the user may download, as the import needs it: the bytes by their `b_file` id and the name as
 * Disk shows it. The size is not here: the `b_file` record of those bytes is the one to trust.
 */
final class DiskImportFile
{
	public function __construct(
		public readonly int $fileId,
		public readonly string $name,
	)
	{
	}
}
