// Run the same calculation function that ships in the offline HTML.
const { readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const test = require('node:test')
const html = readFileSync(__dirname + '/index.html', 'utf8')
const body = html.match(/function calculate\(s\)\{[\s\S]*?\n  \}/)?.[0]
assert(body, 'Cannot find calculate()')
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const calculate = new Function('clamp', 'return ' + body)(clamp)
const close = (actual, expected, tolerance = 1e-7) => {
  assert(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    actual + ' differs from ' + expected)
}

test('30 m reference span and 40 m rescaled example', () => {
  const m = calculate({ L: 30, q: 15, P: 200, a: 15, EI: 15 })
  close(m.RA, 325)
  close(m.RB, 325)
  close(m.mmax, 3187.5)
  close(m.xm, 15)
  close(m.xw, 15)
  close(m.wmax, 18.046875)
  const n = calculate({ L: 40, q: 20, P: 300, a: 20, EI: 15 })
  close(n.mmax, 7000)
  close(n.wmax, 640/9)
})

test('Pure loads, unloaded span and loads placed directly over supports', () => {
  const beam = (q, P, a) => calculate({ L: 30, q, P, a, EI: 15 })
  close(beam(15, 0, 15).wmax, 5 * 15 * 30**4 / (384 * 15e6) * 1000)
  close(beam(0, 200, 15).wmax, 200 * 30**3 / (48 * 15e6) * 1000)
  for (const m of [beam(0,0,12), beam(0,200,0), beam(0,200,30)]) {
    for (const value of [m.wmax, m.mmax, m.vmax, m.vmin, m.V(15)]) close(value, 0)
  }
})

test('Off-centre load sweep against integrated bending moment', () => {
  // Macaulay brackets give a second formulation, with w(0) = w(L) = 0.
  for (const L of [10, 29.5, 60]) for (const q of [0, 7.4, 80]) {
    for (const a of [0, 0.01, L/3, L/2, L-0.01, L]) {
      const P = 241, EI = 12.3
      const m = calculate({ L, q, P, a, EI })
      close(m.RA + m.RB, q*L + P)
      close(m.RB*L, q*L*L/2 + P*a)
      const integral = x => m.RA*x**3/6 - q*x**4/24 - P*Math.max(x-a,0)**3/6
      for (let i=0; i<=100; i++) {
        const x = L*i/100
        close(m.w(x), (x/L*integral(L) - integral(x)) / (EI*1e6) * 1000)
        close(m.M(x), m.RA*x - q*x*x/2 - P*Math.max(x-a,0))
        assert(m.mmax >= m.M(x)-1e-7 && m.wmax >= m.w(x)-1e-7)
      }
      close(m.slope(m.xw), 0)
      if (a>0 && a<L) close(m.V(a-1e-6)-m.V(a+1e-6), P+q*2e-6)
    }
  }
})

test('Every selectable load case and superposition along the beam', () => {
  const cases = html.match(/const defaults = [\s\S]*?(?=  const state =)/)[0]
  const samples = new Function(cases + 'return examples')()
  const names = [...html.matchAll(/<option value="(\w+)">/g)].map(m => m[1])
  assert.deepEqual(names,Object.keys(samples))
  const {reference,point,uniform,quarter,long} = samples
  const [m,p,u] = [reference,point,uniform].map(calculate)
  for (let x=0;x<=30;x+=0.25) {
    for (const key of ['M','w','V']) close(m[key](x),p[key](x)+u[key](x))
  }
  close(calculate(quarter).RA,375)
  close(calculate(quarter).RB,275)
  close(calculate(long).mmax,7000)
})
