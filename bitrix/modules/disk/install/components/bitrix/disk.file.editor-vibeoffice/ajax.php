<?php

use Bitrix\Disk;
use Bitrix\Disk\Document\DocumentEditorUser;
use Bitrix\Disk\Document\Online\UserInfoToken;
use Bitrix\Disk\Document\OnlyOffice\Editor\ConfigBuilder;
use Bitrix\Disk\Document\OnlyOffice\Filters\DocumentSessionCheck;
use Bitrix\Disk\Document\Vibeoffice\CurrentUserAvatarProvider;
use Bitrix\Disk\Document\Vibeoffice\DocumentSessionManager;
use Bitrix\Disk\Document\Vibeoffice\PullInitializationSuppressor;
use Bitrix\Disk\Document\Vibeoffice\Logging\DiagnosticContext;
use Bitrix\Disk\Document\Vibeoffice\SavedContentSynchronizer;
use Bitrix\Disk\Document\Vibeoffice\VibeofficeHandler;
use Bitrix\Disk\Document\Vibeoffice as Vibeoffice;
use Bitrix\Disk\ExternalLink;
use Bitrix\Disk\Folder;
use Bitrix\Disk\Internal\Service\ExternalLink\ExternalLinkOpenPolicy;
use Bitrix\Disk\Internal\Service\ExternalLink\ExternalLinkPasswordService;
use Bitrix\Disk\Internal\Service\UnifiedLink\UnifiedLinkAccessService;
use Bitrix\Disk\Internals\ObjectPathTable;
use Bitrix\Disk\Public\Provider\ExternalLinkProvider;
use Bitrix\Disk\User;
use Bitrix\Main\HttpResponse;
use Bitrix\Main\Engine;
use Bitrix\Main\Error;
use Bitrix\Main\Engine\Action;
use Bitrix\Main\Engine\ActionFilter;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;
use Bitrix\Main\Result;
use Bitrix\Main\Web\Uri;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

Loader::requireModule('disk');

/**
 * Component AJAX controller for the vibeoffice editor shell.
 *
 * Parallel to {@see DiskFileEditorOnlyOfficeController}: the backend
 * {@see \Bitrix\Disk\Controller\Vibeoffice} redirects into the editor shell through
 * `getSliderContent`/`showNotFound` here (carrying only the DocumentSession id/hash),
 * and this controller renders the `bitrix:disk.file.editor-vibeoffice` component inside
 * the ui.sidepanel wrapper. The DocumentSession rights re-check reuses the generic
 * {@see DocumentSessionCheck} filter (it is session-based, not OnlyOffice-config-based).
 */
class DiskFileEditorVibeofficeController extends Engine\Controller
{
	private const SYNC_FILE_MISSING_CODE = 'vibeoffice_sync_file_missing';
	private const SAVE_RECOVERY_SESSION = 'saveRecoverySessionId';
	private const RETIRED_ORIGINAL_SESSION = 'retiredOriginalSessionId';

	private ?\stdClass $openObservationScope = null;
	private bool $ownsEngineOpenObservationScope = false;

	protected function processBeforeAction(Action $action): bool
	{
		if ($action->getName() === 'getSliderContent')
		{
			$this->openObservationScope = Disk\Controller\Vibeoffice::createOpenObservationScope('engine');
			$this->ownsEngineOpenObservationScope = true;
			$userId = (int)($this->getCurrentUser()?->getId() ?? 0);
			$this->openObservationScope->userId = $userId > 0 ? $userId : null;
		}
		if (!VibeofficeHandler::isEnabled())
		{
			Disk\Controller\Vibeoffice::markOpenObservationFailure(
				$this->openObservationScope,
				'handler_not_configured',
			);
			$this->addError(new Error('Vibeoffice handler is not configured.'));

			return false;
		}

		if ($action->getName() === 'getSliderContent')
		{
			$this->observeVerifiedSliderMode($action);
		}

		return parent::processBeforeAction($action);
	}

	private function observeVerifiedSliderMode(Action $action): void
	{
		$arguments = $action->getArguments();
		try
		{
			$userId = (int)($this->getCurrentUser()?->getId() ?? 0);
			foreach ($arguments as $argument)
			{
				if (!$argument instanceof Disk\Document\Models\DocumentSession
					|| $userId <= 0 || !$argument->belongsToUser($userId)
					|| $argument->getExternalHash() !== $this->getRequest()->get('documentSessionHash'))
				{
					continue;
				}
				$token = $this->getRequest()->get('openingContext');
				$opening = Vibeoffice\RestartTarget::restore(is_string($token) ? $token : '', $userId, $argument);
				$mode = $opening['requestedMode'] ?? null;
				$this->openObservationScope->documentSession = $argument;
				$this->openObservationScope->requestedMode = in_array($mode, ['view', 'edit'], true)
					? $mode : Vibeoffice\Logging\DiagnosticContext::sessionMode($argument);
			}
		}
		catch (\Throwable)
		{
			// Observation must not change the session filter's result.
		}
	}

	protected function processAfterAction(Action $action, $result)
	{
		$result = parent::processAfterAction($action, $result);
		$scope = $this->openObservationScope;
		if ($scope !== null && $scope->result === null)
		{
			Disk\Controller\Vibeoffice::markOpenObservationFailure($scope, 'open_prefilter_refused');
		}

		return $result;
	}

	protected function runProcessingThrowable(\Throwable $throwable)
	{
		Disk\Controller\Vibeoffice::markOpenObservationFailure(
			$this->openObservationScope,
			'open_exception',
			true,
		);
		parent::runProcessingThrowable($throwable);
	}

	public function finalizeResponse(\Bitrix\Main\Response $response)
	{
		if ($this->ownsEngineOpenObservationScope && $this->openObservationScope !== null)
		{
			$scope = $this->openObservationScope;
			if ($scope->result !== 'error' && ($response->getStatus() >= 400 || $this->getErrors()))
			{
				Disk\Controller\Vibeoffice::markOpenObservationFailure(
					$scope,
					$scope->code ?? 'open_prefilter_refused',
				);
			}
			Disk\Controller\Vibeoffice::finishOpenObservationScope($scope);
			$this->openObservationScope = null;
			$this->ownsEngineOpenObservationScope = false;
		}
	}

