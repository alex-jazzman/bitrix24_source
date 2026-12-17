<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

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
$statDB = CDatabase::GetModuleConnection('statistic');
define('HELP_FILE', 'adv_list.php');

/***************************************************************************
				GET | POST handlers
****************************************************************************/
$ADV_ID = intval($request->get('ADV_ID'));
$context = $request->get('context');
$DATE1 = $request->get('DATE1');
$DATE2 = $request->get('DATE2');

$arrEVENTS = [];
$rs = CAdv::GetEventList($ADV_ID, 's_def', 'desc');
while ($ar = $rs->Fetch())
{
	$arrEVENTS[$ar['ID']] = $ar['EVENT'] . ' [' . $ar['ID'] . ']';
}
$sTableID = 't_adv_graph_list';
$oSort = new CAdminSorting($sTableID);
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

if ($DATE1 <> '')
{
	$find_date1 = $DATE1;
}
if ($DATE2 <> '')
{
	$find_date2 = $DATE2;
}

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_SELECT_EVENTS'),
	]
);

if ($lAdmin->IsDefaultFilter())
{
	$find_events = array_slice(array_keys($arrEVENTS), 0, 5);
	$find_date1_DAYS_TO_BACK = 90;
	$set_filter = 'Y';
}

$arShow = [
	'find_sessions' => 'Y',
	'find_sessions_back' => 'Y',
	'find_guests' => 'Y',
	'find_guests_back' => 'Y',
	'find_new_guests' => 'Y',
	'find_hosts' => 'Y',
	'find_hosts_back' => 'Y',
	'find_hits' => 'Y',
	'find_hits_back' => 'Y',
	'find_show_money' => 'Y',
];

if ($request->get('set_show') === 'Y')
{
	foreach ($arShow as $key => $_)
	{
		$arShow[$key] = $request->get($key) === 'Y' ? 'Y' : 'N';
	}
}

$FilterArr = [
	'find_date1',
	'find_date2',
	'find_events',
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

/** @var CAdminMessage|null $message */
$message = null;

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2'],
];

$strSql = 'SELECT ID, REFERER1, REFERER2 FROM b_stat_adv WHERE ID = ' . $ADV_ID;
$a = $statDB->Query($strSql);
if (!$ar = $a->Fetch())
{
	$message = new CAdminMessage(['MESSAGE' => GetMessage('STAT_INCORRECT_ADV_ID'), 'TYPE' => 'ERROR']);
}
else
{
	$ref1 = $ar['REFERER1'];
	$ref2 = $ar['REFERER2'];
}

$lAdmin->BeginCustomContent();

