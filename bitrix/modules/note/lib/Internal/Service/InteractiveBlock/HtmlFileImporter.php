<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Integration\Disk\DiskMirrorGateway;
use Bitrix\Note\Internal\Integration\Disk\HtmlSourceGateway;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;

/**
 * Makes an HTML file the bot left in the chat a file of the article: checked, copied as a note upload and linked
 * to the document. The source on Disk is only read; the file the article had before stays where it is, its
 * versions still point at it.
 *
 * The check for outside addresses is for files of the bot only: a file of the user goes through the regular upload.
 *
 * One answer is taken once: the copy is marked with the article, the message and the version of the source, and a
 * repeated import of the same returns the copy already linked instead of a second one.
 */
class HtmlFileImporter
{
	public const FILE_NOT_FOUND = 'FILE_NOT_FOUND';
	public const SAVE_FAILED = 'SAVE_FAILED';

	/**
	 * Limit of a block, the style base included; the viewer of Disk may allow more.
	 */
	public const MAX_SIZE = 8 * 1024 * 1024;

	private const MODULE_ID = 'note';
	private const FILE_DIRECTORY = 'note/editor';
	private const TEMP_FILE_NAME = 'block.html';
	private const ORIGIN_PREFIX = 'note_ib_';
	public function __construct(
		private readonly HtmlSourceGateway $sourceGateway = new HtmlSourceGateway(),
		private readonly HtmlBlockValidator $validator = new HtmlBlockValidator(),
		private readonly DiskMirrorGateway $mirrorGateway = new DiskMirrorGateway(),
		private readonly DocumentFileLinkRepository $linkRepository = new DocumentFileLinkRepository(),
	)
	{
	}

	/**
	 * Finds the source and names the import: the caller holds the lock of the origin while it imports.
	 *
	 * @return Result data: source (name, size, bFileId), origin
	 */
	public function prepare(int $documentId, int $userId, int $diskFileId, int $messageId): Result
	{
		$source = $this->sourceGateway->load($userId, $diskFileId);
		if ($source === null)
		{
			return $this->fail('The file is missing or not readable by the user.', self::FILE_NOT_FOUND);
		}

		// The file id of Disk changes with every new version of the source, so a new version is a new import.
		$origin = self::ORIGIN_PREFIX . md5(implode(':', [$documentId, $messageId, $diskFileId, $source['bFileId']]));

		return (new Result())->setData(['source' => $source, 'origin' => $origin]);
	}

	/**
	 * @param array{name: string, size: int, bFileId: int} $source
	 * @return Result data: fileId, name, size
	 */
	public function import(int $documentId, int $userId, array $source, string $origin): Result
	{
		$copy = $this->findCopy($origin, $documentId);

		return $copy !== null
			? (new Result())->setData($copy)
			: $this->importSource($documentId, $userId, $source, $origin)
		;
	}

	/**
	 * @param array{name: string, size: int, bFileId: int} $source
	 */
	private function importSource(int $documentId, int $userId, array $source, string $origin): Result
	{
		$maxSize = min($this->mirrorGateway->maxHtmlSize(), self::MAX_SIZE);
		$code = $this->validator->checkMeta($source['name'], $source['size'], $maxSize);
		if ($code !== null)
		{
			return $this->fail('The file cannot be an interactive block.', $code);
		}

		// One byte over the limit is enough to tell a file that grew since Disk counted it.
		$content = $this->sourceGateway->read($source['bFileId'], $maxSize + 1);
		if ($content === null)
		{
			return $this->fail('The file could not be read.', self::FILE_NOT_FOUND);
		}

		$code = $this->validator->checkContent($content, $maxSize);
		if ($code !== null)
		{
			return $this->fail('The file cannot be an interactive block.', $code);
		}

		// The copy is made of the bytes just checked, not read from the source again.
		$fileArray = $this->makeFileArray($content);
		if ($fileArray === null)
		{
			return $this->fail('The copy of the file could not be prepared.', self::SAVE_FAILED);
		}

		$fileArray['name'] = $source['name'];
		$fileArray['MODULE_ID'] = self::MODULE_ID;
		$fileArray['external_id'] = $origin;

		$fileId = $this->saveFile($fileArray);
		if ($fileId <= 0)
		{
			return $this->fail('The copy of the file could not be saved.', self::SAVE_FAILED);
		}

		$linked = false;
		try
		{
			$linked = $this->linkRepository->link($documentId, $fileId, $userId)->isSuccess();
		}
		finally
		{
			if (!$linked)
			{
				$this->deleteFile($fileId);
			}
		}

		if (!$linked)
		{
			return $this->fail('The copy of the file could not be linked to the article.', self::SAVE_FAILED);
		}

		return (new Result())->setData([
			'fileId' => $fileId,
			'name' => $source['name'],
			'size' => strlen($content),
		]);
	}

	/**
	 * The copy made earlier from the same origin, when it is still linked to the article.
	 *
	 * @return array{fileId: int, name: string, size: int}|null
	 */
	protected function findCopy(string $origin, int $documentId): ?array
	{
		$rows = \CFile::GetList(['ID' => 'DESC'], ['EXTERNAL_ID' => $origin, 'MODULE_ID' => self::MODULE_ID]);
		while ($row = $rows->Fetch())
		{
			$fileId = (int)$row['ID'];
			if ($this->linkRepository->isLinked($documentId, $fileId))
			{
				return ['fileId' => $fileId, 'name' => (string)$row['ORIGINAL_NAME'], 'size' => (int)$row['FILE_SIZE']];
			}
		}

		return null;
	}

	/**
	 * @return array<string, mixed>|null
	 */
	protected function makeFileArray(string $content): ?array
	{
		$path = \CTempFile::GetFileName(self::TEMP_FILE_NAME);
		if (!CheckDirPath($path) || file_put_contents($path, $content) === false)
		{
			return null;
		}

		$fileArray = \CFile::MakeFileArray($path, 'text/html');

		return is_array($fileArray) && !empty($fileArray['tmp_name']) ? $fileArray : null;
	}

	/**
	 * @param array<string, mixed> $fileArray
	 */
	protected function saveFile(array $fileArray): int
	{
		return (int)\CFile::SaveFile($fileArray, self::FILE_DIRECTORY);
	}

	protected function deleteFile(int $fileId): void
	{
		\CFile::Delete($fileId);
	}

	private function fail(string $message, string $code): Result
	{
		return (new Result())->addError(new Error($message, $code));
	}
}
