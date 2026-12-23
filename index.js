import Schema from '@deepseek-ai/schemastery'

/** The reduction is deliberately off until the user opts in from Plugin Manager. */
export const Config = Schema.object({
  enabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('Hide only the decorative duplicate used for running-text shimmer.'),
})

/** This bundle has no Host behavior; all runtime effect and UI live in Client slots. */
export function apply() {}
