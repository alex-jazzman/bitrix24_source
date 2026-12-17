<?php

declare(strict_types=1);

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Public\Activity\Interface\NodeFailureReporter;
use Bitrix\Bizproc\Public\Activity\Interface\NonTransferablePropertiesProvider;
use Bitrix\Bizproc\Public\Activity\Mixins\NodeFailureReporting;
use Bitrix\Main\Application;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Error;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Main\Security\Random;
use Bitrix\Main\Web\Json;
use Bitrix\Vibecodeconnector\Public\Command\Catalog\Item\ExternalToken\SaveCatalogItemExternalTokenCommand;
use Bitrix\Vibecodeconnector\Public\Command\Catalog\Item\Method\CallCatalogItemMethodCommand;
use Bitrix\Vibecodeconnector\Public\Dto\App\AppApiKeyInfo;
use Bitrix\Vibecodeconnector\Public\Provider\AppApiKeyProvider;
use Bitrix\Vibecodeconnector\Public\Provider\CatalogProvider;
use Bitrix\Vibecodeconnector\Public\Service\AvailabilityService;
use Bitrix\Vibecodeconnector\Public\Service\Catalog\OpenApi\OpenApiFormService;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (
	!interface_exists(NonTransferablePropertiesProvider::class)
	|| !interface_exists(NodeFailureReporter::class)
	|| !trait_exists(NodeFailureReporting::class)
)
{
	return;
}

