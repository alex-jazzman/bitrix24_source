<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Search;

use Bitrix\Main\Update\Stepper;
use Bitrix\Note\Internal\Service\Search\SearchIndexService;

/**
 * Rebuilds the search entries of the documents written before the entry got its title and its index tail: those
 * are found by neither until their next write, and a document saved without text has no entry at all.
 *
 * Search only, on purpose: the derived-projection queue would also rebuild links and resync Disk attachments of
 * every document on the portal, which an index format change does not call for.
 */
final class SearchReindexStepper extends Stepper
{
	private const CHUNK_SIZE = 50;

	protected static $moduleId = 'note';

	public function execute(array &$option): bool
	{
		$lastId = (new SearchIndexService())->reindexNext((int)($option['lastId'] ?? 0), self::CHUNK_SIZE);
		if ($lastId === null)
		{
			return self::FINISH_EXECUTION;
		}

		$option['lastId'] = $lastId;

		return self::CONTINUE_EXECUTION;
	}
}
