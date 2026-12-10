<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Xml;

use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\JsonCodec;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\AnyContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\BinaryContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\EmbedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\JsonContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\StringContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\BinaryData;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Undefined;

/**
 * A fragment that has a name and attributes.
 */
final class XmlElement extends XmlFragment
{
	public readonly string $nodeName;

	public function __construct(Doc $doc, YType $type)
	{
		parent::__construct($doc, $type);
		$this->nodeName = (string)$type->nodeName;
	}

	/**
	 * The attributes that have a value, in the order their keys first appeared.
	 *
	 * @return array<string, mixed>
	 */
	public function getAttributes(): array
	{
		$attributes = [];
		foreach ($this->type->map as $key => $item)
		{
			if ($item->deleted)
			{
				continue;
			}

			$content = $item->content;
			if ($content instanceof AnyContent)
			{
				$value = $content->values()[0];
			}
			elseif ($content instanceof JsonContent)
			{
				$text = $content->texts()[0];
				$value = $text === 'undefined' ? Undefined::instance() : JsonCodec::decode($text);
			}
			elseif ($content instanceof StringContent)
			{
				$value = $content->text();
			}
			elseif ($content instanceof EmbedContent)
			{
				$value = $content->value;
			}
			elseif ($content instanceof BinaryContent)
			{
				$value = new BinaryData($content->bytes);
			}
			else
			{
				continue;
			}
			$attributes[(string)$key] = $value;
		}

		return $attributes;
	}

	public function getAttribute(string $name): mixed
	{
		return $this->getAttributes()[$name] ?? null;
	}
}
