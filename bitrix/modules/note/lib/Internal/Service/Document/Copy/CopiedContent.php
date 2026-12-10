<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Copy;

/**
 * Content prepared by {@see DocumentContentCopier} for a document that is not written yet: the markdown with
 * note files pointing at their copies, and what is still to be attached to that document.
 */
final class CopiedContent
{
	/**
	 * @param array<int, int> $map original fileId => fileId of its copy
	 * @param int[] $skipped note files the user may not copy; their tokens are gone from $markdown
	 * @param int[] $diskLinkIds Disk objects the markdown links to
	 * @param int[] $expectedBorrowed those of $diskLinkIds the source holds
	 */
	public function __construct(
		public readonly int $sourceDocumentId,
		public readonly string $markdown,
		public readonly array $map,
		public readonly array $skipped,
		public readonly array $diskLinkIds,
		public readonly array $expectedBorrowed,
	)
	{
	}

	/**
	 * @return list<array{originalFileId: int, fileId: int}>
	 */
	public function files(): array
	{
		$files = [];
		foreach ($this->map as $originalFileId => $fileId)
		{
			$files[] = ['originalFileId' => (int)$originalFileId, 'fileId' => (int)$fileId];
		}

		return $files;
	}
}
