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
$statDB = CDatabase::GetModuleConnection('statistic');

function SessionListCheckFilter(&$strError, $findFilter)
{
	global $statDB;

	$str = '';
	$arMsg = [];
	$arr = [];

	$arr[] = [
		'date1' => $findFilter['find_date1'],
		'date2' => $findFilter['find_date2'],
		'mess1' => GetMessage('STAT_WRONG_DATE_FROM'),
		'mess2' => GetMessage('STAT_WRONG_DATE_TILL'),
		'mess3' => GetMessage('STAT_FROM_TILL_DATE')
	];

	$arr[] = [
		'date1' => $findFilter['find_date_end1'],
		'date2' => $findFilter['find_date_end2'],
		'mess1' => GetMessage('STAT_WRONG_DATE_END_FROM'),
		'mess2' => GetMessage('STAT_WRONG_DATE_END_TILL'),
		'mess3' => GetMessage('STAT_FROM_TILL_DATE_END')
	];

	foreach ($arr as $ar)
	{
		if ($ar['date1'] <> '' && !CheckDateTime($ar['date1']))
		{
			$arMsg[] = ['id' => 'find_date1', 'text' => $ar['mess1']];
		}
		elseif ($ar['date2'] <> '' && !CheckDateTime($ar['date2']))
		{
			$arMsg[] = ['id' => 'find_date2', 'text' => $ar['mess2']];
		}
		elseif ($ar['date1'] <> '' && $ar['date2'] <> '' && MakeTimeStamp($ar['date1']) > MakeTimeStamp($ar['date2']))
		{
			$arMsg[] = ['id' => 'find_date2', 'text' => $ar['mess3']];
		}
	}

	// hits
	if (intval($findFilter['find_hits1']) > 0 and intval($findFilter['find_hits2']) > 0 and $findFilter['find_hits1'] > $findFilter['find_hits2'])
	{
		$arMsg[] = ['id' => 'find_hits2', 'text' => GetMessage('STAT_HITS1_HITS2')];
	}

	// events
	if (intval($findFilter['find_events1']) > 0 and intval($findFilter['find_events2']) > 0 and $findFilter['find_events1'] > $findFilter['find_events2'])
	{
		$arMsg[] = ['id' => 'find_events2', 'text' => GetMessage('STAT_EVENTS1_EVENTS2')];
	}

	if (!empty($arMsg))
	{
		$e = new CAdminException($arMsg);
		$GLOBALS['APPLICATION']->ThrowException($e);
		return false;
	}

	return true;
}

$arSites = [];
$ref = $ref_id = [];
$rs = CSite::GetList();
while ($ar = $rs->Fetch())
{
	$ref[] = $ar['ID'];
	$ref_id[] = $ar['ID'];
	$arSites[$ar['ID']] = '[<a href="/bitrix/admin/site_edit.php?LID=' . $ar['ID'] . '&lang=' . LANGUAGE_ID . '">' . $ar['ID'] . '</a>]&nbsp;';
}
$arSiteDropdown = ['reference' => $ref, 'reference_id' => $ref_id];


$sTableID = 't_session_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_ID'),
		GetMessage('STAT_F_START_DATE'),
		GetMessage('STAT_F_DATE_END'),
		GetMessage('STAT_F_GUEST_ID'),
		GetMessage('STAT_F_AUTH'),
		GetMessage('STAT_F_NEW_GUEST'),
		GetMessage('STAT_F_IP'),
		GetMessage('STAT_F_USER_AGENT'),
		GetMessage('STAT_F_COUNTRY'),
		GetMessage('STAT_F_REGION'),
		GetMessage('STAT_F_CITY'),
		GetMessage('STAT_F_STOP'),
		GetMessage('STAT_F_STOP_LIST_ID'),
		GetMessage('STAT_F_HITS'),
		GetMessage('STAT_F_EVENTS'),
		GetMessage('STAT_F_CAME_ADV'),
		GetMessage('STAT_F_ADV'),
		GetMessage('STAT_F_REFERER12'),
		GetMessage('STAT_F_REFERER3'),
		GetMessage('STAT_F_ADV_BACK'),
		GetMessage('STAT_F_URL_TO'),
		GetMessage('STAT_F_URL_LAST'),
		GetMessage('STAT_F_LOGIC'),
	]
);

