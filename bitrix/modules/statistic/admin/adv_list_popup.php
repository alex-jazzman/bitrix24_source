<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */
$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

IncludeModuleLangFile(__FILE__);

/** @var \Bitrix\Main\HttpRequest $request */
$request = \Bitrix\Main\Context::getCurrent()->getRequest();

$aTabs = [
	['DIV' => 'edit1', 'TAB' => GetMessage('STAT_CAMPAIGN'), 'ICON' => 'main_user_edit', 'TITLE' => ''],
	['DIV' => 'edit2', 'TAB' => GetMessage('STAT_AUDIENCE'), 'ICON' => 'main_user_edit', 'TITLE' => ''],
];
if ($STAT_RIGHT >= 'M')
{
$aTabs[] = ['DIV' => 'edit3', 'TAB' => GetMessage('STAT_FINANCES'), 'ICON' => 'main_user_edit', 'TITLE' => ''];
}

$tabControl = new CAdminTabControl('tabControl', $aTabs);

$strError = '';

$FilterArr = [
	'find_date1_period',
	'find_date2_period',
];

$arFilter = [];
AdminListCheckDate($strError, ['find_date1_period' => $request->get('find_date1_period'), 'find_date2_period' => $request->get('find_date2_period')]);

$find_group = $request->get('find_group');
if ($find_group == 'referer1')
{
	$GROUP = 'Y';
	$arFilter['REFERER1'] = $request->get('referer1');
	$arFilter['REFERER1_EXACT_MATCH'] = 'Y';
	$arFilter['GROUP'] = $find_group;
}
elseif ($find_group == 'referer2')
{
	$GROUP = 'Y';
	$arFilter['REFERER2'] = $request->get('referer2');
	$arFilter['REFERER2_EXACT_MATCH'] = 'Y';
	$arFilter['GROUP'] = $find_group;
}
else
{
	$GROUP = 'N';
	$arFilter['ID'] = $request->get('ID');
	$arFilter['ID_EXACT_MATCH'] = 'Y';
}
$arFilter['DATE1_PERIOD'] = $request->get('find_date1_period');
$arFilter['DATE2_PERIOD'] = $request->get('find_date2_period');

$adv = CAdv::GetList('', '', $arFilter, $is_filtered, '', $arrGROUP_DAYS);

$now_date = GetTime(time());
$yesterday_date = GetTime(time() - 86400);
$bef_yesterday_date = GetTime(time() - 172800);

$arrREF_ID_2 = [
	'GUESTS_TODAY',
	'GUESTS_BACK_TODAY',
	'NEW_GUESTS_TODAY',
	'C_HOSTS_TODAY',
	'HOSTS_BACK_TODAY',
	'SESSIONS_TODAY',
	'SESSIONS_BACK_TODAY',
	'HITS_TODAY',
	'HITS_BACK_TODAY',
	'GUESTS_YESTERDAY',
	'GUESTS_BACK_YESTERDAY',
	'NEW_GUESTS_YESTERDAY',
	'C_HOSTS_YESTERDAY',
	'HOSTS_BACK_YESTERDAY',
	'SESSIONS_YESTERDAY',
	'SESSIONS_BACK_YESTERDAY',
	'HITS_YESTERDAY',
	'HITS_BACK_YESTERDAY',
	'GUESTS_BEF_YESTERDAY',
	'GUESTS_BACK_BEF_YESTERDAY',
	'NEW_GUESTS_BEF_YESTERDAY',
	'C_HOSTS_BEF_YESTERDAY',
	'HOSTS_BACK_BEF_YESTERDAY',
	'SESSIONS_BEF_YESTERDAY',
	'SESSIONS_BACK_BEF_YESTERDAY',
	'HITS_BEF_YESTERDAY',
	'HITS_BACK_BEF_YESTERDAY',
	'GUESTS_PERIOD',
	'GUESTS_BACK_PERIOD',
	'NEW_GUESTS_PERIOD',
	'C_HOSTS_PERIOD',
	'HOSTS_BACK_PERIOD',
	'SESSIONS_PERIOD',
	'SESSIONS_BACK_PERIOD',
	'HITS_PERIOD',
	'HITS_BACK_PERIOD',
];

$adv->NavStart(1);
$arAdv = $adv->GetNext();

if ($GROUP == 'Y')
{
	// init period data
	reset($arrREF_ID_2);
	foreach ($arrREF_ID_2 as $key)
	{
		${'f_' . $key} = $arrGROUP_DAYS[${'f_' . mb_strtoupper($find_group)}][$key];
	}
}

$show_events = '';

function advlist_format_alt($value, $total, $title)
{
	if ($value > 0 && $total > 0)
	{
		return (round($value / intval($total), 4) * 100) . '% ' . $title;
	}
	else
	{
		return '';
	}
}

