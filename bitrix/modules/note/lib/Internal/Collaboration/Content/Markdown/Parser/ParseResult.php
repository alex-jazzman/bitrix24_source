<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Violation;

/**
 * What {@see MarkdownParser} made of a markdown text.
 */
final class ParseResult
{
	/**
	 * @param array<string, mixed> $document ProseMirror JSON of the document in the canonical form of
	 *        {@see \Bitrix\Note\Internal\Collaboration\Content\DocumentSchema::normalizeTree()}
	 * @param list<Violation> $warnings what did not fit the schema and was degraded, a violation per place, and
	 *        a violation with a code of {@see ParseWarning} per block that was dropped, per input problem and
	 *        per kind of what was taken out of the text
	 */
	public function __construct(
		public readonly array $document,
		public readonly array $warnings = [],
	)
	{
	}
}
