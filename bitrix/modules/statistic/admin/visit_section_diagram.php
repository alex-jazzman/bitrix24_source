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

/** @var \Bitrix\Main\HttpRequest $request */
$request = \Bitrix\Main\Context::getCurrent()->getRequest();

if (isset($find_diagram_type))
{
	if ($find_diagram_type != 'EXIT_COUNTER' && $find_diagram_type != 'ENTER_COUNTER')
	{
		$find_diagram_type = 'COUNTER';
	}
}
else
{
	$find_diagram_type = 'COUNTER';
}

$find_adv = is_array($request->get('find_adv')) ? $request->get('find_adv') : [];
$arFilter = [
	'DATE1' => $request->get('find_date1'),
	'DATE2' => $request->get('find_date2'),
	'SHOW' => $request->get('find_show'),
	'SECTION' => $request->get('find_section'),
	'SITE_ID' => $request->get('find_site_id'),
	'PAGE_404' => $request->get('find_page_404'),
	'ADV' => implode(' | ', $find_adv),
	'ADV_DATA_TYPE' => $request->get('find_adv_data_type'),
	'SECTION_EXACT_MATCH' => $request->get('find_section_exact_match'),
];
$rsPages = CPage::GetList($find_diagram_type, $request->get('by'), $request->get('order'), $arFilter);
$arrPages = [];
$max_counter = 0;
$sum_counter = 0;
while ($arPage = $rsPages->Fetch())
{
	$arrPages[] = $arPage;
	$sum_counter += $arPage['COUNTER'];
	if (intval($arPage['COUNTER']) > $max_counter)
	{
		$max_counter = intval($arPage['COUNTER']);
	}
}
$total = count($arrPages);
if ($total > 10)
{
	$total = 11;
}

$arChart = [];
$color = '';
$i = 1;
$top_sum = 0;
foreach ($arrPages as $key => $arVal)
{
	if ($i == 11)
	{
		break;
	}

	$top_sum += $arVal['COUNTER'];

	$color = GetNextRGB($color, $total);
	$arChart[] = [
		'COUNTER' => $arVal['COUNTER'],
		'COLOR' => $color,
	];
	$i++;
}
if ($total == 11)
{
	$arChart[] = [
		'COUNTER' => ($sum_counter - $top_sum),
		'COLOR' => GetNextRGB($color, $total),
	];
}
$diameter = COption::GetOptionString('statistic', 'DIAGRAM_DIAMETER');
// create an image canvas
$ImageHandle = CreateImageHandle($diameter, $diameter);
// draw pie chart
Circular_Diagram($ImageHandle, $arChart, 'FFFFFF', $diameter, $diameter / 2, $diameter / 2, true);
// send to client
ShowImageHeader($ImageHandle);
