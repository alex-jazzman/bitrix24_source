<?php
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

IncludeModuleLangFile(__FILE__);

$sTableID = 'tbl_searcher_dynamic_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'asc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

define('HELP_FILE', 'searcher_list.php');

if ($lAdmin->IsDefaultFilter())
{
	$find_date1_DAYS_TO_BACK = 90;
	$set_filter = 'Y';
}

$arFilterFields = [
	'find_searcher_id',
	'find_date1',
	'find_date2'
];
$findFilter = $lAdmin->InitFilter($arFilterFields);

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2']
];

global $by, $order;

$rsData = CSearcher::GetDynamicList($findFilter['find_searcher_id'], $by, $order, $arMaxMin, $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_SEARCHER_PAGES')));

$lAdmin->AddHeaders([
	['id' => 'DATE_STAT', 'content' => GetMessage('STAT_DATE'), 'sort' => 's_date', 'default' => true],
	['id' => 'HITS', 'content' => GetMessage('STAT_HITS'), 'align' => 'right', 'default' => true],
]
);

$sumDays = 0;
while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	$row->AddViewField('HITS', '<a title="' . GetMessage('STAT_HITS_LIST_OPEN') . '" href="hit_searcher_list.php?lang=' . LANGUAGE_ID . '&find_searcher_id=' . $findFilter['find_searcher_id'] . '&find_date1=' . $arRes['DATE_STAT'] . '&find_date2=' . $arRes['DATE_STAT'] . '&set_filter=Y">' . intval($arRes['TOTAL_HITS']) . '</a>');
	$sumDays += $arRes['TOTAL_HITS'];
}

$lAdmin->AddFooter([
	[
		'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
		'value' => $rsData->SelectedRowsCount(),
	],
	[
		'title' => GetMessage('STAT_TOTAL_HITS'),
		'value' => $sumDays,
	],
]);

$aMenu = [];
$aMenu[] = [
	'TEXT' => GetMessage('STAT_LIST'),
	'TITLE' => GetMessage('STAT_LIST_TITLE'),
	'LINK' => 'searcher_list.php?lang=' . LANG,
	'ICON' => 'btn_list'
];
$aMenu[] = ['SEPARATOR' => true];
$aMenu[] = [
	'TEXT' => GetMessage('STAT_GRAPH'),
	'TITLE' => GetMessage('STAT_GRAPH_TITLE'),
	'LINK' => 'searcher_graph_list.php?lang=' . LANGUAGE_ID . '&find_searchers[]=' . $findFilter['find_searcher_id'] . '&find_date1=' . $arFilter['DATE1'] . '&find_date2=' . $arFilter['DATE2'] . '&set_filter=Y',
];

$lAdmin->AddAdminContextMenu($aMenu);

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
/***************************************************************************
				HTML form
***************************************************************************/
?>
<a name="tb"></a>
<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$oFilter = new CAdminFilter(
	$sTableID . '_filter',
	[
		GetMessage('STAT_F_PERIOD'),
	]
);

$oFilter->Begin();
?>
<tr>
	<td><?php echo GetMessage('STAT_F_SEARCHER_ID')?></td>
	<td><?php echo SelectBox('find_searcher_id', CSearcher::GetDropDownList(), '', htmlspecialcharsbx($findFilter['find_searcher_id']));?></td>
</tr>
<tr>
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage()]);
$oFilter->End();
?>
</form>

<?php
if ($message)
{
	echo $message->Show();
}
$lAdmin->DisplayList();

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
