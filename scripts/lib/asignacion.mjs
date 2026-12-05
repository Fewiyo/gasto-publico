// Compartido por los scripts (tabla maestra) y el servidor.
//
// Asigna cada organismo comprador de ChileCompra a un ministerio (partida de
// la Ley de Presupuestos 2026).
//
// No hay un código común entre ChileCompra y DIPRES, y el calce automático por
// nombre se equivoca (une "Universidad de Chile" con "Gendarmería de Chile").
// Por eso usamos reglas explícitas por palabra clave, verificadas contra los
// servicios que DIPRES lista en cada partida. La primera regla que calza gana,
// así que las específicas van antes que las generales.
//
// Lo que no pertenece al Gobierno Central (municipios, universidades,
// fundaciones) se marca como "fuera"; lo que ninguna regla reconoce queda
// "sin asignar". La interfaz muestra cuánto monto cae en cada grupo.

const R = (patron, partida, grupo) => ({ patron: new RegExp(patron), partida, grupo });

export const REGLAS = [
  // Fuera del Gobierno Central
  R("MUNICIPAL", null, "Municipalidades"),
  R("UNIVERSIDAD", null, "Universidades"),
  // Casos que otras reglas tomarían mal
  R("PREVISION DE CARABINEROS|DIPRECA|PREVISION DE LA DEFENSA|CAPREDENA", "15"),
  R("JUNTA DE AERONAUTICA", "19"),
  R("FISCALIA NACIONAL ECONOMICA", "07"),
  R("CORPORACION ADMINISTRATIVA DEL PODER JUDICIAL|CORP ADMINISTRATIVA DEL PODER JUDICIAL", "03"),
  R("CORP(ORACION)? NACIONAL FORESTAL|CONAF", "13"),
  // Ministerios y servicios
  R("CARABINEROS|INVESTIGACIONES DE CHILE", "32"),
  R("GENDARMERIA|REGISTRO CIVIL|MEDICO LEGAL|REINSERCION SOCIAL|DEFENSORIA PENAL|MINISTERIO DE JUSTICIA", "10"),
  R("PODER JUDICIAL|CORTE DE APELACIONES|CORTE SUPREMA|JUZGADO|ACADEMIA JUDICIAL", "03"),
  R("MINISTERIO PUBLICO|FISCALIA", "23"),
  R("CONTRALORIA", "04"),
  R("CONGRESO|SENADO|CAMARA DE DIPUTADOS", "02"),
  R("EJERCITO|ARMADA|FUERZA AEREA|ESTADO MAYOR|DEFENSA NACIONAL|AERONAUTICA CIVIL|HIDROGRAFICO|AEROFOTOGRAMETRICO", "11"),
  R("HOSPITAL|SERVICIO DE SALUD|SERV(ICIO)? SALUD|SALUD PUBLICA|ABASTECIMIENTO DEL SISTEMA NACIONAL|CENABAST|FONDO NACIONAL DE SALUD|COMPLEJO ASISTENCIAL|INSTITUTO NACIONAL DEL CANCER|INSTITUTO DE NEUROCIRUGIA|INSTITUTO NACIONAL DEL TORAX|CENTRO DE REFERENCIA DE SALUD|SUPERINTENDENCIA DE SALUD|REDES ASISTENCIALES|SALUD", "16"),
  R("OBRAS PUBLICAS|VIALIDAD|DIRECCION GENERAL DE AGUAS|CONCESIONES|OBRAS PORTUARIAS|OBRAS HIDRAULICAS|ARQUITECTURA|AEROPUERTOS|OO PP", "12"),
  R("SERVIU|VIVIENDA Y URBANIZACION|VIVIENDA Y URBANISMO|PARQUE METROPOLITANO", "18"),
  R("AUXILIO ESCOLAR|JARDINES INFANTILES|EDUCACION|AGENCIA DE CALIDAD", "09"),
  R("PREVISION SOCIAL|SEGURIDAD LABORAL|CAPACITACION Y EMPLEO|DIRECCION DEL TRABAJO|SUPERINTENDENCIA DE PENSIONES|SEGURIDAD SOCIAL|TRABAJO Y PREVISION", "15"),
  R("AGRICOLA Y GANADERO|INDAP|DESARROLLO AGROPECUARIO|AGRICULTURA|COMISION NACIONAL DE RIEGO", "13"),
  R("DEPORTE", "26"),
  R("PATRIMONIO|CULTURAS|LAS ARTES", "29"),
  R("GOBIERNO REGIONAL", "31"),
  R("TRANSPORTE|TELECOMUNICACIONES", "19"),
  R("HACIENDA|TESORERIA|IMPUESTOS INTERNOS|ADUANA|DIRECCION DE PRESUPUESTOS|COMPRAS Y CONTRATACION|CASINOS", "08"),
  R("ECONOMIA|TURISMO|SERCOTEC|ESTADISTICAS|PESCA|PROPIEDAD INDUSTRIAL", "07"),
  R("DESARROLLO SOCIAL|FOSIS|ADULTO MAYOR|DISCAPACIDAD|DESARROLLO INDIGENA|INSTITUTO NACIONAL DE LA JUVENTUD|MEJOR NINEZ|PROTECCION ESPECIALIZADA", "21"),
  R("MEDIO AMBIENTE|BIODIVERSIDAD|EVALUACION AMBIENTAL", "25"),
  R("ENERGIA|ELECTRICIDAD Y COMBUSTIBLES", "24"),
  R("MINERIA|GEOLOGIA|COCHILCO|COMISION CHILENA DEL COBRE", "17"),
  R("BIENES NACIONALES", "14"),
  R("RELACIONES EXTERIORES|COOPERACION INTERNACIONAL|FRONTERAS Y LIMITES", "06"),
  R("MUJER", "27"),
  R("SERVICIO ELECTORAL", "28"),
  R("CIENCIA|INVESTIGACION Y DESARROLLO", "30"),
  R("SECRETARIA GENERAL DE GOBIERNO", "20"),
  R("SECRETARIA GENERAL DE LA PRESIDENCIA", "22"),
  R("PRESIDENCIA DE LA REPUBLICA", "01"),
  // SENAPRED figura en el presupuesto como "Oficina Nacional de Emergencia" (Interior).
  R("INTERIOR|DELEGACION PRESIDENCIAL|DESARROLLO REGIONAL|DESASTRES|EMERGENCIA", "05"),
  // Organizaciones privadas que compran por Mercado Público (no son servicios del Estado)
  R("FUNDACION|CORPORACION|CORP ", null, "Fundaciones y corporaciones"),
];

export const normalizar = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function asignar(nombre) {
  const n = normalizar(nombre);
  for (const r of REGLAS) {
    if (r.patron.test(n)) {
      return { partida: r.partida, grupo: r.grupo ?? "Gobierno Central", regla: r.patron.source };
    }
  }
  return { partida: null, grupo: "Sin asignar", regla: null };
}
