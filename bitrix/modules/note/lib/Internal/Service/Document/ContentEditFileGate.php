<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Service\DocumentFileService;

/**
 * Which files an edit by content may put in the document: the same rule as the adoption of a file from
 * another document (`DocumentFileService::adoptFiles()`), for the user who edits. The file has to be a note
 * file linked to the edited document or to a document the user may read; a file that is linked to nothing is
 * refused. A Disk file has to be attached to the edited document or readable by the user on Disk: a token of
 * any other one would wait in the text for a writer who may read it and get attached on their rights. A file
 * that the replaced blocks already hold stays allowed, the edit does not take it in.
 */
class ContentEditFileGate
{
	public function __construct(
		private readonly DocumentFileService $fileService = new DocumentFileService(),
		private readonly DiskGateway $diskGateway = new DiskGateway(),
	)
	{
	}

	/**
	 * @param list<array<string, mixed>> $replacedBlocks the blocks of the document the edit takes out
	 * @return \Closure(array{fileId: list<int>, diskObjectId: list<int>}): array{fileId: list<int>,
	 *     diskObjectId: list<int>} gets the files a text refers to by their kind, returns the ones to refuse
	 */
	public function refusalFor(int $documentId, int $userId, array $replacedBlocks): \Closure
	{
		return fn(array $assets): array => [
			'fileId' => $this->refusedFiles(
				$documentId,
				$userId,
				$this->candidates($assets['fileId'] ?? [], $this->heldFiles($replacedBlocks)),
			),
			'diskObjectId' => $this->refusedDiskObjects(
				$documentId,
				$userId,
				$this->candidates($assets['diskObjectId'] ?? [], $this->heldDiskObjects($replacedBlocks)),
			),
		];
	}

	/**
	 * @param list<array<string, mixed>> $blocks
	 * @return array<int, true>
	 */
	private function heldFiles(array $blocks): array
	{
		$held = [];
		foreach ($blocks as $block)
		{
			foreach ($this->fileService->extractFileIds($block) as $fileId)
			{
				$held[$fileId] = true;
			}
		}

		return $held;
	}

	/**
	 * @param list<array<string, mixed>> $blocks
	 * @return array<int, true>
	 */
	private function heldDiskObjects(array $blocks): array
	{
		$held = [];
		$pending = $blocks;
		while ($pending !== [])
		{
			$node = array_pop($pending);
			$objectId = (int)($node['attrs']['diskObjectId'] ?? 0);
			if ($objectId > 0)
			{
				$held[$objectId] = true;
			}
			foreach ($node['content'] ?? [] as $child)
			{
				if (is_array($child))
				{
					$pending[] = $child;
				}
			}
		}

		return $held;
	}

	/**
	 * @param list<int> $ids
	 * @param array<int, true> $held
	 * @return list<int>
	 */
	private function candidates(array $ids, array $held): array
	{
		return array_values(array_filter(
			array_unique(array_map('intval', $ids)),
			static fn(int $id): bool => $id > 0 && !isset($held[$id]),
		));
	}

	/**
	 * @param list<int> $fileIds
	 * @return list<int>
	 */
	private function refusedFiles(int $documentId, int $userId, array $fileIds): array
	{
		if ($fileIds === [])
		{
			return [];
		}

		return array_keys($this->fileService->refusedFilesFor($documentId, $userId, $fileIds));
	}

	/**
	 * @param list<int> $objectIds
	 * @return list<int>
	 */
	private function refusedDiskObjects(int $documentId, int $userId, array $objectIds): array
	{
		if ($objectIds === [])
		{
			return [];
		}

		// every attachment of the document rather than the ones asked about: their number is bounded by the ceiling
		// of the document, the number of tokens in a text is not
		$attached = $this->diskGateway->listAttachments($documentId);
		$notAttached = array_values(array_diff($objectIds, array_keys($attached)));
		if ($notAttached === [])
		{
			return [];
		}

		return array_values(array_diff($notAttached, $this->diskGateway->readableBy($userId, $notAttached)));
	}
}
