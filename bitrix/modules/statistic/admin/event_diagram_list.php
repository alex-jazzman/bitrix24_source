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
include $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/colors.php';
/** @var array $arrColor */
/** @var array $arCountryColor */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/img.php';

$sTableID = 'tbl_event_diagram_list';
$sFilterID = $sTableID . '_filter';
$lAdmin = new CAdminList($sTableID);

$arrEVENTS = [];
$arrDef = [];
$rs = CStatEventType::GetList('s_total_counter', 'desc');
while ($ar = $rs->Fetch())
{
	if ($ar['DIAGRAM_DEFAULT'] == 'Y')
	{
		$arrDef[] = $ar['ID'];
	}
	$arrEVENTS[$ar['ID']] = $ar['EVENT'] . ' [' . $ar['ID'] . ']';
}

if ($lAdmin->IsDefaultFilter())
{
	$find_events = array_slice($arrDef, 0, 10);
	$find_date1_DAYS_TO_BACK = 90;
	$set_filter = 'Y';
}

$FilterArr = [
	'find_events',
	'find_date1',
	'find_date2'
];

$findFilter = $lAdmin->InitFilter($FilterArr);

if (isset($findFilter['find_events']) && is_array($findFilter['find_events']))
{
	$find_events = $findFilter['find_events'];
	$find_events_names = [];
	foreach ($find_events as $value)
	{
		$find_events_names[] = $arrEVENTS[$value];
	}
}
else
{
	$find_events = [];
	$find_events_names = [];
}

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'ID' => implode(' | ', $find_events),
	'DATE1_PERIOD' => $findFilter['find_date1'],
	'DATE2_PERIOD' => $findFilter['find_date2']
];

if ($arFilter['DATE1_PERIOD'] <> '' || $arFilter['DATE2_PERIOD'] <> '')
{
	$period = 'Y';
}

$lAdmin->BeginCustomContent();

if ($find_events):
	$arr = [];
	$by = ($request->get('period') == 'Y') ? 's_period_counter' : 's_total_counter';
	$w = CStatEventType::GetList($by, 'desc', $arFilter);
	$total = 0;
	$sum = 0;
	while ($wr = $w->Fetch())
	{
		++$total;
		$count = ($request->get('period') == 'Y') ? $wr['PERIOD_COUNTER'] : $wr['TOTAL_COUNTER'];
		$sum += $count;
		if ($count > 0)
		{
			$arr[] = ['ID' => $wr['ID'], 'NAME' => $wr['NAME'], 'EVENT1' => $wr['EVENT1'], 'EVENT2' => $wr['EVENT2'], 'COUNTER' => $count];
		}
	}
?>
<div class="graph">
<table cellspacing="0" cellpadding="0" class="graph" border="0" align="center"><tr>
<td valign="top" class="graph"><?php
	$diameter = COption::GetOptionString('statistic', 'DIAGRAM_DIAMETER');
	$s = '';
	foreach ($find_events as $sid)
	{
		$s .= '&find_events[]=' . $sid;
	}
	?><img class="graph" src="<?php echo htmlspecialcharsbx('event_diagram.php?rand=' . urlencode(rand()) . '&lang=' . urlencode(LANGUAGE_ID) . $s . '&find_date1=' . urlencode($arFilter['DATE1_PERIOD']) . '&find_date2=' . urlencode($arFilter['DATE2_PERIOD']))?>" width="<?=$diameter?>" height="<?=$diameter?>">
