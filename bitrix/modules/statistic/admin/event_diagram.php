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

$diameter = COption::GetOptionString('statistic', 'DIAGRAM_DIAMETER');

// create image
$ImageHandle = CreateImageHandle($diameter, $diameter, 'FFFFFF', true);

// get plot data
$find_events = is_array($request->get('find_events')) ? $request->get('find_events') : [];
$arr = [];
$arFilter = [
	'ID' => implode(' | ', $find_events),
	'DATE1_PERIOD' => $request->get('find_date1'),
	'DATE2_PERIOD' => $request->get('find_date2')
];

$period = 'N';
if ($request->get('find_date1') <> '' || $request->get('find_date2') <> '')
{
	$period = 'Y';
}

$total = 0;
$by = ($period == 'Y') ? 's_period_counter' : 's_total_counter';
$w = CStatEventType::GetList($by, 'desc', $arFilter);
while ($wr = $w->Fetch())
{
	$total++;
	$count = ($period == 'Y') ? $wr['PERIOD_COUNTER'] : $wr['TOTAL_COUNTER'];
	if ($count > 0)
	{
		$arr[] = ['COUNTER' => $count];
	}
}

$color = '';
$arChart = [];
foreach ($arr as $sector)
{
	$color = GetNextRGB($color, $total);
	$arChart[] = ['COUNTER' => $sector['COUNTER'], 'COLOR' => $color];
}

// draw pie chart
imagefill($ImageHandle, 0, 0, imagecolorallocate($ImageHandle, 255, 255, 255));
Circular_Diagram($ImageHandle, $arChart, 'FFFFFF', $diameter, $diameter / 2, $diameter / 2, true);

// send to client
ShowImageHeader($ImageHandle);
