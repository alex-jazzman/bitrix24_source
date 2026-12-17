import { type BundleConfig } from '@bitrix/chef';

export default {
	input: './src/booking.ts',
	output: './dist/booking.bundle.js',
	namespace: 'BX.Booking.Lib',
} as BundleConfig;
