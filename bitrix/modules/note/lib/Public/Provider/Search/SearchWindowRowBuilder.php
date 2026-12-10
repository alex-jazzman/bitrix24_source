<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider\Search;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Document\DocumentLastChangeResolver;
use Bitrix\Note\Internal\Service\Search\DocumentModifiedAt;
use Bitrix\Note\Internal\Service\Search\ParsedQuery;
use Bitrix\Note\Internal\Service\Search\SearchEngine;
use Bitrix\Note\Internal\Service\Search\SearchScope;
use Bitrix\Note\Internal\Service\Search\SnippetExtractor;
use Bitrix\Note\Public\Dto\Search\SearchCollectionRowDto;
use Bitrix\Note\Public\Dto\Search\SearchDocumentRowDto;
use Bitrix\Note\Public\Provider\ContentList\PathResolver;

/**
 * Rows of a page of the search window, read for the whole page at once and without the body of a document.
 */
final class SearchWindowRowBuilder
{
	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly CollectionRepository $collectionRepository = new CollectionRepository(),
		private readonly DocumentLastChangeResolver $lastChangeResolver = new DocumentLastChangeResolver(),
		private readonly SearchEngine $engine = new SearchEngine(),
	) {}

	/**
	 * Rows of a page in the order of $documentIds; a document gone since the ids were read is skipped.
	 *
	 * @param int[] $documentIds
	 * @param array<int, Document> $documents
	 * @param array<int, list<array>> $fragments document id => fragments of its text
	 * @param array<int, array{excerpt: string, imageUrls: array<int, string>}> $excerpts
	 * @param array<int, string> $titlesHtml document id => the title with the query marked, escaped otherwise
	 * @param array<int, int>|null $viewedAt document id => when the user opened it; null where it is not told
	 * @return list<SearchDocumentRowDto>
	 */
	public function documents(
		int $userId,
		SearchScope $scope,
		array $documentIds,
		array $documents,
		array $fragments,
		array $excerpts,
		array $titlesHtml = [],
		?array $viewedAt = null,
	): array
	{
		if ($documents === [])
		{
			return [];
		}

		$paths = (new PathResolver($this->documentRepository, $this->collectionRepository))->resolve(
			$documentIds,
			$documents,
			$scope->getCollectionIds() ?? [],
			DocumentAccessService::isPortalAdmin($userId),
			CollectionAccessService::buildUserAccessCodes($userId),
		);

		$lastChanges = $this->lastChangeResolver->resolveMany(array_keys($documents));

		$rows = [];
		foreach ($documentIds as $documentId)
		{
			$document = $documents[$documentId] ?? null;
			if ($document === null)
			{
				continue;
			}

			$title = (string)$document->getTitle();
			$createdAt = $document->getCreatedAt();
			$updatedAt = DocumentModifiedAt::of($document->getUpdatedAt(), $document->getContentUpdatedAt());
			$lastChange = $lastChanges[$documentId] ?? null;
			// The history event of a change is written when the editing settles, minutes after the text was
			// saved: the preview tells the date the window orders and filters by, with the authors of that event.
			// An event older than the saved text belongs to an edit before it, while the newest one waits to settle:
			// the date is told without the authors then, as they are not the ones of that text.
			if ($lastChange !== null && $updatedAt !== null)
			{
				$contentUpdatedAt = $document->getContentUpdatedAt();
				if (
					$contentUpdatedAt !== null
					&& strtotime($lastChange['time']) < $contentUpdatedAt->getTimestamp()
				)
				{
					$lastChange['authors'] = [];
				}
				$lastChange['time'] = $updatedAt->format('c');
			}
			$sharedAccess = $scope->isSharedAccess((int)$document->getCollectionId());
			$rows[] = new SearchDocumentRowDto(
				documentId: $documentId,
				title: $title,
				titleHtml: $titlesHtml[$documentId] ?? htmlspecialcharsbx($title),
				emoji: (string)$document->getEmoji(),
				collectionId: $sharedAccess ? 0 : (int)$document->getCollectionId(),
				path: $paths[$documentId] ?? [],
				createdAt: $createdAt !== null ? $createdAt->format('c') : '',
				updatedAt: $updatedAt !== null ? $updatedAt->format('c') : '',
				lastChange: $lastChange,
				fragments: $fragments[$documentId] ?? [],
				excerpt: $excerpts[$documentId]['excerpt'] ?? '',
				imageUrls: $excerpts[$documentId]['imageUrls'] ?? [],
				viewedAt: $viewedAt === null
					? null
					: (isset($viewedAt[$documentId]) ? date('c', $viewedAt[$documentId]) : ''),
			);
		}

		return $rows;
	}

	/**
	 * Live bases of the scope with every word of the query in the name, in the order of the sidebar.
	 *
	 * @return list<SearchCollectionRowDto>
	 */
	public function collections(ParsedQuery $query, SearchScope $scope, int $limit): array
	{
		$collectionIds = $scope->getCollectionIds();
		if ($query->isEmpty() || $collectionIds === [])
		{
			return [];
		}

		$collections = $collectionIds === null
			? $this->collectionRepository->getList()
			: $this->collectionRepository->getListByIds($collectionIds)
		;

		$extractor = new SnippetExtractor();
		$out = [];
		foreach ($collections as $collection)
		{
			$title = (string)$collection->getName();
			if (!$this->engine->isTitleMatch($query, $title))
			{
				continue;
			}

			$out[] = new SearchCollectionRowDto(
				collectionId: $collection->getId(),
				title: $title,
				titleHtml: $extractor->markTitle($title, $query),
				emoji: (string)($collection->getEmoji() ?? ''),
			);
			if (count($out) >= $limit)
			{
				break;
			}
		}

		return $out;
	}
}