	protected function shouldDecodePostData(Action $action): bool
	{
		return false;
	}

	public function configureActions()
	{
		return [
			'getCurrentUserAvatar' => [
				'+prefilters' => [
					new ActionFilter\HttpMethod([ActionFilter\HttpMethod::METHOD_POST]),
					new ActionFilter\ContentType([ActionFilter\ContentType::JSON]),
					new ActionFilter\CloseSession(),
				],
			],
			'showNotFound' => [
				'-prefilters' => [
					ActionFilter\Csrf::class,
				],
			],
			'getSliderContent' => [
				'+prefilters' => [
					(new DocumentSessionCheck())
						->enableHashCheck(function(){
							return Bitrix\Main\Context::getCurrent()->getRequest()->get('documentSessionHash');
						})
						->enableOwnerCheck()
						->enableStrictCheckRight()
					,
				],
				'-prefilters' => [
					ActionFilter\Csrf::class,
				],
			],
			// Resolve the display name of the author of a concurrent change for the live
			// "document was modified" view toast. Token-gated exactly like the OnlyOffice
			// shell ({@see DiskFileEditorOnlyOfficeController::configureActions} 'getUserInfo').
			'getUserInfo' => [
				'+prefilters' => [
					new Bitrix\Main\Engine\ActionFilter\CloseSession(),
					new ActionFilter\ContentType([ActionFilter\ContentType::JSON]),
					(new DocumentSessionCheck())
						->enableOwnerCheck()
						->enableHashCheck(function(){
							return (new Engine\JsonPayload())->getData()['documentSessionHash'];
						})
					,
				],
				'-prefilters' => [
					ActionFilter\Authentication::class,
				],
			],
			'getViewContentVersion' => [
				'+prefilters' => [
					new ActionFilter\HttpMethod([ActionFilter\HttpMethod::METHOD_POST]),
					new ActionFilter\CloseSession(),
					new ActionFilter\ContentType([ActionFilter\ContentType::JSON]),
					(new DocumentSessionCheck())
						->enableOwnerCheck()
						->enableHashCheck(static function(){
							return (new Engine\JsonPayload())->getData()['documentSessionHash'] ?? null;
						})
						,
				],
				'-prefilters' => [
					ActionFilter\Authentication::class,
				],
			],
			'getHelpdeskConfig' => [
				'+prefilters' => [
					new ActionFilter\HttpMethod([ActionFilter\HttpMethod::METHOD_POST]),
					new ActionFilter\CloseSession(),
					new ActionFilter\ContentType([ActionFilter\ContentType::JSON]),
					(new DocumentSessionCheck())
						->enableOwnerCheck()
						->enableHashCheck(static function(){
							return (new Engine\JsonPayload())->getData()['documentSessionHash'] ?? null;
						})
						,
				],
				'-prefilters' => [
					ActionFilter\Authentication::class,
				],
			],
			// keep-alive ping from the helper wrapper (install/js/disk/editor-vibeoffice/src/vibeoffice.js
			// #trackWork): refreshes the document session so it is not garbage-collected while the
			// user keeps editing. Mirrors {@see DiskFileEditorOnlyOfficeController::configureActions}.
			'markAsStillWorkingSession' => [
				'+prefilters' => [
					new Bitrix\Main\Engine\ActionFilter\CloseSession(),
					new ActionFilter\ContentType([ActionFilter\ContentType::JSON]),
					(new DocumentSessionCheck())
						->enableOwnerCheck()
						->enableHashCheck(function(){
							return (new Engine\JsonPayload())->getData()['documentSessionHash'];
						})
					,
				],
			],
		];
	}

	// Keep the model argument: DocumentSessionCheck inspects bound models, not scalar ids.
	public function getViewContentVersionAction(
		Disk\Document\Models\DocumentSession $documentSession,
		string $documentSessionHash,
	): ?array
	{
		$file = Disk\File::loadById((int)$documentSession->getObjectId());
		if (!$file || $documentSession->getService() !== Disk\Document\Models\DocumentService::Vibeoffice)
		{
			$this->addError(new Error('The document is unavailable.', 'vibeoffice_view_version_unavailable'));

			return null;
		}
		$version = $documentSession->isVersion() ? $documentSession->getVersion() : null;
		if (($documentSession->isVersion() && (!$version || (int)$version->getObjectId() !== (int)$file->getId()))
			|| !$this->canReadViewContentVersion($documentSession, $file, $version))
		{
			$this->addError(new Error('The document is unavailable.', 'vibeoffice_view_version_unavailable'));

			return null;
		}
		$contentVersion = $version
			? (int)$version->getGlobalContentVersion()
			: (int)$file->getGlobalContentVersion();
		$snapshot = $documentSession->getContentVersionSnapshot();

		return [
			'globalContentVersion' => $contentVersion,
			'isNewerThanSnapshot' => $snapshot !== null
				&& $documentSession->isView()
				&& !$documentSession->isVersion()
				&& $contentVersion > $snapshot,
		];
	}

