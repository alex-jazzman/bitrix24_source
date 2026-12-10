<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

/**
 * What one user may find: the knowledge bases they read and the codes their personal document
 * grants are issued to. Null bases mean the whole portal - the search then puts no list of bases
 * into its queries at all.
 */
final class SearchScope
{
	/**
	 * A scope this small next to the portal is cheaper to search starting from its own documents than from
	 * the full-text matches: (V + G)^2 <= factor * N, see {@see prefersVisibilityDrive()}.
	 */
	public const VISIBILITY_DRIVE_FACTOR = 100;

	private SearchFilter $filter;

	/** @var list<int>|null */
	private readonly ?array $collectionIds;

	/** @var list<string> */
	private readonly array $personalCodes;

	private readonly int $visibleDocuments;

	private readonly int $grantedDocuments;

	private readonly int $portalDocuments;

	/**
	 * @param int[]|null $collectionIds
	 * @param string[] $personalCodes
	 * @param int $visibleDocuments live documents of the bases in the scope (V)
	 * @param int $grantedDocuments documents with a grant row for the personal codes, an upper bound (G)
	 * @param int $portalDocuments live documents of every live base of the portal (N)
	 */
	public function __construct(
		?array $collectionIds,
		array $personalCodes,
		int $visibleDocuments = 0,
		int $grantedDocuments = 0,
		int $portalDocuments = 0,
	)
	{
		$this->filter = SearchFilter::none();
		$this->collectionIds = $collectionIds === null
			? null
			: array_values(array_unique(array_map('intval', $collectionIds)))
		;
		$this->personalCodes = array_values(array_unique(array_map('strval', $personalCodes)));
		$this->visibleDocuments = max(0, $visibleDocuments);
		$this->grantedDocuments = max(0, $grantedDocuments);
		$this->portalDocuments = max(0, $portalDocuments);
	}

	public function withFilter(SearchFilter $filter): self
	{
		$scope = clone $this;
		$scope->filter = $filter;

		return $scope;
	}

	public function getFilter(): SearchFilter
	{
		return $this->filter;
	}

	public static function createEmpty(): self
	{
		return new self([], []);
	}

	public function isEmpty(): bool
	{
		return $this->collectionIds === [] && $this->personalCodes === [];
	}

	/**
	 * Everything of the scope the search reads, the same whatever order the bases and the codes came in.
	 */
	public function fingerprint(): string
	{
		$collectionIds = $this->collectionIds;
		if ($collectionIds !== null)
		{
			sort($collectionIds);
		}
		$personalCodes = $this->personalCodes;
		sort($personalCodes, SORT_STRING);

		$fingerprint = serialize([
			$collectionIds,
			$personalCodes,
			$this->visibleDocuments,
			$this->grantedDocuments,
			$this->portalDocuments,
		]);

		return $this->filter->isEmpty() ? $fingerprint : $fingerprint . $this->filter->fingerprint();
	}

	/**
	 * Whether a document of this base is seen only by a personal grant: such a hit is shown
	 * without the name of its base.
	 */
	public function isSharedAccess(int $collectionId): bool
	{
		if ($this->collectionIds === null || $collectionId <= 0)
		{
			return false;
		}

		return !in_array($collectionId, $this->collectionIds, true);
	}

	/**
	 * @return list<int>|null
	 */
	public function getCollectionIds(): ?array
	{
		return $this->collectionIds;
	}

	/**
	 * @return list<string>
	 */
	public function getPersonalCodes(): array
	{
		return $this->personalCodes;
	}

	public function getVisibleDocumentCount(): int
	{
		return $this->visibleDocuments;
	}

	public function getGrantedDocumentCount(): int
	{
		return $this->grantedDocuments;
	}

	public function getPortalDocumentCount(): int
	{
		return $this->portalDocuments;
	}

	/**
	 * Whether the scope is small enough for the search to start from its documents rather than from the
	 * full-text matches. Never for the whole portal: it has no list of its own to start from.
	 */
	public function prefersVisibilityDrive(): bool
	{
		if ($this->collectionIds === null || $this->isEmpty())
		{
			return false;
		}

		$scopeDocuments = $this->visibleDocuments + $this->grantedDocuments;
		if ($scopeDocuments === 0)
		{
			return true;
		}

		// s^2 <= M is s <= floor(M / s) for a positive integer s, and the square is never built.
		return $scopeDocuments <= intdiv(self::VISIBILITY_DRIVE_FACTOR * $this->portalDocuments, $scopeDocuments);
	}
}
