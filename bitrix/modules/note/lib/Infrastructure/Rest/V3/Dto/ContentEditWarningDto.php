<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Dto;

use Bitrix\Rest\V3\Dto\Dto;

// What the server did to the markdown of an edit to make it a document.
class ContentEditWarningDto extends Dto
{
	// Position of the edit in the request, from 0; null for the replacement of the whole text.
	public ?int $editIndex;

	// DEGRADED_TO_PARAGRAPH, BLOCK_DROPPED, INVALID_UTF8, PARTIALLY_PARSED, LINK_DROPPED, FILE_NOT_ACCESSIBLE.
	public string $code;

	public ?string $message;
}
