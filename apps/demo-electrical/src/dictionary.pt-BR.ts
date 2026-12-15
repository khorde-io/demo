/**
 * The plant in Brazilian Portuguese: equipment names, state labels, point
 * names, alarm texts and what each interlock requires. All of it is built from
 * the plant description, as the English is, so a new bay or turbine is named
 * without a change here. Devices take the usual short forms: DJ (disjuntor),
 * SEC (seccionadora) and CAT (chave de aterramento).
 */

import type { Catalog, Dictionary } from "@khorde/hmi-core";
import type { Bay, Plant } from "@khorde/demo-plant";
import { UNITS, alarmTexts, type AlarmWords } from "./dictionary.ts";
import { appMessagesPtBR } from "./i18n/pt-BR.ts";
import { alarmPrefix } from "./plant.ts";

const transformerOf = (bay: Bay, plant: Plant) => plant.transformers.find((t) => t.id === bay.transformer)?.label ?? "";

/** What a bay's devices are named after: "DJ entrada TR1" on a symbol, "Disjuntor da entrada TR1" in a sentence. */
function circuitOf(bay: Bay, plant: Plant, full: boolean): string {
  const tr = transformerOf(bay, plant);
  switch (bay.kind) {
    case "trHv":
      return `${tr} 138 kV`;
    case "incomer":
      return full ? `da entrada ${tr}` : `entrada ${tr}`;
    case "coupler":
      return full ? "do acoplamento" : "acopl.";
    case "aux":
      return full ? "do auxiliar" : "auxiliar";
    case "spare":
      return full ? "da reserva" : "reserva";
    default:
      return bay.id.slice(bay.id.lastIndexOf(".") + 1).toUpperCase();
  }
}

function bayName(bay: Bay, circuit: string): string {
  switch (bay.kind) {
    case "line":
      return `Linha ${circuit} · rede 138 kV`;
    case "trHv":
      return `Vão ${circuit}`;
    case "coupler":
      return "Acoplamento";
    case "aux":
      return "Transformador auxiliar 34,5/0,38 kV";
    case "spare":
      return "Vão reserva";
    default:
      return circuit.charAt(0).toUpperCase() + circuit.slice(1);
  }
}

const SHORT = { cb: "DJ", ds: "SEC", es: "CAT" };
const LONG = { cb: "Disjuntor", ds: "Seccionadora", es: "Chave de aterramento" };

/** Names by equipment id, with the devices' short or full names. */
export function equipmentNames(plant: Plant, device: typeof SHORT = SHORT): Record<string, string> {
  const out: Record<string, string> = { "vds.wf.met": "Torre anemométrica" };
  for (const b of plant.buses) out[b.id] = b.bus === "hv" ? "Barra 138 kV" : `Barra ${b.bus.toUpperCase()} 34,5 kV`;
  for (const b of plant.bays) {
    const circuit = circuitOf(b, plant, device === LONG);
    out[b.id] = bayName(b, circuitOf(b, plant, false));
    out[b.cb] = `${device.cb} ${circuit}`;
    out[b.ds] = `${device.ds} ${b.dsB ? "A " : ""}${circuit}`;
    if (b.dsB) out[b.dsB] = `${device.ds} B ${circuit}`;
    if (b.es) out[b.es] = `${device.es} ${circuit}`;
    if (b.kind === "feeder") out[`vds.wf.${circuit.toLowerCase()}`] = `Aerogeradores ${circuit}`;
  }
  for (const t of plant.transformers) out[t.id] = `${t.label} · ${t.ratedMva} MVA 34,5/138 kV`;
  for (const t of plant.turbines) out[t.id] = t.label;
  return out;
}

const ALARM_WORDS: AlarmWords = {
  text: (who, what) => `${who}: ${what}`,
  // Every quantity here is feminine (tensão, frequência, temperatura).
  limit: { high_high: "muito alta", high: "alta", low: "baixa", low_low: "muito baixa" },
  quantity: {
    v_kv: "tensão",
    f_hz: "frequência",
    oil_temp: "temperatura do óleo",
    wdg_temp: "temperatura do enrolamento",
    gbx_temp: "temperatura da multiplicadora",
    gen_temp: "temperatura do gerador",
  },
  digital: {
    trip: "trip",
    sf6_low: "pressão de SF6 baixa",
    buchholz: "trip do Buchholz",
    prv: "trip da válvula de alívio",
    comm: "comunicação perdida",
  },
  discrete: { invalid: "posição inválida", fault: "falha" },
};

/** When a bay's breaker may close. */
const CLOSE: Record<Bay["kind"], (cb: string, transformer: string) => string> = {
  line: (cb) => `Fechar o ${cb} somente em remoto, com a chave de aterramento da linha aberta`,
  trHv: (cb) => `Fechar o ${cb} somente em remoto`,
  incomer: (cb, transformer) => `Fechar o ${cb} somente em remoto, com o ${transformer} energizado pelos 138 kV`,
  coupler: (cb) => `Fechar o ${cb} somente com as duas seccionadoras fechadas e uma das entradas aberta (sem paralelismo de transformadores)`,
  feeder: (cb) => `Fechar o ${cb} somente em remoto, com a chave de aterramento aberta`,
  aux: (cb) => `Fechar o ${cb} somente em remoto`,
  spare: (cb) => `Fechar o ${cb} somente em remoto`,
};

