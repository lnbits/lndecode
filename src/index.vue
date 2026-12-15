  <div class="row q-col-gutter-md">
    <div class="col-12 col-md-7 q-gutter-y-md">
      <q-card flat>
        <q-card-section>
          <div class="row items-center no-wrap q-mb-sm">
            <div class="col">
              <strong>
                Decode Lightning BOLT11, LNURL, and Lightning Address
              </strong>
            </div>
          </div>
          <div class="row items-center no-wrap q-mb-sm">
            <div class="col">
              <div class="q-gutter-md">
                <q-input
                  filled
                  dense
                  clearable
                  placeholder="Enter Invoice, lnurl or ln address...."
                  v-model.trim="input" @keydown.enter.prevent="decode"
                  label="input"
                  class="q-mb-md"
                >
                </q-input>
                <q-btn unelevated color="primary" type="button" :loading="busy" @click="decode">Go</q-btn>
              </div>
            </div>
          </div>
        </q-card-section>
      </q-card>
      <q-card>
        <q-card-section>
          <div class="result" v-if="result">
            <strong>{{ label }}:</strong> {{ submitted }}
            <field-list :value="result" :remote="label !== 'Invoice'" />
          </div>
        </q-card-section>
      </q-card>
    </div>

    <div class="col-12 col-md-5 q-gutter-y-md">
      <q-card>
        <q-card-section>
          <h6 class="text-subtitle1 q-my-none">Decoder extension</h6>
        </q-card-section>
        <q-card-section class="q-pa-none">
          <q-separator></q-separator>
          <q-list>
            <q-card>
              <q-card-section>
                <p>
                  <b>Decoder Extension v{{ version }}</b
                  ><br />
                </p>
                <p>
                  Decoder is a simple BOLT11, LNURL, and Lightning Address
                  decoder for Lightning. Paste in your invoice or LNURL to
                  decode. Useful for testing and debugging while developing
                  applications on the lightning network.
                </p>
                <small
                  >Created by
                  <a
                    class="text-secondary"
                    href="https://github.com/bitkarrot/decoder"
                    @click.prevent="openAuthor"
                    >Bitkarrot</a
                  >
                </small>
              </q-card-section>
            </q-card>
          </q-list>
        </q-card-section>
      </q-card>
    </div>
  </div>
