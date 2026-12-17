<?php

use Bitrix\Main\Web\Uri;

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

function hrefHtml()
{
	$result = '';
	$params = [];
	$key = '';
	$argNum = func_num_args();
	for ($i = 0; $i < $argNum; $i++)
	{
		if ($i == 0)
		{
			$result = func_get_arg($i);
		}
		elseif ($i % 2)
		{
			$key = func_get_arg($i);
		}
		else
		{
			$params[$key] = func_get_arg($i);
		}
	}
	$result = (string)(new Uri($result))->addParams($params);
	return htmlspecialcharsbx($result);
}

$ref = $ref_id = [];
$rs = CSite::GetList();
while ($ar = $rs->Fetch())
{
	$ref[] = '[' . $ar['ID'] . '] ' . $ar['NAME'];
	$ref_id[] = $ar['ID'];
}
$arSiteDropdown = ['reference' => $ref, 'reference_id' => $ref_id];

$sTableID = 't_stat_list';
$sFilterID = $sTableID . '_filter_id';
$oSort = new CAdminSorting($sTableID);
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$FilterArr = [
	'find_date1',
	'find_date2',
	'find_site_id'
];

$findFilter = $lAdmin->InitFilter($FilterArr);

$strError = '';
AdminListCheckDate($strError, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'SITE_ID' => $findFilter['find_site_id'],
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2']
];

if ($findFilter['find_site_id'] <> '' && $findFilter['find_site_id'] != 'NOT_REF')
{
	$site_filter = 'Y';
}
else
{
	$site_filter = 'N';
}

if ($arFilter['DATE1'] <> '' || $arFilter['DATE2'] <> '')
{
	$is_filtered = true;
}
else
{
	$is_filtered = false;
}

$now_date = GetTime(time());
$yesterday_date = GetTime(time() - 86400);
$bef_yesterday_date = GetTime(time() - 172800);

$sTableID_tab1 = 't_stat_list_tab1';
$oSort_tab1 = new CAdminSorting($sTableID_tab1);
$lAdmin_tab1 = new CAdminList($sTableID_tab1, $oSort_tab1);
$lAdmin_tab1->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($_REQUEST['table_id'] == '' || $_REQUEST['table_id'] == $sTableID_tab1):
	$arComm = CTraffic::GetCommonValues($arFilter);
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">
<tr class="heading">
	<td width="30%">&nbsp;</td>
	<td><?php echo GetMessage('STAT_TODAY')?><br><?php echo $now_date?></td>
	<td><?php echo GetMessage('STAT_YESTERDAY')?><br><?php echo $yesterday_date?></td>
	<td><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?><br><?php echo $bef_yesterday_date?></td>
	<?php if ($is_filtered):?>
		<td><?php echo GetMessage('STAT_PERIOD')?><br><?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
	<?php endif;?>
	<td><?php echo GetMessage('STAT_TOTAL_1')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_HITS')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('hit_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TODAY_HITS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('hit_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_HITS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('hit_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_HITS'])?></a></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><a href="<?php echo hrefHtml('hit_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($arComm['PERIOD_HITS'])?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('hit_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TOTAL_HITS'])?></a></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_HOSTS')?></td>
	<td class="bx-digit-cell"><?php echo htmlspecialcharsEx($arComm['TODAY_HOSTS'])?></td>
	<td class="bx-digit-cell"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_HOSTS'])?></td>
	<td class="bx-digit-cell"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_HOSTS'])?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">&nbsp;</td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo htmlspecialcharsEx($arComm['TOTAL_HOSTS'])?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_SESSIONS')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TODAY_SESSIONS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_SESSIONS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_SESSIONS'])?></a></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><a href="<?php echo hrefHtml('session_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($arComm['PERIOD_SESSIONS'])?></a></td>
	<?php endif;?>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TOTAL_SESSIONS'])?></a></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_C_EVENTS')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TODAY_EVENTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_EVENTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_EVENTS'])?></a></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><a href="<?php echo hrefHtml('event_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($arComm['PERIOD_EVENTS'])?></a></td>
	<?php endif;?>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TOTAL_EVENTS'])?></a></td>
</tr>
<?php if ($site_filter != 'Y'):?>
<tr class="heading">
	<td colspan="<?php echo ($is_filtered ? '6' : '5')?>"><?php echo GetMessage('STAT_GUESTS')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_last_date1', $now_date,
		'find_last_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TODAY_GUESTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_period_date1', $yesterday_date,
		'find_period_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_GUESTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_period_date1', $bef_yesterday_date,
		'find_period_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_GUESTS'])?></a></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">&nbsp;</td>
	<?php endif;?>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TOTAL_GUESTS'])?></a></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_NEW')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_period_date1', $now_date,
		'find_period_date2', $now_date,
		'find_sess2', '1',
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['TODAY_NEW_GUESTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_period_date1', $yesterday_date,
		'find_period_date2', $yesterday_date,
		'find_sess2', '1',
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['YESTERDAY_NEW_GUESTS'])?></a></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
		'lang', LANGUAGE_ID,
		'find_period_date1', $bef_yesterday_date,
		'find_period_date2', $bef_yesterday_date,
		'find_sess2', '1',
		'set_filter', 'Y'
	)?>"><?php echo htmlspecialcharsEx($arComm['B_YESTERDAY_NEW_GUESTS'])?></a></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><a href="<?php echo hrefHtml('guest_list.php',
			'lang', LANGUAGE_ID,
			'find_period_date1', $findFilter['find_date1'],
			'find_period_date2', $findFilter['find_date2'],
			'find_sess2', '1',
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($arComm['PERIOD_NEW_GUESTS'])?></a></td>
	<?php endif;?>
	<td class="bx-digit-cell">&nbsp;</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_ONLINE')?></td>
	<td class="bx-digit-cell"><a href="<?php echo hrefHtml('users_online.php',
		'lang', LANGUAGE_ID
	)?>"><?php echo $arComm['ONLINE_GUESTS']?></a></td>
	<td>&nbsp;</td>
	<td>&nbsp;</td>
	<?php if ($is_filtered):?>
		<td>&nbsp;</td>
	<?php endif;?>
	<td>&nbsp;</td>
