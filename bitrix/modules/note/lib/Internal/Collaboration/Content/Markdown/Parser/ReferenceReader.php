<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * Takes the link definitions (`[label]: address "title"`) off the beginning of the text of a paragraph.
 */
final class ReferenceReader
{
	/**
	 * @param array<string, array{href: string, title: ?string}> $definitions where the definitions are put,
	 *        the first one for a label stays
	 * @return string the text that is left
	 */
	public static function extract(string $text, array &$definitions): string
	{
		$length = strlen($text);
		$position = 0;
		$unclosed = [];
		while ($position < $length)
		{
			$result = self::definition($text, $position, $unclosed);
			if ($result === null)
			{
				break;
			}

			[$label, $href, $title, $end] = $result;
			$key = LinkSyntax::normalizeLabel($label);
			if (!isset($definitions[$key]))
			{
				$definitions[$key] = ['href' => $href, 'title' => $title];
			}
			$position = $end;
		}

		return $position === 0 ? $text : (string)substr($text, $position);
	}

	/**
	 * @param array<string, int> $unclosed
	 * @return array{0: string, 1: string, 2: ?string, 3: int}|null
	 */
	private static function definition(string $text, int $start, array &$unclosed): ?array
	{
		$open = $start + strspn($text, ' ', $start);
		if ($open - $start > 3 || ($text[$open] ?? '') !== '[')
		{
			return null;
		}

		$position = $open + 1;
		while (true)
		{
			$position += strcspn($text, '[]\\', $position);
			$char = $text[$position] ?? '';
			if ($char === '\\')
			{
				$position += 2;

				continue;
			}
			if ($char !== ']')
			{
				return null;
			}

			break;
		}

		$label = substr($text, $open + 1, $position - $open - 1);
		if (!LinkSyntax::isLabelLength(strlen($label)) || JsCompat::trim($label) === '')
		{
			return null;
		}
		if (($text[$position + 1] ?? '') !== ':')
		{
			return null;
		}

		$at = LinkSyntax::skipSpace($text, $position + 2);
		if (($text[$at] ?? '') === '<')
		{
			$destination = LinkSyntax::destination($text, $at, true);
		}
		else
		{
			// any chain of non-blank characters is an address here, parentheses are not counted
			$length = strcspn($text, " \t\n\r\x0B\x0C", $at);
			$destination = $length > 0 ? [substr($text, $at, $length), $at + $length] : null;
		}
		if ($destination === null)
		{
			return null;
		}

		[$raw, $afterDestination] = $destination;
		$href = LinkSyntax::unescape($raw, false);

		$titleAt = LinkSyntax::skipSpace($text, $afterDestination);
		if ($titleAt > $afterDestination)
		{
			$parsed = LinkSyntax::title($text, $titleAt, $unclosed);
			if ($parsed !== null)
			{
				$end = self::endOfLine($text, $parsed[1]);
				if ($end !== null)
				{
					$title = LinkSyntax::unescape($parsed[0], false);

					return [$label, $href, $title === '' ? null : $title, $end];
				}
			}
		}

		$end = self::endOfLine($text, $afterDestination);

		return $end === null ? null : [$label, $href, null, $end];
	}

	/**
	 * The position after the line break that ends the line, when only blanks stay between $position and it.
	 */
	private static function endOfLine(string $text, int $position): ?int
	{
		$position += strspn($text, " \t", $position);
		if ($position >= strlen($text))
		{
			return $position;
		}

		return $text[$position] === "\n" ? $position + 1 : null;
	}
}
