<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Response;

use Bitrix\Note\Infrastructure\Rest\V3\Dto\DocumentContentEditDto;
use Bitrix\Rest\V3\Interaction\Response\ResponseWithRelations;

/**
 * The text after an edit is the content of the document: under a grant restricted to fields the response keeps only
 * the allowed ones, as the one of note.document.content.get does.
 */
class EditDocumentContentResponse extends ResponseWithRelations
{
	public function __construct(public DocumentContentEditDto $item)
	{
	}
}
