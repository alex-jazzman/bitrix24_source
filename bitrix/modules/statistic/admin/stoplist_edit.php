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
define('HELP_FILE', 'stoplist_list.php');

/***************************************************************************
			GET | POST handling
***************************************************************************/

$ID = intval($request->get('ID'));

// "save" on the current page was pressed
if (($request->get('save') <> '' || $request->get('apply') <> '') && $_SERVER['REQUEST_METHOD'] == 'POST' && $STAT_RIGHT >= 'W' && check_bitrix_sessid())
{
	$arFields = [
		'DATE_START' => $_POST['DATE_START'],
		'DATE_END' => $_POST['DATE_END'],
		'SITE_ID' => $_POST['SITE_ID'],
		'ACTIVE' => $request->get('ACTIVE') == 'Y' ? 'Y' : 'N',
		'SAVE_STATISTIC' => $request->get('SAVE_STATISTIC') == 'Y' ? 'Y' : 'N',
		'IP_1' => $_POST['IP_1'],
		'IP_2' => $_POST['IP_2'],
		'IP_3' => $_POST['IP_3'],
		'IP_4' => $_POST['IP_4'],
		'MASK_1' => $_POST['MASK_1'],
		'MASK_2' => $_POST['MASK_2'],
		'MASK_3' => $_POST['MASK_3'],
		'MASK_4' => $_POST['MASK_4'],
		'USER_AGENT' => $_POST['USER_AGENT'],
		'USER_AGENT_IS_NULL' => $request->get('USER_AGENT_IS_NULL') == 'Y' ? 'Y' : 'N',
		'URL_TO' => $_POST['URL_TO'],
		'URL_FROM' => $_POST['URL_FROM'],
		'MESSAGE' => $_POST['MESSAGE'],
		'URL_REDIRECT' => $_POST['URL_REDIRECT'],
		'COMMENTS' => $_POST['COMMENTS'],
		'MESSAGE_LID' => $_POST['MESSAGE_LID'],
	];
	$obStopList = new CStopList;

	if ($ID > 0)
	{
		$res = $obStopList->Update($ID, $arFields);
		$new = 'N';
	}
	else
	{
		$res = $ID = $obStopList->Add($arFields);
		$new = 'Y';
	}

	if ($res)
	{
		if ($request->get('save') <> '')
		{
			LocalRedirect('stoplist_list.php?lang=' . LANG);
		}
		else
		{
			LocalRedirect($APPLICATION->GetCurPage() . '?lang=' . LANG . '&ID=' . $ID . '&tabControl_active_tab=' . urlencode($request->get('tabControl_active_tab')));
		}
	}
	else
	{
		if ($e = $APPLICATION->GetException())
		{
			$message = new CAdminMessage(GetMessage('STAT_ERROR'), $e);
		}
	}
}

$stoplist = CStopList::GetByID($ID);
$row = $stoplist ? $stoplist->Fetch() : false;
if (!$row)
{
	$ID = 0;
	$row = [
		'ACTIVE' => 'Y',
		'MASK_1' => '255',
		'MASK_2' => '255',
		'MASK_3' => '255',
		'MASK_4' => '255',
		'IP_1' => $request->get('net1'),
		'IP_2' => $request->get('net2'),
		'IP_3' => $request->get('net3'),
		'IP_4' => $request->get('net4'),
		'USER_AGENT' => $request->get('user_agent'),
		'DATE_START' => GetTime(time() + CTimeZone::GetOffset(), 'FULL'),
		'MESSAGE' => GetMessage('STAT_DEFAULT_MESSAGE'),
		'MESSAGE_LID' => LANG,
		'SAVE_STATISTIC' => 'Y',
	];
}
if ($message)
{
	foreach ($statDB->GetTableFields('b_stop_list') as $columnName => $field)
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
	$sDocTitle = GetMessage('STAT_EDIT_RECORD', ['#ID#' => $ID]);
}
else
{
	$sDocTitle = GetMessage('STAT_NEW_RECORD');
}