</tr>
<?php endif;?>
</table>
<?php endif;
$lAdmin_tab1->EndCustomContent();
if ($_REQUEST['table_id'] == '' || $_REQUEST['table_id'] == $sTableID_tab1)
{
	$lAdmin_tab1->CheckListMode();
}

$sTableID_tab2 = 't_stat_list_tab2';
$oSort_tab2 = new CAdminSorting($sTableID_tab2);
$lAdmin_tab2 = new CAdminList($sTableID_tab2, $oSort_tab2);
$lAdmin_tab2->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($site_filter == 'Y' && $_REQUEST['table_id'] == $sTableID_tab2):
	CAdminMessage::ShowMessage(GetMessage('STAT_NO_DATA'));
elseif ($_REQUEST['table_id'] == $sTableID_tab2):
	$arADVF['DATE1_PERIOD'] = $arFilter['DATE1'];
	$arADVF['DATE2_PERIOD'] = $arFilter['DATE2'];
	$adv = CAdv::GetList('', '', $arADVF, $is_filtered);
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">
<tr class="heading" valign="top">
	<td><?php echo GetMessage('STAT_ADV_NAME')?></td>
	<td><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'find_adv_back', 'N',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TODAY')?></a><br><?php echo $now_date?></td>
	<td><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'find_adv_back', 'N',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_YESTERDAY')?></a><br><?php echo $yesterday_date?></td>
	<td><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_adv_back', 'N',
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?></a><br><?php echo $bef_yesterday_date?></td>
	<?php if ($is_filtered):?>
		<td><a href="<?php echo hrefHtml('session_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'find_adv_back', 'N',
			'set_filter', 'Y'
		)?>"><?php echo GetMessage('STAT_PERIOD')?></a><br><?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
	<?php endif;?>
	<td><a href="<?php echo hrefHtml('session_list.php',
		'lang', LANGUAGE_ID,
		'find_adv_back', 'N',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TOTAL_1')?></a></td>