$arFilterFields = [
	'find_id',
	'find_id_exact_match',
	'find_date1',
	'find_date2',
	'find_date_end1',
	'find_date_end2',
	'find_guest_id',
	'find_guest_id_exact_match',
	'find_registered',
	'find_new_guest',
	'find_ip',
	'find_ip_exact_match',
	'find_user_agent',
	'find_user_agent_exact_match',
	'find_country_id',
	'find_country',
	'find_country_exact_match',
	'find_region',
	'find_region_exact_match',
	'find_city_id',
	'find_city',
	'find_city_exact_match',
	'find_stop',
	'find_stop_list_id',
	'find_stop_list_id_exact_match',
	'find_hits1',
	'find_hits2',
	'find_events1',
	'find_events2',
	'find_adv',
	'find_adv_id',
	'find_adv_id_exact_match',
	'find_referer1',
	'find_referer2',
	'find_referer12_exact_match',
	'find_referer3',
	'find_referer3_exact_match',
	'find_adv_back',
	'find_first_site_id',
	'find_url_to_404',
	'find_url_to',
	'find_url_to_exact_match',
	'find_last_site_id',
	'find_url_last_404',
	'find_url_last',
	'find_url_last_exact_match',
	'FILTER_logic',
];

$findFilter = $lAdmin->InitFilter($arFilterFields);

$exactMatchFields = [
	'find_id_exact_match',
	'find_guest_id_exact_match',
	'find_ip_exact_match',
	'find_adv_id_exact_match',
	'find_referer12_exact_match',
	'find_referer3_exact_match',
	'find_user_agent_exact_match',
	'find_country_exact_match',
	'find_region_exact_match',
	'find_city_exact_match',
	'find_stop_list_id_exact_match',
	'find_url_last_exact_match',
	'find_url_to_exact_match',
];
foreach ($exactMatchFields as $field)
{
	$findFilter[$field] = ($findFilter[$field] == 'Y') ? 'Y' : 'N';
}

