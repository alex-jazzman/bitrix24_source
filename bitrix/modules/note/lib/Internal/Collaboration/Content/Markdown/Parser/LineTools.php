<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Tests of single lines of the block grammar: indentation, headings, fences, thematic breaks, list markers,
 * the html lines that cut a paragraph. Everything works on a line without its line break and does no
 * backtracking over the length of the line.
 */
final class LineTools
{
	public const CALLOUT_TYPES = ['info' => true, 'success' => true, 'warning' => true, 'tip' => true, 'zefir' => true];

	private const BLOCK_TAGS = [
		'address' => 1, 'article' => 1, 'aside' => 1, 'base' => 1, 'basefont' => 1, 'blockquote' => 1, 'body' => 1,
		'caption' => 1, 'center' => 1, 'col' => 1, 'colgroup' => 1, 'dd' => 1, 'details' => 1, 'dialog' => 1,
		'dir' => 1, 'div' => 1, 'dl' => 1, 'dt' => 1, 'fieldset' => 1, 'figcaption' => 1, 'figure' => 1, 'footer' => 1,
		'form' => 1, 'frame' => 1, 'frameset' => 1, 'h1' => 1, 'h2' => 1, 'h3' => 1, 'h4' => 1, 'h5' => 1, 'h6' => 1,
		'head' => 1, 'header' => 1, 'hr' => 1, 'html' => 1, 'iframe' => 1, 'legend' => 1, 'li' => 1, 'link' => 1,
		'main' => 1, 'menu' => 1, 'menuitem' => 1, 'meta' => 1, 'nav' => 1, 'noframes' => 1, 'ol' => 1, 'optgroup' => 1,
		'option' => 1, 'p' => 1, 'param' => 1, 'search' => 1, 'section' => 1, 'summary' => 1, 'table' => 1,
		'tbody' => 1, 'td' => 1, 'tfoot' => 1, 'th' => 1, 'thead' => 1, 'title' => 1, 'tr' => 1, 'track' => 1,
		'ul' => 1,
	];

	public static function isBlank(string $line): bool
	{
		return $line === '' || strspn($line, " \t") === strlen($line);
	}

	/**
	 * Width of the leading whitespace in columns, a tab goes to the next multiple of four.
	 *
	 * @param int $bytes how many bytes the whitespace takes
	 */
	public static function indent(string $line, ?int &$bytes = null): int
	{
		$bytes = strspn($line, " \t");
		if ($bytes === 0)
		{
			return 0;
		}

		$whitespace = substr($line, 0, $bytes);
		if (!str_contains($whitespace, "\t"))
		{
			return $bytes;
		}

		$column = 0;
		for ($i = 0; $i < $bytes; $i++)
		{
			$column += $whitespace[$i] === "\t" ? 4 - $column % 4 : 1;
		}

		return $column;
	}

	/**
	 * Takes the code indent off a line once: a run of up to four leading spaces or a single leading tab. What
	 * follows it, a tab after the spaces or spaces after the tab, stays.
	 */
	public static function stripCodeIndent(string $line): string
	{
		$first = $line[0] ?? '';
		if ($first === "\t")
		{
			return (string)substr($line, 1);
		}
		if ($first !== ' ')
		{
			return $line;
		}

		return (string)substr($line, min(4, strspn($line, ' ')));
	}

	/**
	 * Removes up to $columns columns of the leading whitespace, a tab that is cut in the middle leaves spaces.
	 */
	public static function stripIndent(string $line, int $columns): string
	{
		if ($columns <= 0)
		{
			return $line;
		}

		$length = strlen($line);
		$position = 0;
		$column = 0;
		while ($position < $length && $column < $columns)
		{
			$char = $line[$position];
			if ($char === ' ')
			{
				$column++;
				$position++;
			}
			elseif ($char === "\t")
			{
				$width = 4 - $column % 4;
				if ($column + $width > $columns)
				{
					return str_repeat(' ', $column + $width - $columns) . substr($line, $position + 1);
				}
				$column += $width;
				$position++;
			}
			else
			{
				break;
			}
		}

		return $position === 0 ? $line : (string)substr($line, $position);
	}

