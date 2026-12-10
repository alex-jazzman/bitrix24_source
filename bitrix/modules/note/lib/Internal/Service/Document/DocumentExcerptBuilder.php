<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Service\Search\MarkdownStripper;

/**
 * The opening blocks of a markdown text for a small page of it: a line per block, its kind, a space and
 * its plain text. The kinds are h1-h3, p, li, ol, todo, done, quote, callout, code, table (cells split by
 * tabs), image (the id of its file, if the module keeps it), diagram and hr (no text).
 *
 * The size of the page decides how many blocks and how long a line are worth reading: the card of a
 * template is a thumbnail, the preview of the search window is a column of text. A text length, when set,
 * stops the reading once the blocks hold that many characters.
 */
final class DocumentExcerptBuilder
{
	private const TABLE_CELLS = 4;
	private const CELL_LENGTH = 40;

	public function __construct(
		private readonly int $blocks = 10,
		private readonly int $lineLength = 120,
		private readonly int $textLength = 0,
		private readonly MarkdownStripper $stripper = new MarkdownStripper(),
	)
	{
	}

	public static function forTemplateCard(): self
	{
		return new self();
	}

	/**
	 * The preview of the search window is about twenty lines of fifty characters; short blocks (headings,
	 * items of a list) take a line each, so more blocks than lines are read, and the text stops at what
	 * the column can hold even if the page has some room left.
	 */
	public static function forSearchPreview(): self
	{
		return new self(blocks: 24, lineLength: 280, textLength: 1600);
	}

	public function build(string $markdown): string
	{
		$blocks = [];
		$length = 0;
		$fence = null;
		$inDiagram = false;
		$inCallout = false;
		foreach (preg_split('/\R/u', $markdown) ?: [] as $line)
		{
			if (preg_match('/^ {0,3}(`{3,}|~{3,})\s*([\w-]*)/u', $line, $match))
			{
				$marker = $match[1][0];
				if ($fence !== null)
				{
					$fence = $fence === $marker ? null : $fence;

					continue;
				}

				$fence = $marker;
				// The source of a diagram says nothing on a small page: the diagram stands there as a plate.
				$inDiagram = mb_strtolower($match[2]) === 'mermaid';
				if (!$inDiagram)
				{
					continue;
				}

				$block = 'diagram';
			}
			elseif ($fence !== null && $inDiagram)
			{
				continue;
			}
			elseif ($fence !== null)
			{
				$block = $this->block('code', $line, strip: false);
			}
			elseif (preg_match('/^\s*:::\s*(\w*)\s*$/u', $line, $match))
			{
				$inCallout = $match[1] !== '';

				continue;
			}
			else
			{
				$block = $this->line($line, $inCallout);
			}

			if ($block === null)
			{
				continue;
			}

			$blocks[] = $block;
			$length += mb_strlen($block);
			if (count($blocks) === $this->blocks || ($this->textLength > 0 && $length >= $this->textLength))
			{
				break;
			}
		}

		return implode("\n", $blocks);
	}

	private function line(string $line, bool $inCallout): ?string
	{
		if (preg_match('/^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/u', $line, $match))
		{
			return $this->block('h' . min(3, strlen($match[1])), $match[2]);
		}

		if (preg_match('/^\s*(?:!\[[^\]]*\]\(|\[\[(?:image|video) fileId=)/u', $line))
		{
			// A picture of the module is shown by its file; a video or an outer address stays a plate.
			$picture = preg_match('/^\s*\[\[image fileId=(\d+)/u', $line, $match)
				|| (
					preg_match('/^\s*!\[[^\]]*\]\([^)]*\)\{[^}]*\bfileId="?(\d+)/u', $line, $match)
					&& !preg_match('/\btype="?video/u', $line)
				)
			;

			return $picture ? 'image ' . (int)$match[1] : 'image';
		}

		if (preg_match('/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/u', $line))
		{
			return 'hr';
		}

		if (preg_match('/^\s*\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)+\s*\|?\s*$/u', $line))
		{
			return null;
		}

		if (preg_match('/^\s*\|(.+)\|\s*$/u', $line, $match))
		{
			return $this->tableRow($match[1]);
		}

		if (preg_match('/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/u', $line, $match))
		{
			return $this->block($match[1] === ' ' ? 'todo' : 'done', $match[2]);
		}

		if (preg_match('/^\s*[-*+]\s+(.*)$/u', $line, $match))
		{
			return $this->block('li', $match[1]);
		}

		if (preg_match('/^\s*\d+\.\s+(.*)$/u', $line, $match))
		{
			return $this->block('ol', $match[1]);
		}

		if (preg_match('/^\s*>\s?(.*)$/u', $line, $match))
		{
			return $this->block('quote', $match[1]);
		}

		return $this->block($inCallout ? 'callout' : 'p', $line);
	}

	private function tableRow(string $row): ?string
	{
		$cells = [];
		foreach (array_slice(preg_split('/(?<!\\\\)\|/u', $row) ?: [], 0, self::TABLE_CELLS) as $cell)
		{
			$cells[] = $this->plain($cell, self::CELL_LENGTH);
		}

		return implode('', $cells) === '' ? null : 'table ' . implode("\t", $cells);
	}

	private function block(string $kind, string $text, bool $strip = true): ?string
	{
		$text = $strip
			? $this->plain($text, $this->lineLength)
			: $this->cut(trim((string)preg_replace('/\s+/u', ' ', $text)), $this->lineLength)
		;

		return $text === '' ? null : $kind . ' ' . $text;
	}

	private function plain(string $text, int $length): string
	{
		return $this->cut(trim((string)preg_replace('/\s+/u', ' ', $this->stripper->strip($text))), $length);
	}

	private function cut(string $text, int $length): string
	{
		return mb_strlen($text) > $length ? rtrim(mb_substr($text, 0, $length)) . '…' : $text;
	}
}
