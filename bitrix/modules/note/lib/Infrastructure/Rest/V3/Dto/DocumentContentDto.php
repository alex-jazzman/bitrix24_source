<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Dto;

use Bitrix\Note\Infrastructure\Rest\V3\Access\ContentFieldAccessProvider;
use Bitrix\Rest\V3\Attribute\ElementType;
use Bitrix\Rest\V3\Attribute\FieldAccess;
use Bitrix\Rest\V3\Dto\Dto;
use Bitrix\Rest\V3\Dto\DtoCollection;

#[FieldAccess(ContentFieldAccessProvider::class)]
class DocumentContentDto extends Dto
{
	public int $id;

	// What the server renders from the current state of the document; for a document without one,
	// from its stored text.
	public string $markdown;

	// False when some block is not fully expressed by markdown: see opaqueBlocks.
	public bool $lossless;

	#[ElementType(OpaqueBlockDto::class)]
	public ?DtoCollection $opaqueBlocks;
}
