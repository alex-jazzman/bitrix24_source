<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseWarning;
use Bitrix\Note\Internal\Collaboration\Content\Violation;

/**
 * What the edit did to the markdown of a request to make it a document: not an error, the caller is told
 * that the result is not exactly what was written.
 */
final class EditWarning
{
	/** A block does not fit the schema and became a paragraph with its text. */
	public const DEGRADED_TO_PARAGRAPH = 'DEGRADED_TO_PARAGRAPH';
	public const BLOCK_DROPPED = 'BLOCK_DROPPED';
	public const INVALID_UTF8 = 'INVALID_UTF8';
	public const PARTIALLY_PARSED = 'PARTIALLY_PARSED';
	public const LINK_DROPPED = 'LINK_DROPPED';
	public const FILE_NOT_ACCESSIBLE = 'FILE_NOT_ACCESSIBLE';

	/**
	 * @param int|null $editIndex position of the edit in the request, null for the replacement of the whole text
	 */
	public function __construct(
		public readonly string $code,
		public readonly ?string $message = null,
		public readonly ?int $editIndex = null,
	)
	{
	}

	public static function fromViolation(Violation $violation): self
	{
		$code = match ($violation->code)
		{
			ParseWarning::BLOCK_DROPPED => self::BLOCK_DROPPED,
			ParseWarning::INVALID_UTF8 => self::INVALID_UTF8,
			ParseWarning::PARTIALLY_PARSED => self::PARTIALLY_PARSED,
			ParseWarning::LINK_DROPPED => self::LINK_DROPPED,
			ParseWarning::FILE_NOT_ACCESSIBLE => self::FILE_NOT_ACCESSIBLE,
			default => self::DEGRADED_TO_PARAGRAPH,
		};

		return new self($code, $violation->message);
	}

	public function withEditIndex(?int $editIndex): self
	{
		return new self($this->code, $this->message, $editIndex);
	}
}
