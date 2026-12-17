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
$statDB = CDatabase::GetModuleConnection('statistic');
IncludeModuleLangFile(__FILE__);

/***************************************************************************
				functions
***************************************************************************/

function GuestListCheckFilter($findFilter)
{
	global $strError, $statDB;

	$str = '';
	$arMsg = [];

	$arr[] = [
		'date1' => $findFilter['find_first_date1'],
		'date2' => $findFilter['find_first_date2'],
		'mess1' => GetMessage('STAT_WRONG_FIRST_DATE_FROM'),
		'mess2' => GetMessage('STAT_WRONG_FIRST_DATE_TILL'),
		'mess3' => GetMessage('STAT_FROM_TILL_FIRST_DATE')
	];

	$arr[] = [
		'date1' => $findFilter['find_period_date1'],
		'date2' => $findFilter['find_period_date2'],
		'mess1' => GetMessage('STAT_WRONG_PERIOD_DATE_FROM'),
		'mess2' => GetMessage('STAT_WRONG_PERIOD_DATE_TILL'),
		'mess3' => GetMessage('STAT_FROM_TILL_PERIOD_DATE')
	];

	$arr[] = [
		'date1' => $findFilter['find_last_date1'],
		'date2' => $findFilter['find_last_date2'],
		'mess1' => GetMessage('STAT_WRONG_LAST_DATE_FROM'),
		'mess2' => GetMessage('STAT_WRONG_LAST_DATE_TILL'),
		'mess3' => GetMessage('STAT_FROM_TILL_LAST_DATE')
	];

	foreach ($arr as $ar)
	{
		if ($ar['date1'] <> '' && !CheckDateTime($ar['date1']))
		{
			//$str.= $ar["mess1"]."<br>";
			$arMsg[] = ['id' => 'find_first_date1', 'text' => $ar['mess1']];
		}
		elseif ($ar['date2'] <> '' && !CheckDateTime($ar['date2']))
		{
			//$str.= $ar["mess2"]."<br>";
			$arMsg[] = ['id' => 'find_first_date2', 'text' => $ar['mess2']];
		}
		elseif ($ar['date1'] <> '' && $ar['date2'] <> '' && MakeTimeStamp($ar['date1']) > MakeTimeStamp($ar['date2']))
		{
			//$str.= $ar["mess3"]."<br>";
			$arMsg[] = ['id' => 'find_first_date2', 'text' => $ar['mess2']];
		}
	}

	// sessions
	if (intval($findFilter['find_sess1']) > 0 and intval($findFilter['find_sess2']) > 0 and $findFilter['find_sess1'] > $findFilter['find_sess2'])
	{
		//$str .= GetMessage("STAT_SESS1_SESS2")."<br>";
		$arMsg[] = ['id' => 'find_sess2', 'text' => GetMessage('STAT_SESS1_SESS2')];
	}

	// hits
	if (intval($findFilter['find_hits1']) > 0 and intval($findFilter['find_hits2']) > 0 and $findFilter['find_hits1'] > $findFilter['find_hits2'])
	{
		//$str .= GetMessage("STAT_HITS1_HITS2")."<br>";
		$arMsg[] = ['id' => 'find_hits2', 'text' => GetMessage('STAT_HITS1_HITS2')];
	}

	// events
	if (intval($findFilter['find_events1']) > 0 and intval($findFilter['find_events2']) > 0 and $findFilter['ind_events1'] > $findFilter['find_events2'])
	{
		//$str .= GetMessage("STAT_EVENTS1_EVENTS2")."<br>";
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

$sTableID = 't_guest_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_GUEST_ID'),
		GetMessage('STAT_F_REGISTERED'),
		GetMessage('STAT_F_USER_AGENT'),
		GetMessage('STAT_F_IP'),
		GetMessage('STAT_F_LANG'),
		GetMessage('STAT_F_COUNTRY'),
		GetMessage('STAT_F_REGION'),
		GetMessage('STAT_F_CITY'),
		GetMessage('STAT_F_FIRST_DATE'),
		GetMessage('STAT_F_PERIOD_DATE'),
		GetMessage('STAT_F_LAST_DATE'),
		GetMessage('STAT_F_PAGE'),
		GetMessage('STAT_F_FIRST_ADV'),
		GetMessage('STAT_F_ADV'),
		GetMessage('STAT_F_REFERER12'),
		GetMessage('STAT_F_REFERER3'),
		GetMessage('STAT_F_EVENTS_1_2'),
		GetMessage('STAT_F_SESS_1_2'),
		GetMessage('STAT_F_HITS_1_2'),
		GetMessage('STAT_F_LOGIC'),
	]
);


