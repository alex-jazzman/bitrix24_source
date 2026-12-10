<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/summary-launch.bundle.js',
	'css' => './dist/summary-launch.bundle.css',
	'rel' => [
		'crm.ai.summary-sub-section',
		'main.core',
		'ui.a11y',
		'ui.analytics',
		'ui.icon-set.outline',
		'ui.notification',
	],
	'skip_core' => false,
];
