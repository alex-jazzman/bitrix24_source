<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Codes of the reasons why the markdown of a block does not stand for its content. A reason is a short
 * code with an optional detail (`LOSSY_ATTR:textAlign`); the detail is cut to safe characters and a safe
 * length, because it may come from a name the document holds (a node of an unknown type).
 */
final class LossReason
{
	/** a node of a type the server does not cover; detail: the type */
	public const NODE_OUTSIDE_CORE = 'NODE_OUTSIDE_CORE';

	/** a mark of a type the server does not cover; detail: the type */
	public const MARK_OUTSIDE_CORE = 'MARK_OUTSIDE_CORE';

	/** a core node the markdown has no rule for on its own (a table row or cell); detail: the type */
	public const NODE_WITHOUT_RULE = 'NODE_WITHOUT_RULE';

	/** an attribute with a value other than the default that the markdown does not carry; detail: `[owner.]attr` */
	public const LOSSY_ATTR = 'LOSSY_ATTR';

	/** text that reads back as another construct; detail: what the parser takes it for */
	public const AMBIGUOUS_TEXT = 'AMBIGUOUS_TEXT';

	public const UNSAFE_COLOR = 'UNSAFE_COLOR';
	public const ATTACHMENT_WITHOUT_FILE = 'ATTACHMENT_WITHOUT_FILE';
	public const VIDEO_EMBED_WITHOUT_SOURCE = 'VIDEO_EMBED_WITHOUT_SOURCE';
	public const MENTION_WITHOUT_ENTITY = 'MENTION_WITHOUT_ENTITY';
	public const DATE_INVALID = 'DATE_INVALID';
	public const TABLE_CELL_BLOCKS = 'TABLE_CELL_BLOCKS';

	/** the markdown of the block does not read back as the block (set by the round-trip check) */
	public const ROUNDTRIP_MISMATCH = 'ROUNDTRIP_MISMATCH';

	/** the round-trip check did not run for the block, so nothing proves it reads back as itself */
	public const ROUNDTRIP_SKIPPED = 'ROUNDTRIP_SKIPPED';

	private const MAX_DETAIL = 40;

	/**
	 * Attributes that only say how a node looks (the width of a table column the editor writes itself on the
	 * first sync). The markdown does not hold them and the parser does not bring them back, but a block that lacks
	 * nothing else still reads back as itself, so they do not count as a loss.
	 */
	private const PRESENTATIONAL = [
		'LOSSY_ATTR:tableCell.colwidth',
		'LOSSY_ATTR:tableHeader.colwidth',
	];

	/**
	 * Whether the reason names an attribute the verdict about a block can do without.
	 */
	public static function isPresentational(string $reason): bool
	{
		return in_array($reason, self::PRESENTATIONAL, true);
	}

	public static function of(string $code, string $detail = ''): string
	{
		if ($detail === '')
		{
			return $code;
		}

		$safe = substr(preg_replace('/[^A-Za-z0-9_.\-]/', '', $detail) ?? '', 0, self::MAX_DETAIL);

		return $code . ':' . ($safe === '' ? '_' : $safe);
	}
}
