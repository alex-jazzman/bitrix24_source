<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

$sTableID = 'tbl_diagram';
$oSort = new CAdminSorting($sTableID, 'ID', 'asc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

include $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/colors.php';
/** @var array $arrColor */
/** @var array $arCountryColor */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/img.php';

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}
IncludeModuleLangFile(__FILE__);
define('HELP_FILE', 'searcher_list.php');

$arrSEARCHERS = [];
$arrDef = [];
$rs = CSearcher::GetList('s_total_hits', 'desc');
while ($ar = $rs->Fetch())
{
	if ($ar['DIAGRAM_DEFAULT'] == 'Y')
	{
		$arrDef[] = $ar['ID'];
	}
	$arrSEARCHERS[$ar['ID']] = $ar['NAME'] . ' [' . $ar['ID'] . ']';
}

if ($lAdmin->IsDefaultFilter())
{
	$find_searchers = array_slice($arrDef, 0, 20);
	$find_date1_DAYS_TO_BACK = 90;
	$set_filter = 'Y';
}

$arFilterFields = [
	'find_searchers',
	'find_date1',
	'find_date2'
];
$findFilter = $lAdmin->InitFilter($arFilterFields);

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'ID' => is_array($findFilter['find_searchers']) ? implode(' | ', $findFilter['find_searchers']) : '',
	'DATE1_PERIOD' => $findFilter['find_date1'],
	'DATE2_PERIOD' => $findFilter['find_date2']
];

if ($arFilter['DATE1_PERIOD'] <> '' || $arFilter['DATE2_PERIOD'] <> '')
{
	$period = 'Y';
}

##### graph
$period = $request->get('period');
$total = 0;
$sum = 0;
$arr = [];
if (is_array($findFilter['find_searchers']) && count($findFilter['find_searchers']) > 0)
{
	$by = ($period == 'Y') ? 's_period_hits' : 's_total_hits';
	$w = CSearcher::GetList($by, 'desc', $arFilter);
	while ($wr = $w->Fetch())
	{
		$total++;
		$count = ($period == 'Y') ? $wr['PERIOD_HITS'] : $wr['TOTAL_HITS'];
		$sum += $count;
		if ($count > 0)
		{
			$arr[] = [
				'ID' => $wr['ID'],
				'NAME' => $wr['NAME'],
				'COUNTER' => $count,
			];
		}
	}
}

$lAdmin->BeginCustomContent();
if ($sum > 0):?>
<div class="graph">
<table cellpadding="0" cellspacing="0" border="0" class="graph" align="center">
	<tr>
		<td><?php
		$diameter = COption::GetOptionString('statistic', 'DIAGRAM_DIAMETER');
		$url = 'searcher_diagram.php?lang=' . LANGUAGE_ID;
		if (is_array($findFilter['find_searchers']))
		{
			foreach ($findFilter['find_searchers'] as $sid)
			{
				$url .= '&find_searchers[]=' . urlencode($sid);
			}
		}
		$url .= '&find_date1=' . $arFilter['DATE1_PERIOD'] . '&find_date2=' . $arFilter['DATE2_PERIOD'];

		?><img class="graph" src="<?php echo htmlspecialcharsbx($url)?>" width="<?=$diameter?>" height="<?=$diameter?>">
		</td>
		<td>
		<table border="0" cellspacing="2" cellpadding="0" class="legend">
			<?php
			$color = '';
			$i = 0;
			foreach ($arr as $key => $sector)
			{
				$i++;
				$id = $sector['ID'];
				$color = GetNextRGB($color, $total);
				$procent = round(($sector['COUNTER'] * 100) / $sum, 2);
			?>
			<tr>
				<td nowrap class="number"><?=$i . '.'?></td>
				<td valign="center" class="color">
					<div style="background-color: <?='#' . $color?>"></div>
				</td>
				<td nowrap class="number"><?php echo sprintf('%01.2f', $procent) . '%'?></td>
				<td nowrap class="number">(<a title="<?php echo GetMessage('STAT_VIEW_SEARCHER_HITS')?>" href="<?php echo htmlspecialcharsbx('/bitrix/admin/hit_searcher_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_searcher_id=' . urlencode($id) . '&find_date1=' . urlencode($arFilter['DATE1_PERIOD']) . '&find_date2=' . urlencode($arFilter['DATE2_PERIOD']) . '&set_filter=Y')?>"><?=$sector['COUNTER']?></a>)</td>
				<td nowrap>[<a title="<?=GetMessage('STAT_SEARCHER_LIST_OPEN')?>" href="searcher_list.php?lang=<?=LANGUAGE_ID?>&find_id=<?=$id?>&set_filter=Y"><?=$id?></a>] <a title="<?php echo GetMessage('STAT_VIEW_SEARCHER_GRAPH')?>" href="searcher_graph_list.php?lang=<?=LANGUAGE_ID?>&find_searchers[]=<?=$id?>&set_filter=Y"><?=htmlspecialcharsbx($sector['NAME'])?></a></td>
			</tr>
			<?php
			}
			?>
		</table>
	</tr>