$APPLICATION->SetTitle($sDocTitle);
require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

/***************************************************************************
			HTML form
****************************************************************************/

$aMenu = [
	[
		'ICON' => 'btn_list',
		'TEXT' => GetMessage('STAT_RECORDS_LIST'),
		'LINK' => 'stoplist_list.php?lang=' . LANGUAGE_ID
	]
];

if (intval($ID) > 0)
{
	$aMenu[] = ['SEPARATOR' => 'Y'];

	$aMenu[] = [
		'ICON' => 'btn_new',
		'TITLE' => GetMessage('STAT_NEW_STOPLIST'),
		'TEXT' => GetMessage('MAIN_ADMIN_MENU_CREATE'),
		'LINK' => 'stoplist_edit.php?lang=' . LANGUAGE_ID
	];

	if ($STAT_RIGHT >= 'W')
	{
		$aMenu[] = [
			'ICON' => 'btn_delete',
			'TITLE' => GetMessage('STAT_DELETE_STOPLIST'),
			'TEXT' => GetMessage('MAIN_ADMIN_MENU_DELETE'),
			'LINK' => "javascript:if(confirm('" . GetMessageJS('STAT_DELETE_STOPLIST_CONFIRM') . "'))window.location='stoplist_list.php?action=delete&ID=" . $ID . '&lang=' . LANGUAGE_ID . '&' . bitrix_sessid_get() . "';",
		];
	}
}

$context = new CAdminContextMenu($aMenu);
$context->Show();

if ($message)
{
	echo $message->Show();
}


$aTabs = [];
$aTabs[] = ['DIV' => 'edit1', 'TAB' => GetMessage('STAT_PARAMS'), 'ICON' => 'stat_stoplist', 'TITLE' => GetMessage('STAT_PARAMS_S')];
$aTabs[] = ['DIV' => 'edit2', 'TAB' => GetMessage('STAT_ACTIONS'), 'ICON' => 'stat_stoplist', 'TITLE' => GetMessage('STAT_WHAT_TO_DO')];
$aTabs[] = ['DIV' => 'edit3', 'TAB' => GetMessage('STAT_COMMENT_S'), 'ICON' => 'stat_stoplist', 'TITLE' => GetMessage('STAT_COMMENT')];

$tabControl = new CAdminTabControl('tabControl', $aTabs);?>



