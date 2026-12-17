<?php
define('STOP_STATISTICS', true);
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

$find_data_type = $request->get('find_data_type');
include $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/colors.php';
/** @var array $arrColor */
/** @var array $arCountryColor */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/img.php';

$diameter = COption::GetOptionString('statistic', 'DIAGRAM_DIAMETER');
$diagram_type = $request->get('diagram_type');
if ($diagram_type <> '')
{
	$diagram_type .= '_';
}

$str = (is_array($request->get('find_country_id'))) ? implode(' | ', $request->get('find_country_id')) : '';
$arF = [
	'COUNTRY_ID' => $str,
	'DATE1' => $request->get('find_date1'),
	'DATE2' => $request->get('find_date2'),
];
$arrDays = CCountry::GetGraphArray($arF, $arrLegend);

function data_sort($ar1, $ar2)
{
	global $find_data_type, $diagram_type;
	if ($ar1[$diagram_type . $find_data_type] < $ar2[$diagram_type . $find_data_type])
	{
		return 1;
	}
	if ($ar1[$diagram_type . $find_data_type] > $ar2[$diagram_type . $find_data_type])
	{
		return -1;
	}
	return 0;
}

uasort($arrLegend, 'data_sort');

$arr = [];
foreach ($arrLegend as $keyL => $arrL)
{
	if ($arrL[$diagram_type . $find_data_type] > 0)
	{
		$arr[] = ['COLOR' => $arrL['COLOR'], 'COUNTER' => intval($arrL[$diagram_type . $find_data_type])];
	}
}


// create image
$ImageHandle = CreateImageHandle($diameter, $diameter);

// draw pie diagram
Circular_Diagram($ImageHandle, $arr, 'FFFFFF', $diameter, $diameter / 2, $diameter / 2);

// send it out
ShowImageHeader($ImageHandle);
