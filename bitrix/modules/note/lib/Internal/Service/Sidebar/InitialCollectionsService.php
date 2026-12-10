<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Note\Internal\Access\AccessController;
use Bitrix\Note\Internal\Access\ActionDictionary;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Integration\Market\MarketGateway;
use Bitrix\Note\Internal\Integration\Market\MarketGatewayInterface;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Service\Import\LandingImportAvailability;
use Bitrix\Note\Internal\Service\Import\OutlineImportAvailability;
use Bitrix\Note\Internal\Service\Import\WikiImportAvailability;
use Bitrix\Note\Public\Provider\CollectionProvider;

class InitialCollectionsService
{
	private CollectionRepository $repository;

	private WikiImportAvailability $wikiImportAvailability;

	private LandingImportAvailability $landingImportAvailability;

	private OutlineImportAvailability $outlineImportAvailability;

	private MarketGatewayInterface $marketGateway;

	private const INITIAL_COLLECTIONS_PAGE_SIZE = 50;

	public function __construct(
		?CollectionRepository $repository = null,
		?WikiImportAvailability $wikiImportAvailability = null,
		?LandingImportAvailability $landingImportAvailability = null,
		?OutlineImportAvailability $outlineImportAvailability = null,
		?MarketGatewayInterface $marketGateway = null,
	)
	{
		$this->repository = $repository ?? new CollectionRepository();
		$this->wikiImportAvailability = $wikiImportAvailability ?? new WikiImportAvailability();
		$this->landingImportAvailability = $landingImportAvailability ?? new LandingImportAvailability();
		$this->outlineImportAvailability = $outlineImportAvailability ?? new OutlineImportAvailability();
		$this->marketGateway = $marketGateway ?? new MarketGateway();
	}

	public function resolve(
		int $pageSize = self::INITIAL_COLLECTIONS_PAGE_SIZE,
		bool $registerPullWatches = true,
	): array
	{
		$normalizedPageSize = $pageSize > 0 ? $pageSize : 50;
		$globalPermissions = $this->resolveGlobalPermissions();
		$fetchLimit = $normalizedPageSize + 1;

		$userId = (int)CurrentUser::get()->getId();
		$isAdmin = PortalAdmin::isCurrentUserAdmin();
		$provider = new CollectionProvider($this->repository);

		try
		{
			if ($isAdmin)
			{
				$collections = $this->repository->getList($fetchLimit);

				return $this->buildResult(
					$provider->mapCollectionsWithAccess($collections, [], [], true),
					$collections,
					$normalizedPageSize,
					$globalPermissions,
					$registerPullWatches,
				);
			}

			$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
			$accessData = CollectionAccessService::getAllUserLevels($accessCodes);
			$effectiveMap = $accessData['effective'];
			$policyMap = $accessData['policy'];

			$allowedIds = [];
			foreach ($effectiveMap as $cid => $level)
			{
				if ($level >= CollectionAccessService::LEVEL_VIEW)
				{
					$allowedIds[] = $cid;
				}
			}

			if (empty($allowedIds))
			{
				return [
					'items' => [],
					'nextCursor' => null,
					'permissions' => $globalPermissions,
				];
			}

			$collections = $this->repository->getListByIds($allowedIds, $fetchLimit);

			return $this->buildResult(
				$provider->mapCollectionsWithAccess($collections, $effectiveMap, $policyMap, false),
				$collections,
				$normalizedPageSize,
				$globalPermissions,
				$registerPullWatches,
			);
		}
		catch (\Throwable)
		{
			return [
				'items' => [],
				'nextCursor' => null,
				'permissions' => $globalPermissions,
			];
		}
	}

