<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewText;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\JsonObject;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlFragment;

/**
 * Writes ProseMirror JSON into a Yjs tree in the form `@tiptap/y-tiptap` 3 uses: a node is an XmlElement named
 * after the node type whose attributes are the attrs of the node that are not null (defaults included), a run of
 * text nodes is one XmlText whose formatting attributes are the marks (name = mark, value = all attrs of the
 * mark), an inline atom is an element between the texts, an empty block has no children.
 *
 * The result is the canonical form of {@see ProseMirrorProjector}: the input is validated against the schema
 * first and brought to the shape {@see DocumentSchema::normalizeTree()} produces (defaults filled, marks in the
 * order of the schema, equal neighbouring texts merged). Nothing is written when the tree is invalid.
 * A mark that overlaps itself (`diffChange`) is transient UI state: a tree that holds it is refused.
 */
final class ProseMirrorWriter
{
	private const TRANSIENT_MARK = 'diffChange';

	/**
	 * Builds the Yjs form of a list of sibling nodes (blocks, or inline content with text nodes) without putting it
	 * anywhere: the nodes are inserted later with {@see XmlFragment::insert()}.
	 *
	 * @param list<array<string, mixed>> $pmNodes
	 * @return list<NewElement|NewText>
	 * @throws InvalidTreeException
	 */
	public static function createNodes(array $pmNodes, ?DocumentSchema $schema = null): array
	{
		$schema ??= DocumentSchema::instance();
		$pmNodes = array_values($pmNodes);
		$violations = [];
		foreach ($pmNodes as $i => $node)
		{
			foreach ($schema->validateTree(is_array($node) ? $node : []) as $violation)
			{
				$violations[] = new Violation($violation->code, $violation->message, "/{$i}{$violation->path}");
			}
		}
		if ($violations !== [])
		{
			throw InvalidTreeException::fromViolations($violations);
		}

		return self::siblingsOf(self::normalizeList($schema, $pmNodes));
	}

	/**
	 * @param array<string, mixed> $pmNode a node that is an element in Yjs (not a text)
	 * @throws InvalidTreeException
	 */
	public static function createElement(array $pmNode, ?DocumentSchema $schema = null): NewElement
	{
		$nodes = self::createNodes([$pmNode], $schema);
		if (count($nodes) !== 1 || !$nodes[0] instanceof NewElement)
		{
			throw new InvalidTreeException('A text node is not an element');
		}

		return $nodes[0];
	}

	/**
	 * Replaces the children [from, to) of the parent with the new nodes in one transaction: the old ones are
	 * deleted, the new ones take their place. The parent must be integrated into a document.
	 *
	 * @param list<array<string, mixed>> $pmNodes
	 * @return string|null V1 update of the transaction (what a client needs to get to the new state), null when
	 *         nothing changed
	 * @throws InvalidTreeException when the new nodes or the resulting children do not fit the schema
	 */
	public static function replaceChildren(
		XmlFragment $parent,
		int $from,
		int $to,
		array $pmNodes,
		?DocumentSchema $schema = null,
	): ?string
	{
		$nodes = self::prepareReplacement($parent, $from, $to, $pmNodes, $schema ?? DocumentSchema::instance());
		if ($nodes === null)
		{
			return null;
		}

		return $parent->doc->transact(
			static function () use ($parent, $from, $to, $nodes): void
			{
				self::applyReplacement($parent, $from, $to, $nodes);
			},
		);
	}

	/**
	 * The same replacement for a caller that owns the transaction: it runs several replacements in one
	 * {@see Doc::transact()} and so gets one update for all of them. Must be called inside that
	 * transaction; the indexes refer to the children as they are at the moment of the call, so a caller that
	 * replaces several ranges goes from the end of the parent to its start.
	 *
	 * @param list<array<string, mixed>> $pmNodes
	 * @return bool false when there was nothing to change
	 * @throws InvalidTreeException when the new nodes or the resulting children do not fit the schema
	 */
	public static function replaceChildrenIn(
		XmlFragment $parent,
		int $from,
		int $to,
		array $pmNodes,
		?DocumentSchema $schema = null,
	): bool
	{
		$nodes = self::prepareReplacement($parent, $from, $to, $pmNodes, $schema ?? DocumentSchema::instance());
		if ($nodes === null)
		{
			return false;
		}

		self::applyReplacement($parent, $from, $to, $nodes);

		return true;
	}

