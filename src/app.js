const {request, call, followTheme} = window.lndecodeBridge
const {h} = Vue
// Render provider keys, callback URLs and descriptions as text, never HTML.
const order = [
  'currency',
  'amount_msat',
  'date',
  'signature',
  'expiry',
  'payment_hash',
  'payment_secret',
  'description',
  'description_hash',
  'metadata',
  'features',
  'fallback',
  'route_hints',
  'min_final_cltv_expiry',
  'payee',
  'public_key',
  'short_channel_id',
  'base_fee',
  'ppm_fee',
  'cltv_expiry_delta'
]
const featureOrder = [
  'option_data_loss_protect',
  'initial_routing_sync',
  'option_upfront_shutdown_script',
  'gossip_queries',
  'var_onion_optin',
  'gossip_queries_ex',
  'option_static_remotekey',
  'payment_secret',
  'basic_mpp',
  'option_support_large_channel',
  'option_anchor_outputs',
  'option_anchors_zero_fee_htlc_tx',
  'option_route_blinding',
  'option_shutdown_anysegwit',
  'option_channel_type',
  'option_scid_alias',
  'option_payment_metadata',
  'option_zeroconf'
]
function fieldList({value, parent, remote}) {
  const keys = remote
    ? []
    : parent === 'features'
      ? featureOrder
      : value.type === 'bolt12_offer'
        ? ['type', 'offer', 'amount', 'currency', 'description']
        : order
  return h(
    'ul',
    Object.entries(value)
      .sort(([a], [b]) => keys.indexOf(a) - keys.indexOf(b))
      .map(([name, v]) =>
        h('li', [
          h('strong', name),
          ' : ',
          v && typeof v === 'object'
            ? fieldList({value: v, parent: name, remote})
            : String(v)
        ])
      )
  )
}

const app = Vue.createApp({
  render,
  components: {'field-list': fieldList},
  data: () => ({
    input: '',
    submitted: '',
    version: '',
    label: 'Invoice',
    result: null,
    busy: false
  }),
  async mounted() {
    await followTheme()
    this.version = (await call('/version')).version
  },
  methods: {
    openAuthor() {
      return request({
        action: 'navigation.open_new_tab',
        url: 'https://github.com/bitkarrot/decoder'
      })
    },
    async decode() {
      if (this.busy) return
      this.busy = true
      this.result = null
      this.submitted = this.input || ''
      try {
        const response = await call('/decode', 'POST', {data: this.submitted})
        if (response.error) {
          if (this.submitted.includes('@')) {
            this.label = 'Lightning Address'
            this.result = {error: 'Lightning address not valid'}
          }
          throw new Error(response.error)
        }
        this.label =
          response.type === 'address'
            ? 'Lightning Address'
            : response.type === 'lnurl'
              ? 'LNURL'
              : 'Invoice'
        this.result = Object.freeze(response.response ?? response)
      } catch (error) {
        await request({
          action: 'ui.notify',
          level: 'negative',
          message: error.message
        })
      } finally {
        this.busy = false
      }
    }
  }
})
app.use(Quasar)
app.mount('#app')
