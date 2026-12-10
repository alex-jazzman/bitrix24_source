<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Xml;

use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\EmbedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\FormatContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\TypeContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;

/**
 * A text with formatting.
 */
final class XmlText
{
	public function __construct(public readonly Doc $doc, private readonly YType $type)
	{
	}

	/**
	 * The text as operations: a run of visible strings is one operation, a live formatting marker, an embed and a
	 * nested type end it. `attributes` is the formatting in force at the operation, absent when empty.
	 *
	 * @return list<array{insert: mixed, attributes?: array<string, mixed>}>
	 */
	public function toDelta(): array
	{
		$ops = [];
		$attributes = [];
		$buffer = '';
		for ($item = $this->type->start; $item !== null; $item = $item->right)
		{
			if ($item->deleted)
			{
				continue;
			}

			$content = $item->content;
			MemoryGuard::beforeAppend(count($ops));
			if ($content instanceof StringContent)
			{
				$buffer .= $content->text();

				continue;
			}

			if ($buffer !== '')
			{
				$ops[] = self::operation($buffer, $attributes);
				$buffer = '';
			}
			if ($content instanceof FormatContent)
			{
				// the formatting is shared with the operations before, a change copies it
				MemoryGuard::need(count($attributes) * MemoryGuard::ENTRY_BYTES * 2);
				if ($content->value === null)
				{
					unset($attributes[$content->key]);
				}
				else
				{
					$attributes[$content->key] = $content->value;
				}
			}
			elseif ($content instanceof EmbedContent)
			{
				$ops[] = self::operation($content->value, $attributes);
			}
			elseif ($content instanceof TypeContent)
			{
				$ops[] = self::operation($this->doc->viewOf($content->type), $attributes);
			}
		}
		if ($buffer !== '')
		{
			$ops[] = self::operation($buffer, $attributes);
		}

		return $ops;
	}

	/**
	 * @param array<string, mixed> $attributes
	 * @return array{insert: mixed, attributes?: array<string, mixed>}
	 */
	private static function operation(mixed $insert, array $attributes): array
	{
		$op = ['insert' => $insert];
		if ($attributes !== [])
		{
			$op['attributes'] = $attributes;
		}

		return $op;
	}
}
