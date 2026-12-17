<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\BIConnector\Access\Component\PermissionConfig;
use Bitrix\BIConnector\Access\Component\PermissionSection\SectionSet;
use Bitrix\BIConnector\Access\Component\RoleManagementGuard;
use Bitrix\BIConnector\Access\Model\UserAccessItem;
use Bitrix\BIConnector\Access\Component\TableCellPayload;
use Bitrix\BIConnector\Access\Permission\PermissionDictionary;
use Bitrix\BIConnector\Access\Service\DashboardGroupService;
use Bitrix\BIConnector\Access\Service\RolePermissionService;
use Bitrix\BIConnector\Access\Service\SourceAccessService;
use Bitrix\BIConnector\Access\TableGroup\TableGroupTable;
use Bitrix\BIConnector\Analytics\AnalyticsManager;
use Bitrix\BIConnector\Internal\Integration\Im\DashboardDiscussionChatAccessSyncScheduler;
use Bitrix\BIConnector\Superset\ActionFilter\BIConstructorAccess;
use Bitrix\BIConnector\Superset\Error\UserFacingError;
use Bitrix\Bitrix24\Feature;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;

if (!Bitrix\Main\Loader::includeModule('biconnector'))
{
	return;
}

class ApacheSupersetConfigPermissionsAjaxController extends \Bitrix\Main\Engine\Controller
{
	public const ERROR_SOURCE_SNAPSHOT_LOST = 'SOURCE_RIGHTS_SNAPSHOT_LOST';

	protected function getDefaultPreFilters(): array
	{
		return [
			...parent::getDefaultPreFilters(),
			new BIConstructorAccess(),
		];
	}

