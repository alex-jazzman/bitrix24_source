<?php

use Bitrix\Mail\Helper\Config\Feature;
use Bitrix\Mail\Message;
use Bitrix\Main\Engine\UrlManager;
use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

	\Bitrix\Main\UI\Extension::load([
		'ui.icons.b24',
		'ui.icon-set.outline',
		'ui.viewer',
	]);
\CJSCore::Init("loader");

Loc::loadMessages(dirname(__DIR__) . '/.default/__body.php');
Loc::loadMessages(__FILE__);

if (IsModuleInstalled('disk'))
{
	\Bitrix\Main\Page\Asset::getInstance()->addCss('/bitrix/js/disk/css/legacy_uf_common.css');
}

/** @var array $arParams */
/** @var array $arResult */
/** @global \CMain $APPLICATION */
/** @global \CUser $USER */
/** @var \CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var \CMailClientMessageViewComponent $component */
/** @var array $message */
/** @var bool $hasAccessToMessageDelete */

$renderVueLegacySeeds = isset($renderVueLegacySeeds) && $renderVueLegacySeeds === true;
$mailboxAvatar = (array)($arResult['MAILBOX_AVATAR'] ?? []);
$mailboxAvatarUrl = (
	(int)($mailboxAvatar['mailboxId'] ?? 0) === (int)($message['MAILBOX_ID'] ?? 0)
	&& is_string($mailboxAvatar['url'] ?? null)
	&& $mailboxAvatar['url'] !== ''
)
	? $mailboxAvatar['url']
	: null
;

// An outgoing letter sent through a personal identity carries an address of its own, and the avatar of
// the mailbox belongs to the mailbox address alone.
$senderRepresentsMailbox = !empty($message['__is_outcome'])
	&& (string)($message['SENDER_EMAIL'] ?? '') !== ''
	&& strcasecmp((string)$message['SENDER_EMAIL'], (string)($message['__email'] ?? '')) === 0
;

$replyTo = array_merge($message['__to'], $message['__reply_to']);
$replyTo = array_filter($replyTo, function($item) use ($message) {
	return $item['email'] !== $message['__email'];
});
$selectedRecipients = $message['__is_outcome'] ? $message['__to'] : $message['__reply_to'];
$replyCC = $message['__cc'];

$datetimeFormat = \Bitrix\Main\Loader::includeModule('intranet') ? \CIntranetUtils::getCurrentDatetimeFormat() : false;
$datetimeFormatted = \CComponentUtil::getDateTimeFormatted(
	($message['INTERNALDATE'] ?? $message['FIELD_DATE'])->getTimestamp()+\CTimeZone::getOffset(),
	$datetimeFormat,
	\CTimeZone::getOffset()
);
$readDatetimeFormatted = !empty($message['READ_CONFIRMED']) && $message['READ_CONFIRMED']
	? \CComponentUtil::getDateTimeFormatted(
		$message['READ_CONFIRMED']->getTimestamp()+\CTimeZone::getOffset(),
		$datetimeFormat,
		\CTimeZone::getOffset()
	) : null;
$messageBodySender = reset($message['__from']) ?: [];
$messageBodyTitle = Loc::getMessage('MAIL_MESSAGE_BODY_TITLE', [
	'#SENDER#' => $messageBodySender['name'] ?: $messageBodySender['email'],
]);


$isCrmEnabled = ($arResult['CRM_ENABLE'] === 'Y');

$isAjaxBody = isset($message['IS_AJAX_BODY_SANITIZE']) && $message['IS_AJAX_BODY_SANITIZE'];
$messageId = (int)$message['ID'];
$messageControlElementId = "mail-msg-view-control-$messageId";
$bodyElementId = "mail_msg_{$messageId}_body";
$fastReplyElementId = "mail-msg-fast-reply-$messageId";
$bodyLoaderElementId = "mail-msg-body-loader-$messageId";
$bodyDownloadLink = UrlManager::getInstance()
	->createByBitrixComponent($this->getComponent(), 'downloadHtmlBody', ['id' => $messageId]);
