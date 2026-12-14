import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

const {BASE_URL, ADMIN_TOKEN, LNBITS_CORE_PATH, DECODER_SOURCE} = process.env
const {chromium} = createRequire(LNBITS_CORE_PATH + '/package.json')(
  'playwright'
)
const invoice = readFileSync('dev/invoice.txt', 'utf8').trim()
const path = BASE_URL + '/api/v1/ext/lndecode'
const headers = {
  authorization: 'Bearer ' + ADMIN_TOKEN,
  'content-type': 'application/json'
}
const body = JSON.stringify({data: invoice})
assert.deepEqual(await (await fetch(path + '/version')).json(), {
  version: '0.1.0'
})
const unauthorized = await fetch(path + '/decode', {method: 'POST', body})
assert([401, 403].includes(unauthorized.status))
async function decode(data) {
  const response = await fetch(path + '/decode', {
    method: 'POST',
    headers,
    body: JSON.stringify({data})
  })
  assert.equal(response.status, 200)
  return response.json()
}
const [upper, lower] = await Promise.all([
  decode(invoice),
  decode('lightning:' + invoice.toLowerCase())
])
assert.deepEqual(upper, lower)
assert.equal(upper.amount_msat, 222000)
assert.equal(upper.description, 'LNbits')
assert.match((await decode('bad')).error, /decode/)
assert.match((await decode('example@example.com')).error, /host support/)
const original = await fetch(BASE_URL + '/api/v1/payments/decode', {
  method: 'POST',
  headers,
  body
})
assert.equal(original.status, 200)
assert.deepEqual(upper, await original.json())

const offer =
  'lno1qcp4256ypqpzwyq2p32x2um5ypmx2cm5dae8x93pqthvwfzadd7jejes8q9lhc4rvjxd022zv5l44g6qah82ru5rdpnpj'
for (const data of [
  offer,
  'lightning://' + offer.toUpperCase(),
  'lno1zcss9mk8y3wkklfvevcrszlmu23kfrxh49px20665dqwmn4p72pksese'
]) {
  const ref = await fetch(BASE_URL + '/api/v1/payments/decode', {
    method: 'POST',
    headers,
    body: JSON.stringify({data})
  })
  assert.equal(ref.status, 200)
  assert.deepEqual(await decode(data), await ref.json())
}
assert.match((await decode(offer + 'p')).error, /BOLT12/)

const browser = await chromium.launch()
try {
  for (const [width, height, dark] of [
    [1440, 960, false],
    [390, 844, true]
  ]) {
    for (const legacy of DECODER_SOURCE ? [true, false] : [false]) {
      const context = await browser.newContext({viewport: {width, height}})
      await context.addCookies([
        {name: 'cookie_access_token', value: ADMIN_TOKEN, url: BASE_URL},
        {name: 'is_lnbits_user_authorized', value: 'true', url: BASE_URL}
      ])
      const page = await context.newPage()
      await page.addInitScript(() => {
        if (window === window.top)
          localStorage.setItem('lnbits.disclaimerShown', 'true')
      })
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => {
        if (m.type() === 'error' || /content security policy/i.test(m.text()))
          errors.push(m.text())
      })
      const route = legacy ? '/decoder/' : '/ext/lndecode'
      await page.goto(BASE_URL + route + '?dark=' + dark)
      const ui = legacy
        ? page
        : page.frameLocator('iframe.wasm-extension-frame')
      const input = ui.getByPlaceholder(
        'Enter Invoice, lnurl or ln address....'
      )
      await input.fill('lightning:' + invoice)
      await ui.getByRole('button', {name: 'Go', exact: true}).click()
      await ui.getByText('payment_hash', {exact: true}).waitFor()
      await ui.locator(dark ? 'body.body--dark' : 'body.body--light').waitFor()
      const result = await ui.locator('body').innerText()
      assert(result.includes('222000') && result.includes(upper.payee))
      const name = (legacy ? 'original' : 'decoder') + '-' + width
      await page.screenshot({path: 'dist/' + name + '.png'})
      await ui
        .locator('body')
        .screenshot({path: 'dist/' + name + '-content.png'})
      await input.fill(offer)
      await ui.getByRole('button', {name: 'Go', exact: true}).click()
      await ui.getByText('offer', {exact: true}).waitFor()
      const metadata = await ui.locator('body').innerText()
      assert(
        metadata.includes('Test vectors') &&
          metadata.includes('10000') &&
          metadata.includes('USD')
      )
      await page.screenshot({path: 'dist/' + name + '-offer.png'})
      if (!legacy) {
        await input.fill('malformed')
        await input.press('Enter')
        await page.getByText('Failed to decode Lightning invoice.').waitFor()
        assert.equal(
          await ui.getByText('payment_hash', {exact: true}).count(),
          0
        )
        assert.deepEqual(errors, [])
      }
      console.log(name, 'passed')
      await context.close()
    }
  }
} finally {
  await browser.close()
}
