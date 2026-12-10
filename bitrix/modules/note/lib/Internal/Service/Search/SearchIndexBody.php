<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

/**
 * BODY of the search index: "title\ntext", then the tail of forms FULLTEXT would not find in the text itself.
 * The tail is for matching only and never reaches the reader.
 */
final class SearchIndexBody
{
	public const TAIL_SEPARATOR = "\n\u{1F}\n";

	public static function compose(string $title, string $text, string $tail): string
	{
		$body = self::content($title, $text);

		return $tail !== '' ? $body . self::TAIL_SEPARATOR . $tail : $body;
	}

	/**
	 * A body written before the tail existed has no separator and is returned as is.
	 */
	public static function withoutTail(string $body): string
	{
		$position = strpos($body, self::TAIL_SEPARATOR);

		return $position === false ? $body : substr($body, 0, $position);
	}

	private static function content(string $title, string $text): string
	{
		return $title !== '' ? $title . "\n" . $text : $text;
	}
}
