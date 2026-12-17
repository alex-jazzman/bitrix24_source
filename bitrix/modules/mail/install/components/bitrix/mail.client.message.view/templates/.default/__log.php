<?php

use Bitrix\Mail\Helper\Config\Feature;
use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

$logMailboxAvatar = (array)($arResult['MAILBOX_AVATAR'] ?? []);
$isSenderAvatarAvailable = Feature::isSenderAvatarAvailable();
$getLogAvatarUrl = static function (array $item) use ($arResult, $logMailboxAvatar, $isSenderAvatarAvailable): string
{
	$senderEmail = (string)($item['SENDER_EMAIL'] ?? '');
	// The avatar of the mailbox belongs to its own address, as in the header of the opened letter.
	if (!empty($item['__is_outcome']))
	{
		$isMailboxAddress = $senderEmail !== ''
			&& strcasecmp($senderEmail, (string)($item['__email'] ?? '')) === 0
			&& (int)($logMailboxAvatar['mailboxId'] ?? 0) === (int)($item['MAILBOX_ID'] ?? 0)
		;

		return $isMailboxAddress ? (string)($logMailboxAvatar['url'] ?? '') : '';
	}

	$avatarParams = (array)($arResult['avatarParams'][$senderEmail] ?? []);
	$url = $isSenderAvatarAvailable
		? (string)($avatarParams['senderAvatarByMessageId'][(int)$item['ID']]['IMAGE_URL'] ?? '')
		: ''
	;
	$fileId = (int)($avatarParams['mailContact']['FILE_ID'] ?? 0);
	if ($url === '' && $fileId > 0)
	{
		$image = \CFile::resizeImageGet($fileId, ['width' => 64, 'height' => 64], BX_RESIZE_IMAGE_EXACT, false);
		$url = is_array($image) ? (string)($image['src'] ?? '') : '';
	}

	return $url;
};

foreach ($list as $item)
{
	$logAvatarUrl = $getLogAvatarUrl($item);
	$datetimeFormat = \Bitrix\Main\Loader::includeModule('intranet') ? \CIntranetUtils::getCurrentDatetimeFormat() : false;
	$datetimeFormatted = \CComponentUtil::getDateTimeFormatted(
		($item['INTERNALDATE'] ?? $item['FIELD_DATE'])->getTimestamp()+\CTimeZone::getOffset(),
		$datetimeFormat,
		\CTimeZone::getOffset()
	);
	$readDatetimeFormatted = !empty($item['READ_CONFIRMED']) && $item['READ_CONFIRMED']
		? \CComponentUtil::getDateTimeFormatted(
			$item['READ_CONFIRMED']->getTimestamp()+\CTimeZone::getOffset(),
			$datetimeFormat,
			\CTimeZone::getOffset()
		) : null;
	?>
	<button type="button" class="mail-msg-view-log-item mail-msg-view-logitem-<?=intval($item['ID']) ?>"
		data-id="<?=intval($item['ID']) ?>" data-log="<?=htmlspecialcharsbx($item['__log']) ?>" aria-expanded="false">
		<span class="<?=($item['__is_outcome'] ? 'mail-msg-view-log-item-icon-outcome' : 'mail-msg-view-log-item-icon-income') ?>" aria-hidden="true"><?php
			if ($logAvatarUrl !== ''): ?><img class="mail-msg-view-log-item-avatar-image" data-mailbox-avatar-image src="<?= htmlspecialcharsbx($logAvatarUrl) ?>" alt=""><?php
			endif ?></span>
		<?php $__from = reset($item['__from']); ?>
		<span class="mail-msg-view-log-item-name"><?=htmlspecialcharsbx($__from['name'] ?: $__from['email']) ?></span>
		<span class="mail-msg-view-log-item-description<?= !empty($item['__same_subject']) ? ' --same-subject' : '' ?>"><?=htmlspecialcharsbx($item['SUBJECT']) ?></span>
		<span class="mail-msg-view-log-item-snippet"><?=htmlspecialcharsbx($item['__snippet'] ?? '') ?></span>
		<span class="mail-msg-view-log-item-date mail-msg-view-log-item-date">
			<span class="mail-msg-view-log-item-date-short"><?=$datetimeFormatted ?></span>
			<span class="mail-msg-view-log-item-date-full">
				<?=Loc::getMessage(
					$item['__is_outcome'] ? 'MAIL_MESSAGE_SENT' : 'MAIL_MESSAGE_RECEIVED',
					array('#DATETIME#' => $datetimeFormatted)
				) ?><!--
				--><?php
				if ($item['OPTIONS']['trackable']): ?>,
					<span class="read-confirmed-datetime">
						<?php
						if (!empty($readDatetimeFormatted)): ?>
							<?=Loc::getMessage('MAIL_MESSAGE_READ_CONFIRMED', array('#DATETIME#' => $readDatetimeFormatted)) ?>
						<?php
						else: ?>
							<?=Loc::getMessage('MAIL_MESSAGE_READ_AWAITING') ?>
						<?php
						endif ?>
					</span>
				<?php
				endif ?>
			</span>
		</span>
	</button>
	<div class="mail-msg-view-details mail-msg-view-details-<?=intval($item['ID']) ?>"
		id="mail-msg-view-details-<?=intval($item['ID']) ?>"
		style="display: none; text-align: center; " data-id="<?=intval($item['ID']) ?>" data-empty="1">
		<div class="mail-msg-view-log-item-loading mail-msg-view-border-bottom"></div>
	</div>
	<?php
}