	private function canReadViewContentVersion(
		Disk\Document\Models\DocumentSession $session,
		Disk\File $file,
		?Disk\Version $version,
	): bool
	{
		if ($file->isDeleted())
		{
			return false;
		}

		$context = $session->getContext();
		if ($context?->getExternalLinkId() !== null)
		{
			$link = $context->getExternalLink();
			$source = $link?->getObject();
			if (!$link || !$source || $source->isDeleted() || $link->isExpired()
				|| ($link->getDeathTime() !== null && $link->getDeathTime()->getTimestamp() <= time())
				|| ($link->isSpecificVersion() && (int)$link->getVersionId() !== (int)$session->getVersionId())
				|| !ServiceLocator::getInstance()->get(ExternalLinkOpenPolicy::class)->canOpenByPortalPolicy($link)
				|| ($link->hasPassword()
					&& !ServiceLocator::getInstance()->get(ExternalLinkPasswordService::class)->isConfirmed($link)))
			{
				return false;
			}

			$fileId = (int)$file->getRealObjectId();
			$sourceId = (int)$source->getRealObjectId();
			return $fileId === $sourceId || ($source instanceof Folder && (bool)ObjectPathTable::query()
				->setSelect(['ID'])
				->where('OBJECT_ID', $fileId)
				->where('PARENT_ID', $sourceId)
				->setLimit(1)
				->fetch());
		}

		$currentUser = $this->getCurrentUser();
		if (!$currentUser || (int)$currentUser->getId() <= 0)
		{
			return false;
		}
		if ($session->canUserRead($currentUser))
		{
			return true;
		}

		$attached = $context?->getAttachedObject();
		if ($attached)
		{
			$attachedFile = $attached->getFile();
			if (!$attachedFile || (int)$attachedFile->getRealObjectId() !== (int)$file->getRealObjectId()
				|| ($attached->isSpecificVersion()
					? !$version || (int)$attached->getVersionId() !== (int)$version->getId()
					: $version !== null))
			{
				return false;
			}
		}

		$accessService = ServiceLocator::getInstance()->get(UnifiedLinkAccessService::class);
		$userId = (int)$currentUser->getId();
		if ($accessService->checkUnifiedLinkSource($file, $userId)->canRead()
			&& $accessService->check($file, $attached, userId: $userId, version: $version)->canRead())
		{
			return true;
		}

		$locator = ServiceLocator::getInstance();
		$policy = $locator->get(ExternalLinkOpenPolicy::class);
		$link = $locator->get(ExternalLinkProvider::class)->getForUnifiedLinkAccessCheck(
			$file->getId(), shouldCache: false,
		);
		$source = $link?->getObject();
		// Employee openings keep an internal session even when a public link supplies their access.
		if ($link && $source && !$source->isDeleted() && $policy->canOpenByPortalPolicy($link)
			&& $accessService->check(
				$file, $attached, userId: $userId, externalLink: $link, version: $version,
			)->canRead())
		{
			return true;
		}

		$user = User::loadById($userId);
		if (!$user || ($user->isExtranetUser() && !$user->isCollaber()))
		{
			return false;
		}
		$parentIds = array_column(ObjectPathTable::query()
			->setSelect(['PARENT_ID'])
			->where('OBJECT_ID', (int)$file->getId())
			->whereColumn('OBJECT_ID', '!=', 'PARENT_ID')
			->fetchAll(), 'PARENT_ID');
		if ($parentIds === [])
		{
			return false;
		}
		foreach (ExternalLink::getModelList(['filter' => [
			'@OBJECT_ID' => $parentIds,
			'=TYPE' => ExternalLink::TYPE_MANUAL,
			'=IS_EXPIRED' => false,
		]]) as $parentLink)
		{
			$source = $parentLink->getObject();
			if ($source instanceof Folder && !$source->isDeleted()
				&& in_array($parentLink->getAccessRight(), [
					ExternalLink::ACCESS_RIGHT_VIEW, ExternalLink::ACCESS_RIGHT_EDIT,
				], true)
				&& $policy->canOpenByPortalPolicy($parentLink))
			{
				return $accessService->check($file, $attached, userId: $userId, version: $version)->canRead();
			}
		}

		return false;
	}

	public function getHelpdeskConfigAction(
		Disk\Document\Models\DocumentSession $documentSession,
		string $documentSessionHash,
	): ?array
	{
		if ($documentSession->getService() !== Disk\Document\Models\DocumentService::Vibeoffice
			|| !Loader::includeModule('ui'))
		{
			$this->addError(new Error('Helpdesk is unavailable.', 'vibeoffice_helpdesk_unavailable'));

			return null;
		}

		$helpUrl = \Bitrix\UI\InfoHelper::getUrl('/widget2/', byLang: true);

		return [
			'frameOpenUrl' => (new \Bitrix\Main\Web\Uri($helpUrl))->addParams(['action' => 'open'])->getUri(),
			'langId' => LANGUAGE_ID,
			'isNewHelpdesk' => \Bitrix\Main\Config\Option::get('intranet', 'isNewHelpdesk', 'N') === 'Y' ? 'Y' : 'N',
		];
	}

	public function getCurrentUserAvatarAction(): array
	{
		$userId = (int)$this->getCurrentUser()->getId();

		return [
			'id' => (string)$userId,
			'image' => $this->isCurrentUserDocumentEditor()
				? null
				: (new CurrentUserAvatarProvider())->getImage($userId),
		];
	}

	public function markAsStillWorkingSessionAction(Disk\Document\Models\DocumentSession $documentSession): ?array
	{
		if ($documentSession->isView())
		{
			$this->addError(new Error("Could not update info by view session: {$documentSession->getId()}."));

			return null;
		}

		$documentInfo = $documentSession->getInfo();
		if (!$documentInfo)
		{
			$this->addError(new Error("Could not get info by session: {$documentSession->getId()}."));

			return null;
		}

		$documentInfo->actualizeUpdateTime();

		return [
			'documentInfo' => [
				'updateTime' => $documentInfo->getUpdateTime(),
			],
		];
	}


	public function getUserInfoAction(int $userId, string $infoToken, Disk\Document\Models\DocumentSession $documentSession): ?array
	{
		// This action runs with Authentication removed (anonymously reachable), and the object
		// may have been deleted, so getObject() can return null — guard before dereferencing it
		// to answer with a clean error instead of a fatal (M5).
		$object = $documentSession->getObject();
		if (!$object)
		{
			$this->addError(new Error("Could not find the object for the document session."));

			return null;
		}

		$validToken = UserInfoToken::checkTimeLimitedToken($infoToken, $userId, $object->getRealObjectId());
		if (!$validToken)
		{
			$this->addError(new Error("Invalid infoToken to get information about user {$userId}."));

			return null;
		}

		$userModel = User::getById($userId);
		if (!$userModel)
		{
			$this->addError(new Error("Could find user by id: {$userId}."));

			return null;
		}

		return [
			'user' => [
				'id' => $userId,
				'name' => $userModel->getFormattedName(),
				'avatar' => $userModel->getAvatarSrc(),
			],
		];
	}

