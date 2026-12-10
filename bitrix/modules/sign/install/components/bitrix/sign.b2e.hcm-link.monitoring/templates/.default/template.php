<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var array $arResult */
/** @var CMain $APPLICATION */

global $APPLICATION;

Extension::load('sign.v2.b2e.hcm-link-monitoring');

$APPLICATION->SetTitle(Loc::getMessage('SIGN_B2E_HCM_LINK_MONITORING_TPL_PAGE_TITLE'));

$containerId = 'sign-b2e-hcm-link-monitoring';
?>

<div id="<?= htmlspecialcharsbx($containerId) ?>"></div>

<script>
	BX.ready(() => {
		// the summary the server has already collected goes into the constructor, so the first drawing
		// of the screen costs no request; the same structure comes back from the action on a refresh
		new BX.Sign.V2.B2e.HcmLinkMonitoring(<?= Json::encode([
			'containerId' => $containerId,
			'summary' => $arResult['SUMMARY'],
		]) ?>).render();
	});
</script>
