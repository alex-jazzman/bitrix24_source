<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Duplicate;

use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Model\DocumentTable;

/**
 * Title of a document copy: the original's title with the copy suffix. A long title is cut so that the suffix
 * still fits into the column; the suffix is what tells the two documents apart in the tree.
 */
final class DuplicateTitleBuilder
{
	private const PLACEHOLDER = '#TITLE#';

	public static function build(string $title): string
	{
		$template = (string)Loc::getMessage('NOTE_DOCUMENT_DUPLICATE_TITLE');
		if (!str_contains($template, self::PLACEHOLDER))
		{
			$template = self::PLACEHOLDER . ' (copy)';
		}

		$room = DocumentTable::MAX_TITLE_LENGTH - mb_strlen(str_replace(self::PLACEHOLDER, '', $template));
		$title = trim($title);
		if (mb_strlen($title) > $room)
		{
			$title = rtrim(mb_substr($title, 0, max($room, 0)));
		}

		return trim(str_replace(self::PLACEHOLDER, $title, $template));
	}
}
