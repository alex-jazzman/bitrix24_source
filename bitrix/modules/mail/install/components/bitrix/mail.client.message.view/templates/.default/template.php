<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Mail\Helper;
use Bitrix\UI\Toolbar\Facade\Toolbar;
use Bitrix\Main\Web\Uri;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arParams */
/** @var array $arResult */
/** @global \CMain $APPLICATION */

\Bitrix\Main\UI\Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'ui.icons.b24',
	'ui.alerts',
	'ui.notification',
	'ui.sidepanel.page-swapper',
	'pull.client',
	'mail.message-body',
	'mail.client.action.discuss-in-chat',
	'mail.migration-state',
]);
if (!empty($arResult['LABELS_ENABLED']))
{
	\Bitrix\Main\UI\Extension::load(['mail.label.core', 'mail.label.view-button']);
}
\Bitrix\UI\Toolbar\Facade\Toolbar::deleteFavoriteStar();

// The labels of the message follow its subject: the subject is the page title, so they go right
// after it. Putting a label on the message stays with the action panel, which is where the rest of
// what can be done to a message lives.
if (!empty($arResult['LABELS_ENABLED']))
{
	$labelChips = '';
	foreach (($arResult['MESSAGE_LABELS'] ?? []) as $label)
	{
		$labelName = (string)($label['name'] ?? '');
		if ($labelName === '')
		{
			continue;
		}

		$labelChips .= '<span class="mail-msg-view-title-label" title="' . htmlspecialcharsbx($labelName, ENT_QUOTES) . '">'
			. '<span class="mail-label-color-indicator --'
			. \Bitrix\Mail\Internal\Service\Label\LabelColor::resolve((string)($label['color'] ?? ''))->value
			. '" aria-hidden="true"></span>'
			. '<span class="mail-msg-view-title-label-text">' . htmlspecialcharsbx($labelName) . '</span>'
			. '</span>';
	}

	\Bitrix\UI\Toolbar\Facade\Toolbar::addAfterTitleHtml(
		'<span class="mail-msg-view-title-labels" data-testid="mail-label-view-title-labels">'
		. $labelChips
		. '</span>'
	);
}

$bodyClass = $APPLICATION->getPageProperty('BodyClass', false);
$APPLICATION->setPageProperty('BodyClass', trim(sprintf('%s %s', $bodyClass, 'pagetitle-toolbar-field-view pagetitle-mail-view')));

$emailsLimitToSendMessage = Helper\LicenseManager::getEmailsLimitToSendMessage();

$message = $arResult['MESSAGE'];
$sendError = $arResult['SEND_ERROR'] ?? null;
if ($sendError instanceof \Bitrix\Main\Error)
{
	\Bitrix\Main\UI\Extension::load(['ui.system.alert']);
}
$renderLabelControl = !empty($arResult['LABELS_ENABLED']);
$hasAccessToMessageDelete = Helper\MailAccess::hasUserAccessToMessageDeletion();

$migrationWatchMailboxId = (int)($message['MAILBOX_ID'] ?? 0);
if ($migrationWatchMailboxId > 0 && \Bitrix\Main\Loader::includeModule('pull'))
{
	global $USER;
	\CPullWatch::add((int)$USER->getId(), 'mail_mailbox_' . $migrationWatchMailboxId);
}

$source = $_REQUEST['source'];
$openedSource = null;
if ($source)
{
	$openedSource = Helper\AnalyticsHelper::getAnalyticsSourceByType($source) ?? $source;
}

$urlParams = [
	'IFRAME' => $_REQUEST['IFRAME'],
	'IFRAME_TYPE' => $_REQUEST['IFRAME_TYPE'],
];

if ($openedSource)
{
	$urlParams['source'] = $openedSource;
}

ob_start();
?>

<div class="pagetitle-container mail-pagetitle-flexible-space"></div>
<div class="mail-msg-header-group">
	<? if (!empty($message['BIND_LINKS']) && !empty(@array_merge(...array_values((array)$message['BIND_LINKS'])))): ?>
		<button type="button" class="mail-msg-header-control-item mail-msg-header-control-select" id="mail-msg-additional-switch" aria-expanded="false">
			<span class="mail-msg-header-control-text"><?=Loc::getMessage('MAIL_MESSAGE_EXT_BLOCK_LINK') ?></span>
			<span class="mail-msg-header-control-triangle"></span>
		</button>
	<? endif ?>
	<div id="header-page-swapper-container" style="padding: 0 8px"></div>
	<? $APPLICATION->includeComponent(
		'bitrix:mail.message.actions',
		'',
		array(
			'MESSAGE' => $message,
			'PATH_TO_USER_TASKS_TASK' => $arParams['PATH_TO_USER_TASKS_TASK'],
		)
	); ?>
