<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$event = $migration->event();

$event
	->registerCompatible('mail', 'OnGetFilterList', 'CCrmEMail', 'OnGetFilterList')
	->registerCompatible('mail', 'OnGetFilterList', 'CCrmEMail', 'OnGetFilterListImap')
	->registerCompatible('main', 'OnUserTypeBuildList', 'CUserTypeCrm', 'GetUserTypeDescription')
	->registerCompatible('main', 'OnUserTypeBuildList', 'CUserTypeCrmStatus', 'GetUserTypeDescription')
	->registerCompatible('main', 'OnUserDelete', '\Bitrix\Crm\Kanban\SortTable', 'clearUser')
	->registerCompatible('main', 'OnUserDelete', '\Bitrix\Crm\RepeatSale\Segment\Controller\RepeatSaleSegmentAssignmentUserController', 'onUserDelete')
	->registerCompatible('main', 'OnAfterUserUpdate', '\Bitrix\Crm\RepeatSale\Segment\Controller\RepeatSaleSegmentAssignmentUserController', 'onAfterUserUpdate')
	->registerCompatible('search', 'OnReindex', 'CCrmSearch', 'OnSearchReindex')
	->registerCompatible('search', 'OnSearchCheckPermissions', 'CCrmSearch', 'OnSearchCheckPermissions')
	->registerCompatible('report', 'OnReportAdd', 'CCrmReportHelper', 'clearMenuCache')
	->registerCompatible('report', 'OnReportUpdate', 'CCrmReportHelper', 'clearMenuCache')
	->registerCompatible('report', 'OnReportDelete', 'CCrmReportHelper', 'clearMenuCache')
	->registerCompatible('iblock', 'OnIBlockDelete', 'CAllCrmCatalog', 'OnIBlockDelete')
	->registerCompatible('socialnetwork', 'OnFillSocNetLogEvents', 'CCrmExternalSaleImport', 'OnFillSocNetLogEvents')
	->registerCompatible('tasks', 'OnTaskDelete', 'CAllCrmActivity', 'OnTaskDelete')
	->registerCompatible('webdav', 'OnFileDelete', 'CCrmWebDavHelper', 'OnWebDavFileDelete')
	->registerCompatible('subscribe', 'BeforePostingSendMail', 'CCrmEMail', 'BeforeSendMail')
	->registerCompatible('calendar', 'OnAfterCalendarEventEdit', 'CAllCrmActivity', 'OnCalendarEventEdit')
	->registerCompatible('calendar', 'OnAfterCalendarEventDelete', 'CAllCrmActivity', 'OnCalendarEventDelete')
	->registerCompatible('rest', 'onRestServiceBuildDescription', 'CCrmRestService', 'onRestServiceBuildDescription')
	->registerCompatible('rest', 'onRestServiceBuildDescription', 'CCrmInvoiceRestService', 'OnRestServiceBuildDescription')
	->registerCompatible('rest', 'OnRestServiceBuildDescription', '\Bitrix\Crm\SiteButton\Rest', 'onRestServiceBuildDescription')
	->registerCompatible('rest', 'OnRestServiceBuildDescription', '\Bitrix\Crm\WebForm\Rest', 'onRestServiceBuildDescription')
	->registerCompatible('socialnetwork', 'OnFillSocNetAllowedSubscribeEntityTypes', 'CCrmLiveFeed', 'OnFillSocNetAllowedSubscribeEntityTypes')
	->registerCompatible('socialnetwork', 'OnFillSocNetLogEvents', 'CCrmLiveFeed', 'OnFillSocNetLogEvents')
	->registerCompatible('socialnetwork', 'OnFillSocNetLogFields', 'CCrmLiveFeed', 'OnFillSocNetLogFields')
	->registerCompatible('socialnetwork', 'OnBuildSocNetLogFilter', 'CCrmLiveFeed', 'OnBuildSocNetLogFilter')
	->registerCompatible('socialnetwork', 'OnBuildSocNetLogOrder', 'CCrmLiveFeed', 'OnBuildSocNetLogOrder')
	->registerCompatible('socialnetwork', 'OnSocNetLogFormatDestination', 'CCrmLiveFeed', 'OnSocNetLogFormatDestination')
	->registerCompatible('socialnetwork', 'OnAfterSocNetLogFormatDestination', 'CCrmLiveFeed', 'OnAfterSocNetLogFormatDestination')
	->registerCompatible('socialnetwork', 'OnBuildSocNetLogPerms', 'CCrmLiveFeed', 'OnBuildSocNetLogPerms')
	->registerCompatible('socialnetwork', 'OnBeforeSocNetLogRightsAdd', 'CCrmLiveFeed', 'OnBeforeSocNetLogRightsAdd')
	->registerCompatible('socialnetwork', 'OnBeforeSocNetLogCommentCounterIncrement', 'CCrmLiveFeed', 'OnBeforeSocNetLogCommentCounterIncrement')
	->registerCompatible('socialnetwork', 'OnAfterSocNetLogEntryCommentAdd', 'CCrmLiveFeed', 'OnAfterSocNetLogEntryCommentAdd')
	->registerCompatible('socialnetwork', 'OnBeforeSocNetLogEntryGetRights', 'CCrmLiveFeed', 'OnBeforeSocNetLogEntryGetRights')
	->registerCompatible('socialnetwork', 'OnSendMentionGetEntityFields', 'CCrmLiveFeed', 'OnSendMentionGetEntityFields')
	->registerCompatible('socialnetwork', 'OnSonetLogCounterClear', 'CCrmLiveFeedComponent', 'OnSonetLogCounterClear')
	->registerCompatible('socialnetwork', 'OnAfterSocNetLogCommentAdd', 'CCrmLiveFeed', 'OnAfterSocNetLogCommentAdd')
	->registerCompatible('main', 'OnAddRatingVote', 'CCrmLiveFeed', 'OnAddRatingVote')
	->registerCompatible('main', 'OnGetRatingContentOwner', 'CCrmLiveFeed', 'OnGetRatingContentOwner')
	->registerCompatible('im', 'OnGetMessageRatingVote', 'CCrmLiveFeed', 'OnGetMessageRatingVote')
	->registerCompatible('forum', 'OnAfterCommentAdd', 'CCrmLiveFeed', 'onAfterCommentAdd')
	->registerCompatible('imconnector', 'OnAddStatusConnector', '\Bitrix\Crm\SiteButton\Manager', 'onImConnectorChange')
	->registerCompatible('imconnector', 'OnUpdateStatusConnector', '\Bitrix\Crm\SiteButton\Manager', 'onImConnectorChange')
	->registerCompatible('imconnector', 'OnDeleteStatusConnector', '\Bitrix\Crm\SiteButton\Manager', 'onImConnectorChange')
	->registerCompatible('disk', 'onAfterDeleteFile', '\Bitrix\Crm\Integration\DiskManager', 'OnDiskFileDelete')
	->register('disk', 'onAfterDeleteAttachedObject', \Bitrix\Crm\Integration\DiskManager::class, 'onAfterDeleteAttachedObject')
	->registerCompatible('im', 'OnGetNotifySchema', 'CCrmNotifierSchemeType', 'PrepareNotificationSchemes')
	->registerCompatible('disk', 'onBuildAdditionalConnectorList', '\Bitrix\Crm\Integration\DiskManager', 'onBuildConnectorList')
	->registerCompatible('intranet', 'OnTransferEMailUser', '\Bitrix\Crm\Integration\Intranet\InviteDialog', 'onTransferEMailUser')
	->registerCompatible('main', 'OnMailEventMailChangeStatus', '\Bitrix\Crm\Integration\Main\EventHandler', 'onMailEventMailChangeStatus')
	->registerCompatible('main', 'OnMailEventMailChangeStatus', '\Bitrix\Crm\Integration\Main\EventHandler', 'onMailEventSendNotification')
	->registerCompatible('main', 'OnBeforeUserTypeAdd', '\Bitrix\Crm\Service\EventHandler', 'OnBeforeUserTypeAdd')
	->registerCompatible('main', 'OnBeforeUserTypeUpdate', '\Bitrix\Crm\Service\EventHandler', 'OnBeforeUserTypeUpdate')
	->register('main', 'OnAfterSetOption_~crm_webform_max_activated', '\Bitrix\Crm\WebForm\Form', 'onAfterSetOptionCrmWebFormMaxActivated')
	->register('mail', 'OnMessageObsolete', 'CCrmEMail', 'OnImapEmailMessageObsolete')
	->register('crm', 'OnActivityModified', 'CCrmEMail', 'OnActivityModified')
	->registerCompatible('crm', 'OnActivityDelete', 'CCrmEMail', 'OnActivityDelete')
	->registerCompatible('main', 'OnMailEventMailRead', 'CCrmEMail', 'OnOutgoingMessageRead')
	->registerCompatible('main', 'OnMailEventMailClick', 'CCrmEMail', 'OnOutgoingMessageClick')
	->register('sale', 'OnSalePsServiceProcessRequestBeforePaid', '\Bitrix\Crm\InvoiceTable', 'redeterminePaySystem')
	->register('sale', 'OnSaleGetHandlerDescription', '\CCrmPaySystem', 'getHandlerDescriptionEx')
	->register('iblock', 'OnIBlockPropertyBuildList', '\Bitrix\Crm\Integration\IBlockElementProperty', 'getUserTypeDescription')
	->registerCompatible('iblock', 'OnBeforeIBlockElementDelete', 'CCrmProduct', 'HandlerOnBeforeIBlockElementDelete')
	->registerCompatible('iblock', 'OnAfterIBlockElementDelete', 'CCrmProduct', 'HandlerOnAfterIBlockElementDelete')
	->registerCompatible('iblock', 'OnBeforeIBlockElementAdd', '\Bitrix\Crm\Config\State', 'handleBeforeIblockElementAdd')
	->registerCompatible('iblock', 'OnAfterIBlockElementAdd', '\Bitrix\Crm\Config\State', 'handleAfterIblockElementAdd')
	->registerCompatible('iblock', 'OnAfterIBlockElementDelete', '\Bitrix\Crm\Config\State', 'handleAfterIblockElementDelete')
	->register('catalog', 'Bitrix\Catalog\Product\Entity::OnAfterUpdate', '\CCrmProduct', 'handlerAfterProductUpdate')
	->register('crm', '\Bitrix\Crm\Preset::OnAfterAdd', '\Bitrix\Crm\EntityRequisite', 'onAfterPresetAdd')
	->register('crm', '\Bitrix\Crm\Preset::OnAfterUpdate', '\Bitrix\Crm\EntityRequisite', 'onAfterPresetUpdate')
	->register('crm', '\Bitrix\Crm\Preset::OnAfterDelete', '\Bitrix\Crm\EntityRequisite', 'onAfterPresetDelete')
	->register('socialnetwork', 'onUserProfileRedirectGetUrl', '\Bitrix\Crm\Integration\Socialnetwork', 'onUserProfileRedirectGetUrl')
	->register('main', 'OnUserConsentProviderList', '\Bitrix\Crm\Integration\UserConsent', 'onProviderList')
	->register('main', 'OnUserConsentDataProviderList', '\Bitrix\Crm\Integration\UserConsent', 'onDataProviderList')
	->register('main', 'OnAfterUserTypeAdd', '\Bitrix\Crm\UserField\UserFieldHistory', 'onAdd')
	->register('main', 'OnAfterUserTypeUpdate', '\Bitrix\Crm\UserField\UserFieldHistory', 'onUpdate')
	->register('main', 'OnAfterUserTypeDelete', '\Bitrix\Crm\UserField\UserFieldHistory', 'onDelete')
	->register('documentgenerator', 'onGetDataProviderList', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'getDataProviders')
	->register('documentgenerator', 'onModifyCustomFields', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onModifyCustomFields')
	->register('documentgenerator', 'onDeleteTemplate', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onDeleteTemplate')
	->register('documentgenerator', 'onCreateDocument', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onCreateDocument')
	->register('documentgenerator', 'onDocumentTransformationComplete', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onDocumentTransformationComplete')
	->register('documentgenerator', 'onUpdateDocument', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onUpdateDocument')
	->register('documentgenerator', '\Bitrix\DocumentGenerator\Model\Document::OnBeforeDelete', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onDeleteDocument')
	->register('documentgenerator', 'onPublicView', '\Bitrix\Crm\Integration\DocumentGeneratorManager', 'onPublicView')
	->register('main', 'onNumberGeneratorsClassesCollect', '\Bitrix\Crm\Integration\Numerator\QuoteUserQuotesNumberGenerator', 'onGeneratorClassesCollect')
	->register('main', 'onNumberGeneratorsClassesCollect', '\Bitrix\Crm\Integration\Numerator\QuoteIdNumberGenerator', 'onGeneratorClassesCollect')
	->register('main', 'onNumberGeneratorsClassesCollect', '\Bitrix\Crm\Integration\Numerator\InvoiceIdNumberGenerator', 'onGeneratorClassesCollect')
	->register('main', 'onNumberGeneratorsClassesCollect', '\Bitrix\Crm\Integration\Numerator\InvoiceUserInvoicesNumberGenerator', 'onGeneratorClassesCollect')
	->register('main', '\Bitrix\Main\Numerator\Model\Numerator::OnAfterAdd', '\Bitrix\Crm\Integration\Numerator\QuoteNumberCompatibilityManager', 'updateQuoteNumberType')
	->register('main', '\Bitrix\Main\Numerator\Model\Numerator::OnAfterUpdate', '\Bitrix\Crm\Integration\Numerator\QuoteNumberCompatibilityManager', 'updateQuoteNumberType')
	->register('main', 'OnAfterUserTypeAdd', 'CCrmRestEventDispatcher', 'onUserFieldAdd')
	->register('main', 'OnAfterUserTypeUpdate', 'CCrmRestEventDispatcher', 'onUserFieldUpdate')
	->register('main', 'OnAfterUserTypeDelete', 'CCrmRestEventDispatcher', 'onUserFieldDelete')
	->register('main', 'onAfterSetEnumValues', 'CCrmRestEventDispatcher', 'onUserFieldSetEnumValues')
	->register('sale', 'OnInitRegistryList', '\Bitrix\Crm\Order\Order', 'OnInitRegistryList')
	->register('sale', 'OnInitRegistryList', '\Bitrix\Crm\Invoice\Invoice', 'OnInitRegistryList')
	->register('main', 'onAfterSetEnumValues', '\Bitrix\Crm\Order\Matcher\FieldSynchronizer', 'onAfterSetEnumValues')
	->register('main', 'OnUserLoginExternal', '\Bitrix\Crm\Order\Buyer', 'onUserLoginExternalHandler')
	->register('main', 'OnBeforeUserAdd', '\Bitrix\Crm\Order\Buyer', 'onBeforeUserAddHandler')
	->register('main', 'OnBeforeUserUpdate', '\Bitrix\Crm\Order\Buyer', 'onBeforeUserUpdateHandler')
	->register('main', 'OnBeforeUserSendPassword', '\Bitrix\Crm\Order\Buyer', 'onBeforeUserSendPasswordHandler')
	->register('main', 'OnBeforeUserChangePassword', '\Bitrix\Crm\Order\Buyer', 'OnBeforeUserChangePasswordHandler')
	->register('main', 'OnBeforeSendUserInfo', '\Bitrix\Crm\Order\Buyer', 'OnBeforeSendUserInfoHandler')
	->register('sale', 'OnModuleUnInstall', '', 'CrmOnModuleUnInstallSale')
	->register('report', 'onReportCategoryCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onReportCategoriesCollect')
	->register('report', 'onReportsCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onReportHandlerCollect')
	->register('report', 'onReportViewCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onViewsCollect')
	->register('report', 'onDefaultBoardsCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onDefaultBoardsCollect')
	->register('report', 'onAnalyticPageCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onAnalyticPageCollect')
	->register('report', 'onAnalyticPageBatchCollect', '\Bitrix\Crm\Integration\Report\EventHandler', 'onAnalyticPageBatchCollect')
	->register('main', 'onAfterSetEnumValues', '\Bitrix\Crm\Synchronization\UserFieldEnumerationSynchronizer', 'onSetEnumerationValues')
	->register('main', 'OnAfterUserTypeUpdate', '\Bitrix\Crm\Synchronization\UserFieldLabelSynchronizer', 'onUserFieldUpdate')
	->register('main', 'OnAfterUserTypeUpdate', '\Bitrix\Crm\Attribute\FieldAttributeManager', 'onUserFieldUpdate')
	->register('main', 'OnAfterUserTypeDelete', '\Bitrix\Crm\Attribute\FieldAttributeManager', 'onUserFieldDelete')
	->register('im', 'OnChatUserAddEntityTypeCrm', '\Bitrix\Crm\Integration\Im\Chat', 'onAddChatUser')
	->register('im', 'OnAfterMessagesAdd', '\Bitrix\Crm\Integration\Im\Chat', 'OnAfterMessagesAdd')
	->register('im', 'OnAfterChatRead', '\Bitrix\Crm\Integration\Im\Chat', 'OnAfterChatRead')
	->register('im', 'OnRegisterExternalChatTypes', \Bitrix\Crm\V2\Internal\Integration\Im\SyncChatType::class, 'onRegisterType')
	->register('im', 'OnFilterUsersByAccessExternalChatCrmSync', \Bitrix\Crm\V2\Internal\Integration\Im\SyncChatType::class, 'onFilterUsersByAccess')
	->register('im', 'OnBeforeUsersAddExternalChatCrmSync', \Bitrix\Crm\V2\Internal\Integration\Im\SyncChatType::class, 'onBeforeUsersAdd')
	->register('im', 'OnBeforeCreateExternalChatCrmSync', \Bitrix\Crm\V2\Internal\Integration\Im\SyncChatType::class, 'onBeforeCreate')
	->register('call', 'onCallFinished', \Bitrix\Crm\V2\Internal\Integration\Call\SyncCallFinishedHandler::class, 'onCallFinished')
	->registerCompatible('im', 'OnChatRename', \Bitrix\Crm\V2\Internal\Integration\Im\SyncChatRenameHandler::class, 'onChatRename')
	->register('main', 'OnUISelectorGetProviderByEntityType', '\Bitrix\Crm\Integration\Main\UISelector\Handler', 'OnUISelectorGetProviderByEntityType')
	->register('main', 'OnUISelectorBeforeSave', '\Bitrix\Crm\Integration\Main\UISelector\Handler', 'OnUISelectorBeforeSave')
	->register('main', 'OnUISelectorFillLastDestination', '\Bitrix\Crm\Integration\Main\UISelector\Handler', 'OnUISelectorFillLastDestination')
	->register('location', 'onCurrentFormatCodeChanged', '\Bitrix\Crm\Integration\Location\Format', 'onCurrentFormatCodeChanged')
	->register('location', 'onInitialFormatCodeSet', '\Bitrix\Crm\Integration\Location\Format', 'onInitialFormatCodeSet')
	->register('iblock', 'onGetUrlBuilders', '\Bitrix\Crm\Product\Url\Registry', 'getBuilderList')
	->register('landing', '\Bitrix\Landing\Internals\Landing::OnBeforeDelete', '\Bitrix\Crm\Integration\Landing\EventHandler', 'onBeforeLandingDelete')
	->register('landing', 'onBeforeLandingRecycle', '\Bitrix\Crm\Integration\Landing\EventHandler', 'onBeforeLandingRecycle')
	->register('landing', 'onBeforeSiteRecycle', '\Bitrix\Crm\Integration\Landing\EventHandler', 'onBeforeSiteRecycle')
	->register('pull', 'onGetDependentModule', '\Bitrix\Crm\Integration\PullManager', 'onGetDependentModule')
	->register('main', 'onAfterSetEnumValues', '\Bitrix\Crm\Integration\Main\EventHandler', 'onAfterSetEnumValues')
	->register('main', 'OnAfterUserTypeDelete', '\Bitrix\Crm\Integration\Main\EventHandler', 'onAfterUserTypeDelete')
	->register('socialnetwork', 'onLogProviderGetContentId', '\Bitrix\Crm\Integration\Socialnetwork', 'onLogProviderGetContentId')
	->register('socialnetwork', 'onLogProviderGetProvider', '\Bitrix\Crm\Integration\Socialnetwork', 'onLogProviderGetProvider')
	->register('socialnetwork', 'onCommentAuxGetPostTypeList', '\Bitrix\Crm\Integration\Socialnetwork', 'onCommentAuxGetPostTypeList')
	->register('socialnetwork', 'onCommentAuxGetCommentTypeList', '\Bitrix\Crm\Integration\Socialnetwork', 'onCommentAuxGetCommentTypeList')
	->register('socialnetwork', 'onCommentAuxInitJs', '\Bitrix\Crm\Integration\Socialnetwork', 'onCommentAuxInitJs')
	->register('socialnetwork', 'onLogIndexGetContent', '\Bitrix\Crm\Integration\Socialnetwork\Log', 'onIndexGetContent')
	->register('voximplant', 'onCallRegisteredInCrm', '\Bitrix\Crm\Integration\VoxImplant\EventHandler', 'onCallRegisteredInCrm')
	->register('voximplant', 'onCallEnd', '\Bitrix\Crm\Integration\VoxImplant\EventHandler', 'onCallEnd')
	->register('recyclebin', 'OnModuleSurvey', '\Bitrix\Crm\Integration\Recyclebin\RecyclingManager', 'OnModuleSurvey')
	->register('recyclebin', 'onAdditionalDataRequest', '\Bitrix\Crm\Integration\Recyclebin\RecyclingManager', 'onAdditionalDataRequest')
	->register('rest', 'OnRestApplicationConfigurationImport', '\Bitrix\Crm\Integration\Rest\Configuration\Controller', 'onImport')
	->register('rest', 'OnRestApplicationConfigurationExport', '\Bitrix\Crm\Integration\Rest\Configuration\Controller', 'onExport')
	->register('rest', 'OnRestApplicationConfigurationClear', '\Bitrix\Crm\Integration\Rest\Configuration\Controller', 'onClear')
	->register('rest', 'OnRestApplicationConfigurationEntity', '\Bitrix\Crm\Integration\Rest\Configuration\Controller', 'getEntityList')
	->register('rest', 'OnRestApplicationConfigurationGetManifest', '\Bitrix\Crm\Integration\Rest\Configuration\Manifest', 'getList')
	->register('rest', 'OnRestApplicationConfigurationGetManifestSetting', '\Bitrix\Crm\Integration\Rest\Configuration\Controller', 'onManifestSetting')
	->register('rest', 'OnRestApplicationConfigurationFinish', '\Bitrix\Crm\Integration\Rest\Configuration\ConfigChecker', 'onFinish')
	->register('rest', 'onRestAppDelete', '\Bitrix\Crm\Integration\Rest\EventHandler', 'onRestAppDelete')
	->register('crm', '\Bitrix\Crm\WebForm\Internals\Form::OnAfterAdd', '\Bitrix\Crm\Order\TradingPlatform\WebForm', 'onWebFormAdd')
	->register('crm', '\Bitrix\Crm\WebForm\Internals\Form::OnAfterUpdate', '\Bitrix\Crm\Order\TradingPlatform\WebForm', 'onWebFormUpdate')
	->register('crm', '\Bitrix\Crm\WebForm\Internals\Form::OnAfterDelete', '\Bitrix\Crm\Order\TradingPlatform\WebForm', 'onWebFormDelete')
	->register('crm', '\Bitrix\Crm\Model\Dynamic\Type::OnAfterAdd', '\Bitrix\Crm\Order\TradingPlatform\DynamicEntity', 'onEntityAdd')
	->register('crm', '\Bitrix\Crm\Model\Dynamic\Type::OnAfterUpdate', '\Bitrix\Crm\Order\TradingPlatform\DynamicEntity', 'onEntityUpdate')
	->register('crm', '\Bitrix\Crm\Model\Dynamic\Type::OnAfterDelete', '\Bitrix\Crm\Order\TradingPlatform\DynamicEntity', 'onEntityDelete')
	->register('sale', 'OnCheckCollateDocuments', '\Bitrix\Crm\Order\EventsHandler\Check', 'OnCheckCollateDocuments')
	->register('sale', 'OnBeforeSalePaymentEntitySaved', '\Bitrix\Crm\Order\EventsHandler\Payment', 'OnBeforeSalePaymentEntitySaved')
	->register('sale', 'OnSaleShipmentEntitySaved', '\Bitrix\Crm\Order\EventsHandler\Shipment', 'OnSaleShipmentEntitySaved')
	->register('sale', 'OnBeforeSaleShipmentDeleted', '\Bitrix\Crm\Order\EventsHandler\Shipment', 'OnBeforeSaleShipmentDeleted')
	->register('sale', 'OnSaleShipmentDeleted', '\Bitrix\Crm\Order\EventsHandler\Shipment', 'OnSaleShipmentDeleted')
	->register('sale', 'onSalePsBeforeInitiatePay', '\Bitrix\Crm\Order\EventsHandler\PaySystem', 'onSalePsBeforeInitiatePay')
	->register('sale', 'onComponentSaleOrderCheckoutPaymentPayAction', '\Bitrix\Crm\Order\EventsHandler\SaleOrderCheckout', 'onPaymentPayAction')
	->register('sale', 'onComponentSaleOrderCheckoutPrepareJsonData', '\Bitrix\Crm\Order\EventsHandler\SaleOrderCheckout', 'onPrepareJsonData')
	->register('sale', 'OnBeforeSalePaymentEntitySaved', '\Bitrix\Crm\Terminal\EventsHandler\Payment', 'onBeforeSalePaymentEntitySaved')
	->register('sale', 'OnSalePaymentEntitySaved', '\Bitrix\Crm\Terminal\EventsHandler\Payment', 'onSalePaymentEntitySaved')
	->register('sale', 'OnSalePaymentEntityDeleted', '\Bitrix\Crm\Terminal\EventsHandler\Payment', 'onSalePaymentEntityDeleted')
	->register('sale', 'OnCheckCollateDocuments', '\Bitrix\Crm\Terminal\EventsHandler\Check', 'onCheckCollateDocuments')
	->register('location', 'AddressOnUpdate', '\Bitrix\Crm\EntityAddress', 'onLocationAddressUpdate')
	->register('location', 'AddressOnDelete', '\Bitrix\Crm\EntityAddress', 'onLocationAddressDelete')
	->register('sale', 'onSalePsInitiatePayError', '\Bitrix\Crm\Order\EventsHandler\PaySystem', 'onSalePsInitiatePayError')
	->register('intranet', 'onBuildBindingMenu', '\Bitrix\Crm\Integration\Intranet\BindingMenu', 'onBuildBindingMenu')
	->register('intranet', 'onBuildBindingMap', '\Bitrix\Crm\Integration\Intranet\BindingMenu', 'onBuildBindingMap')
	->register(
		'intranet',
		'onInitSummaryProviders',
		\Bitrix\Crm\Integration\Intranet\AnnualSummary\EventHandler::class,
		'onInitClosedDealsSummaryProvider',
	)
	->register('main', 'onGetUserFieldTypeFactory', '\Bitrix\Crm\Service\EventHandler', 'onGetUserFieldTypeFactory')
	->register('messageservice', 'OnMessageSuccessfullySent', '\Bitrix\Crm\Activity\Provider\Sms', 'onMessageSent')
	->register('messageservice', 'OnMessageSuccessfullySent', '\Bitrix\Crm\Activity\Provider\WhatsApp', 'onMessageSent')
	->register('messageservice', 'OnMessageSuccessfullySent', '\Bitrix\Crm\Activity\Provider\Telegram', 'onMessageSent')
	->register('messageservice', 'messageUpdated', '\Bitrix\Crm\Activity\Provider\Sms', 'onMessageStatusUpdated')
	->register('messageservice', 'messageUpdated', '\Bitrix\Crm\Activity\Provider\WhatsApp', 'onMessageStatusUpdated')
	->register('messageservice', 'messageUpdated', '\Bitrix\Crm\Activity\Provider\Telegram', 'onMessageStatusUpdated')
	->register('notifications', 'onMessageSuccessfullyEnqueued', '\Bitrix\Crm\Activity\Provider\Notification', 'onMessageSent')
	->register('notifications', 'onMessageSuccessfullyUpdated', '\Bitrix\Crm\Activity\Provider\Notification', 'onMessageStatusUpdated')
	->register('sale', 'OnDeliveryRequestCreated', '\Bitrix\Crm\Activity\Provider\Delivery', 'onDeliveryRequestCreated')
	->register('sale', 'OnDeliveryRequestDeleted', '\Bitrix\Crm\Activity\Provider\Delivery', 'onDeliveryRequestDeleted')
	->register('sale', 'OnDeliveryRequestMessageReceived', '\Bitrix\Crm\Order\EventsHandler\DeliveryRequest', 'OnMessageReceived')
	->register('sale', 'OnDeliveryRequestMessageReceived', '\Bitrix\Crm\Timeline\DeliveryController', 'onMessageReceived')
	->register('sale', 'OnNeedDeliveryRecipientContact', '\Bitrix\Crm\Order\EventsHandler\Delivery', 'onNeedRecipientContactData')
	->register('imopenlines', 'OnAfterImopenlineActiveChange', '\Bitrix\Crm\SiteButton\Manager', 'onAfterImopenlineActiveChange')
	->register('imopenlines', 'OnImopenlineDelete', '\Bitrix\Crm\SiteButton\Manager', 'onImopenlineDelete')
	->register('imopenlines', 'OnImOpenLineRegisteredInCrm', '\Bitrix\Crm\Integration\ImOpenLines\EventHandler', 'OnImOpenLineRegisteredInCrm')
	->register('imopenlines', 'OnChatFinish', '\Bitrix\Crm\Integration\ImOpenLines\EventHandler', 'OnChatFinish')
	->register('imopenlines', 'OnOperatorTransfer', '\Bitrix\Crm\Integration\ImOpenLines\EventHandler', 'OnOperatorTransfer')
	->register('catalog', 'Bitrix\Catalog\Model\Price::OnAfterUpdate', '\Bitrix\Crm\WebForm\Manager', 'onCatalogPriceAfterUpdate')
	->register('catalog', 'DocumentCard:onCollectRightColumnContent', '\Bitrix\Crm\Integration\Catalog\DocumentCardTimeline', 'onCollectRightColumnContent')
	->register('catalog', 'OnDocumentAdd', '\Bitrix\Crm\Integration\Catalog\DocumentCardTimeline', 'onDocumentCreate')
	->register('catalog', 'OnDocumentUpdate', '\Bitrix\Crm\Integration\Catalog\DocumentCardTimeline', 'onDocumentUpdate')
	->register('catalog', 'DocumentCard:onConductFailureAfterSave', '\Bitrix\Crm\Integration\Catalog\DocumentCardTimeline', 'onConductFailureAfterSave')
	->register('sale', 'OnSaleOrderSaved', '\Bitrix\Crm\Order\EventsHandler\BasketReservation', 'OnSaleOrderSaved')
	->register('sale', '\Bitrix\Sale\Reservation\Internals\BasketReservation::OnAfterDelete', '\Bitrix\Crm\Order\EventsHandler\BasketReservation', 'onAfterDelete')
	->register('crm', 'OnBeforeCrmDealDelete', '\Bitrix\Crm\Order\EventsHandler\Deal', 'onBeforeCrmDealDelete')
	->register('sale', 'OnSaleShipmentEntitySaved', '\Bitrix\Crm\Integration\Sale\ShipmentDocumentAnalytics', 'onSaleShipmentEntitySaved')
	->register('sale', 'OnSaleShipmentEntitySaved', '\Bitrix\Crm\Integration\Sale\ShipmentDocumentTimeline', 'onSaleShipmentEntitySaved')
	->register('crm', 'OnBeforeCrmDealProductRowsSave', '\Bitrix\Crm\Order\EventsHandler\Deal', 'OnBeforeCrmDealProductRowsSave')
	->register('crm', 'OnAfterCrmDealProductRowsSave', '\Bitrix\Crm\Order\EventsHandler\Deal', 'OnAfterCrmDealProductRowsSave')
	->register('sale', 'OnSalePaymentEntitySaved', '\Bitrix\Crm\Reservation\EventsHandler\Payment', 'OnSalePaymentEntitySaved')
	->register('bitrix24', 'onFeedbackCollectorCheckCanRun', '\Bitrix\Crm\Integration\Bitrix24\FeedbackCollector', 'onFeedbackCollectorCheckCanRun')
	->register('sale', 'OnReservationSettingsBuild', '\Bitrix\Crm\Integration\Sale\Reservation\Event\ReservationSettingsBuildEventHandler', 'OnReservationSettingsBuild')
	->register('catalog', 'onGetContractorsProvider', '\Bitrix\Crm\Integration\Catalog\EventHandler', 'onGetContractorsProviderEventHandler')
	->register('catalog', 'onGetContractorsConverter', '\Bitrix\Crm\Integration\Catalog\EventHandler', 'onGetContractorsConverterEventHandler')
	->registerCompatible('catalog', 'OnBeforeCatalogStoreDelete', '\Bitrix\Crm\Integration\Catalog\EventHandler', 'onBeforeCatalogStoreDelete')
	->register('catalog', 'onAfterCatalogRolePermissionSave', '\CCrmSaleHelper', 'updateShopAccess')
	->register('calendar', 'onSharedCrmActions', '\Bitrix\Crm\Integration\Calendar\CalendarSharingTimeline', 'onSharedCrmActions')
	->register('ai', 'onQueueJobExecute', '\Bitrix\Crm\Integration\AI\EventHandler', 'onQueueJobExecute')
	->register('ai', 'onQueueJobFail', '\Bitrix\Crm\Integration\AI\EventHandler', 'onQueueJobFail')
	->register('ai', 'onTuningLoad', '\Bitrix\Crm\Integration\AI\EventHandler', 'onTuningLoad')
	->register('ai', '\Bitrix\AI\Model\History::OnBeforeAdd', '\Bitrix\Crm\Integration\AI\EventHandler', 'onBeforeAiHistoryAdd')
	->register('ui', 'onUIFormResetScope', '\Bitrix\Crm\Component\EntityDetails\Config\Scope', 'onUIFormResetScope')
	->register('ui', 'onUIFormSetScope', '\Bitrix\Crm\Component\EntityDetails\Config\Scope', 'onUIFormSetScope')
	->register(
		'ui',
		'onUIFormConfigurationChange',
		\Bitrix\Crm\Component\EntityDetails\CardView\ConfigurationChangeHandler::class,
		'onChange',
	)
	->register('sale', 'onSalePsBeforeInitiatePay', '\Bitrix\Crm\Terminal\EventsHandler\OnSalePsBeforeInitiatePay', 'handle')
	->register('main', 'OnAfterSetOption_def_mycompany_id', '\Bitrix\Crm\Requisite\EntityLink', 'clearMyCompanyCache')
	->register('biconnector', 'onBIConnectorDataSources', '\Bitrix\Crm\Integration\BiConnector\EventHandler', 'onBIConnectorDataSources')
	->register('bizproc', 'onAfterWorkflowKill', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onAfterWorkflowKill')
	->register('bizproc', 'onGetDocumentType', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onGetDocumentType')
	->register('bizproc', 'onWorkflowCommentAdded', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onWorkflowCommentAdded')
	->register('bizproc', 'onWorkflowCommentDeleted', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onWorkflowCommentDeleted')
	->register('bizproc', 'onWorkflowAllCommentViewed', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onWorkflowAllCommentViewed')
	->register('bizproc', 'onGetDocumentFieldTypes', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onGetDocumentFieldTypes')
	->register('bizproc', 'onGetExternalNodesDirs', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onGetExternalNodesDirs')
	->register('bizproc', 'onCollectStartableProcesses', 'Bitrix\Crm\Integration\BizProc\EventHandler', 'onCollectStartableProcesses')
	->register('rest', 'OnUserFieldPlacementPrepareParams', '\Bitrix\Crm\Integration\Rest\EventHandler', 'onUserFieldPlacementPrepareParams')
	->register('rest', 'onSubscriptionRenew', '\Bitrix\Crm\Integration\Rest\EventHandler', 'onSubscriptionRenew')
	->register('booking', 'onBookingAdd', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onBookingAdd')
	->register('booking', 'onBookingUpdate', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onBookingUpdate')
	->register('booking', 'onBookingDelete', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onBookingDelete')
	->register('booking', 'onWaitListItemAdd', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onWaitListItemAdd')
	->register('booking', 'onWaitListItemUpdate', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onWaitListItemUpdate')
	->register('booking', 'onWaitListItemDelete', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onWaitListItemDelete')
	->register('intranet', 'onLicenseHasChanged', '\Bitrix\Crm\RepeatSale\AgentsManager', 'onLicenseHasChanged')
	->register('booking', 'onBookingStatusUpdated', '\Bitrix\Crm\Integration\Booking\EventHandler', 'onBookingStatusUpdated')
	->register('ui', 'onRichTextUserFieldGetCopilotOptions', '\Bitrix\Crm\Integration\UI\UserField\RichTextCopilotProvider', 'onGetCopilotOptions')
	->register('intranet', 'onAfterUserFire', '\Bitrix\Crm\Copilot\CallAssessment\Summary\FiredRecipientHandler', 'onAfterUserFire')
	->registerCompatible(
		'crm',
		'OnAfterCrmDealAdd',
		\Bitrix\Crm\Ads\Pixel\ConversionEventTriggers\Vk\DealTrigger::class,
		'onDealChangeStage',
	)
	->registerCompatible(
		'crm',
		'OnAfterCrmDealUpdate',
		\Bitrix\Crm\Ads\Pixel\ConversionEventTriggers\Vk\DealTrigger::class,
		'onDealChangeStage',
	)
	->registerCompatible(
		'crm',
		'OnAfterCrmLeadAdd',
		\Bitrix\Crm\Ads\Pixel\ConversionEventTriggers\Vk\LeadTrigger::class,
		'onLeadStageChange',
	)
	->registerCompatible(
		'crm',
		'OnAfterCrmLeadUpdate',
		\Bitrix\Crm\Ads\Pixel\ConversionEventTriggers\Vk\LeadTrigger::class,
		'onLeadStageChange',
	)
	->register(
		'crm',
		'onSiteFormFilled',
		\Bitrix\Crm\Ads\Pixel\ConversionEventTriggers\Vk\WebFormFillHandler::class,
		'handle',
	)
	->register(
		'main',
		'OnAfterUserTypeDelete',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\Ai\UserFieldLifecycleHandler::class,
		'onAfterUserTypeDelete',
	)
	->registerCompatible(
		'main',
		'OnAfterUserUpdate',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\SystemField\AddresseeLifecycleHandler::class,
		'onAfterUserUpdate',
	)
	->registerCompatible(
		'main',
		'OnAfterUserDelete',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\SystemField\AddresseeLifecycleHandler::class,
		'onAfterUserDelete',
	)
	->register(
		'humanresources',
		'OnNodeDeleted',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\SystemField\AddresseeLifecycleHandler::class,
		'onNodeDeleted',
	)
	->register(
		'main',
		'Bitrix\DocumentGenerator\Controller\Document::onAfterAction',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\DocumentGenerator\DocumentListHandler::class,
		'onAfterAction',
	)
	->register(
		'main',
		'Bitrix\DocumentGenerator\Controller\Document::onBeforeAction',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\DocumentGenerator\DocumentListHandler::class,
		'onBeforeAction',
	)
	->register(
		'main',
		'Bitrix\DocumentGenerator\Controller\DataProvider::onAfterAction',
		\Bitrix\Crm\V2\Infrastructure\EventHandler\DocumentGenerator\ProviderFieldsHandler::class,
		'onAfterAction',
	)
;

$mode = $migration->context()->getDatabaseUpdateMode();

if ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleInstall)
{
	RegisterModuleDependences('main', 'OnApplicationsBuildList', 'crm', '\Bitrix\Crm\Integration\Application', 'OnApplicationsBuildList', 100, 'modules/crm/lib/integration/application.php');
	RegisterModuleDependences('main', 'OnAfterRegisterModule', 'main', 'crm', 'InstallUserFields', 100, '/modules/crm/install/index.php');
}
elseif ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleUninstall)
{
	UnRegisterModuleDependences('main', 'OnApplicationsBuildList', 'crm', '\Bitrix\Crm\Integration\Application', 'OnApplicationsBuildList', 'modules/crm/lib/integration/application.php');
	UnRegisterModuleDependences('main', 'OnAfterRegisterModule', 'main', 'crm', 'InstallUserFields', '/modules/crm/install/index.php');
}
