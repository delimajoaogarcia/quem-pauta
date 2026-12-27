// SDK de mentira para o ensaio: nenhuma chamada sai da máquina. As respostas vêm de cenarios.mjs.
import fs from 'node:fs';

const { responder } = await import(process.env.ENSAIO_CENARIOS);
const registrar = (tipo, params) => fs.appendFileSync(process.env.ENSAIO_REGISTRO, `${JSON.stringify({
  tipo, modelo: params.model, sistema: (params.system ?? []).map((s) => s.text).join('\n'),
  mensagem: JSON.stringify(params.messages ?? []).slice(0, 4000),
})}\n`);
const uso = { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 1, web_fetch_requests: 1 } };
const mensagem = (params, content) => ({ id: 'msg_ensaio', type: 'message', role: 'assistant', model: params.model ?? 'claude-fable-5-2', stop_reason: 'end_turn', content, usage: uso });
const responde = (tipo, params) => { registrar(tipo, params); return mensagem(params, responder(process.env.ENSAIO, params)); };

export default class Anthropic {
  beta = { messages: {
    create: async (params) => responde('create', params),
    stream: (params) => ({ finalMessage: async () => responde('stream', params) }),
  } };
  messages = { batches: {
    create: async ({ requests }) => {
      fs.writeFileSync(`${process.env.ENSAIO_REGISTRO}.lote`, JSON.stringify(requests));
      for (const r of requests) registrar('lote', r.params);
      return { id: 'lote_ensaio' };
    },
    retrieve: async () => ({ processing_status: 'ended', request_counts: { succeeded: 1, errored: 0, expired: 0 } }),
    // Lote antigo: a resposta foi escrita antes desta mudança e não passa pelo Sistema novo
    results: async function* (id) {
      const pedidos = fs.existsSync(`${process.env.ENSAIO_REGISTRO}.lote`) ? JSON.parse(fs.readFileSync(`${process.env.ENSAIO_REGISTRO}.lote`, 'utf8')) : [{ custom_id: 'i0', params: {} }];
      for (const p of pedidos) yield { custom_id: p.custom_id, result: { type: 'succeeded', message: mensagem(p.params, responder(process.env.ENSAIO, p.params)) } };
    },
  } };
}
