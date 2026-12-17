<?php

$DB_test = CDatabase::GetModuleConnection('statistic', true);
if (!is_object($DB_test))
{
	return false;
}

IncludeModuleLangFile(__FILE__);

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/stat_tools.php';
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/ip_tools.php';

CModule::AddAutoloadClasses(
	'statistic',
	[
		'CKeepStatistics' => 'classes/general/keepstatistic.php',
		'CAllStatistics' => 'classes/general/statistic.php',
		'CStatistics' => 'classes/mysql/statistic.php',
		'CAdv' => 'classes/mysql/adv.php',
		'CGuest' => 'classes/mysql/guest.php',
		'CTraffic' => 'classes/mysql/traffic.php',
		'CUserOnline' => 'classes/mysql/useronline.php',
		'CStopList' => 'classes/mysql/stoplist.php',
		'CHit' => 'classes/general/hit.php',
		'CSession' => 'classes/mysql/session.php',
		'CReferer' => 'classes/general/referer.php',
		'CPhrase' => 'classes/general/phrase.php',
		'CSearcher' => 'classes/mysql/searcher.php',
		'CSearcherHit' => 'classes/general/searcherhit.php',
		'CPage' => 'classes/mysql/page.php',
		'CStatEvent' => 'classes/mysql/statevent.php',
		'CStatEventType' => 'classes/mysql/stateventtype.php',
		'CAutoDetect' => 'classes/mysql/autodetect.php',
		'CCountry' => 'classes/general/country.php',
		'CCity' => 'classes/general/city.php',
		'CStatRegion' => 'classes/general/city.php',
		'CCityLookup' => 'classes/general/city.php',
		'CCityLookup_geoip_mod' => 'tools/geoip_mod.php',
		'CCityLookup_geoip_extension' => 'tools/geoip_extension.php',
		'CCityLookup_geoip_pure' => 'tools/geoip_pure.php',
		'CCityLookup_stat_table' => 'tools/stat_table.php',
		'CPath' => 'classes/general/path.php',

		'CStat' => 'classes/general/statistic_old.php',
		'CVisit' => 'classes/general/statistic_old.php',
		'CStatCountry' => 'classes/general/statistic_old.php',
		'CAllStatistic' => 'classes/general/statistic_old.php',
		'CStatistic' => 'classes/general/statistic_old.php',
		'CStatResult' => 'classes/general/statresult.php',
		'statistic' => 'install/index.php',
	]
);

// developer mode
if (is_dir(__DIR__ . '/dev'))
{
	\Bitrix\Main\Loader::registerNamespace('Dev\Statistic', __DIR__ . '/dev');
}
