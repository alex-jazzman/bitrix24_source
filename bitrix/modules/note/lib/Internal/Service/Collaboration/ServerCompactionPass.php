<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

/**
 * One pass of the server over the journal of a document: what it has committed so far.
 */
final class ServerCompactionPass
{
	private int $writtenChunks = 0;
	private ?string $markdown = null;
	/** @var array<int, true> */
	private array $authorIds = [];

	public function __construct(
		public readonly int $documentId,
		public readonly int $collectionId,
		public readonly string $title,
		/** Rows above it are left to the next pass. */
		public readonly int $headId,
		private string $stateBase64,
	)
	{
	}

	/**
	 * @param list<int> $authorIds authors of the rows the chunk drained
	 */
	public function accept(ServerCompactionChunk $chunk, array $authorIds): void
	{
		$this->writtenChunks++;
		$this->stateBase64 = $chunk->stateBase64;
		$this->markdown = $chunk->markdown;
		$this->authorIds += array_fill_keys($authorIds, true);
	}

	public function getStateBase64(): string
	{
		return $this->stateBase64;
	}

	public function hasWritten(): bool
	{
		return $this->writtenChunks > 0;
	}

	public function getMarkdown(): ?string
	{
		return $this->markdown;
	}

	/**
	 * @param list<int> $more authors of a chunk not accepted yet
	 * @return list<int>
	 */
	public function getAuthorIds(array $more = []): array
	{
		return array_keys($this->authorIds + array_fill_keys($more, true));
	}
}
