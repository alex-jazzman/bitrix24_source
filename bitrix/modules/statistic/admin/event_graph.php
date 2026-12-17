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
include $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/colors.php';
/** @var array $arrColor */
/** @var array $arCountryColor */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/img.php';

$width = intval($_GET['width']);
$max_width = COption::GetOptionInt('statistic', 'GRAPH_WEIGHT');
if ($width <= 0 || $width > $max_width)
{
	$width = $max_width;
}

$height = intval($_GET['height']);
$max_height = COption::GetOptionInt('statistic', 'GRAPH_HEIGHT');
if ($height <= 0 || $height > $max_height)
{
	$height = $max_height;
}

// create image
$ImageHandle = CreateImageHandle($width, $height);

$arrX = []; // plot data X
$arrY = []; // plot data Y
$arrayX = []; // axis X
$arrayY = []; // axis Y

/******************************************************
			Get plot data
*******************************************************/
$find_events = is_array($request->get('find_events')) ? $request->get('find_events') : [];
$arF = [
	'EVENT_ID' => implode(' | ', $find_events),
	'DATE1' => $request->get('find_date1'),
	'DATE2' => $request->get('find_date2'),
	'SUMMA' => $request->get('find_summa'),
];
$arrY_data = [];
$arrY = [];
$prev_date = null;
$arrDays = CStatEventType::GetGraphArray($arF, $arrLegend);
foreach ($arrDays as $keyD => $arD)
{
	$date = mktime(0, 0, 0, $arD['M'], $arD['D'], $arD['Y']);
	$date_tmp = 0;
	$next_date = AddTime($prev_date, 1, 'D');
	if ($date > $next_date && intval($prev_date) > 0)
	{
		$date_tmp = $next_date;
		while ($date_tmp < $date)
		{
			$arrX[] = $date_tmp;
			foreach ($arrLegend as $keyL => $arrL)
			{
				$arrY_data[$keyL][] = 0;
				$arrY[] = 0;
			}
			$date_tmp = AddTime($date_tmp, 1, 'D');
		}
	}
	$arrX[] = $date;
	foreach ($arrLegend as $keyL => $arrL)
	{
		if ($arrL['COUNTER_TYPE'] == 'DETAIL')
		{
			$value = ($request->get('find_show_money') != 'Y') ? $arD[$keyL]['COUNTER'] : $arD[$keyL]['MONEY'];
			$arrY_data[$keyL][] = $value;
			$arrY[] = $value;
		}
		elseif ($arrL['COUNTER_TYPE'] == 'TOTAL')
		{
			$value = ($request->get('find_show_money') != 'Y') ? $arD['COUNTER'] : $arD['MONEY'];
			$arrY_data[$keyL][] = $value;
			$arrY[] = $value;
		}
	}
	$prev_date = $date;
}

/******************************************************
			axis X
*******************************************************/
$arrayX = GetArrayX($arrX, $MinX, $MaxX);

/******************************************************
			axis Y
*******************************************************/
$arrayY = GetArrayY($arrY, $MinY, $MaxY);

/******************************************************
			Grid
*******************************************************/
DrawCoordinatGrid($arrayX, $arrayY, $width, $height, $ImageHandle);

/******************************************************
			Plot
*******************************************************/

foreach ($arrLegend as $keyL => $arrL)
{
	if ($keyL <> '')
	{
		Graf($arrX, $arrY_data[$keyL], $ImageHandle, $MinX, $MaxX, $MinY, $MaxY, $arrL['COLOR']);
	}
}

/******************************************************
			Send image
*******************************************************/

ShowImageHeader($ImageHandle);
