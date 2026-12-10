<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\Content;

/**
 * A structure with content. Before it is integrated the references are plain ids (`origin*`, `right*`, `parent*`;
 * a negative client means "none"); once integrated the list neighbours and the parent type are set.
 */
final class Item extends Struct
{
	public ?Item $left = null;

	public ?Item $right = null;

	public ?YType $parent = null;

	public ?string $parentSub = null;

	public bool $deleted = false;

	public int $originClient = -1;

	public int $originClock = 0;

	public int $rightClient = -1;

	public int $rightClock = 0;

	public ?string $parentName = null;

	public int $parentClient = -1;

	public int $parentClock = 0;

	public function __construct(int $client, int $clock, public Content $content)
	{
		parent::__construct($client, $clock, $content->length());
	}
}