/** What each interlock requires, by its key. The agent configuration has it in English only. */
export function interlockDescriptions(plant: Plant): Dictionary {
  const names = equipmentNames(plant, LONG);
  const inText = (id: string) => (names[id] ?? id).replace(/^./, (c) => c.toLowerCase());
  const out: Dictionary = {};
  for (const b of plant.bays) {
    out[`${alarmPrefix(b.cb)}remote`] = `${names[b.cb]} em controle remoto`;
    out[`${alarmPrefix(b.cb)}close`] = CLOSE[b.kind](inText(b.cb), transformerOf(b, plant));
    for (const ds of [b.ds, b.dsB]) if (ds) out[`${alarmPrefix(ds)}operate`] = `Operar a ${inText(ds)} somente com o disjuntor aberto`;
    if (b.es) out[`${alarmPrefix(b.es)}close`] = `Fechar a ${inText(b.es)} somente com o circuito isolado e sem tensão`;
  }
  for (const t of plant.transformers) {
    out[`${alarmPrefix(t.id)}tap_raise`] = `${t.label} abaixo do tap máximo`;
    out[`${alarmPrefix(t.id)}tap_lower`] = `${t.label} acima do tap mínimo`;
  }
  for (const t of plant.turbines) {
    out[`${alarmPrefix(t.id)}start`] = `Partir o ${t.label} somente quando não estiver em falha`;
    out[`${alarmPrefix(t.id)}reset`] = `Rearmar o ${t.label} somente quando estiver em falha`;
  }
  return out;
}

const COMMAND_NAMES: Dictionary = {
  pos_open: "Abrir",
  pos_close: "Fechar",
  tap_raise: "Subir tap",
  tap_lower: "Baixar tap",
  start: "Partir",
  stop: "Parar",
  reset: "Rearmar",
  curtail_setpoint: "Setpoint de limitação",
};

export function projectCatalogPtBR(plant: Plant): Catalog {
  const names = equipmentNames(plant, LONG);
  const subject = (id: string) => plant.transformers.find((t) => t.id === id)?.label ?? (id === "vds.sub.hv.l1" ? "Rede" : (names[id] ?? id));
  return {
    messages: {
      ...appMessagesPtBR,
      alarms: alarmTexts(plant, subject, ALARM_WORDS),
      commandName: COMMAND_NAMES,
      interlockDescription: interlockDescriptions(plant),
    },
    equipment: equipmentNames(plant),
    states: {
      // "Aberto" for a disjuntor, "aberta" for a seccionadora or a chave.
      "**::pos": { "0": "Aberta", "1": "Fechada", "2": "Intermediária", "3": "Inválida" },
      "**.cb::pos": { "0": "Aberto", "1": "Fechado", "2": "Intermediário", "3": "Inválido" },
      "**::remote_local": { "0": "Local", "1": "Remoto" },
      "**::trip": { "0": "Não atuado", "1": "Atuado" },
      "**::sf6_low": { "0": "Normal", "1": "Baixa" },
      "**::buchholz": { "0": "Normal", "1": "Atuado" },
      "**::prv": { "0": "Normal", "1": "Atuada" },
      "**::comm": { "0": "Perdida", "1": "OK" },
      "**::avail": { "0": "Indisponível", "1": "Disponível" },
      "vds.wf.**::state": { "0": "Parado", "1": "Produzindo", "2": "Aguardando", "3": "Falha", "4": "Limitado" },
    },
    points: {
      "**::pos": "Posição",
      "**::remote_local": "Controle",
      "**::trip": "Trip",
      "**::sf6_low": "Pressão de SF6",
      "**::v_kv": "Tensão",
      "**::f_hz": "Frequência",
      "**::p_mw": "Potência ativa",
      "**::p_kw": "Potência ativa",
      "**::q_mvar": "Potência reativa",
      "**::q_kvar": "Potência reativa",
      "**::i_a": "Corrente",
      "**::oil_temp": "Temperatura do óleo",
      "**::wdg_temp": "Temperatura do enrolamento",
      "**::tap": "Tap",
      "**::buchholz": "Buchholz",
      "**::prv": "Válvula de alívio",
      "**::wind_ms": "Velocidade do vento",
      "**::wind_dir": "Direção do vento",
      "**::rotor_rpm": "Velocidade do rotor",
      "**::pitch_deg": "Pitch",
      "**::yaw_deg": "Yaw",
      "**::gen_temp": "Temperatura do gerador",
      "**::gbx_temp": "Temperatura da multiplicadora",
      "**::curtail_sp": "Setpoint de limitação",
      "**::avail": "Disponibilidade",
      "**::comm": "Comunicação",
      "**::fault_code": "Código de falha",
      "vds.wf.**::state": "Estado",
    },
    units: UNITS,
  };
}
