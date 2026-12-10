<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\InvalidEditException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;

/**
 * The request of note.document.content.edit: either the edits of the text or the whole new text.
 */
final class EditSet
{
	public const MAX_EDITS = 50;

	private const EDIT_KEYS = ['old', 'new', 'replaceAll'];

	/**
	 * @param list<TextEdit> $edits
	 */
	private function __construct(
		private readonly array $edits,
		private readonly ?string $markdown,
	)
	{
	}

	/**
	 * @param mixed $edits decoded "edits" of the request, null when it is not sent
	 * @param mixed $markdown "markdown" of the request, null when it is not sent
	 * @param int $maxBytes limit of the markdown, of all the "old" texts together and of all the "new" ones
	 * @throws InvalidEditException
	 */
	public static function fromRequest(mixed $edits, mixed $markdown, int $maxBytes = ParseBudget::MAX_BYTES): self
	{
		if (($edits === null) === ($markdown === null))
		{
			throw InvalidEditException::invalid('Exactly one of "edits" and "markdown" is required.');
		}

		if ($markdown !== null)
		{
			$text = TextNormalizer::unifyLineEndings(self::requireString($markdown, 'markdown', null));
			if (strlen($text) > $maxBytes)
			{
				throw InvalidEditException::markdownTooLarge($maxBytes, 'markdown');
			}

			return new self([], $text);
		}

		if (!is_array($edits) || $edits === [] || !array_is_list($edits) || count($edits) > self::MAX_EDITS)
		{
			throw InvalidEditException::invalid(
				'"edits" must be a list of 1 to ' . self::MAX_EDITS . ' edits.',
				field: 'edits',
			);
		}

		$result = [];
		$oldBytes = 0;
		$newBytes = 0;
		foreach ($edits as $index => $item)
		{
			$edit = self::parseEdit($item, $index);
			$oldBytes += strlen($edit->old);
			$newBytes += strlen($edit->new);
			if ($oldBytes > $maxBytes)
			{
				throw InvalidEditException::markdownTooLarge($maxBytes, 'edits[].old');
			}
			if ($newBytes > $maxBytes)
			{
				throw InvalidEditException::markdownTooLarge($maxBytes, 'edits[].new');
			}
			$result[] = $edit;
		}

		return new self($result, null);
	}

	public function isWholeText(): bool
	{
		return $this->markdown !== null;
	}

	/**
	 * @return list<TextEdit> empty for the replacement of the whole text
	 */
	public function getEdits(): array
	{
		return $this->edits;
	}

	/**
	 * The whole new text, null for the edits.
	 */
	public function getMarkdown(): ?string
	{
		return $this->markdown;
	}

	private static function parseEdit(mixed $item, int $index): TextEdit
	{
		$field = "edits[{$index}]";
		if (!is_array($item) || ($item !== [] && array_is_list($item)))
		{
			throw InvalidEditException::invalid('An edit must be an object.', $index, $field);
		}

		foreach (array_keys($item) as $key)
		{
			if (!in_array($key, self::EDIT_KEYS, true))
			{
				throw InvalidEditException::invalid('Unknown field of an edit.', $index, "{$field}.{$key}");
			}
		}

		$old = TextNormalizer::unifyLineEndings(self::requireString($item['old'] ?? null, "{$field}.old", $index));
		if (TextNormalizer::normalizeFind($old) === '')
		{
			throw InvalidEditException::invalid('The "old" text must not be blank.', $index, "{$field}.old");
		}

		$new = TextNormalizer::unifyLineEndings(self::requireString($item['new'] ?? null, "{$field}.new", $index));

		$replaceAll = $item['replaceAll'] ?? false;
		if (!is_bool($replaceAll))
		{
			throw InvalidEditException::invalid('"replaceAll" must be a boolean.', $index, "{$field}.replaceAll");
		}

		return new TextEdit($old, $new, $replaceAll);
	}

	private static function requireString(mixed $value, string $field, ?int $index): string
	{
		if (!is_string($value))
		{
			throw InvalidEditException::invalid("\"{$field}\" must be a string.", $index, $field);
		}

		if (!mb_check_encoding($value, 'UTF-8'))
		{
			throw InvalidEditException::invalid("\"{$field}\" must be valid UTF-8.", $index, $field);
		}

		return $value;
	}
}
