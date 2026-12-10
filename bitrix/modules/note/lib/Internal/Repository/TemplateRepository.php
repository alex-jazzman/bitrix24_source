<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\ORM\Query\Filter\ConditionTree;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\SystemException;
use Bitrix\Main\Text\Emoji;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\TemplateTable;
use Bitrix\Note\Internal\Service\Template\TemplateAccessWriter;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Internal\Util\CursorDate;

/**
 * Rows of b_note_template joined with the document that is the template.
 *
 * Every read here requires the document to be in the system base of templates: a template row whose
 * document lives anywhere else is no template, whatever the row says.
 */
class TemplateRepository
{
	public const PAGE_SIZE = 60;

	private const ROW_SELECT = [
		'DOCUMENT_ID',
		'SOURCE_TITLE',
		'DESCRIPTION',
		'EXCERPT',
		'EDITED_AT',
		'IS_PUBLIC',
		'UPDATED_AT',
		'CREATED_BY' => 'OWNER_ID',
		'TITLE' => 'DOCUMENT.TITLE',
		'EMOJI' => 'DOCUMENT.EMOJI',
	];

	/**
	 * @param array{DESCRIPTION: string, EXCERPT: string} $summary {@see TemplateChangeTracker::summarize()}
	 */
	public function add(
		int $documentId,
		int $ownerId,
		string $sourceTitle,
		array $summary,
		?DateTime $updatedAt = null,
	): void
	{
		$result = TemplateTable::add([
			'DOCUMENT_ID' => $documentId,
			'OWNER_ID' => $ownerId,
			'IS_PUBLIC' => false,
			'SOURCE_TITLE' => mb_substr($sourceTitle, 0, TemplateTable::MAX_SOURCE_TITLE_LENGTH),
			'UPDATED_AT' => $updatedAt ?? new DateTime(),
			...$summary,
		]);
		if (!$result->isSuccess())
		{
			throw new SystemException('Failed to save template: ' . implode(', ', $result->getErrorMessages()));
		}
	}

	/**
	 * @param array<string, mixed> $fields
	 */
	public function update(int $templateId, array $fields): void
	{
		if ($templateId <= 0 || $fields === [])
		{
			return;
		}

		$result = TemplateTable::update($templateId, $fields);
		if (!$result->isSuccess())
		{
			throw new SystemException('Failed to update template: ' . implode(', ', $result->getErrorMessages()));
		}
	}

	/**
	 * The template with its row, wherever it is - live or in the recycle bin (IN_RECYCLE_BIN tells). Who
	 * saved it and when come with it (CREATED_BY, CREATED_AT of the document).
	 *
	 * @return array<string, mixed>|null
	 */
	public function getById(int $templateId): ?array
	{
		if ($templateId <= 0)
		{
			return null;
		}

		$row = $this->baseQuery()
			->addSelect('DOCUMENT.RECYCLE_BIN.ID', 'RECYCLE_BIN_ID')
			->addSelect('DOCUMENT.CREATED_AT', 'CREATED_AT')
			->where('DOCUMENT_ID', $templateId)
			->setLimit(1)
			->fetch()
		;
		if ($row === false)
		{
			return null;
		}

		$row['IN_RECYCLE_BIN'] = $row['RECYCLE_BIN_ID'] !== null;
		$row['IS_PUBLIC'] = TemplateAccessWriter::flag($row['IS_PUBLIC']);
		unset($row['RECYCLE_BIN_ID']);

		return $row;
	}

