<?php
$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	/** @see \Bitrix\Call\Integration\Intranet\EventHandler\AnnualSummaryProvidersHandler */
	->register('intranet', 'onInitSummaryProviders', \Bitrix\Call\Integration\Intranet\EventHandler\AnnualSummaryProvidersHandler::class, 'handle')
	/** @see \Bitrix\Call\Integration\Main\EventHandler\OnGetThirdPartySoftware */
	->register('main', 'onGetThirdPartySoftware', \Bitrix\Call\Integration\Main\EventHandler\OnGetThirdPartySoftware::class, 'handle')
;
