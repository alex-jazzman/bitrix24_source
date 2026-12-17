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

$context = ($_REQUEST['context'] === 'tab' ? 'tab' : '');
if ($_REQUEST['table_id'] === 't_path_list_COUNTER')
{
	$table_id = 't_path_list_COUNTER';
}
elseif ($_REQUEST['table_id'] === 't_path_list_COUNTER_FULL_PATH')
{
	$table_id = 't_path_list_COUNTER_FULL_PATH';
}
else
{
	$table_id = '';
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

$arrADV = [];
$arrADV_DETAIL = [];
$rs = CAdv::GetList();
while ($ar = $rs->Fetch())
{
	$arrADV[$ar['ID']] = $ar['REFERER1'] . ' / ' . $ar['REFERER2'] . ' [' . $ar['ID'] . ']';
	$arrADV_DETAIL[$ar['ID']] = ['REFERER1' => $ar['REFERER1'], 'REFERER2' => $ar['REFERER2']];
}

if (isset($find_referer1) && $find_referer1 <> '')
{
	$find_adv = [];
	foreach ($arrADV_DETAIL as $ADV_ID => $ADV_DETAIL)
	{
		if ($ADV_DETAIL['REFERER1'] == $find_referer1 && !in_array($ADV_ID, $find_adv))
		{
			$find_adv[] = $ADV_ID;
		}
	}
}
if (isset($find_referer2) && $find_referer2 <> '')
{
	$find_adv = [];
	foreach ($arrADV_DETAIL as $ADV_ID => $ADV_DETAIL)
	{
		if ($ADV_DETAIL['REFERER2'] == $find_referer2 && !in_array($ADV_ID, $find_adv))
		{
			$find_adv[] = $ADV_ID;
		}
	}
}

$find_diagram_type = $request->get('find_diagram_type');
if (isset($find_diagram_type))
{
	if ($find_diagram_type != 'COUNTER_FULL_PATH')
	{
		$find_diagram_type = 'COUNTER';
	}
}
else
{
	$find_diagram_type = false;
}

if ($context == 'tab')
{
	$sTableID = 't_path_list_' . $find_diagram_type;
}
else
{
	$sTableID = 't_path_list';
}

$oSort = new CAdminSorting($sTableID, 's_counter', 'desc');
/** @var string $by */
/** @var string $order */
$lAdmin = new CAdminList($sTableID, $oSort);

$filter = new CAdminFilter(
	$sTableID . '_filter_id',
	[
		GetMessage('STAT_F_STEPS'),
		GetMessage('STAT_F_FIRST_PAGE'),
		GetMessage('STAT_F_PAGE'),
		GetMessage('STAT_F_LAST_PAGE'),
		GetMessage('STAT_F_ADV'),
		GetMessage('STAT_F_ADV_DATA_TYPE'),

	]
);

if ($lAdmin->IsDefaultFilter())
{
	$find_date1_DAYS_TO_BACK = 90;
	$find_first_page = '~/bitrix/';
	$set_filter = 'Y';
}

$FilterArr = [
	'find_date1', 'find_date2',
	'find_steps1','find_steps2',
	'find_first_page_site_id','find_first_page_404','find_first_page','find_first_page_exact_match',
	'find_page_site_id','find_page_404','find_page',
	'find_last_page_site_id','find_last_page_404','find_last_page','find_last_page_exact_match',
	'find_adv',
	'find_adv_data_type',
];

$findFilter = $lAdmin->InitFilter($FilterArr);

//Restore & Save settings (windows registry like)
/** @var string|null $saved_diagram_type */
$saved_diagram_type = null;
$arSettings = ['saved_diagram_type'];
InitFilterEx($arSettings, $sTableID . '_settings', 'get');

if ($find_diagram_type === false)//Restore saved setting
{
	if ($saved_diagram_type <> '')
	{
		$find_diagram_type = $saved_diagram_type;
	}
	else
	{
		$find_diagram_type = 'COUNTER';
	}
}
elseif ($saved_diagram_type != $find_diagram_type)
{
//Set if changed
	$saved_diagram_type = $find_diagram_type;
}

InitFilterEx($arSettings, $sTableID . '_settings', 'set');

$findFilter['find_first_page_exact_match'] = ($findFilter['find_first_page_exact_match'] == 'Y') ? 'Y' : 'N';
$findFilter['find_last_page_exact_match'] = ($findFilter['find_last_page_exact_match'] == 'Y') ? 'Y' : 'N';

$find_adv = $request->get('find_adv');
if (is_array($find_adv))
{
	$find_adv_names = [];
	foreach ($find_adv as $value)
	{
		//$find_adv[$key]=intval($value);
		$find_adv_names[] = $arrADV[$value];
	}
}
else
{
	$find_adv = [];
	$find_adv_names = [];
}

AdminListCheckDate($lAdmin, ['find_date1' => $findFilter['find_date1'], 'find_date2' => $findFilter['find_date2']]);

$arFilter = [
	'DATE1' => $findFilter['find_date1'],
	'DATE2' => $findFilter['find_date2'],
	'FIRST_PAGE' => $findFilter['find_first_page'],
	'FIRST_PAGE_SITE_ID' => $findFilter['find_first_page_site_id'],
	'FIRST_PAGE_404' => $findFilter['find_first_page_404'],
	'LAST_PAGE' => $findFilter['find_last_page'],
	'LAST_PAGE_SITE_ID' => $findFilter['find_last_page_site_id'],
	'LAST_PAGE_404' => $findFilter['find_last_page_404'],
	'PAGE' => $findFilter['find_page'],
	'PAGE_SITE_ID' => $findFilter['find_page_site_id'],
	'PAGE_404' => $findFilter['find_page_404'],
	'ADV' => implode(' | ', $find_adv),
	'ADV_DATA_TYPE' => $findFilter['find_adv_data_type'],
	'STEPS1' => $findFilter['find_steps1'],
	'STEPS2' => $findFilter['find_steps2'],
	'FIRST_PAGE_EXACT_MATCH' => $findFilter['find_first_page_exact_match'],
	'LAST_PAGE_EXACT_MATCH' => $findFilter['find_last_page_exact_match'],
];

global $by, $order;

$rsPath = CPath::GetList($request->get('parent_id'), $find_diagram_type, $by, $order, $arFilter);

$str_err_404 = 'ERROR_404: ';

$arrPath = [];
$max_counter = 0;
$sum_counter = 0;
while ($arPath = $rsPath->Fetch())
{
	$arrPath[] = $arPath;
	$sum_counter += $arPath['COUNTER'];
	if (intval($arPath['COUNTER']) > $max_counter)
	{
		$max_counter = intval($arPath['COUNTER']);
	}
}
$rsPath = new CDBResult;
$rsPath->InitFromArray($arrPath);

$rsData = new CAdminResult($rsPath, $sTableID);
$rsData->NavStart();

$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_PATH_PAGES')));

$lAdmin->BeginPrologContent();

if ($find_diagram_type == 'COUNTER'):
	if ($request->get('parent_id') <> '') :
	?>
		<table cellspacing=0 cellpadding=0 class="list">
			<tr class="gutter">
				<td><div class="empty"></div></td>
				<td><div class="empty"></div></td>
				<td><div class="empty"></div></td>
				<td><div class="empty"></div></td>
			</tr>
		<tr class="head">
			<td>&nbsp;</td>
			<td><?=GetMessage('STAT_PATH_PART')?></td>
			<td><?=GetMessage('STAT_TRANSFER')?></td>
			<td><?=GetMessage('STAT_PERCENT')?></td>
		</tr>
	<?php
		$rsParentPath = CPath::GetByID($request->get('parent_id'));
		if ($arParentPath = $rsParentPath->Fetch()):
			$arrPages = explode("\n", $arParentPath['PAGES']);
			$path_id = '';
			$max = 0;
			$i = 0;
			foreach ($arrPages as $page):
				if ($page <> '') :
					$i++;
					$arr = [];
					$site_url = '';
					if (preg_match('#\[(.+?)\] #', $page, $arr))
					{
						$page = str_replace($arr[0], '', $page);
						$site_url = $arSites[$arr[1]];
					}
					$err_404 = 'N';
					if (mb_substr($page, 0, mb_strlen($str_err_404)) == $str_err_404)
					{
						$err_404 = 'Y';
						$page = mb_substr($page, mb_strlen($str_err_404), mb_strlen($page));
					}
					?>
					<tr>
						<td nowrap><?=$i?></td>
						<td nowrap><a title="<?=GetMessage('STAT_GO')?>" href="<?=htmlspecialcharsbx($page)?>">&raquo;</a>&nbsp;<?php
							$new_path_id = GetStatPathID($page, $path_id);
							$arParent[$new_path_id] = $path_id;
							$path_id = $new_path_id;
							if ($path_id != $request->get('parent_id')) :
								$prev_parent_path = $path_id;
								$action_url = 'path_list.php?lang=' . LANGUAGE_ID . '&find_diagram_type=COUNTER&parent_id=' . urlencode($path_id) . '&context=' . urlencode($context);
								$action_js = ($table_id == '' ? $sTableID : $table_id) . ".GetAdminList('" . CUtil::JSEscape($action_url) . "');";
									?><a href="javascript:void(0)" onclick="<?php echo htmlspecialcharsbx($action_js)?>"><?php
								if ($err_404 == 'Y'):
									?><span class="stat_attention"><?php echo htmlspecialcharsEx(TruncateText($page, 65))?></span><?php
								else:
									echo htmlspecialcharsEx(TruncateText($page, 65));
								endif;
								?></a><?php
							else :
								if ($err_404 == 'Y'):
									?><span class="stat_attention"><?php echo htmlspecialcharsEx(TruncateText($page, 65))?></span><?php
								else:
									echo htmlspecialcharsEx(TruncateText($page, 65));
								endif;
							endif;
							$arFilter['PATH_ID'] = $path_id;
							$z = CPath::GetList($arParent[$path_id], $find_diagram_type, '', '', $arFilter);
							$zr = $z->Fetch();
							$counter = $zr['COUNTER'];
							if ($i == 1)
							{
								$max = $counter;
							}

							$percent = ($counter * 100) / $max;
							$percent_f = number_format($percent, 2, '.', '');
							$percent_m = number_format(100 - $percent, 2, '.', '');

							$alt = '';
							if ($i == 1)
							{
								$alt = GetMessage('STAT_PATH_START');
							}
							else
							{
								$alt = GetMessage('STAT_PATH_ALT_1') . ' ' . $counter . '. ' . GetMessage('STAT_PATH_ALT_2') . ' ' . $percent_f . '%. ' . GetMessage('STAT_PATH_ALT_3') . ' ' . $percent_m . '%';
							}
						?></td>
						<td nowrap align="right" width="15%">&nbsp;<?=intval($counter)?></td>
						<td nowrap align="right" width="15%"><span title="<?=$alt?>">&nbsp;<?=($i > 1) ? $percent_f . '%' : ''?></span></td>
					</tr>
				<?php
				endif;
			endforeach;
		endif;
		?></table>
	<?php
	endif;
endif;

$lAdmin->EndPrologContent();

$arHeaders = [];

$arHeaders[] = ['id' => 'NUMBER', 'content' => GetMessage('STAT_NUM'), 'default' => true, 'align' => 'right'];
$arHeaders[] = ['id' => 'URL', 'content' => GetMessage('STAT_PAGE'), 'sort' => 's_url', 'default' => true,];
$arHeaders[] = ['id' => 'COUNTER', 'content' => GetMessage('STAT_TRANSFER'), 'sort' => 's_counter', 'default' => true, 'align' => 'right'];
$arHeaders[] = ['id' => 'PERCENT', 'content' => GetMessage('STAT_PERCENT'), 'default' => true, 'align' => 'right',];

$lAdmin->AddHeaders($arHeaders);

$number = (intval($rsData->NavPageNomer) - 1) * intval($rsData->NavPageSize);
$max_width = 90;
$max_relation = ($max_counter * 100) / $max_width;

while ($arRes = $rsData->GetNext())
{
	$w = round(($arRes['COUNTER'] * 100) / $max_relation);
	$q = number_format(($arRes['COUNTER'] * 100) / $sum_counter, 2, '.', '');
	$number++;

	$row = & $lAdmin->AddRow($number, $arRes);

	$str = '';

	if ($find_diagram_type == 'COUNTER')
	{
		$action_url = 'path_list.php?lang=' . LANGUAGE_ID . '&find_diagram_type=COUNTER&parent_id=' . urlencode($arRes['PATH_ID']) . '&context=' . urlencode($context);
		$action_js = ($table_id == '' ? $sTableID : $table_id) . ".GetAdminList('" . CUtil::JSEscape($action_url) . "');";
		$str .= '';
		$str .= '<a title="' . GetMessage('STAT_GO') . '" href="' . $arRes['LAST_PAGE'] . '">&raquo;</a>&nbsp;<a title="' . GetMessage('STAT_NEXT_STEP') . '" href="javascript:void(0)" onclick="' . htmlspecialcharsbx($action_js) . '">';

		if ($arRes['LAST_PAGE_404'] == 'Y')
		{
			$str .= '<span class="stat_attention">' . TruncateText($arRes['LAST_PAGE'], 65) . '</span>';
		}
		else
		{
			$str .= TruncateText($arRes['LAST_PAGE'], 65);
		}
	}
	else
	{
		$arrPAGES = explode("\n", $arRes['PAGES']);
		$path_id = '';

		foreach ($arrPAGES as $page)
		{
			if ($page <> '')
			{
				$arr = [];
				$site_url = '';
				if (preg_match('#\[(.+?)\] #', $page, $arr))
				{
					$page = str_replace($arr[0], '', $page);
					$site_url = $arSites[$arr[1]];
				}

				$err_404 = 'N';
				if (mb_substr($page, 0, mb_strlen($str_err_404)) == $str_err_404)
				{
					$err_404 = 'Y';
					$page = mb_substr($page, mb_strlen($str_err_404), mb_strlen($page));
				}
				$path_id = GetStatPathID($page, $path_id);
				$action_url = 'path_list.php?lang=' . LANGUAGE_ID . '&find_diagram_type=COUNTER&parent_id=' . urlencode($path_id) . '&context=' . urlencode($context);
				$action_js = ($table_id == '' ? $sTableID : $table_id) . ".GetAdminList('" . CUtil::JSEscape($action_url) . "');";
				$str .= '<a title="' . GetMessage('STAT_GO') . '" href="' . $page . '">&raquo;</a>&nbsp;<a title="' . GetMessage('STAT_NEXT_PAGES') . '" href="javascript:void(0)" onclick="' . htmlspecialcharsbx($action_js) . '">';
				if ($err_404 == 'Y')
				{
					$str .= '<span class="stat_attention">' . TruncateText($page, 65) . '</span>';
				}
				else
				{
					$str .= TruncateText($page, 80);
				}

				$str .= '<br>';
			}
		}
	}

	$row->AddViewField('URL', $str);

	$row->AddViewField('NUMBER', $number);
	$row->AddViewField('PERCENT', $q . '%');
}

$lAdmin->AddFooter(
	[
		['title' => GetMessage('MAIN_ADMIN_LIST_SELECTED'), 'value' => $rsData->SelectedRowsCount()],
		['title' => GetMessage('STAT_TOTAL'), 'value' => $sum_counter],
	]
);

$aContext = [];
if ($request->get('parent_id') <> '')
{
	$aContext[] = [
		'TEXT' => GetMessage('STAT_ENTER_POINTS_S'),
		'ICON' => 'btn_list',
		'LINK' => '/bitrix/admin/path_list.php?lang=' . LANG . '&set_default=Y&find_diagram_type=COUNTER_FULL_PATH',
	];
}

$aContext[] =
	[
		'TEXT' => ($find_diagram_type != 'COUNTER_FULL_PATH' ? GetMessage('STAT_F_SEGMENT_PATH') : GetMessage('STAT_F_FULL_PATH')),
		'MENU' => [
			[
				'TEXT' => GetMessage('STAT_F_SEGMENT_PATH'),
				'ACTION' => $lAdmin->ActionDoGroup(0, '', 'find_diagram_type=COUNTER'),
				'ICON' => ($find_diagram_type == 'COUNTER' ? 'checked' : ''),
			],
			[
				'TEXT' => GetMessage('STAT_F_FULL_PATH'),
				'ACTION' => $lAdmin->ActionDoGroup(0, '', 'find_diagram_type=COUNTER_FULL_PATH'),
				'ICON' => ($find_diagram_type == 'COUNTER_FULL_PATH' ? 'checked' : ''),
			],
		],
	];

if ($context != 'tab')
{
	$lAdmin->AddAdminContextMenu($aContext);
}

$lAdmin->CheckListMode();

$APPLICATION->SetTitle(GetMessage('STAT_RECORDS_LIST'));

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';
?>


<form name="form1" method="GET" action="<?php echo $APPLICATION->GetCurPage()?>">
<?php $filter->Begin();?>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_PERIOD') . ':'?></td>
	<td width="0%" nowrap><?php echo CalendarPeriod('find_date1', $findFilter['find_date1'], 'find_date2', $findFilter['find_date2'], 'form1', 'Y')?></td>
</tr>
<tr>
	<td><?php echo GetMessage('STAT_F_STEPS')?>:</td>
	<td><input type="text" name="find_steps1" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_steps1'])?>"><?php echo '&nbsp;' . GetMessage('STAT_TILL') . '&nbsp;'?><input type="text" name="find_steps2" size="10" value="<?php echo htmlspecialcharsbx($findFilter['find_steps2'])?>"></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_FIRST_PAGE')?>:</td>
	<td width="0%" nowrap><?php
		echo SelectBoxFromArray('find_first_page_site_id', $arSiteDropdown, $findFilter['find_first_page_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_first_page_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_first_page_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_first_page" size="37" value="<?php echo htmlspecialcharsbx($findFilter['find_first_page'])?>"><?=ShowExactMatchCheckbox('find_first_page')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_PAGE')?>:</td>
	<td width="0%" nowrap><?php
		echo SelectBoxFromArray('find_page_site_id', $arSiteDropdown, $findFilter['find_page_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_page_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_page_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_page" size="37" value="<?php echo htmlspecialcharsbx($findFilter['find_page'])?>">&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign="center">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_LAST_PAGE')?>:</td>
	<td width="0%" nowrap><?php
		echo SelectBoxFromArray('find_last_page_site_id', $arSiteDropdown, $findFilter['find_last_page_site_id'], GetMessage('STAT_D_SITE'));
	?>&nbsp;<?php
		echo SelectBoxFromArray('find_last_page_404', ['reference' => [GetMessage('STAT_YES'), GetMessage('STAT_NO')], 'reference_id' => ['Y','N']], htmlspecialcharsbx($findFilter['find_last_page_404']), GetMessage('STAT_404'));
	?>&nbsp;<input type="text" name="find_last_page" size="37" value="<?php echo htmlspecialcharsbx($findFilter['find_last_page'])?>"><?=ShowExactMatchCheckbox('find_last_page')?>&nbsp;<?=ShowFilterLogicHelp()?></td>
</tr>
<tr valign="top">
	<td width="0%" nowrap valign="top"><?php
		echo GetMessage('STAT_F_ADV')?>:<br><img src="/bitrix/images/statistic/mouse.gif" width="44" height="21" border=0 alt=""></td>
	<td width="100%" nowrap>
	<?php
		echo SelectBoxMFromArray('find_adv[]', ['REFERENCE' => $find_adv_names, 'REFERENCE_ID' => $find_adv], $find_adv, '', false, '5', 'style="width:300px;"');
		?>
	<script>
	function selectEventType(form, field)
	{
		jsUtils.OpenWindow('adv_multiselect.php?lang=<?=LANG?>&form='+form+'&field='+field, 600, 600);
	}
	jsSelectUtils.sortSelect('find_adv[]');
	jsSelectUtils.selectAllOptions('find_adv[]');
	</script>
	<br>
	<input type="button" OnClick="selectEventType('find_form','find_adv[]')" value="<?=GetMessage('MAIN_ADMIN_MENU_ADD')?>...">&nbsp;
	<input type="button" OnClick="jsSelectUtils.deleteSelectedOptions('find_adv[]');" value="<?=GetMessage('MAIN_ADMIN_MENU_DELETE')?>">
		</td>
</tr>
<tr valign="top">
	<td width="0%" nowrap><?php echo GetMessage('STAT_F_ADV_DATA_TYPE')?>:</td>
	<td width="0%" nowrap><?php
		$arr = [
			'reference' => [
				GetMessage('STAT_ADV_SUMMA'),
				GetMessage('STAT_ADV_NO_BACK'),
				GetMessage('STAT_ADV_BACK')
			],
			'reference_id' => ['S', 'P','B'],
		];
		echo SelectBoxFromArray('find_adv_data_type', $arr, htmlspecialcharsbx($findFilter['find_adv_data_type']));
		?></td>
</tr>
<?php $filter->Buttons(['table_id' => $sTableID, 'url' => $APPLICATION->GetCurPage(), 'form' => 'form1']);$filter->End();?>
</form>

<?php
if ($message)
{
	echo $message->Show();
}
$lAdmin->DisplayList();

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