</tr>
<?php
$i = 0;
$total_SESSIONS_TODAY = 0;
$total_SESSIONS_YESTERDAY = 0;
$total_SESSIONS_BEF_YESTERDAY = 0;
$total_SESSIONS_PERIOD = 0;
$total_SESSIONS = 0;
while ($ar = $adv->Fetch())
{
	$i++;
	$total_SESSIONS_TODAY += $ar['SESSIONS_TODAY'];
	$total_SESSIONS_YESTERDAY += $ar['SESSIONS_YESTERDAY'];
	$total_SESSIONS_BEF_YESTERDAY += $ar['SESSIONS_BEF_YESTERDAY'];
	$total_SESSIONS_PERIOD += $ar['SESSIONS_PERIOD'];
	$total_SESSIONS += $ar['SESSIONS'];
	if ($i <= COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE'))
	{
	?>
	<tr valign="top">
		<td>[<a href="<?php echo hrefHtml('adv_list.php',
			'lang', LANGUAGE_ID,
			'find_id', $ar['ID'],
			'find_id_exact_match', 'Y',
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($ar['ID'])?></a>]&nbsp;<?php echo htmlspecialcharsEx($ar['REFERER1'])?>&nbsp;/&nbsp;<?php echo htmlspecialcharsEx($ar['REFERER2'])?></td>
		<td class="bx-digit-cell">
			<?php if ($ar['SESSIONS_TODAY'] > 0):?>
				<a href="<?php echo hrefHtml('session_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $now_date,
					'find_date2', $now_date,
					'find_adv_id', $ar['ID'],
					'find_adv_id_exact_match', 'Y',
					'find_adv_back', 'N',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['SESSIONS_TODAY'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['SESSIONS_YESTERDAY'] > 0):?>
				<a href="<?php echo hrefHtml('session_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $yesterday_date,
					'find_date2', $yesterday_date,
					'find_adv_id', $ar['ID'],
					'find_adv_id_exact_match', 'Y',
					'find_adv_back', 'N',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['SESSIONS_YESTERDAY'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['SESSIONS_BEF_YESTERDAY'] > 0):?>
				<a href="<?php echo hrefHtml('session_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $bef_yesterday_date,
					'find_date2', $bef_yesterday_date,
					'find_adv_id', $ar['ID'],
					'find_adv_id_exact_match', 'Y',
					'find_adv_back', 'N',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['SESSIONS_BEF_YESTERDAY'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<?php if ($is_filtered):?>
			<td class="bx-digit-cell">
				<?php if ($ar['SESSIONS_PERIOD'] > 0):?>
					<a href="<?php echo hrefHtml('session_list.php',
						'lang', LANGUAGE_ID,
						'find_date1', $findFilter['find_date1'],
						'find_date2', $findFilter['find_date2'],
						'find_adv_id', $ar['ID'],
						'find_adv_id_exact_match', 'Y',
						'find_adv_back', 'N',
						'set_filter', 'Y'
					)?>"><?php echo htmlspecialcharsEx($ar['SESSIONS_PERIOD'])?></a>
				<?php else:?>
					&nbsp;
				<?php endif;?>
			</td>
		<?php endif;?>
		<td class="bx-digit-cell">
			<?php if ($ar['SESSIONS'] > 0):?>
				<a href="<?php echo hrefHtml('session_list.php',
					'lang', LANGUAGE_ID,
					'find_adv_id', $ar['ID'],
					'find_adv_id_exact_match', 'Y',
					'find_adv_back', 'N',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['SESSIONS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<?php
	}
}
?>
<tr>
	<td class="bx-digit-cell"><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><?php echo ($total_SESSIONS_TODAY > 0 ? $total_SESSIONS_TODAY : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_SESSIONS_YESTERDAY > 0 ? $total_SESSIONS_YESTERDAY : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_SESSIONS_BEF_YESTERDAY > 0 ? $total_SESSIONS_BEF_YESTERDAY : '&nbsp;')?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><?php echo ($total_SESSIONS_PERIOD > 0 ? $total_SESSIONS_PERIOD : '&nbsp;')?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo ($total_SESSIONS > 0 ? $total_SESSIONS : '&nbsp;')?></td>
</tr>
</table>
<?php
endif;
$lAdmin_tab2->EndCustomContent();
if ($_REQUEST['table_id'] == $sTableID_tab2)
{
	$lAdmin_tab2->CheckListMode();
}

$sTableID_tab3 = 't_stat_list_tab3';
$oSort_tab3 = new CAdminSorting($sTableID_tab3);
$lAdmin_tab3 = new CAdminList($sTableID_tab3, $oSort_tab3);
$lAdmin_tab3->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($site_filter == 'Y' && $_REQUEST['table_id'] == $sTableID_tab3):
	CAdminMessage::ShowMessage(GetMessage('STAT_NO_DATA'));
elseif ($_REQUEST['table_id'] == $sTableID_tab3):
	$arEVENTF['DATE1_PERIOD'] = $arFilter['DATE1'];
	$arEVENTF['DATE2_PERIOD'] = $arFilter['DATE2'];
	$e_by = $request->get('e_by') ?: 's_stat';
	$e_order = $request->get('e_order') ?: 'desc';
	$events = CStatEventType::GetList($e_by, $e_order, $arEVENTF, $is_filtered);
	if ($e_by == 's_stat')
	{
		$e_by = 's_today_counter';
	}
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">
<tr class="heading" valign="top">
	<td><?php echo GetMessage('STAT_EVENT')?></td>
	<td><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TODAY')?></a><br><?php echo $now_date?></td>
	<td><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_YESTERDAY')?></a><br><?php echo $yesterday_date?></td>
	<td><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?></a><br><?php echo $bef_yesterday_date?></td>
<?php if ($is_filtered):?>
	<td><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $findFilter['find_date1'],
		'find_date2', $findFilter['find_date2'],
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_PERIOD')?></a><br><?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
<?php endif;?>
	<td><a href="<?php echo hrefHtml('event_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TOTAL_1')?></a></td>
</tr>
<?php
$i = 0;
$total_TODAY_COUNTER = 0;
$total_YESTERDAY_COUNTER = 0;
$total_B_YESTERDAY_COUNTER = 0;
$total_TOTAL_COUNTER = 0;
$total_PERIOD_COUNTER = 0;
while ($ar = $events->Fetch())
{
	$i++;
	$total_TODAY_COUNTER += $ar['TODAY_COUNTER'];
	$total_YESTERDAY_COUNTER += $ar['YESTERDAY_COUNTER'];
	$total_B_YESTERDAY_COUNTER += $ar['B_YESTERDAY_COUNTER'];
	$total_TOTAL_COUNTER += $ar['TOTAL_COUNTER'];
	$total_PERIOD_COUNTER += $ar['PERIOD_COUNTER'];
	if ($i <= COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE'))
	{
	?>
	<tr>
		<td>
			<?php $dynamic_days = CStatEventType::DynamicDays($ar['ID']);
			if ($dynamic_days >= 2 && function_exists('ImageCreate')):?>
				<a href="<?php echo hrefHtml('event_graph_list.php',
					'lang', LANGUAGE_ID,
					'find_events', [$ar['ID']],
					'set_filter', 'Y'
				)?>" title="<?php echo GetMessage('STAT_EVENT_GRAPH')?>"><?php echo htmlspecialcharsEx($ar['EVENT'])?></a>
			<?php else:
				echo htmlspecialcharsEx($ar['EVENT']);
			endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['TODAY_COUNTER'] > 0):?>
				<a href="<?php echo hrefHtml('event_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $now_date,
					'find_date2', $now_date,
					'find_event_id', $ar['ID'],
					'find_event_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TODAY_COUNTER'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['YESTERDAY_COUNTER'] > 0):?>
				<a href="<?php echo hrefHtml('event_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $yesterday_date,
					'find_date2', $yesterday_date,
					'find_event_id', $ar['ID'],
					'find_event_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['YESTERDAY_COUNTER'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['B_YESTERDAY_COUNTER'] > 0):?>
				<a href="<?php echo hrefHtml('event_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $bef_yesterday_date,
					'find_date2', $bef_yesterday_date,
					'find_event_id', $ar['ID'],
					'find_event_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['B_YESTERDAY_COUNTER'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">
			<?php if ($ar['PERIOD_COUNTER'] > 0):?>
				<a href="<?php echo hrefHtml('event_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $findFilter['find_date1'],
					'find_date2', $findFilter['find_date2'],
					'find_event_id', $ar['ID'],
					'find_event_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['PERIOD_COUNTER'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php endif;?>
		<td class="bx-digit-cell">
			<?php if ($ar['TOTAL_COUNTER'] > 0):?>
				<a href="<?php echo hrefHtml('event_list.php',
					'lang', LANGUAGE_ID,
					'find_event_id', $ar['ID'],
					'find_event_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TOTAL_COUNTER'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<?php
	}
}
?>
<tr>
	<td class="bx-digit-cell"><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><?php echo ($total_TODAY_COUNTER > 0 ? $total_TODAY_COUNTER : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_YESTERDAY_COUNTER > 0 ? $total_YESTERDAY_COUNTER : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_B_YESTERDAY_COUNTER > 0 ? $total_B_YESTERDAY_COUNTER : '&nbsp;')?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><?php echo ($total_PERIOD_COUNTER > 0 ? $total_PERIOD_COUNTER : '&nbsp;')?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo ($total_TOTAL_COUNTER > 0 ? $total_TOTAL_COUNTER : '&nbsp;')?></td>
