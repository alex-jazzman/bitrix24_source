<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditException;

/**
 * The markdown is too big or too tangled to be turned into a document within the limits of the parser.
 * Nothing of it is parsed: the caller either refuses the edit or leaves the text alone.
 */
final class MarkdownTooComplexException extends EditException
{
	public const CODE = EditErrorCode::MARKDOWN_TOO_COMPLEX;

	public const REASON_SIZE = 'size';
	public const REASON_BLOCKS = 'blocks';
	public const REASON_NODES = 'nodes';
	public const REASON_WORK = 'work';
	public const REASON_MEMORY = 'memory';

	/**
	 * @param string $reason one of the REASON_ constants
	 * @param int $limit the limit that was exceeded, in the unit of the reason: bytes of the text for size, blocks,
	 * nodes, steps or bytes of inline work for work, bytes of memory growth for memory
	 */
	public static function create(string $reason, int $limit): self
	{
		return new self(
			self::CODE,
			'The markdown is too large or too complex to be parsed.',
			['reason' => $reason, 'limit' => $limit],
		);
	}

	public function getReason(): string
	{
		return (string)($this->getContext()['reason'] ?? '');
	}
}
