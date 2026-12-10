<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;
use Bitrix\Note\Internal\Collaboration\Content\Violation;

/**
 * The checks the editor makes on parsed markdown (`safeParseMarkdown`): marks that exclude each other are
 * resolved, links to addresses outside the allow-list lose the link, a stray inline node at the top is
 * wrapped, and a block that does not fit the schema degrades to a paragraph with its text. A degraded
 * block never takes the neighbours with it.
 */
final class DocumentGuard
{
	private const ASSET_KINDS = ['imageAttachment' => 'image', 'fileAttachment' => 'file', 'video' => 'video'];
	/** The attributes a node names a file by, a note file or a Disk object. */
	private const FILE_ATTRS = ['fileId', 'diskObjectId'];

	private int $droppedLinks = 0;
	/** @var array<string, array<string, list<array<string, mixed>>>> */
	private array $linkMarks = [];

	/**
	 * @param \Closure(array{fileId: list<int>, diskObjectId: list<int>}): array{fileId: list<int>,
	 *        diskObjectId: list<int>}|null $refuseFiles gets the ids of the files the units refer to by the attribute
	 *        that names them and returns those that may not be put in the document: a block that refers to one is
	 *        replaced with its text
	 */
	public function __construct(
		private readonly DocumentSchema $schema,
		private readonly ?ParseBudget $budget = null,
		private readonly ?\Closure $refuseFiles = null,
	)
	{
	}

	/**
	 * How many links lost their link by {@see LinkPolicy} in the units guarded so far.
	 */
	public function droppedLinks(): int
	{
		return $this->droppedLinks;
	}

