<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Internal\Entity\Search\SearchIndexEntry;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

class SearchIndexService
{
	public function __construct(
		private readonly DocumentSearchRepository $repository = new DocumentSearchRepository(),
		private readonly MarkdownStripper $stripper = new MarkdownStripper(),
		private readonly RecycleBinFilter $recycleBinFilter = new RecycleBinFilter(),
		private readonly SearchTextAnalyzer $analyzer = new SearchTextAnalyzer(),
	) {}

	/**
	 * Indexes (or reindexes) a document.
	 * When $markdown or $title is null, missing fields are read from b_note_document. A caller that
	 * knows the collection passes it, and with all three in hand nothing is read at all.
	 */
	public function indexDocument(
		int $documentId,
		?string $markdown = null,
		?string $title = null,
		?int $collectionId = null,
	): void
	{
		if ($documentId <= 0)
		{
			return;
		}

		if ($this->recycleBinFilter->isInRecycleBin($documentId))
		{
			return;
		}

		// A template is never searchable.
		if ($collectionId !== null && TemplatesCollection::isTemplates($collectionId))
		{
			return;
		}

		$select = $collectionId === null ? ['COLLECTION_ID'] : [];
		if ($title === null)
		{
			$select[] = 'TITLE';
		}
		if ($markdown === null)
		{
			$select[] = 'MARKDOWN';
		}

		$row = $select === []
			? []
			: DocumentTable::query()
				->setSelect($select)
				->where('ID', $documentId)
				->fetch()
		;

		// Read here, the collection may turn out a template's; a row it may still have goes away.
		if ($collectionId === null && $row !== false && TemplatesCollection::isTemplates((int)$row['COLLECTION_ID']))
		{
			$this->repository->delete($documentId);

			return;
		}

		if ($markdown === null || $title === null)
		{
			if ($row === false)
			{
				return;
			}

			$title ??= (string)($row['TITLE'] ?? '');
			$markdown ??= (string)($row['MARKDOWN'] ?? '');
		}

		$this->repository->save($this->buildEntry($documentId, $title, $markdown));
	}

	public function deindexDocument(int $documentId): void
	{
		$this->repository->delete($documentId);
	}

	/**
	 * Bulk-removes search index entries for a set of documents (used by archive cascade).
	 *
	 * @param int[] $documentIds
	 */
	public function deindexDocuments(array $documentIds): void
	{
		$this->repository->deleteByIds($documentIds);
	}

	/**
	 * Reindexes a list of documents (used by RestoreAll).
	 * One bulk SELECT to read titles+markdown, then per-document save (acceptable for rare use).
	 *
	 * @param int[] $documentIds
	 */
	public function reindexByIds(array $documentIds): void
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return;
		}

		$rows = DocumentTable::query()
			->setSelect(['ID', 'TITLE', 'MARKDOWN', 'COLLECTION_ID'])
			->whereIn('ID', $normalized)
			->whereNull('RECYCLE_BIN.ID')
			->exec()
		;

		$templateIds = [];
		while ($row = $rows->fetch())
		{
			$id = (int)$row['ID'];
			if (TemplatesCollection::isTemplates((int)$row['COLLECTION_ID']))
			{
				$templateIds[] = $id;

				continue;
			}

			$this->repository->save($this->buildEntry(
				$id,
				(string)($row['TITLE'] ?? ''),
				(string)($row['MARKDOWN'] ?? ''),
			));
		}

		if ($templateIds !== [])
		{
			$this->repository->deleteByIds($templateIds);
		}
	}

	/**
	 * Rebuilds the entries of the documents that follow $afterId in id order, the way a write would: archived and
	 * legacy json documents get none. Walks the primary key only, so a portal of any size is a run of cheap steps.
	 *
	 * @return int|null the last id reindexed, null once no document is left
	 */
	public function reindexNext(int $afterId, int $limit): ?int
	{
		$ids = array_map('intval', array_column(
			DocumentTable::query()
				->setSelect(['ID'])
				->where('ID', '>', $afterId)
				->where('IS_ARCHIVED', false)
				->whereNot('CONTENT_FORMAT', DocumentTable::CONTENT_FORMAT_JSON)
				->setOrder(['ID' => 'ASC'])
				->setLimit($limit)
				->fetchAll(),
			'ID',
		));
		if (empty($ids))
		{
			return null;
		}

		$this->reindexByIds($ids);

		return max($ids);
	}

	private function buildEntry(int $documentId, string $title, string $markdown): SearchIndexEntry
	{
		$title = trim($title);
		$text = $this->stripper->strip($markdown);
		$tail = $this->analyzer->indexTail(SearchIndexBody::compose($title, $text, ''));

		return new SearchIndexEntry(
			$documentId,
			SearchIndexBody::compose($title, $text, $tail),
			$this->analyzer->titleTerms($title),
		);
	}
}
