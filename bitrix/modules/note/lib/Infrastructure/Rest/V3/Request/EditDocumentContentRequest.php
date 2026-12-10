<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Request;

use Bitrix\Rest\V3\Interaction\Request\Request;

/**
 * A verb of its own rather than a change of the fields of the document, so it takes its arguments flat. Both are
 * taken as they come: the shape of the edits is checked by the command, with the position of the offending one
 * in the answer.
 */
class EditDocumentContentRequest extends Request
{
	public int $id;

	/** From 1 to 50 edits {old, new, replaceAll?}, matched against one text and applied together or not at all. */
	public mixed $edits = null;

	/** The new text of the whole document, instead of the edits. */
	public mixed $markdown = null;
}
