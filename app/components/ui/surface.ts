/** Visual contract shared by local Reka adapters and YunLeFun Design panels. */
export const panelSurface = 'ylf-liquid-surface ylf-liquid-surface--strong text-popover-foreground'

export const liquidCard = `${panelSurface} min-w-0 rounded-3xl border p-4 sm:p-6`

export const panelOverlay = 'bg-[var(--ylf-c-overlay)] backdrop-filter-[var(--ylf-overlay-blur)]'

/** Match Design's dropdown/select geometry and interaction states without replacing Reka behavior. */
export const menuSurface = 'ylf-liquid-surface text-popover-foreground ylf-menu-surface rounded-[var(--ylf-radius-menu)] [font-family:var(--ylf-font-body)]'

export const liquidTile = 'ylf-liquid-tile border border-border/70 bg-muted/25'

export const liquidPill = 'ylf-liquid-pill inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-background px-2 py-0.5 text-[11px] font-medium text-foreground/80'

export const menuItem = 'min-h-9 pointer-coarse:min-h-11 gap-2 rounded-[var(--ylf-radius-menu-item)] px-3 py-2 text-[length:var(--ylf-text-sm)] leading-5 text-popover-foreground not-data-[variant=destructive]:data-highlighted:bg-[var(--ylf-c-brand-soft)] not-data-[variant=destructive]:data-highlighted:text-primary not-data-[variant=destructive]:data-highlighted:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ylf-c-brand)_12%,transparent)] [&[aria-current=true]]:bg-[var(--ylf-c-brand-soft)] [&[aria-current=true]]:text-primary cursor-pointer'