	/**
	 * Validates the replacement against the schema without changing anything.
	 *
	 * @param list<array<string, mixed>> $pmNodes
	 * @return list<NewElement|NewText>|null the nodes to insert, null when there is nothing to change
	 * @throws InvalidTreeException
	 */
	private static function prepareReplacement(
		XmlFragment $parent,
		int $from,
		int $to,
		array $pmNodes,
		DocumentSchema $schema,
	): ?array
	{
		$children = $parent->toArray();
		if ($from < 0 || $to < $from || $to > count($children))
		{
			throw new InvalidTreeException("The range [{$from}, {$to}) is outside of the children");
		}

		$pmNodes = self::carryColumnWidths($children, $from, $to, array_values($pmNodes));
		$nodes = self::createNodes($pmNodes, $schema);
		if ($nodes === [] && $from === $to)
		{
			return null;
		}

		// The new nodes are checked as PM nodes, with their marks: the Yjs text they become carries them as
		// formatting attributes the content check cannot see, and a parent that allows no marks (a code
		// block) would take a bold text the client then rebuilds with a patch of its own. The nodes that stay
		// are checked by their type only, what they carry was there before this write.
		$types = [];
		foreach (array_slice($children, 0, $from) as $child)
		{
			self::addExistingType($types, $parent, $child, $schema);
		}
		foreach (self::normalizeList($schema, array_values($pmNodes)) as $node)
		{
			$types[] = ['type' => (string)($node['type'] ?? ''), 'marks' => $node['marks'] ?? []];
		}
		foreach (array_slice($children, $to) as $child)
		{
			self::addExistingType($types, $parent, $child, $schema);
		}
		$error = $schema->checkChildren($parent instanceof XmlElement ? $parent->nodeName : 'doc', $types);
		if ($error !== null)
		{
			throw new InvalidTreeException($error);
		}

		return $nodes;
	}

	/**
	 * The markdown of a table holds no widths of columns, but the editor writes them into the cells on the first
	 * sync and the user may have dragged them. A table that replaces a table of the same number of columns keeps
	 * their widths (by the index of the column, the old and the new tables pair up in order, and only when the
	 * ranges hold the same number of tables); in any other case the new cells get none and the editor sets its own.
	 *
	 * @param list<mixed> $children children of the parent before the replacement
	 * @param list<array<string, mixed>> $pmNodes
	 * @return list<array<string, mixed>>
	 */
	private static function carryColumnWidths(array $children, int $from, int $to, array $pmNodes): array
	{
		$tables = [];
		foreach ($pmNodes as $i => $node)
		{
			if (is_array($node) && ($node['type'] ?? null) === 'table')
			{
				$tables[] = $i;
			}
		}
		if ($tables === [])
		{
			return $pmNodes;
		}

		$old = [];
		foreach (array_slice($children, $from, $to - $from) as $child)
		{
			if ($child instanceof XmlElement && $child->nodeName === 'table')
			{
				$old[] = $child;
			}
		}
		if (count($tables) !== count($old))
		{
			return $pmNodes;
		}

		foreach ($tables as $position => $i)
		{
			$rows = $pmNodes[$i]['content'] ?? null;
			$columns = self::countColumns(is_array($rows) ? $rows[0] ?? null : null);
			$pmNodes[$i] = self::applyColumnWidths($pmNodes[$i], self::readColumnWidths($old[$position], $columns));
		}

		return $pmNodes;
	}

	/**
	 * Widths of the columns of the first row, null for a column that has none. A row of more columns than the
	 * table it is read for has no widths to give: the span of a cell comes from the journal and is not walked
	 * past that number.
	 *
	 * @return list<int|float|null>
	 */
	private static function readColumnWidths(XmlElement $table, int $columns): array
	{
		foreach ($table->toArray() as $row)
		{
			if (!$row instanceof XmlElement || $row->nodeName !== 'tableRow')
			{
				continue;
			}

			$widths = [];
			foreach ($row->toArray() as $cell)
			{
				if (!$cell instanceof XmlElement)
				{
					continue;
				}

				$span = $cell->getAttribute('colspan');
				$count = is_int($span) && $span > 1 ? $span : 1;
				if ($count > $columns - count($widths))
				{
					return [];
				}

				$colwidth = $cell->getAttribute('colwidth');
				for ($i = 0; $i < $count; $i++)
				{
					$width = is_array($colwidth) ? ($colwidth[$i] ?? null) : null;
					$widths[] = is_int($width) || is_float($width) ? $width : null;
				}
			}

			return $widths;
		}

		return [];
	}

	/**
	 * @param array<string, mixed> $table
	 * @param list<int|float|null> $widths
	 * @return array<string, mixed>
	 */
	private static function applyColumnWidths(array $table, array $widths): array
	{
		$rows = $table['content'] ?? [];
		if (
			!is_array($rows)
			|| count(array_filter($widths, static fn($width): bool => $width !== null)) === 0
			|| self::countColumns($rows[0] ?? null) !== count($widths)
		)
		{
			return $table;
		}

		foreach ($rows as $r => $row)
		{
			$column = 0;
			foreach (is_array($row['content'] ?? null) ? $row['content'] : [] as $c => $cell)
			{
				$span = max(1, (int)($cell['attrs']['colspan'] ?? 1));
				$cellWidths = array_slice($widths, $column, $span);
				$column += $span;
				if (count($cellWidths) === $span && !in_array(null, $cellWidths, true))
				{
					$rows[$r]['content'][$c]['attrs']['colwidth'] = $cellWidths;
				}
			}
		}
		$table['content'] = $rows;

		return $table;
	}

