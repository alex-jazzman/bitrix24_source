<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Booking\Component\Booking\Toolbar;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var $APPLICATION \CMain */
/** @var array $arResult */

Loader::includeModule('booking');

$APPLICATION->SetTitle(Loc::getMessage('BOOKING_BOOKING_TITLE'));

$bodyClass = $APPLICATION->getPageProperty('BodyClass') || '';
$bodyClasses = explode(' ', $bodyClass);
$additionalBodyClasses = ['no-footer', 'booking-page'];

if ($arResult['IS_SLIDER'])
{
	$additionalBodyClasses[] = 'booking-booking-slider';
}

$newBodyClass = implode(' ', array_merge($bodyClasses, $additionalBodyClasses));
$APPLICATION->SetPageProperty('BodyClass', $newBodyClass);

$toolbarAfterTitleContainerId = 'booking-toolbar-after-title-container';
$toolbarCounterPanelContainerId = 'booking-toolbar-counter-panel-container';
$toolbarActionsContainerId = 'booking-toolbar-actions';
$toolbarSettingsButtonContainerId = 'booking-toolbar-settings-button';
$toolbar = new Toolbar(
	afterTitleContainerId: $toolbarAfterTitleContainerId,
	counterPanelContainerId: $toolbarCounterPanelContainerId,
	actionsContainerId: $toolbarActionsContainerId,
	settingsButtonContainerId: $toolbarSettingsButtonContainerId,
);
$toolbar->build();

Extension::load('booking.core');
Extension::load('booking.application.booking');

if (!$arResult['IS_SLIDER'] && !empty($arResult['MENU_ITEMS']))
{
	$this->setViewTarget('above_pagetitle');
	$APPLICATION->IncludeComponent(
		'bitrix:main.interface.buttons',
		'',
		[
			'ID' => 'booking_main',
			'ITEMS' => $arResult['MENU_ITEMS'],
			'THEME' => defined('AIR_SITE_TEMPLATE') ? 'air' : null,
		]
	);
	$this->endViewTarget();
}
?>

<div id="booking"></div>

<script>
	BX.ready(() => {
		const container = document.getElementById('booking');
		const afterTitleContainer = document.getElementById('<?= $toolbarAfterTitleContainerId?>');
		const counterPanelContainer = document.getElementById('<?= $toolbarCounterPanelContainerId?>');
		const actionsContainer = document.getElementById('<?= $toolbarActionsContainerId?>');
		const settingsButtonContainer = document.getElementById('<?= $toolbarSettingsButtonContainerId?>');
		const isSlider = <?= $arResult['IS_SLIDER'] ? 'true' : 'false'?>;
		const currentUserId = <?= (int)$arResult['currentUserId'] ?>;
		const isFeatureEnabled = <?= $arResult['isFeatureEnabled'] ? 'true' : 'false'?>;
		const features = <?= Json::encode($arResult['features']) ?>;
		const canTurnOnTrial = <?= $arResult['canTurnOnTrial'] ? 'true' : 'false'?>;
		const canTurnOnDemo = <?= $arResult['canTurnOnDemo'] ? 'true' : 'false'?>;
		const timezone = '<?= $arResult['timezone'] ?>' || Intl.DateTimeFormat().resolvedOptions().timeZone;
		const firstWeekDay = <?= (int)$arResult['firstWeekDay'] ?>;
		const filterId = '<?= $arResult['FILTER_ID'] ?>';
		const editingBookingId = <?= (int)$arResult['editingBookingId'] ?>;
		const editingWaitListItemId = <?= (int)$arResult['editingWaitListItemId'] ?>;
		const ahaMoments = <?= Json::encode($arResult['AHA_MOMENTS']) ?>;
		const totalClients = <?= (int)$arResult['TOTAL_CLIENTS'] ?>;
		const totalClientsToday = <?= (int)$arResult['TOTAL_CLIENTS_TODAY'] ?>;
		const moneyStatistics = <?= Json::encode($arResult['MONEY_STATISTICS']) ?>;
		const embedItems = <?= Json::encode($arResult['embedItems']) ?>;
		const isCalendarExpanded = <?= $arResult['isCalendarExpanded'] ? 'true' : 'false'?>;
		const isWaitListExpanded = <?= $arResult['isWaitListExpanded'] ? 'true' : 'false'?>;
		const gridMode = <?= Json::encode($arResult['gridMode']) ?>;

		new BX.Booking.Application.Booking({
			container,
			afterTitleContainer,
			counterPanelContainer,
			actionsContainer,
			settingsButtonContainer,
			isSlider,
			currentUserId,
			isFeatureEnabled,
			features,
			canTurnOnTrial,
			canTurnOnDemo,
			timezone,
			firstWeekDay,
			filterId,
			editingBookingId,
			editingWaitListItemId,
			ahaMoments,
			totalClients,
			totalClientsToday,
			moneyStatistics,
			embedItems,
			isCalendarExpanded,
			isWaitListExpanded,
			gridMode,
		});
	});
</script>
