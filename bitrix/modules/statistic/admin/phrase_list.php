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

$group_by = $request->get('group_by');
$find_group = ($group_by == 'S' || $group_by == 'P') ? $group_by : '';

if ($request->get('find_searcher_id') == '1' && $request->get('find_searcher_exact_match') == 'Y')
{
	$internal = '1';
}
else
{
	$internal = '0';
}

$sTableID = 'tbl_phrase_list_' . $find_group . '_' . $internal;

if ($group_by == 'S' || $group_by == 'P')
{
	$field = 'QUANTITY';
	$dir = 'DESC';
}
else
{
	$field = 'ID';
	$dir = 'DESC';
}
$oSort = new CAdminSorting($sTableID, $field, $dir);
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$arSites = [];
$ref = $ref_id = [];
$rs = CSite::GetList();
while ($ar = $rs->Fetch())
{
	$ref[] = $ar['ID'];
	$ref_id[] = $ar['ID'];
	$arSites[$ar['ID']] = '[<a title="' . GetMessage('STAT_SITE_EDIT') . '" href="/bitrix/admin/site_edit.php?LID=' . $ar['ID'] . '&lang=' . LANGUAGE_ID . '">' . $ar['ID'] . '</a>]&nbsp;';
}
$arSiteDropdown = ['reference' => $ref, 'reference_id' => $ref_id];

if ($lAdmin->IsDefaultFilter())
{
	$set_filter = 'Y';
}

$arrExactMatch = [
	'ID_EXACT_MATCH' => 'find_id_exact_match',
	'SESSION_ID_EXACT_MATCH' => 'find_session_id_exact_match',
	'REFERER_ID_EXACT_MATCH' => 'find_referer_id_exact_match',
	'SEARCHER_ID_STR_EXACT_MATCH' => 'find_searcher_exact_match',
	'SEARCHER_EXACT_MATCH' => 'find_searcher_exact_match',
	'PHRASE_EXACT_MATCH' => 'find_phrase_exact_match',
	'TO_EXACT_MATCH' => 'find_to_exact_match'
];

$arFilterFields = [
	'find_id',
	'find_session_id',
	'find_searcher_id',
	'find_searcher_id_str',
	'find_searcher',
	'find_referer_id',
	'find_date1',
	'find_date2',
	'find_phrase',
	'find_to',
	'find_site_id',
	'find_to_404',
];

if ($group_by == 'S' || $group_by == 'P' || $group_by == 'none')
{
	InitFilterEx(['group_by'], $sTableID . '_settings', 'set');
	InitFilterEx(['group_by'], $sTableID . '_settings', 'get');
	$set_filter = 'Y';
}
InitFilterEx(['group_by'], $sTableID . '_settings', 'get');

$arFilterFields = array_merge($arFilterFields, array_values($arrExactMatch));

$findFilter = $lAdmin->InitFilter($arFilterFields);

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'ID' => $findFilter['find_id'],
	'SESSION_ID' => $findFilter['find_session_id'],
	'SEARCHER_ID' => $findFilter['find_searcher_id'],
	'SEARCHER_ID_STR' => $findFilter['find_searcher_id_str'],
	'SEARCHER' => $findFilter['find_searcher'],
	'REFERER_ID' => $findFilter['find_referer_id'],
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2'],
	'PHRASE' => $findFilter['find_phrase'],
	'TO' => $findFilter['find_to'],
	'TO_404' => $findFilter['find_to_404'],
	'SITE_ID' => $findFilter['find_site_id'],
	'GROUP' => $find_group
];
foreach ($arrExactMatch as $filterKey => $field)
{
	$arFilter[$filterKey] = ($findFilter[$field] == 'Y') ? 'Y' : 'N';
}

//////////////////////////////////////////////////////////////////////
// list init
global $by, $order;

$rsData = CPhrase::GetList($by, $order, $arFilter, null, $total, $grby, $max);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

// navigation setup
$lAdmin->NavText($rsData->GetNavPrint(($grby == 'P') ? GetMessage('STAT_PHRASES') : GetMessage('STAT_PHRASE_PAGES')));

$aContext = [];

