<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk\Mirror;

enum MirrorDeleteOutcome: string
{
	case Deleted = 'deleted';
	// There is no such object: nothing was deleted, the b_file included.
	case Missing = 'missing';
	case Failed = 'failed';
	// The object is not in the storage of note: deleting it would delete a file of somebody else.
	case Foreign = 'foreign';
}
