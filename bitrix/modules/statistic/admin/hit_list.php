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

$sTableID = 't_hit_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_ID'),
		GetMessage('STAT_F_SESSION'),
		GetMessage('STAT_F_DATE'),
		GetMessage('STAT_F_GUEST_ID'),
		GetMessage('STAT_F_AUTH'),
		GetMessage('STAT_F_NEW_GUEST'),
		GetMessage('STAT_F_IP'),
		GetMessage('STAT_F_COUNTRY'),
		GetMessage('STAT_F_REGION'),
		GetMessage('STAT_F_CITY'),
		GetMessage('STAT_F_USER_AGENT'),
		GetMessage('STAT_F_COOKIE'),
		GetMessage('STAT_F_STOP'),
		GetMessage('STAT_F_STOP_LIST_ID'),
		GetMessage('STAT_F_PAGE'),
		GetMessage('STAT_F_LOGIC'),
	]
);

$arFilterFields = [
	'find_id','find_id_exact_match',
	'find_session_id','find_session_id_exact_match',
	'find_date1','find_date2',
	'find_guest_id','find_guest_id_exact_match',
	'find_user','find_user_exact_match',
	'find_registered',
	'find_new_guest',
	'find_ip', 'find_ip_exact_match',
	'find_country_id', 'find_country', 'find_country_exact_match',
	'find_region', 'find_region_exact_match',
	'find_city_id', 'find_city', 'find_city_exact_match',
	'find_user_agent','find_user_agent_exact_match',
	'find_cookie', 'find_cookie_exact_match',
	'find_stop',
	'find_stop_list_id','find_stop_list_id_exact_match',
	'find_site_id', 'find_url_404','find_url','find_url_exact_match',
	'FILTER_logic',
];

$findFilter = $lAdmin->InitFilter($arFilterFields);

$exactMatchFields = [
	'find_id_exact_match',
	'find_url_exact_match',
	'find_user_exact_match',
	'find_guest_id_exact_match',
	'find_session_id_exact_match',
	'find_ip_exact_match',
	'find_user_agent_exact_match',
	'find_country_exact_match',
	'find_region_exact_match',
	'find_city_exact_match',
	'find_stop_list_id_exact_match',
	'find_cookie_exact_match',
];
foreach ($exactMatchFields as $field)
{
	$findFilter[$field] = ($findFilter[$field] == 'Y') ? 'Y' : 'N';
}


AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'ID' => $findFilter['find_id'],
	'SITE_ID' => $findFilter['find_site_id'],
	'URL' => $findFilter['find_url'],
	'URL_404' => $findFilter['find_url_404'],
	'USER' => $findFilter['find_user'],
	'NEW_GUEST' => $findFilter['find_new_guest'],
	'REGISTERED' => $findFilter['find_registered'],
	'GUEST_ID' => $findFilter['find_guest_id'],
	'SESSION_ID' => $findFilter['find_session_id'],
	'DATE_1' => $findFilter['find_date1'],
	'DATE_2' => $findFilter['find_date2'],
	'IP' => $findFilter['find_ip'],
	'USER_AGENT' => $findFilter['find_user_agent'],
	'COUNTRY' => $findFilter['find_country'],
	'COUNTRY_ID' => $findFilter['find_country_id'],
	'REGION' => $findFilter['find_region'],
	'CITY' => $findFilter['find_city'],
	'CITY_ID' => $findFilter['find_city_id'],
	'STOP' => $findFilter['find_stop'],
	'STOP_LIST_ID' => $findFilter['find_stop_list_id'],
	'COOKIE' => $findFilter['find_cookie'],

	'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'],
	'URL_EXACT_MATCH' => $findFilter['find_url_exact_match'],
	'USER_EXACT_MATCH' => $findFilter['find_user_exact_match'],
	'GUEST_ID_EXACT_MATCH' => $findFilter['find_guest_id_exact_match'],
	'SESSION_ID_EXACT_MATCH' => $findFilter['find_session_id_exact_match'],
	'IP_EXACT_MATCH' => $findFilter['find_ip_exact_match'],
	'USER_AGENT_EXACT_MATCH' => $findFilter['find_user_agent_exact_match'],
	'COUNTRY_EXACT_MATCH' => $findFilter['find_country_exact_match'],
	'COUNTRY_ID_EXACT_MATCH' => $findFilter['find_country_exact_match'],
	'REGION_EXACT_MATCH' => $findFilter['find_region_exact_match'],
	'CITY_EXACT_MATCH' => $findFilter['find_city_exact_match'],
	'CITY_ID_EXACT_MATCH' => $findFilter['find_city_exact_match'],
	'STOP_LIST_ID_EXACT_MATCH' => $findFilter['find_stop_list_id_exact_match'],
	'COOKIE_EXACT_MATCH' => $findFilter['find_cookie_exact_match'],
];