$warningWaitElementId = "mail-msg-warning-top-wait-$messageId";
$warningFailElementId = "mail-msg-warning-top-fail-$messageId";
$bodyLoaderMaxTime = ini_get('max_execution_time') ?: 60;
$fileRefreshButtonId = "mail_msg_{$messageId}_refresh_files_button";
$senderAvatarParams = array_merge(
	!empty($arResult['avatarParams'][$message['SENDER_EMAIL']])
		? $arResult['avatarParams'][$message['SENDER_EMAIL']]
		: [],
	[
		'avatarSize' => 40,
		'imageUrl' => $senderRepresentsMailbox ? $mailboxAvatarUrl : null,
	],
);
$senderAvatar = Feature::isSenderAvatarAvailable()
	? (array)($senderAvatarParams['senderAvatarByMessageId'][$messageId] ?? [])
	: []
;
if (empty($senderAvatarParams['imageUrl']) && !empty($senderAvatar['IMAGE_URL']))
{
	$senderAvatarParams['imageUrl'] = (string)$senderAvatar['IMAGE_URL'];
}
$senderAvatarParams['testId'] = 'mail-message-view-sender-avatar';
$renderBindLink = static function (array $item): string
{
	return sprintf(
		'<a href="%s" class="mail-additional-item-value" onclick="%s" data-testid="mail-message-view-binding">%s</a>',
		htmlspecialcharsbx($item['href']),
		empty($item['onclick']) ? '' : htmlspecialcharsbx($item['onclick']),
		htmlspecialcharsbx($item['title'])
	);
};
?>
<div class="mail-msg-view-border-bottom">
	<?php if (!$renderVueLegacySeeds): ?>
	<div class="mail-msg-view-header <? if ($arParams['LOADED_FROM_LOG'] == 'Y'): ?> mail-msg-view-header-clickable mail-msg-view-item-open<? endif ?>">
		<span class="mail-msg-view-header-userpic" aria-hidden="true">
			<? $APPLICATION->includeComponent(
				'bitrix:mail.contact.avatar',
				'',
				$senderAvatarParams,
				null,
				array(
					'HIDE_ICONS' => 'Y',
				)
			); ?>
		</span>
		<span class="mail-msg-view-header-info">
			<span class="mail-msg-view-sender-block">
				<div class="mail-msg-view-sender">
					<? $__from = reset($message['__from']); ?>
					<a class="mail-msg-view-sender-name js-mailto-link" href="mailto:<?=htmlspecialcharsbx($__from['email']) ?>"
						data-testid="mail-message-view-sender-name"
						<? if ($__from['name']): ?>title="<?=htmlspecialcharsbx($__from['email']) ?>"<? endif ?>
						aria-label="<?=htmlspecialcharsbx(Loc::getMessage('MAIL_MESSAGE_NEW_FROM')) ?>: <?=htmlspecialcharsbx($__from['name'] ?: $__from['email']) ?>"><?
						echo htmlspecialcharsbx($__from['name'] ?: $__from['email']);
					?></a>
					<? if (!empty($__from['name']) && !empty($__from['email']) && $__from['name'] != $__from['email']): ?>
						<a class="mail-msg-view-sender-email js-mailto-link" href="mailto:<?=htmlspecialcharsbx($__from['email']) ?>"
							data-testid="mail-message-view-sender-email"><?
							echo htmlspecialcharsbx($__from['email']);
						?></a>
					<? endif ?>
				</div>
				<div class="mail-msg-view-date <? if ($arParams['LOADED_FROM_LOG'] == 'Y'): ?> mail-msg-view-arrow<? endif ?>">
					<span>
						<?=Loc::getMessage(
							$message['__is_outcome'] ? 'MAIL_MESSAGE_SENT' : 'MAIL_MESSAGE_RECEIVED',
							array('#DATETIME#' => $datetimeFormatted)
						) ?><!--
						--><? if ($message['__is_outcome'] && $message['OPTIONS']['trackable']): ?>,
							<span class="read-confirmed-datetime">
								<? if (!empty($readDatetimeFormatted)): ?>
									<?=Loc::getMessage('MAIL_MESSAGE_READ_CONFIRMED', array('#DATETIME#' => $readDatetimeFormatted)) ?>
								<? else: ?>
									<?=Loc::getMessage('MAIL_MESSAGE_READ_AWAITING') ?>
								<? endif ?>
							</span>
						<? endif ?>
					</span>
				</div>
				<? if ($arParams['LOADED_FROM_LOG'] == 'Y'): ?>
					<button type="button" class="mail-msg-view-collapse-btn" data-testid="mail-message-view-collapse" aria-expanded="true" aria-label="<?=Loc::getMessage('MAIL_MESSAGE_COLLAPSE') ?>"></button>
				<? endif ?>
			</span>
			<div class="mail-msg-view-rcpt-wrapper">
				<?

				$prepareRcpt = function($field) use (&$message, &$arResult, $mailboxAvatarUrl)
				{
					$result = array();

					foreach (\Bitrix\Mail\Helper\Message::parseAddressList($field) as $item)
					{
						$address = new \Bitrix\Main\Mail\Address($item);
						$isAddressValid = $address->validate();
						$email = $isAddressValid ? trim($address->getEmail()) : null;
						$avatarParams =
							$isAddressValid && !empty($arResult['avatarParams'][$email])
								? $arResult['avatarParams'][$email]
								: ['avatarSize' => 23]
						;
						$title = $item;
						if ($isAddressValid)
						{
							$name = \Bitrix\Mail\Message::stripQuotes($address->getName());
							if ($name === '' || strcasecmp($name, $email) === 0)
							{
								$name = !empty($avatarParams['name']) ? $avatarParams['name'] : $email;
							}
							$title = $name;
							$avatarParams['name'] = $name;
							$avatarParams['email'] = $email;
							if (
								empty($avatarParams['mailContact']['FILE_ID'])
								&& (
									empty($avatarParams['mailContact']['ICON']['COLOR'])
									|| empty($avatarParams['mailContact']['ICON']['INITIALS'])
								)
							)
							{
								$avatarParams['mailContact']['ICON'] = \Bitrix\Mail\Helper\MailContact::getIconData($email, $name);
							}
							$representsMailbox = !$message['__is_outcome']
								&& $email !== ''
								&& strcasecmp($email, (string)($message['__email'] ?? '')) === 0
							;
							if ($representsMailbox && $mailboxAvatarUrl !== null)
							{
								$avatarParams['imageUrl'] = $mailboxAvatarUrl;
							}
							elseif (Feature::isSenderAvatarAvailable() && !empty($avatarParams['senderAvatarImageUrl']))
							{
								$avatarParams['imageUrl'] = (string)$avatarParams['senderAvatarImageUrl'];
							}
						}
						$result[] = array(
							'URL' => $isAddressValid ? sprintf('mailto:%s', $email) : null,
							'TITLE' => $title,
							'AVATAR_PARAMS' => $avatarParams,
							'HREF_TITLE' => $isAddressValid ? $email : $item,
							'IMAGE' => $address->getEmail() == $message['__email'] ? $arResult['USER_IMAGE'] : '',
						);
					}

					return $result;
				};

				$rcpt = array(
					Loc::getMessage('MAIL_MESSAGE_RCPT') => $prepareRcpt($message['FIELD_TO']),
					Loc::getMessage('MAIL_MESSAGE_RCPT_CC') => $prepareRcpt($message['FIELD_CC']),
					Loc::getMessage('MAIL_MESSAGE_RCPT_BCC') => $prepareRcpt($message['FIELD_BCC']),
				);

				?>
				<? $k = 0; ?>
				<? foreach ($rcpt as $type => $list): ?>
					<? if (!empty($list)): ?>
						<? $count = count($list); ?>
						<? $limit = $count > ($k > 0 ? 2 : 4) ? ($k > 0 ? 1 : 3) : $count; ?>
						<span style="display: flex; align-items: center; margin-right: 5px; ">
							<span class="mail-msg-view-rcpt-list"><?=$type ?>:</span>
							<? foreach ($list as $item): ?>
								<? if ($limit == 0): ?>
								<button type="button" class="mail-msg-view-rcpt-more" data-testid="mail-message-view-recipients-toggle"
									aria-expanded="false" aria-controls="mail-message-view-recipients-<?= (int)$message['ID'] ?>-<?= (int)$k ?>">
										<?=Loc::getMessage('MAIL_MESSAGE_RCPT_MORE', array('#NUM#' => $count)) ?>
									</button>
								<span class="mail-msg-view-rcpt-list-hidden" id="mail-message-view-recipients-<?= (int)$message['ID'] ?>-<?= (int)$k ?>">
								<? endif ?>
								<span class="mail-msg-view-rcpt-block mail-msg-list-cell-flex" data-testid="mail-message-view-recipient">
									<?
										$params = $item['AVATAR_PARAMS'];
										// for using initials from DB, not from message field
										if (isset($params['mailContact']))
										{
											unset($params['name'], $params['email']);
										}
										$APPLICATION->includeComponent(
											'bitrix:mail.contact.avatar',
											'',
											$params,
											null,
											array(
												'HIDE_ICONS' => 'Y',
											)
										);
									?>
									<? if ($item['URL']): ?>
										<a class="mail-msg-view-rcpt-link js-mailto-link"
											data-testid="mail-message-view-recipient-email"
											href="<?=htmlspecialcharsbx($item['URL']) ?>"
											title="<?= htmlspecialcharsbx($item['HREF_TITLE']); ?>"
											aria-label="<?=htmlspecialcharsbx($type) ?>: <?=htmlspecialcharsbx($item['TITLE']) ?>"
											target="_blank"><?=htmlspecialcharsbx($item['TITLE']) ?></a>
									<? else: ?>
										<span class="mail-msg-view-rcpt"><?=htmlspecialcharsbx($item['TITLE']) ?></span>
									<? endif ?>
								</span>
								<? $count--; $limit--; ?>
							<? endforeach ?>
							<? if ($limit < -1): ?></span><? endif ?>
						</span>
						<? $k++; ?>
					<? endif ?>
				<? endforeach ?>
			</div>
			<?php endif; ?>
			<? if (($arParams['LOADED_FROM_LOG'] ?? null) !== 'Y' && !empty($message['BIND_LINKS'])): ?>
				<div id="mail-msg-additional-block" class="mail-additional mail-msg-bind-chips" data-testid="mail-message-view-bindings">
					<div class="mail-additional-inner">
						<div class="mail-additional-options">
							<div class="mail-additional-options-inner">
								<? foreach ((array) $message['BIND_LINKS'] as $typeTitle => $linksList): ?>
									<? if (!empty($linksList)): ?>
										<div class="mail-additional-item">
											<div class="mail-additional-item-name-block">
												<span class="mail-additional-item-name"><?=htmlspecialcharsbx($typeTitle) ?></span>
											</div>
											<div class="mail-additional-item-value-block">
												<?=join('', array_map($renderBindLink, (array) $linksList)) ?>
											</div>
										</div>
									<? endif ?>
								<? endforeach ?>
							</div>
						</div>
					</div>
				</div>
			<? endif ?>
			<?php if (!$renderVueLegacySeeds): ?>
		</span>
	</div>
	<?php endif; ?>

	<? if (!$message['hideMailControlPanel']): ?>
		<div class="mail-msg-view-control-wrapper"
			 id="<?= htmlspecialcharsbx($messageControlElementId) ?>"
			<?php if($isAjaxBody): ?> style="display:none" <?php endif; ?>>
			<div class="mail-msg-view-control-block">
					<button type="button" class="mail-msg-view-control mail-msg-view-control-reply js-msg-view-control-reply" data-testid="mail-message-view-reply"><?=Loc::getMessage('MAIL_MESSAGE_BTN_REPLY') ?></button>
					<button type="button" class="mail-msg-view-control mail-msg-view-control-replyall js-msg-view-control-replyall" data-testid="mail-message-view-reply-all"><?=Loc::getMessage('MAIL_MESSAGE_BTN_REPLY_All') ?></button>
					<button type="button" class="mail-msg-view-control mail-msg-view-control-forward js-msg-view-control-forward" data-testid="mail-message-view-forward"><?=Loc::getMessage('MAIL_MESSAGE_BTN_FWD') ?></button>
					<div class="mail-msg-view-control-more-wrapper">
					<button type="button" class="mail-msg-view-control mail-msg-view-control-more" data-testid="mail-message-view-more" aria-expanded="false" aria-controls="mail-message-view-more-menu-<?= (int)$message['ID'] ?>"><?=Loc::getMessage('MAIL_MESSAGE_BTN_MORE') ?></button>
					<div class="mail-msg-view-control-more-menu" id="mail-message-view-more-menu-<?= (int)$message['ID'] ?>" hidden>
					<button type="button" class="mail-msg-view-control mail-msg-view-control-discuss js-msg-view-control-discuss js-mail-discuss-in-chat"
						 data-testid="mail-message-view-discuss" data-message-id="<?= (int)$message['ID'] ?>"><?=Loc::getMessage('MAIL_MESSAGE_DISCUSS_IN_CHAT_BTN') ?></button>
				<? if (!empty($renderLabelControl)): ?>
					<button type="button" class="mail-msg-view-control mail-msg-view-control-label"
						 data-role="mail-label-assign"
							 data-testid="mail-message-view-labels"
						 aria-haspopup="dialog"
						 aria-expanded="false"
						 data-uid-key="<?= htmlspecialcharsbx($arResult['MESSAGE_UID_KEY']) ?>"
						 data-label-ids="<?= htmlspecialcharsbx(\Bitrix\Main\Web\Json::encode($arResult['MESSAGE_LABEL_IDS'] ?? [])) ?>"><?=Loc::getMessage('MAIL_MESSAGE_BTN_LABELS') ?></button>
				<? endif ?>
				<? if ($message['__access_level'] == 'full'): ?>
						<button type="button" class="mail-msg-view-control mail-msg-view-control-skip js-msg-view-control-skip" data-testid="mail-message-view-unbind"
						<? if (!preg_grep('/CRM_ACTIVITY-\d+/', $message['BIND']) || !$isCrmEnabled): ?> style="display: none; "<? endif ?>><?=Loc::getMessage('MAIL_MESSAGE_BTN_SKIP') ?></button>
					<? if (!$message['__is_outcome'] && !$message['isSpam']): ?>
							<button type="button" class="mail-msg-view-control mail-msg-view-control-spam js-msg-view-control-spam" data-testid="mail-message-view-spam"><?=Loc::getMessage('MAIL_MESSAGE_BTN_SPAM') ?></button>
					<? endif ?>
						<? if ($hasAccessToMessageDelete): ?>
						<button type="button" class="mail-msg-view-control mail-msg-view-control-delete js-msg-view-control-delete" data-testid="mail-message-view-delete"
						<? if ($message['isTrash']): ?> data-is-trash="true" <? endif; ?>><?=Loc::getMessage('MAIL_MESSAGE_BTN_DEL') ?></button>
						<? endif ?>
					<? endif ?>
					</div>
					</div>
			</div>
		</div>
	<? endif; ?>

	<? if (!$renderVueLegacySeeds && $message['isSyncError']):?>
		<div class="ui-alert ui-alert-warning mail-message-alert-warning">
		<span class="ui-alert-message">
			<? if (
				isset($message['MAILBOX'])
				&& isset($message['MAILBOX']['URI'])
				&& isset($message['MAILBOX']['HOST'])
			):?>
				<?=Loc::getMessage('MAIL_MESSAGE_WARNING_GO_TO_MAILBOX', [
					'#LINK#' => sprintf(
						'<a href="%s" target="_blank" data-testid="mail-message-view-mailbox-link">%s</a>',
						htmlspecialcharsbx($message['MAILBOX']['URI']),
						htmlspecialcharsbx($message['MAILBOX']['HOST'])
					),
				])?>
			<? else: ?>
				<?=Loc::getMessage('MAIL_MESSAGE_WARNING_SYNC_ERROR');?>
			<? endif; ?>
		</span>
		</div>
	<? endif; ?>
	<?php if ($isAjaxBody): ?>
		<div class="ui-alert ui-alert-warning" id="<?= htmlspecialcharsbx($warningWaitElementId) ?>">
			<div class="ui-alert-message">
				<?= Loc::getMessage('MAIL_MESSAGE_WARNING_BODY_LOAD_WAIT', [
					'[download_link]' => '<a href="' . $bodyDownloadLink . '" target="_blank" '
						. 'data-testid="mail-message-view-html-download-wait">',
					'[/download_link]' => '</a>',
				]) ?>
			</div>
			<div class="mail-message-alert-progress" id="<?= htmlspecialcharsbx($bodyLoaderElementId) ?>"></div>
		</div>
		<div class="ui-alert ui-alert-default"
			id="<?= htmlspecialcharsbx($warningFailElementId) ?>"
			style="display:none">
			<span class="ui-alert-message">
				<?= Loc::getMessage('MAIL_MESSAGE_WARNING_BODY_LOAD_FAIL', [
					'[download_link]' => '<a href="' . $bodyDownloadLink . '" target="_blank" '
						. 'data-testid="mail-message-view-html-download-fail">',
					'[/download_link]' => '</a>',
				]) ?>
			</span>
			<span class="ui-alert-close-btn"></span>
		</div>
	<?php endif; ?>

	<div
		id="mail_msg_<?=$message['ID'] ?>_body"
		class="mail-msg-view-body"
		data-message-id="<?= (int)$message['ID'] ?>"
		data-message-body-title="<?= htmlspecialcharsbx((string)$messageBodyTitle) ?>"
		data-message-body-title-template="<?= htmlspecialcharsbx((string)Loc::getMessage('MAIL_MESSAGE_BODY_TITLE')) ?>"
		data-use-ajax="<?= $isAjaxBody ? '1' : '0' ?>"
		<?php if (!$isAjaxBody): ?>
			data-message-html="<?= htmlspecialcharsbx($message['MESSAGE_HTML'] ?? '') ?>"
		<?php endif; ?>
	></div>

