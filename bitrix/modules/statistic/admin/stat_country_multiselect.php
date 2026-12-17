<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */
$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	if (CModule::IncludeModule('advertising'))
	{
		$isDemo = CAdvContract::IsDemo();
		$isManager = CAdvContract::IsManager();
		$isAdvertiser = CAdvContract::IsAdvertiser();
		$isAdmin = CAdvContract::IsAdmin();
		if (!$isAdmin && !$isDemo && !$isManager && !$isAdvertiser)
		{
			$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
		}
	}
	else
	{
		$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
	}
}

IncludeModuleLangFile(__FILE__);

$sTableID = 'tbl_stat_country_multiselect';
$oSort = new CAdminSorting($sTableID, 's_id', 'asc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$FilterArr = [
	'find',
	'find_type',
	'find_id',
	'find_id_exact_match',
	'find_short_name',
	'find_short_name_exact_match',
	'find_name',
	'find_name_exact_match',
];

$findFilter = $lAdmin->InitFilter($FilterArr);

$arFilter = [
	'ID' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'id' ? $findFilter['find'] : $findFilter['find_id']),
	'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'],
	'SHORT_NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'short_name' ? $findFilter['find'] : $findFilter['find_short_name']),
	'SHORT_NAME_EXACT_MATCH' => $findFilter['find_short_name_exact_match'],
	'NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'name' ? $findFilter['find'] : $findFilter['find_name']),
	'NAME_EXACT_MATCH' => $findFilter['find_name_exact_match'],
];

$cData = new CCountry;
$rsData = $cData->GetList('', '', $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();
$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_COUNTRY_MSEL_PAGES')));

$arHeaders = [
	[
		'id' => 'ID',
		'content' => GetMessage('STAT_COUNTRY_MSEL_ID'),
		'sort' => 's_id',
		'default' => true,
	],
	[
		'id' => 'SHORT_NAME',
		'content' => GetMessage('STAT_COUNTRY_MSEL_SHORT_NAME'),
		'sort' => 's_short_name',
		'default' => true,
	],
	[
		'id' => 'NAME',
		'content' => GetMessage('STAT_COUNTRY_MSEL_NAME'),
		'sort' => 's_name',
		'default' => true,
	],
];

$lAdmin->AddHeaders($arHeaders);

while ($arRes = $rsData->GetNext())
{
	$row = & $lAdmin->AddRow($arRes['ID'], $arRes);
	$row->AddViewField('ID', $arRes['ID'] . '<input type="hidden" name="NAME[' . $arRes['ID'] . ']" id="NAME[' . $arRes['ID'] . ']" value="[' . $arRes['ID'] . '] ' . $arRes['NAME'] . '">');
}

$arFooter = [];
$arFooter[] = [
	'title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'),
	'value' => $rsData->SelectedRowsCount(),
];
$arFooter[] = [
	'counter' => true,
	'title' => GetMessage('MAIN_ADMIN_LIST_CHECKED'),
	'value' => '0',
];
$lAdmin->AddFooter($arFooter);

$lAdmin->AddGroupActionTable([
	[
		'action' => "setTargetValue(0, 'form_" . $sTableID . "', '" . CUtil::JSEscape($_REQUEST['field']) . "')",
		'value' => 'select',
		'type' => 'button',
		'title' => GetMessage('STAT_COUNTRY_MSEL_SELECT_TITLE'),
		'name' => GetMessage('STAT_COUNTRY_MSEL_SELECT'),
	]
], ['disable_action_target' => true]);

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_COUNTRY_MSEL_TITLE'));

/***************************************************************************
				HTML
****************************************************************************/

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php';?>

<script>
<!--
function setTargetValue(id, form_name, field)
{
	var arSelect = window.opener.document.getElementById(field);
	if(!arSelect)
	{
		arSelect = window.opener.document.getElementsByName(field);
		if(arSelect && arSelect.length>0)
			arSelect=arSelect[0];
	}

	if(id!=0)
	{
		if(arSelect.type.toLowerCase()=='text')
			arSelect.value=id;
	}
	else
	{
		var oForm = document[form_name];

		for (var i = 0; i < oForm.elements.length; i++)
		{
			if (oForm.elements[i].tagName.toUpperCase() == "INPUT"
				&& oForm.elements[i].type.toUpperCase() == "CHECKBOX"
				&& oForm.elements[i].name.toUpperCase() == "ID[]"
				&& oForm.elements[i].checked == true)
			{
				var opt_value=oForm.elements[i].value;
				var opt_name=document.getElementById('NAME['+opt_value+']').value;
				window.opener.jsSelectUtils.addNewOption(field, opt_value, opt_name);
			}
		}
	}

	if(arSelect.onchange)
		arSelect.onchange();
	window.close();
}
//-->
</script>

<?php
$arFilterDropDown = [
	GetMessage('STAT_COUNTRY_MSEL_ID'),
	GetMessage('STAT_COUNTRY_MSEL_SHORT_NAME'),
	GetMessage('STAT_COUNTRY_MSEL_NAME'),
];

$oFilter = new CAdminFilter($sTableID . '_filter', $arFilterDropDown);
?>
<form name="find_form" method="get" action="<?php echo $APPLICATION->GetCurPage();?>">
<input type="hidden" name="field" value="<?=htmlspecialcharsbx($_REQUEST['field'])?>">
<?php
$oFilter->Begin();
?>
<tr>
	<td><b><?=GetMessage('STAT_COUNTRY_MSEL_FIND')?>:</b></td>
	<td>
		<input type="text" size="25" name="find" value="<?php echo htmlspecialcharsbx($findFilter['find'])?>">
		<?php
		$arr = [
			'reference' => [
				GetMessage('STAT_COUNTRY_MSEL_ID'),
				GetMessage('STAT_COUNTRY_MSEL_SHORT_NAME'),
				GetMessage('STAT_COUNTRY_MSEL_NAME'),
			],
			'reference_id' => [
				'id',
				'name',
				'short_name',
			]
		];
		echo SelectBoxFromArray('find_type', $arr, $findFilter['find_type'], '', '');
		?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_COUNTRY_MSEL_ID')?></td>
	<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_COUNTRY_MSEL_SHORT_NAME')?></td>
	<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_short_name'])?>"><?=ShowExactMatchCheckbox('find_short_name')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_COUNTRY_MSEL_NAME')?></td>
	<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_name'])?>"><?=ShowExactMatchCheckbox('find_name')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID,'url' => $APPLICATION->GetCurPage(), 'form' => 'find_form']);
$oFilter->End();
?>
</form>

<?php $lAdmin->DisplayList();?>

<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
