<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$event = $migration->event();

$event
	->registerCompatible('main', 'OnEventLogGetAuditTypes', 'CCloudStorage', 'GetAuditTypes')
	->registerCompatible('main', 'OnBeforeProlog', 'CCloudStorage', 'OnBeforeProlog', 90)
	->registerCompatible('main', 'OnAdminListDisplay', 'CCloudStorage', 'OnAdminListDisplay')
	->registerCompatible('main', 'OnBuildGlobalMenu', 'CCloudStorage', 'OnBuildGlobalMenu')
	->registerCompatible('main', 'OnFileSave', 'CCloudStorage', 'OnFileSave')
	->registerCompatible('main', 'OnAfterFileSave', 'CCloudStorage', 'OnAfterFileSave')
	->registerCompatible('main', 'OnGetFileSRC', 'CCloudStorage', 'OnGetFileSRC')
	->registerCompatible('main', 'OnFileCopy', 'CCloudStorage', 'OnFileCopy')
	->registerCompatible('main', 'OnPhysicalFileDelete', 'CCloudStorage', 'OnFileDelete')
	->registerCompatible('main', 'OnMakeFileArray', 'CCloudStorage', 'OnMakeFileArray')
	->registerCompatible('main', 'OnBeforeResizeImage', 'CCloudStorage', 'OnBeforeResizeImage')
	->registerCompatible('main', 'OnAfterResizeImage', 'CCloudStorage', 'OnAfterResizeImage')
	->registerCompatible('main', 'OnAfterFileDeleteDuplicate', 'CCloudStorage', 'OnAfterFileDeleteDuplicate')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_AmazonS3', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_GoogleStorage', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_OpenStackStorage', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_RackSpaceCloudFiles', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_ClodoRU', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_Selectel', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_Selectel_S3', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_HotBox', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_Yandex', 'GetObjectInstance')
	->registerCompatible('clouds', 'OnGetStorageService', 'CCloudStorageService_S3', 'GetObjectInstance')
	->registerCompatible('perfmon', 'OnGetTableSchema', 'clouds', 'OnGetTableSchema')
;