	/**
	 * A page of the live templates from the most recently changed. Each filter walks an index of its own
	 * over b_note_template - (OWNER_ID, UPDATED_AT), (IS_PUBLIC, UPDATED_AT) or (UPDATED_AT) - and the
	 * document is joined only for the rows on the way.
	 *
	 * @param int|null $ownerId a positive one keeps the templates of this owner, null puts no restriction
	 * @param bool $publicOnly keeps the templates open to everybody
	 * @param string $search a non-empty one keeps the templates whose title or description holds it, whatever
	 *                       the case
	 * @param array{updatedAt?: mixed, id?: mixed}|null $after the cursor of the last row of the previous page
	 * @param int|null $exceptOwnerId a positive one leaves out the templates of this owner
	 * @return list<array<string, mixed>>
	 */
	public function listPage(
		?int $ownerId,
		bool $publicOnly,
		int $limit = self::PAGE_SIZE,
		string $search = '',
		?array $after = null,
		?int $exceptOwnerId = null,
	): array
	{
		if ($limit <= 0 || ($ownerId !== null && $ownerId <= 0) || TemplatesCollection::id() <= 0)
		{
			return [];
		}

		$query = $this->liveQuery()
			->setOrder(['UPDATED_AT' => 'DESC', 'DOCUMENT_ID' => 'DESC'])
			->setLimit($limit)
		;
		if ($ownerId !== null)
		{
			$query->where('OWNER_ID', $ownerId);
		}
		if ($publicOnly)
		{
			$query->where('IS_PUBLIC', true);
		}
		if ($exceptOwnerId !== null && $exceptOwnerId > 0)
		{
			$query->whereNot('OWNER_ID', $exceptOwnerId);
		}
		if ($search !== '')
		{
			$query->where($this->searchCondition($search));
		}

		$afterAt = CursorDate::parse($after['updatedAt'] ?? null);
		$afterId = (int)($after['id'] ?? 0);
		if ($afterAt !== null && $afterId > 0)
		{
			$query->where(Query::filter()
				->logic(ConditionTree::LOGIC_OR)
				->where('UPDATED_AT', '<', $afterAt)
				->where(Query::filter()
					->where('UPDATED_AT', $afterAt)
					->where('DOCUMENT_ID', '<', $afterId)
				)
			);
		}

		return array_map(static function (array $row): array {
			$row['IS_PUBLIC'] = TemplateAccessWriter::flag($row['IS_PUBLIC']);

			return $row;
		}, $query->fetchAll());
	}

	/**
	 * The cursor that continues a list after this row of it.
	 *
	 * @param array<string, mixed> $row
	 * @return array{updatedAt: string, id: int}
	 */
	public static function cursorOf(array $row): array
	{
		$updatedAt = $row['UPDATED_AT'] ?? null;

		return [
			'updatedAt' => $updatedAt instanceof DateTime ? $updatedAt->format('Y-m-d H:i:s') : '',
			'id' => (int)$row['DOCUMENT_ID'],
		];
	}

	/**
	 * Titles of the live templates of an owner: a name has to be free only among one's own templates.
	 *
	 * @return string[]
	 */
	public function listLiveTitlesOf(int $ownerId): array
	{
		if ($ownerId <= 0 || TemplatesCollection::id() <= 0)
		{
			return [];
		}

		$rows = $this->liveQuery()
			->setSelect(['TITLE' => 'DOCUMENT.TITLE'])
			->where('OWNER_ID', $ownerId)
			->fetchAll()
		;

		return array_map(static fn(array $row): string => (string)$row['TITLE'], $rows);
	}

	/**
	 * @param int[] $documentIds
	 */
	public function deleteByDocumentIds(array $documentIds): void
	{
		$documentIds = array_values(array_unique(array_filter(
			array_map('intval', $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($documentIds === [])
		{
			return;
		}

		TemplateTable::deleteByFilter(['@DOCUMENT_ID' => $documentIds]);
	}

	/**
	 * whereLike() is case-insensitive on every supported database: LIKE over the _ci collation of MySQL,
	 * ILIKE on PostgreSQL. Backslash is the default LIKE escape on both. The title and the description are
	 * stored emoji-encoded and a condition skips the save modifiers, so the query is encoded the same way.
	 */
	private function searchCondition(string $search): ConditionTree
	{
		$pattern = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], Emoji::encode($search)) . '%';

		return Query::filter()
			->logic(ConditionTree::LOGIC_OR)
			->whereLike('DOCUMENT.TITLE', $pattern)
			->whereLike('DESCRIPTION', $pattern)
		;
	}

	private function baseQuery(): Query
	{
		return TemplateTable::query()
			->setSelect(self::ROW_SELECT)
			->where('DOCUMENT.COLLECTION_ID', TemplatesCollection::id())
		;
	}

	private function liveQuery(): Query
	{
		return $this->baseQuery()
			->where('DOCUMENT.IS_ARCHIVED', 'N')
			->whereNull('DOCUMENT.RECYCLE_BIN.ID')
		;
	}
}