$dynamic_days = CAdv::DynamicDays($ADV_ID, $arFilter['DATE1'], $arFilter['DATE2']);
if ($dynamic_days < 2)
{
	CAdminMessage::ShowMessage(GetMessage('STAT_NOT_ENOUGH_DATA'));
}
elseif (!$message)
{
	$width = COption::GetOptionString('statistic', 'GRAPH_WEIGHT');
	$height = COption::GetOptionString('statistic', 'GRAPH_HEIGHT');
	$str = 'ADV_ID=' . $ADV_ID . '&find_date1=' . urlencode($findFilter['find_date1']) . '&find_date2=' . urlencode($findFilter['find_date2']);
	$s = '';
	if ($arShow['find_sessions'] == 'Y')
	{
		$s .= '&find_sessions=Y';
	}
	if ($arShow['find_sessions_back'] == 'Y')
	{
		$s .= '&find_sessions_back=Y';
	}
	if ($arShow['find_guests'] == 'Y')
	{
		$s .= '&find_guests=Y';
	}
	if ($arShow['find_guests_back'] == 'Y')
	{
		$s .= '&find_guests_back=Y';
	}
	if ($arShow['find_new_guests'] == 'Y')
	{
		$s .= '&find_new_guests=Y';
	}
	if ($arShow['find_hosts'] == 'Y')
	{
		$s .= '&find_hosts=Y';
	}
	if ($arShow['find_hosts_back'] == 'Y')
	{
		$s .= '&find_hosts_back=Y';
	}
	if ($arShow['find_hits'] == 'Y')
	{
		$s .= '&find_hits=Y';
	}
	if ($arShow['find_hits_back'] == 'Y')
	{
		$s .= '&find_hits_back=Y';
	}

	if ($s <> '')
	{
		$graph_1 = 'Y';
		$str .= $s;
		?>
		<?php if ($context == 'tab'):?>
		<a href="/bitrix/admin/adv_dynamic_list.php?lang=<?=LANG?>&amp;find_adv_id=<?=$ADV_ID?>&amp;set_default=Y"><?=GetMessage('STAT_ALL_DYNAMICS')?></a><br>
		<a href="/bitrix/admin/adv_graph_list.php?lang=<?=LANG?>&amp;ADV_ID=<?=$ADV_ID?>"><?=GetMessage('STAT_ALL_GRAPHICS')?></a><br>
		<?php endif;?>
		<div class="graph">
		<?=GetMessage('STAT_GRAPH_1')?>
		<table cellspacing="0" cellpadding="0" class="graph" border="0" align="center"><tr>
			<td valign="top" class="graph">
				<img class="graph" src="adv_graph_1.php?rand=<?=rand()?>&amp;<?=$str?>&amp;width=<?=$width?>&amp;height=<?=$height?>&amp;lang=<?=LANGUAGE_ID?>" width="<?=$width?>" height="<?=$height?>">
			</td>
			<td valign="center">
				<table cellpadding="3" cellspacing="1" border="0" class="legend">
					<tr>
						<td align="center"><?=GetMessage('STAT_STRAIGHT')?></td>
						<td align="center"><?=GetMessage('STAT_BACK')?><font class="star">*</td>
						<td>&nbsp;</td>
					</tr>
					<?php if ($arShow['find_hits'] == 'Y' || $arShow['find_hits_back'] == 'Y'):?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $arrColor['HITS']?>"></div>
						</td>
						<td><img src="/bitrix/admin/graph_legend.php?color=<?=$arrColor['HITS']?>&dash=Y" width="45" height="2"></td>
						<td  nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?=GetMessage('STAT_HITS')?></td>
					</tr>
					<?php endif;?>
					<?php if ($arShow['find_sessions'] == 'Y' || $arShow['find_sessions_back'] == 'Y'):?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $arrColor['SESSIONS']?>"></div>
						</td>
						<td valign="center"><img src="/bitrix/admin/graph_legend.php?color=<?=$arrColor['SESSIONS']?>&dash=Y" width="45" height="2"></td>
						<td  nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?=GetMessage('STAT_SESSIONS')?></td>
					</tr>
					<?php endif;?>
					<?php if ($arShow['find_guests'] == 'Y' || $arShow['find_guests_back'] == 'Y'):?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $arrColor['GUESTS']?>"></div>
						</td>
						<td><img src="/bitrix/admin/graph_legend.php?color=<?=$arrColor['GUESTS']?>&dash=Y" width="45" height="2"></td>
						<td nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?=GetMessage('STAT_GUESTS')?></td>
					</tr>
					<?php endif;?>
					<?php if ($arShow['find_hosts'] == 'Y' || $arShow['find_hosts_back'] == 'Y'):?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $arrColor['HOSTS']?>"></div>
						</td>
						<td><img src="/bitrix/admin/graph_legend.php?color=<?=$arrColor['HOSTS']?>&dash=Y" width="45" height="2"></td>
						<td  nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?=GetMessage('STAT_HOSTS')?></td>
					</tr>
					<?php endif;?>
					<?php if ($arShow['find_new_guests'] == 'Y'):?>
					<tr>
						<td valign="center" class="color-line">
							<div style="background-color: <?='#' . $arrColor['NEW_GUESTS']?>"></div>
						</td>
						<td></td>
						<td  nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?=GetMessage('STAT_NEW_GUESTS')?></td>
					</tr>
					<?php endif;?>
				</table>
			</td>
		</tr></table>
		</div>
		<?php
	}

	if ($find_events)
	{
		$arF['ID'] = implode(' | ', $find_events);
		$arF['DATE1_PERIOD'] = $arFilter['DATE1'];
		$arF['DATE2_PERIOD'] = $arFilter['DATE2'];
		$events = CAdv::GetEventList($ADV_ID, '', '', $arF);

		if ($er = $events->Fetch())
		{
			$graph_2 = 'Y';
			$str = 'ADV_ID=' . $ADV_ID . '&find_date1=' . urlencode($findFilter['find_date1']) . '&find_date2=' . urlencode($findFilter['find_date2']) . '&find_show_money=' . $arShow['find_show_money'];
			$s = '';
			foreach ($find_events as $eid)
			{
				$s .= '&find_events[]=' . $eid;
			}
			$str .= $s;
			?>
			<div class="graph">
			<?=GetMessage('STAT_GRAPH_2')?>
			<table cellspacing="0" cellpadding="0" class="graph" border="0" align="center"><tr>
				<td valign="top" class="graph">
					<img class="graph" src="adv_graph_2.php?rand=<?=rand()?>&amp;<?=$str?>&amp;width=<?=$width?>&amp;height=<?=$height?>&amp;lang=<?=LANG?>" width="<?=$width?>" height="<?=$height?>">
				</td>
				<td valign="center">
					<table cellpadding="3" cellspacing="1" border="0" class="legend">
						<tr>
							<td align="center"><?=GetMessage('STAT_STRAIGHT')?></td>
							<td align="center"><?=GetMessage('STAT_BACK')?>*</td>
							<td>&nbsp;</td>
						</tr>
						<?php
						reset($find_events);
						$color = '';
						$total = sizeof($find_events);
						foreach ($find_events as $eid)
						{
							$color = GetNextRGB($color, $total);
						?>
						<tr>
							<td valign="center"><img src="/bitrix/admin/graph_legend.php?color=<?=$color?>" width="45" height="2"></td>
							<td valign="center"><img src="/bitrix/admin/graph_legend.php?color=<?=$color?>&dash=Y" width="45" height="2"></td>
							<td  nowrap><img src="/bitrix/images/1.gif" width="3" height="1"><?php
							$events = CStatEventType::GetByID($eid);
							$arEvent = $events->GetNext();
							echo '[<a href="/bitrix/admin/event_type_list.php?lang=' . LANG . '">' . $arEvent['ID'] . '</a>] ' . $arEvent['EVENT'];
							?></td>
						</tr>
						<?php }?>
					</table>
				</td>
			</tr></table>
			</div>
			<?php
		}
	}
}

