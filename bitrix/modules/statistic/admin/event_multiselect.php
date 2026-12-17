<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */
$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

/** @var \Bitrix\Main\HttpRequest $request */
$request = \Bitrix\Main\Context::getCurrent()->getRequest();

IncludeModuleLangFile(__FILE__);

$sTableID = 'tbl_event_multiselect';
$oSort = new CAdminSorting($sTableID, 'ID', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$FilterArr = [
	'find',
	'find_type',
	'find_id',
	'find_id_exact_match',
	'find_event1',
	'find_event1_exact_match',
	'find_event2',
	'find_event2_exact_match',
	'find_description',
	'find_description_exact_match',
	'find_name',
	'find_name_exact_match',
];

$findFilter = $lAdmin->InitFilter($FilterArr);

$arFilter = [
	'ID' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'id' ? $findFilter['find'] : $findFilter['find_id']),
	'ID_EXACT_MATCH' => $findFilter['find_id_exact_match'],
	'EVENT1' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'event1' ? $findFilter['find'] : $findFilter['find_event1']),
	'EVENT1_EXACT_MATCH' => $findFilter['find_event1_exact_match'],
	'EVENT2' => ($findFilter['find'] != '' && $findFilter['find_type'] == 'event2' ? $findFilter['find'] : $findFilter['find_event2']),
	'EVENT2_EXACT_MATCH' => $findFilter['find_event2_exact_match'],
	'DESCRIPTION' => $findFilter['find_description'],
	'DESCRIPTION_EXACT_MATCH' => $findFilter['find_description_exact_match'],
	'NAME' => $findFilter['find_name'],
	'NAME_EXACT_MATCH' => $findFilter['find_name_exact_match'],
];

$cData = new CStatEventType;
$rsData = $cData->GetSimpleList('', '', $arFilter);
$rsData = new CAdminResult($rsData, $sTableID);
$rsData->NavStart();
$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_EVENT_TYPE_PAGES')));

$arHeaders = [
	[	'id' => 'ID',
		'content' => 'ID',
		'sort' => 's_id',
		'default' => true,
	],
	[	'id' => 'EVENT1',
		'content' => 'event1',
		'sort' => 's_event1',
		'default' => true,
	],
	[	'id' => 'EVENT2',
		'content' => 'event2',
		'sort' => 's_event2',
		'default' => true,
	],
	[	'id' => 'NAME',
		'content' => GetMessage('STAT_NAME'),
		'sort' => 's_name',
		'default' => true,
	],
	[	'id' => 'DESCRIPTION',
		'content' => GetMessage('STAT_DESCRIPTION'),
		'sort' => 's_description',
		'default' => true,
	],
];
if ($request->get('target_control') == 'text')
{
	$arHeaders[] =
		[	'id' => 'SELECT_BUTTON',
			'content' => '&nbsp;',
			'sort' => '',
			'default' => true,
		];
}

$lAdmin->AddHeaders($arHeaders);

