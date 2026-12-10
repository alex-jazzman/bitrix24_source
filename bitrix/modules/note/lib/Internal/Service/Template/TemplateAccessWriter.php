<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Template;

use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\TemplateTable;
use Bitrix\Note\Internal\Repository\TemplateRepository;

/**
 * Whether a template is open to everybody for reading. The switch is a column of its row: the owner, the
 * other half of the rights of a template, is set once with the row ({@see TemplateRepository::add()}).
 */
class TemplateAccessWriter
{
	/**
	 * Opens the template to everybody for reading, or closes it. Asking for the state it already has
	 * changes nothing.
	 */
	public function setPublic(int $templateId, bool $public): void
	{
		$result = TemplateTable::update($templateId, ['IS_PUBLIC' => $public]);
		if (!$result->isSuccess())
		{
			throw new SystemException(
				'Failed to change the visibility of the template: ' . implode(', ', $result->getErrorMessages())
			);
		}
		DocumentAccessService::clearRequestCache();
	}

	/**
	 * @param int[] $templateIds
	 * @return array<int, bool> keyed by every id asked
	 */
	public function isPublic(array $templateIds): array
	{
		$ids = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $templateIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($ids === [])
		{
			return [];
		}

		$public = array_fill_keys($ids, false);
		$rows = TemplateTable::query()
			->setSelect(['DOCUMENT_ID', 'IS_PUBLIC'])
			->whereIn('DOCUMENT_ID', $ids)
			->fetchAll()
		;
		foreach ($rows as $row)
		{
			$public[(int)$row['DOCUMENT_ID']] = self::flag($row['IS_PUBLIC']);
		}

		return $public;
	}

	/**
	 * A BooleanField of a fetched row, whichever way the ORM hands it out.
	 */
	public static function flag(mixed $value): bool
	{
		return $value === true || $value === 'Y';
	}
}
