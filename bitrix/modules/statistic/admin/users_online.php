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

$statDB = CDatabase::GetModuleConnection('statistic');
IncludeModuleLangFile(__FILE__);

$arDelay = [20,30,60,120,300];
$delay = intval($_REQUEST['delay']);

if ($delay > 0)
{
	$_SESSION['SESS_DELAY'] = $delay;
}
if (intval($_SESSION['SESS_DELAY']) > 0)
{
	$delay = intval($_SESSION['SESS_DELAY']);
}
if (!in_array($delay, $arDelay))
{
	$delay = 30;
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

$sTableID = 't_users_online';
/** @global $by string */
/** @global $order string */
$oSort = new CAdminSorting($sTableID, 's_session_time', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_ID'),
		GetMessage('STAT_F_GUEST_ID'),
		GetMessage('STAT_F_AUTH'),
		GetMessage('STAT_F_NEW_GUEST'),
		GetMessage('STAT_F_IP'),
		GetMessage('STAT_COUNTRY'),
		GetMessage('STAT_F_STOP'),
		GetMessage('STAT_F_STOP_LIST_ID'),
		GetMessage('STAT_F_HITS'),
		GetMessage('STAT_F_CAME_ADV'),
		GetMessage('STAT_F_ADV'),
		'referer1 / referer2',
		'referer3',
		GetMessage('STAT_F_ADV_BACK'),
		GetMessage('STAT_FIRST_FROM_PAGE'),
		GetMessage('STAT_F_URL_LAST'),
	]
);

$arFilterFields = [
	'find_id',
	'find_id_exact_match',
	'find_user',
	'find_guest_id',
	'find_guest_id_exact_match',
	'find_registered',
	'find_new_guest',
	'find_ip',
	'find_ip_exact_match',
	'find_country_id',
	'find_country',
	'find_country_exact_match',
	'find_stop',
	'find_stop_list_id',
	'find_stop_list_id_exact_match',
	'find_hits1',
	'find_hits2',
	'find_adv',
	'find_adv_id',
	'find_adv_id_exact_match',
	'find_referer1',
	'find_referer2',
	'find_referer12_exact_match',
	'find_referer3',
	'find_referer3_exact_match',
	'find_adv_back',
	'find_first_from',
	'find_first_from_exact_match',
	'find_last_site_id',
	'find_url_last_404',
	'find_url_last',
	'find_url_last_exact_match',
];

$findFilter = $lAdmin->InitFilter($arFilterFields);
if (!$findFilter)
{
	$findFilter = [];
}

