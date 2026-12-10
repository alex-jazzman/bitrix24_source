<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

final class EditPlan
{
	/**
	 * @param list<BlockEdit> $edits ranges that neither overlap nor touch, from the end of the document to the start
	 */
	public function __construct(
		private readonly array $edits,
	)
	{
	}

	/**
	 * @return list<BlockEdit> in apply order: from the end of the document to the start
	 */
	public function getEdits(): array
	{
		return $this->edits;
	}
}
