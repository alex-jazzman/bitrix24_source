<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The pieces of the link grammar both the inline parser and the reader of link definitions need: the
 * destination, the title, the label, the escapes and the four entities that are read in them.
 */
final class LinkSyntax
{
	private const MAX_PARENS = 32;
	private const MAX_LABEL = 999;

	public const PUNCTUATION = [
		'!' => 1, '"' => 1, '#' => 1, '$' => 1, '%' => 1, '&' => 1, "'" => 1, '(' => 1, ')' => 1, '*' => 1,
		'+' => 1, ',' => 1, '-' => 1, '.' => 1, '/' => 1, ':' => 1, ';' => 1, '<' => 1, '=' => 1, '>' => 1,
		'?' => 1, '@' => 1, '[' => 1, '\\' => 1, ']' => 1, '^' => 1, '_' => 1, '`' => 1, '{' => 1, '|' => 1,
		'}' => 1, '~' => 1,
	];

	private const ENTITIES = ['&amp;' => '&', '&lt;' => '<', '&gt;' => '>', '&quot;' => '"'];

	/**
	 * Applies the backslash escapes and the four entities of a destination, a title or a text.
	 */
	public static function unescape(string $text, bool $entities = true): string
	{
		if (strpbrk($text, $entities ? '\\&' : '\\') === false)
		{
			return $text;
		}

		$out = '';
		$length = strlen($text);
		$offset = 0;
		while ($offset < $length)
		{
			$next = strcspn($text, $entities ? '\\&' : '\\', $offset);
			$out .= substr($text, $offset, $next);
			$offset += $next;
			if ($offset >= $length)
			{
				break;
			}

			if ($text[$offset] === '\\')
			{
				$char = $text[$offset + 1] ?? '';
				if ($char !== '' && isset(self::PUNCTUATION[$char]))
				{
					$out .= $char;
					$offset += 2;
				}
				else
				{
					$out .= '\\';
					$offset++;
				}

				continue;
			}

			$entity = substr($text, $offset, 6);
			$matched = false;
			foreach (self::ENTITIES as $source => $replacement)
			{
				if (str_starts_with($entity, $source))
				{
					$out .= $replacement;
					$offset += strlen($source);
					$matched = true;

					break;
				}
			}
			if (!$matched)
			{
				$out .= '&';
				$offset++;
			}
		}

		return $out;
	}

	/**
	 * The label of a reference in the form it is compared in: case folded, whitespace collapsed.
	 */
	public static function normalizeLabel(string $label): string
	{
		$label = trim(preg_replace('/[ \t\n]+/', ' ', $label) ?? $label);

		return mb_strtolower($label, 'UTF-8');
	}

	public static function isLabelLength(int $length): bool
	{
		return $length > 0 && $length <= self::MAX_LABEL;
	}

	/**
	 * Moves over spaces, tabs and at most one line break.
	 */
	public static function skipSpace(string $text, int $offset): int
	{
		$length = strlen($text);
		$lines = 0;
		while ($offset < $length)
		{
			$char = $text[$offset];
			if ($char === ' ' || $char === "\t")
			{
				$offset++;
			}
			elseif ($char === "\n" && $lines === 0)
			{
				$lines++;
				$offset++;
			}
			else
			{
				break;
			}
		}

		return $offset;
	}

	/**
	 * The destination at the offset: `<...>` or a run without spaces with balanced parentheses.
	 * A definition of a link takes a closing parenthesis with no opening one as a character of the address.
	 *
	 * @return array{0: string, 1: int}|null the destination as written (not unescaped) and where it ends
	 */
	public static function destination(string $text, int $offset, bool $stray = false): ?array
	{
		$length = strlen($text);
		if (($text[$offset] ?? '') === '<')
		{
			$position = $offset + 1;
			while (true)
			{
				$position += strcspn($text, "<>\n\\", $position);
				$char = $text[$position] ?? '';
				if ($char === '>')
				{
					return [substr($text, $offset + 1, $position - $offset - 1), $position + 1];
				}
				if ($char === '\\')
				{
					$position += 2;

					continue;
				}

				return null;
			}
		}

		$position = $offset;
		$depth = 0;
		while ($position < $length)
		{
			$position += strcspn($text, "()\\ \t\n\r\x00\x01\x02\x03\x04\x05\x06\x07\x08\x0b\x0c\x0e\x0f", $position);
			$char = $text[$position] ?? '';
			if ($char === '\\')
			{
				$position += isset(self::PUNCTUATION[$text[$position + 1] ?? '']) ? 2 : 1;
			}
			elseif ($char === '(')
			{
				if (++$depth > self::MAX_PARENS)
				{
					return null;
				}
				$position++;
			}
			elseif ($char === ')')
			{
				if ($depth === 0)
				{
					if (!$stray)
					{
						break;
					}
				}
				else
				{
					$depth--;
				}
				$position++;
			}
			else
			{
				break;
			}
		}

		if ($depth !== 0)
		{
			return null;
		}

		return [substr($text, $offset, $position - $offset), $position];
	}

	/**
	 * The title at the offset, in `"`, `'` or `()`.
	 *
	 * @param array<string, int> $unclosed where a search for the closing mark already found none
	 * @return array{0: string, 1: int}|null the title as written and the position after it
	 */
	public static function title(string $text, int $offset, array &$unclosed): ?array
	{
		$open = $text[$offset] ?? '';
		if ($open === '"' || $open === "'")
		{
			$close = $open;
		}
		elseif ($open === '(')
		{
			$close = ')';
		}
		else
		{
			return null;
		}

		if (isset($unclosed[$close]) && $offset >= $unclosed[$close])
		{
			return null;
		}

		$stops = $open === '(' ? ")\\(" : $close . '\\';
		$position = $offset + 1;
		while (true)
		{
			$position += strcspn($text, $stops, $position);
			$char = $text[$position] ?? '';
			if ($char === $close)
			{
				return [substr($text, $offset + 1, $position - $offset - 1), $position + 1];
			}
			if ($char === '\\')
			{
				$position += 2;

				continue;
			}
			if ($char === '(')
			{
				return null;
			}

			$unclosed[$close] = $offset;

			return null;
		}
	}
}
