<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Xml;

use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewText;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\TypeContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;

/**
 * A node that has children: the root fragment of a document, or an element (see {@see XmlElement}).
 * Children are counted by the visible units: every element and text is one.
 */
class XmlFragment
{
	public function __construct(public readonly Doc $doc, protected readonly YType $type)
	{
	}

	/**
	 * @return list<XmlElement|XmlText|ForeignNode>
	 */
	public function toArray(): array
	{
		$children = [];
		for ($item = $this->type->start; $item !== null; $item = $item->right)
		{
			if ($item->deleted || !$item->content->isCountable())
			{
				continue;
			}

			$content = $item->content;
			if ($content instanceof TypeContent)
			{
				MemoryGuard::beforeAppend(count($children));
				$children[] = $this->doc->viewOf($content->type);

				continue;
			}

			$values = $content instanceof AnyContent ? $content->values() : [];
			for ($i = 0; $i < $item->length; $i++)
			{
				MemoryGuard::beforeAppend(count($children));
				$children[] = new ForeignNode(self::kindOf($content), $values[$i] ?? null);
			}
		}

		return $children;
	}

	public function count(): int
	{
		$count = 0;
		for ($item = $this->type->start; $item !== null; $item = $item->right)
		{
			if (!$item->deleted && $item->content->isCountable())
			{
				$count += $item->length;
			}
		}

		return $count;
	}

	/**
	 * Puts the new nodes at the index among the visible children. Works only inside {@see Doc::transact()}.
	 *
	 * @param list<NewElement|NewText> $nodes
	 */
	public function insert(int $index, array $nodes): void
	{
		$this->doc->transaction()->insertChildren($this->type, $index, $nodes);
	}

	/**
	 * Deletes visible children with everything inside them. Works only inside {@see Doc::transact()}.
	 */
	public function delete(int $index, int $length): void
	{
		$this->doc->transaction()->deleteChildren($this->type, $index, $length);
	}

	private static function kindOf(object $content): string
	{
		$name = (new \ReflectionClass($content))->getShortName();

		return strtolower(substr($name, 0, -strlen('Content')));
	}
}