</div>

<?php Toolbar::addRightCustomHtml(ob_get_clean()); ?>

<?php if ($sendError instanceof \Bitrix\Main\Error): ?>
	<div class="mail-msg-send-error" id="mail-msg-send-error" role="alert" data-testid="mail-message-view-send-error"></div>
<?php endif ?>

<script>
BX.ready(function ()
{
	BXMailMessageController.init({
		messageId: <?=intval($message['ID']) ?>,
		ajaxUrl: '/bitrix/services/main/ajax.php?c=<?=rawurlencode($this->__component->getName()) ?>&mode=class',
		pageSize: <?=intval($arParams['PAGE_SIZE']) ?>,
		<? if (isset($_REQUEST['mail_uf_message_token']) && is_string($_REQUEST['mail_uf_message_token'])): ?>
			mail_uf_message_token: '<?=\CUtil::jsEscape($_REQUEST['mail_uf_message_token']) ?>',
		<? endif ?>
		pathNew: '<?=\CUtil::jsEscape((string)(new Uri($arParams['~PATH_TO_MAIL_MSG_NEW']))->addParams($urlParams)) ?>',
		pathList: '<?=\CUtil::jsEscape(\CComponentEngine::makePathFromTemplate(
			$arParams['~PATH_TO_MAIL_MSG_LIST'],
			array(
				'id' => $message['MAILBOX_ID'],
			)
		)) ?>'
	});

	<?php if ($sendError instanceof \Bitrix\Main\Error): ?>
	(function (host, text)
	{
		var renderLegacyAlert = function ()
		{
			var alert = document.createElement('div');
			alert.className = 'ui-alert ui-alert-danger';
			var message = document.createElement('span');
			message.className = 'ui-alert-message';
			message.textContent = text;
			alert.append(message);
			host.replaceChildren(alert);
		};

		var SystemAlert = BX.UI && BX.UI.System && BX.UI.System.Alert;
		if (!SystemAlert || !SystemAlert.Alert)
		{
			renderLegacyAlert();

			return;
		}

		try
		{
			host.replaceChildren(new SystemAlert.Alert({
				design: SystemAlert.AlertDesign.tintedAlert,
				content: text,
			}).render());
		}
		catch (error)
		{
			renderLegacyAlert();
		}
	})(BX('mail-msg-send-error'), '<?= \CUtil::jsEscape($sendError->getMessage()) ?>');
	<?php endif ?>

	<?php if (!empty($arResult['LABELS_ENABLED'])): ?>
	BX.Mail.Label.ViewButton.ViewLabelButton.init();
	<?php endif; ?>

	BX.bind(
		BX('mail-msg-additional-switch'),
		'click',
		function ()
		{
			var switchBtn = BX('mail-msg-additional-switch');
			var block = BX('mail-msg-additional-block');

			if (block.offsetHeight > 0 && !BX.hasClass(block, 'mail-msg-close-animation'))
			{
				switchBtn.setAttribute('aria-expanded', 'false');

				block.style.maxHeight = (block.offsetHeight*1.5)+'px';
				block.style.transition = 'max-height .12s ease-in';

				setTimeout(function () {
					block.style.display = 'none';
				}, 120);
				block.offsetHeight;
				block.style.maxHeight = '0px';

				BX.removeClass(block, 'mail-msg-show-animation');
				BX.addClass(block, 'mail-msg-close-animation');
			}
			else
			{
				switchBtn.setAttribute('aria-expanded', 'true');

				BX.removeClass(block, 'mail-msg-close-animation');
				BX.addClass(block, 'mail-msg-show-animation');

				block.style.display = '';
				block.style.transition = '';
				block.style.maxHeight = '';
			}
		}
	);
});
</script>

<?
$renderBindLink = function ($item)
{
	return sprintf(
		'<a href="%s" class="mail-additional-item-value" onclick="%s">%s</a>',
		htmlspecialcharsbx($item['href']),
		empty($item['onclick']) ? '' : htmlspecialcharsbx($item['onclick']),
		htmlspecialcharsbx($item['title'])
	);
};

?>