	/**
	 * A terminal refusal can delete the row named by the shell address. A successful capacity VIEW
	 * has a server-owned continuation; other vanished sessions keep the existing generic error.
	 */
	public function getSliderContentAction(
		?Disk\Document\Models\DocumentSession $documentSession,
		int $editorMode = ConfigBuilder::VISUAL_MODE_USUAL,
		?string $restrictionOutcome = null,
		string $openingContext = '',
	): HttpResponse
	{
		$ownsScope = $this->openObservationScope === null;
		if ($ownsScope)
		{
			$this->openObservationScope = Disk\Controller\Vibeoffice::createOpenObservationScope('direct');
		}
		$scope = $this->openObservationScope;
		$scope->documentSession = $documentSession;
		$scope->requestedMode ??= $documentSession !== null
			? Vibeoffice\Logging\DiagnosticContext::sessionMode($documentSession) : null;
		$userId = (int)($this->getCurrentUser()?->getId() ?? 0);
		$scope->userId ??= $userId > 0 ? $userId : null;
		try
		{
			$continuation = Disk\Document\Vibeoffice\RestartTarget::restoreCapacityView(
				(int)$this->getRequest()->get('documentSessionId'),
				(string)$this->getRequest()->get('documentSessionHash'),
				$openingContext,
				(int)$this->getCurrentUser()?->getId(),
			);
			if ($continuation !== [])
			{
				$documentSession = $continuation['session'];
				$scope->documentSession = $documentSession;
				$requestedMode = $continuation['opening']['requestedMode'] ?? null;
				$scope->requestedMode = in_array($requestedMode, ['view', 'edit'], true)
					? $requestedMode : match ($continuation['source']['type'] ?? null)
					{
						Disk\Document\Models\DocumentSession::TYPE_EDIT => 'edit',
						Disk\Document\Models\DocumentSession::TYPE_VIEW => 'view',
						default => null,
					};
				if (!$documentSession->canUserRead($this->getCurrentUser()))
				{
					Disk\Controller\Vibeoffice::markOpenObservationFailure($scope, 'open_access_revoked');

					return $this->renderUnavailableSession('open_access_revoked', $scope);
				}
			}
			$scope->documentSession = $documentSession;
			if (!$documentSession)
			{
				Disk\Controller\Vibeoffice::markOpenObservationFailure($scope, 'open_session_missing');

				return $this->renderUnavailableSession('open_session_missing', $scope);
			}

			$budgetQuery = Disk\Document\Vibeoffice\OpeningBudgetToken::QUERY_PARAMETER;
			$budgetToken = $this->getRequest()->getQuery($budgetQuery);
			$budgetScope = Vibeoffice\OpeningBudgetToken::shellScope(
				(int)$this->getRequest()->get('documentSessionId'), $userId,
			);
			$freshOpeningBudget = null;
			if ($budgetToken === null)
			{
				$milliseconds = ServiceLocator::getInstance()->get('disk.vibeofficeConfiguration')->getOpeningBudgetMs();
				if ($milliseconds > 0)
				{
					$freshOpeningBudget = new Disk\Document\Vibeoffice\OpeningBudget($milliseconds);
				}
			}

			$trustedOpening = Disk\Document\Vibeoffice\RestartTarget::restore(
				$openingContext,
				$userId,
				$documentSession,
			);
			$trustedOpening = $continuation['opening'] ?? $trustedOpening;
			$requestedMode = $trustedOpening['requestedMode'] ?? null;
			if (in_array($requestedMode, ['view', 'edit'], true))
			{
				$scope->requestedMode = $requestedMode;
			}
			$scope->requestedMode ??= Vibeoffice\Logging\DiagnosticContext::sessionMode($documentSession);
			$budgetTokens = new Vibeoffice\OpeningBudgetToken();
			$openingOperation = $budgetTokens->operationForRequest($budgetToken, $budgetScope);
			$openingBudget = $budgetToken === null
				? $freshOpeningBudget
				: $budgetTokens->restore(is_string($budgetToken) ? $budgetToken : '', $budgetScope);
			if ($trustedOpening !== [])
			{
				$editorMode = $trustedOpening['editorMode'];
			}
			$canContinueSaveRecovery = $continuation === [] && $userId > 0
				&& ($trustedOpening['channel'] ?? null) === 'internal'
				&& ($trustedOpening['type'] ?? null) === Disk\Document\Models\DocumentSession::TYPE_EDIT
				&& $documentSession->isEdit() && !$documentSession->isVersion()
				&& (int)$documentSession->getExternalLinkId() === 0
				&& (int)$documentSession->getContext()?->getExternalLinkId() === 0
			;
			$retiredOriginalId = $trustedOpening[self::RETIRED_ORIGINAL_SESSION] ?? null;
			$readmitRetiredOriginal = $canContinueSaveRecovery && $retiredOriginalId === (int)$documentSession->getId();
			$resumeSave = ($trustedOpening[self::SAVE_RECOVERY_SESSION] ?? null) === (int)$documentSession->getId();
			$saveRecoveryBudget = $canContinueSaveRecovery && ($readmitRetiredOriginal || $resumeSave)
				? $this->saveRecoveryBudget($openingBudget, $openingOperation)
				: null
			;
			$openingBudget = $saveRecoveryBudget ?? $openingBudget;
			$this->suppressGlobalPullInitialization();
			$refresh = $this->refreshViewSession(
				$documentSession, $saveRecoveryBudget, $openingOperation, $openingBudget, $readmitRetiredOriginal,
			);
			if (!$refresh->isSuccess())
			{
				Disk\Controller\Vibeoffice::markOpenObservationFailure($scope, 'open_refresh_failed');
				return $this->renderRefreshFailure(
					$refresh,
					$documentSession,
					$editorMode,
					$scope,
					$openingOperation,
					$budgetScope,
				);
			}
			$documentSession = $refresh->getData()['session'];
			$scope->documentSession = $documentSession;
			$restrictionOutcome = $refresh->getData()['restrictionOutcome'] ?? $restrictionOutcome;
			$retryOpeningBudget = $openingBudget;
			$openingBudget ??= $refresh->getData()['editOpeningBudget'] ?? null;
			if ($openingBudget === null && $budgetToken !== null && $documentSession->isEdit())
			{
				$openingBudget = $this->refreshBudget($openingOperation, null);
			}
			$remaining = $openingOperation->remainingMs();
			$openingBudget = $openingBudget?->limitedTo($remaining);
			$retryOpeningBudget = $retryOpeningBudget?->limitedTo($remaining);
			if ($remaining === 0)
			{
				$openingBudget ??= new Vibeoffice\OpeningBudget(0);
			}
			$automaticRetryUrl = null;
			$saveRecoveryRetryUrl = null;
			$retiredOriginalRetryUrl = null;
			$saveRecoveryExhausted = !$openingOperation->isExhausted()
				&& $saveRecoveryBudget !== null && $saveRecoveryBudget->remainingMs() === 0;
			$saveRecoveryAdmissionPending = ($refresh->getData()['saveRecoveryAdmissionPending'] ?? false) === true;
			if ($trustedOpening !== [] && !$openingOperation->isExhausted())
			{
				$automaticRetry = new Uri($this->getRequest()->getRequestUri());
				if (($refresh->getData()['saveRecoveryReadmitted'] ?? false) === true)
				{
					$trustedOpening[self::SAVE_RECOVERY_SESSION] = (int)$documentSession->getId();
					$budgetScope = Vibeoffice\OpeningBudgetToken::shellScope((int)$documentSession->getId(), $userId);
					$openingContext = Vibeoffice\RestartTarget::sign($trustedOpening, $userId);
					$automaticRetry->addParams([
						'documentSessionId' => $documentSession->getId(),
						'documentSessionHash' => $documentSession->getExternalHash(),
						'openingContext' => $openingContext,
					]);
				}
				$automaticRetryUrl = $automaticRetry->addParams([
					$budgetQuery => $budgetTokens->issue($retryOpeningBudget, $budgetScope, $openingOperation),
				])->getUri();
				if ($canContinueSaveRecovery && !$saveRecoveryExhausted)
				{
					$saveRecoveryOpening = $trustedOpening;
					$saveRecoveryOpening[self::SAVE_RECOVERY_SESSION] = (int)$documentSession->getId();
					$saveRecoveryRetryUrl = $automaticRetry->addParams([
						'openingContext' => Vibeoffice\RestartTarget::sign($saveRecoveryOpening, $userId),
					])->getUri();
					if ($retiredOriginalId === null && empty($trustedOpening['attachedObjectId']))
					{
						$originalOpening = $trustedOpening;
						$originalOpening[self::RETIRED_ORIGINAL_SESSION] = (int)$documentSession->getId();
						$retiredOriginalRetryUrl = $automaticRetry->addParams([
							'openingContext' => Vibeoffice\RestartTarget::sign($originalOpening, $userId),
						])->getUri();
					}
				}
			}

			$content = $GLOBALS['APPLICATION']->includeComponent(
				'bitrix:ui.sidepanel.wrapper',
				'',
				[
					'RETURN_CONTENT' => true,
					'POPUP_COMPONENT_NAME' => 'bitrix:disk.file.editor-vibeoffice',
					'POPUP_COMPONENT_TEMPLATE_NAME' => '',
					'POPUP_COMPONENT_PARAMS' => [
						'DOCUMENT_SESSION' => $documentSession,
						'OPEN_OBSERVATION_SCOPE' => $scope,
						'EDITOR_MODE' => $editorMode,
						'TRUSTED_OPENING' => $trustedOpening,
						'OPENING_CONTEXT' => $openingContext,
						'CAPACITY_FALLBACK' => $continuation !== [],
						'CAPACITY_SOURCE' => $continuation['source'] ?? null,
						'OPENING_BUDGET' => $openingBudget,
						'OPENING_OPERATION' => $openingOperation,
						'OPEN_AUTOMATIC_RETRY_URL' => $automaticRetryUrl,
						'OPEN_SAVE_RECOVERY_RETRY_URL' => $saveRecoveryRetryUrl,
						'OPEN_RETIRED_ORIGINAL_RETRY_URL' => $retiredOriginalRetryUrl,
						'ORIGINAL_RECOVERY_RETRY' => $retiredOriginalId !== null,
						'OPEN_SAVE_RECOVERY_RETRY_EXHAUSTED' => $saveRecoveryExhausted,
						'OPEN_SAVE_RECOVERY_ADMISSION_PENDING' => $saveRecoveryAdmissionPending,
						'RESTRICTION_OUTCOME' => $restrictionOutcome,
						'UNIFIED_LINK_MODE' => Disk\Document\Vibeoffice\SessionRegistry::requiredOwnEditAuthorization($documentSession) === 'internal-unified',
					],
					'PLAIN_VIEW' => true,
					'IFRAME_MODE' => true,
					'PREVENT_LOADING_WITHOUT_IFRAME' => false,
					'USE_PADDING' => false,
				],
			);

			$response = new HttpResponse();
			$response->addHeader('Cache-Control', 'no-store');
			$response->setContent($content);
			return $response;
		}
		catch (\Throwable $exception)
		{
			Disk\Controller\Vibeoffice::markOpenObservationFailure($scope, 'open_exception', true);
			throw $exception;
		}
		finally
		{
			if ($ownsScope)
			{
				Disk\Controller\Vibeoffice::finishOpenObservationScope($scope);
				$this->openObservationScope = null;
			}
		}
	}

