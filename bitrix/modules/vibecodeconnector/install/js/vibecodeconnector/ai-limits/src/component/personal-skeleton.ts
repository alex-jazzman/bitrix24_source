import { defineComponent } from 'ui.vue3';
import { BLine, BCircle } from 'ui.system.skeleton.vue';

import './personal-skeleton.css';

export const PersonalSkeleton = defineComponent({
	name: 'VibecodeconnectorAiLimitsPersonalSkeleton',
	components: { BLine, BCircle },
	template: `
		<div class="vibecodeconnector-ai-limits-personal-skeleton" aria-hidden="true"
			data-testid="ai-limits-personal-skeleton">
			<div class="vibecodeconnector-ai-limits-personal__card --subscription">
				<BLine :width="72" :height="29"/>
				<div class="vibecodeconnector-ai-limits-personal__subscription-details">
					<div class="vibecodeconnector-ai-limits-personal-skeleton__charge">
						<BLine :height="19"/>
					</div>
				</div>
				<BLine :width="120" :height="32" :radius="10"/>
			</div>
			<div class="vibecodeconnector-ai-limits-personal__card --quotas">
				<div class="vibecodeconnector-ai-limits-personal__quota-heading">
					<BLine :width="64" :height="20"/>
				</div>
				<div class="vibecodeconnector-ai-limits-windows --tiles">
					<div v-for="index in 3" :key="index"
						class="vibecodeconnector-ai-limits-window --tile"
						data-testid="ai-limits-personal-skeleton-quota">
						<BCircle :size="68"/>
						<BLine :width="64" :height="19"/>
						<BLine :width="72" :height="16"/>
					</div>
				</div>
			</div>
			<div class="vibecodeconnector-ai-limits-personal__card --explanation">
				<div class="vibecodeconnector-ai-limits-personal-skeleton__explanation-title">
					<BLine :width="164" :height="20"/>
				</div>
				<BLine v-for="index in 5" :key="index" :height="17"/>
				<BLine :width="172" :height="17"/>
			</div>
		</div>
	`,
});
