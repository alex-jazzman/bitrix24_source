<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

/**
 * The b_agent protocol shared by the two background passes of ONE access request generation - the
 * delivery of its notifications and their removal.
 *
 * Neither pass keeps a queue of its own: b_agent is the queue, one row per pending generation, and
 * the row's NAME carries the whole state - `run(documentId, requesterId, requestId, <state>)`. The
 * string a tick returns replaces that NAME (CAgent::ExecuteAgents), so a tick saves its place by
 * returning itself with the state moved on, and returning '' deletes the row. What that state means
 * belongs to the pass; naming the generation, registering it once and writing a failure down are
 * the same for both and live here.
 *
 * The migrations deliberately register neither: a row appears under one request, and a portal with
 * nothing to deliver or to clean up carries none at all.
 *
 * The NAME is eval'd by the agent framework, so nothing but integers and one canonical request id
 * ever reaches it - {@see isRequestId()} is what every entry point refuses anything else by.
 */
abstract class AccessRequestGenerationAgent
{
	/**
	 * Delay between ticks of one generation. Not a background heartbeat: a row exists only while a
	 * generation still has work left, so an idle portal never waits this out.
	 */
	protected const AGENT_INTERVAL = 300;

	private const REQUEST_ID_PATTERN = '/^[0-9a-f]{32}$/D';

	/**
	 * The state a first tick starts from, in the order run() takes it after the generation.
	 *
	 * @return int[]
	 */
	abstract protected static function initialState(): array;

	/** Audit type the failures of this pass are written under. */
	abstract protected static function failureAuditTypeId(): string;

	/**
	 * Registers the pass over one generation, idempotently: a retry of the same caller adds no
	 * second row. AddAgent's own dedup by NAME is not enough once a tick has moved the state the
	 * NAME carries, so what is looked up is the prefix that identifies the generation.
	 *
	 * Runs on the caller's connection, hence inside the caller's transaction when there is one: the
	 * obligation commits or rolls back with what it belongs to. A fresh row gets NEXT_EXEC = now
	 * (CAgent::Add), so the pass starts on the next hit instead of waiting out an interval.
	 *
	 * @return bool false when nothing was registered - the caller must then not go through with the
	 *              step this obligation belongs to.
	 */
	public static function schedule(int $documentId, int $requesterId, string $requestId): bool
	{
		if ($documentId <= 0 || $requesterId <= 0 || !static::isRequestId($requestId))
		{
			return false;
		}

		if (static::isScheduled($documentId, $requesterId, $requestId))
		{
			return true;
		}

		$agentId = \CAgent::AddAgent(
			static::expression($documentId, $requesterId, $requestId, ...static::initialState()),
			'note',
			'N',
			self::AGENT_INTERVAL,
			'',
			'Y',
			'',
			100,
			false,
			false,
		);

		return (int)$agentId > 0;
	}

	/**
	 * Everything in the agent NAME that names the generation and nothing a tick changes: the handle
	 * the idempotent registration looks the task up by, and the one an observer - an operator, a
	 * test counting rows - finds it by whatever state it has reached. Append '%' for a LIKE.
	 */
	public static function agentNamePrefix(int $documentId, int $requesterId, string $requestId): string
	{
		return static::class . '::run(' . $documentId . ', ' . $requesterId . ", '" . $requestId . "'";
	}

	/** The b_agent NAME of one generation at one point of its pass. */
	protected static function expression(
		int $documentId,
		int $requesterId,
		string $requestId,
		int ...$state
	): string
	{
		return static::agentNamePrefix($documentId, $requesterId, $requestId)
			. ', ' . implode(', ', $state)
			. ');'
		;
	}

	/**
	 * Asks the agent framework for the next tick after $seconds instead of the standard interval.
	 * CAgent::ExecuteAgents reads this global back once the tick returns, so it is set on the way out
	 * and moves one NEXT_EXEC rather than the interval the row keeps.
	 */
	protected static function rescheduleIn(int $seconds): void
	{
		global $pPERIOD;

		$pPERIOD = max(1, $seconds);
	}

	protected static function isRequestId(string $requestId): bool
	{
		return preg_match(self::REQUEST_ID_PATTERN, $requestId) === 1;
	}

	protected static function logFailure(
		int $documentId,
		int $requesterId,
		string $requestId,
		string $message
	): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => static::failureAuditTypeId(),
			'MODULE_ID' => 'note',
			'DESCRIPTION' => static::class . ': document ' . $documentId
				. ', requester ' . $requesterId
				. ', request ' . $requestId
				. ' - ' . $message,
		]);
	}

	private static function isScheduled(int $documentId, int $requesterId, string $requestId): bool
	{
		$rows = \CAgent::GetList([], [
			'MODULE_ID' => 'note',
			'NAME' => static::agentNamePrefix($documentId, $requesterId, $requestId) . '%',
		]);

		return (bool)$rows->Fetch();
	}
}
