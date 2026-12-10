<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Update;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteReader;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\JsonCodec;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\Utf16;
use Bitrix\Note\Internal\Collaboration\Crdt\MalformedUpdateException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\BinaryContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\Content;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\DeletedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\EmbedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\FormatContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\JsonContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\TypeContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\DeleteSet;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\GcStruct;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Item;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Struct;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;
use Bitrix\Note\Internal\Collaboration\Crdt\UnsupportedContentException;

/**
 * Takes a V1 update apart without touching any document: what is wrong with the bytes is known before anything
 * is integrated.
 */
final class UpdateDecoder
{
	public const REF_GC = 0;
	public const REF_DOC = 9;
	public const REF_SKIP = 10;

	public const BIT_ORIGIN = 0x80;
	public const BIT_RIGHT_ORIGIN = 0x40;
	public const BIT_PARENT_SUB = 0x20;

	/**
	 * @throws MalformedUpdateException
	 * @throws UnsupportedContentException
	 */
	public static function decode(string $bytes): DecodedUpdate
	{
		$reader = new ByteReader($bytes);
		$structs = [];
		for ($groups = $reader->readCount(); $groups > 0; $groups--)
		{
			$count = $reader->readCount();
			$client = $reader->readUint();
			$clock = $reader->readUint();
			if (isset($structs[$client]))
			{
				throw new MalformedUpdateException('A client occurs twice in an update');
			}
			MemoryGuard::beforeAppend(count($structs));
			$structs[$client] = self::readGroup($reader, $count, $client, $clock);
		}
		$deleteSet = DeleteSet::read($reader);
		if (!$reader->isAtEnd())
		{
			throw new MalformedUpdateException('An update has bytes after the delete set');
		}

		return new DecodedUpdate($structs, $deleteSet);
	}

	/**
	 * @return list<Struct>
	 */
	private static function readGroup(ByteReader $reader, int $count, int $client, int $clock): array
	{
		$structs = [];
		for (; $count > 0; $count--)
		{
			MemoryGuard::beforeAppend(count($structs));
			$info = $reader->readByte();
			$ref = $info & 0x1F;
			if ($ref === self::REF_GC || $ref === self::REF_SKIP)
			{
				$length = self::readLength($reader, $clock);
				if ($ref === self::REF_GC)
				{
					$structs[] = new GcStruct($client, $clock, $length);
				}
				$clock += $length;

				continue;
			}

			$item = self::readItem($reader, $info, $ref, $client, $clock);
			$structs[] = $item;
			$clock += $item->length;
			if ($clock > ByteReader::MAX_UINT)
			{
				throw new MalformedUpdateException('A clock is out of range');
			}
		}

		return $structs;
	}

	private static function readLength(ByteReader $reader, int $clock): int
	{
		$length = $reader->readUint();
		if ($length < 1 || $clock + $length > ByteReader::MAX_UINT)
		{
			throw new MalformedUpdateException('A length is out of range');
		}

		return $length;
	}