</div>

<?php
$diskFiles = $message['__diskFiles'] ?? [];
$ajaxAttachmentElementId = '';
?>
<?php
$attachmentsView = (string)(
	\CUserOptions::getOption('mail', 'read_form', ['attachments_view' => 'tile'])['attachments_view'] ?? 'tile'
);
if (!in_array($attachmentsView, ['tile', 'list'], true))
{
	$attachmentsView = 'tile';
}
?>
<?php if (!empty($message['__files']) || !empty($message['OPTIONS']['attachments'])) : ?>
<div class="mail-msg-view-file-block mail-msg-view-border-bottom"
	data-attachments-view="<?= htmlspecialcharsbx($attachmentsView) ?>">
	<div class="mail-msg-view-file-text"><?=getMessage('MAIL_MESSAGE_ATTACHES') ?>:</div>
	<?php
	if (empty($message['__files']) && !empty($message['OPTIONS']['attachments']))
	{
		$ajaxAttachmentElementId = 'bx-mail-message-ajax-attachment-'. ((int)$message['ID']);
	}
	?>
	<div class="mail-msg-view-file-inner"
		<?php if($ajaxAttachmentElementId): ?> id="<?=htmlspecialcharsbx($ajaxAttachmentElementId)?>" <?php endif; ?>>
		<?php
		if (!empty($message['__files']))
		{
				include __DIR__ . '/__files.php';
		}
		?>
	</div>
