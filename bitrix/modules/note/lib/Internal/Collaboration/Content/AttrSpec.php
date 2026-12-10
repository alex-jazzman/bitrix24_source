<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * One attribute of a node or a mark: its default (applied when the key is absent, an explicit null
 * stays as is), the shape of an acceptable value and whether the attribute is transient.
 *
 * A transient attribute is UI or resolver state (resolved file name, mention label, diff state...).
 * It may live in the collaborative document but is not part of what the user wrote.
 */
final class AttrSpec
{
	public const TYPE_ANY = 'any';
	public const TYPE_BOOL = 'bool';
	public const TYPE_INT = 'int';
	public const TYPE_NUMBER = 'number';
	public const TYPE_STRING = 'string';

	/**
	 * @param list<string>|null $enum allowed string values
	 */
	public function __construct(
		public readonly string $name,
		public readonly mixed $default = null,
		public readonly bool $transient = false,
		public readonly string $type = self::TYPE_ANY,
		public readonly bool $nullable = true,
		public readonly ?array $enum = null,
		public readonly ?int $min = null,
		public readonly ?int $max = null,
	)
	{
	}

	/**
	 * Whether the value is acceptable for this attribute. The check is intentionally loose: it
	 * rejects values of a wrong type, not values the editor would merely render in an odd way.
	 */
	public function accepts(mixed $value): bool
	{
		if ($value === null)
		{
			return $this->nullable;
		}

		$accepted = match ($this->type)
		{
			self::TYPE_BOOL => is_bool($value),
			self::TYPE_INT => is_int($value) || (is_float($value) && is_finite($value) && floor($value) === $value),
			self::TYPE_NUMBER => is_int($value) || (is_float($value) && is_finite($value)),
			self::TYPE_STRING => is_string($value),
			default => true,
		};
		if (!$accepted)
		{
			return false;
		}

		if ($this->enum !== null && !in_array($value, $this->enum, true))
		{
			return false;
		}

		if (is_int($value) || is_float($value))
		{
			if (($this->min !== null && $value < $this->min) || ($this->max !== null && $value > $this->max))
			{
				return false;
			}
		}

		return true;
	}
}
