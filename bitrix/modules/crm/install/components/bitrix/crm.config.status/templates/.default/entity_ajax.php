<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var CBitrixComponentTemplate $this */

// entity.php shares phrases with the page template.
$this->IncludeLangFile('template.php');

$entityId = $arResult['ACTIVE_ENTITY_ID'];
$jsClass = 'CrmConfigStatusClass_' . $arResult['RAND_STRING'];
$initialFields = $arResult['INITIAL_FIELDS'];
$extraFields = $arResult['EXTRA_FIELDS'];
$finalFields = $arResult['FINAL_FIELDS'];
$extraFinalFields = $arResult['EXTRA_FINAL_FIELDS'];

require __DIR__ . '/entity.php';