</div>
<?php endif; ?>


<? if (!$message['hideFastReplyPanel']):?>
		<button type="button" class="mail-msg-view-reply-panel mail-msg-view-border-bottom js-msg-view-reply-panel"
			 data-testid="mail-message-view-quick-reply"
		 id="<?= htmlspecialcharsbx($fastReplyElementId) ?>"
		<?php if($isAjaxBody): ?> style="display:none" <?php endif; ?>>
		<div class="ui-icon-set --edit-m mail-msg-view-reply-panel-icon" aria-hidden="true"></div>
		<span class="mail-msg-view-reply-panel-text"><?=Loc::getMessage('MAIL_MESSAGE_REPLY_Q') ?></span>
	</button>
<? endif; ?>

<?
$formId = sprintf('mail_msg_reply_%u_form', $message['ID']);

$actionUrl = '/bitrix/services/main/ajax.php?c=bitrix%3Amail.client&action=sendMessage&mode=ajax';
$formQuoteFieldName = 'data[message]';

?>
<form action="<?= $actionUrl ?>" method="POST"
	class="mail-msg-view-border-bottom" id="<?=htmlspecialcharsbx($formId) ?>"
	data-testid="mail-message-view-quick-reply-form" style="display: none; margin-top: 10px; ">
	<?=bitrix_sessid_post() ?>
	<input type="hidden" name="data[IN_REPLY_TO]" value="<?=htmlspecialcharsbx($message['MSG_ID']) ?>">
	<input type="hidden" name="data[MAILBOX_ID]" value="<?=$message['MAILBOX_ID'] ?>">
	<?

	$inlineFiles = array();
	// there is no replace, only filling $inlineFiles array
	preg_replace_callback(
		'#(\?|&)__bxacid=(n?\d+)#i',
		function ($matches) use (&$inlineFiles)
		{
			$inlineFiles[] = $matches[2];
			return $matches[0];
		},
		$message['BODY_HTML']
	);
	$messageQuote = '';
	if (isset($message['MESSAGE_HTML']) && $message['MESSAGE_HTML'] && !$isAjaxBody)
	{
		$messageQuote = Message::wrapTheMessageWithAQuote(
			$message['MESSAGE_HTML'],
			$message['SUBJECT'],
			$message['FIELD_DATE'],
			$message['__from'],
			$message['__to'],
			$message['__cc'],
			true
		);
	}

    $attachedFiles = array_intersect(array_column($diskFiles, 'id'), $inlineFiles);

	$APPLICATION->includeComponent(
		'bitrix:main.mail.form', '',
		array(
			'VERSION' => 2,
			'FORM_ID' => $formId,
			'LAYOUT_ONLY' => true,
			'SUBMIT_AJAX' => true,
			'FOLD_QUOTE' => true,
			'FOLD_FILES' => true,
			'USE_SIGNATURES' => true,
			'USE_CALENDAR_SHARING' => true,
			'COPILOT_PARAMS' => $arResult['COPILOT_PARAMS'],
			'CONTEXT_NAME' => 'MAIL',
			'REPLY_FIELD_TO_JSON' => Message::getSelectedRecipientsForDialog($replyTo)->toJsObject(),
			'REPLY_FIELD_CC_JSON' => Message::getSelectedRecipientsForDialog($replyCC)->toJsObject(),
			'SELECTED_RECIPIENTS_JSON' => Message::getSelectedRecipientsForDialog($selectedRecipients)->toJsObject(),
			'FIELDS' => array(
				array(
					'name'     => 'data[from]',
					'senderIdName' => 'data[SENDER_ID]',
					'mailboxIdName' => 'data[SENDER_MAILBOX_ID]',
					'mailboxId' => (int)$message['MAILBOX_ID'],
					'title'    => Loc::getMessage('MAIL_MESSAGE_NEW_FROM'),
					'type'     => 'from',
					'value'    => $message['__email'],
					'isFormatted' => true,
					'required' => true,
					'folded'   => true,
				),
				array(
					'name'        => 'data[to]',
					'title'       => Loc::getMessage('MAIL_MESSAGE_NEW_TO'),
					'placeholder' => Loc::getMessage('MAIL_MESSAGE_NEW_ADD_RCPT'),
					'type'        => 'rcpt',
					'required' => true,
				),
				array(
					'name'        => 'data[cc]',
					'title'       => Loc::getMessage('MAIL_MESSAGE_NEW_CC'),
					'placeholder' => Loc::getMessage('MAIL_MESSAGE_NEW_ADD_RCPT'),
					'type'        => 'rcpt',
					'folded'      => false,
				),
				array(
					'name'        => 'data[bcc]',
					'title'       => Loc::getMessage('MAIL_MESSAGE_NEW_BCC'),
					'placeholder' => Loc::getMessage('MAIL_MESSAGE_NEW_ADD_RCPT'),
					'type'        => 'rcpt',
					'folded'      => true,
				),
				array(
					'name'        => 'data[subject]',
					'title'       => Loc::getMessage('MAIL_MESSAGE_NEW_SUBJECT'),
					'placeholder' => Loc::getMessage('MAIL_MESSAGE_NEW_SUBJECT_PH'),
					'value'       => preg_replace(
						sprintf('/^(%s:\s*)?/i', preg_quote('Re')),
						sprintf('%s: ', 'Re'),
						$message['SUBJECT']
					),
					'folded'      => true,
				),
				array(
					'name'   => $formQuoteFieldName,
					'type'   => 'editor',
					'value'  => $messageQuote,
					'height' => 100,
				),
				array(
					'name'  => 'data[__diskfiles]',
					'type'  => 'files',
					'value' => $attachedFiles,
				),
			),
			'BUTTONS' => array(
				'submit' => array(
					'class' => 'ui-btn-primary',
					'title' => Loc::getMessage('MAIL_MESSAGE_NEW_SEND'),
				),
				'cancel' => array(
					'title' => Loc::getMessage('MAIL_MESSAGE_NEW_CANCEL'),
				),
			),
		)
	);

	?>