function advlist_format_link($value, $is_back, $group, $alt, $url='')
{
	if ($value > 0)
	{
		if ($group == 'Y')
		{
			return	'<span title="' . htmlspecialcharsbx($alt) . '">'
				. $value . ($is_back ? '*' : '')
				. '</span>';
		}
		else
		{
			return	'<a target="_blank" title="' . htmlspecialcharsbx($alt) . '" '
				. 'href="' . htmlspecialcharsbx($url) . '">'
				. $value . '</a>' . ($is_back ? '*' : '');
		}
	}
	else
	{
		return '&nbsp;';
	}
}

function event_format_link($value, $total, $is_back, $group, $url)
{
	$sum_alt = advlist_format_alt($value, $total, GetMessage('STAT_PER_VISITORS'));
	if ($group !== 'Y')
	{
		$sum_alt .= "\n" . GetMessage('STAT_VIEW_EVENT_LIST');
	}
	return advlist_format_link($value, $is_back, $group, $sum_alt, $url);
}

// gather events data

$sTableID = 'tbl_event_list_popup';
$oSort = new CAdminSorting($sTableID, 's_def', 'desc');
/** @var string $by */
/** @var string $order */
$show_events = ($arAdv['EVENTS_VIEW'] == '') ? COption::GetOptionString('statistic', 'ADV_EVENTS_DEFAULT') : $arAdv['EVENTS_VIEW'];
$group_events = ($show_events == 'event1' || $show_events == 'event2') ? $show_events : '';
$arF = [];
$arF['DATE1_PERIOD'] = $arFilter['DATE1_PERIOD'];
$arF['DATE2_PERIOD'] = $arFilter['DATE2_PERIOD'];
if ($show_events == 'event1')
{
	$arF['GROUP'] = 'event1';
}
elseif ($show_events == 'event2')
{
	$arF['GROUP'] = 'event2';
}

$find = $request->get('find');
$find_type = $request->get('find_type');
if ($find != '' && $find_type == 'event1')
{
	$arF['EVENT1'] = $find;
}
if ($find != '' && $find_type == 'event2')
{
	$arF['EVENT2'] = $find;
}

if ($GROUP == 'N')
{
	$events = CAdv::GetEventList($arAdv['ID'], '', '', $arF);
}
elseif ($GROUP == 'Y')
{
	$value = ($find_group == 'referer1') ? $arAdv['REFERER1'] : $arAdv['REFERER2'];
	$events = CAdv::GetEventListByReferer($value, $arFilter);
}
$sum_today = 0;
$sum_back_today = 0;
$sum_yesterday = 0;
$sum_back_yesterday = 0;
$sum_bef_yesterday = 0;
$sum_back_bef_yesterday = 0;
$sum_period = 0;
$sum_back_period = 0;
$sum_total = 0;
$sum_back_total = 0;
$arEvents = [];
while ($er = $events->Fetch())
{
	$arEvents[] = $er;
	$sum_today += intval($er['COUNTER_TODAY']);
	$sum_back_today += intval($er['COUNTER_BACK_TODAY']);
	$sum_yesterday += intval($er['COUNTER_YESTERDAY']);
	$sum_back_yesterday += intval($er['COUNTER_BACK_YESTERDAY']);
	$sum_bef_yesterday += intval($er['COUNTER_BEF_YESTERDAY']);
	$sum_back_bef_yesterday += intval($er['COUNTER_BACK_BEF_YESTERDAY']);
	$sum_period += intval($er['COUNTER_PERIOD']);
	$sum_back_period += intval($er['COUNTER_BACK_PERIOD']);
	$sum_total += intval($er['COUNTER']);
	$sum_back_total += intval($er['COUNTER_BACK']);
}
$total_events_sum = $sum_total + $sum_back_total;

