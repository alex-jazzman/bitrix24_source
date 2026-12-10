<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Finds text that the markdown parser reads as something else than the text it was written from.
 *
 * The editor escapes only `\ ` * _ [ ] ~` and turns `& < >` into entities ({@see Escaper}), so everything else a
 * parser gives a meaning to stays as it was typed: a line that starts with `#`, `1.` or `-`, a run of `-` or `=`,
 * a pipe row, `:::`, `@{user:5}`, `==x==`, `++x++`, `{color:red}`, a bare URL, a blank line inside the text.
 * The checks run on the escaped text, so `> q`, a fence of backticks or `*` never match: they are escaped.
 */
final class AmbiguousText
{
	public const HEADING_MARKER = 'heading_marker';
	public const ORDERED_MARKER = 'ordered_marker';
	public const BULLET_MARKER = 'bullet_marker';
	public const THEMATIC_BREAK = 'thematic_break';
	public const TABLE_SYNTAX = 'table_syntax';
	public const CALLOUT_MARKER = 'callout_marker';
	public const INDENTED_CODE = 'indented_code';
	public const MENTION = 'mention';
	public const INLINE_SYNTAX = 'inline_syntax';
	public const AUTOLINK = 'autolink';
	public const BLANK_LINE = 'blank_line';
	public const HARD_BREAK_SPACES = 'hard_break_spaces';
	public const HEADING_CLOSING = 'heading_closing';
	public const HEADING_BREAK = 'heading_break';
	public const TABLE_CELL_BREAK = 'table_cell_break';
	public const CODE_FENCE = 'code_fence';
	public const CODE_SPAN = 'code_span';

	private const LINE_START = [
		self::HEADING_MARKER => '/^ {0,3}#{1,6}(?:[ \t]|$)/',
		self::ORDERED_MARKER => '/^ {0,3}[0-9]{1,9}[.)](?:[ \t]|$)/',
		self::BULLET_MARKER => '/^ {0,3}[-+](?:[ \t]|$)/',
		self::THEMATIC_BREAK => '/^ {0,3}(?:-+|=+)[ \t]*$/',
		self::TABLE_SYNTAX => '/^ {0,3}\||^[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)+\|?[ \t]*$/',
		self::CALLOUT_MARKER => '/^ {0,3}:::/',
	];

	private const INLINE = [
		self::MENTION => '/@\{[a-z]+:[0-9]+\}/',
		self::INLINE_SYNTAX => '/==[^=]+==|\+\+[\s\S]+?\+\+|\{color:[^}]*\}/',
	];

	private const AUTOLINK_PATTERN = '/(?:https?:\/\/|www\.)[^\s<]'
		. '|[A-Za-z0-9._+\-]+@[A-Za-z0-9_\-]+(?:\.[A-Za-z0-9_\-]+)+/i';

	public const CONTEXT_BLOCK = 'block';
	public const CONTEXT_HEADING = 'heading';
	public const CONTEXT_CELL = 'cell';

	/**
	 * @param string $escaped the text as the editor writes it (see {@see Escaper::escapeText()})
	 * @param string $context where the text is: a paragraph (`CONTEXT_BLOCK`), a heading, a table cell; a heading
	 *        and a cell are one line, so a line break in them splits the block, and block syntax is only text there
	 * @param bool $startsLine the first line of the text starts a line of the block (nothing precedes it)
	 * @param bool $inLink the text is the label of a link: a URL in it stays text
	 * @return list<string> kinds, without repeats
	 */
	public static function inspect(string $escaped, string $context, bool $startsLine, bool $inLink): array
	{
		$kinds = [];

		if ($context === self::CONTEXT_BLOCK)
		{
			foreach (explode("\n", $escaped) as $i => $line)
			{
				if ($i === 0 && !$startsLine)
				{
					continue;
				}
				foreach (self::LINE_START as $kind => $pattern)
				{
					if (preg_match($pattern, $line) === 1)
					{
						$kinds[] = $kind;
					}
				}
				if ($i === 0 && preg_match('/^(?: {4}|\t)/', $line) === 1)
				{
					$kinds[] = self::INDENTED_CODE;
				}
			}

			if (preg_match('/\n[ \t]*\n/', $escaped) === 1)
			{
				$kinds[] = self::BLANK_LINE;
			}
			if (preg_match('/ {2,}\n/', $escaped) === 1)
			{
				$kinds[] = self::HARD_BREAK_SPACES;
			}
		}
		elseif (str_contains($escaped, "\n"))
		{
			$kinds[] = $context === self::CONTEXT_HEADING ? self::HEADING_BREAK : self::TABLE_CELL_BREAK;
		}

		foreach (self::INLINE as $kind => $pattern)
		{
			if (preg_match($pattern, $escaped) === 1)
			{
				$kinds[] = $kind;
			}
		}
		if (!$inLink && preg_match(self::AUTOLINK_PATTERN, $escaped) === 1)
		{
			$kinds[] = self::AUTOLINK;
		}

		return array_values(array_unique($kinds));
	}

	/**
	 * A heading ends where its line ends and loses a closing run of `#`.
	 */
	public static function hasHeadingClosing(string $escapedLastText): bool
	{
		return preg_match('/(?:^|[ \t])#+[ \t]*$/', $escapedLastText) === 1;
	}

	/**
	 * Text of a code block holds a line that closes its fence.
	 */
	public static function closesFence(string $code): bool
	{
		return preg_match('/^ {0,3}`{3,}[ \t]*$/m', $code) === 1;
	}
}