	/**
	 * A view opened from an existing Disk item can enter this action directly with the old
	 * view-session id, bypassing DocumentService::viewDocumentAction(). Refresh the host content
	 * first and rotate the session before the component opens the platform document key.
	 */
	private function refreshViewSession(
		Disk\Document\Models\DocumentSession $documentSession,
		?Vibeoffice\OpeningBudget $saveRecoveryBudget = null,
		?Vibeoffice\OpeningOperation $operation = null,
		?Vibeoffice\OpeningBudget $openingBudget = null,
		bool $readmitRetiredOriginal = false,
	): Result
	{
		$result = new Result();
		$userId = (int)$this->getCurrentUser()?->getId();
		$freshSession = Disk\Document\Models\DocumentSession::loadById((int)$documentSession->getId());
		if (
			!$freshSession
			|| $freshSession->getService() !== Disk\Document\Models\DocumentService::Vibeoffice
			|| $freshSession->getExternalHash() !== $documentSession->getExternalHash()
			|| $freshSession->getObjectId() !== $documentSession->getObjectId()
			|| $freshSession->getUserId() !== $documentSession->getUserId()
			|| !$this->isSessionOwner($freshSession, $userId)
			|| $freshSession->getType() !== $documentSession->getType()
			|| $freshSession->getVersionId() !== $documentSession->getVersionId()
		)
		{
			return $result->addError(new Error('The document session is unavailable.', 'vibeoffice_view_refresh_failed'));
		}
		$documentSession = $freshSession;
		$sessionUserId = $userId > 0 ? $userId : $documentSession->getUserId();
		$file = Disk\File::loadById((int)$documentSession->getObjectId());
		if (!$file)
		{
			return $result->addError(new Error('The document is unavailable.', 'vibeoffice_view_refresh_failed'));
		}
		$needsReadmission = $documentSession->isEdit() && $documentSession->isNonActive();
		if ($operation?->isExhausted() && !$needsReadmission)
		{
			$access = $this->verifyExpiredRefreshAccess($documentSession, $file, $sessionUserId);
			if (!$access->isSuccess())
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}
			$shortLinkOpening = $access->getData()['shortLinkOpening'] ?? null;
			if ($shortLinkOpening !== null)
			{
				$result->setData(['shortLinkOpening' => $shortLinkOpening]);
			}

			return $result->addError(new Error(
				'The document opening deadline has expired.', Vibeoffice\OpenFailureScreen::OPERATION_EXPIRED,
			));
		}
		if ($saveRecoveryBudget !== null)
		{
			if (($saveRecoveryBudget->remainingMs() === 0 && !$operation?->isExhausted())
				|| (!$documentSession->isNonActive()
					&& !$this->canReadmitEditAttempt($documentSession, $userId, $readmitRetiredOriginal)))
			{
				return $result->setData(['session' => $documentSession]);
			}

			$admission = $this->reopenEditSession($documentSession, $file, $sessionUserId, $saveRecoveryBudget, $operation);
			if (!$operation?->isExhausted()
				&& $admission->getErrorCollection()->getErrorByCode(Vibeoffice\SessionRegistry::ERROR_CODE_BUSY))
			{
				return $result->setData(['session' => $documentSession, 'saveRecoveryAdmissionPending' => true]);
			}

			return $admission;
		}
		if ($needsReadmission)
		{
			return $this->reopenEditSession(
				$documentSession, $file, $sessionUserId, operation: $operation, openingBudget: $openingBudget,
			);
		}
		if (!$documentSession->isView() || $documentSession->isVersion())
		{
			return $result->setData(['session' => $documentSession]);
		}

