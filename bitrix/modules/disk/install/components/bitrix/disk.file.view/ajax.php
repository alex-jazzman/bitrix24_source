<?php
use Bitrix\Disk\Configuration;
use Bitrix\Disk\Driver;
use Bitrix\Disk\UrlManager;
use Bitrix\Disk\ExternalLink;
use Bitrix\Disk\File;
use Bitrix\Disk\Internal\Service\ExternalLink\ExternalLinkAccessService;
use Bitrix\Disk\Internals\Error\Error;
use Bitrix\Disk\Internals\ExternalLinkTable;
use Bitrix\Disk\Public\Provider\ExternalLinkProvider;
use Bitrix\Disk\Public\Provider\ExternalLinkTariffProvider;
use Bitrix\Disk\Version;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\EventResult;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Loader;

define('STOP_STATISTICS', true);
define('BX_SECURITY_SHOW_MESSAGE', true);
define("NOT_CHECK_PERMISSIONS", true);

$siteId = isset($_REQUEST['SITE_ID']) && is_string($_REQUEST['SITE_ID'])? $_REQUEST['SITE_ID'] : '';
$siteId = mb_substr(preg_replace('/[^a-z0-9_]/i', '', $siteId), 0, 2);
if(!empty($siteId) && is_string($siteId))
{
	define('SITE_ID', $siteId);
}

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');

if (!CModule::IncludeModule('disk') || !\Bitrix\Main\Application::getInstance()->getContext()->getRequest()->getQuery('action'))
{
	return;
}

Loc::loadMessages(__FILE__);

class DiskFileViewAjaxController extends \Bitrix\Disk\Internals\Controller
{
	const ERROR_COULD_NOT_FIND_OBJECT          = 'DISK_FLAC_22001';
	const ERROR_COULD_NOT_CREATE_FIND_EXT_LINK = 'DISK_FLAC_22004';
	const ERROR_COULD_NOT_FIND_VERSION         = 'DISK_FLAC_22005';
	const ERROR_COULD_NOT_UPDATE_FILE          = 'DISK_FLAC_22006';
	const ERROR_EXTERNAL_LINK_DISABLED_BY_TARIFF = 'DISK_FLAC_22007';

	protected ExternalLinkProvider $externalLinkProvider;
	protected ExternalLinkAccessService $externalLinkAccessService;
	protected ExternalLinkTariffProvider $externalLinkTariffProvider;

	public function __construct()
	{
		parent::__construct();

		$this->externalLinkProvider = ServiceLocator::getInstance()->get(ExternalLinkProvider::class);
		$this->externalLinkAccessService = ServiceLocator::getInstance()->get(ExternalLinkAccessService::class);
		$this->externalLinkTariffProvider = ServiceLocator::getInstance()->get(ExternalLinkTariffProvider::class);
	}

	protected function listActions()
	{
		return array(
			'disableExternalLink' => array(
				'method' => array('POST'),
			),
			'getExternalLink' => array(
				'method' => array('POST'),
			),
			'generateExternalLink' => array(
				'method' => array('POST'),
			),
			'restoreFromVersion' => array(
				'method' => array('POST'),
			),
			'deleteVersion' => array(
				'method' => array('POST'),
			),
			'deleteBizProc' => array(
				'method' => array('POST'),
			),
			'stopBizProc' => array(
				'method' => array('POST'),
			),
			'saveUserField' => array(
				'method' => array('POST'),
			),
		);
	}

	private function getFileAndExternalLink()
	{
		if(!$this->checkRequiredPostParams(array('objectId')))
		{
			$this->sendJsonErrorResponse();
		}

		/** @var File $file */
		$file = File::loadById((int)$this->request->getPost('objectId'), array('STORAGE'));
		if(!$file)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_FIND_OBJECT'), self::ERROR_COULD_NOT_FIND_OBJECT));
			$this->sendJsonErrorResponse();
		}

