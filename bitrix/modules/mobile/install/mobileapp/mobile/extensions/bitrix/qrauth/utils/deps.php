<?php

return [
	'components' => [
		'qrcodeauth', // @keep the manager opens the component by its public URL at runtime
	],
	'extensions' => [
		'loc',
		'qrauth/utils',
		'require-lazy',
		'type',
		'utils/page-manager',
		'widget-opener',
	],
	'bundle' => [
		'./src/manager',
	],
];