while ($arRes = $rsData->GetNext())
{
	$row = & $lAdmin->AddRow($arRes['ID'], $arRes);
	$row->AddViewField('EVENT1', $arRes['EVENT1'] . '<input type="hidden" name="EVENT_NAME[' . $arRes['ID'] . ']" id="EVENT_NAME[' . $arRes['ID'] . ']" value="' . $arRes['EVENT'] . ' [' . $arRes['ID'] . ']">');

	$id = CUtil::JSEscape($arRes['ID'] . ($request->get('full_name') == 'Y' ? ' (' . $arRes['EVENT1'] . ' / ' . $arRes['EVENT2'] . ')' : ''));
	$fld = CUtil::JSEscape($request->get('field'));
	$row->AddViewField('SELECT_BUTTON', '<a href="' . htmlspecialcharsbx("javascript:setTargetValue('" . $id . "', '" . $fld . "');") . '" title="' . GetMessage('STAT_CHOOSE_TITLE') . '">' . GetMessage('STAT_CHOOSE') . '</a>');

	if ($request->get('target_control') == 'text')
	{
		$arActions = [
			[
				'ICON' => '',
				'DEFAULT' => true,
				'TEXT' => GetMessage('STAT_CHOOSE'),
				'ACTION' => htmlspecialcharsbx("javascript:setTargetValue('" . $id . "', '" . $fld . "');"),
			],
		];
		$row->AddActions($arActions);
	}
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

if ($request->get('target_control') != 'text')
{
	$lAdmin->AddGroupActionTable([
		[
			'action' => "setTargetValue(0, '" . CUtil::JSEscape($request->get('field')) . "')",
			'value' => 'select',
			'type' => 'button',
			'title' => GetMessage('STAT_SELECT_TITLE'),
			'name' => GetMessage('STAT_SELECT'),
		]
	], ['disable_action_target' => true]);
}
$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_TITLE'));

/***************************************************************************
					HTML
****************************************************************************/

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php';?>

<script>
<!--
function setTargetValue(id, field)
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
		var oForm = document.form_<?=$sTableID?>;

		for (var i = 0; i < oForm.elements.length; i++)
		{
			if (oForm.elements[i].tagName.toUpperCase() == "INPUT"
				&& oForm.elements[i].type.toUpperCase() == "CHECKBOX"
				&& oForm.elements[i].name.toUpperCase() == "ID[]"
				&& oForm.elements[i].checked == true)
			{
				if(window.opener.selectEventType)
				{
					var opt_value=oForm.elements[i].value;
					var opt_name=document.getElementById('EVENT_NAME['+oForm.elements[i].value+']').value;
					window.opener.jsSelectUtils.addNewOption(field, opt_value, opt_name);
				}
				else
				{
					for(var j=0; j<arSelect.length; j++)
						if (arSelect.options[j].value==oForm.elements[i].value)
							arSelect.options[j].selected = true;
				}
			}
		}
	}
	window.opener.jsSelectUtils.selectAllOptions(field);
	window.close();
}
//-->
</script>

<?php
$arFilterDropDown = [
	GetMessage('STAT_F_ID'),
	'event1',
	'event2',
	GetMessage('STAT_NAME'),
	GetMessage('STAT_DESCRIPTION'),
];

$oFilter = new CAdminFilter($sTableID . '_filter', $arFilterDropDown);
?>
<form name="find_form" method="get" action="<?php echo $APPLICATION->GetCurPage();?>">
<?php
$oFilter->Begin();
?>
<tr>
	<td><b><?=GetMessage('STAT_F_FIND')?>:</b></td>
	<td>
		<input type="text" size="25" name="find" value="<?php echo htmlspecialcharsbx($findFilter['find'])?>" title="<?=GetMessage('STAT_F_FIND_ENTER')?>">
		<?php
		$arr = [
			'reference' => [
				'event1',
				'event2',
				GetMessage('STAT_F_ID'),
			],
			'reference_id' => [
				'event1',
				'event2',
				'id',
			]
		];
		echo SelectBoxFromArray('find_type', $arr, $findFilter['find_type'], '', '');
		?>
	</td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_ID')?></td>
	<td><input type="text" name="find_id" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_id'])?>"><?=ShowExactMatchCheckbox('find_id')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>event1</td>
	<td><input type="text" name="find_event1" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_event1'])?>"><?=ShowExactMatchCheckbox('find_event1')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td>event2</td>
	<td><input type="text" name="find_event2" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_event2'])?>"><?=ShowExactMatchCheckbox('find_event2')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_NAME')?></td>
	<td><input type="text" name="find_name" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_name'])?>"><?=ShowExactMatchCheckbox('find_name')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_DESCRIPTION')?></td>
	<td><input type="text" name="find_description" size="47" value="<?php echo htmlspecialcharsbx($findFilter['find_description'])?>"><?=ShowExactMatchCheckbox('find_description')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID,'url' => $APPLICATION->GetCurPage(), 'form' => 'find_form']);
$oFilter->End();
?>
</form>

<?php $lAdmin->DisplayList();?>

<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
