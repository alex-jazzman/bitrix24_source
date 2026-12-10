<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Note\Internal\Enum\HtmlFrameFailure;

/**
 * The frames of HTML files of one document asked for at once, and why the rest got none.
 */
final class HtmlFrameBatch
{
	/** @var array<int, string> fileId => url */
	private array $frames = [];
	/** @var array<int, HtmlFrameFailure> fileId => reason */
	private array $failed = [];

	public function addFrame(int $fileId, string $url): void
	{
		unset($this->failed[$fileId]);
		$this->frames[$fileId] = $url;
	}

	public function addFailure(int $fileId, HtmlFrameFailure $reason): void
	{
		unset($this->frames[$fileId]);
		$this->failed[$fileId] = $reason;
	}

	public function has(int $fileId): bool
	{
		return isset($this->frames[$fileId]) || isset($this->failed[$fileId]);
	}

	/**
	 * @return array<int, string> fileId => url
	 */
	public function getFrames(): array
	{
		return $this->frames;
	}

	/**
	 * @return array<int, HtmlFrameFailure> fileId => reason
	 */
	public function getFailed(): array
	{
		return $this->failed;
	}

	/**
	 * @param int[] $order the file ids in the order they were asked for
	 */
	public function sortBy(array $order): void
	{
		$position = array_flip(array_values($order));
		$compare = static fn(int $a, int $b): int => ($position[$a] ?? PHP_INT_MAX) <=> ($position[$b] ?? PHP_INT_MAX);
		uksort($this->frames, $compare);
		uksort($this->failed, $compare);
	}

	/**
	 * @return array{frames: list<array{fileId: int, url: string}>, failed: list<array{fileId: int, reason: string}>}
	 */
	public function toArray(): array
	{
		$frames = [];
		foreach ($this->frames as $fileId => $url)
		{
			$frames[] = ['fileId' => $fileId, 'url' => $url];
		}

		$failed = [];
		foreach ($this->failed as $fileId => $reason)
		{
			$failed[] = ['fileId' => $fileId, 'reason' => $reason->value];
		}

		return ['frames' => $frames, 'failed' => $failed];
	}
}
