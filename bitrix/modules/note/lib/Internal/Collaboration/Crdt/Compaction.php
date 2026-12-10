<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * Folds a journal of updates into the stored state. The result is the normal form of the document: the same
 * updates give the same bytes whatever form the stored state was written in (by an editor, by a writer that does not
 * collect, or empty) and however the journal is cut, so the result can replace the state and the patches it holds.
 */
final class Compaction
{
	/**
	 * @param string $state the stored state as base64; an empty string for a document without one
	 * @param iterable<string> $journal the patches as base64 in the order they were made
	 * @throws MalformedUpdateException
	 * @throws UnsupportedContentException
	 * @throws IncompleteStateException when something of the input waits for an update that is not there
	 */
	public static function compact(string $state, iterable $journal): CompactedState
	{
		$doc = new Doc();
		if ($state !== '')
		{
			$doc->applyUpdateBase64($state);
		}

		$applied = 0;
		$complete = 0;
		foreach ($journal as $update)
		{
			$doc->applyUpdateBase64($update);
			$applied++;
			if (self::isComplete($doc))
			{
				$complete = $applied;
			}
		}

		if (!self::isComplete($doc))
		{
			throw new IncompleteStateException(
				'The state and the journal leave updates waiting for missing ones',
				$complete,
			);
		}

		return new CompactedState($doc->encodeState(), $doc->encodeStateVector());
	}

	private static function isComplete(Doc $doc): bool
	{
		return !$doc->hasPendingStructs() && !$doc->hasPendingDeleteSet();
	}
}
