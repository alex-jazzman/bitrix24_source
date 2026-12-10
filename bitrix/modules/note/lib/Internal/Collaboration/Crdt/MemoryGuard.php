<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * Stops the engine before the process runs out of memory: the loops that make an object or an array entry for every
 * unit of an update tick here, and the process is refused once it holds all of `memory_limit` but the reserve. A few
 * bytes of an update are enough to take a lot of memory, and the fatal error of the limit could not be caught.
 *
 * The reserve is the part of the limit the work between two checks and the caller handling the refusal may take.
 * Nothing is checked while `memory_limit` is not set.
 */
final class MemoryGuard
{
	public const MIN_RESERVE = 33_554_432;
	/** Share of `memory_limit` kept as the reserve when it is bigger than {@see self::MIN_RESERVE}. */
	public const RESERVE_SHARE = 8;
	private const CHECK_EVERY = 64;
	/** The bytes the caller may take at once without a check of its own: the reserve covers them. */
	public const AT_ONCE_UNCHECKED = 65_536;
	/** The bytes of one entry of an array, of the bigger kind: a list takes half of it. */
	public const ENTRY_BYTES = 40;

	private static int $ticks = 0;

	/**
	 * @throws MemoryExhaustedException
	 */
	public static function tick(): void
	{
		if (++self::$ticks % self::CHECK_EVERY === 0)
		{
			self::check();
		}
	}

	/**
	 * Before an entry is added to an array of the count: an array that is full doubles its memory at once, more than
	 * the reserve when it is a big one.
	 *
	 * @throws MemoryExhaustedException
	 */
	public static function beforeAppend(int $count): void
	{
		if ($count > 0 && ($count & ($count - 1)) === 0)
		{
			self::need($count * self::ENTRY_BYTES * 2);
		}
		else
		{
			self::tick();
		}
	}

	/**
	 * Before the caller takes about the bytes at once: a copy of a big array, the result of a native call.
	 *
	 * @throws MemoryExhaustedException
	 */
	public static function need(int $bytes): void
	{
		if ($bytes >= self::AT_ONCE_UNCHECKED)
		{
			self::check($bytes);
		}
		else
		{
			self::tick();
		}
	}

	/**
	 * @param int $bytes what the caller is about to take at once
	 * @throws MemoryExhaustedException
	 */
	public static function check(int $bytes = 0): void
	{
		$limit = self::memoryLimit();
		if ($limit <= 0)
		{
			return;
		}

		$ceiling = $limit - max(self::MIN_RESERVE, intdiv($limit, self::RESERVE_SHARE));
		if (memory_get_usage(true) + $bytes <= $ceiling)
		{
			return;
		}
		// the freed memory the allocator keeps for itself counts as used until it is given back
		gc_mem_caches();
		if (memory_get_usage(true) + $bytes > $ceiling)
		{
			throw new MemoryExhaustedException($ceiling);
		}
	}

	private static function memoryLimit(): int
	{
		$value = trim((string)ini_get('memory_limit'));
		if ($value === '')
		{
			return -1;
		}

		// the limit PHP has accepted is read the way PHP reads it, in any notation it takes; the warning PHP gave
		// for a malformed one when it was set is not given again on every check
		set_error_handler(static fn(): bool => true);
		try
		{
			return ini_parse_quantity($value);
		}
		finally
		{
			restore_error_handler();
		}
	}
}
