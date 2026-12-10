<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Pull;

use Bitrix\Main\Loader;

/**
 * Adds pull watch tags to a user in one go: a single CPullWatch::AddMulti where the installed pull
 * module has it, one CPullWatch::Add per tag where it does not.
 *
 * Rows are left to the pull module's epilogue flush, the same as InitialCollectionsService does, so
 * DeferredSql is never called here.
 */
final class PullWatchWriter
{
	/**
	 * @param \Closure(int, string[]): void|null $addMulti defaults to CPullWatch::AddMulti
	 * @param \Closure(int, string): void|null $add defaults to CPullWatch::Add
	 */
	public function __construct(
		private readonly ?bool $hasAddMulti = null,
		private readonly ?\Closure $addMulti = null,
		private readonly ?\Closure $add = null,
	) {}

	/**
	 * @param string[] $tags
	 */
	public function write(int $userId, array $tags): void
	{
		$tags = $this->normalizeTags($tags);
		if ($userId <= 0 || $tags === [])
		{
			return;
		}

		if ($this->hasAddMulti ?? $this->detectAddMulti())
		{
			$addMulti = $this->addMulti ?? $this->defaultAddMulti();
			if ($addMulti !== null)
			{
				$addMulti($userId, $tags);
			}

			return;
		}

		$add = $this->add ?? $this->defaultAdd();
		if ($add === null)
		{
			return;
		}

		foreach ($tags as $tag)
		{
			$add($userId, $tag);
		}
	}

	/**
	 * @return string[]
	 */
	private function normalizeTags(array $tags): array
	{
		$unique = [];
		foreach ($tags as $tag)
		{
			if (is_string($tag) && $tag !== '')
			{
				$unique[$tag] = $tag;
			}
		}

		return array_values($unique);
	}

	private function detectAddMulti(): bool
	{
		return Loader::includeModule('pull') && method_exists(\CPullWatch::class, 'AddMulti');
	}

	private function defaultAddMulti(): ?\Closure
	{
		if (!Loader::includeModule('pull'))
		{
			return null;
		}

		return static function (int $userId, array $tags): void {
			\CPullWatch::AddMulti($userId, $tags);
		};
	}

	private function defaultAdd(): ?\Closure
	{
		if (!Loader::includeModule('pull'))
		{
			return null;
		}

		return static function (int $userId, string $tag): void {
			\CPullWatch::Add($userId, $tag);
		};
	}
}
