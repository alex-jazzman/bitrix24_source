<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Config\Feature;

use Bitrix\Main\Config\Feature\AbstractFlag;

/**
 * REST access to the content of a document rendered on the server: note.document.content.get and
 * note.document.content.edit. On by default and kept as a way to switch them off: while it is off the methods
 * answer as methods that do not exist and the journal compaction agent does nothing.
 */
final class RestContentEdit extends AbstractFlag
{
	public function enabledByDefault(): bool
	{
		return true;
	}
}
