<?php

return [
	'feature-flags' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\ImMobile\\Public\\Feature',
		],
		'readonly' => true,
	],
	'controllers' => [
		'value' => [
			'namespaces' => [
				'\\Bitrix\\ImMobile\\Controller' => 'api'
			],
			'defaultNamespace' => '\\Bitrix\\ImMobile\\Controller',
		],
		'readonly' => true,
	],
];