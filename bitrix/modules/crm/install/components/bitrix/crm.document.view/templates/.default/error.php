<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();
/** @var array $arResult */
/** @global CMain $APPLICATION */

$isSlider = ($_REQUEST['IFRAME'] ?? '') === 'Y' && ($_REQUEST['IFRAME_TYPE'] ?? '') === 'SIDE_SLIDER';
if (!empty($arResult['IS_CLOSED_DOCUMENT']) && $isSlider)
{
	$APPLICATION->restartBuffer();

	ob_start();
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR'],
			'DESCRIPTION' => '',
		]
	);
	$stub = ob_get_clean();

	?><!DOCTYPE html>
	<html>
	<head><? $APPLICATION->showHead(); ?></head>
	<body class="<?= htmlspecialcharsbx((string)$APPLICATION->GetPageProperty('BodyClass')) ?>">
		<?= $stub ?>
	</body>
	</html><?php

	return;
}

ShowError($arResult['ERROR']);