$arFilterFields = [
	'find_user', 'find_user_exact_match',
	'find_id', 'find_id_exact_match',
	'find_registered',

	'find_user_agent', 'find_user_agent_exact_match',

	'find_ip','find_ip_exact_match',
	'find_lang','find_lang_exact_match',

	'find_country_id','find_country','find_country_exact_match',
	'find_region','find_region_exact_match',
	'find_city_id','find_city','find_city_exact_match',

	'find_first_date1', 'find_first_date2',
	'find_period_date1', 'find_period_date2',
	'find_last_date1', 'find_last_date2',

	'find_site_id', 'find_url_404', 'find_url', 'find_url_exact_match',
	'find_adv',
	'find_adv_id','find_adv_id_exact_match',

	'find_referer1', 'find_referer2', 'find_referer12_exact_match',
	'find_referer3', 'find_referer3_exact_match',
	'find_events1', 'find_events2',
	'find_sess1', 'find_sess2',
	'find_hits1','find_hits2',

	'FILTER_logic',
];


$findFilter = $lAdmin->InitFilter($arFilterFields);

$exactMatchFields = [
	'find_id_exact_match',
	'find_url_exact_match',
	'find_user_agent_exact_match',
	'find_adv_id_exact_match',
	'find_referer12_exact_match',
	'find_referer3_exact_match',
	'find_ip_exact_match',
	'find_lang_exact_match',
	'find_country_exact_match',
	'find_region_exact_match',
	'find_city_exact_match',
	'find_user_exact_match',
];
foreach ($exactMatchFields as $field)
{
	$findFilter[$field] = ($findFilter[$field] == 'Y') ? 'Y' : 'N';
}

$arFilter = [];
if (GuestListCheckFilter($findFilter))
{
	$arFilter = [
		'ID' => $findFilter['find_id'],
		'REGISTERED' => $findFilter['find_registered'],
		'USER' => $findFilter['find_user'],
		'FIRST_DATE1' => $findFilter['find_first_date1'],
		'FIRST_DATE2' => $findFilter['find_first_date2'],
		'LAST_DATE1' => $findFilter['find_last_date1'],
		'LAST_DATE2' => $findFilter['find_last_date2'],
		'PERIOD_DATE1' => $findFilter['find_period_date1'],
		'PERIOD_DATE2' => $findFilter['find_period_date2'],
		'SITE_ID' => $findFilter['find_site_id'],
		'URL' => $findFilter['find_url'],
		'URL_404' => $findFilter['find_url_404'],
		'USER_AGENT' => $findFilter['find_user_agent'],
		'ADV' => $findFilter['find_adv'],
		'ADV_ID' => $findFilter['find_adv_id'],
		'REFERER1' => $findFilter['find_referer1'],
		'REFERER2' => $findFilter['find_referer2'],
		'REFERER3' => $findFilter['find_referer3'],
		'EVENTS1' => $findFilter['find_events1'],
		'EVENTS2' => $findFilter['find_events2'],
		'SESS1' => $findFilter['find_sess1'],
		'SESS2' => $findFilter['find_sess2'],
		'HITS1' => $findFilter['find_hits1'],
		'HITS2' => $findFilter['find_hits2'],
		'IP' => $findFilter['find_ip'],
		'COUNTRY' => $findFilter['find_country'],
		'COUNTRY_ID' => $findFilter['find_country_id'],
		'REGION' => $findFilter['find_region'],
		'CITY' => $findFilter['find_city'],
		'CITY_ID' => $findFilter['find_city_id'],
		'LANG' => $findFilter['find_lang'],

		'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'],
		'URL_EXACT_MATCH' => $findFilter['find_url_exact_match'],
		'USER_AGENT_EXACT_MATCH' => $findFilter['find_user_agent_exact_match'],
		'ADV_ID_EXACT_MATCH' => $findFilter['find_adv_id_exact_match'],
		'REFERER1_EXACT_MATCH' => $findFilter['find_referer12_exact_match'],
		'REFERER2_EXACT_MATCH' => $findFilter['find_referer12_exact_match'],
		'REFERER3_EXACT_MATCH' => $findFilter['find_referer3_exact_match'],
		'IP_EXACT_MATCH' => $findFilter['find_ip_exact_match'],
		'LANG_EXACT_MATCH' => $findFilter['find_lang_exact_match'],
		'COUNTRY_EXACT_MATCH' => $findFilter['find_country_exact_match'],
		'COUNTRY_ID_EXACT_MATCH' => $findFilter['find_country_exact_match'],
		'REGION_EXACT_MATCH' => $findFilter['find_region_exact_match'],
		'CITY_EXACT_MATCH' => $findFilter['find_city_exact_match'],
		'CITY_ID_EXACT_MATCH' => $findFilter['find_city_exact_match'],
		'USER_EXACT_MATCH' => $findFilter['find_user_exact_match'],
	];
}
else
{
	if ($e = $APPLICATION->GetException())
	{
		$GLOBALS['lAdmin']->AddFilterError(GetMessage('STAT_FILTER_ERROR') . ': ' . $e->GetString());
	}
}