</tr>
</table>
<?php
endif;
$lAdmin_tab3->EndCustomContent();
if ($_REQUEST['table_id'] == $sTableID_tab3)
{
	$lAdmin_tab3->CheckListMode();
}

$sTableID_tab4 = 't_stat_list_tab4';
$oSort_tab4 = new CAdminSorting($sTableID_tab4);
$lAdmin_tab4 = new CAdminList($sTableID_tab4, $oSort_tab4);
$lAdmin_tab4->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($_REQUEST['table_id'] == $sTableID_tab4):
	$referers = CTraffic::GetRefererList('', '', $arFilter, $is_filtered, false);
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">

<tr class="heading" valign="top">
	<td><?php echo GetMessage('STAT_SERVER')?></td>
	<td><a href="<?php echo hrefHtml('referer_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'group_by', 'none',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TODAY')?></a><br><?php echo $now_date?></td>
	<td><a href="<?php echo hrefHtml('referer_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'group_by', 'none',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_YESTERDAY')?></a><br><?php echo $yesterday_date?></td>
	<td><a href="<?php echo hrefHtml('referer_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'group_by', 'none',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?></a><br><?php echo $bef_yesterday_date?></td>
<?php if ($is_filtered):?>
	<td><a href="<?php echo hrefHtml('referer_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $findFilter['find_date1'],
		'find_date2', $findFilter['find_date2'],
		'group_by', 'none',
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_PERIOD')?></a><br> <?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
<?php endif;?>
	<td><a href="<?php echo hrefHtml('referer_list.php',
		'lang', LANGUAGE_ID,
		'group_by', 'none',
		'del_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TOTAL_1')?></a></td>
