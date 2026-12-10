<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Dto;

use Bitrix\Note\Infrastructure\Rest\V3\Access\ContentFieldAccessProvider;
use Bitrix\Rest\V3\Attribute\ElementType;
use Bitrix\Rest\V3\Attribute\FieldAccess;
use Bitrix\Rest\V3\Dto\Dto;
use Bitrix\Rest\V3\Dto\DtoCollection;

#[FieldAccess(ContentFieldAccessProvider::class)]
class DocumentContentEditDto extends Dto
{
	public int $id;

	// False when the edits gave the same document: nothing was written.
	public bool $changed;

	// The text after the edit, lines co-authors wrote meanwhile included: what note.document.content.get gives next.
	public string $markdown;

	public bool $lossless;

	#[ElementType(OpaqueBlockDto::class)]
	public ?DtoCollection $opaqueBlocks;

	#[ElementType(ContentEditWarningDto::class)]
	public ?DtoCollection $warnings;
}
