<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\Utf16;

/**
 * Text of a valid UTF-8 string that is counted in UTF-16 units.
 *
 * A cut keeps the string the text came from and moves the bounds, so many cuts of one long string copy nothing; the
 * text is put together once it is read. The halves of a cut surrogate pair are U+FFFD before and after the bounds.
 */
final class StringContent extends Content
{
	private const REPLACEMENT = "\u{FFFD}";

	private int $start = 0;
	private int $bytes;
	/** Units between the bounds, without the replacements */
	private int $inner;
	private string $head = '';
	private string $tail = '';

	public function __construct(private string $source, private int $units)
	{
		$this->bytes = strlen($source);
		$this->inner = $units;
	}

	public static function of(string $text): self
	{
		return new self($text, Utf16::length($text));
	}

	public function text(): string
	{
		if ($this->start !== 0 || $this->bytes !== strlen($this->source) || $this->head !== '' || $this->tail !== '')
		{
			$this->source = $this->head . substr($this->source, $this->start, $this->bytes) . $this->tail;
			$this->start = 0;
			$this->bytes = strlen($this->source);
			$this->inner = $this->units;
			$this->head = '';
			$this->tail = '';
		}

		return $this->source;
	}

	public function ref(): int
	{
		return self::STRING;
	}

	public function length(): int
	{
		return $this->units;
	}

	public function split(int $offset): static
	{
		$rest = clone $this;
		$rest->units = $this->units - $offset;
		$this->units = $offset;

		$headUnits = $this->head === '' ? 0 : 1;
		if ($offset === $headUnits)
		{
			$rest->head = '';
			$this->source = $this->head;
			$this->start = 0;
			$this->bytes = strlen($this->head);
			$this->inner = 1;
			$this->head = '';
			$this->tail = '';

			return $rest;
		}

		$offset -= $headUnits;
		if ($offset === $this->inner)
		{
			$rest->source = $this->tail;
			$rest->start = 0;
			$rest->bytes = strlen($this->tail);
			$rest->inner = 1;
			$rest->head = '';
			$rest->tail = '';
			$this->tail = '';

			return $rest;
		}

		[$position, $inPair] = Utf16::cut($this->source, $this->start, $this->bytes, $this->inner, $offset);
		$pair = $inPair ? 1 : 0;
		$rest->start = $position + 4 * $pair;
		$rest->bytes = $this->start + $this->bytes - $rest->start;
		$rest->inner = $this->inner - $offset - $pair;
		$rest->head = $inPair ? self::REPLACEMENT : '';
		$this->bytes = $position - $this->start;
		$this->inner = $offset - $pair;
		$this->tail = $inPair ? self::REPLACEMENT : '';

		return $rest;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeString($this->text());
	}
}
