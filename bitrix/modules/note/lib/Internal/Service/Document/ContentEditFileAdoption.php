<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Service\DocumentFileService;

/**
 * The files of another document that an edit by content puts in a document, copied into it the way the editor
 * copies a pasted file ({@see DocumentFileService::adoptFiles()}): the new blocks refer to the copy. Which files
 * may come in at all is decided by {@see ContentEditFileGate} before; here every file is one the gate let through.
 *
 * The copies are made while the edit is built, before anything of it is written: an edit that fails or changes
 * nothing has to give them back ({@see discard()}).
 */
final class ContentEditFileAdoption
{
	/** @var list<int> */
	private array $copies = [];

	public function __construct(
		private readonly int $documentId,
		private readonly int $userId,
		private readonly DocumentFileService $fileService = new DocumentFileService(),
		private readonly DocumentFileLinkRepository $linkRepository = new DocumentFileLinkRepository(),
	)
	{
	}

	/**
	 * @return \Closure(list<array<string, mixed>>, list<array<string, mixed>>): list<array<string, mixed>> gets the
	 *         blocks an edit takes out and the blocks it puts in, gives the latter with the files of other documents
	 *         replaced by their copies
	 */
	public function adopter(): \Closure
	{
		return fn(array $replaced, array $blocks): array => $this->adopt($replaced, $blocks);
	}

	/**
	 * @param list<array<string, mixed>> $replaced
	 * @param list<array<string, mixed>> $blocks
	 * @return list<array<string, mixed>>
	 * @throws \RuntimeException a file could not be copied
	 */
	public function adopt(array $replaced, array $blocks): array
	{
		$held = $this->fileService->extractFileIds(['content' => $replaced]);
		$fileIds = array_values(array_diff($this->fileService->extractFileIds(['content' => $blocks]), $held));
		if ($fileIds === [])
		{
			return $blocks;
		}

		$own = array_column($this->linkRepository->getByDocumentAndFileIds($this->documentId, $fileIds), 'FILE_ID');
		$foreign = array_values(array_diff($fileIds, $own));
		if ($foreign === [])
		{
			return $blocks;
		}

		// the edit holds the key of the document: a copy that could not be linked is deleted by discard()
		$adopted = $this->fileService->adoptFiles($this->documentId, $foreign, $this->userId, true);
		$map = [];
		foreach ($adopted['files'] as $file)
		{
			$copyId = (int)$file['fileId'];
			$map[(int)$file['originalFileId']] = $copyId;
			$this->copies[] = $copyId;
		}
		if ($adopted['failed'] !== [])
		{
			foreach ($adopted['failed'] as $failure)
			{
				if (isset($failure['copyId']))
				{
					$this->copies[] = (int)$failure['copyId'];
				}
			}
			$reasons = array_map(
				static fn(array $failure): string => $failure['fileId'] . ': ' . $failure['reason'],
				$adopted['failed'],
			);

			throw new \RuntimeException('Failed to copy the files of an edit: ' . implode(', ', $reasons));
		}

		return array_map(fn(array $block): array => $this->remap($block, $map), $blocks);
	}

	/**
	 * Unlinks and deletes the copies made for an edit that is not written.
	 */
	public function discard(): void
	{
		if ($this->copies === [])
		{
			return;
		}

		$this->linkRepository->deleteByDocumentAndFileIds($this->documentId, $this->copies);
		$this->fileService->deleteCopies($this->copies);
		$this->copies = [];
	}

	/**
	 * @param array<string, mixed> $node
	 * @param array<int, int> $map
	 * @return array<string, mixed>
	 */
	private function remap(array $node, array $map): array
	{
		$fileId = (int)($node['attrs']['fileId'] ?? 0);
		if (isset($map[$fileId]))
		{
			$node['attrs']['fileId'] = $map[$fileId];
		}
		if (is_array($node['content'] ?? null))
		{
			$node['content'] = array_map(
				fn(mixed $child): mixed => is_array($child) ? $this->remap($child, $map) : $child,
				$node['content'],
			);
		}

		return $node;
	}
}
