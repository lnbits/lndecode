const {request, call, followTheme} = window.lndecodeBridge
const {h} = Vue
// Only render text nodes for invoice data, including untrusted descriptions.
const order = ['currency','amount_msat','date','signature','expiry','payment_hash',
  'payment_secret','description','description_hash','metadata','features','fallback',
  'route_hints','min_final_cltv_expiry','payee','public_key','short_channel_id',
  'base_fee','ppm_fee','cltv_expiry_delta','var_onion_optin','basic_mpp']
function fieldList({value}) {
  return h('ul', Object.entries(value).sort(([a],[b]) => order.indexOf(a) - order.indexOf(b)).map(([name, v]) =>
    h('li', [h('strong', name), ' : ',
      v && typeof v === 'object' ? fieldList({value: v}) : String(v)])
  ))
}

const app = Vue.createApp({
  render,
  components: {'field-list': fieldList},
  data: () => ({input: '', submitted: '', version: '', result: null, busy: false}),
  async mounted() {
    await followTheme()
    this.version = (await call('/version')).version
  },
  methods: {
    openAuthor() {
      return request({action: 'navigation.open_new_tab', url: 'https://github.com/bitkarrot/decoder'})
    },
    async decode() {
      if (this.busy) return
      this.busy = true
      this.result = null
      this.submitted = this.input || ''
      try {
        const response = await call('/decode', 'POST', {data: this.submitted})
        if (response.error) throw new Error(response.error)
        this.result = response
      } catch (error) {
        await request({action: 'ui.notify', level: 'negative', message: error.message})
      } finally {
        this.busy = false
      }
    }
  }
})
app.use(Quasar)
app.mount('#app')
