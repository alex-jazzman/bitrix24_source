<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

IncludeModuleLangFile(__FILE__);

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}
$statDB = CDatabase::GetModuleConnection('statistic');
$aTabs = [
	['DIV' => 'edit1', 'TAB' => GetMessage('STAT_EVENT_TYPE'), 'ICON' => 'main_user_edit', 'TITLE' => GetMessage('STAT_EVENT_TYPE')],
];
$tabControl = new CAdminTabControl('tabControl', $aTabs);

define('HELP_FILE', 'event_type_list.php');

/** @var CAdminMessage|null $message */
$message = null;

/***************************************************************************
		GET | POST handlers
***************************************************************************/

$ID = intval($request->get('ID'));

$bVarsFromForm = false;

if ($_SERVER['REQUEST_METHOD'] == 'POST' && ($request->get('save') != '' || $request->get('apply') != '') && $STAT_RIGHT == 'W' && check_bitrix_sessid())
{
	$cEventType = new CStatEventType();

	$strSql = 'SELECT KEEP_DAYS FROM b_stat_event WHERE ID = ' . $ID;
	$rsEvent = $statDB->Query($strSql);
	$arEvent = $rsEvent->Fetch();

	$keepDays = $request->get('KEEP_DAYS');
	$sql_KEEP_DAYS = (trim($keepDays) == '') ? 'null' : intval($keepDays);
	$arFields = [
		'EVENT1' => (trim($request->get('EVENT1')) <> '') ? $request->get('EVENT1') : false,
		'EVENT2' => (trim($request->get('EVENT2')) <> '') ? $request->get('EVENT2') : false,
		'ADV_VISIBLE' => $request->get('ADV_VISIBLE') == 'Y' ? 'Y' : 'N',
		'NAME' => $request->get('NAME'),
		'DESCRIPTION' => $request->get('DESCRIPTION'),
		'KEEP_DAYS' => (trim($keepDays) == '') ? false : $keepDays,
		'C_SORT' => $request->get('C_SORT'),
		'DIAGRAM_DEFAULT' => $request->get('DIAGRAM_DEFAULT') == 'Y' ? 'Y' : 'N',
		'DYNAMIC_KEEP_DAYS' => (trim($request->get('DYNAMIC_KEEP_DAYS')) == '') ? false : $request->get('DYNAMIC_KEEP_DAYS'),
	];
	if ($cEventType->CheckFields($arFields, $ID))
	{
		$statDB->StartTransaction();
		if ($ID > 0)
		{
			$statDB->Query('UPDATE b_stat_event SET ' . $statDB->PrepareUpdate('b_stat_event', $arFields) . " WHERE ID='" . $ID . "'");
			if (intval($keepDays) != $arEvent['KEEP_DAYS'])
			{
				$statDB->Update('b_stat_event_list', ['KEEP_DAYS' => $sql_KEEP_DAYS], 'WHERE EVENT_ID=' . $ID);
			}
		}
		else
		{
			$arFields['DATE_ENTER'] = false;
			$arFields['DATE_CLEANUP'] = false;
			$arInsert = $statDB->PrepareInsert('b_stat_event', $arFields);
			$statDB->Query('INSERT INTO b_stat_event(' . $arInsert[0] . ') VALUES(' . $arInsert[1] . ')');
			$ID = $statDB->LastID();
			$new = 'Y';
		}
		$statDB->Commit();
		if ($request->get('apply') != '')
		{
			LocalRedirect('event_type_edit.php?ID=' . $ID . '&mess=ok&lang=' . LANG . '&' . $tabControl->ActiveTabParam());
		}
		else
		{
			LocalRedirect('event_type_list.php?lang=' . LANG);
		}
	}
	else
	{
		if ($e = $APPLICATION->GetException())
		{
			$message = new CAdminMessage(GetMessage('STAT_SAVE_ERROR'), $e);
		}
		$bVarsFromForm = true;
	}
}

$row = [
	'ADV_VISIBLE' => 'Y',
	'C_SORT' => '100',
];
if ($ID > 0)
{
	$event = CStatEventType::GetByID($ID);
	$event_arr = $event->Fetch();
	if (!$event_arr)
	{
		$ID = 0;
	}
	else
	{
		$row = array_merge($row, $event_arr);
	}
}
if ($bVarsFromForm)
{
	foreach ($statDB->GetTableFields('b_stat_event') as $columnName => $field)
	{
		if (isset($_REQUEST[$columnName]))
		{
			$row[$columnName] = $_REQUEST[$columnName];
		}
	}
}

