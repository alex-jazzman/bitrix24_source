<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The attachment with its attributes `![label](url){fileId=3 documentId=7 type="image" name="a.png" ...}`: what
 * the import wrote before the marker {@see AssetMarker} and still writes into a cell of a table. The kind and the file
 * come from the attributes, the address is left out and the label is the name when the attributes have none.
 */
final class EnrichedAsset
{
	private const NODE_TYPES = [
		'image' => 'imageAttachment',
		'file' => 'fileAttachment',
		'video' => 'video',
	];

	// the label may hold brackets in pairs, as the name of a file `Scan [final].pdf` does
	private const PATTERN = '/!?\[((?:[^\[\]\n]|\[[^\[\]\n]*\])*)\]\([^)\n]+\)\{([^}\n]*)\}/A';
	private const ATTRIBUTE_PATTERN = '/([A-Za-z]+)=("[^"]*"|[^\s"]+)/';
	private const NUMBER_PATTERN = '/^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/D';

	/**
	 * A line that is nothing but the attachment (up to three leading spaces, trailing whitespace).
	 *
	 * @return array<string, mixed>|false|null the node; false when the attributes name no kind of attachment
	 */
	public static function fromLine(string $line): array|false|null
	{
		$start = strspn($line, ' ');
		$char = $line[$start] ?? '';
		if ($start > 3 || ($char !== '[' && $char !== '!'))
		{
			return null;
		}

		$tail = rtrim($line, " \t");
		if (!str_ends_with($tail, '}') || preg_match(self::PATTERN, $tail, $match, 0, $start) !== 1)
		{
			return null;
		}
		if ($start + strlen($match[0]) !== strlen($tail))
		{
			return null;
		}

		return self::read($match[2], $match[1], false) ?? false;
	}

	/**
	 * The attachment at the offset of the text of a cell: it needs the number of its file.
	 *
	 * @return array{0: array<string, mixed>, 1: int}|null the node and the length of its text at the offset
	 */
	public static function at(string $text, int $offset): ?array
	{
		if (preg_match(self::PATTERN, $text, $match, 0, $offset) !== 1)
		{
			return null;
		}

		$node = self::read($match[2], $match[1], true);

		return $node === null ? null : [$node, strlen($match[0])];
	}

	/**
	 * @return array<string, mixed>|null
	 */
	private static function read(string $attributes, string $missingName, bool $inCell): ?array
	{
		preg_match_all(self::ATTRIBUTE_PATTERN, $attributes, $pairs, PREG_SET_ORDER);
		$values = [];
		foreach ($pairs as [, $key, $value])
		{
			$values[$key] ??= str_starts_with($value, '"') ? substr($value, 1, -1) : $value;
		}

		$kind = $values['type'] ?? null;
		if (!isset(self::NODE_TYPES[$kind]))
		{
			return null;
		}

		$fileId = $values['fileId'] ?? '';
		if ($inCell && ($fileId === '' || strspn($fileId, '0123456789') !== strlen($fileId)))
		{
			return null;
		}

		$attrs = [
			'fileId' => self::number($fileId),
			'diskObjectId' => null,
			'documentId' => self::number($values['documentId'] ?? null),
			'name' => $values['name'] ?? $missingName,
			'size' => self::number($values['size'] ?? null),
			'mimeType' => $values['mimeType'] ?? null,
		];
		if ($kind !== 'file')
		{
			$attrs['width'] = null;
			$attrs['align'] = null;
		}

		return ['type' => self::NODE_TYPES[$kind], 'attrs' => $attrs];
	}

	/**
	 * A decimal number as the editor reads a value into one, null for any other text.
	 */
	private static function number(?string $value): int|float|null
	{
		if ($value === null || preg_match(self::NUMBER_PATTERN, $value) !== 1)
		{
			return null;
		}

		$number = (float)$value;
		if (!is_finite($number))
		{
			return null;
		}

		return $number == floor($number) && abs($number) < 9.2e18 ? (int)$number : $number;
	}
}
