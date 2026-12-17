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

$sTableID = 'tbl_stat_city_multiselect';
$oSort = new CAdminSorting($sTableID, 'CITY', 'asc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$FilterArr = [
	'find',
	'find_type',
	'find_country_id',
	'find_country_id_exact_match',
	'find_country_short_name',
	'find_country_short_name_exact_match',
	'find_country_name',
	'find_country_name_exact_match',
	'find_region_name',
	'find_region_name_exact_match',
	'find_city_name',
	'find_city_name_exact_match',
];

$findFilter = $lAdmin->InitFilter($FilterArr);

$arFilter = [
	($findFilter['find_country_id_exact_match'] == 'Y' ? '=' : '%') . 'COUNTRY_ID' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'county_id' ? $findFilter['find'] : $findFilter['find_country_id']),
	($findFilter['find_country_short_name_exact_match'] == 'Y' ? '=' : '%') . 'COUNTRY_SHORT_NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'county_short_name' ? $findFilter['find'] : $findFilter['find_country_short_name']),
	($findFilter['find_country_name_exact_match'] == 'Y' ? '=' : '%') . 'COUNTRY_NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'county_name' ? $findFilter['find'] : $findFilter['find_country_name']),
	($findFilter['find_region_name_exact_match'] == 'Y' ? '=' : '%') . 'REGION_NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'region_name' ? $findFilter['find'] : $findFilter['find_region_name']),
	($findFilter['find_city_name_exact_match'] == 'Y' ? '=' : '%') . 'CITY_NAME' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'city_name' ? $findFilter['find'] : $findFilter['find_city_name']),
];
foreach ($arFilter as $i => $flt)
{
	if (trim($flt) == '')
	{
		unset($arFilter[$i]);
	}
}

$cData = new CCity;
$rsData = $cData->GetList([$by => $order], $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();
$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_CITY_MSEL_PAGES')));

$arHeaders = [
	[
		'id' => 'COUNTRY_ID',
		'content' => GetMessage('STAT_CITY_MSEL_COUNTRY_ID'),
		'sort' => 'CITY',
		'default' => true,
	],
	[
		'id' => 'COUNTRY_SHORT_NAME',
		'content' => GetMessage('STAT_CITY_MSEL_COUNTRY_SHORT_NAME'),
		'sort' => 'COUNTRY_SHORT_NAME',
		'default' => true,
	],
	[
		'id' => 'COUNTRY_NAME',
		'content' => GetMessage('STAT_CITY_MSEL_COUNTRY_NAME'),
		'sort' => 'COUNTRY_NAME',
		'default' => true,
	],
	[
		'id' => 'REGION_NAME',
		'content' => GetMessage('STAT_CITY_MSEL_REGION_NAME'),
		'sort' => 'REGION_NAME',
		'default' => true,
	],
	[
		'id' => 'CITY_NAME',
		'content' => GetMessage('STAT_CITY_MSEL_CITY_NAME'),
		'sort' => 'CITY_NAME',
		'default' => true,
	],
];

$lAdmin->AddHeaders($arHeaders);

while ($arRes = $rsData->GetNext())
{
	$row = & $lAdmin->AddRow($arRes['CITY_ID'], $arRes);
	$row->AddViewField('COUNTRY_ID', $arRes['COUNTRY_ID'] . '<input type="hidden" name="CITY_NAME[' . $arRes['CITY_ID'] . ']" id="CITY_NAME[' . $arRes['CITY_ID'] . ']" value="[' . $arRes['COUNTRY_ID'] . '] [' . $arRes['REGION_NAME'] . '] ' . $arRes['CITY_NAME'] . '">');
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
		'title' => GetMessage('STAT_CITY_MSEL_SELECT_TITLE'),
		'name' => GetMessage('STAT_CITY_MSEL_SELECT'),
	]
], ['disable_action_target' => true]);

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_CITY_MSEL_TITLE'));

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
				var opt_name=document.getElementById('CITY_NAME['+opt_value+']').value;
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
	GetMessage('STAT_CITY_MSEL_COUNTRY_ID'),
	GetMessage('STAT_CITY_MSEL_COUNTRY_SHORT_NAME'),
	GetMessage('STAT_CITY_MSEL_COUNTRY_NAME'),
	GetMessage('STAT_CITY_MSEL_REGION_NAME'),
	GetMessage('STAT_CITY_MSEL_CITY_NAME'),
];

$oFilter = new CAdminFilter($sTableID . '_filter', $arFilterDropDown);
?>
<form name="find_form" method="get" action="<?php echo $APPLICATION->GetCurPage();?>">
<input type="hidden" name="field" value="<?=htmlspecialcharsbx($_REQUEST['field'])?>">
<?php
$oFilter->Begin();
?>
<tr>
	<td><b><?=GetMessage('STAT_CITY_MSEL_FIND')?>:</b></td>
	<td>
		<input type="text" size="25" name="find" value="<?php echo htmlspecialcharsbx($findFilter['find'])?>">
		<?php
		$arr = [
			'reference' => [
				GetMessage('STAT_CITY_MSEL_COUNTRY_ID'),
				GetMessage('STAT_CITY_MSEL_COUNTRY_SHORT_NAME'),
				GetMessage('STAT_CITY_MSEL_COUNTRY_NAME'),
				GetMessage('STAT_CITY_MSEL_REGION_NAME'),
				GetMessage('STAT_CITY_MSEL_CITY_NAME'),
			],
			'reference_id' => [
				'county_id',
				'county_name',
				'county_short_name',
				'region_name',
				'city_name',
			]
		];
		echo SelectBoxFromArray('find_type', $arr, $findFilter['find_type'], '', '');
		?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_CITY_MSEL_COUNTRY_ID')?></td>
	<td><input type="text" name="find_country_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_country_id'])?>"><?=ShowExactMatchCheckbox('find_country_id')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_CITY_MSEL_COUNTRY_SHORT_NAME')?></td>
	<td><input type="text" name="find_country_short_name" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_country_short_name'])?>"><?=ShowExactMatchCheckbox('find_country_short_name')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_CITY_MSEL_COUNTRY_NAME')?></td>
	<td><input type="text" name="find_country_name" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_country_name'])?>"><?=ShowExactMatchCheckbox('find_country_name')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_CITY_MSEL_REGION_NAME')?></td>
	<td><input type="text" name="find_region_name" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_region_name'])?>"><?=ShowExactMatchCheckbox('find_region_name')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_CITY_MSEL_CITY_NAME')?></td>
	<td><input type="text" name="find_city_name" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_city_name'])?>"><?=ShowExactMatchCheckbox('find_city_name')?></td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID,'url' => $APPLICATION->GetCurPage(), 'form' => 'find_form']);
$oFilter->End();
?>
</form>

<?php $lAdmin->DisplayList();?>

<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
