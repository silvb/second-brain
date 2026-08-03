import { defineCollection, z } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

// Pipeline frontmatter. Every field is optional so articles written before the
// pipeline existed still build; the checks in scripts/check/ are what push new
// articles toward filling them in.
const pipeline = z.object({
	/** Raw material this article is built on, with the date it was read. */
	sources: z
		.array(
			z.object({
				url: z.string().url(),
				accessed: z.coerce.date(),
			}),
		)
		.optional(),

	/** Last time a human confirmed the article is still true. */
	verified: z.coerce.date().optional(),

	/**
	 * Upstream versions this article asserts, e.g. `claude-code: "1.0.30"`.
	 * Makes staleness detection a diff instead of asking a model whether an
	 * article is "still true".
	 */
	pins: z.record(z.string(), z.string()).optional(),

	/** Was the first draft agent-written. */
	generated: z.boolean().default(false),

	/** Opt out of the concreteness requirement in check-illustration. */
	prose_ok: z.boolean().default(false),
});

export const collections = {
	docs: defineCollection({ loader: docsLoader(), schema: docsSchema({ extend: pipeline }) }),
};
