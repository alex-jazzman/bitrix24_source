<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Dto;

use Bitrix\Rest\V3\Dto\Dto;

// A top-level block whose markdown does not stand for what the editor holds (an image, a video embed,
// an aligned heading). An edit by content has to leave such a block alone.
class OpaqueBlockDto extends Dto
{
	// Position of the block among the top-level blocks of the document, from 0.
	public int $index;

	public string $nodeType;

	// The start of the block's markdown, whitespace collapsed.
	public string $excerpt;

	// Why the block is not lossless: NODE_OUTSIDE_CORE, LOSSY_ATTR, ROUNDTRIP_MISMATCH... with an optional
	// detail after a colon.
	public array $reasons;
}
