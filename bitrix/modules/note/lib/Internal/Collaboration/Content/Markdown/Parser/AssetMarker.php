<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The attachment marker `[[image fileId=3 width=50]]` and its relatives: reads it into the node of the
 * attachment, or tells that the text is not a marker.
 */
final class AssetMarker
{
	/** The frame height of an expanded file, px: written as up to five digits, read clamped into this range. */
	public const HEIGHT_MIN = 160;
	public const HEIGHT_MAX = 2000;

	private const NODE_TYPES = [
		'image' => 'imageAttachment',
		'file' => 'fileAttachment',
		'video' => 'video',
	];

	/**
	 * A line that is nothing but a marker (up to three leading spaces, trailing whitespace).
	 *
	 * @return array<string, mixed>|null
	 */
	public static function fromLine(string $line): ?array
	{
		$start = strspn($line, ' ');
		if ($start > 3 || ($line[$start] ?? '') !== '[')
		{
			return null;
		}

		$tail = rtrim($line, " \t");
		if (!str_ends_with($tail, ']]'))
		{
			return null;
		}

		$found = self::at($tail, $start);

		return $found !== null && $found[1] === strlen($tail) - $start ? $found[0] : null;
	}

	/**
	 * @return array{0: array<string, mixed>, 1: int}|null the node and the length of the marker at the offset
	 */
	public static function at(string $text, int $offset): ?array
	{
		if (substr($text, $offset, 2) !== '[[')
		{
			return null;
		}

		$end = strpos($text, ']]', $offset + 2);
		if ($end === false)
		{
			return null;
		}

		$node = self::read(substr($text, $offset + 2, $end - $offset - 2));

		return $node === null ? null : [$node, $end + 2 - $offset];
	}

	/**
	 * @return array<string, mixed>|null
	 */
	private static function read(string $inner): ?array
	{
		$disk = false;
		if (str_starts_with($inner, 'disk '))
		{
			$disk = true;
			$inner = substr($inner, 5);
		}

		$space = strpos($inner, ' ');
		if ($space === false)
		{
			return null;
		}

		$kind = substr($inner, 0, $space);
		if (!isset(self::NODE_TYPES[$kind]))
		{
			return null;
		}

		$attributes = substr($inner, $space + 1);
		if ($attributes === '' || $attributes[0] === ' ' || $attributes[0] === "\t")
		{
			return null;
		}

		$identity = $disk ? 'objectId' : 'fileId';
		$id = null;
		$width = null;
		$align = null;
		$view = null;
		$height = null;
		foreach (preg_split('/[ \t]+/', $attributes) as $pair)
		{
			$eq = strpos($pair, '=');
			if ($eq === false || $eq === strlen($pair) - 1)
			{
				return null;
			}

			$key = substr($pair, 0, $eq);
			$value = substr($pair, $eq + 1);
			if ($key === $identity)
			{
				if ($id !== null)
				{
					return null;
				}
				$id = self::positiveInteger($value);
				if ($id === null)
				{
					return null;
				}
			}
			elseif ($key === 'width')
			{
				$width = self::width($value);
				if ($width === null)
				{
					return null;
				}
			}
			elseif ($key === 'align')
			{
				if ($value !== 'left' && $value !== 'right' && $value !== 'center')
				{
					return null;
				}
				$align = $value === 'center' ? null : $value;
			}
			elseif ($key === 'view')
			{
				if ($value !== 'full')
				{
					return null;
				}
				$view = $value;
			}
			elseif ($key === 'height')
			{
				if (preg_match('/^[1-9][0-9]{0,4}$/D', $value) !== 1)
				{
					return null;
				}
				$height = min(max((int)$value, self::HEIGHT_MIN), self::HEIGHT_MAX);
			}
			else
			{
				return null;
			}
		}

		if ($id === null)
		{
			return null;
		}

		$attrs = [
			'fileId' => $disk ? null : $id,
			'diskObjectId' => $disk ? $id : null,
			'documentId' => null,
			'name' => null,
			'size' => null,
			'mimeType' => null,
		];
		if ($kind !== 'file')
		{
			$attrs['width'] = $width;
			$attrs['align'] = $align;
		}
		else
		{
			// Only an own file has a display mode and an align; a file of Disk reads both and drops them.
			$attrs['view'] = $disk ? null : $view;
			$attrs['width'] = $width;
			$attrs['height'] = $disk ? null : $height;
			$attrs['align'] = $disk ? null : $align;
		}

		return ['type' => self::NODE_TYPES[$kind], 'attrs' => $attrs];
	}

	/**
	 * An integer above zero the way a double-precision number holds it.
	 */
	public static function positiveInteger(string $digits): int|float|null
	{
		if ($digits === '' || strspn($digits, '0123456789') !== strlen($digits))
		{
			return null;
		}

		$digits = ltrim($digits, '0');
		if ($digits === '')
		{
			return null;
		}

		if (strlen($digits) < 16)
		{
			return (int)$digits;
		}

		$number = (float)$digits;
		if ($number < 9.2e18)
		{
			return (int)$number;
		}

		return $number;
	}

	private static function width(string $value): int|float|null
	{
		if (preg_match('/^\+?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/D', $value) === 1)
		{
			$number = (float)$value;
		}
		elseif (preg_match('/^0[xX]([0-9a-fA-F]+)$/D', $value, $match) === 1)
		{
			$number = hexdec($match[1]);
		}
		elseif (preg_match('/^0[bB]([01]+)$/D', $value, $match) === 1)
		{
			$number = bindec($match[1]);
		}
		elseif (preg_match('/^0[oO]([0-7]+)$/D', $value, $match) === 1)
		{
			$number = octdec($match[1]);
		}
		else
		{
			return null;
		}

		if (!is_finite((float)$number) || $number <= 0)
		{
			return null;
		}

		$number = min(100.0, floor($number * 100 + 0.5) / 100);

		return $number == floor($number) ? (int)$number : $number;
	}
}
