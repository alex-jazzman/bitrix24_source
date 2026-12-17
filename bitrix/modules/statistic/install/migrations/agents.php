<?php
$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

$arr = getdate();

$ndate = mktime(0, 1, 0, $arr['mon'], $arr['mday'] + 1, $arr['year']);
$agent->add('CStatistics::SetNewDay();', 86400, true, $ndate - time());
$ndate = mktime(3, 0, 0, $arr['mon'], $arr['mday'] + 1, $arr['year']);
$agent->add('CStatistics::CleanUpStatistics_1();', 86400, true, $ndate - time());
$ndate = mktime(4, 0, 0, $arr['mon'], $arr['mday'] + 1, $arr['year']);
$agent->add('CStatistics::CleanUpStatistics_2();', 86400, true, $ndate - time());
$agent->add('CStatistics::CleanUpSessionData();', 7200, false);
$agent->add('CStatistics::CleanUpPathCache();', 3600, false);

if (mb_strpos($_SERVER['SERVER_SOFTWARE'], '(Win32)') <= 0)
{
	$agent->add('SendDailyStatistics();', 86400, true);
}