	private static function readItem(ByteReader $reader, int $info, int $ref, int $client, int $clock): Item
	{
		if ($ref === self::REF_DOC)
		{
			throw new UnsupportedContentException('Subdocuments are not supported');
		}
		if ($ref > Content::ANY)
		{
			throw new MalformedUpdateException('A structure has an unknown kind of content');
		}

		$originClient = -1;
		$originClock = 0;
		$rightClient = -1;
		$rightClock = 0;
		$parentName = null;
		$parentClient = -1;
		$parentClock = 0;
		$parentSub = null;

		if (($info & self::BIT_ORIGIN) !== 0)
		{
			$originClient = $reader->readUint();
			$originClock = $reader->readUint();
			self::assertEarlier($client, $clock, $originClient, $originClock);
		}
		if (($info & self::BIT_RIGHT_ORIGIN) !== 0)
		{
			$rightClient = $reader->readUint();
			$rightClock = $reader->readUint();
			self::assertEarlier($client, $clock, $rightClient, $rightClock);
		}
		if (($info & (self::BIT_ORIGIN | self::BIT_RIGHT_ORIGIN)) === 0)
		{
			$parentInfo = $reader->readUint();
			if ($parentInfo === 1)
			{
				$parentName = $reader->readString();
			}
			elseif ($parentInfo === 0)
			{
				$parentClient = $reader->readUint();
				$parentClock = $reader->readUint();
				self::assertEarlier($client, $clock, $parentClient, $parentClock);
			}
			else
			{
				throw new MalformedUpdateException('A structure has an unknown kind of parent');
			}
			if (($info & self::BIT_PARENT_SUB) !== 0)
			{
				$parentSub = $reader->readString();
			}
		}

		$item = new Item($client, $clock, self::readContent($reader, $ref));
		$item->originClient = $originClient;
		$item->originClock = $originClock;
		$item->rightClient = $rightClient;
		$item->rightClock = $rightClock;
		$item->parentName = $parentName;
		$item->parentClient = $parentClient;
		$item->parentClock = $parentClock;
		$item->parentSub = $parentSub;
		if ($clock + $item->length > ByteReader::MAX_UINT)
		{
			throw new MalformedUpdateException('A clock is out of range');
		}

		return $item;
	}

	private static function assertEarlier(int $client, int $clock, int $otherClient, int $otherClock): void
	{
		if ($otherClient === $client && $otherClock >= $clock)
		{
			throw new MalformedUpdateException('A structure refers to a later clock of its own client');
		}
	}

	private static function readContent(ByteReader $reader, int $ref): Content
	{
		switch ($ref)
		{
			case Content::DELETED:
				$length = $reader->readUint();
				if ($length < 1)
				{
					throw new MalformedUpdateException('A length is out of range');
				}

				return new DeletedContent($length);
			case Content::JSON:
				$texts = [];
				for ($count = $reader->readCount(); $count > 0; $count--)
				{
					MemoryGuard::beforeAppend(count($texts));
					$text = $reader->readString();
					if ($text !== 'undefined')
					{
						JsonCodec::decode($text);
					}
					$texts[] = $text;
				}
				if ($texts === [])
				{
					throw new MalformedUpdateException('A structure has no values');
				}

				return new JsonContent($texts);
			case Content::BINARY:
				return new BinaryContent($reader->readVarBytes());
			case Content::STRING:
				$text = $reader->readString();
				if ($text === '')
				{
					throw new MalformedUpdateException('A structure has no text');
				}

				return new StringContent($text, Utf16::length($text));
			case Content::EMBED:
				return new EmbedContent(JsonCodec::decode($reader->readString()));
			case Content::FORMAT:
				$key = $reader->readString();

				return new FormatContent($key, JsonCodec::decode($reader->readString()));
			case Content::TYPE:
				return new TypeContent(self::readType($reader));
			case Content::ANY:
				$values = [];
				for ($count = $reader->readCount(); $count > 0; $count--)
				{
					MemoryGuard::beforeAppend(count($values));
					$values[] = $reader->readAny();
				}
				if ($values === [])
				{
					throw new MalformedUpdateException('A structure has no values');
				}

				return new AnyContent($values);
			default:
				throw new MalformedUpdateException('A structure has an unknown kind of content');
		}
	}

	private static function readType(ByteReader $reader): YType
	{
		$typeRef = $reader->readUint();
		switch ($typeRef)
		{
			case YType::ELEMENT:
			case YType::HOOK:
				return new YType($typeRef, $reader->readString());
			case YType::ARRAY:
			case YType::MAP:
			case YType::TEXT:
			case YType::FRAGMENT:
			case YType::XML_TEXT:
				return new YType($typeRef);
			default:
				throw new MalformedUpdateException('A type has an unknown kind');
		}
	}
}
