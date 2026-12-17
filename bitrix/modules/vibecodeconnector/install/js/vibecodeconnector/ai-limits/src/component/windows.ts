import { defineComponent, type PropType } from 'ui.vue3';
import { type LimitsView } from '../const/types';
import { Window } from './window';

export const PersonalWindows = defineComponent({
	name: 'VibecodeconnectorAiLimitsPersonalWindows',
	components: { Window },
	props: {
		scope: { type: String, default: 'personal' },
		windows: { type: Array as PropType<LimitsView['windows']>, required: true },
		loading: { type: Boolean, default: false },
		historical: { type: Boolean, default: false },
		tileSize: { type: Number, default: 60 },
	},
	template: `
		<div class="vibecodeconnector-ai-limits-windows"
			:class="{ '--linear': scope === 'company', '--tiles': scope === 'personal' }">
			<Window v-for="window in windows" :key="window.id" :window="window" :loading="loading"
				:scope="scope" :historical="historical" :tile="scope === 'personal'" :tileSize="tileSize"/>
		</div>
	`,
});