global $by, $order;

$rsData = CGuest::GetList($by, $order, $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_GUEST_PAGES')));

$arHeaders = [];

$arHeaders[] = ['id' => 'ID', 'content' => 'ID', 'sort' => 's_id', 'default' => true,];
$arHeaders[] = ['id' => 'LAST_USER_ID', 'content' => GetMessage('STAT_USER_S'), 'sort' => 's_last_user_id', 'default' => true,];

$arHeaders[] = ['id' => 'SESSIONS', 'content' => GetMessage('STAT_SESSIONS_S'), 'sort' => 's_sessions', 'default' => true, 'align' => 'right'];
$arHeaders[] = ['id' => 'C_EVENTS', 'content' => GetMessage('STAT_EVENTS_S'), 'sort' => 's_events', 'default' => true,'align' => 'right'];
$arHeaders[] = ['id' => 'HITS', 'content' => GetMessage('STAT_HITS_S'), 'sort' => 's_hits', 'default' => true,'align' => 'right'];

$arHeaders[] = ['id' => 'FIRST_DATE', 'content' => GetMessage('STAT_FIRST_ENTER'), 'sort' => 's_first_date', 'default' => true,];
$arHeaders[] = ['id' => 'LAST_DATE', 'content' => GetMessage('STAT_LAST_ENTER'), 'sort' => 's_last_date', 'default' => true,];



$arHeaders[] = ['id' => 'FIRST_URL_FROM', 'content' => GetMessage('STAT_URL_FROM'), 'sort' => 's_first_url_from', 'default' => false,];
$arHeaders[] = ['id' => 'FIRST_URL_TO', 'content' => GetMessage('STAT_URL_TO'), 'sort' => '', 'default' => false,];
$arHeaders[] = ['id' => 'LAST_URL_LAST', 'content' => GetMessage('STAT_LASTPAGE_XLS'), 'sort' => 's_last_url_last', 'default' => false,];


$arHeaders[] = ['id' => 'FIRST_ADV_ID', 'content' => GetMessage('STAT_FIRST_ADV'), 'sort' => 's_first_adv_id', 'default' => false,];
$arHeaders[] = ['id' => 'LAST_ADV_ID', 'content' => GetMessage('STAT_LAST_ADV'), 'sort' => 's_last_adv_id', 'default' => false,];

$arHeaders[] = ['id' => 'LAST_USER_AGENT', 'content' => GetMessage('STAT_USER_AGENT'), 'sort' => 's_last_user_agent', 'default' => false,];

$arHeaders[] = ['id' => 'LAST_IP', 'content' => GetMessage('STAT_IP_HOST'), 'sort' => 's_last_ip', 'default' => true,];
$arHeaders[] = ['id' => 'LAST_COUNTRY_ID', 'content' => GetMessage('STAT_COUNTRY'), 'sort' => 's_last_country_id', 'default' => true,];
$arHeaders[] = ['id' => 'LAST_REGION_NAME', 'content' => GetMessage('STAT_REGION'), 'sort' => 's_last_region_name', 'default' => false,];
$arHeaders[] = ['id' => 'LAST_CITY_ID', 'content' => GetMessage('STAT_CITY'), 'sort' => 's_last_city_id', 'default' => true,];

$lAdmin->AddHeaders($arHeaders);

$arrUsers = [];

while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	if ($arRes['ID'] == $_SESSION['SESS_GUEST_ID'])
	{
		$row->AddViewField('ID', '<span class="stat_attention">' . $arRes['ID'] . '</span>');
	}


	$str = '';
	if (intval($arRes['LAST_USER_ID']) > 0)
	{
		$str .= '[<a title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANGUAGE_ID . '&amp;ID=' . $arRes['LAST_USER_ID'] . '">' . $arRes['LAST_USER_ID'] . '</a>]';

		if ($arRes['LOGIN'] <> '') :
			$str .= ' (' . $arRes['LOGIN'] . ') ' . $arRes['USER_NAME'];
		else:
			if (!in_array($arRes['LAST_USER_ID'], array_keys($arrUsers)))
			{
				$rsUser = CUser::GetByID($arRes['LAST_USER_ID']);
				$arUser = $rsUser->GetNext();
				$LOGIN = $arUser['LOGIN'];
				$USER_NAME = $arUser['NAME'] . ' ' . $arUser['LAST_NAME'];
				$arrUsers[$arRes['LAST_USER_ID']]['USER_NAME'] = $USER_NAME;
				$arrUsers[$arRes['LAST_USER_ID']]['LOGIN'] = $LOGIN;
			}
			else
			{
				$USER_NAME = $arrUsers[$arRes['LAST_USER_ID']]['USER_NAME'];
				$LOGIN = $arrUsers[$arRes['LAST_USER_ID']]['LOGIN'];
			}

			if ($LOGIN <> '') :
				$str .= ' (' . $LOGIN . ') ' . $USER_NAME;
			endif;
		endif;

		if ($arRes['LAST_USER_AUTH'] != 'Y')
		{
			$str .= '<br><nobr><span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span></nobr>';
		}
	}
	else
	{
		$str .= GetMessage('STAT_NOT_REGISTERED');
	}

	$row->AddViewField('LAST_USER_ID', $str);



	$str = '<a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_guest_id=' . $arRes['ID'] . '&find_guest_id_exact_match=Y&set_filter=Y">' . $arRes['SESSIONS'] . '</a>';
	$row->AddViewField('SESSIONS', $str);

	$str = '<a title="' . GetMessage('STAT_VIEW_EVENTS_LIST') . '" href="event_list.php?lang=' . LANGUAGE_ID . '&find_guest_id=' . $arRes['ID'] . '&find_guest_id_exact_match=Y&set_filter=Y">' . $arRes['C_EVENTS'] . '</a>';
	$row->AddViewField('C_EVENTS', $str);

	$str = '<a title="' . GetMessage('STAT_HITS_LIST') . '" href="hit_list.php?lang=' . LANGUAGE_ID . '&find_guest_id=' . $arRes['ID'] . '&find_guest_id_exact_match=Y&set_filter=Y">' . $arRes['HITS'] . '</a>';
	$row->AddViewField('HITS', $str);

	if ($arRes['FIRST_URL_FROM'] <> '')
	{
		$row->AddViewField('FIRST_URL_FROM', StatAdminListFormatURL($arRes['FIRST_URL_FROM'], [
			'new_window' => false,
			'max_display_chars' => 'default',
			'chars_per_line' => 'default',
			'kill_sessid' => $STAT_RIGHT < 'W',
		]));
	}

	$str = '';
	if ($arRes['FIRST_SITE_ID'] <> '')
	{
		$str .= '[<a title="' . GetMessage('STAT_SITE') . '" href="/bitrix/admin/site_edit.php?LID=' . $arRes['FIRST_SITE_ID'] . '&lang=' . LANGUAGE_ID . '">' . $arRes['FIRST_SITE_ID'] . '</a>]&nbsp;';
	}

	$row->AddViewField('FIRST_URL_TO', $str . StatAdminListFormatURL($arRes['FIRST_URL_TO'], [
		'new_window' => false,
		'attention' => $arRes['FIRST_URL_TO_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	$str = '';
	if ($arRes['LAST_SITE_ID'] <> '')
	{
		$str .= '[<a title="' . GetMessage('STAT_SITE') . '" href="/bitrix/admin/site_edit.php?LID=' . $arRes['LAST_SITE_ID'] . '&lang=' . LANGUAGE_ID . '">' . $arRes['LAST_SITE_ID'] . '</a>]&nbsp;';
	}

	$row->AddViewField('LAST_URL_LAST', $str . StatAdminListFormatURL($arRes['FIRST_URL_TO'], [
		'new_window' => false,
		'attention' => $arRes['LAST_URL_LAST_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	$str = '';
	if (intval($arRes['FIRST_ADV_ID']) > 0)
	{
		$str = '<a href="adv_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['FIRST_ADV_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['FIRST_ADV_ID'] . '</a> (<a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_1') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer1=' . urlencode('"' . $arRes['FIRST_REFERER1'] . '"') . '&find_referer12_exact_match=Y&set_filter=Y">' . $arRes['FIRST_REFERER1'] . '</a> / <a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_2') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer2=' . urlencode('"' . $arRes['FIRST_REFERER2'] . '"') . '&find_referer12_exact_match=Y&set_filter=Y">' . $arRes['FIRST_REFERER2'] . '</a> / <a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_3') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer3=' . urlencode('"' . $arRes['FIRST_REFERER3'] . '"') . '&find_referer3_exact_match=Y&set_filter=Y">' . $arRes['FIRST_REFERER3'] . '</a> )';
	}
	$row->AddViewField('FIRST_ADV_ID', $str);

	$str = '';
	if (intval($arRes['LAST_ADV_ID']) > 0)
	{
		$str = '<a href="adv_list.php?lang=' . LANGUAGE_ID . '&find_id=' . $arRes['LAST_ADV_ID'] . '&find_id_exact_match=Y&set_filter=Y">' . $arRes['LAST_ADV_ID'] . '</a>' . ($arRes['LAST_ADV_BACK'] == 'Y' ? '*' : '') . ' (<a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_1') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer1=' . urlencode('"' . $arRes['LAST_REFERER1'] . '"') . '&find_referer12_exact_match=Y&set_filter=Y">' . $arRes['LAST_REFERER1'] . '</a> / <a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_2') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer2=' . urlencode('"' . $arRes['LAST_REFERER2'] . '"') . '&find_referer12_exact_match=Y&set_filter=Y">' . $arRes['LAST_REFERER2'] . '</a> / <a title="' . GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_3') . '" href="session_list.php?lang=' . LANGUAGE_ID . '&find_referer3=' . urlencode('"' . $arRes['LAST_REFERER3'] . '"') . '&find_referer3_exact_match=Y&set_filter=Y">' . $arRes['LAST_REFERER3'] . '</a>)';
	}
	$row->AddViewField('LAST_ADV_ID', $str);

	if ($arRes['LAST_COUNTRY_ID'] <> '')
	{
		if ($arRes['LAST_COUNTRY_NAME'] <> '')
		{
			$str = '[' . $arRes['LAST_COUNTRY_ID'] . '] ' . $arRes['LAST_COUNTRY_NAME'];
		}
		else
		{
			$str = $arRes['LAST_COUNTRY_ID'];
		}

		$row->AddViewField('LAST_COUNTRY_ID', $str);
	}

	if ($arRes['LAST_CITY_ID'] <> '')
	{
		$row->AddViewField('LAST_CITY_ID', '[' . $arRes['LAST_CITY_ID'] . '] ' . $arRes['LAST_CITY_NAME']);
	}

	$row->AddViewField('LAST_IP', GetWhoisLink($arRes['LAST_IP']));


	$arActions = [];

	$arActions[] = [
		'ICON' => 'list',
		'TEXT' => GetMessage('STAT_DETAIL'),
		'ACTION' => "javascript:CloseWaitWindow(); jsUtils.OpenWindow('guest_detail.php?lang=" . LANG . '&ID=' . $arRes['ID'] . "', '700', '550');",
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

$STORED_DAYS = COption::GetOptionString('statistic', 'GUEST_DAYS');

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST', ['#STATISTIC_DAYS#' => $STORED_DAYS]));

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>

<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php $filter->Begin();?>
<?php if (COption::GetOptionInt('statistic', 'dbnode_id') <= 0):?>
	<tr>
		<td><?php echo GetMessage('STAT_F_USER')?>:</td>
		<td><input type="text" name="find_user" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user'])?>"><?=ShowExactMatchCheckbox('find_user')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
	</tr>
<?php endif?>
<tr>
	<td><?php echo GetMessage('STAT_F_GUEST_ID')?>:</td>
	<td><input type="text" name="find_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REGISTERED')?>:</td>
	<td><?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_registered', $arr, htmlspecialcharsbx($findFilter['find_registered']), GetMessage('MAIN_ALL'));
		?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_USER_AGENT')?>:</td>
	<td><input type="text" name="find_user_agent" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user_agent'])?>"><?=ShowExactMatchCheckbox('find_user_agent')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_IP')?>:</td>
	<td><input type="text" name="find_ip" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_ip'])?>"><?=ShowExactMatchCheckbox('find_ip')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_LANG')?>:</td>
	<td><input type="text" name="find_lang" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_lang'])?>"><?=ShowExactMatchCheckbox('find_lang')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_COUNTRY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_country_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_country_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_country" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_country'])?>"><?php echo ShowExactMatchCheckbox('find_country')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REGION')?>:</td>
	<td><input type="text" name="find_region" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_region'])?>"><?php echo ShowExactMatchCheckbox('find_region')?>&nbsp;<?php echo ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_CITY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_city_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_city_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_city" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_city'])?>"><?php echo ShowExactMatchCheckbox('find_city')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_FIRST_DATE') . ':'?></td>
	<td width="0%" nowrap><?php
		echo CalendarPeriod('find_first_date1', $findFilter['find_first_date1'], 'find_first_date2', $findFilter['find_first_date2'], 'form1', 'Y');
		?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD_DATE') . ':'?></td>
	<td width="0%" nowrap><?php
		echo CalendarPeriod('find_period_date1', $findFilter['find_period_date1'], 'find_period_date2', $findFilter['find_period_date2'], 'form1', 'Y');
		?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_LAST_DATE') . ':'?></td>
	<td width="0%" nowrap><?php
		echo CalendarPeriod('find_last_date1', $findFilter['find_last_date1'], 'find_last_date2', $findFilter['find_last_date2'], 'form1', 'Y');
		?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_PAGE')?>:</td>
	<td><?php
		echo SelectBoxFromArray('find_site_id', $arSiteDropdown, $findFilter['find_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_url_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_url_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_url" size="33" value="<?php echo htmlspecialcharsbx($findFilter['find_url'])?>"><?=ShowExactMatchCheckbox('find_url')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_FIRST_ADV')?>:</td>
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
	<td nowrap><?php echo GetMessage('STAT_F_REFERER12')?>:</td>
	<td><input type="text" name="find_referer1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_referer1'])?>">&nbsp;/&nbsp;<input type="text" name="find_referer2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_referer2'])?>"><?=ShowExactMatchCheckbox('find_referer12')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td nowrap><?php echo GetMessage('STAT_F_REFERER3')?>:</td>
	<td><input type="text" name="find_referer3" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_referer3'])?>"><?=ShowExactMatchCheckbox('find_referer3')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_EVENTS_1_2')?>:</td>
	<td><input type="text" name="find_events1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_events1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_events2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_events2'])?>"></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_SESS_1_2')?>:</td>
	<td><input type="text" name="find_sess1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_sess1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_sess2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_sess2'])?>"></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_HITS_1_2')?>:</td>
	<td><input type="text" name="find_hits1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_hits2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits2'])?>"></td>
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
* - <?php echo GetMessage('STAT_ADV_BACK')?>
<?php echo EndNote();?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
