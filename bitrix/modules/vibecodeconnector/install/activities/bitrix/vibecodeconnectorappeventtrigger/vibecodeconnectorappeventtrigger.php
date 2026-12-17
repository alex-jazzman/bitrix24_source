<?php

declare(strict_types=1);

use Bitrix\Bizproc\Activity\BaseTrigger;
use Bitrix\Bizproc\Activity\Trigger\TriggerParameters;
use Bitrix\Bizproc\Error;
use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Public\Activity\Interface\TriggerSelectionKeyProvider;
use Bitrix\Bizproc\Public\Helper\JsonHelper;
use Bitrix\Bizproc\Result;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;
use Bitrix\Vibecodeconnector\Public\Provider\CatalogProvider;
use Bitrix\Vibecodeconnector\Public\Service\AvailabilityService;
use Bitrix\Vibecodeconnector\Public\Service\Catalog\OpenApi\OpenApiFormService;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!interface_exists(TriggerSelectionKeyProvider::class))
{
	return;
}

class CBPVibecodeconnectorAppEventTrigger extends BaseTrigger implements TriggerSelectionKeyProvider
{
	public const RULES_MISMATCH = 'VIBECODECONNECTOR_APP_EVENT_RULES_MISMATCH';
	public const AUTHOR_REFUSAL = 'authorRefusal';

	private const MODULE_ID = 'vibecodeconnector';
	private const PARAM_APP_ID = 'AppId';
	private const PARAM_JSON_SCHEMA = 'JsonSchema';
	private const PARAM_JSON_PATH = 'JsonPath';
	private const DATA = 'Data';
	private const CATALOG_ITEM_ID = 'CatalogItemId';
	private const OWN_PROPERTIES = [
		'Title',
		self::PARAM_APP_ID,
		self::PARAM_JSON_SCHEMA,
		self::PARAM_JSON_PATH,
		self::DATA,
	];

	public function __construct($name)
	{
		parent::__construct($name);
		$this->arProperties = [
			'Title' => '',
			self::PARAM_APP_ID => null,
			self::PARAM_JSON_SCHEMA => null,
			self::PARAM_JSON_PATH => null,
			self::DATA => null,
		];

		$this->setPropertiesTypes([
			self::DATA => [
				'Type' => FieldType::STRING,
			],
		]);
	}

	public function execute(): int
	{
		$data = $this->getEventData()[self::DATA] ?? null;
		$this->arProperties[self::DATA] = is_array($data)
			? Json::encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
			: $data
		;

		foreach (self::buildReturnFields((string)$this->getRawProperty(self::PARAM_JSON_SCHEMA)) as $field)
		{
			$this->setPropertiesTypes([$field['Id'] => $field]);
		}

		return CBPActivityExecutionStatus::Closed;
	}

	public function __get($name)
	{
		if (($this->getPropertyType($name)['Type'] ?? null) === FieldType::JSON)
		{
			return JsonHelper::extractValueByPath(explode('.', $name), (string)$this->arProperties[self::DATA]);
		}

		return parent::__get($name);
	}

	public function getSelectionKey(): ?string
	{
		$appId = (int)$this->arProperties[self::PARAM_APP_ID];

		return $appId > 0 ? (string)$appId : null;
	}

	public function checkApplyRules(array $rules, TriggerParameters $parameters): Result
	{
		try
		{
			if ($this->getSelectionKey() === null)
			{
				return Result::createError(new Error('the trigger names no solution', self::RULES_MISMATCH));
			}

			if ((int)$parameters->get(self::CATALOG_ITEM_ID) !== (int)$this->getSelectionKey())
			{
				return Result::createError(new Error('the event belongs to another solution', self::RULES_MISMATCH));
			}

			$service = ServiceLocator::getInstance()->get(OpenApiFormService::class);
			$schema = $service->decodeSchema((string)$this->arProperties[self::PARAM_JSON_SCHEMA]);
			if ($schema === null || !$service->matchesEventSchema($parameters->get(self::DATA), $schema))
			{
				return Result::createError(
					new Error('the event data does not match the schema of the trigger', self::RULES_MISMATCH),
				);
			}

			$refusal = ServiceLocator::getInstance()->get(CatalogProvider::class)->getAppAccessRefusal(
				(int)$this->getSelectionKey(),
				(int)$this->getTemplateUserId(),
			);
			if ($refusal !== null)
			{
				return Result::createError(new Error(
					'the author of the template cannot use the solution',
					self::RULES_MISMATCH,
					[
						self::AUTHOR_REFUSAL => match ($refusal)
						{
							CatalogProvider::REFUSAL_USER_INACTIVE => 'AUTHOR_INACTIVE',
							CatalogProvider::REFUSAL_APP_INACCESSIBLE => 'AUTHOR_NO_ACCESS',
						},
						'templateId' => (int)$this->getWorkflowTemplateId(),
					],
				));
			}
		}
		catch (\Throwable $exception)
		{
			return Result::createError(
				new Error('the rules of the trigger could not be checked: ' . $exception::class),
			);
		}

		return Result::createOk();
	}

