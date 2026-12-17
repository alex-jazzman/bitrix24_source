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
define('HELP_FILE', 'searcher_list.php');
$strError = '';
$statDB = CDatabase::GetModuleConnection('statistic');
$aTabs = [
	[
		'DIV' => 'edit1',
		'TAB' => GetMessage('STAT_PROP'),
		'ICON' => 'stat_edit',
		'TITLE' => GetMessage('STAT_PROP_TITLE'),
	],
];
$tabControl = new CAdminTabControl('tabControl', $aTabs);

/** @var CAdminMessage|null $message */
$message = null;

/***************************************************************************
			Functions
***************************************************************************/
function SearcherEditCheckFields(&$strError, $name)
{
	$str = '';
	if (trim($name) == '')
	{
		$str .= GetMessage('STAT_FORGOT_NAME') . '<br>';
	}

	$strError .= $str;

	return $str === '';
}

function Set_Params($ID)
{
	/** @var \Bitrix\Main\HttpRequest $request */
	$request = \Bitrix\Main\Context::getCurrent()->getRequest();

	$PARAM = is_array($request->get('PARAM')) ? $request->get('PARAM') : [];
	foreach ($PARAM as $pid)
	{
		if (intval($pid) <= 0)
		{
			continue;
		}
		$paramId = intval($request->get('PARAM_ID_' . $pid) ?? 0);
		$domain = trim($request->get('DOMAIN_' . $pid) ?? '');

		$arFields = [
			'DOMAIN' => $domain,
			'VARIABLE' => (string)($request->get('VARIABLE_' . $pid) ?? ''),
			'CHAR_SET' => (string)($request->get('CHAR_SET_' . $pid) ?? ''),
		];

		$exists = $paramId > 0 && \Bitrix\Statistic\SearcherParamsTable::getById($paramId)->fetch();
		if ($exists)
		{
			if (!$domain)
			{
				\Bitrix\Statistic\SearcherParamsTable::delete($paramId);
			}
			else
			{
				\Bitrix\Statistic\SearcherParamsTable::update($paramId, $arFields);
			}
		}
		elseif ($domain)
		{
			$arFields['SEARCHER_ID'] = intval($ID);
			\Bitrix\Statistic\SearcherParamsTable::add($arFields);
		}
	}
}

$ID = intval($request->get('ID'));

if (($request->get('save') <> '' || $request->get('apply') <> '') && $_SERVER['REQUEST_METHOD'] == 'POST' && $STAT_RIGHT >= 'W' && check_bitrix_sessid())
{
	$arSearcher = ($ID > 0)
		? \Bitrix\Statistic\SearcherTable::query()
			->setSelect(['HIT_KEEP_DAYS'])
			->where('ID', $ID)
			->fetch()
		: false
	;

	$hitKeepDays = $request->get('HIT_KEEP_DAYS');
	$hitKeepDaysValue = ($hitKeepDays == '') ? null : intval($hitKeepDays);
	$arFields = [
		'ACTIVE' => $request->get('ACTIVE') == 'Y' ? 'Y' : 'N',
		'SAVE_STATISTIC' => $request->get('SAVE_STATISTIC') == 'Y' ? 'Y' : 'N',
		'DIAGRAM_DEFAULT' => $request->get('DIAGRAM_DEFAULT') == 'Y' ? 'Y' : 'N',
		'NAME' => $request->get('NAME'),
		'USER_AGENT' => ($request->get('USER_AGENT') == '') ? null : $request->get('USER_AGENT'),
		'HIT_KEEP_DAYS' => $hitKeepDaysValue,
		'DYNAMIC_KEEP_DAYS' => ($request->get('DYNAMIC_KEEP_DAYS') == '') ? null : intval($request->get('DYNAMIC_KEEP_DAYS')),
		'CHECK_ACTIVITY' => $request->get('CHECK_ACTIVITY') == 'Y' ? 'Y' : 'N',
	];
	if (SearcherEditCheckFields($strError, $request->get('NAME')))
	{
		$statDB->StartTransaction();
		if ($ID > 0)
		{
			\Bitrix\Statistic\SearcherTable::update($ID, $arFields);
			Set_Params($ID);
			if (intval($hitKeepDays) != $arSearcher['HIT_KEEP_DAYS'])
			{
				// sync HIT_KEEP_DAYS on hits already stored for this searcher via a single set-based UPDATE
				$hitConnection = \Bitrix\Statistic\SearcherHitTable::getEntity()->getConnection();
				$hitHelper = $hitConnection->getSqlHelper();
				$hitKeepDaysSql = ($hitKeepDaysValue === null) ? 'NULL' : (int)$hitKeepDaysValue;
				$hitConnection->queryExecute(
					'UPDATE ' . $hitHelper->quote(\Bitrix\Statistic\SearcherHitTable::getTableName())
					. ' SET ' . $hitHelper->quote('HIT_KEEP_DAYS') . ' = ' . $hitKeepDaysSql
					. ' WHERE ' . $hitHelper->quote('SEARCHER_ID') . ' = ' . (int)$ID
				);
			}
		}
		else
		{
			$ID = intval(\Bitrix\Statistic\SearcherTable::add($arFields)->getId());
			if ($ID > 0)
			{
				Set_Params($ID);
			}
		}

		if ($strError == '')
		{
			$statDB->Commit();
			if ($request->get('save') <> '')
			{
				LocalRedirect('searcher_list.php?lang=' . LANG);
			}
			else
			{
				LocalRedirect($APPLICATION->GetCurPage() . '?lang=' . LANG . '&ID=' . $ID);
			}
		}
		else
		{
			$statDB->Rollback();
		}
	}
}

