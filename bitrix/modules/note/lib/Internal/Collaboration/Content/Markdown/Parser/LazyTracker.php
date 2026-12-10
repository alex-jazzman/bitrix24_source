<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Follows the lines of a quote to tell what its last block is when a line without the quote prefix comes: that
 * decides whether the line goes on with a paragraph, goes into a container the quote holds, starts a new block
 * of the quote or ends the quote.
 */
final class LazyTracker
{
	/** nothing but blank lines yet */
	public const NONE = 0;
	/** a paragraph of the quote itself is open */
	public const PARAGRAPH = 1;
	/** the last block is a list or a quote inside the quote: the lines go into it */
	public const NESTED = 2;
	/** the last block is closed: a heading, a rule, a table, an attachment, a task list, a code block */
	public const CLOSED = 3;
	/** a fenced code block is open */
	public const FENCE = 4;
	/** a callout is open: its lines are read with the text around them */
	public const CALLOUT = 5;
	/** an empty line of the quote came after a block */
	public const BLANK = 6;

	private int $state = self::NONE;
	private bool $item = false;
	private bool $paragraph = false;
	private int $levels = 0;
	private bool $lazyRun = false;
	private bool $table = false;
	private bool $callout = false;
	/** @var array{0: string, 1: int, 2: int}|null fence character, its length, the quote levels in front of it */
	private ?array $fence = null;
	private string $last = '';
	private string $line = '';

	/**
	 * @param \Closure(string, string): bool|null $isTable whether a header line and the line under it make a table
	 */
	public function __construct(private readonly ?\Closure $isTable = null)
	{
	}

	public function state(): int
	{
		return $this->state;
	}

	/**
	 * The open paragraph belongs to a list item.
	 */
	public function isInItem(): bool
	{
		return $this->paragraph && $this->item;
	}

	/**
	 * The last line went on the paragraph without the prefix of a quote that holds the paragraph.
	 */
	public function wasLazy(): bool
	{
		return $this->lazyRun;
	}

