<?php
return [
	'components' => [
		'qrcodeauth',
	],
	"extensions" => [
		'analytics',
		'loc',
		'rest',
		'notify',
		'tokens',
		'apptheme',
		'qrauth/utils',
		'bottom-sheet',
		'ui-system/typography',
		'ui-system/layout/box',
		'ui-system/layout/card',
		'ui-system/blocks/icon',
		'ui-system/blocks/link',
		'ui-system/layout/area',
		'ui-system/layout/area-list',
		'ui-system/form/buttons/button',
		'layout/ui/banner-slot/feature',
		'rest/run-action-executor',
		'utils/url',
		'ui-system/typography/text',
		'ui-system/typography/heading',
	],
	"bundle" => [
		"./src/auth",
		"./src/scanner",
		"./src/go-to-web-mark",
		'./src/camera-access-denied-box',
	]
];