</tr>
<?php
$i = 0;
$total_TODAY_REFERERS = 0;
$total_YESTERDAY_REFERERS = 0;
$total_B_YESTERDAY_REFERERS = 0;
$total_TOTAL_REFERERS = 0;
$total_PERIOD_REFERERS = 0;
while ($ar = $referers->Fetch())
{
	$i++;
	$total_TODAY_REFERERS += $ar['TODAY_REFERERS'];
	$total_YESTERDAY_REFERERS += $ar['YESTERDAY_REFERERS'];
	$total_B_YESTERDAY_REFERERS += $ar['B_YESTERDAY_REFERERS'];
	$total_TOTAL_REFERERS += $ar['TOTAL_REFERERS'];
	$total_PERIOD_REFERERS += $ar['PERIOD_REFERERS'];
	if ($i <= COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE'))
	{
	?>
	<tr>
		<td><a href="<?php echo hrefHtml('referer_list.php',
			'lang', LANGUAGE_ID,
			'find_from_domain', '"' . $ar['SITE_NAME'] . '"',
			'set_filter', 'Y'
		)?>"><?php echo htmlspecialcharsEx($ar['SITE_NAME'])?></a></td>
		<td class="bx-digit-cell">
			<?php if ($ar['TODAY_REFERERS'] > 0):?>
				<a href="<?php echo hrefHtml('referer_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $now_date,
					'find_date2', $now_date,
					'find_from', '"' . $ar['SITE_NAME'] . '"',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TODAY_REFERERS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['YESTERDAY_REFERERS'] > 0):?>
				<a href="<?php echo hrefHtml('referer_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $yesterday_date,
					'find_date2', $yesterday_date,
					'find_from', '"' . $ar['SITE_NAME'] . '"',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['YESTERDAY_REFERERS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['B_YESTERDAY_REFERERS'] > 0):?>
				<a href="<?php echo hrefHtml('referer_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $bef_yesterday_date,
					'find_date2', $bef_yesterday_date,
					'find_from', '"' . $ar['SITE_NAME'] . '"',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['B_YESTERDAY_REFERERS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">
			<?php if ($ar['PERIOD_REFERERS'] > 0):?>
				<a href="<?php echo hrefHtml('referer_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $findFilter['find_date1'],
					'find_date2', $findFilter['find_date2'],
					'find_from', '"' . $ar['SITE_NAME'] . '"',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['PERIOD_REFERERS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php endif;?>
		<td class="bx-digit-cell">
			<?php if ($ar['TOTAL_REFERERS'] > 0):?>
				<a href="<?php echo hrefHtml('referer_list.php',
					'lang', LANGUAGE_ID,
					'find_from', '"' . $ar['SITE_NAME'] . '"',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TOTAL_REFERERS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<?php
	}
}
?>
<tr>
	<td class="bx-digit-cell"><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><?php echo ($total_TODAY_REFERERS > 0 ? $total_TODAY_REFERERS : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_YESTERDAY_REFERERS > 0 ? $total_YESTERDAY_REFERERS : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_B_YESTERDAY_REFERERS > 0 ? $total_B_YESTERDAY_REFERERS : '&nbsp;')?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><?php echo ($total_PERIOD_REFERERS > 0 ? $total_PERIOD_REFERERS : '&nbsp;')?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo ($total_TOTAL_REFERERS > 0 ? $total_TOTAL_REFERERS : '&nbsp;')?></td>
</tr>
</table>
<?php
endif;
$lAdmin_tab4->EndCustomContent();
if ($_REQUEST['table_id'] == $sTableID_tab4)
{
	$lAdmin_tab4->CheckListMode();
}

$sTableID_tab5 = 't_stat_list_tab5';
$oSort_tab5 = new CAdminSorting($sTableID_tab5);
$lAdmin_tab5 = new CAdminList($sTableID_tab5, $oSort_tab5);
$lAdmin_tab5->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($_REQUEST['table_id'] == $sTableID_tab5):
	$phrases = CTraffic::GetPhraseList($request->get('s_by'), $request->get('s_order'), $arFilter, $is_filtered, false);
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">
<tr class="heading" valign="top">
	<td><?php echo GetMessage('STAT_PHRASE')?></td>
	<td><a href="<?php echo hrefHtml('phrase_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y',
		'group_by', 'none',
		'menu_item_id', '1'
	)?>"><?php echo GetMessage('STAT_TODAY')?></a><br><?php echo $now_date?></td>
	<td><a href="<?php echo hrefHtml('phrase_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y',
		'group_by', 'none',
		'menu_item_id', '1'
	)?>"><?php echo GetMessage('STAT_YESTERDAY')?></a><br><?php echo $yesterday_date?></td>
	<td><a href="<?php echo hrefHtml('phrase_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y',
		'group_by', 'none',
		'menu_item_id', '1'
	)?>"><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?></a><br><?php echo $bef_yesterday_date?></td>
	<?php if ($is_filtered):?>
		<td><a href="<?php echo hrefHtml('phrase_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'set_filter', 'Y',
			'group_by', 'none',
			'menu_item_id', '1'
		)?>"><?php echo GetMessage('STAT_PERIOD')?></a><br> <?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
	<?php endif;?>
	<td><a href="<?php echo hrefHtml('phrase_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y',
		'group_by', 'none',
		'menu_item_id', '1'
	)?>"><?php echo GetMessage('STAT_TOTAL_1')?></a></td>
