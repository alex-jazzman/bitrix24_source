<?php

return [
	'controllers' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\BizprocMobile\\Controller',
			'restIntegration' => [
				'enabled' => false,
			],
		],
		'readonly' => true,
	],
	'services' => [
		'value' => [
			'bizprocmobile.workflow.observers.reader' => [
				'className' => \Bitrix\BizprocMobile\Workflow\Observer\WorkflowObserversReader::class,
			],
		],
		'readonly' => true,
	],
];
