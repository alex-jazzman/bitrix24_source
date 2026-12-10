<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller\Param;

use Bitrix\Main\Web\Json;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;

/**
 * The attachment sets and the snapshot mode of a document copy as the client sends them. The sets come as one
 * JSON string `{"fileIds": [...], "diskObjectIds": [...]}`: as array fields, hundreds of ids would run into
 * max_input_vars.
 */
final class DuplicateDocumentInput
{
	/**
	 * @param int[] $fileIds
	 * @param int[] $diskObjectIds
	 */
	private function __construct(
		public readonly array $fileIds,
		public readonly array $diskObjectIds,
		public readonly string $snapshotMode,
	)
	{
	}

	/**
	 * Exactly the keys `fileIds` and `diskObjectIds`, each a list of positive integers given as numbers or
	 * strings of digits, and a known snapshot mode; anything else is refused whole rather than filtered.
	 */
	public static function parse(string $assets, string $snapshotMode): ?self
	{
		$parsedAssets = self::parseAssets($assets);
		if (
			$parsedAssets === null
			|| !in_array(
				$snapshotMode,
				[DocumentDuplicateService::SNAPSHOT_COLLABORATIVE, DocumentDuplicateService::SNAPSHOT_EDITOR],
				true,
			)
		)
		{
			return null;
		}

		return new self($parsedAssets['fileIds'], $parsedAssets['diskObjectIds'], $snapshotMode);
	}

	/**
	 * @return array{fileIds: int[], diskObjectIds: int[]}|null
	 */
	private static function parseAssets(string $assets): ?array
	{
		try
		{
			$decoded = Json::decode($assets);
		}
		catch (\Exception)
		{
			return null;
		}

		if (!is_array($decoded) || array_is_list($decoded))
		{
			return null;
		}

		$keys = array_keys($decoded);
		sort($keys);
		if ($keys !== ['diskObjectIds', 'fileIds'])
		{
			return null;
		}

		$parsed = [];
		foreach ($decoded as $key => $ids)
		{
			if (!is_array($ids) || !array_is_list($ids))
			{
				return null;
			}

			$parsed[$key] = [];
			foreach ($ids as $value)
			{
				$isDigits = is_string($value) && preg_match('/^\d+$/', $value) === 1;
				if ((!is_int($value) && !$isDigits) || (int)$value <= 0)
				{
					return null;
				}

				$parsed[$key][] = (int)$value;
			}
		}

		return $parsed;
	}
}
