window.__ModuleLoader__.load({
  id: '@local/dsh-smooth',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dshSmooth'
    const PLUGIN_ID = 'dsh-smooth'
    const UNAVAILABLE = Object.freeze({
      status: 'unavailable',
      writable: false,
      revision: 0,
      value: Object.freeze({ enabled: false }),
    })

    // React 18 and 19 can serialize the same boolean attribute differently.
    const ROOT = 'span[data-shimmer="true"]'
    const COPY = `${ROOT} > span[aria-hidden="true"][inert]`
    const ICON = '.bw-tree .bw-row span.bw-pulse'
    const LABEL = '.bw-tree .bw-row span.bw-row-label.bw-pulse-text'
    const REDUCE_CSS = `
@media (prefers-reduced-motion: no-preference) {
  ${COPY} {
    display: none !important;
  }
}`

    const SWITCH_CSS = `
.dsh-smooth-switch:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  .dsh-smooth-switch > span { transition: transform 120ms ease; }
}`

    const dictionaries = {
      en: {
        title: 'Reduce running-text shimmer',
        description: 'Hide only the moving highlight. Keep the text, status and controls. Changes save automatically.',
        enabled: 'Setting on',
        disabled: 'Setting off',
        saving: 'Saving…',
        readOnly: 'Read only',
        unavailable: 'This setting is temporarily unavailable.',
        failed: 'Could not save this setting. Try again.',
      },
      zh: {
        title: '减少运行文字闪动',
        description: '只隐藏扫过文字的高光，保留原文、状态和控件。更改自动保存。',
        enabled: '功能已开启',
        disabled: '功能已关闭',
        saving: '正在保存…',
        readOnly: '只读',
        unavailable: '此设置暂不可用。',
        failed: '设置未能保存，请重试。',
      },
    }

    // One read per explicit request. No text, identifiers or per-element data leave the page.
    function snapshot(control) {
      const state = control?.getSnapshot()
      const copies = document.querySelectorAll(COPY)
      // Compare siblings in the same TextShimmer, including mounted but hidden rows.
      const pairs = { originalsShown: 0, hiddenParents: 0, hiddenOriginals: 0, missingOriginals: 0 }
      const shown = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true })
      for (const copy of copies) {
        const original = copy.previousElementSibling
        if (!original?.matches('span:first-child:not([inert]):not([aria-hidden="true"])')) pairs.missingOriginals++
        else if (shown(original)) pairs.originalsShown++
        else if (!shown(copy.parentElement)) pairs.hiddenParents++
        else pairs.hiddenOriginals++
      }
      const count = (nodes, matches) => Array.from(nodes).filter(matches).length
      const running = document.getAnimations().filter(a => a.playState === 'running')
      const onTarget = selector => count(running, a => a.effect?.target?.closest?.(selector))
      // A status ring inside a glow has its own animation. It is not the glow.
      const direct = (selector, name) => count(running, a =>
        a.animationName === name && !a.effect?.pseudoElement && a.effect?.target?.matches?.(selector))
      const icons = direct(ICON, 'bw-breathe')
      const labels = direct(LABEL, 'bw-breathe-text')
      const pulseNodes = document.querySelectorAll(`${ICON}, ${LABEL}`)
      return {
        visible: document.visibilityState === 'visible',
        focused: document.hasFocus(),
        settingsOpen: !!document.querySelector('.dsh-smooth-switch'),
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        enabled: state?.status === 'ready' ? state.value?.enabled === true : null,
        sheets: document.querySelectorAll('style[data-dsh-smooth="running-text-shimmer"]').length,
        copies: copies.length,
        hiddenCopies: count(copies, node => getComputedStyle(node).display === 'none'),
        ...pairs,
        shimmerRunning: onTarget(COPY),
        running: running.length,
        workspacePulse: icons + labels,
        iconPulse: icons,
        labelPulse: labels,
        pulseNodes: pulseNodes.length,
        pulseVisible: count(pulseNodes, shown),
        otherWorkspaceAnimations: onTarget('.bw-tree .bw-row') - icons - labels,
        themeGlow: onTarget('.dsh-theme-glow'),
        petPlaying: count(document.querySelectorAll('video.dsh-pet-video'), v => !v.paused && !v.ended),
      }
    }

    function registerInspection(registry, control) {
      return registry.register({
        manifest: {
          id: 'DshSmooth',
          description: 'Read-only motion diagnostics for this client.',
          methods: [{
            name: 'snapshot',
            description: 'Read setting flags and aggregate animation counts, without page text.',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false },
            outputSchema: { description: 'Booleans and counts; enabled is null while the setting is unavailable.' },
          }],
        },
        async query(method) {
          if (method !== 'snapshot') throw new Error('Unsupported motion query')
          return snapshot(control)
        },
      })
    }

    function useControl(control) {
      const subscribe = React.useCallback(
        (listener) => control ? control.subscribe(listener) : () => {},
        [control],
      )
      const getSnapshot = React.useCallback(
        () => control ? control.getSnapshot() : UNAVAILABLE,
        [control],
      )
      return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    }

    function MotionStyle({ control }) {
      const state = useControl(control)
      if (state?.status !== 'ready' || state?.value?.enabled !== true) return null
      // React owns this style node through shell.overlay; its exact selector only
      // hides TextShimmer's aria-hidden/inert duplicate. It never scans or mutates DOM.
      return h('style', { 'data-dsh-smooth': 'running-text-shimmer' }, REDUCE_CSS)
    }

    function Setting({ control, t, summaryOnly }) {
      const state = useControl(control)
      const loaded = state?.status === 'ready'
      const enabled = loaded && state.value?.enabled === true
      const ready = loaded && state.writable
        && Number.isFinite(state?.revision) && typeof control?.mutate === 'function'
      const [busy, setBusy] = React.useState(false)
      const [failed, setFailed] = React.useState(false)

      const change = async () => {
        if (!ready || busy) return
        setFailed(false)
        setBusy(true)
        try {
          const accepted = await control.mutate([
            { op: 'set', path: ['enabled'], value: !enabled },
          ], state.revision)
          if (!accepted) setFailed(true)
        } catch {
          setFailed(true)
        } finally {
          setBusy(false)
        }
      }

      const status = !loaded ? 'unavailable' : busy ? 'saving' : enabled ? 'enabled' : 'disabled'
      if (summaryOnly) return h('span', null, t(status))

      return h('div', {
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 24, padding: '16px 0', borderBottom: '0.5px solid var(--dsw-alias-border-l2)',
        },
      },
        h('style', null, SWITCH_CSS),
        h('div', { style: { minWidth: 0 } },
          h('div', { style: { fontSize: 14, lineHeight: '20px', color: 'var(--dsw-alias-label-primary)' } }, t('title')),
          h('div', { style: { marginTop: 4, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, t('description')),
          h('div', { role: 'status', style: { marginTop: 4, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            t(status), loaded && !ready && ` · ${t('readOnly')}`),
          failed && h('div', { role: 'alert', style: { marginTop: 4, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, t('failed')),
        ),
        h('button', {
          className: 'dsh-smooth-switch',
          type: 'button',
          role: 'switch',
          'aria-checked': enabled,
          'aria-label': t('title'),
          'aria-busy': busy,
          disabled: !ready || busy,
          onClick: change,
          style: {
            boxSizing: 'border-box', flex: '0 0 auto', width: 36, height: 20, padding: 2,
            border: 0, borderRadius: 999, cursor: ready && !busy ? 'pointer' : 'default',
            background: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l3)',
            opacity: !ready || busy ? 0.5 : 1,
          },
        }, h('span', {
          'aria-hidden': true,
          style: {
            display: 'block', width: 16, height: 16, borderRadius: '50%',
            background: 'var(--dsw-alias-switch-thumb, var(--dsw-alias-label-primary-foreground))',
            transform: enabled ? 'translateX(16px)' : 'translateX(0)',
          },
        })),
      )
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const forms = ctx.get('configForms')
        const control = forms?.get(PLUGIN_ID)
        const registry = ctx.get('cordisInspect')
        if (registry) ctx.effect(() => registerInspection(registry, control), 'dsh-smooth: inspect')

        ctx.effect(() => {
          const disposers = Object.entries(dictionaries)
            .map(([locale, dict]) => ctx.locale.register(NS, locale, dict))
          return () => { for (const dispose of disposers) dispose() }
        }, 'dsh-smooth: locale')

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-smooth-running-text',
          order: 200,
        }, () => h(MotionStyle, { control })))

        const renderConfig = ({ view, t }) => h(Setting, {
          control,
          t,
          summaryOnly: view === 'summary',
        })
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: '@local/dsh-smooth',
          locale: NS,
        }, renderConfig))
      },
    }
  },
})