$lAdmin->EndCustomContent();

$aContext = [
	[
		'TEXT' => GetMessage('STAT_ADV_LIST'),
		'ICON' => 'btn_list',
		'LINK' => '/bitrix/admin/adv_list.php?lang=' . LANG,
	],
];

if (!$message)
{
	$aContext[] = [
		'TEXT' => str_replace('#ID#', $ADV_ID, GetMessage('STAT_DYNAMIC')),
		//"ICON" => "btn_list",
		'LINK' => '/bitrix/admin/adv_dynamic_list.php?lang=' . LANG . '&find_adv_id=' . $ADV_ID . '&find_date1=' . urlencode($arFilter['DATE1']) . '&find_date2=' . urlencode($arFilter['DATE2']) . '&set_filter=Y',
	];
}

if ($context <> 'tab')
{
	$lAdmin->AddAdminContextMenu($aContext);
}

$lAdmin->CheckListMode();

$strTitle = str_replace('#ID#', $ar['ID'], GetMessage('STAT_RECORDS_LIST'));
$APPLICATION->SetTitle($strTitle . ' (' . $request->get('ref1') . ' / ' . $request->get('ref2') . ')');
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';?>

<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>">
<?php $filter->Begin();?>
<tr valign="center">
	<td  width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?>
	</td>