$arSum = [
	'TODAY' => event_format_link(
		$sum_today,
		$arAdv['GUESTS_TODAY'],
		false,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($now_date) . '&find_date2=' . urlencode($now_date) . '&set_filter=Y'
	),
	'TODAY_BACK' => event_format_link(
		$sum_back_today,
		$arAdv['GUESTS_BACK_TODAY'],
		true,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($now_date) . '&find_date2=' . urlencode($now_date) . '&set_filter=Y'
	),
	'YESTERDAY' => event_format_link(
		$sum_yesterday,
		$arAdv['GUESTS_YESTERDAY'],
		false,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($yesterday_date) . '&find_date2=' . urlencode($yesterday_date) . '&set_filter=Y'
	),
	'YESTERDAY_BACK' => event_format_link(
		$sum_back_yesterday,
		$arAdv['GUESTS_BACK_YESTERDAY'],
		true,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($yesterday_date) . '&find_date2=' . urlencode($yesterday_date) . '&set_filter=Y'
	),
	'BEF_YESTERDAY' => event_format_link(
		$sum_bef_yesterday,
		$arAdv['GUESTS_BEF_YESTERDAY'],
		false,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($bef_yesterday_date) . '&find_date2=' . urlencode($bef_yesterday_date) . '&set_filter=Y'
	),
	'BEF_YESTERDAY_BACK' => event_format_link(
		$sum_back_bef_yesterday,
		$arAdv['GUESTS_BACK_BEF_YESTERDAY'],
		true,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($bef_yesterday_date) . '&find_date2=' . urlencode($bef_yesterday_date) . '&set_filter=Y'
	),
	'PERIOD' => event_format_link(
		$sum_period,
		$arAdv['GUESTS_PERIOD'],
		false,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($request->get('find_date1_period')) . '&find_date2=' . urlencode($request->get('find_date2_period')) . '&set_filter=Y'
	),
	'PERIOD_BACK' => event_format_link(
		$sum_back_period,
		$arAdv['GUESTS_BACK_PERIOD'],
		true,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($request->get('find_date1_period')) . '&find_date2=' . urlencode($request->get('find_date2_period')) . '&set_filter=Y'
	),
	'TOTAL' => event_format_link(
		$sum_total,
		$arAdv['GUESTS'],
		false,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&&set_filter=Y'
	),
	'TOTAL_BACK' => event_format_link(
		$sum_back_total,
		$arAdv['GUESTS_BACK'],
		true,
		$GROUP,
		'event_list.php?lang=' . LANG . '&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=Y&&set_filter=Y'
	),
];


$lAdmin = new CAdminList($sTableID, $oSort);
$thousand_sep = '&nbsp;';

$full_list = $show_events == 'list' || $show_events == 'event1' || $show_events == 'event2';

$arHeaders = [];
if ($show_events == 'list' || $show_events == 'event1')
{
	$arHeaders[] =
		[	'id' => 'EVENT1',
			'content' => 'event1',
			'sort' => $full_list ? 's_event1' : false,
			'default' => true,
		];
}
if ($show_events == 'list' || $show_events == 'event2')
{
	$arHeaders[] =
		[	'id' => 'EVENT2',
			'content' => 'event2',
			'sort' => $full_list ? 's_event2' : false,
			'default' => true,
		];
}
if ($request->get('list_mode') != 'period'):
	$arHeaders[] =
		[	'id' => 'today',
			'content' => GetMessage('STAT_TODAY') . '<br>' . GetMessage('STAT_STRAIGHT'),
			'sort' => $full_list ? 's_counter_today' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'today_back',
			'content' => GetMessage('STAT_TODAY') . '<br>' . GetMessage('STAT_BACK'),
			'sort' => $full_list ? 's_counter_back_today' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'yesterday',
			'content' => GetMessage('STAT_YESTERDAY') . '<br>' . GetMessage('STAT_STRAIGHT'),
			'sort' => $full_list ? 's_counter_yestoday' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'yesterday_back',
			'content' => GetMessage('STAT_YESTERDAY') . '<br>' . GetMessage('STAT_BACK'),
			'sort' => $full_list ? 's_counter_back_yestoday' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'bef_yesterday',
			'content' => GetMessage('STAT_BEFYESTERDAY') . '<br>' . GetMessage('STAT_STRAIGHT'),
			'sort' => $full_list ? 's_counter_bef_yestoday' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'bef_yesterday_back',
			'content' => GetMessage('STAT_BEFYESTERDAY') . '<br>' . GetMessage('STAT_BACK'),
			'sort' => $full_list ? 's_counter_back_bef_yestoday' : false,
			'align' => 'right',
			'default' => true,
		];
endif;
if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):
	$arHeaders[] =
		[	'id' => 'period',
			'content' => GetMessage('STAT_PERIOD') . '<br>' . GetMessage('STAT_STRAIGHT'),
			'sort' => $full_list ? 's_counter_period' : false,
			'align' => 'right',
			'default' => true,
		];
	$arHeaders[] =
		[	'id' => 'period_back',
			'content' => GetMessage('STAT_PERIOD') . '<br>' . GetMessage('STAT_BACK'),
			'sort' => $full_list ? 's_counter_back_period' : false,
			'align' => 'right',
			'default' => true,
		];
endif;
$arHeaders[] =
	[	'id' => 'total',
		'content' => GetMessage('STAT_TOTAL') . '<br>' . GetMessage('STAT_STRAIGHT'),
		'sort' => $full_list ? 's_counter' : false,
		'align' => 'right',
		'default' => true,
	];
$arHeaders[] =
	[	'id' => 'total_back',
		'content' => GetMessage('STAT_TOTAL') . '<br>' . GetMessage('STAT_BACK'),
		'sort' => $full_list ? 's_counter_back' : false,
		'align' => 'right',
		'default' => true,
	];

$lAdmin->AddHeaders($arHeaders);

