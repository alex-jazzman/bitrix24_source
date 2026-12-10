<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\BinaryData;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Int64;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\JsonObject;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Undefined;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlText;

/**
 * Builds the ProseMirror JSON of a document out of its Yjs state the way the editor does on the client.
 *
 * The children of the `prosemirror` fragment are the blocks of the document, an XmlElement is a node named after
 * its nodeName, its attributes are the Yjs attributes (the schema fills the rest with defaults), an XmlText is a
 * sequence of text nodes whose marks are the formatting attributes of the text (name = mark, value = mark attrs;
 * a hash suffix `--xxxxxxxx` of overlapping marks is cut). What the schema rejects is left out and reported, as
 * the client drops it: an element with an unknown name or with content that does not match its content
 * expression (children dropped before that do not count), a text with an unknown mark.
 *
 * The result is brought to the canonical shape of {@see DocumentSchema::normalizeTree()}: the rule that fills
 * the defaults of attributes, orders the marks of a text by the schema, merges neighbouring texts with equal
 * marks and omits empty `attrs`, `marks` and `content`.
 */
final class ProseMirrorProjector
{
	public const FRAGMENT = 'prosemirror';

	/**
	 * Elements in one another, the blocks of the document being the first level: far more than the editor makes,
	 * while a tree a client nested deeper would take memory that grows with the square of its depth.
	 */
	public const MAX_DEPTH = 256;

	/** A mark name that overlaps another mark of the same kind ends with this separator and a code of 8 characters. */
	private const MARK_CODE_SEPARATOR = '--';
	private const MARK_CODE_LENGTH = 8;
	private const MARK_CODE_CHARACTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=';

	/**
	 * @var list<Violation>
	 */
	private array $warnings = [];

	/**
	 * @throws InvalidTreeException when the elements are nested deeper than {@see self::MAX_DEPTH}
	 */
	public static function project(Doc $doc, DocumentSchema $schema): ProjectionResult
	{
		return (new self($schema))->run($doc);
	}

	private function __construct(private readonly DocumentSchema $schema)
	{
	}

	private function run(Doc $doc): ProjectionResult
	{
		$blocks = [];
		$yIndexByBlock = [];
		foreach ($doc->getXmlFragment(self::FRAGMENT)->toArray() as $i => $child)
		{
			$path = "/content/{$i}";
			if (!$child instanceof XmlElement)
			{
				// the client cannot read such a fragment at all; the projection only skips the child
				$this->warn(Violation::INVALID_NODE, 'Only elements can be children of the document', $path);

				continue;
			}

			$block = $this->projectElement($child, $path, 1);
			if ($block !== null)
			{
				$blocks[] = $block;
				$yIndexByBlock[] = $i;
			}
		}

		return new ProjectionResult(
			$this->schema->normalizeTree(['type' => 'doc', 'content' => $blocks]),
			$this->warnings,
			$yIndexByBlock,
		);
	}

	/**
	 * @return array<string, mixed>|null null when the schema does not accept the element
	 */
	private function projectElement(XmlElement $element, string $path, int $depth): ?array
	{
		if ($depth > self::MAX_DEPTH)
		{
			throw new InvalidTreeException('The elements are nested deeper than ' . self::MAX_DEPTH);
		}

		$children = [];
		foreach ($element->toArray() as $i => $child)
		{
			$childPath = "{$path}/content/{$i}";
			if ($child instanceof XmlElement)
			{
				$node = $this->projectElement($child, $childPath, $depth + 1);
				if ($node !== null)
				{
					$children[] = $node;
				}
			}
			elseif ($child instanceof XmlText)
			{
				foreach ($this->projectText($child, $childPath) as $textNode)
				{
					$children[] = $textNode;
				}
			}
			else
			{
				$this->warn(Violation::INVALID_NODE, 'Only elements and texts can be children', $childPath);
			}
		}

		$name = $element->nodeName;
		if ($name === 'text' || !$this->schema->isKnownNode($name))
		{
			$this->warn(Violation::UNKNOWN_NODE, "Unknown node \"{$name}\"", $path);

			return null;
		}

		$error = $this->schema->checkChildren($name, $children);
		if ($error !== null)
		{
			$this->warn(Violation::INVALID_CONTENT, $error, $path);

			return null;
		}

		$node = ['type' => $name];
		$attrs = [];
		foreach ($element->getAttributes() as $key => $value)
		{
			$attrs[(string)$key] = self::toPlain($value);
		}
		if ($attrs !== [])
		{
			$node['attrs'] = $attrs;
		}
		if ($children !== [])
		{
			$node['content'] = $children;
		}

		return $node;
	}

