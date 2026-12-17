<?php
IncludeModuleLangFile($_SERVER['DOCUMENT_ROOT'] . BX_ROOT . '/modules/main/options.php');
IncludeModuleLangFile(__FILE__);

function CheckFDate($date, $mess) // date check
{
	global $strError;
	if ($date <> '')
	{
		$str = '';
		if (!CheckDateTime($date))
		{
			$str .= $mess . '<br>';
		}
		$strError .= $str;
		if ($str <> '')
		{
			return false;
		}
	}
	return true;
}

/** @var CMain $APPLICATION */
/** @var CDatabase $DB */

/** @var \Bitrix\Main\HttpRequest $request */
$request = \Bitrix\Main\Context::getCurrent()->getRequest();

$statDB = CDatabase::GetModuleConnection('statistic');
$module_id = 'statistic';
$STAT_RIGHT = $APPLICATION->GetGroupRight($module_id);
$strError = '';
$bCheckForDDL = false;
if ($STAT_RIGHT >= 'R'):
	$aTabs = [
		['DIV' => 'edit1', 'TAB' => GetMessage('MAIN_TAB_SET'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('MAIN_TAB_TITLE_SET')],
		['DIV' => 'edit6', 'TAB' => GetMessage('STAT_OPT_TAB_ADV'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_ADV_TITLE')],
		['DIV' => 'edit7', 'TAB' => GetMessage('STAT_OPT_TAB_CITY'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_CITY_TITLE')],
		['DIV' => 'edit2', 'TAB' => GetMessage('STAT_OPT_TAB_STORAGE'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_STORAGE_TITLE')],
		['DIV' => 'edit3', 'TAB' => GetMessage('STAT_OPT_TAB_TIME'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_TIME_TITLE')],
		['DIV' => 'edit4', 'TAB' => GetMessage('STAT_OPT_TAB_SKIP'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_SKIP_TITLE')],
		['DIV' => 'edit5', 'TAB' => GetMessage('MAIN_TAB_RIGHTS'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('MAIN_TAB_TITLE_RIGHTS')],
	];
	$tabControl = new CAdminTabControl('tabControl', $aTabs);

	$aTabs = [
		['DIV' => 'fedit2', 'TAB' => GetMessage('STAT_OPT_TAB_CLEANUP'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_CLEANUP_TITLE')],
	];
	if (mb_strtolower($statDB->type) == 'mysql')
	{
		$aTabs[] = ['DIV' => 'fedit3', 'TAB' => GetMessage('STAT_OPT_TAB_OPTIMIZE'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_OPTIMIZE_TITLE')];
	}
	if ($STAT_RIGHT >= 'W' && ($bCheckForDDL = CStatistics::CheckForDDL()))
	{
		$aTabs[] = ['DIV' => 'fedit4', 'TAB' => GetMessage('STAT_OPT_TAB_INDEX'), 'ICON' => 'statistic_settings', 'TITLE' => GetMessage('STAT_OPT_TAB_INDEX_TITLE')];
	}
	$tabControl2 = new CAdminTabControl('tabControl2', $aTabs, true, true);

	if ($_SERVER['REQUEST_METHOD'] == 'POST' && $STAT_RIGHT == 'W' && $request->get('RestoreDefaults') && check_bitrix_sessid())
	{
		COption::RemoveOption($module_id);
		$z = CGroup::GetList('id', 'asc', ['ACTIVE' => 'Y', 'ADMIN' => 'N']);
		while ($zr = $z->Fetch())
		{
			$APPLICATION->DelGroupRight($module_id, [$zr['ID']]);
		}
		LocalRedirect($APPLICATION->GetCurPage() . '?mid=' . urlencode($request->get('mid')) . '&lang=' . urlencode(LANGUAGE_ID) . '&back_url_settings=' . urlencode($request->get('back_url_settings')) . '&' . $tabControl->ActiveTabParam());
	}

	$cookie_name = COption::GetOptionString('main', 'cookie_name', 'BITRIX_SM');

	$arOPTIONS =	[
		'TAB1' => [
			'ONLINE_INTERVAL' => ['ONLINE_INTERVAL', GetMessage('STAT_OPT_ONLINE_INTERVAL'), ['text', 5]],
			'RECORDS_LIMIT' => ['RECORDS_LIMIT', GetMessage('STAT_OPT_RECORDS_LIMIT'), ['text', 5]],
			'GRAPH_WEIGHT' => ['GRAPH_WEIGHT', GetMessage('STAT_OPT_GRAPH_WEIGHT'), ['text', 5]],
			'GRAPH_HEIGHT' => ['GRAPH_HEIGHT', GetMessage('STAT_OPT_GRAPH_HEIGHT'), ['text', 5]],
			'DIAGRAM_DIAMETER' => ['DIAGRAM_DIAMETER', GetMessage('STAT_OPT_DIAGRAM_DIAMETER'), ['text', 5]],
			'STAT_LIST_TOP_SIZE' => ['STAT_LIST_TOP_SIZE', GetMessage('STAT_OPT_STAT_LIST_TOP_SIZE'), ['text', 5]],
			'ADV_DETAIL_TOP_SIZE' => ['ADV_DETAIL_TOP_SIZE', GetMessage('STAT_OPT_ADV_DETAIL_TOP_SIZE'), ['text', 5]],
			'SAVE_SESSION_DATA' => ['SAVE_SESSION_DATA', GetMessage('STAT_OPT_SAVE_SESSION_DATA'), ['checkbox', 'Y']],
			'USE_AUTO_OPTIMIZE' => '',
			'BASE_CURRENCY' => '',
		],

		'TAB2' => [
			1 => GetMessage('STAT_OPT_TIME_TRAFFIC_SECTION'),
			'VISIT_DAYS' => ['VISIT_DAYS', GetMessage('STAT_OPT_TIME_VISIT_DAYS'), ['text', 5], 'CStatistics::CleanUpVisits();','b_stat_page, b_stat_page_adv'],
			'PATH_DAYS' => ['PATH_DAYS', GetMessage('STAT_OPT_TIME_PATH_DAYS'), ['text', 5], 'CStatistics::CleanUpPathDynamic();','b_stat_path, b_stat_path_adv'],

			2 => GetMessage('STAT_OPT_TIME_REFERER_SECTION'),
			'PHRASES_DAYS' => ['PHRASES_DAYS', GetMessage('STAT_OPT_TIME_PHRASES_DAYS'), ['text', 5], 'CStatistics::CleanUpPhrases();','b_stat_phrase_list'],
			'REFERER_LIST_DAYS' => ['REFERER_LIST_DAYS', GetMessage('STAT_OPT_TIME_REFERER_LIST_DAYS'), ['text', 5], 'CStatistics::CleanUpRefererList();','b_stat_referer_list'],
			'REFERER_DAYS' => ['REFERER_DAYS', GetMessage('STAT_OPT_TIME_REFERER_DAYS'), ['text', 5], 'CStatistics::CleanUpReferer();','b_stat_referer'],

			3 => GetMessage('STAT_OPT_TIME_EVENTS_SECTION'),
			'EVENTS_DAYS' => ['EVENTS_DAYS', GetMessage('STAT_OPT_TIME_EVENTS_DAYS'), ['text', 5], 'CStatistics::CleanUpEvents();','b_stat_event_list'],
			'EVENT_DYNAMIC_DAYS' => ['EVENT_DYNAMIC_DAYS', GetMessage('STAT_OPT_TIME_EVENTS_DYNAMIC_DAYS'), ['text', 5], 'CStatistics::CleanUpEventDynamic();','b_stat_event_day'],

			4 => GetMessage('STAT_OPT_TIME_ADV_SECTION'),
			'ADV_GUEST_DAYS' => ['ADV_GUEST_DAYS', GetMessage('STAT_OPT_TIME_ADV_GUEST_DAYS'), ['text', 5], 'CStatistics::CleanUpAdvGuests();','b_stat_adv_guest'],
			'ADV_DAYS' => ['ADV_DAYS', GetMessage('STAT_OPT_TIME_ADV_DAYS'), ['text', 5], 'CStatistics::CleanUpAdvDynamic();','b_stat_adv_day, b_stat_adv_event_day'],

			5 => GetMessage('STAT_OPT_TIME_SEARCHER_SECTION'),
			'SEARCHER_HIT_DAYS' => ['SEARCHER_HIT_DAYS', GetMessage('STAT_OPT_TIME_SEARCHER_HIT_DAYS'), ['text', 5], 'CStatistics::CleanUpSearcherHits();','b_stat_searcher_hit'],
			'SEARCHER_DAYS' => ['SEARCHER_DAYS', GetMessage('STAT_OPT_TIME_SEARCHER_DAYS'), ['text', 5], 'CStatistics::CleanUpSearcherDynamic();','b_stat_searcher_day'],

			6 => GetMessage('STAT_OPT_TIME_GEO_SECTION'),
			'CITY_DAYS' => ['CITY_DAYS', GetMessage('STAT_OPT_TIME_CITY_DAYS'), ['text', 5], 'CStatistics::CleanUpCities();','b_stat_city_day'],
			'COUNTRY_DAYS' => ['COUNTRY_DAYS', GetMessage('STAT_OPT_TIME_COUNTRY_DAYS'), ['text', 5], 'CStatistics::CleanUpCountries();','b_stat_country_day'],

			7 => GetMessage('STAT_OPT_TIME_GUEST_SECTION'),
			'GUEST_DAYS' => ['GUEST_DAYS', GetMessage('STAT_OPT_TIME_GUEST_DAYS'), ['text', 5], 'CStatistics::CleanUpGuests();','b_stat_guest'],

			8 => GetMessage('STAT_OPT_TIME_SESSION_SECTION'),
			'SESSION_DAYS' => ['SESSION_DAYS', GetMessage('STAT_OPT_TIME_SESSION_DAYS'), ['text', 5], 'CStatistics::CleanUpSessions();','b_stat_session'],

			9 => GetMessage('STAT_OPT_TIME_HIT_TITLE'),
			'HIT_DAYS' => ['HIT_DAYS', GetMessage('STAT_OPT_TIME_HIT_DAYS'), ['text', 5], 'CStatistics::CleanUpHits();','b_stat_hit'],
		],

		'TAB3' => [
			1 => GetMessage('STAT_OPT_STORAGE_TRAFFIC_SECTION'),
			'SAVE_VISITS' => ['SAVE_VISITS', GetMessage('STAT_OPT_STORAGE_SAVE_VISITS'), ['checkbox', 'Y']],
			'SAVE_PATH_DATA' => ['SAVE_PATH_DATA', GetMessage('STAT_OPT_STORAGE_SAVE_PATH_DATA'), ['checkbox', 'Y']],
			'MAX_PATH_STEPS' => ['MAX_PATH_STEPS', GetMessage('STAT_OPT_STORAGE_MAX_PATH_STEPS'), ['text', 5]],
			'IMPORTANT_PAGE_PARAMS' => ['IMPORTANT_PAGE_PARAMS', GetMessage('STAT_OPT_STORAGE_IMPORTANT_PAGE_PARAMS'), ['text', 40]],
			'DIRECTORY_INDEX' => ['DIRECTORY_INDEX', GetMessage('STAT_OPT_STORAGE_DIRECTORY_INDEX'), ['text', 40]],

			2 => GetMessage('STAT_OPT_STORAGE_SEARCHER_SECTION'),
			'BROWSERS' => '',

			3 => GetMessage('STAT_OPT_STORAGE_EVENTS_SECTION'),
			'EVENT_GID_BASE64_ENCODE' => ['EVENT_GID_BASE64_ENCODE', GetMessage('STAT_OPT_STORAGE_EVENT_GID_BASE64_ENCODE'), ['checkbox', 'Y']],
			'EVENT_GID_SITE_ID' => ['EVENT_GID_SITE_ID', GetMessage('STAT_OPT_STORAGE2_EVENT_GID_SITE_ID', ['#HREF#' => '/bitrix/admin/event_edit.php?lang=' . LANGUAGE_ID]), ['text', 20]],
			'USER_EVENTS_LOAD_HANDLERS_PATH' => ['USER_EVENTS_LOAD_HANDLERS_PATH', GetMessage('STAT_OPT_STORAGE2_USER_EVENTS_LOAD_HANDLERS_PATH', ['#HREF#' => '/bitrix/admin/event_edit.php?lang=' . LANGUAGE_ID]), ['text', 40]],

			4 => GetMessage('STAT_OPT_STORAGE_REFERER_SECTION'),
			'SAVE_REFERERS' => ['SAVE_REFERERS', GetMessage('STAT_OPT_STORAGE_SAVE_REFERERS'), ['checkbox', 'Y']],
			'REFERER_TOP' => ['REFERER_TOP', GetMessage('STAT_OPT_STORAGE_REFERER_TOP'), ['text', 5]],

			5 => GetMessage('STAT_OPT_STORAGE_HIT_SECTION'),
			'SAVE_HITS' => ['SAVE_HITS', GetMessage('STAT_OPT_STORAGE_SAVE_HITS'), ['checkbox', 'Y']],

		],

		'TAB4' => [
			'SKIP_STATISTIC_WHAT' => '',
			'SKIP_STATISTIC_GROUPS' => '',
			'SKIP_STATISTIC_IP_RANGES' => '',
		],

		'TAB5' => [
			'ADV_NA' => ['ADV_NA', GetMessage('STAT_OPT_ADV_USE_DEFAULT_ADV'), ['checkbox', 'Y']],
			'ADV_AUTO_CREATE' => ['ADV_AUTO_CREATE', GetMessage('STAT_OPT_ADV_AUTO_CREATE'), ['checkbox', 'Y']],
			'REFERER_CHECK' => ['REFERER_CHECK', GetMessage('STAT_OPT_REFERER_CHECK2'), ['checkbox', 'Y']],
			'SEARCHER_EVENTS' => ['SEARCHER_EVENTS', GetMessage('STAT_OPT_SEARCHER_EVENTS'), ['checkbox', 'Y']],
			'REFERER1_SYN' => ['REFERER1_SYN', GetMessage('STAT_OPT_ADV_REFERER1_SYN'), ['text', 30]],
			'REFERER2_SYN' => ['REFERER2_SYN', GetMessage('STAT_OPT_ADV_REFERER2_SYN'), ['text', 30]],
			'REFERER3_SYN' => ['REFERER3_SYN', GetMessage('STAT_OPT_ADV_REFERER3_SYN'), ['text', 30]],
			'ADV_EVENTS_DEFAULT' => '',

			1 => GetMessage('STAT_OPT_ADV_OPENSTAT_SECTION'),
			'OPENSTAT_ACTIVE' => ['OPENSTAT_ACTIVE', GetMessage('STAT_OPT_ADV_OPENSTAT_ACTIVE'), ['checkbox', 'N']],
			'OPENSTAT_R1_TEMPLATE' => ['OPENSTAT_R1_TEMPLATE', GetMessage('STAT_OPT_ADV_OPENSTAT_R1_TEMPLATE'), ['text', 30]],
			'OPENSTAT_R2_TEMPLATE' => ['OPENSTAT_R2_TEMPLATE', GetMessage('STAT_OPT_ADV_OPENSTAT_R2_TEMPLATE'), ['text', 30]],
		],
	];

	if (
		$_SERVER['REQUEST_METHOD'] == 'POST'
		&& $request->get('Update') . $request->get('Apply')
		&& $STAT_RIGHT >= 'W'
		&& check_bitrix_sessid()
	)
	{
		if (CheckFDate($request->get('next_exec'), GetMessage('STAT_OPT_WRONG_NEXT_EXEC')))
		{
			foreach ($arOPTIONS as $arOp)
			{
				foreach ($arOp as $arOption)
				{
					if (is_array($arOption))
					{
						$name = $arOption[0];
						$val = $request->get($name);
						$type = $arOption[2][0];
						if ($type == 'checkbox' && $val != 'Y')
						{
							$val = 'N';
						}
						COption::SetOptionString($module_id, $name, $val);
						if ($request->get($name . '_clear') == 'Y')
						{
							$func = $arOption[3];
							eval($func);
						}
					}
				}
			}

			COption::SetOptionString($module_id, 'IP_LOOKUP_CLASS', $request->get('IP_LOOKUP_CLASS'));
			COption::SetOptionString($module_id, 'ADV_EVENTS_DEFAULT', $request->get('ADV_EVENTS_DEFAULT'));
			COption::SetOptionString($module_id, 'USE_AUTO_OPTIMIZE', $request->get('USE_AUTO_OPTIMIZE'));
			if ($request->get('recount_base_currency') == 'Y')
			{
				CStatistics::RecountBaseCurrency($request->get('BASE_CURRENCY'));
			}

			COption::SetOptionString($module_id, 'BASE_CURRENCY', $request->get('BASE_CURRENCY'));
			$arr = [];
			$arr = preg_split("/[\n\r]+/", $request->get('BROWSERS'));
			$statDB->Query('DELETE FROM b_stat_browser');
			foreach ($arr as $u)
			{
				if ($u <> '')
				{
					$arFields = ['USER_AGENT' => "'" . $statDB->ForSql($u, 255) . "'"];
					$statDB->Insert('b_stat_browser', $arFields);
				}
			}

			$SKIP_STATISTIC_WHAT = $request->get('SKIP_STATISTIC_WHAT');
			if ($SKIP_STATISTIC_WHAT != 'groups' && $SKIP_STATISTIC_WHAT != 'ranges' && $SKIP_STATISTIC_WHAT != 'both')
			{
				$SKIP_STATISTIC_WHAT = 'none';
			}
			COption::SetOptionString($module_id, 'SKIP_STATISTIC_WHAT', $SKIP_STATISTIC_WHAT);

			$arSKIP_STATISTIC_GROUPS = $request->get('arSKIP_STATISTIC_GROUPS');
			if (!is_array($arSKIP_STATISTIC_GROUPS))
			{
				$arSKIP_STATISTIC_GROUPS = [];
			}
			if ($SKIP_STATISTIC_WHAT == 'groups' || $SKIP_STATISTIC_WHAT == 'both')
			{
				if (count($arSKIP_STATISTIC_GROUPS) < 1)
				{
					$strError .= GetMessage('STAT_OPT_ERR_NO_GROUPS') . '<br>';
				}
				else
				{
					COption::SetOptionString($module_id, 'SKIP_STATISTIC_GROUPS', implode(',', $arSKIP_STATISTIC_GROUPS));
			}
				}
			else
			{
				COption::SetOptionString($module_id, 'SKIP_STATISTIC_GROUPS', '');
			}

			if ($SKIP_STATISTIC_WHAT == 'ranges' || $SKIP_STATISTIC_WHAT == 'both')
			{
				if ($request->get('SKIP_STATISTIC_IP_RANGES') == '')
				{
					$strError .= GetMessage('STAT_OPT_ERR_NO_RANGES') . '<br>';
				}
				else
				{
					COption::SetOptionString($module_id, 'SKIP_STATISTIC_IP_RANGES', $request->get('SKIP_STATISTIC_IP_RANGES'));
			}
				}
			else
			{
				COption::SetOptionString($module_id, 'SKIP_STATISTIC_IP_RANGES', '');
			}

			CAgent::RemoveAgent('SendDailyStatistics();', 'statistic');
			if ($request->get('next_exec') <> '')
			{
				CAgent::AddAgent('SendDailyStatistics();', 'statistic', 'Y', 86400, '', 'Y', $request->get('next_exec'));
			}

			$DEFENCE_ON = $request->get('DEFENCE_ON') === 'Y' ? 'Y' : 'N';
			COption::SetOptionString($module_id, 'DEFENCE_ON', $DEFENCE_ON);
			if ($DEFENCE_ON == 'Y')
			{
				COption::SetOptionString($module_id, 'DEFENCE_STACK_TIME', $request->get('DEFENCE_STACK_TIME'));
				COption::SetOptionString($module_id, 'DEFENCE_MAX_STACK_HITS', $request->get('DEFENCE_MAX_STACK_HITS'));
				COption::SetOptionString($module_id, 'DEFENCE_DELAY', $request->get('DEFENCE_DELAY'));
				COption::SetOptionString($module_id, 'DEFENCE_LOG', $request->get('DEFENCE_LOG') === 'Y' ? 'Y' : 'N');
			}
		}

		$Update = $request->get('Update') . $request->get('Apply');
		ob_start();
		require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/admin/group_rights.php';
		ob_end_clean();

		if ($strError == '')
		{
			if ($Update && $request->get('back_url_settings'))
			{
				LocalRedirect($request->get('back_url_settings'));
			}
			else
			{
				LocalRedirect($APPLICATION->GetCurPage() . '?mid=' . urlencode($request->get('mid')) . '&lang=' . urlencode(LANGUAGE_ID) . '&back_url_settings=' . urlencode($request->get('back_url_settings')) . '&' . $tabControl->ActiveTabParam());
			}
		}
	}

	$ADV_EVENTS_DEFAULT = COption::GetOptionString($module_id, 'ADV_EVENTS_DEFAULT');
	$USE_AUTO_OPTIMIZE = COption::GetOptionString($module_id, 'USE_AUTO_OPTIMIZE');
	$BASE_CURRENCY = COption::GetOptionString($module_id, 'BASE_CURRENCY');
	$DEFENCE_ON = COption::GetOptionString($module_id, 'DEFENCE_ON');
	$DEFENCE_STACK_TIME = COption::GetOptionString($module_id, 'DEFENCE_STACK_TIME');
	$DEFENCE_MAX_STACK_HITS = COption::GetOptionString($module_id, 'DEFENCE_MAX_STACK_HITS');
	$DEFENCE_DELAY = COption::GetOptionString($module_id, 'DEFENCE_DELAY');
	$DEFENCE_LOG = COption::GetOptionString($module_id, 'DEFENCE_LOG');

	$BROWSERS = '';
	$rows = $statDB->Query('SELECT USER_AGENT FROM b_stat_browser ORDER BY ID');
	while ($row = $rows->Fetch())
	{
		$BROWSERS .= $row['USER_AGENT'] . "\n";
	}

	$SKIP_STATISTIC_WHAT = COption::GetOptionString($module_id, 'SKIP_STATISTIC_WHAT');
	$arSKIP_STATISTIC_GROUPS = explode(',', COption::GetOptionString($module_id, 'SKIP_STATISTIC_GROUPS'));
	$SKIP_STATISTIC_IP_RANGES = COption::GetOptionString($module_id, 'SKIP_STATISTIC_IP_RANGES');

	if (
		$_SERVER['REQUEST_METHOD'] == 'POST'
		&& $STAT_RIGHT >= 'W'
		&& check_bitrix_sessid()
	)
	{
		if ($request->get('cleanup'))
		{
			if (CheckFDate($request->get('cleanup_date'), GetMessage('STAT_OPT_WRONG_CLEANUP_DATE')))
			{
				set_time_limit(0);
				ignore_user_abort(true);
				if (CStatistics::CleanUp($request->get('cleanup_date'), $arErrors))
				{
					$_SESSION['STAT_strNote'] .= GetMessage('STAT_OPT_CLEAN_UP_OK') . '<br>';
				}
				else
				{
					$strError .= GetMessage('STAT_OPT_CLEAN_UP_ERRORS') . '<br><pre>' . mydump($arErrors) . '</pre><br>';
				}
			}
			if ($strError == '')
			{
				LocalRedirect($APPLICATION->GetCurPage() . '?mid=' . urlencode($request->get('mid')) . '&lang=' . urlencode(LANGUAGE_ID) . '&back_url_settings=' . urlencode($request->get('back_url_settings')) . '&' . $tabControl2->ActiveTabParam());
			}
		}

		if ($request->get('runsql'))
		{
			set_time_limit(0);
			ignore_user_abort(true);
			$bDone = true;
			if (count($ar = CStatistics::GetDDL()) > 0)
			{
				foreach ($ar as $arDDL)
				{
					if (!CStatistics::ExecuteDDL($arDDL['ID']))
					{
						$strError .= $arDDL['SQL_TEXT'] . ':(' . $statDB->db_Error . ')<br>';
						$bDone = false;
					}
				}
			}
			if ($bDone)
			{
				$_SESSION['STAT_strNote'] .= GetMessage('STAT_OPT_INDEXED') . '<br>';
				COption::RemoveOption('statistic', 'sql_to_run');
			}
			if ($strError == '')
			{
				LocalRedirect($APPLICATION->GetCurPage() . '?mid=' . urlencode($request->get('mid')) . '&lang=' . urlencode(LANGUAGE_ID) . '&back_url_settings=' . urlencode($request->get('back_url_settings')) . '&' . $tabControl2->ActiveTabParam());
			}
		}

		if ($request->get('optimize'))
		{
			set_time_limit(0);
			ignore_user_abort(true);
			$fname = $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/db/' . mb_strtolower($statDB->type) . '/optimize.sql';
			if (file_exists($fname))
			{
				$arErrors = $statDB->RunSQLBatch($fname);
				if (!$arErrors)
				{
					$_SESSION['STAT_strNote'] .= GetMessage('STAT_OPT_OPTIMIZED') . '<br>';
				}
				else
				{
					$strError .= GetMessage('STAT_OPT_OPTIMIZE_ERRORS') . '<br>' . mydump($arErrors) . '<br>';
				}
			}
			if ($strError == '')
			{
				LocalRedirect($APPLICATION->GetCurPage() . '?mid=' . urlencode($request->get('mid')) . '&lang=' . urlencode(LANGUAGE_ID) . '&back_url_settings=' . urlencode($request->get('back_url_settings')) . '&' . $tabControl2->ActiveTabParam());
			}
		}
	}

	if ($strError <> '')
	{
		CAdminMessage::ShowMessage($strError);
	}
	if ($_SESSION['STAT_strNote'] <> '')
	{
		CAdminMessage::ShowNote($_SESSION['STAT_strNote']);
		unset($_SESSION['STAT_strNote']);
	}

	$tabControl->Begin();
	?>
	<form name="form_settings" method="POST" action="<?php echo $APPLICATION->GetCurPage()?>?mid=<?=htmlspecialcharsbx($request->get('mid'))?>&amp;lang=<?=LANGUAGE_ID?>">
	<?php $tabControl->BeginNextTab();?>
	<tr>
		<td width="40%">
			<?php echo GetMessage('STAT_OPT_DAILY_REPORT_TIME2')?>
		</td>
		<td nowrap width="60%"><?php
			$next_exec = $request->get('next_exec');
			if ( !$next_exec || $strError == '')
			{
				$strSql = '
					SELECT ' . $DB->DateToCharFunction('NEXT_EXEC') . "	NEXT_EXEC
					FROM b_agent
					WHERE NAME='SendDailyStatistics();' and MODULE_ID='statistic'
				";
				$z = $GLOBALS['DB']->Query($strSql);
				$zr = $z->Fetch();
				$next_exec = $zr['NEXT_EXEC'];
			}

			echo CalendarDate('next_exec', htmlspecialcharsbx($next_exec), 'form_settings', '19');
		?></td>
	</tr>
	<?php
	foreach ($arOPTIONS['TAB1'] as $key => $Option):
		if (!is_array($Option)):
			if ($key == 'USE_AUTO_OPTIMIZE' && mb_strtolower($statDB->type) == 'mysql'):?>
				<tr>
					<td><label for="<?=$key?>"><?php echo GetMessage('STAT_OPT_USE_AUTO_OPTIMIZE')?></label></td>
					<td nowrap><input type="checkbox" name="<?=$key?>" id="<?=$key?>" value="Y" <?php
					if ($request->get($key) == 'Y')
					{
						echo 'checked';
					}?>></td>
				</tr>
			<?php elseif ($key == 'BASE_CURRENCY' && CModule::IncludeModule('currency')):?>
				<tr>
					<td class="adm-detail-valign-top"><?php echo GetMessage('STAT_OPT_BASE_CURRENCY')?></td>
					<td><?php echo CCurrency::SelectBox('BASE_CURRENCY', $BASE_CURRENCY, ' ', true, '') ?><br>
					<input type="checkbox" name="recount_base_currency" id="recount_base_currency" value="Y"><label for="recount_base_currency"><?php echo GetMessage('STAT_OPT_DO_RECOUNT')?></label></td>
				</tr>
			<?php endif;
		else:
			$val = COption::GetOptionString($module_id, $Option[0]);
			$type = $Option[2];
			?>
			<tr>
				<td><label for="<?php echo htmlspecialcharsbx($Option[0])?>"><?php echo $Option[1]?></label></td>
				<td nowrap>
					<?php
					switch ($type[0])
					{
					case 'checkbox':
						?>
						<input type="checkbox" name="<?php echo htmlspecialcharsbx($Option[0])?>" id="<?php echo htmlspecialcharsbx($Option[0])?>" value="Y" <?php echo ($val == 'Y') ? 'checked' : '';?>>
						<?php
						break;
					case 'text':
						?>
						<input type="text" size="<?php echo $type[1]?>" maxlength="255" value="<?php echo htmlspecialcharsbx($val)?>" name="<?php echo htmlspecialcharsbx($Option[0])?>">
						<?php
						break;
					}
					?>
				</td>
			</tr>
		<?php endif;
	endforeach;?>
	<tr class="heading">
		<td align="center" colspan="2" nowrap><?php echo GetMessage('STAT_OPT_GRABBER_DEFENCE_SECTION')?></td>
	</tr>
	<?php if (CModule::IncludeModule('fileman')):?>
	<tr>
		<td align="center" colspan=2>[ <a href="/bitrix/admin/fileman_file_edit.php?lang=<?=LANGUAGE_ID?>&amp;full_src=Y&amp;path=%2Fbitrix%2Factivity_limit.php"><?php echo GetMessage('STAT_OPT_GRABBER_EDIT_503_TEMPLATE_LINK')?></a> ]</td>
	</tr>
	<?php endif;?>
	<tr>
		<td nowrap><label for="DEFENCE_ON"><?php echo GetMessage('STAT_OPT_DEFENCE_ON')?></label></td>
		<td><?php echo InputType('checkbox', 'DEFENCE_ON', 'Y', $DEFENCE_ON, false, '', 'OnClick="ChangeDefenceSwitch()" id="DEFENCE_ON"')?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_OPT_DEFENCE_DELAY')?></td>
		<td><input size="3" type="text" name="DEFENCE_DELAY" id="DEFENCE_DELAY" value="<?=htmlspecialcharsbx($DEFENCE_DELAY)?>">&nbsp;<?php echo GetMessage('STAT_OPT_DEFENCE_DELAY_MEASURE_SEC')?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_OPT_DEFENCE_STACK_TIME')?></td>
		<td><input size="3" type="text" name="DEFENCE_STACK_TIME" id="DEFENCE_STACK_TIME" value="<?=htmlspecialcharsbx($DEFENCE_STACK_TIME)?>">&nbsp;<?php echo GetMessage('STAT_OPT_DEFENCE_STACK_TIME_MEASURE_SEC')?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_OPT_DEFENCE_MAX_STACK_HITS')?></td>
		<td><input size="3" type="text" name="DEFENCE_MAX_STACK_HITS" id="DEFENCE_MAX_STACK_HITS" value="<?=htmlspecialcharsbx($DEFENCE_MAX_STACK_HITS)?>">&nbsp;<?php echo GetMessage('STAT_OPT_DEFENCE_MAX_STACK_HITS_MEASURE')?></td>
	</tr>
	<tr>
		<td nowrap><label for="DEFENCE_LOG"><?php echo GetMessage('STAT_OPT_DEFENCE_LOG', ['#HREF#' => '/bitrix/admin/event_log.php?lang=' . LANGUAGE_ID . '&set_filter=Y&find_type=audit_type_id&find_audit_type[]=STAT_ACTIVITY_LIMIT'])?></label></td>
		<td><?php echo InputType('checkbox', 'DEFENCE_LOG', 'Y', $DEFENCE_LOG)?></td>
	</tr>
	<?php $tabControl->EndTab();?>
	<script>
	function ChangeDefenceSwitch()
	{
		var obSwitch = document.getElementById("DEFENCE_ON");
		document.getElementById("DEFENCE_DELAY").disabled = !obSwitch.checked;
		document.getElementById("DEFENCE_STACK_TIME").disabled = !obSwitch.checked;
		document.getElementById("DEFENCE_MAX_STACK_HITS").disabled = !obSwitch.checked;
		document.getElementById("DEFENCE_MAX_STACK_HITS").disabled = !obSwitch.checked;
		document.getElementById("DEFENCE_LOG").disabled = !obSwitch.checked;
	}
	ChangeDefenceSwitch();
	</script>

	<?php $tabControl->BeginNextTab();
	foreach ($arOPTIONS['TAB5'] as $key => $Option):
		if (!is_array($Option)):
			if ($key == 'ADV_EVENTS_DEFAULT'):?>
				<tr>
					<td width="40%"><?php echo GetMessage('STAT_OPT_ADV_EVENTS_DEFAULT')?></td>
					<td nowrap width="60%"><?php
						$arr = [
							'reference' => [
								GetMessage('STAT_OPT_ADV_EVENTS_SHOW_LINK'),
								GetMessage('STAT_OPT_ADV_EVENTS_SHOW_LIST'),
								GetMessage('STAT_OPT_ADV_EVENTS_GROUP_BY_EVENT1'),
								GetMessage('STAT_OPT_ADV_EVENTS_GROUP_BY_EVENT2'),
							],
							'reference_id' => [
								'link',
								'list',
								'event1',
								'event2',
							],
						];
						echo SelectBoxFromArray('ADV_EVENTS_DEFAULT', $arr, htmlspecialcharsbx($ADV_EVENTS_DEFAULT));
					?></td>
				</tr>
			<?php else:?>
				<tr class="heading">
					<td valign="top" colspan="2" align="center"><b><?=$Option?></b></td>
				</tr>
			<?php endif;
		else:
			$val = COption::GetOptionString($module_id, $Option[0]);
			$type = $Option[2];
			?>
			<tr>
				<td width="40%" <?php
				if ($type[0] == 'textarea')
				{
					echo 'class="adm-detail-valign-top"';
				}?>><label for="<?php echo htmlspecialcharsbx($Option[0])?>"><?php echo $Option[1]?></label></td>
				<td nowrap width="60%">
					<?php if ($type[0] == 'checkbox'):?>
						<input type="checkbox" name="<?php echo htmlspecialcharsbx($Option[0])?>" id="<?php echo htmlspecialcharsbx($Option[0])?>" value="Y"<?php
						if ($val == 'Y')
						{
							echo' checked';
						}?>>
					<?php elseif ($type[0] == 'text'):?>
						<input type="text" size="<?php echo $type[1]?>" maxlength="255" value="<?php echo htmlspecialcharsbx($val)?>" name="<?php echo htmlspecialcharsbx($Option[0])?>">
					<?php elseif ($type[0] == 'textarea'):?>
						<textarea rows="<?php echo $type[1]?>" cols="<?php echo $type[2]?>" name="<?php echo htmlspecialcharsbx($Option[0])?>"><?php echo htmlspecialcharsbx($val)?></textarea>
					<?php endif;?>
				</td>
			</tr>
		<?php endif;
	endforeach;

	$tabControl->BeginNextTab();?>
	<tr>
		<td colspan="2">
			<?php echo GetMessage('STAT_OPT_CITY_HEADER')?><br><br>
			<table class="internal">
				<tr class="heading">
					<td><?php echo GetMessage('STAT_OPT_CITY_SOURCE')?></td>
					<td><?php echo GetMessage('STAT_OPT_CITY_AVAILABLE')?></td>
					<td><?php echo GetMessage('STAT_OPT_CITY_COUNTRY_LOOKUP')?></td>
					<td><?php echo GetMessage('STAT_OPT_CITY_CITY_LOOKUP')?></td>
					<td><?php echo GetMessage('STAT_OPT_CITY_IS_IN_USE')?></td>
				</tr>
				<?php
				$selected = CCity::GetHandler();
				foreach (GetModuleEvents($module_id, 'OnCityLookup', true) as $arEvent):
					$ob = ExecuteModuleEventEx($arEvent);
					$arDescr = $ob->GetDescription();?>
					<tr>
						<td><?php echo $arDescr['DESCRIPTION']?></td>
						<td style="text-align:center"><?php echo $arDescr['IS_INSTALLED'] ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO')?></td>
						<td style="text-align:center"><?php echo $arDescr['IS_INSTALLED'] ? ($arDescr['CAN_LOOKUP_COUNTRY'] ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO')) : '-'?></td>
						<td style="text-align:center"><?php echo $arDescr['IS_INSTALLED'] ? ($arDescr['CAN_LOOKUP_CITY'] ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO')) : '-'?></td>
						<td style="text-align:center"><input type="radio" name="IP_LOOKUP_CLASS" value="<?php echo $arDescr['CLASS']?>" <?php echo ($arDescr['CLASS'] == $selected ? 'checked' : '')?>></td>
					</tr>
				<?php endforeach?>
			</table>

			<?php
			echo BeginNote();
			$obCity = new CCity();
			$arCity = $obCity->GetFullInfo();
			foreach ($arCity as $FIELD_ID => $arField)
			{
				echo $arField['TITLE'], ': ', $arField['VALUE'], '<br>';
			}
			echo EndNote();
			?>

		</td>
	</tr>

	<?php
	$tabControl->BeginNextTab();
	foreach ($arOPTIONS['TAB3'] as $key => $Option):
		if (!is_array($Option)):
			if ($key == 'BROWSERS'):?>
				<tr>
					<td class="adm-detail-valign-top" width="40%"><?=GetMessage('STAT_OPT_STORAGE_BROWSERS')?></td>
					<td nowrap width="60%"><textarea name="BROWSERS" rows="5" cols="30"><?=htmlspecialcharsbx($BROWSERS)?></textarea></td>
				</tr>
			<?php else:?>
				<tr class="heading">
					<td valign="top" colspan="2" align="center"><b><?=$Option?></b></td>
				</tr>
			<?php endif;
		else:
			$val = COption::GetOptionString($module_id, $Option[0]);
			$type = $Option[2];
			?>
			<tr>
				<td <?php
				if ($type[0] == 'textarea')
				{
					echo 'class="adm-detail-valign-top"';
				}?> width="40%"><label for="<?php echo htmlspecialcharsbx($Option[0])?>"><?php echo $Option[1]?></label></td>
				<td nowrap width="60%">
					<?php if ($type[0] == 'checkbox'):?>
						<input type="checkbox" name="<?php echo htmlspecialcharsbx($Option[0])?>" id="<?php echo htmlspecialcharsbx($Option[0])?>" value="Y"<?php
						if ($val == 'Y')
						{
							echo' checked';
						}?>>
					<?php elseif ($type[0] == 'text'):?>
						<input type="text" size="<?php echo $type[1]?>" maxlength="255" value="<?php echo htmlspecialcharsbx($val)?>" name="<?php echo htmlspecialcharsbx($Option[0])?>">
					<?php elseif ($type[0] == 'textarea'):?>
						<textarea rows="<?php echo $type[1]?>" cols="<?php echo $type[2]?>" name="<?php echo htmlspecialcharsbx($Option[0])?>"><?php echo htmlspecialcharsbx($val)?></textarea>
					<?php endif;?>
				</td>
			</tr>
		<?php endif;
	endforeach;

	$arTABLES = [];
	if (mb_strtolower($statDB->type) == 'mysql')
	{
		$strSql = "SHOW TABLE STATUS like 'b_stat_%'";
		$rs = $statDB->Query($strSql);
		while ($ar = $rs->Fetch())
		{
			$arTABLES[mb_strtolower(trim($ar['Name']))] = $ar['Rows'];
		}
	}

	$tabControl->BeginNextTab();
	foreach ($arOPTIONS['TAB2'] as $key => $Option):
		if (!is_array($Option)):?>
			<tr class="heading">
				<td valign="top" colspan="2" align="center"><b><?=$Option?></b></td>
			</tr>
		<?php else:
			$val = COption::GetOptionString($module_id, $Option[0]);
			$type = $Option[2];
			?>
			<tr>
				<td width="40%"><?php echo $Option[1]?></td>
				<td nowrap width="60%">
					<?php if ($type[0] == 'text'):
						if ($Option[4] <> '')
						{
							$count = 0;
							$arr = explode(',', $Option[4]);
							if (mb_strtolower($statDB->type) == 'mysql')
							{
								foreach ($arr as $table)
								{
									$count += intval($arTABLES[mb_strtolower(trim($table))]);
								}
							}
							else
							{
								foreach ($arr as $table)
								{
									$strSql = "SELECT count('x') as COUNT FROM " . $table;
									$z = $statDB->Query($strSql);
									$zr = $z->Fetch();
									$count += intval($zr['COUNT']);
								}
							}
						}
						?>
						<input type="text" size="<?php echo $type[1]?>" maxlength="255" value="<?php echo htmlspecialcharsbx($val)?>" name="<?php echo htmlspecialcharsbx($Option[0])?>"><?php
						if ($Option[3] <> ''):?>
							&nbsp;<label for="<?php echo htmlspecialcharsbx($Option[0])?>_clear"><?php echo GetMessage('STAT_OPT_TIME_CLEAR')?>:</label>&nbsp;<input type="checkbox" name="<?php echo htmlspecialcharsbx($Option[0])?>_clear" id="<?php echo htmlspecialcharsbx($Option[0])?>_clear" value="Y">
						<?php endif;?>
						<?php if ($Option[4] <> ''):?>
							&nbsp;&nbsp;(<?php echo GetMessage('STAT_OPT_TIME_RECORDS')?>&nbsp;<?php echo $count?>)
						<?php endif;?>
					<?php endif?>
				</td>
			</tr>
		<?php endif;
	endforeach;

	$tabControl->BeginNextTab();
	foreach ($arOPTIONS['TAB4'] as $key => $Option)
	{
		switch ($key)
		{
		case 'SKIP_STATISTIC_WHAT':?>
			<tr>
				<td class="adm-detail-valign-top" width="40%"><?php echo GetMessage('STAT_OPT_SKIP_RULES')?>:</td>
				<td width="60%">
					<input type="radio" name="SKIP_STATISTIC_WHAT" id="SKIP_STATISTIC_WHAT_none" value="none" OnClick="manageSkip('none')"<?=$SKIP_STATISTIC_WHAT == 'none' ? ' checked' : ''?>><label for="SKIP_STATISTIC_WHAT_none"><?=GetMessage('STAT_OPT_SKIP_NONE')?></label><br>
					<input type="radio" name="SKIP_STATISTIC_WHAT" id="SKIP_STATISTIC_WHAT_groups" value="groups" OnClick="manageSkip('groups')"<?=$SKIP_STATISTIC_WHAT == 'groups' ? ' checked' : ''?>><label for="SKIP_STATISTIC_WHAT_groups"><?=GetMessage('STAT_OPT_SKIP_GROUPS')?></label><br>
					<input type="radio" name="SKIP_STATISTIC_WHAT" id="SKIP_STATISTIC_WHAT_ranges" value="ranges" OnClick="manageSkip('ranges')"<?=$SKIP_STATISTIC_WHAT == 'ranges' ? ' checked' : ''?>><label for="SKIP_STATISTIC_WHAT_ranges"><?=GetMessage('STAT_OPT_SKIP_RANGES')?></label><br>
					<input type="radio" name="SKIP_STATISTIC_WHAT" id="SKIP_STATISTIC_WHAT_both" value="both" OnClick="manageSkip('both')"<?=$SKIP_STATISTIC_WHAT == 'both' ? ' checked' : ''?>><label for="SKIP_STATISTIC_WHAT_both"><?=GetMessage('STAT_OPT_SKIP_BOTH')?></label><br>
				</td>
			</tr>
			<?php
			break;
		case 'SKIP_STATISTIC_GROUPS':
			$rUserGroups = CGroup::GetList();
			$ug_id = [];
			$ug = [];
			while ($arUserGroups = $rUserGroups->Fetch())
			{
				$ug_id[] = $arUserGroups['ID'];
				$ug[] = '[' . $arUserGroups['ID'] . '] ' . $arUserGroups['NAME'];
			}
			?>
			<tr>
				<td class="adm-detail-valign-top" width="40%"><?=GetMessage('STAT_OPT_SKIP_GROUPS_LABEL')?>:<br><img src="/bitrix/images/statistic/mouse.gif" width="44" height="21" border=0 alt=""></td>
				<td nowrap width="60%"><?=SelectBoxMFromArray('arSKIP_STATISTIC_GROUPS[]', ['REFERENCE' => $ug, 'REFERENCE_ID' => $ug_id], $arSKIP_STATISTIC_GROUPS, '', false, 10);?></td>
			</tr>
			<?php
			break;
		case 'SKIP_STATISTIC_IP_RANGES':?>
			<tr>
				<td class="adm-detail-valign-top" width="40%"><?=GetMessage('STAT_OPT_SKIP_RANGES_LABEL')?>:</td>
				<td nowrap width="60%"><textarea name="SKIP_STATISTIC_IP_RANGES" rows="5" cols="30"><?=htmlspecialcharsbx($SKIP_STATISTIC_IP_RANGES)?></textarea><br>
						<?=GetMessage('STAT_OPT_SKIP_SAMPLE')?>:<br>
						192.168.0.2-192.168.0.20<br>
						10.0.0.7-10.0.0.7</td>
			</tr>
			<?php
			break;
		}
	}
	$tabControl->EndTab();
	?>
	<script>
		manageSkip(false);
		function manageSkip(what)
		{
			var groups = document.getElementsByName('arSKIP_STATISTIC_GROUPS[]')[0];
			var ranges = document.getElementsByName('SKIP_STATISTIC_IP_RANGES')[0];
			if(what==false)
			{
				var radio = document.getElementsByName('SKIP_STATISTIC_WHAT');
				for(var i=0;i<radio.length;i++)
					if(radio[i].checked)
						what=radio[i].value;
			}
			groups.disabled = what != 'groups' && what != 'both';
			ranges.disabled = what != 'ranges' && what != 'both';
		}
	</script>

	<?php
	$tabControl->BeginNextTab();?>
	<?php require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/admin/group_rights.php';?>
	<?php $tabControl->Buttons();?>
	<input <?php
	if ($STAT_RIGHT < 'W')
	{
		echo 'disabled';
	}
	?> type="submit" name="Update" value="<?=GetMessage('MAIN_SAVE')?>" title="<?=GetMessage('MAIN_OPT_SAVE_TITLE')?>" class="adm-btn-save">
	<input <?php
	if ($STAT_RIGHT < 'W')
	{
		echo 'disabled';
	}
	?> type="submit" name="Apply" value="<?=GetMessage('MAIN_OPT_APPLY')?>" title="<?=GetMessage('MAIN_OPT_APPLY_TITLE')?>">
	<?php if ($request->get('back_url_settings')):?>
		<input <?php
		if ($STAT_RIGHT < 'W')
		{
			echo 'disabled';
		}
	?> type="button" name="Cancel" value="<?=GetMessage('MAIN_OPT_CANCEL')?>" title="<?=GetMessage('MAIN_OPT_CANCEL_TITLE')?>" onclick="window.location='<?php echo htmlspecialcharsbx(CUtil::addslashes($request->get('back_url_settings')))?>'">
		<input type="hidden" name="back_url_settings" value="<?=htmlspecialcharsbx($request->get('back_url_settings'))?>">
	<?php endif?>
	<input <?php
	if ($STAT_RIGHT < 'W')
	{
		echo 'disabled';
	}
	?> type="submit" name="RestoreDefaults" title="<?php echo GetMessage('MAIN_HINT_RESTORE_DEFAULTS')?>" OnClick="return confirm('<?php echo GetMessageJS('MAIN_HINT_RESTORE_DEFAULTS_WARNING')?>')" value="<?php echo GetMessage('MAIN_RESTORE_DEFAULTS')?>">
	<?=bitrix_sessid_post();?>
	<?php $tabControl->End();?>
	<?php if ($request->get('back_url_settings')):?>
		<input type="hidden" name="back_url_settings" value="<?=htmlspecialcharsbx($request->get('back_url_settings'))?>">
	<?php endif?>
	</form>

	<a name="services"></a>
	<h2><?php echo GetMessage('STAT_OPT_SYSTEM_PROC')?></h2>

	<?php $tabControl2->Begin();?>

	<form name="cleanupform" method="POST" action="<?php echo $APPLICATION->GetCurPage()?>?mid=<?=htmlspecialcharsbx($request->get('mid'))?>&amp;lang=<?=LANGUAGE_ID?>">
	<?php $tabControl2->BeginNextTab();?>
		<tr>
			<td width="40%" nowrap><?php echo GetMessage('STAT_OPT_CLEANUP_DATE2')?></td>
			<td width="60%"><?php echo CalendarDate('cleanup_date', htmlspecialcharsbx($request->get('cleanup_date')), 'cleanupform', '10')?></td>
		</tr>
		<tr>
			<td align="left" colspan="2"><input type="button" <?php
			if ($STAT_RIGHT < 'W')
			{
				echo 'disabled';
			}
			?> name="cleanup" value="<?php echo GetMessage('STAT_OPT_CLEANUP_BUTTON')?>" OnClick="javascript: CleanUpSubmit();"><input type="hidden" name="cleanup" value="Y"><input type="hidden" name="lang" value="<?=LANGUAGE_ID?>"></td>
		</tr>
	<?php $tabControl2->EndTab();?>
	<script>
		function CleanUpSubmit()
		{
			if(confirm('<?=GetMessageJS('STAT_OPT_CLEANUP_CONFIRMATION')?>'))
				document.cleanupform.submit();
		}
	</script>
	<?php if ($request->get('back_url_settings')):?>
		<input type="hidden" name="back_url_settings" value="<?=htmlspecialcharsbx($request->get('back_url_settings'))?>">
	<?php endif?>
	<?=bitrix_sessid_post();?>
	</form>

	<?php if (mb_strtolower($statDB->type) == 'mysql'):?>
		<form name="optimizeform" method="POST" action="<?php echo $APPLICATION->GetCurPage()?>?mid=<?=htmlspecialcharsbx($request->get('mid'))?>&amp;lang=<?=LANGUAGE_ID?>">
		<?php $tabControl2->BeginNextTab();?>
		<tr>
			<td align="left" colspan="2">
				<input type="button" <?php
				if ($STAT_RIGHT < 'W')
				{
					echo 'disabled';
				}
				?> name="cleanup" value="<?php echo GetMessage('STAT_OPT_OPTIMIZE_BUTTON')?>" OnClick="javascript: OptimizeSubmit();"><input type="hidden" name="optimize" value="Y"><input type="hidden" name="lang" value="<?=LANGUAGE_ID?>">
				<SCRIPT>
					function OptimizeSubmit()
					{
						if(confirm('<?=GetMessageJS('STAT_OPT_OPTIMIZE_CONFIRMATION')?>'))	document.optimizeform.submit();
					}
				</SCRIPT>
			</td>
		</tr>
		<?php $tabControl2->EndTab();?>
		<?php if ($request->get('back_url_settings')):?>
			<input type="hidden" name="back_url_settings" value="<?=htmlspecialcharsbx($request->get('back_url_settings'))?>">
		<?php endif?>
		<?=bitrix_sessid_post();?>
		</form>
	<?php endif;?>
	<?php if ($STAT_RIGHT >= 'W' && $bCheckForDDL):?>
		<form name="optimizeform" method="POST" action="<?php echo $APPLICATION->GetCurPage()?>?mid=<?=htmlspecialcharsbx($request->get('mid'))?>&amp;lang=<?=LANGUAGE_ID?>">
		<?php $tabControl2->BeginNextTab();?>
		<tr>
			<td align="left" colspan="2">
				<?php
				$arDDL = CStatistics::GetDDL();
				foreach ($arDDL as $DDL):
					echo htmlspecialcharsbx($DDL['SQL_TEXT']) . '<br>';
				endforeach;?>
				<br>
				<input type="submit" name="runsql" value="<?php echo GetMessage('STAT_OPT_INDEX_CREATE_BUTTON')?>">
				<input type="hidden" name="runsql" value="Y">
				<input type="hidden" name="tabControl2_active_tab" value="fedit4">
			<br>
			<?php echo BeginNote('width="100%"');?>
			<span class="required"><?php echo GetMessage('STAT_OPT_INDEX_ATTENTION')?></span> - <?php echo GetMessage('STAT_OPT_INDEX_ATTENTION_DETAIL')?>
			<?php echo EndNote();?>
			</td>
		</tr>
		<?php $tabControl2->EndTab();?>
		<?php if ($request->get('back_url_settings')):?>
			<input type="hidden" name="back_url_settings" value="<?=htmlspecialcharsbx($request->get('back_url_settings'))?>">
		<?php endif?>
		<?=bitrix_sessid_post();?>
		</form>
	<?php endif;?>
	<?php $tabControl2->End();?>
<?php endif;
