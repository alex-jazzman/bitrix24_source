<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Reads a markdown text into the units of the document: the blocks of the top level with the source of each.
 */
final class MarkdownReader
{
	public function __construct(private readonly ?ParseBudget $budget = null)
	{
	}

	/**
	 * @return array{
	 *     units: list<array{nodes: list<array<string, mixed>>, source: string}>,
	 *     partial: bool,
	 *     linkRefused: bool,
	 *     assetWithoutKind: bool,
	 * }
	 */
	public function read(string $markdown): array
	{
		$context = new ParseContext($this->budget);
		$lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $markdown));
		$units = (new BlockParser($context))->parse($lines);
		unset($lines);

		$inline = new InlineParser($context);
		foreach ($units as &$unit)
		{
			foreach ($unit['nodes'] as &$node)
			{
				$this->resolve($node, $context, $inline);
			}
			unset($node);
		}
		unset($unit);

		return [
			'units' => $units,
			'partial' => $context->partial,
			'linkRefused' => $context->linkRefused,
			'assetWithoutKind' => $context->assetWithoutKind,
		];
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function resolve(array &$node, ParseContext $context, InlineParser $inline): void
	{
		$context->nodes(1);
		if (isset($node['_inline']))
		{
			$content = $inline->parse($node['_inline']);
			unset($node['_inline']);
			if ($content !== [])
			{
				$context->nodes(count($content));
				$node['content'] = $content;
			}

			return;
		}

		if (isset($node['content']))
		{
			$split = false;
			foreach ($node['content'] as &$child)
			{
				if (isset($child['_split']))
				{
					$split = true;
					continue;
				}
				$this->resolve($child, $context, $inline);
			}
			unset($child);

			if ($split)
			{
				$content = [];
				foreach ($node['content'] as $child)
				{
					if (isset($child['_split']))
					{
						array_push($content, ...$this->splitAtAttachments($child, $context, $inline));
						continue;
					}
					$content[] = $child;
				}
				$node['content'] = $content;
			}
		}
	}

	/**
	 * The paragraph of a cell with a stand-in for each attachment {@see TableReader::ATTACHMENT_STAND_IN}, read with
	 * its marks and cut into paragraphs at the attachments. A stand-in the reading takes into a link or an attribute
	 * leaves the cell cut as it is written, each part read by itself.
	 *
	 * @param array<string, mixed> $run
	 * @return list<array<string, mixed>>
	 */
	private function splitAtAttachments(array $run, ParseContext $context, InlineParser $inline): array
	{
		$attachments = array_values(array_filter(
			$run['_split'],
			static fn(array $block): bool => !isset($block['_inline']),
		));
		$pieces = self::cutAtStandIns($inline->parse($run['_inline']), count($attachments));
		if ($pieces === null)
		{
			$blocks = $run['_split'];
			foreach ($blocks as &$block)
			{
				$this->resolve($block, $context, $inline);
			}
			unset($block);

			return $blocks;
		}

		$blocks = [];
		foreach ($pieces as $index => $piece)
		{
			if (!self::isBlank($piece))
			{
				$context->nodes(1 + count($piece));
				$blocks[] = ['type' => 'paragraph', 'content' => $piece];
			}
			if (isset($attachments[$index]))
			{
				$context->nodes(1);
				$blocks[] = $attachments[$index];
			}
		}

		return $blocks;
	}

	/**
	 * @param list<array<string, mixed>> $content
	 * @return list<list<array<string, mixed>>>|null the inline content between the stand-ins, null when a stand-in
	 *     is not a text of its own
	 */
	private static function cutAtStandIns(array $content, int $count): ?array
	{
		$pieces = [[]];
		foreach ($content as $node)
		{
			$text = $node['text'] ?? null;
			unset($node['text']);
			if (self::holdsStandIn($node))
			{
				return null;
			}
			if ($node['type'] !== 'text')
			{
				$pieces[count($pieces) - 1][] = $node;
				continue;
			}

			foreach (explode(TableReader::ATTACHMENT_STAND_IN, (string)$text) as $index => $part)
			{
				if (str_contains($part, "\u{E000}"))
				{
					return null;
				}
				if ($index > 0)
				{
					$pieces[] = [];
				}
				if ($part !== '')
				{
					$pieces[count($pieces) - 1][] = ['type' => 'text', 'text' => $part] + $node;
				}
			}
		}

		return count($pieces) === $count + 1 ? $pieces : null;
	}

	private static function holdsStandIn(array $value): bool
	{
		$found = false;
		array_walk_recursive($value, static function (mixed $item) use (&$found): void {
			$found = $found || (is_string($item) && str_contains($item, "\u{E000}"));
		});

		return $found;
	}

	/**
	 * @param list<array<string, mixed>> $piece
	 */
	private static function isBlank(array $piece): bool
	{
		foreach ($piece as $node)
		{
			if ($node['type'] !== 'text' || trim($node['text'], " \t") !== '')
			{
				return false;
			}
		}

		return true;
	}
}