</tr>
<?php
$i = 0;
$total_TODAY_PHRASES = 0;
$total_YESTERDAY_PHRASES = 0;
$total_B_YESTERDAY_PHRASES = 0;
$total_TOTAL_PHRASES = 0;
$total_PERIOD_PHRASES = 0;
while ($ar = $phrases->Fetch())
{
	$i++;
	$total_TODAY_PHRASES += $ar['TODAY_PHRASES'];
	$total_YESTERDAY_PHRASES += $ar['YESTERDAY_PHRASES'];
	$total_B_YESTERDAY_PHRASES += $ar['B_YESTERDAY_PHRASES'];
	$total_TOTAL_PHRASES += $ar['TOTAL_PHRASES'];
	$total_PERIOD_PHRASES += $ar['PERIOD_PHRASES'];
	if ($i <= COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE'))
	{
	?>
	<tr>
		<td><a href="<?php echo hrefHtml('phrase_list.php',
			'lang', LANGUAGE_ID,
			'find_phrase', '"' . $ar['PHRASE'] . '"',
			'set_filter', 'Y',
			'group_by', 'none',
			'menu_item_id', '1',
			'find_phrase_exact_match', 'Y'
		)?>"><?php echo htmlspecialcharsEx(TruncateText($ar['PHRASE'], 50))?></a>&nbsp;</td>
		<td class="bx-digit-cell">
			<?php if ($ar['TODAY_PHRASES'] > 0):?>
				<a href="<?php echo hrefHtml('phrase_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $now_date,
					'find_date2', $now_date,
					'find_phrase', '"' . $ar['PHRASE'] . '"',
					'set_filter', 'Y',
					'group_by', 'none',
					'menu_item_id', '1',
					'find_phrase_exact_match', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TODAY_PHRASES'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['YESTERDAY_PHRASES'] > 0):?>
				<a href="<?php echo hrefHtml('phrase_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $yesterday_date,
					'find_date2', $yesterday_date,
					'find_phrase', '"' . $ar['PHRASE'] . '"',
					'set_filter', 'Y',
					'group_by', 'none',
					'menu_item_id', '1',
					'find_phrase_exact_match', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['YESTERDAY_PHRASES'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['B_YESTERDAY_PHRASES'] > 0):?>
				<a href="<?php echo hrefHtml('phrase_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $bef_yesterday_date,
					'find_date2', $bef_yesterday_date,
					'find_phrase', '"' . $ar['PHRASE'] . '"',
					'set_filter', 'Y',
					'group_by', 'none',
					'menu_item_id', '1',
					'find_phrase_exact_match', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['B_YESTERDAY_PHRASES'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">
			<?php if ($ar['PERIOD_PHRASES'] > 0):?>
				<a href="<?php echo hrefHtml('phrase_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $findFilter['find_date1'],
					'find_date2', $findFilter['find_date2'],
					'find_phrase', '"' . $ar['PHRASE'] . '"',
					'set_filter', 'Y',
					'group_by', 'none',
					'menu_item_id', '1',
					'find_phrase_exact_match', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['PERIOD_PHRASES'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php endif;?>
		<td class="bx-digit-cell">
			<?php if ($ar['TOTAL_PHRASES'] > 0):?>
				<a href="<?php echo hrefHtml('phrase_list.php',
					'lang', LANGUAGE_ID,
					'find_phrase', '"' . $ar['PHRASE'] . '"',
					'set_filter', 'Y',
					'group_by', 'none',
					'menu_item_id', '1',
					'find_phrase_exact_match', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TOTAL_PHRASES'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<?php
	}
}
?>
<tr>
	<td class="bx-digit-cell"><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><?php echo ($total_TODAY_PHRASES > 0 ? $total_TODAY_PHRASES : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_YESTERDAY_PHRASES > 0 ? $total_YESTERDAY_PHRASES : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_B_YESTERDAY_PHRASES > 0 ? $total_B_YESTERDAY_PHRASES : '&nbsp;')?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><?php echo ($total_PERIOD_PHRASES > 0 ? $total_PERIOD_PHRASES : '&nbsp;')?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo ($total_TOTAL_PHRASES > 0 ? $total_TOTAL_PHRASES : '&nbsp;')?></td>
</tr>
</table>
<?php
endif;
$lAdmin_tab5->EndCustomContent();
if ($_REQUEST['table_id'] == $sTableID_tab5)
{
	$lAdmin_tab5->CheckListMode();
}

$sTableID_tab6 = 't_stat_list_tab6';
$oSort_tab6 = new CAdminSorting($sTableID_tab6);
$lAdmin_tab6 = new CAdminList($sTableID_tab6, $oSort_tab6);
$lAdmin_tab6->BeginCustomContent();
if ($strError <> ''):
	CAdminMessage::ShowMessage($strError);
elseif ($site_filter == 'Y' && $_REQUEST['table_id'] == $sTableID_tab6):
	CAdminMessage::ShowMessage(GetMessage('STAT_NO_DATA'));
elseif ($_REQUEST['table_id'] == $sTableID_tab6):
	$arSEARCHERF['DATE1_PERIOD'] = $arFilter['DATE1'];
	$arSEARCHERF['DATE2_PERIOD'] = $arFilter['DATE2'];
	$f_by = $request->get('f_by') ?: 's_stat';
	$f_order = $request->get('f_order') ?: 'desc';
	$searchers = CSearcher::GetList($f_by, $f_order, $arSEARCHERF, $is_filtered);
	if ($f_by == 's_stat')
	{
		$f_by = 's_today_hits';
	}
?>
<table border="0" cellspacing="0" cellpadding="0" width="100%" class="list-table">
<tr class="heading" valign="top">
	<td><?php echo GetMessage('STAT_SEARCHER')?></td>
	<td><a href="<?php echo hrefHtml('hit_searcher_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $now_date,
		'find_date2', $now_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TODAY')?></a><br><?php echo $now_date?></td>
	<td><a href="<?php echo hrefHtml('hit_searcher_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $yesterday_date,
		'find_date2', $yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_YESTERDAY')?></a><br><?php echo $yesterday_date?></td>

	<td><a href="<?php echo hrefHtml('hit_searcher_list.php',
		'lang', LANGUAGE_ID,
		'find_date1', $bef_yesterday_date,
		'find_date2', $bef_yesterday_date,
		'set_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_BEFORE_YESTERDAY')?></a><br><?php echo $bef_yesterday_date?></td>
	<?php if ($is_filtered):?>
		<td><a href="<?php echo hrefHtml('hit_searcher_list.php',
			'lang', LANGUAGE_ID,
			'find_date1', $findFilter['find_date1'],
			'find_date2', $findFilter['find_date2'],
			'set_filter', 'Y'
		)?>"><?php echo GetMessage('STAT_PERIOD')?></a><br> <?php echo htmlspecialcharsEx($arFilter['DATE1'])?>&nbsp;- <?php echo htmlspecialcharsEx($arFilter['DATE2'])?></td>
	<?php endif;?>
	<td><a href="<?php echo hrefHtml('hit_searcher_list.php',
		'lang', LANGUAGE_ID,
		'del_filter', 'Y'
	)?>"><?php echo GetMessage('STAT_TOTAL_1')?></a></td>