	/**
	 * @return array{0: int, 1: string}|null level and text of an ATX heading
	 */
	public static function atxHeading(string $line): ?array
	{
		$start = strspn($line, ' ');
		if ($start > 3 || ($line[$start] ?? '') !== '#')
		{
			return null;
		}

		$run = strspn($line, '#', $start);
		if ($run > 6)
		{
			return null;
		}

		$after = $start + $run;
		$next = $line[$after] ?? '';
		if ($next !== '' && $next !== ' ' && $next !== "\t")
		{
			return null;
		}

		$text = trim((string)substr($line, $after), " \t");
		if ($text !== '')
		{
			$core = rtrim($text, '#');
			if ($core === '')
			{
				$text = '';
			}
			elseif ($core !== $text)
			{
				$last = $core[strlen($core) - 1];
				if ($last === ' ' || $last === "\t")
				{
					$text = rtrim($core, " \t");
				}
			}
		}

		return [$run, $text];
	}

	public static function isThematicBreak(string $line): bool
	{
		$start = strspn($line, ' ');
		if ($start > 3)
		{
			return false;
		}

		$char = $line[$start] ?? '';
		if ($char !== '-' && $char !== '*' && $char !== '_')
		{
			return false;
		}

		if (strspn($line, $char . " \t", $start) !== strlen($line) - $start)
		{
			return false;
		}

		return substr_count($line, $char) >= 3;
	}

	/**
	 * Level of a setext underline: 1 for `=`, 2 for `-`, 0 when the line is not one.
	 *
	 * @param bool $tabs a tab may end the line: the content of an item has its tabs turned into spaces
	 */
	public static function setextUnderline(string $line, bool $tabs = false): int
	{
		$start = strspn($line, ' ');
		if ($start > 3)
		{
			return 0;
		}

		$char = $line[$start] ?? '';
		if ($char !== '=' && $char !== '-')
		{
			return 0;
		}

		$run = strspn($line, $char, $start);
		$tail = $start + $run;
		if ($tail < strlen($line) && strspn($line, $tabs ? " \t" : " ", $tail) !== strlen($line) - $tail)
		{
			return 0;
		}

		return $char === '=' ? 1 : 2;
	}

	/**
	 * @return array{0: string, 1: int, 2: string, 3: int}|null fence character, its length, the info string, the indent
	 */
	public static function fenceOpening(string $line): ?array
	{
		$start = strspn($line, ' ');
		if ($start > 3)
		{
			return null;
		}

		$char = $line[$start] ?? '';
		if ($char !== '`' && $char !== '~')
		{
			return null;
		}

		$run = strspn($line, $char, $start);
		if ($run < 3)
		{
			return null;
		}

		$info = trim((string)substr($line, $start + $run), " \t");
		if ($char === '`' && str_contains($info, '`'))
		{
			return null;
		}

		return [$char, $run, $info, $start];
	}

	public static function closesFence(string $line, string $char, int $length): bool
	{
		$start = strspn($line, ' ');
		if ($start > 3 || ($line[$start] ?? '') !== $char)
		{
			return false;
		}

		$run = strspn($line, $char, $start);
		if ($run < $length)
		{
			return false;
		}

		$tail = $start + $run;

		return $tail === strlen($line) || strspn($line, " \t", $tail) === strlen($line) - $tail;
	}

