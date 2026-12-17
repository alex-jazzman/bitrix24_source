/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_infrastructure_service_aiAgent, main_core) {
	'use strict';

	let isPullSubscribed = false;
	async function prepareChannel() {
		const {
			SetupTemplate
		} = await main_core.Runtime.loadExtension('bizproc.setup-template').then(exports => exports);
		if (!isPullSubscribed) {
			SetupTemplate.subscribeOnPull();
			isPullSubscribed = true;
		}
	}

	const SETUP_TEMPLATE_FAILURE = 'bizproc.setup-template extension is not available';
	class AiAgentLauncherFeature {
		async launch() {
			try {
				await prepareChannel();
			} catch (error) {
				console.error(SETUP_TEMPLATE_FAILURE, error);
				return {
					success: false,
					errors: [{
						message: SETUP_TEMPLATE_FAILURE,
						code: '',
						customData: {}
					}]
				};
			}
			const [launchError] = await booking_infrastructure_service_aiAgent.aiAgentService.launch();
			if (launchError !== null) {
				return {
					success: false,
					errors: launchError?.errors ?? []
				};
			}
			return {
				success: true,
				errors: []
			};
		}
	}
	const aiAgentLauncherFeature = new AiAgentLauncherFeature();

	const AiAgentErrorCode = Object.freeze({
		START_ACCESS_DENIED: 'AI_AGENT_START_ACCESS_DENIED'
	});

	exports.AiAgentErrorCode = AiAgentErrorCode;
	exports.aiAgentLauncherFeature = aiAgentLauncherFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Infrastructure.Service, BX);
//# sourceMappingURL=ai-agent-launcher.bundle.js.map