	public static function getPropertiesMap(array $documentType, array $context = []): array
	{
		return [
			self::PARAM_APP_ID => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_PROPERTY_APP'),
				'FieldName' => self::PARAM_APP_ID,
				'Type' => FieldType::ENTITYSELECTOR,
				'Required' => true,
				'AllowSelection' => false,
				'Settings' => self::getAppSelectorSettings(),
			],
			self::PARAM_JSON_SCHEMA => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_PROPERTY_JSON_SCHEMA'),
				'FieldName' => self::PARAM_JSON_SCHEMA,
				'Type' => FieldType::CUSTOM,
				'CustomType' => self::PARAM_JSON_SCHEMA,
				'Required' => true,
				'AllowSelection' => false,
				'Settings' => [
					'messages' => [
						'SCHEMA_VALID' => Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_SCHEMA_VALID'),
						'SCHEMA_INVALID' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_SCHEMA_INVALID',
						),
						'SCHEMA_DESCRIPTION' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_SCHEMA_DESCRIPTION',
						),
						'TEMPLATE_BUTTON' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_TEMPLATE_BUTTON',
						),
						'TEMPLATE_CONFIRM' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_TEMPLATE_CONFIRM',
						),
						'TEMPLATE_TITLE' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_TEMPLATE_TITLE',
						),
						'TEMPLATE_DESCRIPTION' => Loc::getMessage(
							'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JS_TEMPLATE_DESCRIPTION',
						),
					],
					'appId' => (int)($context['Properties'][self::PARAM_APP_ID] ?? 0),
				],
			],
		];
	}

	public static function validateProperties($arTestProperties = [], ?CBPWorkflowTemplateUser $user = null): array
	{
		$errors = [];

		$appId = (int)($arTestProperties[self::PARAM_APP_ID] ?? 0);
		if ($appId <= 0)
		{
			$errors[] = self::makeError(
				self::PARAM_APP_ID,
				'NotExist',
				Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_APP_REQUIRED'),
			);
		}
		elseif (
			Loader::includeModule(self::MODULE_ID)
			&& !(
				ServiceLocator::getInstance()->get(AvailabilityService::class)->isReady()
				&& (new CatalogProvider())->isAppAccessible($appId, (int)$user?->getId())
			)
		)
		{
			$errors[] = self::makeError(
				self::PARAM_APP_ID,
				'Invalid',
				Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_APP_UNAVAILABLE'),
			);
		}

		$rawSchema = (string)($arTestProperties[self::PARAM_JSON_SCHEMA] ?? '');
		$schemaErrors = [];
		JsonHelper::validateJsonSchema($rawSchema, self::PARAM_JSON_SCHEMA, $schemaErrors);
		if ($schemaErrors)
		{
			$code = $schemaErrors[0]['code'];
			$errors[] = self::makeError(
				self::PARAM_JSON_SCHEMA,
				$code,
				$code === 'NotExist'
					? Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_JSON_SCHEMA_REQUIRED')
					: Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_JSON_SCHEMA_INVALID')
				,
			);
		}
		elseif (Loader::includeModule(self::MODULE_ID))
		{
			$service = ServiceLocator::getInstance()->get(OpenApiFormService::class);
			$schema = $service->decodeSchema($rawSchema) ?? [];
			$unsupported = $service->findUnsupportedSchemaKeywords($schema);
			if ($unsupported)
			{
				$errors[] = self::makeError(
					self::PARAM_JSON_SCHEMA,
					'Invalid',
					Loc::getMessage(
						'VIBECODECONNECTOR_APP_EVENT_TRIGGER_JSON_SCHEMA_UNSUPPORTED',
						['#KEYWORDS#' => implode(', ', $unsupported)],
					),
				);
			}
			elseif (!$service->hasValidRequiredLists($schema))
			{
				$errors[] = self::makeError(
					self::PARAM_JSON_SCHEMA,
					'Invalid',
					Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_JSON_SCHEMA_REQUIRED_INVALID'),
				);
			}
		}

		return array_merge($errors, parent::validateProperties($arTestProperties, $user));
	}

	protected static function preparePropertiesDialogValues(
		array $documentType,
		array $properties,
		array $currentValues,
	): array
	{
		$properties[self::PARAM_APP_ID] = (int)$properties[self::PARAM_APP_ID];
		$properties[self::PARAM_JSON_PATH] = self::buildReturnFields((string)$properties[self::PARAM_JSON_SCHEMA]);

		return $properties;
	}

	protected static function getModuleId(): ?string
	{
		return self::MODULE_ID;
	}

	private static function getAppSelectorSettings(): array
	{
		if (!Loader::includeModule(self::MODULE_ID))
		{
			return [];
		}

		return (new CatalogProvider())->getAppSelectorSettings();
	}

	private static function buildReturnFields(string $rawSchema): array
	{
		if (!Loader::includeModule(self::MODULE_ID))
		{
			return [];
		}

		$service = ServiceLocator::getInstance()->get(OpenApiFormService::class);
		$fields = $service->buildSchemaFields($service->decodeSchema($rawSchema) ?? []);

		return array_diff_key($fields, array_flip(self::OWN_PROPERTIES));
	}

	private static function makeError(string $parameter, string $code, ?string $message): array
	{
		return [
			'code' => $code,
			'parameter' => $parameter,
			'message' => $message,
		];
	}
}