if (SessionListCheckFilter($strError, $findFilter))
{
	$arFilter = [
		'ID' => $findFilter['find_id'],
		'FIRST_SITE_ID' => $findFilter['find_first_site_id'],
		'LAST_SITE_ID' => $findFilter['find_last_site_id'],
		'DATE_START_1' => $findFilter['find_date1'],
		'DATE_START_2' => $findFilter['find_date2'],
		'DATE_END_1' => $findFilter['find_date_end1'],
		'DATE_END_2' => $findFilter['find_date_end2'],
		'USER' => $findFilter['find_user'],
		'NEW_GUEST' => $findFilter['find_new_guest'],
		'GUEST_ID' => $findFilter['find_guest_id'],
		'IP' => $findFilter['find_ip'],
		'REGISTERED' => $findFilter['find_registered'],
		'EVENTS1' => $findFilter['find_events1'],
		'EVENTS2' => $findFilter['find_events2'],
		'HITS1' => $findFilter['find_hits1'],
		'HITS2' => $findFilter['find_hits2'],
		'ADV' => $findFilter['find_adv'],
		'ADV_ID' => $findFilter['find_adv_id'],
		'ADV_BACK' => $findFilter['find_adv_back'],
		'REFERER1' => $findFilter['find_referer1'],
		'REFERER2' => $findFilter['find_referer2'],
		'REFERER3' => $findFilter['find_referer3'],
		'USER_AGENT' => $findFilter['find_user_agent'],
		'COUNTRY_ID' => $findFilter['find_country_id'],
		'COUNTRY' => $findFilter['find_country'],
		'REGION' => $findFilter['find_region'],
		'CITY_ID' => $findFilter['find_city_id'],
		'CITY' => $findFilter['find_city'],
		'STOP' => $findFilter['find_stop'],
		'STOP_LIST_ID' => $findFilter['find_stop_list_id'],
		'URL_LAST' => $findFilter['find_url_last'],
		'URL_LAST_404' => $findFilter['find_url_last_404'],
		'URL_TO' => $findFilter['find_url_to'],
		'URL_TO_404' => $findFilter['find_url_to_404'],

		'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'],
		'USER_EXACT_MATCH' => $request->get('find_user_exact_match') == 'Y' ? 'Y' : 'N',
		'GUEST_ID_EXACT_MATCH' => $findFilter['find_guest_id_exact_match'],
		'IP_EXACT_MATCH' => $findFilter['find_ip_exact_match'],
		'ADV_ID_EXACT_MATCH' => $findFilter['find_adv_id_exact_match'],
		'REFERER1_EXACT_MATCH' => $findFilter['find_referer12_exact_match'],
		'REFERER2_EXACT_MATCH' => $findFilter['find_referer12_exact_match'],
		'REFERER3_EXACT_MATCH' => $findFilter['find_referer3_exact_match'],
		'USER_AGENT_EXACT_MATCH' => $findFilter['find_user_agent_exact_match'],
		'COUNTRY_EXACT_MATCH' => $findFilter['find_country_exact_match'],
		'COUNTRY_ID_EXACT_MATCH' => $findFilter['find_country_exact_match'],
		'REGION_EXACT_MATCH' => $findFilter['find_region_exact_match'],
		'CITY_EXACT_MATCH' => $findFilter['find_city_exact_match'],
		'CITY_ID_EXACT_MATCH' => $findFilter['find_city_exact_match'],
		'STOP_LIST_ID_EXACT_MATCH' => $findFilter['find_stop_list_id_exact_match'],
		'URL_LAST_EXACT_MATCH' => $findFilter['find_url_last_exact_match'],
		'URL_TO_EXACT_MATCH' => $findFilter['find_url_to_exact_match'],
	];
}
else
{
	$arFilter = [];
	if ($e = $APPLICATION->GetException())
	{
		$GLOBALS['lAdmin']->AddFilterError(GetMessage('STAT_FILTER_ERROR') . ': ' . $e->GetString());
	}
}

global $by, $order;

