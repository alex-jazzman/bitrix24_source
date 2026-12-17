<?php
/** @var CMain $APPLICATION */
$APPLICATION->IncludeComponent(
	'bitrix:statistic.table',
	'',
	[
		'CACHE_TYPE' => 'A',
		'CACHE_TIME' => '20',
		'CACHE_FOR_ADMIN' => 'N'
	]
);