	/**
	 * @param list<array{nodes: list<array<string, mixed>>, source: string}> $units
	 * @param list<Violation> $warnings
	 * @return list<array<string, mixed>> the blocks of the document
	 * @throws MarkdownTooComplexException
	 */
	public function guard(array $units, array &$warnings): array
	{
		$blocks = [];
		$position = 0;
		$refused = $this->refusedFiles($units);
		foreach ($units as $unit)
		{
			$this->budget?->tick();
			$single = count($unit['nodes']) === 1;
			foreach ($unit['nodes'] as $node)
			{
				$node = $this->clean($node);
				$spec = $this->schema->getNodeSpec((string)($node['type'] ?? ''));
				if ($spec !== null && $spec->inline)
				{
					$node = ['type' => 'paragraph', 'content' => [$node]];
				}

				$violations = $this->schema->validateTree($node);
				$files = $refused === [] ? [] : self::filesIn($node, $refused);
				if ($violations === [] && $files === [])
				{
					$blocks[] = $node;
					$position++;

					continue;
				}

				foreach ($violations as $violation)
				{
					$warnings[] = new Violation(
						$violation->code,
						$violation->message,
						'/content/' . $position . $violation->path,
					);
				}

				foreach ($files as [$attr, $fileId])
				{
					$warnings[] = new Violation(
						ParseWarning::FILE_NOT_ACCESSIBLE,
						($attr === 'diskObjectId' ? 'The Disk file ' : 'The file ') . $fileId
							. ' is not available to the user, the block is kept as text',
						'/content/' . $position,
					);
				}

				$text = JsCompat::trim(
					$single && $unit['source'] !== '' ? $unit['source'] : self::textOf($node, $refused),
				);
				$paragraph = $text === ''
					? null
					: ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]];
				if ($paragraph === null || $this->schema->validateTree($paragraph) !== [])
				{
					$warnings[] = new Violation(
						ParseWarning::BLOCK_DROPPED,
						'The block does not fit the schema and has no text, it is dropped',
						'/content/' . $position,
					);

					continue;
				}

				$blocks[] = $paragraph;
				$position++;
			}
		}

		return $blocks;
	}

	/**
	 * Drops empty texts, resolves the marks of every text.
	 *
	 * @param array<string, mixed> $node
	 * @return array<string, mixed>
	 */
	private function clean(array $node): array
	{
		if (($node['type'] ?? '') === 'text')
		{
			if (!empty($node['marks']))
			{
				$marks = $this->sanitizeMarks($node['marks']);
				if ($marks === [])
				{
					unset($node['marks']);
				}
				else
				{
					$node['marks'] = $marks;
				}
			}

			return $node;
		}

		if (isset($node['content']) && is_array($node['content']))
		{
			$children = [];
			foreach ($node['content'] as $child)
			{
				if (($child['type'] ?? '') === 'text' && ($child['text'] ?? '') === '')
				{
					continue;
				}
				$children[] = $this->clean($child);
			}
			$node['content'] = $children;
		}

		return $node;
	}

	/**
	 * Marks the schema does not know are dropped, a link to a forbidden address is dropped, and of two marks
	 * that exclude each other the one applied later stays.
	 *
	 * @param list<array<string, mixed>> $marks
	 * @return list<array<string, mixed>>
	 */
	private function sanitizeMarks(array $marks): array
	{
		$single = count($marks) === 1 && ($marks[0]['type'] ?? '') === 'link' ? $marks[0]['attrs'] ?? [] : null;
		if ($single !== null && is_string($single['href'] ?? null))
		{
			$title = $single['title'] ?? null;
			$key = is_string($title) ? 's' . $title : 'n';
			$known = $this->linkMarks[$single['href']][$key] ?? null;
			if ($known === null)
			{
				$known = $this->sanitizeMarksOf($marks);
				$this->linkMarks[$single['href']][$key] = $known;
			}
			elseif ($known === [])
			{
				$this->droppedLinks++;
			}

			return $known;
		}

		return $this->sanitizeMarksOf($marks);
	}

	/**
	 * @param list<array<string, mixed>> $marks
	 * @return list<array<string, mixed>>
	 */
	private function sanitizeMarksOf(array $marks): array
	{
		$out = [];
		foreach ($marks as $mark)
		{
			$spec = $this->schema->getMarkSpec((string)($mark['type'] ?? ''));
			if ($spec === null)
			{
				continue;
			}

			if ($spec->name === 'link')
			{
				$href = LinkPolicy::href($mark['attrs']['href'] ?? null);
				if ($href === null)
				{
					$this->droppedLinks++;

					continue;
				}
				$mark['attrs']['href'] = $href;
			}

			for ($i = count($out) - 1; $i >= 0; $i--)
			{
				$existing = $this->schema->getMarkSpec((string)$out[$i]['type']);
				if ($existing === null)
				{
					continue;
				}
				if (
					in_array($existing->name, $spec->excludedNames(), true)
					|| in_array($spec->name, $existing->excludedNames(), true)
				)
				{
					array_splice($out, $i, 1);
				}
			}
			$out[] = $mark;
		}

		return $out;
	}

	/**
	 * What is left of a block that cannot stay as it is: its texts, and the marker of every refused file.
	 *
	 * @param array<string, mixed> $node
	 * @param array<string, array<int, true>> $refused by the attribute that names the file
	 */
	private static function textOf(array $node, array $refused): string
	{
		if (($node['type'] ?? '') === 'text')
		{
			return (string)($node['text'] ?? '');
		}

		$kind = self::ASSET_KINDS[$node['type'] ?? ''] ?? null;
		if ($kind !== null)
		{
			$objectId = self::idOf($node, 'diskObjectId');
			if ($objectId !== null && isset($refused['diskObjectId'][$objectId]))
			{
				return '[[disk ' . $kind . ' objectId=' . $objectId . ']]';
			}

			$fileId = self::idOf($node, 'fileId');
			if ($fileId !== null && isset($refused['fileId'][$fileId]))
			{
				return '[[' . $kind . ' fileId=' . $fileId . ']]';
			}
		}

		$text = '';
		foreach ($node['content'] ?? [] as $child)
		{
			$text .= self::textOf($child, $refused);
		}

		return $text;
	}

	/**
	 * The files of all the units that the user may not use, asked in one call.
	 *
	 * @param list<array{nodes: list<array<string, mixed>>, source: string}> $units
	 * @return array<string, array<int, true>> by the attribute that names the file; no key without refused files
	 */
	private function refusedFiles(array $units): array
	{
		if ($this->refuseFiles === null)
		{
			return [];
		}

		$ids = array_fill_keys(self::FILE_ATTRS, []);
		foreach ($units as $unit)
		{
			foreach ($unit['nodes'] as $node)
			{
				self::collectFileIds($node, $ids);
			}
		}
		if (array_filter($ids) === [])
		{
			return [];
		}

		$answer = ($this->refuseFiles)(array_map('array_keys', $ids));
		$refused = [];
		foreach (self::FILE_ATTRS as $attr)
		{
			if (!empty($answer[$attr]))
			{
				$refused[$attr] = array_fill_keys(array_map('intval', $answer[$attr]), true);
			}
		}

		return $refused;
	}

	/**
	 * @param array<string, mixed> $node
	 * @param array<string, array<int, true>> $ids
	 */
	private static function collectFileIds(array $node, array &$ids): void
	{
		foreach (self::FILE_ATTRS as $attr)
		{
			$id = self::idOf($node, $attr);
			if ($id !== null)
			{
				$ids[$attr][$id] = true;
			}
		}

		foreach ($node['content'] ?? [] as $child)
		{
			if (is_array($child))
			{
				self::collectFileIds($child, $ids);
			}
		}
	}

	/**
	 * @param array<string, mixed> $node
	 * @param array<string, array<int, true>> $refused
	 * @return list<array{string, int}> the refused files the node and its children refer to, with the attribute
	 */
	private static function filesIn(array $node, array $refused): array
	{
		$ids = array_fill_keys(self::FILE_ATTRS, []);
		self::collectFileIds($node, $ids);

		$files = [];
		foreach ($ids as $attr => $attrIds)
		{
			foreach (array_keys($attrIds) as $id)
			{
				if (isset($refused[$attr][$id]))
				{
					$files[] = [$attr, $id];
				}
			}
		}

		return $files;
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private static function idOf(array $node, string $attr): ?int
	{
		$id = $node['attrs'][$attr] ?? null;
		if (is_string($id) && preg_match('/^[0-9]{1,18}$/D', $id) === 1)
		{
			$id = (int)$id;
		}

		return is_int($id) && $id > 0 ? $id : null;
	}
}
