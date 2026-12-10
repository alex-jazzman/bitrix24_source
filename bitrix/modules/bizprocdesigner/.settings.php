<?php


return [
	'feature-flags' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\BizprocDesigner\\Public\\Features',
		],
		'readonly' => true,
	],
	'rest' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\BizprocDesigner\\Infrastructure\\Rest\\Controller',
		],
	],
	'controllers' => [
		'value' => [
			'namespaces' => [
				'\\Bitrix\\BizprocDesigner\\Controller' => 'api',
				'\\Bitrix\\BizprocDesigner\\Infrastructure\\Controller' => 'v2',
			],
			'defaultNamespace' => '\\Bitrix\\BizprocDesigner\\Controller',
			'restIntegration' => [
				'enabled' => false,
			],
		],
		'readonly' => true,
	],
	'services' => [
		'value' => [
			'bizprocdesigner.template.blocks.availability' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Config\TemplateBlocksAvailability::class,
				'constructorParams' => [\Bitrix\BizprocDesigner\Public\Feature\Template\TemplateBlocksFlag::class],
			],
			'bizprocdesigner.pull.manager' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\Pull\BizprocDesignerPullManager::class,
			],
			'bizprocdesigner.activity.node.filter.availability' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Service\Activity\NodeFilterAvailability::class,
			],
			'bizprocdesigner.ai.assistant.draft.service' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AiAssistantDraftCreatorService::class,
			],
			'bizprocdesigner.ai.assistant.draft.converter.service' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AiAssistantDraftConverterService::class,
			],
			'bizprocdesigner.ai.assistant.workflow.converter.service' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AiAssistantWorkflowTemplateConverterService::class,
			],
			'bizprocdesigner.ai.assistant.agent.workflow.resolver.service' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AgentWorkflowResolverService::class,
			],
			'bizprocdesigner.ai.assistant.agent.draft.service' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AgentDraftService::class,
			],
			'bizprocdesigner.default.logger' => [
				'className' => \Bitrix\BizprocDesigner\Internal\Service\AddMessage2LogLogger::class,
			],
		],
	],
	'ui.entity-selector' => [
		'value' => [
			'entities' => [
				[
					'entityId' => 'bizprocdesigner-document',
					'provider' => [
						'moduleId' => 'bizprocdesigner',
						'className' => \Bitrix\BizprocDesigner\Internal\Integration\UI\EntitySelector\DocumentProvider::class,
					],
				],
			],
		],
		'readonly' => true,
	],
];