	private function buildResult(
		array $rows,
		array $collections,
		int $pageSize,
		array $globalPermissions,
		bool $registerPullWatches = true,
	): array
	{
		$hasMore = count($collections) > $pageSize;
		if ($hasMore)
		{
			$rows = array_slice($rows, 0, $pageSize);
			$collections = array_slice($collections, 0, $pageSize);
		}

		$nextCursor = null;
		if ($hasMore && !empty($collections))
		{
			$last = end($collections);
			$nextCursor = [
				'position' => $last->getPosition(),
				'id' => $last->getId(),
			];
		}

		$items = array_values($rows);
		// Pull-watch registration is a side-effect write (~one row per collection).
		// Skip it when the caller only needs a read-only teaser payload (e.g. a
		// tariff-blocked entry that redirects away on slider close).
		if ($registerPullWatches)
		{
			$this->registerPullWatches($items);
		}

		return [
			'items' => $items,
			'nextCursor' => $nextCursor,
			'permissions' => $globalPermissions,
		];
	}

	private function registerPullWatches(array $items): void
	{
		if (!\Bitrix\Main\Loader::includeModule('pull'))
		{
			return;
		}

		$userId = (int)CurrentUser::get()->getId();
		if ($userId <= 0)
		{
			return;
		}

		\CPullWatch::Add($userId, 'NOTE_GLOBAL');
		foreach ($items as $item)
		{
			$collectionId = (int)($item['id'] ?? 0);
			if ($collectionId <= 0)
			{
				continue;
			}
			\CPullWatch::Add($userId, 'NOTE_COLLECTION_' . $collectionId);
			\CPullWatch::Add($userId, 'NOTE_COLLECTION_' . $collectionId . '_ACL');
		}
	}

	private function resolveGlobalPermissions(): array
	{
		$userId = (int)CurrentUser::get()->getId();
		$canImport = AccessController::getCurrent()->check(ActionDictionary::ACTION_NOTE_IMPORT);
		$canImportOutline = $canImport && $this->outlineImportAvailability->isEnabled();
		$migrator = $this->resolveMigratorFlags($canImport);

		return [
			'canEditCollections' => AccessController::getCurrent()->check(ActionDictionary::ACTION_NOTE_CREATE_COLLECTIONS),
			'canEditGlobalPermissions' => AccessController::getCurrent()->check(ActionDictionary::ACTION_NOTE_EDIT_PERMISSIONS),
			'canImport' => $canImport,
			'canImportWiki' => $canImport && $this->wikiImportAvailability->isEnabled(),
			'canImportLanding' => $canImport && $this->landingImportAvailability->isEnabled(),
			'canImportOutline' => $canImportOutline,
			// Asked only while Outline is hidden: the dialog has to stay reachable for a run begun before.
			'hasUnfinishedOutlineImport' => $canImport
				&& !$canImportOutline
				&& $this->outlineImportAvailability->hasUnfinishedRun($userId),
			'hasManageableCollection' => CollectionAccessService::userHasManageableCollection($userId),
			'canOfferMigrator' => $migrator['canOfferMigrator'],
			'canInstallMarketApps' => $migrator['canInstallMarketApps'],
			'migratorUrl' => $migrator['migratorUrl'],
		];
	}

	/**
	 * The gateway is asked only when the user may import, and a failure of the Marketplace never
	 * breaks the bootstrap of the tree.
	 *
	 * @return array{canOfferMigrator: bool, canInstallMarketApps: bool, migratorUrl: string}
	 */
	private function resolveMigratorFlags(bool $canImport): array
	{
		$flags = ['canOfferMigrator' => false, 'canInstallMarketApps' => false, 'migratorUrl' => ''];
		if (!$canImport)
		{
			return $flags;
		}

		try
		{
			if (!$this->marketGateway->isMarketplaceAvailable())
			{
				return $flags;
			}
			$flags['canOfferMigrator'] = true;

			if ($this->marketGateway->canInstallApplications())
			{
				$flags['canInstallMarketApps'] = true;
				$flags['migratorUrl'] = $this->marketGateway->getMigratorUrl();
			}
		}
		catch (\Throwable)
		{
			return ['canOfferMigrator' => false, 'canInstallMarketApps' => false, 'migratorUrl' => ''];
		}

		return $flags;
	}
}
