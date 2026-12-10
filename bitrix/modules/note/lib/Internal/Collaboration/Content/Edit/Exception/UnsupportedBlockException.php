<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;

/**
 * The edit would change a block whose markdown does not stand for its content: such a block may be kept or
 * removed as a whole, never rewritten.
 */
final class UnsupportedBlockException extends EditException
{
	public static function create(string $nodeType, int $blockIndex): self
	{
		return new self(
			EditErrorCode::BLOCK_UNSUPPORTED,
			"The edit changes the block \"{$nodeType}\" (index {$blockIndex}) that cannot be edited as markdown.",
			['blockIndex' => $blockIndex, 'nodeType' => $nodeType],
		);
	}
}
