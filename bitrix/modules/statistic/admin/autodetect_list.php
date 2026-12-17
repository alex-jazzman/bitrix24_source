<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

$sTableID = 'tbl_autodetect_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'asc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

$statDB = CDatabase::GetModuleConnection('statistic');
IncludeModuleLangFile(__FILE__);

function checkIfBrowser($mask)
{
	$statDB = CDatabase::GetModuleConnection('statistic');
	$strSql = "
		SELECT
			count(ID) CNT
		FROM
			b_stat_browser
		WHERE
			upper('" . $statDB->ForSql($mask, 255) . "') like upper(USER_AGENT)
		and USER_AGENT is not null
		and " . $statDB->Length('USER_AGENT') . '>0
		';
	$z = $statDB->Query($strSql);
	$zr = $z->Fetch();
	return $zr['CNT'] > 0;
}

function checkIfSearcher($mask)
{
	$statDB = CDatabase::GetModuleConnection('statistic');
	$connection = $statDB->getConnection();
	$sqlHelper = $connection->getSqlHelper();
	// Preserve the legacy pattern: UPPER('mask') LIKE CONCAT('%', USER_AGENT, '%').
	// ExpressionField runs through sprintf, so literal % in the escaped mask is doubled.
	$maskForSprintf = str_replace('%', '%%', $sqlHelper->forSql($mask, 255));
	$filter = \Bitrix\Main\ORM\Query\Query::filter()
		->whereExpr("upper('" . $maskForSprintf . "') like " . $sqlHelper->getConcatFunction("'%%'", '%s', "'%%'"), ['USER_AGENT'])
		->whereNotNull('USER_AGENT')
		->whereExpr('length(%s) > 0', ['USER_AGENT'])
	;

	return \Bitrix\Statistic\SearcherTable::getCount($filter) > 0;
}

function addAsBrowser($mask)
{
	$statDB = CDatabase::GetModuleConnection('statistic');
	if (!checkIfBrowser($mask) && !checkIfSearcher($mask))
	{
		$arFields = [
			'USER_AGENT' => "'%" . $statDB->ForSql($mask, 255) . "%'",
		];
		$statDB->Insert('b_stat_browser', $arFields);
		return 1;
	}
	else
	{
		return 0;
	}
}

function addAsSearcher($mask)
{
	if (!checkIfBrowser($mask) && !checkIfSearcher($mask))
	{
		// legacy stored NAME/USER_AGENT truncated to 255; TextField USER_AGENT has no size cap
		$mask = mb_substr((string)$mask, 0, 255);
		\Bitrix\Statistic\SearcherTable::add([
			'ACTIVE' => 'Y',
			'SAVE_STATISTIC' => 'Y',
			'NAME' => $mask,
			'USER_AGENT' => $mask,
		]);
		return 1;
	}
	else
	{
		return 0;
	}
}

$added_browsers = 0;
$added_searchers = 0;

if ($STAT_RIGHT >= 'W' && check_bitrix_sessid())
{
	if ($lAdmin->EditAction())
	{
		// $_POST is sanitized by EditAction, the request copy is not
		foreach (is_array($_POST['FIELDS'] ?? null) ? $_POST['FIELDS'] : [] as $ID => $arFields)
		{
			if ($arFields['type'] === 'b')
			{
				$added_browsers += addAsBrowser($arFields['FAKE_MASK']);
			}
			elseif ($arFields['type'] === 's')
			{
				$added_searchers += addAsSearcher($arFields['FAKE_MASK']);
			}
		}
	}
	elseif ($arID = $lAdmin->GroupAction())
	{
		foreach ($arID as $ID)
		{
			if ($ID == '')
			{
				continue;
			}
			switch ($_REQUEST['action'])
			{
			case 'add_as_searcher':
				$added_searchers += addAsSearcher($_REQUEST['mask']);
				break;
			case 'add_as_browser':
				$added_browsers += addAsBrowser($_REQUEST['mask']);
				break;
			}
		}
	}

	$lAdmin->BeginPrologContent();
	CAdminMessage::ShowMessage([
		'DETAILS' => GetMessage('STAT_ADDED_SEARCHERS') . ' <b>' . $added_searchers . '</b><br>' . GetMessage('STAT_ADDED_BROWSERS') . ' <b>' . $added_browsers . '</b>',
		'HTML' => true,
		'TYPE' => 'OK',
	]);
	$lAdmin->EndPrologContent();
}


$arrExactMatch = [
	'USER_AGENT_EXACT_MATCH' => 'find_user_agent_exact_match',
];
$FilterArr = [
	'find_last',
	'find_user_agent',
	'find_counter1',
	'find_counter2',
];
$arFilterFields = array_merge($FilterArr, array_values($arrExactMatch));

$findFilter = $lAdmin->InitFilter($arFilterFields);

