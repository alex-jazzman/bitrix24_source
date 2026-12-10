<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Update;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\Content;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\JsonContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\DeleteSet;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\StructStore;

/**
 * Writes V1 updates: the whole state of a document and what one transaction has changed. Both are written in the
 * form of {@see WrittenForm}; for the whole state this is the normal form: the same document gives the same bytes
 * whatever order and pieces its updates came in.
 */
final class UpdateEncoder
{
	public static function encodeState(StructStore $store): string
	{
		$clients = $store->clients();
		rsort($clients);

		$writer = new ByteWriter();
		$writer->writeUint(count($clients));
		$deleted = new DeleteSet();
		foreach ($clients as $client)
		{
			$runs = WrittenForm::runs($store->structsOf($client));
			$writer->writeUint(count($runs));
			$writer->writeUint($client);
			$writer->writeUint($runs[0]->clock);
			foreach ($runs as $run)
			{
				self::writeRun($writer, $run);
				if ($run->form !== StructRun::LIVE)
				{
					$deleted->add($client, $run->clock, $run->length);
				}
			}
		}
		$deleted->write($writer);

		return $writer->toString();
	}

	/**
	 * @param array<int, int> $before the state of every client when the transaction began
	 * @return string|null null when the transaction has changed nothing
	 */
	public static function encodeTransaction(StructStore $store, array $before, DeleteSet $deleted): ?string
	{
		$groups = [];
		foreach ($store->states() as $client => $state)
		{
			$from = $before[$client] ?? 0;
			if ($state > $from)
			{
				$groups[$client] = $from;
			}
		}
		if ($groups === [] && $deleted->isEmpty())
		{
			return null;
		}

		krsort($groups);
		$writer = new ByteWriter();
		$writer->writeUint(count($groups));
		foreach ($groups as $client => $from)
		{
			$structs = $store->structsOf($client);
			$index = $store->indexOf($client, $from);
			if ($structs[$index]->clock !== $from)
			{
				throw new CrdtException('A structure of a transaction begins before the transaction');
			}
			$runs = WrittenForm::runs($structs, $index);
			$writer->writeUint(count($runs));
			$writer->writeUint($client);
			$writer->writeUint($from);
			foreach ($runs as $run)
			{
				self::writeRun($writer, $run);
			}
		}
		$deleted->write($writer);

		return $writer->toString();
	}

	public static function encodeStateVector(StructStore $store): string
	{
		$states = $store->states();
		krsort($states);

		$writer = new ByteWriter();
		$writer->writeUint(count($states));
		foreach ($states as $client => $state)
		{
			$writer->writeUint($client);
			$writer->writeUint($state);
		}

		return $writer->toString();
	}

	/**
	 * A run takes the links of its first item: the next ones continue it, so they carry nothing of their own.
	 */
	private static function writeRun(ByteWriter $writer, StructRun $run): void
	{
		if ($run->form === StructRun::COLLECTED)
		{
			$writer->writeByte(UpdateDecoder::REF_GC);
			$writer->writeUint($run->length);

			return;
		}

		$first = $run->items[0];
		$hasOrigin = $first->originClient >= 0;
		$hasRight = $first->rightClient >= 0;
		$writer->writeByte(
			($run->form === StructRun::DELETED ? Content::DELETED : $first->content->ref())
			| ($hasOrigin ? UpdateDecoder::BIT_ORIGIN : 0)
			| ($hasRight ? UpdateDecoder::BIT_RIGHT_ORIGIN : 0)
			| ($first->parentSub !== null ? UpdateDecoder::BIT_PARENT_SUB : 0),
		);
		if ($hasOrigin)
		{
			$writer->writeUint($first->originClient);
			$writer->writeUint($first->originClock);
		}
		if ($hasRight)
		{
			$writer->writeUint($first->rightClient);
			$writer->writeUint($first->rightClock);
		}
		if (!$hasOrigin && !$hasRight)
		{
			$owner = $first->parent?->item;
			if ($owner === null)
			{
				$writer->writeUint(1);
				$writer->writeString((string)$first->parent?->rootName);
			}
			else
			{
				$writer->writeUint(0);
				$writer->writeUint($owner->client);
				$writer->writeUint($owner->clock);
			}
			if ($first->parentSub !== null)
			{
				$writer->writeString($first->parentSub);
			}
		}

		if ($run->form === StructRun::DELETED)
		{
			$writer->writeUint($run->length);
		}
		elseif (count($run->items) === 1)
		{
			$first->content->write($writer);
		}
		else
		{
			self::writeJoinedContent($writer, $run);
		}
	}

	private static function writeJoinedContent(ByteWriter $writer, StructRun $run): void
	{
		$content = $run->items[0]->content;
		if ($content instanceof StringContent)
		{
			$texts = [];
			foreach ($run->items as $item)
			{
				/** @var StringContent $part */
				$part = $item->content;
				MemoryGuard::beforeAppend(count($texts));
				$texts[] = $part->text();
			}
			$writer->writeString(implode('', $texts));

			return;
		}

		$writer->writeUint($run->length);
		foreach ($run->items as $item)
		{
			$part = $item->content;
			if ($part instanceof AnyContent)
			{
				foreach ($part->values() as $value)
				{
					$writer->writeAny($value);
				}
			}
			elseif ($part instanceof JsonContent)
			{
				foreach ($part->texts() as $text)
				{
					$writer->writeString($text);
				}
			}
			else
			{
				throw new \LogicException('This content cannot be joined');
			}
		}
	}
}