<div id="mail-msg-additional-block" class="mail-additional" style="display: none; ">
	<div class="mail-additional-inner">
		<div class="mail-additional-title-block">
			<span class="mail-additional-title"><?=Loc::getMessage('MAIL_MESSAGE_EXT_BLOCK_TITLE') ?></span>
		</div>
		<div class="mail-additional-options">
			<div class="mail-additional-options-inner">
				<? foreach ((array) $message['BIND_LINKS'] as $typeTitle => $linksList): ?>
					<? if (!empty($linksList)): ?>
						<div class="mail-additional-item">
							<div class="mail-additional-item-name-block">
								<span class="mail-additional-item-name"><?=htmlspecialcharsbx($typeTitle) ?></span>
							</div>
							<div class="mail-additional-item-value-block">
								<?=join(', ', array_map($renderBindLink, (array) $linksList)) ?>
							</div>
						</div>
					<? endif ?>
				<? endforeach ?>
			</div>
		</div>
	</div>
</div>

<div class="mail-msg-view-wrapper" tabindex="-1" data-uid-key="<?= htmlspecialcharsbx($arResult['MESSAGE_UID_KEY']); ?>">

	<div class="mail-msg-view-log-separator"
		style="margin-bottom: 1px; <? if (count($arResult['LOG']['A']) < $arParams['PAGE_SIZE']): ?> display: none; <? endif ?>">
		<button type="button" class="mail-msg-view-log-more mail-msg-view-log-more-a"><?=Loc::getMessage('MAIL_MESSAGE_LOG_MORE') ?></button>
	</div>

	<?

	$list = $arResult['LOG']['A'];
	include __DIR__ . '/__log.php';

	?>

	<div style="display: none; "></div>
	<?php if (isset($arResult['iCalEvent'])): ?>
	 <div class="mail-msg-view-header-set ical-event-container">
		<div class="mail-msg-view-header-set-info">
			<div class="mail-msg-view-header-set-icon"></div>
			<div class="mail-msg-view-header-set-param">
				<div class="mail-msg-view-header-set-title">
					<?php echo Loc::getMessage('MAIL_MESSAGE_ICAL_INVITATION'), ': ', $arResult['iCalEvent']['NAME']; ?>
				</div>
				<div class="mail-msg-view-header-set-prev">
					<?php echo FormatDateFromDB($arResult['iCalEvent']['DATE_FROM'], 'D, d F Y'); ?>
				</div>
			</div>
		</div>
		<div
			class="mail-msg-view-header-set-controls ical-event-control"
			data-messageid="<?php echo intval($message['ID']) ?>"
		>
		</div>
	</div>
	<?php endif ?>
	<div class="mail-msg-view-details" data-id="<?=intval($message['ID']) ?>"
		id="mail-msg-view-details-<?=intval($message['ID']) ?>">
		<? include __DIR__ . '/__body.php'; ?>
	</div>

	<?

	$list = $arResult['LOG']['B'];
	include __DIR__ . '/__log.php';

	?>

	<div class="mail-msg-view-log-separator"
		style="margin-top: 1px; <? if (count($arResult['LOG']['B']) < $arParams['PAGE_SIZE']): ?> display: none; <? endif ?>">
		<button type="button" class="mail-msg-view-log-more mail-msg-view-log-more-b"><?=Loc::getMessage('MAIL_MESSAGE_LOG_MORE') ?></button>
	</div>

</div>

<script>

	<?php if (!empty($arResult['ANALYTICS'])): ?>
	(() => {
		const analyticsData = {
			tool: 'mail',
			category: 'mail_operations',
			event: 'mail_view',
			type: 'mail',
			c_section: '<?= \CUtil::JSEscape($arResult['ANALYTICS']['SOURCE']) ?>',
		}

		if (analyticsData.c_section === 'mail')
		{
			const slider = BX.SidePanel.Instance.getTopSlider();
			if (slider)
			{
				const c_sub_section = slider.getData().get('analytics')?.source_dir || null;
				if (c_sub_section)
				{
					analyticsData.c_sub_section = c_sub_section.toLowerCase();
				}
			}
		}

		BX.UI.Analytics.sendData(analyticsData);
	})();
	<?php endif;?>

