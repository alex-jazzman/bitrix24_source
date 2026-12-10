<?php

use Bitrix\BIConnector\Access\Model\DashboardAccessItem;
use Bitrix\BIConnector\Integration\Superset\Integrator\Dto;
use Bitrix\BIConnector\Integration\Superset\Model\Dashboard;
use Bitrix\BIConnector\Integration\Superset\Model\SupersetDashboardTable;
use Bitrix\BIConnector\Integration\Superset\Repository\SupersetUserRepository;
use Bitrix\BIConnector\Integration\Superset\SupersetController;
use Bitrix\BIConnector\Integration\Superset\SupersetInitializer;
use Bitrix\BIConnector\Superset\Dashboard\EmbeddedFilter\NativeFilterBuilder;
use Bitrix\BIConnector\Superset\Dashboard\ExternalFilter\RlsRuleBuilder;
use Bitrix\BIConnector\Superset\Dashboard\UrlParameter;
use Bitrix\BIConnector\Internal\Entity\SupersetDashboardShare;
use Bitrix\BIConnector\Internal\Repository\SupersetDashboardShareBanRepository;
use Bitrix\BIConnector\Internal\Services\Share\GuestAccessState;
use Bitrix\BIConnector\Internal\Services\Share\GuestCredentialsService;
use Bitrix\BIConnector\Internal\Services\Share\GuestInstanceWakeupService;
use Bitrix\BIConnector\Internal\Services\Share\ShareAuthorAccessService;
use Bitrix\BIConnector\Internal\Services\Share\SharePasswordService;
use Bitrix\BIConnector\Public\Command\DashboardView\AddSupersetDashboardViewCommand;
use Bitrix\BIConnector\Public\Provider\ShareProvider;
use Bitrix\BIConnector\Superset\MarketAccessManager;
use Bitrix\Main\Application;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Engine\ActionFilter;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Error;
use Bitrix\Main\Loader;
use Bitrix\Main\Web\Json;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!Loader::includeModule('biconnector'))
{
	return;
}

class SupersetDashboardShareAjax extends \Bitrix\Main\Engine\Controller
{
	private const CREDENTIALS_LIFETIME = 300;

	private const POLL_INTERVAL_SECONDS = 10;

	private const POLL_MAX_ATTEMPTS = 12;

	private function getShareProvider(): ShareProvider
	{
		return ServiceLocator::getInstance()->get('biconnector.provider.share');
	}

	private function getPasswordService(): SharePasswordService
	{
		return ServiceLocator::getInstance()->get('biconnector.service.sharePassword');
	}

	private function getGuestCredentialsService(): GuestCredentialsService
	{
		return ServiceLocator::getInstance()->get('biconnector.service.shareGuestCredentials');
	}

	private function getInstanceWakeupService(): GuestInstanceWakeupService
	{
		return ServiceLocator::getInstance()->get('biconnector.service.shareInstanceWakeup');
	}

	private function getAuthorAccessService(): ShareAuthorAccessService
	{
		return ServiceLocator::getInstance()->get('biconnector.service.shareAuthorAccess');
	}

	private function isShareBanned(SupersetDashboardShare $share): bool
	{
		/** @var SupersetDashboardShareBanRepository $banRepository */
		$banRepository = ServiceLocator::getInstance()->get('biconnector.repository.shareBan');

		return $banRepository->isBanned($share->getDashboardId());
	}

	protected function getDefaultPreFilters(): array
	{
		return [
			new ActionFilter\HttpMethod([ActionFilter\HttpMethod::METHOD_POST]),
			new ActionFilter\Csrf(),
		];
	}