</tr>

<tr valign="top">
	<td><?=GetMessage('STAT_F_SELECT_EVENTS')?>:</td>
	<td>
	<?php
		echo SelectBoxMFromArray('find_events[]', ['REFERENCE' => $find_events_names, 'REFERENCE_ID' => $find_events], $find_events, '', false, '10', 'style="width:300px;"');
	?>
	<script>
	function selectEventType(form, field)
	{
		jsUtils.OpenWindow('event_multiselect.php?lang=<?=LANG?>&form='+form+'&field='+field, 600, 600);
	}
	jsSelectUtils.sortSelect('find_events[]');
	jsSelectUtils.selectAllOptions('find_events[]');
	</script>
	<br>
	<input type="button" OnClick="selectEventType('find_form','find_events[]')" value="<?=GetMessage('MAIN_ADMIN_MENU_ADD')?>...">&nbsp;
	<input type="button" OnClick="jsSelectUtils.deleteSelectedOptions('find_events[]');" value="<?=GetMessage('MAIN_ADMIN_MENU_DELETE')?>">


	</td>
</tr>
<?php $filter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage() . '?ADV_ID=' . $ADV_ID, 'form' => 'form1']);$filter->End();?>
</form>

<?php
if ($message)
{
	echo $message->Show();
}
$lAdmin->DisplayList();
?>

<?php if (!$message):?>
<form method="get" action="<?=$APPLICATION->GetCurPage();?>">

<input type="hidden" name="find_date1" value="<?=htmlspecialcharsbx($findFilter['find_date1'])?>">
<input type="hidden" name="find_date2" value="<?=htmlspecialcharsbx($findFilter['find_date2'])?>">
<input type="hidden" name="ADV_ID" value="<?=$ADV_ID?>">
<input type="hidden" name="set_show" value="Y">
<?php foreach ($find_events as $val):?>
<input type="hidden" name="find_events[]" value="<?=htmlspecialcharsbx($val)?>">
<?php endforeach?>
<div class="graph">
<table class="graph"><tr><td>
<table cellpadding="3" cellspacing="1" border="0" class="legend">
	<tr>
		<td><?php echo GetMessage('STAT_SHOW')?></td>
		<td align="center"><?php echo GetMessage('STAT_STRAIGHT')?></td>
		<td align="center"><?php echo GetMessage('STAT_BACK')?>*</td>
	</tr>
	<tr>
		<td nowrap><?=GetMessage('STAT_HITS')?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_hits', 'Y', $arShow['find_hits'], false); ?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_hits_back', 'Y', $arShow['find_hits_back'], false); ?></td>
	</tr>
	<tr>
		<td nowrap><?=GetMessage('STAT_SESSIONS')?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_sessions', 'Y', $arShow['find_sessions'], false); ?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_sessions_back', 'Y', $arShow['find_sessions_back'], false); ?></td>
	</tr>
	<tr>
		<td nowrap><?=GetMessage('STAT_GUESTS')?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_guests', 'Y', $arShow['find_guests'], false); ?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_guests_back', 'Y', $arShow['find_guests_back'], false); ?></td>
	</tr>
	<tr>
		<td nowrap><?=GetMessage('STAT_HOSTS')?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_hosts', 'Y', $arShow['find_hosts'], false); ?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_hosts_back', 'Y', $arShow['find_hosts_back'], false); ?></td>
	</tr>
	<tr>
		<td nowrap><?=GetMessage('STAT_NEW_GUESTS')?></td>
		<td align="center"><?php echo InputType('checkbox', 'find_new_guests', 'Y', $arShow['find_new_guests'], false); ?></td>
		<td></td>
	</tr>
	<tr>
		<td colspan="3"><input type="submit" value="<?=GetMessage('STAT_F_SET_PERIOD');?>"></td>
	</tr>
</table>
</td></tr></table>
</div>
</form>
<?php endif?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
