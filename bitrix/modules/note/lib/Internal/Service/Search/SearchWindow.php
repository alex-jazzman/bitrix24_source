<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Internal\Entity\Search\SearchHit;

/**
 * The ranked results of one query, the same whatever page is cut from them.
 */
final class SearchWindow
{
	/** @var array<int, true> */
	private readonly array $documentIds;

	/**
	 * @param list<SearchHit> $hits best first
	 * @param array<int, string> $texts document id => text of the index, for the hits ranked by their texts only
	 * @param array<int, list<string>> $forms document id => words of its text that counted for the query
	 */
	public function __construct(
		private readonly ParsedQuery $query,
		private readonly array $hits,
		private readonly array $texts = [],
		private readonly array $forms = [],
	)
	{
		$documentIds = [];
		foreach ($hits as $hit)
		{
			$documentIds[$hit->getDocumentId()] = true;
		}
		$this->documentIds = $documentIds;
	}

	public function query(): ParsedQuery
	{
		return $this->query;
	}

	/**
	 * @return list<SearchHit>
	 */
	public function hits(): array
	{
		return $this->hits;
	}

	public function size(): int
	{
		return count($this->hits);
	}

	/**
	 * @return list<SearchHit>
	 */
	public function slice(int $offset, int $limit): array
	{
		if ($limit <= 0)
		{
			return [];
		}

		return array_slice($this->hits, max(0, $offset), $limit);
	}

	public function contains(int $documentId): bool
	{
		return isset($this->documentIds[$documentId]);
	}

	/**
	 * The text the window read for ranking, null when the document was not ranked by its text.
	 */
	public function text(int $documentId): ?string
	{
		return $this->texts[$documentId] ?? null;
	}

	/**
	 * @return list<string>
	 */
	public function forms(int $documentId): array
	{
		return $this->forms[$documentId] ?? [];
	}
}