	/**
	 * @return list<array<string, mixed>> empty when the text has an unknown mark: the client drops the whole text
	 */
	private function projectText(XmlText $text, string $path): array
	{
		$nodes = [];
		foreach ($text->toDelta() as $op)
		{
			// every operation gets marks of its own, as many as its formatting has
			MemoryGuard::need(count($op['attributes'] ?? []) * MemoryGuard::ENTRY_BYTES * 4);
			MemoryGuard::beforeAppend(count($nodes));
			$marks = $this->marksOf($op['attributes'] ?? []);
			if ($marks === null)
			{
				$this->warn(Violation::UNKNOWN_MARK, 'Text has a mark the schema does not know', $path);

				return [];
			}

			if (is_string($op['insert']))
			{
				$node = ['type' => 'text', 'text' => $op['insert']];
			}
			else
			{
				$node = $this->embedToNode($op['insert']);
				if ($node === null)
				{
					$this->warn(Violation::INVALID_NODE, 'Embedded value is not an inline node', $path);

					continue;
				}
			}
			if ($marks !== [])
			{
				$node['marks'] = $marks;
			}
			$nodes[] = $node;
		}

		return $nodes;
	}

	private static function withoutMarkCode(string $name): string
	{
		$tailLength = strlen(self::MARK_CODE_SEPARATOR) + self::MARK_CODE_LENGTH;
		if (strlen($name) < $tailLength)
		{
			return $name;
		}

		$tail = substr($name, -$tailLength);
		$isCoded = str_starts_with($tail, self::MARK_CODE_SEPARATOR)
			&& strspn($tail, self::MARK_CODE_CHARACTERS, strlen(self::MARK_CODE_SEPARATOR)) === self::MARK_CODE_LENGTH;

		return $isCoded ? substr($name, 0, -$tailLength) : $name;
	}

	/**
	 * @param array<string, mixed> $attributes
	 * @return list<array<string, mixed>>|null null when a mark is unknown
	 */
	private function marksOf(array $attributes): ?array
	{
		$marks = [];
		foreach ($attributes as $key => $value)
		{
			$name = (string)$key;
			$name = self::withoutMarkCode($name);
			if (!$this->schema->isKnownMark($name))
			{
				return null;
			}

			$mark = ['type' => $name];
			$attrs = $value instanceof JsonObject ? self::toPlain($value) : [];
			if ($attrs !== [])
			{
				$mark['attrs'] = $attrs;
			}
			$marks[] = $mark;
		}

		return $marks;
	}

	/**
	 * An embed `{<node name>: <attrs>}` of a known inline node; y-tiptap does not write embeds, it keeps inline
	 * atoms as elements, so this is only a tolerance for foreign writers.
	 *
	 * @return array<string, mixed>|null
	 */
	private function embedToNode(mixed $embed): ?array
	{
		if (!$embed instanceof JsonObject || $embed->count() !== 1)
		{
			return null;
		}

		$name = (string)array_key_first($embed->toArray());
		$spec = $this->schema->getNodeSpec($name);
		if ($spec === null || !$spec->inline || $name === 'text')
		{
			return null;
		}

		$node = ['type' => $name];
		$attrs = $embed->get($name);
		if ($attrs instanceof JsonObject && $attrs->count() > 0)
		{
			$node['attrs'] = self::toPlain($attrs);
		}

		return $node;
	}

	/**
	 * Yjs values as PHP JSON values: objects become arrays with string keys, values JSON cannot hold become null.
	 * A value the formatting of many texts shares is copied for each of them.
	 */
	private static function toPlain(mixed $value): mixed
	{
		if ($value instanceof JsonObject)
		{
			$items = $value->toArray();
			MemoryGuard::need(count($items) * MemoryGuard::ENTRY_BYTES * 2);
			$plain = [];
			foreach ($items as $key => $item)
			{
				$plain[(string)$key] = self::toPlain($item);
			}

			return $plain;
		}
		if (is_array($value))
		{
			MemoryGuard::need(count($value) * MemoryGuard::ENTRY_BYTES * 2);

			return array_map(self::toPlain(...), $value);
		}
		if ($value instanceof Int64)
		{
			return $value->value;
		}
		if ($value instanceof Undefined || $value instanceof BinaryData)
		{
			return null;
		}
		// JSON.stringify turns NaN and Infinity into null, and so does the client when it saves the tree
		if (is_float($value) && !is_finite($value))
		{
			return null;
		}

		return $value;
	}

	private function warn(string $code, string $message, string $path): void
	{
		MemoryGuard::beforeAppend(count($this->warnings));
		$this->warnings[] = new Violation($code, $message, $path);
	}
}
