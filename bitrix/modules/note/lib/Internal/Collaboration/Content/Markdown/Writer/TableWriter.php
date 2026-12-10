<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossyAttributes;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;

/**
 * A table as a GFM grid. The grid is as wide as the widest row, the first row is the header when one of its cells
 * is a header cell, a column is aligned by the first cell that says how. What a cell holds is written by the
 * caller; the grid, the column widths and the attributes the grid cannot carry are handled here.
 */
final class TableWriter
{
	private const ALIGNMENT_MARKS = [
		'left' => [':', ''],
		'center' => [':', ':'],
		'right' => ['', ':'],
	];

	private const MIN_WIDTH = 3;

	public function __construct(
		private readonly DocumentSchema $schema,
		private readonly LossLog $losses,
		private readonly RenderBudget $budget,
	)
	{
	}

	/**
	 * @param array<string, mixed> $table
	 * @param callable(array<string, mixed>): string $cellText markdown of a cell on one line
	 * @throws RenderTooLargeException every row is padded to the widest cell of each column, so the grid is
	 *         measured while it is written
	 */
	public function write(array $table, callable $cellText): string
	{
		$rows = [];
		$columns = 0;
		foreach ($table['content'] ?? [] as $row)
		{
			if ($row['type'] !== 'tableRow')
			{
				continue;
			}
			$cells = [];
			foreach ($row['content'] ?? [] as $cell)
			{
				if ($cell['type'] === 'tableCell' || $cell['type'] === 'tableHeader')
				{
					$cells[] = $cell;
				}
			}
			$rows[] = $cells;
			$columns = max($columns, count($cells));
		}
		if ($columns === 0)
		{
			return '';
		}

		$hasHeader = false;
		foreach ($rows[0] as $cell)
		{
			$hasHeader = $hasHeader || $cell['type'] === 'tableHeader';
		}

		$aligns = array_fill(0, $columns, null);
		$grid = [];
		foreach ($rows as $cells)
		{
			$line = [];
			foreach ($cells as $column => $cell)
			{
				$line[$column] = $cellText($cell);
				$this->budget->hold(strlen($line[$column]));
				$align = $cell['attrs']['align'] ?? null;
				if ($aligns[$column] === null && is_string($align) && isset(self::ALIGNMENT_MARKS[$align]))
				{
					$aligns[$column] = $align;
				}
			}
			$grid[] = $line;
		}
		$this->auditCells($rows, $aligns);
		foreach ($grid as $line)
		{
			$this->budget->release($line);
		}

		$header = $hasHeader ? array_shift($grid) : [];
		$widths = array_fill(0, $columns, self::MIN_WIDTH);
		foreach ([$header, ...$grid] as $line)
		{
			foreach ($line as $column => $text)
			{
				$widths[$column] = max($widths[$column], JsCompat::length($text));
			}
		}

		$headerLine = $this->line($header, $widths);
		if (in_array($table['attrs']['alignment'] ?? null, ['center', 'right'], true))
		{
			$comment = '<!-- b24-note-table-align:' . $table['attrs']['alignment'] . ' -->';
			$headerLine = preg_replace('/^\|[ \t]*/', '$0' . $comment, $headerLine, 1) ?? $headerLine;
		}

		$separator = [];
		foreach ($widths as $column => $width)
		{
			[$before, $after] = self::ALIGNMENT_MARKS[$aligns[$column]] ?? ['', ''];
			$separator[] = $before . str_repeat('-', $width) . $after;
		}

		$text = "\n" . $headerLine . "\n| " . implode(' | ', $separator) . " |\n";
		$this->budget->check(strlen($text));
		foreach ($grid as $line)
		{
			$text .= $this->line($line, $widths) . "\n";
			$this->budget->check(strlen($text));
		}

		return $text;
	}

	/**
	 * @param list<string> $line texts of the cells, fewer than the columns for a short row
	 * @param list<int> $widths
	 */
	private function line(array $line, array $widths): string
	{
		$cells = [];
		foreach ($widths as $column => $width)
		{
			$text = $line[$column] ?? '';
			$cells[] = $text . str_repeat(' ', $width - JsCompat::length($text));
		}

		return '| ' . implode(' | ', $cells) . ' |';
	}

	/**
	 * @param list<list<array<string, mixed>>> $rows
	 * @param list<string|null> $aligns alignment of every column
	 */
	private function auditCells(array $rows, array $aligns): void
	{
		foreach ($rows as $cells)
		{
			foreach ($cells as $column => $cell)
			{
				$type = (string)$cell['type'];
				$attrs = $cell['attrs'] ?? null;
				if (is_array($attrs))
				{
					$this->losses->addAll(LossyAttributes::reasons($this->schema, $type, $attrs));
				}

				$align = $attrs['align'] ?? null;
				if (!JsCompat::isTruthy($align))
				{
					$align = null;
				}
				if ($align !== $aligns[$column])
				{
					$this->losses->add(LossyAttributes::reason($type, 'align'));
				}
			}
		}
	}
}
