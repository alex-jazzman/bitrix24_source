<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * What one parse shares between the block and the inline parser: the budget, the link definitions, the
 * signal that a part of the text was left unparsed.
 */
final class ParseContext
{
	/** Bytes of lines the containers may copy in all: bounds the time and the memory of a deep nesting. */
	public const MAX_CONTAINER_BYTES = 12_000_000;
	/** Containers inside containers: what is deeper stays text, the tree has to be walked by the recursive schema. */
	public const MAX_CONTAINER_DEPTH = 32;

	public bool $partial = false;
	/** A link was written that the editor makes no link of: it lost the link, as a link the policy drops. */
	public bool $linkRefused = false;
	/** An attachment with its attributes named no kind: the editor leaves it out, it stays a text. */
	public bool $assetWithoutKind = false;
	public int $containerBytes = 0;
	/** @var array<string, array{href: string, title: ?string}> */
	public array $definitions = [];

	/** @var array<string, array<string, array<string, mixed>>> */
	private array $linkMarks = [];
	/** @var array<string, array<string, list<array<string, mixed>>>> */
	private array $linkLists = [];

	public function __construct(public readonly ?ParseBudget $budget = null)
	{
	}

	/**
	 * The marks of a text that is a link and nothing else: the same list for every text of the same link.
	 *
	 * @param list<array<string, mixed>> $marks
	 * @return list<array<string, mixed>>
	 */
	public function shareLinkMarks(array $marks): array
	{
		$attrs = $marks[0]['attrs'] ?? null;
		if (count($marks) !== 1 || ($marks[0]['type'] ?? '') !== 'link' || !is_string($attrs['href'] ?? null))
		{
			return $marks;
		}

		$title = $attrs['title'] ?? null;

		return $this->linkLists[$attrs['href']][is_string($title) ? 's' . $title : 'n'] ??= $marks;
	}

	/**
	 * One mark for all the links to the same address and title: a definition used many times costs it once.
	 *
	 * @return array<string, mixed>
	 */
	public function linkMark(string $href, ?string $title): array
	{
		return $this->linkMarks[$href][$title === null ? 'n' : 's' . $title]
			??= ['type' => 'link', 'attrs' => ['href' => $href, 'title' => $title]];
	}

	public function step(): void
	{
		$this->budget?->step();
	}

	public function nodes(int $count): void
	{
		$this->budget?->addNodes($count);
	}

	public function inlineWork(int $bytes): void
	{
		$this->budget?->addInlineWork($bytes);
	}

	public function inlinePieces(int $count): void
	{
		$this->budget?->assertPieces($count);
	}

	/**
	 * A node made out of the pieces of a text: the memory is checked while the nodes are made, not once they are
	 * all there.
	 */
	public function madeNode(): void
	{
		$this->budget?->tick();
	}

	/**
	 * Memory between the steps of a text that hold all its pieces at once.
	 */
	public function checkMemory(): void
	{
		$this->budget?->assertMemory(ParseBudget::HEADROOM);
	}

	/**
	 * The containers copied all the bytes they may: every container from now on stays text.
	 */
	public function containersExhausted(): bool
	{
		return $this->containerBytes > self::MAX_CONTAINER_BYTES;
	}

	/**
	 * Takes the lines a container is about to copy into account; false when the container has to stay text.
	 */
	public function allowContainer(int $bytes, int $depth): bool
	{
		if ($depth > self::MAX_CONTAINER_DEPTH)
		{
			return false;
		}

		$this->containerBytes += $bytes;
		if ($this->containerBytes > self::MAX_CONTAINER_BYTES)
		{
			$this->partial = true;

			return false;
		}

		return true;
	}
}
