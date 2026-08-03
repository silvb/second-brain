// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import mermaid from 'astro-mermaid';

// https://astro.build/config
export default defineConfig({
	integrations: [
		// Diagrams are ```mermaid fences: text-based, diffable, reviewable in a
		// PR, and an agent can author them. Must come before starlight().
		mermaid({
			theme: 'dark',
			autoTheme: true,
		}),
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
			],
		}),
	],
});