	private static function countColumns(mixed $row): int
	{
		$count = 0;
		foreach (is_array($row) && is_array($row['content'] ?? null) ? $row['content'] : [] as $cell)
		{
			$span = max(1, (int)($cell['attrs']['colspan'] ?? 1));
			$count = $span > PHP_INT_MAX - $count ? PHP_INT_MAX : $count + $span;
		}

		return $count;
	}

	/**
	 * A child that stays is checked by its type. The ones the editor would not show at all - an element the
	 * schema does not know, a text among the blocks of the document - are not counted: the projection
	 * leaves them out as well, and a document with such a leftover must stay editable around it.
	 *
	 * @param list<array<string, mixed>> $types
	 */
	private static function addExistingType(
		array &$types,
		XmlFragment $parent,
		mixed $child,
		DocumentSchema $schema,
	): void
	{
		if ($child instanceof XmlElement)
		{
			if ($schema->isKnownNode($child->nodeName) && $child->nodeName !== 'text')
			{
				$types[] = ['type' => $child->nodeName];
			}

			return;
		}

		if ($parent instanceof XmlElement)
		{
			$types[] = ['type' => 'text'];
		}
	}

	/**
	 * @param list<NewElement|NewText> $nodes
	 */
	private static function applyReplacement(XmlFragment $parent, int $from, int $to, array $nodes): void
	{
		$parent->delete($from, $to - $from);
		$parent->insert($from, $nodes);
	}

	/**
	 * Siblings in the form of the engine: an element for every node that is not a text, one text for every run of
	 * neighbouring texts.
	 *
	 * @param list<array<string, mixed>> $nodes normalized sibling nodes
	 * @return list<NewElement|NewText>
	 * @throws InvalidTreeException
	 */
	private static function siblingsOf(array $nodes): array
	{
		$siblings = [];
		$count = count($nodes);
		$i = 0;
		while ($i < $count)
		{
			if (!self::isText($nodes[$i]))
			{
				$siblings[] = self::elementOf($nodes[$i]);
				$i++;

				continue;
			}

			$runEnd = $i + 1;
			while ($runEnd < $count && self::isText($nodes[$runEnd]))
			{
				$runEnd++;
			}
			$siblings[] = self::textOf(array_slice($nodes, $i, $runEnd - $i));
			$i = $runEnd;
		}

		return $siblings;
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private static function isText(array $node): bool
	{
		return ($node['type'] ?? null) === 'text';
	}

	/**
	 * Null attributes are not stored: the client reads a missing one as its default.
	 *
	 * @param array<string, mixed> $node
	 * @throws InvalidTreeException
	 */
	private static function elementOf(array $node): NewElement
	{
		$stored = array_filter(
			is_array($node['attrs'] ?? null) ? $node['attrs'] : [],
			static fn(mixed $value): bool => $value !== null,
		);
		$content = is_array($node['content'] ?? null) ? array_values($node['content']) : [];

		return new NewElement(
			(string)$node['type'],
			array_map(self::toValue(...), $stored),
			self::siblingsOf($content),
		);
	}

	/**
	 * One insert per text node, its marks as the formatting; an empty node adds nothing.
	 *
	 * @param list<array<string, mixed>> $run
	 * @throws InvalidTreeException
	 */
	private static function textOf(array $run): NewText
	{
		$inserts = [];
		foreach ($run as $node)
		{
			$text = (string)($node['text'] ?? '');
			if ($text === '')
			{
				continue;
			}

			$insert = ['insert' => $text];
			$format = self::formatOf(is_array($node['marks'] ?? null) ? $node['marks'] : []);
			if ($format !== [])
			{
				$insert['attributes'] = $format;
			}
			$inserts[] = $insert;
		}

		return new NewText($inserts);
	}

	/**
	 * @param list<array<string, mixed>> $marks
	 * @return array<string, JsonObject>
	 * @throws InvalidTreeException
	 */
	private static function formatOf(array $marks): array
	{
		$format = [];
		foreach ($marks as $mark)
		{
			$name = (string)($mark['type'] ?? '');
			if ($name === self::TRANSIENT_MARK)
			{
				throw new InvalidTreeException('The mark "' . $name . '" is transient and is never written');
			}
			$format[$name] = self::toObject(is_array($mark['attrs'] ?? null) ? $mark['attrs'] : []);
		}

		return $format;
	}

	/**
	 * A value of an attribute in the form of the engine: a JSON object is an object, a list stays a list.
	 */
	private static function toValue(mixed $value): mixed
	{
		if (!is_array($value))
		{
			return $value;
		}

		return array_is_list($value) ? array_map(self::toValue(...), $value) : self::toObject($value);
	}

	/**
	 * @param array<int|string, mixed> $items
	 */
	private static function toObject(array $items): JsonObject
	{
		return new JsonObject(array_map(self::toValue(...), $items));
	}

	/**
	 * @param list<array<string, mixed>> $nodes
	 * @return list<array<string, mixed>>
	 */
	private static function normalizeList(DocumentSchema $schema, array $nodes): array
	{
		// the container is only a carrier: it makes the schema normalize the list as the content of a node
		return $schema->normalizeTree(['type' => 'doc', 'content' => $nodes])['content'] ?? [];
	}
}