</tr>
<?php
$i = 0;
$total_TODAY_HITS = 0;
$total_YESTERDAY_HITS = 0;
$total_B_YESTERDAY_HITS = 0;
$total_TOTAL_HITS = 0;
$total_PERIOD_HITS = 0;
while ($ar = $searchers->Fetch())
{
	$i++;
	$total_TODAY_HITS += $ar['TODAY_HITS'];
	$total_YESTERDAY_HITS += $ar['YESTERDAY_HITS'];
	$total_B_YESTERDAY_HITS += $ar['B_YESTERDAY_HITS'];
	$total_TOTAL_HITS += $ar['TOTAL_HITS'];
	$total_PERIOD_HITS += $ar['PERIOD_HITS'];
	if ($i <= COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE'))
	{
	?>
	<tr>
		<td>
			<?php $dynamic_days = CSearcher::DynamicDays($ar['ID']);
			if ($dynamic_days >= 2 && function_exists('ImageCreate')):?>
				<a href="<?php echo hrefHtml('searcher_graph_list.php',
					'lang', LANGUAGE_ID,
					'find_searchers', [$ar['ID']],
					'set_filter', 'Y'
				)?>" title="<?php echo GetMessage('STAT_SEARCHER_GRAPH')?>"><?php echo htmlspecialcharsEx($ar['NAME'])?></a>
			<?php else:?>
				<?php echo htmlspecialcharsEx($ar['NAME'])?>
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['TODAY_HITS'] > 0):?>
				<a href="<?php echo hrefHtml('hit_searcher_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $now_date,
					'find_date2', $now_date,
					'find_searcher_id', $ar['ID'],
					'find_searcher_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TODAY_HITS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['YESTERDAY_HITS'] > 0):?>
				<a href="<?php echo hrefHtml('hit_searcher_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $yesterday_date,
					'find_date2', $yesterday_date,
					'find_searcher_id', $ar['ID'],
					'find_searcher_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['YESTERDAY_HITS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
		<td class="bx-digit-cell">
			<?php if ($ar['B_YESTERDAY_HITS'] > 0):?>
				<a href="<?php echo hrefHtml('hit_searcher_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $bef_yesterday_date,
					'find_date2', $bef_yesterday_date,
					'find_searcher_id', $ar['ID'],
					'find_searcher_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['B_YESTERDAY_HITS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell">
			<?php if ($ar['PERIOD_HITS'] > 0):?>
				<a href="<?php echo hrefHtml('hit_searcher_list.php',
					'lang', LANGUAGE_ID,
					'find_date1', $findFilter['find_date1'],
					'find_date2', $findFilter['find_date2'],
					'find_searcher_id', $ar['ID'],
					'find_searcher_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['PERIOD_HITS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	<?php endif;?>
		<td class="bx-digit-cell">
			<?php if ($ar['TOTAL_HITS'] > 0):?>
				<a href="<?php echo hrefHtml('hit_searcher_list.php',
					'lang', LANGUAGE_ID,
					'find_searcher_id', $ar['ID'],
					'find_searcher_id_exact_match', 'Y',
					'set_filter', 'Y'
				)?>"><?php echo htmlspecialcharsEx($ar['TOTAL_HITS'])?></a>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<?php
	}
}
?>
<tr>
	<td class="bx-digit-cell"><?php echo GetMessage('STAT_TOTAL')?></td>
	<td class="bx-digit-cell"><?php echo ($total_TODAY_HITS > 0 ? $total_TODAY_HITS : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_YESTERDAY_HITS > 0 ? $total_YESTERDAY_HITS : '&nbsp;')?></td>
	<td class="bx-digit-cell"><?php echo ($total_B_YESTERDAY_HITS > 0 ? $total_B_YESTERDAY_HITS : '&nbsp;')?></td>
	<?php if ($is_filtered):?>
		<td class="bx-digit-cell"><?php echo ($total_PERIOD_HITS > 0 ? $total_PERIOD_HITS : '&nbsp;')?></td>
	<?php endif;?>
	<td class="bx-digit-cell"><?php echo ($total_TOTAL_HITS > 0 ? $total_TOTAL_HITS : '&nbsp;')?></td>
</tr>
</table>
<?php
endif;
$lAdmin_tab6->EndCustomContent();
if ($_REQUEST['table_id'] == $sTableID_tab6)
{
	$lAdmin_tab6->CheckListMode();
}

