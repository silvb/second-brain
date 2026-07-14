// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
	integrations: [
		starlight({
			title: 'Second Brain',
			customCss: ['./src/styles/dracula.css'],
			expressiveCode: {
				themes: ['dracula'],
			},
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/silvb/second-brain' }],
			sidebar: [
				{
					label: 'AI Agentic Coding',
					items: [{ autogenerate: { directory: 'ai-agentic-coding' } }],
				},
				{
					label: 'Product Engineering',
					items: [{ autogenerate: { directory: 'product-engineering' } }],
				},
				{
					label: 'Fitness',
					items: [{ autogenerate: { directory: 'fitness' } }],
				},
				{
					label: 'Music',
					items: [{ autogenerate: { directory: 'music' } }],
				},
			],
		}),
	],
});
