<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Im;

/**
 * The single im call an access request makes: one personal confirmable notification about a
 * request for access to an article, addressed to one recipient (EVENT-01 of the access request
 * SDD - not the push contract of the same name).
 *
 * Kept as an interface because {@see ImNotificationGateway} is final and nothing can stand in for
 * it: a background delivery that depended on the gateway directly would write into b_im_message in
 * every one of its own tests. The delivery and its tests take this interface, production hands them
 * the gateway - the same seam the module already uses to keep the Internal layer off the agent
 * infrastructure ({@see \Bitrix\Note\Internal\Service\Access\SubtreeWidenDeferralSink}).
 */
interface AccessRequestNotifier
{
	/**
	 * Sends the notification of one request generation to one recipient. Who the recipients are and
	 * when they are reached is the caller's decision: an implementation sends exactly one message
	 * per call and re-reads nothing - $requestId names the generation the message belongs to.
	 *
	 * @return bool false only when im accepted the call and refused the message; a portal without im
	 *              degrades silently and reads as delivered.
	 */
	public function notifyAccessRequest(int $recipientId, int $documentId, int $requesterId, string $requestId): bool;
}