		$securityContext = $file->getStorage()->getCurrentUserSecurityContext();
		if(!$file->canRead($securityContext))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		return array($file, $this->externalLinkProvider->getForUse($file->getRealObjectId()));
	}

	protected function processActionDisableExternalLink()
	{
		/** @var File $file */
		/** @var ExternalLink $extLink */
		list($file, $extLink) = $this->getFileAndExternalLink();
		if($extLink && !$this->externalLinkAccessService->canManageExternalLink($file))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		if(!$extLink || $extLink->delete())
		{
			$this->sendJsonSuccessResponse();
		}
		$this->sendJsonErrorResponse();
	}

	protected function onBeforeActionGetExternalLink()
	{
		if(!Configuration::isEnabledExternalLink())
		{
			return new EventResult(EventResult::ERROR);
		}

		return new EventResult(EventResult::SUCCESS);
	}

	protected function onBeforeActionGenerateExternalLink()
	{
		if(!Configuration::isEnabledExternalLink())
		{
			return new EventResult(EventResult::ERROR);
		}

		return new EventResult(EventResult::SUCCESS);
	}

	protected function processActionGetExternalLink()
	{
		/** @var File $file */
		/** @var ExternalLink $extLink */
		list($file, $extLink) = $this->getFileAndExternalLink();

		if(!$extLink || !$this->externalLinkAccessService->canManageExternalLink($file))
		{
			$this->sendJsonSuccessResponse(array(
				'hash' => null,
				'link' => null,
			));
		}
		$this->sendJsonSuccessResponse(array(
			'hash' => $extLink->getHash(),
			'link' => Driver::getInstance()->getUrlManager()->getCopyablePublicExternalLinkForConsumer(
				$extLink,
				UrlManager::PUBLIC_LINK_CONSUMER_UNMARKED_COPY,
				$file,
			),
			'canEditSettings' => $extLink->canEditSettings(),
		));
	}

	protected function processActionGenerateExternalLink()
	{
		/** @var File $file */
		list($file, $extLink) = $this->getFileAndExternalLink();
		if(!$this->externalLinkAccessService->canManageExternalLink($file))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		if(!$extLink)
		{
			if (!$this->externalLinkTariffProvider->isManualLinkCreationAllowed($file))
			{
				$this->errorCollection->addOne(new Error(
					Loc::getMessage('DISK_FILE_VIEW_ERROR_EXTERNAL_LINK_DISABLED_BY_TARIFF'),
					self::ERROR_EXTERNAL_LINK_DISABLED_BY_TARIFF,
				));
				$this->sendJsonErrorResponse();
			}

			$extLink = $file->getRealObject()->addExternalLink(array(
				'CREATED_BY' => $this->getUser()->getId(),
				'TYPE' => ExternalLinkTable::TYPE_MANUAL,
			));
		}
		if(!$extLink)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_CREATE_FIND_EXT_LINK'), self::ERROR_COULD_NOT_CREATE_FIND_EXT_LINK));
			$this->errorCollection->add($file->getErrors());
			$this->sendJsonErrorResponse();
		}

		$this->sendJsonSuccessResponse(array(
			'hash' => $extLink->getHash(),
			'link' => Driver::getInstance()->getUrlManager()->getCopyablePublicExternalLinkForConsumer(
				$extLink,
				UrlManager::PUBLIC_LINK_CONSUMER_UNMARKED_COPY,
				$file,
			),
			'canEditSettings' => $extLink->canEditSettings(),
		));
	}

	public function processActionRestoreFromVersion($objectId, $versionId)
	{
		/** @var File $file */
		$file = File::loadById((int)$objectId, array('STORAGE'));
		if(!$file)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_FIND_OBJECT'), self::ERROR_COULD_NOT_FIND_OBJECT));
			$this->sendJsonErrorResponse();
		}

		/** @var Version $version */
		$version = $file->getVersion($versionId);
		if(!$version)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_FIND_VERSION'), self::ERROR_COULD_NOT_FIND_VERSION));
			$this->sendJsonErrorResponse();
		}

		$securityContext = $file->getStorage()->getCurrentUserSecurityContext();
		if(!$file->canManageVersions($securityContext))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		if(!$file->restoreFromVersion($version, $this->getUser()->getId()))
		{
			$this->errorCollection->add($file->getErrors());
			$this->sendJsonErrorResponse();
		}

		$this->sendJsonSuccessResponse();
	}

	public function processActionDeleteVersion($objectId, $versionId)
	{
		/** @var File $file */
		$file = File::loadById((int)$objectId, array('STORAGE'));
		if(!$file)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_FIND_OBJECT'), self::ERROR_COULD_NOT_FIND_OBJECT));
			$this->sendJsonErrorResponse();
		}

		/** @var Version $version */
		$version = $file->getVersion($versionId);
		if(!$version)
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_ERROR_COULD_NOT_FIND_VERSION'), self::ERROR_COULD_NOT_FIND_VERSION));
			$this->sendJsonErrorResponse();
		}

		$securityContext = $file->getStorage()->getCurrentUserSecurityContext();
		if(!$file->canManageVersions($securityContext))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		if(!$version->delete($this->getUser()->getId()))
		{
			$this->errorCollection->add($version->getErrors());
			$this->sendJsonErrorResponse();
		}

		$this->sendJsonSuccessResponse();
	}

	public function processActionDeleteBizProc($fileId, $idBizProc)
	{
		if (!\Bitrix\Disk\Integration\BizProcManager::isAvailable())
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_BIZPROC_LOAD')));
			$this->sendJsonErrorResponse();
		}

		/** @var File $file */
		$file = File::loadById((int)$fileId, array('STORAGE'));
		// A missing file is answered as a denied one, so the answer does not reveal which ids exist.
		if(!$file || !$file->canStartBizProc($file->getStorage()->getCurrentUserSecurityContext()))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		$documentData = array(
			'DISK' => array(
				'DOCUMENT_ID' => \Bitrix\Disk\BizProcDocument::getDocumentComplexId($fileId),
			),
			'WEBDAV' => array(
				'DOCUMENT_ID' => \Bitrix\Disk\BizProcDocumentCompatible::getDocumentComplexId($fileId),
			),
		);

		$webdavFileId = $file->getXmlId();
		if(!empty($webdavFileId))
		{
			$documentData['OLD_FILE_COMMON'] = array(
				'DOCUMENT_ID' => array('webdav', 'CIBlockDocumentWebdav', $webdavFileId),
			);
			$documentData['OLD_FILE_GROUP'] = array(
				'DOCUMENT_ID' => array('webdav', 'CIBlockDocumentWebdavSocnet', $webdavFileId),
			);
		}

		$workflowId = $idBizProc;
		foreach($documentData as $nameModule => $data)
		{
			$availabilityProcess = CBPDocument::GetDocumentState($data['DOCUMENT_ID'], $workflowId);
			if(!empty($availabilityProcess))
			{
				if(!CBPDocument::CanUserOperateDocument(
					CBPCanUserOperateOperation::CreateWorkflow,
					$this->getUser()->getId(),
					$data['DOCUMENT_ID'])
				)
				{
					$this->sendJsonAccessDeniedResponse();
				}

				CBPDocument::killWorkflow($workflowId, false);
			}
		}
		$this->sendJsonSuccessResponse();
	}

	public function processActionStopBizProc($fileId, $idBizProc)
	{
		if (!Loader::includeModule("bizproc"))
		{
			$this->errorCollection->addOne(new Error(Loc::getMessage('DISK_FILE_VIEW_BIZPROC_LOAD')));
			$this->sendJsonErrorResponse();
		}

		/** @var File $file */
		$file = File::loadById((int)$fileId, array('STORAGE'));
		// Stopping a workflow requires the same right as deleting one; a missing file is answered as a denied one.
		if (!$file || !$file->canStartBizProc($file->getStorage()->getCurrentUserSecurityContext()))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		$documentData = array(
			'DISK' => array(
				'DOCUMENT_ID' => \Bitrix\Disk\BizProcDocument::getDocumentComplexId($fileId),
			),
			'WEBDAV' => array(
				'DOCUMENT_ID' => \Bitrix\Disk\BizProcDocumentCompatible::getDocumentComplexId($fileId),
			),
		);

		$webdavFileId = $file->getXmlId();
		if(!empty($webdavFileId))
		{
			$documentData['OLD_FILE_COMMON'] = array(
				'DOCUMENT_ID' => array('webdav', 'CIBlockDocumentWebdav', $webdavFileId),
			);
			$documentData['OLD_FILE_GROUP'] = array(
				'DOCUMENT_ID' => array('webdav', 'CIBlockDocumentWebdavSocnet', $webdavFileId),
			);
		}
		$workflowId = $idBizProc;
		foreach($documentData as $nameModule => $data)
		{
			$availabilityProcess = CBPDocument::GetDocumentState($data['DOCUMENT_ID'], $workflowId);
			if(!empty($availabilityProcess))
			{
				if(!CBPDocument::CanUserOperateDocument(
					CBPCanUserOperateOperation::StartWorkflow,
					$this->getUser()->getId(),
					$data['DOCUMENT_ID'])
				)
				{
					$this->sendJsonAccessDeniedResponse();
				}

				$error = array();
				if (CBPDocument::TerminateWorkflow($workflowId, $data['DOCUMENT_ID'], $error))
				{
					$this->sendJsonSuccessResponse();
				}

				$this->sendJsonAccessDeniedResponse();
			}
		}
		$this->sendJsonAccessDeniedResponse();
	}

	protected function processActionSaveUserField($fileId)
	{
		global $USER_FIELD_MANAGER;

		/** @var File $file */
		$file = File::loadById((int)$fileId);
		if (!$file || !$file->canUpdate($file->getStorage()->getCurrentUserSecurityContext()))
		{
			$this->sendJsonAccessDeniedResponse();
		}

		$ufFields = array();
		$userFieldManager = Driver::getInstance()->getUserFieldManager();
		$ufEntityName = $userFieldManager->getUfEntityName($file);

		$USER_FIELD_MANAGER->editFormAddFields($ufEntityName, $ufFields);
		$userFields = $userFieldManager->getFieldsForObject($file);
		if(!$USER_FIELD_MANAGER->checkFields($ufEntityName, $file->getId(), $this->withoutStoredFileIds($ufFields, $userFields)))
		{
			$exception = $this->getApplication()->getException();
			if ($exception instanceof \CAdminException)
			{
				foreach ($exception->getMessages() as $message)
				{
					$fieldName = (string)$message['id'];
					$text = $this->decodeFieldLabel((string)$message['text'], $userFields[$fieldName] ?? null);
					$this->errorCollection->addOne(new Error($text, $fieldName));
				}
			}
			elseif ($exception)
			{
				$this->errorCollection->addOne(new Error($exception->getString()));
			}
			$this->sendJsonErrorResponse();
		}
		$USER_FIELD_MANAGER->update($ufEntityName, $file->getId(), $ufFields, $this->getUser()->getId());

		$this->sendJsonSuccessResponse();
	}

	/**
	 * A file id comes from the uploader, which has already checked the file against the field. The check of main
	 * would read the file behind any id before main verifies on save that the id is the user's own.
	 */
	private function withoutStoredFileIds(array $ufFields, array $userFields): array
	{
		foreach ($ufFields as $fieldName => $value)
		{
			if (($userFields[$fieldName]['USER_TYPE_ID'] ?? null) !== 'file')
			{
				continue;
			}

			if (!is_array($value))
			{
				unset($ufFields[$fieldName]);
			}
			elseif (($userFields[$fieldName]['MULTIPLE'] ?? 'N') === 'Y')
			{
				$uploadedFiles = array_filter($value, 'is_array');
				if ($uploadedFiles)
				{
					$ufFields[$fieldName] = $uploadedFiles;
				}
				else
				{
					unset($ufFields[$fieldName]);
				}
			}
		}

		return $ufFields;
	}

	// type validators of main encode the field label and the required check does not: answer plain text
	private function decodeFieldLabel(string $text, ?array $userField): string
	{
		if ($userField === null)
		{
			return $text;
		}

		$label = (string)($userField['EDIT_FORM_LABEL'] ?? '') !== ''
			? (string)$userField['EDIT_FORM_LABEL']
			: (string)$userField['FIELD_NAME'];
		$encodedLabel = htmlspecialcharsbx($label);

		if ($encodedLabel === $label)
		{
			return $text;
		}

		return str_replace($encodedLabel, $label, $text);
	}
}
$controller = new DiskFileViewAjaxController();
$controller
	->setActionName(\Bitrix\Main\Application::getInstance()->getContext()->getRequest()->getQuery('action'))
	->exec()
;
