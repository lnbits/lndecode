(() => {
const render = (() => {
const { createElementVNode: _createElementVNode, resolveComponent: _resolveComponent, withModifiers: _withModifiers, withKeys: _withKeys, createVNode: _createVNode, createTextVNode: _createTextVNode, withCtx: _withCtx, toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode } = Vue

return function render(_ctx, _cache) {
  const _component_q_input = _resolveComponent("q-input")
  const _component_q_btn = _resolveComponent("q-btn")
  const _component_q_card_section = _resolveComponent("q-card-section")
  const _component_q_card = _resolveComponent("q-card")
  const _component_field_list = _resolveComponent("field-list")
  const _component_q_separator = _resolveComponent("q-separator")
  const _component_q_list = _resolveComponent("q-list")

  return (_openBlock(), _createElementBlock("div", { class: "row q-col-gutter-md" }, [
    _createElementVNode("div", { class: "col-12 col-md-7 q-gutter-y-md" }, [
      _createVNode(_component_q_card, { flat: "" }, {
        default: _withCtx(() => [
          _createVNode(_component_q_card_section, null, {
            default: _withCtx(() => [
              _createElementVNode("div", { class: "row items-center no-wrap q-mb-sm" }, [
                _createElementVNode("div", { class: "col" }, [
                  _createElementVNode("strong", null, " Decode Lightning BOLT11, LNURL, and Lightning Address ")
                ])
              ]),
              _createElementVNode("div", { class: "row items-center no-wrap q-mb-sm" }, [
                _createElementVNode("div", { class: "col" }, [
                  _createElementVNode("div", { class: "q-gutter-md" }, [
                    _createVNode(_component_q_input, {
                      filled: "",
                      dense: "",
                      clearable: "",
                      placeholder: "Enter Invoice, lnurl or ln address....",
                      modelValue: _ctx.input,
                      "onUpdate:modelValue": $event => ((_ctx.input) = $event),
                      modelModifiers: { trim: true },
                      onKeydown: _withKeys(_withModifiers(_ctx.decode, ["prevent"]), ["enter"]),
                      label: "input",
                      class: "q-mb-md"
                    }, null, 8 /* PROPS */, ["modelValue", "onUpdate:modelValue", "onKeydown"]),
                    _createVNode(_component_q_btn, {
                      unelevated: "",
                      color: "primary",
                      type: "button",
                      loading: _ctx.busy,
                      onClick: _ctx.decode
                    }, {
                      default: _withCtx(() => [
                        _createTextVNode("Go")
                      ]),
                      _: 1 /* STABLE */
                    }, 8 /* PROPS */, ["loading", "onClick"])
                  ])
                ])
              ])
            ]),
            _: 1 /* STABLE */
          })
        ]),
        _: 1 /* STABLE */
      }),
      _createVNode(_component_q_card, null, {
        default: _withCtx(() => [
          _createVNode(_component_q_card_section, null, {
            default: _withCtx(() => [
              (_ctx.result)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 0,
                    class: "result"
                  }, [
                    _createElementVNode("strong", null, _toDisplayString(_ctx.label) + ":", 1 /* TEXT */),
                    _createTextVNode(" " + _toDisplayString(_ctx.submitted) + " ", 1 /* TEXT */),
                    _createVNode(_component_field_list, {
                      value: _ctx.result,
                      remote: _ctx.label !== 'Invoice'
                    }, null, 8 /* PROPS */, ["value", "remote"])
                  ]))
                : _createCommentVNode("v-if", true)
            ]),
            _: 1 /* STABLE */
          })
        ]),
        _: 1 /* STABLE */
      })
    ]),
    _createElementVNode("div", { class: "col-12 col-md-5 q-gutter-y-md" }, [
      _createVNode(_component_q_card, null, {
        default: _withCtx(() => [
          _createVNode(_component_q_card_section, null, {
            default: _withCtx(() => [
              _createElementVNode("h6", { class: "text-subtitle1 q-my-none" }, "Decoder extension")
            ]),
            _: 1 /* STABLE */
          }),
          _createVNode(_component_q_card_section, { class: "q-pa-none" }, {
            default: _withCtx(() => [
              _createVNode(_component_q_separator),
              _createVNode(_component_q_list, null, {
                default: _withCtx(() => [
                  _createVNode(_component_q_card, null, {
                    default: _withCtx(() => [
                      _createVNode(_component_q_card_section, null, {
                        default: _withCtx(() => [
                          _createElementVNode("p", null, [
                            _createElementVNode("b", null, "Decoder Extension v" + _toDisplayString(_ctx.version), 1 /* TEXT */),
                            _createElementVNode("br")
                          ]),
                          _createElementVNode("p", null, " Decoder is a simple BOLT11, LNURL, and Lightning Address decoder for Lightning. Paste in your invoice or LNURL to decode. Useful for testing and debugging while developing applications on the lightning network. "),
                          _createElementVNode("small", null, [
                            _createTextVNode("Created by "),
                            _createElementVNode("a", {
                              class: "text-secondary",
                              href: "https://github.com/bitkarrot/decoder",
                              onClick: _withModifiers(_ctx.openAuthor, ["prevent"])
                            }, "Bitkarrot", 8 /* PROPS */, ["onClick"])
                          ])
                        ]),
                        _: 1 /* STABLE */
                      })
                    ]),
                    _: 1 /* STABLE */
                  })
                ]),
                _: 1 /* STABLE */
              })
            ]),
            _: 1 /* STABLE */
          })
        ]),
        _: 1 /* STABLE */
      })
    ])
  ]))
}
})()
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

})()
