<?php
$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	->registerCompatible('main', 'OnPageStart', 'CStopList', 'Check', 100)
	->registerCompatible('main', 'OnBeforeProlog', 'CStatistics', 'Keep', 100)
	->registerCompatible('main', 'OnLocalRedirect', 'CStatistics', 'Keep', 100)
	->registerCompatible('main', 'OnEpilog', 'CStatistics', 'Set404', 100)
	->registerCompatible('main', 'OnBeforeProlog', 'CStatistics', 'StartBuffer', 1000)
	->registerCompatible('main', 'OnEndBufferContent', 'CStatistics', 'EndBuffer', 900)
	->registerCompatible('main', 'OnEventLogGetAuditTypes', 'CStatistics', 'GetAuditTypes', 10)
	->registerCompatible('statistic', 'OnCityLookup', 'CCityLookup_geoip_mod', 'OnCityLookup', 100)
	->registerCompatible('statistic', 'OnCityLookup', 'CCityLookup_geoip_extension', 'OnCityLookup', 200)
	->registerCompatible('statistic', 'OnCityLookup', 'CCityLookup_geoip_pure', 'OnCityLookup', 300)
	->registerCompatible('statistic', 'OnCityLookup', 'CCityLookup_stat_table', 'OnCityLookup', 400)
	->registerCompatible('cluster', 'OnGetTableList', 'statistic', 'OnGetTableList')
;
