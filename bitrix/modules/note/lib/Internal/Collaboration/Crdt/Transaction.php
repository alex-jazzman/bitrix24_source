<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Build\NewText;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\Content;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\EmbedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\FormatContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\TypeContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Integrator;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Item;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\StructStore;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;

/**
 * The changes one client makes in one go: delete children, put new nodes among the children. Obtained from
 * {@see Doc::transact()}; the update of everything done is produced when that call ends.
 */
final class Transaction
{
	public function __construct(
		private readonly int $clientId,
		private readonly StructStore $store,
		private readonly Integrator $integrator,
	)
	{
	}

	/**
	 * Puts the nodes into the list of the parent so that the first of them is the child number $index among the
	 * visible ones. The neighbours are the ones the author of the change sees: the visible unit on the left, and
	 * whatever stands physically on the right of it, deleted or not.
	 *
	 * @param list<NewElement|NewText> $nodes
	 * @throws CrdtException when the index is beyond the visible children
	 */
	public function insertChildren(YType $parent, int $index, array $nodes): void
	{
		if ($index < 0)
		{
			throw new CrdtException('An index of a child cannot be negative');
		}

		$left = null;
		$right = $parent->start;
		$remaining = $index;
		while ($right !== null && $remaining > 0)
		{
			$item = $right;
			if (!$item->deleted && $item->content->isCountable())
			{
				if ($remaining < $item->length)
				{
					$this->store->split($item, $remaining);
				}
				$remaining -= $item->length;
			}
			$left = $item;
			$right = $item->right;
		}
		if ($remaining > 0)
		{
			throw new CrdtException("The index {$index} is beyond the children of the node");
		}

		$rightId = $right !== null ? [$right->client, $right->clock] : null;
		$originId = $left !== null ? [$left->client, $left->end() - 1] : null;
		foreach ($nodes as $node)
		{
			$item = $this->writeNode($node, $parent, $originId, $rightId);
			$originId = [$item->client, $item->end() - 1];
		}
	}

	/**
	 * @throws CrdtException when the range is beyond the visible children
	 */
	public function deleteChildren(YType $parent, int $index, int $length): void
	{
		if ($index < 0 || $length < 0)
		{
			throw new CrdtException('A range of children cannot be negative');
		}

		$skip = $index;
		$remaining = $length;
		for ($item = $parent->start; $item !== null && $remaining > 0; $item = $item->right)
		{
			if ($item->deleted || !$item->content->isCountable())
			{
				continue;
			}
			if ($skip >= $item->length)
			{
				$skip -= $item->length;

				continue;
			}
			if ($skip > 0)
			{
				$item = $this->store->split($item, $skip);
				$skip = 0;
			}
			if ($item->length > $remaining)
			{
				$this->store->split($item, $remaining);
			}
			$remaining -= $item->length;
			$this->integrator->deleteItem($item);
		}
		if ($remaining > 0)
		{
			throw new CrdtException('The range is beyond the children of the node');
		}
	}

	/**
	 * A node is written as its own item, then its children one after another, then its attributes: every
	 * reference goes to something written earlier.
	 *
	 * @param array{0: int, 1: int}|null $origin
	 * @param array{0: int, 1: int}|null $right
	 */
	private function writeNode(NewElement|NewText $node, YType $parent, ?array $origin, ?array $right): Item
	{
		if ($node instanceof NewText)
		{
			$item = $this->place(new TypeContent(new YType(YType::XML_TEXT)), $parent, $origin, $right);
			$this->writeOperations($node, $item->content->type);

			return $item;
		}

		$item = $this->place(new TypeContent(new YType(YType::ELEMENT, $node->name)), $parent, $origin, $right);
		$type = $item->content->type;
		$previous = null;
		foreach ($node->children as $child)
		{
			$origin = $previous !== null ? [$previous->client, $previous->clock] : null;
			$previous = $this->writeNode($child, $type, $origin, null);
		}
		foreach ($node->attributes as $name => $value)
		{
			if ($value !== null)
			{
				$this->place(new AnyContent([$value]), $type, null, null, (string)$name);
			}
		}

		return $item;
	}

	private function writeOperations(NewText $text, YType $type): void
	{
		$last = null;
		$put = function (Content $content) use ($type, &$last): void
		{
			$last = $this->place($content, $type, $last !== null ? [$last->client, $last->end() - 1] : null, null);
		};

		foreach ($text->operations as $operation)
		{
			$insert = $operation['insert'];
			$attributes = $operation['attributes'] ?? [];
			if ($insert === '')
			{
				continue;
			}

			foreach ($attributes as $key => $value)
			{
				$put(new FormatContent((string)$key, $value));
			}
			$put(is_string($insert) ? StringContent::of($insert) : new EmbedContent($insert));
			foreach ($attributes as $key => $value)
			{
				$put(new FormatContent((string)$key, null));
			}
		}
	}

	/**
	 * @param array{0: int, 1: int}|null $origin
	 * @param array{0: int, 1: int}|null $right
	 */
	private function place(Content $content, YType $parent, ?array $origin, ?array $right, ?string $sub = null): Item
	{
		$item = new Item($this->clientId, $this->store->state($this->clientId), $content);
		if ($origin !== null)
		{
			[$item->originClient, $item->originClock] = $origin;
		}
		if ($right !== null)
		{
			[$item->rightClient, $item->rightClock] = $right;
		}
		if ($parent->item === null)
		{
			$item->parentName = $parent->rootName;
		}
		else
		{
			$item->parentClient = $parent->item->client;
			$item->parentClock = $parent->item->clock;
		}
		$item->parentSub = $sub;
		$this->integrator->integrate($item);

		return $item;
	}
}
