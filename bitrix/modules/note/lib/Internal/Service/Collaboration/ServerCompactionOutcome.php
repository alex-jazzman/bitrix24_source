<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

/**
 * What a pass of the server over the journal of one document ended with. The chunks written before a pass stops
 * stay written whatever the outcome says.
 */
enum ServerCompactionOutcome: string
{
	/** Every row up to the head of the pass is folded into the snapshot. */
	case COMPACTED = 'compacted';
	/** The chunks a pass may fold are folded; the rows after them wait for the next pass. */
	case PARTIAL = 'partial';
	/** Somebody else holds the document lock: an editor is compacting or writing. */
	case SKIPPED_BUSY = 'skipped_busy';
	/** The document is gone, archived, in the recycle bin, not a Yjs one, or its journal has no snapshot under it. */
	case SKIPPED = 'skipped';
	/** The journal is not quiet any more: an editor is at work and folds it itself. */
	case SKIPPED_FRESH = 'skipped_fresh';
	/** The next row does not fit into the input limits together with the snapshot. */
	case TOO_LARGE = 'too_large';
	/** The next row waits for one that is further than the chunk can reach or has not come yet. */
	case PENDING = 'pending';
	/** The state could not be folded or written; the chunk is rolled back and the cause is in the log. */
	case FAILED = 'failed';
}