$lAdmin->AddAdminContextMenu($aContext);
if ($grby == 'S')
{
	$headers = [
		['id' => 'FAKE_NUM',  'content' => GetMessage('STAT_NUM'),'default' => true, 'options' => ['width' => '0']],
		['id' => 'SEARCHER_ID', 'content' => GetMessage('STAT_SERVER'), 'sort' => 's_name', 'default' => true],
		['id' => 'QUANTITY', 'content' => GetMessage('STAT_QUANTITY'), 'sort' => 's_quantity', 'default' => true],
		['id' => 'AVERAGE_HITS', 'content' => GetMessage('STAT_AVERAGE_HITS'), 'sort' => 's_average_hits', 'default' => true],
		['id' => 'FAKE_GRAPH', 'content' => GetMessage('STAT_GRAPH'), 'default' => true],
	];
}
elseif ($grby == 'P')
{
	$headers = [
		['id' => 'FAKE_NUM', 'content' => GetMessage('STAT_NUM'), 'default' => true],
		['id' => 'PHRASE', 'content' => GetMessage('STAT_PHRASE'), 'sort' => 's_phrase', 'default' => true],
		['id' => 'QUANTITY', 'content' => GetMessage('STAT_QUANTITY'), 'sort' => 's_quantity', 'default' => true],
		['id' => 'FAKE_GRAPH', 'content' => GetMessage('STAT_GRAPH'), 'default' => true],
	];
}
else
{
	$headers = [
		['id' => 'ID', 'content' => 'ID', 'sort' => 's_id', 'default' => true],
		['id' => 'PHRASE', 'content' => GetMessage('STAT_PHRASE'), 'sort' => 's_phrase', 'default' => true],
		['id' => 'SEARCHER_ID', 'content' => GetMessage('STAT_SERVER'), 'sort' => 's_searcher_id', 'default' => true],
		['id' => 'DATE_HIT', 'content' => GetMessage('STAT_DATE_INSERT'), 'sort' => 's_date_hit', 'default' => true],
		['id' => 'PAGE_TO', 'content' => GetMessage('STAT_PAGE_TO'), 'sort' => 's_url_to', 'default' => true],
		['id' => 'REFERER_ID', 'content' => GetMessage('STAT_REFERER'), 'sort' => 's_referer_id', 'default' => true],
		['id' => 'SESSION_ID', 'content' => GetMessage('STAT_SESSION'), 'sort' => 's_session_id', 'default' => true],
	];
}
$lAdmin->AddHeaders($headers);

