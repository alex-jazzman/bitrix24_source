<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Update;

use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\Content;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\JsonContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Item;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Struct;

/**
 * How the structures of one client are written. A unit whose parent type is deleted is collected (no content, no
 * links); a deleted unit of a live parent keeps its place but loses its content; neighbours that the format can
 * hold as one structure are joined, so the result does not depend on how the document cut its structures.
 *
 * A client may keep a unit of a deleted type as a deleted item instead: the visible content and the merge with
 * other peers are the same, the bytes are not, so the state of the server is never compared byte to byte with one
 * a client compacted.
 */
final class WrittenForm
{
	/**
	 * @param list<Struct> $structs the structures of one client in the order of clocks, without gaps
	 * @param int $from index of the first structure to write
	 * @return list<StructRun>
	 */
	public static function runs(array $structs, int $from = 0): array
	{
		$runs = [];
		$run = null;
		for ($index = $from, $count = count($structs); $index < $count; $index++)
		{
			$struct = $structs[$index];
			$form = self::formOf($struct);
			if ($run !== null && self::continues($run, $struct, $form))
			{
				$run->add($struct);

				continue;
			}
			MemoryGuard::beforeAppend(count($runs));
			$run = new StructRun($form, $struct);
			$runs[] = $run;
		}

		return $runs;
	}

	private static function formOf(Struct $struct): int
	{
		if (!$struct instanceof Item)
		{
			return StructRun::COLLECTED;
		}
		// a deleted type has deleted its whole subtree, so the direct parent decides
		if ($struct->parent?->item?->deleted)
		{
			return StructRun::COLLECTED;
		}

		return $struct->deleted ? StructRun::DELETED : StructRun::LIVE;
	}

	/**
	 * Whether the structure goes on with the run: it was put right after the last unit of the run, nothing lies
	 * between them, it has the same right neighbour and its content can be joined.
	 */
	private static function continues(StructRun $run, Struct $struct, int $form): bool
	{
		if ($run->form !== $form)
		{
			return false;
		}
		if ($form === StructRun::COLLECTED)
		{
			return true;
		}

		/** @var Item $struct */
		$last = $run->items[count($run->items) - 1];

		return $last->right === $struct
			&& $struct->originClient === $struct->client
			&& $struct->originClock === $struct->clock - 1
			&& $struct->rightClient === $last->rightClient
			&& ($struct->rightClient < 0 || $struct->rightClock === $last->rightClock)
			&& ($form === StructRun::DELETED || self::joinable($last->content, $struct->content));
	}

	private static function joinable(Content $left, Content $right): bool
	{
		return $left::class === $right::class
			&& ($left instanceof StringContent || $left instanceof AnyContent || $left instanceof JsonContent);
	}
}