	/**
	 * @param array[] $userGroups
	 * @param string[] $deletedUserGroups
	 * @param array $parameters
	 * @param array $accessRights For groups like G1 need to save dashboards and scopes.
	 * @param string[] $deletedAccessRights Groups taken off the matrix, of both axes
	 *
	 * @return null|array{'USER_GROUPS' => array[]}
	 */
	public function savePermissionsAction(
		array $userGroups = [],
		array $deletedUserGroups = [],
		array $parameters = [],
		array $accessRights = [],
		array $deletedAccessRights = []
	): ?array
	{
		if ($this->isSourceSnapshotLost($parameters))
		{
			$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_PERMISSIONS_SNAPSHOT_LOST');
			$this->errorCollection[] = new UserFacingError($errorMessage, self::ERROR_SOURCE_SNAPSHOT_LOST);

			return null;
		}

		$sections = $this->resolveSections();
		if ($sections === null)
		{
			$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_PERMISSIONS_ACCESS_DENIED');
			$this->errorCollection[] = new UserFacingError($errorMessage);

			return null;
		}

		// Asked of the payload as it came: the changes of the links in a group row the cut below would drop are
		// refused with the whole save, not lost with the row.
		$tableLinksResult = RolePermissionService::checkTableLinkChanges($accessRights);
		if (!$tableLinksResult->isSuccess())
		{
			foreach ($tableLinksResult->getErrors() as $error)
			{
				$this->errorCollection[] = $error;
			}

			return null;
		}

		// The payload is cut down to the sections of the person before the first write: a row of a
		// section he does not have was drawn to him read only, so a value of it is not his to write,
		// and for the deleted ones it is the deletion of a group he may not set up.
		$userGroups = $this->keepRightsOfUserGroups($sections, $userGroups);
		$accessRights = $this->keepRightsOfSections($sections, $accessRights);
		$deletedAccessRights = array_values(array_filter(
			$deletedAccessRights,
			static fn($permissionId): bool => $sections->ownsPermissionId($permissionId),
		));

		// The roles are common to the sections, so the zoning of the rows says nothing about them:
		// creating, renaming, deleting a role and changing its members belong to the general right,
		// whatever sections the person has. So do the rights that open this screen.
		$roleGuard = new RoleManagementGuard();
		foreach ($userGroups as &$userGroup)
		{
			if (isset($userGroup['accessRights']) && is_array($userGroup['accessRights']))
			{
				$userGroup['accessRights'] = $roleGuard->dropSettingRights($userGroup['accessRights']);
			}
		}
		unset($userGroup);
		$accessRights = $roleGuard->dropSettingRights($accessRights);

		// Refused whole, before the first write: the screen hides the role controls from a person without
		// the general right, so such a request comes past the screen and gets an error, not a partial save.
		if (!$roleGuard->check($userGroups, $deletedUserGroups))
		{
			$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_PERMISSIONS_ROLE_MANAGEMENT_DENIED');
			$this->errorCollection[] = new UserFacingError($errorMessage);

			return null;
		}

		$preSaveResult = $sections->preSaveChecks($userGroups);
		if (!$preSaveResult->isSuccess())
		{
			foreach ($preSaveResult->getErrors() as $error)
			{
				$this->errorCollection[] = $error;
			}

			return null;
		}

		// A table has a row under each of its groups, while its override is one for a role: the rows become
		// the cells of the role, refused whole when the rows of one table disagree. The rows of a group drawn
		// before the save count only while the save creates the group.
		$tableCellPayload = TableCellPayload::forRequest($parameters);
		$tableCellResult = $tableCellPayload->extract(
			$userGroups,
			TableCellPayload::getDeclaredPlaceholders($accessRights),
		);
		if (!$tableCellResult->isSuccess())
		{
			foreach ($tableCellResult->getErrors() as $error)
			{
				$this->errorCollection[] = $error;
			}

			return null;
		}
		$userGroups = $tableCellResult->getData()['userGroups'];
		$accessRights = $tableCellPayload->dropTableRows($accessRights);

		$deletedGroupPermissionIdList = array_filter($deletedAccessRights, function ($deletedAccessRight) {
			return PermissionDictionary::isDashboardGroupPermission($deletedAccessRight);
		});

		// The roles and the groups of dashboards are deleted before the save and apart from it, so the changes of
		// the links are checked first: a refusal of the save must not come after a deletion it can no longer take
		// back.
		if (!empty($deletedUserGroups) || !empty($deletedGroupPermissionIdList))
		{
			$tableLinksResult = (new RolePermissionService())->checkTableLinkChangesBeforeSave($accessRights);
			if (!$tableLinksResult->isSuccess())
			{
				foreach ($tableLinksResult->getErrors() as $error)
				{
					$this->errorCollection[] = $error;
				}

				return null;
			}
		}

		if (!empty($deletedUserGroups))
		{
			$deleteResult = $this->deleteRoles($deletedUserGroups);
			if (!$deleteResult->isSuccess())
			{
				$this->errorCollection[] = $deleteResult->getError();

				return null;
			}
		}

		if (!empty($deletedGroupPermissionIdList))
		{
			$groupIdList = [];
			foreach ($deletedGroupPermissionIdList as $groupId)
			{
				if (str_contains($groupId, 'new'))
				{
					continue;
				}

				$groupIdList[] = PermissionDictionary::getDashboardGroupIdFromPermission($groupId);
			}
			$deleteResult = DashboardGroupService::deleteGroupList($groupIdList);
			if (!$deleteResult->isSuccess())
			{
				$this->errorCollection[] = $deleteResult->getError();

				return null;
			}
		}

		$deletedTableGroupPermissionIdList = array_filter($deletedAccessRights, function ($deletedAccessRight) {
			return PermissionDictionary::isTableGroupPermission($deletedAccessRight);
		});
		$deletedTableGroupIdList = [];
		if (!empty($deletedTableGroupPermissionIdList))
		{
			$tableGroupIdList = [];
			foreach ($deletedTableGroupPermissionIdList as $permissionId)
			{
				if (str_contains($permissionId, 'new'))
				{
					continue;
				}

				$tableGroupIdList[] = PermissionDictionary::getTableGroupIdFromPermission($permissionId);
			}

			// the deletion itself is done by the save: it has to see the composition of this very
			// request, or a table moved out of the removed group would still hold the removal back
			$deletedTableGroupIdList = $this->filterCustomTableGroups($tableGroupIdList);
		}

		// Past the guard a person who may not manage roles has sent them as they are stored, so they
		// are not written again: a rewrite would only put back what an administrator may have just changed.
		$savePermissionsResult = (new RolePermissionService())->saveRolePermissions(
			$userGroups,
			$accessRights,
			$deletedTableGroupIdList,
			!$roleGuard->canManageRoles(),
			$this->getSourceOriginals($parameters),
			$this->isSourceManageLossConfirmed($parameters),
		);
		if (!$savePermissionsResult->isSuccess())
		{
			foreach ($savePermissionsResult->getErrors() as $error)
			{
				$this->errorCollection[] = $error;
			}

			return null;
		}

		PermissionDictionary::clearGroupPermissions();

		(new DashboardDiscussionChatAccessSyncScheduler())->scheduleAll();

		AnalyticsManager::sendSavePermissionsAnalytics(AnalyticsManager::GROUP_PERMISSION_SECTION);

		SourceAccessService::resetCache();
		// the locks of the answer follow the rights just saved, the management the person took away included
		UserAccessItem::createFromId((int)CurrentUser::get()->getId())->forgetPermissions();
		$this->refreshSourceOriginals($parameters);

		return $this->loadData($sections);
	}