$arFilter = [
	'ID' => $findFilter['find_id'],
	'USER' => $findFilter['find_user'],
	'NEW_GUEST' => $findFilter['find_new_guest'],
	'GUEST_ID' => $findFilter['find_guest_id'],
	'IP' => $findFilter['find_ip'],
	'REGISTERED' => $findFilter['find_registered'],
	'HITS1' => $findFilter['find_hits1'],
	'HITS2' => $findFilter['find_hits2'],
	'ADV' => $findFilter['find_adv'],
	'ADV_ID' => $findFilter['find_adv_id'],
	'ADV_BACK' => $findFilter['find_adv_back'],
	'REFERER1' => $findFilter['find_referer1'],
	'REFERER2' => $findFilter['find_referer2'],
	'REFERER3' => $findFilter['find_referer3'],
	'COUNTRY_ID' => $findFilter['find_country_id'],
	'COUNTRY' => $findFilter['find_country'],
	'STOP' => $findFilter['find_stop'],
	'STOP_LIST_ID' => $findFilter['find_stop_list_id'],
	'FIRST_URL_FROM' => $findFilter['find_first_from'],
	'LAST_SITE_ID' => $findFilter['find_last_site_id'],
	'URL_LAST' => $findFilter['find_url_last'],
	'URL_LAST_404' => $findFilter['find_url_last_404'],
	'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'] == 'Y' ? 'Y' : 'N',
	'USER_EXACT_MATCH' => $findFilter['find_user_exact_match'] == 'Y' ? 'Y' : 'N',
	'GUEST_ID_EXACT_MATCH' => $findFilter['find_guest_id_exact_match'] == 'Y' ? 'Y' : 'N',
	'IP_EXACT_MATCH' => $findFilter['find_ip_exact_match'] == 'Y' ? 'Y' : 'N',
	'ADV_ID_EXACT_MATCH' => $findFilter['find_adv_id_exact_match'] == 'Y' ? 'Y' : 'N',
	'REFERER1_EXACT_MATCH' => $findFilter['find_referer12_exact_match'] == 'Y' ? 'Y' : 'N',
	'REFERER2_EXACT_MATCH' => $findFilter['find_referer12_exact_match'] == 'Y' ? 'Y' : 'N',
	'REFERER3_EXACT_MATCH' => $findFilter['find_referer3_exact_match'] == 'Y' ? 'Y' : 'N',
	'USER_AGENT_EXACT_MATCH' => $findFilter['find_user_agent_exact_match'] == 'Y' ? 'Y' : 'N',
	'COUNTRY_EXACT_MATCH' => $findFilter['find_country_exact_match'] == 'Y' ? 'Y' : 'N',
	'COUNTRY_ID_EXACT_MATCH' => $findFilter['find_country_exact_match'] == 'Y' ? 'Y' : 'N',
	'STOP_LIST_ID_EXACT_MATCH' => $findFilter['find_stop_list_id_exact_match'] == 'Y' ? 'Y' : 'N',
	'URL_LAST_EXACT_MATCH' => $findFilter['find_url_last_exact_match'] == 'Y' ? 'Y' : 'N',
	'FIRST_URL_FROM_EXACT_MATCH' => $findFilter['find_first_from_exact_match'] == 'Y' ? 'Y' : 'N',
];

$guest_count = 0;
$session_count = 0;
$rsData = CUserOnline::GetList($guest_count, $session_count, [$by => $order], $arFilter);

$lAdmin->onLoadScript = "BX.adminPanel.setTitle('" . GetMessageJS('STAT_TITLE', [
	'#SESSIONS#' => $session_count,
	'#GUESTS#' => $guest_count,
]) . "');";

$APPLICATION->SetTitle(GetMessage('STAT_TITLE', [
	'#SESSIONS#' => $session_count,
	'#GUESTS#' => $guest_count,
]));

$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_USERS_PAGES')));

$arHeaders = [
	[
		'id' => 'ID',
		'content' => GetMessage('STAT_VIEW_SESSION'),
		'default' => false,
		'sort' => 's_id',
	],
	[
		'id' => 'ADV_ID',
		'content' => GetMessage('STAT_VIEW_ADV'),
		'default' => true,
		'sort' => 's_adv_id',
	],
	[
		'id' => 'HITS',
		'content' => GetMessage('STAT_HITS'),
		'default' => true,
		'sort' => 's_hits',
	],
	[
		'id' => 'SESSION_TIME',
		'content' => GetMessage('STAT_SESSION_TIME'),
		'default' => true,
		'sort' => 's_session_time',
	],
	[
		'id' => 'LAST_USER_ID',
		'content' => GetMessage('STAT_USER'),
		'default' => true,
		'sort' => 's_guest_id',
	],
	[
		'id' => 'IP_LAST',
		'content' => GetMessage('STAT_IP'),
		'default' => true,
		'sort' => 's_ip',
	],
	[
		'id' => 'COUNTRY_ID',
		'content' => GetMessage('STAT_COUNTRY'),
		'default' => true,
		'sort' => 's_country_id',
	],
	[
		'id' => 'REGION_NAME',
		'content' => GetMessage('STAT_REGION'),
		'default' => false,
	],
	[
		'id' => 'CITY_ID',
		'content' => GetMessage('STAT_CITY'),
		'default' => true,
	],
	[
		'id' => 'URL_LAST',
		'content' => GetMessage('STAT_LAST_TO_PAGE'),
		'default' => true,
		'sort' => 's_url_last',
	],
	[
		'id' => 'FIRST_URL_FROM',
		'content' => GetMessage('STAT_FIRST_FROM_PAGE'),
		'default' => true,
	],
	[
		'id' => 'URL_FROM',
		'content' => GetMessage('STAT_LAST_FROM_PAGE'),
		'default' => false,
	],
];