$i = 0;
while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	$row->AddViewField('FAKE_NUM', ($rsData->NavPageNomer - 1) * $rsData->NavPageSize + (++$i));
	$row->AddViewField('SEARCHER_ID',
		(($arRes['SEARCHER_ID'] > 1) ? '[<a title="' . GetMessage('STAT_SEARCHER_INDEXING') . '" href="searcher_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['SEARCHER_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['SEARCHER_ID'] . '</a>]' : '[' . $arRes['SEARCHER_ID'] . ']')
		. '&nbsp;<a title="' . GetMessage('STAT_SEARCHER_PHRASES') . '" href="?lang=' . LANGUAGE_ID . '&group_by=none' . (intval($arRes['SEARCHER_ID']) > 1 ? '&menu_item_id=1' : '') . '&find_searcher_id=' . $arRes['SEARCHER_ID'] . '&find_searcher_id_exact_match=Y&set_filter=Y">' . ((intval($arRes['SEARCHER_ID']) > 1) ? $arRes['SEARCHER_NAME'] : '&lt;internal&gt;') . '</a>');

	if ($grby == 'P')
	{
		$row->AddViewField('PHRASE', '<a title="' . GetMessage('STAT_PHRASE_SORT') . '" href="?lang=' . LANGUAGE_ID . '&find_phrase=' . urlencode(htmlspecialcharsback($arRes['PHRASE'])) . '&find_phrase_exact_match=Y&set_filter=Y&group_by=none&menu_item_id=1">' . $arRes['PHRASE'] . '</a>');
	}

	$row->AddViewField('QUANTITY', $arRes['QUANTITY'] . '&nbsp;(' . sprintf('%01.2f', $arRes['C_PERCENT']) . '%)');
	$row->AddViewField('AVERAGE_HITS', sprintf('%01.2f', $arRes['AVERAGE_HITS']));

	if ($max > 0)
	{
		$w = round(100 * $arRes['QUANTITY'] / $max);
		$row->AddViewField('FAKE_GRAPH', '<img src="/bitrix/images/statistic/votebar.gif" style=width:' . (($w == 0) ? '0' : $w . '%') . ' height=10 border=0 alt="">');
	}
	$row->AddViewField('PAGE_TO', $arSites[$arRes['SITE_ID']] . ' ' . StatAdminListFormatURL($arRes['URL_TO'], [
		'title' => GetMessage('STAT_LINK_OPEN'),
		'new_window' => false,
		'chars_per_line' => 100,
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));
	$row->AddViewField('REFERER_ID', '<a title="' . GetMessage('STAT_REFERRING_SITE') . '" href="referer_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['REFERER_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['REFERER_ID'] . '</a>&nbsp;');
	$row->AddViewField('SESSION_ID', '<a title="' . GetMessage('STAT_FIND_SESSION') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['SESSION_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['SESSION_ID'] . '</a>&nbsp;');
}

$lAdmin->AddFooter([
	[
		'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
		'value' => $rsData->SelectedRowsCount(),
	],
]
);

$lAdmin->CheckListMode();
/***************************************************************************
			HTML form
****************************************************************************/
$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>

<a name="tb"></a>
<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>">
<?php
$oFilter = new CAdminFilter(
	$sTableID . '_filter',
	[
		GetMessage('STAT_FL_ID'),
		GetMessage('STAT_FL_SEARCHER'),
		GetMessage('STAT_FL_DATE'),
		GetMessage('STAT_FL_PAGE'),
		GetMessage('STAT_FL_ID_REF'),
		GetMessage('STAT_FL_ID_SESS'),
	]
);

$oFilter->Begin();
?>
<tr>
	<td nowrap><b><?php echo GetMessage('STAT_F_SEARCH_PHRASE')?></b></td>
	<td><input type="text" name="find_phrase" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_phrase'])?>"><?=ShowExactMatchCheckbox('find_phrase')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_ID')?></td>
	<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign=top>
	<td nowrap><?php echo GetMessage('STAT_F_SEARCH_SYSTEM')?></td>
	<td><?php
		$z = CSearcher::GetDropDownList();
		echo SelectBox('find_searcher_id', $z, GetMessage('MAIN_ALL'), htmlspecialcharsbx($findFilter['find_searcher_id']));
		?><br>
		ID: <input type="text" name="find_searcher_id_str" size="20" value="<?php echo htmlspecialcharsbx($findFilter['find_searcher_id_str'])?>"> <?=GetMessage('STAT_NAME')?>: <input type="text" name="find_searcher" size="40" value="<?php echo htmlspecialcharsbx($findFilter['find_searcher'])?>"><?=ShowExactMatchCheckbox('find_searcher')?> <?=ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_DATE') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<tr>
	<td nowrap><?php echo GetMessage('STAT_F_PAGE_TO')?></td>
	<td><?php
		echo SelectBoxFromArray('find_site_id', $arSiteDropdown, $findFilter['find_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_to_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_to_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_to" size="33" value="<?php echo htmlspecialcharsbx($findFilter['find_to'])?>"><?=ShowExactMatchCheckbox('find_to')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td nowrap><?php echo GetMessage('STAT_F_REFERER')?></td>
	<td><input type="text" name="find_referer_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_referer_id'])?>"><?=ShowExactMatchCheckbox('find_referer_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td nowrap><?php echo GetMessage('STAT_F_SESSION')?></td>
	<td><input type="text" name="find_session_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_session_id'])?>"><?=ShowExactMatchCheckbox('find_session_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<input type="hidden" name="group_by" value="<?=$find_group?>">
<?php if (intval($request->get('menu_item_id')) > 0):?>
<input type="hidden" name="menu_item_id" value="<?=intval($request->get('menu_item_id'))?>">
<?php endif?>
<?php
ShowLogicRadioBtn();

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