<form name="form1" method="POST" action="<?=$APPLICATION->GetCurPage()?>?ID=<?=$ID?>">
<?=bitrix_sessid_post()?>
<input type="hidden" name="ID" value=<?php echo $ID?>>
<input type="hidden" name="lang" value="<?=LANGUAGE_ID?>">
<?php
$tabControl->Begin();
$tabControl->BeginNextTab();
?>
	<?php if ($formData['TIMESTAMP_X'] <> '') : ?>
	<tr valign="center">
		<td width="40%" align="right"><?php echo GetMessage('STAT_TIMESTAMP')?></td>
		<td width="60%"><?php echo $formData['TIMESTAMP_X']?></td>
	</tr>
	<?php endif; ?>
	<tr valign="top" class="heading">
		<td colspan="2"><?=GetMessage('STAT_ACTIVITY')?><?php
			if ($formData['LAMP'] <> '') :
				?>&nbsp;<?php
				if ($formData['LAMP'] == 'green')
				{
					echo '<font class="stat_pointed">(' . GetMessage('STAT_GREEN_LAMP') . ')</span>';
				}
				else
				{
					echo '<span class="stat_attention">(' . GetMessage('STAT_RED_LAMP') . ')</span>';
				}
				?><?php
			endif;
			?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_ACTIVE')?></td>
		<td><?php echo InputType('checkbox', 'ACTIVE', 'Y', $formData['ACTIVE'], false) ?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_START_DATE') . ':'?></td>
		<td><?php echo CalendarDate('DATE_START', $formData['DATE_START'], 'form1', '19')?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_END_DATE') . ':'?></td>
		<td><?php echo CalendarDate('DATE_END', $formData['DATE_END'], 'form1', '19')?></td>
	</tr>
	<tr valign="top" class="heading">
		<td colspan="2"><?=GetMessage('STAT_CONDITIONS')?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_SITE')?>:</td>
		<td><?php echo CSite::SelectBox('SITE_ID', $formData['SITE_ID'], GetMessage('MAIN_ALL'))?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_MASK')?></td>
		<td><input  type="text" name="MASK_1" size="3" maxlength="3" value="<?php echo $formData['MASK_1']?>">&nbsp;<input  type="text" name="MASK_2" size="3" maxlength="3" value="<?php echo $formData['MASK_2']?>">&nbsp;<input  type="text" name="MASK_3" size="3" maxlength="3" value="<?php echo $formData['MASK_3']?>">&nbsp;<input  type="text" name="MASK_4" size="3" maxlength="3" value="<?php echo $formData['MASK_4']?>"></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_IP')?></td>
		<td><input  type="text" name="IP_1" size="3" maxlength="3" value="<?php echo $formData['IP_1']?>">&nbsp;<input  type="text" name="IP_2" size="3" maxlength="3" value="<?php echo $formData['IP_2']?>">&nbsp;<input  type="text" name="IP_3" size="3" maxlength="3" value="<?php echo $formData['IP_3']?>">&nbsp;<input  type="text" name="IP_4" size="3" maxlength="3" value="<?php echo $formData['IP_4']?>"></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_USER_AGENT')?></td>
		<td><input type="text" name="USER_AGENT" size="50" maxlength="255" value="<?php echo $formData['USER_AGENT']?>">&nbsp;<?php echo GetMessage('STAT_EMPTY')?>&nbsp;<?php echo InputType('checkbox', 'USER_AGENT_IS_NULL', 'Y', $formData['USER_AGENT_IS_NULL'], false) ?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_URL_FROM')?></td>
		<td><input type="text" name="URL_FROM" size="60" maxlength="255" value="<?php echo $formData['URL_FROM']?>"></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_URL_TO')?></td>
		<td><input type="text" name="URL_TO" size="60" maxlength="255" value="<?php echo $formData['URL_TO']?>"></td>
	</tr>
<?php $tabControl->BeginNextTab();?>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_REDIRECT')?></td>
		<td><input type="text" name="URL_REDIRECT" size="60" maxlength="255" value="<?php echo $formData['URL_REDIRECT']?>"></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_MESSAGE')?></td>
		<td><textarea name="MESSAGE" rows="5" cols="45"><?php echo $formData['MESSAGE']?></textarea></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_MESSAGE_LID')?></td>
		<td><?php echo CLanguage::SelectBox('MESSAGE_LID', $formData['MESSAGE_LID']);?></td>
	</tr>
	<tr valign="top">
		<td align="right"><?php echo GetMessage('STAT_SAVE_STATISTIC')?></td>
		<td><?php echo InputType('checkbox', 'SAVE_STATISTIC', 'Y', $formData['SAVE_STATISTIC'], false) ?></td>
	</tr>
<?php $tabControl->BeginNextTab();?>
	<tr valign="top">
		<td colspan="2" align="center"><textarea style="width:100%" name="COMMENTS" rows="5" wrap="VIRTUAL"><?=$formData['COMMENTS']?></textarea></td>
	</tr>
<?php
$tabControl->Buttons(['disabled' => $STAT_RIGHT < 'W' ,'back_url' => '/bitrix/admin/stoplist_list.php?lang=' . LANG . '&set_filter=Y']);
$tabControl->End();
?>
</form>
<?php $tabControl->ShowWarnings('form1', $message);?>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
