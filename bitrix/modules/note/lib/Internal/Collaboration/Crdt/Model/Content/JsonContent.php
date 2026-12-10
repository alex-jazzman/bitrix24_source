<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;

/**
 * Values that travel as JSON texts; `undefined` is the text "undefined". The texts are kept as they came.
 */
final class JsonContent extends Content
{
	/**
	 * @param list<string> $texts
	 */
	public function __construct(private array $texts)
	{
	}

	/**
	 * @return list<string>
	 */
	public function texts(): array
	{
		return $this->texts;
	}

	public function ref(): int
	{
		return self::JSON;
	}

	public function length(): int
	{
		return count($this->texts);
	}

	public function split(int $offset): static
	{
		$rest = new self(array_slice($this->texts, $offset));
		$this->texts = array_slice($this->texts, 0, $offset);

		return $rest;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeUint(count($this->texts));
		foreach ($this->texts as $text)
		{
			$writer->writeString($text);
		}
	}
}
