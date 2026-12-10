import { copyEventId as copyEventIdAction, init as initApplication } from './application/audit-log';
import { ensureAuditLogStylesheet } from './lib/stylesheet';

ensureAuditLogStylesheet();

export function init(params: unknown): void
{
	ensureAuditLogStylesheet();
	initApplication(params);
}

export function copyEventId(eventId: number): void
{
	copyEventIdAction(eventId);
}
