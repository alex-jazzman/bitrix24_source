/* eslint-disable */
declare global {
	namespace BX.BIConnector {
		type HealthcheckSnapshot = {
			status: HealthcheckStatus;
			proxy?: HealthcheckCheck;
			nodes: HealthcheckCheck[];
			nodesCheck?: {
				status: string;
				code?: string;
			};
			nextAllowedAt?: string;
			resultDeadline?: string;
			errorCode?: string;
			retryAfter?: number;
			checkedAt?: string;
		};

		type HealthcheckStatus = 'IDLE' | 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PORTAL_UNAVAILABLE' | 'NODES_CHECK_REJECTED' | 'RESULT_MISSING' | 'FAILED';

		type HealthcheckCheck = {
			status: 'SUCCESS' | 'FAILED';
			httpCode?: number;
			address?: string;
			egressAddresses?: string[];
			node?: string;
			publicHost?: string;
			remoteIp?: string;
			latencyMs?: number;
			errors?: Array<{
				code: string;
				message?: string;
			}>;
		};

		class PortalHealthcheck {
			static mount(options: MountOptions): PortalHealthcheck;
			constructor({ rootElement, client }: MountOptions);
			renderSnapshot(snapshot: HealthcheckSnapshot): void;
			destroy(): void;
		}

		function mountPortalHealthcheck(rootElement: HTMLElement): PortalHealthcheck;
	}
}

type MountOptions = {
	rootElement: HTMLElement;
	client?: HealthcheckClient;
};

declare class HealthcheckClient {
	get(): Promise<BX.BIConnector.HealthcheckSnapshot>;
	start(): Promise<BX.BIConnector.HealthcheckSnapshot>;
}

export {};