$searcher = CSearcher::GetByID($ID);
$row = $searcher->Fetch();
if (!$row)
{
	$ID = 0;
	$row = [
		'ACTIVE' => 'Y',
		'SAVE_STATISTIC' => 'Y',
		'USER_AGENT' => $request->get('ua'),
		'NAME' => $request->get('nm'),
		'CHECK_ACTIVITY' => 'Y',
	];
}
if ($strError <> '')
{
	foreach ($statDB->GetTableFields('b_stat_searcher') as $columnName => $field)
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
		'TEXT' => GetMessage('STAT_LIST'),
		'TITLE' => GetMessage('STAT_RECORDS_LIST'),
		'LINK' => 'searcher_list.php?lang=' . LANGUAGE_ID
	]
];

if (intval($ID) > 0)
{
	$aMenu[] = ['SEPARATOR' => 'Y'];

	$aMenu[] = [
		'ICON' => 'btn_new',
		'TEXT' => GetMessage('STAT_ADD'),
		'TITLE' => GetMessage('STAT_NEW_SEARCHER'),
		'LINK' => 'searcher_edit.php?lang=' . LANGUAGE_ID
	];

	$aMenu[] = [
		'ICON' => 'btn_delete',
		'TEXT' => GetMessage('STAT_DELETE'),
		'TITLE' => GetMessage('STAT_DELETE_SEARCHER'),
		'LINK' => "javascript:if(confirm('" . GetMessageJS('STAT_DELETE_SEARCHER_CONFIRM') . "'))window.location='searcher_list.php?action=delete&ID=" . $ID . '&lang=' . LANGUAGE_ID . '&' . bitrix_sessid_get() . "';",
	];
}


$context = new CAdminContextMenu($aMenu);
$context->Show();

