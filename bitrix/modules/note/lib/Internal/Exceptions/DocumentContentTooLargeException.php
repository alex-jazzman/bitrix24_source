<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * The content of the document is too big to be read or built on the server within the budget of a request: the
 * snapshot with the journal, or the stored markdown of a document without a Yjs state, or the memory the work on
 * them takes. The editor itself has no such limit.
 */
final class DocumentContentTooLargeException extends \RuntimeException
{
	public const REASON_JOURNAL_ROWS = 'journal_rows';
	public const REASON_INPUT_BYTES = 'input_bytes';
	public const REASON_MARKDOWN_BYTES = 'markdown_bytes';
	public const REASON_MEMORY_BYTES = 'memory_bytes';

	public function __construct(
		private readonly string $reason,
		private readonly int $limit,
		?\Throwable $previous = null,
	)
	{
		parent::__construct('Document content is too large to read (' . $reason . ' > ' . $limit . ')', 0, $previous);
	}

	public function getReason(): string
	{
		return $this->reason;
	}

	public function getLimit(): int
	{
		return $this->limit;
	}
}
