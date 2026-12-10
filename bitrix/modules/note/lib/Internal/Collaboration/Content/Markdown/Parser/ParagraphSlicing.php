<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The editor cuts a paragraph with line breaks in front of an attachment marker (`[[`) or a callout marker
 * (`:::type`) that stands in a few positions; the same text must give the same document here.
 */
final class ParagraphSlicing
{
	/**
	 * The length of the character at the offset when it is from the basic plane, 0 otherwise.
	 */
	public static function charLength(string $line, int $offset): int
	{
		if ($offset >= strlen($line))
		{
			return 0;
		}

		$byte = ord($line[$offset]);
		if ($byte < 0x80)
		{
			return 1;
		}

		return $byte < 0xE0 ? 2 : ($byte < 0xF0 ? 3 : 0);
	}

	/**
	 * Puts the line breaks in the text of a paragraph.
	 *
	 * @param array<int, true> $keep the numbers of the lines that stay as they are
	 */
	public static function apply(string $text, array $keep = []): string
	{
		if (!str_contains($text, '[[') && !str_contains($text, ':::'))
		{
			return $text;
		}

		$lines = explode("\n", $text);
		$lines[0] = self::firstLine($lines[0]);
		for ($i = 1, $count = count($lines); $i < $count; $i++)
		{
			if (!isset($keep[$i]))
			{
				$lines[$i] = self::nextLine($lines[$i]);
			}
		}

		return implode("\n", $lines);
	}

	private static function nextLine(string $line): string
	{
		$spaces = strspn($line, ' ');
		if ($spaces <= 3 && substr($line, $spaces, 2) === '[[')
		{
			$brackets = strspn($line, '[', $spaces);
			if ($spaces > 0 || $brackets >= 3)
			{
				return str_repeat(" \n", $spaces) . str_repeat("[\n", $brackets - 2)
					. substr($line, $spaces + $brackets - 2);
			}

			return $line;
		}

		$white = strspn($line, " \t");
		if (
			$white > 0
			&& substr($line, $white, 3) === ':::'
			&& LineTools::calloutTypeAt($line, $white + 3) !== null
		)
		{
			return self::chainTail(substr($line, 0, $white)) . substr($line, $white);
		}

		return $line;
	}

	/**
	 * What is left of the blanks between a character and a callout marker once the marker is cut off the text.
	 */
	private static function chainTail(string $chain): string
	{
		$length = strlen($chain);
		if ($length === 0)
		{
			return '';
		}
		if ($length <= 3 && strspn($chain, ' ') === $length)
		{
			return str_repeat(" \n", $length);
		}
		if ($chain[0] === "\t")
		{
			return substr($chain, 1);
		}

		return substr($chain, min(strspn($chain, ' '), 4));
	}

	private static function firstLine(string $line): string
	{
		$out = '';
		$position = 0;
		while (true)
		{
			$size = self::charLength($line, $position);
			if ($size === 0)
			{
				break;
			}
			$spaces = strspn($line, ' ', $position + $size);
			if ($spaces > 3 || substr($line, $position + $size + $spaces, 2) !== '[[')
			{
				break;
			}
			$out .= substr($line, $position, $size) . "\n" . str_repeat(" \n", $spaces);
			$position += $size + $spaces;
		}

		if ($position > 0)
		{
			return $out . substr($line, $position);
		}

		$size = self::charLength($line, 0);
		if ($size === 0)
		{
			return $line;
		}
		$white = strspn($line, " \t", $size);
		if (
			substr($line, $size + $white, 3) !== ':::'
			|| LineTools::calloutTypeAt($line, $size + $white + 3) === null
		)
		{
			return $line;
		}

		return substr($line, 0, $size) . "\n" . self::chainTail(substr($line, $size, $white))
			. substr($line, $size + $white);
	}
}
