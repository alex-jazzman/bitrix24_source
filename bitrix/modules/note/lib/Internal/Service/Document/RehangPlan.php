<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

/**
 * One receiving branch of a re-hang, planned before anything is written: which documents go under the new
 * parent, where each of them is expected to stand until then, and how the branch is to read afterwards.
 * {@see ReparentService::rehangByPlan()} applies it as a single write.
 */
final readonly class RehangPlan
{
	/**
	 * @param ?int $newParentId null — the root of the knowledge base
	 * @param array<int, int> $expectedParentById documentId => the parent it hangs under while planned; a
	 *     document found anywhere else by then is not touched
	 * @param int[] $orderedIds the branch of $newParentId top down, as it is to read once the documents are
	 *     in it; only the live ones have a place in it, and whatever of the branch it does not list follows in
	 *     its own order
	 */
	public function __construct(
		public int $collectionId,
		public ?int $newParentId,
		public array $expectedParentById,
		public array $orderedIds,
	)
	{
	}
}
