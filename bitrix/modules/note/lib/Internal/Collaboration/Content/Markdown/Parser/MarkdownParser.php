<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\CanonicalJson;
use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Violation;

/**
 * Markdown to ProseMirror JSON: the inverse of {@see \Bitrix\Note\Internal\Collaboration\Content\Markdown\Renderer},
 * reading a markdown text as `note.editor` does (`safeParseMarkdown`). A text that is not markdown the editor
 * understands is plain paragraphs, nothing is thrown away silently: what did not fit the schema is in the
 * warnings.
 */
final class MarkdownParser
{
	public function __construct(private readonly ?DocumentSchema $schema = null)
	{
	}

	/**
	 * @param ParseBudget|null $budget what the parse may spend; a text that needs more is refused, not degraded
	 * @param \Closure|null $refuseFiles gets the ids of the files the text refers to by their kind and returns those
	 *        that may not be put in the document ({@see DocumentGuard::__construct()}): a block with such a file is
	 *        replaced with its text
	 * @throws MarkdownTooComplexException
	 */
	public function parse(string $markdown, ?ParseBudget $budget = null, ?\Closure $refuseFiles = null): ParseResult
	{
		$schema = $this->schema ?? DocumentSchema::instance();
		$warnings = [];

		if (!mb_check_encoding($markdown, 'UTF-8'))
		{
			$markdown = mb_scrub($markdown, 'UTF-8');
			$warnings[] = new Violation(
				ParseWarning::INVALID_UTF8,
				'The text is not valid UTF-8, the broken bytes are replaced',
			);
		}

		$units = [];
		$partial = false;
		$linkRefused = false;
		$assetWithoutKind = false;
		if ($markdown !== '')
		{
			$read = (new MarkdownReader($budget))->read($markdown);
			$units = $read['units'];
			$partial = $read['partial'];
			$linkRefused = $read['linkRefused'];
			$assetWithoutKind = $read['assetWithoutKind'];
			unset($read);
		}
		if ($partial)
		{
			$warnings[] = new Violation(
				ParseWarning::PARTIALLY_PARSED,
				'A part of the text was not parsed as markdown: it is too long or too complex',
			);
		}

		if ($assetWithoutKind)
		{
			$warnings[] = new Violation(
				ParseWarning::ASSET_WITHOUT_KIND,
				'An attachment names no kind of attachment, it is not read as one',
			);
		}

		$guard = new DocumentGuard($schema, $budget, $refuseFiles);
		$blocks = $guard->guard($units, $warnings);
		unset($units);
		if ($linkRefused || $guard->droppedLinks() > 0)
		{
			$warnings[] = new Violation(
				ParseWarning::LINK_DROPPED,
				'A link to an address that is not allowed lost the link, its text stays',
			);
		}
		// Normalizing copies the whole tree.
		$budget?->assertMemory(2.0);
		if ($blocks === [])
		{
			$blocks = [['type' => 'paragraph']];
		}

		return new ParseResult($this->normalize($schema, $blocks), $warnings);
	}

	/**
	 * The same tree as `normalizeTree` of the whole document, made node by node: a node of the guarded tree is
	 * dropped as soon as it is normalized, and equal mark lists are one array, not a copy for every text.
	 *
	 * @param list<array<string, mixed>> $blocks
	 * @return array<string, mixed>
	 */
	private function normalize(DocumentSchema $schema, array &$blocks): array
	{
		$pool = [];
		$children = $this->normalizeChildren($schema, $blocks, $pool);

		return $children === [] ? ['type' => 'doc'] : ['type' => 'doc', 'content' => $children];
	}

	/**
	 * @param array<int, mixed> $content
	 * @param array<string, list<array<string, mixed>>> $pool
	 * @return list<array<string, mixed>>
	 */
	private function normalizeChildren(DocumentSchema $schema, array &$content, array &$pool): array
	{
		$children = [];
		foreach (array_keys($content) as $key)
		{
			$child = $this->take($content, $key);
			if (!is_array($child) || !is_string($child['type'] ?? null) || $child['type'] === '')
			{
				continue;
			}

			if ($child['type'] === 'text')
			{
				$text = is_string($child['text'] ?? null) ? $child['text'] : '';
				if ($text === '')
				{
					continue;
				}
				$normalized = ['type' => 'text', 'text' => $text];
				if (isset($child['marks']))
				{
					$raw = serialize($child['marks']);
					$marks = $pool[$raw] ??= $schema->normalizeTree(
						['type' => 'text', 'text' => '', 'marks' => $child['marks']],
					)['marks'] ?? [];
					if ($marks !== [])
					{
						$normalized['marks'] = $marks;
					}
				}
				$last = count($children) - 1;
				if (
					$last >= 0
					&& $children[$last]['type'] === 'text'
					&& $this->sameMarks($children[$last], $normalized)
				)
				{
					$children[$last]['text'] .= $normalized['text'];

					continue;
				}
				$children[] = $normalized;

				continue;
			}

			$sub = $child['content'] ?? null;
			unset($child['content']);
			$normalized = $schema->normalizeTree($child);
			unset($child);
			if (is_array($sub) && $sub !== [])
			{
				$inner = $this->normalizeChildren($schema, $sub, $pool);
				unset($sub);
				if ($inner !== [])
				{
					$marks = $normalized['marks'] ?? null;
					unset($normalized['marks']);
					$normalized['content'] = $inner;
					if ($marks !== null)
					{
						$normalized['marks'] = $marks;
					}
				}
			}
			if (isset($normalized['marks']))
			{
				$normalized['marks'] = $pool[serialize($normalized['marks'])] ??= $normalized['marks'];
			}
			$children[] = $normalized;
		}

		return $children;
	}

	/**
	 * @param array<string, mixed> $a
	 * @param array<string, mixed> $b
	 */
	private function sameMarks(array $a, array $b): bool
	{
		$left = $a['marks'] ?? [];
		$right = $b['marks'] ?? [];

		return $left === $right || CanonicalJson::normalize($left) === CanonicalJson::normalize($right);
	}

	/**
	 * @param array<int, mixed> $list
	 */
	private function take(array &$list, int $index): mixed
	{
		$value = $list[$index];
		$list[$index] = null;

		return $value;
	}
}