global $by, $order;

$rsData = CHit::GetList($by, $order, $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_HIT_PAGES')));

$arHeaders = [];

$arHeaders[] = ['id' => 'ID', 'content' => 'ID', 'sort' => 's_id', 'default' => true,];

$arHeaders[] = ['id' => 'SESSION_ID', 'content' => GetMessage('STAT_SESSION'), 'sort' => 's_session_id', 'default' => false,];
$arHeaders[] = ['id' => 'DATE_HIT', 'content' => GetMessage('STAT_DATE'), 'sort' => 's_date_hit', 'default' => true,];
$arHeaders[] = ['id' => 'USER_ID', 'content' => GetMessage('STAT_USER'), 'sort' => 's_user_id', 'default' => true,];
$arHeaders[] = ['id' => 'GUEST_ID', 'content' => GetMessage('STAT_GUEST_ID'), 'sort' => 's_guest_id', 'default' => false,];
$arHeaders[] = ['id' => 'IP', 'content' => GetMessage('STAT_IP'), 'sort' => 's_ip', 'default' => true,];
$arHeaders[] = ['id' => 'COUNTRY_ID', 'content' => GetMessage('STAT_COUNTRY'), 'sort' => 's_country_id', 'default' => true,];
$arHeaders[] = ['id' => 'REGION_NAME', 'content' => GetMessage('STAT_REGION'), 'sort' => 's_region_name', 'default' => false,];
$arHeaders[] = ['id' => 'CITY_ID', 'content' => GetMessage('STAT_CITY'), 'sort' => 's_country_id', 'default' => true,];
$arHeaders[] = ['id' => 'URL', 'content' => GetMessage('STAT_PAGE'), 'sort' => 's_url', 'default' => true,];
$arHeaders[] = ['id' => 'SITE_ID', 'content' => GetMessage('STAT_SITE'), 'sort' => 's_site_id', 'default' => false,];

$lAdmin->AddHeaders($arHeaders);

$arrUsers = [];

while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	if ($request->get('HIT_ID') == $arRes['ID'])
	{
		$row->AddViewField('ID', '<span class="stat_attention">' . $arRes['ID'] . '</span>');
	}

	$str = '';
	if ($arRes['USER_ID'] > 0) :
		if ($arRes['LOGIN'] <> '') :
			$str .= '[<a title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&amp;ID=' . $arRes['USER_ID'] . '">' . $arRes['USER_ID'] . '</a>] (' . $arRes['LOGIN'] . ') ' . $arRes['USER_NAME'] . '';
		else :
			if (!in_array($arRes['USER_ID'], array_keys($arrUsers)))
			{
				$rsUser = CUser::GetByID($arRes['USER_ID']);
				$arUser = $rsUser->GetNext();
				$LOGIN = $arUser['LOGIN'];
				$USER_NAME = $arUser['NAME'] . ' ' . $arUser['LAST_NAME'];
				$arrUsers[$arRes['USER_ID']]['USER_NAME'] = $USER_NAME;
				$arrUsers[$arRes['USER_ID']]['LOGIN'] = $LOGIN;
			}
			else
			{
				$USER_NAME = $arrUsers[$arRes['USER_ID']]['USER_NAME'];
				$LOGIN = $arrUsers[$arRes['USER_ID']]['LOGIN'];
			}
			$str .= '[<a title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&amp;ID=' . $arRes['USER_ID'] . '">' . $arRes['USER_ID'] . '</a>]&nbsp;';
			if ($LOGIN <> '') :
				$str .= '(' . $LOGIN . ') ' . $USER_NAME . '';
			endif;
		endif;
			$str .= ($arRes['USER_AUTH'] != 'Y' ? '<br><nobr><span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span></nobr>' : '');
	else:
		$str .= GetMessage('STAT_NOT_REGISTERED');
	endif;
	$row->AddViewField('USER_ID', $str);

	$row->AddViewField('IP', GetWhoisLink($arRes['IP']));

	$str = '<a title="' . GetMessage('STAT_VIEW_SESSION_LIST') . '" href="guest_list.php?lang=' . LANG . '&amp;find_id=' . $arRes['GUEST_ID'] . '&amp;find_id_exact_match=Y&amp;set_filter=Y">' . $arRes['GUEST_ID'] . '</a>';
	$row->AddViewField('GUEST_ID', $str);

	$str = '<a href="session_list.php?lang=' . LANG . '&amp;find_id=' . $arRes['SESSION_ID'] . '&amp;find_id_exact_match=Y&amp;set_filter=Y">' . $arRes['SESSION_ID'] . '</a>';
	$row->AddViewField('SESSION_ID', $str);

	if ($arRes['CITY_ID'] <> '')
	{
		$row->AddViewField('CITY_ID', '[' . $arRes['CITY_ID'] . '] ' . $arRes['CITY_NAME']);
	}

	$row->AddViewField('', $str);
	$row->AddViewField('URL', StatAdminListFormatURL($arRes['URL'], [
		'new_window' => false,
		'attention' => $arRes['URL_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	$arActions = [];

	$arActions[] = [
		'ICON' => 'list',
		'TEXT' => GetMessage('STAT_DETAIL'),
		'ACTION' => "javascript:CloseWaitWindow(); jsUtils.OpenWindow('hit_detail.php?lang=" . LANG . '&ID=' . $arRes['ID'] . "', '700', '550');",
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

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST', ['#STATISTIC_DAYS#' => COption::GetOptionString('statistic', 'HIT_DAYS')]));

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>

<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php $filter->Begin();?>

<tr>
	<td><?php echo GetMessage('STAT_F_LOGIN')?>:</td>
	<td><input type="text" name="find_user" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user'])?>"><?=ShowExactMatchCheckbox('find_user')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>


<tr>
	<td><?php echo GetMessage('STAT_F_ID')?>:</td>
	<td><input type="text" name="find_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_SESSION')?>:</td>
	<td><input type="text" name="find_session_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_session_id'])?>"><?=ShowExactMatchCheckbox('find_session_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_DATE') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_GUEST_ID')?>:</td>
	<td><input type="text" name="find_guest_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_guest_id'])?>"><?=ShowExactMatchCheckbox('find_guest_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_AUTH')?>:</td>
	<td><?php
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
	<td><?php echo GetMessage('STAT_F_COUNTRY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_country_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_country_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_country" size="50" value="<?php echo htmlspecialcharsbx($findFilter['find_country'])?>"><?php echo ShowExactMatchCheckbox('find_country')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_REGION')?>:</td>
	<td><input type="text" name="find_region" size="50" value="<?php echo htmlspecialcharsbx($findFilter['find_region'])?>"><?php echo ShowExactMatchCheckbox('find_region')?>&nbsp;<?php echo ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_CITY')?>:</td>
	<td valign="center">
		[&nbsp;<input type="text" name="find_city_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_city_id'])?>">&nbsp;]&nbsp;&nbsp;&nbsp;<input type="text" name="find_city" size="50" value="<?php echo htmlspecialcharsbx($findFilter['find_city'])?>"><?php echo ShowExactMatchCheckbox('find_city')?>&nbsp;<?php echo ShowFilterLogicHelp()?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_USER_AGENT')?>:</td>
	<td><input type="text" name="find_user_agent" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user_agent'])?>"><?=ShowExactMatchCheckbox('find_user_agent')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>Cookie:</td>
	<td><input type="text" name="find_cookie" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_cookie'])?>"><?=ShowExactMatchCheckbox('find_cookie')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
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
	<td><?php echo GetMessage('STAT_F_PAGE')?>:</td>
	<td><?php
		echo SelectBoxFromArray('find_site_id', $arSiteDropdown, $findFilter['find_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_url_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_url_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_url" size="33" value="<?php echo htmlspecialcharsbx($findFilter['find_url'])?>"><?=ShowExactMatchCheckbox('find_url')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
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

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
