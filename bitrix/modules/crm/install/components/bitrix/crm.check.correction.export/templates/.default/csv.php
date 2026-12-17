<?php

use Bitrix\Crm\Export;
use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$exportCsvCell = static function ($value, string $fieldName = ''): string {
	$kind = in_array($fieldName, ['ID', 'ORDER_ID', 'SUM'], true)
		? Export\CellKind::Number
		: Export\CellKind::Text;

	return str_replace('"', '""', Export\CellPolicy::protectCsvCell((string)$value, $kind));
};

$isStExport = (isset($arResult['STEXPORT_MODE']) && $arResult['STEXPORT_MODE'] === 'Y');
$isFirstPage = $arResult['IS_FIRST_PAGE'] === 'Y';
$isLastPage = $arResult['IS_LAST_PAGE'] === 'Y';

if ($isFirstPage)
{
	foreach ($arResult['HEADERS'] as $key => $header)
	{
		echo '"' . $exportCsvCell($header['content']) . '";';
		if ($key === 'SUM')
		{
			echo '"' . $exportCsvCell(Loc::getMessage('CRM_COLUMN_CURRENCY')) . '";';
		}
	}

	echo "\n";
}

foreach ($arResult['ENTRIES'] as $entry)
{
	foreach ($arResult['HEADERS'] as $fieldName => $header)
	{
		echo ($entry[$fieldName] !== '') ? '"' . $exportCsvCell($entry[$fieldName], $fieldName) . '";' : ';';
		if ($fieldName === 'SUM')
		{
			echo ($entry['CURRENCY'] !== '') ? '"' . $exportCsvCell($entry['CURRENCY']) . '";' : ';';
		}
	}

	echo "\n";
}