	public function checkPasswordAction(string $token, string $password = '', string $passwordHash = ''): ?array
	{
		$share = $this->getShareProvider()->getByToken($token);
		if (!$share || !$share->isValid())
		{
			return $this->refuse('Share not found or expired.', 'SHARE_INVALID');
		}

		$author = $this->getShareAuthor($share);
		if ($author === null || $this->isShareBanned($share) || !$this->canAuthorStillShare($share))
		{
			return $this->refuse('Share is no longer available.', 'SHARE_UNAVAILABLE');
		}

		$passwordService = $this->getPasswordService();

		if ($passwordService->isLoginLocked($share))
		{
			return $this->refuseAsLocked($passwordService, $share);
		}

		$passwordValid = !empty($passwordHash)
			? $passwordService->checkPasswordHash($share, $passwordHash)
			: $passwordService->checkPassword($share, $password)
		;

		if (!$passwordValid)
		{
			$passwordService->registerFailedLoginAttempt($share);

			if ($passwordService->isLoginLocked($share))
			{
				return $this->refuseAsLocked($passwordService, $share);
			}

			return $this->refuse('Wrong password.', 'WRONG_PASSWORD');
		}

		$passwordService->resetLoginAttempts($share);

		$superset = new SupersetController();
		$dashboard = $superset->getDashboardRepository()->getById($share->getDashboardId(), true);

		if (!$dashboard)
		{
			return $this->refuse('Dashboard not found.', 'DASHBOARD_NOT_FOUND');
		}

		if ($dashboard->getStatus() === SupersetDashboardTable::DASHBOARD_STATUS_DRAFT)
		{
			return $this->refuse('Dashboard not found.', 'DASHBOARD_NOT_FOUND');
		}

		$notReadyStatuses = [
			SupersetDashboardTable::DASHBOARD_STATUS_NOT_INSTALLED,
			SupersetDashboardTable::DASHBOARD_STATUS_LOAD,
			SupersetDashboardTable::DASHBOARD_STATUS_FAILED,
		];

		if (in_array($dashboard->getStatus(), $notReadyStatuses, true))
		{
			$supersetStatus = SupersetInitializer::getSupersetStatus();

			$terminalStatuses = [
				SupersetInitializer::SUPERSET_STATUS_DELETED,
				SupersetInitializer::SUPERSET_STATUS_LIMIT_EXCEEDED,
			];

			if (in_array($supersetStatus, $terminalStatuses, true))
			{
				return $this->refuse('Dashboard credentials unavailable.', 'DASHBOARD_UNAVAILABLE');
			}

			$isSupersetReady = $supersetStatus === SupersetInitializer::SUPERSET_STATUS_READY;

			if (!$isSupersetReady)
			{
				Application::getInstance()->addBackgroundJob(function() use ($dashboard) {
					SupersetInitializer::saveInitData($dashboard->getId());
					SupersetInitializer::startupSuperset();
				});
			}
			elseif ($dashboard->getStatus() === SupersetDashboardTable::DASHBOARD_STATUS_NOT_INSTALLED)
			{
				$appId = $dashboard->getAppId();
				if ($appId)
				{
					Application::getInstance()->addBackgroundJob(function() use ($appId) {
						\Bitrix\BIConnector\Superset\MarketDashboardManager::getInstance()
							->installApplication($appId);
					});
				}
			}

			return $this->answerInstalling($dashboard->getId());
		}

		// Nobody else is going to raise the instance for a guest, so the guest path does it itself.
		// READY goes for the credentials; LOAD means the instance is still coming up and the guest waits;
		// on any other state the request is made all the same, and then the answer of the service decides
		// what the guest sees.
		$instanceStatus = $this->getInstanceWakeupService()->wakeUpIfNeeded();
		if ($instanceStatus === SupersetInitializer::SUPERSET_STATUS_LOAD)
		{
			return $this->answerInstalling($dashboard->getId());
		}

		if (!MarketAccessManager::getInstance()->ensureExpirationDateDelivered($dashboard->getType()))
		{
			// The guest page polls this action until the dashboard can be shown.
			return [
				'status' => 'INSTALLING',
				'dashboardId' => $dashboard->getId(),
			];
		}

		$urlParams = $this->resolveUrlParams($dashboard, $share);
		if ($urlParams === null)
		{
			return $this->refuse('Url parameter value is not accessible to the author.', 'URL_PARAMETER_UNAVAILABLE');
		}

		$externalFilterValues = $this->decodeJson($share->getExternalFilterValues());
		$rlsRules = RlsRuleBuilder::buildRules($externalFilterValues);

		$credentialsResult = $this->getGuestCredentialsService()
			->load($dashboard, (int)$share->getId(), $rlsRules, self::CREDENTIALS_LIFETIME, $author)
		;

		if (!$credentialsResult->isSuccess())
		{
			$this->addErrors($credentialsResult->getErrors());

			return null;
		}

		$credentials = $credentialsResult->getData()['credentials'];

		$passwordService->registerOpening($share);

		// A guest has no user of the portal: the link shows the dashboard to the extent of its author.
		// A dashboard whose filters were not loaded may hold the company structure filter as well.
		$requiredParamList = UrlParameter\RequiredParameters::getList($dashboard)
			?? UrlParameter\ScopeMap::getRequiredParamList()
		;
		foreach (array_keys($requiredParamList) as $code)
		{
			$urlParams[$code] = UrlParameter\ScopeMap::loadGlobalValue(
				UrlParameter\Parameter::from($code),
				$share->getCreatedById(),
			);
		}

		$nativeFilter = new NativeFilterBuilder($dashboard, true);

		$result = [
			'embeddedParams' => [
				'guestToken' => $credentials->guestToken,
				'uuid' => $credentials->uuid,
				'supersetDomain' => $credentials->supersetDomain,
				'nativeFilters' => $nativeFilter->getFormattedFilter(),
			],
		];

		if (!empty($externalFilterValues))
		{
			$result['lockedExternalFilters'] = $externalFilterValues;
		}

		if (!empty($urlParams))
		{
			$result['urlParams'] = $urlParams;
		}

		(new AddSupersetDashboardViewCommand(
			$share->getDashboardId(),
			(int)CurrentUser::get()->getId(),
		))->run();

		return $result;
	}

