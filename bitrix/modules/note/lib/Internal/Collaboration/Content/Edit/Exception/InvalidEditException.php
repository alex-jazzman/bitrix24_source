<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;
use Bitrix\Note\Internal\Collaboration\Content\InvalidTreeException;

final class InvalidEditException extends EditException
{
	/**
	 * @param string|null $field path of the offending field, e.g. "edits[2].old"
	 */
	public static function invalid(string $message, ?int $editIndex = null, ?string $field = null): self
	{
		$context = [];
		if ($editIndex !== null)
		{
			$context['editIndex'] = $editIndex;
		}
		if ($field !== null)
		{
			$context['field'] = $field;
		}

		return new self(EditErrorCode::EDIT_INVALID, $message, $context);
	}

	/**
	 * @param string|null $field the part of the request that is too large, null for the text of the result
	 */
	public static function markdownTooLarge(int $limit, ?string $field = null): self
	{
		$context = ['limit' => $limit];
		if ($field !== null)
		{
			$context['field'] = $field;
		}

		return new self(EditErrorCode::MARKDOWN_TOO_LARGE, 'The markdown is larger than the limit.', $context);
	}

	/**
	 * The markdown of an edit became a tree the schema of the editor does not accept.
	 */
	public static function invalidTree(InvalidTreeException $exception): self
	{
		$violations = [];
		foreach ($exception->violations as $violation)
		{
			$violations[] = ['code' => $violation->code, 'message' => $violation->message, 'path' => $violation->path];
		}

		return new self(
			EditErrorCode::EDIT_INVALID,
			'The markdown of an edit does not fit the schema of the document.',
			['violations' => $violations],
			$exception,
		);
	}
}
