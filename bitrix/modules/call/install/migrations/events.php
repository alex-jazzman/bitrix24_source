<?php
$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	/** @see \Bitrix\Call\Integration\Intranet\EventHandler\AnnualSummaryProvidersHandler */
	->register('intranet', 'onInitSummaryProviders', \Bitrix\Call\Integration\Intranet\EventHandler\AnnualSummaryProvidersHandler::class, 'handle')
	/** @see \Bitrix\Call\Integration\Main\EventHandler\OnGetThirdPartySoftware */
	->register('main', 'onGetThirdPartySoftware', \Bitrix\Call\Integration\Main\EventHandler\OnGetThirdPartySoftware::class, 'handle')
	/** @see \Bitrix\Call\Integration\SyncConnector\EventHandler\OnSyncCallMissed */
	->register(
		'syncconnector',
		'onSyncCallMissed',
		\Bitrix\Call\Integration\SyncConnector\EventHandler\OnSyncCallMissed::class,
		'handle',
	)
	/** @see \Bitrix\Call\Integration\SyncConnector\EventHandler\OnSyncCallRecordsChanged */
	->register(
		'syncconnector',
		'onSyncCallRecordsChanged',
		\Bitrix\Call\Integration\SyncConnector\EventHandler\OnSyncCallRecordsChanged::class,
		'handle',
	)
;
