<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)
{
	die();
}

use Bitrix\Main\Localization\Loc;

if (!check_bitrix_sessid())
{
	return;
}

/** @global \CMain $APPLICATION */
global $APPLICATION;

if ($exception = $APPLICATION->GetException())
{
	\CAdminMessage::ShowMessage([
		'TYPE' => 'ERROR',
		'MESSAGE' => Loc::getMessage('MOD_UNINST_ERR'),
		'DETAILS' => $exception->GetString(),
		'HTML' => true,
	]);
}
else
{
	\CAdminMessage::ShowNote(Loc::getMessage('MOD_UNINST_OK'));
}
?>
<form action="<?= $APPLICATION->GetCurPage() ?>">
	<input type="hidden" name="lang" value="<?=LANG?>">
	<input type="submit" value="<?= Loc::getMessage('MOD_BACK') ?>">
<form>
