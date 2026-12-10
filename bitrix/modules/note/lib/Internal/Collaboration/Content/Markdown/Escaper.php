<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Escaping the editor applies when it writes text to markdown.
 */
final class Escaper
{
	/**
	 * What the editor writes for the plain text of a text node: `& < >` become entities, and the characters
	 * of `\ ` * _ [ ] ~` get a backslash. Nothing else is touched. Text of a code mark or a code block is not
	 * passed through here.
	 */
	public static function escapeText(string $text): string
	{
		return strtr($text, [
			'&' => '&amp;',
			'<' => '&lt;',
			'>' => '&gt;',
			'\\' => '\\\\',
			'`' => '\\`',
			'*' => '\\*',
			'_' => '\\_',
			'[' => '\\[',
			']' => '\\]',
			'~' => '\\~',
		]);
	}

	/**
	 * Escapes the pipes of the rendered content of a table cell that are not inside a code span
	 * and not yet escaped: an unescaped `|` would split the row. A backtick run opens a code span
	 * only when the same run closes it later; an unpaired run is ordinary text.
	 */
	public static function escapeTableCellPlainPipes(string $rendered): string
	{
		$length = strlen($rendered);
		$escaped = '';
		$offset = 0;

		while ($offset < $length)
		{
			$char = $rendered[$offset];
			if ($char === '\\')
			{
				// A backslash takes the next character with it, a multibyte one included:
				// continuation bytes carry no pipe, so copying them one by one is the same.
				$escaped .= substr($rendered, $offset, 2);
				$offset += 2;

				continue;
			}

			if ($char === '`')
			{
				$fenceEnd = $offset;
				while ($fenceEnd < $length && $rendered[$fenceEnd] === '`')
				{
					$fenceEnd++;
				}
				$fence = substr($rendered, $offset, $fenceEnd - $offset);
				$closing = strpos($rendered, $fence, $fenceEnd);
				if ($closing === false)
				{
					$escaped .= $fence;
					$offset = $fenceEnd;

					continue;
				}

				$end = $closing + strlen($fence);
				$escaped .= substr($rendered, $offset, $end - $offset);
				$offset = $end;

				continue;
			}

			$escaped .= $char === '|' ? '\\|' : $char;
			$offset++;
		}

		return $escaped;
	}
}
