<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/license-widget.bundle.css',
	'js' => 'dist/license-widget.bundle.js',
	'rel' => [
		'intranet.license-widget.implementation-section',
		'intranet.partner-discontinue',
		'intranet.vibe-balance-format',
		'main.core',
		'main.core.events',
		'main.date',
		'main.popup',
		'main.sidepanel',
		'ui.a11y',
		'ui.buttons',
		'ui.feedback.partnerform',
		'ui.icon-set.actions',
		'ui.icon-set.outline',
		'ui.icon-set.outlined',
		'ui.info-helper',
		'ui.notification',
		'ui.popupcomponentsmaker',
		'ui.system.tooltip',
		'vibecodeconnector.ai-limits',
		'vibecodeconnector.cowork-admin',
		'vibecodeconnector.open-platform',
	],
	'skip_core' => false,
];