$aTabs = [
	[
		'DIV' => 'tab1',
		'TAB' => GetMessage('STAT_VISIT'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_VISIT_TITLE'),
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab1 . ", 'stat_list.php');"
	],
	[
		'DIV' => 'tab2',
		'TAB' => GetMessage('STAT_ADV'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_ADV') . ' (' . GetMessage('STAT_DIRECT_SESSIONS') . ') (Top ' . COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE') . ')',
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab2 . ", 'stat_list.php');"
	],
	[
		'DIV' => 'tab3',
		'TAB' => GetMessage('STAT_EVENTS'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_EVENTS_2') . ' (Top ' . COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE') . ')',
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab3 . ", 'stat_list.php');"
	],
	[
		'DIV' => 'tab4',
		'TAB' => GetMessage('STAT_REFERERS'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_REFERERS') . ' (Top ' . COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE') . ')',
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab4 . ", 'stat_list.php');"
	],
	[
		'DIV' => 'tab5',
		'TAB' => GetMessage('STAT_PHRASES'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_PHRASES') . ' (Top ' . COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE') . ')',
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab5 . ", 'stat_list.php');"
	],
	[
		'DIV' => 'tab6',
		'TAB' => GetMessage('STAT_INDEXING'),
		'ICON' => '',
		'TITLE' => GetMessage('STAT_SITE_INDEXING') . ' (Top ' . COption::GetOptionInt('statistic', 'STAT_LIST_TOP_SIZE') . ')',
		'ONSELECT' => 'selectTabWithFilter(' . $sFilterID . ', ' . $sTableID_tab6 . ", 'stat_list.php');"
	],
];

$tabControl = new CAdminViewTabControl('tabControl', $aTabs);

$lAdmin->BeginCustomContent();

$aContext = [
	[
		'TEXT' => GetMessage('STAT_GRAPH_ALT'),
		'LINK' => (string)(new Uri('traffic.php'))->addParams([
			'lang' => LANGUAGE_ID,
			'find_graph_type' => 'date',
			'find_date1_DAYS_TO_BACK' => '90',
			'find_date2' => ConvertTimeStamp(time() - 86400, 'SHORT'),
			'find_host' => 'Y',
			'find_session' => 'Y',
			'find_event' => 'Y',
			'find_guest' => 'Y',
			'find_new_guest' => 'Y',
			'set_filter' => 'Y',
		]),
		'TITLE' => '',
	],
];

$lAdmin->AddAdminContextMenu($aContext, false, false);

$lAdmin->EndCustomContent();

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

$oFilter = new CAdminFilter($sFilterID, []);
?>

<p><?php echo GetMessage('STAT_SERVER_TIME') . '&nbsp;&nbsp;' . GetTime(time(), 'FULL')?></p>

<script>
var currentTable = null;
var cached = [];
function selectTabWithFilter(filter, table, url, force)
{
	var resultDiv = document.getElementById(table.table_id+"_result_div");
	if (resultDiv)
	{
		if (force || !cached[table.table_id])
		{
			if (url.indexOf('?')>=0)
				url += '&lang=<?php echo LANG?>&set_filter=Y'+filter.GetParameters();
			else
				url += '?lang=<?php echo LANG?>&set_filter=Y'+filter.GetParameters();
			resultDiv.innerHTML='<?php echo addslashes(GetMessage('STAT_LOADING_WAIT'))?>';

			filter.OnSet(table.table_id, url);

			cached[table.table_id]=true;
		}
		currentTable = table;
	}
}
function applyFilter(filter, url)
{
	cached=[];
	if (!currentTable)
		currentTable=t_stat_list_tab1;
	if (currentTable)
		selectTabWithFilter(filter, currentTable, url);

}
function clearFilter(filter, url)
{
	filter.ClearParameters();
	applyFilter(filter, url);
}
</script>

<form name="form1" method="GET" action="<?php echo $APPLICATION->GetCurPage()?>?">
<?php $oFilter->Begin();?>
<tr valign="center">
	<td class="bx-digit-cell" width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>

<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_SERVER')?>:</td>
	<td width="0%" nowrap><?php echo SelectBoxFromArray('find_site_id', $arSiteDropdown, $findFilter['find_site_id'], GetMessage('MAIN_ALL'));?></td>
</tr>
<?php $oFilter->Buttons()?>
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="set_filter" value="<?php echo GetMessage('STAT_F_FIND')?>" title="<?php echo GetMessage('STAT_F_FIND_TITLE')?>" onClick="BX.adminPanel.showWait(this); applyFilter(<?php echo $sFilterID?>, 'stat_list.php?lang=<?php echo LANG?>'); return false;"></span>
<span class="adm-btn-wrap"><input type="submit" class="adm-btn" name="del_filter" value="<?php echo GetMessage('STAT_F_CLEAR')?>" title="<?php echo GetMessage('STAT_F_CLEAR_TITLE')?>" onClick="BX.adminPanel.showWait(this); clearFilter(<?php echo $sFilterID?>, 'stat_list.php?lang=<?php echo LANG?>'); return false;"></span>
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
?>
<div class="adm-detail-content-wrap">
	<div class="adm-detail-content">
<?php
$tabControl->Begin();
$tabControl->BeginNextTab();
$lAdmin_tab1->DisplayList();
?>

<?php $tabControl->BeginNextTab();?>
<a href="/bitrix/admin/adv_list.php?lang=<?php echo LANG?>"><?php echo GetMessage('STAT_VIEW_ALL_CAPMPAIGNS')?></a><br><br>
<?php $lAdmin_tab2->DisplayList();?>

<?php $tabControl->BeginNextTab();?>
<a href="/bitrix/admin/event_type_list.php?lang=<?php echo LANG?>"><?php echo GetMessage('STAT_VIEW_ALL_EVENTS')?></a><br><br>
<?php $lAdmin_tab3->DisplayList();?>

<?php $tabControl->BeginNextTab();?>
<a href="/bitrix/admin/referer_list.php?lang=<?php echo LANG?>&amp;group_by=none&amp;del_filter=Y"><?php echo GetMessage('STAT_VIEW_ALL_REFERERS')?></a><br><br>
<?php $lAdmin_tab4->DisplayList();?>

<?php $tabControl->BeginNextTab();?>
<a href="/bitrix/admin/phrase_list.php?lang=<?php echo LANG?>&amp;set_default=Y&amp;group_by=none&amp;menu_item_id=1"><?php echo GetMessage('STAT_VIEW_ALL_PHRASES')?></a><br><br>
<?php $lAdmin_tab5->DisplayList();?>

<?php $tabControl->BeginNextTab();?>
<a href="/bitrix/admin/searcher_list.php?lang=<?php echo LANG?>"><?php echo GetMessage('STAT_VIEW_ALL_SEACHERS')?></a><br><br>
<?php $lAdmin_tab6->DisplayList();?>

<?php $tabControl->End();?>
	</div>
	<br />
</div>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