class CBPVibecodeconnectorAppApiActivity extends CBPActivity implements
	IBPConfigurableActivity,
	IBPEventActivity,
	IBPActivityExternalEventListener,
	NonTransferablePropertiesProvider,
	NodeFailureReporter
{
	use NodeFailureReporting;

	private const MODULE_ID = 'vibecodeconnector';
	private const PARAM_WAIT_RESULT = 'WaitResult';
	private const PARAM_TIMEOUT = 'Timeout';
	private const DEFAULT_TIMEOUT = 60;
	private const PARAM_APP_ID = 'AppId';
	private const PARAM_API_KEY_ID = 'ApiKeyId';
	private const PARAM_API_KEY_OWNER_ID = 'ApiKeyOwnerId';
	private const PARAM_METHOD = 'Method';
	private const PARAM_METHOD_SCHEMA = 'MethodSchema';
	private const PARAM_INPUT = 'Input';
	private const PARAM_RESPONSE_FIELDS = 'ResponseFields';
	private const RESPONSE_FIELD_PREFIX = 'Response.';
	private const RESPONSE_JSON = 'ResponseJson';
	private const HTTP_ACCEPTED = 202;
	private const FIELD_ERROR_CODES = ['PATH_PARAMETER_MISSING', 'QUERY_VALUE_NESTED', 'QUERY_KEY_CONFLICT'];
	private const EVENT_CALL_ERROR = 'CALL_ERROR';
	private const EVENT_RETRY_AT = 'RETRY_AT';
	private const RETRY_DEADLINE = 'RetryDeadline';
	private const RETRY_ATTEMPTED = 'RetryAttempted';
	private const RETRY_WAITING = 'RetryWaiting';
	private const JS_MESSAGES = [
		'TOKEN_PLACEHOLDER',
		'TOKEN_SAVE',
		'TOKEN_SAVED',
		'METHOD_EMPTY',
		'INPUT_EMPTY',
		'RESULT_EMPTY',
		'REQUEST_FAILED',
	];
	private const CALL_ERROR_MESSAGES = [
		'INSECURE_BASE_URL' => 'ERROR_INSECURE_ADDRESS',
		'FOREIGN_HOST' => 'ERROR_INSECURE_ADDRESS',
		'PATH_OUTSIDE_API' => 'ERROR_INSECURE_ADDRESS',
	];

	private static ?\WeakMap $decodedResponses = null;

	protected int $subscriptionId = 0;

	public function __construct($name)
	{
		parent::__construct($name);
		$this->arProperties = [
			'Title' => '',
			self::PARAM_WAIT_RESULT => 'N',
			self::PARAM_TIMEOUT => self::DEFAULT_TIMEOUT,
			self::PARAM_APP_ID => null,
			self::PARAM_API_KEY_ID => null,
			self::PARAM_API_KEY_OWNER_ID => null,
			self::PARAM_METHOD => null,
			self::PARAM_METHOD_SCHEMA => null,
			self::PARAM_INPUT => [],
			self::PARAM_RESPONSE_FIELDS => [],
			'EVENT_ID' => '',
			self::RETRY_DEADLINE => 0,
			self::RETRY_ATTEMPTED => 0,
			self::RETRY_WAITING => 0,
			'IsTimeout' => 0,
			self::RESPONSE_JSON => null,
		];

		$this->setPropertiesTypes([
			self::PARAM_WAIT_RESULT => ['Type' => FieldType::BOOL],
			self::PARAM_TIMEOUT => ['Type' => FieldType::INT],
			self::PARAM_APP_ID => ['Type' => FieldType::INT],
			self::PARAM_API_KEY_ID => ['Type' => FieldType::INT],
			self::PARAM_API_KEY_OWNER_ID => ['Type' => FieldType::INT],
			self::PARAM_METHOD => ['Type' => FieldType::STRING],
			'IsTimeout' => ['Type' => FieldType::BOOL],
		]);
	}

	public function execute()
	{
		$this->resetReturnValues();
		$this->resetRetry();

		$call = $this->prepareOrFail();
		if (!$call)
		{
			return CBPActivityExecutionStatus::Closed;
		}

		if (!CBPHelper::getBool($this->{self::PARAM_WAIT_RESULT}))
		{
			$trackError = $this->makeBackgroundErrorTracker();
			Application::getInstance()->addBackgroundJob(static fn() => self::trackCall($call, $trackError));

			return CBPActivityExecutionStatus::Closed;
		}

		if ((int)$this->{self::PARAM_TIMEOUT} <= 0)
		{
			$this->fail(new Error(self::getMessage('ERROR_TIMEOUT_INVALID'), 'TIMEOUT_INVALID'));

			return CBPActivityExecutionStatus::Closed;
		}

		$this->arProperties[self::RETRY_DEADLINE] = CBPSchedulerService::calculateExpirationTime(
			time() + (int)$this->{self::PARAM_TIMEOUT},
		);
		$this->subscribe($this);
		$this->sendCall($call);

		return CBPActivityExecutionStatus::Executing;
	}

	protected function reInitialize()
	{
		parent::reInitialize();
		$this->resetReturnValues();
		$this->resetRetry();
	}

	public function __get($name)
	{
		if ($name === self::RESPONSE_JSON)
		{
			return null;
		}

		$field = ((array)$this->getRawProperty(self::PARAM_RESPONSE_FIELDS))[$name] ?? null;
		if ($field === null)
		{
			return parent::__get($name);
		}

		$value = $this->getDecodedResponse();
		foreach (explode('.', mb_substr($name, mb_strlen(self::RESPONSE_FIELD_PREFIX))) as $key)
		{
			$value = $value instanceof \stdClass ? (array)$value : $value;
			if (!is_array($value) || !array_key_exists($key, $value))
			{
				return null;
			}
			$value = $value[$key];
		}
		if (!is_array($value) && !$value instanceof \stdClass)
		{
			return $value;
		}

		return empty($field['Multiple'])
			? self::encodeJson($value)
			: array_map(
				static fn($item) => is_array($item) || $item instanceof \stdClass ? self::encodeJson($item) : $item,
				(array)$value,
			)
		;
	}

	public function subscribe(IBPActivityExternalEventListener $eventHandler)
	{
		$schedulerService = $this->workflow->getService('SchedulerService');
		$this->subscriptionId = $schedulerService->subscribeOnTime(
			$this->workflow->getInstanceId(),
			$this->name,
			(int)$this->getRawProperty(self::RETRY_DEADLINE),
		);

		$this->workflow->addEventHandler($this->name, $eventHandler);
	}

	public function unsubscribe(IBPActivityExternalEventListener $eventHandler)
	{
		$this->unsubscribeTimer();
		$this->EVENT_ID = '';
		$this->workflow->removeEventHandler($this->name, $eventHandler);
	}

	public function onExternalEvent($eventParameters = [])
	{
		if ($this->executionStatus === CBPActivityExecutionStatus::Closed)
		{
			return;
		}

		$eventParameters = (array)$eventParameters;
		if (($eventParameters['SchedulerService'] ?? null) === 'OnAgent')
		{
			if (
				(int)$this->getRawProperty(self::RETRY_WAITING)
				&& time() <= (int)$this->getRawProperty(self::RETRY_DEADLINE)
			)
			{
				$this->retryCall();

				return;
			}

			$this->IsTimeout = 1;
			$this->closeStep();

			return;
		}

		$eventId = (string)$this->EVENT_ID;
		if (
			$eventId === ''
			|| $eventId !== (string)($eventParameters['EVENT_ID'] ?? '')
			|| !empty($eventParameters['LOG_ACTION'])
		)
		{
			return;
		}

		if (
			isset($eventParameters[self::EVENT_RETRY_AT])
			&& $this->waitForRetry((int)$eventParameters[self::EVENT_RETRY_AT])
		)
		{
			return;
		}

		if (!$this->includeModuleOrFail())
		{
			$this->closeStep();

			return;
		}

		$returnValues = $eventParameters['RETURN_VALUES'] ?? null;
		if (isset($eventParameters[self::EVENT_CALL_ERROR]))
		{
			$callError = (array)$eventParameters[self::EVENT_CALL_ERROR];
			$this->fail(new Error((string)($callError['message'] ?? ''), (string)($callError['code'] ?? '')));
		}
		elseif ($returnValues !== null && !is_array($returnValues))
		{
			$this->fail(new Error(self::getMessage('ERROR_ANSWER_UNPARSED'), 'ANSWER_UNPARSED'));
		}
		else
		{
			$this->writeResponse($returnValues ?? []);
		}

		$this->closeStep();
	}

	public function cancel()
	{
		$this->unsubscribe($this);

		return CBPActivityExecutionStatus::Closed;
	}

	private function includeModuleOrFail(): bool
	{
		if (Loader::includeModule(self::MODULE_ID))
		{
			return true;
		}

		$this->fail(new Error(self::getMessage('ERROR_UNAVAILABLE'), 'UNAVAILABLE'));

		return false;
	}

	private function prepareOrFail(): ?Closure
	{
		if (!$this->includeModuleOrFail())
		{
			return null;
		}

		$schema = $this->getRawProperty(self::PARAM_METHOD_SCHEMA);
		$prepared = (new CallCatalogItemMethodCommand(
			(int)$this->getRawProperty(self::PARAM_APP_ID),
			(int)$this->getRawProperty(self::PARAM_API_KEY_ID),
			(string)$this->getRawProperty(self::PARAM_METHOD),
			is_array($schema) ? $schema : [],
			(array)$this->{self::PARAM_INPUT},
			(int)$this->getRawProperty(self::PARAM_API_KEY_OWNER_ID) ?: null,
		))->run();
		if (!$prepared->isSuccess())
		{
			$this->fail($this->describePrepareError($prepared));

			return null;
		}

		return $prepared->getData()['call'];
	}

	private function sendCall(Closure $call): void
	{
		$eventId = Random::getString(32, true);
		$this->EVENT_ID = $eventId;

		$idempotent = $this->getRawProperty(self::PARAM_METHOD_SCHEMA)['idempotent'] ?? null;
		if (!is_bool($idempotent))
		{
			$idempotent = str_starts_with((string)$this->getRawProperty(self::PARAM_METHOD), 'GET ');
		}

		$workflowId = $this->getWorkflowInstanceId();
		$name = $this->name;
		Application::getInstance()->addBackgroundJob(
			static fn() => self::deliverCall($call, $workflowId, $name, $eventId, $idempotent),
		);
	}

	private function waitForRetry(int $retryAt): bool
	{
		$retryAt = CBPSchedulerService::calculateExpirationTime($retryAt);
		if (
			(int)$this->getRawProperty(self::RETRY_ATTEMPTED)
			|| $retryAt > (int)$this->getRawProperty(self::RETRY_DEADLINE)
		)
		{
			return false;
		}

		$this->scheduleAt($retryAt);
		$this->arProperties[self::RETRY_WAITING] = 1;
		$this->arProperties[self::RETRY_ATTEMPTED] = 1;
		$this->EVENT_ID = '';
		$this->writeToTrackingService(self::getMessage('TRACK_RETRY', [
			'#TIME#' => sprintf('[timestamp=%u]%s[/timestamp]', $retryAt, ConvertTimeStamp($retryAt, 'FULL')),
		]));

		return true;
	}

	private function retryCall(): void
	{
		$this->arProperties[self::RETRY_WAITING] = 0;

		$call = $this->prepareOrFail();
		if (!$call)
		{
			$this->closeStep();

			return;
		}

		$this->scheduleAt((int)$this->getRawProperty(self::RETRY_DEADLINE));
		$this->sendCall($call);
	}

	private function scheduleAt(int $time): void
	{
		$this->unsubscribeTimer();
		$this->subscriptionId = $this->workflow->getService('SchedulerService')->subscribeOnTime(
			$this->getWorkflowInstanceId(),
			$this->name,
			$time,
		);
	}

	private function describePrepareError(Result $prepared): Error
	{
		$error = $prepared->getErrors()[0];
		$code = $error->getCode();
		if ($code === CallCatalogItemMethodCommand::ERROR_UNAVAILABLE)
		{
			return new Error(self::getMessage('ERROR_UNAVAILABLE'), 'UNAVAILABLE');
		}

		if (in_array($code, [
			CallCatalogItemMethodCommand::ERROR_APP_REMOVED,
			CallCatalogItemMethodCommand::ERROR_NO_EXTERNAL_API,
			CallCatalogItemMethodCommand::ERROR_TOKEN_EMPTY,
			CallCatalogItemMethodCommand::ERROR_TOKEN_REVOKED,
			CallCatalogItemMethodCommand::ERROR_OWNER_NO_ACCESS,
			CallCatalogItemMethodCommand::ERROR_METHOD_INVALID,
		], true))
		{
			return new Error(self::getMessage('ERROR_' . $code), $code);
		}

		if (!in_array($code, self::FIELD_ERROR_CODES, true) && !isset(self::CALL_ERROR_MESSAGES[$code]))
		{
			return $error;
		}

		$schema = $this->getRawProperty(self::PARAM_METHOD_SCHEMA);

		return new Error(
			self::describeRequestError($error, is_array($schema['parameters'] ?? null) ? $schema['parameters'] : []),
			$code,
		);
	}

	private function makeBackgroundErrorTracker(): Closure
	{
		$trackingService = $this->workflow->getService('TrackingService');
		$workflowId = $this->getWorkflowInstanceId();
		$name = $this->name;
		$title = (string)$this->Title;

		return static fn(string $message) => $trackingService->write(
			$workflowId,
			CBPTrackingType::Error,
			$name,
			CBPActivityExecutionStatus::Closed,
			CBPActivityExecutionResult::None,
			$title,
			$message,
		);
	}

	private function writeResponse(array $returnValues): void
	{
		$schema = $this->getRawProperty(self::PARAM_METHOD_SCHEMA);
		$this->arProperties[self::RESPONSE_JSON] = self::encodeJson(
			ServiceLocator::getInstance()->get(OpenApiFormService::class)->convertResponse(
				is_array($schema['response'] ?? null) ? $schema['response'] : [],
				$returnValues,
			),
		);
		self::$decodedResponses?->offsetUnset($this);
		$this->setPropertiesTypes((array)$this->getRawProperty(self::PARAM_RESPONSE_FIELDS));
	}

	private function resetReturnValues(): void
	{
		$this->IsTimeout = 0;
		$this->arProperties[self::RESPONSE_JSON] = null;
		self::$decodedResponses?->offsetUnset($this);
	}

	private function getDecodedResponse(): array
	{
		self::$decodedResponses ??= new \WeakMap();
		if (!self::$decodedResponses->offsetExists($this))
		{
			try
			{
				$decoded = json_decode(
					(string)$this->getRawProperty(self::RESPONSE_JSON),
					false,
					512,
					JSON_THROW_ON_ERROR,
				);
			}
			catch (\Exception)
			{
				$decoded = null;
			}
			self::$decodedResponses[$this] = is_array($decoded) || $decoded instanceof \stdClass ? (array)$decoded : [];
		}

		return self::$decodedResponses[$this];
	}

	protected function getShownFailureCodes(): array
	{
		return [
			'UNAVAILABLE',
			'APP_REMOVED',
			'APP_NO_EXTERNAL_API',
			'TOKEN_EMPTY',
			'TOKEN_REVOKED',
			'OWNER_NO_ACCESS',
			'METHOD_INVALID',
			'MISTYPED_VALUE',
			'PATH_PARAMETER_MISSING',
			'INSECURE_BASE_URL',
			'FOREIGN_HOST',
			'PATH_OUTSIDE_API',
			'QUERY_VALUE_NESTED',
			'QUERY_KEY_CONFLICT',
			'TIMEOUT_INVALID',
			'REQUEST_FAILED',
			'HTTP_STATUS',
			'ANSWER_UNPARSED',
		];
	}

	protected function getFailureMessage(): string
	{
		return self::getMessage('ERROR_FAILED');
	}

	private function resetRetry(): void
	{
		$this->arProperties[self::RETRY_DEADLINE] = 0;
		$this->arProperties[self::RETRY_ATTEMPTED] = 0;
		$this->arProperties[self::RETRY_WAITING] = 0;
	}

	private function closeStep(): void
	{
		$this->unsubscribe($this);
		$this->workflow->closeActivity($this);
	}

	private function unsubscribeTimer(): void
	{
		if ($this->subscriptionId > 0)
		{
			$this->workflow->getService('SchedulerService')->unSubscribeOnTime($this->subscriptionId);
			$this->subscriptionId = 0;
		}
	}

	public static function getNonTransferableProperties(): array
	{
		return [self::PARAM_API_KEY_ID, self::PARAM_API_KEY_OWNER_ID];
	}

	public static function getPropertiesMap(array $documentType, array $context = []): array
	{
		$inputField = self::makeCustomField(self::PARAM_INPUT, 'INPUT', false);
		$inputField['Settings'] = self::getInputSettings(
			$context['Properties'][self::PARAM_METHOD_SCHEMA]['parameters'] ?? null,
			$context['Properties'][self::PARAM_INPUT] ?? null,
		);

		$resultField = self::makeCustomField(self::PARAM_METHOD_SCHEMA, 'RESULT', false);
		$resultField['Settings'] = [
			'responseFields' => self::getResponsePaths(
				$context['Properties'][self::PARAM_METHOD_SCHEMA]['response'] ?? null,
			),
		];

		$tokenField = self::makeCustomField(self::PARAM_API_KEY_ID, 'TOKEN', true);
		$tokenField['Settings'] = [
			'documentType' => $documentType,
			'messages' => self::getJsMessages(),
			'appId' => (int)($context['Properties'][self::PARAM_APP_ID] ?? 0),
		];

		$delayMinLimit = CBPSchedulerService::getDelayMinLimit();

		return [
			self::PARAM_WAIT_RESULT => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_PROPERTY_WAIT_RESULT'),
				'FieldName' => self::PARAM_WAIT_RESULT,
				'Type' => FieldType::BOOL,
				'Default' => 'N',
				'AllowSelection' => false,
			],
			self::PARAM_TIMEOUT => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_PROPERTY_TIMEOUT'),
				'FieldName' => self::PARAM_TIMEOUT,
				'Type' => FieldType::INT,
				'Default' => max(self::DEFAULT_TIMEOUT, $delayMinLimit),
				'AllowSelection' => false,
				'DelayLimits' => [
					'minSeconds' => $delayMinLimit,
					'info' => CBPViewHelper::renderDelayLimitsInfo(),
				],
			],
			self::PARAM_APP_ID => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_PROPERTY_APP'),
				'FieldName' => self::PARAM_APP_ID,
				'Type' => FieldType::ENTITYSELECTOR,
				'Required' => true,
				'AllowSelection' => false,
				'Settings' => self::getAppSelectorSettings(),
			],
			self::PARAM_API_KEY_ID => $tokenField,
			self::PARAM_METHOD => self::makeCustomField(self::PARAM_METHOD, 'METHOD', true),
			self::PARAM_INPUT => $inputField,
			self::PARAM_METHOD_SCHEMA => $resultField,
		];
	}

	public static function getPropertiesDialogValues(
		$documentType,
		$activityName,
		&$arWorkflowTemplate,
		&$arWorkflowParameters,
		&$arWorkflowVariables,
		$arCurrentValues,
		&$errors,
	)
	{
		$documentService = CBPRuntime::getRuntime()->getDocumentService();
		$properties = [];
		$errors = [];
		foreach (self::getPropertiesMap($documentType) as $id => $property)
		{
			$properties[$id] = $property['Type'] === FieldType::CUSTOM
				? $arCurrentValues[$property['FieldName']] ?? null
				: $documentService
					->getFieldTypeObject($documentType, $property)
					->extractValue(['Field' => $property['FieldName']], $arCurrentValues, $errors)
			;
		}
		if ($errors)
		{
			return false;
		}

		$properties[self::PARAM_WAIT_RESULT] ??= 'N';
		$properties[self::PARAM_TIMEOUT] ??= 0;
		$properties[self::PARAM_APP_ID] = (int)$properties[self::PARAM_APP_ID];
		$properties[self::PARAM_API_KEY_ID] = (int)$properties[self::PARAM_API_KEY_ID] ?: null;
		$properties[self::PARAM_METHOD] = (string)$properties[self::PARAM_METHOD];
		$properties[self::PARAM_METHOD_SCHEMA] = Loader::includeModule(self::MODULE_ID)
			? ServiceLocator::getInstance()->get(OpenApiFormService::class)
				->decodeSchema((string)$properties[self::PARAM_METHOD_SCHEMA])
			: null
		;
		if (!is_bool($properties[self::PARAM_METHOD_SCHEMA]['idempotent'] ?? false))
		{
			unset($properties[self::PARAM_METHOD_SCHEMA]['idempotent']);
		}
		if (!is_array($properties[self::PARAM_INPUT]))
		{
			$properties[self::PARAM_INPUT] = self::extractInput(
				$documentType,
				$properties[self::PARAM_METHOD_SCHEMA]['parameters'] ?? null,
				$arCurrentValues,
				$errors,
			);
			if ($errors)
			{
				return false;
			}
		}

		$user = new CBPWorkflowTemplateUser(CBPWorkflowTemplateUser::CurrentUser);
		$resolvedToken = self::resolveTokenForSave(
			(int)$user->getId(),
			$properties[self::PARAM_APP_ID],
			$properties[self::PARAM_API_KEY_ID],
		);
		$apiKeyId = $resolvedToken?->getData()['apiKeyId'] ?? null;
		if ($apiKeyId !== null)
		{
			$properties[self::PARAM_API_KEY_ID] = $apiKeyId;
		}
		$properties[self::PARAM_API_KEY_OWNER_ID] = $resolvedToken?->getData()['ownerId'] ?? null;

		$errors = self::validateProperties($properties, $user, $resolvedToken);
		if ($properties[self::PARAM_API_KEY_ID] === null)
		{
			$errors[] = self::makeError(self::PARAM_API_KEY_ID, 'NotExist', 'TOKEN_REQUIRED');
		}
		if ($errors)
		{
			return false;
		}

		$responseSchema = $properties[self::PARAM_METHOD_SCHEMA]['response'] ?? null;
		$properties[self::PARAM_RESPONSE_FIELDS] = ServiceLocator::getInstance()->get(OpenApiFormService::class)
			->buildSchemaFields(
				is_array($responseSchema) ? $responseSchema : [],
				self::RESPONSE_FIELD_PREFIX,
			)
		;

		$currentActivity = &CBPWorkflowTemplateLoader::findActivityByName($arWorkflowTemplate, $activityName);
		$currentActivity['Properties'] = $properties;

		return true;
	}

	public static function validateProperties(
		$arTestProperties = [],
		?CBPWorkflowTemplateUser $user = null,
		?Result $resolvedToken = null,
	)
	{
		$errors = [];
		$userId = (int)$user?->getId();

		$appId = (int)($arTestProperties[self::PARAM_APP_ID] ?? 0);
		if ($appId <= 0)
		{
			$errors[] = self::makeError(self::PARAM_APP_ID, 'NotExist', 'APP_REQUIRED');
		}
		elseif (
			Loader::includeModule(self::MODULE_ID)
			&& !(
				ServiceLocator::getInstance()->get(AvailabilityService::class)->isReady()
				&& (new CatalogProvider())->isAppAccessible($appId, $userId, requiresExternalApi: true)
			)
		)
		{
			$errors[] = self::makeError(self::PARAM_APP_ID, 'Invalid', 'APP_UNAVAILABLE');
		}
		else
		{
			$apiKeyId = (int)($arTestProperties[self::PARAM_API_KEY_ID] ?? 0) ?: null;
			if ($apiKeyId !== null)
			{
				$resolved = $resolvedToken ?? self::resolveTokenForSave($userId, $appId, $apiKeyId);
				if (!self::isOwnToken($apiKeyId, $resolved) || !self::hasTokenOwner($arTestProperties, $resolved))
				{
					$errors[] = self::makeError(self::PARAM_API_KEY_ID, 'NotExist', 'TOKEN_REQUIRED');
				}
			}
		}

		$method = (string)($arTestProperties[self::PARAM_METHOD] ?? '');
		if ($method === '' || !is_array($arTestProperties[self::PARAM_METHOD_SCHEMA] ?? null))
		{
			$errors[] = self::makeError(self::PARAM_METHOD, 'NotExist', 'METHOD_REQUIRED');
		}
		elseif (
			Loader::includeModule(self::MODULE_ID)
			&& ($methodError = CallCatalogItemMethodCommand::findMethodError(
				$method,
				$arTestProperties[self::PARAM_METHOD_SCHEMA],
			))
		)
		{
			$errors[] = self::makeError(self::PARAM_METHOD, 'Invalid', $methodError);
		}

		$waitResult = $arTestProperties[self::PARAM_WAIT_RESULT] ?? 'N';
		$timeout = $arTestProperties[self::PARAM_TIMEOUT] ?? 0;
		if (
			!CBPActivity::isExpression($waitResult)
			&& CBPHelper::getBool($waitResult)
			&& !CBPActivity::isExpression($timeout)
			&& (int)$timeout <= 0
		)
		{
			$errors[] = self::makeError(self::PARAM_TIMEOUT, 'Invalid', 'TIMEOUT_INVALID');
		}

		return array_merge($errors, parent::validateProperties($arTestProperties, $user));
	}

	public static function validateAuthoredProperties(array $properties, \CBPWorkflowTemplateUser $user): array
	{
		$apiKeyId = (int)($properties[self::PARAM_API_KEY_ID] ?? 0) ?: null;
		$appId = (int)($properties[self::PARAM_APP_ID] ?? 0);
		$resolved = $apiKeyId === null ? null : self::resolveTokenForSave((int)$user->getId(), $appId, $apiKeyId);
		if (
			$apiKeyId === null
			|| !self::isOwnToken($apiKeyId, $resolved)
			|| !self::hasTokenOwner($properties, $resolved)
		)
		{
			return [self::makeError(self::PARAM_API_KEY_ID, 'NotExist', 'TOKEN_REQUIRED')];
		}

		return [];
	}

	public static function getAjaxResponse($params)
	{
		if (
			!Loader::includeModule(self::MODULE_ID)
			|| !ServiceLocator::getInstance()->get(AvailabilityService::class)->isAppApiNodeEnabled()
		)
		{
			return self::makeAjaxError('UNAVAILABLE');
		}

		$userId = (int)CurrentUser::get()->getId();

		return match ($params['command'] ?? null)
		{
			'saveToken' => self::saveToken(
				$userId,
				(int)($params['catalogItemId'] ?? 0),
				(string)($params['token'] ?? ''),
			),
			'tokenInfo' => self::getTokenInfo($userId, (int)($params['apiKeyId'] ?? 0)),
			default => null,
		};
	}

	private static function trackCall(Closure $call, Closure $trackError): void
	{
		$answer = self::checkAnswer($call(''));
		if (!$answer->isSuccess())
		{
			$trackError($answer->getErrors()[0]->getMessage());
		}
	}

	private static function deliverCall(
		Closure $call,
		string $workflowId,
		string $name,
		string $eventId,
		bool $idempotent,
	): void
	{
		$called = $call(CBPRestActivity::generateToken($workflowId, $name, $eventId));
		$answer = self::checkAnswer($called);

		if (!$answer->isSuccess())
		{
			$error = $answer->getErrors()[0];
			$event = [self::EVENT_CALL_ERROR => ['code' => $error->getCode(), 'message' => $error->getMessage()]];
			$retryAt = self::getProxyRetryTime($called, $idempotent);
			if ($retryAt !== null)
			{
				$event[self::EVENT_RETRY_AT] = $retryAt;
			}
		}
		elseif ($answer->getData()['status'] === self::HTTP_ACCEPTED)
		{
			return;
		}
		else
		{
			$event = ['RETURN_VALUES' => $answer->getData()['body']];
		}

		$errors = [];
		CBPDocument::sendExternalEvent($workflowId, $name, ['EVENT_ID' => $eventId] + $event, $errors);
	}

	private static function checkAnswer(Result $called): Result
	{
		if (!$called->isSuccess())
		{
			$code = $called->getErrors()[0]->getCode();
			$reason = self::CALL_ERROR_MESSAGES[$code] ?? null;

			return (new Result())->addError(new Error(
				self::getMessage($reason ?? 'ERROR_REQUEST_FAILED'),
				$reason === null ? 'REQUEST_FAILED' : $code,
			));
		}

		$status = $called->getData()['status'];
		if ($status < 200 || $status > 299)
		{
			$errorCode = $called->getData()['errorCode'] ?? null;
			$message = $errorCode === null
				? self::getMessage('ERROR_HTTP_STATUS', ['#STATUS#' => $status])
				: self::getMessage('ERROR_HTTP_STATUS_CODE', ['#STATUS#' => $status, '#CODE#' => $errorCode])
			;

			return (new Result())->addError(new Error($message, 'HTTP_STATUS'));
		}

		return $called;
	}

	private static function getProxyRetryTime(Result $called, bool $idempotent): ?int
	{
		if (!$called->isSuccess())
		{
			return null;
		}

		$data = $called->getData();
		$errorCode = $data['errorCode'] ?? null;
		$isRetried = match ($data['status'])
		{
			429 => $errorCode === 'APP_API_RATE_LIMITED',
			409 => $errorCode === 'APP_API_OUTSIDE_SCHEDULE',
			503 => $idempotent && $errorCode === 'APP_API_UNAVAILABLE',
			default => false,
		};
		if (!$isRetried || (string)($data['proxyError'] ?? '') === '')
		{
			return null;
		}

		$retryAfter = (string)($data['retryAfter'] ?? '');
		if (preg_match('/^\d{1,10}$/', $retryAfter))
		{
			return time() + (int)$retryAfter;
		}

		$date = DateTimeImmutable::createFromFormat('!' . DATE_RFC7231, $retryAfter, new DateTimeZone('UTC'));

		return $date === false ? null : $date->getTimestamp();
	}

	private static function describeRequestError(Error $error, array $inputSchema): string
	{
		$reason = self::CALL_ERROR_MESSAGES[$error->getCode()] ?? null;
		if ($reason !== null)
		{
			return self::getMessage($reason);
		}

		preg_match('/"([^"]+)"/', $error->getMessage(), $matches);
		$name = $matches[1] ?? '';

		return self::getMessage('ERROR_' . $error->getCode(), [
			'#FIELD#' => self::getFieldTitle($inputSchema['properties'][$name] ?? null, $name),
		]);
	}

	private static function saveToken(int $userId, int $appId, string $token): array
	{
		if (!(new CatalogProvider())->isAppAccessible($appId, $userId, requiresExternalApi: true))
		{
			return self::makeAjaxError('APP_UNAVAILABLE');
		}

		$saved = (new SaveCatalogItemExternalTokenCommand($userId, $appId, $token))->run();
		if (!$saved->isSuccess())
		{
			return self::makeAjaxErrorOf($saved);
		}

		$info = (new AppApiKeyProvider())->getInfo($saved->getData()['apiKeyId']);
		if (!$info)
		{
			return self::makeAjaxError('TOKEN_NOT_FOUND');
		}

		$formService = ServiceLocator::getInstance()->get(OpenApiFormService::class);
		$methods = array_map(
			static fn(array $method): array => $method + [
				'inputFields' => $formService->buildInputFields($method['parameters']),
				'responseFields' => self::getResponsePaths($method['response']),
			],
			$saved->getData()['methods'],
		);

		return self::describeToken($info) + ['methods' => $methods];
	}

	private static function getTokenInfo(int $userId, int $apiKeyId): array
	{
		$info = (new AppApiKeyProvider())->getInfo($apiKeyId);
		if (!$info || $info->userId !== $userId)
		{
			return self::makeAjaxError('TOKEN_NOT_FOUND');
		}

		if (!(new CatalogProvider())->isAppAccessible($info->catalogItemId, $userId, requiresExternalApi: true))
		{
			return self::makeAjaxError('APP_UNAVAILABLE');
		}

		return self::describeToken($info);
	}

	private static function describeToken(AppApiKeyInfo $info): array
	{
		return [
			'apiKeyId' => $info->id,
			'lastChars' => $info->lastChars,
			'savedBy' => $info->savedByName,
			'savedAt' => $info->savedAt->toString(),
		];
	}

	private static function makeAjaxErrorOf(Result $result): array
	{
		return self::makeAjaxError(
			self::getAjaxErrorMessages()[$result->getErrors()[0]->getCode()] ?? 'OPENAPI_REQUEST_FAILED',
		);
	}

	private static function getAjaxErrorMessages(): array
	{
		return [
			SaveCatalogItemExternalTokenCommand::ERROR_EMPTY_TOKEN => 'TOKEN_EMPTY',
			SaveCatalogItemExternalTokenCommand::ERROR_ENCRYPTION_UNAVAILABLE => 'ENCRYPTION_UNAVAILABLE',
			SaveCatalogItemExternalTokenCommand::ERROR_APP_UNAVAILABLE => 'APP_UNAVAILABLE',
			'INSECURE_BASE_URL' => 'INSECURE_ADDRESS',
			'FOREIGN_HOST' => 'INSECURE_ADDRESS',
			'APP_NOT_CALLABLE' => 'APP_NOT_CALLABLE',
			'REQUEST_FAILED' => 'OPENAPI_REQUEST_FAILED',
			'OPENAPI_UNAVAILABLE' => 'OPENAPI_UNAVAILABLE',
			'OPENAPI_INVALID' => 'OPENAPI_INVALID',
		];
	}

	private static function makeAjaxError(string $messageSuffix): array
	{
		return ['error' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_AJAX_ERROR_' . $messageSuffix)];
	}

	private static function makeCustomField(string $property, string $messageSuffix, bool $isRequired): array
	{
		return [
			'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_PROPERTY_' . $messageSuffix),
			'FieldName' => $property,
			'Type' => FieldType::CUSTOM,
			'CustomType' => $property,
			'Required' => $isRequired,
			'AllowSelection' => false,
		];
	}

	private static function getJsMessages(): array
	{
		$messages = [];
		foreach (self::JS_MESSAGES as $code)
		{
			$key = 'VIBECODECONNECTOR_APP_API_ACTIVITY_JS_' . $code;
			$messages[$key] = Loc::getMessage($key);
		}

		return $messages;
	}

	private static function getInputSettings(mixed $parametersSchema, mixed $input): array
	{
		if (!is_array($parametersSchema) || !Loader::includeModule(self::MODULE_ID))
		{
			return ['inputFields' => [], 'values' => []];
		}

		$formService = ServiceLocator::getInstance()->get(OpenApiFormService::class);

		return [
			'inputFields' => $formService->buildInputFields($parametersSchema),
			'values' => $formService->prepareInputForDisplay($parametersSchema, is_array($input) ? $input : []),
		];
	}

	private static function getResponsePaths(mixed $responseSchema): array
	{
		if (!is_array($responseSchema) || !Loader::includeModule(self::MODULE_ID))
		{
			return [];
		}

		$fields = ServiceLocator::getInstance()->get(OpenApiFormService::class)
			->buildSchemaFields($responseSchema)
		;

		return array_map('strval', array_keys($fields));
	}

	private static function extractInput(
		array $documentType,
		mixed $parametersSchema,
		array $currentValues,
		array &$errors,
	): array
	{
		if (!is_array($parametersSchema))
		{
			return [];
		}

		$documentService = CBPRuntime::getRuntime()->getDocumentService();
		$input = [];
		$fields = ServiceLocator::getInstance()->get(OpenApiFormService::class)
			->buildInputFields($parametersSchema)
		;
		foreach ($fields as $field)
		{
			$fieldErrors = [];
			$input[$field['name']] = $documentService
				->getFieldTypeObject($documentType, $field['property'])
				->extractValue(['Field' => $field['property']['FieldName']], $currentValues, $fieldErrors)
			;
			foreach ($fieldErrors as $error)
			{
				$message = $field['property']['Name'] . ': ' . ($error['message'] ?? '');
				$errors[] = ['parameter' => self::PARAM_INPUT, 'message' => $message] + $error;
			}
		}

		return $input;
	}

	private static function getAppSelectorSettings(): array
	{
		if (!Loader::includeModule(self::MODULE_ID))
		{
			return [];
		}

		return (new CatalogProvider())->getAppSelectorSettings(requiresExternalApi: true);
	}

	private static function isOwnToken(int $apiKeyId, ?Result $resolved): bool
	{
		return $resolved !== null && $resolved->isSuccess() && $resolved->getData()['apiKeyId'] === $apiKeyId;
	}

	private static function hasTokenOwner(array $properties, Result $resolved): bool
	{
		return (int)($properties[self::PARAM_API_KEY_OWNER_ID] ?? 0) === $resolved->getData()['ownerId'];
	}

	private static function resolveTokenForSave(int $userId, int $appId, ?int $apiKeyId): ?Result
	{
		if ($appId <= 0 || !Loader::includeModule(self::MODULE_ID))
		{
			return null;
		}

		return (new AppApiKeyProvider())->resolveForSave($userId, $appId, $apiKeyId);
	}

	private static function getFieldTitle(mixed $fieldSchema, string $name): string
	{
		$title = is_array($fieldSchema) ? ($fieldSchema['title'] ?? null) : null;

		return is_string($title) ? $title : $name;
	}

	private static function getMessage(string $messageSuffix, ?array $replace = null): string
	{
		return (string)Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_' . $messageSuffix, $replace);
	}

	private static function encodeJson(array|\stdClass $value): string
	{
		return Json::encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
	}

	private static function makeError(string $parameter, string $code, string $messageSuffix): array
	{
		return [
			'code' => $code,
			'parameter' => $parameter,
			'message' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_ERROR_' . $messageSuffix),
		];
	}
}
