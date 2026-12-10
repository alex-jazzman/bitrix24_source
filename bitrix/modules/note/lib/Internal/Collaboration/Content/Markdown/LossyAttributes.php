<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;

/**
 * Attributes the markdown form drops. A block that holds one of them with a value other than the default of
 * the schema cannot be rewritten from its markdown without losing it (what `@tiptap/markdown` of the
 * editor does not write or does not read back). Attributes the renderer writes in a form the parser reads back
 * are not here; `width` and `align` of the attachments and the cell `align` depend on the value and are
 * decided where they are written.
 */
final class LossyAttributes
{
	/**
	 * Node type => attributes. The global `textAlign` and the UI state `collapsed` are never written, the type of
	 * an ordered list is written as the marker and not read back, the cell attributes have no place in a GFM table.
	 *
	 * @var array<string, list<string>>
	 */
	private const NODES = [
		'paragraph' => ['textAlign'],
		'heading' => ['textAlign', 'collapsed'],
		'orderedList' => ['type'],
		'tableCell' => ['colspan', 'rowspan', 'colwidth', 'backgroundColor'],
		'tableHeader' => ['colspan', 'rowspan', 'colwidth', 'backgroundColor'],
	];

	/**
	 * Mark type => attributes: the link is written with its address and title only, the highlight without a colour.
	 *
	 * @var array<string, list<string>>
	 */
	private const MARKS = [
		'link' => ['target', 'rel', 'class'],
		'highlight' => ['color'],
	];

	/** attributes shared by several nodes that are named without the owner */
	private const GLOBAL = ['textAlign'];

	/**
	 * @param array<string, mixed> $attrs normalized attributes of the node or the mark
	 * @return list<string> reasons, one per attribute that has a non-default value
	 */
	public static function reasons(DocumentSchema $schema, string $owner, array $attrs, bool $isMark = false): array
	{
		$names = ($isMark ? self::MARKS : self::NODES)[$owner] ?? [];
		if ($names === [])
		{
			return [];
		}

		$specs = $isMark ? $schema->getMarkSpec($owner)?->attrs : $schema->getNodeSpec($owner)?->attrs;
		$reasons = [];
		foreach ($names as $name)
		{
			$default = ($specs[$name] ?? null)?->default;
			// Yjs keeps no null: it reads as the default, so does it here
			$value = $attrs[$name] ?? $default;
			if ($value !== $default)
			{
				$reasons[] = self::reason($owner, $name);
			}
		}

		return $reasons;
	}

	public static function reason(string $owner, string $attr): string
	{
		return LossReason::of(
			LossReason::LOSSY_ATTR,
			in_array($attr, self::GLOBAL, true) ? $attr : $owner . '.' . $attr,
		);
	}
}