	/**
	 * Sections of the person, or null when the screen is closed to him altogether.
	 */
	private function resolveSections(): ?SectionSet
	{
		if (Loader::includeModule('bitrix24') && !Feature::isFeatureEnabled('bi_constructor_rights'))
		{
			return null;
		}

		$sections = SectionSet::forCurrentUser();

		return $sections->isEmpty() ? null : $sections;
	}

	/**
	 * Rows of the roles the person may edit; the roles themselves are all kept.
	 *
	 * The roles are common to the sections, so a role of the payload is never foreign - what can be
	 * foreign is a row of it: a value of a section the person does not have is drawn to him read only
	 * and is not his to write.
	 *
	 * @param array[] $userGroups
	 *
	 * @return array[]
	 */
	private function keepRightsOfUserGroups(SectionSet $sections, array $userGroups): array
	{
		foreach ($userGroups as &$userGroup)
		{
			if (isset($userGroup['accessRights']) && is_array($userGroup['accessRights']))
			{
				$userGroup['accessRights'] = $this->keepRightsOfSections($sections, $userGroup['accessRights']);
			}
		}
		unset($userGroup);

		return $userGroups;
	}

	/**
	 * @param array[] $accessRights rows of the matrix, each with its permission id
	 *
	 * @return array[]
	 */
	private function keepRightsOfSections(SectionSet $sections, array $accessRights): array
	{
		return array_values(array_filter(
			$accessRights,
			static fn($accessRight): bool => isset($accessRight['id'])
				&& $sections->ownsPermissionId($accessRight['id']),
		));
	}

	/**
	 * Keeps the ids of custom groups and drops the rest, the way the dashboard axis does it inside
	 * DashboardGroupService::deleteGroupList(): a system group the matrix never offers to delete and
	 * a group somebody has already deleted are no reason to refuse the whole save.
	 *
	 * @param int[] $tableGroupIdList
	 *
	 * @return int[]
	 */
	private function filterCustomTableGroups(array $tableGroupIdList): array
	{
		if (empty($tableGroupIdList))
		{
			return [];
		}

		$rows = TableGroupTable::getList([
			'select' => ['ID'],
			'filter' => [
				'@ID' => $tableGroupIdList,
				'=TYPE' => TableGroupTable::GROUP_TYPE_CUSTOM,
			],
		])->fetchAll();

		return array_map('intval', array_column($rows, 'ID'));
	}

	/**
	 * @param string[] $deletedRoles
	 *
	 * @return Result
	 */
	public function deleteRoles(array $deletedRoles): Result
	{
		$result = new Result();
		foreach ($deletedRoles as $deletedRole)
		{
			try
			{
				(new RolePermissionService())->deleteRole((int)$deletedRole);
			}
			catch (\Bitrix\Main\DB\SqlQueryException)
			{
				$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_ROLE_DELETE_DB_ERROR');
				$result->addError(new UserFacingError($errorMessage));

				return $result;
			}
		}

		return $result;
	}

