<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

$sTableID = 'tbl_graph_list';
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

/***************************************************************************
				Functions
***************************************************************************/

$arrDef = [];
$arrSEARCHERS = [];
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
	$find_searchers = array_slice($arrDef, 0, 10);
	$find_date1_DAYS_TO_BACK = 90;
	$set_filter = 'Y';
}

$find_searchers = is_array($request->get('find_searchers')) ? $request->get('find_searchers') : [];
if ($find_searchers)
{
	$find_searchers = array_unique($find_searchers);
}

$arFilterFields = [
	'find_searchers',
	'find_summa',
	'find_date1',
	'find_date2'
];

$findFilter = $lAdmin->InitFilter($arFilterFields);
AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'SEARCHER_ID' => implode(' | ', $find_searchers),
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2'],
	'SUMMA' => $findFilter['find_summa']
];

$arrLegend = [];
$arrDays = [];
$strError = '';

$arrDays = CSearcher::GetGraphArray($arFilter, $arrLegend);

##### graf
$lAdmin->BeginCustomContent();

$summa = 'Y';
foreach ($arrLegend as $keyL => $arrL)
{
	if ($arrL['COUNTER_TYPE'] == 'DETAIL')
	{
		$summa = 'N';
	}
}

if (function_exists('ImageCreate')) :
	if ($arrLegend && $arrDays) :
		$width = COption::GetOptionString('statistic', 'GRAPH_WEIGHT');
		$height = COption::GetOptionString('statistic', 'GRAPH_HEIGHT');
	?>
	<div class="graph">
		<?php
		if ($summa == 'Y')
		{
			echo GetMessage('STAT_SUMMARIZED');
		}
		?>
		<table cellpadding="0" cellspacing="0" border="0" class="graph" align="center">
		<tr>
			<td>
				<img class="graph" src="searcher_graph.php?<?=GetFilterParams($arFilterFields)?>&width=<?=$width?>&height=<?=$height?>&lang=<?=LANGUAGE_ID?>" width="<?=$width?>" height="<?=$height?>">
			</td>
			<?php if ($summa == 'N'):?>
			<td>
				<table border="0" cellspacing="0" cellpadding="0" class="legend">
				<?php
				foreach ($arrLegend as $keyL => $arrL):
					$color = $arrL['COLOR'];
				?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $color?>"></div>
						</td>
						<td nowrap>
						<?php
						if ($arrL['COUNTER_TYPE'] == 'DETAIL') :
							?>[<a title="<?=GetMessage('STAT_SEARCHER_LIST_OPEN')?> " href="<?= htmlspecialcharsbx('/bitrix/admin/searcher_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_id=' . urlencode($keyL) . '&set_filter=Y')?>"><?=$keyL?></a>]&nbsp;<a title="<?=GetMessage('STAT_SEARCHER_DYNAMIC')?>" href="<?= htmlspecialcharsbx('/bitrix/admin/searcher_dynamic_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_searcher_id=' . urlencode($keyL) . '&find_date1=' . urlencode($arFilter['DATE1']) . '&find_date2=' . urlencode($arFilter['DATE2']) . '&set_filter=Y')?>"><?=$arrL['NAME']?></a><?php
						else :
							?><?=GetMessage('STAT_SUMMARIZED')?><?php
						endif;
						?></td>
					</tr>
				<?php endforeach;?>
				</table>
			</td>
			<?php endif?>
		</tr>
		</table>
	</div>

	<?php
	else :
		$lAdmin->AddFilterError(GetMessage('STAT_NO_DATA'));
	endif;?>
	<?php
else:
	$lAdmin->AddFilterError(GetMessage('STAT_GD_NOT_INSTALLED'));
endif;

$lAdmin->EndCustomContent();
########### end of graph
$lAdmin->CheckListMode();


$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

?>
<form name="form1" method="POST" action="<?=$APPLICATION->GetCurPage()?>?">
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
		<td width="0%" nowrap><?php
		$arr = ['reference' => [GetMessage('STAT_SEPARATED'), GetMessage('STAT_SUMMA')], 'reference_id' => ['N','Y']];
		echo SelectBoxFromArray('find_summa', $arr, htmlspecialcharsbx($findFilter['find_summa']), '', ' style="width:100%"') . '<br>';
		echo SelectBoxMFromArray('find_searchers[]', ['REFERENCE' => $ref, 'REFERENCE_ID' => $ref_id], $find_searchers, '', false, '11', 'class="typeselect" style="width:100%"');?></td>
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
		'LINK' => 'searcher_diagram_list.php?lang=' . LANGUAGE_ID . '&set_default=Y',
		'TEXT' => GetMessage('STAT_DIAGRAM_S'),
		'TITLE' => GetMessage('STAT_DIAGRAM_TITLE'),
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
