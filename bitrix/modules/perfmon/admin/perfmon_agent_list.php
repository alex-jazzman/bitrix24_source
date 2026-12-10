<?php
use Bitrix\Main\Loader;

define('ADMIN_MODULE_NAME', 'perfmon');
define('PERFMON_STOP', true);
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */
/** @var CDatabase $DB */
/** @var CUser $USER */
Loader::includeModule('perfmon');
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/perfmon/prolog.php';

IncludeModuleLangFile(__FILE__);

$RIGHT = CMain::GetGroupRight('perfmon');
if ($RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

/** @var \Bitrix\Main\HttpRequest $request */
$request = \Bitrix\Main\Context::getCurrent()->getRequest();

$sTableID = 'tbl_perfmon_agent_list';
$oSort = new CAdminSorting($sTableID, 'ID', 'desc');
$by = mb_strtoupper($oSort->getField());
$order = mb_strtoupper($oSort->getOrder());
$lAdmin = new CAdminList($sTableID, $oSort);

$FilterArr = [
	'find',
	'find_type',
	'find_hit_id',
	'find_agent_name',
	'find_module_id',
	'find_id',
];

$currentFilter = $lAdmin->InitFilter($FilterArr);
foreach ($FilterArr as $fieldName)
{
	$currentFilter[$fieldName] = ($currentFilter[$fieldName] ?? '');
}

$arFilter = [
	'=HIT_ID' => ($currentFilter['find'] != '' && $currentFilter['find_type'] == 'hit_id' ? $currentFilter['find'] : $currentFilter['find_hit_id']),
	'AGENT_NAME' => ($currentFilter['find'] != '' && $currentFilter['find_type'] == 'agent_name' ? $currentFilter['find'] : $currentFilter['find_agent_name']),
	'MODULE_ID' => $currentFilter['find_module_id'],
	'=ID' => $currentFilter['find_id'],
];
foreach ($arFilter as $key => $value)
{
	if (!$value)
	{
		unset($arFilter[$key]);
	}
}

$arHeaders = [
	[
		'id' => 'ID',
		'content' => GetMessage('PERFMON_AGENT_ID'),
		'sort' => 'ID',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'HIT_ID',
		'content' => GetMessage('PERFMON_AGENT_HIT_ID'),
		'sort' => 'HIT_ID',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'MAIN_AGENT_ID',
		'content' => GetMessage('PERFMON_AGENT_MAIN_AGENT_ID'),
		'sort' => 'MAIN_AGENT_ID',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'AGENT_NAME',
		'content' => GetMessage('PERFMON_AGENT_AGENT_NAME'),
		'sort' => 'AGENT_NAME',
		'default' => true,
	],
	[
		'id' => 'MODULE_ID',
		'content' => GetMessage('PERFMON_AGENT_MODULE_ID'),
		'sort' => 'MODULE_ID',
		'default' => true,
	],
	[
		'id' => 'DURATION',
		'content' => GetMessage('PERFMON_AGENT_DURATION'),
		'sort' => 'DURATION',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'QUERIES',
		'content' => GetMessage('PERFMON_AGENT_QUERIES'),
		'sort' => 'QUERIES',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'QUERIES_TIME',
		'content' => GetMessage('PERFMON_AGENT_QUERIES_TIME'),
		'sort' => 'QUERIES_TIME',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'SUCCESS',
		'content' => GetMessage('PERFMON_AGENT_SUCCESS'),
		'sort' => 'SUCCESS',
		'align' => 'right',
		'default' => true,
	],
	[
		'id' => 'DATE_LOG',
		'content' => GetMessage('PERFMON_AGENT_DATE_LOG'),
		'sort' => 'DATE_LOG',
		'default' => true,
	],
];

$lAdmin->AddHeaders($arHeaders);

$arSelectedFields = $lAdmin->GetVisibleHeaderColumns();
if (!is_array($arSelectedFields) || (count($arSelectedFields) < 1))
{
	$arSelectedFields = [
		'ID',
		'HIT_ID',
		'MAIN_AGENT_ID',
		'AGENT_NAME',
		'MODULE_ID',
		'DURATION',
		'QUERIES',
		'QUERIES_TIME',
		'SUCCESS',
		'DATE_LOG',
	];
}
$arSelectedFields[] = 'ID';

$arNumCols = [
	'DURATION' => 4,
	'QUERIES' => 0,
	'QUERIES_TIME' => 4,
];

$rsData = CPerfomanceAgent::GetList(
	[$by => $order],
	$arFilter,
	false,
	['nPageSize' => CAdminResult::GetNavSize($sTableID)],
	$arSelectedFields
);

$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();
$lAdmin->NavText($rsData->GetNavPrint(GetMessage('PERFMON_AGENT_PAGE')));

while ($arRes = $rsData->GetNext())
{
	$row = $lAdmin->AddRow($arRes['ID'], $arRes);
	foreach ($arNumCols as $column_name => $precision)
	{
		$row->AddViewField($column_name, perfmon_NumberFormat($arRes[$column_name], $precision));
	}
	$row->AddViewField('HIT_ID', '<a href="perfmon_hit_list.php?lang=' . LANGUAGE_ID . '&amp;set_filter=Y&amp;find_id=' . $arRes['HIT_ID'] . '">' . $arRes['HIT_ID'] . '</a>');
	$row->AddViewField('MAIN_AGENT_ID', '<a href="agent_list.php?lang=' . LANGUAGE_ID . '&amp;set_filter=Y&amp;find_id=' . $arRes['MAIN_AGENT_ID'] . '">' . $arRes['MAIN_AGENT_ID'] . '</a>');
	if ($arRes['QUERIES'] > 0)
	{
		$row->AddViewField('QUERIES', '<a href="perfmon_sql_list.php?lang=' . LANGUAGE_ID . '&amp;set_filter=Y&amp;find_agent_id=' . $arRes['ID'] . '">' . $arRes['QUERIES'] . '</a>');
	}
	if ($arRes['SUCCESS'] == 'Y')
	{
		$row->AddViewField('SUCCESS', GetMessage('PERFMON_AGENT_SUCCESS_YES'));
	}
	else
	{
		$row->AddViewField('SUCCESS', GetMessage('PERFMON_AGENT_SUCCESS_NO'));
	}
}

$lAdmin->AddFooter(
	[
		[
			'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
			'value' => $rsData->SelectedRowsCount(),
		],
	]
);

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('PERFMON_AGENT_TITLE'));

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

