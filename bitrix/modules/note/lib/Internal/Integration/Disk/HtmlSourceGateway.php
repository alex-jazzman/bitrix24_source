<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk;

use Bitrix\Disk\File;
use Bitrix\Main\Loader;

/**
 * The Disk file an interactive block is taken from: what it is and its bytes, never a write to it.
 *
 * Not final: tests of the import replace it, a Disk file of the chat cannot be made without a portal.
 */
class HtmlSourceGateway
{
	/**
	 * The file, when it is there and the user may read it.
	 *
	 * @return array{name: string, size: int, bFileId: int}|null
	 */
	public function load(int $userId, int $diskFileId): ?array
	{
		if ($userId <= 0 || $diskFileId <= 0 || !Loader::includeModule('disk'))
		{
			return null;
		}

		$file = File::loadById($diskFileId, ['STORAGE']);
		$storage = $file?->getStorage();
		if ($storage === null || !$file->canRead($storage->getSecurityContext($userId)))
		{
			return null;
		}

		$bFileId = (int)$file->getFileId();
		if ($bFileId <= 0)
		{
			return null;
		}

		return [
			'name' => (string)$file->getName(),
			'size' => (int)$file->getSize(),
			'bFileId' => $bFileId,
		];
	}

	/**
	 * No more than $limit bytes of the file; null when it cannot be read. A file kept in a cloud is
	 * fetched to a temporary copy first.
	 */
	public function read(int $bFileId, int $limit): ?string
	{
		if ($bFileId <= 0 || $limit <= 0)
		{
			return null;
		}

		$fileArray = \CFile::MakeFileArray($bFileId);
		$path = is_array($fileArray) ? (string)($fileArray['tmp_name'] ?? '') : '';
		if ($path === '' || !is_file($path))
		{
			return null;
		}

		$content = file_get_contents($path, false, null, 0, $limit);

		return $content === false ? null : $content;
	}
}
