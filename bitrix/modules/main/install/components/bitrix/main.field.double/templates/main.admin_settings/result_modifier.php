<?php

if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

$defaultPrecision = 4;
$defaultSize = 20;
$defaultValue = '';

if(isset($arResult['additionalParameters']['bVarsFromForm']) && $arResult['additionalParameters']['bVarsFromForm'])
{
	$precision = $GLOBALS[$arResult['additionalParameters']['NAME']]['PRECISION'] ?? '';
	// the form always sends the field, so an empty one must not turn into 0
	$value = is_numeric($GLOBALS[$arResult['additionalParameters']['NAME']]['DEFAULT_VALUE'] ?? null)
		? (double)$GLOBALS[$arResult['additionalParameters']['NAME']]['DEFAULT_VALUE']
		: ''
	;
	$size = isset($GLOBALS[$arResult['additionalParameters']['NAME']]['SIZE'])
		? (int)$GLOBALS[$arResult['additionalParameters']['NAME']]['SIZE']
		: ''
	;
	$min = isset($GLOBALS[$arResult['additionalParameters']['NAME']]['MIN_VALUE'])
		? (double)$GLOBALS[$arResult['additionalParameters']['NAME']]['MIN_VALUE']
		: 0
	;
	$max = isset($GLOBALS[$arResult['additionalParameters']['NAME']]['MAX_VALUE'])
		? (double)$GLOBALS[$arResult['additionalParameters']['NAME']]['MAX_VALUE']
		: 0
	;
}
elseif(isset($arResult['userField']['SETTINGS']))
{
	$precision = ($arResult['userField']['SETTINGS']['PRECISION'] ?? $defaultPrecision);
	// 0 is a valid default value, only a missing one is shown as empty (@see DoubleType::prepareSettings())
	$value = is_numeric($arResult['userField']['SETTINGS']['DEFAULT_VALUE'] ?? null)
		? (double)$arResult['userField']['SETTINGS']['DEFAULT_VALUE']
		: $defaultValue
	;
	$size = !empty($arResult['userField']['SETTINGS']['SIZE'])
		? (int)$arResult['userField']['SETTINGS']['SIZE']
		: $defaultSize
	;
	$min = (double)($arResult['userField']['SETTINGS']['MIN_VALUE'] ?? 0);
	$max = (double)($arResult['userField']['SETTINGS']['MAX_VALUE'] ?? 0);
}
else
{
	$precision = $defaultPrecision;
	$value = $defaultValue;
	$size = $defaultSize;
	$min = 0;
	$max = 0;
}

$arResult['precision'] = ($precision !== '' ? (int)$precision : '');
$arResult['value'] = $value;
$arResult['size'] = $size;
$arResult['min'] = $min;
$arResult['max'] = $max;