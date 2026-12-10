<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/license-widget.bundle.css',
	'js' => 'dist/license-widget.bundle.js',
	'rel' => [
		'intranet.partner-discontinue',
		'intranet.vibe-balance-format',
		'main.core',
		'main.core.events',
		'main.date',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.feedback.partnerform',
		'ui.icon-set.outlined',
		'ui.info-helper',
		'ui.popupcomponentsmaker',
		'ui.system.tooltip',
	],
	'skip_core' => false,
];