</form>

<script>

// Read by the switch of the attachment view and by the menu of letter actions: both are built on the client
BX.message({
	MAIL_MESSAGE_ACTIONS_MORE: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ACTIONS_MORE')) ?>',
	MAIL_MESSAGE_ATTACHMENTS_VIEW: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ATTACHMENTS_VIEW')) ?>',
	MAIL_MESSAGE_ATTACHMENTS_VIEW_TILE: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ATTACHMENTS_VIEW_TILE')) ?>',
	MAIL_MESSAGE_ATTACHMENTS_VIEW_LIST: '<?=\CUtil::jsEscape(Loc::getMessage('MAIL_MESSAGE_ATTACHMENTS_VIEW_LIST')) ?>'
});

var mailto = function (event)
{
	var pathNew = '<?=\CUtil::jsEscape($arParams['PATH_TO_MAIL_MSG_NEW']) ?>'
		|| BXMailMessageController.options.pathNew;
	top.BX.SidePanel.Instance.open(
		BX.util.add_url_param(
			pathNew,
			{
				id: <?=intval($message['MAILBOX_ID']) ?>,
				email: this.email
			}
		),
		{
<?php
// The width is passed explicitly: intranet binds a rule of its own to this very address and wins as
// the earlier one, so a rule of ours would never be reached.
?>
			width: <?=\Bitrix\Mail\Helper\Config\Feature::isComposeRedesignAvailable() ? 820 : 960 ?>,
			cacheable: false,
			loader: 'create-mail-loader'
		}
	);

	BX.PreventDefault(event);
};