	/**
	 * @param bool $more the next line of the container carries its prefix too
	 */
	public function feed(string $line, bool $more = true): void
	{
		$this->line = $line;
		if ($this->fence !== null)
		{
			$rest = $this->fence[2] > 0 ? self::stripQuotes($line, $this->fence[2]) : $line;
			if ($rest !== null)
			{
				if (LineTools::closesFence(ltrim($rest, ' '), $this->fence[0], $this->fence[1]))
				{
					$nested = $this->fence[2] > 0 || $this->item;
					$this->fence = null;
					$this->state = $nested ? self::NESTED : self::CLOSED;
				}

				return;
			}
			$this->fence = null;
		}

		if ($this->callout)
		{
			if (LineTools::isCalloutClosing($line))
			{
				$this->callout = false;
				$this->state = self::CLOSED;
			}

			return;
		}

		$levels = 0;
		$item = false;
		$paragraph = $this->paragraph;
		// Containers deeper than the parser reads stay text, so what is left after them is a paragraph
		for ($depth = 0; $depth <= ParseContext::MAX_CONTAINER_DEPTH + 8; $depth++)
		{
			if (LineTools::isBlank($line))
			{
				if ($levels > 0 || $item)
				{
					$this->open(self::NESTED, $levels, $item, false);
				}
				elseif ($this->state !== self::NONE && $this->state !== self::FENCE)
				{
					$this->open(self::BLANK, 0, false, false);
				}

				return;
			}

			$bytes = 0;
			$indent = LineTools::indent($line, $bytes);
			if ($indent >= 4)
			{
				if ($paragraph && $this->levels >= $levels)
				{
					// a paragraph goes on
					return;
				}
				$this->open($levels > 0 || $item ? self::NESTED : self::CLOSED, $levels, $item, false);

				return;
			}

			$char = $line[$bytes];
			if ($char === '>')
			{
				$line = (string)substr($line, $bytes + 1);
				$first = $line[0] ?? '';
				if ($first === ' ' || $first === "\t")
				{
					$line = (string)substr($line, 1);
				}
				$levels++;

				continue;
			}

			if ($paragraph && $levels === 0 && !$item && $this->state === self::PARAGRAPH)
			{
				if (LineTools::setextUnderline($line) > 0)
				{
					$this->open(self::CLOSED, 0, false, false);

					return;
				}
				if (
					$this->isTable !== null
					&& strspn($line, " \t|:-") === strlen($line)
					&& ($this->isTable)($this->last, $line)
				)
				{
					$this->open(self::CLOSED, 0, false, true);

					return;
				}
			}

			if (LineTools::isThematicBreak($line))
			{
				$this->open($levels > 0 || $item ? self::NESTED : self::CLOSED, $levels, $item, false);

				return;
			}

			$marker = LineTools::listMarker($line);
			$weak = $marker !== null && ($marker['empty'] || ($marker['ordered'] && $marker['number'] !== 1));
			if ($marker !== null && !($paragraph && $weak && $this->levels >= $levels))
			{
				if (!$item && $levels === 0 && !$marker['ordered'] && self::isTask($marker['rest']))
				{
					$this->open(self::CLOSED, 0, false, false);

					return;
				}
				if ($marker['empty'])
				{
					$this->open(self::NESTED, $levels, true, false);

					return;
				}
				$line = $marker['rest'];
				$item = true;
				$paragraph = false;

				continue;
			}

			$fence = LineTools::fenceOpening($line);
			if ($fence !== null && !($paragraph && !$more && ($item || !$this->item)))
			{
				$this->fence = [$fence[0], $fence[1], $levels];
				$this->levels = $levels;
				$this->item = $item;
				$this->table = false;
				$this->paragraph = false;
				$this->lazyRun = false;
				$this->state = self::FENCE;

				return;
			}

			if (
				LineTools::atxHeading($line) !== null
				|| AssetMarker::fromLine($line) !== null
				|| EnrichedAsset::fromLine($line) !== null
			)
			{
				$this->open($levels > 0 || $item ? self::NESTED : self::CLOSED, $levels, $item, false);

				return;
			}

			if (!$paragraph && $levels === 0 && !$item && LineTools::calloutType($line) !== null)
			{
				$this->callout = true;
				$this->open(self::CALLOUT, 0, false, false);

				return;
			}

			if ($this->table && $levels === 0 && !$item && $this->state === self::CLOSED)
			{
				// a row of the table body
				return;
			}

			$this->text($levels, $item, $paragraph);

			return;
		}

		$this->text($levels, $item, $paragraph);
	}

	private function text(int $levels, bool $item, bool $paragraph): void
	{
		$this->last = $this->line;
		if ($paragraph && !$item && $levels <= $this->levels)
		{
			$this->lazyRun = $levels < $this->levels;

			return;
		}

		$this->open($levels > 0 || $item ? self::NESTED : self::PARAGRAPH, $levels, $item, false);
		$this->paragraph = true;
	}

	private function open(int $state, int $levels, bool $item, bool $table): void
	{
		$this->state = $state;
		$this->levels = $levels;
		$this->item = $item;
		$this->table = $table;
		$this->paragraph = false;
		$this->lazyRun = false;
	}

	private static function isTask(string $rest): bool
	{
		return preg_match('/^\[[ xX]\](?:[ \t]|$)/', $rest) === 1;
	}

	/**
	 * Takes the quote prefixes off the line, null when it has fewer than $levels of them.
	 */
	private static function stripQuotes(string $line, int $levels): ?string
	{
		for ($i = 0; $i < $levels; $i++)
		{
			$bytes = 0;
			if (LineTools::indent($line, $bytes) >= 4 || ($line[$bytes] ?? '') !== '>')
			{
				return null;
			}
			$line = (string)substr($line, $bytes + 1);
			$first = $line[0] ?? '';
			if ($first === ' ' || $first === "\t")
			{
				$line = (string)substr($line, 1);
			}
		}

		return $line;
	}
}
