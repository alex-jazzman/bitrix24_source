<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Note\Internal\Collaboration\Content\Violation;

/**
 * What {@see ServerGenesis} built of a markdown text.
 */
final class GenesisState
{
	/**
	 * @param string $stateBase64 the Yjs state of the document in the normal form, as YJS_STATE stores it
	 * @param list<Violation> $warnings what the parse of the markdown degraded or dropped
	 */
	public function __construct(
		public readonly string $stateBase64,
		public readonly array $warnings = [],
	)
	{
	}
}
