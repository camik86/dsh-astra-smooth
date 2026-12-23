import test from 'node:test'
import assert from 'node:assert/strict'

const React = {
  createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
  useCallback(fn) { return fn },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
}

let moduleRecord
globalThis.window = { __ModuleLoader__: { load(record) { moduleRecord = record } } }
await import('../client.js')

function setup(initial = false, registry) {
  let snapshot = {
    status: 'ready', writable: true, revision: 1,
    value: { enabled: initial },
  }
  const calls = []
  const control = {
    getSnapshot: () => snapshot,
    subscribe(listener) { calls.push(['subscribe', listener]); return () => calls.push(['unsubscribe']) },
    async mutate(ops, revision) {
      calls.push(['mutate', ops, revision])
      snapshot = { ...snapshot, revision: revision + 1, value: { ...snapshot.value, enabled: ops[0].value } }
      return true
    },
  }
  const slots = []
  const locales = []
  const disposers = []
  const ctx = {
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
    locale: { register(ns, locale, dict) { locales.push([ns, locale, dict]); return () => locales.pop() } },
    slots: {
      inject(name, fn) { fn() },
      register(options, component) { slots.push({ options, component }); return () => {} },
    },
    get(name) {
      if (name === 'cordisInspect') return registry
      if (name === 'configForms') return { get: (id) => id === 'dsh-smooth' ? control : undefined }
    },
  }
  const plugin = moduleRecord.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  })
  assert.ok(plugin.inject.includes('configForms'))
  plugin.apply(ctx)
  return { calls, control, slots, locales, dispose() { for (const dispose of disposers.reverse()) dispose() } }
}

test('registers one persistent overlay and one localized bundle config view', () => {
  const { slots, locales } = setup()
  assert.deepEqual(slots.map(({ options }) => [options.name, options.id, options.key]), [
    ['shell.overlay', 'dsh-smooth-running-text', undefined],
    ['plugins.bundle.config', undefined, '@local/dsh-smooth'],
  ])
  assert.deepEqual(locales.map(([ns, locale]) => [ns, locale]), [['dshSmooth', 'en'], ['dshSmooth', 'zh']])
})

test('is off by default and renders no stylesheet until explicitly enabled', () => {
  const { slots } = setup()
  const overlay = slots[0].component()
  assert.equal(overlay.type(overlay.props), null)
})

test('when enabled, hides only the inert running-text decoration', () => {
  const { slots } = setup(true)
  const overlay = slots[0].component()
  const style = overlay.type(overlay.props)
  assert.equal(style.type, 'style')
  assert.match(style.children[0], /prefers-reduced-motion: no-preference/)
  assert.match(style.children[0], /span\[data-shimmer="true"\] > span\[aria-hidden="true"\]\[inert\]\s*\{\s*display: none !important;/)
  assert.doesNotMatch(style.children[0], /\.bw-|dsh-pet|dsh-theme|animation\s*:|\*\s*\{/)
})

test('snapshot separates parent visibility and direct workspace animations; releases on disposal', async t => {
  const providerCalls = []
  const row = '.bw-tree .bw-row'
  const outer = { matches: s => s === `${row} span.bw-pulse`, closest: s => s === row }
  const inner = { matches: () => false, closest: s => s === row || s.includes('.bw-pulse') }
  const snapshot = {
    visibilityState: 'visible',
    hasFocus: () => false,
    querySelector: () => null,
    querySelectorAll(selector) {
      if (selector === 'span[data-shimmer="true"] > span[aria-hidden="true"][inert]') {
        return [
          { previousElementSibling: { matches: () => true, checkVisibility: () => true }, parentElement: { checkVisibility: () => true } },
          { previousElementSibling: { matches: () => true, checkVisibility: () => false }, parentElement: { checkVisibility: () => false } },
        ]
      }
      if (selector === '.bw-tree .bw-row span.bw-pulse, .bw-tree .bw-row span.bw-row-label.bw-pulse-text') return [
        { checkVisibility: () => true },
      ]
      return []
    },
    getAnimations: () => [
      { playState: 'running', animationName: 'bw-breathe', effect: { target: outer } },
      { playState: 'running', animationName: 'bw-breathe', effect: { target: inner } },
      { playState: 'running', animationName: 'bw-breathe', effect: { target: outer, pseudoElement: '::before' } },
      { playState: 'running', animationName: 'spin', effect: { target: inner } },
      { playState: 'paused', animationName: 'bw-breathe', effect: { target: outer } },
    ],
  }
  const { dispose, locales } = setup(true, {
    register(entry) { providerCalls.push(entry); return () => providerCalls.pop() },
  })
  assert.equal(providerCalls.length, 1)
  await assert.rejects(providerCalls[0].query('unknown'), /Unsupported/)
  t.after(() => {
    delete globalThis.document
    delete globalThis.getComputedStyle
    delete window.matchMedia
  })
  window.matchMedia = () => ({ matches: false })
  globalThis.document = snapshot
  globalThis.getComputedStyle = () => ({ display: 'none' })
  const data = await providerCalls[0].query('snapshot')
  assert.equal(data.copies, 2)
  assert.equal(data.hiddenCopies, 2)
  assert.equal(data.originalsShown, 1)
  assert.equal(data.hiddenParents, 1)
  assert.equal(data.hiddenOriginals, 0)
  assert.equal(data.missingOriginals, 0)
  assert.equal(data.iconPulse, 1)
  assert.equal(data.workspacePulse, 1)
  assert.equal(data.otherWorkspaceAnimations, 3)
  assert.ok(Object.values(data).every(v => typeof v === 'boolean' || Number.isInteger(v)))
  dispose()
  assert.equal(providerCalls.length, 0)
  assert.equal(locales.length, 0)
})

test('config switch writes the inverse value through the DSH form controller', async () => {
  const { calls, slots } = setup()
  const render = slots[1].component
  const rowElement = render({ view: 'page', t: (key) => key })
  const row = rowElement.type(rowElement.props)
  const button = row.children.find((node) => node?.type === 'button')
  assert.equal(button.props.role, 'switch')
  assert.equal(button.props['aria-checked'], false)
  await button.props.onClick()
  const call = calls.find((entry) => entry[0] === 'mutate')
  assert.deepEqual(call[1], [{ op: 'set', path: ['enabled'], value: true }])
  assert.equal(call[2], 1)
  const enabledOverlay = slots[0].component()
  assert.equal(enabledOverlay.type(enabledOverlay.props).type, 'style')
  const onButton = rowElement.type(rowElement.props).children.find(n => n?.type === 'button')
  assert.equal(onButton.props['aria-checked'], true)
  assert.equal(onButton.props['aria-label'], 'title')
  await onButton.props.onClick()
  assert.deepEqual(calls.at(-1), ['mutate', [{ op: 'set', path: ['enabled'], value: false }], 2])
  assert.equal(enabledOverlay.type(enabledOverlay.props), null)
})

test('a missing or read-only config cannot write; an unavailable config cannot leave CSS active', async () => {
  const { control, calls, slots } = setup(true)
  const row = slots[1].component({ view: 'page', t: k => k })
  const overlay = slots[0].component()
  for (const status of ['ready', 'unavailable']) {
    control.getSnapshot = () => ({ status, writable: false, revision: 2, value: { enabled: true } })
    const button = row.type(row.props).children.find(n => n?.type === 'button')
    assert.equal(button.props.disabled, true)
    await button.props.onClick()
    assert.equal(calls.length, 0)
    if (status === 'unavailable') assert.equal(overlay.type(overlay.props), null)
  }
})