	/**
	 * @return null | array
	 */
	public function loadAction(): ?array
	{
		$sections = $this->resolveSections();
		if ($sections === null)
		{
			$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_PERMISSIONS_ACCESS_DENIED');
			$this->errorCollection[] = new UserFacingError($errorMessage);

			return null;
		}

		return $this->loadData($sections);
	}

	/**
	 * The answer in the form of the screen: every section of the portal, the ones outside the editable
	 * set read only.
	 *
	 * @param SectionSet $editableSections sections the person may set up
	 *
	 * @return array
	 */
	private function loadData(SectionSet $editableSections): array
	{
		$configPermissions = new PermissionConfig(SectionSet::forPortal(), $editableSections);

		return [
			'USER_GROUPS' => $configPermissions->getUserGroups(),
			'ACCESS_RIGHTS' => $configPermissions->getAccessRights(),
		];
	}

	/**
	 * The source cells the matrix shows, kept in the session under the token of the page.
	 *
	 * @param array $parameters
	 *
	 * @return array<string, int>|null Null without a known token: the payload is then compared with the storage.
	 */
	private function getSourceOriginals(array $parameters): ?array
	{
		$token = $this->getSourceRightsToken($parameters);

		return $token === null ? null : RolePermissionService::getStoredSourceRightsSnapshot($token);
	}

	/**
	 * The matrix of the page warns before the person loses the management of a source; a request
	 * without the token of the page is not warned.
	 *
	 * @param array $parameters
	 *
	 * @return bool
	 */
	private function isSourceManageLossConfirmed(array $parameters): bool
	{
		$token = $this->getSourceRightsToken($parameters);

		return $token === null || RolePermissionService::consumeSourceManageLossConfirmation($token);
	}

	/**
	 * The person agreed to lose the management of sources; the matrix repeats the save after it.
	 *
	 * @param string $token
	 *
	 * @return bool|null
	 */
	public function confirmSourceManageLossAction(string $token): ?bool
	{
		// a token whose snapshot was pushed out of the session is confirmed too: the confirmation only
		// lets the next save of the person through, and that save checks every changed cell anyway
		$token = $this->getSourceRightsToken(['sourceRightsToken' => $token]);
		if ($token === null)
		{
			$errorMessage = Loc::getMessage('BICONNECTOR_APACHESUPERSET_CONFIG_PERMISSIONS_ACCESS_DENIED');
			$this->errorCollection[] = new UserFacingError($errorMessage);

			return null;
		}

		RolePermissionService::confirmSourceManageLoss($token);

		return true;
	}

	/**
	 * The page sends the whole matrix, so without the values it showed every value would look changed by
	 * the person and overwrite what others saved meanwhile. A snapshot is lost when the session expires
	 * or the person opens many pages; the save is then refused and the changes stay on the page.
	 *
	 * @param array $parameters
	 *
	 * @return bool
	 */
	private function isSourceSnapshotLost(array $parameters): bool
	{
		$token = $this->getSourceRightsToken($parameters);

		return
			$token !== null
			&& SourceAccessService::getInstance()->isEnabled()
			&& RolePermissionService::getStoredSourceRightsSnapshot($token) === null
		;
	}

	private function getSourceRightsToken(array $parameters): ?string
	{
		$token = $parameters['sourceRightsToken'] ?? null;

		return is_string($token) && preg_match('/^[A-Za-z0-9]{16}$/D', $token) === 1 ? $token : null;
	}

	/**
	 * After a save the matrix shows the stored values, so they become its snapshot.
	 *
	 * @param array $parameters
	 *
	 * @return void
	 */
	private function refreshSourceOriginals(array $parameters): void
	{
		$token = $this->getSourceRightsToken($parameters);
		if ($token !== null && RolePermissionService::getStoredSourceRightsSnapshot($token) !== null)
		{
			RolePermissionService::storeSourceRightsSnapshot($token);
		}
	}
}