$lAdmin->AddHeaders($arHeaders);

$arrUsers = [];
while ($arRes = $rsData->Fetch())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	$str = '<a target="_blank" title="' . GetMessage('STAT_VIEW_SESSION') . '" href="' . htmlspecialcharsbx((string)(new Uri('session_list.php'))->addParams([
		'lang' => LANGUAGE_ID,
		'find_id' => $arRes['ID'],
		'find_id_exact_match' => 'Y',
		'set_filter' => 'Y',
	])) . '">' . htmlspecialcharsEx($arRes['ID']) . '</a>';
	$row->AddViewField('ID', $str);

	if ($arRes['ADV_ID'] > 0)
	{
		$str = '[<a title="' . GetMessage('STAT_VIEW_ADV') . '" href="' . htmlspecialcharsbx((string)(new Uri('adv_list.php'))->addParams([
			'lang' => LANGUAGE_ID,
			'find_id' => $arRes['ADV_ID'],
			'find_id_exact_match' => 'Y',
			'set_filter' => 'Y',
		])) . '">' . htmlspecialcharsEx($arRes['ADV_ID']) . '</a>]';

		$str .= ($arRes['ADV_BACK'] == 'Y' ? '* ' : ' ');

		if ($arRes['REFERER1'] != '')
		{
			$str .= ' / <a title="' . GetMessage('STAT_VIEW_REFERER_1') . '" href="' . htmlspecialcharsbx((string)(new Uri('session_list.php'))->addParams([
				'lang' => LANGUAGE_ID,
				'find_referer1' => '"' . $arRes['REFERER1'] . '"',
				'find_referer1_exact_match' => 'Y',
				'set_filter' => 'Y',
			])) . '">' . htmlspecialcharsEx($arRes['REFERER1']) . '</a>';
		}

		if ($arRes['REFERER2'] != '')
		{
			$str .= ' / <a title="' . GetMessage('STAT_VIEW_REFERER_2') . '" href="' . htmlspecialcharsbx((string)(new Uri('session_list.php'))->addParams([
				'lang' => LANGUAGE_ID,
				'find_referer2' => '"' . $arRes['REFERER2'] . '"',
				'find_referer2_exact_match' => 'Y',
				'set_filter' => 'Y',
			])) . '">' . htmlspecialcharsEx($arRes['REFERER2']) . '</a>';
		}

		if ($arRes['REFERER3'] != '')
		{
			$str .= ' / <a title="' . GetMessage('STAT_VIEW_REFERER_3') . '" href="' . htmlspecialcharsbx((string)(new Uri('session_list.php'))->addParams([
				'lang' => LANGUAGE_ID,
				'find_referer3' => '"' . $arRes['REFERER3'] . '"',
				'find_referer3_exact_match' => 'Y',
				'set_filter' => 'Y',
			])) . '">' . htmlspecialcharsEx($arRes['REFERER3']) . '</a>';
		}

		$row->AddViewField('ADV_ID', $str);
	}

	$str = '';
	if ($arRes['LAST_USER_ID'] > 0)
	{
		$str .= '[<a target="_blank" title="' . GetMessage('STAT_EDIT_USER') . '" href="' . htmlspecialcharsbx((string)(new Uri('user_edit.php'))->addParams([
			'lang' => LANGUAGE_ID,
			'ID' => $arRes['LAST_USER_ID'],
		])) . '">' . htmlspecialcharsEx($arRes['LAST_USER_ID']) . '</a>]';

		if (!array_key_exists($arRes['LAST_USER_ID'], $arrUsers))
		{
			$rsUser = CUser::GetByID($arRes['LAST_USER_ID']);
			$arUser = $rsUser->GetNext();
			$arrUsers[$arRes['LAST_USER_ID']] = [
				'USER_NAME' => $arUser['NAME'] . ' ' . $arUser['LAST_NAME'],
				'LOGIN' => $arUser['LOGIN'],
			];
		}
		$USER_NAME = $arrUsers[$arRes['LAST_USER_ID']]['USER_NAME'];
		$LOGIN = $arrUsers[$arRes['LAST_USER_ID']]['LOGIN'];

		if ($LOGIN <> '')
		{
			$str .= ' (' . $LOGIN . ')' . $USER_NAME;
		}

		if ($arRes['USER_AUTH'] != 'Y')
		{
			$str .= '<br><span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span>';
		}
	}
	else
	{
		$str .= GetMessage('STAT_NOT_REGISTERED');
		if ($arRes['STOP_LIST_ID'] > 0)
		{
			$str .= '<br><span class="stat_attention">' . GetMessage('STAT_STOP') . '</span>';
		}
	}

	$str .= '<br>';
	if ($arRes['NEW_GUEST'] == 'Y')
	{
		$str .= '<span class="stat_newguest">' . GetMessage('STAT_NEW_GUEST') . '</span>';
	}
	else
	{
		$str .= '<span class="stat_oldguest">' . GetMessage('STAT_OLD_GUEST') . '</span>';
	}

	$str .= '&nbsp;[<a href="' . htmlspecialcharsbx((string)(new Uri('guest_list.php'))->addParams([
		'lang' => LANGUAGE_ID,
		'find_id' => $arRes['GUEST_ID'],
		'find_id_exact_match' => 'Y',
		'set_filter' => 'Y',
	])) . '">' . htmlspecialcharsEx($arRes['GUEST_ID']) . '</a>]';

	$row->AddViewField('LAST_USER_ID', $str);

	$row->AddViewField('URL_LAST', StatAdminListFormatURL($arRes['URL_LAST'], [
		'new_window' => true,
		'attention' => $arRes['URL_LAST_404'] == 'Y',
		'max_display_chars' => 'default',
		'chars_per_line' => 'default',
		'kill_sessid' => $STAT_RIGHT < 'W',
	]));

	if ($arRes['URL_FROM'] != '')
	{
		$row->AddViewField('URL_FROM', StatAdminListFormatURL($arRes['URL_FROM'], [
			'new_window' => true,
			'max_display_chars' => 'default',
			'chars_per_line' => 'default',
			'kill_sessid' => $STAT_RIGHT < 'W',
		]));
	}

	if ($arRes['FIRST_URL_FROM'] != '')
	{
		$row->AddViewField('FIRST_URL_FROM', StatAdminListFormatURL($arRes['FIRST_URL_FROM'], [
			'new_window' => true,
			'max_display_chars' => 'default',
			'chars_per_line' => 'default',
			'kill_sessid' => $STAT_RIGHT < 'W',
		]));
	}

	$row->AddViewField('HITS', '<a href="' . htmlspecialcharsbx((string)(new Uri('hit_list.php'))->addParams([
		'lang' => LANGUAGE_ID,
		'find_guest_id' => $arRes['GUEST_ID'],
		'find_guest_id_exact_match' => 'Y',
		'set_filter' => 'Y',
	])) . '">' . htmlspecialcharsEx($arRes['HITS']) . '</a>');

	$row->AddViewField('IP_LAST', GetWhoisLink($arRes['IP_LAST']));

	if ($arRes['COUNTRY_ID'] != '')
	{
		$row->AddViewField('COUNTRY_ID', htmlspecialcharsEx('[' . $arRes['COUNTRY_ID'] . '] ' . $arRes['COUNTRY_NAME']));
	}

	if ($arRes['CITY_ID'] > 0)
	{
		$row->AddViewField('CITY_ID', htmlspecialcharsEx('[' . $arRes['CITY_ID'] . '] ' . $arRes['CITY_NAME']));
	}

	$str = '';
	$duration = $arRes['SESSION_TIME'];
	$hours = intval($duration / 3600);
	if ($hours > 0)
	{
		$str .= $hours . '&nbsp;' . GetMessage('STAT_HOUR') . ' ';
		$duration = $duration - $hours * 3600;
	}
	$str .= intval($duration / 60) . '&nbsp;' . GetMessage('STAT_MIN') . ' ';
	$str .= intval($duration % 60) . '&nbsp;' . GetMessage('STAT_SEC');

	$row->AddViewField('SESSION_TIME', $str);

	$arr = explode('.', $arRes['IP_LAST'], 4);
	$arActions = [
		[
			'ICON' => 'list',
			'TEXT' => GetMessage('STAT_DETAIL'),
			'ACTION' => "javascript:jsUtils.OpenWindow('" . CUtil::JSEscape((string)(new Uri('guest_detail.php'))->addParams([
				'lang' => LANGUAGE_ID,
				'ID' => $arRes['GUEST_ID'],
			])) . "', '700', '550');",
			'DEFAULT' => 'Y',
		],
		['SEPARATOR' => true],
		[
			'ICON' => 'delete',
			'TITLE' => GetMessage('STAT_ADD_TO_STOPLIST_TITLE'),
			'TEXT' => GetMessage('STAT_STOP'),
			'ACTION' => $lAdmin->ActionRedirect((string)(new Uri('stoplist_edit.php'))->addParams([
				'lang' => LANGUAGE_ID,
				'net1' => $arr[0],
				'net2' => $arr[1],
				'net3' => $arr[2],
				'net4' => $arr[3],
			])),
		],
	];
	$row->AddActions($arActions);
}

