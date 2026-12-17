<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$workDayEndMinute = null;
if (\Bitrix\Main\Loader::includeModule('booking'))
{
	$workDayEndMinute = \Bitrix\Booking\Internals\Container::getCompanyScheduleProvider()->get()->to;
}

return [
	'js' => './dist/disable-resource.bundle.js',
	'css' => './dist/disable-resource.bundle.css',
	'rel' => [
		'booking.const',
		'booking.feature.calendar',
		'booking.feature.resource-dialog',
		'booking.feature.resources',
		'booking.lib.resource-unavailability',
		'booking.lib.store',
		'booking.lib.timezone',
		'main.core',
		'main.date',
		'main.popup',
		'ui.buttons',
		'ui.date-picker',
		'ui.dialogs.messagebox',
		'ui.notification',
		'ui.system.input',
	],
	'skip_core' => false,
	'settings' => [
		'workDayEndMinute' => $workDayEndMinute,
	],
];