if ($full_list)
{
	$events = new CDBResult;
	$events->InitFromArray($arEvents);

	$rsData = new CAdminResult($events, $sTableID);

	$rsData->NavStart(10);
	$lAdmin->NavText($rsData->GetNavPrint(GetMessage('STAT_EVENTS')));
	while ($arRes = $rsData->GetNext())
	{
		$row = $lAdmin->AddRow($arRes['ID'], $arRes);

		if ($show_events == 'list')
		{
			$title = 'ID = ' . $arRes['ID'];
			if ($arRes['EVENT1'] <> '')
			{
				$title .= "\nevent1 = " . $arRes['EVENT1'];
			}
			if ($arRes['EVENT2'] <> '')
			{
				$title .= "\nevent2 = " . $arRes['EVENT2'];
			}
			if ($arRes['NAME'] <> '')
			{
				$title .= "\n" . GetMessage('STAT_NAME') . ' ' . $arRes['NAME'];
			}
			if ($arRes['DESCRIPTION'] <> '')
			{
				$title .= "\n" . GetMessage('STAT_DESCRIPTION') . ' ' . $arRes['DESCRIPTION'];
			}
			$name = '<a target="_blank" href="event_type_list.php?lang=' . LANG . '&find_id=' . $arRes['ID'] . '&find_id_exact_match=Y&set_filter=Y" class="tablebodylink" title="' . $title . '">' . $arRes['EVENT'] . '</a>';
		}
		elseif ($show_events == 'event1')
		{
			$name = '<a target="_blank" href="event_type_list.php?lang=' . LANG . '&find_event1=' . urlencode('"' . $arRes['EVENT1'] . '"') . '&set_filter=Y" class="tablebodylink">' . $arRes['EVENT1'] . '</a>';
		}
		elseif ($show_events == 'event2')
		{
			$name = '<a target="_blank" href="event_type_list.php?lang=' . LANG . '&find_event2=' . urlencode('"' . $arRes['EVENT2'] . '"') . '&set_filter=Y" class="tablebodylink">' . $arRes['EVENT2'] . '</a>';
		}

		$strHTML = event_format_link(
			$arRes['COUNTER_TODAY'],
			$arAdv['GUESTS_TODAY'],
			false,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_event_id_exact_match=Y&find_adv_id=' . $arAdv['ID'] . '&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($now_date) . '&find_date2=' . urlencode($now_date) . '&set_filter=Y'
		);
		$row->AddViewField('today', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_BACK_TODAY'],
			$arAdv['GUESTS_BACK_TODAY'],
			true,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_id=' . $arAdv['ID'] . '&find_adv_back=Y&find_date1=' . urlencode($now_date) . '&find_date2=' . urlencode($now_date) . '&set_filter=Y'
		);
		$row->AddViewField('today_back', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_YESTERDAY'],
			$arAdv['GUESTS_YESTERDAY'],
			false,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($yesterday_date) . '&find_date2=' . urlencode($yesterday_date) . '&set_filter=Y'
		);
		$row->AddViewField('yesterday', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_BACK_YESTERDAY'],
			$arAdv['GUESTS_BACK_YESTERDAY'],
			true,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($yesterday_date) . '&find_date2=' . urlencode($yesterday_date) . '&set_filter=Y'
		);
		$row->AddViewField('yesterday_back', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_BEF_YESTERDAY'],
			$arAdv['GUESTS_BEF_YESTERDAY'],
			false,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($bef_yesterday_date) . '&find_date2=' . urlencode($bef_yesterday_date) . '&set_filter=Y'
		);
		$row->AddViewField('bef_yesterday', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_BACK_BEF_YESTERDAY'],
			$arAdv['GUESTS_BACK_BEF_YESTERDAY'],
			true,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($bef_yesterday_date) . '&find_date2=' . urlencode($bef_yesterday_date) . '&set_filter=Y'
		);
		$row->AddViewField('bef_yesterday_back', $strHTML);
		if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):
			$strHTML = event_format_link(
				$arRes['COUNTER_PERIOD'],
				$arAdv['GUESTS_PERIOD'],
				false,
				$GROUP,
				'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=N&find_date1=' . urlencode($request->get('find_date1_period')) . '&find_date2=' . urlencode($request->get('find_date2_period')) . '&set_filter=Y'
				);
			$row->AddViewField('period', $strHTML);
			$strHTML = event_format_link(
				$arRes['COUNTER_BACK_PERIOD'],
				$arAdv['GUESTS_BACK_PERIOD'],
				true,
				$GROUP,
				'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=Y&find_date1=' . urlencode($request->get('find_date1_period')) . '&find_date2=' . urlencode($request->get('find_date2_period')) . '&set_filter=Y'
			);
			$row->AddViewField('period_back', $strHTML);
		endif;
		$strHTML = event_format_link(
			$arRes['COUNTER'],
			$arAdv['GUESTS'],
			false,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=N&set_filter=Y'
		);
		$row->AddViewField('total', $strHTML);
		$strHTML = event_format_link(
			$arRes['COUNTER_BACK'],
			$arAdv['GUESTS_BACK'],
			true,
			$GROUP,
			'event_list.php?lang=' . LANG . '&find_event_id=' . $arRes['ID'] . '&find_adv_id=' . $arAdv['ID'] . '&find_event_id_exact_match=Y&find_adv_id_exact_match=Y&find_adv_back=Y&set_filter=Y'
		);
		$row->AddViewField('total_back', $strHTML);
	}
}

