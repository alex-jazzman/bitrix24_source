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

$ImageHandle = CreateImageHandle($diameter, $diameter);

$find_searchers = is_array($request->get('find_searchers')) ? $request->get('find_searchers') : [];
$arr = [];
$total = 0;
$arFilter = [
	'ID' => implode(' | ', $find_searchers),
	'DATE1_PERIOD' => $request->get('find_date1'),
	'DATE2_PERIOD' => $request->get('find_date2')
];
$period = ($request->get('find_date1') || $request->get('find_date2')) ? 'Y' : 'N';
$by = ($period == 'Y') ? 's_period_hits' : 's_total_hits';
$w = CSearcher::GetList($by, 'desc', $arFilter);
while ($wr = $w->Fetch())
{
	$total++;
	$count = ($period == 'Y') ? $wr['PERIOD_HITS'] : $wr['TOTAL_HITS'];
	if ($count > 0)
	{
		$arr[] = ['COUNTER' => $count];
	}
}

$color = '';
$arChart = [];
foreach ($arr as $key => $sector)
{
	$color = GetNextRGB($color, $total);
	$arChart[] = ['COUNTER' => $sector['COUNTER'], 'COLOR' => $color];
}

Circular_Diagram($ImageHandle, $arChart, 'FFFFFF', $diameter, $diameter / 2, $diameter / 2);

ShowImageHeader($ImageHandle);