	public function refreshShareTokenAction(string $token, string $passwordHash = ''): ?array
	{
		$share = $this->getShareProvider()->getByToken($token);
		if (!$share || !$share->isValid())
		{
			return $this->refuse('Share not found or expired.', 'SHARE_INVALID');
		}

		$author = $this->getShareAuthor($share);
		if ($author === null || $this->isShareBanned($share) || !$this->canAuthorStillShare($share))
		{
			return $this->refuse('Share is no longer available.', 'SHARE_UNAVAILABLE');
		}

		$passwordService = $this->getPasswordService();

		if ($passwordService->isLoginLocked($share))
		{
			return $this->refuseAsLocked($passwordService, $share);
		}

		if (!$passwordService->checkPasswordHash($share, $passwordHash))
		{
			$passwordService->registerFailedLoginAttempt($share);

			if ($passwordService->isLoginLocked($share))
			{
				return $this->refuseAsLocked($passwordService, $share);
			}

			return $this->refuse('Wrong password.', 'WRONG_PASSWORD');
		}

		$passwordService->resetLoginAttempts($share);

		$superset = new SupersetController();
		$dashboard = $superset->getDashboardRepository()->getById($share->getDashboardId(), true);

		if (!$dashboard)
		{
			return $this->refuse('Dashboard not found.', 'DASHBOARD_NOT_FOUND');
		}

		if ($dashboard->getStatus() === SupersetDashboardTable::DASHBOARD_STATUS_DRAFT)
		{
			return $this->refuse('Dashboard not found.', 'DASHBOARD_NOT_FOUND');
		}

		// The instance can have fallen over while the guest was reading the report, and nobody else is
		// going to raise it for them. The attempt shares the portal-wide window with the entry of a guest,
		// but its outcome is not read: this path has no waiting screen to send back, so the request is made
		// whatever the state is, and a failure reaches the guest as a report that does not open.
		$this->getInstanceWakeupService()->wakeUpIfNeeded();

		if ($this->resolveUrlParams($dashboard, $share) === null)
		{
			return $this->refuse('Url parameter value is not accessible to the author.', 'URL_PARAMETER_UNAVAILABLE');
		}

		$externalFilterValues = $this->decodeJson($share->getExternalFilterValues());
		$rlsRules = RlsRuleBuilder::buildRules($externalFilterValues);

		$credentialsResult = $this->getGuestCredentialsService()
			->load($dashboard, (int)$share->getId(), $rlsRules, self::CREDENTIALS_LIFETIME, $author)
		;

		if (!$credentialsResult->isSuccess())
		{
			$this->addErrors($credentialsResult->getErrors());

			return null;
		}

		return [
			'guestToken' => $credentialsResult->getData()['credentials']->guestToken,
		];
	}

	/**
	 * The answer for a report a guest cannot open yet. The guest page waits by repeating the request,
	 * so the limit of that waiting comes with the answer: both branches that make a guest wait - a report
	 * that is still being built and an instance that is still coming up - give the same limit, and the
	 * page does not invent one of its own.
	 */
	private function answerInstalling(int $dashboardId): array
	{
		return [
			'status' => 'INSTALLING',
			'dashboardId' => $dashboardId,
			'poll' => [
				'intervalSeconds' => self::POLL_INTERVAL_SECONDS,
				'maxAttempts' => self::POLL_MAX_ATTEMPTS,
			],
		];
	}

	/**
	 * A guest is shown one of two screens, and the state tells which one. The internal code stays as it is:
	 * the frontend branches on it and support reads it, so the state is added beside the code, not instead of it.
	 */
	private function refuse(string $message, string $code, array $customData = []): null
	{
		$customData['state'] = GuestAccessState::fromErrorCode($code)->value;
		$this->addError(new Error($message, $code, $customData));

		return null;
	}

	private function refuseAsLocked(SharePasswordService $passwordService, SupersetDashboardShare $share): null
	{
		return $this->refuse(
			'Too many failed attempts.',
			'LOGIN_LOCKED',
			['minutes' => $passwordService->getRemainingLockMinutes($share)],
		);
	}

	/**
	 * The guest token carries the identity of the link author, never that of the viewer: a guest has no
	 * portal user, and without one the request would fall back to the Superset administrator.
	 */
	private function getShareAuthor(SupersetDashboardShare $share): ?Dto\User
	{
		$authorId = $share->getCreatedById();

		return $authorId > 0 ? (new SupersetUserRepository())->getById($authorId) : null;
	}

	private function canAuthorStillShare(SupersetDashboardShare $share): bool
	{
		$dashboardFields = SupersetDashboardTable::getRow([
			'select' => ['ID', 'TYPE', 'STATUS'],
			'filter' => ['=ID' => $share->getDashboardId()],
		]);

		return $dashboardFields !== null
			&& $this->getAuthorAccessService()->canStillShare(
				(int)$share->getCreatedById(),
				DashboardAccessItem::createFromArray($dashboardFields),
			)
		;
	}

	private function resolveUrlParams(Dashboard $dashboard, SupersetDashboardShare $share): ?array
	{
		return $this->getAuthorAccessService()->resolveUrlParameterValues($share, $dashboard->getOrmObject());
	}

	private function decodeJson(?string $json): ?array
	{
		if (empty($json))
		{
			return null;
		}

		try
		{
			return Json::decode($json);
		}
		catch (\Exception)
		{
			return null;
		}
	}
}