$row = & $lAdmin->AddRow(0, []);
$row->SetFeatures(['footer' => $full_list]);
$row->AddViewField('EVENT1', GetMessage('STAT_FOOTER'));
$row->AddViewField('today', $arSum['TODAY']);
$row->AddViewField('today_back', $arSum['TODAY_BACK']);
$row->AddViewField('yesterday', $arSum['YESTERDAY']);
$row->AddViewField('yesterday_back', $arSum['YESTERDAY_BACK']);
$row->AddViewField('bef_yesterday', $arSum['BEF_YESTERDAY']);
$row->AddViewField('bef_yesterday_back', $arSum['BEF_YESTERDAY_BACK']);
if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):
	$row->AddViewField('period', $arSum['PERIOD']);
	$row->AddViewField('period_back', $arSum['PERIOD_BACK']);
endif;
$row->AddViewField('total', $arSum['TOTAL']);
$row->AddViewField('total_back', $arSum['TOTAL_BACK']);

$lAdmin->CheckListMode();

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php';

ShowError($strError);
?>
<?php if ($request->get('list_mode') != 'period'):?>
<table cellspacing="0" cellpadding="0" width="100%" border="0" class="edit-table"><tr><td>
<table border="0" width="100%" cellspacing="1" cellpadding="3" class="internal">
	<tr class="heading">
		<td width="50%" nowrap>
			<?php if ($GROUP != 'Y') :
				echo '[' . $arAdv['ID'] . ']';
			else:
				echo '&nbsp;';
			endif;
			?><b><?php echo $arAdv['REFERER1']?><?php if ($arAdv['REFERER2'] <> '')
			{
				echo '&nbsp;/&nbsp;';
			}?><?php echo $arAdv['REFERER2']?></b><?php if ($GROUP == 'Y')
			{
				echo '&nbsp;(' . GetMessage('STAT_EVENTS_GROUP_BY') . '&nbsp;"' . $find_group . '")';
			}?>
		</td>
		<td width="50%" nowrap><?php echo $arAdv['DATE_FIRST']?><?php echo $arAdv['DATE_LAST'] <> '' ? '&nbsp;-&nbsp;' . $arAdv['DATE_LAST'] : '&nbsp;'?>
		</td>
	</tr>