$arFilter = [
	'LAST' => $findFilter['find_last'],
	'USER_AGENT' => $findFilter['find_user_agent'],
	'COUNTER1' => $findFilter['find_counter1'],
	'COUNTER2' => $findFilter['find_counter2'],
];
foreach ($arrExactMatch as $filterKey => $field)
{
	$arFilter[$filterKey] = $findFilter[$field];
}

$rsData = CAutoDetect::GetList('', '', $arFilter);

$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();
$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_USER_AGENT_PAGES')));

$lAdmin->AddHeaders([
	[
		'id' => 'USER_AGENT',
		'content' => GetMessage('STAT_USER_AGENT'),
		'sort' => '',
		'default' => true,
	],
	[
		'id' => 'COUNTER',
		'content' => GetMessage('STAT_SESSIONS'),
		'sort' => '',
		'default' => true,
		'align' => 'right',
	],
	[
		'id' => 'FAKE_MASK',
		'content' => GetMessage('STAT_MASK'),
		'sort' => '',
		'default' => true,
	],
	[
		'id' => 'FAKE_SRCH_S',
		'content' => GetMessage('STAT_SEARCHER'),
		'align' => 'center',
		'default' => true,
	],
	[
		'id' => 'FAKE_SRCH_B',
		'content' => GetMessage('STAT_BROWSER'),
		'align' => 'center',
		'default' => true,
	],
]);

$i = 0;
while ($arRes = $rsData->GetNext())
{
	$arRes['ID'] = $i++;
	$arRes['FAKE_MASK'] = preg_replace("/[0-9\\\'\"]/", '_', $arRes['USER_AGENT']);

	$row = $lAdmin->AddRow($arRes['ID'], $arRes);

	$row->AddViewField('COUNTER', '<a title="' . GetMessage('STAT_SESS_LIST') . '" href="/bitrix/admin/session_list.php?lang=' . LANGUAGE_ID . '&find_user_agent=' . urlencode('"' . str_replace(['\\', "\'", '"'], '_', $arRes['USER_AGENT']) . '"') . '&set_filter=Y">' . $arRes['COUNTER'] . '</a>');
	$row->AddInputField('FAKE_MASK', ['size' => 35]);
	$row->AddEditField('FAKE_SRCH_S', '<input type="radio" name="' . htmlspecialcharsbx('FIELDS[' . $arRes['ID'] . '][type]') . '" value="s" checked> ');
	$row->AddEditField('FAKE_SRCH_B', '<input type="radio" name="' . htmlspecialcharsbx('FIELDS[' . $arRes['ID'] . '][type]') . '" value="b"> ');

	$arActions = [
		[
			'TEXT' => GetMessage('STAT_ADD_AS_SEARCHER'),
			'ACTION' => $lAdmin->ActionDoGroup($arRes['ID'], 'add_as_searcher', '&mask=' . urlencode($arRes['FAKE_MASK']))
		],
		[
			'TEXT' => GetMessage('STAT_ADD_AS_BROWSER'),
			'ACTION' => $lAdmin->ActionDoGroup($arRes['ID'], 'add_as_browser', '&mask=' . urlencode($arRes['FAKE_MASK']))
		],
	];
	$row->AddActions($arActions);
}

$lAdmin->AddFooter([
	[
		'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
		'value' => $rsData->SelectedRowsCount(),
	],
	[
		'counter' => true,
		'title' => GetMessage('MAIN_ADMIN_LIST_CHECKED'),
		'value' => '0',
	],
]);
$lAdmin->AddGroupActionTable(
	[
	],
	[
		'disable_action_target' => true,
	]
);

$lAdmin->CheckListMode();


$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>
<a name="tb"></a>
<form name="form1" method="GET" action="<?=$APPLICATION->GetCurPage()?>?">
<?php
$oFilter = new CAdminFilter(
	$sTableID . '_filter',
	[
		GetMessage('STAT_FL_DAY'),
		GetMessage('STAT_FL_SESS'),
	]
);

$oFilter->Begin();
?>
<tr>
	<td nowrap><b><?php echo GetMessage('STAT_F_USER_AGENT')?></b></td>
	<td><input type="text" name="find_user_agent" size="28" value="<?php echo htmlspecialcharsbx($findFilter['find_user_agent'])?>"><?=ShowExactMatchCheckbox('find_user_agent')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>
		<?php echo GetMessage('STAT_F_LAST_DAY')?></td>
	<td>
		<?php
		$arr = ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']];
		echo SelectBoxFromArray('find_last', $arr, htmlspecialcharsbx($findFilter['find_last']), GetMessage('MAIN_ALL'));
		?></td>
</tr>
<tr>
	<td>
		<?php echo GetMessage('STAT_F_COUNTER')?></td>
	<td>
		<input type="text" name="find_counter1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_counter1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_counter2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_counter2'])?>"></td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage()]);
$oFilter->End();
?>
</form>

<?php
$lAdmin->DisplayList();
?>

<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
