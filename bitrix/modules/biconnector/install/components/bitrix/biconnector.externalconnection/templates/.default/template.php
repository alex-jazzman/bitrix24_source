<?php

/**
 * @var array $arParams
 * @var array $arResult
 * @var CMain $APPLICATION
 */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Facade\Toolbar;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

Bitrix\Main\Loader::includeModule('biconnector');

if (!empty($arResult['ERROR_MESSAGES']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR_MESSAGES'][0],
		]
	);

	return;
}

Extension::load([
	'biconnector.dataset-import-v2',
	'biconnector.error-message',
	'biconnector.popup',
	'ui.a11y',
	'ui.buttons',
	'ui.entity-selector',
	'ui.notification',
	'ui.forms',
	'ui.layout-form',
]);

Toolbar::deleteFavoriteStar();

$APPLICATION->SetTitle($arResult['SOURCE_FIELDS']['title'] ?? Loc::getMessage('EXTERNAL_CONNECTION_NEW'));

?>

<form class="ui-form" id="connection-form"></form>

<?php
// a user of the source sees the card only: there is nothing to save
$isReadOnly = !empty($arResult['SOURCE_FIELDS']['id']) && empty($arResult['CAN_MANAGE']);
$buttons = $isReadOnly ? ['close'] : [
	[
		'TYPE' => 'save',
		'ONCLICK' => 'BX.BIConnector.ExternalConnectionForm.Instance.onClickSave(); return false;',
		'ID' => 'connection-button-save',
		'CAPTION' => empty($arResult['SOURCE_FIELDS']['id']) ? Loc::getMessage('EXTERNAL_CONNECTION_SAVE') : null,
	],
	'cancel'
];
$APPLICATION->IncludeComponent(
	'bitrix:ui.button.panel',
	'',
	[
		'BUTTONS' => $buttons,
		'ALIGN' => 'center'
	],
	false
);
?>

<script>
	BX.ready(() => {
		BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
		BX.BIConnector.ExternalConnectionForm.Instance = new BX.BIConnector.ExternalConnectionForm(<?= Json::encode([
			'sourceFields' => $arResult['SOURCE_FIELDS'],
			'fieldsConfig' => $arResult['FIELDS_CONFIG'],
			'supportedDatabases' => $arResult['SUPPORTED_DATABASES'],
			'signedParameters' => $arResult['SIGNED_PARAMETERS'],
			'closeAfterCreate' => $arParams['CLOSE_AFTER_CREATE'] === 'Y',
			'canManage' => (bool)($arResult['CAN_MANAGE'] ?? false),
			'creatorRoles' => $arResult['CREATOR_ROLES'] ?? null,
			'permissionsUrl' => '/bi/settings/permissions/',
		])?>);
	});
</script>