var emailLinks = BX.findChildrenByClassName(BX('mail-msg-view-details-<?=intval($message['ID']) ?>'), 'js-mailto-link', true);
for (var i in emailLinks)
{
	if (!emailLinks.hasOwnProperty(i))
		continue;

	if (emailLinks[i].href)
	{
		var matches = emailLinks[i].href.match(/^mailto:(.+)/);
		if (matches && matches[1])
		{
			BX.bind(emailLinks[i], 'click', mailto.bind({email: matches[1]}));
		}
	}
}

try
{
	top.BX.SidePanel.Instance.getSliderByWindow(window).closeLoader();
}
catch (err) {}

BX.ready(function()
{
	var message = new BXMailMessage({
		messageId: <?=intval($message['ID']) ?>,
		mailboxId: <?= (int)$message['MAILBOX_ID'] ?>,
		formId: '<?=\CUtil::jsEscape($formId) ?>'
	});

	var mailView = new BXMailView({
		mailboxId: <?= (int)$message['MAILBOX_ID'] ?>,
		messageId: <?= (int)$message['ID'] ?>,
		isAjaxBody: <?= (int)$isAjaxBody ?>,
		formId: '<?= CUtil::JSescape($formId) ?>',
		messageBodyElementId: '<?= CUtil::JSescape($bodyElementId) ?>',
		bodyLoaderElementId: '<?= CUtil::JSescape($bodyLoaderElementId) ?>',
		bodyLoaderMaxTime: <?= (int)$bodyLoaderMaxTime ?>,
		mailUfMessageToken: '<?= CUtil::JSescape((string)($_REQUEST['mail_uf_message_token'] ?? '')) ?>',
		ajaxAttachmentElementId: '<?= CUtil::JSescape($ajaxAttachmentElementId) ?>',
		quoteFieldName: '<?= CUtil::JSescape($formQuoteFieldName) ?>',
		messageControlElementId: '<?= CUtil::JSescape($messageControlElementId) ?>',
		fastReplyElementId: '<?= CUtil::JSescape($fastReplyElementId) ?>',
		warningWaitElementId: '<?= CUtil::JSescape($warningWaitElementId) ?>',
		warningFailElementId: '<?= CUtil::JSescape($warningFailElementId) ?>',
		pathNew: '<?= CUtil::JSescape((string)($arParams['PATH_TO_MAIL_MSG_NEW'] ?? '')) ?>',
		composeSliderWidth: <?= \Bitrix\Mail\Helper\Config\Feature::isComposeRedesignAvailable() ? 820 : 960 ?>,
		bxMailMessage: message,
		fileRefreshButtonId: '<?= CUtil::JSescape($fileRefreshButtonId) ?>',
		analyticsSource: '<?= \CUtil::JSEscape($arResult['ANALYTICS']['SOURCE'] ?? 'mail') ?>',
	});
});

</script>
