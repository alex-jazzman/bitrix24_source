<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

/**
 * Reasons collected while one top-level block is written, without repeats.
 */
final class LossLog
{
	/** @var array<string, true> */
	private array $reasons = [];

	public function begin(): void
	{
		$this->reasons = [];
	}

	public function add(string $reason): void
	{
		$this->reasons[$reason] = true;
	}

	/**
	 * @param list<string> $reasons
	 */
	public function addAll(array $reasons): void
	{
		foreach ($reasons as $reason)
		{
			$this->reasons[$reason] = true;
		}
	}

	/**
	 * @return list<string>
	 */
	public function end(): array
	{
		$reasons = array_keys($this->reasons);
		$this->reasons = [];

		return $reasons;
	}
}