		// An unconfirmed save behaves like a timeout: the view opens the last confirmed version.
		// Only a vanished file or session, or a failed session refresh below, refuses the view.
		try
		{
			$synchronization = $this->createSavedContentSynchronizer()->synchronize(
				$file, operation: $operation,
			);
			if (!$synchronization->isSuccess())
			{
				if ($synchronization->getErrorCollection()->getErrorByCode(self::SYNC_FILE_MISSING_CODE))
				{
					return $result->addErrors($synchronization->getErrors());
				}
				$this->logViewSynchronizationFailure($documentSession);
			}
		}
		catch (\Throwable $exception)
		{
			$this->logViewSynchronizationFailure($documentSession, $exception::class);
		}

		$freshSession = Disk\Document\Models\DocumentSession::loadById($documentSession->getId());
		$file = Disk\File::loadById((int)$documentSession->getObjectId());
		if (
			!$freshSession
			|| !$file
			|| !$this->isSessionOwner($freshSession, $userId)
			|| $freshSession->getExternalHash() !== $documentSession->getExternalHash()
			|| $freshSession->getObjectId() !== $documentSession->getObjectId()
			|| $freshSession->getUserId() !== $documentSession->getUserId()
			|| $freshSession->getService() !== $documentSession->getService()
			|| $freshSession->getType() !== $documentSession->getType()
			|| $freshSession->getVersionId() !== $documentSession->getVersionId()
		)
		{
			return $result->addError(new Error('The document session is unavailable.', 'vibeoffice_view_refresh_failed'));
		}
		$documentSession = $freshSession;

		if (!$documentSession->isOutdatedByFileContent())
		{
			return $result->setData(['session' => $documentSession]);
		}