$rsData = CSession::GetList($by, $order, $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_SESS_PAGES')));

$arHeaders = [];

$arHeaders[] = ['id' => 'ID', 'content' => 'ID', 'sort' => 's_id', 'default' => true,];
$arHeaders[] = ['id' => 'USER_ID', 'content' => GetMessage('STAT_USER'), 'sort' => 's_user_id', 'default' => true,];


$arHeaders[] = ['id' => 'DATE_FIRST', 'content' => GetMessage('STAT_START'), 'sort' => 's_date_first', 'default' => true,];
$arHeaders[] = ['id' => 'DATE_LAST', 'content' => GetMessage('STAT_END'), 'sort' => 's_date_last', 'default' => false,];
$arHeaders[] = ['id' => 'SESSION_TIME', 'content' => GetMessage('STAT_SESSION_PERIOD'), 'sort' => '', 'default' => true,];
$arHeaders[] = ['id' => 'IP_LAST', 'content' => GetMessage('STAT_IP'), 'sort' => 's_ip', 'default' => true,];
$arHeaders[] = ['id' => 'HITS', 'content' => GetMessage('STAT_NUM_PAGES'), 'sort' => 's_hits', 'default' => true,'align' => 'right'];
$arHeaders[] = ['id' => 'C_EVENTS', 'content' => GetMessage('STAT_EVENTS'), 'sort' => 's_events', 'default' => true,'align' => 'right'];
$arHeaders[] = ['id' => 'ADV_ID', 'content' => GetMessage('STAT_ADV'), 'sort' => 's_adv_id', 'default' => true,];
$arHeaders[] = ['id' => 'URL_TO', 'content' => GetMessage('STAT_FIRST_PAGE'), 'sort' => 's_url_to', 'default' => false,];
$arHeaders[] = ['id' => 'URL_LAST', 'content' => GetMessage('STAT_LAST_PAGE'), 'sort' => 's_url_last', 'default' => false,];
$arHeaders[] = ['id' => 'COUNTRY_ID', 'content' => GetMessage('STAT_COUNTRY'), 'sort' => 's_country_id', 'default' => false,];
$arHeaders[] = ['id' => 'REGION_NAME', 'content' => GetMessage('STAT_REGION'), 'sort' => 's_region_name', 'default' => false,];
$arHeaders[] = ['id' => 'CITY_ID', 'content' => GetMessage('STAT_CITY'), 'sort' => 's_city_id', 'default' => false,];

$lAdmin->AddHeaders($arHeaders);

$arrUsers = [];

while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	if ($_SESSION['SESS_SESSION_ID'] == $arRes['ID'])
	{
		$row->AddViewField('ID', '<span class="stat_attention">' . $arRes['ID'] . '</span>');
	}


	$str = '';
	if ($arRes['USER_ID'] > 0) :
		if ($arRes['LOGIN'] <> '') :
			$str .= '[<a title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&amp;ID=' . $arRes['USER_ID'] . '">' . $arRes['USER_ID'] . '</a>] (' . $arRes['LOGIN'] . ') ' . $arRes['USER_NAME'];
		else :
			if (!array_key_exists($arRes['USER_ID'], $arrUsers))
			{
				$rsUser = CUser::GetByID($arRes['USER_ID']);
				$arUser = $rsUser->GetNext();
				$arrUsers[$arRes['USER_ID']] = [
					'USER_NAME' => $arUser['NAME'] . ' ' . $arUser['LAST_NAME'],
					'LOGIN' => $arUser['LOGIN'],
				];
			}
			$USER_NAME = $arrUsers[$arRes['USER_ID']]['USER_NAME'];
			$LOGIN = $arrUsers[$arRes['USER_ID']]['LOGIN'];

			$str .= '[<a title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&amp;ID=' . $arRes['USER_ID'] . '">' . $arRes['USER_ID'] . '</a>] ';
			if ($LOGIN <> '') :
				$str .= '(' . $LOGIN . ') ' . $USER_NAME . '';
			endif;
		endif;
		$str .= ($arRes['USER_AUTH'] != 'Y') ? ' <span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span>' : '';
	else :
		$str .= GetMessage('STAT_NOT_REGISTERED');
	endif;
	$str .= '<br>[<a href="guest_list.php?lang=' . LANG . '&amp;find_id=' . $arRes['GUEST_ID'] . '&amp;find_id_exact_match=Y&amp;set_filter=Y">' . $arRes['GUEST_ID'] . '</a>]&nbsp;';

	$str .= ($arRes['NEW_GUEST'] == 'Y') ? '<span class="stat_newguest">' . GetMessage('STAT_NEW_GUEST') . '</span>' : "<span class='stat_oldguest'>" . GetMessage('STAT_OLD_GUEST') . '</span>';

	$row->AddViewField('USER_ID', $str);

	$str = '';
	$hours = intval($arRes['SESSION_TIME'] / 3600);
	if ($hours > 0) :
		$str .= $hours . '&nbsp;' . GetMessage('STAT_HOURS') . '&nbsp;';
		$arRes['SESSION_TIME'] = $arRes['SESSION_TIME'] - $hours * 3600;
	endif;
		$str .= intval($arRes['SESSION_TIME'] / 60) . '&nbsp;' . GetMessage('STAT_MIN');
		$str .= ' ' . ($arRes['SESSION_TIME'] % 60) . '&nbsp;' . GetMessage('STAT_SEC');

	$row->AddViewField('SESSION_TIME', $str);

	$row->AddViewField('IP_LAST', GetWhoisLink($arRes['IP_LAST']));

	if ($arRes['CITY_ID'] <> '')
	{
		$row->AddViewField('CITY_ID', '[' . $arRes['CITY_ID'] . '] ' . $arRes['CITY_NAME']);
	}

	$str = '<a title="' . GetMessage('STAT_VIEW_HITS_LIST_2') . '"  href="hit_list.php?lang=' . LANGUAGE_ID . '&amp;find_session_id=' . $arRes['ID'] . '&amp;find_session_id_exact_match=Y&amp;set_filter=Y&amp;rand=' . rand() . '">' . $arRes['HITS'] . '</a>';
	$row->AddViewField('HITS', $str);

	$str = '<a title="' . GetMessage('STAT_VIEW_EVENTS') . '"  href="event_list.php?lang=' . LANGUAGE_ID . '&amp;find_session_id=' . $arRes['ID'] . '&amp;find_session_id_exact_match=Y&amp;set_filter=Y&amp;rand=' . rand() . '">' . $arRes['C_EVENTS'] . '</a>';
	$row->AddViewField('C_EVENTS', $str);

	if (intval($arRes['ADV_ID']) > 0) :
		$str = '<a href="adv_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['ADV_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['ADV_ID'] . '</a>';
		if ($arRes['ADV_BACK'] == 'Y')
		{
			$str .= '*';
		}
		$str .= '<br>' . $arRes['REFERER1'] . ' / ' . $arRes['REFERER2'] . '<br>' . $arRes['REFERER3'];
		$row->AddViewField('ADV_ID', $str);
	endif;


	$str = '';
	if ($arRes['FIRST_SITE_ID'] <> ''):
		$str .= '[<a title="' . GetMessage('STAT_SITE') . '" href="/bitrix/admin/site_edit.php?LID=' . $arRes['FIRST_SITE_ID'] . '&lang=' . LANGUAGE_ID . '">' . $arRes['FIRST_SITE_ID'] . '</a>]&nbsp;';
	endif;

	$row->AddViewField('URL_TO', $str . StatAdminListFormatURL($arRes['URL_TO'], [
		'new_window' => false,
		'attention' => $arRes['URL_TO_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	$str = '';
	if ($arRes['LAST_SITE_ID'] <> ''):
		$str .= '[<a title="' . GetMessage('STAT_SITE') . '" href="/bitrix/admin/site_edit.php?LID=' . $arRes['LAST_SITE_ID'] . '&lang=' . LANGUAGE_ID . '">' . $arRes['LAST_SITE_ID'] . '</a>]&nbsp;';
	endif;

	$row->AddViewField('', $str);
	$row->AddViewField('URL_LAST', $str . StatAdminListFormatURL($arRes['URL_LAST'], [
		'new_window' => false,
		'attention' => $arRes['URL_LAST_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	$arActions = [];

	$arActions[] = [
		'ICON' => 'list',
		'TEXT' => GetMessage('STAT_DETAIL'),
		'ACTION' => "javascript:CloseWaitWindow(); jsUtils.OpenWindow('session_detail.php?lang=" . LANG . '&ID=' . $arRes['ID'] . "', '700', '550');",
		'DEFAULT' => 'Y',
	];

	$row->AddActions($arActions);
}

$lAdmin->AddFooter(
	[
		['title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'), 'value' => $rsData->SelectedRowsCount()],
	]
);

$lAdmin->AddAdminContextMenu();
$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST', ['#STATISTIC_DAYS#' => COption::GetOptionString('statistic', 'SESSION_DAYS')]));

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>


<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php $filter->Begin();?>

<tr>
	<td><?php echo GetMessage('STAT_F_USER')?>:</td>
	<td><input type="text" name="find_user" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user'])?>"><?=ShowExactMatchCheckbox('find_user')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_ID')?>:</td>
	<td><input type="text" name="find_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_START_DATE') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_DATE_END') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date_end1', $findFilter['find_date_end1'], 'find_date_end2', $findFilter['find_date_end2'], 'form1', 'Y')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_GUEST_ID')?>:</td>
	<td><input type="text" name="find_guest_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_guest_id'])?>"><?=ShowExactMatchCheckbox('find_guest_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td>
		<?php echo GetMessage('STAT_F_AUTH')?>:</td>
	<td>
		<?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_registered', $arr, htmlspecialcharsbx($findFilter['find_registered']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_NEW_GUEST')?>:</td>
	<td><?php
		$arr = ['reference' => [GetMessage('STAT_NEW_GUEST_1'), GetMessage('STAT_OLD_GUEST_1')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_new_guest', $arr, htmlspecialcharsbx($findFilter['find_new_guest']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_IP')?>:</td>
	<td><input type="text" name="find_ip" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_ip'])?>"><?=ShowExactMatchCheckbox('find_ip')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td valign="top"><?php echo GetMessage('STAT_F_USER_AGENT')?>:</td>
	<td><textarea class="typearea" name="find_user_agent" cols="30" rows="5"><?php echo htmlspecialcharsbx($findFilter['find_user_agent'])?></textarea><?=ShowExactMatchCheckbox('find_user_agent')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_COUNTRY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_country_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_country_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_country" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_country'])?>"><?php echo ShowExactMatchCheckbox('find_country')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REGION')?>:</td>
	<td><input type="text" name="find_region" size="50" value="<?php echo htmlspecialcharsbx($findFilter['find_region'])?>"><?php echo ShowExactMatchCheckbox('find_region')?>&nbsp;<?php echo ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_CITY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_city_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_city_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_city" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_city'])?>"><?php echo ShowExactMatchCheckbox('find_city')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_STOP')?>:</td>
	<td><?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_stop', $arr, htmlspecialcharsbx($findFilter['find_stop']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_STOP_LIST_ID')?>:</td>
	<td><input type="text" name="find_stop_list_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_stop_list_id'])?>"><?=ShowExactMatchCheckbox('find_stop_list_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>
		<?php echo GetMessage('STAT_F_HITS')?>:</td>
	<td>
		<input type="text" name="find_hits1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_hits2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits2'])?>"></td>
</tr>
<tr>
	<td>
		<?php echo GetMessage('STAT_F_EVENTS')?>:</td>
	<td>
		<input type="text" name="find_events1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_events1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_events2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_events2'])?>"></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_CAME_ADV')?>:</td>
	<td><?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_adv', $arr, htmlspecialcharsbx($findFilter['find_adv']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_ADV')?>:</td>
	<td><input type="text" name="find_adv_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_adv_id'])?>"><?=ShowExactMatchCheckbox('find_adv_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REFERER12')?>:</td>
	<td><input type="text" name="find_referer1" size="14" value="<?php echo htmlspecialcharsbx($findFilter['find_referer1'])?>">&nbsp;/&nbsp;<input type="text" name="find_referer2" size="14" value="<?php echo htmlspecialcharsbx($findFilter['find_referer2'])?>"><?=ShowExactMatchCheckbox('find_referer12')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REFERER3')?>:</td>
	<td><input type="text" name="find_referer3" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_referer3'])?>"><?=ShowExactMatchCheckbox('find_referer3')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>
		<?php echo GetMessage('STAT_F_ADV_BACK')?>:</td>
	<td>
		<?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_adv_back', $arr, htmlspecialcharsbx($findFilter['find_adv_back']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_URL_TO')?>:</td>
	<td><?php
		echo SelectBoxFromArray('find_first_site_id', $arSiteDropdown, $findFilter['find_first_site_id'], GetMessage('STAT_F_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_url_to_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_url_to_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_url_to" size="34" value="<?php echo htmlspecialcharsbx($findFilter['find_url_to'])?>"><?=ShowExactMatchCheckbox('find_url_to')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_URL_LAST')?>:</td>
	<td><?php
		echo SelectBoxFromArray('find_last_site_id', $arSiteDropdown, $findFilter['find_last_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_url_last_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_url_last_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_url_last" size="34" value="<?php echo htmlspecialcharsbx($findFilter['find_url_last'])?>"><?=ShowExactMatchCheckbox('find_url_last')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<?=ShowLogicRadioBtn()?>
<?php $filter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage(), 'form' => 'form1']);$filter->End();?>
</form>

<?php
if ($message)
{
	echo $message->Show();
}
$lAdmin->DisplayList();
?>

<?php echo BeginNote();?>
* - <?php echo GetMessage('STAT_ADV_BACK_ALT')?>
<?php echo EndNote();?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
