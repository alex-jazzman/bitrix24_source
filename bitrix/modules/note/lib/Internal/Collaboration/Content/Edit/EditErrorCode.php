<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

final class EditErrorCode
{
	/** The request is malformed: no edits and no markdown or both, an empty "old", a field of a wrong type. */
	public const EDIT_INVALID = 'NOTE_CONTENT_EDIT_INVALID';
	public const MATCH_NOT_FOUND = 'NOTE_CONTENT_MATCH_NOT_FOUND';
	public const MATCH_AMBIGUOUS = 'NOTE_CONTENT_MATCH_AMBIGUOUS';
	public const EDITS_OVERLAP = 'NOTE_CONTENT_EDITS_OVERLAP';
	public const BLOCK_UNSUPPORTED = 'NOTE_CONTENT_BLOCK_UNSUPPORTED';
	public const MARKDOWN_TOO_LARGE = 'NOTE_MARKDOWN_TOO_LARGE';
	public const MARKDOWN_TOO_COMPLEX = 'NOTE_CONTENT_MARKDOWN_TOO_COMPLEX';
	public const PATCH_TOO_LARGE = 'NOTE_CONTENT_PATCH_TOO_LARGE';
}