$formData = [];
foreach ($row as $fieldName => $fieldValue)
{
	$formData[$fieldName] = is_array($fieldValue) ? $fieldValue : htmlspecialcharsEx($fieldValue);
}

if ($ID > 0)
{
	$APPLICATION->SetTitle(GetMessage('STAT_EDIT_RECORD', ['#ID#' => $ID]));
}
else
{
	$APPLICATION->SetTitle(GetMessage('STAT_NEW_RECORD'));
}

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

/***************************************************************************
				HTML form
****************************************************************************/

$aMenu = [
	[
		'TEXT' => GetMessage('STAT_LIST'),
		'TITLE' => GetMessage('STAT_RECORDS_LIST'),
		'LINK' => 'event_type_list.php?lang=' . LANG,
		'ICON' => 'btn_list',
	]
];

if ($ID > 0)
{
	$aMenu[] = ['SEPARATOR' => 'Y'];
	$aMenu[] = [
		'TEXT' => GetMessage('STAT_ADD'),
		'TITLE' => GetMessage('STAT_NEW_EVENT_TYPE'),
		'LINK' => 'event_type_edit.php?lang=' . LANG,
		'ICON' => 'btn_new',
	];
	$aMenu[] = [
		'TEXT' => GetMessage('STAT_CLEAR'),
		'TITLE' => GetMessage('STAT_RESET_EVENT_TYPE'),
		'LINK' => "javascript:if(confirm('" . GetMessageJS('STAT_RESET_EVENT_TYPE_CONFIRM') . "'))window.location='event_type_list.php?ID=" . $ID . '&action=clear&lang=' . LANG . '&' . bitrix_sessid_get() . "';",
	];
	$aMenu[] = [
		'TEXT' => GetMessage('STAT_DELETE'),
		'TITLE' => GetMessage('STAT_DELETE_EVENT_TYPE'),
		'LINK' => "javascript:if(confirm('" . GetMessageJS('STAT_DELETE_EVENT_TYPE_CONFIRM') . "'))window.location='event_type_list.php?ID=" . $ID . '&action=delete&lang=' . LANG . '&' . bitrix_sessid_get() . "';",
		'ICON' => 'btn_delete',
	];
}

$context = new CAdminContextMenu($aMenu);
$context->Show();

if ($message)
{
	echo $message->Show();
}
?>

<form method="POST" action="<?=$APPLICATION->GetCurPage()?>">
<?php
$tabControl->Begin();
$tabControl->BeginNextTab();
?>
	<tr class="adm-detail-required-field">
		<td width="40%">event1:</td>
		<td width="60%"><input type="text" name="EVENT1" size="20" maxlength="200" value="<?php echo $formData['EVENT1']?>"></td>
	</tr>
	<tr class="adm-detail-required-field">
		<td>event2:</td>
		<td><input type="text" name="EVENT2" size="20" maxlength="200" value="<?php echo $formData['EVENT2']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_ADV_VISIBLE', ['#LANG#' => LANG]);?></td>
		<td><?php echo InputType('checkbox', 'ADV_VISIBLE', 'Y', $formData['ADV_VISIBLE'], false);?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_PIE_CHART')?></td>
		<td><?php echo InputType('checkbox', 'DIAGRAM_DEFAULT', 'Y', $formData['DIAGRAM_DEFAULT'], false) ?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_KEEP_DAYS')?></td>
		<td><input type="text" name="KEEP_DAYS" size="5" value="<?php echo $formData['KEEP_DAYS']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_DYNAMIC_KEEP_DAYS')?></td>
		<td><input type="text" name="DYNAMIC_KEEP_DAYS" size="5" value="<?php echo $formData['DYNAMIC_KEEP_DAYS']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_SORT')?></td>
		<td><input type="text" name="C_SORT" size="5" value="<?php echo $formData['C_SORT']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_NAME')?></td>
		<td><input type="text" name="NAME" size="50" maxlength="50" value="<?php echo $formData['NAME']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_DESCRIPTION')?></td>
		<td><textarea class="typearea" name="DESCRIPTION" cols="50" rows="6"><?php echo $formData['DESCRIPTION']?></textarea></td>
	</tr>
<?php
$tabControl->Buttons(
	[
		'disabled' => ($STAT_RIGHT < 'W'),
		'back_url' => 'event_type_list.php?lang=' . LANG,

	]
);
?>
<?=bitrix_sessid_post()?>
<input type="hidden" name="ID" value=<?php echo $ID?>>
<input type="hidden" name="lang" value="<?=LANG?>">
<?php
$tabControl->End();
?>
</form>
<?php
$tabControl->ShowWarnings('post_form', $message);
?>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
