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

$show_money = $request->get('show_money');
if (isset($show_money))
{
	if ($show_money != 'Y')
	{
		$show_money = 'N';
	}
}
else
{
	$show_money = false;//no setting (will be read later from session)
}
if (isset($summa))
{
	if ($summa != 'Y')
	{
		$summa = 'N';
	}
}
else
{
	$summa = false;//no setting (will be read later from session)
}

define('HELP_FILE', 'event_type_list.php');

$sTableID = 'tbl_event_graph_list';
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

//Restore & Save settings
/** @var string|null $saved_show_money */
$saved_show_money = null;
/** @var string|null $saved_summa */
$saved_summa = null;
$arSettings = ['saved_show_money', 'saved_summa'];
InitFilterEx($arSettings, $sTableID . '_settings', 'get');
if ($show_money === false)
{
	//Restore saved setting
	$show_money = $saved_show_money;
}
$saved_show_money = $show_money;
if ($summa === false)
{
	//Restore saved setting
	$summa = $saved_summa;
}
$saved_summa = $summa;
InitFilterEx($arSettings, $sTableID . '_settings', 'set');

//Compatibility only TODO:remove this code
$FilterArr[] = 'find_show_money';
$find_show_money = $show_money;
$FilterArr[] = 'find_summa';
$find_summa = $summa;

$strError = '';
AdminListCheckDate($strError, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'EVENT_ID' => implode(' | ', $find_events),
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2'],
	'SUMMA' => $find_summa
];

$lAdmin->BeginCustomContent();

if ($find_events)
{
	$arrDays = CStatEventType::GetGraphArray($arFilter, $arrLegend);

	if (function_exists('ImageCreate'))
	{
		if ($strError == '' && count($arrLegend) > 0 && count($arrDays) > 1) :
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
			<table cellpadding="0" cellspacing="0" border="0" class="graph" align="center"><tr><td>
				<img class="graph" src="event_graph.php?<?=GetFilterParams($FilterArr)?>&width=<?=$width?>&height=<?=$height?>&lang=<?=LANG?>" width="<?=$width?>" height="<?=$height?>">
			</td>
			<?php if ($summa != 'Y') :?>
			<td>
				<table border="0" cellspacing="0" cellpadding="0" class="legend">
					<?php
					foreach ($arrLegend as $keyL => $arrL):
						$color = $arrL['COLOR'];
					?>
					<tr>
						<td class="color">
							<div style="background-color: <?='#' . $color?>"></div>
						</td>
						<td>
							[<a class="stat_link" href="<?php echo htmlspecialcharsbx('/bitrix/admin/event_type_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_id=' . urlencode($keyL) . '&set_filter=Y')?>"><?=$keyL?></a>]&nbsp;<a class="stat_link" title="<?php echo GetMessage('STAT_EVENT_DYNAMIC')?>" href="<?php echo htmlspecialcharsbx('/bitrix/admin/event_dynamic_list.php?lang=' . urlencode(LANGUAGE_ID) . '&find_event_id=' . urlencode($keyL) . '&find_date1=' . urlencode($arFilter['DATE1']) . '&find_date2=' . urlencode($arFilter['DATE2']) . '&set_filter=Y')?>"><?=htmlspecialcharsEx($arrL['NAME'])?></a>
						</td>
					</tr>
					<?php endforeach;?>
				</table>
			</td>
			<?php endif;?>
			</tr></table></div>
		<?php
		else:
			CAdminMessage::ShowMessage(GetMessage('STAT_NOT_ENOUGH_DATA'));
		endif;
	}
	else
	{
		CAdminMessage::ShowMessage(GetMessage('STAT_GD_NOT_INSTALLED'));
	}
}
$lAdmin->EndCustomContent();

$aContext = [];
$aContext[] =
	[
		'TEXT' => ($summa == 'Y' ? GetMessage('STAT_SUMMARIZED_GRAPH') : GetMessage('STAT_MULTI_GRAPH')),
		'MENU' => [
			[
				'TEXT' => GetMessage('STAT_SUMMARIZED_GRAPH'),
				'ACTION' => $lAdmin->ActionDoGroup(0, '', 'summa=Y'),
				'ICON' => ($summa == 'Y' ? 'checked' : ''),
			],
			[
				'TEXT' => GetMessage('STAT_MULTI_GRAPH'),
				'ACTION' => $lAdmin->ActionDoGroup(0, '', 'summa=N'),
				'ICON' => ($summa != 'Y' ? 'checked' : ''),
			],
		],
	];

if ($STAT_RIGHT > 'M')
{
	$aContext[] =
		[
			'TEXT' => ($show_money == 'Y' ? GetMessage('STAT_SHOW_MONEY') : GetMessage('STAT_SHOW_COUNT')),
			'MENU' => [
				[
					'TEXT' => GetMessage('STAT_MONEY'),
					'ACTION' => $lAdmin->ActionDoGroup(0, '', 'show_money=Y'),
					'ICON' => ($show_money == 'Y' ? 'checked' : ''),
				],
				[
					'TEXT' => GetMessage('STAT_COUNT'),
					'ACTION' => $lAdmin->ActionDoGroup(0, '', 'show_money=N'),
					'ICON' => ($show_money != 'Y' ? 'checked' : ''),
				],
			],
		];
}


$lAdmin->AddAdminContextMenu($aContext, false, false);

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

$oFilter = new CAdminFilter($sTableID . '_filter', [
	GetMessage('STAT_F_EVENTS'),
]);
?>

<form name="find_form" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$oFilter->Begin();
?>
<tr>
	<td><?php echo GetMessage('STAT_F_PERIOD') . ' (' . FORMAT_DATE . '):'?></td>
	<td><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'find_form', 'Y')?></td>
</tr>
<tr valign="top">
	<td><?php echo GetMessage('STAT_F_EVENTS')?><br><IMG SRC="/bitrix/images/statistic/mouse.gif" WIDTH="44" HEIGHT="21" BORDER=0 ALT=""></td>
	<td><?php
	echo SelectBoxMFromArray('find_events[]', ['REFERENCE' => $find_events_names, 'REFERENCE_ID' => $find_events], false, '', false, '11', 'id="find_events[]"');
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
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="set_filter" value="<?=GetMessage('STAT_F_FIND')?>" title="<?=GetMessage('STAT_F_FIND_TITLE')?>" onClick="<?php echo htmlspecialcharsbx("jsSelectUtils.selectAllOptions('find_events[]');" . $oFilter->id . ".OnSet('" . CUtil::JSEscape($sTableID) . "', '" . CUtil::JSEscape($APPLICATION->GetCurPage() . '?lang=' . LANG . '&') . "'); return false;")?>"></span>
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="del_filter" value="<?=GetMessage('STAT_F_CLEAR')?>" title="<?=GetMessage('STAT_F_CLEAR_TITLE')?>" onClick="<?php echo htmlspecialcharsbx("jsSelectUtils.selectAllOptions('find_events[]');jsSelectUtils.deleteSelectedOptions('find_events[]');" . $oFilter->id . ".OnClear('" . CUtil::JSEscape($sTableID) . "', '" . CUtil::JSEscape($APPLICATION->GetCurPage() . '?lang=' . LANG . '&') . "'); return false;")?>"></span>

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