</table>
</td></tr></table>
<?php
$tabControl->Begin();
$tabControl->BeginNextTab();
?>
<tr><td>
<table border="0" width="100%" cellspacing="1" cellpadding="3" class="internal">
	<tr class="heading">
		<td width="30%" nowrap>&nbsp;</td>
		<td width="15%" colspan="2" nowrap><?php echo GetMessage('STAT_TODAY')?><br><?=$now_date?></td>
		<td width="15%" colspan="2" nowrap><?php echo GetMessage('STAT_YESTERDAY')?><br><?=$yesterday_date?></td>
		<td width="15%" colspan="2" nowrap><?php echo GetMessage('STAT_BEFYESTERDAY')?><br><?=$bef_yesterday_date?></td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td width="15%" colspan="2"><?php echo GetMessage('STAT_PERIOD')?><br><?=htmlspecialcharsEx($arFilter['DATE1_PERIOD'])?>&nbsp;- <?=htmlspecialcharsEx($arFilter['DATE2_PERIOD'])?></td>
		<?php endif;?>
		<td width="25%" colspan="2" nowrap><?php echo GetMessage('STAT_TOTAL')?><br><?php
			$days = intval($arAdv['ADV_TIME'] / 86400);
			echo $days . '&nbsp;' . GetMessage('STAT_DAYS') . '&nbsp;';
			$arAdv['ADV_TIME'] = $arAdv['ADV_TIME'] - $days * 86400;
			$hours = intval($arAdv['ADV_TIME'] / 3600);
			echo $hours . '&nbsp;' . GetMessage('STAT_HOURS');
			?></td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_SESSIONS')?>:</td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_TODAY']) > 0) :
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($now_date)?>&amp;find_date2=<?php echo urlencode($now_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=N&amp;set_filter=Y"><?php echo intval($arAdv['SESSIONS_TODAY'])?></a><?php
			else:
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_BACK_TODAY']) > 0):
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($now_date)?>&amp;find_date2=<?php echo urlencode($now_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=Y&amp;set_filter=Y"><?php echo intval($arAdv['SESSIONS_BACK_TODAY'])?></a>*<?php
			else:
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_YESTERDAY']) > 0):
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($yesterday_date)?>&amp;find_date2=<?php echo urlencode($yesterday_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=N&amp;set_filter=Y"><?=intval($arAdv['SESSIONS_YESTERDAY'])?></a><?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_BACK_YESTERDAY']) > 0) :
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($yesterday_date)?>&amp;find_date2=<?php echo urlencode($yesterday_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=Y&amp;set_filter=Y"><?php echo intval($arAdv['SESSIONS_BACK_YESTERDAY'])?></a>*<?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_BEF_YESTERDAY']) > 0) :
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($bef_yesterday_date)?>&amp;find_date2=<?php echo urlencode($bef_yesterday_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=N&amp;set_filter=Y"><?=intval($arAdv['SESSIONS_BEF_YESTERDAY'])?></a><?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_BACK_BEF_YESTERDAY']) > 0) :
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?php echo urlencode($bef_yesterday_date)?>&amp;find_date2=<?php echo urlencode($bef_yesterday_date)?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=Y&samp;et_filter=Y"><?php echo intval($arAdv['SESSIONS_BACK_BEF_YESTERDAY'])?></a>*<?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_PERIOD']) > 0):
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_date1=<?=urlencode($request->get('find_date1_period')); ?>&amp;find_date2=<?=urlencode($request->get('find_date2_period'))?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=N&amp;set_filter=Y"><?=intval($arAdv['SESSIONS_PERIOD'])?></a><?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<td align="right"><?php
			if (intval($arAdv['SESSIONS_BACK_PERIOD']) > 0) :
				?><a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;find_date1=<?=urlencode($request->get('find_date1_period')); ?>&amp;find_date2=<?=urlencode($request->get('find_date2_period'))?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=Y&amp;set_filter=Y"><?php echo intval($arAdv['SESSIONS_BACK_PERIOD'])?></a>*<?php
			else :
				?>&nbsp;<?php
			endif;
		?></td>
		<?php endif;?>
		<td align="right">
			<a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;<?php
				if ($find_group == 'referer1') :
					echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
				elseif ($find_group == 'referer2') :
					echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
				else :
					echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
				endif;
				?>&amp;find_adv_back=N&amp;set_filter=Y"><b><?=intval($arAdv['SESSIONS'])?></b></a>
		</td>
		<td align="right">
			&nbsp;<a target="_blank" title="<?php echo GetMessage('STAT_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANG?>&amp;<?php
					if ($find_group == 'referer1') :
						echo 'find_referer1=' . urlencode('"' . $arAdv['REFERER1'] . '"');
					elseif ($find_group == 'referer2') :
						echo 'find_referer2=' . urlencode('"' . $arAdv['REFERER2'] . '"');
					else :
						echo 'find_adv_id=' . $arAdv['ID'] . '&amp;find_adv_id_exact_match=Y';
					endif;
					?>&amp;find_adv_back=Y&amp;set_filter=Y"><b><?php echo intval($arAdv['SESSIONS_BACK'])?></b></a>*
		</td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_GUESTS')?>:</td>
		<td align="right"><?php echo (intval($arAdv['GUESTS_TODAY']) > 0 ? intval($arAdv['GUESTS_TODAY']) : '&nbsp;')?></td>
		<td align="right"><?php echo (intval($arAdv['GUESTS_BACK_TODAY']) > 0 ? intval($arAdv['GUESTS_BACK_TODAY']) . '*' : '&nbsp;')?></td>
		<td align="right"><?php echo intval($arAdv['GUESTS_YESTERDAY']) > 0 ? intval($arAdv['GUESTS_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['GUESTS_BACK_YESTERDAY']) > 0 ? intval($arAdv['GUESTS_BACK_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['GUESTS_BEF_YESTERDAY']) > 0 ? intval($arAdv['GUESTS_BEF_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['GUESTS_BACK_BEF_YESTERDAY']) > 0 ? intval($arAdv['GUESTS_BACK_BEF_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td align="right"><?php echo intval($arAdv['GUESTS_PERIOD']) > 0 ? intval($arAdv['GUESTS_PERIOD']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['GUESTS_BACK_PERIOD']) > 0 ? intval($arAdv['GUESTS_BACK_PERIOD']) . '*' : '&nbsp;'?></td>
		<?php endif;?>
		<td align="right"><b><?php echo intval($arAdv['GUESTS'])?></b></td>
		<td align="right"><b><?php echo intval($arAdv['GUESTS_BACK'])?></b>*</td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_NEW_GUESTS')?>:</td>
		<td align="right"><?php echo (intval($arAdv['NEW_GUESTS_TODAY']) > 0 ? intval($arAdv['NEW_GUESTS_TODAY']) : '&nbsp;')?></td>
		<td align="right">&nbsp;</td>
		<td align="right"><?php echo intval($arAdv['NEW_GUESTS_YESTERDAY']) > 0 ? intval($arAdv['NEW_GUESTS_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right">&nbsp;</td>
		<td align="right"><?php echo intval($arAdv['NEW_GUESTS_BEF_YESTERDAY']) > 0 ? intval($arAdv['NEW_GUESTS_BEF_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right">&nbsp;</td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td align="right"><?php echo (intval($arAdv['NEW_GUESTS_PERIOD']) > 0 ? intval($arAdv['NEW_GUESTS_PERIOD']) : '&nbsp;')?></td>
		<td align="right">&nbsp;</td>
		<?php endif;?>
		<td align="right"><b><?=intval($arAdv['NEW_GUESTS'])?></b></td>
		<td align="right">&nbsp;</td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_HOSTS')?>:</td>
		<td align="right"><?php echo (intval($arAdv['C_HOSTS_TODAY']) > 0 ? intval($arAdv['C_HOSTS_TODAY']) : '&nbsp;')?></td>
		<td align="right"><?php echo (intval($arAdv['HOSTS_BACK_TODAY']) > 0 ? intval($arAdv['HOSTS_BACK_TODAY']) . '*' : '&nbsp;')?></td>
		<td align="right"><?php echo intval($arAdv['C_HOSTS_YESTERDAY']) > 0 ? intval($arAdv['C_HOSTS_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HOSTS_BACK_YESTERDAY']) > 0 ? intval($arAdv['HOSTS_BACK_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['C_HOSTS_BEF_YESTERDAY']) > 0 ? intval($arAdv['C_HOSTS_BEF_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HOSTS_BACK_BEF_YESTERDAY']) > 0 ? intval($arAdv['HOSTS_BACK_BEF_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td align="right"><?php echo intval($arAdv['C_HOSTS_PERIOD']) ? intval($arAdv['C_HOSTS_PERIOD']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HOSTS_BACK_PERIOD']) ? intval($arAdv['HOSTS_BACK_PERIOD']) . '*' : '&nbsp;'?></td>
		<?php endif;?>
		<td align="right"><b><?php echo intval($arAdv['C_HOSTS'])?></b></td>
		<td align="right"><b><?php echo intval($arAdv['HOSTS_BACK'])?></b>*</td>
	</tr>
	<tr>
		<td><?php echo GetMessage('STAT_HITS')?>:</td>
		<td align="right"><?php echo (intval($arAdv['HITS_TODAY']) > 0 ? intval($arAdv['HITS_TODAY']) : '&nbsp;')?></td>
		<td align="right"><?php echo (intval($arAdv['HITS_BACK_TODAY']) > 0 ? intval($arAdv['HITS_BACK_TODAY']) . '*' : '&nbsp;')?></td>
		<td align="right"><?php echo intval($arAdv['HITS_YESTERDAY']) > 0 ? intval($arAdv['HITS_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HITS_BACK_YESTERDAY']) > 0 ? intval($arAdv['HITS_BACK_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HITS_BEF_YESTERDAY']) > 0 ? intval($arAdv['HITS_BEF_YESTERDAY']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HITS_BACK_BEF_YESTERDAY']) > 0 ? intval($arAdv['HITS_BACK_BEF_YESTERDAY']) . '*' : '&nbsp;'?></td>
		<?php if (($request->get('find_date1_period') <> '' || $request->get('find_date2_period') <> '') && $is_filtered):?>
		<td align="right"><?php echo intval($arAdv['HITS_PERIOD']) > 0 ? intval($arAdv['HITS_PERIOD']) : '&nbsp;'?></td>
		<td align="right"><?php echo intval($arAdv['HITS_BACK_PERIOD']) > 0 ? intval($arAdv['HITS_BACK_PERIOD']) . '*' : '&nbsp;'?></td>
		<?php endif;?>
		<td align="right"><b><?php echo intval($arAdv['HITS'])?></b></td>
		<td align="right"><b><?php echo intval($arAdv['HITS_BACK'])?></b>*</td>
	</tr>
</table>
</td></tr>
<?php $tabControl->BeginNextTab();?>
<tr>
	<td width="50%"><span title="<?=GetMessage('STAT_VISITORS_PER_DAY_ALT')?>"><?php echo GetMessage('STAT_VISITORS_PER_DAY')?>:</span></td>
	<td width="50%"><?php echo $arAdv['VISITORS_PER_DAY'] < 0 ? '-' : $arAdv['VISITORS_PER_DAY']?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_ATTENTIVENESS_ALT')?>"><?php echo GetMessage('STAT_ATTENTIVENESS')?>:</span></td>
	<td>&nbsp;<?php echo $arAdv['ATTENT'] < 0 ? '-' : $arAdv['ATTENT']?>(<?php echo $arAdv['ATTENT_BACK'] < 0 ? '-' : $arAdv['ATTENT_BACK']?>*)</td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_ACTIVITY_ALT')?>"><?php echo GetMessage('STAT_ACTIVITY')?>:</span></td>
	<td><?php
		if (intval($arAdv['GUESTS']) <= 0)
		{
			echo '-';
		}
		else
		{
			$res = $total_events_sum / $arAdv['GUESTS'];
			$res_round = round($res, 2);
			if ($res > 0 && $res_round <= 0)
			{
				echo '&#x2248;0';
			}
			else
			{
				echo $res_round;
			}
		}
	?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_NEW_VISITORS_ALT')?>"><?php echo GetMessage('STAT_NEW_VISITORS')?>:</span></td>
	<td><?php echo $arAdv['NEW_VISITORS'] < 0 ? '-' : $arAdv['NEW_VISITORS'] . '%'?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_RETURNED_VISITORS_ALT')?>"><?php echo GetMessage('STAT_RETURNED_VISITORS')?>:</span></td>
	<td><?php echo $arAdv['RETURNED_VISITORS'] < 0 ? '-' : $arAdv['RETURNED_VISITORS'] . '%'?></td>
</tr>
<?php
if ($STAT_RIGHT >= 'M'):
$tabControl->BeginNextTab();
?>
<tr>
	<td width="50%"><span title="<?=GetMessage('STAT_INPUTS_ALT')?>"><?php echo GetMessage('STAT_INPUTS')?>:</span></td>
	<td width="50%"><?php echo str_replace(' ', $thousand_sep, number_format($arAdv['COST'], 2, '.', ' '));?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_OUTPUTS_ALT')?>"><?php echo GetMessage('STAT_OUTPUTS')?>:</span></td>
	<td><?php echo str_replace(' ', $thousand_sep, number_format($arAdv['REVENUE'], 2, '.', ' '));?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_BENEFIT_ALT')?>"><?php echo GetMessage('STAT_BENEFIT')?>:</span></td>
	<td><?php
	if ($arAdv['BENEFIT'] < 0) :
		?><span class="required"><?php
		echo str_replace(' ', $thousand_sep, number_format($arAdv['BENEFIT'], 2, '.', ' '));
		?></span><?php
	else :
		?><span class="stat_pointed"><?php
		echo str_replace(' ', $thousand_sep, number_format($arAdv['BENEFIT'], 2, '.', ' '));
		?></span><?php
	endif;
	?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_ROI_ALT')?>"><?php echo GetMessage('STAT_ROI')?> (%):</span></td>
	<td><?php
	if ($arAdv['ROI'] < 0) :
		echo '-';
	else :
		?><span class="stat_pointed"><?php
	echo str_replace(' ', $thousand_sep, number_format($arAdv['ROI'], 2, '.', ' '));
		?></span><?php
	endif;
	?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_SESSION_COST_ALT')?>"><?php echo GetMessage('STAT_SESSION_COST')?>:</span></td>
	<td><?php echo str_replace(' ', $thousand_sep, number_format($arAdv['SESSION_COST'], 2, '.', ' '));?></td>
</tr>
<tr>
	<td><span title="<?=GetMessage('STAT_VISITOR_COST_ALT')?>"><?php echo GetMessage('STAT_VISITOR_COST')?>:</span></td>
	<td><?php echo str_replace(' ', $thousand_sep, number_format($arAdv['VISITOR_COST'], 2, '.', ' '));?></td>
</tr>
<?php
endif;

$tabControl->End();
endif;//if($request->get('list_mode') != 'period'):

if ($full_list):
$oFilter = new CAdminFilter($sTableID . '_filter', false);
?>
<form name="find_form" method="get" action="<?php echo $APPLICATION->GetCurPage();?>">
<?php $oFilter->Begin();?>
<tr>
	<td><b><?=GetMessage('STAT_FIND')?>:</b></td>
	<td>
		<input type="text" size="25" name="find" value="<?php echo htmlspecialcharsbx($find)?>" title="<?=GetMessage('STAT_FIND_TITLE')?>">
		<?php
		if ($show_events == 'event1')
		{
			$arr = [
				'reference' => ['event1'],
				'reference_id' => ['event1']
			];
		}
		elseif ($show_events == 'event2')
		{
			$arr = [
				'reference' => ['event2'],
				'reference_id' => ['event2']
			];
		}
		else
		{
			$arr = [
				'reference' => ['event1','event2'],
				'reference_id' => ['event1','event2']
			];
		}
		echo SelectBoxFromArray('find_type', $arr, $find_type, '', '');
		?>
	</td>
</tr>
<?php
$oFilter->Buttons(['table_id' => $sTableID,'url' => $APPLICATION->GetCurPage(), 'form' => 'find_form']);
$oFilter->End();
?>
</form>
<?php
endif;//if($full_list)
$lAdmin->DisplayList();

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
