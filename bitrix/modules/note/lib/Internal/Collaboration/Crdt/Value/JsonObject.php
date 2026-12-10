<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Value;

/**
 * A JSON object: the one thing a PHP array cannot be, because `[]` and `{}` must stay apart and the keys that look
 * like numbers must stay strings. The order of the keys is the order of insertion.
 */
final class JsonObject implements \Countable
{
	/**
	 * @param array<int|string, mixed> $items PHP turns numeric string keys into integers; they are read back as strings
	 */
	public function __construct(private array $items = [])
	{
	}

	public function count(): int
	{
		return count($this->items);
	}

	public function has(string $key): bool
	{
		return array_key_exists($key, $this->items);
	}

	public function get(string $key, mixed $default = null): mixed
	{
		return array_key_exists($key, $this->items) ? $this->items[$key] : $default;
	}

	public function set(string $key, mixed $value): void
	{
		$this->items[$key] = $value;
	}

	/**
	 * @return array<int|string, mixed>
	 */
	public function toArray(): array
	{
		return $this->items;
	}

	/**
	 * @return list<string>
	 */
	public function keys(): array
	{
		return array_map(static fn($key): string => (string)$key, array_keys($this->items));
	}
}
