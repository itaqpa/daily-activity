export const PROD = {
  EJM: 'Expansion Joint Metal',
  EJF: 'Expansion Joint Fabric',
  EJR: 'Expansion Joint Rubber',
  SWG: 'Spiral Wound Gasket',
  GMG: 'Grooved Metal Gasket',
  GPP: 'Gland Packing',
  DFG: 'Die Formed Graphite',
  RTI: 'Removable Thermal Insulation',
  TLC: 'Telescopic Chute',
  PFP: 'Pipe & Fitting PTFE Lined',
  OTM: 'Metal Fabrication',
  OTF: 'Fabric Fabrication',
  OTR: 'Rubber Fabrication'
};

export const REC = {
  'Power Plant / PLTU': [
    ['GPP', 'Boiler feed pump, CWP, valve uap & soot blower'],
    ['SWG', 'Flange main steam, header & HP heater'],
    ['GMG', 'Heat exchanger & flange tekanan tinggi'],
    ['EJM', 'Jalur steam, exhaust turbin & bypass'],
    ['EJF', 'Ducting flue gas, ESP, air preheater, ID/FD fan'],
    ['RTI', 'Insulasi valve, casing turbin & flange panas'],
    ['TLC', 'Loading batubara & fly ash'],
    ['EJR', 'Cooling water & condenser']
  ],
  'Oil & Gas': [
    ['SWG', 'Flange piping proses, wellhead & manifold'],
    ['GMG', 'Heat exchanger & reaktor tekanan tinggi'],
    ['GPP', 'Pompa & valve hidrokarbon'],
    ['DFG', 'Packing stem valve (emisi fugitive)'],
    ['EJM', 'Flare, furnace & jalur gas panas'],
    ['RTI', 'Insulasi valve/flange di unit panas'],
    ['PFP', 'Saluran bahan kimia korosif']
  ],
  'Petrochemical': [
    ['SWG', 'Flange reaktor, kolom & piping proses'],
    ['GMG', 'Heat exchanger tekanan/suhu tinggi'],
    ['GPP', 'Pompa proses & agitator'],
    ['DFG', 'Packing valve kontrol'],
    ['PFP', 'Asam, basa & monomer korosif'],
    ['EJM', 'Cracker furnace & jalur steam'],
    ['RTI', 'Insulasi valve & instrumen panas']
  ],
  'Chemical': [
    ['PFP', 'Pipa asam/basa & tangki korosif'],
    ['SWG', 'Flange proses & steam'],
    ['GPP', 'Pompa kimia, reaktor & agitator'],
    ['EJR', 'Isolasi getaran pompa & air pendingin'],
    ['EJM', 'Jalur steam & gas panas'],
    ['GMG', 'Heat exchanger'],
    ['RTI', 'Insulasi valve steam']
  ],
  'Cement': [
    ['EJF', 'Kiln inlet, preheater, cooler & ducting gas panas'],
    ['EJM', 'Hot gas duct & tertiary air duct'],
    ['TLC', 'Loading semen curah ke truk/kapal'],
    ['OTF', 'Kiln seal & fabrikasi kain tahan panas'],
    ['GPP', 'Pompa & agitator slurry'],
    ['RTI', 'Insulasi valve & flange di area kiln']
  ],
  'Pulp & Paper': [
    ['GPP', 'Refiner, pompa stock & digester'],
    ['EJR', 'Pompa white water & air proses'],
    ['EJM', 'Steam line & recovery boiler'],
    ['SWG', 'Digester, evaporator & steam'],
    ['RTI', 'Dryer section, valve & flange steam'],
    ['PFP', 'Bleaching (ClO2) & kimia korosif']
  ],
  'Nickel & Smelter': [
    ['EJF', 'Off-gas RKEF, rotary kiln & dust collector'],
    ['EJM', 'Hot gas duct & PLTU captive'],
    ['TLC', 'Loading bijih, batubara & kokas'],
    ['SWG', 'PLTU captive & autoclave HPAL'],
    ['GPP', 'Pompa slurry HPAL & pompa air'],
    ['PFP', 'Asam sulfat proses HPAL'],
    ['RTI', 'Insulasi valve & flange panas'],
    ['OTM', 'Fabrikasi metal (duct, hopper)']
  ],
  'Steel & Metal': [
    ['EJF', 'Fume extraction EAF/BOF & ducting'],
    ['EJM', 'Blast furnace gas & hot blast line'],
    ['GPP', 'Pompa air pendingin & scale pit'],
    ['SWG', 'Jalur steam, oksigen & gas'],
    ['EJR', 'Sistem air pendingin'],
    ['RTI', 'Valve & flange furnace']
  ],
  'Mining': [
    ['TLC', 'Loading batubara/bijih ke tongkang & truk (port & CPP)'],
    ['EJR', 'Pompa dewatering & pipa slurry'],
    ['GPP', 'Pompa dewatering, slurry & processing plant'],
    ['OTR', 'Fabrikasi karet (skirting conveyor, liner chute)'],
    ['EJF', 'Dust collector, dryer & ducting processing plant'],
    ['SWG', 'PLTU mulut tambang & pabrik pengolahan'],
    ['RTI', 'Insulasi steam & exhaust genset/PLTD tambang']
  ],
  'Fertilizer': [
    ['SWG', 'Sintesis amonia & urea, flange HP'],
    ['GMG', 'Heat exchanger tekanan tinggi'],
    ['GPP', 'Pompa amonia, urea & karbamat'],
    ['DFG', 'Packing valve kritikal'],
    ['EJM', 'Reformer & jalur gas panas'],
    ['RTI', 'Insulasi valve & turbin'],
    ['PFP', 'Asam sulfat/fosfat (NPK)']
  ],
  'Palm Oil & Refinery': [
    ['GPP', 'Screw press, sterilizer, pompa CPO & valve'],
    ['SWG', 'Boiler, sterilizer & piping steam'],
    ['EJR', 'Pompa, condensate & air proses'],
    ['RTI', 'Valve steam, deodorizer & turbin'],
    ['EJM', 'Jalur vakum & steam deodorizer (refinery)'],
    ['DFG', 'Packing valve steam']
  ],
  'Sugar Factory': [
    ['GPP', 'Turbin gilingan, pompa nira & valve'],
    ['EJR', 'Pompa nira & air injeksi'],
    ['SWG', 'Evaporator, pan masak & boiler'],
    ['EJM', 'Exhaust turbin & jalur steam'],
    ['RTI', 'Insulasi evaporator & valve steam']
  ]
};

export const STATUS_LIST = [
  'Belum dihubungi',
  'Dihubungi',
  'Kunjungan',
  'Penawaran',
  'PO / Customer',
  'Tidak potensial'
];

export const fmt = (n) => Number(n || 0).toLocaleString('id-ID');

export const shortSrc = (s = '') => {
  if (s.startsWith('BPS')) return 'BPS';
  if (s.startsWith('WRI')) return 'WRI';
  if (s.includes('ASPINDO')) return 'ASPINDO';
  if (s.includes('Mining Association')) return 'IMA';
  return s;
};