if ($strError)
{
	$aMsg = [];
	$arrErr = explode('<br>', $strError);
	foreach ($arrErr as $err)
	{
		$aMsg[]['text'] = $err;
	}

	$e = new CAdminException($aMsg);
	$APPLICATION->ThrowException($e);
	$message = new CAdminMessage(GetMessage('STAT_FORM_ERROR_SAVE'), $e);
	echo $message->Show();
}
?>
<a name="tb"></a>
<form method="POST" action="<?=$APPLICATION->GetCurPage()?>">
<?=bitrix_sessid_post()?>
<input type="hidden" name="ID" value=<?php echo $ID?>>
<input type="hidden" name="lang" value="<?=LANGUAGE_ID?>">
<?php
$tabControl->Begin();
?>
<?php
//********************
//General Tab
//********************
$tabControl->BeginNextTab();
?>
	<tr>
		<td width="40%"><?php echo GetMessage('STAT_ACTIVE')?></td>
		<td width="60%"><?php echo InputType('checkbox', 'ACTIVE', 'Y', $formData['ACTIVE'], false) ?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_CHECK_ACTIVITY')?></td>
		<td><?php echo InputType('checkbox', 'CHECK_ACTIVITY', 'Y', $formData['CHECK_ACTIVITY'], false) ?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_STATISTICS')?></td>
		<td><?php echo InputType('checkbox', 'SAVE_STATISTIC', 'Y', $formData['SAVE_STATISTIC'], false) ?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_PIE_CHART')?></td>
		<td><?php echo InputType('checkbox', 'DIAGRAM_DEFAULT', 'Y', $formData['DIAGRAM_DEFAULT'], false) ?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_HIT_KEEP_DAYS')?></td>
		<td><input type="text" name="HIT_KEEP_DAYS" size="5" value="<?php echo $formData['HIT_KEEP_DAYS']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_DYNAMIC_KEEP_DAYS')?></td>
		<td><input type="text" name="DYNAMIC_KEEP_DAYS" size="5" value="<?php echo $formData['DYNAMIC_KEEP_DAYS']?>"></td>
	</tr>
	<tr class="adm-detail-required-field">
		<td><?php echo GetMessage('STAT_NAME')?></td>
		<td><input type="text" name="NAME" size="40" maxlength="50" value="<?php echo $formData['NAME']?>"></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_USER_AGENT')?></td>
		<td><input type="text" name="USER_AGENT" size="40" maxlength="500" value="<?php echo $formData['USER_AGENT']?>"></td>
	</tr>
	<tr>
		<td><?=GetMessage('STAT_SEARCHER_DOMAINS')?></td>
		<td>
			<table border="0" cellspacing="1" cellpadding="0">
				<tr>
					<td><?php echo GetMessage('STAT_DOMAIN')?></td>
					<td><?php echo GetMessage('STAT_VARIABLE')?></td>
					<td><?php echo GetMessage('STAT_CHAR_SET')?></td>
				</tr>
				<?php
				$rs = CSearcher::GetDomainList('s_id', 'asc', ['SEARCHER_ID' => $ID]);
				$i = 1;
				while ($arDomain = $rs->GetNext())
				{
					?>
					<tr>
						<td><input type="hidden" name="PARAM[]" value="<?php echo $i?>"><input type="hidden" name="PARAM_ID_<?php echo $i?>" value="<?php echo $arDomain['ID']?>"><input type="text" name="DOMAIN_<?php echo $i?>" value="<?php echo $arDomain['DOMAIN']?>" size="30"></td>
						<td><input type="text" name="VARIABLE_<?php echo $i?>" value="<?php echo $arDomain['VARIABLE']?>" size="10"></td>
						<td><input type="text" name="CHAR_SET_<?php echo $i?>" value="<?php echo $arDomain['CHAR_SET']?>" size="20"></td>
					</tr>
					<?php
					$i++;
				}
				$count = $i + 5;
				while ($i <= $count)
				{
					?>
					<tr>
						<td><input type="hidden" name="PARAM[]" value="<?php echo $i?>"><input type="hidden" name="PARAM_ID_<?php echo $i?>" value="0"><input type="text" name="DOMAIN_<?php echo $i?>" size="30" value="<?php echo htmlspecialcharsbx($request->get('DOMAIN_' . $i))?>"></td>
						<td><input type="text" name="VARIABLE_<?php echo $i?>" size="10" value="<?php echo htmlspecialcharsbx($request->get('VARIABLE_' . $i))?>"></td>
						<td><input type="text" name="CHAR_SET_<?php echo $i?>" size="20" value="<?php echo htmlspecialcharsbx($request->get('CHAR_SET_' . $i))?>"></td>
					</tr>
					<?php
					$i++;
				}
				?>
			</table>
		</td>
	</tr>
<?php
$tabControl->EndTab();
$tabControl->Buttons(['disabled' => ($STAT_RIGHT < 'W'), 'back_url' => 'searcher_list.php?lang=' . LANGUAGE_ID]);
$tabControl->End();
?>
</form>
<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
