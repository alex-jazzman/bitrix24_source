<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownParser;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Content\Violation;

final class ProseMirrorMarkdownBlockParser implements MarkdownBlockSource
{
	/**
	 * @param \Closure(): ParseBudget|null $budgetFactory a budget for every parse; the default limits when not set
	 */
	public function __construct(
		private readonly MarkdownParser $parser = new MarkdownParser(),
		private readonly ?\Closure $budgetFactory = null,
	)
	{
	}

	/**
	 * Every text gets a budget of its own: the limits are those of one text, however many a request parses.
	 */
	public function parse(string $markdown, ?\Closure $refuseFiles = null): ParsedBlocks
	{
		ParseBudget::assertSize($markdown);
		$budget = $this->budgetFactory !== null ? ($this->budgetFactory)() : new ParseBudget();
		$result = $this->parser->parse($markdown, $budget, $refuseFiles);

		return new ParsedBlocks(
			array_values($result->document['content'] ?? []),
			self::warnings($result->warnings),
		);
	}

	/**
	 * One warning per code: what happened to the text is told, not every place of it.
	 *
	 * @param list<Violation> $violations
	 * @return list<EditWarning>
	 */
	private static function warnings(array $violations): array
	{
		$byCode = [];
		foreach ($violations as $violation)
		{
			$warning = EditWarning::fromViolation($violation);
			$byCode[$warning->code] ??= $warning;
		}

		return array_values($byCode);
	}
}