BX.message({
	EMAILS_LIMIT_TO_SEND_MESSAGE: '<?=$emailsLimitToSendMessage?>',
	// Read by the three entry points into a reply: with the redesign on they open the compose panel
	// instead of the form built into this screen.
	MAIL_COMPOSE_REDESIGN_ENABLED: <?=Helper\Config\Feature::isComposeRedesignAvailable() ? 'true' : 'false' ?>,
	MAIL_MESSAGE_AJAX_ERROR: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_AJAX_ERROR')) ?>',
	MAIL_MESSAGE_NEW_TARIFF_RESTRICTION: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_NEW_TARIFF_RESTRICTION', ['#COUNT#'=> $emailsLimitToSendMessage])) ?>',
	MAIL_MESSAGE_NEW_EMPTY_RCPT: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_NEW_EMPTY_RCPT')) ?>',
	MAIL_MESSAGE_NEW_UPLOADING: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_NEW_UPLOADING')) ?>',
	MAIL_MESSAGE_MAX_SIZE: <?=Helper\Message::getMaxAttachedFilesSize() ?>,
	MAIL_MESSAGE_MAX_SIZE_EXCEED: '<?=\CUtil::jsEscape(Loc::getMessage(
		'MAIL_MESSAGE_MAX_SIZE_EXCEED',
		['#SIZE#' => \CFile::formatSize(Helper\Message::getMaxAttachedFilesSizeAfterEncoding(),1)]
	)) ?>',
	MAIL_MESSAGE_READ_CONFIRMED_SHORT: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_READ_CONFIRMED_SHORT')) ?>',
	MAIL_MESSAGE_DELETE_CONFIRM: '<?=\CUtil::jsEscape(Loc::getMessage('CRM_ACT_EMAIL_DELETE_CONFIRM')) ?>',
	MAIL_MESSAGE_SPAM_CONFIRM: '<?=\CUtil::jsEscape(Loc::getMessage('CRM_ACT_EMAIL_SPAM_CONFIRM')) ?>',
	MAIL_MESSAGE_LIST_CONFIRM_DELETE: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_CONFIRM_DELETE')) ?>',
	MAIL_MESSAGE_LIST_CONFIRM_DELETE_BTN: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_CONFIRM_DELETE_BTN')) ?>',
	MAIL_MESSAGE_LIST_CONFIRM_TITLE: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_CONFIRM_TITLE')) ?>',
	MAIL_MESSAGE_LIST_CONFIRM_CANCEL_BTN: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_CONFIRM_CANCEL_BTN')) ?>',
	MAIL_MESSAGE_SEND_SUCCESS: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_SEND_SUCCESS')) ?>',
	MAIL_MESSAGE_LIST_NOTIFY_ADDED_TO_CRM: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_NOTIFY_ADDED_TO_CRM')) ?>',
	MAIL_MESSAGE_LIST_NOTIFY_ADD_TO_CRM_ERROR: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_NOTIFY_ADD_TO_CRM_ERROR')) ?>',
	MAIL_MESSAGE_LIST_NOTIFY_EXCLUDED_FROM_CRM: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_LIST_NOTIFY_EXCLUDED_FROM_CRM')) ?>',
	MAIL_MESSAGE_ICAL_NOTIFY_ACCEPT: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ICAL_NOTIFY_ACCEPT')) ?>',
	MAIL_MESSAGE_ICAL_NOTIFY_REJECT: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ICAL_NOTIFY_REJECT')) ?>',
	MAIL_MESSAGE_ICAL_NOTIFY_ERROR: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ICAL_NOTIFY_ERROR')) ?>'
});

BX.bindDelegate(document.body, 'click', {className: 'ical-event-control-button'}, function ()
{
	var messageId = this.parentNode.dataset.messageid;
	var action = this.dataset.action;
	var button = this;

	button.classList.add('ui-btn-wait');

	BX.ajax.runComponentAction('bitrix:mail.client', 'ical', {
		mode: 'ajax',
		data: {messageId, action}
	}).then(
		function ()
		{
			button.classList.remove('ui-btn-wait');
			notify(BX.message(action === 'cancelled' ? 'MAIL_MESSAGE_ICAL_NOTIFY_REJECT' : 'MAIL_MESSAGE_ICAL_NOTIFY_ACCEPT'));
		},
		function ()
		{
			button.classList.remove('ui-btn-wait');
			notify(BX.message('MAIL_MESSAGE_ICAL_NOTIFY_ERROR'));
		}
	);
});

function notify(message)
{
	top.BX.UI.Notification.Center.notify({
		autoHideDelay: 2000,
		content: message
	});
}

</script>
