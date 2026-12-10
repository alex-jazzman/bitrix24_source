<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Transformer\Landing;

/**
 * A file imported into an article went past a limit of {@see HtmlToMarkdown} while it was read: the reading stops
 * instead of running out of memory or time.
 */
final class HtmlImportLimitException extends \RuntimeException
{
	/** Elements nested deeper than {@see HtmlToMarkdown::MAX_FILE_DEPTH}. */
	public const DEPTH = 'DEPTH';
	/** The deadline passed. */
	public const TIME = 'TIME';
	/** The markdown grew past the bytes it may have. */
	public const SIZE = 'SIZE';
	/** A pattern gave up on the markup: what it was to strip would reach the parser. */
	public const PATTERN = 'PATTERN';

	public function __construct(private readonly string $limit)
	{
		parent::__construct('The file is past the limit: ' . $limit);
	}

	public function getLimit(): string
	{
		return $this->limit;
	}
}