		try
		{
			$manager = new DocumentSessionManager();
			$freshSession = $manager->cloneSessionWithCurrentContentVersion(
				$documentSession,
				$sessionUserId,
			);

			if (!$freshSession)
			{
				return $result->addError(new Error('Could not refresh the document session.', 'vibeoffice_view_refresh_failed'));
			}

			return $result->setData(['session' => $freshSession]);
		}
		catch (\Throwable)
		{
			return $result->addError(new Error('Could not refresh the document session.', 'vibeoffice_view_refresh_failed'));
		}
	}

	private function verifyExpiredRefreshAccess(
		Disk\Document\Models\DocumentSession $documentSession,
		Disk\File $file,
		int $sessionUserId,
	): Result
	{
		$result = new Result();
		if ($documentSession->isEdit())
		{
			$selection = Disk\Document\Vibeoffice\OpenRoutePolicy::selectSession($documentSession);
			$context = $documentSession->getContext();
			if ($selection === null || !$selection['editable'] || $context === null)
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}

			$manager = $this->createDocumentSessionManager();
			$manager
				->setUserId($sessionUserId)
				->setSessionType(Disk\Document\Models\DocumentSession::TYPE_EDIT)
				->setFile($file)
				->setVersion($selection['version'])
				->setAttachedObject($context->getAttachedObject())
				->setSessionContext($context)
			;
			if ($manager->requiresSharedAdmission())
			{
				$unifiedLinkService = ServiceLocator::getInstance()->get(UnifiedLinkAccessService::class);
				if (!$manager->configureFromPreviousSession($documentSession, $unifiedLinkService))
				{
					return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
				}
				$verified = $manager->verifySharedEditAccess();
				if (!$verified->isSuccess())
				{
					return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
				}

				return $result->setData(['shortLinkOpening' => $manager->getShortLinkOpening()]);
			}

			if ((int)$this->getCurrentUser()?->getId() <= 0
				|| $documentSession->checkUserModeAccess($this->getCurrentUser()) !== true)
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}

			return $result;
		}

		if ($documentSession->isView())
		{
			$version = $documentSession->isVersion() ? $documentSession->getVersion() : null;
			if ($documentSession->isVersion()
				&& (!$version || (int)$version->getObjectId() !== (int)$file->getRealObjectId()))
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}
			if (!$this->canReadViewContentVersion($documentSession, $file, $version))
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}

			return $result;
		}

		return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
	}

	private function reopenEditSession(
		Disk\Document\Models\DocumentSession $documentSession,
		Disk\File $file,
		int $userId,
		?Vibeoffice\OpeningBudget $saveRecoveryBudget = null,
		?Vibeoffice\OpeningOperation $operation = null,
		?Vibeoffice\OpeningBudget $openingBudget = null,
	): Result
	{
		$operation ??= Vibeoffice\OpeningOperation::startedAtRequest();
		$result = new Result();
		$selection = Disk\Document\Vibeoffice\OpenRoutePolicy::selectSession($documentSession);
		$context = $documentSession->getContext();
		if ($selection === null || !$selection['editable'] || $context === null)
		{
			return $result->addError(new Error('The document session is unavailable.', 'vibeoffice_view_refresh_failed'));
		}

		$manager = $this->createDocumentSessionManager();
		$manager
			->setUserId($userId)
			->setSessionType(Disk\Document\Models\DocumentSession::TYPE_EDIT)
			->setFile($file)
			->setVersion($selection['version'])
			->setAttachedObject($context->getAttachedObject())
			->setSessionContext($context)
		;
		if ($manager->requiresSharedAdmission())
		{
			$unifiedLinkService = ServiceLocator::getInstance()->get(
				Disk\Internal\Service\UnifiedLink\UnifiedLinkAccessService::class,
			);
			if (!$manager->configureFromPreviousSession($documentSession, $unifiedLinkService))
			{
				return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
			}
			$admissionBudget = $this->refreshBudget($operation, $saveRecoveryBudget ?? $openingBudget);
			$admission = $manager->admitSharedEdit($admissionBudget);
			if (!$admission->isSuccess())
			{
				return $admission->setData(
					['shortLinkOpening' => $manager->getShortLinkOpening()] + $admission->getData(),
				);
			}

			return $result->setData([
				'session' => $admission->getData()['session'],
				'restrictionOutcome' => $manager->getRestrictionOutcome(),
				'saveRecoveryReadmitted' => $saveRecoveryBudget !== null,
				'editOpeningBudget' => $openingBudget ?? $saveRecoveryBudget ?? $this->refreshBudget($operation, null),
			]);
		}
		if ($saveRecoveryBudget !== null)
		{
			return $result->addError(new Error('The editing source is unavailable.', 'vibeoffice_access_denied'));
		}
		if (!$manager->lock())
		{
			return $result->addError(new Error('Could not refresh the document session.', 'vibeoffice_view_refresh_failed'));
		}

		try
		{
			$session = $manager->findOrCreateSession(true);
			if (!$session)
			{
				return $result->addErrors($manager->getErrors());
			}

			return $result->setData([
				'session' => $session,
				'restrictionOutcome' => $manager->getRestrictionOutcome(),
			]);
		}
		catch (\Throwable)
		{
			return $result->addError(new Error('Could not refresh the document session.', 'vibeoffice_view_refresh_failed'));
		}
		finally
		{
			$manager->unlock();
		}
	}

	private function refreshBudget(
		Vibeoffice\OpeningOperation $operation,
		?Vibeoffice\OpeningBudget $budget,
	): Vibeoffice\OpeningBudget
	{
		$milliseconds = ServiceLocator::getInstance()->get('disk.vibeofficeConfiguration')->getOpenBudgetSeconds() * 1000;
		$budget ??= new Vibeoffice\OpeningBudget($milliseconds);

		return $budget->limitedTo(min($milliseconds, $operation->remainingMs()));
	}

	private function saveRecoveryBudget(
		?Vibeoffice\OpeningBudget $budget,
		?Vibeoffice\OpeningOperation $operation,
	): Vibeoffice\OpeningBudget
	{
		$remaining = $operation?->remainingMs() ?? 0;
		if ($budget === null)
		{
			$seconds = ServiceLocator::getInstance()->get('disk.vibeofficeConfiguration')->getOpenBudgetSeconds();
			return new Vibeoffice\OpeningBudget(min($seconds * 1000, $remaining));
		}

		return $budget->remainingMs() <= $remaining
			? $budget
			: new Vibeoffice\OpeningBudget($budget->toArray()['totalMs'], remainingMs: $remaining)
		;
	}

	private function canReadmitEditAttempt(
		Disk\Document\Models\DocumentSession $session,
		int $userId,
		bool $readmitRetiredOriginal,
	): bool
	{
		$pool = \Bitrix\Main\Application::getInstance()->getConnectionPool();
		$pool->useMasterOnly(true);
		try
		{
			$binding = Vibeoffice\SessionRegistry::findMatchingBinding($session);
			if ($readmitRetiredOriginal)
			{
				$key = Vibeoffice\HostDocumentKey::resolve($session);
				$state = (new Vibeoffice\DocumentStateRepository())->getByKey($key);

				return $state !== null && Vibeoffice\HostDocumentKey::matchesSharedEditScope($state, $key)
					&& (int)$state['EDIT_FENCE_STATE'] === 2 && ($binding['ACCESS_SOURCE_TYPE'] ?? null) === 'internal'
					&& (int)$binding['ACTOR_USER_ID'] === $userId;
			}
		}
		finally
		{
			$pool->useMasterOnly(false);
		}

		return ($binding['STATUS'] ?? null) === Vibeoffice\Models\PlatformSessionTable::STATUS_REFUSED
			&& ($binding['API_SESSION_ID'] === null || $binding['API_SESSION_ID'] === '')
			&& (int)$binding['ACTOR_USER_ID'] === $userId
			&& (int)$binding['ACCESS_REVOKE_STATE'] === 0
			&& in_array($binding['ACCESS_SOURCE_TYPE'], ['internal', 'attached'], true)
		;
	}

	protected function createDocumentSessionManager(): DocumentSessionManager
	{
		return new DocumentSessionManager();
	}

	protected function createSavedContentSynchronizer(): SavedContentSynchronizer
	{
		return new SavedContentSynchronizer();
	}

	private function logViewSynchronizationFailure(
		Disk\Document\Models\DocumentSession $documentSession,
		?string $exceptionClass = null,
	): void
	{
		Disk\Document\Vibeoffice\Logging\LoggerProvider::get('disk.vibeoffice.component')->warning(
			'vibeoffice component',
			[
				'operation' => 'view_sync',
				'code' => 'view_sync_failed',
				'document_session_id' => (int)$documentSession->getId(),
				'exception_class' => $exceptionClass,
			],
		);
	}

	private function isSessionOwner(Disk\Document\Models\DocumentSession $session, int $userId): bool
	{
		return $userId > 0
			? $session->belongsToUser($userId)
			: Disk\Document\Models\GuestUser::isGuestUserId($session->getUserId())
		;
	}

	public function showNotFoundAction(): HttpResponse
	{
		$traceId = DiagnosticContext::readOpenErrorTrace(
			$this->getRequest()->getQuery(DiagnosticContext::OPEN_ERROR_TRACE_PARAMETER),
			(int)($this->getCurrentUser()?->getId() ?? 0),
		);

		return $this->renderOpenFailure('not-found', ['OPEN_ERROR_TRACE_ID' => $traceId]);
	}

	private function renderRefreshFailure(
		Result $refresh,
		Disk\Document\Models\DocumentSession $session,
		int $editorMode,
		\stdClass $scope,
		Vibeoffice\OpeningOperation $operation,
		array $budgetScope,
	): HttpResponse
	{
		if ($refresh->getErrorCollection()->getErrorByCode('vibeoffice_access_denied') !== null)
		{
			return $this->renderUnavailableSession('vibeoffice_access_denied', $scope);
		}
		$shortLink = $refresh->getData()['shortLinkOpening'] ?? null;
		$navigation = $shortLink !== null
			? Vibeoffice\OpenFailureScreen::shortLinkNavigation($shortLink)
			: ['OPEN_RETRY_URL' => Vibeoffice\PullRetryMark::stripOpeningParameters(
				$this->getRequest()->getRequestUri(),
			)]
		;
		if ($shortLink !== null)
		{
			$budgetScope = Vibeoffice\OpeningBudgetToken::shortLinkScope(
				(int)$shortLink->getExternalLink()->getId(), (int)$this->getCurrentUser()?->getId(),
			) + Disk\Internal\Service\UnifiedLink\FileHandler\VibeofficeHtmlRenderableHandler::ADMISSION_SCOPE;
		}
		$navigation['OPEN_AUTOMATIC_RETRY_URL'] = (new Uri($navigation['OPEN_RETRY_URL']))->addParams([
			Vibeoffice\OpeningBudgetToken::QUERY_PARAMETER => (new Vibeoffice\OpeningBudgetToken())->issue(
				null, $budgetScope, $operation,
			),
		])->getUri();
		$navigation['OPEN_OPERATION_REMAINING_MS'] = $operation->remainingMs();
		$navigation['OPENING_OPERATION'] = $operation;
		try
		{
			$context = $session->getContextRaw() !== null ? $session->getContext() : null;
		}
		catch (\Bitrix\Main\ArgumentException)
		{
			$context = null;
		}
		$attachmentId = (int)$context?->getAttachedObjectId();
		$direct = $context !== null && !$session->getExternalLinkId() && !$context->getExternalLinkId()
			&& $attachmentId === 0 && !$session->isVersion()
		;
		$file = $direct ? $session->getFile() : null;
		if ($shortLink === null && ($scope->userId ?? 0) > 0 && ($direct || $attachmentId > 0))
		{
			$useUnifiedView = $file !== null && $file->supportsUnifiedLink() && (
				Vibeoffice\SessionRegistry::requiredOwnEditAuthorization($session) === 'internal-unified'
				|| !$session->canUserRead($this->getCurrentUser())
			);
			$navigation['OPEN_ADMISSION_VIEW_URL'] = $useUnifiedView
				? Disk\Driver::getInstance()->getUrlManager()->getUnifiedLink($file, [
					'exactMode' => true,
					'noRedirect' => true,
				])
				: (string)Engine\UrlManager::getInstance()->create(
					'disk.controller.vibeoffice.loadDocumentViewer', [
						'objectId' => $session->getObjectId(),
						'attachedObjectId' => $attachmentId ?: null,
						'versionId' => $session->getVersionId() ?: null,
						'editorMode' => $editorMode,
					],
				);
			$navigation['SAVED_VERSION_PREVIEW_FILE'] = $file !== null && !$file->isLink() ? $file : null;
		}
		$parameters = Vibeoffice\OpenFailureScreen::admissionParameters(
			$refresh, $navigation, $scope->protocolContext->getTraceId(), $operation,
		);
		$token = Vibeoffice\HistoricalEditConfirmation::tokenFromResult($refresh);
		if ($token !== null)
		{
			$parameters = Vibeoffice\HistoricalEditConfirmation::screenParameters($token, $file, $shortLink)
				+ $parameters;
		}

		return $this->renderOpenFailure($parameters['TEMPLATE'], $parameters);
	}

	private function renderUnavailableSession(string $code, \stdClass $scope): HttpResponse
	{
		$result = (new Result())->addError(new Error('The document session is unavailable.', $code));
		return $this->renderOpenFailure('cloud-error', Vibeoffice\OpenFailureScreen::admissionParameters(
			$result, traceId: $scope->protocolContext->getTraceId(),
		));
	}

	private function renderOpenFailure(string $kind, array $parameters = []): HttpResponse
	{
		$this->suppressGlobalPullInitialization();

		$content = $GLOBALS['APPLICATION']->includeComponent(
			'bitrix:ui.sidepanel.wrapper',
			'',
			[
				'RETURN_CONTENT' => true,
				'POPUP_COMPONENT_NAME' => 'bitrix:disk.file.editor-vibeoffice',
				'POPUP_COMPONENT_TEMPLATE_NAME' => '',
				'POPUP_COMPONENT_PARAMS' => [
					'TEMPLATE' => $kind,
					'OPEN_OBSERVATION_SCOPE' => $this->openObservationScope,
				] + $parameters,
				'PLAIN_VIEW' => true,
				'IFRAME_MODE' => true,
				'PREVENT_LOADING_WITHOUT_IFRAME' => false,
				'USE_PADDING' => false,
			],
		);

		$response = new HttpResponse();
		$response->addHeader('Cache-Control', 'no-store');
		$response->setContent($content);
		return $response;
	}

	protected function isCurrentUserDocumentEditor(): bool
	{
		return DocumentEditorUser::isCurrentUserDocumentEditor();
	}

	private function suppressGlobalPullInitialization(): void
	{
		PullInitializationSuppressor::suppressForDocumentEditor($this->isCurrentUserDocumentEditor());
	}
}
