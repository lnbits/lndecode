import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

const {BASE_URL, ADMIN_TOKEN, LNBITS_CORE_PATH, DECODER_SOURCE} = process.env
const {chromium} = createRequire(LNBITS_CORE_PATH + '/package.json')(
  'playwright'
)
const invoice = readFileSync('dev/invoice.txt', 'utf8').trim()
const providers = JSON.parse(readFileSync('dev/providers.json', 'utf8'))
const address = 'Alice@wallet.example.org'
const lnurl =
  'LNURL1DP68GURN8GHJ7URJDAMXJER9WGHX27RPD4CXCEFWDAEXWTMHD96XSERJV9MN7UN9VC74GETNWSGU34NA'
const payFields =
  providers['https://wallet.example.org/.well-known/lnurlp/Alice']
const withdrawFields =
  providers['https://provider.example.org/withdraw?ref=Test']
const path = BASE_URL + '/api/v1/ext/lndecode'
const headers = {
  authorization: 'Bearer ' + ADMIN_TOKEN,
  'content-type': 'application/json'
}
const body = JSON.stringify({data: invoice})
assert.deepEqual(await (await fetch(path + '/version')).json(), {
  version: JSON.parse(readFileSync('config.json', 'utf8')).version
})
const unauthorized = await fetch(path + '/decode', {method: 'POST', body})
assert([401, 403].includes(unauthorized.status))
async function decode(data, auth = headers) {
  const response = await fetch(path + '/decode', {
    method: 'POST',
    headers: auth,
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
assert.match((await decode('broken@wallet.example.org')).error, /valid JSON/)
assert.match((await decode('redirect@wallet.example.org')).error, /302/)
assert.match((await decode(lnurl + 'Q')).error, /Invalid LNURL/)
assert.deepEqual(await decode('lightning:' + address), {
  type: 'address',
  response: payFields
})
assert.deepEqual(await decode(lnurl.toLowerCase()), {
  type: 'lnurl',
  response: withdrawFields
})
const credentials = {username: 'second_reader', password: randomUUID()}
const created = await fetch(BASE_URL + '/users/api/v1/user', {
  method: 'POST',
  headers,
  body: JSON.stringify({...credentials, password_repeat: credentials.password})
})
assert(created.ok, 'create isolated second user')
const login = await fetch(BASE_URL + '/api/v1/auth', {
  method: 'POST',
  headers: {'content-type': 'application/json'},
  body: JSON.stringify(credentials)
})
assert(login.ok)
const visitor = {
  ...headers,
  authorization: 'Bearer ' + (await login.json()).access_token
}
const manager = BASE_URL + '/api/v1/extension/lndecode'
assert((await fetch(manager + '/enable', {method: 'PUT', headers: visitor})).ok)
const denied = await fetch(manager + '/permissions', {
  method: 'PUT',
  headers: visitor,
  body: JSON.stringify({permissions: []})
})
assert([401, 403].includes(denied.status))
const [first, second] = await Promise.all([
  decode(address),
  decode(lnurl, visitor)
])
assert.deepEqual(first.response, payFields)
assert.deepEqual(second.response, withdrawFields)
console.log('PASS concurrent users and restricted permission management')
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
      if (legacy)
        await page.route('https://*.example.org/**', route =>
          route.fulfill({
            json: providers[route.request().url()],
            headers: {'access-control-allow-origin': '*'}
          })
        )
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
      await page.screenshot({
        path: 'dist/' + name + '.png',
        animations: 'disabled'
      })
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
      await page.screenshot({
        path: 'dist/' + name + '-offer.png',
        animations: 'disabled'
      })
      for (const [type, data, field, value, file] of [
        ['Lightning Address:', address, 'payerData', 'Coffee', 'address'],
        ['LNURL:', lnurl, 'maxWithdrawable', 'A custom field', 'lnurl']
      ]) {
        await input.fill(data)
        await ui.getByRole('button', {name: 'Go', exact: true}).click()
        await ui.getByText(type, {exact: true}).waitFor()
        await ui.getByText(field, {exact: true}).waitFor()
        assert((await ui.locator('body').innerText()).includes(value))
        await page.screenshot({
          path: 'dist/' + name + '-' + file + '.png',
          animations: 'disabled'
        })
      }
      if (!legacy) {
        await input.fill('unsafe@wallet.example.org')
        await input.press('Enter')
        await ui.getByText('<b>key</b>', {exact: true}).waitFor()
        const content = await ui.locator('.result').innerText()
        assert(content.includes('<script>alert(1)</script>'))
        assert(content.includes('<img src=x onerror=alert(1)>'))
        assert.equal(
          await ui.locator('.result img,.result script,.result a').count(),
          0
        )
        await input.fill('broken@wallet.example.org')
        await input.press('Enter')
        await page.getByText('Provider did not return valid JSON.').waitFor()
        assert(
          (await ui.locator('.result').innerText()).includes(
            'Lightning address not valid'
          )
        )
        assert(!(await ui.locator('.result').innerText()).includes('onerror'))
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
