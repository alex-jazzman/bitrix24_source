<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Type\Date;
use Bitrix\Main\Type\DateTime;
use Bitrix\Sign\Item\Protocol\ProtocolRow;
use Bitrix\Sign\Type\DocumentStatus;
use Bitrix\Sign\Type\Member\Role;
use Bitrix\Sign\Type\ProviderCode;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

Loc::loadMessages(__FILE__);
Loc::loadMessages((new ReflectionClass(ProviderCode::class))->getFileName());

/**
 * What the views of the protocol have in common: the values of the sheet and the markup of the sheet itself.
 * The screen shows the document and its sides as cards, paper lays the whole document out over numbered sheets
 * - but the facts of the document and the fields of a member say the same thing in both, and a statement of the
 * protocol that differs between the screen and the paper is a defect by itself.
 *
 * Returns the renderers bound to the result of the component: `$view = (require __FILE__)($arResult)`.
 */
return static function (array $arResult): array {
	$header = is_array($arResult['HEADER'] ?? null) ? $arResult['HEADER'] : [];

	$escape = static fn(?string $value): string => htmlspecialcharsbx((string)$value);
	$emptyValue = static fn(): string => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_EMPTY_VALUE');

	/**
	 * The service side keeps the moments in UTC, while the protocol is read by a person of this portal: the
	 * moment is shown in the time zone of the reader and in the date format of the portal culture, and the
	 * zone itself is spelled out once next to the facts of the document - a legally meaningful moment without a
	 * zone is ambiguous.
	 *
	 * The value is returned raw: escaping belongs to the output, and escaping it here as well would print
	 * the entities of an unparsable moment instead of the moment.
	 */
	$formatDate = static function (?string $value) use ($emptyValue): string
	{
		if ($value === null || $value === '')
		{
			return $emptyValue();
		}

		$timestamp = strtotime($value);
		if ($timestamp === false)
		{
			return $value;
		}

		// toString() moves the moment to the reader time zone and applies the format of the portal culture
		return DateTime::createFromTimestamp($timestamp)->toString();
	};
	/**
	 * The date of a power of attorney is a calendar day in the form Y-m-d: a signature is meaningful to the
	 * second, while a procuration is issued for a day. The day is printed as it stands, without the zone of the
	 * reader - moving it would state a day the document does not.
	 */
	$formatDay = static function (?string $value) use ($emptyValue): string
	{
		if ($value === null || $value === '')
		{
			return $emptyValue();
		}

		if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) !== 1)
		{
			return $value;
		}

		try
		{
			return (new Date($value, 'Y-m-d'))->toString();
		}
		catch (\Throwable)
		{
			return $value;
		}
	};
	// the month of the portal wears a capital letter; inside a sentence of a card it must not
	$lowercaseRuMonth = static function (string $formatted): string
	{
		if (LANGUAGE_ID !== 'ru')
		{
			return $formatted;
		}

		return (string)preg_replace_callback(
			'/\p{Lu}\p{Cyrillic}+/u',
			static fn(array $match): string => mb_strtolower($match[0]),
			$formatted,
			1,
		);
	};
	/**
	 * The calendar day as a person says it, with the month as a word. Like {@see $formatDay}, only a plain
	 * Y-m-d is read as a day - a moment printed here would be moved into the reader zone and date the same
	 * document differently for different readers.
	 */
	$formatDayHuman = static function (?string $value) use ($emptyValue, $lowercaseRuMonth): string
	{
		if ($value === null || $value === '')
		{
			return $emptyValue();
		}

		if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) !== 1)
		{
			return $value;
		}

		$timestamp = mktime(
			12, 0, 0,
			(int)substr($value, 5, 2),
			(int)substr($value, 8, 2),
			(int)substr($value, 0, 4),
		);

		return $lowercaseRuMonth((string)\FormatDate('j F Y', $timestamp));
	};
	/**
	 * The day a moment falls on for whoever reads the page, said the way a person would. Unlike a procuration
	 * day this one is honestly zone-bound, and the sheet already names its zone among the facts of the document.
	 */
	$formatMomentDayHuman = static function (?string $value) use ($emptyValue, $lowercaseRuMonth): string
	{
		if ($value === null || $value === '')
		{
			return $emptyValue();
		}

		$timestamp = strtotime($value);
		if ($timestamp === false)
		{
			return $value;
		}
		$timestamp += \CTimeZone::GetOffset(null, false, DateTime::createFromTimestamp($timestamp));

		return $lowercaseRuMonth((string)\FormatDate('j F Y', $timestamp));
	};
	/**
	 * The moment as a person says it, with the month as a word. The screen is read by a colleague of the
	 * members, not filed by a clerk. The printable view keeps the formal all-digit form of the portal
	 * culture on purpose: paper is the copy for the clerk.
	 */
	$formatDateHuman = static function (?string $value) use ($emptyValue, $lowercaseRuMonth): string
	{
		if ($value === null || $value === '')
		{
			return $emptyValue();
		}

		$timestamp = strtotime($value);
		if ($timestamp === false)
		{
			return $value;
		}

		// the offset of the moment itself: a winter signature read in summer must not drift by the DST hour
		$offset = \CTimeZone::GetOffset(null, false, DateTime::createFromTimestamp($timestamp));

		return $lowercaseRuMonth((string)\FormatDate('j F Y, H:i', $timestamp + $offset));
	};
	/**
	 * The value read as the calendar day it states, and null for anything else. A moment is not such a day: the
	 * zone of every reader would move it into a day the document does not name.
	 */
	$asDay = static fn(mixed $value): ?string =>
		is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1 ? $value : null
	;
	/**
	 * The zone the moments of the page are printed in, named by the zone itself and not by an offset: a zone
	 * that keeps daylight saving time has two of them, and every moment is converted by the offset of its own
	 * date ({@see \Bitrix\Main\Type\DateTime::toString()} asks CTimeZone for the offset of that moment). One
	 * offset over the whole page would therefore describe only the rows that fall on the same side of the
	 * transition as the day the protocol is opened.
	 *
	 * The reader keeps their own zone, and the moments of a reader without one are converted by the zone of the
	 * portal ({@see \CTimeZone::getTimezoneOffset()}), so that is the zone such a reader is told about.
	 */
	$formatTimeZone = static function (): string
	{
		global $USER;

		$zone = '';
		if (\CTimeZone::Enabled() && is_object($USER))
		{
			$zone = (string)$USER->GetParam('TIME_ZONE');
			if ($zone === '' && \CTimeZone::IsAutoTimeZone($USER->GetParam('AUTO_TIME_ZONE')))
			{
				// the zone the browser reported for itself; it is named by whoever opens the page
				$zone = (string)\CTimeZone::getTzCookie();
			}
			if ($zone === '')
			{
				$zone = (string)\COption::GetOptionString('main', 'default_time_zone', '');
			}
		}

		// a zone that does not open yields the offset of zero, and zero offset is the time of the server itself
		return $zone !== '' && timezone_open($zone) !== false ? $zone : date_default_timezone_get();
	};
	$getRoleLabel = static fn(?string $role): string => match ($role)
	{
		Role::EDITOR => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ROLE_EDITOR'),
		Role::REVIEWER => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ROLE_REVIEWER'),
		Role::ASSIGNEE => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ROLE_ASSIGNEE'),
		Role::SIGNER => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ROLE_SIGNER'),
		default => $emptyValue(),
	};
	$getProviderLabel = static function (?string $providerCode): string {
		if ($providerCode === null || $providerCode === '')
		{
			return '';
		}

		// document stores SCREAMING codes; UI names are keyed by representative strings (goskey-lite, …)
		$canonical = ProviderCode::createFromProviderLikeString($providerCode) ?? $providerCode;
		$representative = ProviderCode::toRepresentativeString($canonical);
		if ($representative === '')
		{
			$representative = $providerCode;
		}

		$label = ProviderCode::getProviderName($representative);

		return $label !== '' ? $label : $providerCode;
	};
	$getStatusLabel = static fn(?string $status): string => match ($status)
	{
		'signed' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_SIGNED'),
		'approved' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_APPROVED'),
		'filled' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_FILLED'),
		'refused' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_REFUSED'),
		'stopped' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_STOPPED'),
		default => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STATUS_PENDING'),
	};
	// the tint of the badge of a row: what the member did is read at a glance, not by reading the label
	$getStatusTint = static fn(?string $status): string => match ($status)
	{
		'signed', 'approved', 'filled' => 'success',
		/**
		 * A refusal is the answer "no" and reads as an alert. A stop is not the member's answer at all -
		 * the process ended around them - so their badge stays as quiet as the badge of one still awaited.
		 */
		'refused' => 'alert',
		default => 'na',
	};
	$getDocumentStatusLabel = static fn(?string $status): string => match ($status)
	{
		DocumentStatus::DONE => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_DONE'),
		DocumentStatus::STOPPED => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_STOPPED'),
		DocumentStatus::SIGNING => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_SIGNING'),
		default => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_PREPARING'),
	};
	$getDocumentStatusTint = static fn(?string $status): string => match ($status)
	{
		DocumentStatus::DONE => 'success',
		DocumentStatus::STOPPED => 'alert',
		DocumentStatus::SIGNING => 'progress',
		default => 'na',
	};
	/**
	 * A pill of a status is the chip of the library: tinted, rounded, shrunk to its own text. Its border is
	 * the stroke of its own tint - a chip painted by hand wears the outline of a foreign colour instead.
	 */
	$renderChip = static function (
		string $text,
		string $tint,
		string $size,
		string $testId = '',
		string $class = '',
	) use ($escape): void {
		$design = match ($tint)
		{
			'success' => '--tinted-success',
			'alert' => '--tinted-alert',
			'progress' => '--tinted',
			default => '--tinted-no-accent',
		};
		$classes = 'ui-chip ' . $size . ' ' . $design . ' --rounded --compact';
		if ($class !== '')
		{
			$classes .= ' ' . $class;
		}
		?>
		<span
			class="<?= $escape($classes) ?>"
			<?php if ($testId !== ''): ?>data-test-id="<?= $escape($testId) ?>"<?php endif; ?>
		>
			<span class="ui-chip-text"><?= $escape($text) ?></span>
		</span>
		<?php
	};
	$getCertificateText = static function (
		?array $cert,
		bool $available,
		bool $acted,
		string $certState = ProtocolRow::CERT_STATE_NOT_EXPECTED,
		bool $humanDates = false,
	) use (
		$formatDate,
		$formatMomentDayHuman,
		$emptyValue,
	): ?string {
		/**
		 * No signature stands behind such a row, and a simple electronic signature stands behind no
		 * certificate at all: there is nothing to tell about a certificate that was never due, and a line
		 * about it would read as a record that is missing. Such a row leaves the field out.
		 */
		if (!$acted || $certState === ProtocolRow::CERT_STATE_NOT_EXPECTED)
		{
			return null;
		}

		if ($cert === null)
		{
			// a row whose requisites did arrive keeps them even when a later page of the document did not
			if (!$available)
			{
				return Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIGNATURE_DATA_UNAVAILABLE_SHORT');
			}

			/**
			 * A certificate is due here, so the row never reports its absence: the dash of the field states
			 * that the signature carried no certificate, and that would be untrue of a signature on a key
			 * whose requisites simply did not reach the protocol. Then the row says it does not know.
			 */
			return $certState === ProtocolRow::CERT_STATE_UNKNOWN
				? Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CERTIFICATE_UNKNOWN')
				: $emptyValue()
			;
		}

		return Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CERTIFICATE_VALUE', [
			'#SERIAL#' => (string)($cert['serial'] ?? ''),
			// the screen names the day the way a person would; paper keeps the form of the clerk
			'#VALID_TO#' => $humanDates
				? $formatMomentDayHuman($cert['validTo'] ?? null)
				: $formatDate($cert['validTo'] ?? null),
		]);
	};
	/**
	 * What the procuration column of a row says, or null when it has nothing to say: a member who acted on
	 * their own behalf is due no procuration, and a line about an absent document only takes the reader's
	 * attention away from the members who do hold one.
	 */
	$getProcurationText = static function (
		?array $procuration,
		bool $available,
		bool $acted,
		bool $humanDates = false,
	) use ($formatDay, $formatDayHuman, $asDay): ?string {
		if (!$acted)
		{
			return null;
		}

		if ($procuration === null)
		{
			// a row whose requisites did arrive keeps them even when a later page of the document did not
			return $available
				? null
				: Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIGNATURE_DATA_UNAVAILABLE_SHORT')
			;
		}

		$formatTerm = $humanDates ? $formatDayHuman : $formatDay;
		$issuedOn = $asDay($procuration['dateStart'] ?? null);
		$validTo = $asDay($procuration['dateEnd'] ?? null);
		$replacements = ['#NUMBER#' => (string)($procuration['number'] ?? '')];

		/**
		 * A record kept without the day it was issued names its number alone: printed in the dated form, it
		 * would read as a procuration issued "on —". The term is a part of what makes the action lawful, so it
		 * is named whenever the record holds it.
		 */
		if ($issuedOn === null)
		{
			return $validTo === null
				? Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PROCURATION_VALUE_NO_DATE', $replacements)
				: Loc::getMessage(
					'SIGN_B2E_PROTOCOL_PRINT_PROCURATION_VALUE_NO_DATE_WITH_TERM',
					$replacements + ['#VALID_TO#' => $formatTerm($validTo)],
				)
			;
		}

		$replacements['#DATE#'] = $formatTerm($issuedOn);

		if ($validTo === null)
		{
			return Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PROCURATION_VALUE', $replacements);
		}

		return Loc::getMessage(
			'SIGN_B2E_PROTOCOL_PRINT_PROCURATION_VALUE_WITH_TERM',
			$replacements + ['#VALID_TO#' => $formatTerm($validTo)],
		);
	};
	/**
	 * The circle of a person is the avatar of the library. A record without a photo shows the empty avatar
	 * of ui.avatar - the silhouette the portal shows everywhere else - and not initials: a letter in a
	 * circle is the manner of a chat, and nothing else of the product speaks in it.
	 */
	$renderAvatar = static function (
		string $avatarPath,
		string $name,
		int $size,
		string $class = '',
		string $testId = '',
		bool $named = false,
	) use ($escape): void {
		// the mask of a picture is addressed by id, so every avatar of the page carries an id of its own
		static $sequence = 0;
		$sequence++;
		$maskId = 'sign-protocol-avatar-' . $sequence;
		$hasPicture = $avatarPath !== '';
		$classes = 'ui-avatar --round --base';
		if (!$hasPicture)
		{
			$classes .= ' --default-user-pic';
		}
		if ($class !== '')
		{
			$classes .= ' ' . $class;
		}
		?>
		<span
			class="<?= $escape($classes) ?>"
			style="--ui-avatar-size: <?= (int)$size ?>px"
			<?php if ($testId !== ''): ?>data-test-id="<?= $escape($testId) ?>"<?php endif; ?>
			<?php // a face standing alone is named by its tooltip; next to the name itself that would repeat it ?>
			<?php if ($named && $name !== ''): ?>title="<?= $escape($name) ?>"<?php endif; ?>
		>
			<svg viewBox="0 0 102 102" aria-hidden="true">
				<?php if ($hasPicture): ?>
					<mask id="<?= $escape($maskId) ?>"><circle cx="51" cy="51" r="51" fill="#ffffff"/></mask>
				<?php endif; ?>
				<circle class="ui-avatar-base" cx="51" cy="51" r="51"/>
				<?php if ($hasPicture): ?>
					<image
						width="102"
						height="102"
						href="<?= $escape($avatarPath) ?>"
						mask="url(#<?= $escape($maskId) ?>)"
						preserveAspectRatio="xMidYMid slice"
					/>
				<?php else: ?>
					<?php // the silhouette of ui.avatar, standing where the library stands it ?>
					<svg width="56" height="64" viewBox="0 0 28 32" x="23" y="20">
						<path fill="#ffffff" d="M25.197 29.5091C26.5623 29.0513 27.3107 27.5994 27.0337 26.1625L26.6445 24.143C26.4489 22.8806 25.0093 21.4633 21.7893 20.6307C20.6983 20.3264 19.6613 19.8546 18.7152 19.232C18.5082 19.1138 18.5397 18.0214 18.5397 18.0214L17.5026 17.8636C17.5026 17.7749 17.4139 16.4649 17.4139 16.4649C18.6548 16.048 18.5271 13.5884 18.5271 13.5884C19.3151 14.0255 19.8283 12.0791 19.8283 12.0791C20.7604 9.37488 19.3642 9.53839 19.3642 9.53839C19.6085 7.88753 19.6085 6.20972 19.3642 4.55887C18.7435 -0.917471 9.39785 0.569216 10.506 2.35777C7.77463 1.85466 8.39788 8.06931 8.39788 8.06931L8.99031 9.67863C8.16916 10.2112 8.33041 10.8225 8.51054 11.5053C8.58564 11.7899 8.66401 12.087 8.67586 12.396C8.73309 13.9469 9.68211 13.6255 9.68211 13.6255C9.7406 16.1851 11.0028 16.5184 11.0028 16.5184C11.2399 18.1258 11.0921 17.8523 11.0921 17.8523L9.9689 17.9881C9.9841 18.3536 9.95432 18.7197 9.88022 19.078C9.2276 19.3688 8.82806 19.6003 8.43247 19.8294C8.0275 20.064 7.62666 20.2962 6.9627 20.5873C4.42693 21.6985 1.8838 22.3205 1.39387 24.2663C1.28119 24.7138 1.1185 25.4832 0.962095 26.2968C0.697567 27.673 1.44264 29.0328 2.74873 29.4755C5.93305 30.5548 9.46983 31.1912 13.2024 31.2728H14.843C18.5367 31.192 22.0386 30.5681 25.197 29.5091Z"/>
					</svg>
				<?php endif; ?>
			</svg>
		</span>
		<?php
	};
	/**
	 * An avatar of this portal is a path of this portal. Anything else - a scheme, a host, a protocol
	 * relative path - is dropped instead of printed: the page would otherwise fetch whatever the value
	 * points at, telling a foreign host who reads which document.
	 */
	$getAvatarPath = static function (?string $url): string
	{
		$path = (string)$url;

		return preg_match('#^/(?!/)[^\s"\'<>]*$#', $path) === 1 ? $path : '';
	};
	/**
	 * A fact of the head is looked for by shape and not by reading every label, so the two a reader looks for
	 * carry an icon. The icons are drawn into the markup: the page is served on its own and never reaches the
	 * portal epilog, so neither the icon set of the portal nor its fonts are on it.
	 */
	$renderIcon = static function (string $name): void {
		?>
		<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
			<?php if ($name === 'company'): ?>
				<path
					d="M4 17V5.6c0-.5.3-.9.8-1l6-1.4c.6-.1 1.2.3 1.2 1V17M12 8.6l3.2.7c.5.1.8.5.8 1V17"
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linejoin="round"
				/>
				<path
					d="M2.5 17h15M6.5 7.5h3M6.5 10h3M6.5 12.5h3"
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linecap="round"
				/>
			<?php else: ?>
				<circle cx="13.5" cy="6.5" r="3" stroke="currentColor" stroke-width="1.4"/>
				<path
					d="M11.4 8.6 4 16v2h2.5v-1.5H8V15h1.5"
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linejoin="round"
				/>
			<?php endif; ?>
		</svg>
		<?php
	};

	/**
	 * Styles of the sheet itself: what stands on it and how it reads, without the frame around it. The sizes
	 * come from the system typography of the portal - the classes `ui-text` and `ui-headline` of
	 * `ui.system.typography` - so this file sets no font size of its own; what is left here is the layout,
	 * the spacing and the colours, and the colours are the tokens of the design system.
	 */
	$renderStyles = static function (): void {
		?>
		* {
			box-sizing: border-box;
		}

		body {
			margin: 0;
			color: var(--ui-color-base-1, #333333);
			font-family: var(--ui-font-family-primary, "Helvetica Neue", Arial, sans-serif);
		}

		.sign-protocol__head {
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: 16px;
			margin: 0 0 20px;
		}

		.sign-protocol__document {
			display: flex;
			align-items: flex-start;
			gap: 16px;
			min-width: 0;
		}

		.sign-protocol__document-icon {
			flex: 0 0 auto;
			color: var(--ui-color-base-2, #525c69);
		}

		.sign-protocol__document-title {
			margin: 0;
			word-break: break-word;
		}

		/* what the document is now stands above the counts of it, as the mockup has them */
		.sign-protocol__document-summary {
			display: flex;
			flex: 0 0 auto;
			flex-direction: column;
			align-items: flex-end;
			gap: 8px;
		}

		.sign-protocol__summaries {
			display: flex;
			gap: 20px;
			text-align: right;
		}

		.sign-protocol__summary-label {
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__summary-value {
			margin: 2px 0 0;
			white-space: nowrap;
		}

		<?php
		/**
		 * The pills of the page are the chips of the library and are styled by it. The page only says
		 * that a status is not a control: the chip is clickable by default, and this one is not.
		 */
		?>
		.ui-chip {
			--cursor: default;
			flex: none;
		}

		.sign-protocol__alert {
			display: flex;
			align-items: center;
			gap: 8px;
			margin: 0 0 16px;
			padding: 10px 12px;
			border-radius: var(--ui-border-radius-sm, 8px);
			background: var(--ui-color-accent-soft-red-2, #ffe8e8);
			color: var(--ui-color-accent-main-alert, #cf3122);
		}

		.sign-protocol__notice {
			margin: 0 0 16px;
			padding: 10px 12px;
			border-radius: var(--ui-border-radius-sm, 8px);
			background: var(--ui-color-bg-content-secondary, #f6fafb);
			color: var(--ui-color-base-2, #525c69);
		}

		.sign-protocol__warning {
			display: flex;
			align-items: flex-start;
			gap: 10px;
			margin: 0 0 16px;
			padding: 12px 16px;
			border-radius: var(--ui-border-radius-lg, 12px);
			background: var(--ui-color-accent-soft-orange-2, #fff4d6);
			color: var(--ui-color-base-1, #333333);
		}

		.sign-protocol__warning svg {
			flex: none;
			margin-top: 1px;
			color: var(--ui-color-accent-main-warning, #faa72c);
		}

		.sign-protocol__empty {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 12px;
			padding: 48px 24px;
			text-align: center;
		}

		.sign-protocol__empty-icon {
			display: flex;
			align-items: center;
			justify-content: center;
			width: 56px;
			height: 56px;
			border-radius: 50%;
			background: var(--ui-color-bg-content-secondary, #f6fafb);
			color: var(--ui-color-base-3, #828b95);
		}

		.sign-protocol__empty-text {
			max-width: 440px;
			margin: 0;
			color: var(--ui-color-base-1, #333333);
		}

		.sign-protocol__meta {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 16px;
			margin: 0 0 20px;
			padding: 20px 0;
			border-top: 1px solid var(--ui-color-divider-default, #dfe0e3);
			border-bottom: 1px solid var(--ui-color-divider-default, #dfe0e3);
		}

		.sign-protocol__meta-item {
			display: flex;
			align-items: flex-start;
			gap: 8px;
			min-width: 0;
		}

		.sign-protocol__meta-icon {
			flex: 0 0 auto;
			color: var(--ui-color-base-3, #828b95);
		}

		.sign-protocol__meta-text {
			min-width: 0;
		}

		.sign-protocol__meta-label {
			margin: 0;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__meta-value {
			margin: 2px 0 0;
			word-break: break-word;
		}

		.sign-protocol__section-title {
			margin: 0 0 8px;
		}

		/**
		 * The side of the company is framed: the document is signed by two sides, and the representative
		 * signing on behalf of the company is not one of the employees below.
		 */
		.sign-protocol__company {
			margin: 0 0 16px;
			padding: 8px 16px;
			border: 1px solid var(--ui-color-divider-default, #dfe0e3);
			border-radius: var(--ui-border-radius-lg, 12px);
			background: var(--ui-color-bg-content-secondary, #f6fafb);
		}

		.sign-protocol__side-title {
			margin: 8px 0 0;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__member {
			display: flex;
			flex-direction: column;
			gap: 8px;
			padding: 16px 0;
			border-bottom: 1px solid var(--ui-color-divider-less, #edeef0);
			break-inside: avoid;
			page-break-inside: avoid;
		}

		.sign-protocol__member:last-child {
			border-bottom: none;
		}

		.sign-protocol__member-head {
			display: flex;
			align-items: flex-start;
			gap: 8px;
		}

		.sign-protocol__member-identity {
			display: flex;
			flex-direction: column;
			gap: 2px;
			min-width: 0;
		}

		.sign-protocol__member-name {
			word-break: break-word;
		}

		.sign-protocol__member-place {
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__member-note {
			color: var(--ui-color-base-4, #a8adb4);
			font-style: italic;
		}

		.sign-protocol__member-badge {
			margin-left: auto;
		}

		/* the face of renderMember is the avatar of the library; the row only keeps it from shrinking */
		.sign-protocol__avatar {
			flex: none;
		}

		.sign-protocol__member-body {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: 8px;
			min-width: 0;
		}

		/* what is said about the member belongs to the name and is read under it, not under the face next to it */
		.sign-protocol__member--with-face .sign-protocol__member-body {
			padding-left: 40px;
		}

		.sign-protocol__fields {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 4px 16px;
			width: 100%;
			margin: 0;
			padding: 0;
		}

		.sign-protocol__field {
			display: flex;
			align-items: baseline;
			gap: 4px;
			min-width: 0;
		}

		.sign-protocol__field-label {
			flex: 0 0 auto;
			margin: 0;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__field-label::after {
			content: ":";
		}

		.sign-protocol__field-value {
			min-width: 0;
			margin: 0;
			color: var(--ui-color-base-2, #525c69);
			word-break: break-word;
		}

		/* the note stands apart from whatever precedes it: after the paging its own rule would read as one row */
		.sign-protocol__footnote {
			display: flex;
			align-items: flex-start;
			gap: 8px;
			margin: 24px 0 0;
			padding: 16px 0 0;
			border-top: 1px solid var(--ui-color-divider-default, #dfe0e3);
		}

		/* the mark stands in the column of the faces, so the note lines up with the members above it */
		.sign-protocol__footnote-mark {
			display: flex;
			flex: 0 0 auto;
			align-items: center;
			justify-content: center;
			width: 32px;
			height: 20px;
		}

		.sign-protocol__footnote-dot {
			width: 10px;
			height: 10px;
			border-radius: 50%;
			background: var(--ui-color-base-6, #dfe0e3);
		}

		.sign-protocol__footnote-text {
			display: flex;
			flex-direction: column;
			gap: 2px;
		}

		.sign-protocol__footnote-title {
			color: var(--ui-color-base-3, #828b95);
		}

		.sign-protocol__footnote-hint {
			color: var(--ui-color-base-4, #a8adb4);
		}
		<?php
	};

	/** One fact of the head: what it is called, what it says and the icon a reader finds it by. */
	$renderMetaItem = static function (
		string $label,
		string $value,
		?string $icon = null,
		?string $testId = null,
	) use (
		$escape,
		$renderIcon,
	): void {
		?>
		<div class="sign-protocol__meta-item">
			<?php if ($icon !== null): ?>
				<span class="sign-protocol__meta-icon" data-test-id="sign-protocol-meta-icon">
					<?php $renderIcon($icon); ?>
				</span>
			<?php endif; ?>
			<div class="sign-protocol__meta-text">
				<dt class="sign-protocol__meta-label ui-text --2xs"><?= $escape($label) ?></dt>
				<dd
					class="sign-protocol__meta-value ui-text --xs"
					<?php if ($testId !== null): ?>data-test-id="<?= $escape($testId) ?>"<?php endif; ?>
				><?= $escape($value) ?></dd>
			</div>
		</div>
		<?php
	};

	/** The head of the protocol: what the document is, where it stands and what is known about it. */
	$renderHead = static function () use (
		$header,
		$escape,
		$formatDate,
		$formatTimeZone,
		$getDocumentStatusLabel,
		$getDocumentStatusTint,
		$renderChip,
		$renderMetaItem,
		$emptyValue,
	): void {
		$documentStatus = (string)($header['status'] ?? '');
		$stoppedBy = is_array($header['stoppedBy'] ?? null) ? $header['stoppedBy'] : null;
		?>
		<div class="sign-protocol__head">
			<div class="sign-protocol__document">
				<span class="sign-protocol__document-icon">
					<?php // the glyph of ui.icon-set/outline/file.svg ?>
					<svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
						<path d="M14.4998 11.2695H9.4998C9.1098 11.2695 8.7998 11.5795 8.7998 11.9695C8.7998 12.3595 9.1098 12.6695 9.4998 12.6695H14.4998C14.8898 12.6695 15.1998 12.3595 15.1998 11.9695C15.1998 11.5795 14.8898 11.2695 14.4998 11.2695Z" fill="currentColor"/>
						<path d="M9.4998 14.2695H13.2198C13.6098 14.2695 13.9198 14.5795 13.9198 14.9695C13.9198 15.3595 13.6098 15.6695 13.2198 15.6695H9.4998C9.1098 15.6695 8.7998 15.3595 8.7998 14.9695C8.7998 14.5795 9.1098 14.2695 9.4998 14.2695Z" fill="currentColor"/>
						<path fill-rule="evenodd" clip-rule="evenodd" d="M18.2998 8.01C18.1698 7.68 17.9698 7.39 17.7298 7.14L15.4098 4.78C15.1598 4.53 14.8798 4.34 14.5498 4.2C14.2298 4.07 13.9198 4.02 13.5398 4H8.13977C7.43977 4 6.77977 4.28 6.27977 4.78C5.77977 5.28 5.50977 5.95 5.50977 6.67V17.34C5.50977 18.05 5.77977 18.72 6.27977 19.23C6.76977 19.73 7.44977 20.01 8.13977 20.01H15.8798C16.5798 20.01 17.2398 19.73 17.7398 19.23C18.2398 18.73 18.5098 18.06 18.5098 17.34V9.04C18.5098 8.69 18.4398 8.34 18.3098 8.02L18.2998 8.01ZM16.7298 8.12C16.8003 8.19056 16.8475 8.27668 16.892 8.35777L16.9098 8.39H14.7798C14.5998 8.39 14.4198 8.32 14.2898 8.19C14.1598 8.06 14.0898 7.89 14.0898 7.71V5.55C14.1998 5.61 14.3098 5.67 14.3998 5.76L16.7298 8.12ZM16.7298 18.24C16.4998 18.48 16.1898 18.6 15.8598 18.6H8.11977C7.79977 18.6 7.47977 18.47 7.25977 18.24C7.01977 18 6.88977 17.68 6.88977 17.34V6.67C6.88977 6.33 7.01977 6 7.25977 5.77C7.48977 5.54 7.79977 5.41 8.11977 5.41H12.6798V7.72C12.6798 8.28 12.8998 8.8 13.2898 9.2C13.6798 9.59 14.2198 9.81 14.7698 9.81H17.0798V17.35C17.0798 17.69 16.9498 18.01 16.7098 18.25L16.7298 18.24Z" fill="currentColor"/>
					</svg>
				</span>
				<h2
					class="sign-protocol__document-title ui-headline --md"
					data-test-id="sign-protocol-document-title"
				>
					<?= $escape($header['documentTitle'] ?? '') ?>
				</h2>
			</div>
			<div class="sign-protocol__document-summary">
				<?php $renderChip(
					(string)$getDocumentStatusLabel($documentStatus),
					$getDocumentStatusTint($documentStatus),
					'--s',
					'sign-protocol-document-status',
				); ?>
				<div class="sign-protocol__summaries">
					<div>
						<div class="sign-protocol__summary-label ui-text --2xs">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_SIGNED')) ?>
						</div>
						<div
							class="sign-protocol__summary-value ui-headline --md"
							data-test-id="sign-protocol-signed-summary"
						>
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_VALUE', [
								'#DONE#' => (string)($header['signedCount'] ?? 0),
								'#TOTAL#' => (string)($header['signersTotal'] ?? 0),
							])) ?>
						</div>
					</div>
					<?php // a document with nobody to approve it says nothing about approvals ?>
					<?php if ((int)($header['reviewersTotal'] ?? 0) > 0): ?>
						<div>
							<div class="sign-protocol__summary-label ui-text --2xs">
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_APPROVED')) ?>
							</div>
							<div
								class="sign-protocol__summary-value ui-headline --md"
								data-test-id="sign-protocol-approved-summary"
							>
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_VALUE', [
									'#DONE#' => (string)($header['approvedCount'] ?? 0),
									'#TOTAL#' => (string)($header['reviewersTotal'] ?? 0),
								])) ?>
							</div>
						</div>
					<?php endif; ?>
					<?php
					/**
					 * Filling a document in is a summary of its own: one who was asked to put the data in was
					 * never asked to endorse anything, and counted among those who approved he would stand for
					 * an endorsement that nobody gave.
					 */
					?>
					<?php if ((int)($header['editorsTotal'] ?? 0) > 0): ?>
						<div>
							<div class="sign-protocol__summary-label ui-text --2xs">
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_FILLED')) ?>
							</div>
							<div
								class="sign-protocol__summary-value ui-headline --md"
								data-test-id="sign-protocol-filled-summary"
							>
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUMMARY_VALUE', [
									'#DONE#' => (string)($header['filledCount'] ?? 0),
									'#TOTAL#' => (string)($header['editorsTotal'] ?? 0),
								])) ?>
							</div>
						</div>
					<?php endif; ?>
				</div>
			</div>
		</div>

		<?php if ($stoppedBy !== null): ?>
			<div class="sign-protocol__alert" data-test-id="sign-protocol-stopped">
				<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
					<circle cx="9" cy="9" r="7" stroke="currentColor" stroke-width="1.4"/>
					<path d="M6 6l6 6M12 6l-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
				</svg>
				<span>
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STOPPED')) ?><?php
					$stoppedUser = (string)($stoppedBy['userName'] ?? '');
					$stoppedAt = $formatDate($stoppedBy['stoppedAt'] ?? null);
					if ($stoppedUser !== ''):
						?> — <?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_STOPPED_VALUE', [
							'#USER#' => $stoppedUser,
							'#DATE#' => $stoppedAt,
						])) ?><?php
					else:
						?> — <?= $escape($stoppedAt) ?><?php
					endif;
					?>
				</span>
			</div>
		<?php endif; ?>

		<dl class="sign-protocol__meta">
			<?php
			$renderMetaItem(
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOCUMENT_NUMBER'),
				(string)($header['documentNumber'] ?? ''),
			);
			$renderMetaItem(
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PROCESS_ID'),
				(string)($header['processId'] ?? ''),
			);
			$renderMetaItem(
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COMPANY'),
				($header['companyName'] ?? null) ?? $emptyValue(),
				'company',
				'sign-protocol-company',
			);
			$renderMetaItem(
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COMPLETED_AT'),
				$formatDate($header['completedAt'] ?? null),
				null,
				'sign-protocol-completed-at',
			);
			$renderMetaItem(
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_TIME_ZONE'),
				$formatTimeZone(),
				null,
				'sign-protocol-time-zone',
			);
			?>
		</dl>
		<?php
	};

	/**
	 * One member of the document. The face is shown on the screen and left out of the paper: it carries no
	 * legal meaning and costs a column of space per member.
	 */
	$renderMember = static function (array $row, bool $withFace = false) use (
		$escape,
		$formatDate,
		$getRoleLabel,
		$getProviderLabel,
		$getStatusLabel,
		$getStatusTint,
		$getCertificateText,
		$getProcurationText,
		$renderAvatar,
		$renderChip,
		$getAvatarPath,
		$emptyValue,
	): void {
		$rowDataAvailable = (bool)($row['signatureDataAvailable'] ?? false);
		$rowStatus = (string)($row['rowStatus'] ?? '');
		// approving and filling in leave no signature, so such a row has no requisites either
		$rowSigned = $rowStatus === 'signed';
		$rowName = (string)($row['name'] ?? '');
		$avatarPath = $withFace ? $getAvatarPath($row['avatarUrl'] ?? null) : '';
		$place = array_values(array_filter([
			(string)($row['department'] ?? ''),
			(string)($row['position'] ?? ''),
		], static fn(string $part): bool => $part !== ''));
		/**
		 * A member who acted before the requisites were kept is described by the profile as it looks now. The
		 * row says so, because a name and a position of today read as the ones of the moment of the action
		 * otherwise. A refusal and a stop are such actions too, and the snapshot is taken on neither of them, so
		 * they are marked the same way. A member who has not acted yet is described by the profile by right, and
		 * stays unmarked.
		 */
		$requisitesOfToday = in_array($rowStatus, ['signed', 'approved', 'filled', 'refused', 'stopped'], true)
			&& (string)($row['requisitesSource'] ?? '') === 'profile'
		;
		/** One field of a member: what it is called and what it says, read as a single line. */
		$renderField = static function (string $label, string $value) use ($escape): void {
			?>
			<div class="sign-protocol__field">
				<dt class="sign-protocol__field-label ui-text --2xs"><?= $escape($label) ?></dt>
				<dd class="sign-protocol__field-value ui-text --xs"><?= $escape($value) ?></dd>
			</div>
			<?php
		};
		?>
		<div
			class="sign-protocol__member<?= $withFace ? ' sign-protocol__member--with-face' : '' ?>"
			data-test-id="sign-protocol-member"
		>
			<div class="sign-protocol__member-head">
				<?php if ($withFace): ?>
					<?php $renderAvatar($avatarPath, $rowName, 32, 'sign-protocol__avatar', 'sign-protocol-avatar'); ?>
				<?php endif; ?>
				<span class="sign-protocol__member-identity">
					<span class="sign-protocol__member-name ui-text --md --accent">
						<?= $escape($rowName === '' ? $emptyValue() : $rowName) ?>
					</span>
					<?php if ($place !== []): ?>
						<span class="sign-protocol__member-place ui-text --2xs">
							<?= $escape(implode(' · ', $place)) ?>
						</span>
					<?php endif; ?>
				</span>
				<?php $renderChip(
					(string)$getStatusLabel($rowStatus),
					$getStatusTint($rowStatus),
					'--xs',
					'sign-protocol-member-status',
					'sign-protocol__member-badge',
				); ?>
			</div>
			<?php
			// what is said about the member stands in one block: on paper it becomes a single cell of the row
			?>
			<div class="sign-protocol__member-body">
			<dl class="sign-protocol__fields">
				<?php
				$renderField(
					Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_ROLE'),
					$getRoleLabel($row['role'] ?? null),
				);
				$renderField(
					Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_ACTED_AT'),
					$formatDate($row['actedAt'] ?? null),
				);
				// endorsing and filling in leave no signature behind: these two fields have nothing to tell
				if (!in_array($row['role'] ?? null, [Role::REVIEWER, Role::EDITOR], true))
				{
					$providerLabel = $getProviderLabel($row['provider'] ?? null);
					if ($providerLabel !== '')
					{
						$renderField(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PROVIDER'), $providerLabel);
					}
					$renderField(
						Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_SIGNATURE_KIND'),
						($row['signatureKind'] ?? null) ?? $emptyValue(),
					);
					$certificateText = $getCertificateText(
						$row['cert'] ?? null,
						$rowDataAvailable,
						$rowSigned,
						(string)($row['certState'] ?? ProtocolRow::CERT_STATE_NOT_EXPECTED),
					);
					if ($certificateText !== null)
					{
						$renderField(
							Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_CERTIFICATE'),
							$certificateText,
						);
					}
				}
				if (($row['role'] ?? null) === Role::ASSIGNEE)
				{
					$procurationText = $getProcurationText(
						$row['procuration'] ?? null,
						$rowDataAvailable,
						$rowSigned,
					);
					if ($procurationText !== null)
					{
						$renderField(
							Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_PROCURATION'),
							$procurationText,
						);
					}
				}
				?>
			</dl>
			<?php if ($requisitesOfToday): ?>
				<div class="sign-protocol__member-note ui-text --2xs" data-test-id="sign-protocol-member-note">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_REQUISITES_TODAY')) ?>
				</div>
			<?php endif; ?>
			</div>
		</div>
		<?php
	};

	/** A document still being signed says so: the protocol of the moment is not the protocol of the end. */
	$renderFootnote = static function () use ($escape): void {
		?>
		<div class="sign-protocol__footnote" data-test-id="sign-protocol-in-progress">
			<span class="sign-protocol__footnote-mark">
				<span class="sign-protocol__footnote-dot"></span>
			</span>
			<span class="sign-protocol__footnote-text">
				<span class="sign-protocol__footnote-title ui-text --xs">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_IN_PROGRESS')) ?>
				</span>
				<span class="sign-protocol__footnote-hint ui-text --2xs">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_IN_PROGRESS_HINT')) ?>
				</span>
			</span>
		</div>
		<?php
	};

	/**
	 * The document is signed by two sides, and they are read apart: whoever acts on behalf of the company -
	 * its representative, whoever endorses the document and whoever fills it in - and the employees who sign
	 * it. The split is by role and not by party: a party is a number of the process, while the side is who
	 * the member acts for.
	 *
	 * @return array{0: list<array>, 1: list<array>}
	 */
	$splitBySide = static function (array $rows): array {
		$onBehalfOfTheCompany = [Role::ASSIGNEE, Role::REVIEWER, Role::EDITOR];
		$company = [];
		$employees = [];
		foreach ($rows as $row)
		{
			if (in_array($row['role'] ?? null, $onBehalfOfTheCompany, true))
			{
				$company[] = $row;
			}
			else
			{
				$employees[] = $row;
			}
		}

		return [$company, $employees];
	};

	/** Whole days from the moment till now, or null when the moment cannot be read. */
	$daysSince = static function (?string $value): ?int
	{
		if ($value === null || $value === '')
		{
			return null;
		}

		$timestamp = strtotime($value);
		if ($timestamp === false)
		{
			return null;
		}

		return (int)max(0, intdiv(time() - $timestamp, 86400));
	};
	/**
	 * The badge of the document with its age spelled out: how long it has been signed for, or how long ago
	 * it was finished. The age answers the question the reader opens the protocol with - is this process
	 * stuck - without a single date being read and subtracted in the head.
	 */
	$getDocumentStatusChip = static function (array $header) use (
		$getDocumentStatusLabel,
		$getDocumentStatusTint,
		$daysSince,
	): array {
		$status = (string)($header['status'] ?? '');
		$label = $getDocumentStatusLabel($status);

		if ($status === DocumentStatus::SIGNING)
		{
			$days = $daysSince($header['signingSince'] ?? null);
			if ($days !== null && $days > 0)
			{
				$label = Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CHIP_SIGNING_FOR', [
					'#DAYS#' => Loc::getMessagePlural(
						'SIGN_B2E_PROTOCOL_PRINT_DAYS',
						$days,
						['#N#' => $days],
					),
				]);
			}
		}
		elseif ($status === DocumentStatus::DONE)
		{
			$completedAt = (string)($header['completedAt'] ?? '');
			$completedTs = $completedAt !== '' ? strtotime($completedAt) : false;
			if ($completedTs !== false)
			{
				$minutes = intdiv(max(0, time() - $completedTs), 60);
				/**
				 * "Today" is a statement about the calendar of the reader, not about 24-hour intervals: a
				 * document completed yesterday evening is not "today" this morning. Both days are taken in
				 * the reader's zone, each by the offset of its own moment.
				 */
				$completedDay = date(
					'Y-m-d',
					$completedTs + \CTimeZone::GetOffset(null, false, DateTime::createFromTimestamp($completedTs)),
				);
				$todayDay = date('Y-m-d', time() + \CTimeZone::GetOffset());
				$days = (int)(new \DateTimeImmutable($todayDay))->diff(new \DateTimeImmutable($completedDay))->days;
				if ($minutes < 60)
				{
					$label = Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CHIP_DONE_JUST_NOW');
				}
				elseif ($days < 1)
				{
					$label = Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CHIP_DONE_TODAY');
				}
				else
				{
					$label = Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_CHIP_DONE_AGO', [
						'#DAYS#' => Loc::getMessagePlural(
							'SIGN_B2E_PROTOCOL_PRINT_DAYS',
							$days,
							['#N#' => $days],
						),
					]);
				}
			}
		}

		return ['label' => $label, 'tint' => $getDocumentStatusTint($status)];
	};
	/**
	 * Who signs with what. The mark of Goskey belongs to Goskey and keeps its own brand blue; signing by
	 * Bitrix24 itself carries the signature glyph of ui.icon-set/outline/sign.svg in the green of the portal.
	 */
	$isGoskeyProvider = static function (string $provider, array $header): bool
	{
		// a document names its provider either by the constant (GOS_KEY) or by its kebab form (goskey-lite)
		$code = (string)($header['providerCode'] ?? '');
		if ($code === '')
		{
			$code = $provider;
		}

		return ProviderCode::isGoskeyProvider(ProviderCode::createFromProviderLikeString($code));
	};
	$renderProviderGlyph = static function (bool $isGoskey, int $size): void {
		if ($isGoskey):
			?>
			<?php // the ring and the key of the product's own asset (sign/v2/b2e/company-selector, --goskey-lite) ?>
			<svg width="<?= (int)$size ?>" height="<?= (int)$size ?>" viewBox="0 0 44 44" fill="none" aria-hidden="true">
				<path d="M29.4741 15.9932L26.511 13.0228C25.8243 12.2139 24.6143 12.1173 23.809 12.807C23.7319 12.8732 23.6597 12.9456 23.5941 13.0228L19.1589 17.4748C18.8472 17.7962 18.8472 18.308 19.1589 18.6294L23.8736 23.3622C24.1939 23.6752 24.7037 23.6752 25.0233 23.3622L29.4734 18.9217C30.3857 18.0059 30.3857 16.9133 29.4734 15.9932H29.4741ZM26.4733 17.4468C26.4733 18.1378 25.9153 18.6975 25.2275 18.6975C24.5395 18.6975 23.9818 18.1372 23.9818 17.4468C23.9818 16.7565 24.5395 16.1962 25.2275 16.1962C25.9153 16.1962 26.4733 16.7559 26.4733 17.4468ZM22.2454 22.6033L19.9344 20.2752C19.7848 20.1257 19.5436 20.1257 19.3941 20.2752L18.0183 21.6563C17.8693 21.8066 17.8693 22.0491 18.0183 22.1991L18.2522 22.4337L13.3536 27.3549C13.2837 27.4254 13.2436 27.5206 13.2424 27.6205L13.2041 29.6635C13.2041 29.8763 13.3754 30.0481 13.5875 30.0481H15.1974C15.2995 30.0481 15.3973 30.0086 15.4696 29.9369L15.836 29.5674L15.8378 29.5657C15.9072 29.4957 16.025 29.3766 16.0273 29.2788L16.2189 27.547L17.3182 27.4388C17.7259 27.3985 18.1113 27.2351 18.4235 26.9695V25.1417L19.1389 25.113C19.851 25.0844 20.5286 24.7958 21.0428 24.3016L22.2467 23.1453C22.3955 22.9953 22.3955 22.7528 22.2467 22.6025L22.2454 22.6033Z" fill="currentColor"/>
				<path d="M21.6742 39.2341C20.3669 39.2341 19.0598 38.9067 17.7337 38.2522C14.6151 36.7104 12.2723 35.3587 9.37788 33.4318C6.91425 31.791 5.62542 29.559 5.43637 26.6073C5.21262 23.1245 5.21262 20.0184 5.43637 16.5376C5.62542 13.5866 6.91425 11.3545 9.37661 9.7143C12.2774 7.78181 14.6206 6.42965 17.7345 4.89035C20.3859 3.58196 22.9631 3.58135 25.6135 4.89218C28.7291 6.43209 31.0716 7.78485 33.9698 9.71613C36.4299 11.3551 37.7188 13.586 37.9096 16.5352C38.1351 20.0149 38.1351 23.1214 37.9096 26.6103C37.7188 29.56 36.4292 31.791 33.9686 33.4306C31.0747 35.3577 28.7327 36.7092 25.6152 38.2509C24.2892 38.9072 22.9813 39.2349 21.673 39.2349L21.6742 39.2341ZM21.6742 5.98178C20.6872 5.98178 19.7004 6.23945 18.6564 6.75478C15.6295 8.25034 13.3506 9.56542 10.5301 11.4444C8.59156 12.7352 7.66053 14.3468 7.51153 16.6701C7.29411 20.0592 7.29411 23.0832 7.51153 26.4743C7.66053 28.7975 8.59156 30.4102 10.5306 31.7016C13.3445 33.5753 15.6226 34.8892 18.6551 36.3883C20.7437 37.4195 22.6058 37.4184 24.6946 36.3871C27.7264 34.8872 30.0035 33.5735 32.8171 31.6998C34.7544 30.4097 35.6854 28.7988 35.8362 26.476C36.0556 23.0801 36.0556 20.0562 35.8362 16.6689C35.6854 14.3474 34.7551 12.7364 32.8184 11.4463C30.0005 9.56846 27.7221 8.25338 24.6926 6.75539C23.6493 6.23945 22.6618 5.98178 21.6742 5.98178Z" fill="currentColor"/>
			</svg>
			<?php
		else:
			?>
			<?php // the glyph of ui.icon-set/outline/sign.svg ?>
			<svg width="<?= (int)$size ?>" height="<?= (int)$size ?>" viewBox="0 0 24 24" fill="none" aria-hidden="true">
				<path fill-rule="evenodd" clip-rule="evenodd" d="M16.4591 4.66887C15.8343 4.04408 14.8214 4.04395 14.1965 4.6686L5.37306 13.4885C5.2852 13.5763 5.22229 13.686 5.1908 13.8061L4.2329 17.4616C4.03875 18.2024 4.7154 18.8776 5.45584 18.6818L9.1231 17.7123C9.24263 17.6807 9.35166 17.618 9.4391 17.5305L18.2493 8.72219C18.8742 8.09739 18.8743 7.08427 18.2495 6.45938L16.4591 4.66887ZM15.1863 5.65875C15.2644 5.58066 15.391 5.58068 15.4691 5.65878L17.2595 7.44929C17.3376 7.5274 17.3376 7.65404 17.2594 7.73214L16.0921 8.89922L14.0187 6.82587L15.1863 5.65875ZM13.0285 7.81562L15.1021 9.88907L8.90143 16.0884L6.8273 14.0144L13.0285 7.81562ZM6.22303 15.39L5.76101 17.1531L7.52088 16.6878L6.22303 15.39Z" fill="currentColor"/>
				<path d="M19.4399 15.074C19.1496 14.8187 18.7073 14.847 18.452 15.1373C18.1967 15.4276 18.225 15.8699 18.5153 16.1252C18.8658 16.4335 19.0831 16.8051 19.1639 17.1385C19.2441 17.4699 19.1843 17.7198 19.0569 17.8841C18.9307 18.0467 18.642 18.249 18.0101 18.2818C17.3729 18.3149 16.4464 18.1683 15.1728 17.6856C14.0214 17.2492 13.1866 16.998 12.5838 16.8984C12.2824 16.8487 12.0033 16.8304 11.7537 16.8633C11.4995 16.8968 11.2309 16.9901 11.019 17.2028C10.8047 17.4179 10.727 17.6761 10.7031 17.8842C10.6803 18.0824 10.7014 18.2749 10.7228 18.4188C10.7358 18.5064 10.756 18.6161 10.7728 18.7079L10.7826 18.7612C10.5392 18.7196 10.1938 18.6191 9.75465 18.4476C9.39454 18.3069 8.9886 18.4848 8.84796 18.845C8.70732 19.2051 8.88524 19.611 9.24535 19.7516C9.85017 19.9879 10.4482 20.1657 10.9309 20.1825C11.1667 20.1907 11.4783 20.1656 11.7514 19.9912C12.0782 19.7827 12.2253 19.4441 12.2253 19.0996C12.2253 18.9133 12.1987 18.7332 12.1742 18.5905C12.1618 18.5181 12.1512 18.4611 12.1416 18.4101C12.1311 18.3536 12.1219 18.3044 12.1133 18.2501C12.1771 18.2544 12.257 18.2634 12.3556 18.2797C12.8178 18.3561 13.5479 18.5669 14.6767 18.9947C16.0543 19.5168 17.1835 19.7266 18.0827 19.6799C18.9871 19.6329 19.7154 19.3193 20.1631 18.7422C20.6095 18.1667 20.6805 17.4529 20.5245 16.809C20.3691 16.1672 19.9832 15.5519 19.4399 15.074Z" fill="currentColor"/>
			</svg>
			<?php
		endif;
	};
	/**
	 * The tooltip of a mark: what the mark stands for, and under it the line that explains it further. The
	 * bubble is the hint of the portal, told in CSS by the sheet of the page; a mark with nothing to add
	 * carries the name alone.
	 */
	$renderMarkTip = static function (string $title, string $line = '') use ($escape): void {
		if (trim($title) === '' && trim($line) === '')
		{
			return;
		}
		?>
		<span class="sign-protocol__tip sign-protocol__tip--mark" role="tooltip" aria-hidden="true">
			<?php if (trim($title) !== ''): ?>
				<span class="sign-protocol__tip-title"><?= $escape($title) ?></span>
			<?php endif; ?>
			<?php if (trim($line) !== ''): ?>
				<span class="sign-protocol__tip-line"><?= $escape($line) ?></span>
			<?php endif; ?>
		</span>
		<?php
	};
	/**
	 * The small marks beside the one signing on behalf of the company: the company itself, the provider
	 * carrying the signature, and 1C when it takes part in the process. The reader of the mockup tells the
	 * chain apart by shape and colour, so each mark is drawn, not spelled.
	 */
	$renderPartyIcons = static function (array $row, array $header) use (
		$getProviderLabel,
		$isGoskeyProvider,
		$renderProviderGlyph,
		$renderMarkTip,
	): void {
		$parts = [];
		$companyName = (string)($header['companyName'] ?? '');
		$parts[] = static function () use ($companyName, $renderMarkTip): void {
			?>
			<?php // the glyph of ui.icon-set/outline/company.svg: this page ships no icon bundle of its own ?>
			<span
				class="sign-protocol__party-icon sign-protocol__party-icon--company"
				data-test-id="sign-protocol-party-company"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path d="M7.2998 9.4998C7.2998 9.11321 7.61321 8.7998 7.9998 8.7998H10.9998C11.3864 8.7998 11.6998 9.11321 11.6998 9.4998C11.6998 9.8864 11.3864 10.1998 10.9998 10.1998H7.9998C7.61321 10.1998 7.2998 9.8864 7.2998 9.4998Z" fill="currentColor"/>
					<path d="M7.2998 12.4998C7.2998 12.1132 7.61321 11.7998 7.9998 11.7998H10.9998C11.3864 11.7998 11.6998 12.1132 11.6998 12.4998C11.6998 12.8864 11.3864 13.1998 10.9998 13.1998L7.9998 13.1998C7.61321 13.1998 7.2998 12.8864 7.2998 12.4998Z" fill="currentColor"/>
					<path d="M7.9998 14.7998C7.61321 14.7998 7.2998 15.1132 7.2998 15.4998C7.2998 15.8864 7.61321 16.1998 7.9998 16.1998L10.9998 16.1998C11.3864 16.1998 11.6998 15.8864 11.6998 15.4998C11.6998 15.1132 11.3864 14.7998 10.9998 14.7998H7.9998Z" fill="currentColor"/>
					<path d="M16.5002 11.2998C16.8868 11.2998 17.2002 11.6132 17.2002 11.9998V12.9998C17.2002 13.3864 16.8868 13.6998 16.5002 13.6998C16.1136 13.6998 15.8002 13.3864 15.8002 12.9998V11.9998C15.8002 11.6132 16.1136 11.2998 16.5002 11.2998Z" fill="currentColor"/>
					<path d="M17.2002 15.2996C17.2002 14.913 16.8868 14.5996 16.5002 14.5996C16.1136 14.5996 15.8002 14.913 15.8002 15.2996V16.2996C15.8002 16.6862 16.1136 16.9996 16.5002 16.9996C16.8868 16.9996 17.2002 16.6862 17.2002 16.2996V15.2996Z" fill="currentColor"/>
					<path fill-rule="evenodd" clip-rule="evenodd" d="M14.6998 8.42648V6.4916C14.6998 5.06618 13.3596 4.02961 11.9818 4.36232L5.98057 5.60497L5.9672 5.6083C4.98994 5.85112 4.2998 6.72565 4.2998 7.734V18.2998H3.9998C3.61321 18.2998 3.2998 18.6132 3.2998 18.9998C3.2998 19.3864 3.61321 19.6998 3.9998 19.6998H19.9998C20.3864 19.6998 20.6998 19.3864 20.6998 18.9998C20.6998 18.6132 20.3864 18.2998 19.9998 18.2998H19.6998V10.8202C19.6998 10.0098 19.1278 9.31209 18.3332 9.15316L14.6998 8.42648ZM12.3048 5.72458C12.8154 5.59772 13.2998 5.98223 13.2998 6.4916V18.2998H5.6998V7.734C5.6998 7.37792 5.94138 7.06272 6.2935 6.96988L12.2914 5.72791L12.3048 5.72458ZM14.6998 18.2998H18.2998V10.8202C18.2998 10.6771 18.1989 10.554 18.0586 10.526L14.6998 9.85421V18.2998Z" fill="currentColor"/>
				</svg>
				<?php $renderMarkTip($companyName); ?>
			</span>
			<?php
		};

		$providerCode = (string)($row['provider'] ?? '');
		$providerLabel = $getProviderLabel($providerCode);
		if ($providerLabel !== '')
		{
			$isGoskey = $isGoskeyProvider($providerCode, $header);
			$parts[] = static function () use ($providerLabel, $isGoskey, $renderProviderGlyph, $renderMarkTip): void {
				?>
				<span
					class="sign-protocol__party-icon sign-protocol__party-icon--provider<?= $isGoskey ? ' sign-protocol__party-icon--goskey' : '' ?>"
					data-test-id="sign-protocol-party-provider"
				>
					<?php // the mark of Goskey keeps its air inside the plate; the glyph of the library stands at 18 ?>
					<?php $renderProviderGlyph($isGoskey, $isGoskey ? 20 : 18); ?>
					<?php $renderMarkTip($providerLabel); ?>
				</span>
				<?php
			};
		}

		if (($header['has1C'] ?? false) === true)
		{
			$hcmLinkId = (int)($header['hcmLinkCompanyId'] ?? 0);
			$parts[] = static function () use ($hcmLinkId, $renderMarkTip): void {
				?>
				<?php // the glyph of ui.icon-set/main/1c.svg - the mark of the vendor, not letters set by hand ?>
				<span
					class="sign-protocol__party-icon sign-protocol__party-icon--1c"
					data-test-id="sign-protocol-party-1c"
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
						<path fill-rule="evenodd" clip-rule="evenodd" d="M0.0327169 10.795H1.63585V17.9675H3.10811V9.31543H0V10.795H0.0327169ZM7.85206 12.3713C7.85206 10.2164 9.61878 8.47953 11.8108 8.47953C13.9374 8.47953 15.7041 10.152 15.7696 12.2427H17.2418C17.1764 9.34795 14.7553 7 11.7781 7C8.76814 7 6.31437 9.41228 6.31437 12.3713C6.31437 15.3304 8.76814 17.7427 11.7781 17.7427H22.9673V16.2953H11.7781C9.61878 16.2632 7.85206 14.5263 7.85206 12.3713ZM1.27588 8.6085H3.76237V18.0003H5.23463V7.16113H1.27588V8.6085V8.6085ZM9.94595 12.3713C9.94595 11.3743 10.7966 10.538 11.8108 10.538C12.7923 10.538 13.6102 11.2778 13.6757 12.2427H15.1479C15.0825 10.4737 13.6102 9.09064 11.8108 9.09064C9.97866 9.09064 8.47368 10.5702 8.47368 12.3713C8.47368 14.1725 9.97866 15.652 11.8108 15.652H23V14.2047H11.8108C10.7966 14.2047 9.94595 13.3684 9.94595 12.3713Z" fill="currentColor"/>
					</svg>
					<?php $renderMarkTip(
						(string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PARTY_1C'),
						$hcmLinkId > 0
							? (string)Loc::getMessage(
								'SIGN_B2E_PROTOCOL_PRINT_PARTY_TIP_HCM_LINK',
								['#VALUE#' => $hcmLinkId],
							)
							: '',
					); ?>
				</span>
				<?php
			};
		}

		?>
		<span class="sign-protocol__party-icons">
			<?php foreach ($parts as $index => $part): ?>
				<?php if ($index > 0): ?>
					<span class="sign-protocol__party-plus" aria-hidden="true">
						<?php // the glyph of ui.icon-set/outline/plus-l.svg: thin, not a bold text character ?>
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none">
							<path d="M11.2998 18.3C11.2998 18.6866 11.6132 19 11.9998 19C12.3864 19 12.6998 18.6866 12.6998 18.3V12.6998H18.3C18.6866 12.6998 19 12.3864 19 11.9998C19 11.6132 18.6866 11.2998 18.3 11.2998H12.6998V5.7C12.6998 5.3134 12.3864 5 11.9998 5C11.6132 5 11.2998 5.3134 11.2998 5.7V11.2998H5.7C5.3134 11.2998 5 11.6132 5 11.9998C5 12.3864 5.3134 12.6998 5.7 12.6998H11.2998V18.3Z" fill="currentColor"/>
						</svg>
					</span>
				<?php endif; ?>
				<?php $part(); ?>
			<?php endforeach; ?>
		</span>
		<?php
	};
	/** The counter of a section: how many already acted of how many are expected; green once they all did. */
	$renderSectionCounter = static function (int $done, int $total) use ($escape): void
	{
		$isDone = $total > 0 && $done >= $total;
		?>
		<span
			class="sign-protocol__counter<?= $isDone ? ' sign-protocol__counter--done' : '' ?> ui-text --2xs --accent"
			data-test-id="sign-protocol-section-counter"
		>
			<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
				<path d="m2 6.2 2.6 2.6L10 3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
			</svg>
			<?php // the count of those who acted carries the accent; the expected total stays quiet ?>
			<span class="sign-protocol__counter-num"><?= $escape((string)$done) ?></span><?= $escape(' / ' . $total) ?>
		</span>
		<?php
	};
	/**
	 * One person of the screen: the face, the name with the badge of what they did, and one quiet line of who
	 * they are and when they acted. Everything else the protocol knows about them lives in the list of the
	 * members - a card that says it all twice reads as noise.
	 */
	$renderPersonRow = static function (array $row, array $header, bool $withIcons = false) use (
		$escape,
		$getStatusLabel,
		$getStatusTint,
		$renderAvatar,
		$renderChip,
		$getAvatarPath,
		$formatDateHuman,
		$emptyValue,
		$renderPartyIcons,
	): void {
		$rowStatus = (string)($row['rowStatus'] ?? '');
		$rowName = (string)($row['name'] ?? '');
		$avatarPath = $getAvatarPath($row['avatarUrl'] ?? null);
		$acted = in_array($rowStatus, ['signed', 'approved', 'filled', 'refused'], true);
		$subParts = [];
		$position = (string)($row['position'] ?? '');
		$department = (string)($row['department'] ?? '');
		if ($position !== '' || $department !== '')
		{
			$subParts[] = $position !== '' ? $position : $department;
		}
		if ($acted && (string)($row['actedAt'] ?? '') !== '')
		{
			$subParts[] = $formatDateHuman($row['actedAt']);
		}
		?>
		<div class="sign-protocol__person" data-test-id="sign-protocol-person">
			<?php $renderAvatar($avatarPath, $rowName, 36, 'sign-protocol__person-avatar', 'sign-protocol-person-avatar'); ?>
			<div class="sign-protocol__person-main">
				<div class="sign-protocol__person-line">
					<?php // a name cut by the row is still read in full: the tooltip carries it whole ?>
					<span
						class="sign-protocol__person-name ui-text --sm --accent"
						<?php if ($rowName !== ''): ?>title="<?= $escape($rowName) ?>"<?php endif; ?>
					><?= $escape($rowName === '' ? $emptyValue() : $rowName) ?></span>
					<?php $renderChip(
						(string)$getStatusLabel($rowStatus),
						$getStatusTint($rowStatus),
						'--xs',
						'sign-protocol-person-status',
					); ?>
				</div>
				<?php if ($subParts !== []): ?>
					<span
						class="sign-protocol__person-sub ui-text --2xs"
						title="<?= $escape(implode(' · ', $subParts)) ?>"
					><?= $escape(implode(' · ', $subParts)) ?></span>
				<?php endif; ?>
			</div>
			<?php if ($withIcons): ?>
				<?php // the mockup parts the person from the chain of marks with a hairline ?>
				<span class="sign-protocol__party-divider" aria-hidden="true"></span>
				<?php $renderPartyIcons($row, $header); ?>
			<?php endif; ?>
		</div>
		<?php
	};
	/**
	 * The employees folded into a row of faces: the screen says who and how many, the list says everything.
	 * The whole row is one button - a reader who wants the list clicks the faces, not a word next to them.
	 */
	$renderFacepile = static function (array $rows, int $total, string $membersUrl) use (
		$escape,
		$getAvatarPath,
		$renderAvatar,
	): void {
		$faces = array_slice($rows, 0, 8);
		$more = max(0, $total - count($faces));
		?>
		<button
			type="button"
			class="sign-protocol__facepile"
			data-members-url="<?= $escape($membersUrl) ?>"
			data-test-id="sign-protocol-facepile"
			aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_FACEPILE_LABEL', ['#N#' => (string)$total])) ?>"
		>
			<?php if ($faces === []): ?>
				<span class="sign-protocol__face-more ui-text --2xs --accent">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_FACEPILE_SHOW_ALL', ['#N#' => (string)$total])) ?>
				</span>
			<?php endif; ?>
			<?php foreach ($faces as $row): ?>
				<?php $renderAvatar(
					$getAvatarPath($row['avatarUrl'] ?? null),
					(string)($row['name'] ?? ''),
					36,
					'sign-protocol__face',
					'sign-protocol-face',
					true,
				); ?>
			<?php endforeach; ?>
			<?php if ($more > 0): ?>
				<span class="sign-protocol__face-more ui-text --2xs --accent">+<?= $escape((string)$more) ?></span>
			<?php endif; ?>
			<?php // the way out is shown: the chevron of ui.icon-set/outline/chevron-right-m.svg ?>
			<span class="sign-protocol__facepile-arrow" aria-hidden="true">
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none">
					<path fill-rule="evenodd" clip-rule="evenodd" d="M9.53999 6.53999C9.79383 6.28615 10.2054 6.28615 10.4592 6.53999L15.4592 11.54C15.7131 11.7938 15.7131 12.2054 15.4592 12.4592L10.4592 17.4592C10.2054 17.7131 9.79383 17.7131 9.53999 17.4592C9.28615 17.2054 9.28615 16.7938 9.53999 16.54L14.0804 11.9996L9.53999 7.45923C9.28615 7.20539 9.28615 6.79383 9.53999 6.53999Z" fill="currentColor"/>
				</svg>
			</span>
		</button>
		<?php
	};
	/**
	 * A page with nothing to lay out says why in the middle of its card: an icon so the eye lands somewhere,
	 * and the reason in plain words. The icon names the kind of the reason - a lock for the rights, a
	 * magnifier for a document that is not there, people for a list, a sheet for everything else - because
	 * the reason is read after the icon is seen.
	 */
	$renderEmptyState = static function (string $icon, ?string $text) use ($escape): void {
		?>
		<div class="sign-protocol__empty" data-test-id="sign-protocol-empty-state">
			<span class="sign-protocol__empty-icon" aria-hidden="true">
				<?php if ($icon === 'lock'): ?>
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none">
						<rect x="5" y="10.5" width="14" height="9.5" rx="2" stroke="currentColor" stroke-width="1.7"/>
						<path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
						<path d="M12 14.5v2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
					</svg>
				<?php elseif ($icon === 'search'): ?>
					<?php // the glyph of ui.icon-set/outline/search.svg ?>
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none">
						<path fill-rule="evenodd" clip-rule="evenodd" d="M15.0592 16.0491C13.8973 16.9731 12.4264 17.5252 10.8266 17.5252C7.06795 17.5252 4.021 14.4782 4.021 10.7196C4.021 6.96101 7.06795 3.91406 10.8266 3.91406C14.5852 3.91406 17.6321 6.96101 17.6321 10.7196C17.6321 12.3741 17.0417 13.8907 16.0601 15.0702L19.9948 19.0049C20.2682 19.2782 20.2682 19.7215 19.9948 19.9948C19.7215 20.2682 19.2782 20.2682 19.0049 19.9948L15.0592 16.0491ZM16.2321 10.7196C16.2321 13.705 13.812 16.1252 10.8266 16.1252C7.84115 16.1252 5.421 13.705 5.421 10.7196C5.421 7.73421 7.84115 5.31406 10.8266 5.31406C13.812 5.31406 16.2321 7.73421 16.2321 10.7196Z" fill="currentColor"/>
					</svg>
				<?php elseif ($icon === 'people'): ?>
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none">
						<circle cx="9" cy="8.5" r="3.2" stroke="currentColor" stroke-width="1.7"/>
						<path d="M3.5 19.5c.6-3 2.9-4.7 5.5-4.7s4.9 1.7 5.5 4.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
						<path d="M15.5 5.7a3.2 3.2 0 0 1 0 5.6M17.6 15.1c1.6.8 2.6 2.3 2.9 4.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
					</svg>
				<?php else: ?>
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none">
						<path d="M6 3.5h8l4 4V20.5H6v-17Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
						<path d="M14 3.5v4h4" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
						<path d="M9 12h6M9 15.5h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
					</svg>
				<?php endif; ?>
			</span>
			<p class="sign-protocol__empty-text ui-text --sm"><?= $escape($text) ?></p>
		</div>
		<?php
	};
	/**
	 * A warning that does not empty the page: the sheet below it is complete except for the one thing the
	 * band names, so the band stands above the content instead of replacing it.
	 */
	$renderWarning = static function (string $text) use ($escape): void {
		?>
		<div class="sign-protocol__warning ui-text --sm">
			<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
				<path d="M10 3.2 18 16.5H2L10 3.2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
				<path d="M10 8.2v3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
				<circle cx="10" cy="14" r="0.9" fill="currentColor"/>
			</svg>
			<span><?= $escape($text) ?></span>
		</div>
		<?php
	};

	return [
		'title' => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_TITLE'),
		'header' => $header,
		'rows' => is_array($arResult['ROWS'] ?? null) ? $arResult['ROWS'] : [],
		'splitBySide' => $splitBySide,
		'error' => $arResult['ERROR'] ?? null,
		'limitExceeded' => ($arResult['LIMIT_EXCEEDED'] ?? false) === true,
		// unknown state is not a proof that the requisites are trustworthy, so the default is "unavailable"
		'signatureDataAvailable' => (bool)($header['signatureDataAvailable'] ?? false),
		'isFinal' => (bool)($header['isFinal'] ?? false),
		'escape' => $escape,
		'emptyValue' => $emptyValue,
		'formatDate' => $formatDate,
		'formatDateHuman' => $formatDateHuman,
		'formatDayHuman' => $formatDayHuman,
		'formatMomentDayHuman' => $formatMomentDayHuman,
		'formatTimeZone' => $formatTimeZone,
		'getRoleLabel' => $getRoleLabel,
		'getProviderLabel' => $getProviderLabel,
		'getStatusLabel' => $getStatusLabel,
		'getStatusTint' => $getStatusTint,
		'getDocumentStatusChip' => $getDocumentStatusChip,
		'getCertificateText' => $getCertificateText,
		'getProcurationText' => $getProcurationText,
		'getAvatarPath' => $getAvatarPath,
		'isGoskeyProvider' => $isGoskeyProvider,
		'renderStyles' => $renderStyles,
		'renderHead' => $renderHead,
		'renderMember' => $renderMember,
		'renderFootnote' => $renderFootnote,
		'renderChip' => $renderChip,
		'renderAvatar' => $renderAvatar,
		'renderPersonRow' => $renderPersonRow,
		'renderPartyIcons' => $renderPartyIcons,
		'renderProviderGlyph' => $renderProviderGlyph,
		'renderSectionCounter' => $renderSectionCounter,
		'renderFacepile' => $renderFacepile,
		'renderEmptyState' => $renderEmptyState,
		'renderWarning' => $renderWarning,
	];
};