</table>
</div>
<?php
else :
	$lAdmin->AddFilterError(GetMessage('STAT_NO_DATA'));
endif;
$lAdmin->EndCustomContent();
########### end of graph
$lAdmin->CheckListMode();
/***************************************************************************
			HTML form
***************************************************************************/
$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>
<form name="form1" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$oFilter = new CAdminFilter(
	$sTableID . '_filter',
	[
		GetMessage('STAT_FL_SEACHERS'),
	]
);

$oFilter->Begin();
?>
<tr>
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<?php
if ($arrSEARCHERS)
{
	$arrSEARCHERS_lower = array_map('strtolower', $arrSEARCHERS);

	function multiselect_sort($a,$b)
	{
		global $find_searchers, $arrSEARCHERS_lower;
		$ret = 0;
		$ka = false;
		$kb = false;
		if (is_array($find_searchers))
		{
			$ka = array_search($a, $find_searchers);
			$kb = array_search($b, $find_searchers);
		}
		if ($ka !== false && $kb !== false)
		{
			if ($ka == $kb)
			{
				$ret = 0;
			}
			elseif (mb_strtolower($ka) > mb_strtolower($kb))
			{
				$ret = 1;
			}
			else
			{
				$ret = -1;
			}
		}
		if ($ka === false && $kb !== false)
		{
			$ret = 1;
		}
		if ($ka !== false && $kb === false)
		{
			$ret = -1;
		}
		if ($ret == 0)
		{
			if ($arrSEARCHERS_lower[$a] > $arrSEARCHERS_lower[$b])
			{
				$ret = 1;
			}
			if ($arrSEARCHERS_lower[$a] < $arrSEARCHERS_lower[$b])
			{
				$ret = -1;
			}
		}
		return $ret;
	}

	uksort($arrSEARCHERS, 'multiselect_sort');
	$ref = array_values($arrSEARCHERS);
	$ref_id = array_keys($arrSEARCHERS);
	?>
	<tr valign="top">
		<td width="0%" nowrap><?php echo GetMessage('STAT_F_SEACHERS')?><br><IMG SRC="/bitrix/images/statistic/mouse.gif" WIDTH="44" HEIGHT="21" BORDER=0 ALT=""></td>
		<td width="0%" nowrap><?php echo SelectBoxMFromArray('find_searchers[]', ['REFERENCE' => $ref, 'REFERENCE_ID' => $ref_id], $findFilter['find_searchers'], '', false, '11', "' style=\"width:100%\"");?></td>
	</tr>
	<?php
}

$oFilter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage()]);
$oFilter->End();
?>
</form>

<?php
$aMenu = [
	[
		'TEXT' => GetMessage('STAT_LIST'),
		'TITLE' => GetMessage('STAT_LIST_TITLE'),
		'LINK' => 'searcher_list.php?lang=' . LANG,
		'ICON' => 'btn_list',
	],
	[
		'LINK' => 'searcher_graph_list.php?lang=' . LANGUAGE_ID . '&set_default=Y',
		'TEXT' => GetMessage('STAT_GRAPH_FULL_S'),
		'TITLE' => GetMessage('STAT_GRAPH_TITLE'),
	],
];
$context = new CAdminContextMenu($aMenu);
$context->Show();

if ($message)
{
	echo $message->Show();
}
$lAdmin->DisplayList();

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