$lAdmin->AddFooter([
	[
		'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
		'value' => $rsData->SelectedRowsCount()
	],
]);

$lAdmin->BeginPrologContent();?>

<p><?=GetMessage('STAT_REFRESH_TIME');?>
<?php
	foreach ($arDelay as $value)
	{
		if ($value != $delay)
		{
			?> <a target="_top" href="javascript:Refresh(<?php echo $value?>);"><?php echo $value?></a> / <?php
		}
		else
		{
			?> <?php echo $value ?> / <?php
		}
	}
	echo GetMessage('STAT_SEC');
?>
&nbsp;/&nbsp;<a target="_top" href="javascript:Refresh(<?=$delay?>);"><?=GetMessage('STAT_REFRESH');?></a>

&nbsp;(<span id="counter"><?=$delay;?></span>)
</p>
<?php
$lAdmin->EndPrologContent();

$lAdmin->AddAdminContextMenu();
$lAdmin->CheckListMode();

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';?>

<script>
var timeID = null;
var timeCounterID = null;

function Refresh(delay)
{
	delay = parseInt(delay);
	if (delay <= 0)
		delay = 30;
	if (timeID) clearTimeout(timeID);
	if (timeCounterID) clearTimeout(timeCounterID);
	<?=$sTableID?>.GetAdminList('/bitrix/admin/users_online.php?delay='+delay+'&lang=<?=LANG?>');
	timeID = setTimeout('Refresh('+delay+')', delay*1000);
	timeCounterID = setTimeout('ShowCounter('+delay+')',950);
}

