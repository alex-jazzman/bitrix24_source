<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

global $USER;
$profileTimeZone = is_object($USER) ? $USER->GetParam('TIME_ZONE') : null;
$ianaTimeZones = array_fill_keys(DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true);
$timeZoneCandidates = [
	is_string($profileTimeZone) ? $profileTimeZone : null,
	\Bitrix\Main\Config\Option::get('main', 'default_time_zone', ''),
	date_default_timezone_get(),
	'UTC',
];
foreach ($timeZoneCandidates as $timeZoneCandidate)
{
	if (is_string($timeZoneCandidate) && isset($ianaTimeZones[$timeZoneCandidate]))
	{
		$profileTimeZone = $timeZoneCandidate;

		break;
	}
}

return [
	'css' => 'dist/reminders.bundle.css',
	'js' => 'dist/reminders.bundle.js',
	'rel' => [
		'main.core',
		'tasks.v2.component.elements.hint',
		'tasks.v2.const',
		'tasks.v2.lib.field-highlighter',
		'tasks.v2.lib.timezone',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.chip.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.directives.hint',
	],
	'skip_core' => false,
	'settings' => [
		'timeZone' => $profileTimeZone,
	],
];