</td>
<td valign="center">
	<table cellpadding="2" cellspacing="0" border="0" class="legend">
		<?php
		$color = '';
		$i = 0;
		foreach ($arr as $key => $sector):
			$i++;
			$id = $sector['ID'];
			$name = '(' . $sector['EVENT1'] . ' / ' . $sector['EVENT2'] . ') ' . $sector['NAME'];
			$color = GetNextRGB($color, $total);
			$counter = $sector['COUNTER'];
			$procent = round(($counter * 100) / $sum, 2);
		?>
			<tr>
			<td align="right" class="number"><?=$i . '.'?></td>
			<td valign="center" class="color">
				<div style="background-color: <?='#' . $color?>"></div>
			</td>
			<td align="right" class="number"><?php echo sprintf('%01.2f', $procent) . '%'?></td>
			<td align="right" class="number">(<a title="<?php echo GetMessage('STAT_VIEW_EVENT_LIST')?>" class="stat_link" href="<?php echo htmlspecialcharsbx('event_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_event_id=' . urlencode($id) . '&find_date1=' . urlencode($arFilter['DATE1_PERIOD']) . '&find_date2=' . urlencode($arFilter['DATE2_PERIOD']) . '&set_filter=Y')?>"><?=$counter?></a>)</td>
			<td>[<a class="stat_link" href="event_type_list.php?lang=<?=LANG?>&amp;find_id=<?=$id?>&amp;set_filter=Y"><?=$id?></a>] <a title="<?php echo GetMessage('STAT_VIEW_GRAPH')?>" class="stat_link" href="event_graph_list.php?lang=<?=LANG?>&amp;find_events[]=<?=$id?>&amp;set_filter=Y"><?php echo htmlspecialcharsbx($name)?></a></font></td>
			</tr>
		<?php endforeach;?>
	</table>
</td>
</tr>
</table>
</div>
<?php endif;

$lAdmin->EndCustomContent();

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

$oFilter = new CAdminFilter($sFilterID, [
	GetMessage('STAT_F_EVENTS'),
]);
?>
<script>
function applyFilter()
{
	jsSelectUtils.selectAllOptions('find_events[]');
	<?=$sFilterID?>.OnSet('<?=CUtil::JSEscape($sTableID)?>', '<?=CUtil::JSEscape($APPLICATION->GetCurPage() . '?lang=' . LANG . '&')?>');
	return false;
}
function deleteFilter()
{
	jsSelectUtils.selectAllOptions('find_events[]');
	jsSelectUtils.deleteSelectedOptions('find_events[]');
	<?=$sFilterID?>.OnClear('<?=CUtil::JSEscape($sTableID)?>', '<?=CUtil::JSEscape($APPLICATION->GetCurPage() . '?lang=' . LANG . '&')?>');
	return false;
}
</script>
<form name="find_form" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$oFilter->Begin();
?>
<tr>
	<td><?php echo GetMessage('STAT_F_PERIOD') . ' (' . FORMAT_DATE . '):'?></td>
	<td><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'find_form', 'Y')?></td>
</tr>
<tr valign="top">
	<td><?php echo GetMessage('STAT_F_EVENTS')?><br><img src="/bitrix/images/statistic/mouse.gif" width="44" height="21" border=0 alt=""></td>
	<td><?php
	echo SelectBoxMFromArray('find_events[]', ['REFERENCE' => $find_events_names, 'REFERENCE_ID' => $find_events], $find_events, '', false, '11', 'id="find_events[]"');
	?>
	<script>
	function selectEventType(form, field)
	{
		jsUtils.OpenWindow('event_multiselect.php?target_control=select&lang=<?=LANG?>&form='+form+'&field='+field, 600, 600);
	}
	jsSelectUtils.sortSelect('find_events[]');
	jsSelectUtils.selectAllOptions('find_events[]');
	</script>
	<br>
	<input type="button" OnClick="selectEventType('find_form','find_events[]')" value="<?=GetMessage('STAT_ADD')?>...">
	<input type="button" OnClick="jsSelectUtils.deleteSelectedOptions('find_events[]');" value="<?=GetMessage('STAT_DELETE')?>">
	</td>
</tr>
<?php $oFilter->Buttons()?>
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="set_filter" value="<?=GetMessage('STAT_F_FIND')?>" title="<?=GetMessage('STAT_F_FIND_TITLE')?>" onClick="return applyFilter();"></span>
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="del_filter" value="<?=GetMessage('STAT_F_CLEAR')?>" title="<?=GetMessage('STAT_F_CLEAR_TITLE')?>" onClick="return deleteFilter();"></span>
<?php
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
