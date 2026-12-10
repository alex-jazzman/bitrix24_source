<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * What one parse (or the parses of one request, when it is passed on) may spend: the size of the text, the
 * blocks and nodes of the result, the steps of the lexers and the memory it adds. Every limit is counted in units
 * of work, never in time, so a text gets the same answer on a busy server and in a debugger; only the memory
 * ceiling also follows memory_limit, as a share of it when that is lower. The parser does not
 * degrade a text that goes over: the exception tells the caller to refuse it, which is cheaper and safer than
 * a document that is half text.
 */
final class ParseBudget
{
	/** Markdown of a whole document, the most one request may bring. */
	public const MAX_BYTES = 1_048_576;
	public const MAX_BLOCKS = 20_000;
	public const MAX_NODES = 200_000;
	/**
	 * Turns of the block lexer: one is a block or an item of a list. The steps and the inline work are four times
	 * what a real document of the largest size takes (about 8 000 steps and 1 000 000 bytes of work).
	 */
	public const MAX_STEPS = 32_000;
	/** Bytes the inline searches of all texts may go through, on top of the limit of each text. */
	public const MAX_INLINE_WORK = 4_100_000;
	/**
	 * Memory a parse may add to what the process held when it started; a real document of the largest size adds
	 * about 33 MiB.
	 */
	public const MAX_MEMORY_GROWTH = 134_217_728;
	/** Share of `memory_limit` the process may reach while it parses, whatever the growth. */
	public const MEMORY_SHARE = 0.7;
	/**
	 * Between two checks the arrays of a text may all grow at once, so a regular check leaves room for that and
	 * refuses a parse before the growth reaches the limit itself.
	 */
	public const HEADROOM = 1.25;
	private const CHECK_EVERY = 64;

	private int $steps = 0;
	private int $nodes = 0;
	private int $inlineWork = 0;
	private int $ticks = 0;
	private readonly int $startMemory;
	private readonly int $memoryCeiling;

	public function __construct(
		private readonly int $maxBlocks = self::MAX_BLOCKS,
		private readonly int $maxNodes = self::MAX_NODES,
		private readonly int $maxSteps = self::MAX_STEPS,
		private readonly int $maxInlineWork = self::MAX_INLINE_WORK,
		int $maxMemoryGrowth = self::MAX_MEMORY_GROWTH,
	)
	{
		$this->startMemory = memory_get_usage();
		$ceiling = $this->startMemory + $maxMemoryGrowth;
		$limit = self::phpMemoryLimit();
		$this->memoryCeiling = $limit > 0 ? min($ceiling, (int)($limit * self::MEMORY_SHARE)) : $ceiling;
	}

	/**
	 * @throws MarkdownTooComplexException
	 */
	public static function assertSize(string $markdown, int $limit = self::MAX_BYTES): void
	{
		if (strlen($markdown) > $limit)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_SIZE, $limit);
		}
	}

	/**
	 * A turn of the block lexer.
	 *
	 * @throws MarkdownTooComplexException
	 */
	public function step(): void
	{
		if (++$this->steps > $this->maxSteps)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_WORK, $this->maxSteps);
		}

		$this->tick();
	}

	/**
	 * Blocks of the top level the lexer has so far.
	 *
	 * @throws MarkdownTooComplexException
	 */
	public function assertBlocks(int $count): void
	{
		if ($count > $this->maxBlocks)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_BLOCKS, $this->maxBlocks);
		}
	}

	/**
	 * Nodes the converter has made.
	 *
	 * @throws MarkdownTooComplexException
	 */
	public function addNodes(int $count): void
	{
		$this->nodes += $count;
		if ($this->nodes > $this->maxNodes)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_NODES, $this->maxNodes);
		}

		$this->tick();
	}

	/**
	 * Pieces one text is cut into so far. Each of them may become a node, and they are all held at once, so a text
	 * is refused as soon as it has more pieces than the document may have nodes.
	 *
	 * @throws MarkdownTooComplexException
	 */
	public function assertPieces(int $count): void
	{
		if ($count > $this->maxNodes)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_NODES, $this->maxNodes);
		}

		$this->tick();
	}

	/**
	 * Bytes an inline search has gone through.
	 *
	 * @throws MarkdownTooComplexException
	 */
	public function addInlineWork(int $bytes): void
	{
		$this->inlineWork += $bytes;
		if ($this->inlineWork > $this->maxInlineWork)
		{
			throw MarkdownTooComplexException::create(MarkdownTooComplexException::REASON_WORK, $this->maxInlineWork);
		}

		$this->tick();
	}

	/**
	 * What the parse has spent so far, in the units of the limits.
	 *
	 * @return array{steps: int, nodes: int, inlineWork: int}
	 */
	public function spent(): array
	{
		return ['steps' => $this->steps, 'nodes' => $this->nodes, 'inlineWork' => $this->inlineWork];
	}

	/**
	 * Memory is checked right away, with room left for a structure that is about to be copied. Only what the
	 * parse added counts: a process that held much before it started is not refused for that.
	 *
	 * @param float $headroom how many times the memory the parse added the next step may need
	 * @throws MarkdownTooComplexException
	 */
	public function assertMemory(float $headroom = 1.0): void
	{
		$growth = max(0, memory_get_usage() - $this->startMemory);
		if ($this->startMemory + $growth * $headroom > $this->memoryCeiling)
		{
			throw MarkdownTooComplexException::create(
				MarkdownTooComplexException::REASON_MEMORY,
				$this->memoryCeiling - $this->startMemory,
			);
		}
	}

	/**
	 * @throws MarkdownTooComplexException
	 */
	public function tick(): void
	{
		if (++$this->ticks % self::CHECK_EVERY !== 0)
		{
			return;
		}

		$this->assertMemory(self::HEADROOM);
	}

	private static function phpMemoryLimit(): int
	{
		$value = trim((string)ini_get('memory_limit'));
		if ($value === '')
		{
			return -1;
		}

		// the limit PHP has accepted is read the way PHP reads it, in any notation it takes; the warning PHP gave
		// for a malformed one when it was set is not given again on every read
		set_error_handler(static fn(): bool => true);
		try
		{
			return ini_parse_quantity($value);
		}
		finally
		{
			restore_error_handler();
		}
	}
}