function ShowCounter(counter)
{
	document.getElementById("counter").innerHTML = counter;
	if(counter == 0)
		return;
	counter--;
	timeCounterID = setTimeout('ShowCounter('+counter+')', 950);
}

timeID = setTimeout('Refresh("<?php echo $delay?>")',<?php echo $delay?>000);
BX.ready(function(){ShowCounter(<?php echo $delay?>);});

</script>
<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$filter->Begin();
$arrYN = [
	'reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')],
	'reference_id' => ['Y','N']
];
?>

<tr>
	<td><?php echo GetMessage('STAT_F_USER')?>:</td>
	<td><input type="text" name="find_user" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_user'])?>"><?=ShowExactMatchCheckbox('find_user')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_ID')?>:</td>
	<td><input type="text" name="find_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_GUEST_ID')?>:</td>
	<td><input type="text" name="find_guest_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_guest_id'])?>"><?=ShowExactMatchCheckbox('find_guest_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_AUTH')?>:</td>
	<td><?php echo SelectBoxFromArray('find_registered', $arrYN, $findFilter['find_registered'], GetMessage('MAIN_ALL'));?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_NEW_GUEST')?>:</td>
	<td><?php
		$arr = [
			'reference' => [GetMessage('STAT_NEW_GUEST_1'), GetMessage('STAT_OLD_GUEST_1')],
			'reference_id' => ['Y', 'N']
		];
		echo SelectBoxFromArray('find_new_guest', $arr, $findFilter['find_new_guest'], GetMessage('MAIN_ALL'));
	?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_IP')?>:</td>
	<td><input type="text" name="find_ip" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_ip'])?>"><?=ShowExactMatchCheckbox('find_ip')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_COUNTRY')?>:</td>
	<td>[&nbsp;<input type="text" name="find_country_id" size="5" value="<?php echo htmlspecialcharsbx($findFilter['find_country_id'])?>">&nbsp;]<?php
		?>&nbsp;<input type="text" name="find_country" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_country'])?>"><?=ShowExactMatchCheckbox('find_country')?>&nbsp;<?=ShowFilterLogicHelp()?>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_STOP')?>:</td>
	<td><?php echo SelectBoxFromArray('find_stop', $arrYN, $findFilter['find_stop'], GetMessage('MAIN_ALL'));?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_STOP_LIST_ID')?>:</td>
	<td><input type="text" name="find_stop_list_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_stop_list_id'])?>"><?=ShowExactMatchCheckbox('find_stop_list_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_HITS')?>:</td>
	<td><input type="text" name="find_hits1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_hits2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_hits2'])?>"></td>
