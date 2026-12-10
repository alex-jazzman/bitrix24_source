<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$inviteWidgetLink = CIntranetInviteDialog::showInviteDialogLink(
	[
		'analyticsLabel' => [
			'analyticsLabel[source]' => 'hint_invite',
		]
	]
);

return [
	'css' => 'dist/invitation-notification.bundle.css',
	'js' => 'dist/invitation-notification.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.analytics',
		'ui.banner-dispatcher',
		'ui.buttons',
	],
	'settings' => [
		'inviteWidgetLink' => $inviteWidgetLink
	],
	'skip_core' => false,
];
