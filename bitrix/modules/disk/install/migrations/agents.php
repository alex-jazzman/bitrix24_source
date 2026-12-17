<?php

use Bitrix\Disk\Infrastructure\Agent\BoardIndexRecoveryAgent;

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$agent = $migration->agent();

$agent
	->add('Bitrix\\Disk\\ExternalLink::removeExpiredWithTypeAuto();', 86400, false)
	->add('Bitrix\\Disk\\Bitrix24Disk\\UploadFileManager::removeIrrelevant();', 1800, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::deleteShowSession(3, 2);', 3600, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::deleteRightSetupSession();', 86400, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::emptyOldDeletedLogEntries();', 2592000, false)
	->add('Bitrix\\Disk\\Internals\\Rights\\Healer::restartSetupSession();', 3600, false)
	->add('Bitrix\\Disk\\Internals\\Rights\\Healer::markBadSetupSession();', 86400, false)
	->add('Bitrix\\Disk\\Search\\Reindex\\ExtendedIndex::processWithStatusExtended();', 1800, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::deleteVersionsByTtlAgent(3);', 7200, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::deleteTrashCanFilesByTtlAgent(3);', 8000, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::deleteTrashCanEmptyFolderByTtlAgent(3);', 8000, false)
	->add('Bitrix\\Disk\\Internals\\Cleaner::releaseObjectLocksAgent();', 7200, false)
	->add('Bitrix\\Disk\\Document\\OnlyOffice\\RestrictionManager::deleteOldOrPendingAgent();', 3600, false)
	->add('Bitrix\\Disk\\Document\\Vibeoffice\\Webhook\\DeliveryTable::deleteOldDeliveriesAgent();', 55, false)
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\DockedUpload\\QueueCleanupAgent::run();', 3600, false)
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\AuditRetentionAgent::run();', 3600, false)
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\RecalculateStorageUsageAgent::run();', 300, false)
	->add('Bitrix\\Disk\\Document\\Flipchart\\Comment\\AttachmentService::cleanupExpiredAgent();', 3600, false)
	->add([BoardIndexRecoveryAgent::class, 'run'], 900, false)
	->add('Bitrix\Disk\Internal\Agent\UploadCleanupMarkerAgent::run();', 900, false)
	// The aging of the interaction set. One tick is bounded by a budget of its own, so the interval is
	// what drains a backlog rather than what measures the window: the window is counted in days, and an
	// interval of a day would drain the first pass over an old portal across weeks.
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\Sync\\InteractionAgingAgent::run();', 3600, false)
	// The cleanup of the journal and of the snapshots beside it. One tick is bounded by a budget of its
	// own, so the interval decides how much a portal gets through in a day and never how old a row is
	// when it goes: the age is the retention the portal publishes.
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\Sync\\JournalCleanupAgent::run();', 3600, false)
	// The reconciliation of what the journal never heard about. The interval is bounded from above by
	// the two days an orphan snapshot of the codes of a root is kept: a tick reaching a finished
	// recalculation later than that would publish its record without the codes it was meant to reach.
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\Sync\\CompletenessAgent::run();', 3600, false)
	// The snapshot of the metrics of the contour: lags, ages of live cursors and the fold of tombstones.
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\Sync\\MetricsSnapshotAgent::run();', 600, false)
	->add([\Bitrix\Disk\Infrastructure\Agent\InterruptedOnlyOfficeSessionAgent::class, 'run'], 300, false)
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\Thumbnail\\ThumbnailDispatchAgent::run();', 60, false)
	->add('Bitrix\\Disk\\Infrastructure\\Agent\\FavoriteReconcileAgent::run();', 86400, false)
;

if (IsModuleInstalled('bitrix24'))
{
	$agent->add('Bitrix\Disk\Infrastructure\Agent\SwitchOnlyOfficeServersTypeAgent::run();', 300, false);
}

\Bitrix\Main\UpdateSystem\Migration::getInstance()->agent()->add('Bitrix\\Disk\\Document\\Vibeoffice\\Webhook\\SignatureTransitionCoordinator::runAgent();', 60, false);

$migration->table('b_option')->query(static function () use ($migration): ?string {
	$context = $migration->context();
	$connection = $context->getConnection();
	$usedDocument = $context->columnExists('b_disk_vo_document', 'EDIT_SCOPE_VERSION')
		&& $connection->query('SELECT ID FROM b_disk_vo_document WHERE EDIT_SCOPE_VERSION=1 LIMIT 1')->fetch();
	$usedSubject = $context->columnExists('b_disk_vo_session', 'PLATFORM_USER_ID')
		&& $connection->query('SELECT ID FROM b_disk_vo_session WHERE PLATFORM_USER_ID IS NOT NULL LIMIT 1')->fetch();
	// Keep the Option cache coherent while using the migration's primary-only scope.
	if ($usedDocument || $usedSubject)
	{
		$migration->option()->set('disk', 'vibeoffice_shared_ever_used', 'Y');
	}
	return null;
});

// Agent::add preserves existing rows and delays cloud installation beyond the maintenance interval.
if ($migration->context()->canUpdateDatabase())
{
	$maintenanceAgent = \CAgent::GetList([], [
		'=NAME' => 'Bitrix\\Disk\\Document\\Vibeoffice\\Webhook\\DeliveryTable::deleteOldDeliveriesAgent();',
		'MODULE_ID' => 'disk',
	])->Fetch();
	if ($maintenanceAgent)
	{
		// A captured scheduler period can overwrite NEXT_EXEC after this update has returned.
		if ($maintenanceAgent['RUNNING'] === 'Y' || !empty($maintenanceAgent['DATE_CHECK']))
		{
			$repairName = 'Bitrix\\Disk\\Document\\Vibeoffice\\MaintenanceScheduleRepair::runAgent('
				. (int)$maintenanceAgent['ID'] . ');';
			if (!\CAgent::AddAgent($repairName, 'disk', 'N', 5, '', 'Y',
				\ConvertTimeStamp(time() + \CTimeZone::GetOffset(), 'FULL'), 100, false, false))
			{
				throw new \RuntimeException('Cannot register Disk document schedule repair.');
			}
		}
		$fields = [];
		if ((int)$maintenanceAgent['AGENT_INTERVAL'] !== 55)
		{
			$fields['AGENT_INTERVAL'] = 55;
		}
		if ($maintenanceAgent['IS_PERIOD'] !== 'N')
		{
			$fields['IS_PERIOD'] = 'N';
		}
		$now = time() + \CTimeZone::GetOffset();
		$nextExec = \MakeTimeStamp($maintenanceAgent['NEXT_EXEC']);
		if ($nextExec === false || $nextExec > $now)
		{
			$fields['NEXT_EXEC'] = \ConvertTimeStamp($now, 'FULL');
		}
		if ($fields && !\CAgent::Update((int)$maintenanceAgent['ID'], $fields))
		{
			throw new \RuntimeException('Cannot update Disk document maintenance schedule.');
		}
	}
}

\Bitrix\Main\UpdateSystem\Migration::getInstance()->agent()->add('Bitrix\\Disk\\Document\\Vibeoffice\\Box\\AutoConnectAgent::runAgent();', 3600, false);