</tr>

<tr>
	<td><?php echo GetMessage('STAT_F_CAME_ADV')?>:</td>
	<td><?php echo SelectBoxFromArray('find_adv', $arrYN, htmlspecialcharsbx($findFilter['find_adv']), GetMessage('MAIN_ALL'));?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_ADV')?>:</td>
	<td><input type="text" name="find_adv_id" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_adv_id'])?>"><?=ShowExactMatchCheckbox('find_adv_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>referer1 / referer2:</td>
	<td><input type="text" name="find_referer1" size="14" value="<?php echo htmlspecialcharsbx($findFilter['find_referer1'])?>">&nbsp;/&nbsp;<input type="text" name="find_referer2" size="14" value="<?php echo htmlspecialcharsbx($findFilter['find_referer2'])?>"><?=ShowExactMatchCheckbox('find_referer12')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>referer3:</td>
	<td><input type="text" name="find_referer3" size="30" value="<?php echo htmlspecialcharsbx($findFilter['find_referer3'])?>"><?=ShowExactMatchCheckbox('find_referer3')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_ADV_BACK')?>:</td>
	<td><?php echo SelectBoxFromArray('find_adv_back', $arrYN, $findFilter['find_adv_back'], GetMessage('MAIN_ALL'));?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_FIRST_FROM_PAGE')?>:</td>
	<td><input type="text" name="find_first_from" size="34" value="<?php echo htmlspecialcharsbx($findFilter['find_first_from'])?>"><?=ShowExactMatchCheckbox('find_first_from')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_URL_LAST')?>:</td>
	<td><?php
		echo SelectBoxFromArray('find_last_site_id', $arSiteDropdown, $findFilter['find_last_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_url_last_404', $arr, $findFilter['find_url_last_404'], GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_url_last" size="34" value="<?php echo htmlspecialcharsbx($findFilter['find_url_last'])?>"><?=ShowExactMatchCheckbox('find_url_last')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<?php
$filter->Buttons([
	'table_id' => $sTableID,
	'url' => $APPLICATION->GetCurPage(),
	'form' => 'form1',
]);
$filter->End();?>
</form>

<?php
$lAdmin->DisplayList();

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
