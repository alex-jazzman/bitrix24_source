<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Delimiters of the marks the client writes around text: what comes before and after the text of
 * a mark. Marks without a rule (subscript, superscript, diff mark, unknown ones) have empty
 * delimiters, so their formatting is lost in markdown exactly as it is on the client.
 */
final class MarkSyntax
{
	public const MODE_MARKDOWN = 'markdown';
	public const MODE_HTML = 'html';

	private const SIMPLE = [
		'bold' => '**',
		'italic' => '*',
		'strike' => '~~',
		'underline' => '++',
		'code' => '`',
		'highlight' => '==',
	];

	/**
	 * Marks that opt into inline HTML when two of them overlap and one has to be reopened.
	 */
	private const OVERLAP_TAGS = [
		'bold' => ['<strong>', '</strong>'],
		'italic' => ['<em>', '</em>'],
	];

	private const RESERVED_COLORS = [
		'inherit', 'initial', 'unset', 'revert', 'currentcolor', 'transparent', 'none', 'auto',
	];

	/**
	 * @param array<string, mixed> $attrs
	 */
	public static function opening(string $type, array $attrs, string $mode = self::MODE_MARKDOWN): string
	{
		if ($mode === self::MODE_HTML)
		{
			return self::OVERLAP_TAGS[$type][0] ?? '';
		}

		if (isset(self::SIMPLE[$type]))
		{
			return self::SIMPLE[$type];
		}

		return match ($type)
		{
			'link' => '[',
			'textStyle' => self::isSafeColor($attrs['color'] ?? null)
				? '{color:' . JsCompat::toString($attrs['color']) . '}'
				: '',
			default => '',
		};
	}

	/**
	 * @param array<string, mixed> $attrs
	 */
	public static function closing(string $type, array $attrs, string $mode = self::MODE_MARKDOWN): string
	{
		if ($mode === self::MODE_HTML)
		{
			return self::OVERLAP_TAGS[$type][1] ?? '';
		}

		if (isset(self::SIMPLE[$type]))
		{
			return self::SIMPLE[$type];
		}

		return match ($type)
		{
			'link' => self::linkClosing($attrs),
			'textStyle' => self::isSafeColor($attrs['color'] ?? null) ? '{/color}' : '',
			default => '',
		};
	}

	public static function hasOverlapTags(string $type): bool
	{
		return isset(self::OVERLAP_TAGS[$type]);
	}

	/**
	 * A textStyle with an unsafe colour is written as its bare text: its style is lost.
	 */
	public static function isSafeColor(mixed $value): bool
	{
		if (!is_string($value))
		{
			return false;
		}

		$color = JsCompat::trim($value);
		if ($color === '' || JsCompat::length($color) > 32)
		{
			return false;
		}

		if (preg_match('/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})\z/i', $color) === 1)
		{
			return true;
		}

		$ws = JsCompat::WS;
		// Spelled out instead of /i: caseless matching in UTF mode folds `ſ` to `s`, JS does not.
		foreach (['[rR][gG][bB][aA]?', '[hH][sS][lL][aA]?'] as $function)
		{
			if (preg_match('/^' . $function . '\([' . $ws . ']*[0-9.,%' . $ws . ']+\)\z/u', $color) === 1)
			{
				return true;
			}
		}

		if (preg_match('/^[a-z]{3,20}\z/i', $color) === 1)
		{
			return !in_array(strtolower($color), self::RESERVED_COLORS, true);
		}

		return false;
	}

	/**
	 * @param array<string, mixed> $attrs
	 */
	private static function linkClosing(array $attrs): string
	{
		$href = JsCompat::toString($attrs['href'] ?? '');
		$title = $attrs['title'] ?? '';

		return JsCompat::isTruthy($title)
			? '](' . $href . ' "' . JsCompat::toString($title) . '")'
			: '](' . $href . ')';
	}
}
