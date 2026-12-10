<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Config\Option;
use Bitrix\Note\Infrastructure\Agent\Import\ImportAgent;
use Bitrix\Note\Internal\Config\Feature\OutlineImport;
use Bitrix\Note\Internal\Repository\ImportSessionRepository;

class OutlineImportAvailability
{
	private const SOURCE_TYPE = 'outline';

	private ImportSessionRepository $sessions;

	public function __construct(?ImportSessionRepository $sessions = null)
	{
		$this->sessions = $sessions ?? new ImportSessionRepository();
	}

	public function isEnabled(): bool
	{
		return Feature::isEnabled(OutlineImport::class);
	}

	/**
	 * Whether the user's latest conversion is one from Outline the dialog still has to show: its progress
	 * or its summary. A session that never got as far as a stepper state has nothing to show.
	 */
	public function hasUnfinishedRun(int $userId): bool
	{
		if ($userId <= 0)
		{
			return false;
		}

		$session = $this->sessions->getByUser($userId);
		if ($session === null)
		{
			return false;
		}

		$raw = Option::get('main.stepper.note', ImportAgent::class . "({$session['ID']})", '');
		if ($raw === '')
		{
			return false;
		}

		$state = unserialize($raw, ['allowed_classes' => false]);

		return is_array($state) && ($state['sourceType'] ?? null) === self::SOURCE_TYPE;
	}
}