	/**
	 * @return array{indent: int, ordered: bool, number: int, delimiter: string, offset: int, rest: string,
	 *     empty: bool}|null
	 */
	public static function listMarker(string $line): ?array
	{
		$bytes = 0;
		$indent = self::indent($line, $bytes);
		$length = strlen($line);
		if ($indent >= 4 || $bytes >= $length)
		{
			return null;
		}

		$char = $line[$bytes];
		$number = 0;
		if ($char === '-' || $char === '*' || $char === '+')
		{
			$width = 1;
			$ordered = false;
			$delimiter = $char;
		}
		elseif ($char >= '0' && $char <= '9')
		{
			$digits = strspn($line, '0123456789', $bytes);
			$delimiter = $line[$bytes + $digits] ?? '';
			if ($digits > 9 || ($delimiter !== '.' && $delimiter !== ')'))
			{
				return null;
			}
			$width = $digits + 1;
			$ordered = true;
			$number = (int)substr($line, $bytes, $digits);
		}
		else
		{
			return null;
		}

		$after = $bytes + $width;
		$next = $line[$after] ?? '';
		if ($next !== '' && $next !== ' ' && $next !== "\t")
		{
			return null;
		}

		$spaceBytes = strspn($line, " \t", $after);
		if ($after + $spaceBytes >= $length)
		{
			return [
				'indent' => $indent,
				'ordered' => $ordered,
				'number' => $number,
				'delimiter' => $delimiter,
				'offset' => $indent + $width + 1,
				'rest' => '',
				'empty' => true,
			];
		}

		$spaces = self::indent(str_repeat(' ', $indent + $width) . substr($line, $after, $spaceBytes))
			- ($indent + $width);
		if ($spaces >= 5)
		{
			$offset = $indent + $width + 1;
			$rest = self::stripIndent(str_repeat(' ', $indent + $width) . substr($line, $after), $offset);
		}
		else
		{
			$offset = $indent + $width + $spaces;
			$rest = (string)substr($line, $after + $spaceBytes);
		}

		return [
			'indent' => $indent,
			'ordered' => $ordered,
			'number' => $number,
			'delimiter' => $delimiter,
			'offset' => $offset,
			'rest' => $rest,
			'empty' => false,
		];
	}

	/**
	 * The type of a callout opening line (any leading whitespace, the rest of the line is ignored).
	 */
	public static function calloutType(string $line): ?string
	{
		$start = strspn($line, " \t");
		if (($line[$start] ?? '') !== ':' || substr($line, $start, 3) !== ':::')
		{
			return null;
		}

		return self::calloutTypeAt($line, $start + 3);
	}

	/**
	 * A callout type that starts at $offset and is followed by a space, a tab or the end of the line.
	 */
	public static function calloutTypeAt(string $line, int $offset): ?string
	{
		$end = $offset + strcspn($line, " \t", $offset);
		$type = substr($line, $offset, $end - $offset);

		return isset(self::CALLOUT_TYPES[$type]) ? $type : null;
	}

	public static function isCalloutClosing(string $line): bool
	{
		return str_contains($line, ':::') && trim($line, " \t") === ':::';
	}

	/**
	 * Whether the line starts an html block of the kinds that cut a paragraph: script-like tags, a comment and
	 * the block tags, written in lowercase from the first column.
	 */
	public static function startsHtmlBlock(string $line, bool $last = false): bool
	{
		if (($line[0] ?? '') !== '<')
		{
			return false;
		}

		if (str_starts_with($line, '<!--'))
		{
			return true;
		}

		$slash = ($line[1] ?? '') === '/';
		if (!$slash && preg_match('/^<(?:script|pre|style|textarea)/', $line) === 1)
		{
			// for these tags the start of the name is enough
			return true;
		}
		$nameStart = $slash ? 2 : 1;
		$nameLength = strspn($line, 'abcdefghijklmnopqrstuvwxyz0123456789', $nameStart);
		if ($nameLength === 0)
		{
			return false;
		}

		$name = substr($line, $nameStart, $nameLength);
		$after = substr($line, $nameStart + $nameLength, 2);
		// at the end of the text no line break follows the name
		$closed = ($after === '' && !$last) || ($after !== '' && strpos(" >", $after[0]) !== false);

		return isset(self::BLOCK_TAGS[$name]) && ($closed || $after === '/>');
	}

	/**
	 * A tag-like line: "<", an ASCII letter and a ">" somewhere after them, or a comment opening.
	 */
	public static function looksLikeHtml(string $line): bool
	{
		if (($line[0] ?? '') !== '<')
		{
			return false;
		}

		$letter = $line[1] ?? '';
		if (($letter >= 'a' && $letter <= 'z') || ($letter >= 'A' && $letter <= 'Z'))
		{
			return strpos($line, '>', 2) !== false;
		}

		return str_starts_with($line, '<!--');
	}
}
