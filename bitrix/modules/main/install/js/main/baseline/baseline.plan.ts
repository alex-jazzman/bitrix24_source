/**
 * Baseline browser versions.
 *
 * Minimum browser versions based on Baseline Widely Available standard.
 * Safari is compared by major and minor version: the build reads the numbers as text,
 * so 17.10 stays above 17.4.
 * Update: npm run plan (from tools/)
 */

export const date = '12.11.2026';

export const versions: Record<string, number> = {
	chrome: 124,
	edge: 124,
	firefox: 125,
	safari: 17.4,
};