$oFilter = new CAdminFilter(
	$sTableID . '_filter',
	[
		'find_agent_name' => GetMessage('PERFMON_AGENT_AGENT_NAME'),
		'find_module_id' => GetMessage('PERFMON_AGENT_MODULE_ID'),
		'find_hit_id' => GetMessage('PERFMON_AGENT_HIT_ID'),
		'find_id' => GetMessage('PERFMON_AGENT_ID'),
	]
);
?>

<form name="find_form" method="get" action="<?php echo $APPLICATION->GetCurPage(); ?>">
	<?php $oFilter->Begin(); ?>
	<tr>
		<td><b><?=GetMessage('PERFMON_AGENT_FIND')?>:</b></td>
		<td>
			<input type="text" size="25" name="find" value="<?php echo htmlspecialcharsbx($currentFilter['find']) ?>"
				title="<?=GetMessage('PERFMON_AGENT_FIND')?>">
			<?php
			$arr = [
				'reference' => [
					GetMessage('PERFMON_AGENT_AGENT_NAME'),
					GetMessage('PERFMON_AGENT_HIT_ID'),
				],
				'reference_id' => [
					'agent_name',
					'hit_id',
				]
			];
			echo SelectBoxFromArray('find_type', $arr, $currentFilter['find_type'], '', '');
			?>
		</td>
	</tr>
	<tr>
		<td><?=GetMessage('PERFMON_AGENT_AGENT_NAME')?></td>
		<td><input type="text" name="find_agent_name" size="47"
			value="<?php echo htmlspecialcharsbx($currentFilter['find_agent_name']) ?>"></td>
	</tr>
	<tr>
		<td><?=GetMessage('PERFMON_AGENT_MODULE_ID')?></td>
		<td><input type="text" name="find_module_id" size="47"
			value="<?php echo htmlspecialcharsbx($currentFilter['find_module_id']) ?>"></td>
	</tr>
	<tr>
		<td><?=GetMessage('PERFMON_AGENT_HIT_ID')?></td>
		<td><input type="text" name="find_hit_id" size="47" value="<?php echo htmlspecialcharsbx($currentFilter['find_hit_id']) ?>">
		</td>
	</tr>
	<tr>
		<td><?=GetMessage('PERFMON_AGENT_ID')?></td>
		<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($currentFilter['find_id']) ?>">
		</td>
	</tr>
	<?php
	$oFilter->Buttons([
		'table_id' => $sTableID,
		'url' => $APPLICATION->GetCurPage(),
		'form' => 'find_form',
	]);
	$oFilter->End();
	?>
</form>

<?php
$lAdmin->DisplayList();
require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
